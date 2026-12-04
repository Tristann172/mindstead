// A small dependency-free Deep Q-Network, used by every character (server and offline client).
//
// - Network: fully connected, ReLU hidden layers, linear output = one Q-value per action.
// - Training: experience replay, Double DQN with a target network, Huber loss, Adam optimizer.
// - Q-values are kept in reward units outside; the network itself learns them divided by Q_SCALE.

export const Q_SCALE = 20;
export const Q_CLIP = 120;

const DEFAULTS = {
  hidden: [64, 64],
  lr: 0.001,
  gamma: 0.9,
  batch: 32,
  replaySize: 3000,
  minReplay: 64, // start training once this many transitions are stored
  trainPerStep: 2, // minibatches trained per new transition (replay ratio)
  targetSync: 150, // copy the online network into the target network every N training steps
};

// ---------- network ----------

function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function createNet(sizes) {
  const layers = [];
  for (let i = 0; i < sizes.length - 1; i++) {
    const nIn = sizes[i], nOut = sizes[i + 1];
    const last = i === sizes.length - 2;
    // He init for ReLU layers; a tiny last layer so a fresh agent starts with Q ≈ 0.
    const scale = last ? 0.01 : Math.sqrt(2 / nIn);
    const W = new Float32Array(nIn * nOut);
    for (let k = 0; k < W.length; k++) W[k] = randn() * scale;
    layers.push({ nIn, nOut, W, b: new Float32Array(nOut) });
  }
  return { sizes: [...sizes], layers };
}

function cloneNet(net) {
  return { sizes: [...net.sizes], layers: net.layers.map(l => ({ nIn: l.nIn, nOut: l.nOut, W: l.W.slice(), b: l.b.slice() })) };
}

function copyInto(dst, src) {
  for (let i = 0; i < src.layers.length; i++) {
    dst.layers[i].W.set(src.layers[i].W);
    dst.layers[i].b.set(src.layers[i].b);
  }
}

/** Forward pass; returns every layer's activations (the last one is the raw output). */
function forward(net, x) {
  const acts = [x];
  let a = x;
  for (let li = 0; li < net.layers.length; li++) {
    const { nIn, nOut, W, b } = net.layers[li];
    const out = new Float32Array(nOut);
    const relu = li < net.layers.length - 1;
    for (let o = 0; o < nOut; o++) {
      let s = b[o];
      const row = o * nIn;
      for (let i = 0; i < nIn; i++) s += W[row + i] * a[i];
      out[o] = relu && s < 0 ? 0 : s;
    }
    acts.push(out);
    a = out;
  }
  return acts;
}

/** Q-values (in reward units) for one feature vector. */
export function predictQ(brain, x) {
  const out = forward(brain.net, x instanceof Float32Array ? x : Float32Array.from(x)).at(-1);
  const q = new Array(out.length);
  for (let i = 0; i < out.length; i++) q[i] = out[i] * Q_SCALE;
  return q;
}

// ---------- optimizer ----------

function createAdam(net) {
  return {
    t: 0,
    m: net.layers.map(l => ({ W: new Float32Array(l.W.length), b: new Float32Array(l.b.length) })),
    v: net.layers.map(l => ({ W: new Float32Array(l.W.length), b: new Float32Array(l.b.length) })),
  };
}

function adamStep(net, opt, grads, lr) {
  const b1 = 0.9, b2 = 0.999, eps = 1e-8;
  opt.t++;
  const c1 = 1 - Math.pow(b1, opt.t), c2 = 1 - Math.pow(b2, opt.t);
  for (let li = 0; li < net.layers.length; li++) {
    for (const key of ['W', 'b']) {
      const p = net.layers[li][key], g = grads[li][key], m = opt.m[li][key], v = opt.v[li][key];
      for (let k = 0; k < p.length; k++) {
        m[k] = b1 * m[k] + (1 - b1) * g[k];
        v[k] = b2 * v[k] + (1 - b2) * g[k] * g[k];
        p[k] -= (lr * (m[k] / c1)) / (Math.sqrt(v[k] / c2) + eps);
      }
    }
  }
}

/**
 * One gradient step on a set of (x, action, target) samples, targets in network units.
 * Only the chosen action's output gets an error (Huber loss).
 */
function fit(net, opt, samples, lr) {
  const grads = net.layers.map(l => ({ W: new Float32Array(l.W.length), b: new Float32Array(l.b.length) }));
  const n = samples.length;
  for (const { x, action, target } of samples) {
    const acts = forward(net, x);
    const out = acts.at(-1);
    let err = out[action] - target;
    if (err > 1) err = 1; else if (err < -1) err = -1; // Huber gradient
    let delta = new Float32Array(out.length);
    delta[action] = err / n;
    for (let li = net.layers.length - 1; li >= 0; li--) {
      const { nIn, nOut, W } = net.layers[li];
      const input = acts[li];
      const gW = grads[li].W, gb = grads[li].b;
      const prev = li > 0 ? new Float32Array(nIn) : null;
      for (let o = 0; o < nOut; o++) {
        const d = delta[o];
        if (d === 0) continue;
        gb[o] += d;
        const row = o * nIn;
        for (let i = 0; i < nIn; i++) {
          gW[row + i] += d * input[i];
          if (prev) prev[i] += d * W[row + i];
        }
      }
      if (prev) {
        for (let i = 0; i < nIn; i++) if (input[i] <= 0) prev[i] = 0; // ReLU derivative
        delta = prev;
      }
    }
  }
  adamStep(net, opt, grads, lr);
}

