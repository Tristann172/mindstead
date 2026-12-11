// Mindstead back-end: serves the front-end files and runs the shared world over WebSocket.
//
//   PORT=8080 ADMIN_KEY=... node server/index.mjs
//
// Environment:
//   PORT             HTTP port (default 8080)
//   HOST             bind address (default 0.0.0.0)
//   ADMIN_KEY        key that unlocks admin-only commands (environment, speed, new game, reset RL).
//                    If missing, a random key is generated and printed at start-up.
//   ADMIN_USER       name of the admin account (default "admin"). It has no character and can watch every player.
//   ADMIN_PASSWORD   its password (default: ADMIN_KEY)
//   SAVE_FILE        where the world is saved (default data/world.json)
//   ACCOUNTS_FILE    where accounts and login sessions are saved (default data/accounts.json)
//   ALLOWED_ORIGINS  comma-separated list of origins allowed to open the WebSocket / call the API
//                    (default: same host as the page)
//   MAX_PLAYERS      connection limit (default 200)
//   TRUST_PROXY      set to 1 behind a reverse proxy (Render, Railway, nginx…) so the real
//                    client IP and https are read from X-Forwarded-* headers
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Room } from './room.mjs';
import { DuelRooms } from './duel-room.mjs';
import { ArenaRooms } from './arena-room.mjs';
import { Accounts, AttemptLimiter, AuthError } from './accounts.mjs';
import { Guests, GUEST_COOKIE } from './guests.mjs';
import { Friends, FriendError } from './friends.mjs';
import { SKILL_INFO, MASTERY, masteryRank } from '../shared/sim.mjs';
import { VILLAGE_SKILL_TO_CARD, VILLAGE_SKILL_TO_STYLE } from '../shared/duel-hero-brain.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const SAVE_FILE = resolve(ROOT, process.env.SAVE_FILE || 'data/world.json');
const ACCOUNTS_FILE = resolve(ROOT, process.env.ACCOUNTS_FILE || 'data/accounts.json');
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 200;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const SESSION_COOKIE = 'ms_session';

let ADMIN_KEY = process.env.ADMIN_KEY || '';
if (!ADMIN_KEY) {
  ADMIN_KEY = randomBytes(12).toString('base64url');
  console.warn(`[server] Chưa đặt ADMIN_KEY. Khóa quản trị tạm thời cho lần chạy này: ${ADMIN_KEY}`);
}

// URL prefix -> folder on disk. Only these folders are ever served.
const MOUNTS = [
  ['/shared/', resolve(ROOT, 'shared')],
  ['/assets/', resolve(ROOT, 'assets')],
  ['/', resolve(ROOT, 'client')],
];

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
};
const COMPRESSIBLE = new Set(['.html', '.mjs', '.js', '.css', '.json', '.glb', '.txt']);
const gzipCache = new Map(); // path -> { mtimeMs, body }

function resolveFile(urlPath) {
  for (const [prefix, dir] of MOUNTS) {
    if (!urlPath.startsWith(prefix)) continue;
    const rel = normalize(decodeURIComponent(urlPath.slice(prefix.length)) || 'index.html');
    const file = resolve(dir, rel);
    // Block "../" tricks: the file must stay inside its mount folder.
    if (file !== dir && !file.startsWith(dir + sep)) return null;
    return file;
  }
  return null;
}

