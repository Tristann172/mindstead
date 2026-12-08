// Bộ não của Phụ tá trong Đấu Làng: một mạng DQN (shared/dqn.mjs) chọn việc cho Phụ tá khi lệnh là "Tự quyết".
//
// - Đầu vào: những gì một người ra lệnh nhìn thấy (kho, nhà, tháp, Đền Cổ, sói, giờ, thiên tai, việc đang làm của
//   mình và của Phụ tá kia). Toạ độ được lật cho đội 1 nên một bộ não dùng được cho cả hai bên.
// - Hành động: một trong TASKS (Lấy nước, Hái quả, Đốn gỗ, Cắt lau, Tìm cổ vật, Giữ tháp, Canh trại, Đặt bẫy).
// - Phần thưởng sau mỗi lần chọn (mỗi DECIDE_SECONDS giây): chênh lệch Uy tín hai bên tăng thêm bao nhiêu,
//   cộng một ít cho đồ mang về trại khi kho đang thiếu thứ đó, trừ khi Phụ tá gục. Hết trận: thắng +10, thua −10.
// - Không dùng não của thế giới chung: hai chế độ nhìn và làm những việc khác hẳn nhau.
//
// Dùng: const ctl = createAutoController(brain, { learn, epsilon }); mỗi bước: ctl.step(state, dt); hết trận: ctl.finish(state).
import { createBrain, predictQ, remember, imitate, serializeBrain, deserializeBrain } from './dqn.mjs';
import {
  TASKS, DECIDE_SECONDS, HOUSE_LEVELS, MATCH_SECONDS, WIN_POINTS, CARD_IDS, DAY_LENGTH, TICK_SECONDS,
  heuristicTask, trapCost, trapProblem, trapSpotsOf, baseOf, createDuel, stepDuel, botThink,
} from './duel.mjs';

export const BRAIN_VERSION = 1;
const STOCK_KEYS = ['water', 'food', 'wood', 'reeds', 'relic'];
const EVENTS = ['storm', 'drought', 'fog'];

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const onehot = (list, v) => list.map(k => (k === v ? 1 : 0));

/** Số ô đầu vào. Đổi danh sách bên dưới thì não cũ không dùng được nữa (tăng BRAIN_VERSION). */
export const N_INPUTS = 5 + 3 + 1 + 4 + 2 + 3 + 2 + 4 + 1 + 2 + 3 + 2 + 3 + TASKS.length * 2 + CARD_IDS.length;
export const N_ACTIONS = TASKS.length;

export function featuresOf(state, u) {
  const t = state.teams[u.team], foe = state.teams[1 - u.team];
  const cost = HOUSE_LEVELS[t.house]?.cost || {};
  const base = baseOf(u.team);
  const mate = state.units.find(x => x.team === u.team && x.role === 'helper' && x !== u);
  const mySide = tw => (u.team === 0 ? tw.progress <= 0 : tw.progress >= 0);
  const towers = state.towers.flatMap(tw => [
    tw.owner === u.team ? 1 : tw.owner === null ? 0 : -1,
    (mySide(tw) ? 1 : -1) * Math.abs(tw.progress) / 100,
  ]);
  const shrine = state.nodes.find(n => n.kind === 'relic');
  const enemiesHome = state.units.filter(x => x.team !== u.team && !x.down && dist(x, base) <= base.radius + 4).length;
  const raided = state.units.some(x => x.team !== u.team && x.action === 'raid') ? 1 : 0;
  let wolfD = 1;
  for (const w of state.wolves) wolfD = Math.min(wolfD, dist(w, u) / 40);
  const myTraps = state.traps.filter(x => x.team === u.team).length;
  const canTrap = trapSpotsOf(u.team).some(p => !trapProblem(state, u.team, p.x, p.z)) ? 1 : 0;
  const day = (state.time % DAY_LENGTH) / DAY_LENGTH;
  return [
    ...STOCK_KEYS.map(k => Math.min(2, (t.stock[k] || 0) / 15)),
    Math.min(1, Math.max(0, (cost.wood || 0) - t.stock.wood) / 14),
    Math.min(1, Math.max(0, (cost.reeds || 0) - t.stock.reeds) / 8),
    Math.max(0, (cost.relic || 0) - t.stock.relic),
    t.house / 3,
    u.food / 100, u.water / 100, u.warmth / 100, u.health / 100,
    u.carry.n / 8, Math.min(1, dist(u, base) / 80),
    state.time / MATCH_SECONDS, state.night ? 1 : 0, day,
    Math.max(-1, Math.min(1, (t.score - foe.score) / 50)), t.score / WIN_POINTS,
    ...towers,
    shrine.amount / shrine.maximum,
    Math.min(1, enemiesHome / 2), raided,
    Math.min(1, state.wolves.length / 4), wolfD, state.wolves.some(w => w.target === u.id) ? 1 : 0,
    myTraps / 3, canTrap,
    ...EVENTS.map(e => (state.event?.type === e ? 1 : state.forecast?.type === e ? 0.5 : 0)),
    ...onehot(TASKS, u.task),
    ...onehot(TASKS, mate?.task ?? null),
    ...onehot(CARD_IDS, t.card),
  ];
}

