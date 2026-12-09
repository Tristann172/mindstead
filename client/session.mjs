// Where the game state comes from.
//  - RemoteSession: the shared world on the server (WebSocket). The browser only renders and sends commands.
//  - LocalSession:  offline single-player (play.html / Mindstead.exe), runs the simulation in the page.
// Both expose the same interface to game.mjs.
import { createGame, hydrateGame, stepGame, DAY_SECONDS } from '../shared/sim.mjs';
import { applyCommand, sanitizeCommand, saveableState } from '../shared/commands.mjs';
import { createTutorialGame, tutorialAgent, reviveTutorialAgent, applyTutorialDemo } from '../shared/tutorial-world.mjs';

const INTERP_DELAY_MS = 150;
const COMMAND_TIMEOUT_MS = 6000;
const ADMIN_KEY_STORAGE = 'mindstead-admin-key';

/** Returns the session right away; wait for `session.ready` before reading `session.state`. */
export function isOfflineMode() {
  return globalThis.__MINDSTEAD_OFFLINE__ === true || new URLSearchParams(location.search).has('offline') || location.protocol === 'file:';
}

/**
 * mode: 'village' (Làng thường: máy chủ, hoặc chơi đơn khi offline) hoặc 'tutorial' (làng tập sự riêng,
 * luôn chạy trong trình duyệt, kể cả khi online). name / skill: tên và nghề nhân vật ở làng tập sự.
 */
export function createSession(mapId = "lake", { mode = 'village', name, skill } = {}) {
  if (mode === 'tutorial') return new TutorialSession(mapId, { name, skill });
  return isOfflineMode() ? new LocalSession(mapId) : new RemoteSession(new URLSearchParams(location.search), mapId);
}

class BaseSession {
  constructor() {
    this.state = null;
    this.isAdmin = false;
    this.myAgentId = null; // the agent owned by this account (online only)
    this.savedModels = {}; // per-trade 15% snapshots saved by this account
    this.feedbackCooldownMs = 0; // set by the server for normal players
    this.feedbackReadyAt = 0;
    this.listeners = new Set();
    this.status = { online: false, players: 0, text: '' };
  }

  /** cb({ online, players, text }) whenever the connection status changes. */
  onStatus(cb) {
    this.listeners.add(cb);
    cb(this.status);
  }

  /** Whether this player may reward / punish that NPC. */
  canFeedback(npc) {
    return Boolean(npc) && !npc.dead && (this.isAdmin || (this.myAgentId != null && npc.id === this.myAgentId));
  }

  setStatus(patch) {
    this.status = { ...this.status, ...patch };
    for (const cb of this.listeners) cb(this.status);
  }
}

// ---------------------------------------------------------------------------

class LocalSession extends BaseSession {

  constructor(mapId, opts = {}) {
    super();
    this.opts = opts;
    this.saveKey = this.saveKeyFor(mapId);
    this.mode = 'local';
    this.isAdmin = true;
    this.state = this.load(mapId);
    this.saveTimer = 0;
    this.ready = Promise.resolve();
    this.status = { online: false, players: 1, text: 'Chơi đơn (ngoại tuyến)' };
  }

  saveKeyFor(mapId) {
    return mapId === 'valley' ? 'mindstead-valley-v6' : 'ben-suong-survival-v6';
  }

  freshState(mapId) {
    return createGame(false, mapId);
  }

  load(mapId) {
    try {
      const data = JSON.parse(localStorage.getItem(this.saveKey));
      if (data?.version === 6 && data.state && (data.state.mapId || 'lake') === mapId) {
        const hydrated = hydrateGame(data.state, false);
        if (hydrated && this.acceptSaved(hydrated)) return hydrated;
      }
    } catch {
      /* A fresh game still works when browser storage is unavailable. */
    }
    return this.freshState(mapId);
  }

  acceptSaved() {
    return true;
  }

