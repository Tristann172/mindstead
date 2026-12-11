// Phòng Đấu Trường Cổ Vật trên máy chủ (WebSocket /arena) và bot riêng của từng người chơi.
//
// Tin client → máy chủ:
//   { t: 'hello', style, weapon2?, map, vsBot?, botStyle?, botOwner?, code?, lesson?, focus? }   (tin đầu tiên)
//     weapon2: binh khí phụ (id trong WEAPONS của shared/arena.mjs, khác `style`); thiếu / sai thì lấy mặc định của lối.
//     style: lối đánh ('boxer' | 'wrestler' | 'sword' | 'archer'); map: 'san-dinh' | 'loi-dai-gio'
//     vsBot: đấu với máy ngay (botStyle: lối của máy; botOwner: id người chơi để đấu với BOT RIÊNG của người đó, kể cả mình)
//     code: mã phòng tự đặt để đấu với bạn; không có gì thì vào hàng chờ chung (theo bản đồ).
//     lesson: 'copy' | 'spar' — buổi tập cho bot của mình (tốn 1 lượt khi xong), focus: bài tập (FOCUSES).
//       copy: mình đánh với máy lối `botStyle` bằng lối đánh của bot, bot xem và bắt chước.
//       spar: mình (lối `style`) đánh với bot của mình, bot học ngay trong trận.
//   { t: 'input', mx, mz, act?, block? }   gửi 10–20 lần/giây: hướng đi, giữ đỡ, bấm đòn ('light' | 'heavy' | 'dodge')
//   { t: 'auto', enabled }                  để não đánh thay (bot riêng của mình nếu cùng lối đánh); bấm phím là tự tắt.
//                                            Trong buổi tập không bật được.
//   { t: 'forfeit' }                        bỏ cuộc
// Tin máy chủ → client:
//   { t: 'waiting', code? } · { t: 'start', you: { side }, code, info, state, lesson? }
//   { t: 'state', state }   mỗi 0,1 giây; state.events chỉ chứa sự kiện MỚI kể từ tin trước
//   { t: 'auto', enabled, reason? } · { t: 'opponentLeft' } · { t: 'error', message }
//   { t: 'finished', winner, reason, you, stats, lesson? }
//   { t: 'lessonDone', lesson }   buổi tập "Dạy theo tay" học xong (sau tin finished vài giây)
//     lesson: { mode, focus, counted (có tính lượt không), lessonsLeft, result, bot (botSummary) }
//
// Hồ sơ người chơi (bậc, thành tựu, nhiệm vụ ngày; shared/arena-progress.mjs): GET /api/arena/me → myProfile(user).
// Tin 'finished' có thêm `progress` (kinh nghiệm vừa được, lên bậc, thành tựu / nhiệm vụ vừa xong, binh khí vừa mở).
// Tủ bot: cất bot đang dùng để tạo bot mới (shelveBot), lấy lại (restoreBot), bỏ hẳn (discardShelf); tối đa SHELF_MAX.
//
// Link thách đấu (gửi bạn bè đánh với bot của mình, khách không cần tài khoản):
//   GET  /api/arena/challenge          → myChallenge(user): { code, url, bot, results, unseen, totals }
//   POST /api/arena/challenge/seen     → đánh dấu đã xem kết quả · POST /api/arena/challenge/new → đổi mã (link cũ hết dùng)
//   GET  /api/arena/challenge/<mã>     → challengeInfo(mã): bot sẽ gặp (công khai, không cần đăng nhập)
//   hello { challenge: '<mã>', style, weapon2?, map }: đánh với bot hiện tại của chủ link. Khách (user.isGuest) chỉ vào được kiểu này.
//   Xong trận: kết quả ghi vào nhật ký của chủ bot; chủ đang mở Đấu Trường thì nhận ngay { t: 'challengeResult', result }.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  TICK_SECONDS, STYLES, STYLE_IDS, ARENA_MAPS, DEFAULT_ARENA_MAP, RALLY_SPEED, WEAPONS, secondWeaponFor,
  createArena, stepArena, applyArenaInput, sanitizeArenaInput, arenaPublicState, arenaInfo, forfeit,
} from '../shared/arena.mjs';
import { createArenaController, loadArenaBrain, arenaBrainGoodEnough, ACTION_LABELS } from '../shared/arena-brain.mjs';
import {
  LESSON_MODES, LESSON_LIMIT, FOCUSES, MIN_LESSON_SECONDS, DRILL_MATCHES, DRILL_BATCH_MAX,
  pickFocus, rewardWeightsOf, cleanBotName, lessonBrain, createTeachRecorder, createCopyJob, createDrillJob,
  createBootstrapJob, createRepairJob, isPassiveProfile, refundBrokenDrills, profileBot, newBotRecord, recordLesson, lessonsLeft, botSummary, saveBotRecord, loadBotRecord,
} from '../shared/arena-mybot.mjs';
import {
  ARENA_RANKS, ACHIEVEMENTS, WEAPON_LOCKS, MIN_XP_SECONDS, rankOf, unlocksForRank, allowedSecond, weaponUnlocked,
  newProfile, loadProfile, addProgress, syncVillage, matchStats, matchXp, profileSummary,
} from '../shared/arena-progress.mjs';

export const SHELF_MAX = 5;
export const CHALLENGE_LOG_MAX = 30;
export const CHALLENGE_CODE_RE = /^[A-Z0-9]{8}$/;
const TICK_MS = TICK_SECONDS * 1000;
const STATE_MS = 100;
const JOB_MS = 40; // chạy việc nặng (tự luyện, học) mỗi chừng này mili giây
const JOB_BUDGET_MS = 12; // mỗi lần chạy tối đa chừng này để trận đang đấu không bị khựng
const JOB_BUDGET_IDLE_MS = 30; // không có trận nào đang đánh thì cho chạy nhiều hơn (tự luyện nhanh hơn)
const CLOSE_AFTER_FINISH_MS = 30_000;
const RATE_WINDOW_MS = 10_000;
const RATE_MAX = 600;
const CODE_RE = /^[A-Za-z0-9]{3,12}$/;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const pickStyle = s => (STYLES[s] ? s : STYLE_IDS[0]);
const pickMap = m => (ARENA_MAPS[m] ? m : DEFAULT_ARENA_MAP);
const randomStyle = () => STYLE_IDS[Math.floor(Math.random() * STYLE_IDS.length)];
const fileKey = id => String(id).replace(/[^A-Za-z0-9_-]/g, '_');

