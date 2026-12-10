// Chế độ Đấu Làng (1 đấu 1): luật chơi và bản đồ riêng "Thung Lũng Đôi".
// Dùng chung cho máy chủ (server/duel-room.mjs), công cụ mô phỏng (tools/duel-sim.mjs) và client
// (client có thể gọi moveUnit / canWalkDuel để tự đoán trước chuyển động của nhân vật mình, nhất là ở góc nhìn thứ nhất).
//
// Tóm tắt luật (chi tiết trong docs/dau-lang-1v1.md):
//  - Mỗi người chơi điều khiển trực tiếp 1 Thủ lĩnh và ra lệnh cho 2 Phụ tá tự làm việc.
//  - Trận tối đa 20 phút (3 ngày, mỗi ngày 6 phút 40 giây, cuối mỗi ngày là đêm lạnh).
//  - Ai đạt 200 Uy tín trước thì thắng. Hết giờ: nhiều Uy tín hơn thắng. Thủ lĩnh gục hết 3 mạng: thua ngay.
//  - Uy tín đến từ: xây nhà (3 bậc), dâng cổ vật ở Đền Cổ giữa bản đồ, giữ 2 tháp canh ở 2 cây cầu,
//    giữ lửa trại cháy suốt đêm, và khi Thủ lĩnh bên kia gục.
//  - Không đánh nhau trực tiếp. Tương tác giữa hai bên: tranh tài nguyên, tranh tháp, lẻn vào trại trống để lấy đồ.
//
// Bản đồ đối xứng tâm: điểm (x, z) của đội 0 tương ứng điểm (-x, -z) của đội 1, nên hai bên công bằng tuyệt đối.

export const DUEL_VERSION = 1;
export const TICK_SECONDS = 0.05;

export const MATCH_SECONDS = 20 * 60;
export const DAY_LENGTH = 400; // 3 ngày trong 20 phút
export const NIGHT_FROM = 0.65; // phần cuối mỗi ngày là đêm (≈ 140 giây)
export const WIN_POINTS = 200;
export const TOWER_START = 90; // tháp canh bắt đầu tính điểm sau 1 phút 30 giây

export const DUEL_MAP = {
  id: 'thung_lung_doi',
  name: 'Thung Lũng Đôi',
  radius: 50,
  // Dòng suối chảy dọc giữa bản đồ (|x| < halfWidth), chỉ qua được ở 3 cây cầu.
  river: { halfWidth: 2.5 },
  bridges: [
    { id: 'bridge_n', name: 'Cầu Bắc', z: -24, halfLength: 4 },
    { id: 'bridge_c', name: 'Cầu Đền', z: 0, halfLength: 4 },
    { id: 'bridge_s', name: 'Cầu Nam', z: 24, halfLength: 4 },
  ],
  // Đá chắn, đối xứng tâm.
  rocks: [
    { x: -24, z: -12, r: 3.5 }, { x: 24, z: 12, r: 3.5 },
    { x: -26, z: 20, r: 3 }, { x: 26, z: -20, r: 3 },
    { x: -10, z: -14, r: 2.5 }, { x: 10, z: 14, r: 2.5 },
  ],
  bases: [
    { team: 0, name: 'Trại Đông Sương', x: -36, z: 0, radius: 7, fireRadius: 9 },
    { team: 1, name: 'Trại Tây Nắng', x: 36, z: 0, radius: 7, fireRadius: 9 },
  ],
  towers: [
    { id: 'tower_n', name: 'Tháp Bắc', x: 0, z: -24, radius: 5 },
    { id: 'tower_s', name: 'Tháp Nam', x: 0, z: 24, radius: 5 },
  ],
};

// Điểm tài nguyên. Client vẽ theo CHỈ SỐ: không đổi thứ tự, không xoá phần tử.
// side: 0 / 1 = gần trại đội đó, null = vùng giữa tranh chấp. rate = lượng mọc lại mỗi giây.
const NODE_DEFS = [
  { id: 'spring', name: 'Mạch nước', kind: 'water', x: -40, z: -12, maximum: 99, rate: 0 },
  { id: 'berry', name: 'Bụi quả', kind: 'food', x: -30, z: 12, maximum: 10, rate: 0.05 },
  { id: 'woodlot', name: 'Bãi gỗ', kind: 'wood', x: -44, z: 10, maximum: 10, rate: 0.05 },
  { id: 'grove', name: 'Rừng thông', kind: 'wood', x: -16, z: -32, maximum: 16, rate: 0.08, yield: 2 },
  { id: 'pond', name: 'Ao lau', kind: 'reeds', x: -16, z: 32, maximum: 10, rate: 0.05 },
  { id: 'orchard', name: 'Vườn hoang', kind: 'food', x: -8, z: -42, maximum: 12, rate: 0.06, yield: 2 },
];
export const DUEL_NODES = [
  ...NODE_DEFS.flatMap(d => [
    { ...d, id: `${d.id}_0`, side: 0 },
    { ...d, id: `${d.id}_1`, side: 1, x: -d.x, z: -d.z },
  ]),
  { id: 'shrine', name: 'Đền Cổ', kind: 'relic', x: 0, z: 0, maximum: 4, rate: 1 / 75, side: null },
];
// Cả ao lau, vườn hoang, rừng thông đều nằm bên kia hoặc sát suối: đội nào cũng phải ra giữa bản đồ mới đủ đồ.
for (const n of DUEL_NODES) if (['grove', 'pond', 'orchard'].some(p => n.id.startsWith(p))) n.side = null;

export const RES_KEYS = ['water', 'food', 'wood', 'reeds', 'relic'];
export const RES_NAMES = { water: 'nước', food: 'thức ăn', wood: 'gỗ', reeds: 'lau', relic: 'cổ vật' };

export const UNIT = {
  hero: { speed: 6, carry: 6, respawn: 8, lives: 3 },
  helper: { speed: 5, carry: 5, respawn: 12 },
  gatherSeconds: 1.2,
  reach: 2.5,
};

export const NEEDS = {
  foodDrain: 100 / 300, // no → đói sau 5 phút
  waterDrain: 100 / 240, // khát sau 4 phút
  mealValue: 35,
  eatBelow: 60,
  snackBelow: 20, // Thủ lĩnh ăn luôn thức ăn đang mang khi quá đói
  starveDamage: 0.8, // mỗi nhu cầu cạn trừ Sức mỗi giây
  coldDrain: 0.9, // ấm giảm mỗi giây khi ở ngoài lửa ban đêm
  warmUp: 3,
  freezeDamage: 1,
  regen: 0.5,
  respawnVitals: 60,
};

export const FIRE = { woodEvery: 25, nightBonus: 6 };

export const HOUSE_LEVELS = [
  { cost: { wood: 8 }, points: 10 },
  { cost: { wood: 12, reeds: 4 }, points: 15 },
  { cost: { wood: 14, reeds: 8, relic: 1 }, points: 25 },
];

export const POINTS = {
  relic: 6, // mỗi cổ vật mang về trại
  towerEvery: 10, // mỗi tháp đang giữ: +1 Uy tín mỗi 10 giây
  heroDown: 10, // Thủ lĩnh bên kia gục
};

export const TOWER = { capturePerUnit: 20, maxUnits: 2 }; // tiến độ -100 (đội 0) … 100 (đội 1)
export const RAID = { seconds: 2.5, order: ['relic', 'reeds', 'wood', 'food', 'water'] };
export const COMEBACK = { behindBy: 25, gatherMult: 0.8 };
export const START_STOCK = { water: 6, food: 6, wood: 4, reeds: 0, relic: 0 };

export const EVENT_DEFS = {
  storm: { name: 'Bão tuyết', seconds: 60, coldMult: 1.6, dayCold: 0.5, speedMult: 0.85 },
  drought: { name: 'Hạn hán', seconds: 90, waterGatherMult: 2 },
  fog: { name: 'Sương mù', seconds: 60, towersPaused: true },
};
export const EVENT_TIMES = [420, 840]; // 7:00 và 14:00
export const FORECAST_LEAD = 30;

// Việc một Phụ tá làm được. 'auto' = Tự quyết: bộ não của Phụ tá tự chọn một trong TASKS (xem shared/duel-brain.mjs).
export const TASKS = ['water', 'food', 'wood', 'reeds', 'relic', 'tower_n', 'tower_s', 'guard', 'trap'];
export const HELPER_ORDERS = [...TASKS, 'auto'];
export const ORDER_LABELS = {
  water: 'Lấy nước', food: 'Hái quả', wood: 'Đốn gỗ', reeds: 'Cắt lau', relic: 'Tìm cổ vật',
  tower_n: 'Giữ Tháp Bắc', tower_s: 'Giữ Tháp Nam', guard: 'Canh trại', trap: 'Đặt bẫy', auto: 'Tự quyết',
};
export const DECIDE_SECONDS = 4; // Phụ tá Tự quyết chọn lại việc mỗi 4 giây

