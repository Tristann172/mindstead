// Bộ não AI riêng cho Người quản lý (Thủ lĩnh) trong Đấu Làng 1v1.
// Mỗi tài khoản sở hữu 1 bộ não Quản lý riêng gồm 2 mạng Dueling DQN phối hợp:
//  1. Não Thủ lĩnh (12 chiến thuật): về trại, Đền Cổ, chiếm 2 tháp, lẻn trại địch, đốn gỗ, cắt lau,
//     hái quả, lấy nước, xây nhà, đặt bẫy, rào cầu.
//  2. Não Điều phối Phụ tá (9 lệnh đối xứng cho Phụ tá Mộc & Phụ tá Sen): lấy nước, hái quả, đốn gỗ,
//     cắt lau, tìm cổ vật, giữ tháp thuận/đối, canh trại, đặt bẫy.
//
// Tự học qua 4 nguồn:
//  1. Học tăng cường + Rút kinh nghiệm sâu sau mỗi trận thua (lan truyền phạt ngược toàn chuỗi quyết định
//     thua, giảm Q nước sai, đối chiếu nước tốt hơn và tóm tắt bài học).
//  2. Bắt chước lối chơi của chính bạn khi bạn lái Thủ lĩnh hoặc bấm lệnh cho 2 Phụ tá (chỉ củng cố
//     mạnh ở các tình huống hiệu quả, không mù quáng lặp lại sai lầm khi thua).
//  3. Khen / Nhắc trực tiếp ngay trong trận (tác động cả Thủ lĩnh lẫn cách điều phối 2 Phụ tá).
//  4. Nối với Làng thường (hướng B): đọc nghề, bậc thành thạo và số lần chuyển sinh ở Làng thường để
//     gợi ý thẻ nghề, luyện khởi động đúng sở trường và tăng tốc độ tiếp thu.
import { createBrain, predictQ, remember, imitate, nudge, serializeBrain, deserializeBrain } from './dqn.mjs';
import {
  DUEL_MAP, HOUSE_LEVELS, MATCH_SECONDS, WIN_POINTS, TOWER_START, CARD_IDS, DAY_LENGTH, TICK_SECONDS, UNIT,
  baseOf, other, canWalkDuel, blockedFor, setHeroInput, canBuild, build, setOrder,
  trapCost, barricadeCost, trapProblem, placeTrap, barricadeProblem, placeBarricade, nearestBridge, trapSpotsOf,
  createDuel, stepDuel, botThink,
} from './duel.mjs';
import { createAutoController } from './duel-brain.mjs';

export const HERO_BRAIN_VERSION = 1;
export const HERO_DECIDE_SECONDS = 2.0;
export const SQUAD_DECIDE_SECONDS = 3.5;
export const HUMAN_IMITATE_SECONDS = 2.0;
export const MANUAL_HELPER_LOCK_SECONDS = 12.0;

// 12 quyết định chiến thuật đối xứng tâm cho Thủ lĩnh (tower_home = Tháp Bắc của đội 0 / Tháp Nam của đội 1).
export const HERO_ACTIONS = [
  'home',
  'shrine',
  'tower_home',
  'tower_far',
  'raid',
  'wood',
  'reeds',
  'food',
  'water',
  'build',
  'trap',
  'barricade',
];

// 9 lệnh điều phối đối xứng tâm cho từng Phụ tá (Mộc / Sen).
export const SQUAD_ACTIONS = [
  'water',
  'food',
  'wood',
  'reeds',
  'relic',
  'tower_home',
  'tower_far',
  'guard',
  'trap',
];

export const HERO_ACTION_META = {
  home: { icon: '🏠', label: 'Về trại' },
  shrine: { icon: '✨', label: 'Ra Đền Cổ' },
  tower_home: { icon: '🗼', label: 'Chiếm tháp thuận' },
  tower_far: { icon: '🗼', label: 'Chiếm tháp đối' },
  raid: { icon: '🔥', label: 'Lẻn trại địch' },
  wood: { icon: '🪵', label: 'Đốn gỗ' },
  reeds: { icon: '🌾', label: 'Cắt lau' },
  food: { icon: '🍎', label: 'Hái quả' },
  water: { icon: '💧', label: 'Lấy nước' },
  build: { icon: '🔨', label: 'Nâng cấp nhà' },
  trap: { icon: '🪤', label: 'Đặt bẫy' },
  barricade: { icon: '🚧', label: 'Rào cầu' },
};

export function heroActionLabel(action, team = 0) {
  if (action === 'tower_home') return team === 0 ? '🗼 Giữ Tháp Bắc' : '🗼 Giữ Tháp Nam';
  if (action === 'tower_far') return team === 0 ? '🗼 Giữ Tháp Nam' : '🗼 Giữ Tháp Bắc';
  const m = HERO_ACTION_META[action];
  return m ? `${m.icon} ${m.label}` : String(action || '');
}

/** Chuyển lệnh đối xứng tâm của squadBrain sang lệnh thật (tower_n / tower_s) cho duel.mjs. */
export function squadActionToOrder(action, team = 0) {
  if (action === 'tower_home') return team === 0 ? 'tower_n' : 'tower_s';
  if (action === 'tower_far') return team === 0 ? 'tower_s' : 'tower_n';
  return SQUAD_ACTIONS.includes(action) ? action : 'guard';
}

/** Chuyển lệnh thật của Phụ tá (tower_n / tower_s / ...) sang lệnh đối xứng tâm của squadBrain. */
export function orderToSquadAction(order, team = 0) {
  if (order === 'tower_n') return team === 0 ? 'tower_home' : 'tower_far';
  if (order === 'tower_s') return team === 0 ? 'tower_far' : 'tower_home';
  return SQUAD_ACTIONS.includes(order) ? order : null;
}

// Ánh xạ nghề ở Làng thường sang thẻ nghề và phong cách luyện khởi động ở Đấu Làng 1v1.
export const VILLAGE_SKILL_TO_CARD = {
  wood: 'woodcutter',
  reeds: 'fisher',
  water: 'fisher',
  food: 'forager',
  herbs: 'healer',
  relic: 'scout',
  support: 'scout',
};

export const VILLAGE_SKILL_TO_STYLE = {
  wood: 'greedy',
  reeds: 'greedy',
  water: 'balanced',
  food: 'balanced',
  herbs: 'balanced',
  relic: 'aggressive',
  support: 'aggressive',
};

const STOCK_KEYS = ['water', 'food', 'wood', 'reeds', 'relic'];
const EVENTS = ['storm', 'drought', 'fog'];

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const onehot = (list, v) => list.map(k => (k === v ? 1 : 0));
const heroOf = (state, team) => state.units.find(u => u.team === team && u.role === 'hero');
const helpersOf = (state, team) => state.units.filter(u => u.team === team && u.role === 'helper');
const carryCap = (state, u) => (u.role === 'hero' ? UNIT.hero.carry : UNIT.helper.carry) + state.teams[u.team].house;

/** Trả về cặp [tháp thuận, tháp đối] theo góc nhìn đối xứng tâm của đội. */
function orderedTowers(state, team) {
  return team === 0 ? [state.towers[0], state.towers[1]] : [state.towers[1], state.towers[0]];
}

function towerByAction(state, team, action) {
  const [twHome, twFar] = orderedTowers(state, team);
  return action === 'tower_home' ? twHome : twFar;
}

/** Số đầu vào và đầu ra của mạng DQN Thủ lĩnh. (Giữ nguyên để tương thích bản lưu cũ.) */
export const HERO_N_INPUTS =
  5 + // kho 5 món
  3 + // thiếu vật liệu nhà bậc tiếp theo
  1 + // canBuild
  2 + // bậc nhà mình và địch
  5 + // no, nước, ấm, sức, số mạng
  3 + // đang mang / sức chứa, có cổ vật không, có đang mang đồ không
  5 + // toạ độ đối xứng (sx, sz), khoảng cách tới trại, Đền Cổ, trại địch
  4 + // thời gian trận, đêm, tiến độ ngày, tháp đã tính điểm chưa
  3 + // hiệu số Uy tín, Uy tín mình, Uy tín địch
  6 + // 2 tháp theo thứ tự đối xứng: (owner, progressSigned, dist) * 2
  1 + // cổ vật còn ở Đền Cổ
  4 + // địch gần trại mình, bị trộm trại, trại địch có người canh, tổng đồ trong kho địch
  3 + // số sói, khoảng cách sói gần nhất, sói có đang đuổi mình
  4 + // số bẫy mình, đặt được bẫy, dựng được rào, có địch gần cầu
  3 + // thiên tai / dự báo
  4 + // tóm tắt việc 2 Phụ tá (ăn/uống, gỗ/lau, tháp/cổ vật, canh/bẫy)
  HERO_ACTIONS.length + // hành động trước đó của Thủ lĩnh
  CARD_IDS.length; // thẻ nghề của đội

export const HERO_N_ACTIONS = HERO_ACTIONS.length;

/** Số đầu vào và đầu ra của mạng DQN Điều phối 2 Phụ tá thuộc não Người quản lý. */
export const SQUAD_N_INPUTS =
  5 + // kho 5 món
  3 + // thiếu vật liệu nhà bậc tiếp theo
  1 + // canBuild
  2 + // bậc nhà mình và địch
  4 + // no, nước, ấm, sức của Phụ tá này
  3 + // đang mang / sức chứa, khoảng cách về trại, chỉ số slot (0 cho Mộc, 1 cho Sen)
  4 + // thời gian trận, đêm, tiến độ ngày, tháp đã tính điểm chưa
  3 + // hiệu số Uy tín, Uy tín mình, Uy tín địch
  4 + // 2 tháp đối xứng (owner, progressSigned) * 2
  1 + // cổ vật còn ở Đền Cổ
  3 + // địch gần trại mình, bị trộm trại, trại địch có người canh
  3 + // số sói, khoảng cách sói gần nhất, sói có đang đuổi Phụ tá này
  2 + // số bẫy mình, đặt được bẫy không
  3 + // thiên tai / dự báo
  SQUAD_ACTIONS.length + // việc hiện tại của Phụ tá này
  SQUAD_ACTIONS.length + // việc hiện tại của Phụ tá kia (để chia việc ăn ý)
  HERO_ACTIONS.length + // mục tiêu hiện tại của Thủ lĩnh
  CARD_IDS.length; // thẻ nghề của đội