// ---------- agent brain ----------

export function createBrain(nInputs, nActions, options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  const net = createNet([nInputs, ...cfg.hidden, nActions]);
  return { cfg, net, target: cloneNet(net), opt: createAdam(net), replay: [], replayPos: 0, trainSteps: 0 };
}

/** True until the network has trained at least once (its Q-values are still just noise). */
export const untrained = brain => !brain.trainSteps;

/** Make sure the runtime-only parts exist (after loading from a save). */
function ready(brain) {
  if (!brain.target) brain.target = cloneNet(brain.net);
  if (!brain.opt) brain.opt = createAdam(brain.net);
  if (!brain.replay) { brain.replay = []; brain.replayPos = 0; }
  return brain;
}

/**
 * Store one transition and train on a random minibatch.
 * nextMask: which actions are allowed in the next state (Double DQN picks among those); done: no future.
 */
export function remember(brain, x, action, reward, nextX, nextMask, done) {
  ready(brain);
  const { cfg } = brain;
  const t = { x: Float32Array.from(x), action, reward: reward / Q_SCALE, nextX: Float32Array.from(nextX), nextMask, done };
  if (brain.replay.length < cfg.replaySize) brain.replay.push(t);
  else { brain.replay[brain.replayPos] = t; brain.replayPos = (brain.replayPos + 1) % cfg.replaySize; }
  if (brain.replay.length < cfg.minReplay) return;
  for (let i = 0; i < cfg.trainPerStep; i++) trainBatch(brain);
}

function trainBatch(brain) {
  const { cfg } = brain;
  const samples = [];
  const clip = Q_CLIP / Q_SCALE;
  for (let k = 0; k < cfg.batch; k++) {
    const s = brain.replay[Math.floor(Math.random() * brain.replay.length)];
    let target = s.reward;
    if (!s.done) {
      // Double DQN: the online net picks the next action, the target net scores it.
      const online = forward(brain.net, s.nextX).at(-1);
      let best = -1, bestQ = -Infinity;
      for (let a = 0; a < online.length; a++) if (s.nextMask[a] && online[a] > bestQ) { bestQ = online[a]; best = a; }
      if (best >= 0) target += cfg.gamma * forward(brain.target, s.nextX).at(-1)[best];
    }
    samples.push({ x: s.x, action: s.action, target: Math.max(-clip, Math.min(clip, target)) });
  }
  fit(brain.net, brain.opt, samples, cfg.lr);
  brain.trainSteps++;
  if (brain.trainSteps % cfg.targetSync === 0) copyInto(brain.target, brain.net);
}

/**
 * Player feedback: move Q(x, action) by `delta` reward units with a few focused steps.
 * Returns the Q-value before and after.
 */
export function nudge(brain, x, action, delta) {
  ready(brain);
  x = Float32Array.from(x);
  const before = predictQ(brain, x)[action];
  const goal = Math.max(-Q_CLIP, Math.min(Q_CLIP, before + delta)) / Q_SCALE;
  for (let i = 0; i < 40; i++) {
    const now = forward(brain.net, x).at(-1)[action];
    if (Math.abs(now - goal) < 0.01) break;
    fit(brain.net, brain.opt, [{ x, action, target: goal }], brain.cfg.lr * 3);
  }
  return { before, after: predictQ(brain, x)[action] };
}

// ---------- saving ----------

function toBase64(f32) {
  const bytes = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength);
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(text) {
  let bytes;
  if (typeof Buffer !== 'undefined') bytes = new Uint8Array(Buffer.from(text, 'base64'));
  else bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
}

/** Only the online network's weights are saved; replay, optimizer and target are rebuilt. */
export function serializeBrain(brain) {
  return {
    cfg: brain.cfg,
    sizes: brain.net.sizes,
    trainSteps: brain.trainSteps,
    layers: brain.net.layers.map(l => ({ W: toBase64(l.W), b: toBase64(l.b) })),
  };
}

/** Returns null when the save does not fit the expected network shape (e.g. features changed). */
export function deserializeBrain(data, nInputs, nActions) {
  try {
    if (!data?.layers || !Array.isArray(data.sizes)) return null;
    if (data.sizes[0] !== nInputs || data.sizes.at(-1) !== nActions) return null;
    const net = { sizes: [...data.sizes], layers: [] };
    for (let i = 0; i < data.sizes.length - 1; i++) {
      const nIn = data.sizes[i], nOut = data.sizes[i + 1];
      const W = fromBase64(data.layers[i].W).slice(), b = fromBase64(data.layers[i].b).slice();
      if (W.length !== nIn * nOut || b.length !== nOut) return null;
      net.layers.push({ nIn, nOut, W, b });
    }
    return ready({ cfg: { ...DEFAULTS, ...data.cfg }, net, trainSteps: data.trainSteps || 0 });
  } catch {
    return null;
  }
}