export class ArenaRooms {
  /**
   * opts.brainsDir: thư mục chứa <lối đánh>.json (do tools/arena-train.mjs tạo).
   * opts.brains: { style: brain } truyền thẳng (test), dùng luôn không cần chấm.
   * opts.botsDir: thư mục lưu bot riêng của người chơi (<id người chơi>.json; tủ bot ở <botsDir>/shelf/<id>.json).
   *   Không có thì chỉ giữ trong bộ nhớ.
   * opts.playersDir: thư mục lưu hồ sơ Đấu Trường (<id>.json). Không có thì chỉ giữ trong bộ nhớ.
   * opts.villageProfileFn(userId): tóm tắt Làng chính { hasProgress, masteryRank, rebirths } (cho thành tựu Làng).
   */
  constructor(opts = {}) {
    this.brainsDir = opts.brainsDir || null;
    this.botsDir = opts.botsDir || null;
    this.playersDir = opts.playersDir || null;
    this.villageProfileFn = opts.villageProfileFn || null;
    this.profiles = new Map(); // id người chơi (chuỗi) → hồ sơ
    this.shelves = new Map(); // id người chơi → [bản lưu JSON của bot đã cất]
    this.brains = {}; // style → { brain, inUse, meta }
    for (const [style, brain] of Object.entries(opts.brains || {})) this.brains[style] = { brain, inUse: true, meta: null };
    if (this.brainsDir) this.loadBrains();
    this.bots = new Map(); // id người chơi (chuỗi) → { rec, brain, busy, job }
    this.jobs = new Set(); // { job, done(result) }
    if (this.botsDir) this.loadBots();
    // Link thách đấu: mã → id chủ bot; nhật ký kết quả theo chủ bot.
    this.challengesFile = opts.challengesFile || (this.botsDir ? join(this.botsDir, 'challenges', 'challenges.json') : null);
    this.challengeCodes = new Map(); // mã → id chủ (chuỗi)
    this.challengeLogs = new Map(); // id chủ → { code, seenAt, items: [kết quả mới nhất trước] }
    this.loadChallenges();
    this.matches = new Set();
    this.sockets = new Map(); // socket → { user, match, side, rate }
    this.waiting = new Map(); // map id → { socket, user, style }
    this.byCode = new Map(); // mã phòng → { socket, user, style, map }
    this.timers = [];
    this.nextId = 1;
  }

  loadBrains() {
    for (const style of STYLE_IDS) {
      const file = join(this.brainsDir, `${style}.json`);
      if (!existsSync(file)) continue;
      try {
        const raw = JSON.parse(readFileSync(file, 'utf8'));
        const brain = loadArenaBrain(raw, style);
        if (!brain) { console.warn(`[arena] Não ${style} không khớp phiên bản, bỏ qua.`); continue; }
        const inUse = arenaBrainGoodEnough(raw.eval);
        this.brains[style] = { brain, inUse, meta: { trainedMatches: raw.trainedMatches || 0, savedAt: raw.savedAt || null, score: raw.eval?.brain?.score ?? null, rulesScore: raw.eval?.rules?.score ?? null } };
        console.log(`[arena] Não ${STYLES[style].name}: ${raw.trainedMatches || '?'} trận luyện. ${inUse ? 'Dùng cho máy.' : 'Chưa bằng luật đơn giản, máy tạm dùng luật đơn giản.'}`);
      } catch (err) {
        console.warn(`[arena] Không đọc được ${file}: ${err.message}`);
      }
    }
  }

  /** Não dùng được cho lối đánh này (null = luật đơn giản). */
  brainFor(style) {
    const b = this.brains[style];
    return b?.inUse ? b.brain : null;
  }

  getInfo() {
    const brains = Object.fromEntries(STYLE_IDS.map(id => [id, this.brains[id] ? { inUse: this.brains[id].inUse, ...(this.brains[id].meta || {}) } : null]));
    return {
      ...arenaInfo(), brains, live: this.matches.size, actionLabels: ACTION_LABELS,
      rallySpeed: RALLY_SPEED,
      myBot: {
        lessonLimit: LESSON_LIMIT, drillMatches: DRILL_MATCHES, drillBatchMax: DRILL_BATCH_MAX, minLessonSeconds: MIN_LESSON_SECONDS,
        shelfMax: SHELF_MAX,
        modes: Object.values(LESSON_MODES), focuses: Object.values(FOCUSES).map(({ weights, ...f }) => f),
        count: this.bots.size,
      },
      ranks: ARENA_RANKS.map(({ id, name, icon, at, unlocks, blurb }) => ({ id, name, icon, at, unlocks, blurb })),
      weaponLocks: Object.fromEntries(Object.entries(WEAPON_LOCKS).map(([w, l]) => [w, l.hint])),
    };
  }

  // ---------- hồ sơ người chơi: bậc, thành tựu, nhiệm vụ ----------

  profileOf(user) {
    const id = String(user.id);
    let p = this.profiles.get(id);
    if (p) return p;
    if (this.playersDir) {
      const file = join(this.playersDir, `${fileKey(id)}.json`);
      try { if (existsSync(file)) p = loadProfile(JSON.parse(readFileSync(file, 'utf8'))); } catch (err) { console.warn(`[arena] Không đọc được hồ sơ ${file}: ${err.message}`); }
    }
    p ||= newProfile(id, user.name);
    if (user.name) p.name = String(user.name).slice(0, 24);
    this.profiles.set(id, p);
    return p;
  }

  saveProfile(p) {
    if (!this.playersDir) return;
    try {
      mkdirSync(this.playersDir, { recursive: true });
      writeFileSync(join(this.playersDir, `${fileKey(p.userId)}.json`), JSON.stringify(p));
    } catch (err) {
      console.warn(`[arena] Không lưu được hồ sơ #${p.userId}: ${err.message}`);
    }
  }

  /** Xem lại Làng chính (thành tựu Làng) rồi lưu nếu có gì mới. */
  refreshVillage(user, p = this.profileOf(user)) {
    if (!this.villageProfileFn || user.isAdmin) return null;
    let v = null;
    try { v = this.villageProfileFn(user.id); } catch (err) { console.warn(`[arena] Không đọc được Làng của #${user.id}: ${err.message}`); }
    const r = syncVillage(p, v);
    if (r.achievements.length) this.saveProfile(p);
    return r;
  }

  /** Bậc và chiêu đã mở của người chơi (tài khoản quản trị: mở hết). */
  rankInfo(user) {
    if (!user || user.isAdmin) return { rank: ARENA_RANKS.length - 1, unlocks: unlocksForRank(ARENA_RANKS.length - 1), profile: null };
    if (user.isGuest) return { rank: null, unlocks: null, profile: null }; // khách: dùng chiêu như bot đối diện (createMatch)
    const p = this.profileOf(user);
    const rank = rankOf(p.xp);
    return { rank, unlocks: unlocksForRank(rank), profile: p };
  }

  /** Hồ sơ của mình (GET /api/arena/me). */
  myProfile(user) {
    if (user.isAdmin) return { profile: null };
    const p = this.profileOf(user);
    this.refreshVillage(user, p);
    return { profile: profileSummary(p) };
  }

  /** Cộng tiến độ cho người chơi (có lưu). */
  grant(user, add, opts) {
    if (!user || user.isAdmin || user.isGuest) return null;
    const p = this.profileOf(user);
    const r = addProgress(p, add, opts);
    this.saveProfile(p);
    if (r.rankUp) console.log(`[arena] ${user.name} lên bậc ${ARENA_RANKS[r.rank].name}.`);
    return r;
  }