/** Việc nào được chọn lúc này. */
export function maskOf(state, u) {
  const nodeLeft = kind => state.nodes.some(n => n.kind === kind && n.amount >= 1) || state.loot.some(p => p.kind === kind);
  return TASKS.map(task => {
    if (task === 'trap') return state.teams[u.team].stock.wood >= trapCost(state, u.team) && trapSpotsOf(u.team).some(p => !trapProblem(state, u.team, p.x, p.z));
    if (['water', 'food', 'wood', 'reeds', 'relic'].includes(task)) return nodeLeft(task);
    return true;
  });
}

export function newDuelBrain() {
  // Mạng nhỏ hơn não thế giới chung: ít đầu vào, ít việc, và học nhanh hơn.
  return createBrain(N_INPUTS, N_ACTIONS, { hidden: [64, 48], gamma: 0.9, replaySize: 20000, minReplay: 256, trainPerStep: 1, lr: 0.0007 });
}

export function saveDuelBrain(brain, meta = {}) {
  return { version: BRAIN_VERSION, inputs: N_INPUTS, actions: N_ACTIONS, ...meta, brain: serializeBrain(brain) };
}

export function loadDuelBrain(data) {
  if (!data || data.version !== BRAIN_VERSION || data.inputs !== N_INPUTS || data.actions !== N_ACTIONS) return null;
  return deserializeBrain(data.brain, N_INPUTS, N_ACTIONS);
}

const USEFUL_BELOW = 12; // kho dưới mức này thì đồ mang về được thưởng thêm

/**
 * Điều khiển tất cả Phụ tá đang để Tự quyết trong một trận.
 * opts.learn: học từ trận này. opts.epsilon: tỉ lệ thử việc ngẫu nhiên. opts.teams: chỉ lo những đội này (mặc định cả hai).
 * opts.teacher / opts.demos: xem bên dưới.
 * opts.rand: hàm ngẫu nhiên (mặc định Math.random).
 */
