// Đấu Trường Cổ Vật: đánh tay đôi 1v1, nhịp nhanh (2–3 phút).
//
// Luật chính:
// - Trên sân có 7 cổ vật (RELIC_COUNT). Đi qua thì nhặt. Ai giữ ĐỦ 7 cổ vật liên tục `holdSeconds` giây (15 giây ở Sân Đình)
//   thì thắng ngay.
// - Bị trúng đòn mạnh (từ DROP_DMG sát thương) thì rơi 1 cổ vật; đòn Ôm quật của Vật làm rơi 2; gục (hết máu) thì rơi hết.
//   Gục xong 3 giây thì dậy lại ở góc của mình, đầy máu, được che chắn 1,5 giây.
// - Mang càng nhiều cổ vật thì đi càng chậm (mỗi cổ vật chậm 3%).
// - Gượng dậy: khi đối thủ đang giữ đủ 7 cổ vật, mình chạy nhanh hơn 15% (RALLY_SPEED) cho tới khi họ rơi bớt.
// - Hết giờ: ai giữ nhiều cổ vật hơn thắng; bằng nhau thì ai hạ đối thủ nhiều lần hơn; vẫn bằng thì ai còn nhiều máu (%) hơn;
//   vẫn bằng thì hoà.
//
// Lối đánh (STYLES) lấy theo đời thật, mỗi lối có đòn nhẹ, đòn mạnh, đỡ và né riêng:
// - Đấm bốc: nhanh, né lách giỏi, đấm nhẹ liền 3 cú thì cú thứ 3 mạnh gấp rưỡi.
// - Vật: trâu (nhiều máu, giảm 15% sát thương), Ôm quật xuyên thế đỡ.
// - Kiếm: đòn xa; giơ kiếm đỡ đúng lúc (0,2 giây đầu) thì gạt đòn cận chiến và làm đối thủ choáng.
// - Cung: bắn xa, yếu khi bị áp sát; đối thủ ở sát thì đòn nhẹ thành cú đá đẩy ra.
// Khắc chế: đỡ chặn đòn đánh (trừ Ôm quật), Ôm quật thắng người đứng đỡ, né (có lúc bất tử) thắng đòn mạnh chậm,
// đòn nhẹ nhanh cắt ngang đòn mạnh đang vung. Đỡ chỉ chặn được đòn từ phía trước: vòng ra sườn thì đánh trúng.
//
// Thuần JS, không DOM, không mạng: máy chủ, công cụ luyện não và test dùng chung.
// Toạ độ: sân tròn tâm (0, 0) trên mặt phẳng x–z. Hướng mặt `face` là góc θ với vectơ hướng (sin θ, cos θ).
// Bản đồ đối xứng qua tâm: phía 1 là phía 0 lật (x, z) → (−x, −z).

export const TICK_SECONDS = 0.05;
export const RELIC_COUNT = 7;
export const FIGHTER_R = 0.6;
export const RELIC_PICK_R = 1.2;
export const DROP_DMG = 12;
export const RESPAWN_SECONDS = 3;
export const SPAWN_SHIELD = 1.5;
export const STAMINA_MAX = 100;
export const STAMINA_REGEN = 20; // mỗi giây khi đứng yên / đi lại
export const CARRY_SLOW = 0.03; // mỗi cổ vật
export const BACKPEDAL = 0.7; // đi lùi chỉ nhanh bằng chừng này lần đi tới
export const PRESS_BUFFER = 0.25; // bấm đòn khi đang bận thì đòn được giữ chờ trong chừng này giây
export const BLOCK_ARC = 75; // độ: đỡ được đòn tới trong góc ±75° trước mặt
export const RALLY_SPEED = 0.15; // đối thủ đang giữ đủ 7 cổ vật thì mình chạy nhanh hơn chừng này (để còn đuổi kịp)
export const ACTS = ['light', 'heavy', 'dodge'];
const MAX_EVENTS = 60;