  save(immediate = false) {
    const persist = () => {
      try {
        localStorage.setItem(this.saveKey, JSON.stringify({ version: 6, state: saveableState(this.state) }));
      } catch {
        /* Storage can be disabled in private browsing. */
      }
    };
    if (immediate) persist();
    else if (typeof requestIdleCallback === 'function') requestIdleCallback(persist, { timeout: 1000 });
    else setTimeout(persist, 0);
  }

  tick(dt) {
    if (document.hidden) return;
    if (!this.state.finished) {
      for (let i = 0; i < this.state.speed; i++) stepGame(this.state, dt);
    }
    this.saveTimer += dt;
    if (this.saveTimer > 8) {
      this.saveTimer = 0;
      this.save();
    }
  }

  async send(rawCmd) {
    const cmd = sanitizeCommand(rawCmd);
    if (!cmd) return { ok: false, message: 'Lệnh không hợp lệ.' };
    const result = applyCommand(this.state, cmd, 'Bạn');
    this.state = result.state;
    if (cmd.type === 'restart') {
      try {
        localStorage.removeItem(this.saveKey);
      } catch {}
    }
    return { ok: result.ok, message: result.message };
  }
}

// ---------------------------------------------------------------------------

/**
 * Làng tập sự (chế độ Hướng dẫn): thế giới riêng chạy trong trình duyệt, tách hẳn khỏi Làng thường.
 * Người chơi có một nhân vật riêng (myAgentId) và không phải admin: chỉ theo dõi / dạy được nhân vật của mình,
 * giống hệt khi vào làng thật. Lưu riêng theo bản đồ để lần sau học tiếp.
 */
class TutorialSession extends LocalSession {
  constructor(mapId, opts) {
    super(mapId, opts);
    this.mode = 'tutorial';
    this.isAdmin = false;
    this.isTutorial = true;
    this.myAgentId = tutorialAgent(this.state)?.id ?? null;
    this.status = { online: false, players: 1, text: 'Làng tập sự' };
  }

  saveKeyFor(mapId) {
    return `mindstead-tutorial-${mapId === 'valley' ? 'valley' : 'lake'}-v1`;
  }

  freshState(mapId) {
    return createTutorialGame(mapId, { name: this.opts.name, skill: this.opts.skill });
  }

  acceptSaved(state) {
    return Boolean(state.calm && tutorialAgent(state));
  }

  /** Gọi mỗi khi bước hướng dẫn đang hiện đổi: bật / tắt biến cố mẫu (sương mù, dấu hiệu thiên tai). */
  setTutorialStep(stepId) {
    if (applyTutorialDemo(this.state, stepId)) this.save();
  }

  async send(rawCmd) {
    const cmd = sanitizeCommand(rawCmd);
    if (!cmd) return { ok: false, message: 'Lệnh không hợp lệ.' };
    // Ở làng tập sự chỉ dạy được nhân vật của mình, như ở làng thật.
    if (cmd.type === 'feedback' && cmd.npc !== this.myAgentId) return { ok: false, message: 'Bạn chỉ dạy được nhân vật của mình.' };
    if (cmd.type === 'revive') {
      const npc = reviveTutorialAgent(this.state, cmd.skill);
      if (!npc) return { ok: false, message: 'Nhân vật của bạn vẫn đang sống.' };
      this.myAgentId = npc.id;
      this.save(true);
      return { ok: true, message: `${npc.name} đã sống lại.` };
    }
    if (cmd.type === 'restart') {
      try { localStorage.removeItem(this.saveKey); } catch {}
      this.state = this.freshState(this.state.mapId);
      this.myAgentId = tutorialAgent(this.state)?.id ?? null;
      return { ok: true, message: 'Làng tập sự mới đã sẵn sàng.' };
    }
    const result = await super.send(cmd);
    this.myAgentId = tutorialAgent(this.state)?.id ?? this.myAgentId;
    return result;
  }
}

// ---------------------------------------------------------------------------

