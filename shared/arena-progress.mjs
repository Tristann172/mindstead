// Hồ sơ Đấu Trường của từng người chơi: BẬC (kinh nghiệm), chiêu mở theo bậc, THÀNH TỰU, NHIỆM VỤ NGÀY, binh khí phải mở khoá.
//
// - Kinh nghiệm (xp) có được sau mỗi trận thật / buổi tập có đánh (XP_MATCH), mỗi nhiệm vụ ngày và mỗi thành tựu.
// - BẬC (ARENA_RANKS) mở dần chiêu: Võ học → mang binh khí phụ + đổi binh khí → Khí công. Bậc cuối chỉ là danh hiệu.
// - Binh khí chỉ làm binh khí phụ (trừ Côn) phải mở bằng thành tựu (WEAPON_LOCKS): làm được ở Làng chính
//   HOẶC ở Đấu Trường, để ai cũng có đường mở.
// - Nhiệm vụ ngày: mỗi ngày (theo giờ máy chủ, UTC) mỗi người 3 nhiệm vụ lấy từ QUEST_POOL, chọn theo id người chơi + ngày
//   (cố định trong ngày). Xong là tự nhận thưởng.
//
// Thuần JS, không ghi file: máy chủ (server/arena-room.mjs) lo lưu.
import { STYLES, SIDE_WEAPONS, WEAPONS, ALL_UNLOCKED } from './arena.mjs';

export const PROGRESS_VERSION = 1;

/** Kinh nghiệm mỗi trận (trận ngắn hơn MIN_XP_SECONDS không tính, để không "cày" bằng cách thoát ngay). */
export const XP_MATCH = { win: 25, draw: 12, loss: 8 };
export const MIN_XP_SECONDS = 20;

export const ARENA_RANKS = [
  { id: 0, name: 'Tân binh', icon: '🌱', at: 0, unlocks: [], blurb: 'Đòn nhẹ, đòn mạnh, né, đỡ và gạt đòn.' },
  { id: 1, name: 'Võ sinh', icon: '🥋', at: 60, unlocks: ['skill'], blurb: 'Mở Võ học: chiêu riêng của binh khí (phím R).' },
  { id: 2, name: 'Hiệp khách', icon: '⚔️', at: 200, unlocks: ['swap'], blurb: 'Mang thêm binh khí phụ và đổi binh khí giữa trận (phím Q).' },
  { id: 3, name: 'Cao thủ', icon: '🐉', at: 450, unlocks: ['art'], blurb: 'Mở Khí công Thái Cực Chưởng (phím F).' },
  { id: 4, name: 'Tông sư', icon: '👑', at: 900, unlocks: [], blurb: 'Danh hiệu cao nhất của Đấu Trường.' },
];

export function rankOf(xp) {
  let r = 0;
  ARENA_RANKS.forEach((x, i) => { if (xp >= x.at) r = i; });
  return r;
}

/** Chiêu đã mở ở bậc `rank`: { skill, swap, art }. */
export function unlocksForRank(rank) {
  const u = { skill: false, swap: false, art: false };
  for (const r of ARENA_RANKS) if (r.id <= rank) for (const k of r.unlocks) u[k] = true;
  return u;
}
export const FULL_UNLOCKS = ALL_UNLOCKED;

// ---------- thành tựu ----------

/**
 * Mỗi thành tựu: check(ctx) với ctx = { t: tổng số liệu Đấu Trường, v: tóm tắt Làng chính, rank }.
 *   t: { matches, wins, draws, losses, kos, hits, parries, picks, skills, arts, swaps, holdWins, lessons, drills, botWins }
 *   v: { masteryRank (0–4: Tập sự … Bậc thầy), rebirths, hasProgress } hoặc null nếu chưa chơi Làng chính.
 * where: 'arena' | 'village' (để giao diện chia nhóm).
 */
