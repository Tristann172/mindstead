// Bot riêng của từng người chơi ở Đấu Trường Cổ Vật.
//
// Mỗi người có MỘT con bot đang dùng (và tủ cất tối đa SHELF_MAX bot cũ, xem server/arena-room.mjs): một lối đánh, một binh khí phụ (Đấm bốc / Vật / Kiếm / Cung) và một bộ não DQN riêng, lúc đầu chép từ não chung
// của lối đánh đó (hoặc tự học luật đơn giản nếu chưa có não chung). Người chơi dạy bot qua các BUỔI TẬP; mỗi bot chỉ có
// LESSON_LIMIT buổi tập, nên phải chọn dạy gì. Bot học NGAY TRONG TRẬN (học tăng cường từng đòn), kết quả chỉ được giữ khi
// buổi tập xong (đánh trên bản sao rồi mới chép vào).
//
// Ba kiểu buổi tập (LESSON_MODES):
//   copy  — Dạy theo tay: người chơi tự đánh với máy, bot nhìn và bắt chước từng bước (đi, né, đỡ, ra đòn). Bot giống người dạy.
//   spar  — Đấu tập: người chơi đánh với chính bot của mình; bot học ngay trong trận từ thắng thua với người.
//   drill — Tự luyện: bot tự đánh DRILL_MATCHES trận nhanh với máy của lối đánh người chơi chọn (người chơi không cần đánh).
//           Gộp được nhiều buổi một lần (count, tối đa DRILL_BATCH_MAX và số buổi còn lại).
// Mỗi buổi chọn một bài tập (FOCUSES): Cân bằng / Tấn công / Phòng thủ / Săn cổ vật. Bài tập đổi cách chấm thưởng, nên
// bot dạy kiểu nào sẽ có tính cách kiểu đó.
//
// Thuần JS, không DOM, không ghi file: máy chủ (server/arena-room.mjs) lo lưu.
import { imitateSoftmax, serializeBrain, deserializeBrain } from './dqn.mjs';
import { STYLES, STYLE_IDS, WEAPONS, ARENA_MAP_IDS, TICK_SECONDS, foeOf, dist, isBusy, createArena, stepArena } from './arena.mjs';
import {
  ARENA_ACTIONS, N_INPUTS, N_ACTIONS, DEFAULT_REWARD_WEIGHTS,
  featuresOf, maskOf, nearestRelic, newArenaBrain, createArenaController, playArenaMatch,
} from './arena-brain.mjs';

export const MYBOT_VERSION = 3; // 3: hệ võ hiệp (võ học, khí công, đổi binh khí, thế)
export const LESSON_LIMIT = 30;
export const DRILL_MATCHES = 6;
export const DRILL_BATCH_MAX = 10; // tự luyện gộp tối đa chừng này buổi một lần
export const DRILL_MATCH_SECONDS = 75; // trận tự luyện ngắn hơn trận thật cho nhanh
export const DRILL_TEACHER = 0.1; // tự luyện: tỉ lệ lần chọn làm theo luật đơn giản của lối đánh (neo, chống trôi về chỉ lùi)
export const DRILL_ANCHOR_STEPS = 15; // số lượt ôn mẫu luật đơn giản sau mỗi trận tự luyện
export const MIN_LESSON_SECONDS = 20; // buổi tập ngắn hơn chừng này (thoát sớm) thì không tính, bot không đổi
export const NAME_MAX = 20;

export const LESSON_MODES = {
  copy: { id: 'copy', icon: '🪞', name: 'Dạy theo tay', blurb: 'Bạn tự đánh với máy, bot đứng xem và bắt chước từng bước đi, cú né, đòn đánh của bạn.' },
  spar: { id: 'spar', icon: '🥋', name: 'Đấu tập', blurb: 'Bạn đánh với chính bot của mình. Bot học ngay trong trận: đòn nào làm bạn đau thì nó dùng nhiều hơn.' },
  drill: { id: 'drill', icon: '⚙️', name: 'Tự luyện', blurb: `Mỗi buổi bot tự đánh ${DRILL_MATCHES} trận nhanh với máy theo lối đánh bạn chọn. Bạn không cần đánh, và chọn học nhiều buổi một lần được (tối đa ${DRILL_BATCH_MAX}).` },
};
export const LESSON_MODE_IDS = Object.keys(LESSON_MODES);