// Thẻ nghề: mỗi người chọn 1 thẻ trước trận, áp cho cả đội (Thủ lĩnh và 2 Phụ tá).
export const CARDS = {
  woodcutter: { name: 'Tiều phu', desc: 'Mỗi lần đốn thêm 1 gỗ. Bẫy và rào rẻ hơn 1 gỗ.', woodBonus: 1, trapDiscount: 1 },
  fisher: { name: 'Ngư dân', desc: 'Cắt lau và lấy nước nhanh gấp đôi, kể cả lúc hạn hán.', fastKinds: ['reeds', 'water'], fastMult: 0.5 },
  forager: { name: 'Hái lượm', desc: 'Mỗi lần hái thêm 1 quả. Đói chậm hơn 25%.', foodBonus: 1, hungerMult: 0.75 },
  healer: { name: 'Thầy thuốc', desc: 'Hồi Sức nhanh gấp 3, mất Sức ít hơn 40% (đói, lạnh, sói cắn), sống lại nhanh hơn 3 giây.', regenMult: 3, damageMult: 0.6, respawnCut: 3 },
  scout: { name: 'Trinh sát', desc: 'Đi nhanh hơn 10%, lẻn trại nhanh hơn 40%, không dính bẫy.', speedMult: 1.1, raidMult: 0.6, trapImmune: true },
};
export const CARD_IDS = Object.keys(CARDS);

// Sói: ra khỏi 2 hang ở mép bắc/nam lúc trời tối, đuổi người đi lẻ xa lửa trại. Bơi qua suối được.
// Chạy ngang đối thủ để sói đổi mồi là "dụ sói".
export const WOLF = {
  dens: [{ x: 0, z: -45 }, { x: 0, z: 45 }],
  perDen: [1, 2, 2], // số sói mỗi hang theo ngày 1, 2, 3
  speed: 5.4, // Thủ lĩnh (6) chạy thoát được, Phụ tá (5) thì không
  sight: 16,
  loneRadius: 5, // có đồng đội trong 5 bước thì sói không chọn làm mồi
  fireMargin: 3, // không lại gần lửa trại đang cháy
  bite: 10, // Sức mất mỗi lần cắn
  biteCd: 1.2, // cắn xong sói đứng lại 1,2 giây: Thủ lĩnh chạy thẳng thì thoát được
  biteRange: 1.3,
  slow: 0.6, // bị cắn thì đi chậm còn 60%
  slowSeconds: 1,
  switchGain: 2, // đổi mồi khi mồi mới gần hơn ít nhất 2 bước
  giveUp: 24, // mồi chạy xa hơn chừng này thì bỏ
};
// Bẫy: tốn gỗ trong kho, đặt tại chỗ. Đối thủ dẫm vào thì bị giữ chân. Bên kia không nhìn thấy bẫy.
export const TRAP = { cost: 3, max: 3, ttl: 180, radius: 1.3, snare: 4, enemyBaseGap: 12 };
// Rào chặn cầu: tốn gỗ, chặn một cây cầu với đối thủ 30 giây.
export const BARRICADE = { cost: 6, seconds: 30, cooldown: 120, reach: 8 };
// Điểm Phụ tá đặt bẫy (toạ độ của đội 0, đội 1 lấy đối xứng): đầu cầu phía mình, lối vào Đền Cổ.
export const TRAP_SPOTS = [
  { x: -6, z: -24 }, { x: -6, z: 24 }, { x: -6, z: 0 }, { x: -4, z: -27 }, { x: -4, z: 27 },
];

// Rương báu: rơi xuống giữa một cây cầu (cách đều hai trại) vào các mốc giờ cố định, báo trước `warn` giây.
// Chỉ Thủ lĩnh mở được (đứng yên cạnh rương `openSeconds` giây), mang rương thì đi chậm và không mang được gì khác.
// Mang về trại: +points Uy tín và một phần quà. Thủ lĩnh gục thì rương rơi tại chỗ, ai nhặt trước thì được.
export const CHEST = {
  times: [150, 450, 750, 1050], // 2:30, 7:30, 12:30, 17:30
  spots: [{ x: 0, z: -27 }, { x: 0, z: 27 }, { x: 0, z: -3 }, { x: 0, z: 3 }],
  warn: 20,
  openSeconds: 2.5,
  ttl: 150, // rương không ai lấy thì biến mất
  slow: 0.85,
  points: 12,
  gifts: [
    { name: '6 gỗ', stock: { wood: 6 } },
    { name: '4 lau và 2 gỗ', stock: { reeds: 4, wood: 2 } },
    { name: '5 thức ăn và 5 nước', stock: { food: 5, water: 5 } },
    { name: '1 cổ vật', stock: { relic: 1 } },
  ],
};

// Danh hiệu cuối trận: mỗi đội được những danh hiệu đạt điều kiện (client hiện ở bảng kết quả, máy chủ cộng kinh nghiệm).
export const AWARDS = [
  { id: 'builder', name: 'Kiến trúc sư', desc: 'Xây đủ 3 bậc nhà.', test: (t) => t.house >= 3 },
  { id: 'collector', name: 'Nhà sưu tầm', desc: 'Mang về từ 4 cổ vật.', test: (t) => t.stats.relics >= 4 },
  { id: 'warden', name: 'Người giữ tháp', desc: 'Kiếm từ 30 điểm nhờ tháp canh.', test: (t) => t.stats.towerPoints >= 30 },
  { id: 'thief', name: 'Kẻ trộm lừng danh', desc: 'Lẻn trại đối thủ lấy từ 6 món.', test: (t) => t.stats.raids >= 6 },
  { id: 'trapper', name: 'Thợ bẫy', desc: 'Bẫy được đối thủ từ 2 lần.', test: (t) => t.stats.snares >= 2 },
  { id: 'luring', name: 'Kẻ dụ sói', desc: 'Dụ sói sang đối thủ ít nhất 1 lần.', test: (t) => t.stats.lures >= 1 },
  { id: 'treasure', name: 'Thợ săn rương', desc: 'Mở từ 2 Rương báu.', test: (t) => t.stats.chests >= 2 },
  { id: 'untouched', name: 'Bất khả xâm phạm', desc: 'Thủ lĩnh không gục lần nào.', test: (t) => t.stats.downs === 0 },
  { id: 'comeback', name: 'Lội ngược dòng', desc: 'Thắng sau khi từng bị dẫn từ 30 Uy tín.', test: (t, s) => s.winner === t.team && t.stats.maxBehind >= 30 },
  { id: 'firekeeper', name: 'Giữ lửa', desc: 'Giữ lửa trại cháy suốt cả 3 đêm.', test: (t) => t.stats.nightsKept >= 3 },
];

// ---------- tiện ích ----------