export const STYLES = {
  boxer: {
    id: 'boxer', icon: '🥊', name: 'Đấm bốc',
    blurb: 'Đấm nhanh, lách né giỏi. Ba cú đấm nhẹ liền nhau thì cú thứ ba mạnh gấp rưỡi.',
    hp: 100, speed: 6.4, armor: 0, block: 0.75, lockRange: 10,
    light: { name: 'Đấm thẳng', range: 1.9, arc: 70, windup: 0.08, recover: 0.14, cd: 0.28, dmg: 6, stamina: 5, hitstun: 0.2, knock: 0.4 },
    heavy: { name: 'Đấm móc', range: 2.0, arc: 80, windup: 0.3, recover: 0.3, cd: 0.9, dmg: 15, stamina: 18, hitstun: 0.45, knock: 1.5 },
    dodge: { name: 'Lách người', dist: 3.2, time: 0.18, iframes: 0.22, recover: 0.08, cd: 1.0, stamina: 14 },
    combo: { every: 3, window: 1.2, mult: 1.5 },
  },
  wrestler: {
    id: 'wrestler', icon: '🤼', name: 'Vật',
    blurb: 'Trâu, khó gục. Đòn Ôm quật xuyên cả thế đỡ, không bị đòn nhẹ cắt ngang, quật đối thủ văng xa và làm rơi 2 cổ vật.',
    hp: 130, speed: 5.9, armor: 0.15, block: 0.6, lockRange: 10,
    light: { name: 'Xô đẩy', range: 1.8, arc: 80, windup: 0.14, recover: 0.2, cd: 0.45, dmg: 6, stamina: 6, hitstun: 0.35, knock: 1.0 },
    heavy: { name: 'Ôm quật', range: 2.0, arc: 80, windup: 0.3, recover: 0.45, cd: 1.2, dmg: 18, stamina: 22, hitstun: 1.0, knock: 4.5, unblockable: true, armored: true, drops: 2 },
    dodge: { name: 'Lùi thấp', dist: 2.4, time: 0.2, iframes: 0.2, recover: 0.12, cd: 1.2, stamina: 14 },
  },
  sword: {
    id: 'sword', icon: '🗡️', name: 'Kiếm',
    blurb: 'Đòn xa hơn tay không. Giơ kiếm đỡ đúng lúc (0,2 giây đầu) thì gạt được đòn và làm đối thủ choáng.',
    hp: 95, speed: 5.9, armor: 0, block: 0.6, lockRange: 10,
    light: { name: 'Chém ngang', range: 2.8, arc: 110, windup: 0.16, recover: 0.22, cd: 0.45, dmg: 9, stamina: 9, hitstun: 0.25, knock: 0.8 },
    heavy: { name: 'Đâm thẳng', range: 3.5, arc: 36, windup: 0.42, recover: 0.35, cd: 1.2, dmg: 20, stamina: 20, hitstun: 0.5, knock: 1.8 },
    dodge: { name: 'Lướt bước', dist: 3.0, time: 0.2, iframes: 0.2, recover: 0.1, cd: 1.1, stamina: 14 },
    parry: { window: 0.2, stun: 0.7 },
  },
  archer: {
    id: 'archer', icon: '🏹', name: 'Cung',
    blurb: 'Bắn từ xa, yếu khi bị áp sát; đối thủ ở sát thì đá đẩy ra. Kéo căng dây để bắn phát mạnh.',
    hp: 80, speed: 6.1, armor: 0, block: 0.4, lockRange: 24,
    light: { name: 'Bắn nhanh', ranged: true, range: 22, speed: 30, windup: 0.24, recover: 0.18, cd: 0.55, dmg: 7, stamina: 7, hitstun: 0.08, knock: 0.2 },
    heavy: { name: 'Kéo căng', ranged: true, range: 26, speed: 40, windup: 0.75, recover: 0.25, cd: 1.4, dmg: 20, stamina: 18, hitstun: 0.4, knock: 1.4 },
    kick: { name: 'Đá đẩy', range: 1.8, arc: 90, windup: 0.12, recover: 0.25, cd: 1.5, dmg: 4, stamina: 10, hitstun: 0.3, knock: 2.5 },
    kickWithin: 2.3, // đòn nhẹ thành cú đá khi đối thủ ở gần hơn chừng này
    dodge: { name: 'Lăn lùi', dist: 4.0, time: 0.22, iframes: 0.25, recover: 0.15, cd: 1.5, stamina: 18 },
  },
};
export const STYLE_IDS = Object.keys(STYLES);

const ring = (n, r, offsetDeg) => Array.from({ length: n }, (_, i) => {
  const a = ((offsetDeg + (360 / n) * i) * Math.PI) / 180;
  return { x: Math.round(Math.sin(a) * r * 100) / 100, z: Math.round(Math.cos(a) * r * 100) / 100 };
});