export const FOCUSES = {
  balanced: { id: 'balanced', icon: '⚖️', name: 'Cân bằng', blurb: 'Thưởng đều cho đánh trúng, giữ máu và giữ cổ vật.', weights: {} },
  attack: { id: 'attack', icon: '🔥', name: 'Tấn công', blurb: 'Thưởng nhiều cho đánh trúng và hạ gục, ít ngại bị đánh.', weights: { dealt: 1.8, taken: 0.6, ko: 5, engage: 1.5, idle: 2.5 } },
  defense: { id: 'defense', icon: '🛡️', name: 'Phòng thủ', blurb: 'Phạt nặng khi bị đánh trúng hay bị gục: bot học đỡ, né, giữ khoảng cách.', weights: { dealt: 0.8, taken: 2, death: 5, idle: 0.3, engage: 0.6 } },
  relic: { id: 'relic', icon: '🏺', name: 'Săn cổ vật', blurb: 'Thưởng nhiều cho nhặt và giữ cổ vật, giữ đủ 7 càng lâu càng tốt.', weights: { relic: 1.5, hold: 6 } },
};
export const FOCUS_IDS = Object.keys(FOCUSES);

export const pickFocus = f => (FOCUSES[f] ? f : 'balanced');
export const rewardWeightsOf = focus => ({ ...DEFAULT_REWARD_WEIGHTS, ...FOCUSES[pickFocus(focus)].weights });

export function cleanBotName(name, fallback) {
  const s = String(name ?? '').normalize('NFC').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, NAME_MAX);
  return s || fallback;
}

const lcg = seed => {
  let r = (seed * 2654435761) >>> 0;
  return () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
};

// ---------- não ----------

/** Bản sao độc lập của một não (chỉ trọng số; bộ nhớ trải nghiệm làm lại từ đầu). */
export function cloneArenaBrain(brain) {
  return deserializeBrain(serializeBrain(brain), N_INPUTS, N_ACTIONS);
}

/**
 * Não ban đầu cho bot mới: chép từ não chung của lối đánh (baseBrain) nếu có; không thì tạo não mới và cho nó học theo
 * luật đơn giản của lối đánh qua `matches` trận mẫu (vài giây).
 */
export function bootstrapBotBrain(style, baseBrain = null, opts = {}) {
  return runJob(createBootstrapJob(style, baseBrain, opts));
}

/** Như bootstrapBotBrain nhưng chạy dần (job.step). job.result: não. */
export function createBootstrapJob(style, baseBrain = null, { matches = 12, steps = 900, seed = 7 } = {}) {
  const brain = baseBrain ? null : newArenaBrain();
  const demos = [];
  let i = 0, k = 0;
  const rand = lcg(seed);
  const job = {
    progress: { done: 0, total: matches + steps },
    result: null,
    step(budgetMs = 15) {
      if (baseBrain) { job.result = cloneArenaBrain(baseBrain); job.progress.done = job.progress.total; return true; }
      const more = timeLeft(budgetMs);
      while (i < matches) {
        const side = i % 2;
        const styles = [null, null];
        styles[side] = style;
        styles[1 - side] = STYLE_IDS[i % STYLE_IDS.length];
        const brains = [null, null];
        brains[side] = brain;
        const demoArr = [[], []];
        const ctl = createArenaController(brains, { teacher: 1, demos: demoArr, rand: lcg(seed * 31 + i) });
        playArenaMatch(seed * 1000 + i, { styles, map: ARENA_MAP_IDS[i % ARENA_MAP_IDS.length], ctl, matchSeconds: 60 });
        demos.push(...demoArr[side]);
        i += 1;
        job.progress.done = i;
        if (!more()) return false;
      }
      while (k < steps && demos.length) {
        const batch = [];
        for (let j = 0; j < 32; j++) batch.push(demos[Math.floor(rand() * demos.length)]);
        imitateSoftmax(brain, batch);
        k += 1;
        job.progress.done = matches + k;
        if (k % 20 === 0 && !more()) return false;
      }
      job.result = brain;
      return true;
    },
  };
  return job;
}

/** Não dùng cho một buổi tập: bản sao, học nhanh hơn một chút (2 lần luyện mỗi bước). */
export function lessonBrain(brain) {
  const b = cloneArenaBrain(brain);
  b.cfg = { ...b.cfg, trainPerStep: 2, minReplay: 128 };
  return b;
}