  /** Binh khí phụ được dùng (đã mở khoá) cho người chơi `user` với lối `style`. */
  secondFor(user, style, w) {
    if (!user || user.isAdmin) return secondWeaponFor(style, w);
    if (user.isGuest) return secondWeaponFor(style); // khách: binh khí phụ mặc định của lối
    return allowedSecond(this.profileOf(user), style, w);
  }

  // ---------- bot riêng ----------

  loadBots() {
    if (!existsSync(this.botsDir)) return;
    for (const name of readdirSync(this.botsDir)) {
      if (!name.endsWith('.json')) continue;
      try {
        const got = loadBotRecord(JSON.parse(readFileSync(join(this.botsDir, name), 'utf8')));
        if (!got) { console.warn(`[arena] Bot ${name} hỏng, bỏ qua.`); continue; }
        const entry = { rec: got.rec, brain: got.brain, busy: null, job: null };
        this.bots.set(got.rec.ownerId, entry);
        if (got.upgraded) this.rebuildBrain(entry, `nâng cấp não cho bot "${got.rec.name}" (trả lại đủ lượt học)`);
        else this.repairIfPassive(entry);
      } catch (err) {
        console.warn(`[arena] Không đọc được bot ${name}: ${err.message}`);
      }
    }
    if (this.bots.size) console.log(`[arena] Đã nạp ${this.bots.size} bot riêng của người chơi.`);
    const shelfDir = join(this.botsDir, 'shelf');
    if (!existsSync(shelfDir)) return;
    for (const name of readdirSync(shelfDir)) {
      if (!name.endsWith('.json')) continue;
      try {
        const list = JSON.parse(readFileSync(join(shelfDir, name), 'utf8'));
        if (Array.isArray(list) && list.length && list[0]?.ownerId !== undefined) this.shelves.set(String(list[0].ownerId), list.slice(0, SHELF_MAX));
      } catch (err) {
        console.warn(`[arena] Không đọc được tủ bot ${name}: ${err.message}`);
      }
    }
  }

  saveShelf(ownerId) {
    if (!this.botsDir) return;
    const dir = join(this.botsDir, 'shelf');
    const file = join(dir, `${fileKey(ownerId)}.json`);
    const list = this.shelves.get(String(ownerId)) || [];
    try {
      mkdirSync(dir, { recursive: true });
      if (list.length) writeFileSync(file, JSON.stringify(list));
      else if (existsSync(file)) unlinkSync(file);
    } catch (err) {
      console.warn(`[arena] Không lưu được tủ bot của #${ownerId}: ${err.message}`);
    }
  }

  deleteBotFile(ownerId) {
    if (!this.botsDir) return;
    const file = join(this.botsDir, `${fileKey(ownerId)}.json`);
    try { if (existsSync(file)) unlinkSync(file); } catch (err) { console.warn(`[arena] Không xoá được ${file}: ${err.message}`); }
  }

  /** Tóm tắt bot trong tủ (không có não). */
  shelfOf(userId) {
    return (this.shelves.get(String(userId)) || []).map((d, index) => ({
      index, name: d.name, style: d.style, weapon2: d.weapon2 || null, lessonsUsed: d.lessonsUsed || 0, lessonLimit: d.lessonLimit || LESSON_LIMIT,
      record: { wins: 0, losses: 0, draws: 0, ...(d.record || {}) }, profile: d.profile || null, createdAt: d.createdAt || null, shelvedAt: d.shelvedAt || null,
    }));
  }

  /** Binh khí phụ thật sự của bot (chủ chưa mở khoá binh khí đã chọn thì dùng binh khí khác đã mở). */
  botSecond(e) {
    return this.secondFor({ id: e.rec.ownerId, name: e.rec.ownerName }, e.rec.style, e.rec.weapon2);
  }

  /** Chiêu đã mở của bot: theo bậc của chủ. */
  botUnlocks(e) {
    return this.rankInfo({ id: e.rec.ownerId, name: e.rec.ownerName }).unlocks;
  }

  summaryOf(e) {
    return { ...botSummary(e.rec, { busy: this.busyInfo(e) }), weapon2Used: this.botSecond(e), unlocks: this.botUnlocks(e) };
  }

  saveBot(entry) {
    if (!this.botsDir || !entry.brain) return;
    try {
      mkdirSync(this.botsDir, { recursive: true });
      writeFileSync(join(this.botsDir, `${fileKey(entry.rec.ownerId)}.json`), JSON.stringify(saveBotRecord(entry.rec, entry.brain)));
    } catch (err) {
      console.warn(`[arena] Không lưu được bot của #${entry.rec.ownerId}: ${err.message}`);
    }
  }

  botOf(userId) {
    return this.bots.get(String(userId)) || null;
  }

  /**
   * Bot của mình (GET /api/arena/bot): { bot, shelf, shelfMax }.
   *   bot.weapon2: binh khí phụ đã chọn (null = mặc định), bot.weapon2Used: binh khí phụ thật sự dùng (đã mở khoá),
   *   bot.unlocks: chiêu bot được dùng (theo bậc của chủ). shelf: các bot đã cất [{ index, name, style, weapon2, ... }].
   */
  myBotInfo(user) {
    const e = this.botOf(user.id);
    return { bot: e ? this.summaryOf(e) : null, shelf: this.shelfOf(user.id), shelfMax: SHELF_MAX };
  }

  busyInfo(e) {
    if (!e.busy) return null;
    return { ...e.busy, ...(e.job ? { done: e.job.progress.done, total: e.job.progress.total } : {}) };
  }

  /** Danh sách bot của mọi người (để chọn đối thủ). */
  listBots() {
    return [...this.bots.values()]
      .filter(e => e.brain)
      .map(e => {
        const s = botSummary(e.rec);
        return { ownerId: s.ownerId, ownerName: s.ownerName, name: s.name, style: s.style, weapon2: this.botSecond(e), lessonsUsed: s.lessonsUsed, record: s.record, profile: s.profile, focusCount: s.focusCount };
      })
      .sort((a, b) => b.lessonsUsed - a.lessonsUsed || b.record.wins - a.record.wins);
  }

  /** Tạo bot (POST /api/arena/bot/create { style, name, weapon2? }). Não ban đầu làm dần ở nền. */
  createBot(user, { style, name, weapon2 } = {}) {
    if (user.isAdmin) return { ok: false, error: 'Tài khoản quản trị không có bot.' };
    if (this.botOf(user.id)) return { ok: false, error: 'Bạn đã có bot. Cất bot này vào tủ (hoặc làm lại) rồi mới tạo bot mới.' };
    const st = pickStyle(style);
    const w2 = WEAPONS[weapon2] && weapon2 !== st ? weapon2 : null;
    if (w2 && !weaponUnlocked(this.profileOf(user), w2)) return { ok: false, error: `${WEAPONS[w2].name} chưa mở khoá. ${WEAPON_LOCKS[w2]?.hint || ''}`.trim() };
    const rec = newBotRecord({ ownerId: user.id, ownerName: user.name, style: st, name, weapon2: w2 });
    const entry = { rec, brain: null, busy: { mode: 'create' }, job: null };
    this.bots.set(rec.ownerId, entry);
    this.rebuildBrain(entry, `${user.name} có bot mới "${rec.name}" (${STYLES[rec.style].name})`);
    return { ok: true, bot: this.summaryOf(entry) };
  }