class RemoteSession extends BaseSession {
  constructor(params, mapId) {
    super();
    this.mode = 'remote';
    this.url = params.get('server') || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    const endpoint = new URL(this.url, location.href);
    endpoint.searchParams.set("map",mapId);
    this.url = endpoint.href;
    this.adminKey = RemoteSession.takeAdminKey(params);
    this.socket = null;
    this.retryMs = 1000;
    this.nextId = 1;
    this.pending = new Map();
    this.frames = []; // recent motion frames for smooth interpolation
    this.ready = new Promise(resolve => { this.resolveReady = resolve; });
    this.status = { online: false, players: 0, text: 'Đang kết nối máy chủ…' };
    this.connect();
  }

  /** Reads ?admin=KEY once, keeps it for this tab and removes it from the address bar. */
  static takeAdminKey(params) {
    const fromUrl = params.get('admin');
    try {
      // ?logout drops the admin key kept in this tab.
      if (params.has('logout')) {
        sessionStorage.removeItem(ADMIN_KEY_STORAGE);
        params.delete('logout');
        const query = params.toString();
        history.replaceState(null, '', location.pathname + (query ? `?${query}` : '') + location.hash);
        return '';
      }
      if (fromUrl) {
        sessionStorage.setItem(ADMIN_KEY_STORAGE, fromUrl);
        params.delete('admin');
        const query = params.toString();
        history.replaceState(null, '', location.pathname + (query ? `?${query}` : '') + location.hash);
      }
      return sessionStorage.getItem(ADMIN_KEY_STORAGE) || fromUrl || '';
    } catch {
      return fromUrl || '';
    }
  }

