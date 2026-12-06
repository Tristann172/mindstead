// One shared world: runs the simulation, applies player commands with permissions
// and cooldowns, and broadcasts the result to every connected player.
//
// Rules:
//  - Every account owns one agent in the world. It keeps living and learning while the player is offline.
//  - Normal players can only reward / punish their OWN agent.
//  - The environment (incidents, beacons, resource priority, speed, new round, RL reset) is automatic
//    or admin-only.
import { createGame, stepGame, log, addPlayerAgent, revivePlayerAgent, findNpc, startNewRound, SKILL_INFO, RECIPES, craft } from '../shared/sim.mjs';
import { ADMIN_COMMANDS, applyCommand, motionFrame, publicState, sanitizeCommand } from '../shared/commands.mjs';
import { join, dirname } from 'node:path';
import { loadWorld, saveWorld, saveBestModel } from './storage.mjs';

const TICK_MS = 50; // simulation: 20 steps per second
const MOTION_MS = 100; // NPC positions: 10 times per second
const STATE_MS = 500; // HUD / RL data: 2 times per second
const SAVE_MS = 15_000;
const RESTART_AFTER_GAME_OVER_MS = 60_000;

// How often a player may reward / punish their agent.
const FEEDBACK_COOLDOWN_MS = 15_000;

// Flood guard: at most this many messages per window per connection.
const RATE_WINDOW_MS = 10_000;
const RATE_MAX = 40;

export class Room {
  constructor({ saveFile }) {
    this.saveFile = saveFile;
    this.bestModelFile = join(dirname(saveFile), 'best-model.json');
    this.savedBestModel = null; // the record brain last written to bestModelFile
    this.state = createGame(false);
    this.players = new Map(); // socket -> player
    this.feedbackAt = new Map(); // account id -> last feedback time (shared by all tabs of that account)
    this.gameOverAt = 0;
    this.timers = [];
    this.lastTick = 0;
  }

  async start() {
    const saved = await loadWorld(this.saveFile);
    if (saved) {
      this.state = saved;
      const agents = saved.npcs.filter(n => n.ownerId != null).length;
      console.log(`[room] Đã nạp thế giới: ngày ${saved.day}, ${agents} agent của người chơi`);
    } else {
      console.log('[room] Tạo thế giới mới.');
    }
    this.lastTick = performance.now();
    this.timers.push(
      setInterval(() => this.tick(), TICK_MS),
      setInterval(() => this.broadcast(this.motionMessage()), MOTION_MS),
      setInterval(() => this.broadcast(this.stateMessage()), STATE_MS),
      setInterval(() => this.save(), SAVE_MS),
    );
  }