export const ACHIEVEMENTS = [
  { id: 'first-win', icon: '🏅', name: 'Trận đầu ra mắt', desc: 'Thắng 1 trận.', where: 'arena', xp: 20, need: 1, stat: c => c.t.wins },
  { id: 'wins-10', icon: '🎖️', name: 'Thập thắng', desc: 'Thắng 10 trận.', where: 'arena', xp: 60, need: 10, stat: c => c.t.wins },
  { id: 'wins-50', icon: '🏆', name: 'Bách chiến', desc: 'Thắng 50 trận.', where: 'arena', xp: 150, need: 50, stat: c => c.t.wins },
  { id: 'hold-win', icon: '🏺', name: 'Giữ báu vật', desc: 'Thắng nhờ giữ đủ 7 cổ vật tới hết giờ giữ.', where: 'arena', xp: 40, need: 1, stat: c => c.t.holdWins },
  { id: 'parry-20', icon: '🛡️', name: 'Tay gạt thần tốc', desc: 'Gạt 20 đòn.', where: 'arena', xp: 40, need: 20, stat: c => c.t.parries },
  { id: 'ko-25', icon: '💥', name: 'Hạ thủ', desc: 'Hạ gục đối thủ 25 lần.', where: 'arena', xp: 50, need: 25, stat: c => c.t.kos },
  { id: 'teacher-10', icon: '📜', name: 'Thầy dạy võ', desc: 'Cho bot học 10 buổi.', where: 'arena', xp: 40, need: 10, stat: c => c.t.lessons },
  { id: 'bot-wins-5', icon: '🤖', name: 'Trò giỏi hơn thầy', desc: 'Bot của bạn thắng 5 trận với người khác.', where: 'arena', xp: 60, need: 5, stat: c => c.t.botWins },
  { id: 'skills-50', icon: '✨', name: 'Tinh thông võ học', desc: 'Dùng Võ học 50 lần.', where: 'arena', xp: 50, need: 50, stat: c => c.t.skills },
  { id: 'swaps-30', icon: '🔄', name: 'Thập bát ban binh khí', desc: 'Đổi binh khí 30 lần.', where: 'arena', xp: 50, need: 30, stat: c => c.t.swaps },
  { id: 'rank-3',icon: '🐉', name: 'Lên Cao thủ', desc: 'Đạt bậc Cao thủ ở Đấu Trường.', where: 'arena', xp: 0, need: 3, stat: c => c.rank },
  { id: 'village-skilled', icon: '🥈', name: 'Lành nghề ở Làng', desc: 'Nhân vật ở Làng chính đạt bậc Lành nghề.', where: 'village', xp: 40, need: 2, stat: c => c.v?.masteryRank || 0 },
  { id: 'village-master', icon: '🥇', name: 'Thợ cả ở Làng', desc: 'Nhân vật ở Làng chính đạt bậc Thợ cả.', where: 'village', xp: 80, need: 3, stat: c => c.v?.masteryRank || 0 },
  { id: 'village-rebirth', icon: '🔁', name: 'Kiếp sau', desc: 'Chuyển sinh 1 lần ở Làng chính.', where: 'village', xp: 60, need: 1, stat: c => c.v?.rebirths || 0 },
];
export const ACHIEVEMENT_IDS = ACHIEVEMENTS.map(a => a.id);
const ACH = Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, a]));