async function serveStatic(req, res) {
  let file;
  try {
    file = resolveFile(new URL(req.url, 'http://x').pathname);
  } catch {
    file = null;
  }
  if (!file) return sendText(res, 400, 'Bad request');

  let info;
  try {
    info = await stat(file);
    if (info.isDirectory()) {
      file = join(file, 'index.html');
      info = await stat(file);
    }
  } catch {
    return sendText(res, 404, 'Not found');
  }

  const ext = extname(file).toLowerCase();
  // Code is always revalidated so players get new versions right away;
  // unchanged files cost only a 304 thanks to Last-Modified.
  const lastModified = new Date(Math.floor(info.mtimeMs / 1000) * 1000).toUTCString();
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
    'Last-Modified': lastModified,
  };
  if (req.headers['if-modified-since'] === lastModified) {
    res.writeHead(304, headers);
    return res.end();
  }

  if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    let cached = gzipCache.get(file);
    if (!cached || cached.mtimeMs !== info.mtimeMs) {
      cached = { mtimeMs: info.mtimeMs, body: gzipSync(await readFile(file)) };
      gzipCache.set(file, cached);
    }
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', 'Content-Length': cached.body.length, Vary: 'Accept-Encoding' });
    return res.end(req.method === 'HEAD' ? undefined : cached.body);
  }

  res.writeHead(200, { ...headers, 'Content-Length': info.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

function sendText(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

function isAdminKey(given) {
  if (typeof given !== 'string' || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(ADMIN_KEY);
  return a.length === b.length && timingSafeEqual(a, b);
}

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // non-browser clients
  if (ALLOWED_ORIGINS.length) return ALLOWED_ORIGINS.includes(origin);
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

// ---------- accounts & login API ----------

function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function isHttps(req) {
  return Boolean(req.socket.encrypted) || (TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https');
}

function clientIp(req) {
  if (TRUST_PROXY) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || 'unknown';
}

function sessionCookie(req, token, maxAge) {
  const parts = [`${SESSION_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
  if (isHttps(req)) parts.push('Secure');
  return parts.join('; ');
}

function sendJson(res, status, body, extraHeaders = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(text),
    ...extraHeaders,
  });
  res.end(text);
}

async function readJsonBody(req, limit = 2048) {
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
    throw new AuthError(415, 'Cần gửi JSON.');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new AuthError(413, 'Dữ liệu quá lớn.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AuthError(400, 'JSON không hợp lệ.');
  }
}

const publicUser = (user, room) => {
  if (!user.isAdmin) room.recordPlayerModels();
  const agent = user.isAdmin ? null : room.state.npcs.find(n => n.ownerId === user.id) || null;
  return {
    id: user.id,
    name: user.name,
    admin: Boolean(user.isAdmin),
    hasAliveAgent: Boolean(agent && !agent.dead),
    agentSkill: agent?.skill || null,
    savedModels: user.isAdmin ? {} : room.playerModelSummaries(user.id),
    skillCounts: room.skillCounts(),
  };
};

async function handleApi(req, res, path, room) {
  if (path === '/api/skills' && req.method === 'GET') {
    return sendJson(res, 200, { skillCounts: room.skillCounts() });
  }
  if (path === '/api/arena/info' && req.method === 'GET') {
    return sendJson(res, 200, arenas.getInfo());
  }
  // Bot riêng ở Đấu Trường Cổ Vật: danh sách bot của mọi người (để chọn đấu) và bot của mình.
  if (path === '/api/arena/bots' && req.method === 'GET') {
    return sendJson(res, 200, { bots: arenas.listBots() });
  }
  if (path === '/api/arena/bot' && req.method === 'GET') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    return sendJson(res, 200, arenas.myBotInfo(user));
  }
  // Link thách đấu: của mình (cần đăng nhập) và thông tin một link (công khai, cho người được mời).
  if (path === '/api/arena/challenge' && req.method === 'GET') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    return sendJson(res, 200, arenas.myChallenge(user));
  }
  if (path.startsWith('/api/arena/challenge/') && req.method === 'GET') {
    const out = arenas.challengeInfo(decodeURIComponent(path.slice('/api/arena/challenge/'.length)));
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE)) || guests.userForToken(readCookie(req, GUEST_COOKIE));
    return sendJson(res, out.ok ? 200 : 404, { ...out, me: user ? { name: user.name, guest: Boolean(user.isGuest) } : null });
  }
  // Hồ sơ Đấu Trường của mình: bậc, chiêu đã mở, thành tựu, nhiệm vụ ngày, binh khí đã mở khoá.
  if (path === '/api/arena/me' && req.method === 'GET') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    return sendJson(res, 200, arenas.myProfile(user));
  }
  if (path === '/api/duel/ladder' && req.method === 'GET') {
    return sendJson(res, 200, { ladder: duels.getLadder(), live: duels.listLive(), hasBrain: Boolean(duels.brain && duels.brainInUse) });
  }
  if (path === '/api/duel/brain' && req.method === 'GET') {
    return sendJson(res, 200, duels.getBrainStatus());
  }
  if (path === '/api/duel/replays' && req.method === 'GET') {
    return sendJson(res, 200, { replays: duels.listReplays() });
  }
  if (path.startsWith('/api/duel/replays/') && req.method === 'GET') {
    const id = decodeURIComponent(path.slice('/api/duel/replays/'.length));
    const replay = duels.getReplay(id);
    return replay ? sendJson(res, 200, replay) : sendJson(res, 404, { error: 'Không tìm thấy bản xem lại trận này.' });
  }
  if (path === '/api/duel/hero-brain' && req.method === 'GET') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    return sendJson(res, 200, duels.getHeroBrainInfo(user));
  }
  // Menu chính (sau đăng nhập): mỗi bản đồ Làng thường có bao nhiêu người online, mình đã có nhân vật ở đó chưa.
  if (path === '/api/menu' && req.method === 'GET') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    return sendJson(res, 200, menuSummary(user));
  }
  // Bạn bè (xem server/friends.mjs): gọi định kỳ, vừa báo mình online vừa lấy danh sách bạn, lời mời.
  if (path === '/api/friends' && req.method === 'GET') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const at = new URL(req.url, 'http://x').searchParams.get('at');
    return sendJson(res, 200, friends.overview(user, at));
  }
  if (path === '/api/me' && req.method === 'GET') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    return user ? sendJson(res, 200, { user: publicUser(user, room) }) : sendJson(res, 401, { error: 'Chưa đăng nhập.' });
  }

  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' });
  // Browsers always send Origin on POST; refusing other sites blocks cross-site requests.
  if (!originAllowed(req)) return sendJson(res, 403, { error: 'Không được phép.' });

  if (path === '/api/logout') {
    await accounts.revoke(readCookie(req, SESSION_COOKIE));
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
  }

  if (path === '/api/duel/hero-brain/train') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const body = await readJsonBody(req);
    const resObj = duels.startHeroTraining(user, {
      matches: body?.matches,
      oppStyle: body?.oppStyle,
      focusStyle: body?.focusStyle,
      card: body?.card,
    });
    return sendJson(res, resObj.ok ? 200 : 409, resObj);
  }

  if (path === '/api/arena/challenge/seen' || path === '/api/arena/challenge/new') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const out = path.endsWith('/seen') ? arenas.seenChallenge(user) : arenas.renewChallenge(user);
    return sendJson(res, out.ok ? 200 : 409, out);
  }

  // Vào làm khách (chỉ để đánh trận thách đấu qua link): POST /api/guest { name }.
  if (path === '/api/guest') {
    const ip = clientIp(req);
    const wait = guestLimiter.waitFor(ip);
    if (wait) return sendJson(res, 429, { error: `Vào làm khách quá nhiều lần. Chờ ${wait} giây.` });
    const body = await readJsonBody(req);
    guestLimiter.hit(ip);
    const { user, token, maxAge } = guests.create(body?.name);
    const parts = [`${GUEST_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
    if (isHttps(req)) parts.push('Secure');
    return sendJson(res, 200, { user: { name: user.name, guest: true } }, { 'Set-Cookie': parts.join('; ') });
  }

  if (path.startsWith('/api/arena/bot/')) {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const body = await readJsonBody(req);
    const action = path.slice('/api/arena/bot/'.length);
    let out;
    if (action === 'create') out = arenas.createBot(user, { style: body?.style, name: body?.name, weapon2: body?.weapon2 });
    else if (action === 'rename') out = arenas.renameBot(user, body?.name);
    else if (action === 'reset') out = arenas.resetBot(user);
    else if (action === 'drill') out = arenas.startDrill(user, { foeStyle: body?.foeStyle, map: body?.map, focus: body?.focus, count: body?.count });
    else if (action === 'weapon') out = arenas.setBotWeapon(user, body?.weapon2 ?? null);
    else if (action === 'shelve') out = arenas.shelveBot(user);
    else if (action === 'restore') out = arenas.restoreBot(user, body?.index);
    else if (action === 'discard') out = arenas.discardShelf(user, body?.index);
    else return sendJson(res, 404, { error: 'Không có lệnh này.' });
    return sendJson(res, out.ok ? 200 : 409, out);
  }

  if (path.startsWith('/api/friends/')) {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const body = await readJsonBody(req);
    const action = path.slice('/api/friends/'.length);
    const id = body?.id;
    let out;
    if (action === 'request') out = friends.request(user, body?.name);
    else if (action === 'accept') out = friends.accept(user, id);
    else if (action === 'decline') out = friends.decline(user, id);
    else if (action === 'cancel') out = friends.cancel(user, id);
    else if (action === 'remove') out = friends.remove(user, id);
    else if (action === 'invite') out = friends.invite(user, id, { mode: body?.mode, map: body?.map });
    else if (action === 'invite/accept') out = friends.acceptInvite(user, id);
    else if (action === 'invite/decline') out = friends.declineInvite(user, id);
    else if (action === 'invite/cancel') out = friends.cancelInvite(user, id);
    else return sendJson(res, 404, { error: 'Không có lệnh này.' });
    return sendJson(res, 200, out);
  }

  if (path === '/api/duel/hero-brain/sync') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const resObj = duels.syncHeroBrainFromVillage(user);
    return sendJson(res, resObj.ok ? 200 : 400, resObj);
  }

  if (path === '/api/duel/hero-brain/reset') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const resObj = duels.resetHeroBrain(user);
    return sendJson(res, resObj.ok ? 200 : 409, resObj);
  }

  if (path === '/api/enter') {
    const user = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    if (!user) return sendJson(res, 401, { error: 'Chưa đăng nhập.' });
    const body = await readJsonBody(req);
    if (!user.isAdmin && body?.mode !== 'continue') {
      const skill = typeof body?.skill === 'string' ? body.skill : undefined;
      const useSaved = Boolean(body?.useSaved);
      const replace = body?.mode === 'new';
      room.ensureAgent(user, skill, { useSaved, replace });
    }
    return sendJson(res, 200, { user: publicUser(user, room) });
  }

  if (path === '/api/register' || path === '/api/login') {
    const ip = clientIp(req);
    const body = await readJsonBody(req);
    let user;
    if (path === '/api/register') {
      const wait = registerLimiter.waitFor(ip);
      if (wait) return sendJson(res, 429, { error: `Tạo quá nhiều tài khoản. Chờ ${wait} giây.` });
      user = await accounts.register(body?.username, body?.password);
      registerLimiter.hit(ip);
    } else {
      // Only failed logins count: per IP (many names) and per IP + name (one account).
      const nameKey = `${ip}|${String(body?.username || '').normalize('NFC').trim().toLocaleLowerCase('vi')}`;
      const wait = Math.max(failedByIp.waitFor(ip), failedByName.waitFor(nameKey));
      if (wait) return sendJson(res, 429, { error: `Sai quá nhiều lần. Chờ ${wait} giây.` });
      try {
        user = await accounts.login(body?.username, body?.password);
      } catch (error) {
        failedByIp.hit(ip);
        failedByName.hit(nameKey);
        throw error;
      }
    }
    if (path === '/api/register') room.ensureAgent(user, body?.skill);
    const { token, maxAge } = await accounts.createSession(user.id);
    console.log(`[accounts] ${path === '/api/register' ? 'Tạo tài khoản' : 'Đăng nhập'}: ${user.name} (#${user.id})`);
    return sendJson(res, 200, { user: publicUser(user, room) }, { 'Set-Cookie': sessionCookie(req, token, maxAge) });
  }

  return sendJson(res, 404, { error: 'Not found' });
}

const accounts = new Accounts(ACCOUNTS_FILE);
await accounts.load();
{
  const adminUser = process.env.ADMIN_USER || 'admin';
  const adminPassword = process.env.ADMIN_PASSWORD || process.env.ADMIN_KEY;
  try {
    if (adminPassword || !accounts.data.users.some(user => user.isAdmin)) {
      const { user, created } = await accounts.ensureAdmin(adminUser, adminPassword || ADMIN_KEY);
      console.log(`[accounts] Tài khoản quản trị "${user.name}" ${created ? 'đã được tạo' : 'sẵn sàng'}.`);
    }
  } catch (error) {
    console.warn(`[accounts] Không tạo được tài khoản quản trị: ${error.message}`);
  }
}
// Failed logins: 8 per account and 40 per IP every 15 minutes. New accounts: 30 per IP per hour.
const failedByName = new AttemptLimiter({ max: 8, windowMs: 15 * 60_000 });
const failedByIp = new AttemptLimiter({ max: 40, windowMs: 15 * 60_000 });
const registerLimiter = new AttemptLimiter({ max: 30, windowMs: 60 * 60_000 });
// Khách mở link thách đấu: tối đa 60 lần vào làm khách mỗi giờ cho một IP.
const guests = new Guests();
const guestLimiter = new AttemptLimiter({ max: 60, windowMs: 60 * 60_000 });

const room = new Room({ saveFile: SAVE_FILE });
const valleyRoom = new Room({saveFile: join(dirname(SAVE_FILE),"valley","world.json"), mapId: "valley"});
const selectRoom = req => new URL(req.url,"http://localhost").searchParams.get("map")==="valley" ? valleyRoom : room;
await Promise.all([room.start(),valleyRoom.start()]);
const villageWorlds = { lake: room, valley: valleyRoom };

/** Dữ liệu cho menu chính: xem GET /api/menu. */
function menuSummary(user) {
  const maps = {};
  for (const [id, world] of Object.entries(villageWorlds)) {
    const agent = user.isAdmin ? null : world.state.npcs.find(n => n.ownerId === user.id) || null;
    const info = agent ? SKILL_INFO[agent.skill] : null;
    const rank = agent ? MASTERY.ranks[masteryRank(agent)] : null;
    maps[id] = {
      players: world.players.size,
      day: world.state.day,
      hasAgent: Boolean(agent),
      alive: Boolean(agent && !agent.dead),
      skill: agent?.skill || null,
      skillName: info?.name || null,
      skillIcon: info?.icon || null,
      rankName: rank?.name || null,
      rankIcon: rank?.icon || null,
    };
  }
  return {
    user: { id: user.id, name: user.name, admin: Boolean(user.isAdmin) },
    maps,
    duel: { live: duels.listLive().length },
    arena: { live: arenas.matches.size },
  };
}

/** Tóm tắt kinh nghiệm Làng thường của tài khoản để nối sang não Người quản lý 1v1 (hướng B). */
function villageProfileOf(userId) {
  const agents=[room,valleyRoom].flatMap(world=>world.state.npcs.filter(n=>n.ownerId===userId));
  const npc=agents.reduce((best,agent)=>!best || (agent.masteryTotal || 0)>(best.masteryTotal || 0) ? agent : best,null);
  const savedList=[room,valleyRoom].flatMap(world=>Object.values(world.playerModelSummaries(userId)));

  let skill = npc?.skill || null;
  let bestSaved = null;
  for (const s of savedList) {
    if (!bestSaved || (s.rebirths || 0) > (bestSaved.rebirths || 0) || (s.masteryTotal || 0) > (bestSaved.masteryTotal || 0) || (s.updates || 0) > (bestSaved.updates || 0)) {
      bestSaved = s;
    }
  }
  if (!skill && bestSaved) skill = bestSaved.skill;

  const npcRank = npc ? masteryRank(npc) : 0;
  const masteryTotal = Math.max(npc?.masteryTotal || 0, npc?.mastery || 0, bestSaved?.masteryTotal || 0);
  let savedRank = 0;
  MASTERY.ranks.forEach((r, i) => { if (masteryTotal >= r.at) savedRank = i; });
  const rank = Math.max(npcRank, savedRank);
  const rankInfo = MASTERY.ranks[rank] || MASTERY.ranks[0];
  const rebirths = Math.max(npc?.bestRebirths || 0, npc?.rebirths || 0, ...savedList.map(s => s.rebirths || 0), 0);
  const villageUpdates = Math.max(npc?.rl?.brain?.trainSteps || npc?.rl?.updates || 0, ...savedList.map(s => s.updates || 0), 0);
  const hasProgress = Boolean(npc || savedList.length > 0);

  let wisdomLevel = 0;
  if (hasProgress) {
    if (rebirths >= 4 || (rank >= 4 && rebirths >= 1)) wisdomLevel = 5;
    else if (rank >= 4 || rebirths >= 2) wisdomLevel = 4;
    else if (rank >= 3 || rebirths >= 1) wisdomLevel = 3;
    else if (rank >= 2 || villageUpdates >= 250) wisdomLevel = 2;
    else if (rank >= 1 || villageUpdates >= 40) wisdomLevel = 1;
  }

  const info = skill ? SKILL_INFO[skill] : null;
  return {
    hasProgress,
    hasAliveNpc: agents.some(agent=>!agent.dead),
    skill,
    skillName: info?.name || null,
    skillIcon: info?.icon || '🌱',
    masteryRank: rank,
    masteryRankName: rankInfo?.name || 'Tập sự',
    masteryRankIcon: rankInfo?.icon || '🔰',
    masteryTotal: Math.round(masteryTotal),
    rebirths,
    villageUpdates,
    wisdomLevel,
    learnMultiplier: Math.round((1 + wisdomLevel * 0.15) * 100) / 100,
    recommendedCard: skill ? (VILLAGE_SKILL_TO_CARD[skill] || null) : null,
    preferredStyle: skill ? (VILLAGE_SKILL_TO_STYLE[skill] || 'balanced') : 'balanced',
  };
}

// Đấu Làng (1 đấu 1): các trận riêng, bảng xếp hạng Elo, xem lại trận, não AI Phụ tá và não riêng cho Người quản lý.
const duels = new DuelRooms({
  dataDir: dirname(SAVE_FILE),
  brainFile: resolve(ROOT, 'data/duel-brain.json'),
  heroBrainFile: resolve(ROOT, 'data/duel-hero-brain.json'),
  villageProfileFn: villageProfileOf,
});
duels.start();

// Đấu Trường Cổ Vật (1v1 đánh tay đôi): não đánh nhau của từng lối đánh ở data/arena-brains/<lối đánh>.json,
// bot riêng của từng người chơi ở data/arena-bots/<id người chơi>.json.
const arenas = new ArenaRooms({
  brainsDir: resolve(ROOT, 'data/arena-brains'), botsDir: resolve(ROOT, 'data/arena-bots'), playersDir: resolve(ROOT, 'data/arena-players'),
  villageProfileFn: villageProfileOf,
});
arenas.start();

/** Ai đang có kết nối ở đâu (cho danh sách bạn bè): id → 'arena-match' | 'duel-match' | 'arena' | 'duel' | 'village'. */
const PLACE_RANK = { 'arena-match': 5, 'duel-match': 5, arena: 3, duel: 3, village: 2 };
function livePlaces() {
  const out = new Map();
  const put = (user, place) => {
    if (!user || user.isGuest) return;
    const id = String(user.id);
    const cur = out.get(id);
    if (!cur || PLACE_RANK[place] > PLACE_RANK[cur]) out.set(id, place);
  };
  for (const world of [room, valleyRoom]) for (const p of world.players.values()) put(p.user, 'village');
  for (const p of duels.sockets.values()) put(p.user, p.match && !p.spectator ? 'duel-match' : 'duel');
  for (const p of arenas.sockets.values()) put(p.user, p.match && !p.match.state.finished && !p.match.lesson ? 'arena-match' : 'arena');
  return out;
}
const friends = new Friends({
  file: join(dirname(SAVE_FILE), 'friends.json'),
  findById: id => accounts.data.users.find(u => String(u.id) === String(id)) || null,
  findByName: key => accounts.findByKey(key),
  livePlaces,
});

const LOG_REQUESTS = process.env.LOG_REQUESTS === '1';

const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (LOG_REQUESTS) res.on('finish', () => console.log(`[http] ${req.method} ${req.url} → ${res.statusCode}`));
  if (path === '/healthz') return sendText(res, 200, `ok ${room.players.size}`);
  if (path.startsWith('/api/')) {
    handleApi(req, res, path, selectRoom(req)).catch(error => {
      if (error instanceof AuthError || error instanceof FriendError) return sendJson(res, error.status, { error: error.message });
      console.error('[api]', error);
      if (!res.headersSent) sendJson(res, 500, { error: 'Lỗi máy chủ.' });
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method not allowed');
  serveStatic(req, res).catch(error => {
    console.error('[http]', error);
    if (!res.headersSent) sendText(res, 500, 'Server error');
    else res.destroy();
  });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 });

function refuseUpgrade(socket, status) {
  socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

server.on('upgrade', (req, socket, head) => {
  const wsPath = new URL(req.url, 'http://x').pathname;
  if ((wsPath !== '/ws' && wsPath !== '/duel' && wsPath !== '/arena') || !originAllowed(req)) {
    console.log(`[ws] Từ chối: sai đường dẫn hoặc origin (${req.headers.origin || 'không có origin'})`);
    return refuseUpgrade(socket, '403 Forbidden');
  }
  // Only logged-in players can join the world. Khách (link thách đấu) chỉ vào được Đấu Trường.
  const user = accounts.userForToken(readCookie(req, SESSION_COOKIE))
    || (wsPath === '/arena' ? guests.userForToken(readCookie(req, GUEST_COOKIE)) : null);
  if (!user) {
    console.log(`[ws] Từ chối: chưa đăng nhập (${clientIp(req)})`);
    return refuseUpgrade(socket, '401 Unauthorized');
  }
  if (room.players.size + valleyRoom.players.size + duels.playerCount + arenas.playerCount >= MAX_PLAYERS) return refuseUpgrade(socket, '503 Service Unavailable');
  wss.handleUpgrade(req, socket, head, ws => {
    ws.user = user;
    if (wsPath === '/duel') return handleDuelSocket(ws);
    if (wsPath === '/arena') return handleArenaSocket(ws);
    wss.emit('connection', ws, req);
  });
});

/** Kết nối Đấu Làng: tin đầu tiên là { t: 'hello', vsBot?, code?, style? } trong 5 giây. */
function handleDuelSocket(ws) {
  let joined = false;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  const helloTimer = setTimeout(() => ws.close(4000, 'hello timeout'), 5000);
  ws.on('message', (data, isBinary) => {
    if (isBinary) return ws.close(1003, 'text only');
    const text = data.toString();
    if (!joined) {
      let hello;
      try { hello = JSON.parse(text); } catch { return ws.close(4001, 'bad hello'); }
      if (hello?.t !== 'hello') return ws.close(4001, 'bad hello');
      clearTimeout(helloTimer);
      joined = true;
      duels.join(ws, ws.user, hello);
      return;
    }
    if (!duels.handleMessage(ws, text)) ws.close(4008, 'too many messages');
  });
  ws.on('close', () => { clearTimeout(helloTimer); duels.leave(ws); });
  ws.on('error', () => ws.terminate());
}

/** Kết nối Đấu Trường Cổ Vật: tin đầu tiên là { t: 'hello', style, map, vsBot?, botStyle?, code? } trong 5 giây. */
function handleArenaSocket(ws) {
  let joined = false;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  const helloTimer = setTimeout(() => ws.close(4000, 'hello timeout'), 5000);
  ws.on('message', (data, isBinary) => {
    if (isBinary) return ws.close(1003, 'text only');
    const text = data.toString();
    if (!joined) {
      let hello;
      try { hello = JSON.parse(text); } catch { return ws.close(4001, 'bad hello'); }
      if (hello?.t !== 'hello') return ws.close(4001, 'bad hello');
      clearTimeout(helloTimer);
      joined = true;
      arenas.join(ws, ws.user, hello);
      return;
    }
    if (!arenas.handleMessage(ws, text)) ws.close(4008, 'too many messages');
  });
  ws.on('close', () => { clearTimeout(helloTimer); arenas.leave(ws); });
  ws.on('error', () => ws.terminate());
}

wss.on('connection', (ws,req) => {
  const room = selectRoom(req);
  let joined = false;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  // The first message must be { t: 'hello', adminKey? } within 5 seconds.
  const helloTimer = setTimeout(() => ws.close(4000, 'hello timeout'), 5000);

  ws.on('message', (data, isBinary) => {
    if (isBinary) return ws.close(1003, 'text only');
    const text = data.toString();
    if (!joined) {
      let hello;
      try {
        hello = JSON.parse(text);
      } catch {
        return ws.close(4001, 'bad hello');
      }
      if (hello?.t !== 'hello') return ws.close(4001, 'bad hello');
      clearTimeout(helloTimer);
      joined = true;
      room.join(ws, { user: ws.user, isAdmin: Boolean(ws.user.isAdmin) || isAdminKey(hello.adminKey) });
      return;
    }
    if (!room.handleMessage(ws, text)) ws.close(4008, 'too many messages');
  });

  ws.on('close', () => {
    clearTimeout(helloTimer);
    room.leave(ws);
  });
  ws.on('error', error => {
    console.warn(`[ws] Lỗi kết nối của ${ws.user?.name || '?'}: ${error.message}`);
    ws.terminate();
  });
});

// Drop connections that stopped answering (closed laptop, lost network…).
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      console.log(`[ws] ${ws.user?.name || '?'} không phản hồi, ngắt kết nối.`);
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);

server.listen(PORT, HOST, () => {
  console.log(`[server] Mindstead đang chạy: http://localhost:${PORT}`);
  console.log(`[server] Lưu thế giới tại: ${SAVE_FILE}`);
});

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log('\n[server] Đang tắt, lưu thế giới…');
  clearInterval(heartbeat);
  for (const ws of wss.clients) ws.close(1001, 'server restart');
  duels.stop();
  arenas.stop();
  friends.saveNow();
  await Promise.all([room.stop(),valleyRoom.stop()]);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
