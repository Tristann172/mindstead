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
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TICK_SECONDS, STYLES, STYLE_IDS, ARENA_MAPS, DEFAULT_ARENA_MAP, RALLY_SPEED,
  createArena, stepArena, applyArenaInput, sanitizeArenaInput, arenaPublicState, arenaInfo, forfeit,
} from '../shared/arena.mjs';
import { createArenaController, loadArenaBrain, arenaBrainGoodEnough, ACTION_LABELS } from '../shared/arena-brain.mjs';
import {
  LESSON_MODES, LESSON_LIMIT, FOCUSES, MIN_LESSON_SECONDS, DRILL_MATCHES,
  pickFocus, rewardWeightsOf, cleanBotName, lessonBrain, createTeachRecorder, createCopyJob, createDrillJob,
  createBootstrapJob, profileBot, newBotRecord, recordLesson, lessonsLeft, botSummary, saveBotRecord, loadBotRecord,
} from '../shared/arena-mybot.mjs';

const TICK_MS = TICK_SECONDS * 1000;
const STATE_MS = 100;
const JOB_MS = 40; // chạy việc nặng (tự luyện, học) mỗi chừng này mili giây
const JOB_BUDGET_MS = 12; // mỗi lần chạy tối đa chừng này để trận đang đấu không bị khựng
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
   * opts.botsDir: thư mục lưu bot riêng của người chơi (<id người chơi>.json). Không có thì chỉ giữ trong bộ nhớ.
   */
  constructor(opts = {}) {
    this.brainsDir = opts.brainsDir || null;
    this.botsDir = opts.botsDir || null;
    this.brains = {}; // style → { brain, inUse, meta }
    for (const [style, brain] of Object.entries(opts.brains || {})) this.brains[style] = { brain, inUse: true, meta: null };
    if (this.brainsDir) this.loadBrains();
    this.bots = new Map(); // id người chơi (chuỗi) → { rec, brain, busy, job }
    this.jobs = new Set(); // { job, done(result) }
    if (this.botsDir) this.loadBots();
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
        lessonLimit: LESSON_LIMIT, drillMatches: DRILL_MATCHES, minLessonSeconds: MIN_LESSON_SECONDS,
        modes: Object.values(LESSON_MODES), focuses: Object.values(FOCUSES).map(({ weights, ...f }) => f),
        count: this.bots.size,
      },
    };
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
      } catch (err) {
        console.warn(`[arena] Không đọc được bot ${name}: ${err.message}`);
      }
    }
    if (this.bots.size) console.log(`[arena] Đã nạp ${this.bots.size} bot riêng của người chơi.`);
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

  /** Bot của mình (GET /api/arena/bot). */
  myBotInfo(user) {
    const e = this.botOf(user.id);
    return { bot: e ? botSummary(e.rec, { busy: this.busyInfo(e) }) : null };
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
        return { ownerId: s.ownerId, ownerName: s.ownerName, name: s.name, style: s.style, lessonsUsed: s.lessonsUsed, record: s.record, profile: s.profile, focusCount: s.focusCount };
      })
      .sort((a, b) => b.lessonsUsed - a.lessonsUsed || b.record.wins - a.record.wins);
  }

  /** Tạo bot (POST /api/arena/bot/create { style, name }). Não ban đầu làm dần ở nền. */
  createBot(user, { style, name } = {}) {
    if (user.isAdmin) return { ok: false, error: 'Tài khoản quản trị không có bot.' };
    if (this.botOf(user.id)) return { ok: false, error: 'Bạn đã có bot. Muốn đổi lối đánh thì làm lại bot từ đầu.' };
    const rec = newBotRecord({ ownerId: user.id, ownerName: user.name, style: pickStyle(style), name });
    const entry = { rec, brain: null, busy: { mode: 'create' }, job: null };
    this.bots.set(rec.ownerId, entry);
    this.rebuildBrain(entry, `${user.name} có bot mới "${rec.name}" (${STYLES[rec.style].name})`);
    return { ok: true, bot: botSummary(rec, { busy: this.busyInfo(entry) }) };
  }

  /** Làm não ban đầu cho bot (bot mới, hoặc bot cũ cần nâng cấp não) ở nền. */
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
    return { ok: true, bot: botSummary(e.rec, { busy: this.busyInfo(e) }) };
  }

  /** Xoá bot để làm lại từ đầu (lấy lại đủ lượt học). */
  resetBot(user) {
    const e = this.botOf(user.id);
    if (!e) return { ok: true };
    if (e.busy) return { ok: false, error: 'Bot đang tập, chờ xong đã.' };
    this.bots.delete(e.rec.ownerId);
    if (this.botsDir) {
      const file = join(this.botsDir, `${fileKey(e.rec.ownerId)}.json`);
      try { if (existsSync(file)) unlinkSync(file); } catch (err) { console.warn(`[arena] Không xoá được ${file}: ${err.message}`); }
    }
    return { ok: true };
  }

  /** Kiểm tra bot sẵn sàng cho một buổi tập. Trả về { entry } hoặc { error }. */
  lessonReady(user) {
    const e = this.botOf(user.id);
    if (!e) return { error: 'Bạn chưa có bot. Tạo bot trước đã.' };
    if (e.busy || !e.brain) return { error: 'Bot đang bận (đang tạo hoặc đang tập).' };
    if (lessonsLeft(e.rec) <= 0) return { error: `Bot đã học hết ${e.rec.lessonLimit} buổi. Muốn dạy lại thì làm lại bot từ đầu.` };
    return { entry: e };
  }

  /** Tự luyện (POST /api/arena/bot/drill { foeStyle, map, focus }): bot tự đánh DRILL_MATCHES trận ở nền. */
  startDrill(user, { foeStyle, map, focus } = {}) {
    const r = this.lessonReady(user);
    if (r.error) return { ok: false, error: r.error };
    const e = r.entry;
    const fc = pickFocus(focus);
    const fs = STYLES[foeStyle] ? foeStyle : null;
    const brain = lessonBrain(e.brain);
    e.busy = { mode: 'drill', focus: fc, foeStyle: fs };
    e.job = createDrillJob(brain, e.rec.style, { foeStyle: fs, map: ARENA_MAPS[map] ? map : null, focus: fc, seed: (Math.random() * 1e6) | 0 });
    this.addJob(e.job, result => {
      e.brain = brain;
      e.job = null;
      e.busy = null;
      recordLesson(e.rec, { mode: 'drill', focus: fc, foeStyle: fs, result });
      e.rec.profile = profileBot(brain, e.rec.style);
      this.saveBot(e);
    });
    return { ok: true, bot: botSummary(e.rec, { busy: this.busyInfo(e) }) };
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
      setInterval(() => this.runJobs(), JOB_MS),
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

    if (hello.lesson === 'copy' || hello.lesson === 'spar') {
      const r = this.lessonReady(user);
      if (r.error) return this.send(socket, { t: 'error', message: r.error });
      const e = r.entry;
      const focus = pickFocus(hello.focus);
      const brain = lessonBrain(e.brain);
      e.busy = { mode: hello.lesson, focus };
      if (hello.lesson === 'copy') {
        // Mình đánh bằng lối của bot; đối thủ là máy (não chung) lối botStyle.
        const foeStyle = STYLES[hello.botStyle] ? hello.botStyle : randomStyle();
        return this.createMatch([{ socket, user, style: e.rec.style, weapon2 }, { bot: true, style: foeStyle }], map, null,
          { mode: 'copy', focus, foeStyle, ownerId: e.rec.ownerId, brain });
      }
      const bot = { bot: true, style: e.rec.style, brain, learn: true, rewardWeights: rewardWeightsOf(focus), name: e.rec.name };
      return this.createMatch([{ socket, user, style, weapon2 }, bot], map, null, { mode: 'spar', focus, foeStyle: style, ownerId: e.rec.ownerId, brain });
    }

    const me = { socket, user, style, weapon2 };
    if (hello.vsBot) {
      if (hello.botOwner !== undefined && hello.botOwner !== null) {
        const e = this.botOf(hello.botOwner);
        if (!e || !e.brain) return this.send(socket, { t: 'error', message: 'Không tìm thấy bot này (hoặc bot đang được tạo).' });
        const own = e.rec.ownerId === String(user.id);
        return this.createMatch([me, { bot: true, style: e.rec.style, brain: e.brain, name: e.rec.name, ownerId: own ? null : e.rec.ownerId }], map);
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
   * sides[i]: người { socket, user, style } hoặc máy { bot: true, style, brain?, learn?, rewardWeights?, name?, ownerId? }
   * (brain: bot riêng của người chơi; không có thì dùng não chung của lối đánh; ownerId: ghi thắng thua cho bot đó).
   * lesson: buổi tập { mode, focus, foeStyle, ownerId, brain } (người chơi là phía có socket).
   */
  createMatch(sides, map, code = null, lesson = null) {
    if (Math.random() < 0.5) sides.reverse();
    if (lesson) {
      lesson.side = sides.findIndex(s => s.socket);
      if (lesson.mode === 'copy') lesson.recorder = createTeachRecorder(lesson.side);
    }
    const state = createArena({
      map,
      seed: (Math.random() * 2 ** 32) >>> 0,
      players: sides.map(s => ({ name: s.bot ? s.name || `Máy (${STYLES[s.style].name})` : s.user.name, style: s.style, weapon2: s.weapon2 || null, bot: Boolean(s.bot) })),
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
    match.sides.forEach((side, k) => {
      if (!side.socket) return;
      this.send(side.socket, { t: 'finished', winner: s.winner, reason: s.reason, you: k, stats: s.fighters.map(f => ({ name: f.name, style: f.style, relics: f.relics, ...f.stats })), lesson });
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