// ---------- Dạy theo tay: đoán người chơi đang làm gì ----------

const A = Object.fromEntries(ARENA_ACTIONS.map((a, i) => [a, i]));

/**
 * Đổi điều khiển của người (hướng đi mx, mz; giữ đỡ) thành một hành động của bot (chỉ số trong ARENA_ACTIONS).
 * Dùng cho những lúc người chơi không ra đòn.
 */
export function inferMoveAction(state, f, input) {
  if (input.block) return A.block;
  const len = Math.hypot(input.mx, input.mz);
  if (len < 0.2) return A.wait;
  const mx = input.mx / len, mz = input.mz / len;
  const foe = foeOf(state, f);
  const df = dist(f, foe) || 1;
  const ux = (foe.x - f.x) / df, uz = (foe.z - f.z) / df;
  const toFoe = mx * ux + mz * uz;
  const rel = nearestRelic(state, f);
  if (rel && rel.d > 0.01) {
    const toRelic = (mx * (rel.r.x - f.x) + mz * (rel.r.z - f.z)) / rel.d;
    if (toRelic > 0.9 && toRelic > toFoe + 0.1) return A.relic;
  }
  if (foe.ko) return rel ? A.relic : A.approach;
  if (toFoe > 0.5) return A.approach;
  if (toFoe < -0.5) return A.retreat;
  // Bên trái khi nhìn về đối thủ: (uz, −ux), như actionInput.
  return mx * uz - mz * ux > 0 ? A.strafeL : A.strafeR;
}

/**
 * Ghi lại người chơi ở phía `side` làm gì để bot bắt chước.
 * Gọi before(state) trước bước mô phỏng và after(state) sau bước đó (mỗi tick 0,05 giây).
 * - Lúc người chơi ra đòn / né: ghi đòn đó, với tình huống ngay trước khi ra đòn.
 * - Lúc rảnh: cứ mỗi `every` giây ghi một mẫu đi lại / đỡ / đứng.
 * samples: [{ x, action, mask, t }] dùng cho imitateSoftmax().
 */
export function createTeachRecorder(side, { every = 0.15, cap = 4000 } = {}) {
  const samples = [];
  let prev = null; // { x, mask, act } tình huống lúc rảnh gần nhất
  let moveT = 0, clock = 0;
  const push = (x, action, mask) => {
    if (!mask[action]) return null;
    if (samples.length >= cap) samples.splice(0, 1);
    const s = { x, action, mask, t: clock };
    samples.push(s);
    return s;
  };
  // Mẫu đi lại ngay trước một cú đánh (LEAD_IN giây) là lúc người đang "định đánh": đổi nhãn thành cú đánh đó
  // (nếu lúc ấy đã đánh được), để bot học được thời điểm ra đòn chứ không chỉ học bước tiến tới.
  const LEAD_IN = 0.35;
  const LEAD_FROM = new Set([A.approach, A.wait, A.strafeL, A.strafeR, A.relic]);
  return {
    samples,
    before(state) {
      const f = state.fighters[side];
      if (state.finished || isBusy(f)) { prev = null; return; }
      clock += TICK_SECONDS;
      prev = { x: featuresOf(state, f), mask: maskOf(state, f), act: f.act, weapon: f.weapon };
      moveT -= TICK_SECONDS;
      if (moveT <= 0) {
        moveT = every;
        push(prev.x, inferMoveAction(state, f, f.input), prev.mask);
      }
    },
    after(state) {
      const f = state.fighters[side];
      const a = f.act;
      if (prev && f.weapon !== prev.weapon) { push(prev.x, A.swap, prev.mask); prev = null; return; }
      if (!prev || !a || a === prev.act || a.age > TICK_SECONDS * 1.5) return;
      let action = null;
      if (a.kind === 'light' || a.kind === 'kick') action = A.light;
      else if (a.kind === 'heavy') action = A.heavy;
      else if (a.kind === 'skill') action = A.skill;
      else if (a.kind === 'art') action = A.art;
      else if (a.kind === 'dodge') {
        const foe = foeOf(state, f);
        const df = dist(f, foe) || 1;
        action = (a.dx * (foe.x - f.x) + a.dz * (foe.z - f.z)) / df > 0.3 ? A.dodgeIn : A.dodgeOut;
      }
      if (action !== null && push(prev.x, action, prev.mask) && action !== A.dodgeOut) {
        for (let i = samples.length - 2; i >= 0 && clock - samples[i].t <= LEAD_IN; i--) {
          const s = samples[i];
          if (LEAD_FROM.has(s.action) && s.mask[action]) s.action = action;
        }
      }
      prev = null;
    },
  };
}