/** Binh khí phụ phải mở khoá: có MỘT trong các thành tựu `any` là được. Binh khí không có ở đây thì dùng ngay. */
export const WEAPON_LOCKS = {
  dao: { any: ['village-skilled', 'wins-10'], hint: 'Đạt Lành nghề ở Làng chính, hoặc thắng 10 trận ở Đấu Trường.' },
  spear: { any: ['village-rebirth', 'village-master', 'rank-3'], hint: 'Chuyển sinh hoặc đạt Thợ cả ở Làng chính, hoặc lên Cao thủ ở Đấu Trường.' },
  // Côn: không khoá (binh khí phụ đầu tiên ai cũng có).
  quat: { any: ['parry-20', 'village-skilled'], hint: 'Gạt 20 đòn ở Đấu Trường, hoặc đạt Lành nghề ở Làng chính.' },
  tieu: { any: ['hold-win', 'village-skilled'], hint: 'Thắng một trận nhờ giữ đủ 7 cổ vật, hoặc đạt Lành nghề ở Làng chính.' },
  roi: { any: ['swaps-30', 'teacher-10'], hint: 'Đổi binh khí 30 lần, hoặc cho bot học 10 buổi ở Đấu Trường.' },
  chuy: { any: ['ko-25', 'village-master'], hint: 'Hạ gục đối thủ 25 lần ở Đấu Trường, hoặc đạt Thợ cả ở Làng chính.' },
  trao: { any: ['skills-50', 'wins-50', 'village-rebirth'], hint: 'Dùng Võ học 50 lần hoặc thắng 50 trận ở Đấu Trường, hoặc chuyển sinh ở Làng chính.' },
};

export const weaponUnlocked = (profile, w) => !WEAPON_LOCKS[w] || WEAPON_LOCKS[w].any.some(id => Boolean(profile?.achievements?.[id]));

/** Binh khí phụ được dùng cho lối `style`: muốn `w`, chưa mở / không hợp lệ thì lấy binh khí đã mở hợp nhất. */
export function allowedSecond(profile, style, w) {
  if (WEAPONS[w] && w !== style && weaponUnlocked(profile, w)) return w;
  const def = STYLES[style]?.second;
  if (def && weaponUnlocked(profile, def)) return def;
  // Mặc định bị khoá: lấy binh khí chính của lối khác (luôn mở), ưu tiên cùng kiểu (cận chiến / bắn).
  const order = style === 'archer' ? ['sword', 'boxer', 'wrestler'] : style === 'boxer' ? ['sword', 'wrestler', 'archer'] : ['boxer', 'sword', 'archer'];
  return order.find(x => x !== style) || 'boxer';
}

// ---------- nhiệm vụ ngày ----------

/** stat: tên số liệu trong `addMatchStats` (cộng dồn trong ngày). */
export const QUEST_POOL = [
  { id: 'win-2', icon: '🏅', name: 'Thắng 2 trận', stat: 'wins', need: 2, xp: 30 },
  { id: 'play-3', icon: '⚔️', name: 'Đánh 3 trận', stat: 'matches', need: 3, xp: 20 },
  { id: 'hits-40', icon: '👊', name: 'Đánh trúng 40 đòn', stat: 'hits', need: 40, xp: 25 },
  { id: 'parry-5', icon: '🛡️', name: 'Gạt 5 đòn', stat: 'parries', need: 5, xp: 25 },
  { id: 'picks-15', icon: '🏺', name: 'Nhặt 15 cổ vật', stat: 'picks', need: 15, xp: 20 },
  { id: 'ko-3', icon: '💥', name: 'Hạ gục 3 lần', stat: 'kos', need: 3, xp: 25 },
  { id: 'lessons-2', icon: '📜', name: 'Cho bot học 2 buổi', stat: 'lessons', need: 2, xp: 20 },
  { id: 'skills-6', icon: '✨', name: 'Dùng Võ học 6 lần', stat: 'skills', need: 6, xp: 25, rank: 1 },
  { id: 'swaps-6', icon: '🔄', name: 'Đổi binh khí 6 lần', stat: 'swaps', need: 6, xp: 25, rank: 2 },
];
export const QUESTS_PER_DAY = 3;

export const dayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

const hash = str => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** 3 nhiệm vụ của ngày `day` cho người chơi `userId` ở bậc `rank` (chỉ lấy nhiệm vụ đã đủ bậc làm). */
export function questsFor(userId, day, rank = 0) {
  const pool = QUEST_POOL.filter(q => (q.rank || 0) <= rank);
  const picked = [];
  let h = hash(`${userId}|${day}`);
  while (picked.length < Math.min(QUESTS_PER_DAY, pool.length)) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const q = pool[h % pool.length];
    if (!picked.includes(q.id)) picked.push(q.id);
  }
  return picked;
}

