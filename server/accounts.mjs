// Player accounts and login sessions, stored in a small JSON file.
//
// - Passwords are hashed with scrypt and a random salt; the plain password is never stored.
// - A login creates a random session token that the browser keeps in an HttpOnly cookie.
//   Only a SHA-256 hash of the token is stored, so a leaked accounts file cannot be used to log in.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const SESSION_DAYS = 30;
const RESERVED_NAMES = ['an kha', 'phúc', 'lành', 'mộc', 'hòa', 'sen', 'thảo', 'khang', 'bình', 'admin', 'quản trị', 'server', 'hệ thống'];

export class AuthError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Trims, normalizes and checks a username. Returns { name, key }. */
export function checkUsername(raw) {
  if (typeof raw !== 'string') throw new AuthError(400, 'Thiếu tên đăng nhập.');
  const name = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 20) throw new AuthError(400, 'Tên đăng nhập dài 3–20 ký tự.');
  if (!/^[\p{L}\p{N}][\p{L}\p{N}_. -]*$/u.test(name)) {
    throw new AuthError(400, 'Tên chỉ gồm chữ, số, khoảng trắng và _ . -');
  }
  const key = name.toLocaleLowerCase('vi');
  if (RESERVED_NAMES.includes(key)) throw new AuthError(400, 'Tên này đã được dành riêng, hãy chọn tên khác.');
  return { name, key };
}

/** The lookup key of a name typed at login (reserved names allowed: the admin account uses one). */
function usernameKey(raw) {
  return typeof raw === 'string' ? raw.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi') : '';
}

function checkPassword(raw) {
  if (typeof raw !== 'string' || raw.length < 6) throw new AuthError(400, 'Mật khẩu cần ít nhất 6 ký tự.');
  if (raw.length > 128) throw new AuthError(400, 'Mật khẩu quá dài (tối đa 128 ký tự).');
  return raw;
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, SCRYPT.keylen, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const [kind, N, r, p, saltB64, hashB64] = String(stored).split('$');
  if (kind !== 'scrypt') return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
  return timingSafeEqual(actual, expected);
}

const tokenHash = token => createHash('sha256').update(token).digest('hex');

export class Accounts {
  constructor(file) {
    this.file = file;
    this.data = { nextId: 1, users: [], sessions: {} };
    this.writing = Promise.resolve();
    // Used when a username does not exist, so a failed login takes as long as a real one.
    this.dummyHash = null;
  }

  async load() {
    try {
      const data = JSON.parse(await readFile(this.file, 'utf8'));
      if (Array.isArray(data.users) && data.sessions && typeof data.sessions === 'object') this.data = data;
    } catch (error) {
      if (error.code !== 'ENOENT') throw new Error(`Không đọc được ${this.file}: ${error.message}`);
    }
    this.dummyHash = await hashPassword(randomBytes(12).toString('hex'));
    this.dropExpiredSessions();
    console.log(`[accounts] ${this.data.users.length} tài khoản`);
  }

  /** Writes are queued so two requests never write the file at the same time. */
  save() {
    this.writing = this.writing.then(async () => {
      await mkdir(dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      await writeFile(tmp, JSON.stringify(this.data));
      await rename(tmp, this.file);
    }).catch(error => console.error('[accounts] Lưu thất bại:', error.message));
    return this.writing;
  }

  dropExpiredSessions() {
    const now = Date.now();
    for (const [hash, s] of Object.entries(this.data.sessions)) {
      if (s.expiresAt <= now) delete this.data.sessions[hash];
    }
  }

  findByKey(key) {
    return this.data.users.find(u => u.key === key) || null;
  }

  findById(id) {
    return this.data.users.find(u => u.id === id) || null;
  }

  async register(rawName, rawPassword) {
    const { name, key } = checkUsername(rawName);
    const password = checkPassword(rawPassword);
    if (this.findByKey(key)) throw new AuthError(409, 'Tên này đã có người dùng.');
    const passHash = await hashPassword(password);
    // Checked again: another request may have taken the name while we were hashing.
    if (this.findByKey(key)) throw new AuthError(409, 'Tên này đã có người dùng.');
    const user = { id: this.data.nextId++, name, key, passHash, createdAt: new Date().toISOString() };
    this.data.users.push(user);
    await this.save();
    return user;
  }

  /**
   * Makes sure the admin account exists with this password. It has no character of its own:
   * it watches every player. Its name is reserved, so nobody can register it.
   */
  async ensureAdmin(rawName, password) {
    const name = String(rawName || 'admin').normalize('NFC').trim() || 'admin';
    const key = usernameKey(name);
    checkPassword(password);
    let user = this.findByKey(key);
    if (!user) {
      user = { id: this.data.nextId++, name, key, passHash: await hashPassword(password), isAdmin: true, createdAt: new Date().toISOString() };
      this.data.users.push(user);
      await this.save();
      return { user, created: true };
    }
    let changed = false;
    if (!user.isAdmin) { user.isAdmin = true; changed = true; }
    if (!(await verifyPassword(password, user.passHash))) { user.passHash = await hashPassword(password); changed = true; }
    if (changed) await this.save();
    return { user, created: false };
  }

  async login(rawName, rawPassword) {
    const key = usernameKey(rawName);
    const user = key ? this.findByKey(key) : null;
    const password = typeof rawPassword === 'string' ? rawPassword.slice(0, 128) : '';
    const ok = await verifyPassword(password, user ? user.passHash : this.dummyHash);
    if (!user || !ok) throw new AuthError(401, 'Sai tên đăng nhập hoặc mật khẩu.');
    return user;
  }

  async createSession(userId) {
    const token = randomBytes(32).toString('base64url');
    this.dropExpiredSessions();
    this.data.sessions[tokenHash(token)] = { userId, expiresAt: Date.now() + SESSION_DAYS * 86_400_000 };
    await this.save();
    return { token, maxAge: SESSION_DAYS * 86_400 };
  }

  userForToken(token) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    const session = this.data.sessions[tokenHash(token)];
    if (!session || session.expiresAt <= Date.now()) return null;
    return this.findById(session.userId);
  }

  async revoke(token) {
    if (typeof token !== 'string') return;
    const hash = tokenHash(token);
    if (this.data.sessions[hash]) {
      delete this.data.sessions[hash];
      await this.save();
    }
  }
}

/**
 * Counts events per key (an IP, or an IP + username) inside a time window.
 * Used to slow down password guessing without blocking a whole classroom behind one IP.
 */
export class AttemptLimiter {
  constructor({ max, windowMs }) {
    this.max = max;
    this.windowMs = windowMs;
    this.hits = new Map();
  }

  recent(key) {
    const now = Date.now();
    const list = (this.hits.get(key) || []).filter(t => now - t < this.windowMs);
    if (list.length) this.hits.set(key, list);
    else this.hits.delete(key);
    return list;
  }

  /** Seconds to wait before another attempt is allowed, or 0. Does not count anything. */
  waitFor(key) {
    const list = this.recent(key);
    return list.length >= this.max ? Math.ceil((this.windowMs - (Date.now() - list[0])) / 1000) : 0;
  }

  hit(key) {
    const list = this.recent(key);
    list.push(Date.now());
    this.hits.set(key, list);
    if (this.hits.size > 50_000) this.hits.clear(); // memory guard
  }
}