/** Cho bot học theo các mẫu đã ghi. Trả về { samples, agree } (agree: tỉ lệ bot đã chọn giống người lúc cuối). */
export function applyCopyLesson(brain, samples, opts = {}) {
  return runJob(createCopyJob(brain, samples, opts));
}

/** Như applyCopyLesson nhưng chạy dần (job.step). */
export function createCopyJob(brain, samples, { steps = null, seed = 11 } = {}) {
  const n = samples.length ? steps ?? Math.min(600, Math.max(80, samples.length)) : 0;
  const rand = lcg(seed);
  // Cân lại mẫu: người chơi đi lại nhiều hơn ra đòn rất nhiều (mỗi 0,15 giây một mẫu đi, mỗi cú đánh chỉ một mẫu), nếu
  // học y nguyên thì bot chỉ học đi lại. Hành động hiếm được tính nặng hơn (1/căn bậc hai tần suất), đòn đánh / né thêm ×1,5.
  const freq = new Array(N_ACTIONS).fill(0);
  for (const s of samples) freq[s.action] += 1;
  const strike = new Set([A.light, A.heavy, A.dodgeIn, A.dodgeOut]);
  const weighted = samples.map(s => ({ ...s, weight: (strike.has(s.action) ? 1.5 : 1) / Math.sqrt(freq[s.action] / samples.length) }));
  let k = 0, agree = null;
  const job = {
    progress: { done: 0, total: n },
    result: null,
    step(budgetMs = 15) {
      const more = timeLeft(budgetMs);
      while (k < n) {
        const batch = [];
        for (let j = 0; j < 32; j++) batch.push(weighted[Math.floor(rand() * weighted.length)]);
        agree = imitateSoftmax(brain, batch, { lr: brain.cfg.lr * 2 });
        k += 1;
        job.progress.done = k;
        if (k % 5 === 0 && !more()) return false;
      }
      job.result = { samples: samples.length, agree: agree === null ? null : Math.round(agree * 100) / 100 };
      return true;
    },
  };
  return job;
}

// ---------- Tự luyện ----------

/**
 * Việc chạy dần (để máy chủ không bị khựng): job.step(budgetMs) chạy tới khi hết `budgetMs` mili giây rồi trả về true nếu xong.
 * job.progress: { done, total }; job.result khi xong.
 */
function timeLeft(budgetMs) {
  const end = Date.now() + budgetMs;
  return () => Date.now() < end;
}

/**
 * Tự luyện: bot (não `brain`, sửa trực tiếp; truyền bản sao từ lessonBrain) đánh `matches` trận với máy lối `foeStyle`,
 * đổi phía mỗi trận. weapon2 / unlocks: binh khí phụ và chiêu đã mở của bot (theo bậc của chủ); máy đối thủ dùng cùng
 * chiêu đã mở cho công bằng. result: { matches, wins, draws, dealt, taken } (trung bình dealt / taken mỗi trận).
 */