export function createAutoController(brain, opts = {}) {
  const learn = Boolean(opts.learn);
  const epsilon = opts.epsilon ?? 0.05;
  const teacher = opts.teacher ?? 0; // tỉ lệ làm theo luật đơn giản (lúc mới luyện); mẫu ghi vào opts.demos
  const rand = opts.rand || Math.random;
  const teams = opts.teams || [0, 1];
  const pending = new Map(); // unit.id → { x, action, diff, delivered, knocks, stockBefore }
  let decisions = 0;

  const diffOf = (state, team) => state.teams[team].score - state.teams[1 - team].score;

  function rewardSince(state, u, p) {
    let r = (diffOf(state, u.team) - p.diff) * 1;
    const got = (u.delivered || 0) - p.delivered;
    if (got > 0 && p.kind) r += got * ((p.stockBefore[p.kind] ?? 99) < USEFUL_BELOW ? 0.25 : 0.05);
    if ((u.knocks || 0) > p.knocks) r -= 5;
    return r;
  }

  function choose(state, u, x, mask) {
    if (!brain) return TASKS.indexOf(heuristicTask(state, u));
    const allowed = mask.map((m, i) => (m ? i : -1)).filter(i => i >= 0);
    if (!allowed.length) return TASKS.indexOf('guard');
    if (teacher > 0 && rand() < teacher) {
      // Học theo luật đơn giản: làm theo nó và ghi lại làm mẫu.
      const h = TASKS.indexOf(heuristicTask(state, u));
      if (mask[h]) { opts.demos?.push({ x: Float32Array.from(x), action: h, mask }); return h; }
    }
    if (rand() < epsilon) {
      // Thử việc khác: nửa số lần theo luật đơn giản, nửa ngẫu nhiên.
      const h = TASKS.indexOf(heuristicTask(state, u));
      return rand() < 0.5 && mask[h] ? h : allowed[Math.floor(rand() * allowed.length)];
    }
    const q = predictQ(brain, x);
    let best = allowed[0];
    for (const i of allowed) if (q[i] > q[best]) best = i;
    return best;
  }

  function decide(state, u) {
    const x = featuresOf(state, u);
    const mask = maskOf(state, u);
    const prev = pending.get(u.id);
    if (prev && learn && brain) remember(brain, prev.x, prev.action, rewardSince(state, u, prev), x, mask, false);
    const action = choose(state, u, x, mask);
    u.task = TASKS[action];
    const t = state.teams[u.team];
    pending.set(u.id, {
      x, action, diff: diffOf(state, u.team), delivered: u.delivered || 0, knocks: u.knocks || 0,
      kind: ['water', 'food', 'wood', 'reeds', 'relic'].includes(u.task) ? u.task : null, stockBefore: { ...t.stock },
    });
    decisions += 1;
  }

  return {
    get decisions() { return decisions; },
    step(state, dt) {
      if (state.finished) return;
      for (const u of state.units) {
        if (u.role !== 'helper' || !teams.includes(u.team)) continue;
        if (u.order !== 'auto') { pending.delete(u.id); continue; }
        if (u.down) continue;
        u.decideT = (u.decideT || 0) - dt;
        if (u.decideT > 0) continue;
        u.decideT = DECIDE_SECONDS;
        decide(state, u);
      }
    },
    /** Hết trận: ghi lần chọn cuối cùng kèm thưởng thắng / thua. */
    finish(state) {
      if (!learn || !brain) { pending.clear(); return; }
      for (const u of state.units) {
        const p = pending.get(u.id);
        if (!p) continue;
        const end = state.winner === u.team ? 10 : state.winner === 'draw' || state.winner === null ? 0 : -10;
        remember(brain, p.x, p.action, rewardSince(state, u, p) + end, p.x, maskOf(state, u), true);
      }
      pending.clear();
    },
  };
}

// ---------- luyện và đánh giá (dùng cho máy chủ, công cụ tools/duel-train.mjs và test) ----------

const STYLES = ['balanced', 'balanced', 'aggressive', 'greedy'];

/** Một trận máy đấu máy. auto[k]: đội k để Phụ tá Tự quyết. ctl: bộ điều khiển não (hoặc null). */
export function playBotMatch(seed, { styles = ['balanced', 'balanced'], auto = [false, false], ctl = null, cards = [null, null] } = {}) {
  const state = createDuel({ players: [0, 1].map(k => ({ name: `Máy ${k ? 'B' : 'A'}`, bot: true, card: cards[k] })), seed });
  let r = (seed * 2654435761) >>> 0;
  const rand = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  const next = [0, 0];
  while (!state.finished && state.time < MATCH_SECONDS + 1) {
    for (const k of [0, 1]) {
      next[k] -= TICK_SECONDS;
      if (next[k] <= 0) { botThink(state, k, styles[k], { autoHelpers: auto[k] }); next[k] = 0.15 + rand() * 0.3; }
    }
    ctl?.step(state, TICK_SECONDS);
    stepDuel(state, TICK_SECONDS);
  }
  ctl?.finish(state);
  return state;
}

const DEMO_CAP = 40000;

