// Bộ não đánh nhau của Đấu Trường Cổ Vật: mỗi lối đánh (Đấm bốc, Vật, Kiếm, Cung) có MỘT mạng DQN riêng (shared/dqn.mjs),
// vì mỗi lối cần chiến thuật khác hẳn nhau (Cung giữ khoảng cách, Vật áp sát ôm quật, Kiếm chờ gạt đòn…).
//
// - Đầu vào (featuresOf): vị trí mình và đối thủ, khoảng cách so với tầm đòn, hướng mặt, máu, thể lực, đòn đang ra của hai bên,
//   hồi chiêu, cổ vật (mình / đối thủ / trên sân, cổ vật gần nhất), thời gian giữ đủ 7, giờ còn lại, lối đánh của đối thủ,
//   mũi tên đang bay tới, cột gần nhất. Toạ độ lật cho phía 1 nên một não dùng được cho cả hai phía.
// - Hành động (ARENA_ACTIONS): áp sát, lùi, vòng trái, vòng phải, đi nhặt cổ vật, đòn nhẹ, đòn mạnh, đỡ, né ra, né vào, đứng thở.
//   Chọn lại mỗi DECIDE_SECONDS giây khi rảnh (không đang vung đòn / choáng / gục).
// - Thưởng: (sát thương gây ra − sát thương nhận) / 10, chênh lệch cổ vật, hạ gục ±3, tiến độ giữ đủ 7 cổ vật; hết trận ±10.
// - Luyện (trainArenaBrain): đầu tiên bắt chước luật đơn giản của lối đánh đó (heuristicAction) rồi tự đánh để tìm cách hay hơn.
//   Đối thủ khi luyện: luật đơn giản của cả 4 lối đánh, đổi lần lượt.
//
// Dùng sau này cho "gây sự" trong Làng thường: dân làng chọn gây sự thì chuyển sang não đánh nhau của lối đánh hợp nghề.
import { createBrain, predictQ, remember, imitateSoftmax, serializeBrain, deserializeBrain } from './dqn.mjs';
import {
  STYLES, STYLE_IDS, WEAPONS, WEAPON_IDS, BASE_WEAPON_IDS, weaponKind, RELIC_COUNT, STAMINA_MAX, POISE_MAX, TICK_SECONDS, FIGHTER_R, ART,
  mapOf, foeOf, dist, canDo, moveFor, weaponOf, isInvuln, isBusy, createArena, stepArena, applyArenaInput, leaderOf,
} from './arena.mjs';

export const ARENA_BRAIN_VERSION = 3;
export const DECIDE_SECONDS = 0.15;
export const ARENA_ACTIONS = ['approach', 'retreat', 'strafeL', 'strafeR', 'relic', 'light', 'heavy', 'block', 'dodgeOut', 'dodgeIn', 'wait', 'skill', 'art', 'swap'];
export const ACTION_LABELS = {
  approach: 'Áp sát', retreat: 'Lùi', strafeL: 'Vòng trái', strafeR: 'Vòng phải', relic: 'Nhặt cổ vật',
  light: 'Đòn nhẹ', heavy: 'Đòn mạnh', block: 'Đỡ', dodgeOut: 'Né ra', dodgeIn: 'Né vào', wait: 'Đứng thở',
  skill: 'Võ học', art: 'Khí công', swap: 'Đổi binh khí',
};
const A = Object.fromEntries(ARENA_ACTIONS.map((a, i) => [a, i]));
export const N_ACTIONS = ARENA_ACTIONS.length;

const ACT_STATES = ['none', 'block', 'dodge', 'stun', 'windup', 'active', 'recover'];
const actState = f => (!f.act ? 'none' : f.act.kind === 'block' || f.act.kind === 'dodge' || f.act.kind === 'stun' ? f.act.kind : f.act.phase);
const onehot = (list, v) => list.map(k => (k === v ? 1 : 0));

export function nearestRelic(state, f) {
  let best = null, bd = Infinity;
  for (const r of state.relics) {
    if (r.lockId === f.id && r.lockT > 0) continue;
    const d = Math.hypot(r.x - f.x, r.z - f.z);
    if (d < bd) { bd = d; best = r; }
  }
  return best ? { r: best, d: bd } : null;
}

/** Mũi tên của đối thủ đang bay về phía mình (gần nhất), hoặc null. */
function incomingArrow(state, f) {
  let best = null;
  for (const p of state.projectiles) {
    if (p.owner === f.id) continue;
    const rx = f.x - p.x, rz = f.z - p.z;
    const sp = Math.hypot(p.vx, p.vz) || 1;
    const along = (rx * p.vx + rz * p.vz) / sp; // > 0: đang bay về phía mình
    if (along <= 0) continue;
    const side = Math.abs(rx * p.vz - rz * p.vx) / sp;
    if (side > FIGHTER_R + 0.8) continue;
    const eta = along / sp;
    if (!best || eta < best.eta) best = { eta, side, along };
  }
  return best;
}

