// Phòng Đấu Trường Cổ Vật trên máy chủ (WebSocket /arena).
//
// Tin client → máy chủ:
//   { t: 'hello', style, map, vsBot?, botStyle?, code? }   (tin đầu tiên)
//     style: lối đánh ('boxer' | 'wrestler' | 'sword' | 'archer'); map: 'san-dinh' | 'loi-dai-gio'
//     vsBot: đấu với máy ngay; code: mã phòng tự đặt để đấu với bạn; không có cả hai thì vào hàng chờ chung (theo bản đồ).
//   { t: 'input', mx, mz, act?, block? }   gửi 10–20 lần/giây: hướng đi, giữ đỡ, bấm đòn ('light' | 'heavy' | 'dodge')
//   { t: 'auto', enabled }                  để não đánh nhau của lối đánh mình đánh thay (bấm di chuyển / đòn là tự tắt)
//   { t: 'forfeit' }                        bỏ cuộc
// Tin máy chủ → client:
//   { t: 'waiting', code? } · { t: 'start', you: { side }, code, info, state }
//   { t: 'state', state }   mỗi 0,1 giây; state.events chỉ chứa sự kiện MỚI kể từ tin trước
//   { t: 'auto', enabled, reason? } · { t: 'opponentLeft' } · { t: 'finished', winner, reason, you, stats } · { t: 'error', message }
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TICK_SECONDS, STYLES, STYLE_IDS, ARENA_MAPS, DEFAULT_ARENA_MAP,
  createArena, stepArena, applyArenaInput, sanitizeArenaInput, arenaPublicState, arenaInfo, forfeit,
} from '../shared/arena.mjs';
import { createArenaController, loadArenaBrain, arenaBrainGoodEnough, ACTION_LABELS } from '../shared/arena-brain.mjs';

const TICK_MS = TICK_SECONDS * 1000;
const STATE_MS = 100;
const CLOSE_AFTER_FINISH_MS = 30_000;
const RATE_WINDOW_MS = 10_000;
const RATE_MAX = 600;
const CODE_RE = /^[A-Za-z0-9]{3,12}$/;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const pickStyle = s => (STYLES[s] ? s : STYLE_IDS[0]);
const pickMap = m => (ARENA_MAPS[m] ? m : DEFAULT_ARENA_MAP);

export class ArenaRooms {
  /**
   * opts.brainsDir: thư mục chứa <lối đánh>.json (do tools/arena-train.mjs tạo).
   * opts.brains: { style: brain } truyền thẳng (test), dùng luôn không cần chấm.
   */
  constructor(opts = {}) {
    this.brainsDir = opts.brainsDir || null;
    this.brains = {}; // style → { brain, inUse, meta }
    for (const [style, brain] of Object.entries(opts.brains || {})) this.brains[style] = { brain, inUse: true, meta: null };
    if (this.brainsDir) this.loadBrains();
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
    return { ...arenaInfo(), brains, live: this.matches.size, actionLabels: ACTION_LABELS };
  }

  start() {
    this.timers.push(setInterval(() => this.tick(), TICK_MS), setInterval(() => this.broadcastAll(), STATE_MS));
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
    const style = pickStyle(hello.style);
    const map = pickMap(hello.map);
    this.sockets.set(socket, { user, match: null, side: null, rate: { windowStart: Date.now(), count: 0 } });
    const me = { socket, user, style };
    if (hello.vsBot) {
      const botStyle = STYLES[hello.botStyle] ? hello.botStyle : STYLE_IDS[Math.floor(Math.random() * STYLE_IDS.length)];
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

  createMatch(sides, map, code = null) {
    if (Math.random() < 0.5) sides.reverse();
    const state = createArena({
      map,
      seed: (Math.random() * 2 ** 32) >>> 0,
      players: sides.map(s => ({ name: s.bot ? `Máy (${STYLES[s.style].name})` : s.user.name, style: s.style, bot: Boolean(s.bot) })),
    });
    const match = { id: this.nextId++, code: code || this.genCode(), state, sides, ctls: [null, null], finishedAt: 0, sentEventId: 0, lastTick: performance.now() };
    sides.forEach((s, side) => { if (s.bot) this.setAuto(match, side, true); });
    this.matches.add(match);
    const info = arenaInfo();
    sides.forEach((s, side) => {
      if (!s.socket) return;
      const p = this.sockets.get(s.socket);
      if (p) { p.match = match; p.side = side; }
      this.send(s.socket, { t: 'start', you: { side }, code: match.code, info, state: arenaPublicState(state) });
    });
    console.log(`[arena] Trận #${match.id} (${map}): ${state.fighters[0].name} [${state.fighters[0].style}] vs ${state.fighters[1].name} [${state.fighters[1].style}]`);
    return match;
  }

  /** Bật / tắt não đánh thay cho một phía. */
  setAuto(match, side, enabled) {
    const f = match.state.fighters[side];
    f.auto = Boolean(enabled);
    if (!enabled) {
      match.ctls[side] = null;
      applyArenaInput(match.state, side, { mx: 0, mz: 0, block: false });
      return;
    }
    const brains = [null, null];
    brains[side] = this.brainFor(f.style);
    match.ctls[side] = createArenaController(brains, { sides: [side], epsilon: brains[side] ? 0.03 : 0 });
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
      this.setAuto(match, p.side, Boolean(msg.enabled));
      this.send(socket, { t: 'auto', enabled: Boolean(msg.enabled), brain: Boolean(this.brainFor(match.state.fighters[p.side].style)) });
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
      while (steps-- > 0 && !s.finished) {
        for (const ctl of match.ctls) ctl?.step(s, TICK_SECONDS);
        stepArena(s, TICK_SECONDS);
      }
      if (s.finished) this.onFinished(match);
    }
  }

  onFinished(match) {
    if (match.finishedAt) return;
    match.finishedAt = performance.now();
    this.broadcast(match);
    const s = match.state;
    match.sides.forEach((side, k) => {
      if (!side.socket) return;
      this.send(side.socket, { t: 'finished', winner: s.winner, reason: s.reason, you: k, stats: s.fighters.map(f => ({ name: f.name, style: f.style, relics: f.relics, ...f.stats })) });
    });
    const label = s.winner === 'draw' ? 'hoà' : `${s.fighters[s.winner].name} thắng`;
    console.log(`[arena] Trận #${match.id} xong: ${label} (${s.reason}).`);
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