// ---------- hồ sơ ----------

const ZERO_TOTALS = () => ({ matches: 0, wins: 0, draws: 0, losses: 0, kos: 0, hits: 0, parries: 0, picks: 0, skills: 0, arts: 0, swaps: 0, holdWins: 0, lessons: 0, drills: 0, botWins: 0 });

export function newProfile(userId, name = '') {
  return {
    version: PROGRESS_VERSION,
    userId: String(userId),
    name: String(name || '').slice(0, 24),
    xp: 0,
    totals: ZERO_TOTALS(),
    achievements: {}, // id → ngày đạt (ISO)
    village: null, // { masteryRank, rebirths } lần xem gần nhất
    quests: { day: null, ids: [], prog: {}, done: {} },
    updatedAt: new Date().toISOString(),
  };
}

export function loadProfile(data) {
  if (!data || data.userId === undefined) return null;
  const base = newProfile(data.userId, data.name);
  return {
    ...base, ...data,
    totals: { ...base.totals, ...(data.totals || {}) },
    achievements: { ...(data.achievements || {}) },
    quests: { ...base.quests, ...(data.quests || {}) },
  };
}

/** Đổi ngày thì lấy nhiệm vụ mới (tiến độ ngày cũ bỏ). */
function rollQuests(p, now) {
  const day = dayKey(now);
  if (p.quests.day === day) return;
  p.quests = { day, ids: questsFor(p.userId, day, rankOf(p.xp)), prog: {}, done: {} };
}

/**
 * Kiểm tra thành tựu mới (gọi sau mỗi lần số liệu đổi). Cộng xp của thành tựu; lên bậc có thể mở thêm thành tựu "rank-3",
 * nên lặp tới khi không còn gì mới. Trả về danh sách id vừa đạt.
 */
function checkAchievements(p) {
  const got = [];
  for (let loop = 0; loop < 4; loop++) {
    const ctx = { t: p.totals, v: p.village, rank: rankOf(p.xp) };
    let more = false;
    for (const a of ACHIEVEMENTS) {
      if (p.achievements[a.id] || a.stat(ctx) < a.need) continue;
      p.achievements[a.id] = new Date().toISOString();
      p.xp += a.xp;
      got.push(a.id);
      more = true;
    }
    if (!more) break;
  }
  return got;
}

/** Ghi kết quả gom lại để báo cuối trận. */
function report(p, before, achievements, quests, xpGained) {
  const rank = rankOf(p.xp);
  const newWeapons = Object.keys(WEAPON_LOCKS).filter(w => !before.weapons.includes(w) && weaponUnlocked(p, w));
  return {
    xpGained, xp: p.xp, rank, rankUp: rank > before.rank, achievements, quests, newWeapons,
    unlocks: unlocksForRank(rank),
  };
}

const snapshot = p => ({ rank: rankOf(p.xp), weapons: Object.keys(WEAPON_LOCKS).filter(w => weaponUnlocked(p, w)) });

/**
 * Cộng số liệu (một trận xong, một buổi tập xong…) vào hồ sơ: tổng, nhiệm vụ ngày, thành tựu, kinh nghiệm.
 * add: phần cộng thêm cho các trường của totals; xp: kinh nghiệm cơ bản (vd XP_MATCH.win).
 * Trả về { xpGained, xp, rank, rankUp, achievements: [id], quests: [id], newWeapons: [id], unlocks }.
 */