export function createDrillJob(brain, style, {
  foeStyle, map = null, focus = 'balanced', matches = DRILL_MATCHES, seed = 1, weapon2 = null, unlocks = undefined, matchSeconds = DRILL_MATCH_SECONDS,
} = {}) {
  const fs = STYLES[foeStyle] ? foeStyle : null;
  const res = { matches, wins: 0, draws: 0, dealt: 0, taken: 0 };
  let i = 0, cur = null;
  // Neo: DRILL_TEACHER số lần chọn làm theo luật đơn giản của lối đánh và ôn lại các mẫu đó sau mỗi trận, để não tự luyện
  // không trôi dần về "chỉ lùi / đứng" (lỗi gặp thật: 29 buổi tự luyện, bot chỉ còn lùi 75%, đứng 19%).
  const demos = [];
  const anchorRand = lcg(seed * 13 + 5);
  const job = {
    progress: { done: 0, total: matches },
    result: null,
    step(budgetMs = 15) {
      const more = timeLeft(budgetMs);
      while (i < matches) {
        if (!cur) {
          const side = i % 2;
          const styles = [null, null];
          styles[side] = style;
          styles[1 - side] = fs || STYLE_IDS[(seed + i) % STYLE_IDS.length];
          const brains = [null, null];
          brains[side] = brain;
          const learn = [false, false];
          learn[side] = true;
          const mapId = ARENA_MAP_IDS.includes(map) ? map : ARENA_MAP_IDS[i % ARENA_MAP_IDS.length];
          const s = (seed * 7919 + i) >>> 0;
          cur = {
            side,
            state: createArena({ seed: s, map: mapId, matchSeconds, players: styles.map((st, k) => ({ style: st, bot: true, unlocks, weapon2: k === side ? weapon2 : null })) }),
            demoArr: [[], []],
          };
          cur.ctl = createArenaController(brains, {
            learn, epsilon: 0.08, rand: lcg(s), rewardWeights: rewardWeightsOf(focus), teacher: DRILL_TEACHER, demos: cur.demoArr,
          });
        }
        const { state, ctl, side } = cur;
        while (!state.finished) {
          for (let k = 0; k < 20 && !state.finished; k++) {
            ctl.step(state, TICK_SECONDS);
            stepArena(state, TICK_SECONDS);
          }
          if (!more()) return false;
        }
        ctl.finish(state);
        demos.push(...cur.demoArr[side]);
        if (demos.length > 6000) demos.splice(0, demos.length - 6000);
        if (demos.length >= 64) {
          for (let k = 0; k < DRILL_ANCHOR_STEPS; k++) {
            const batch = [];
            for (let j = 0; j < 32; j++) batch.push(demos[Math.floor(anchorRand() * demos.length)]);
            imitateSoftmax(brain, batch);
          }
        }
        const f = state.fighters[side];
        if (state.winner === side) res.wins += 1;
        else if (state.winner === 'draw') res.draws += 1;
        res.dealt += f.stats.dealt / matches;
        res.taken += f.stats.taken / matches;
        cur = null;
        i += 1;
        job.progress.done = i;
        if (!more()) break;
      }
      if (i < matches) return false;
      res.dealt = Math.round(res.dealt);
      res.taken = Math.round(res.taken);
      job.result = res;
      return true;
    },
  };
  return job;
}

// ---------- Sửa bot đã bị "chỉ lùi" ----------

/** Bot có tính cách thụ động quá (lùi + đứng + đỡ chiếm từ chừng này trở lên) thì coi là đã hỏng. */
export const PASSIVE_LIMIT = 0.6;
export const isPassiveProfile = p => Boolean(p?.mix) && (p.mix.retreat || 0) + (p.mix.wait || 0) + (p.mix.block || 0) >= PASSIVE_LIMIT;

/**
 * Sửa não bot đã trôi về "chỉ lùi": cho nó xem `matches` trận mẫu đánh theo luật đơn giản của lối đánh (cùng binh khí phụ,
 * cùng chiêu đã mở) rồi ôn `steps` lượt. Giữ lại phần đã học (không làm não mới). brain bị sửa trực tiếp; job.result: brain.
 */
export function createRepairJob(brain, style, { weapon2 = null, unlocks = undefined, matches = 8, steps = 300, seed = 3 } = {}) {
  const demos = [];
  const rand = lcg(seed);
  let i = 0, k = 0;
  const job = {
    progress: { done: 0, total: matches + steps },
    result: null,
    step(budgetMs = 15) {
      const more = timeLeft(budgetMs);
      while (i < matches) {
        const side = i % 2;
        const s = (seed * 7919 + i) >>> 0;
        const brains = [null, null];
        brains[side] = brain;
        const demoArr = [[], []];
        const ctl = createArenaController(brains, { sides: [side], teacher: 1, demos: demoArr, rand: lcg(s), guard: false });
        const foeCtl = createArenaController([null, null], { sides: [1 - side], rand: lcg(s + 1) });
        const styles = [null, null];
        styles[side] = style;
        styles[1 - side] = STYLE_IDS[i % STYLE_IDS.length];
        const state = createArena({
          seed: s, map: ARENA_MAP_IDS[i % ARENA_MAP_IDS.length], matchSeconds: DRILL_MATCH_SECONDS,
          players: styles.map((st, j) => ({ style: st, bot: true, unlocks, weapon2: j === side ? weapon2 : null })),
        });
        while (!state.finished) {
          ctl.step(state, TICK_SECONDS);
          foeCtl.step(state, TICK_SECONDS);
          stepArena(state, TICK_SECONDS);
        }
        demos.push(...demoArr[side]);
        i += 1;
        job.progress.done = i;
        if (!more()) return false;
      }
      while (k < steps && demos.length) {
        const batch = [];
        for (let j = 0; j < 32; j++) batch.push(demos[Math.floor(rand() * demos.length)]);
        imitateSoftmax(brain, batch, { lr: brain.cfg.lr * 2 });
        k += 1;
        job.progress.done = matches + k;
        if (k % 20 === 0 && !more()) return false;
      }
      job.result = brain;
      return true;
    },
  };
  return job;
}

