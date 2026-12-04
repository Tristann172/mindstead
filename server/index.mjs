import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import {
  createGame,
  hydrateGame,
  stepGame,
  setPriority,
  setSpeed,
  triggerIncident,
  toggleBeacon,
  giveFeedback,
  resetRL,
} from '../lake-model/sim.mjs';
import { initDb, isDbEnabled, loadRoom, saveRoom, recordEvent, closeDb } from './db.mjs';

const ROOT = resolve('.');
const PORT = Number(process.env.PORT || 3000);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const BLOCKED_PREFIXES = ['server', 'scripts', 'node_modules', '.git', '.agents'];

const rooms = new Map();

function sanitizeRoomId(raw) {
  const clean = String(raw || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return clean || 'default';
}

function sanitizeActor(raw) {
  const clean = String(raw || 'Người chơi').trim().slice(0, 24);
  return clean || 'Người chơi';
}

function serializeSnapshot(state) {
  return {
    ...state,
    npcs: state.npcs.map(({ path, targetKey, ...rest }) => rest),
  };
}

async function getOrCreateRoom(roomId) {
  if (rooms.has(roomId)) return rooms.get(roomId);
  const pending = (async () => {
    const saved = await loadRoom(roomId);
    const state = saved ? hydrateGame(saved, false) || createGame(false) : createGame(false);
    state.controlled = false;
    const room = {
      id: roomId,
      state,
      clients: new Set(),
      dirty: !saved,
      lastSaveAt: Date.now(),
      lastBroadcastAt: 0,
    };
    if (isDbEnabled() && !saved) {
      await saveRoom(roomId, state).catch(err => console.error('[DB] saveRoom init error:', err.message));
    }
    return room;
  })();
  const placeholder = { promise: pending };
  rooms.set(roomId, placeholder);
  const room = await pending;
  rooms.set(roomId, room);
  return room;
}

function broadcast(room, payload) {
  const raw = JSON.stringify(payload);
  for (const ws of room.clients) {
    if (ws.readyState === WebSocket.OPEN) ws.send(raw);
  }
}

function broadcastState(room) {
  broadcast(room, {
    type: 'state',
    roomId: room.id,
    players: room.clients.size,
    db: isDbEnabled(),
    state: serializeSnapshot(room.state),
  });
}

function handleCommand(room, actor, msg) {
  const state = room.state;
  switch (msg.cmd) {
    case 'priority': {
      if (setPriority(state, msg.value)) {
        room.dirty = true;
        broadcast(room, { type: 'notice', text: `${actor} đổi ưu tiên: ${msg.value}` });
      }
      break;
    }
    case 'speed': {
      const spd = setSpeed(state, Number(msg.value));
      room.dirty = true;
      broadcast(room, { type: 'notice', text: `${actor} đặt tốc độ ${spd}×` });
      break;
    }
    case 'incident': {
      triggerIncident(state, msg.value);
      room.dirty = true;
      recordEvent(room.id, actor, 'incident', state.incident.name).catch(() => {});
      broadcast(room, { type: 'notice', text: `${actor} kích hoạt: ${state.incident.name}` });
      break;
    }
    case 'beacon': {
      const x = Number(msg.x), z = Number(msg.z);
      if (Number.isFinite(x) && Number.isFinite(z)) {
        const added = toggleBeacon(state, x, z);
        room.dirty = true;
        const text = added ? `${actor} cắm biển cảnh báo` : `${actor} gỡ biển cảnh báo`;
        recordEvent(room.id, actor, 'beacon', text).catch(() => {});
        broadcast(room, { type: 'notice', text });
      }
      break;
    }
    case 'feedback': {
      const idx = Number(msg.npcIdx);
      const reward = Number(msg.reward) > 0 ? 15 : -15;
      if (giveFeedback(state, idx, reward)) {
        const name = state.npcs[idx]?.name || 'NPC';
        room.dirty = true;
        const text = reward > 0 ? `${actor} khen ${name} (+15)` : `${actor} nhắc ${name} (-15)`;
        recordEvent(room.id, actor, 'feedback', text).catch(() => {});
        broadcast(room, { type: 'notice', text });
      }
      break;
    }
    case 'resetRL': {
      resetRL(state);
      room.dirty = true;
      recordEvent(room.id, actor, 'reset_rl', 'Đặt lại trí nhớ RL').catch(() => {});
      broadcast(room, { type: 'notice', text: `${actor} đã đặt lại trí nhớ RL` });
      break;
    }
    case 'restart': {
      room.state = createGame(false);
      room.dirty = true;
      saveRoom(room.id, room.state).catch(() => {});
      recordEvent(room.id, actor, 'restart', 'Khởi tạo ván mới').catch(() => {});
      broadcast(room, { type: 'notice', text: `${actor} đã bắt đầu ván mới` });
      break;
    }
    default:
      return;
  }
  broadcastState(room);
}

const server = createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (reqUrl.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, db: isDbEnabled(), rooms: rooms.size }));
    return;
  }

  if (reqUrl.pathname.startsWith('/api/rooms/')) {
    const id = sanitizeRoomId(reqUrl.pathname.slice('/api/rooms/'.length));
    const room = await getOrCreateRoom(id);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ id: room.id, day: room.state.day, shelter: room.state.shelter, players: room.clients.size, db: isDbEnabled() }));
    return;
  }

  let relPath = decodeURIComponent(reqUrl.pathname === '/' ? '/index.html' : reqUrl.pathname).replace(/^\/+/, '');
  const topSegment = relPath.split('/')[0];
  if (relPath.startsWith('.') || BLOCKED_PREFIXES.includes(topSegment)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const fullPath = resolve(ROOT, relPath);
  if (!fullPath.startsWith(ROOT + sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  const ext = extname(fullPath).toLowerCase();
  const mime = MIME[ext];
  if (!mime) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  try {
    const st = await stat(fullPath);
    if (!st.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const body = await readFile(fullPath);
    res.writeHead(200, { 'Content-Type': mime });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

const wss = new WebSocketServer({ server });

wss.on('connection', async (ws, req) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const roomId = sanitizeRoomId(url.searchParams.get('room'));
  const actor = sanitizeActor(url.searchParams.get('name'));

  let room;
  try {
    room = await getOrCreateRoom(roomId);
  } catch (err) {
    ws.close(1011, 'Room init failed');
    console.error('[WS] Room init error:', err.message);
    return;
  }

  room.clients.add(ws);
  broadcastState(room);

  ws.on('message', raw => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg?.type === 'cmd') handleCommand(room, actor, msg);
    } catch {
      /* Ignore malformed packets */
    }
  });

  ws.on('close', () => {
    room.clients.delete(ws);
    if (room.clients.size === 0 && room.dirty) {
      room.dirty = false;
      saveRoom(room.id, room.state).catch(err => console.error('[DB] save on leave:', err.message));
    } else {
      broadcastState(room);
    }
  });
});

let lastTick = Date.now();
const simTimer = setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;

  for (const room of rooms.values()) {
    if (room.promise || room.clients.size === 0) continue;
    if (!room.state.finished) {
      for (let i = 0; i < room.state.speed; i++) stepGame(room.state, dt);
      room.dirty = true;
    }
    if (now - room.lastBroadcastAt >= 66) {
      room.lastBroadcastAt = now;
      broadcastState(room);
    }
    if (room.dirty && now - room.lastSaveAt >= 15000) {
      room.lastSaveAt = now;
      room.dirty = false;
      saveRoom(room.id, room.state).catch(err => console.error('[DB] periodic save:', err.message));
    }
  }
}, 50);

async function shutdown() {
  clearInterval(simTimer);
  for (const room of rooms.values()) {
    if (room.promise || !room.dirty) continue;
    await saveRoom(room.id, room.state).catch(() => {});
  }
  await closeDb();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await initDb();
server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Mindstead] Co-op Server running on http://0.0.0.0:${PORT} (PostgreSQL: ${isDbEnabled() ? 'ON' : 'MEMORY-ONLY'})`);
});