function rng(state) {
  // mulberry32, lưu trong state để trận đấu chạy lại được y hệt khi cùng seed.
  let t = (state.seed = (state.seed + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const baseOf = team => DUEL_MAP.bases[team];
export const other = team => 1 - team;

export function dayInfo(time) {
  const day = Math.min(3, Math.floor(time / DAY_LENGTH) + 1);
  const progress = (time % DAY_LENGTH) / DAY_LENGTH;
  return { day, progress, night: progress >= NIGHT_FROM };
}

/**
 * Có đi được tới điểm (x, z) không: trong bản đồ, không ở dưới suối (trừ cầu), không trong đá.
 * blocked: danh sách id cầu đang bị rào với người đi (xem blockedFor).
 */
export function canWalkDuel(x, z, blocked = null) {
  const m = DUEL_MAP;
  if (x * x + z * z > m.radius * m.radius) return false;
  if (Math.abs(x) < m.river.halfWidth && !m.bridges.some(b => Math.abs(z - b.z) <= b.halfLength && !blocked?.includes(b.id))) return false;
  for (const r of m.rocks) if ((x - r.x) ** 2 + (z - r.z) ** 2 < r.r * r.r) return false;
  return true;
}

/** Các cầu đang bị đối thủ rào với một nhân vật (người đang đứng trên cầu lúc rào dựng lên thì vẫn đi tiếp được). */
export function blockedFor(state, unit) {
  if (!state?.barricades?.length) return null;
  const ids = state.barricades.filter(b => b.team !== unit.team).map(b => b.bridge);
  if (!ids.length || !canWalkDuel(unit.x, unit.z, ids)) return null;
  return ids;
}

/**
 * Di chuyển một bước, trượt dọc vật cản. Dùng chung cho máy chủ và client (đoán trước).
 * state (tuỳ chọn): để tính rào chặn cầu và việc bị sói cắn / dính bẫy.
 */
export function moveUnit(unit, dx, dz, dt, speedMult = 1, state = null) {
  const len = Math.hypot(dx, dz);
  if (len < 1e-3 || unit.snared > 0) { unit.moving = false; return; }
  const blocked = blockedFor(state, unit);
  const slow = unit.bitten > 0 ? WOLF.slow : 1;
  const step = (unitSpeed(unit) * speedMult * slow * dt) / Math.max(1, len);
  const nx = unit.x + dx * step, nz = unit.z + dz * step;
  if (canWalkDuel(nx, nz, blocked)) { unit.x = nx; unit.z = nz; }
  else if (canWalkDuel(nx, unit.z, blocked)) unit.x = nx;
  else if (canWalkDuel(unit.x, nz, blocked)) unit.z = nz;
  unit.heading = Math.atan2(dx, dz);
  unit.moving = true;
}
const unitSpeed = u => (u.role === 'hero' ? UNIT.hero.speed : UNIT.helper.speed) * (u.speedMult || 1) * (u.carry?.kind === 'chest' ? CHEST.slow : 1);

// Đường đi đơn giản cho Phụ tá và máy: đi thẳng, nếu phải qua suối thì vòng qua cầu gần nhất (bỏ qua cầu đang bị rào).
function waypointTo(unit, target, state = null) {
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

function steerTo(state, unit, target, dt) {
  const wp = waypointTo(unit, target, state);
  let dx = wp.x - unit.x, dz = wp.z - unit.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.6) { unit.moving = false; return true; }
  // Né đá: thử lệch hướng nếu bước thẳng bị chặn.
  const look = 1.2;
  const blocked = blockedFor(state, unit);
  if (!canWalkDuel(unit.x + (dx / d) * look, unit.z + (dz / d) * look, blocked)) {
    for (const a of [0.6, -0.6, 1.1, -1.1, 1.6, -1.6]) {
      const rx = dx * Math.cos(a) - dz * Math.sin(a), rz = dx * Math.sin(a) + dz * Math.cos(a);
      if (canWalkDuel(unit.x + (rx / d) * look, unit.z + (rz / d) * look, blocked)) { dx = rx; dz = rz; break; }
    }
  }
  moveUnit(unit, dx, dz, dt, speedMult(state), state);
  return wp === target && d < 0.6;
}

const speedMult = state => (state.event?.type === 'storm' ? EVENT_DEFS.storm.speedMult : 1);

// ---------- tạo trận ----------

function makeUnit(team, slot, name, card) {
  const b = baseOf(team);
  const role = slot === 0 ? 'hero' : 'helper';
  const angle = (slot - 1) * 0.9;
  const sx = b.x + Math.sign(-b.x) * 2 + Math.sin(angle) * 2;
  const order = role === 'helper' ? (slot === 1 ? 'water' : 'wood') : null;
  return {
    id: team * 10 + slot, team, slot, role, name,
    x: sx, z: b.z + Math.cos(angle) * 2 - 2, heading: team === 0 ? Math.PI / 2 : -Math.PI / 2,
    moving: false, action: 'idle',
    food: 100, water: 100, warmth: 100, health: 100,
    carry: { kind: null, n: 0 },
    lives: role === 'hero' ? UNIT.hero.lives : null,
    down: 0, gatherT: 0, raidT: 0,
    speedMult: CARDS[card]?.speedMult || 1,
    snared: 0, // giây còn bị bẫy giữ chân
    bitten: 0, // giây còn đi chậm vì bị sói cắn
    order,
    task: order, // việc đang làm thật (khác order khi order = 'auto')
    decideT: 0,
  };
}

const cardOf = (state, team) => CARDS[state.teams[team].card] || {};

/**
 * Tạo trận mới. players: [{ name, bot, card }] cho đội 0 và 1. card: một trong CARD_IDS (không có thì bốc ngẫu nhiên theo seed).
 */
export function createDuel({ players = [{ name: 'Đội Đông' }, { name: 'Đội Tây' }], seed = Date.now() } = {}) {
  const state = {
    mode: 'duel',
    version: DUEL_VERSION,
    seed: seed >>> 0,
    time: 0,
    finished: false,
    winner: null, // 0 | 1 | 'draw'
    reason: '',
    teams: [0, 1].map(t => ({
      team: t,
      name: players[t]?.name || (t === 0 ? 'Đội Đông' : 'Đội Tây'),
      bot: Boolean(players[t]?.bot),
      score: 0,
      stock: { ...START_STOCK },
      house: 0,
      fireLit: true,
      fireT: 0,
      nightCold: false, // lửa đã tắt lúc nào đó trong đêm nay
      towerT: 0,
      card: null,
      barricadeCd: 0, // giây chờ trước khi dựng rào tiếp
      stats: { relics: 0, towerPoints: 0, raids: 0, downs: 0, traps: 0, snares: 0, lures: 0, wolfBites: 0, chests: 0, nightsKept: 0, maxBehind: 0 },
    })),
    units: [],
    nodes: DUEL_NODES.map(n => ({ ...n, amount: n.kind === 'relic' ? 2 : n.maximum })),
    towers: DUEL_MAP.towers.map(t => ({ ...t, progress: 0, owner: null })),
    loot: [],
    nextLootId: 1,
    wolves: [], // { id, den, x, z, heading, target, chasingTeam, mode: 'hunt' | 'home' }
    nextWolfId: 1,
    traps: [], // { id, team, x, z, ttl }
    nextTrapId: 1,
    barricades: [], // { bridge, team, remaining }
    event: null, // { type, name, remaining }
    forecast: null, // { type, name, in }
    eventPlan: [],
    chestPlan: [], // { at, x, z } các Rương báu sắp rơi (máy chủ giữ, client chỉ thấy chestForecast)
    chestForecast: null, // { x, z, in } khi rương sắp rơi trong CHEST.warn giây
    awards: null, // hết trận: [[{ id, name, desc }], [...]] danh hiệu của đội 0 và đội 1
    night: false,
    day: 1,
    log: ['Trận Đấu Làng bắt đầu trên bản đồ Thung Lũng Đôi.'],
  };
  for (const t of [0, 1]) {
    const card = players[t]?.card;
    state.teams[t].card = CARDS[card] ? card : CARD_IDS[Math.floor(rng(state) * CARD_IDS.length)];
  }
  for (const t of [0, 1]) {
    const leader = state.teams[t].name, card = state.teams[t].card;
    state.units.push(makeUnit(t, 0, leader, card), makeUnit(t, 1, 'Phụ tá Mộc', card), makeUnit(t, 2, 'Phụ tá Sen', card));
    state.log.push(`${leader} mang thẻ ${CARDS[card].name}.`);
  }
  const types = Object.keys(EVENT_DEFS);
  state.eventPlan = EVENT_TIMES.map(at => ({ at: at + Math.floor(rng(state) * 40) - 20, type: types[Math.floor(rng(state) * types.length)] }));
  state.chestPlan = CHEST.times.map(at => ({ at, ...CHEST.spots[Math.floor(rng(state) * CHEST.spots.length)] }));
  return state;
}

export function duelLog(state, text) {
  const mm = Math.floor(state.time / 60), ss = Math.floor(state.time % 60);
  state.log.unshift(`${mm}:${String(ss).padStart(2, '0')} · ${text}`);
  if (state.log.length > 40) state.log.length = 40;
}

const heroOf = (state, team) => state.units.find(u => u.team === team && u.role === 'hero');
const carryCap = (state, u) => (u.role === 'hero' ? UNIT.hero.carry : UNIT.helper.carry) + state.teams[u.team].house;
const atBase = u => dist(u, baseOf(u.team)) <= baseOf(u.team).radius;
const nearFire = (state, u) => state.teams[u.team].fireLit && dist(u, baseOf(u.team)) <= baseOf(u.team).fireRadius;

export function addPoints(state, team, pts, why) {
  if (state.finished || pts <= 0) return;
  state.teams[team].score += pts;
  if (why) duelLog(state, `${state.teams[team].name} +${pts} Uy tín: ${why}`);
}

// ---------- lệnh của người chơi ----------

/** input: { mx, mz } hướng đi trong toạ độ bản đồ (độ dài ≤ 1). Thủ lĩnh đứng yên gần điểm tài nguyên thì tự thu. */
export function setHeroInput(state, team, input) {
  const hero = heroOf(state, team);
  if (!hero) return;
  const mx = Number(input?.mx) || 0, mz = Number(input?.mz) || 0;
  const len = Math.hypot(mx, mz);
  hero.input = len > 1 ? { mx: mx / len, mz: mz / len } : { mx, mz };
}

export function canBuild(state, team) {
  const t = state.teams[team];
  const lvl = HOUSE_LEVELS[t.house];
  if (!lvl) return false;
  return Object.entries(lvl.cost).every(([k, v]) => (t.stock[k] || 0) >= v);
}

export function build(state, team) {
  if (state.finished || !canBuild(state, team)) return false;
  const t = state.teams[team];
  const lvl = HOUSE_LEVELS[t.house];
  for (const [k, v] of Object.entries(lvl.cost)) t.stock[k] -= v;
  t.house += 1;
  addPoints(state, team, lvl.points, `xây nhà bậc ${t.house}`);
  return true;
}

export function setOrder(state, team, slot, order) {
  const u = state.units.find(x => x.team === team && x.slot === slot && x.role === 'helper');
  if (!u || !HELPER_ORDERS.includes(order)) return false;
  if (u.order === order) return true;
  u.order = order;
  if (order !== 'auto') u.task = order;
  u.decideT = 0; // Tự quyết: chọn việc ngay ở lần nghĩ tới
  return true;
}

export const trapCost = (state, team) => TRAP.cost - (cardOf(state, team).trapDiscount || 0);
export const barricadeCost = (state, team) => BARRICADE.cost - (cardOf(state, team).trapDiscount || 0);

/** Lý do không đặt được bẫy ở (x, z), hoặc null nếu được. */
export function trapProblem(state, team, x, z) {
  if (state.teams[team].stock.wood < trapCost(state, team)) return `Cần ${trapCost(state, team)} gỗ trong kho để đặt bẫy.`;
  if (state.traps.filter(t => t.team === team).length >= TRAP.max) return `Mỗi bên chỉ đặt tối đa ${TRAP.max} bẫy cùng lúc.`;
  if (dist({ x, z }, baseOf(other(team))) < TRAP.enemyBaseGap) return 'Không được đặt bẫy sát trại đối thủ.';
  if (state.traps.some(t => dist(t, { x, z }) < 2)) return 'Đã có bẫy ở đây.';
  return null;
}

export function placeTrap(state, team, x, z, by = null) {
  if (state.finished || trapProblem(state, team, x, z)) return false;
  state.teams[team].stock.wood -= trapCost(state, team);
  state.traps.push({ id: state.nextTrapId++, team, x, z, ttl: TRAP.ttl });
  state.teams[team].stats.traps += 1;
  if (by) by.action = 'trap';
  return true;
}

export function barricadeProblem(state, team, bridgeId) {
  const hero = heroOf(state, team);
  const bridge = DUEL_MAP.bridges.find(b => b.id === bridgeId);
  const t = state.teams[team];
  if (!bridge) return 'Không có cây cầu này.';
  if (!hero || hero.down) return 'Thủ lĩnh đang gục.';
  if (Math.hypot(hero.x, hero.z - bridge.z) > BARRICADE.reach) return 'Phải đứng gần cầu mới dựng rào được.';
  if (t.barricadeCd > 0) return `Còn ${Math.ceil(t.barricadeCd)} giây mới dựng rào tiếp được.`;
  if (state.barricades.some(b => b.bridge === bridgeId)) return 'Cầu này đang có rào.';
  if (t.stock.wood < barricadeCost(state, team)) return `Cần ${barricadeCost(state, team)} gỗ trong kho để dựng rào.`;
  return null;
}

export function placeBarricade(state, team, bridgeId) {
  if (state.finished || barricadeProblem(state, team, bridgeId)) return false;
  const t = state.teams[team];
  t.stock.wood -= barricadeCost(state, team);
  t.barricadeCd = BARRICADE.cooldown;
  state.barricades.push({ bridge: bridgeId, team, remaining: BARRICADE.seconds });
  duelLog(state, `${t.name} rào ${DUEL_MAP.bridges.find(b => b.id === bridgeId).name} trong ${BARRICADE.seconds} giây!`);
  return true;
}

/** Cây cầu gần Thủ lĩnh nhất trong tầm dựng rào, hoặc null. */
export function nearestBridge(state, team) {
  const hero = heroOf(state, team);
  if (!hero) return null;
  let best = null, bestD = BARRICADE.reach;
  for (const b of DUEL_MAP.bridges) { const d = Math.hypot(hero.x, hero.z - b.z); if (d <= bestD) { bestD = d; best = b.id; } }
  return best;
}

/** Kiểm tra lệnh từ client không tin cậy. Trả về bản sạch hoặc null. */
export function sanitizeDuelCommand(raw) {
  if (!raw || typeof raw !== 'object') return null;
  switch (raw.type) {
    case 'input': {
      const mx = Number(raw.mx), mz = Number(raw.mz);
      if (!Number.isFinite(mx) || !Number.isFinite(mz)) return null;
      return { type: 'input', mx: clamp(mx, -1, 1), mz: clamp(mz, -1, 1) };
    }
    case 'build':
      return { type: 'build' };
    case 'order':
      return (raw.slot === 1 || raw.slot === 2) && HELPER_ORDERS.includes(raw.order) ? { type: 'order', slot: raw.slot, order: raw.order } : null;
    case 'trap':
      return { type: 'trap' };
    case 'barricade':
      // bridge bỏ trống = cầu gần Thủ lĩnh nhất.
      return raw.bridge === undefined || DUEL_MAP.bridges.some(b => b.id === raw.bridge) ? { type: 'barricade', bridge: raw.bridge ?? null } : null;
    case 'surrender':
      return { type: 'surrender' };
    default:
      return null;
  }
}

export function applyDuelCommand(state, team, cmd) {
  switch (cmd.type) {
    case 'input': setHeroInput(state, team, cmd); return { ok: true };
    case 'build': return build(state, team) ? { ok: true, message: 'Đã xây thêm một bậc nhà.' } : { ok: false, message: 'Chưa đủ vật liệu để xây.' };
    case 'order': return setOrder(state, team, cmd.slot, cmd.order) ? { ok: true, message: `Phụ tá: ${ORDER_LABELS[cmd.order]}.` } : { ok: false, message: 'Lệnh không hợp lệ.' };
    case 'trap': {
      const hero = heroOf(state, team);
      if (!hero || hero.down) return { ok: false, message: 'Thủ lĩnh đang gục.' };
      const why = trapProblem(state, team, hero.x, hero.z);
      if (why) return { ok: false, message: why };
      placeTrap(state, team, hero.x, hero.z, hero);
      return { ok: true, message: 'Đã đặt bẫy. Đối thủ không nhìn thấy nó.' };
    }
    case 'barricade': {
      const bridge = cmd.bridge || nearestBridge(state, team);
      if (!bridge) return { ok: false, message: 'Phải đứng gần cầu mới dựng rào được.' };
      const why = barricadeProblem(state, team, bridge);
      if (why) return { ok: false, message: why };
      placeBarricade(state, team, bridge);
      return { ok: true, message: 'Đã rào cầu.' };
    }
    case 'surrender': finish(state, other(team), `${state.teams[team].name} xin thua.`); return { ok: true };
    default: return { ok: false, message: 'Lệnh không hợp lệ.' };
  }
}

// ---------- vòng lặp ----------

function finish(state, winner, reason) {
  if (state.finished) return;
  state.finished = true;
  state.winner = winner;
  state.reason = reason;
  duelLog(state, reason);
  state.awards = awardsOf(state);
}

/** Danh hiệu mỗi đội đạt được (xem AWARDS). */
export function awardsOf(state) {
  return state.teams.map(t => AWARDS.filter(a => a.test(t, state)).map(({ id, name, desc }) => ({ id, name, desc })));
}

function nodeNear(state, u, kind = null) {
  let best = null, bestD = UNIT.reach;
  for (const n of state.nodes) {
    if (kind && n.kind !== kind) continue;
    const d = dist(u, n);
    if (d <= bestD && n.amount >= 1) { best = n; bestD = d; }
  }
  return best;
}

function gatherTime(state, u, node) {
  let t = UNIT.gatherSeconds;
  const card = cardOf(state, u.team);
  if (node.kind === 'water' && state.event?.type === 'drought' && !card.fastKinds?.includes('water')) t *= EVENT_DEFS.drought.waterGatherMult;
  if (card.fastKinds?.includes(node.kind)) t *= card.fastMult;
  const me = state.teams[u.team].score, them = state.teams[other(u.team)].score;
  if (them - me >= COMEBACK.behindBy) t *= COMEBACK.gatherMult;
  return t;
}

/** Thu một món ở điểm tài nguyên hoặc đống đồ rơi gần đó. Trả về true khi đang thu. */
function tryGather(state, u, dt, kind = null) {
  const cap = carryCap(state, u);
  if (u.carry.n >= cap) return false;
  // Đồ rơi được nhặt trước, nhanh gấp đôi.
  // Rương báu: chỉ Thủ lĩnh tay không mới mở được, mất CHEST.openSeconds giây.
  const pile = state.loot.find(p => dist(u, p) <= UNIT.reach && (p.kind === 'chest' ? u.role === 'hero' && !u.carry.n : !u.carry.kind || u.carry.kind === p.kind) && (!kind || p.kind === kind));
  if (pile) {
    u.gatherT += pile.kind === 'chest' ? (dt * UNIT.gatherSeconds) / CHEST.openSeconds : dt * 2;
    u.action = pile.kind === 'chest' ? 'open' : 'gather';
    if (u.gatherT >= UNIT.gatherSeconds) {
      u.gatherT = 0;
      u.carry.kind = pile.kind; u.carry.n += 1; pile.n -= 1;
      if (pile.n <= 0) state.loot = state.loot.filter(p => p !== pile);
      if (pile.kind === 'chest') duelLog(state, `${u.name} đã mở Rương báu! Mang về trại trước khi bị chặn.`);
    }
    return true;
  }
  const node = nodeNear(state, u, kind);
  if (!node || (u.carry.kind && u.carry.kind !== node.kind)) return false;
  u.gatherT += dt;
  u.action = 'gather';
  if (u.gatherT >= gatherTime(state, u, node)) {
    u.gatherT = 0;
    const card = cardOf(state, u.team);
    const bonus = node.kind === 'wood' ? card.woodBonus || 0 : node.kind === 'food' ? card.foodBonus || 0 : 0;
    // Phần thêm của thẻ nghề không lấy từ điểm tài nguyên (không làm cạn nhanh hơn).
    const fromNode = Math.min(node.yield || 1, Math.floor(node.amount), cap - u.carry.n);
    const take = Math.min(fromNode + bonus, cap - u.carry.n);
    if (fromNode <= 0) return false;
    if (node.kind !== 'water' || node.rate > 0) node.amount -= fromNode;
    u.carry.kind = node.kind;
    u.carry.n += take;
  }
  return true;
}

function deposit(state, u) {
  if (!u.carry.n || !atBase(u)) return;
  const t = state.teams[u.team];
  const { kind, n } = u.carry;
  if (kind === 'chest') {
    u.carry = { kind: null, n: 0 };
    openChest(state, u.team);
    return;
  }
  t.stock[kind] += n;
  u.delivered = (u.delivered || 0) + n; // bộ não Phụ tá dùng để chấm điểm việc vừa làm
  if (kind === 'relic') {
    t.stats.relics += n;
    addPoints(state, u.team, POINTS.relic * n, `mang về ${n} cổ vật`);
  }
  u.carry = { kind: null, n: 0 };
}

function eatAtBase(state, u) {
  const t = state.teams[u.team];
  if (atBase(u)) {
    if (u.food < NEEDS.eatBelow && t.stock.food >= 1) { t.stock.food -= 1; u.food = Math.min(100, u.food + NEEDS.mealValue); }
    if (u.water < NEEDS.eatBelow && t.stock.water >= 1) { t.stock.water -= 1; u.water = Math.min(100, u.water + NEEDS.mealValue); }
  } else if (u.role === 'hero' && u.food < NEEDS.snackBelow && u.carry.kind === 'food' && u.carry.n > 0) {
    u.carry.n -= 1; if (!u.carry.n) u.carry.kind = null;
    u.food = Math.min(100, u.food + NEEDS.mealValue);
  }
}

function knockDown(state, u) {
  if (u.carry.n) {
    state.loot.push({ id: state.nextLootId++, kind: u.carry.kind, n: u.carry.n, x: u.x, z: u.z, ttl: u.carry.kind === 'chest' ? CHEST.ttl : 90 });
    if (u.carry.kind === 'chest') duelLog(state, `${u.name} đánh rơi Rương báu!`);
  }
  u.carry = { kind: null, n: 0 };
  u.action = 'down';
  u.moving = false;
  u.down = (u.role === 'hero' ? UNIT.hero.respawn : UNIT.helper.respawn) - (cardOf(state, u.team).respawnCut || 0);
  u.snared = 0; u.bitten = 0;
  u.knocks = (u.knocks || 0) + 1;
  const cause = u.bitBy !== undefined && u.bitBy !== null ? 'sói cắn' : u.warmth <= 0 ? 'lạnh cóng' : 'đói khát';
  if (u.role === 'hero') {
    u.lives -= 1;
    state.teams[u.team].stats.downs += 1;
    duelLog(state, `${u.name} gục vì ${cause}, còn ${u.lives} mạng.`);
    addPoints(state, other(u.team), POINTS.heroDown, `${u.name} gục`);
    if (u.lives <= 0) finish(state, other(u.team), `${u.name} đã hết mạng. ${state.teams[other(u.team)].name} thắng!`);
  } else {
    duelLog(state, `${u.name} (${state.teams[u.team].name}) gục vì ${cause}.`);
  }
}

function respawn(u) {
  const b = baseOf(u.team);
  u.x = b.x + Math.sign(-b.x) * 2; u.z = b.z;
  u.food = u.water = u.warmth = u.health = NEEDS.respawnVitals;
  u.action = 'idle';
  u.gatherT = 0;
}

function stepVitals(state, u, dt) {
  const card = cardOf(state, u.team);
  u.food = Math.max(0, u.food - NEEDS.foodDrain * (card.hungerMult || 1) * dt);
  u.water = Math.max(0, u.water - NEEDS.waterDrain * dt);
  if (u.snared > 0) u.snared = Math.max(0, u.snared - dt);
  if (u.bitten > 0) u.bitten = Math.max(0, u.bitten - dt);
  else u.bitBy = null;
  const storm = state.event?.type === 'storm';
  if (nearFire(state, u)) u.warmth = Math.min(100, u.warmth + NEEDS.warmUp * dt);
  else if (state.night) u.warmth = Math.max(0, u.warmth - NEEDS.coldDrain * (storm ? EVENT_DEFS.storm.coldMult : 1) * dt);
  else if (storm) u.warmth = Math.max(0, u.warmth - EVENT_DEFS.storm.dayCold * dt);
  else u.warmth = Math.min(100, u.warmth + NEEDS.warmUp * dt);
  let dmg = 0;
  if (u.food <= 0) dmg += NEEDS.starveDamage;
  if (u.water <= 0) dmg += NEEDS.starveDamage;
  if (u.warmth <= 0) dmg += NEEDS.freezeDamage;
  if (dmg) u.health = Math.max(0, u.health - dmg * (card.damageMult || 1) * dt);
  else if (u.food > 30 && u.water > 30 && u.warmth > 30) u.health = Math.min(100, u.health + NEEDS.regen * (card.regenMult || 1) * dt);
  eatAtBase(state, u);
  if (u.health <= 0) knockDown(state, u);
}

/** Lẻn vào trại bên kia khi không ai canh: lấy 1 món mỗi 1,5 giây. */
function stepRaid(state, u, dt) {
  const enemy = other(u.team);
  const eb = baseOf(enemy);
  if (dist(u, eb) > eb.radius) { u.raidT = 0; return false; }
  const guarded = state.units.some(x => x.team === enemy && !x.down && dist(x, eb) <= eb.radius);
  if (guarded || u.carry.n >= carryCap(state, u)) { u.raidT = 0; return false; }
  const stock = state.teams[enemy].stock;
  const kind = u.carry.kind ? (stock[u.carry.kind] >= 1 ? u.carry.kind : null) : RAID.order.find(k => stock[k] >= 1);
  if (!kind) return false;
  u.action = 'raid';
  u.raidT += dt / (cardOf(state, u.team).raidMult || 1);
  if (u.raidT >= RAID.seconds) {
    u.raidT = 0;
    stock[kind] -= 1;
    u.carry.kind = kind; u.carry.n += 1;
    state.teams[u.team].stats.raids += 1;
    if (state.teams[u.team].stats.raids % 5 === 1) duelLog(state, `${u.name} lẻn vào ${eb.name} lấy ${RES_NAMES[kind]}!`);
  }
  return true;
}

function stepHero(state, u, dt) {
  const inp = u.input || { mx: 0, mz: 0 };
  if (Math.hypot(inp.mx, inp.mz) > 0.05) {
    moveUnit(u, inp.mx, inp.mz, dt, speedMult(state), state);
    u.gatherT = 0; u.raidT = 0;
    u.action = 'walk';
  } else {
    u.moving = false;
    if (!stepRaid(state, u, dt) && !tryGather(state, u, dt)) u.action = 'idle';
  }
  deposit(state, u);
}

/** Điểm đặt bẫy của một đội (toạ độ đội 1 lấy đối xứng tâm). */
export const trapSpotsOf = team => TRAP_SPOTS.map(p => (team === 0 ? { ...p } : { x: -p.x, z: -p.z }));

/** Điểm đặt bẫy còn trống gần nhất mà đặt được, hoặc null. */
function freeTrapSpot(state, u) {
  let best = null, bestD = Infinity;
  for (const p of trapSpotsOf(u.team)) {
    if (trapProblem(state, u.team, p.x, p.z)) continue;
    const d = dist(u, p);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

/**
 * Việc hợp lý cho một Phụ tá theo luật đơn giản. Dùng khi Phụ tá để "Tự quyết" mà chưa có bộ não,
 * và để máy chọn lệnh.
 */
export function heuristicTask(state, u) {
  const t = state.teams[u.team];
  const mate = state.units.find(x => x.team === u.team && x.role === 'helper' && x !== u);
  const mateTask = mate?.task;
  if (state.units.some(x => x.team !== u.team && x.action === 'raid')) return 'guard';
  const low = t.stock.water <= t.stock.food ? 'water' : 'food';
  if (Math.min(t.stock.water, t.stock.food) < 6 && mateTask !== low) return low;
  if (state.night && t.stock.wood < 4) return 'wood';
  const cost = HOUSE_LEVELS[t.house]?.cost || {};
  if ((cost.reeds || 0) > t.stock.reeds && mateTask !== 'reeds') return 'reeds';
  if ((cost.wood || 0) > t.stock.wood && mateTask !== 'wood') return 'wood';
  const shrine = state.nodes.find(n => n.kind === 'relic');
  if (shrine.amount >= 1 && mateTask !== 'relic') return 'relic';
  if (state.time >= TOWER_START - 20) {
    const tw = state.towers.find(x => x.owner !== u.team && x.id !== mateTask);
    if (tw) return tw.id;
  }
  return mateTask === 'water' ? 'food' : 'water';
}

/** Phụ tá tự làm theo lệnh (hoặc theo việc bộ não chọn khi lệnh là Tự quyết). */
function stepHelper(state, u, dt) {
  if (u.order === 'auto' && (!u.task || u.task === 'auto')) u.task = heuristicTask(state, u);
  else if (u.order !== 'auto') u.task = u.order;
  const task = u.task;
  const home = baseOf(u.team);
  const needsHome = u.food < 35 || u.water < 35 || (state.night && u.warmth < 45) || u.health < 35;
  const full = u.carry.n >= carryCap(state, u);
  if (task === 'trap' && !needsHome) {
    const spot = freeTrapSpot(state, u);
    if (spot) {
      if (dist(u, spot) > 0.7) { steerTo(state, u, spot, dt); u.action = 'walk'; }
      else placeTrap(state, u.team, spot.x, spot.z, u);
      return;
    }
    // Hết gỗ hoặc đã đủ bẫy: về trại chờ.
    if (!atBase(u)) { steerTo(state, u, home, dt); u.action = 'walk'; } else { u.moving = false; u.action = 'idle'; }
    deposit(state, u);
    return;
  }
  if (task === 'guard' || needsHome || full) {
    if (!atBase(u)) { steerTo(state, u, home, dt); u.action = 'walk'; }
    else { u.moving = false; u.action = 'idle'; }
    deposit(state, u);
    return;
  }
  if (task === 'tower_n' || task === 'tower_s') {
    const tower = state.towers.find(t => t.id === task);
    if (dist(u, tower) > 2) { steerTo(state, u, tower, dt); u.action = 'walk'; }
    else { u.moving = false; u.action = 'guard'; }
    return;
  }
  if (u.carry.n && u.carry.kind !== task) { steerTo(state, u, home, dt); u.action = 'walk'; deposit(state, u); return; }
  if (tryGather(state, u, dt, task)) { u.moving = false; return; }
  // Điểm có hàng, gần trại nhất.
  let best = null, bestD = Infinity;
  for (const n of state.nodes) {
    if (n.kind !== task || n.amount < 1) continue;
    const d = dist(n, home);
    if (d < bestD) { bestD = d; best = n; }
  }
  if (!best) {
    // Không còn gì để thu: mang về những gì đang có, rồi chờ ở trại.
    if (!atBase(u)) { steerTo(state, u, home, dt); u.action = 'walk'; }
    else { u.moving = false; u.action = 'idle'; }
    deposit(state, u);
    return;
  }
  const dir = { x: best.x - u.x, z: best.z - u.z };
  const d = Math.hypot(dir.x, dir.z) || 1;
  steerTo(state, u, { x: best.x - (dir.x / d) * 1.5, z: best.z - (dir.z / d) * 1.5 }, dt);
  u.action = 'walk';
}

function stepTowers(state, dt) {
  const active = state.time >= TOWER_START && !(state.event?.type === 'fog');
  for (const tw of state.towers) {
    const count = [0, 0];
    for (const u of state.units) if (!u.down && dist(u, tw) <= tw.radius) count[u.team] += 1;
    const n0 = Math.min(TOWER.maxUnits, count[0]), n1 = Math.min(TOWER.maxUnits, count[1]);
    if (n0 && !n1) tw.progress = Math.max(-100, tw.progress - TOWER.capturePerUnit * n0 * dt);
    else if (n1 && !n0) tw.progress = Math.min(100, tw.progress + TOWER.capturePerUnit * n1 * dt);
    const owner = tw.progress <= -100 ? 0 : tw.progress >= 100 ? 1 : (tw.owner !== null && Math.sign(tw.progress) === (tw.owner === 0 ? -1 : 1) ? tw.owner : null);
    if (owner !== tw.owner) {
      tw.owner = owner;
      if (owner !== null) duelLog(state, `${state.teams[owner].name} chiếm ${tw.name}.`);
    }
  }
  if (!active) return;
  for (const t of state.teams) {
    const held = state.towers.filter(tw => tw.owner === t.team).length;
    if (!held) continue;
    t.towerT += dt * held;
    while (t.towerT >= POINTS.towerEvery) {
      t.towerT -= POINTS.towerEvery;
      t.stats.towerPoints += 1;
      addPoints(state, t.team, 1, null);
    }
  }
}

function stepFires(state, dt, nightStarted, nightEnded) {
  for (const t of state.teams) {
    if (nightStarted) { t.nightCold = false; t.fireT = 0; }
    if (state.night) {
      t.fireT += dt;
      if (t.fireT >= FIRE.woodEvery) {
        t.fireT -= FIRE.woodEvery;
        if (t.stock.wood >= 1) { t.stock.wood -= 1; t.fireLit = true; }
        else if (t.fireLit) { t.fireLit = false; t.nightCold = true; duelLog(state, `Lửa trại ${baseOf(t.team).name} tắt vì hết gỗ!`); }
      }
      if (!t.fireLit && t.stock.wood >= 1) { t.stock.wood -= 1; t.fireLit = true; t.fireT = 0; }
    } else {
      t.fireLit = true;
    }
    if (nightEnded && !t.nightCold) { t.stats.nightsKept += 1; addPoints(state, t.team, FIRE.nightBonus, 'giữ lửa trại suốt đêm'); }
  }
}

/** Đội mang Rương báu về trại: cộng Uy tín và một phần quà (chọn theo seed của trận). */
function openChest(state, team) {
  const t = state.teams[team];
  const gift = CHEST.gifts[Math.floor(rng(state) * CHEST.gifts.length)];
  for (const [k, v] of Object.entries(gift.stock)) t.stock[k] += v;
  t.stats.chests += 1;
  if (gift.stock.relic) t.stats.relics += gift.stock.relic;
  addPoints(state, team, CHEST.points, `mở Rương báu, được thêm ${gift.name}`);
}

function stepChests(state) {
  const next = state.chestPlan?.[0];
  if (!next) { state.chestForecast = null; return; }
  state.chestForecast = next.at - state.time <= CHEST.warn ? { x: next.x, z: next.z, in: Math.max(0, Math.round((next.at - state.time) * 10) / 10) } : null;
  const bridge = DUEL_MAP.bridges.reduce((a, b) => (Math.abs(b.z - next.z) < Math.abs(a.z - next.z) ? b : a));
  if (state.chestForecast && !next.warned) {
    next.warned = true;
    duelLog(state, `Rương báu sắp rơi xuống ${bridge.name} trong ${CHEST.warn} giây!`);
  }
  if (state.time < next.at) return;
  state.chestPlan.shift();
  state.chestForecast = null;
  state.loot.push({ id: state.nextLootId++, kind: 'chest', n: 1, x: next.x, z: next.z, ttl: CHEST.ttl });
  duelLog(state, `Rương báu rơi xuống ${bridge.name}! Thủ lĩnh nào mở được trước?`);
}

function stepEvents(state, dt) {
  if (state.event) {
    state.event.remaining -= dt;
    if (state.event.remaining <= 0) { duelLog(state, `${state.event.name} đã qua.`); state.event = null; }
  }
  const next = state.eventPlan[0];
  if (!next) { state.forecast = null; return; }
  const def = EVENT_DEFS[next.type];
  state.forecast = next.at - state.time <= FORECAST_LEAD ? { type: next.type, name: def.name, in: Math.max(0, next.at - state.time) } : null;
  if (state.time >= next.at) {
    state.eventPlan.shift();
    state.forecast = null;
    state.event = { type: next.type, name: def.name, remaining: def.seconds };
    duelLog(state, `${def.name} ập tới!`);
  }
}

// ---------- sói, bẫy, rào ----------

const wolfCanWalk = (x, z) => x * x + z * z <= DUEL_MAP.radius ** 2 && !DUEL_MAP.rocks.some(r => (x - r.x) ** 2 + (z - r.z) ** 2 < r.r * r.r);
/** Gần lửa trại đang cháy (của bất kỳ đội nào): sói không tới gần, người đứng đây là an toàn. */
const byLitFire = (state, p, margin = 0) => state.teams.some(t => t.fireLit && dist(p, baseOf(t.team)) <= baseOf(t.team).fireRadius + margin);

function wolfMove(w, tx, tz, speed, dt) {
  const dx = tx - w.x, dz = tz - w.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.05) return;
  const step = Math.min(d, speed * dt);
  let nx = w.x + (dx / d) * step, nz = w.z + (dz / d) * step;
  if (!wolfCanWalk(nx, nz)) {
    // Trượt quanh đá: thử lệch hướng.
    let moved = false;
    for (const a of [0.8, -0.8, 1.5, -1.5]) {
      const rx = dx * Math.cos(a) - dz * Math.sin(a), rz = dx * Math.sin(a) + dz * Math.cos(a);
      const ax = w.x + (rx / d) * step, az = w.z + (rz / d) * step;
      if (wolfCanWalk(ax, az)) { nx = ax; nz = az; moved = true; break; }
    }
    if (!moved) return;
  }
  w.heading = Math.atan2(nx - w.x, nz - w.z);
  w.x = nx; w.z = nz;
}

/** Người có thể làm mồi: còn đứng, xa lửa, không có đồng đội trong loneRadius. */
function wolfPrey(state, u) {
  if (u.down) return false;
  if (byLitFire(state, u, WOLF.fireMargin)) return false;
  return !state.units.some(o => o !== u && o.team === u.team && !o.down && dist(o, u) <= WOLF.loneRadius);
}

function stepWolves(state, dt, nightStarted, nightEnded) {
  if (nightStarted) {
    const n = WOLF.perDen[Math.min(WOLF.perDen.length, state.day) - 1];
    WOLF.dens.forEach((den, di) => {
      for (let i = 0; i < n; i++) {
        state.wolves.push({ id: state.nextWolfId++, den: di, x: den.x + (i - (n - 1) / 2) * 1.5, z: den.z, heading: 0, target: null, chasingTeam: null, mode: 'hunt', cd: 0 });
      }
    });
    duelLog(state, `Sói đã ra khỏi hang. Đừng đi lẻ xa lửa trại!`);
  }
  if (nightEnded) for (const w of state.wolves) { w.mode = 'home'; w.target = null; w.chasingTeam = null; }
  const speed = WOLF.speed * speedMult(state);
  for (const w of state.wolves) {
    const den = WOLF.dens[w.den];
    if (w.mode === 'home') { wolfMove(w, den.x, den.z, speed, dt); continue; }
    if (w.cd > 0) { w.cd -= dt; continue; }
    // Chọn mồi: giữ mồi cũ, đổi khi có mồi gần hơn hẳn.
    let cur = w.target !== null ? state.units.find(u => u.id === w.target) : null;
    if (cur && (!wolfPrey(state, cur) || dist(w, cur) > WOLF.giveUp)) cur = null;
    let best = null, bestD = WOLF.sight;
    for (const u of state.units) {
      if (!wolfPrey(state, u)) continue;
      const d = dist(w, u);
      if (d < bestD) { bestD = d; best = u; }
    }
    if (best && cur && best !== cur && dist(w, cur) - bestD < WOLF.switchGain) best = cur;
    if (!best) best = cur;
    if (best && cur && best.team !== cur.team) {
      // Mồi cũ chạy ngang đội kia làm sói đổi mồi: tính là "dụ sói".
      state.teams[cur.team].stats.lures += 1;
      duelLog(state, `${cur.name} dụ sói sang ${best.name}!`);
    }
    w.target = best ? best.id : null;
    w.chasingTeam = best ? best.team : null;
    if (!best) {
      // Không có mồi: lảng vảng quanh hang, nhích dần về giữa bản đồ.
      const tz = den.z * 0.6;
      if (Math.hypot(w.x - den.x, w.z - tz) > 3) wolfMove(w, den.x, tz, speed * 0.5, dt);
      continue;
    }
    if (dist(w, best) > WOLF.biteRange) {
      const before = { x: w.x, z: w.z };
      wolfMove(w, best.x, best.z, speed, dt);
      if (byLitFire(state, w, WOLF.fireMargin)) { w.x = before.x; w.z = before.z; }
      continue;
    }
    // Cắn.
    const card = cardOf(state, best.team);
    best.health = Math.max(0, best.health - WOLF.bite * (card.damageMult || 1));
    best.bitten = WOLF.slowSeconds;
    best.bitBy = w.id;
    best.gatherT = 0;
    state.teams[best.team].stats.wolfBites += 1;
    w.cd = WOLF.biteCd;
    if (best.health <= 0) { knockDown(state, best); w.target = null; }
  }
  state.wolves = state.wolves.filter(w => w.mode !== 'home' || dist(w, WOLF.dens[w.den]) > 1);
}

function stepTraps(state, dt) {
  for (const tr of state.traps) {
    tr.ttl -= dt;
    if (tr.ttl <= 0) continue;
    const victim = state.units.find(u => u.team !== tr.team && !u.down && !cardOf(state, u.team).trapImmune && dist(u, tr) <= TRAP.radius);
    if (!victim) continue;
    victim.snared = TRAP.snare;
    victim.moving = false;
    tr.ttl = 0;
    state.teams[tr.team].stats.snares += 1;
    duelLog(state, `${victim.name} dẫm phải bẫy của ${state.teams[tr.team].name}!`);
  }
  state.traps = state.traps.filter(t => t.ttl > 0);
}

function stepBarricades(state, dt) {
  for (const t of state.teams) if (t.barricadeCd > 0) t.barricadeCd = Math.max(0, t.barricadeCd - dt);
  for (const b of state.barricades) b.remaining -= dt;
  state.barricades = state.barricades.filter(b => b.remaining > 0);
}

export function stepDuel(state, dt = TICK_SECONDS) {
  if (state.finished || dt <= 0) return;
  dt = Math.min(dt, 0.25);
  const wasNight = state.night;
  state.time += dt;
  const info = dayInfo(state.time);
  state.day = info.day;
  state.night = info.night;
  const nightStarted = !wasNight && state.night;
  const nightEnded = wasNight && !state.night;
  if (nightStarted) duelLog(state, `Đêm thứ ${state.day} buông xuống. Về gần lửa trại!`);

  stepEvents(state, dt);
  stepChests(state);
  for (const n of state.nodes) if (n.rate > 0 && n.amount < n.maximum) n.amount = Math.min(n.maximum, n.amount + n.rate * dt);
  for (const p of state.loot) p.ttl -= dt;
  state.loot = state.loot.filter(p => p.ttl > 0 && p.n > 0);
  stepFires(state, dt, nightStarted, nightEnded || (state.time >= MATCH_SECONDS && state.night));
  stepBarricades(state, dt);

  // Đổi lượt đội đi trước mỗi bước: khi hai bên cùng tranh một món ở cùng lúc, không bên nào luôn được ưu tiên.
  state.tick = (state.tick || 0) + 1;
  const order = state.tick % 2 ? state.units : [...state.units.filter(u => u.team === 1), ...state.units.filter(u => u.team === 0)];
  for (const u of order) {
    if (u.down > 0) {
      u.down -= dt;
      if (u.down <= 0) { u.down = 0; respawn(u); }
      continue;
    }
    if (u.role === 'hero') stepHero(state, u, dt);
    else stepHelper(state, u, dt);
    if (u.snared > 0) u.action = 'snared';
    stepVitals(state, u, dt);
    if (state.finished) return;
  }
  stepTraps(state, dt);
  stepWolves(state, dt, nightStarted, nightEnded);
  if (state.finished) return;
  stepTowers(state, dt);

  const [a, b] = state.teams;
  a.stats.maxBehind = Math.max(a.stats.maxBehind, b.score - a.score);
  b.stats.maxBehind = Math.max(b.stats.maxBehind, a.score - b.score);
  if (a.score >= WIN_POINTS || b.score >= WIN_POINTS) {
    const w = a.score === b.score ? 'draw' : a.score > b.score ? 0 : 1;
    finish(state, w, w === 'draw' ? `Hai bên cùng chạm ${WIN_POINTS} Uy tín: hoà!` : `${state.teams[w].name} đạt ${WIN_POINTS} Uy tín và thắng!`);
  } else if (state.time >= MATCH_SECONDS) {
    const w = a.score === b.score ? 'draw' : a.score > b.score ? 0 : 1;
    finish(state, w, w === 'draw' ? `Hết giờ, hoà ${a.score}–${b.score}.` : `Hết giờ. ${state.teams[w].name} thắng ${Math.max(a.score, b.score)}–${Math.min(a.score, b.score)}.`);
  }
}

// ---------- máy chơi (đối thủ máy, người chơi rời trận, mô phỏng) ----------

/**
 * Máy điều khiển một đội: đặt lệnh cho Phụ tá, xây nhà khi đủ đồ, và lái Thủ lĩnh.
 * style: 'balanced' | 'greedy' (chỉ làm kinh tế) | 'aggressive' (tháp và lẻn trại).
 */
export function botThink(state, team, style = 'balanced', opts = {}) {
  if (state.finished) return;
  const t = state.teams[team];
  const hero = heroOf(state, team);
  if (canBuild(state, team)) build(state, team);

  const nextCost = HOUSE_LEVELS[t.house]?.cost || {};
  const needReeds = (nextCost.reeds || 0) > t.stock.reeds;
  if (opts.autoHelpers) {
    // Phụ tá Tự quyết: bộ não (hoặc luật đơn giản) chọn việc.
    setOrder(state, team, 1, 'auto');
    setOrder(state, team, 2, 'auto');
  } else {
    // Phụ tá 1 lo ăn uống, Phụ tá 2 lo vật liệu (hoặc giữ tháp nếu chơi tấn công).
    const h1 = t.stock.water < 8 ? 'water' : t.stock.food < 8 ? 'food' : t.stock.water <= t.stock.food ? 'water' : 'food';
    let h2 = needReeds ? 'reeds' : 'wood';
    if (style === 'aggressive' && state.time >= TOWER_START - 20) h2 = (team === 0 ? 'tower_n' : 'tower_s');
    if (state.night && t.stock.wood < 3) h2 = 'wood';
    // Thấy kẻ lạ lẻn vào trại thì Phụ tá 2 về canh (trừ lối chơi chỉ lo kinh tế).
    const raided = state.units.some(x => x.team !== team && x.action === 'raid');
    if (raided && style !== 'greedy') h2 = 'guard';
    setOrder(state, team, 1, h1);
    setOrder(state, team, 2, h2);
  }

  if (!hero || hero.down) return;
  const home = baseOf(team);
  const go = target => {
    const wp = waypointTo(hero, target, state);
    const dx = wp.x - hero.x, dz = wp.z - hero.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.8) return setHeroInput(state, team, { mx: 0, mz: 0 }), true;
    let mx = dx / d, mz = dz / d;
    const blocked = blockedFor(state, hero);
    if (!canWalkDuel(hero.x + mx * 1.2, hero.z + mz * 1.2, blocked)) {
      for (const a of [0.7, -0.7, 1.3, -1.3]) {
        const rx = mx * Math.cos(a) - mz * Math.sin(a), rz = mx * Math.sin(a) + mz * Math.cos(a);
        if (canWalkDuel(hero.x + rx * 1.2, hero.z + rz * 1.2, blocked)) { mx = rx; mz = rz; break; }
      }
    }
    setHeroInput(state, team, { mx, mz });
    return false;
  };
  const stand = () => setHeroInput(state, team, { mx: 0, mz: 0 });

  // Mẹo bẩn: thừa gỗ thì thả bẫy ở đầu cầu đang đi qua; thấy đối thủ sắp qua cầu thì rào lại.
  if (style !== 'greedy') {
    const spare = t.stock.wood - (nextCost.wood || 0) - 3;
    if (spare >= trapCost(state, team) && trapSpotsOf(team).some(p => dist(hero, p) < 2.5) && !trapProblem(state, team, hero.x, hero.z)) {
      placeTrap(state, team, hero.x, hero.z, hero);
    }
    const bridge = nearestBridge(state, team);
    if (bridge && spare >= barricadeCost(state, team)) {
      const bz = DUEL_MAP.bridges.find(b => b.id === bridge).z;
      const foeComing = state.units.some(x => x.team !== team && !x.down && Math.sign(x.x) !== Math.sign(hero.x) && Math.hypot(x.x, x.z - bz) < 12);
      if (foeComing && !barricadeProblem(state, team, bridge)) placeBarricade(state, team, bridge);
    }
  }

  // Sói đang đuổi mình thì chạy về lửa trại.
  const chased = state.wolves.some(w => w.target === hero.id && dist(w, hero) < 10);
  const needsHome = chased || hero.food < 40 || hero.water < 40 || hero.health < 40 || (state.night && hero.warmth < 50);
  if (needsHome || hero.carry.n >= carryCap(state, hero)) { if (go(home)) stand(); return; }
  // Đang thu dở thì thu tiếp.
  if (hero.action === 'gather' || hero.action === 'raid' || hero.action === 'open') { stand(); return; }

  const shrine = state.nodes.find(n => n.kind === 'relic');
  const enemyBase = baseOf(other(team));
  const enemyHome = state.units.some(x => x.team !== team && !x.down && dist(x, enemyBase) <= enemyBase.radius);
  const enemyLoot = Object.values(state.teams[other(team)].stock).reduce((s, v) => s + v, 0);

  if (hero.carry.n && (hero.carry.kind === 'relic' || hero.carry.kind === 'chest')) { go(home); return; }
  // Rương báu: ra chờ sẵn ở đầu cầu phía mình khi sắp rơi, rơi rồi thì lao tới mở (trừ lối chơi chỉ lo kinh tế).
  if (style !== 'greedy') {
    const chest = state.loot.find(p => p.kind === 'chest');
    const side = team === 0 ? -1 : 1;
    if (chest) {
      if (hero.carry.n) { go(home); return; }
      if (dist(hero, chest) <= UNIT.reach - 0.5) { stand(); return; }
      go({ x: chest.x + side * 1.2, z: chest.z }); return;
    }
    if (state.chestForecast && state.chestForecast.in < 15 && !hero.carry.n && !state.night) {
      if (go({ x: side * 4, z: state.chestForecast.z })) stand();
      return;
    }
  }
  if (shrine.amount >= 1 && !hero.carry.n && !state.night) { if (go({ x: shrine.x + (team === 0 ? -1.5 : 1.5), z: shrine.z })) stand(); return; }
  if (style === 'aggressive' && !state.night && !enemyHome && enemyLoot > 6 && hero.carry.n < 2) { if (go(enemyBase)) stand(); return; }
  // Mỗi đội ưu tiên tháp "của phía mình" (Tháp Bắc với đội 0, Tháp Nam với đội 1) để hai bên đối xứng.
  const towersByPref = team === 0 ? state.towers : [...state.towers].reverse();
  const myTower = towersByPref.find(tw => tw.owner !== team && state.time >= TOWER_START - 15);
  if (style !== 'greedy' && myTower && !state.night && !hero.carry.n) { if (go(myTower)) stand(); return; }
  // Không có việc gì gấp: kiếm vật liệu cho bậc nhà tiếp theo.
  const kind = needReeds ? 'reeds' : 'wood';
  if (hero.carry.n && hero.carry.kind !== kind) { go(home); return; }
  let best = null, bestD = Infinity;
  for (const n of state.nodes) if (n.kind === kind && n.amount >= 1) { const d = dist(n, hero); if (d < bestD) { bestD = d; best = n; } }
  if (!best) { if (go(home)) stand(); return; }
  if (dist(hero, best) <= UNIT.reach - 0.3) { stand(); return; }
  go(best);
}

// ---------- dữ liệu gửi cho client ----------

const r2 = v => Math.round(v * 100) / 100;

/**
 * Trạng thái trận đã gọn: client vẽ trực tiếp từ đây.
 * viewer: đội của người xem (0 | 1). Bẫy của đối thủ bị giấu; người xem ngoài (null) không thấy bẫy nào
 * cho tới khi trận kết thúc.
 */
export function duelPublicState(state, viewer = null) {
  const { seed, eventPlan, chestPlan, tick, nextLootId, nextWolfId, nextTrapId, ...rest } = state;
  return {
    ...rest,
    timeLeft: Math.max(0, MATCH_SECONDS - state.time),
    dayProgress: dayInfo(state.time).progress,
    traps: state.traps.filter(t => state.finished || t.team === viewer).map(t => ({ id: t.id, team: t.team, x: r2(t.x), z: r2(t.z), ttl: Math.ceil(t.ttl) })),
    wolves: state.wolves.map(w => ({ id: w.id, x: r2(w.x), z: r2(w.z), heading: Math.round(w.heading * 1000) / 1000, mode: w.mode, target: w.target, chasingTeam: w.chasingTeam, biting: w.cd > 0 })),
    units: state.units.map(({ input, gatherT, raidT, decideT, bitBy, knocks, delivered, ...u }) => ({
      ...u,
      x: Math.round(u.x * 100) / 100,
      z: Math.round(u.z * 100) / 100,
      heading: Math.round(u.heading * 1000) / 1000,
    })),
    nodes: state.nodes.map(n => ({ id: n.id, amount: Math.round(n.amount * 10) / 10 })),
    canBuild: [canBuild(state, 0), canBuild(state, 1)],
  };
}