/**
 * Luyện não bằng các trận máy đấu máy, theo 2 giai đoạn:
 *  1. Học theo mẫu (`demoShare` đầu số trận): Phụ tá làm theo luật đơn giản, não vừa học giá trị (DQN) vừa học
 *     bắt chước (imitate). Nhờ vậy não không phải mò từ đầu.
 *  2. Tự tìm cách hay hơn: não tự chọn (thử ngẫu nhiên giảm dần), vẫn ôn lại mẫu cũ một ít để không quên.
 * Nửa số trận hai đội cùng Tự quyết (tự đấu), nửa còn lại đấu với Phụ tá theo kịch bản.
 * onProgress({ done, total, epsilon, teacher, agree, winRate }) gọi mỗi `every` trận;
 * winRate = tỉ lệ thắng của Tự quyết trước kịch bản trong các trận vừa qua; agree = não chọn giống luật bao nhiêu.
 * brain.duelDemos giữ các mẫu để lần luyện sau dùng tiếp (không lưu ra file).
 */
export function trainDuelBrain(brain, { matches = 200, seed = 1, every = 20, onProgress = null, demoShare = 0.35, imitateSteps = 150 } = {}) {
  const demos = (brain.duelDemos ||= []);
  let recent = [], agreeSum = 0, agreeN = 0;
  const demoMatches = Math.round(matches * demoShare);
  for (let i = 0; i < matches; i++) {
    const learning = i < demoMatches;
    const teacher = learning ? 0.9 : 0;
    const epsilon = learning ? 0.1 : Math.max(0.05, 0.25 * (1 - (i - demoMatches) / Math.max(1, (matches - demoMatches) * 0.6)));
    const ctl = createAutoController(brain, { learn: true, epsilon, teacher, demos });
    const styles = [STYLES[i % STYLES.length], STYLES[(i * 3 + 1) % STYLES.length]];
    const auto = i % 2 ? [true, true] : i % 4 === 0 ? [true, false] : [false, true];
    const s = playBotMatch((seed * 100003 + i) >>> 0, { styles, auto, ctl });
    if (demos.length > DEMO_CAP) demos.splice(0, demos.length - DEMO_CAP);
    // Ôn mẫu: nhiều khi đang học theo mẫu, ít hơn khi đã tự chơi.
    const steps = demos.length >= 64 ? (learning ? imitateSteps : Math.round(imitateSteps / 4)) : 0;
    for (let k = 0; k < steps; k++) {
      const batch = [];
      for (let j = 0; j < 32; j++) batch.push(demos[Math.floor(Math.random() * demos.length)]);
      agreeSum += imitate(brain, batch, 1);
      agreeN += 1;
    }
    if (!learning) for (const k of [0, 1]) if (auto[k] && !auto[1 - k]) recent.push(s.winner === k ? 1 : s.winner === 'draw' ? 0.5 : 0);
    if (onProgress && ((i + 1) % every === 0 || i + 1 === matches)) {
      onProgress({ done: i + 1, total: matches, epsilon, teacher, agree: agreeN ? agreeSum / agreeN : null, winRate: recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null });
      recent = []; agreeSum = 0; agreeN = 0;
    }
  }
  return brain;
}

/**
 * So Phụ tá Tự quyết (brain, hoặc luật đơn giản nếu brain = null) với Phụ tá theo kịch bản, cùng lối chơi Thủ lĩnh,
 * đổi bên mỗi trận. Trả về { wins, draws, matches, avgDiff, avgTime, stats }.
 */
export function evaluateDuelBrain(brain, { matches = 20, seed = 900000, style = 'balanced' } = {}) {
  let wins = 0, draws = 0, diff = 0, time = 0;
  const stats = { traps: 0, snares: 0, relics: 0, towerPoints: 0, wolfBites: 0, raids: 0 };
  for (let i = 0; i < matches; i++) {
    const k = i % 2;
    const auto = k ? [false, true] : [true, false];
    const ctl = createAutoController(brain, { learn: false, epsilon: 0, teams: [k] });
    const cards = [CARD_IDS[i % CARD_IDS.length], CARD_IDS[(i + 2) % CARD_IDS.length]];
    const s = playBotMatch(seed + i, { styles: [style, style], auto, ctl, cards });
    if (s.winner === k) wins += 1; else if (s.winner === 'draw') draws += 1;
    diff += s.teams[k].score - s.teams[1 - k].score;
    time += s.time;
    for (const key of Object.keys(stats)) stats[key] += s.teams[k].stats[key] / matches;
  }
  return { wins, draws, matches, avgDiff: diff / matches, avgTime: time / matches, stats };
}