function nearestPillar(state, f) {
  let best = null, bd = Infinity;
  for (const p of mapOf(state).pillars) {
    const d = Math.hypot(p.x - f.x, p.z - f.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

const reachOf = move => (move.ranged ? move.range : move.range + FIGHTER_R + (move.dash || 0));
const otherWeapon = f => f.weapons[f.weapons[0] === f.weapon ? 1 : 0];

export function featuresOf(state, f) {
  const foe = foeOf(state, f);
  const map = mapOf(state);
  const R = map.radius;
  const m = f.side ? -1 : 1; // lật toạ độ cho phía 1
  const d = dist(f, foe);
  const toFoe = Math.atan2(foe.x - f.x, foe.z - f.z);
  const toMe = Math.atan2(f.x - foe.x, f.z - foe.z);
  const light = moveFor(state, f, 'light'), heavy = moveFor(state, f, 'heavy');
  const foeLight = moveFor(state, foe, 'light');
  const S = weaponOf(f);
  const skill = moveFor(state, f, 'skill');
  const rel = nearestRelic(state, f);
  const arrow = incomingArrow(state, f);
  const pillar = nearestPillar(state, f);
  const fa = foe.act;
  const foeMove = fa?.move;
  return [
    (f.x * m) / R, (f.z * m) / R, Math.hypot(f.x, f.z) / R,
    ((foe.x - f.x) * m) / R, ((foe.z - f.z) * m) / R, d / R,
    d <= reachOf(light) ? 1 : 0, d <= reachOf(heavy) ? 1 : 0, d <= reachOf(foeLight) ? 1 : 0,
    Math.cos(f.face - toFoe), Math.cos(foe.face - toMe),
    f.hp / f.maxHp, f.stamina / STAMINA_MAX, foe.hp / foe.maxHp, foe.stamina / STAMINA_MAX,
    ...onehot(ACT_STATES, actState(f)),
    ...onehot(ACT_STATES, actState(foe)),
    foeMove && fa.kind === 'heavy' ? 1 : 0, foeMove?.unblockable ? 1 : 0,
    fa?.phase === 'windup' ? Math.min(1, fa.t / 0.8) : 0,
    f.cd.light / (S.light.cd || 1), f.cd.heavy / (S.heavy.cd || 1), f.cd.dodge / (S.dodge.cd || 1),
    canDo(state, f, 'light') ? 1 : 0, canDo(state, f, 'heavy') ? 1 : 0, canDo(state, f, 'dodge') ? 1 : 0,
    foe.cd.dodge > 0 ? 1 : 0,
    foe.ko ? 1 : 0, isInvuln(f) ? 1 : 0, isInvuln(foe) ? 1 : 0,
    f.relics / RELIC_COUNT, foe.relics / RELIC_COUNT, state.relics.length / RELIC_COUNT,
    rel ? ((rel.r.x - f.x) * m) / R : 0, rel ? ((rel.r.z - f.z) * m) / R : 0, rel ? Math.min(1, rel.d / R) : 1,
    f.holdT / state.holdSeconds, foe.holdT / state.holdSeconds,
    Math.max(0, 1 - state.time / state.matchSeconds),
    ...onehot(STYLE_IDS, foe.style),
    arrow ? 1 : 0, arrow ? Math.min(1, arrow.eta) : 1,
    pillar ? ((pillar.x - f.x) * m) / R : 0, pillar ? ((pillar.z - f.z) * m) / R : 0,
    S.chain && f.comboT > 0 ? (f.combo % S.chain.length) / S.chain.length : 0,
    // Nhiệm vụ: nếu hết giờ bây giờ thì ai thắng, chênh cổ vật, đối thủ sắp giữ đủ 7 (phải đánh ngay), mình đang ở tầm đánh hợp lối.
    ...missionOf(state, f, foe, d, light),
    ...onehot(STYLE_IDS, f.style),
    // Võ hiệp: binh khí đang cầm / binh khí kia / binh khí đối thủ, thế hai bên, chiêu sẵn sàng, đòn sáng đỏ / vàng.
    // Binh khí mới quy về loại gốc gần nhất (weaponKind) để số ô đầu vào không đổi: não cũ / bot người chơi vẫn dùng được.
    ...onehot(BASE_WEAPON_IDS, weaponKind(f.weapon)), ...onehot(BASE_WEAPON_IDS, weaponKind(otherWeapon(f))), ...onehot(BASE_WEAPON_IDS, weaponKind(foe.weapon)),
    f.poise / POISE_MAX, foe.poise / POISE_MAX, f.broken > 0 ? 1 : 0, foe.broken > 0 ? 1 : 0,
    canDo(state, f, 'skill') ? 1 : 0, canDo(state, f, 'art') ? 1 : 0, canDo(state, f, 'swap') ? 1 : 0,
    d <= reachOf(skill) ? 1 : 0, d <= reachOf(ART) ? 1 : 0,
    fa?.glow === 'red' ? 1 : 0, fa?.glow === 'gold' ? 1 : 0, f.swapBonus > 0 ? 1 : 0,
  ];
}

/** Ô "nhiệm vụ": cho não biết đang thắng hay thua và việc cần làm nhất lúc này. */
function missionOf(state, f, foe, d, light) {
  const lead = leaderOf(state);
  const winning = lead === f.side ? 1 : lead === 'draw' ? 0 : -1;
  const ideal = idealRange(f, light);
  return [
    winning,
    (f.relics - foe.relics) / RELIC_COUNT,
    foe.relics === RELIC_COUNT ? 1 : 0, // đối thủ giữ đủ 7: phải lao vào đánh rơi cổ vật
    f.relics === RELIC_COUNT ? 1 : 0,
    Math.max(-1, Math.min(1, (d - ideal) / 8)), // dương: đang xa hơn tầm đánh hợp lối, âm: quá gần
  ];
}

/** Khoảng cách đánh hợp với lối đánh: cận chiến sát tầm đòn nhẹ, cung giữ khoảng 9. */
const idealRange = (f, light) => (light.ranged ? 9 : reachOf(light) * 0.85);

/** Hành động nào chọn được lúc này. */
export function maskOf(state, f) {
  const canLight = canDo(state, f, 'light'), canHeavy = canDo(state, f, 'heavy'), canDodge = canDo(state, f, 'dodge');
  const hasRelic = Boolean(nearestRelic(state, f));
  return ARENA_ACTIONS.map(a => {
    if (a === 'light') return canLight;
    if (a === 'heavy') return canHeavy;
    if (a === 'skill' || a === 'art' || a === 'swap') return canDo(state, f, a);
    if (a === 'dodgeOut' || a === 'dodgeIn') return canDodge;
    if (a === 'relic') return hasRelic;
    return true;
  });
}

const unit = (x, z) => {
  const l = Math.hypot(x, z);
  return l > 1e-6 ? { x: x / l, z: z / l } : { x: 0, z: 0 };
};

/**
 * Đổi hành động thành điều khiển { mx, mz, act, block } (như người bấm phím).
 * press: bấm đòn (chỉ ở lần chọn đầu tiên; các bước sau chỉ giữ hướng đi).
 */
export function actionInput(state, f, action, press = true) {
  const foe = foeOf(state, f);
  const map = mapOf(state);
  const u = foe.ko ? { x: 0, z: 0 } : unit(foe.x - f.x, foe.z - f.z);
  const side = { x: u.z, z: -u.x };
  const r = Math.hypot(f.x, f.z);
  // Gần mép sân thì kéo vào trong (đừng tự lùi vào tường).
  const inward = r > map.radius - 3 ? unit(-f.x, -f.z) : { x: 0, z: 0 };
  let m = { x: 0, z: 0 }, act = null, block = false;
  switch (ARENA_ACTIONS[action]) {
    case 'approach': m = u; break;
    case 'retreat': m = unit(-u.x + inward.x * 1.2, -u.z + inward.z * 1.2); break;
    case 'strafeL': m = unit(side.x + inward.x, side.z + inward.z); break;
    case 'strafeR': m = unit(-side.x + inward.x, -side.z + inward.z); break;
    case 'relic': {
      const rel = nearestRelic(state, f);
      m = rel ? unit(rel.r.x - f.x, rel.r.z - f.z) : u;
      break;
    }
    case 'light':
    case 'heavy':
    case 'skill':
    case 'art': {
      const kind = ARENA_ACTIONS[action];
      const mv = moveFor(state, f, kind);
      if (!mv.ranged && !foe.ko && dist(f, foe) > reachOf(mv) * 0.9) m = u;
      if (press) act = kind;
      break;
    }
    case 'block': block = true; break;
    case 'dodgeOut': m = unit(-u.x + side.x * 0.6 + inward.x * 1.5, -u.z + side.z * 0.6 + inward.z * 1.5); if (press) act = 'dodge'; break;
    case 'dodgeIn': m = u; if (press) act = 'dodge'; break;
    case 'swap': if (press) act = 'swap'; break;
    default: break;
  }
  return { mx: m.x, mz: m.z, act, block };
}

/**
 * Luật đơn giản cho từng lối đánh (đối thủ máy khi chưa có não, và làm "thầy" lúc não mới luyện).
 * rand: hàm ngẫu nhiên. Trả về chỉ số trong ARENA_ACTIONS.
 */
export function heuristicAction(state, f, rand = Math.random) {
  const foe = foeOf(state, f);
  const W = weaponOf(f);
  const mask = maskOf(state, f);
  const pick = (...names) => {
    for (const n of names) if (mask[A[n]]) return A[n];
    return A.wait;
  };
  const strafe = () => (rand() < 0.5 ? 'strafeL' : 'strafeR');
  const rel = nearestRelic(state, f);
  if (foe.ko) return rel ? A.relic : A.wait;
  const d = dist(f, foe);
  const fa = foe.act;
  const bow = Boolean(W.light.ranged);
  const other = otherWeapon(f);
  const otherBow = Boolean(WEAPONS[other]?.light.ranged);

  // 1. Đối thủ đang vung đòn và mình trong tầm: né / đỡ / gạt.
  // Không phải lúc nào cũng kịp phản ứng (như người thật): 70%.
  if (fa && (fa.phase === 'windup' || fa.phase === 'active') && fa.move && !fa.move.ranged && d <= reachOf(fa.move) + 1.2 && rand() < 0.7) {
    if (fa.glow === 'red') return pick('dodgeOut', 'retreat');
    if (fa.glow === 'gold') return rand() < (W.parry ? 0.75 : 0.5) ? A.block : pick('dodgeOut', 'block');
    if (W.parry) return pick('block');
    return rand() < 0.6 ? A.block : pick('dodgeOut', 'block');
  }
  // 2. Mũi tên sắp tới: người cận chiến né lao vào (lúc né không trúng tên) hoặc cứ áp sát; người bắn cung thì vòng sang bên.
  const arrow = incomingArrow(state, f);
  if (arrow && arrow.eta < 0.5) {
    if (!bow) return rand() < 0.5 ? pick('dodgeIn', 'approach') : rand() < 0.3 ? A[strafe()] : A.approach;
    return rand() < 0.35 ? pick('dodgeOut', strafe()) : A[strafe()];
  }

  // 3. Cổ vật ở gần, hoặc đối thủ đang ở xa.
  if (rel && rel.d < 6 && (rel.d < d * 0.8 || d > 6)) return A.relic;

  // 4. Đang giữ đủ 7: chạy giữ khoảng cách cho hết giờ giữ.
  if (f.relics === RELIC_COUNT) {
    if (d < 2.6) return pick('dodgeOut', 'retreat');
    return d < 6 ? A.retreat : A[strafe()];
  }

  // 5. Đổi binh khí hợp khoảng cách: Cung bị áp sát thì rút đao; cầm đao mà đối thủ chạy xa thì lại lấy cung.
  if (mask[A.swap]) {
    if (bow && d < 3 && rand() < 0.6) return A.swap;
    if (otherBow && d > 8 && rand() < 0.5) return A.swap;
    // Đối thủ đứng ngoài tầm binh khí đang cầm mà vừa tầm binh khí kia (vd cầm đao, đối thủ ở tầm thương): đổi.
    if (!bow && !otherBow) {
      const myReach = reachOf(W.light), otherReach = reachOf(WEAPONS[other].light);
      if (d > myReach && d <= otherReach && rand() < 0.4) return A.swap;
      if (d < 1.6 && otherReach < myReach && rand() < 0.25) return A.swap;
    }
  }

  // 6. Khí công: phá người đang đứng đỡ, thỉnh thoảng dùng khi ở sát.
  if (mask[A.art] && d <= reachOf(ART) && (fa?.kind === 'block' ? rand() < 0.6 : rand() < 0.08)) return A.art;

  if (bow) {
    if (d < 2.4) return rand() < 0.55 ? pick('light', 'dodgeOut', 'retreat') : pick('dodgeOut', 'retreat');
    if (d < 6.5) return rand() < 0.75 ? A.retreat : pick('light', 'retreat');
    if (d > 19) return rel && rel.d < d ? A.relic : A.approach;
    if (mask[A.skill] && d < 16 && rand() < 0.35) return A.skill;
    if (mask[A.heavy] && (fa?.kind === 'stun' || d > 11) && rand() < 0.4) return A.heavy;
    if (mask[A.light]) return A.light;
    return rel && rel.d < 8 ? A.relic : A[strafe()];
  }

  // Cận chiến.
  const reach = reachOf(W.light);
  const skill = moveFor(state, f, 'skill');
  if (f.stamina < 20) return d < reach + 1.2 ? (rand() < 0.5 ? A.block : A.retreat) : A.wait;
  // Võ học: chiêu bay (Kiếm Khí) dùng ở tầm trung; chiêu lao tới dùng khi vừa ngoài tầm.
  if (mask[A.skill] && d <= reachOf(skill) && (skill.ranged ? d > reach : true) && rand() < 0.3) return A.skill;
  if (d > reach + 0.2) {
    if (rel && rel.d < d && f.relics <= foe.relics && rand() < 0.5) return A.relic;
    if (d < 5 && f.stamina > 55 && rand() < 0.2 && mask[A.dodgeIn]) return A.dodgeIn;
    return A.approach;
  }
  if (fa?.kind === 'block') {
    if (W.heavy.unblockable) return pick('heavy', 'light');
    return rand() < 0.6 ? A[strafe()] : pick('heavy', 'light'); // vòng ra sườn: đỡ chỉ chặn được phía trước
  }
  if (fa?.kind === 'stun') return pick('heavy', 'light');
  const x = rand();
  const heavyShare = W.heavy.unblockable ? 0.45 : 0.25;
  if (x < 0.85 - heavyShare) return pick('light', 'block');
  if (x < 0.85) return pick('heavy', 'light');
  return A.block;
}

// ---------- não ----------

/** Số ô đầu vào (tính từ một trận mẫu). Đổi featuresOf thì tăng ARENA_BRAIN_VERSION. */
export const N_INPUTS = featuresOf(createArena({ seed: 1 }), createArena({ seed: 1 }).fighters[0]).length;

export function newArenaBrain() {
  return createBrain(N_INPUTS, N_ACTIONS, { hidden: [128, 128, 64], gamma: 0.95, replaySize: 30000, minReplay: 256, trainPerStep: 1, lr: 0.0005 });
}

export function saveArenaBrain(brain, style, meta = {}) {
  return { version: ARENA_BRAIN_VERSION, style, inputs: N_INPUTS, actions: N_ACTIONS, ...meta, brain: serializeBrain(brain) };
}

export function loadArenaBrain(data, style = null) {
  if (!data || data.version !== ARENA_BRAIN_VERSION || data.inputs !== N_INPUTS || data.actions !== N_ACTIONS) return null;
  if (style && data.style !== style) return null;
  return deserializeBrain(data.brain, N_INPUTS, N_ACTIONS);
}

/**
 * Chỉ dùng não cho máy khi nó đã được chấm và không thua luật đơn giản của chính lối đánh đó quá 2 điểm phần trăm.
 * ev: kết quả evaluateArenaBrain lưu trong file não.
 */
export function arenaBrainGoodEnough(ev) {
  if (!ev || !ev.brain || !ev.rules) return false;
  return ev.brain.score >= ev.rules.score - 0.02;
}

/**
 * Trọng số thưởng mặc định: sát thương gây ra / nhận, chênh cổ vật, hạ gục / bị gục, tiến độ giữ đủ 7.
 * engage: thưởng nhỏ khi tiến về đúng tầm đánh của lối mình (và phạt khi chạy xa khỏi trận lúc không giữ đủ 7 cổ vật):
 * không có nó, não mới học thường thấy "lùi thì không bị đau" và chỉ lùi suốt trận.
 * idle: phạt mỗi lần chọn đứng / lùi / đỡ khi đối thủ không ra đòn và mình không giữ đủ 7 (đứng chơi không thắng được).
 */
export const DEFAULT_REWARD_WEIGHTS = { dealt: 1, taken: 1, relic: 0.6, ko: 3, death: 3, hold: 3, engage: 1, idle: 1 };

/**
 * Bộ điều khiển máy cho các phía trong một trận.
 * brains[side]: não của phía đó (null = dùng luật đơn giản). opts.sides: chỉ lo những phía này (mặc định cả hai).
 * opts.learn[side]: học từ trận này. opts.epsilon: tỉ lệ thử ngẫu nhiên. opts.teacher: tỉ lệ làm theo luật đơn giản
 * (ghi mẫu vào opts.demos[side]). opts.rand: hàm ngẫu nhiên.
 * opts.rewardWeights: đè trọng số thưởng (DEFAULT_REWARD_WEIGHTS), dùng cho các bài tập của bot riêng (shared/arena-mybot.mjs).
 * opts.conservative: khi học, kéo nhẹ não về những việc nó thật sự đã làm (kiểu CQL: hạ các hành động chưa từng thử).
 *   Không có cái này, sau một trận bị đánh nhiều, mọi đòn đã dùng đều bị trừ điểm còn "lùi / đứng" (chưa thử) giữ nguyên,
 *   nên não chuyển sang chỉ lùi. Số là tỉ lệ tốc độ học (0 = tắt). Mặc định 0,5.
 * opts.guard: bật luật gỡ (guardAction) cho các phía dùng não. Mặc định bật.
 */
export function createArenaController(brains = [null, null], opts = {}) {
  const sides = opts.sides || [0, 1];
  const learn = opts.learn || [false, false];
  const epsilon = opts.epsilon ?? 0.03;
  const teacher = opts.teacher ?? 0;
  const rand = opts.rand || Math.random;
  const pending = [null, null];
  const action = [A.wait, A.wait];
  const decideT = [0, 0];
  const conservative = opts.conservative ?? 0.5;
  const taken = [[], []]; // những lần não tự chọn (không phải thử ngẫu nhiên) để học kiểu CQL
  let explored = false;
  let decisions = 0;
  const guard = opts.guard ?? true;
  const guards = [{ passiveT: 0, commitT: 0 }, { passiveT: 0, commitT: 0 }];
  let overrides = 0;

  const snap = (state, f) => {
    const foe = foeOf(state, f);
    const gap = foe.ko || f.relics === RELIC_COUNT ? 0 : Math.abs(dist(f, foe) - idealRange(f, moveFor(state, f, 'light')));
    return {
      dealt: f.stats.dealt, taken: f.stats.taken, kos: f.stats.kos, deaths: f.stats.deaths, relicDiff: f.relics - foe.relics,
      holdT: f.holdT, foeHoldT: foe.holdT, gap: Math.min(gap, 20),
    };
  };
  const w = { ...DEFAULT_REWARD_WEIGHTS, ...(opts.rewardWeights || {}) };
  function rewardSince(state, f, p) {
    const now = snap(state, f);
    let r = ((now.dealt - p.s.dealt) * w.dealt - (now.taken - p.s.taken) * w.taken) / 10;
    r += (now.relicDiff - p.s.relicDiff) * w.relic;
    r += (now.kos - p.s.kos) * w.ko - (now.deaths - p.s.deaths) * w.death;
    if (now.holdT > p.s.holdT) r += ((now.holdT - p.s.holdT) / state.holdSeconds) * w.hold;
    // Đối thủ giữ đủ 7 thêm được bao lâu thì mình mất bấy nhiêu (trước đây không tính, nên bot không thấy phải ngăn).
    if (now.foeHoldT > p.s.foeHoldT) r -= ((now.foeHoldT - p.s.foeHoldT) / state.holdSeconds) * w.hold;
    // Thưởng định hướng (dạng thế năng nên không đổi cách đánh tốt nhất): lại gần tầm đánh +, chạy xa −.
    r += (p.s.gap - now.gap) * 0.04 * w.engage;
    if (p.idle) r -= 0.03 * w.idle;
    return r;
  }

  function choose(state, f, x, mask) {
    const brain = brains[f.side];
    if (!brain) return heuristicAction(state, f, rand);
    if (teacher > 0 && rand() < teacher) {
      const h = heuristicAction(state, f, rand);
      opts.demos?.[f.side]?.push({ x: Float32Array.from(x), action: h, mask });
      return h;
    }
    const allowed = [];
    for (let i = 0; i < mask.length; i++) if (mask[i]) allowed.push(i);
    if (rand() < epsilon) { explored = true; return rand() < 0.5 ? heuristicAction(state, f, rand) : allowed[Math.floor(rand() * allowed.length)]; }
    const q = predictQ(brain, x);
    let best = allowed[0];
    for (const i of allowed) if (q[i] > q[best]) best = i;
    return best;
  }

  return {
    get decisions() { return decisions; },
    /** Số lần luật gỡ (guardAction) đã đè lựa chọn của não. */
    get overrides() { return overrides; },
    /** Hành động máy đang chọn cho phía `side` (để hiện trên đầu nhân vật). */
    actionOf(side) { return ARENA_ACTIONS[action[side]]; },
    step(state, dt = TICK_SECONDS) {
      if (state.finished) return;
      for (const side of sides) {
        const f = state.fighters[side];
        decideT[side] -= dt;
        let press = false;
        if (decideT[side] <= 0 && !isBusy(f)) {
          decideT[side] = DECIDE_SECONDS;
          const x = featuresOf(state, f);
          const mask = maskOf(state, f);
          const brain = brains[side];
          const prev = pending[side];
          if (prev && learn[side] && brain) remember(brain, prev.x, prev.a, rewardSince(state, f, prev), x, mask, false);
          explored = false;
          let a = choose(state, f, x, mask);
          let forced = false;
          if (brain && guard) {
            const g = guardAction(state, f, a, mask, guards[side], () => predictQ(brain, x), rand);
            if (g !== a) { a = g; forced = true; overrides += 1; }
          }
          action[side] = a;
          const idle = isIdle(state, f, a);
          pending[side] = { x, a, s: snap(state, f), idle };
          if (learn[side] && brain && conservative > 0) {
            const buf = taken[side];
            // Không kéo não về những lần nó tự chọn đứng chơi / lùi suông (kéo về đó là tự khoá mình vào "chỉ lùi"),
            // nhưng có kéo về những lần luật gỡ buộc nó đánh.
            if ((!explored && !idle) || forced) {
              if (buf.length >= 2000) buf[Math.floor(rand() * buf.length)] = { x, action: a, mask };
              else buf.push({ x, action: a, mask });
            }
            if (buf.length >= 32 && decisions % 4 === 0) {
              const batch = [];
              for (let j = 0; j < 16; j++) batch.push(buf[Math.floor(rand() * buf.length)]);
              imitateSoftmax(brain, batch, { lr: brain.cfg.lr * conservative });
            }
          }
          press = true;
          decisions += 1;
        }
        if (f.ko) { applyArenaInput(state, side, { mx: 0, mz: 0, block: false }); continue; }
        applyArenaInput(state, side, actionInput(state, f, action[side], press));
      }
    },
    /** Hết trận: ghi lần chọn cuối kèm thưởng thắng / thua. */
    finish(state) {
      for (const side of sides) {
        const p = pending[side];
        const brain = brains[side];
        if (!p || !learn[side] || !brain) continue;
        const f = state.fighters[side];
        const end = state.winner === side ? 10 : state.winner === 'draw' || state.winner === null ? 0 : -10;
        remember(brain, p.x, p.a, rewardSince(state, f, p) + end, p.x, maskOf(state, f), true);
      }
      pending[0] = pending[1] = null;
    },
  };
}

const PASSIVE = new Set([A.wait, A.retreat, A.block]);
/** Chọn đứng / lùi / đỡ khi chẳng có gì phải tránh (đối thủ không vung đòn, không tên bay tới) và mình chưa giữ đủ 7. */
function isIdle(state, f, a) {
  if (!PASSIVE.has(a) || f.relics === RELIC_COUNT) return false;
  const foe = foeOf(state, f);
  if (foe.ko) return a !== A.wait ? false : nearestRelic(state, f) !== null;
  if (foe.act && (foe.act.phase === 'windup' || foe.act.kind === 'heavy')) return false;
  if (incomingArrow(state, f)) return false;
  return f.stamina >= 25; // mệt thì được thở
}

// ---------- luật gỡ: không để não đứng chơi khi phải đánh ----------

/** Sau chừng này giây cứ đứng / lùi / đỡ suông (không có gì phải tránh) thì bị buộc lao vào đánh. */
export const STUCK_SECONDS = 1.5;
/** Bị buộc thì cam kết đánh chừng này giây (không quay lại lùi ngay). */
export const COMMIT_SECONDS = 1.2;
const ATTACKS = [A.light, A.heavy, A.skill, A.art];
const CHASE_PASSIVE = new Set([A.wait, A.retreat, A.block, A.dodgeOut, A.strafeL, A.strafeR, A.relic]);

/** Đối thủ đang vung đòn cận chiến tới mình, hoặc mũi tên sắp tới: được phép đỡ / né / lùi. */
function threatened(state, f) {
  const foe = foeOf(state, f);
  const fa = foe.act;
  if (fa && (fa.phase === 'windup' || fa.phase === 'active') && fa.move && !fa.move.ranged && dist(f, foe) <= reachOf(fa.move) + 1.2) return true;
  const arrow = incomingArrow(state, f);
  return Boolean(arrow && arrow.eta < 0.5);
}

/**
 * Đòn tốt nhất (Q cao nhất) đang trong tầm, không có thì áp sát (lâu lâu né lao vào).
 * chase: đang đuổi người giữ đủ 7 (họ vừa chạy vừa né): chỉ ra đòn khi chắc trúng, ưu tiên đòn nhẹ (ra nhanh nhất).
 */
function pressAction(state, f, mask, qOf, rand, chase = false) {
  const foe = foeOf(state, f);
  const d = dist(f, foe);
  if (chase) {
    // Đòn nhẹ không làm rơi cổ vật (dưới DROP_DMG) nhưng làm choáng: choáng rồi thì nện đòn mạnh cho rơi.
    const order = foe.act?.kind === 'stun' ? [A.heavy, A.skill, A.light] : [A.light, A.heavy];
    for (const i of order) {
      const mv = moveFor(state, f, ARENA_ACTIONS[i]);
      if (mask[i] && d <= (mv.ranged ? mv.range : (mv.range + FIGHTER_R) * 0.9)) return i;
    }
    return A.approach;
  }
  const inReach = ATTACKS.filter(i => mask[i] && d <= reachOf(moveFor(state, f, ARENA_ACTIONS[i])));
  if (inReach.length) {
    const q = qOf();
    return inReach.reduce((b, i) => (q[i] > q[b] ? i : b), inReach[0]);
  }
  if (mask[A.dodgeIn] && d < 5 && f.stamina > 55 && rand() < 0.2) return A.dodgeIn;
  return A.approach;
}

/**
 * Luật gỡ đặt trên não (giống phản xạ của người thật, não học kiểu gì cũng không tắt được):
 *  1. Đối thủ giữ đủ 7 cổ vật: phải đuổi và đánh cho rơi cổ vật (chỉ được đỡ / né khi đang bị đánh tới).
 *  2. Đứng / lùi / đỡ suông quá STUCK_SECONDS giây khi chẳng có gì phải tránh: buộc lao vào đánh COMMIT_SECONDS giây.
 * Mình đang giữ đủ 7 thì để não tự chạy giữ. g: { passiveT, commitT } của phía này. qOf(): Q của não (chỉ tính khi cần).
 */
export function guardAction(state, f, a, mask, g, qOf, rand = Math.random) {
  const foe = foeOf(state, f);
  if (f.ko || foe.ko || f.relics === RELIC_COUNT || threatened(state, f)) { g.passiveT = 0; g.commitT = 0; return a; }
  if (foe.relics === RELIC_COUNT) {
    // Đuổi theo lối đánh của mình (lao tới bằng võ học, khí công…), chỉ bỏ những lựa chọn đứng / lùi / vòng.
    const h = heuristicAction(state, f, rand);
    return CHASE_PASSIVE.has(h) || !mask[h] ? pressAction(state, f, mask, qOf, rand, true) : h;
  }
  const passive = PASSIVE.has(a) || a === A.dodgeOut;
  if (g.commitT > 0) {
    g.commitT -= DECIDE_SECONDS;
    return passive ? pressAction(state, f, mask, qOf, rand) : a;
  }
  if (!passive || f.stamina < 25) { g.passiveT = 0; return a; }
  g.passiveT += DECIDE_SECONDS;
  if (g.passiveT < STUCK_SECONDS) return a;
  g.passiveT = 0;
  g.commitT = COMMIT_SECONDS;
  return pressAction(state, f, mask, qOf, rand);
}

// ---------- chạy trận máy, luyện và chấm ----------

const lcg = seed => {
  let r = (seed * 2654435761) >>> 0;
  return () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
};

/**
 * Một trận máy đấu máy. styles: lối đánh hai phía. weapons2: binh khí phụ hai phía (null = mặc định của lối).
 * ctl: bộ điều khiển (mặc định luật đơn giản hai phía).
 */
export function playArenaMatch(seed, { styles = ['boxer', 'boxer'], weapons2 = [null, null], map, ctl = null, matchSeconds, holdSeconds } = {}) {
  const state = createArena({ seed, map, matchSeconds, holdSeconds, players: styles.map((style, k) => ({ name: `Máy ${k ? 'B' : 'A'}`, style, weapon2: weapons2[k], bot: true })) });
  const c = ctl || createArenaController([null, null], { rand: lcg(seed) });
  while (!state.finished) {
    c.step(state, TICK_SECONDS);
    stepArena(state, TICK_SECONDS);
  }
  c.finish(state);
  return state;
}

const DEMO_CAP = 40000;

/**
 * Luyện não của lối đánh `style`:
 *  1. Học theo mẫu (`demoShare` đầu số trận): làm theo luật đơn giản, vừa học giá trị (DQN) vừa học bắt chước.
 *  2. Tự đánh: não tự chọn (thử ngẫu nhiên giảm dần), vẫn ôn mẫu cũ một ít.
 * Đối thủ là luật đơn giản của lần lượt 4 lối đánh; đổi phía mỗi trận; xen kẽ 2 bản đồ nếu maps có nhiều.
 * onProgress({ done, total, epsilon, agree, winRate }) gọi mỗi `every` trận.
 */
export function trainArenaBrain(brain, style, {
  matches = 200, seed = 1, every = 20, onProgress = null, demoShare = 0.3, imitateSteps = 120,
  maps = ['san-dinh', 'loi-dai-gio'], matchSeconds, holdSeconds,
} = {}) {
  const demos = (brain.arenaDemos ||= []);
  const demoMatches = Math.round(matches * demoShare);
  let recent = [], agreeSum = 0, agreeN = 0;
  for (let i = 0; i < matches; i++) {
    const learning = i < demoMatches;
    const teacher = learning ? 0.85 : 0;
    const epsilon = learning ? 0.1 : Math.max(0.04, 0.25 * (1 - (i - demoMatches) / Math.max(1, (matches - demoMatches) * 0.6)));
    const side = i % 2;
    const styles = [null, null];
    styles[side] = style;
    styles[1 - side] = STYLE_IDS[Math.floor(i / 2) % STYLE_IDS.length];
    const brains = [null, null];
    brains[side] = brain;
    const learnArr = [false, false];
    learnArr[side] = true;
    const demoArr = [[], []];
    const ctl = createArenaController(brains, { learn: learnArr, epsilon, teacher, demos: demoArr, rand: lcg(seed * 7919 + i) });
    // Nửa số trận cầm binh khí phụ khác (người chơi tự chọn binh khí phụ được), để não quen mọi cặp binh khí.
    const weapons2 = [null, null];
    if (i % 4 >= 2) {
      const opts = WEAPON_IDS.filter(w => w !== style);
      weapons2[side] = opts[Math.floor(i / 4) % opts.length];
    }
    const s = playArenaMatch((seed * 100003 + i) >>> 0, { styles, weapons2, map: maps[i % maps.length], ctl, matchSeconds, holdSeconds });
    demos.push(...demoArr[side]);
    if (demos.length > DEMO_CAP) demos.splice(0, demos.length - DEMO_CAP);
    const steps = demos.length >= 64 ? (learning ? imitateSteps : Math.round(imitateSteps / 4)) : 0;
    for (let k = 0; k < steps; k++) {
      const batch = [];
      for (let j = 0; j < 32; j++) batch.push(demos[Math.floor(Math.random() * demos.length)]);
      agreeSum += imitateSoftmax(brain, batch);
      agreeN += 1;
    }
    if (!learning) recent.push(s.winner === side ? 1 : s.winner === 'draw' ? 0.5 : 0);
    if (onProgress && ((i + 1) % every === 0 || i + 1 === matches)) {
      onProgress({ done: i + 1, total: matches, epsilon, agree: agreeN ? agreeSum / agreeN : null, winRate: recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null });
      recent = []; agreeSum = 0; agreeN = 0;
    }
  }
  return brain;
}

/**
 * Chấm lối đánh `style` (do brain điều khiển, hoặc luật đơn giản nếu brain = null) trước luật đơn giản của cả 4 lối đánh,
 * đổi phía mỗi trận. Trả về { score (thắng = 1, hoà = 0,5), wins, draws, matches, byFoe, avg }.
 */
export function evaluateArenaBrain(brain, style, { matches = 24, seed = 900000, maps = ['san-dinh', 'loi-dai-gio'], matchSeconds, holdSeconds } = {}) {
  let wins = 0, draws = 0;
  const byFoe = Object.fromEntries(STYLE_IDS.map(id => [id, { wins: 0, draws: 0, matches: 0 }]));
  const avg = { dealt: 0, taken: 0, kos: 0, deaths: 0, relics: 0, time: 0, holdWins: 0 };
  for (let i = 0; i < matches; i++) {
    const side = i % 2;
    const foeStyle = STYLE_IDS[Math.floor(i / 2) % STYLE_IDS.length];
    const styles = side ? [foeStyle, style] : [style, foeStyle];
    const brains = [null, null];
    brains[side] = brain;
    const ctl = createArenaController(brains, { epsilon: 0, rand: lcg(seed + i * 31) });
    const s = playArenaMatch(seed + i, { styles, map: maps[i % maps.length], ctl, matchSeconds, holdSeconds });
    const f = s.fighters[side];
    const rec = byFoe[foeStyle];
    rec.matches += 1;
    if (s.winner === side) { wins += 1; rec.wins += 1; if (s.reason === 'hold') avg.holdWins += 1 / matches; } else if (s.winner === 'draw') { draws += 1; rec.draws += 1; }
    avg.dealt += f.stats.dealt / matches;
    avg.taken += f.stats.taken / matches;
    avg.kos += f.stats.kos / matches;
    avg.deaths += f.stats.deaths / matches;
    avg.relics += f.relics / matches;
    avg.time += s.time / matches;
  }
  return { score: (wins + draws * 0.5) / matches, wins, draws, matches, byFoe, avg };
}