/**
 * Trả lại lượt học của các buổi tự luyện hỏng (do lỗi bot trôi về chỉ lùi: không thắng trận nào và gây chưa tới 1/3 số máu
 * nhận). Đánh dấu refunded để không trả hai lần. Trả về số lượt đã trả.
 */
export function refundBrokenDrills(rec) {
  let n = 0;
  for (const l of rec.lessons) {
    const r = l.result;
    if (l.mode !== 'drill' || l.refunded || !r || r.wins > 0 || r.dealt * 3 >= r.taken) continue;
    l.refunded = true;
    n += l.count || 1;
  }
  n = Math.min(n, rec.lessonsUsed);
  rec.lessonsUsed -= n;
  return n;
}

/** Chạy hết một job ngay (test / công cụ). */
export function runJob(job) {
  while (!job.step(1e9));
  return job.result;
}

// ---------- Tính cách: bot hay làm gì ----------

/**
 * Cho bot đánh vài trận ngắn với máy (không học) và đếm nó hay chọn hành động nào.
 * Trả về { mix: { approach: 0.21, ... } (tỉ lệ, tổng = 1), top: ['approach', 'light', 'block'] }.
 */
export function profileBot(brain, style, { matches = 2, seed = 4242, matchSeconds = 45 } = {}) {
  const counts = new Array(N_ACTIONS).fill(0);
  let total = 0;
  for (let i = 0; i < matches; i++) {
    const side = i % 2;
    const styles = [null, null];
    styles[side] = style;
    styles[1 - side] = STYLE_IDS[(i + 1) % STYLE_IDS.length];
    const brains = [null, null];
    brains[side] = brain;
    const ctl = createArenaController(brains, { sides: [side], epsilon: 0, rand: lcg(seed + i) });
    const foeCtl = createArenaController([null, null], { sides: [1 - side], rand: lcg(seed * 3 + i) });
    const state = createArena({ seed: seed + i, map: ARENA_MAP_IDS[i % ARENA_MAP_IDS.length], matchSeconds, players: styles.map(st => ({ style: st, bot: true })) });
    let seen = 0;
    while (!state.finished) {
      ctl.step(state, TICK_SECONDS);
      foeCtl.step(state, TICK_SECONDS);
      if (ctl.decisions !== seen) {
        seen = ctl.decisions;
        counts[ARENA_ACTIONS.indexOf(ctl.actionOf(side))] += 1;
        total += 1;
      }
      stepArena(state, TICK_SECONDS);
    }
  }
  const mix = {};
  ARENA_ACTIONS.forEach((a, i) => { mix[a] = total ? Math.round((counts[i] / total) * 100) / 100 : 0; });
  const top = ARENA_ACTIONS.filter(a => a !== 'wait' || mix.wait > 0.3).sort((a, b) => mix[b] - mix[a]).slice(0, 3);
  return { mix, top };
}

// ---------- hồ sơ bot ----------