/**
 * Bản đồ đấu trường. Đều đối xứng qua tâm.
 *   radius: bán kính sân; pillars: cột chắn (chặn người và mũi tên); relicSpots: chỗ đặt 7 cổ vật lúc đầu;
 *   spawns: góc xuất phát của phía 0 và 1; speedMult / cdMult / staminaMult: chỉnh nhịp trận.
 */
export const ARENA_MAPS = {
  'san-dinh': {
    id: 'san-dinh', name: 'Sân Đình', icon: '🏯',
    blurb: 'Sân tròn rộng có 4 cột đá để núp tên. Trận 2 phút 30, giữ đủ 7 cổ vật 15 giây là thắng.',
    radius: 20, pillarR: 1.3, pillars: ring(4, 9, 45),
    relicSpots: [{ x: 0, z: 0 }, ...ring(6, 13, 30)],
    spawns: [{ x: 0, z: -16 }, { x: 0, z: 16 }],
    matchSeconds: 150, holdSeconds: 15, speedMult: 1, cdMult: 1, staminaMult: 1,
  },
  'loi-dai-gio': {
    id: 'loi-dai-gio', name: 'Lôi Đài Gió', icon: '🌪️',
    blurb: 'Lôi đài nhỏ, không chỗ núp. Chạy nhanh hơn, ra đòn dồn dập hơn. Trận 1 phút 30, giữ đủ 7 cổ vật 10 giây là thắng.',
    radius: 13, pillarR: 0, pillars: [],
    relicSpots: [{ x: 0, z: 0 }, ...ring(6, 8, 30)],
    spawns: [{ x: 0, z: -10 }, { x: 0, z: 10 }],
    matchSeconds: 90, holdSeconds: 10, speedMult: 1.25, cdMult: 0.8, staminaMult: 1.3,
  },
};
export const ARENA_MAP_IDS = Object.keys(ARENA_MAPS);
export const DEFAULT_ARENA_MAP = 'san-dinh';

export const mapOf = state => ARENA_MAPS[state.map];
export const foeOf = (state, f) => state.fighters[1 - f.side];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const angleDiff = (a, b) => {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
};
const DEG = Math.PI / 180;

