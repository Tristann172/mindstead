// A small dependency-free Dueling Double Deep Q-Network with Prioritized Experience Replay,
// used by every character (server and offline client).
//
// - Network: fully connected ReLU trunk -> Dueling head (state value V + action advantages A).
//   Q(s, a) = V(s) + A(s, a) - mean_k(A(s, k)).
// - Training: Prioritized Experience Replay (PER, block-summed O(sqrt(N))), Double DQN with
//   Polyak soft-updated target network, Huber loss, gradient norm clipping, Adam optimizer.
// - Q-values are kept in reward units outside; the network itself learns them divided by Q_SCALE.

export const Q_SCALE = 20;
export const Q_CLIP = 120;

const BLOCK_SIZE = 64;

const DEFAULTS = {
  hidden: [96, 64],
  lr: 0.001,
  gamma: 0.92,
  nStep: 1, // 1-step TD avoids off-policy bias from random exploration in long variable-duration actions
  batch: 32,
  replaySize: 6000,
  minReplay: 64, // start training once this many transitions are stored
  trainPerStep: 2, // minibatches trained per new transition (replay ratio)
  tau: 0.01, // Polyak soft-update factor for the target network
  gradClip: 5, // global L2 gradient norm clip
  alpha: 0.5, // PER prioritization exponent (0 = uniform, 1 = full priority)
  beta: 0.4, // PER importance-sampling correction exponent
  prioEps: 0.05,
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

function softCopyInto(dst, src, tau) {
  const keep = 1 - tau;
  for (let i = 0; i < src.layers.length; i++) {
    const dW = dst.layers[i].W, sW = src.layers[i].W;
    for (let k = 0; k < sW.length; k++) dW[k] = keep * dW[k] + tau * sW[k];
    const db = dst.layers[i].b, sb = src.layers[i].b;
    for (let k = 0; k < sb.length; k++) db[k] = keep * db[k] + tau * sb[k];
  }
}

/** Forward pass; returns every layer's activations (the last one is [V, A_0, ..., A_{n-1}]). */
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

/** Combine dueling head [V, A_0..A_{n-1}] into Q-values in network units. */
function duelingQ(raw, nActions) {
  const v = raw[0];
  let meanA = 0;
  for (let a = 0; a < nActions; a++) meanA += raw[a + 1];
  meanA /= nActions;
  const q = new Float32Array(nActions);
  for (let a = 0; a < nActions; a++) q[a] = v + raw[a + 1] - meanA;
  return q;
}

/** Q-values (in reward units) for one feature vector. */
export function predictQ(brain, x) {
  const raw = forward(brain.net, x instanceof Float32Array ? x : Float32Array.from(x)).at(-1);
  const nActions = brain.nActions ?? raw.length - 1;
  const qNet = duelingQ(raw, nActions);
  const q = new Array(nActions);
  for (let i = 0; i < nActions; i++) q[i] = qNet[i] * Q_SCALE;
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

function adamStep(net, opt, grads, lr, gradClip = 0) {
  if (gradClip > 0) {
    let normSq = 0;
    for (let li = 0; li < grads.length; li++) {
      const gW = grads[li].W, gb = grads[li].b;
      for (let k = 0; k < gW.length; k++) normSq += gW[k] * gW[k];
      for (let k = 0; k < gb.length; k++) normSq += gb[k] * gb[k];
    }
    const norm = Math.sqrt(normSq);
    if (norm > gradClip) {
      const s = gradClip / norm;
      for (let li = 0; li < grads.length; li++) {
        const gW = grads[li].W, gb = grads[li].b;
        for (let k = 0; k < gW.length; k++) gW[k] *= s;
        for (let k = 0; k < gb.length; k++) gb[k] *= s;
      }
    }
  }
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
 * One gradient step on a set of (x, action, target, weight) samples, targets in network units.
 * Returns per-sample |TD error| for prioritized replay updates.
 */
function fit(net, opt, samples, lr, nActions, gradClip) {
  const grads = net.layers.map(l => ({ W: new Float32Array(l.W.length), b: new Float32Array(l.b.length) }));
  const n = samples.length;
  const tdErrors = new Float32Array(n);
  for (let si = 0; si < n; si++) {
    const { x, action, target, weight = 1 } = samples[si];
    const acts = forward(net, x);
    const raw = acts.at(-1);
    let meanA = 0;
    for (let a = 0; a < nActions; a++) meanA += raw[a + 1];
    meanA /= nActions;
    const qVal = raw[0] + raw[action + 1] - meanA;
    const td = qVal - target;
    tdErrors[si] = Math.abs(td);
    let err = td;
    if (err > 1) err = 1; else if (err < -1) err = -1; // Huber gradient
    const g = (err * weight) / n;
    let delta = new Float32Array(raw.length);
    delta[0] = g; // dQ/dV = 1
    const sub = -g / nActions;
    for (let a = 0; a < nActions; a++) delta[a + 1] = sub;
    delta[action + 1] += g; // dQ/dA_action = 1 - 1/nActions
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
  adamStep(net, opt, grads, lr, gradClip);
  return tdErrors;
}

// ---------- prioritized replay helpers ----------

function initReplay(brain) {
  const cap = brain.cfg.replaySize;
  brain.replay = [];
  brain.replayPos = 0;
  brain.nBuf = [];
  brain.prios = new Float32Array(cap);
  brain.blockSums = new Float32Array(Math.ceil(cap / BLOCK_SIZE));
  brain.totalPrio = 0;
  brain.maxPrio = 1;
}

function setPrio(brain, idx, rawPrio) {
  const p = Math.pow(Math.max(brain.cfg.prioEps, Math.min(20, rawPrio)), brain.cfg.alpha);
  const old = brain.prios[idx];
  brain.prios[idx] = p;
  brain.blockSums[idx >> 6] += p - old;
  brain.totalPrio = Math.max(0, brain.totalPrio + (p - old));
  if (rawPrio > brain.maxPrio) brain.maxPrio = Math.min(20, rawPrio);
}

function sampleIndex(brain) {
  const len = brain.replay.length;
  if (!(brain.totalPrio > 0)) return Math.floor(Math.random() * len);
  let r = Math.random() * brain.totalPrio;
  const nBlocks = Math.ceil(len / BLOCK_SIZE);
  let b = 0;
  while (b < nBlocks - 1 && r > brain.blockSums[b]) {
    r -= brain.blockSums[b];
    b++;
  }
  const start = b * BLOCK_SIZE;
  const end = Math.min(len, start + BLOCK_SIZE);
  for (let i = start; i < end; i++) {
    r -= brain.prios[i];
    if (r <= 0) return i;
  }
  return end - 1;
}

// ---------- agent brain ----------

export function createBrain(nInputs, nActions, options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  const net = createNet([nInputs, ...cfg.hidden, nActions + 1]);
  const brain = { cfg, nActions, net, target: cloneNet(net), opt: createAdam(net), trainSteps: 0 };
  initReplay(brain);
  return brain;
}

/** True until the network has trained at least once (its Q-values are still just noise). */
export const untrained = brain => !brain.trainSteps;

/** Make sure the runtime-only parts exist (after loading from a save). */
function ready(brain) {
  if (!brain.nActions) brain.nActions = brain.net.sizes.at(-1) - 1;
  if (!brain.target) brain.target = cloneNet(brain.net);
  if (!brain.opt) brain.opt = createAdam(brain.net);
  if (!brain.replay || !brain.prios) initReplay(brain);
  if (!brain.nBuf) brain.nBuf = [];
  return brain;
}

function pushTransition(brain, t, rawReward) {
  const { cfg } = brain;
  let idx;
  if (brain.replay.length < cfg.replaySize) {
    idx = brain.replay.length;
    brain.replay.push(t);
  } else {
    idx = brain.replayPos;
    brain.replay[idx] = t;
    brain.replayPos = (brain.replayPos + 1) % cfg.replaySize;
  }
  const initRaw = Math.max(brain.maxPrio, Math.abs(rawReward) * 0.08 + (t.done ? 4 : 0));
  setPrio(brain, idx, initRaw);
}

function flushOneNStep(brain) {
  const buf = brain.nBuf;
  if (!buf.length) return;
  const gamma = brain.cfg.gamma;
  let ret = 0, g = 1, rawSum = 0;
  for (let i = 0; i < buf.length; i++) {
    ret += g * buf[i].r;
    rawSum += g * buf[i].rawReward;
    g *= gamma;
  }
  const first = buf[0], last = buf[buf.length - 1];
  pushTransition(brain, {
    x: first.x,
    action: first.action,
    reward: ret,
    nextX: last.nextX,
    nextMask: last.nextMask,
    done: last.done,
    gammaPow: g,
  }, rawSum);
  buf.shift();
}

/**
 * Store one transition (with N-step return accumulation) and train on prioritized minibatches.
 * nextMask: which actions are allowed in the next state (Double DQN picks among those); done: no future.
 */
export function remember(brain, x, action, reward, nextX, nextMask, done) {
  ready(brain);
  const { cfg } = brain;
  const nStep = Math.max(1, cfg.nStep || 1);
  brain.nBuf.push({
    x: Float32Array.from(x),
    action,
    r: reward / Q_SCALE,
    rawReward: reward,
    nextX: Float32Array.from(nextX),
    nextMask,
    done,
  });
  if (done) {
    while (brain.nBuf.length) flushOneNStep(brain);
  } else if (brain.nBuf.length >= nStep) {
    flushOneNStep(brain);
  }
  if (brain.replay.length < cfg.minReplay) return;
  for (let i = 0; i < cfg.trainPerStep; i++) trainBatch(brain);
}

function trainBatch(brain) {
  const { cfg, nActions } = brain;
  const len = brain.replay.length;
  const samples = [];
  const indices = new Int32Array(cfg.batch);
  const clip = Q_CLIP / Q_SCALE;
  const meanP = brain.totalPrio > 0 ? brain.totalPrio / len : 1;
  let maxW = 0;
  const weights = new Float32Array(cfg.batch);
  for (let k = 0; k < cfg.batch; k++) {
    const idx = sampleIndex(brain);
    indices[k] = idx;
    const p = brain.prios[idx] || meanP;
    const w = Math.pow(meanP / Math.max(1e-6, p), cfg.beta);
    weights[k] = w;
    if (w > maxW) maxW = w;
  }
  const invMaxW = maxW > 0 ? 1 / maxW : 1;
  for (let k = 0; k < cfg.batch; k++) {
    const s = brain.replay[indices[k]];
    let target = s.reward;
    if (!s.done) {
      // Double DQN: the online net picks the next action, the target net scores it.
      const online = duelingQ(forward(brain.net, s.nextX).at(-1), nActions);
      let best = -1, bestQ = -Infinity;
      for (let a = 0; a < nActions; a++) if (s.nextMask[a] && online[a] > bestQ) { bestQ = online[a]; best = a; }
      if (best >= 0) target += (s.gammaPow ?? cfg.gamma) * duelingQ(forward(brain.target, s.nextX).at(-1), nActions)[best];
    }
    samples.push({ x: s.x, action: s.action, target: Math.max(-clip, Math.min(clip, target)), weight: weights[k] * invMaxW });
  }
  const tdErrors = fit(brain.net, brain.opt, samples, cfg.lr, nActions, cfg.gradClip);
  for (let k = 0; k < cfg.batch; k++) setPrio(brain, indices[k], tdErrors[k] + cfg.prioEps);
  brain.trainSteps++;
  softCopyInto(brain.target, brain.net, cfg.tau);
}

/**
 * Learning from demonstrations (large-margin loss, as in DQfD): push Q(x, shown action) at least `margin` reward units
 * above every other allowed action. samples: [{ x, action, mask? }]. One gradient step; returns the share of samples
 * where the shown action already was the best one.
 */
export function imitate(brain, samples, margin = 1) {
  ready(brain);
  const { nActions } = brain;
  const m = margin / Q_SCALE;
  const fitSamples = [];
  let agree = 0;
  for (const s of samples) {
    const x = s.x instanceof Float32Array ? s.x : Float32Array.from(s.x);
    const q = duelingQ(forward(brain.net, x).at(-1), nActions);
    let bestOther = -Infinity, best = -1;
    for (let a = 0; a < nActions; a++) {
      if (s.mask && !s.mask[a]) continue;
      if (best < 0 || q[a] > q[best]) best = a;
      if (a !== s.action && q[a] > bestOther) bestOther = q[a];
    }
    if (best === s.action) agree++;
    if (q[s.action] < bestOther + m) fitSamples.push({ x, action: s.action, target: bestOther + m, weight: 1 });
    for (let a = 0; a < nActions; a++) {
      if (a === s.action || (s.mask && !s.mask[a])) continue;
      if (q[a] > q[s.action] - m) fitSamples.push({ x, action: a, target: q[s.action] - m, weight: 0.5 });
    }
  }
  if (fitSamples.length) fit(brain.net, brain.opt, fitSamples, brain.cfg.lr, nActions, brain.cfg.gradClip);
  return samples.length ? agree / samples.length : 1;
}

/**
 * Behaviour cloning with a softmax cross-entropy loss over the allowed actions: logits = Q / temp (temp in reward units).
 * More stable than the margin loss when the demonstrations are noisy (a person does not always do the same thing in the
 * same spot): it learns "how often" instead of chasing moving margins. Only the advantages move, so the state value V
 * learned by DQN is kept. samples: [{ x, action, mask?, weight? }]. One gradient step; returns the share of samples
 * where the shown action already was the best one.
 */
export function imitateSoftmax(brain, samples, { temp = 1, lr = null } = {}) {
  ready(brain);
  const { net, nActions } = brain;
  const grads = net.layers.map(l => ({ W: new Float32Array(l.W.length), b: new Float32Array(l.b.length) }));
  const scale = Q_SCALE / temp;
  let agree = 0, wSum = 0;
  for (const s of samples) wSum += s.weight ?? 1;
  if (!samples.length || wSum <= 0) return 1;
  for (const s of samples) {
    const x = s.x instanceof Float32Array ? s.x : Float32Array.from(s.x);
    const acts = forward(net, x);
    const q = duelingQ(acts.at(-1), nActions);
    let max = -Infinity, best = -1;
    for (let a = 0; a < nActions; a++) {
      if (s.mask && !s.mask[a]) continue;
      if (q[a] > max) { max = q[a]; best = a; }
    }
    if (best === s.action) agree++;
    const p = new Float32Array(nActions);
    let z = 0;
    for (let a = 0; a < nActions; a++) {
      if (s.mask && !s.mask[a]) continue;
      p[a] = Math.exp((q[a] - max) * scale);
      z += p[a];
    }
    const w = (s.weight ?? 1) / wSum;
    // dLoss/dQ_a = scale * (p_a − y_a); through the dueling head: dQ_a/dA_k = [a = k] − 1/n, dQ_a/dV = 1 (sums to 0).
    const gq = new Float32Array(nActions);
    let mean = 0;
    for (let a = 0; a < nActions; a++) {
      gq[a] = (s.mask && !s.mask[a]) ? 0 : w * scale * (p[a] / z - (a === s.action ? 1 : 0));
      mean += gq[a];
    }
    mean /= nActions;
    const delta = new Float32Array(nActions + 1);
    for (let a = 0; a < nActions; a++) delta[a + 1] = gq[a] - mean;
    backprop(net, acts, delta, grads);
  }
  adamStep(net, brain.opt, grads, lr ?? brain.cfg.lr, brain.cfg.gradClip);
  return agree / samples.length;
}

function backprop(net, acts, delta, grads) {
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
      for (let i = 0; i < nIn; i++) if (input[i] <= 0) prev[i] = 0;
      delta = prev;
    }
  }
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
    const now = duelingQ(forward(brain.net, x).at(-1), brain.nActions)[action];
    if (Math.abs(now - goal) < 0.01) break;
    fit(brain.net, brain.opt, [{ x, action, target: goal, weight: 1 }], brain.cfg.lr * 3, brain.nActions, brain.cfg.gradClip);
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
    arch: 'dueling',
    nActions: brain.nActions,
    cfg: brain.cfg,
    sizes: brain.net.sizes,
    trainSteps: brain.trainSteps,
    layers: brain.net.layers.map(l => ({ W: toBase64(l.W), b: toBase64(l.b) })),
  };
}

/** Returns null when the save does not fit the expected network shape (e.g. features or arch changed). */
export function deserializeBrain(data, nInputs, nActions) {
  try {
    if (!data?.layers || !Array.isArray(data.sizes) || data.arch !== 'dueling') return null;
    if (data.sizes[0] !== nInputs || data.sizes.at(-1) !== nActions + 1) return null;
    const net = { sizes: [...data.sizes], layers: [] };
    for (let i = 0; i < data.sizes.length - 1; i++) {
      const nIn = data.sizes[i], nOut = data.sizes[i + 1];
      const W = fromBase64(data.layers[i].W).slice(), b = fromBase64(data.layers[i].b).slice();
      if (W.length !== nIn * nOut || b.length !== nOut) return null;
      net.layers.push({ nIn, nOut, W, b });
    }
    return ready({ cfg: { ...DEFAULTS, ...data.cfg }, nActions, net, trainSteps: data.trainSteps || 0 });
  } catch {
    return null;
  }
}

/**
 * Extracts the top `ratio` (default 15%) strongest weights by |magnitude| from each layer.
 * Used for per-player, per-trade skill inheritance snapshots (every player's 15% is unique to their own training).
 */
export function extractTopWeights(brain, ratio = 0.15) {
  if (!brain?.net?.layers) return null;
  const r = Math.max(0.01, Math.min(1, ratio));
  const pickTop = arr => {
    const k = Math.max(1, Math.round(arr.length * r));
    const order = Array.from({ length: arr.length }, (_, i) => i);
    order.sort((a, b) => Math.abs(arr[b]) - Math.abs(arr[a]));
    const idx = new Uint32Array(k);
    const val = new Float32Array(k);
    for (let i = 0; i < k; i++) {
      idx[i] = order[i];
      val[i] = arr[order[i]];
    }
    return { idx: toBase64(idx), val: toBase64(val), count: k, total: arr.length };
  };
  return {
    arch: 'dueling',
    kind: 'top-weights',
    ratio: r,
    nActions: brain.nActions,
    sizes: [...brain.net.sizes],
    layers: brain.net.layers.map(l => ({ W: pickTop(l.W), b: pickTop(l.b) })),
  };
}

/**
 * Applies a saved 15% top-weight snapshot onto a fresh brain (85% stays freshly initialized).
 * Returns true when applied cleanly, false if shapes no longer match.
 */
export function applyInheritedWeights(freshBrain, snapshot) {
  try {
    if (!freshBrain?.net || !snapshot || snapshot.arch !== 'dueling' || snapshot.kind !== 'top-weights') return false;
    if (!Array.isArray(snapshot.sizes) || snapshot.sizes.length !== freshBrain.net.sizes.length) return false;
    for (let i = 0; i < snapshot.sizes.length; i++) if (snapshot.sizes[i] !== freshBrain.net.sizes[i]) return false;
    const decodeIdx = text => {
      const f = fromBase64(text);
      return new Uint32Array(f.buffer, f.byteOffset, f.byteLength / 4);
    };
    for (let i = 0; i < freshBrain.net.layers.length; i++) {
      const dst = freshBrain.net.layers[i];
      const src = snapshot.layers[i];
      for (const key of ['W', 'b']) {
        const idx = decodeIdx(src[key].idx);
        const val = fromBase64(src[key].val);
        if (idx.length !== val.length) return false;
        for (let k = 0; k < idx.length; k++) {
          if (idx[k] < dst[key].length) dst[key][idx[k]] = val[k];
        }
      }
    }
    freshBrain.target = cloneNet(freshBrain.net);
    freshBrain.opt = createAdam(freshBrain.net);
    freshBrain.trainSteps = Math.max(1, freshBrain.trainSteps || 0);
    return true;
  } catch {
    return false;
  }
}