/** Hồ sơ bot mới (chưa có não: máy chủ gắn não vào `brain`). */
export function newBotRecord({ ownerId, ownerName, style, name, weapon2 = null }) {
  const st = STYLES[style] ? style : STYLE_IDS[0];
  return {
    version: MYBOT_VERSION,
    ownerId: String(ownerId),
    ownerName: String(ownerName || '').slice(0, 24),
    name: cleanBotName(name, `Bot của ${ownerName || 'tôi'}`),
    style: st,
    // Binh khí phụ (null = mặc định của lối). Máy chủ kiểm tra chủ bot đã mở khoá binh khí này chưa.
    weapon2: WEAPONS[weapon2] && weapon2 !== st ? weapon2 : null,
    lessonsUsed: 0,
    lessonLimit: LESSON_LIMIT,
    lessons: [], // [{ mode, focus, foeStyle?, at, result }] mới nhất ở cuối
    record: { wins: 0, losses: 0, draws: 0 }, // trận thật với người khác (không tính buổi tập)
    profile: null, // kết quả profileBot sau buổi tập gần nhất
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    brain: null,
  };
}

export const lessonsLeft = rec => Math.max(0, rec.lessonLimit - rec.lessonsUsed);

/** Ghi buổi tập đã xong vào hồ sơ (tốn `count` lượt; tự luyện gộp nhiều buổi ghi thành một dòng có `count`). */
export function recordLesson(rec, { mode, focus, foeStyle = null, result = null, count = 1 }) {
  const n = Math.max(1, Math.min(lessonsLeft(rec) || 1, Math.floor(count) || 1));
  rec.lessonsUsed += n;
  rec.lessons.push({ mode, focus: pickFocus(focus), foeStyle, at: new Date().toISOString(), result, ...(n > 1 ? { count: n } : {}) });
  if (rec.lessons.length > LESSON_LIMIT) rec.lessons.splice(0, rec.lessons.length - LESSON_LIMIT);
  rec.updatedAt = new Date().toISOString();
}

/** Thông tin bot gửi cho client (không có não). */
export function botSummary(rec, { busy = null } = {}) {
  if (!rec) return null;
  const focusCount = Object.fromEntries(FOCUS_IDS.map(id => [id, 0]));
  const modeCount = Object.fromEntries(LESSON_MODE_IDS.map(id => [id, 0]));
  for (const l of rec.lessons) {
    if (l.refunded) continue; // buổi hỏng đã trả lượt
    if (focusCount[l.focus] !== undefined) focusCount[l.focus] += l.count || 1;
    if (modeCount[l.mode] !== undefined) modeCount[l.mode] += l.count || 1;
  }
  return {
    ownerId: rec.ownerId, ownerName: rec.ownerName, name: rec.name, style: rec.style, weapon2: rec.weapon2 || null,
    lessonsUsed: rec.lessonsUsed, lessonLimit: rec.lessonLimit, lessonsLeft: lessonsLeft(rec),
    lessons: rec.lessons.slice(-10), focusCount, modeCount,
    record: { ...rec.record }, profile: rec.profile, createdAt: rec.createdAt, updatedAt: rec.updatedAt,
    repairedAt: rec.repairedAt || null, // ISO: lúc máy chủ sửa bot bị trôi về chỉ lùi (null: chưa từng sửa)
    busy, // null | { mode, focus, done?, total? } buổi tập đang chạy
  };
}

/** Lưu ra JSON (máy chủ ghi file). */
export function saveBotRecord(rec, brain) {
  return { ...rec, brain: serializeBrain(brain) };
}

/**
 * Đọc từ JSON. Trả về { rec, brain, upgraded } hoặc null nếu hỏng.
 * Bot của phiên bản não cũ (não nhỏ hơn, ít ô đầu vào hơn) không dùng tiếp được: giữ tên, lối đánh, thành tích, trả lại
 * đủ lượt học, brain = null và upgraded = true (máy chủ làm não mới cho nó).
 */
export function loadBotRecord(data) {
  if (!data || !STYLES[data.style] || data.ownerId === undefined) return null;
  const base = newBotRecord({ ownerId: data.ownerId, ownerName: data.ownerName, style: data.style, name: data.name, weapon2: data.weapon2 });
  const brain = data.version === MYBOT_VERSION ? deserializeBrain(data.brain, N_INPUTS, N_ACTIONS) : null;
  if (brain) return { rec: { ...base, ...data, brain: null }, brain, upgraded: false };
  const rec = {
    ...base,
    record: { ...base.record, ...(data.record || {}) },
    createdAt: data.createdAt || base.createdAt,
    upgradedFrom: data.version ?? null, // đã nâng cấp não: lượt học được trả lại
  };
  return { rec, brain: null, upgraded: true };
}