function rand(state) {
  // mulberry32: trận chạy lại được y hệt với cùng seed và cùng lệnh.
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function newFighter(side, p, map) {
  const style = STYLES[p.style] ? p.style : 'boxer';
  const S = STYLES[style];
  const sp = map.spawns[side];
  return {
    id: side, side, name: String(p.name || `Đấu sĩ ${side + 1}`).slice(0, 24), style, bot: Boolean(p.bot),
    x: sp.x, z: sp.z, face: angleTo(sp, { x: 0, z: 0 }),
    hp: S.hp, maxHp: S.hp, stamina: STAMINA_MAX, relics: 0, holdT: 0,
    act: null, cd: { light: 0, heavy: 0, dodge: 0 }, invuln: SPAWN_SHIELD,
    ko: false, respawn: 0, combo: 0, comboT: 0,
    input: { mx: 0, mz: 0, block: false }, want: null, auto: false,
    stats: { kos: 0, deaths: 0, dealt: 0, taken: 0, hits: 0, blocks: 0, parries: 0, picks: 0 },
  };
}

/**
 * Tạo trận. opts.players: [{ name, style, bot }] × 2; opts.map: id bản đồ; opts.seed;
 * opts.matchSeconds / holdSeconds: đè thời lượng (dùng cho test / luyện nhanh).
 */
export function createArena(opts = {}) {
  const mapId = ARENA_MAPS[opts.map] ? opts.map : DEFAULT_ARENA_MAP;
  const map = ARENA_MAPS[mapId];
  const players = opts.players || [{}, {}];
  const state = {
    map: mapId,
    time: 0,
    matchSeconds: opts.matchSeconds ?? map.matchSeconds,
    holdSeconds: opts.holdSeconds ?? map.holdSeconds,
    rng: (opts.seed ?? 1) >>> 0,
    fighters: [0, 1].map(side => newFighter(side, players[side] || {}, map)),
    relics: map.relicSpots.map((p, i) => ({ id: i, x: p.x, z: p.z, lockId: -1, lockT: 0 })),
    nextRelicId: map.relicSpots.length,
    projectiles: [],
    nextProjId: 1,
    events: [],
    nextEventId: 1,
    finished: false,
    winner: null, // 0 | 1 | 'draw'
    reason: null, // 'hold' | 'time' | 'forfeit'
  };
  return state;
}

function emit(state, type, data) {
  state.events.push({ id: state.nextEventId++, type, t: Math.round(state.time * 100) / 100, ...data });
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

export const isInvuln = f => f.invuln > 0 || (f.act?.kind === 'dodge' && f.act.age < STYLES[f.style].dodge.iframes);
export const isBusy = f => f.ko || (f.act && f.act.kind !== 'block');
/** Đối thủ của f đang giữ đủ 7 cổ vật: f được chạy nhanh hơn (RALLY_SPEED). */
export const isRallying = (state, f) => {
  const foe = foeOf(state, f);
  return !f.ko && !foe.ko && foe.relics >= RELIC_COUNT;
};

/** Đòn mà nút `kind` ('light' | 'heavy') sẽ ra lúc này (Cung ở sát đối thủ: đòn nhẹ thành cú đá). */
export function moveFor(state, f, kind) {
  const S = STYLES[f.style];
  if (kind === 'light' && S.kick) {
    const foe = foeOf(state, f);
    if (!foe.ko && dist(f, foe) < S.kickWithin) return { ...S.kick, kind: 'kick' };
  }
  return { ...S[kind], kind };
}

/** Ra được đòn / né lúc này không (đủ hồi chiêu và thể lực). */
export function canDo(state, f, act) {
  if (f.ko) return false;
  if (act === 'dodge') return f.cd.dodge <= 0 && f.stamina >= STYLES[f.style].dodge.stamina;
  const m = moveFor(state, f, act);
  return f.cd[act] <= 0 && f.stamina >= m.stamina;
}

// ---------- lệnh ----------

/** Lọc tin input từ người chơi. Trả về { mx, mz, act, block } hoặc null. */
export function sanitizeArenaInput(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const num = v => (Number.isFinite(Number(v)) ? clamp(Number(v), -1, 1) : 0);
  return {
    mx: num(msg.mx),
    mz: num(msg.mz),
    act: ACTS.includes(msg.act) ? msg.act : null,
    block: Boolean(msg.block),
  };
}

/**
 * Đặt điều khiển cho một phía: hướng đi (mx, mz), giữ đỡ (block), bấm đòn (act, chờ tối đa PRESS_BUFFER giây).
 */
export function applyArenaInput(state, side, input) {
  const f = state.fighters[side];
  if (!f || state.finished) return;
  let { mx = 0, mz = 0 } = input;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  f.input = { mx, mz, block: Boolean(input.block) };
  if (input.act && ACTS.includes(input.act)) f.want = { act: input.act, t: PRESS_BUFFER };
}

// ---------- vòng lặp ----------

function startAct(state, f, kind) {
  const S = STYLES[f.style];
  const map = mapOf(state);
  if (!canDo(state, f, kind)) return false;
  if (kind === 'dodge') {
    let dx = f.input.mx, dz = f.input.mz;
    let len = Math.hypot(dx, dz);
    if (len < 0.2) { dx = -Math.sin(f.face); dz = -Math.cos(f.face); len = 1; } // đứng yên thì né lùi
    f.act = { kind: 'dodge', phase: 'dash', t: S.dodge.time, age: 0, dx: dx / len, dz: dz / len };
    f.cd.dodge = S.dodge.cd * map.cdMult;
    f.stamina -= S.dodge.stamina;
    emit(state, 'dodge', { who: f.id, x: r2(f.x), z: r2(f.z) });
    return true;
  }
  const move = moveFor(state, f, kind);
  const foe = foeOf(state, f);
  if (!foe.ko && dist(f, foe) <= S.lockRange + 2) f.face = angleTo(f, foe);
  f.act = { kind, move, phase: 'windup', t: move.windup, age: 0 };
  f.cd[kind] = move.cd * map.cdMult;
  f.stamina -= move.stamina;
  emit(state, 'windup', { who: f.id, move: move.kind, name: move.name });
  return true;
}

function resolveAttack(state, f, a) {
  const foe = foeOf(state, f);
  const { move } = a;
  if (move.ranged) {
    const sx = Math.sin(f.face), sz = Math.cos(f.face);
    state.projectiles.push({
      id: state.nextProjId++, owner: f.id, x: f.x + sx * 0.8, z: f.z + sz * 0.8,
      vx: sx * move.speed, vz: sz * move.speed, life: move.range / move.speed, move, kind: a.kind,
    });
    emit(state, 'shot', { who: f.id, heavy: a.kind === 'heavy', x: r2(f.x), z: r2(f.z) });
    return;
  }
  const inReach = !foe.ko && dist(f, foe) <= move.range + FIGHTER_R && angleDiff(angleTo(f, foe), f.face) <= (move.arc / 2) * DEG;
  if (!inReach) { emit(state, 'whiff', { who: f.id, move: move.kind, x: r2(f.x), z: r2(f.z) }); return; }
  applyHit(state, f, foe, move, a.kind, f);
}

function stun(f, t) {
  f.act = { kind: 'stun', t, age: 0 };
}

function pushAway(state, f, fromX, fromZ, amount) {
  if (!amount) return;
  let dx = f.x - fromX, dz = f.z - fromZ;
  const len = Math.hypot(dx, dz) || 1;
  f.x += (dx / len) * amount;
  f.z += (dz / len) * amount;
  keepInside(state, f);
}

function applyHit(state, att, def, move, kind, from) {
  if (def.ko || state.finished) return;
  if (isInvuln(def)) { emit(state, 'evade', { who: def.id, by: att.id, x: r2(def.x), z: r2(def.z) }); return; }
  const SD = STYLES[def.style];
  const SA = STYLES[att.style];
  let dmg = move.dmg;
  let combo = false;
  if (kind === 'light' && SA.combo) {
    att.combo = att.comboT > 0 ? att.combo + 1 : 1;
    att.comboT = SA.combo.window;
    if (att.combo % SA.combo.every === 0) { dmg *= SA.combo.mult; combo = true; }
  }
  const facing = angleDiff(def.face, angleTo(def, from)) <= BLOCK_ARC * DEG;
  if (def.act?.kind === 'block' && facing && !move.unblockable) {
    if (SD.parry && !move.ranged && def.act.age <= SD.parry.window) {
      stun(att, SD.parry.stun);
      def.stats.parries += 1;
      emit(state, 'parry', { who: def.id, by: att.id, x: r2(def.x), z: r2(def.z) });
      return;
    }
    const chip = dmg * (1 - SD.block) * (1 - SD.armor);
    def.hp -= chip;
    def.stats.taken += chip;
    att.stats.dealt += chip;
    def.stamina -= move.dmg * 1.2;
    def.stats.blocks += 1;
    if (def.stamina <= 0) {
      def.stamina = 0;
      stun(def, 0.7);
      emit(state, 'guardbreak', { who: def.id, by: att.id, x: r2(def.x), z: r2(def.z) });
    } else {
      emit(state, 'block', { who: def.id, by: att.id, x: r2(def.x), z: r2(def.z) });
    }
    pushAway(state, def, from.x, from.z, move.knock * 0.3);
    if (def.hp <= 0) knockOut(state, def, att);
    return;
  }
  dmg *= 1 - SD.armor;
  def.hp -= dmg;
  def.stats.taken += dmg;
  att.stats.dealt += dmg;
  att.stats.hits += 1;
  // Đòn có "giáp" (Ôm quật của Vật): đang lao vào ôm thì bị đấm nhẹ vẫn không bị ngắt.
  const armored = def.act?.phase === 'windup' && def.act.move?.armored && kind !== 'heavy';
  if (!armored) {
    stun(def, move.hitstun);
    pushAway(state, def, from.x, from.z, move.knock);
  }
  emit(state, move.unblockable ? 'throw' : 'hit', {
    who: def.id, by: att.id, move: move.kind, name: move.name, dmg: Math.round(dmg * 10) / 10, combo,
    heavy: kind === 'heavy', x: r2(def.x), z: r2(def.z),
  });
  if (def.hp <= 0) { knockOut(state, def, att); return; }
  const drops = move.drops || (dmg >= DROP_DMG ? 1 : 0);
  if (drops) dropRelics(state, def, drops);
}

function knockOut(state, f, by) {
  f.hp = 0;
  f.ko = true;
  f.respawn = RESPAWN_SECONDS;
  f.act = null;
  f.want = null;
  f.holdT = 0;
  f.stats.deaths += 1;
  by.stats.kos += 1;
  emit(state, 'ko', { who: f.id, by: by.id, x: r2(f.x), z: r2(f.z) });
  dropRelics(state, f, f.relics);
}

function freeSpot(state, x, z) {
  const map = mapOf(state);
  const r = Math.hypot(x, z);
  const maxR = map.radius - 1.2;
  if (r > maxR) { x *= maxR / r; z *= maxR / r; }
  for (const p of map.pillars) {
    const d = Math.hypot(x - p.x, z - p.z);
    const minD = map.pillarR + 0.8;
    if (d < minD) {
      const k = d > 0.01 ? minD / d : 1;
      x = p.x + (x - p.x) * k + (d > 0.01 ? 0 : minD);
      z = p.z + (z - p.z) * k;
    }
  }
  return { x: r2(x), z: r2(z) };
}

function dropRelics(state, f, n) {
  n = Math.min(n, f.relics);
  if (n <= 0) return;
  for (let i = 0; i < n; i++) {
    const a = rand(state) * Math.PI * 2;
    const d = 1.8 + rand(state) * 1.4;
    const p = freeSpot(state, f.x + Math.sin(a) * d, f.z + Math.cos(a) * d);
    state.relics.push({ id: state.nextRelicId++, x: p.x, z: p.z, lockId: f.id, lockT: 0.8 });
  }
  f.relics -= n;
  f.holdT = 0;
  emit(state, 'drop', { who: f.id, n, x: r2(f.x), z: r2(f.z) });
}

function keepInside(state, f) {
  const map = mapOf(state);
  const maxR = map.radius - FIGHTER_R;
  const r = Math.hypot(f.x, f.z);
  if (r > maxR) { f.x *= maxR / r; f.z *= maxR / r; }
  for (const p of map.pillars) {
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    const minD = map.pillarR + FIGHTER_R;
    if (d < minD) {
      if (d < 1e-4) { f.x = p.x + minD; continue; }
      f.x = p.x + ((f.x - p.x) / d) * minD;
      f.z = p.z + ((f.z - p.z) / d) * minD;
    }
  }
}

function respawn(state, f) {
  const sp = mapOf(state).spawns[f.side];
  const S = STYLES[f.style];
  Object.assign(f, {
    x: sp.x, z: sp.z, face: angleTo(sp, { x: 0, z: 0 }), hp: S.hp, stamina: STAMINA_MAX, ko: false, respawn: 0,
    act: null, want: null, invuln: SPAWN_SHIELD, combo: 0, comboT: 0, cd: { light: 0, heavy: 0, dodge: 0 },
  });
  emit(state, 'respawn', { who: f.id, x: r2(f.x), z: r2(f.z) });
}

function tickFighter(state, f, dt) {
  for (const k of Object.keys(f.cd)) f.cd[k] = Math.max(0, f.cd[k] - dt);
  f.invuln = Math.max(0, f.invuln - dt);
  f.comboT = Math.max(0, f.comboT - dt);
  if (f.want && (f.want.t -= dt) <= 0) f.want = null;
  if (f.ko) {
    f.respawn -= dt;
    if (f.respawn <= 0) respawn(state, f);
    return;
  }
  const S = STYLES[f.style];
  const map = mapOf(state);
  const regenMult = f.act?.kind === 'block' ? 0.3 : f.act ? 0.5 : 1;
  f.stamina = Math.min(STAMINA_MAX, f.stamina + STAMINA_REGEN * map.staminaMult * regenMult * dt);

  const a = f.act;
  if (a) {
    a.t -= dt;
    a.age += dt;
    if (a.kind === 'stun') {
      if (a.t <= 0) f.act = null;
    } else if (a.kind === 'block') {
      if (!f.input.block) f.act = null;
    } else if (a.kind === 'dodge') {
      if (a.phase === 'dash' && a.t <= 0) { a.phase = 'recover'; a.t = S.dodge.recover; } else if (a.phase === 'recover' && a.t <= 0) f.act = null;
    } else if (a.phase === 'windup' && a.t <= 0) {
      a.phase = 'recover';
      a.t = a.move.recover;
      resolveAttack(state, f, a);
    } else if (a.phase === 'recover' && a.t <= 0) {
      f.act = null;
    }
  }
  if (!f.act || f.act.kind === 'block') {
    if (f.want && startAct(state, f, f.want.act)) f.want = null;
    else if (!f.act && f.input.block) f.act = { kind: 'block', t: 0, age: 0 };
  }
}

function moveFighter(state, f, dt) {
  if (f.ko) return;
  const S = STYLES[f.style];
  const map = mapOf(state);
  const a = f.act;
  const foe = foeOf(state, f);
  let vx = 0, vz = 0;
  if (a?.kind === 'dodge' && a.phase === 'dash') {
    const sp = S.dodge.dist / S.dodge.time;
    vx = a.dx * sp; vz = a.dz * sp;
  } else if (a?.kind !== 'stun') {
    const sp = S.speed * map.speedMult * (1 - CARRY_SLOW * f.relics) * (isRallying(state, f) ? 1 + RALLY_SPEED : 1);
    let mult = !a ? 1 : a.kind === 'block' ? 0.45 : a.phase === 'windup' ? 0.2 : a.kind === 'dodge' ? 0.3 : 0.35;
    // Đi lùi (ngược hướng mặt) chậm hơn đi tới, như ngoài đời: người đuổi luôn bắt kịp người vừa lùi vừa nhìn mình.
    const fwd = f.input.mx * Math.sin(f.face) + f.input.mz * Math.cos(f.face);
    if (fwd < -0.3) mult *= BACKPEDAL;
    vx = f.input.mx * sp * mult; vz = f.input.mz * sp * mult;
  }
  f.x += vx * dt;
  f.z += vz * dt;
  keepInside(state, f);
  // Hướng mặt: tự nhìn đối thủ khi ở gần (khoá mục tiêu); đang vung đòn thì giữ hướng.
  const attacking = a && (a.kind === 'light' || a.kind === 'heavy');
  if (!attacking) {
    if (!foe.ko && dist(f, foe) <= S.lockRange) f.face = angleTo(f, foe);
    else if (Math.hypot(f.input.mx, f.input.mz) > 0.1) f.face = Math.atan2(f.input.mx, f.input.mz);
  }
}

function separate(state) {
  const [a, b] = state.fighters;
  if (a.ko || b.ko) return;
  const d = dist(a, b);
  const minD = FIGHTER_R * 2;
  if (d >= minD) return;
  const nx = d > 1e-4 ? (b.x - a.x) / d : 1, nz = d > 1e-4 ? (b.z - a.z) / d : 0;
  const push = (minD - d) / 2;
  a.x -= nx * push; a.z -= nz * push;
  b.x += nx * push; b.z += nz * push;
  keepInside(state, a);
  keepInside(state, b);
}

function stepProjectiles(state, dt) {
  const map = mapOf(state);
  const keep = [];
  for (const p of state.projectiles) {
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.life -= dt;
    let gone = p.life <= 0 || Math.hypot(p.x, p.z) > map.radius;
    if (!gone && map.pillars.some(c => Math.hypot(p.x - c.x, p.z - c.z) < map.pillarR)) {
      gone = true;
      emit(state, 'thud', { x: r2(p.x), z: r2(p.z) });
    }
    if (!gone) {
      const target = state.fighters[1 - p.owner];
      if (!target.ko && Math.hypot(p.x - target.x, p.z - target.z) < FIGHTER_R + 0.3) {
        const len = Math.hypot(p.vx, p.vz) || 1;
        applyHit(state, state.fighters[p.owner], target, p.move, p.kind, { x: target.x - (p.vx / len) * 5, z: target.z - (p.vz / len) * 5 });
        gone = true;
      }
    }
    if (!gone) keep.push(p);
  }
  state.projectiles = keep;
}

function stepRelics(state, dt) {
  for (const r of state.relics) if (r.lockT > 0) r.lockT = Math.max(0, r.lockT - dt);
  for (const f of state.fighters) {
    if (f.ko || f.act?.kind === 'stun') continue;
    for (let i = state.relics.length - 1; i >= 0; i--) {
      const r = state.relics[i];
      if (r.lockId === f.id && r.lockT > 0) continue;
      if (Math.hypot(r.x - f.x, r.z - f.z) > RELIC_PICK_R) continue;
      state.relics.splice(i, 1);
      f.relics += 1;
      f.stats.picks += 1;
      emit(state, 'pickup', { who: f.id, n: f.relics, x: r2(r.x), z: r2(r.z) });
    }
  }
}

function finish(state, winner, reason) {
  state.finished = true;
  state.winner = winner;
  state.reason = reason;
  emit(state, 'end', { winner, reason });
}

/** Ai thắng nếu trận dừng ngay bây giờ (dùng khi hết giờ). */
export function leaderOf(state) {
  const [a, b] = state.fighters;
  if (a.relics !== b.relics) return a.relics > b.relics ? 0 : 1;
  if (a.stats.kos !== b.stats.kos) return a.stats.kos > b.stats.kos ? 0 : 1;
  const ha = a.hp / a.maxHp, hb = b.hp / b.maxHp;
  if (Math.abs(ha - hb) > 1e-6) return ha > hb ? 0 : 1;
  return 'draw';
}

export function stepArena(state, dt = TICK_SECONDS) {
  if (state.finished) return state;
  state.time += dt;
  for (const f of state.fighters) tickFighter(state, f, dt);
  for (const f of state.fighters) moveFighter(state, f, dt);
  separate(state);
  stepProjectiles(state, dt);
  stepRelics(state, dt);
  if (state.finished) return state;
  for (const f of state.fighters) {
    if (!f.ko && f.relics >= RELIC_COUNT) {
      f.holdT += dt;
      if (f.holdT >= state.holdSeconds) { finish(state, f.side, 'hold'); return state; }
    } else {
      f.holdT = 0;
    }
  }
  if (state.time >= state.matchSeconds) finish(state, leaderOf(state), 'time');
  return state;
}

/** Một phía bỏ cuộc (thoát trận): phía kia thắng. */
export function forfeit(state, side) {
  if (state.finished) return;
  finish(state, 1 - side, 'forfeit');
}

// ---------- gửi cho client ----------

const r2 = v => Math.round(v * 100) / 100;

/**
 * Trạng thái gửi cho client (mỗi 0,1 giây). Đồ hoạ chỉ đọc.
 *   fighters[i]: { id, side, name, style, x, z, face, hp, maxHp, stamina, relics, holdT, ko, respawn, invuln, auto,
 *                  rally (đang được tăng tốc vì đối thủ giữ đủ 7 cổ vật),
 *                  act: null | { kind: 'light'|'heavy'|'dodge'|'block'|'stun', move?: 'light'|'heavy'|'kick', phase?, t },
 *                  cd: { light, heavy, dodge }, stats }
 *   relics: [{ id, x, z }] cổ vật đang nằm trên sân; projectiles: [{ id, owner, x, z, vx, vz, heavy }]
 *   events: 60 sự kiện gần nhất (hit, block, parry, guardbreak, throw, ko, respawn, pickup, drop, shot, thud, whiff,
 *           dodge, evade, windup, end), mỗi cái có id tăng dần: client nhớ id đã vẽ để hiện hiệu ứng.
 */
export function arenaPublicState(state) {
  return {
    map: state.map,
    time: r2(state.time),
    matchSeconds: state.matchSeconds,
    holdSeconds: state.holdSeconds,
    fighters: state.fighters.map(f => ({
      id: f.id, side: f.side, name: f.name, style: f.style, bot: f.bot, auto: f.auto,
      x: r2(f.x), z: r2(f.z), face: r2(f.face),
      hp: Math.max(0, Math.round(f.hp)), maxHp: f.maxHp, stamina: Math.round(f.stamina),
      relics: f.relics, holdT: r2(f.holdT), ko: f.ko, respawn: r2(Math.max(0, f.respawn)), invuln: isInvuln(f),
      rally: isRallying(state, f),
      act: f.act ? { kind: f.act.kind, move: f.act.move?.kind, phase: f.act.phase, t: r2(Math.max(0, f.act.t)) } : null,
      cd: { light: r2(f.cd.light), heavy: r2(f.cd.heavy), dodge: r2(f.cd.dodge) },
      stats: { ...f.stats, dealt: Math.round(f.stats.dealt), taken: Math.round(f.stats.taken) },
    })),
    relics: state.relics.map(r => ({ id: r.id, x: r.x, z: r.z })),
    projectiles: state.projectiles.map(p => ({ id: p.id, owner: p.owner, x: r2(p.x), z: r2(p.z), vx: r2(p.vx), vz: r2(p.vz), heavy: p.kind === 'heavy' })),
    events: state.events.slice(),
    finished: state.finished,
    winner: state.winner,
    reason: state.reason,
  };
}

/** Thông tin tĩnh gửi một lần lúc vào trận / cho menu. */
export function arenaInfo() {
  return {
    relicCount: RELIC_COUNT,
    fighterRadius: FIGHTER_R,
    styles: STYLE_IDS.map(id => {
      const S = STYLES[id];
      return {
        id, icon: S.icon, name: S.name, blurb: S.blurb, hp: S.hp, speed: S.speed,
        moves: { light: S.light.name, heavy: S.heavy.name, dodge: S.dodge.name, kick: S.kick?.name || null },
      };
    }),
    maps: ARENA_MAP_IDS.map(id => {
      const m = ARENA_MAPS[id];
      return { id, name: m.name, icon: m.icon, blurb: m.blurb, radius: m.radius, pillarR: m.pillarR, pillars: m.pillars, spawns: m.spawns, matchSeconds: m.matchSeconds, holdSeconds: m.holdSeconds };
    }),
  };
}