export function addProgress(p, add = {}, { xp = 0, now = Date.now() } = {}) {
  rollQuests(p, now);
  const before = snapshot(p);
  const xp0 = p.xp;
  for (const [k, v] of Object.entries(add)) if (k in p.totals && Number.isFinite(v)) p.totals[k] += v;
  p.xp += xp;
  const questsDone = [];
  for (const id of p.quests.ids) {
    const q = QUEST_POOL.find(x => x.id === id);
    if (!q || p.quests.done[id]) continue;
    p.quests.prog[id] = (p.quests.prog[id] || 0) + (add[q.stat] || 0);
    if (p.quests.prog[id] >= q.need) {
      p.quests.done[id] = true;
      p.xp += q.xp;
      questsDone.push(id);
    }
  }
  const ach = checkAchievements(p);
  p.updatedAt = new Date().toISOString();
  return report(p, before, ach, questsDone, p.xp - xp0);
}

/** Cập nhật thông tin Làng chính (bậc thành thạo, số lần chuyển sinh) rồi xét thành tựu Làng. */
export function syncVillage(p, village, now = Date.now()) {
  rollQuests(p, now);
  const before = snapshot(p);
  const xp0 = p.xp;
  if (village && village.hasProgress) {
    const old = p.village || { masteryRank: 0, rebirths: 0 };
    // Giữ mức cao nhất từng thấy (nhân vật chết / làm lại không làm mất thành tựu).
    p.village = { masteryRank: Math.max(old.masteryRank || 0, village.masteryRank || 0), rebirths: Math.max(old.rebirths || 0, village.rebirths || 0) };
  }
  const ach = checkAchievements(p);
  return report(p, before, ach, [], p.xp - xp0);
}

/** Số liệu cộng vào hồ sơ từ một trận: f là đấu sĩ của người chơi trong state đã xong. */
export function matchStats(state, side) {
  const f = state.fighters[side];
  const s = f.stats;
  const won = state.winner === side, draw = state.winner === 'draw';
  return {
    matches: 1, wins: won ? 1 : 0, draws: draw ? 1 : 0, losses: !won && !draw ? 1 : 0,
    kos: s.kos, hits: s.hits, parries: s.parries, picks: s.picks, skills: s.skills, arts: s.arts, swaps: s.swaps,
    holdWins: won && state.reason === 'hold' ? 1 : 0,
  };
}
export const matchXp = (state, side) => (state.winner === side ? XP_MATCH.win : state.winner === 'draw' ? XP_MATCH.draw : XP_MATCH.loss);

/** Thông tin gửi cho client (GET /api/arena/me). */
export function profileSummary(p, now = Date.now()) {
  rollQuests(p, now);
  const rank = rankOf(p.xp);
  const next = ARENA_RANKS[rank + 1] || null;
  const ctx = { t: p.totals, v: p.village, rank };
  return {
    xp: p.xp, rank, rankName: ARENA_RANKS[rank].name, rankIcon: ARENA_RANKS[rank].icon,
    nextRank: next ? { id: next.id, name: next.name, icon: next.icon, at: next.at, blurb: next.blurb } : null,
    unlocks: unlocksForRank(rank),
    ranks: ARENA_RANKS.map(({ id, name, icon, at, blurb }) => ({ id, name, icon, at, blurb })),
    totals: { ...p.totals },
    achievements: ACHIEVEMENTS.map(a => ({
      id: a.id, icon: a.icon, name: a.name, desc: a.desc, where: a.where, xp: a.xp,
      done: Boolean(p.achievements[a.id]), at: p.achievements[a.id] || null, progress: Math.min(a.need, a.stat(ctx)), need: a.need,
    })),
    quests: {
      day: p.quests.day,
      list: p.quests.ids.map(id => {
        const q = QUEST_POOL.find(x => x.id === id);
        return { id, icon: q.icon, name: q.name, need: q.need, xp: q.xp, progress: Math.min(q.need, p.quests.prog[id] || 0), done: Boolean(p.quests.done[id]) };
      }),
    },
    weapons: Object.keys(SIDE_WEAPONS).map(w => ({ id: w, unlocked: weaponUnlocked(p, w), hint: WEAPON_LOCKS[w]?.hint || null })),
    village: p.village,
  };
}

export const achievementInfo = id => ACH[id] || null;