  connect() {
    let socket;
    try {
      socket = new WebSocket(this.url);
    } catch (error) {
      this.setStatus({ online: false, text: `Không kết nối được: ${error.message}` });
      return;
    }
    this.socket = socket;

    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ t: 'hello', adminKey: this.adminKey || undefined }));
    });

    socket.addEventListener('message', event => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      this.handle(msg);
    });

    socket.addEventListener('close', event => {
      if (this.socket !== socket) return;
      this.socket = null;
      for (const [, p] of this.pending) p.resolve({ ok: false, message: 'Mất kết nối máy chủ.' });
      this.pending.clear();
      const reason = event.code === 4008 ? 'Gửi lệnh quá nhanh, đang kết nối lại…' : 'Mất kết nối, đang thử lại…';
      this.setStatus({ online: false, text: reason });
      // A refused connection can mean the login expired: check before retrying.
      fetch('/api/me', { credentials: 'same-origin' })
        .then(res => { if (res.status === 401) this.setStatus({ needLogin: true, text: 'Phiên đăng nhập đã hết hạn.' }); })
        .catch(() => {});
      setTimeout(() => this.connect(), this.retryMs);
      this.retryMs = Math.min(this.retryMs * 2, 10_000);
    });
  }

  handle(msg) {
    switch (msg.t) {
      case 'welcome':
        this.retryMs = 1000;
        this.isAdmin = Boolean(msg.you?.isAdmin);
        this.isObserver = Boolean(msg.you?.observer); // the admin account: no character, watches everyone
        this.account = { id: msg.you?.accountId, name: msg.you?.name };
        this.myAgentId = msg.you?.agentId ?? null;
        this.savedModels = msg.you?.savedModels || {};
        this.feedbackCooldownMs = Number(msg.you?.feedbackCooldownMs) || 0;
        this.state = msg.state;
        this.frames = [];
        this.pushFrame(msg.motion);
        this.applyMotion(performance.now());
        this.setStatus({ online: true, players: msg.players, text: '' });
        this.resolveReady();
        break;
      case 'state':
        this.state = msg.state;
        this.followOwnAgent();
        this.applyMotion(performance.now());
        break;
      case 'motion':
        this.pushFrame(msg.motion);
        break;
      case 'players':
        this.setStatus({ players: msg.count });
        break;
      case 'savedModels':
        this.savedModels = msg.savedModels || {};
        break;
      case 'ack': {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          clearTimeout(p.timer);
          p.resolve({ ok: msg.ok, message: msg.message });
        }
        break;
      }
    }
  }

  /** After the account's character dies, the server gives it a new one: follow it. */
  followOwnAgent() {
    if (this.account?.id == null) return;
    const own = this.state.npcs.find(n => n.ownerId === this.account.id && !n.dead);
    if (own && own.id !== this.myAgentId) this.myAgentId = own.id;
  }

  pushFrame(motion) {
    if (!motion) return;
    this.frames.push({ ...motion, at: performance.now(), index: null });
    if (this.frames.length > 12) this.frames.shift();
  }

  tick() {
    if (this.state) this.applyMotion(performance.now());
  }

  /** Places NPCs between the two server frames around (now - delay), so movement looks smooth. */
  applyMotion(now) {
    const frames = this.frames;
    if (!frames.length || !this.state) return;
    const renderAt = now - INTERP_DELAY_MS;
    let a = frames[0];
    let b = frames[frames.length - 1];
    for (let i = frames.length - 1; i > 0; i--) {
      if (frames[i - 1].at <= renderAt) {
        a = frames[i - 1];
        b = frames[i];
        break;
      }
    }
    const span = b.at - a.at;
    const k = span > 0 ? Math.max(0, Math.min(1, (renderAt - a.at) / span)) : 1;

    let timeB = b.time;
    if (timeB < a.time - DAY_SECONDS / 2) timeB += DAY_SECONDS; // crossed midnight
    this.state.time = (a.time + (timeB - a.time) * k) % DAY_SECONDS;
    this.state.day = k < 1 ? a.day : b.day;

    // Frames list NPCs as [id, x, z, heading, speed, phase, task, lookX, lookZ]; match them by id
    // because agents can join between two frames.
    const byIdA = frameIndex(a);
    const byIdB = frameIndex(b);
    for (const npc of this.state.npcs) {
      const pb = byIdB.get(npc.id);
      if (!pb) continue;
      const pa = byIdA.get(npc.id) || pb;
      npc.x = pa[1] + (pb[1] - pa[1]) * k;
      npc.z = pa[2] + (pb[2] - pa[2]) * k;
      let dh = pb[3] - pa[3];
      dh = Math.atan2(Math.sin(dh), Math.cos(dh)); // shortest turn
      npc.heading = pa[3] + dh * k;
      npc.moveSpeed = pb[4];
      npc.phase = pb[5];
      npc.task = pb[6];
      if (pb[7] != null) {
        npc.lookX = pb[7];
        npc.lookZ = pb[8];
      }
    }
    if (b.wolves && this.state.wolves) {
      const wa = new Map((a.wolves || []).map(r => [r[0], r]));
      const wb = new Map(b.wolves.map(r => [r[0], r]));
      for (const w of this.state.wolves) {
        const pb = wb.get(w.id);
        if (!pb) continue;
        const pa = wa.get(w.id) || pb;
        w.x = pa[1] + (pb[1] - pa[1]) * k;
        w.z = pa[2] + (pb[2] - pa[2]) * k;
        let dh = pb[3] - pa[3];
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        w.heading = pa[3] + dh * k;
        w.moveSpeed = pb[4];
      }
    }
  }

  send(cmd) {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return Promise.resolve({ ok: false, message: 'Chưa kết nối được máy chủ.' });
    }
    const id = this.nextId++;
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false, message: 'Máy chủ không phản hồi.' });
      }, COMMAND_TIMEOUT_MS);
      this.pending.set(id, { resolve, timer });
      socket.send(JSON.stringify({ t: 'cmd', id, cmd }));
    });
  }
}

function frameIndex(frame) {
  if (!frame.index) frame.index = new Map(frame.npcs.map(row => [row[0], row]));
  return frame.index;
}