  /** Chọn binh khí phụ cho bot (POST /api/arena/bot/weapon { weapon2 }; null = mặc định của lối). */
  setBotWeapon(user, weapon2) {
    const e = this.botOf(user.id);
    if (!e) return { ok: false, error: 'Bạn chưa có bot.' };
    if (weapon2 !== null && weapon2 !== undefined && weapon2 !== '') {
      if (!WEAPONS[weapon2] || weapon2 === e.rec.style) return { ok: false, error: 'Binh khí phụ không hợp lệ (phải khác binh khí chính).' };
      if (!weaponUnlocked(this.profileOf(user), weapon2)) return { ok: false, error: `${WEAPONS[weapon2].name} chưa mở khoá. ${WEAPON_LOCKS[weapon2]?.hint || ''}`.trim() };
      e.rec.weapon2 = weapon2;
    } else {
      e.rec.weapon2 = null;
    }
    e.rec.updatedAt = new Date().toISOString();
    this.saveBot(e);
    return { ok: true, bot: this.summaryOf(e) };
  }

  /** Cất bot đang dùng vào tủ (POST /api/arena/bot/shelve) để tạo bot mới. Tủ đầy thì báo lỗi. */
  shelveBot(user) {
    const e = this.botOf(user.id);
    if (!e) return { ok: false, error: 'Bạn chưa có bot.' };
    if (e.busy || !e.brain) return { ok: false, error: 'Bot đang bận (đang tạo hoặc đang tập), chờ xong đã.' };
    const list = this.shelves.get(e.rec.ownerId) || [];
    if (list.length >= SHELF_MAX) return { ok: false, error: `Tủ bot đã đầy (${SHELF_MAX}). Bỏ bớt một bot trong tủ trước.` };
    list.push({ ...saveBotRecord(e.rec, e.brain), shelvedAt: new Date().toISOString() });
    this.shelves.set(e.rec.ownerId, list);
    this.saveShelf(e.rec.ownerId);
    this.bots.delete(e.rec.ownerId);
    this.deleteBotFile(e.rec.ownerId);
    return { ok: true, bot: null, shelf: this.shelfOf(user.id) };
  }