  async stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    await this.save();
  }

  async save() {
    try {
      await saveWorld(this.saveFile, this.state);
      const best = this.state.bestModel;
      if (best && best !== this.savedBestModel) {
        await saveBestModel(this.bestModelFile, best);
        this.savedBestModel = best;
        console.log(`[room] Lưu bộ não kỷ lục: ${best.name}, ${best.rebirths} lần chuyển sinh → ${this.bestModelFile}`);
      }
    } catch (error) {
      console.error('[room] Lưu thất bại:', error.message);
    }
  }

  tick() {
    const now = performance.now();
    const dt = Math.min((now - this.lastTick) / 1000, 0.25);
    this.lastTick = now;
    if (this.state.finished) {
      this.handleGameOver(now);
      return;
    }
    for (let i = 0; i < this.state.speed; i++) stepGame(this.state, dt);
  }

  /** When everyone is exhausted, start a new round after a pause; agents still alive keep what they learned. */
  handleGameOver(now) {
    if (!this.gameOverAt) {
      this.gameOverAt = now;
      return;
    }
    if (now - this.gameOverAt < RESTART_AFTER_GAME_OVER_MS) return;
    this.state = startNewRound(this.state, { keepMemory: true });
    log(this.state, 'Ván mới tự bắt đầu. Ai còn sống giữ những gì đã học, ai đã chết bắt đầu lại từ đầu.');
    this.gameOverAt = 0;
    this.broadcast(this.stateMessage());
  }

  /** Makes sure the account has its agent in the world (called on register and login). */
  ensureAgent(user, skill) {
    if (user.isAdmin) return null; // the admin account only watches
    const before = this.state.npcs.length;
    const npc = addPlayerAgent(this.state, user.id, user.name, skill);
    if (this.state.npcs.length !== before) {
      console.log(`[room] Tạo agent #${npc.id} cho ${user.name}`);
      this.broadcast(this.stateMessage());
    }
    return npc;
  }

  // ---------- players ----------

  onlineAccounts() {
    return new Set([...this.players.values()].map(p => p.user.id));
  }

  join(socket, { user, isAdmin }) {
    const agent = this.ensureAgent(user);
    const player = {
      user,
      isAdmin,
      rate: { windowStart: Date.now(), count: 0 },
    };
    this.players.set(socket, player);
    console.log(`[room] ${user.name} vào${isAdmin ? ' (ADMIN)' : ''} · đang online: ${this.onlineAccounts().size}`);
    this.send(socket, {
      t: 'welcome',
      you: { accountId: user.id, name: user.name, agentId: agent?.id ?? null, isAdmin, observer: Boolean(user.isAdmin), feedbackCooldownMs: isAdmin ? 0 : FEEDBACK_COOLDOWN_MS },
      state: this.statePayload(),
      motion: motionFrame(this.state),
      players: this.onlineAccounts().size,
    });
    this.broadcast(JSON.stringify({ t: 'players', count: this.onlineAccounts().size }));
    return player;
  }

  leave(socket) {
    const player = this.players.get(socket);
    if (!player) return;
    this.players.delete(socket);
    console.log(`[room] ${player.user.name} rời đi · đang online: ${this.onlineAccounts().size}`);
    this.broadcast(JSON.stringify({ t: 'players', count: this.onlineAccounts().size }));
    // Nobody is watching: drop back to normal speed.
    if (this.players.size === 0 && this.state.speed !== 1) this.state.speed = 1;
  }

  /** Returns false when the connection should be closed (flooding). */
  handleMessage(socket, text) {
    const player = this.players.get(socket);
    if (!player) return false;

    const now = Date.now();
    if (now - player.rate.windowStart > RATE_WINDOW_MS) player.rate = { windowStart: now, count: 0 };
    if (++player.rate.count > RATE_MAX) return false;

    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      return true;
    }
    if (msg?.t !== 'cmd') return true;
    const reqId = Number.isInteger(msg.id) ? msg.id : 0;
    const reply = (ok, message) => {
      this.send(socket, { t: 'ack', id: reqId, ok, message });
      return true;
    };
    const who = `${player.user.name}${player.isAdmin ? ' (ADMIN)' : ''}`;

    const cmd = sanitizeCommand(msg.cmd);
    if (!cmd) return reply(false, 'Lệnh không hợp lệ.');

    if (ADMIN_COMMANDS.has(cmd.type) && !player.isAdmin) {
      console.log(`[room] ${who}: ${cmd.type} → từ chối (không phải admin)`);
      return reply(false, 'Chỉ quản trị viên mới được thay đổi môi trường.');
    }

    if (cmd.type === 'revive') {
      if (player.user.isAdmin) return reply(false, 'Tài khoản quản trị không có nhân vật.');
      const npc = revivePlayerAgent(this.state, player.user.id, cmd.skill);
      console.log(`[room] ${who}: revive (${cmd.skill}) → ${npc ? 'OK' : 'từ chối'}`);
      if (!npc) return reply(false, 'Nhân vật của bạn vẫn còn sống.');
      this.broadcast(this.stateMessage());
      return reply(true, `${npc.name} đã sống lại với nghề ${SKILL_INFO[npc.skill]?.name || npc.skill}. Hãy giúp nó sống sót lâu hơn!`);
    }

    if (cmd.type === 'craft') {
      const npc = this.state.npcs.find(n => n.ownerId === player.user.id && !n.dead);
      const recipe = RECIPES[cmd.recipe];
      if (!npc) return reply(false, 'Bạn chưa có nhân vật còn sống.');
      if (!craft(this.state, npc, cmd.recipe)) return reply(false, `Chưa làm được ${recipe.name.toLowerCase()}: cần bậc Thợ cả đúng nghề và đủ nguyên liệu.`);
      this.broadcast(this.stateMessage());
      return reply(true, `${npc.name}: ${recipe.name.toLowerCase()} xong.`);
    }

    if (cmd.type === 'feedback' && !player.isAdmin) {
      const npc = findNpc(this.state, cmd.npc);
      if (!npc || npc.ownerId !== player.user.id) {
        console.log(`[room] ${who}: feedback NPC #${cmd.npc} → từ chối (không phải agent của mình)`);
        return reply(false, 'Bạn chỉ được thưởng/phạt agent của chính mình.');
      }
      const wait = (this.feedbackAt.get(player.user.id) || 0) + FEEDBACK_COOLDOWN_MS - now;
      if (wait > 0) return reply(false, `Chờ ${Math.ceil(wait / 1000)} giây nữa.`);
    }

    const result = applyCommand(this.state, cmd, player.user.name);
    console.log(`[room] ${who}: ${cmd.type} → ${result.ok ? 'OK' : 'từ chối'}`);
    if (result.ok) {
      if (cmd.type === 'feedback') this.feedbackAt.set(player.user.id, now);
      if (result.state !== this.state) {
        this.state = result.state;
        this.gameOverAt = 0;
      }
      if (cmd.type === 'feedback' || cmd.type === 'speed' || cmd.type === 'priority') {
        log(this.state, result.message);
      }
      this.broadcast(this.stateMessage());
    }
    return reply(result.ok, result.message);
  }

  // ---------- network ----------

  /** Public state plus which agents' owners are online right now. */
  statePayload() {
    const online = this.onlineAccounts();
    const state = publicState(this.state);
    for (const npc of state.npcs) npc.online = npc.ownerId != null && online.has(npc.ownerId);
    return state;
  }

  stateMessage() {
    return JSON.stringify({ t: 'state', state: this.statePayload() });
  }

  motionMessage() {
    return JSON.stringify({ t: 'motion', motion: motionFrame(this.state) });
  }

  send(socket, obj) {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(obj));
  }

  broadcast(text) {
    if (!this.players.size) return;
    for (const socket of this.players.keys()) {
      // Skip clients that cannot keep up instead of buffering without limit.
      if (socket.readyState === socket.OPEN && socket.bufferedAmount < 512 * 1024) socket.send(text);
    }
  }
}