export const SQUAD_N_ACTIONS = SQUAD_ACTIONS.length;

function foeApproachingBridge(state, team) {
  for (const b of DUEL_MAP.bridges) {
    if (state.barricades.some(x => x.bridge === b.id)) continue;
    const enemyNear = state.units.some(
      x => x.team !== team && !x.down && Math.hypot(x.x, x.z - b.z) < 14 && Math.sign(x.x || (team === 0 ? 1 : -1)) !== Math.sign(baseOf(team).x)
    );
    if (enemyNear) return b;
  }
  return null;
}

export function heroFeaturesOf(state, hero) {
  const team = hero.team;
  const t = state.teams[team];
  const foe = state.teams[other(team)];
  const cost = HOUSE_LEVELS[t.house]?.cost || {};
  const base = baseOf(team);
  const enemyBase = baseOf(other(team));
  const shrine = state.nodes.find(n => n.kind === 'relic') || { x: 0, z: 0, amount: 0, maximum: 4 };
  const cap = carryCap(state, hero);
  const sign = team === 0 ? 1 : -1;

  const mySide = tw => (team === 0 ? tw.progress <= 0 : tw.progress >= 0);
  const towers = orderedTowers(state, team).flatMap(tw => [
    tw.owner === team ? 1 : tw.owner === null ? 0 : -1,
    (mySide(tw) ? 1 : -1) * Math.abs(tw.progress) / 100,
    Math.min(1, dist(hero, tw) / 60),
  ]);

  const enemiesNearHome = state.units.filter(x => x.team !== team && !x.down && dist(x, base) <= base.radius + 5).length;
  const myRaided = state.units.some(x => x.team !== team && x.action === 'raid') ? 1 : 0;
  const enemyGuarded = state.units.some(x => x.team !== team && !x.down && dist(x, enemyBase) <= enemyBase.radius + 2) ? 1 : 0;
  const enemyStock = STOCK_KEYS.reduce((s, k) => s + (foe.stock[k] || 0), 0);

  let wolfD = 1;
  for (const w of state.wolves) wolfD = Math.min(wolfD, dist(w, hero) / 40);
  const chased = state.wolves.some(w => w.target === hero.id) ? 1 : 0;

  const myTraps = state.traps.filter(x => x.team === team).length;
  const canTrap = t.stock.wood >= trapCost(state, team) && trapSpotsOf(team).some(p => !trapProblem(state, team, p.x, p.z)) ? 1 : 0;
  const canBarricade = t.barricadeCd <= 0 && t.stock.wood >= barricadeCost(state, team) && DUEL_MAP.bridges.some(b => !state.barricades.some(x => x.bridge === b.id)) ? 1 : 0;
  const foeBridge = foeApproachingBridge(state, team) ? 1 : 0;

  const helpers = state.units.filter(x => x.team === team && x.role === 'helper' && !x.down);
  let hFoodWater = 0, hWoodReeds = 0, hTowerRelic = 0, hGuardTrap = 0;
  for (const h of helpers) {
    if (h.task === 'water' || h.task === 'food') hFoodWater += 0.5;
    else if (h.task === 'wood' || h.task === 'reeds') hWoodReeds += 0.5;
    else if (h.task === 'tower_n' || h.task === 'tower_s' || h.task === 'relic') hTowerRelic += 0.5;
    else hGuardTrap += 0.5;
  }

  const day = (state.time % DAY_LENGTH) / DAY_LENGTH;
  return [
    ...STOCK_KEYS.map(k => Math.min(2, (t.stock[k] || 0) / 15)),
    Math.min(1, Math.max(0, (cost.wood || 0) - t.stock.wood) / 14),
    Math.min(1, Math.max(0, (cost.reeds || 0) - t.stock.reeds) / 8),
    Math.max(0, (cost.relic || 0) - t.stock.relic),
    canBuild(state, team) ? 1 : 0,
    t.house / 3,
    foe.house / 3,
    hero.food / 100,
    hero.water / 100,
    hero.warmth / 100,
    hero.health / 100,
    (hero.lives ?? 3) / 3,
    hero.carry.n / Math.max(1, cap),
    hero.carry.kind === 'relic' ? 1 : 0,
    hero.carry.n > 0 ? 1 : 0,
    clamp((sign * hero.x) / 50, -1, 1),
    clamp((sign * hero.z) / 50, -1, 1),
    Math.min(1, dist(hero, base) / 80),
    Math.min(1, dist(hero, shrine) / 60),
    Math.min(1, dist(hero, enemyBase) / 80),
    state.time / MATCH_SECONDS,
    state.night ? 1 : 0,
    day,
    state.time >= TOWER_START - 15 ? 1 : 0,
    clamp((t.score - foe.score) / 50, -1, 1),
    t.score / WIN_POINTS,
    foe.score / WIN_POINTS,
    ...towers,
    shrine.amount / Math.max(1, shrine.maximum),
    Math.min(1, enemiesNearHome / 2),
    myRaided,
    enemyGuarded,
    Math.min(1, enemyStock / 20),
    Math.min(1, state.wolves.length / 4),
    wolfD,
    chased,
    myTraps / 3,
    canTrap,
    canBarricade,
    foeBridge,
    ...EVENTS.map(e => (state.event?.type === e ? 1 : state.forecast?.type === e ? 0.5 : 0)),
    hFoodWater,
    hWoodReeds,
    hTowerRelic,
    hGuardTrap,
    ...onehot(HERO_ACTIONS, hero.aiGoal || null),
    ...onehot(CARD_IDS, t.card),
  ];
}

/** Hành động nào hợp lệ cho Thủ lĩnh ở thời điểm hiện tại. */
export function heroMaskOf(state, hero) {
  const team = hero.team;
  const t = state.teams[team];
  const foe = state.teams[other(team)];
  const nodeLeft = kind => state.nodes.some(n => n.kind === kind && n.amount >= 1) || state.loot.some(p => p.kind === kind);
  const foeLoot = STOCK_KEYS.reduce((s, k) => s + (foe.stock[k] || 0), 0);

  return HERO_ACTIONS.map(action => {
    switch (action) {
      case 'home': return true;
      case 'shrine': return nodeLeft('relic');
      case 'tower_home':
      case 'tower_far': return true;
      case 'raid': return foeLoot > 0;
      case 'wood':
      case 'reeds':
      case 'food':
      case 'water': return nodeLeft(action);
      case 'build': return canBuild(state, team);
      case 'trap':
        return t.stock.wood >= trapCost(state, team) && trapSpotsOf(team).some(p => !trapProblem(state, team, p.x, p.z));
      case 'barricade':
        return t.barricadeCd <= 0 && t.stock.wood >= barricadeCost(state, team) && DUEL_MAP.bridges.some(b => !state.barricades.some(x => x.bridge === b.id));
      default: return true;
    }
  });
}

/** Vector đầu vào đối xứng tâm cho mạng Điều phối 2 Phụ tá của Người quản lý. */
export function squadFeaturesOf(state, helper) {
  const team = helper.team;
  const t = state.teams[team];
  const foe = state.teams[other(team)];
  const cost = HOUSE_LEVELS[t.house]?.cost || {};
  const base = baseOf(team);
  const enemyBase = baseOf(other(team));
  const shrine = state.nodes.find(n => n.kind === 'relic') || { x: 0, z: 0, amount: 0, maximum: 4 };
  const hero = heroOf(state, team);
  const mate = state.units.find(x => x.team === team && x.role === 'helper' && x !== helper);
  const cap = carryCap(state, helper);

  const mySide = tw => (team === 0 ? tw.progress <= 0 : tw.progress >= 0);
  const towers = orderedTowers(state, team).flatMap(tw => [
    tw.owner === team ? 1 : tw.owner === null ? 0 : -1,
    (mySide(tw) ? 1 : -1) * Math.abs(tw.progress) / 100,
  ]);

  const enemiesNearHome = state.units.filter(x => x.team !== team && !x.down && dist(x, base) <= base.radius + 5).length;
  const myRaided = state.units.some(x => x.team !== team && x.action === 'raid') ? 1 : 0;
  const enemyGuarded = state.units.some(x => x.team !== team && !x.down && dist(x, enemyBase) <= enemyBase.radius + 2) ? 1 : 0;

  let wolfD = 1;
  for (const w of state.wolves) wolfD = Math.min(wolfD, dist(w, helper) / 40);
  const chased = state.wolves.some(w => w.target === helper.id) ? 1 : 0;

  const myTraps = state.traps.filter(x => x.team === team).length;
  const canTrap = t.stock.wood >= trapCost(state, team) && trapSpotsOf(team).some(p => !trapProblem(state, team, p.x, p.z)) ? 1 : 0;
  const day = (state.time % DAY_LENGTH) / DAY_LENGTH;

  const myAct = orderToSquadAction(helper.task || helper.order, team);
  const mateAct = mate && !mate.down ? orderToSquadAction(mate.task || mate.order, team) : null;

  return [
    ...STOCK_KEYS.map(k => Math.min(2, (t.stock[k] || 0) / 15)),
    Math.min(1, Math.max(0, (cost.wood || 0) - t.stock.wood) / 14),
    Math.min(1, Math.max(0, (cost.reeds || 0) - t.stock.reeds) / 8),
    Math.max(0, (cost.relic || 0) - t.stock.relic),
    canBuild(state, team) ? 1 : 0,
    t.house / 3,
    foe.house / 3,
    helper.food / 100,
    helper.water / 100,
    helper.warmth / 100,
    helper.health / 100,
    helper.carry.n / Math.max(1, cap),
    Math.min(1, dist(helper, base) / 80),
    helper.slot === 1 ? 0 : 1,
    state.time / MATCH_SECONDS,
    state.night ? 1 : 0,
    day,
    state.time >= TOWER_START - 15 ? 1 : 0,
    clamp((t.score - foe.score) / 50, -1, 1),
    t.score / WIN_POINTS,
    foe.score / WIN_POINTS,
    ...towers,
    shrine.amount / Math.max(1, shrine.maximum),
    Math.min(1, enemiesNearHome / 2),
    myRaided,
    enemyGuarded,
    Math.min(1, state.wolves.length / 4),
    wolfD,
    chased,
    myTraps / 3,
    canTrap,
    ...EVENTS.map(e => (state.event?.type === e ? 1 : state.forecast?.type === e ? 0.5 : 0)),
    ...onehot(SQUAD_ACTIONS, myAct),
    ...onehot(SQUAD_ACTIONS, mateAct),
    ...onehot(HERO_ACTIONS, hero?.aiGoal || null),
    ...onehot(CARD_IDS, t.card),
  ];
}