  /** Lấy bot số `index` trong tủ ra dùng (POST /api/arena/bot/restore { index }). Đang có bot thì bot đó vào tủ thế chỗ. */
  restoreBot(user, index) {
    const id = String(user.id);
    const list = this.shelves.get(id) || [];
    const i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= list.length) return { ok: false, error: 'Không có bot này trong tủ.' };
    const cur = this.botOf(id);
    if (cur && (cur.busy || !cur.brain)) return { ok: false, error: 'Bot đang dùng đang bận, chờ xong đã.' };
    const got = loadBotRecord(list[i]);
    if (!got) return { ok: false, error: 'Bot này bị hỏng, không lấy ra được.' };
    list.splice(i, 1);
    if (cur) list.push({ ...saveBotRecord(cur.rec, cur.brain), shelvedAt: new Date().toISOString() });
    delete got.rec.shelvedAt;
    this.shelves.set(id, list);
    const entry = { rec: got.rec, brain: got.brain, busy: null, job: null };
    this.bots.set(id, entry);
    if (got.upgraded) this.rebuildBrain(entry, `nâng cấp não cho bot "${got.rec.name}" lấy từ tủ`);
    else if (!this.repairIfPassive(entry)) this.saveBot(entry);
    this.saveShelf(id);
    return { ok: true, bot: this.summaryOf(entry), shelf: this.shelfOf(id) };
  }

  /** Bỏ hẳn bot số `index` trong tủ (POST /api/arena/bot/discard { index }). */
  discardShelf(user, index) {
    const id = String(user.id);
    const list = this.shelves.get(id) || [];
    const i = Number(index);
    if (!Number.isInteger(i) || i < 0 || i >= list.length) return { ok: false, error: 'Không có bot này trong tủ.' };
    list.splice(i, 1);
    this.shelves.set(id, list);
    this.saveShelf(id);
    return { ok: true, shelf: this.shelfOf(id) };
  }

  // ---------- link thách đấu ----------

  loadChallenges() {
    if (!this.challengesFile || !existsSync(this.challengesFile)) return;
    try {
      const data = JSON.parse(readFileSync(this.challengesFile, 'utf8'));
      for (const [owner, log] of Object.entries(data?.owners || {})) {
        if (!log || !CHALLENGE_CODE_RE.test(log.code)) continue;
        const items = Array.isArray(log.items) ? log.items.slice(0, CHALLENGE_LOG_MAX) : [];
        this.challengeLogs.set(String(owner), { code: log.code, seenAt: Number(log.seenAt) || 0, items, totals: { plays: 0, botWins: 0, botLosses: 0, draws: 0, ...(log.totals || {}) } });
        this.challengeCodes.set(log.code, String(owner));
      }
    } catch (err) {
      console.warn(`[arena] Không đọc được ${this.challengesFile}: ${err.message}`);
    }
  }

  saveChallenges() {
    if (!this.challengesFile) return;
    try {
      mkdirSync(dirname(this.challengesFile), { recursive: true });
      const tmp = `${this.challengesFile}.tmp`;
      writeFileSync(tmp, JSON.stringify({ owners: Object.fromEntries(this.challengeLogs) }));
      renameSync(tmp, this.challengesFile);
    } catch (err) {
      console.warn(`[arena] Không lưu được link thách đấu: ${err.message}`);
    }
  }

  newChallengeCode() {
    for (;;) {
      const bytes = randomBytes(8);
      let code = '';
      for (const b of bytes) code += CODE_CHARS[b % CODE_CHARS.length];
      if (!this.challengeCodes.has(code)) return code;
    }
  }

  /** Nhật ký thách đấu của chủ; `create`: chưa có thì tạo mã mới. */
  challengeLogOf(ownerId, create = false) {
    const id = String(ownerId);
    let log = this.challengeLogs.get(id);
    if (!log && create) {
      log = { code: this.newChallengeCode(), seenAt: Date.now(), items: [], totals: { plays: 0, botWins: 0, botLosses: 0, draws: 0 } };
      this.challengeLogs.set(id, log);
      this.challengeCodes.set(log.code, id);
      this.saveChallenges();
    }
    return log || null;
  }

  /** Bot mà người mở link sẽ gặp (công khai). */
  challengeBotPublic(e) {
    const s = botSummary(e.rec);
    return { ownerName: s.ownerName, name: s.name, style: s.style, weapon2: this.botSecond(e), lessonsUsed: s.lessonsUsed, record: s.record, profile: s.profile, ready: Boolean(e.brain) };
  }

  /**
   * Link thách đấu của mình (GET /api/arena/challenge). Chưa có bot thì { code: null }.
   * results: [{ at, foeName, guest, foeStyle, botWon, draw, reason, seconds, botRelics, foeRelics, botName }] mới nhất trước;
   * unseen: số kết quả chưa xem; totals: { plays, botWins, botLosses, draws }.
   */
  myChallenge(user) {
    if (user.isAdmin || user.isGuest) return { code: null, error: 'Tài khoản này không có bot.' };
    const e = this.botOf(user.id);
    const log = this.challengeLogOf(user.id, Boolean(e));
    if (!log) return { code: null, bot: null, results: [], unseen: 0, totals: { plays: 0, botWins: 0, botLosses: 0, draws: 0 } };
    return {
      code: log.code, url: `/arena.html?thach=${log.code}`,
      bot: e ? this.challengeBotPublic(e) : null,
      results: log.items, unseen: log.items.filter(r => r.at > log.seenAt).length, totals: log.totals,
    };
  }

  /** Đã xem kết quả thách đấu (POST /api/arena/challenge/seen). */
  seenChallenge(user) {
    const log = this.challengeLogOf(user.id);
    if (log) { log.seenAt = Date.now(); this.saveChallenges(); }
    return { ok: true, unseen: 0 };
  }

  /** Đổi mã link (POST /api/arena/challenge/new): link cũ hết dùng, nhật ký giữ nguyên. */
  renewChallenge(user) {
    if (!this.botOf(user.id)) return { ok: false, error: 'Bạn chưa có bot.' };
    const log = this.challengeLogOf(user.id, true);
    this.challengeCodes.delete(log.code);
    log.code = this.newChallengeCode();
    this.challengeCodes.set(log.code, String(user.id));
    this.saveChallenges();
    return { ok: true, ...this.myChallenge(user) };
  }

  /** Thông tin link (GET /api/arena/challenge/<mã>), không cần đăng nhập. */
  challengeInfo(code) {
    const owner = typeof code === 'string' ? this.challengeCodes.get(code.toUpperCase()) : null;
    if (!owner) return { ok: false, error: 'Link thách đấu không còn dùng được.' };
    const e = this.botOf(owner);
    if (!e) return { ok: false, error: 'Chủ link hiện chưa có bot.' };
    return { ok: true, code: code.toUpperCase(), bot: this.challengeBotPublic(e) };
  }

  /** Ghi kết quả trận thách đấu cho chủ bot và báo ngay nếu chủ đang mở Đấu Trường. */
  recordChallenge(match) {
    const c = match.challenge;
    const s = match.state;
    const botSide = match.sides.findIndex(x => x.bot);
    const foeSide = 1 - botSide;
    const foe = match.sides[foeSide];
    const log = this.challengeLogOf(c.ownerId);
    if (!log || botSide < 0) return;
    const result = {
      at: Date.now(), foeName: foe.user?.name || 'Khách', guest: Boolean(foe.user?.isGuest), foeStyle: s.fighters[foeSide].style,
      botName: s.fighters[botSide].name, botWon: s.winner === botSide, draw: s.winner === 'draw', reason: s.reason,
      seconds: Math.round(s.time), botRelics: s.fighters[botSide].relics, foeRelics: s.fighters[foeSide].relics,
    };
    log.items.unshift(result);
    log.items.length = Math.min(log.items.length, CHALLENGE_LOG_MAX);
    log.totals.plays += 1;
    if (result.draw) log.totals.draws += 1;
    else if (result.botWon) log.totals.botWins += 1;
    else log.totals.botLosses += 1;
    this.saveChallenges();
    for (const [sock, p] of this.sockets) {
      if (String(p.user?.id) === c.ownerId) this.send(sock, { t: 'challengeResult', result, unseen: log.items.filter(r => r.at > log.seenAt).length });
    }
  }

  /** Làm não ban đầu cho bot (bot mới, hoặc bot cũ cần nâng cấp não) ở nền. */
  /**
   * Bot đã trôi về "chỉ lùi / đứng" (lỗi tự luyện cũ, xem isPassiveProfile): sửa não ở nền bằng trận mẫu của lối đánh và
   * trả lại lượt học của các buổi tự luyện hỏng. Mỗi bot sửa một lần (rec.repairedAt). Trả về true nếu bắt đầu sửa.
   */
  repairIfPassive(entry) {
    const { rec } = entry;
    if (!entry.brain || entry.busy || rec.repairedAt || !isPassiveProfile(rec.profile)) return false;
    const brain = entry.brain;
    entry.busy = { mode: 'repair' };
    entry.job = createRepairJob(brain, rec.style, { weapon2: this.botSecond(entry), unlocks: this.botUnlocks(entry), seed: (Math.random() * 1e6) | 0 });
    this.addJob(entry.job, () => {
      entry.job = null;
      entry.busy = null;
      const refunded = refundBrokenDrills(rec);
      rec.repairedAt = new Date().toISOString();
      rec.profile = profileBot(brain, rec.style);
      rec.updatedAt = rec.repairedAt;
      this.saveBot(entry);
      console.log(`[arena] Đã sửa bot "${rec.name}" (chỉ lùi), trả lại ${refunded} buổi tập.`);
    });
    return true;
  }

  rebuildBrain(entry, logMsg) {
    const { rec } = entry;
    entry.busy = { mode: 'create' };
    entry.job = createBootstrapJob(rec.style, this.brainFor(rec.style), { seed: (Math.random() * 1e6) | 0 });
    this.addJob(entry.job, brain => {
      entry.brain = brain;
      entry.job = null;
      entry.busy = null;
      rec.profile = profileBot(brain, rec.style);
      this.saveBot(entry);
      console.log(`[arena] ${logMsg}.`);
    });
  }

  renameBot(user, name) {
    const e = this.botOf(user.id);
    if (!e) return { ok: false, error: 'Bạn chưa có bot.' };
    e.rec.name = cleanBotName(name, e.rec.name);
    e.rec.updatedAt = new Date().toISOString();
    this.saveBot(e);
    return { ok: true, bot: this.summaryOf(e) };
  }

  /** Xoá bot để làm lại từ đầu (lấy lại đủ lượt học). */
  resetBot(user) {
    const e = this.botOf(user.id);
    if (!e) return { ok: true };
    if (e.busy) return { ok: false, error: 'Bot đang tập, chờ xong đã.' };
    this.bots.delete(e.rec.ownerId);
    this.deleteBotFile(e.rec.ownerId);
    return { ok: true };
  }

  /** Kiểm tra bot sẵn sàng cho một buổi tập. Trả về { entry } hoặc { error }. */
  lessonReady(user) {
    const e = this.botOf(user.id);
    if (!e) return { error: 'Bạn chưa có bot. Tạo bot trước đã.' };
    if (e.busy || !e.brain) return { error: 'Bot đang bận (đang tạo hoặc đang tập).' };
    if (lessonsLeft(e.rec) <= 0) return { error: `Bot đã học hết ${e.rec.lessonLimit} buổi. Cất bot vào tủ rồi tạo bot mới để dạy tiếp.` };
    return { entry: e };
  }

  /**
   * Tự luyện (POST /api/arena/bot/drill { foeStyle, map, focus, count }): bot tự đánh count × DRILL_MATCHES trận ở nền,
   * tốn `count` buổi (1 … DRILL_BATCH_MAX, không quá số buổi còn lại).
   */
  startDrill(user, { foeStyle, map, focus, count = 1 } = {}) {
    const r = this.lessonReady(user);
    if (r.error) return { ok: false, error: r.error };
    const e = r.entry;
    const n = Math.max(1, Math.min(DRILL_BATCH_MAX, lessonsLeft(e.rec), Math.floor(Number(count)) || 1));
    const fc = pickFocus(focus);
    const fs = STYLES[foeStyle] ? foeStyle : null;
    const brain = lessonBrain(e.brain);
    e.busy = { mode: 'drill', focus: fc, foeStyle: fs, count: n };
    e.job = createDrillJob(brain, e.rec.style, {
      foeStyle: fs, map: ARENA_MAPS[map] ? map : null, focus: fc, seed: (Math.random() * 1e6) | 0,
      matches: DRILL_MATCHES * n, weapon2: this.botSecond(e), unlocks: this.botUnlocks(e),
    });
    this.addJob(e.job, result => {
      e.brain = brain;
      e.job = null;
      e.busy = null;
      recordLesson(e.rec, { mode: 'drill', focus: fc, foeStyle: fs, result, count: n });
      e.rec.profile = profileBot(brain, e.rec.style);
      this.saveBot(e);
      this.grant({ id: e.rec.ownerId, name: e.rec.ownerName }, { lessons: n, drills: 1 });
    });
    return { ok: true, count: n, bot: this.summaryOf(e) };
  }

  addJob(job, done) {
    this.jobs.add({ job, done });
  }

  /** Chạy các việc nặng một chút mỗi lần (gọi từ bộ hẹn giờ; test gọi tay). */
  runJobs(budgetMs = JOB_BUDGET_MS) {
    if (!this.jobs.size) return;
    const each = Math.max(2, budgetMs / this.jobs.size);
    for (const j of this.jobs) {
      let finished = false;
      try {
        finished = j.job.step(each);
      } catch (err) {
        console.warn(`[arena] Lỗi khi chạy việc nền: ${err.message}`);
        this.jobs.delete(j);
        j.done(null, err);
        continue;
      }
      if (finished) {
        this.jobs.delete(j);
        j.done(j.job.result);
      }
    }
  }

  /** Chạy hết các việc nền ngay (test). */
  flushJobs() {
    while (this.jobs.size) this.runJobs(1e9);
  }

  // ---------- vòng chạy ----------

  start() {
    this.timers.push(
      setInterval(() => this.tick(), TICK_MS),
      setInterval(() => this.broadcastAll(), STATE_MS),
      setInterval(() => this.runJobs([...this.matches].some(m => !m.state.finished) ? JOB_BUDGET_MS : JOB_BUDGET_IDLE_MS), JOB_MS),
    );
  }

  stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
  }

  get playerCount() {
    return this.sockets.size;
  }

  send(socket, msg) {
    if (socket && socket.readyState === socket.OPEN) socket.send(JSON.stringify(msg));
  }

  genCode() {
    for (let i = 0; i < 20; i++) {
      let code = '';
      for (let k = 0; k < 6; k++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      if (!this.byCode.has(code)) return code;
    }
    return `A${Date.now().toString(36).slice(-5).toUpperCase()}`;
  }

  join(socket, user, hello = {}) {
    let style = pickStyle(hello.style);
    const weapon2 = typeof hello.weapon2 === 'string' ? hello.weapon2 : null;
    const map = pickMap(hello.map);
    this.sockets.set(socket, { user, match: null, side: null, rate: { windowStart: Date.now(), count: 0 } });

    if (typeof hello.challenge === 'string' && hello.challenge) {
      const info = this.challengeInfo(hello.challenge);
      if (!info.ok) return this.send(socket, { t: 'error', message: info.error });
      const ownerId = this.challengeCodes.get(info.code);
      const e = this.botOf(ownerId);
      if (!e.brain) return this.send(socket, { t: 'error', message: 'Bot đang được tạo, thử lại sau ít phút.' });
      const own = ownerId === String(user.id);
      const match = this.createMatch([{ socket, user, style, weapon2 }, { bot: true, style: e.rec.style, brain: e.brain, name: e.rec.name, ownerId: own ? null : ownerId, entry: e }], map);
      if (!own) match.challenge = { ownerId, code: info.code };
      return match;
    }
    if (user.isGuest) return this.send(socket, { t: 'error', message: 'Khách chỉ đánh được trận thách đấu qua link. Đăng ký để chơi đủ Đấu Trường.' });

    if (hello.lesson === 'copy' || hello.lesson === 'spar') {
      const r = this.lessonReady(user);
      if (r.error) return this.send(socket, { t: 'error', message: r.error });
      const e = r.entry;
      const focus = pickFocus(hello.focus);
      const brain = lessonBrain(e.brain);
      e.busy = { mode: hello.lesson, focus };
      if (hello.lesson === 'copy') {
        // Mình đánh bằng lối của bot; đối thủ là máy (não chung) lối botStyle.
        // Cầm đúng binh khí phụ của bot để bot học được cả lúc đổi binh khí.
        const foeStyle = STYLES[hello.botStyle] ? hello.botStyle : randomStyle();
        return this.createMatch([{ socket, user, style: e.rec.style, weapon2: this.botSecond(e) }, { bot: true, style: foeStyle }], map, null,
          { mode: 'copy', focus, foeStyle, ownerId: e.rec.ownerId, brain });
      }
      const bot = { bot: true, style: e.rec.style, brain, learn: true, rewardWeights: rewardWeightsOf(focus), name: e.rec.name, entry: e };
      return this.createMatch([{ socket, user, style, weapon2 }, bot], map, null, { mode: 'spar', focus, foeStyle: style, ownerId: e.rec.ownerId, brain });
    }

    const me = { socket, user, style, weapon2 };
    if (hello.vsBot) {
      if (hello.botOwner !== undefined && hello.botOwner !== null) {
        const e = this.botOf(hello.botOwner);
        if (!e || !e.brain) return this.send(socket, { t: 'error', message: 'Không tìm thấy bot này (hoặc bot đang được tạo).' });
        const own = e.rec.ownerId === String(user.id);
        return this.createMatch([me, { bot: true, style: e.rec.style, brain: e.brain, name: e.rec.name, ownerId: own ? null : e.rec.ownerId, entry: e }], map);
      }
      const botStyle = STYLES[hello.botStyle] ? hello.botStyle : randomStyle();
      return this.createMatch([me, { bot: true, style: botStyle }], map);
    }
    const code = typeof hello.code === 'string' && CODE_RE.test(hello.code) ? hello.code.toUpperCase() : null;
    if (code) {
      const other = this.byCode.get(code);
      if (other && other.socket !== socket && other.socket.readyState === other.socket.OPEN) {
        this.byCode.delete(code);
        return this.createMatch([other, me], other.map, code);
      }
      this.byCode.set(code, { ...me, map });
      return this.send(socket, { t: 'waiting', code });
    }
    const w = this.waiting.get(map);
    if (w && w.socket !== socket && w.socket.readyState === w.socket.OPEN && String(w.user.id) !== String(user.id)) {
      this.waiting.delete(map);
      return this.createMatch([w, me], map);
    }
    this.waiting.set(map, me);
    this.send(socket, { t: 'waiting' });
  }

  /**
   * sides[i]: người { socket, user, style, weapon2? } hoặc máy { bot: true, style, brain?, learn?, rewardWeights?, name?, ownerId?, entry? }
   * (brain: bot riêng của người chơi; không có thì dùng não chung của lối đánh; ownerId: ghi thắng thua cho bot đó;
   * entry: bot riêng, để lấy binh khí phụ và chiêu đã mở theo bậc của chủ bot).
   * Chiêu đã mở / binh khí phụ: người theo bậc của mình; bot riêng theo bậc của chủ; máy chung theo bậc của người đối diện.
   * lesson: buổi tập { mode, focus, foeStyle, ownerId, brain } (người chơi là phía có socket).
   */
  createMatch(sides, map, code = null, lesson = null) {
    if (Math.random() < 0.5) sides.reverse();
    if (lesson) {
      lesson.side = sides.findIndex(s => s.socket);
      if (lesson.mode === 'copy') lesson.recorder = createTeachRecorder(lesson.side);
    }
    const setup = sides.map(s => {
      if (!s.bot) {
        const r = this.rankInfo(s.user);
        return { rank: r.rank, unlocks: r.unlocks, weapon2: this.secondFor(s.user, s.style, s.weapon2) };
      }
      if (s.entry) return { rank: null, unlocks: this.botUnlocks(s.entry), weapon2: this.botSecond(s.entry) };
      return null;
    });
    setup.forEach((x, k) => {
      const other = setup[1 - k];
      if (!x) setup[k] = { rank: null, unlocks: other?.unlocks || undefined, weapon2: null };
      else if (!x.unlocks) x.unlocks = other?.unlocks || undefined; // khách: chiêu như đối thủ cho công bằng
    });
    const state = createArena({
      map,
      seed: (Math.random() * 2 ** 32) >>> 0,
      players: sides.map((s, k) => ({
        name: s.bot ? s.name || `Máy (${STYLES[s.style].name})` : s.user.name, style: s.style, bot: Boolean(s.bot), ...setup[k],
      })),
    });
    const match = { id: this.nextId++, code: code || this.genCode(), state, sides, ctls: [null, null], finishedAt: 0, sentEventId: 0, lastTick: performance.now(), lesson };
    sides.forEach((s, side) => { if (s.bot) this.setAuto(match, side, true); });
    this.matches.add(match);
    const info = arenaInfo();
    sides.forEach((s, side) => {
      if (!s.socket) return;
      const p = this.sockets.get(s.socket);
      if (p) { p.match = match; p.side = side; }
      this.send(s.socket, { t: 'start', you: { side }, code: match.code, info, state: arenaPublicState(state), lesson: this.lessonPublic(match) });
    });
    console.log(`[arena] Trận #${match.id} (${map}): ${state.fighters[0].name} [${state.fighters[0].style}] vs ${state.fighters[1].name} [${state.fighters[1].style}]`);
    return match;
  }

  lessonPublic(match) {
    const l = match.lesson;
    if (!l) return null;
    const e = this.botOf(l.ownerId);
    return { mode: l.mode, focus: l.focus, foeStyle: l.foeStyle, botName: e?.rec.name || null, lessonsLeft: e ? lessonsLeft(e.rec) : 0, minSeconds: MIN_LESSON_SECONDS };
  }

  /** Bật / tắt não đánh thay cho một phía. */
  setAuto(match, side, enabled) {
    const f = match.state.fighters[side];
    const s = match.sides[side];
    f.auto = Boolean(enabled);
    if (!enabled) {
      match.ctls[side] = null;
      applyArenaInput(match.state, side, { mx: 0, mz: 0, block: false });
      return;
    }
    let brain, learn = false, rewardWeights;
    if (s.bot) {
      brain = s.brain || this.brainFor(f.style);
      learn = Boolean(s.learn && s.brain);
      rewardWeights = s.rewardWeights;
    } else {
      // Người chơi bật đánh thay: dùng bot riêng của mình nếu cùng lối đánh.
      const mine = s.user && this.botOf(s.user.id);
      brain = mine && mine.brain && !mine.busy && mine.rec.style === f.style ? mine.brain : this.brainFor(f.style);
    }
    const brains = [null, null];
    brains[side] = brain;
    const learnArr = [false, false];
    learnArr[side] = learn;
    match.ctls[side] = createArenaController(brains, { sides: [side], learn: learnArr, rewardWeights, epsilon: brain ? (learn ? 0.06 : 0.03) : 0 });
  }

  leave(socket) {
    const p = this.sockets.get(socket);
    this.sockets.delete(socket);
    for (const [map, w] of this.waiting) if (w.socket === socket) this.waiting.delete(map);
    for (const [code, w] of this.byCode) if (w.socket === socket) this.byCode.delete(code);
    const match = p?.match;
    if (!match) return;
    match.sides[p.side].socket = null;
    if (!match.state.finished) {
      forfeit(match.state, p.side);
      this.onFinished(match);
    }
    const other = match.sides[1 - p.side];
    if (other.socket) this.send(other.socket, { t: 'opponentLeft' });
    if (match.sides.every(s => !s.socket)) this.matches.delete(match);
  }

  /** Trả về false khi cần đóng kết nối (gửi quá nhiều). */
  handleMessage(socket, text) {
    const p = this.sockets.get(socket);
    if (!p) return false;
    const now = Date.now();
    if (now - p.rate.windowStart > RATE_WINDOW_MS) p.rate = { windowStart: now, count: 0 };
    if (++p.rate.count > RATE_MAX) return false;
    let msg;
    try { msg = JSON.parse(text); } catch { return true; }
    const match = p.match;
    if (!match || match.state.finished) return true;
    if (msg?.t === 'input') {
      const input = sanitizeArenaInput(msg);
      if (!input) return true;
      if (match.ctls[p.side]) {
        // Người chơi tự bấm thì tắt não đánh thay để nhường tay ngay.
        if (Math.hypot(input.mx, input.mz) < 0.1 && !input.act && !input.block) return true;
        this.setAuto(match, p.side, false);
        this.send(socket, { t: 'auto', enabled: false, reason: 'manual' });
      }
      applyArenaInput(match.state, p.side, input);
      return true;
    }
    if (msg?.t === 'auto') {
      if (match.lesson) {
        this.send(socket, { t: 'auto', enabled: false, reason: 'lesson' });
        return true;
      }
      this.setAuto(match, p.side, Boolean(msg.enabled));
      this.send(socket, { t: 'auto', enabled: Boolean(msg.enabled), brain: Boolean(match.ctls[p.side] && this.brainFor(match.state.fighters[p.side].style)) });
      return true;
    }
    if (msg?.t === 'forfeit') {
      forfeit(match.state, p.side);
      this.onFinished(match);
    }
    return true;
  }

  tick() {
    const now = performance.now();
    for (const match of this.matches) {
      const s = match.state;
      if (s.finished) {
        if (now - match.finishedAt > CLOSE_AFTER_FINISH_MS) this.matches.delete(match);
        continue;
      }
      // Bù nếu bộ hẹn giờ trễ, nhưng không quá 5 bước một lần.
      let steps = Math.min(5, Math.max(1, Math.round((now - match.lastTick) / TICK_MS)));
      match.lastTick = now;
      const rec = match.lesson?.recorder;
      while (steps-- > 0 && !s.finished) {
        rec?.before(s);
        for (const ctl of match.ctls) ctl?.step(s, TICK_SECONDS);
        stepArena(s, TICK_SECONDS);
        rec?.after(s);
      }
      if (s.finished) this.onFinished(match);
    }
  }

  onFinished(match) {
    if (match.finishedAt) return;
    match.finishedAt = performance.now();
    const s = match.state;
    for (const ctl of match.ctls) ctl?.finish(s); // não đang học nhận thưởng thắng / thua
    this.broadcast(match);
    const lesson = match.lesson ? this.finishLesson(match) : null;
    this.recordBotResult(match);
    if (match.challenge) this.recordChallenge(match);
    const progress = this.grantMatch(match, lesson);
    match.sides.forEach((side, k) => {
      if (!side.socket) return;
      this.send(side.socket, { t: 'finished', winner: s.winner, reason: s.reason, you: k, stats: s.fighters.map(f => ({ name: f.name, style: f.style, relics: f.relics, ...f.stats })), lesson, progress: progress[k] });
    });
    const label = s.winner === 'draw' ? 'hoà' : `${s.fighters[s.winner].name} thắng`;
    console.log(`[arena] Trận #${match.id} xong: ${label} (${s.reason}).`);
  }

  /** Bot riêng của người khác đấu với người: ghi thắng thua cho bot. */
  recordBotResult(match) {
    const s = match.state;
    match.sides.forEach((side, k) => {
      if (!side.bot || !side.ownerId || match.lesson) return;
      const e = this.botOf(side.ownerId);
      if (!e) return;
      if (s.winner === k) e.rec.record.wins += 1;
      else if (s.winner === 'draw') e.rec.record.draws += 1;
      else e.rec.record.losses += 1;
      this.saveBot(e);
      if (s.winner === k) this.grant({ id: e.rec.ownerId, name: e.rec.ownerName }, { botWins: 1 });
    });
  }

  /**
   * Cộng kinh nghiệm / số liệu / nhiệm vụ / thành tựu cho người chơi sau trận (trận phải dài ít nhất MIN_XP_SECONDS).
   * Buổi tập Dạy theo tay / Đấu tập được tính như một trận, cộng thêm 1 buổi dạy bot nếu buổi tập được tính.
   * Trả về [progress phía 0, progress phía 1] (null: không tính).
   */
  grantMatch(match, lesson) {
    const s = match.state;
    return match.sides.map((side, k) => {
      if (side.bot || !side.user || s.time < MIN_XP_SECONDS) return null;
      const add = matchStats(s, k);
      if (lesson?.counted) add.lessons = 1;
      return this.grant(side.user, add, { xp: matchXp(s, k) });
    });
  }

  /**
   * Kết thúc buổi tập: đủ MIN_LESSON_SECONDS thì chép não đã học vào bot và tính 1 lượt; ngắn hơn thì bỏ, không tốn lượt.
   * Dạy theo tay: phần học bắt chước chạy ở nền, xong thì gửi { t: 'lessonDone' }.
   */
  finishLesson(match) {
    const l = match.lesson;
    const s = match.state;
    const e = this.botOf(l.ownerId);
    if (!e) return null;
    const me = s.fighters[l.side];
    const result = { won: s.winner === l.side, draw: s.winner === 'draw', seconds: Math.round(s.time), dealt: Math.round(me.stats.dealt), taken: Math.round(me.stats.taken) };
    const base = { mode: l.mode, focus: l.focus };
    if (s.time < MIN_LESSON_SECONDS) {
      e.busy = null;
      return { ...base, counted: false, lessonsLeft: lessonsLeft(e.rec), result, bot: botSummary(e.rec) };
    }
    const commit = extra => {
      e.brain = l.brain;
      e.job = null;
      e.busy = null;
      recordLesson(e.rec, { mode: l.mode, focus: l.focus, foeStyle: l.foeStyle, result: { ...result, ...extra } });
      e.rec.profile = profileBot(e.brain, e.rec.style);
      this.saveBot(e);
    };
    if (l.mode === 'copy') {
      e.job = createCopyJob(l.brain, l.recorder.samples, { seed: (Math.random() * 1e6) | 0 });
      e.busy = { mode: 'copy', focus: l.focus, learning: true };
      const socket = match.sides[l.side].socket;
      this.addJob(e.job, res => {
        commit(res || {});
        this.send(socket, { t: 'lessonDone', lesson: { ...base, counted: true, lessonsLeft: lessonsLeft(e.rec), result: { ...result, ...(res || {}) }, bot: botSummary(e.rec) } });
      });
      return { ...base, counted: true, learning: true, lessonsLeft: lessonsLeft(e.rec) - 1, result: { ...result, samples: l.recorder.samples.length }, bot: botSummary(e.rec, { busy: this.busyInfo(e) }) };
    }
    commit({});
    return { ...base, counted: true, lessonsLeft: lessonsLeft(e.rec), result, bot: botSummary(e.rec) };
  }

  broadcast(match) {
    const pub = arenaPublicState(match.state);
    pub.events = pub.events.filter(e => e.id > match.sentEventId);
    if (pub.events.length) match.sentEventId = pub.events.at(-1).id;
    pub.ai = match.ctls.map((c, side) => (c ? c.actionOf(side) : null)); // việc máy đang chọn (hiện trên đầu nhân vật)
    const text = JSON.stringify({ t: 'state', state: pub });
    for (const side of match.sides) if (side.socket && side.socket.readyState === side.socket.OPEN) side.socket.send(text);
  }

  broadcastAll() {
    for (const match of this.matches) if (!match.state.finished) this.broadcast(match);
  }
}