/** Lệnh nào hợp lệ cho Phụ tá tại thời điểm hiện tại. */
export function squadMaskOf(state, helper) {
  const team = helper.team;
  const t = state.teams[team];
  const nodeLeft = kind => state.nodes.some(n => n.kind === kind && n.amount >= 1) || state.loot.some(p => p.kind === kind);
  return SQUAD_ACTIONS.map(action => {
    if (action === 'trap') {
      return t.stock.wood >= trapCost(state, team) && trapSpotsOf(team).some(p => !trapProblem(state, team, p.x, p.z));
    }
    if (['water', 'food', 'wood', 'reeds', 'relic'].includes(action)) return nodeLeft(action);
    return true;
  });
}

export function newSquadBrain() {
  return createBrain(SQUAD_N_INPUTS, SQUAD_N_ACTIONS, {
    hidden: [48, 32],
    gamma: 0.9,
    replaySize: 16000,
    minReplay: 48,
    trainPerStep: 1,
    lr: 0.0006,
  });
}

export function ensureSquadBrain(brain) {
  if (!brain) return null;
  if (!brain.squadBrain) brain.squadBrain = newSquadBrain();
  return brain.squadBrain;
}

export function newHeroBrain() {
  const brain = createBrain(HERO_N_INPUTS, HERO_N_ACTIONS, {
    hidden: [64, 48],
    gamma: 0.92,
    replaySize: 20000,
    minReplay: 48,
    trainPerStep: 1,
    lr: 0.00045,
  });
  brain.squadBrain = newSquadBrain();
  return brain;
}

export function saveHeroBrain(brain, meta = {}) {
  const squad = ensureSquadBrain(brain);
  return {
    version: HERO_BRAIN_VERSION,
    inputs: HERO_N_INPUTS,
    actions: HERO_N_ACTIONS,
    ...meta,
    brain: serializeBrain(brain),
    squad: squad ? {
      inputs: SQUAD_N_INPUTS,
      actions: SQUAD_N_ACTIONS,
      brain: serializeBrain(squad),
    } : null,
  };
}

export function loadHeroBrain(data) {
  if (!data || data.version !== HERO_BRAIN_VERSION || data.inputs !== HERO_N_INPUTS || data.actions !== HERO_N_ACTIONS) return null;
  const brain = deserializeBrain(data.brain, HERO_N_INPUTS, HERO_N_ACTIONS);
  if (!brain) return null;
  // Tương thích bản lưu cũ (minReplay 256 -> 48 để học ngay cả ở trận thực chiến ngắn).
  if (brain.cfg && brain.cfg.minReplay > 48) brain.cfg.minReplay = 48;
  if (data.squad && data.squad.inputs === SQUAD_N_INPUTS && data.squad.actions === SQUAD_N_ACTIONS && data.squad.brain) {
    const squad = deserializeBrain(data.squad.brain, SQUAD_N_INPUTS, SQUAD_N_ACTIONS);
    brain.squadBrain = squad || newSquadBrain();
  } else {
    brain.squadBrain = newSquadBrain();
  }
  return brain;
}

export function cloneHeroBrain(brain) {
  if (!brain) return newHeroBrain();
  const cloned = deserializeBrain(serializeBrain(brain), HERO_N_INPUTS, HERO_N_ACTIONS) || newHeroBrain();
  if (cloned.cfg && cloned.cfg.minReplay > 48) cloned.cfg.minReplay = 48;
  if (brain.squadBrain) {
    cloned.squadBrain = deserializeBrain(serializeBrain(brain.squadBrain), SQUAD_N_INPUTS, SQUAD_N_ACTIONS) || newSquadBrain();
  } else {
    cloned.squadBrain = newSquadBrain();
  }
  return cloned;
}

// ---------- di chuyển & thực thi chiến thuật cho Thủ lĩnh ----------

function waypointTo(unit, target, state) {
  const crossing = Math.sign(unit.x) !== Math.sign(target.x) && Math.abs(target.x) > DUEL_MAP.river.halfWidth;
  if (!crossing) return target;
  const onBridge = DUEL_MAP.bridges.find(b => Math.abs(unit.z - b.z) <= b.halfLength - 0.5 && Math.abs(unit.x) < 6);
  if (onBridge) return { x: target.x > 0 ? 6 : -6, z: onBridge.z };
  const blocked = blockedFor(state, unit) || [];
  let best = null, bestD = Infinity;
  for (const b of DUEL_MAP.bridges) {
    if (blocked.includes(b.id)) continue;
    const entry = { x: unit.x > 0 ? 5 : -5, z: b.z };
    const d = dist(unit, entry) + Math.hypot(target.x - (target.x > 0 ? 5 : -5), target.z - b.z);
    if (d < bestD) { bestD = d; best = entry; }
  }
  return best || target;
}

function goHero(state, team, hero, target, stopDist = 0.8) {
  const wp = waypointTo(hero, target, state);
  const dx = wp.x - hero.x;
  const dz = wp.z - hero.z;
  const d = Math.hypot(dx, dz);
  if (wp === target && d <= stopDist) {
    setHeroInput(state, team, { mx: 0, mz: 0 });
    return true;
  }
  if (d < 0.25) {
    setHeroInput(state, team, { mx: 0, mz: 0 });
    return wp === target;
  }
  let mx = dx / d, mz = dz / d;
  const blocked = blockedFor(state, hero);
  if (!canWalkDuel(hero.x + mx * 1.2, hero.z + mz * 1.2, blocked)) {
    for (const a of [0.7, -0.7, 1.3, -1.3, 1.9, -1.9]) {
      const rx = mx * Math.cos(a) - mz * Math.sin(a);
      const rz = mx * Math.sin(a) + mz * Math.cos(a);
      if (canWalkDuel(hero.x + rx * 1.2, hero.z + rz * 1.2, blocked)) { mx = rx; mz = rz; break; }
    }
  }
  setHeroInput(state, team, { mx, mz });
  return false;
}

function nearestNodeOf(state, hero, kind) {
  let best = null, bestD = Infinity;
  for (const p of state.loot) {
    if (p.kind !== kind || p.n <= 0) continue;
    const d = dist(hero, p);
    if (d < bestD) { bestD = d; best = p; }
  }
  for (const n of state.nodes) {
    if (n.kind !== kind || n.amount < 1) continue;
    const d = dist(hero, n);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function freeTrapSpotForHero(state, hero) {
  let best = null, bestD = Infinity;
  for (const p of trapSpotsOf(hero.team)) {
    if (trapProblem(state, hero.team, p.x, p.z)) continue;
    const d = dist(hero, p);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

/** Thực thi 1 trong 12 chiến thuật cho Thủ lĩnh ở mỗi bước mô phỏng. */
export function executeHeroAction(state, team, actionName) {
  const hero = heroOf(state, team);
  if (!hero || hero.down || state.finished) return;
  const home = baseOf(team);
  const stand = () => setHeroInput(state, team, { mx: 0, mz: 0 });

  if (actionName === 'build') {
    if (canBuild(state, team)) build(state, team);
    if (hero.carry.n > 0) goHero(state, team, hero, home, 2.2);
    else stand();
    return;
  }

  if (actionName === 'home') {
    goHero(state, team, hero, home, 2.2);
    return;
  }

  if (actionName === 'trap') {
    if (!trapProblem(state, team, hero.x, hero.z) && trapSpotsOf(team).some(p => dist(hero, p) < 3.2)) {
      placeTrap(state, team, hero.x, hero.z, hero);
      stand();
      return;
    }
    const spot = freeTrapSpotForHero(state, hero);
    if (!spot) { goHero(state, team, hero, home, 2.2); return; }
    if (goHero(state, team, hero, spot, 0.9)) {
      placeTrap(state, team, hero.x, hero.z, hero);
      stand();
    }
    return;
  }

  if (actionName === 'barricade') {
    const nearB = nearestBridge(state, team);
    if (nearB && !barricadeProblem(state, team, nearB)) {
      placeBarricade(state, team, nearB);
      stand();
      return;
    }
    const targetBridge = foeApproachingBridge(state, team)
      || DUEL_MAP.bridges.find(b => !state.barricades.some(x => x.bridge === b.id));
    if (!targetBridge) { goHero(state, team, hero, home, 2.2); return; }
    const sideX = team === 0 ? -4 : 4;
    if (goHero(state, team, hero, { x: sideX, z: targetBridge.z }, 2.2)) {
      if (!barricadeProblem(state, team, targetBridge.id)) placeBarricade(state, team, targetBridge.id);
      stand();
    }
    return;
  }

  if (actionName === 'tower_home' || actionName === 'tower_far') {
    const tw = towerByAction(state, team, actionName);
    if (tw) goHero(state, team, hero, tw, 1.8);
    else stand();
    return;
  }

  if (actionName === 'raid') {
    if (hero.carry.n >= carryCap(state, hero)) { goHero(state, team, hero, home, 2.2); return; }
    const eb = baseOf(other(team));
    if (dist(hero, eb) <= eb.radius - 1.2) stand();
    else goHero(state, team, hero, eb, eb.radius - 1.5);
    return;
  }

  const kind = actionName === 'shrine' ? 'relic' : actionName;
  if (hero.carry.n >= carryCap(state, hero) || (hero.carry.n > 0 && hero.carry.kind !== kind)) {
    goHero(state, team, hero, home, 2.2);
    return;
  }
  if (hero.action === 'gather' && (!hero.carry.kind || hero.carry.kind === kind)) {
    stand();
    return;
  }
  const node = nearestNodeOf(state, hero, kind);
  if (!node) {
    goHero(state, team, hero, home, 2.2);
    return;
  }
  if (dist(hero, node) <= UNIT.reach - 0.35) {
    stand();
    return;
  }
  if (kind === 'relic') {
    goHero(state, team, hero, { x: node.x + (team === 0 ? -1.4 : 1.4), z: node.z }, 0.9);
  } else {
    goHero(state, team, hero, node, UNIT.reach - 0.45);
  }
}

/** Luật mẫu thông minh cho Thủ lĩnh theo phong cách (dùng dạy khởi đầu, đồng bộ nghề và sửa lỗi sau trận thua). */
export function heuristicHeroAction(state, hero, style = 'balanced') {
  const team = hero.team;
  const t = state.teams[team];
  const foe = state.teams[other(team)];
  if (canBuild(state, team)) return 'build';

  const chased = state.wolves.some(w => w.target === hero.id && dist(w, hero) < 11);
  const needsHome = chased || hero.food < 38 || hero.water < 38 || hero.health < 42 || (state.night && hero.warmth < 48);
  const cap = carryCap(state, hero);
  if (needsHome || hero.carry.n >= cap || (hero.carry.kind === 'relic' && hero.carry.n > 0)) return 'home';

  const nextCost = HOUSE_LEVELS[t.house]?.cost || {};
  if (style !== 'greedy') {
    const spareWood = t.stock.wood - (nextCost.wood || 0) - 3;
    const foeBridge = foeApproachingBridge(state, team);
    if (foeBridge && t.barricadeCd <= 0 && spareWood >= barricadeCost(state, team) && Math.hypot(hero.x, hero.z - foeBridge.z) < 14) {
      return 'barricade';
    }
    if (spareWood >= trapCost(state, team) && trapSpotsOf(team).some(p => dist(hero, p) < 4 && !trapProblem(state, team, p.x, p.z))) {
      return 'trap';
    }
  }

  const shrine = state.nodes.find(n => n.kind === 'relic');
  if (shrine && shrine.amount >= 1 && !hero.carry.n && (!state.night || hero.warmth > 65)) return 'shrine';

  const enemyBase = baseOf(other(team));
  const enemyGuarded = state.units.some(x => x.team !== team && !x.down && dist(x, enemyBase) <= enemyBase.radius + 1);
  const enemyLoot = STOCK_KEYS.reduce((s, k) => s + (foe.stock[k] || 0), 0);
  if (style === 'aggressive' && !state.night && !enemyGuarded && enemyLoot > 6 && hero.carry.n < 2) return 'raid';

  const [twHome, twFar] = orderedTowers(state, team);
  if (style !== 'greedy' && state.time >= TOWER_START - 15 && !state.night && !hero.carry.n) {
    if (twHome.owner !== team) return 'tower_home';
    if (style === 'aggressive' && twFar.owner !== team) return 'tower_far';
  }

  if (t.stock.water < 4 && state.nodes.some(n => n.kind === 'water')) return 'water';
  if (t.stock.food < 4 && state.nodes.some(n => n.kind === 'food' && n.amount >= 1)) return 'food';

  if ((nextCost.reeds || 0) > t.stock.reeds && state.nodes.some(n => n.kind === 'reeds' && n.amount >= 1)) return 'reeds';
  if (state.nodes.some(n => n.kind === 'wood' && n.amount >= 1)) return 'wood';
  return 'home';
}

/** Luật mẫu điều phối ăn ý 2 Phụ tá (dùng làm giáo viên cho squadBrain và rút kinh nghiệm sau trận thua). */
export function heuristicSquadOrder(state, helper, style = 'balanced') {
  const team = helper.team;
  const t = state.teams[team];
  const base = baseOf(team);
  const hero = heroOf(state, team);
  const mate = state.units.find(x => x.team === team && x.role === 'helper' && x !== helper);
  const mateAct = mate && !mate.down ? orderToSquadAction(mate.task || mate.order, team) : null;
  const nodeLeft = kind => state.nodes.some(n => n.kind === kind && n.amount >= 1) || state.loot.some(p => p.kind === kind);

  const enemiesNearHome = state.units.filter(x => x.team !== team && !x.down && dist(x, base) <= base.radius + 5).length;
  const raided = state.units.some(x => x.team !== team && x.action === 'raid');
  if ((raided || enemiesNearHome > 0) && mateAct !== 'guard') return 'guard';

  // Đêm lạnh thiếu gỗ giữ lửa
  if (state.night && t.stock.wood < 4 && mateAct !== 'wood' && nodeLeft('wood')) return 'wood';

  // Giữ kho nước và thức ăn không bị cạn (dễ gây tụt sức / gục)
  const waterNeed = state.event?.type === 'drought' ? 9 : 6;
  if (t.stock.water < waterNeed && mateAct !== 'water' && nodeLeft('water')) return 'water';
  if (t.stock.food < 6 && mateAct !== 'food' && nodeLeft('food')) return 'food';

  const nextCost = HOUSE_LEVELS[t.house]?.cost || {};
  const needReeds = (nextCost.reeds || 0) > t.stock.reeds;
  const needWood = (nextCost.wood || 0) > t.stock.wood;

  // Phụ tá 1 thiên về hậu cần (ăn/uống + hỗ trợ vật liệu); Phụ tá 2 thiên về vật liệu/tháp/bẫy.
  if (helper.slot === 1) {
    if (t.stock.water < 10 && mateAct !== 'water' && nodeLeft('water')) return 'water';
    if (t.stock.food < 10 && mateAct !== 'food' && nodeLeft('food')) return 'food';
  }

  // Thiếu vật liệu xây nhà
  if (needReeds && mateAct !== 'reeds' && nodeLeft('reeds') && !state.night) return 'reeds';
  if (needWood && mateAct !== 'wood' && nodeLeft('wood')) return 'wood';

  // Tháp canh khi đã mở tính điểm (ban ngày, không sương mù)
  const [twHome, twFar] = orderedTowers(state, team);
  const towersActive = state.time >= TOWER_START - 20 && !state.night && state.event?.type !== 'fog';
  if (towersActive && style !== 'greedy') {
    if (twHome.owner !== team && hero?.aiGoal !== 'tower_home' && mateAct !== 'tower_home') return 'tower_home';
    if (style === 'aggressive' && twFar.owner !== team && hero?.aiGoal !== 'tower_far' && mateAct !== 'tower_far') return 'tower_far';
  }

  // Đặt bẫy chặn cầu khi dư gỗ
  const spareWood = t.stock.wood - (nextCost.wood || 0) - 3;
  const myTraps = state.traps.filter(x => x.team === team).length;
  if (style !== 'greedy' && myTraps < 2 && spareWood >= trapCost(state, team) && mateAct !== 'trap' && trapSpotsOf(team).some(p => !trapProblem(state, team, p.x, p.z))) {
    return 'trap';
  }

  // Hỗ trợ lấy cổ vật nếu Thủ lĩnh đang làm việc khác
  const shrine = state.nodes.find(n => n.kind === 'relic');
  if (!state.night && shrine && shrine.amount >= 1 && hero?.aiGoal !== 'shrine' && mateAct !== 'relic' && t.stock.water >= 6 && t.stock.food >= 6) {
    return 'relic';
  }

  if (helper.slot === 1) {
    return t.stock.water <= t.stock.food && nodeLeft('water') ? 'water' : (nodeLeft('food') ? 'food' : 'guard');
  }
  if (t.stock.wood < 12 && nodeLeft('wood')) return 'wood';
  if (t.stock.reeds < 8 && nodeLeft('reeds') && !state.night) return 'reeds';
  if (towersActive && mateAct !== 'tower_home') return 'tower_home';
  return 'guard';
}

/** Suy đoán hành động chiến thuật mà người chơi đang tự làm bằng tay để não bắt chước / rút kinh nghiệm. */
export function inferHeroAction(state, hero, prevPos = null, recentCmd = null) {
  if (!hero || hero.down) return null;
  if (recentCmd === 'build' || recentCmd === 'trap' || recentCmd === 'barricade') return recentCmd;
  const team = hero.team;
  const base = baseOf(team);
  const enemyBase = baseOf(other(team));

  if (hero.action === 'raid' || dist(hero, enemyBase) <= enemyBase.radius + 3) return 'raid';
  if (hero.action === 'gather') {
    let best = null, bestD = UNIT.reach + 1.5;
    for (const n of state.nodes) {
      const d = dist(hero, n);
      if (d < bestD) { bestD = d; best = n; }
    }
    if (best) return best.kind === 'relic' ? 'shrine' : best.kind;
  }

  const [twHome, twFar] = orderedTowers(state, team);
  if (dist(hero, twHome) <= twHome.radius + 1.5) return 'tower_home';
  if (dist(hero, twFar) <= twFar.radius + 1.5) return 'tower_far';
  if (dist(hero, base) <= base.radius + 1 && (hero.carry.n === 0 || hero.food < 65 || hero.water < 65 || state.night)) return 'home';

  if (prevPos) {
    const vx = hero.x - prevPos.x;
    const vz = hero.z - prevPos.z;
    const speed = Math.hypot(vx, vz);
    if (speed > 0.6) {
      const ux = vx / speed, uz = vz / speed;
      const shrine = state.nodes.find(n => n.kind === 'relic');
      const candidates = [
        { action: 'home', p: base },
        { action: 'raid', p: enemyBase },
        { action: 'tower_home', p: twHome },
        { action: 'tower_far', p: twFar },
      ];
      if (shrine && shrine.amount >= 1) candidates.push({ action: 'shrine', p: shrine });
      for (const kind of ['wood', 'reeds', 'food', 'water']) {
        const n = nearestNodeOf(state, hero, kind);
        if (n) candidates.push({ action: kind, p: n });
      }
      let bestAct = null, bestScore = 0.55;
      for (const c of candidates) {
        const dx = c.p.x - hero.x, dz = c.p.z - hero.z;
        const d = Math.hypot(dx, dz);
        if (d < 1) continue;
        const align = (dx * ux + dz * uz) / d;
        const prox = 1 / (1 + d / 35);
        const sc = align * 0.78 + prox * 0.22;
        if (align > 0.5 && sc > bestScore) { bestScore = sc; bestAct = c.action; }
      }
      if (bestAct) return bestAct;
    }
  }
  return null;
}

/** Tóm tắt bài học tiếng Việt sau trận thua (hoặc trận thắng sát nút) dựa trên thống kê trận đấu. */
function diagnoseMatchLesson(state, team) {
  const t = state.teams[team];
  const foe = state.teams[other(team)];
  const lost = state.winner !== null && state.winner !== 'draw' && state.winner !== team;
  if (!lost) {
    if (state.winner === team) {
      return `Củng cố chiến thuật thắng ${t.score}–${foe.score} (nhà bậc ${t.house}, ${t.stats.relics} cổ vật).`;
    }
    return `Ghi nhớ thế trận hoà ${t.score}–${foe.score} để bứt phá mạnh hơn ở cuối trận.`;
  }

  const tips = [];
  if ((t.stats.downs || 0) >= 2 || (heroOf(state, team)?.lives ?? 3) <= 0) {
    tips.push('giữ mạng Thủ lĩnh tốt hơn và về lửa trại sớm khi đói/lạnh/gặp sói');
  }
  if ((foe.stats.towerPoints || 0) > (t.stats.towerPoints || 0) + 8) {
    tips.push('điều Phụ tá và Thủ lĩnh tranh Tháp canh sớm hơn');
  }
  if (foe.house > t.house) {
    tips.push('ưu tiên gom gỗ/lau và nâng cấp nhà sớm hơn');
  }
  if ((foe.stats.relics || 0) > (t.stats.relics || 0)) {
    tips.push('tranh Đền Cổ và dâng cổ vật quyết liệt hơn');
  }
  if ((foe.stats.raids || 0) > 0) {
    tips.push('cắt cử Phụ tá canh trại và đặt bẫy chặn lẻn trại');
  }
  if (!tips.length) {
    tips.push('phối hợp 2 Phụ tá thu tài nguyên và giữ nhịp điểm tốt hơn');
  }
  return `Rút kinh nghiệm trận thua (${t.score}–${foe.score}): ${tips.slice(0, 2).join('; ')}.`;
}

/**
 * Bộ điều khiển não Người quản lý cho một đội (hoặc nhiều đội) trong 1 trận.
 * - Tự lái Thủ lĩnh (`autoStart` / `setAuto`)
 * - Tự điều phối 2 Phụ tá (`autoHelpers` / `setAutoHelpers`)
 * - Bắt chước lối chơi Thủ lĩnh + lệnh Phụ tá của người chơi (`imitateHuman`)
 * - Nhận phản hồi Khen/Nhắc trực tiếp (`feedback`)
 * - Rút kinh nghiệm sâu sau mỗi trận thua (`finish`)
 */
export function createHeroController(brain, opts = {}) {
  const squadBrain = brain ? ensureSquadBrain(brain) : null;
  const teams = Array.isArray(opts.teams) ? opts.teams : [opts.team ?? 0];
  const learn = Boolean(opts.learn);
  const imitateHuman = Boolean(opts.imitateHuman);
  const epsilon = opts.epsilon ?? 0.06;
  const teacher = opts.teacher ?? 0;
  const teacherStyle = opts.teacherStyle || 'balanced';
  const learnMultiplier = clamp(Number(opts.learnMultiplier) || 1, 0.5, 2.5);
  const rand = opts.rand || Math.random;
  const demos = opts.demos || null;
  const squadDemos = opts.squadDemos || null;

  const autoMap = new Map();
  const autoHelpersMap = new Map();
  for (const t of teams) {
    autoMap.set(t, Boolean(opts.autoStart));
    autoHelpersMap.set(t, opts.autoHelpers !== undefined ? Boolean(opts.autoHelpers) : Boolean(opts.autoStart));
  }

  // Trạng thái học tăng cường cho Thủ lĩnh
  const pending = new Map(); // team → { x, action, mask, bestHint, diff, score, house, relics, raids, knocks, delivered }
  const heroEpisodes = new Map(); // team → [{ x, action, mask, bestHint, reward, nextX, nextMask, diffDelta, knocked, fromHuman }]
  const lastDecision = new Map(); // team → { x, action, actionName, mask, at }
  const avoidOnce = new Map(); // team → actionIndex cần tránh ngay sau khi bị Nhắc
  const decideTimers = new Map();

  // Trạng thái học & điều phối 2 Phụ tá
  const squadPending = new Map(); // unit.id → { team, x, action, mask, bestHint, diff, delivered, knocks, stockBefore, kind }
  const squadEpisodes = new Map(); // team → [{ x, action, mask, bestHint, reward, nextX, nextMask, diffDelta, knocked }]
  const lastSquadDecision = new Map(); // team → { unitId, x, action, order, mask, at }
  const squadAvoidOnce = new Map(); // unit.id → actionIndex
  const squadTimers = new Map(); // unit.id → seconds
  const manualHelperLocks = new Map(); // `${team}:${slot}` → unlockAtTime

  // Theo dõi bắt chước người chơi
  const humanTrack = new Map(); // team → { timer, prevPos, lastPending }
  const humanDemos = [];
  const humanSquadDemos = [];
  const matchHumanDemos = new Map(); // team → [{ x, action, mask }]
  const matchHumanSquadDemos = new Map(); // team → [{ x, action, mask }]
  const actionCounts = {};
  const lastReviews = new Map(); // team → { won, draw, lost, lossLessons, helperCommands, lesson }

  let decisions = 0;
  let helperCommands = 0;
  let imitations = 0;
  let feedbacks = 0;
  let lossLessons = 0;

  const diffOf = (state, team) => state.teams[team].score - state.teams[other(team)].score;
  const lockKey = (team, slot) => `${team}:${slot}`;

  function pushEpisode(map, team, item, maxLen = 180) {
    let arr = map.get(team);
    if (!arr) { arr = []; map.set(team, arr); }
    arr.push(item);
    if (arr.length > maxLen) arr.shift();
  }

  function rewardSince(state, hero, p) {
    const t = state.teams[hero.team];
    const diffDelta = diffOf(state, hero.team) - p.diff;
    let r = diffDelta * 0.9;
    r += (t.house - p.house) * 3.5;
    r += (t.stats.relics - p.relics) * 2.5;
    r += (t.stats.raids - p.raids) * 0.8;
    const got = (hero.delivered || 0) - p.delivered;
    if (got > 0) r += got * 0.25;
    const knocked = (hero.knocks || 0) > p.knocks;
    if (knocked) r -= 9;
    if (hero.health < 25) r -= 0.6;
    return { reward: r * learnMultiplier, diffDelta, knocked };
  }

  function squadRewardSince(state, u, p) {
    const diffDelta = diffOf(state, u.team) - p.diff;
    let r = diffDelta * 0.85;
    const got = (u.delivered || 0) - p.delivered;
    if (got > 0 && p.kind) {
      r += got * ((p.stockBefore[p.kind] ?? 99) < 12 ? 0.3 : 0.08);
    }
    const knocked = (u.knocks || 0) > p.knocks;
    if (knocked) r -= 5.5;
    return { reward: r * learnMultiplier, diffDelta, knocked };
  }

  function chooseHero(state, hero, x, mask) {
    const hintName = heuristicHeroAction(state, hero, teacherStyle);
    const hintIdx = HERO_ACTIONS.indexOf(hintName);
    if (!brain) return { action: hintIdx >= 0 ? hintIdx : 0, hintIdx };
    let allowed = mask.map((m, i) => (m ? i : -1)).filter(i => i >= 0);
    if (!allowed.length) return { action: 0, hintIdx };
    const ban = avoidOnce.get(hero.team);
    if (ban !== undefined && allowed.length > 1) {
      allowed = allowed.filter(i => i !== ban);
      avoidOnce.delete(hero.team);
    }
    if (teacher > 0 && rand() < teacher && hintIdx >= 0 && mask[hintIdx]) {
      demos?.push({ x: Float32Array.from(x), action: hintIdx, mask });
      return { action: hintIdx, hintIdx };
    }
    if (rand() < epsilon) {
      const a = rand() < 0.45 && hintIdx >= 0 && mask[hintIdx]
        ? hintIdx
        : allowed[Math.floor(rand() * allowed.length)];
      return { action: a, hintIdx };
    }
    const q = predictQ(brain, x);
    let best = allowed[0];
    for (const i of allowed) if (q[i] > q[best]) best = i;
    return { action: best, hintIdx };
  }

  function chooseSquad(state, helper, x, mask) {
    const hintName = heuristicSquadOrder(state, helper, teacherStyle);
    const hintIdx = SQUAD_ACTIONS.indexOf(hintName);
    if (!squadBrain) return { action: hintIdx >= 0 ? hintIdx : 0, hintIdx };
    let allowed = mask.map((m, i) => (m ? i : -1)).filter(i => i >= 0);
    if (!allowed.length) return { action: SQUAD_ACTIONS.indexOf('guard'), hintIdx };
    const ban = squadAvoidOnce.get(helper.id);
    if (ban !== undefined && allowed.length > 1) {
      allowed = allowed.filter(i => i !== ban);
      squadAvoidOnce.delete(helper.id);
    }
    if (teacher > 0 && rand() < teacher && hintIdx >= 0 && mask[hintIdx]) {
      squadDemos?.push({ x: Float32Array.from(x), action: hintIdx, mask });
      return { action: hintIdx, hintIdx };
    }
    if (rand() < epsilon) {
      const a = rand() < 0.5 && hintIdx >= 0 && mask[hintIdx]
        ? hintIdx
        : allowed[Math.floor(rand() * allowed.length)];
      return { action: a, hintIdx };
    }
    const q = predictQ(squadBrain, x);
    let best = allowed[0];
    for (const i of allowed) if (q[i] > q[best]) best = i;
    return { action: best, hintIdx };
  }

  function decideHero(state, hero) {
    const team = hero.team;
    const x = Float32Array.from(heroFeaturesOf(state, hero));
    const mask = heroMaskOf(state, hero);
    const prev = pending.get(team);
    if (prev && learn && brain) {
      const { reward, diffDelta, knocked } = rewardSince(state, hero, prev);
      remember(brain, prev.x, prev.action, reward, x, mask, false);
      pushEpisode(heroEpisodes, team, {
        x: prev.x, action: prev.action, mask: prev.mask, bestHint: prev.bestHint,
        reward, nextX: x, nextMask: mask, diffDelta, knocked, fromHuman: false,
      });
    }
    const { action, hintIdx } = chooseHero(state, hero, x, mask);
    const actionName = HERO_ACTIONS[action] || 'home';
    hero.aiGoal = actionName;
    const t = state.teams[team];
    pending.set(team, {
      x, action, mask, bestHint: hintIdx,
      diff: diffOf(state, team),
      score: t.score,
      house: t.house,
      relics: t.stats.relics,
      raids: t.stats.raids,
      knocks: hero.knocks || 0,
      delivered: hero.delivered || 0,
    });
    lastDecision.set(team, { x, action, actionName, mask, at: state.time });
    actionCounts[actionName] = (actionCounts[actionName] || 0) + 1;
    decisions += 1;
  }

  function decideHelper(state, helper) {
    const team = helper.team;
    const x = Float32Array.from(squadFeaturesOf(state, helper));
    const mask = squadMaskOf(state, helper);
    const prev = squadPending.get(helper.id);
    if (prev && learn && squadBrain) {
      const { reward, diffDelta, knocked } = squadRewardSince(state, helper, prev);
      remember(squadBrain, prev.x, prev.action, reward, x, mask, false);
      pushEpisode(squadEpisodes, team, {
        x: prev.x, action: prev.action, mask: prev.mask, bestHint: prev.bestHint,
        reward, nextX: x, nextMask: mask, diffDelta, knocked,
      });
    }
    const { action, hintIdx } = chooseSquad(state, helper, x, mask);
    const actionName = SQUAD_ACTIONS[action] || 'guard';
    const concreteOrder = squadActionToOrder(actionName, team);
    const changed = helper.order !== concreteOrder;
    setOrder(state, team, helper.slot, concreteOrder);
    if (changed) helperCommands += 1;
    const t = state.teams[team];
    squadPending.set(helper.id, {
      team, x, action, mask, bestHint: hintIdx,
      diff: diffOf(state, team),
      delivered: helper.delivered || 0,
      knocks: helper.knocks || 0,
      kind: ['water', 'food', 'wood', 'reeds', 'relic'].includes(actionName) ? actionName : null,
      stockBefore: { ...t.stock },
    });
    lastSquadDecision.set(team, { unitId: helper.id, slot: helper.slot, x, action, actionName, order: concreteOrder, mask, at: state.time });
  }

  function learnFromHumanSample(state, hero, actionName) {
    if (!brain || !imitateHuman || !actionName) return;
    const actionIdx = HERO_ACTIONS.indexOf(actionName);
    if (actionIdx < 0) return;
    const mask = heroMaskOf(state, hero);
    if (!mask[actionIdx]) return;
    const x = Float32Array.from(heroFeaturesOf(state, hero));
    const sample = { x, action: actionIdx, mask };
    humanDemos.push(sample);
    if (humanDemos.length > 300) humanDemos.shift();
    pushEpisode(matchHumanDemos, hero.team, sample, 120);

    // Ghi nhận quỹ đạo lái tay để nếu trận thua thì não vẫn rút kinh nghiệm được từ sai lầm!
    const tr = humanTrack.get(hero.team);
    const hintIdx = HERO_ACTIONS.indexOf(heuristicHeroAction(state, hero, teacherStyle));
    if (learn && tr?.lastPending) {
      const { reward, diffDelta, knocked } = rewardSince(state, hero, tr.lastPending);
      remember(brain, tr.lastPending.x, tr.lastPending.action, reward, x, mask, false);
      pushEpisode(heroEpisodes, hero.team, {
        x: tr.lastPending.x, action: tr.lastPending.action, mask: tr.lastPending.mask,
        bestHint: tr.lastPending.bestHint, reward, nextX: x, nextMask: mask,
        diffDelta, knocked, fromHuman: true,
      });
    }
    const t = state.teams[hero.team];
    if (tr) {
      tr.lastPending = {
        x, action: actionIdx, mask, bestHint: hintIdx,
        diff: diffOf(state, hero.team),
        score: t.score, house: t.house,
        relics: t.stats.relics, raids: t.stats.raids,
        knocks: hero.knocks || 0, delivered: hero.delivered || 0,
      };
    }

    const batch = [sample];
    for (let i = 0; i < Math.min(7, humanDemos.length - 1); i++) {
      batch.push(humanDemos[Math.floor(rand() * humanDemos.length)]);
    }
    imitate(brain, batch, 0.75 * learnMultiplier);
    imitations += 1;
  }

  function learnFromHumanHelperOrder(state, team, slot, order) {
    if (!squadBrain || !imitateHuman) return;
    const helper = state.units.find(x => x.team === team && x.slot === slot && x.role === 'helper');
    if (!helper || helper.down) return;
    const actName = orderToSquadAction(order, team);
    if (!actName) return;
    const actionIdx = SQUAD_ACTIONS.indexOf(actName);
    if (actionIdx < 0) return;
    const mask = squadMaskOf(state, helper);
    if (!mask[actionIdx]) return;
    const x = Float32Array.from(squadFeaturesOf(state, helper));
    const sample = { x, action: actionIdx, mask };
    humanSquadDemos.push(sample);
    if (humanSquadDemos.length > 240) humanSquadDemos.shift();
    pushEpisode(matchHumanSquadDemos, team, sample, 80);

    const batch = [sample];
    for (let i = 0; i < Math.min(5, humanSquadDemos.length - 1); i++) {
      batch.push(humanSquadDemos[Math.floor(rand() * humanSquadDemos.length)]);
    }
    imitate(squadBrain, batch, 0.85 * learnMultiplier);
    imitations += 1;
  }

  /**
   * Rút kinh nghiệm sâu sau trận thua (hoặc củng cố nhẹ sau trận thắng) cho 1 mạng (Thủ lĩnh hoặc Phụ tá).
   * - Đẩy tín hiệu phạt lan truyền ngược (retrospective credit) cho chuỗi quyết định cuối/sai lầm.
   * - Nudge giảm Q của những nước đi dẫn tới tụt điểm / gục và gợi ý nước đi hợp lý hơn ở đúng thế trận đó.
   */
  function reviewLossForNet(net, episodes, { maxSteps = 32, maxCorrections = 8, penaltyBase = 8.5, winDemos = null, won = false, lost = false } = {}) {
    if (!net) return 0;
    let lessons = 0;

    if (won && winDemos?.length) {
      const passes = Math.min(4, Math.max(1, Math.ceil(winDemos.length / 8)));
      for (let p = 0; p < passes; p++) {
        const batch = [];
        for (let j = 0; j < Math.min(16, winDemos.length); j++) {
          batch.push(winDemos[Math.floor(rand() * winDemos.length)]);
        }
        imitate(net, batch, 0.7 * learnMultiplier);
      }
      return 0;
    }

    if (!lost || !episodes?.length) return 0;

    const tail = episodes.slice(-maxSteps);
    const n = tail.length;
    const mistakes = [];

    // 1. Lan truyền phạt ngược toàn chuỗi quyết định trong trận thua vào Replay Buffer (PER)
    for (let i = n - 1; i >= 0; i--) {
      const step = tail[i];
      const stepsFromEnd = n - 1 - i;
      const decay = Math.pow(0.88, stepsFromEnd);
      let retro = -penaltyBase * decay;
      if (step.knocked) retro -= 4.5;
      if (step.diffDelta < 0) retro += Math.max(-5, step.diffDelta * 0.6);
      retro *= learnMultiplier;
      remember(net, step.x, step.action, step.reward + retro, step.nextX, step.nextMask, i === n - 1);

      const badness = (step.knocked ? 12 : 0) + (step.diffDelta < 0 ? -step.diffDelta * 2 : 0) + decay * 4;
      if (step.bestHint >= 0 && step.bestHint !== step.action && step.mask?.[step.bestHint]) {
        mistakes.push({ step, badness });
      }
    }

    // 2. Sửa trực tiếp những nước đi sai nặng nhất trong trận thua (hạ Q nước sai + chỉ nước thay thế tốt hơn)
    mistakes.sort((a, b) => b.badness - a.badness);
    const picked = mistakes.slice(0, maxCorrections);
    if (picked.length) {
      const fixBatch = [];
      for (const { step } of picked) {
        nudge(net, step.x, step.action, -2.4 * learnMultiplier);
        fixBatch.push({ x: step.x, action: step.bestHint, mask: step.mask });
        lessons += 1;
      }
      const rounds = Math.min(3, Math.max(1, Math.ceil(fixBatch.length / 3)));
      for (let r = 0; r < rounds; r++) {
        imitate(net, fixBatch, 0.85 * learnMultiplier);
      }
    } else if (tail.length) {
      // Nếu không có gợi ý khác biệt, vẫn hạ nhẹ Q của 3 nước cuối dẫn tới thất bại.
      const lastFew = tail.slice(-3);
      for (const step of lastFew) {
        nudge(net, step.x, step.action, -1.8 * learnMultiplier);
        lessons += 1;
      }
    }

    return lessons;
  }

  return {
    get decisions() { return decisions; },
    get helperCommands() { return helperCommands; },
    get imitations() { return imitations; },
    get feedbacks() { return feedbacks; },
    get lossLessons() { return lossLessons; },
    get actionCounts() { return { ...actionCounts }; },
    lastReview(team) { return lastReviews.get(team) || null; },
    isAuto(team) { return Boolean(autoMap.get(team)); },
    isAutoHelpers(team) { return Boolean(autoHelpersMap.get(team)); },
    setAuto(team, enabled, state = null) {
      if (!teams.includes(team)) return false;
      const next = Boolean(enabled);
      autoMap.set(team, next);
      decideTimers.set(team, 0);
      if (!next) {
        pending.delete(team);
        if (state) {
          const hero = heroOf(state, team);
          if (hero) {
            hero.aiAuto = false;
            hero.aiGoal = null;
          }
          setHeroInput(state, team, { mx: 0, mz: 0 });
        }
      } else if (state) {
        const hero = heroOf(state, team);
        if (hero) hero.aiAuto = true;
      }
      return true;
    },
    setAutoHelpers(team, enabled, state = null) {
      if (!teams.includes(team)) return false;
      const next = Boolean(enabled);
      autoHelpersMap.set(team, next);
      if (state) {
        const hero = heroOf(state, team);
        if (hero) hero.aiHelpers = next;
        for (const h of helpersOf(state, team)) {
          squadTimers.set(h.id, 0);
          manualHelperLocks.delete(lockKey(team, h.slot));
          if (!next) squadPending.delete(h.id);
        }
      }
      return true;
    },
    recordHumanCmd(state, team, cmdType, cmd = null) {
      if (cmdType === 'order' && cmd) {
        // Nếu người chơi tự bấm lệnh cụ thể cho Phụ tá, tạm giữ lệnh đó 12 giây và dạy squadBrain bắt chước!
        if (cmd.order === 'auto') {
          manualHelperLocks.delete(lockKey(team, cmd.slot));
          const h = state.units.find(x => x.team === team && x.slot === cmd.slot && x.role === 'helper');
          if (h) squadTimers.set(h.id, 0);
        } else {
          if (this.isAutoHelpers(team)) {
            manualHelperLocks.set(lockKey(team, cmd.slot), state.time + MANUAL_HELPER_LOCK_SECONDS);
          }
          learnFromHumanHelperOrder(state, team, cmd.slot, cmd.order);
        }
        return;
      }
      if (!imitateHuman || this.isAuto(team)) return;
      const hero = heroOf(state, team);
      if (!hero || hero.down) return;
      if (cmdType === 'build' || cmdType === 'trap' || cmdType === 'barricade') {
        learnFromHumanSample(state, hero, cmdType);
      }
    },
    /** Khen (delta > 0) hoặc Nhắc (delta < 0) cho quyết định gần nhất của AI Quản lý (cả Thủ lĩnh & Phụ tá). */
    feedback(team, delta, state = null) {
      if (!brain) return { ok: false, message: 'Chưa có bộ não Người quản lý.' };
      const lastH = lastDecision.get(team);
      const lastS = lastSquadDecision.get(team);
      const heroActive = this.isAuto(team) && Boolean(lastH);
      const squadActive = this.isAutoHelpers(team) && Boolean(lastS);
      if (!lastH && !lastS) {
        return { ok: false, message: 'AI Quản lý chưa đưa ra quyết định nào trong trận này.' };
      }

      const scaled = delta * learnMultiplier;
      let mainRes = null;
      let label = '';

      if (heroActive || (!squadActive && lastH)) {
        mainRes = nudge(brain, lastH.x, lastH.action, scaled);
        label = heroActionLabel(lastH.actionName, team);
        if (delta < 0) {
          avoidOnce.set(team, lastH.action);
          decideTimers.set(team, 0);
        }
      }
      if (squadBrain && squadActive && lastS) {
        const sRes = nudge(squadBrain, lastS.x, lastS.action, scaled * (heroActive ? 0.5 : 1));
        if (!mainRes) {
          mainRes = sRes;
          label = `điều Phụ tá ${lastS.slot === 1 ? 'Mộc' : 'Sen'} (${lastS.actionName})`;
        }
        if (delta < 0) {
          squadAvoidOnce.set(lastS.unitId, lastS.action);
          squadTimers.set(lastS.unitId, 0);
        }
      }

      feedbacks += 1;
      const verb = delta > 0 ? 'Đã khen' : 'Đã nhắc';
      return {
        ok: true,
        action: lastH?.actionName || lastS?.actionName || '',
        label,
        before: mainRes?.before ?? 0,
        after: mainRes?.after ?? 0,
        message: `${verb} Quản lý về việc "${label}"${delta < 0 ? ' — đang chọn lại hướng khác!' : '!'}`,
      };
    },
    step(state, dt) {
      if (state.finished) return;
      for (const team of teams) {
        const hero = heroOf(state, team);
        const autoOn = Boolean(autoMap.get(team));
        const helpersOn = Boolean(autoHelpersMap.get(team));
        if (hero) {
          hero.aiAuto = autoOn;
          hero.aiHelpers = helpersOn;
        }

        // 1. Điều khiển Thủ lĩnh (hoặc quan sát người chơi lái tay)
        if (hero && !hero.down) {
          if (autoOn) {
            let tLeft = (decideTimers.get(team) ?? 0) - dt;
            if (tLeft <= 0 || !hero.aiGoal) {
              decideHero(state, hero);
              tLeft = HERO_DECIDE_SECONDS;
            }
            decideTimers.set(team, tLeft);
            executeHeroAction(state, team, hero.aiGoal);
          } else if (imitateHuman) {
            let tr = humanTrack.get(team);
            if (!tr) { tr = { timer: HUMAN_IMITATE_SECONDS, prevPos: { x: hero.x, z: hero.z }, lastPending: null }; humanTrack.set(team, tr); }
            tr.timer -= dt;
            if (tr.timer <= 0) {
              const inferred = inferHeroAction(state, hero, tr.prevPos, null);
              if (inferred) learnFromHumanSample(state, hero, inferred);
              tr.prevPos = { x: hero.x, z: hero.z };
              tr.timer = HUMAN_IMITATE_SECONDS;
            }
          }
        }

        // 2. Điều phối 2 Phụ tá (Mộc & Sen) bởi não Người quản lý
        if (helpersOn) {
          const base = baseOf(team);
          const emergency = state.units.some(x => x.team !== team && !x.down && (x.action === 'raid' || dist(x, base) <= base.radius + 4));
          for (const h of helpersOf(state, team)) {
            if (h.down) continue;
            const unlockAt = manualHelperLocks.get(lockKey(team, h.slot)) || 0;
            if (state.time < unlockAt) continue;
            let tLeft = (squadTimers.get(h.id) ?? 0) - dt;
            if (emergency && tLeft > 0.6 && h.order !== 'guard') tLeft = 0;
            if (tLeft <= 0) {
              decideHelper(state, h);
              tLeft = SQUAD_DECIDE_SECONDS;
            }
            squadTimers.set(h.id, tLeft);
          }
        }
      }
    },
    finish(state) {
      const results = {};
      if (!learn || !brain) {
        pending.clear();
        squadPending.clear();
        return results;
      }

      for (const team of teams) {
        const won = state.winner === team;
        const draw = state.winner === 'draw' || state.winner === null;
        const lost = !won && !draw;
        const endHero = won ? 12 : draw ? 0 : -14;
        const endSquad = won ? 10 : draw ? 0 : -12;

        // Đóng bước cuối cùng của Thủ lĩnh (cả khi AI lái hoặc khi người lái tay)
        const hero = heroOf(state, team);
        const p = pending.get(team) || humanTrack.get(team)?.lastPending || null;
        if (p && hero) {
          const { reward, diffDelta, knocked } = rewardSince(state, hero, p);
          const xEnd = Float32Array.from(heroFeaturesOf(state, hero));
          const maskEnd = heroMaskOf(state, hero);
          remember(brain, p.x, p.action, reward + endHero, xEnd, maskEnd, true);
          pushEpisode(heroEpisodes, team, {
            x: p.x, action: p.action, mask: p.mask, bestHint: p.bestHint,
            reward: reward + endHero, nextX: xEnd, nextMask: maskEnd,
            diffDelta, knocked, fromHuman: !pending.has(team),
          });
        }

        // Đóng bước cuối cùng của 2 Phụ tá
        for (const h of helpersOf(state, team)) {
          const sp = squadPending.get(h.id);
          if (!sp || !squadBrain) continue;
          const { reward, diffDelta, knocked } = squadRewardSince(state, h, sp);
          const xEnd = Float32Array.from(squadFeaturesOf(state, h));
          const maskEnd = squadMaskOf(state, h);
          remember(squadBrain, sp.x, sp.action, reward + endSquad, xEnd, maskEnd, true);
          pushEpisode(squadEpisodes, team, {
            x: sp.x, action: sp.action, mask: sp.mask, bestHint: sp.bestHint,
            reward: reward + endSquad, nextX: xEnd, nextMask: maskEnd,
            diffDelta, knocked,
          });
        }

        // Rút kinh nghiệm sâu sau trận thua (hoặc củng cố mẫu thắng)
        const heroLessons = reviewLossForNet(brain, heroEpisodes.get(team), {
          maxSteps: 36,
          maxCorrections: 8,
          penaltyBase: 9.0,
          winDemos: matchHumanDemos.get(team),
          won,
          lost,
        });
        const squadLessons = reviewLossForNet(squadBrain, squadEpisodes.get(team), {
          maxSteps: 28,
          maxCorrections: 6,
          penaltyBase: 7.5,
          winDemos: matchHumanSquadDemos.get(team),
          won,
          lost,
        });
        const teamLessons = heroLessons + squadLessons;
        lossLessons += teamLessons;

        const lesson = diagnoseMatchLesson(state, team);
        const review = { won, draw, lost, lossLessons: teamLessons, helperCommands, lesson };
        lastReviews.set(team, review);
        results[team] = review;
      }

      pending.clear();
      squadPending.clear();
      return results;
    },
  };
}

// ---------- mô phỏng & luyện não Người quản lý ----------

const OPP_STYLES = ['balanced', 'balanced', 'aggressive', 'greedy'];

/**
 * Chạy 1 trận đấu tập cho bộ não Người quản lý trên đội `heroTeam` (0 hoặc 1) đấu với máy `botThink`.
 * Não Người quản lý tự lái Thủ lĩnh VÀ tự điều phối cả 2 Phụ tá (autoHelpers = true).
 */
export function playHeroBotMatch(seed, {
  heroBrain = null,
  helperBrain = null,
  heroTeam = 0,
  oppStyle = 'balanced',
  card = null,
  oppCard = null,
  learn = false,
  epsilon = 0.06,
  teacher = 0,
  teacherStyle = 'balanced',
  learnMultiplier = 1,
  demos = null,
  squadDemos = null,
  autoHelpers = true,
} = {}) {
  const players = [0, 1].map(k => ({
    name: k === heroTeam ? 'Quản lý AI' : 'Máy tập',
    bot: k !== heroTeam,
    card: k === heroTeam ? card : oppCard,
  }));
  const state = createDuel({ players, seed });
  if (!autoHelpers) {
    setOrder(state, heroTeam, 1, 'auto');
    setOrder(state, heroTeam, 2, 'auto');
  }

  const helperCtl = createAutoController(helperBrain, { learn: false, epsilon: helperBrain ? 0.03 : 0 });
  const heroCtl = createHeroController(heroBrain, {
    team: heroTeam,
    autoStart: true,
    autoHelpers,
    learn,
    epsilon,
    teacher,
    teacherStyle,
    learnMultiplier,
    demos,
    squadDemos,
  });

  let r = (seed * 2654435761) >>> 0;
  const rand = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  let oppNext = 0;

  while (!state.finished && state.time < MATCH_SECONDS + 1) {
    oppNext -= TICK_SECONDS;
    if (oppNext <= 0) {
      botThink(state, other(heroTeam), oppStyle, { autoHelpers: Boolean(helperBrain) });
      oppNext = 0.2 + rand() * 0.25;
    }
    helperCtl.step(state, TICK_SECONDS);
    heroCtl.step(state, TICK_SECONDS);
    stepDuel(state, TICK_SECONDS);
  }
  const reviews = heroCtl.finish(state);
  helperCtl.finish(state);

  const myTeamObj = state.teams[heroTeam];
  const oppTeamObj = state.teams[other(heroTeam)];
  const review = reviews?.[heroTeam] || heroCtl.lastReview(heroTeam) || null;
  return {
    state,
    heroTeam,
    won: state.winner === heroTeam,
    draw: state.winner === 'draw',
    lost: state.winner !== null && state.winner !== 'draw' && state.winner !== heroTeam,
    score: myTeamObj.score,
    oppScore: oppTeamObj.score,
    house: myTeamObj.house,
    relics: myTeamObj.stats.relics,
    decisions: heroCtl.decisions,
    helperCommands: heroCtl.helperCommands,
    lossLessons: heroCtl.lossLessons,
    lesson: review?.lesson || null,
    actionCounts: heroCtl.actionCounts,
  };
}

const HERO_DEMO_CAP = 30000;
const SQUAD_DEMO_CAP = 24000;

/**
 * Chạy 1 trận luyện lẻ (phù hợp cho máy chủ chạy bất đồng bộ từng trận không gây lag).
 */
export function trainHeroBrainOneMatch(brain, {
  matchIndex = 0,
  totalMatches = 10,
  seed = Date.now(),
  helperBrain = null,
  oppStyle = 'mixed',
  card = null,
  teacherStyle = 'balanced',
  demoShare = 0.25,
  imitateSteps = 45,
  learnMultiplier = 1,
} = {}) {
  const squadBrain = ensureSquadBrain(brain);
  const demos = (brain.heroDemos ||= []);
  const squadDemos = (brain.squadDemos ||= []);
  const demoMatches = Math.round(totalMatches * demoShare);
  const learning = matchIndex < demoMatches;
  const teacher = learning ? 0.75 : 0;
  const epsilon = learning
    ? 0.12
    : Math.max(0.05, 0.22 * (1 - (matchIndex - demoMatches) / Math.max(1, totalMatches - demoMatches)));
  const resolvedOpp = oppStyle === 'mixed'
    ? OPP_STYLES[matchIndex % OPP_STYLES.length]
    : oppStyle;
  const heroTeam = matchIndex % 2;

  const res = playHeroBotMatch(((seed + matchIndex * 100003) >>> 0), {
    heroBrain: brain,
    helperBrain,
    heroTeam,
    oppStyle: resolvedOpp,
    card,
    learn: true,
    epsilon,
    teacher,
    teacherStyle,
    learnMultiplier,
    demos,
    squadDemos,
    autoHelpers: true,
  });

  if (demos.length > HERO_DEMO_CAP) demos.splice(0, demos.length - HERO_DEMO_CAP);
  if (squadDemos.length > SQUAD_DEMO_CAP) squadDemos.splice(0, squadDemos.length - SQUAD_DEMO_CAP);

  const steps = demos.length >= 32 ? (learning ? imitateSteps : Math.round(imitateSteps * 0.55)) : 0;
  for (let k = 0; k < steps; k++) {
    const batch = [];
    for (let j = 0; j < 24; j++) batch.push(demos[Math.floor(Math.random() * demos.length)]);
    imitate(brain, batch, 1.0);
  }

  const sSteps = squadDemos.length >= 24 ? (learning ? Math.round(imitateSteps * 0.8) : Math.round(imitateSteps * 0.4)) : 0;
  for (let k = 0; k < sSteps; k++) {
    const batch = [];
    for (let j = 0; j < 20; j++) batch.push(squadDemos[Math.floor(Math.random() * squadDemos.length)]);
    imitate(squadBrain, batch, 1.0);
  }
  return res;
}

/** Luyện đồng bộ nhiều trận (dùng cho công cụ tạo bản mẫu ban đầu và test). */
export function trainHeroBrain(brain, {
  matches = 60,
  seed = 1,
  every = 10,
  helperBrain = null,
  oppStyle = 'mixed',
  card = null,
  teacherStyle = 'balanced',
  demoShare = 0.35,
  imitateSteps = 80,
  learnMultiplier = 1,
  onProgress = null,
} = {}) {
  let wins = 0, draws = 0, blockWins = 0, blockN = 0;
  for (let i = 0; i < matches; i++) {
    const r = trainHeroBrainOneMatch(brain, {
      matchIndex: i,
      totalMatches: matches,
      seed,
      helperBrain,
      oppStyle,
      card,
      teacherStyle,
      demoShare,
      imitateSteps,
      learnMultiplier,
    });
    if (r.won) { wins += 1; blockWins += 1; }
    else if (r.draw) { draws += 1; blockWins += 0.5; }
    blockN += 1;
    if (onProgress && ((i + 1) % every === 0 || i + 1 === matches)) {
      onProgress({ done: i + 1, total: matches, winRate: blockN ? blockWins / blockN : 0 });
      blockWins = 0;
      blockN = 0;
    }
  }
  return { brain, wins, draws, matches };
}

/** Đánh giá bộ não Người quản lý trước đối thủ máy (đổi bên mỗi trận). */
export function evaluateHeroBrain(brain, { matches = 10, seed = 700000, oppStyle = 'balanced', helperBrain = null, card = null } = {}) {
  let wins = 0, draws = 0, diffSum = 0;
  for (let i = 0; i < matches; i++) {
    const r = playHeroBotMatch(((seed + i * 7919) >>> 0), {
      heroBrain: brain,
      helperBrain,
      heroTeam: i % 2,
      oppStyle,
      card,
      learn: false,
      epsilon: 0,
      autoHelpers: true,
    });
    if (r.won) wins += 1;
    else if (r.draw) draws += 1;
    diffSum += r.score - r.oppScore;
  }
  return { wins, draws, matches, winRate: matches ? wins / matches : 0, avgDiff: matches ? diffSum / matches : 0 };
}
