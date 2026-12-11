// Bạn bè: gửi lời mời kết bạn (bên kia đồng ý mới thành bạn), xem bạn nào đang online / ở đâu, mời bạn vào trận.
//
// Chỉ tài khoản thật (không phải khách, không phải quản trị) mới kết bạn được. Chỉ BẠN BÈ mới thấy mình online
// và mời được mình. Dữ liệu lưu ở data/friends.json (danh sách bạn + lời mời kết bạn); lời mời vào trận chỉ
// giữ trong bộ nhớ (hết hạn sau INVITE_TTL_MS).
//
// API (xem server/index.mjs, cần đăng nhập):
//   GET  /api/friends?at=<nơi>      → overview(user): đồng thời báo "mình đang online ở <nơi>" (client gọi ~10 giây/lần)
//        nơi: 'menu' | 'village' | 'duel' | 'arena' (sai / thiếu thì 'menu')
//        trả về { friends, incoming, outgoing, invites, sentInvites, limits }
//          friends[i]     = { id, name, online, place, placeLabel, since }   (bạn online xếp trước)
//          incoming[i]    = { id, name, at }   người muốn kết bạn với mình
//          outgoing[i]    = { id, name, at }   mình đã gửi, chờ họ đồng ý
//          invites[i]     = { id, from: { id, name }, mode, modeLabel, map, code, at, expiresAt }   bạn mời mình vào trận
//          sentInvites[i] = { id, to: { id, name }, mode, modeLabel, map, code, at, expiresAt, status }  status: 'pending' | 'accepted' | 'declined' | 'expired'
//   POST /api/friends/request  { name }   gửi lời mời kết bạn theo tên đăng nhập (họ đã mời mình thì thành bạn luôn)
//   POST /api/friends/accept   { id }     đồng ý · /decline { id } từ chối · /cancel { id } rút lời mời đã gửi
//   POST /api/friends/remove   { id }     huỷ kết bạn
//   POST /api/friends/invite   { id, mode: 'arena' | 'duel', map? }  mời bạn (đang online) vào trận
//        → { ok, invite: { id, code, mode, map, url } }; người mời mở url (vào phòng theo mã và chờ)
//   POST /api/friends/invite/accept  { id }  → { ok, invite: { code, mode, map, url } }; người được mời mở url
//   POST /api/friends/invite/decline { id }  · /invite/cancel { id } (người mời rút lại)
// Vào trận: url = '/arena.html?moi=<mã>&map=<bản đồ>' hoặc '/duel.html?moi=<mã>'; client gửi hello { code: <mã> }
// như phòng tự đặt mã, hai người cùng mã thì vào cùng trận.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const FRIENDS_MAX = 100;
export const PENDING_MAX = 30; // lời mời kết bạn chờ (mỗi chiều) cho một người
export const ONLINE_MS = 35_000; // gọi GET /api/friends trong chừng này thì vẫn tính là online
export const INVITE_TTL_MS = 2 * 60_000;
export const REQUESTS_PER_HOUR = 30;
export const INVITES_PER_10_MIN = 20;
export const INVITE_MODES = { arena: 'Đấu Trường', duel: 'Đấu Làng' };
export const PLACE_LABELS = {
  'arena-match': 'Đang đánh ở Đấu Trường',
  'duel-match': 'Đang đấu ở Đấu Làng',
  arena: 'Ở Đấu Trường',
  duel: 'Ở Đấu Làng',
  village: 'Ở Làng',
  menu: 'Online',
};
const POLL_PLACES = new Set(['menu', 'village', 'duel', 'arena']);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ARENA_MAP_RE = /^[a-z0-9-]{1,24}$/;

export class FriendError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const sid = id => String(id);
const pairKey = (a, b) => (sid(a) < sid(b) ? `${sid(a)}|${sid(b)}` : `${sid(b)}|${sid(a)}`);
const nameKey = raw => (typeof raw === 'string' ? raw.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi') : '');

export class Friends {
  /**
   * opts.file: nơi lưu (không có thì chỉ giữ trong bộ nhớ).
   * opts.findById(id) / opts.findByName(nameKey): tra tài khoản ({ id, name, isAdmin? }).
   * opts.livePlaces(): Map id (chuỗi) → nơi đang có kết nối ('arena-match' | 'duel-match' | 'arena' | 'duel' | 'village').
   * opts.now(): giờ (test).
   */
  constructor(opts = {}) {
    this.file = opts.file || null;
    this.findById = opts.findById || (() => null);
    this.findByName = opts.findByName || (() => null);
    this.livePlaces = opts.livePlaces || (() => new Map());
    this.now = opts.now || (() => Date.now());
    this.pairs = new Map(); // pairKey → { a, b, since }
    this.requests = new Map(); // `${from}>${to}` → { from, to, at }
    this.seen = new Map(); // id → { at, place } lần gọi GET /api/friends gần nhất
    this.invites = new Map(); // id lời mời → { id, from, to, mode, map, code, at, expiresAt, status }
    this.hits = new Map(); // `${kind}:${id}` → [mốc giờ] (giới hạn số lần gửi)
    this.saveTimer = null;
    this.load();
  }

  // ---------- lưu / đọc ----------

  load() {
    if (!this.file || !existsSync(this.file)) return;
    try {
      const data = JSON.parse(readFileSync(this.file, 'utf8'));
      for (const p of data.pairs || []) {
        if (p && p.a != null && p.b != null && sid(p.a) !== sid(p.b)) this.pairs.set(pairKey(p.a, p.b), { a: sid(p.a), b: sid(p.b), since: Number(p.since) || 0 });
      }
      for (const r of data.requests || []) {
        if (r && r.from != null && r.to != null && sid(r.from) !== sid(r.to)) this.requests.set(`${sid(r.from)}>${sid(r.to)}`, { from: sid(r.from), to: sid(r.to), at: Number(r.at) || 0 });
      }
    } catch (error) {
      console.warn(`[friends] Không đọc được ${this.file}: ${error.message}`);
    }
  }

  saveNow() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    if (!this.file) return;
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      writeFileSync(tmp, JSON.stringify({ pairs: [...this.pairs.values()], requests: [...this.requests.values()] }));
      renameSync(tmp, this.file);
    } catch (error) {
      console.error('[friends] Lưu thất bại:', error.message);
    }
  }

  save() {
    if (!this.file || this.saveTimer) return;
    this.saveTimer = setTimeout(() => this.saveNow(), 500);
    this.saveTimer.unref?.();
  }

  // ---------- tra cứu ----------

  canUse(user) {
    return Boolean(user && !user.isGuest && !user.isAdmin);
  }

  mustUse(user) {
    if (!this.canUse(user)) throw new FriendError(403, 'Tài khoản này không kết bạn được.');
  }

  areFriends(a, b) {
    return this.pairs.has(pairKey(a, b));
  }

  friendIds(id) {
    const me = sid(id);
    const out = [];
    for (const p of this.pairs.values()) {
      if (p.a === me) out.push({ id: p.b, since: p.since });
      else if (p.b === me) out.push({ id: p.a, since: p.since });
    }
    return out;
  }

  countRequests(id, dir) {
    const me = sid(id);
    let n = 0;
    for (const r of this.requests.values()) if ((dir === 'from' ? r.from : r.to) === me) n++;
    return n;
  }

  /** Giới hạn số lần: ném lỗi 429 khi quá `max` lần trong `windowMs`. */
  limit(kind, id, max, windowMs) {
    const key = `${kind}:${sid(id)}`;
    const now = this.now();
    const list = (this.hits.get(key) || []).filter(t => now - t < windowMs);
    if (list.length >= max) {
      const wait = Math.ceil((windowMs - (now - list[0])) / 1000);
      throw new FriendError(429, `Gửi quá nhiều lần. Chờ ${wait} giây.`);
    }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 20_000) this.hits.clear();
  }

  /** Nơi một người đang ở, hoặc null nếu offline. */
  placeOf(id, live = this.livePlaces()) {
    const key = sid(id);
    const fromSocket = live.get(key);
    if (fromSocket) return fromSocket;
    const s = this.seen.get(key);
    return s && this.now() - s.at < ONLINE_MS ? s.place : null;
  }

  publicUser(id) {
    const u = this.findById(id);
    return u ? { id: u.id, name: u.name } : null;
  }

  // ---------- tổng quan ----------

  /** Gọi định kỳ từ client: ghi nhận online và trả về mọi thứ về bạn bè của mình. */
  overview(user, place) {
    this.mustUse(user);
    const me = sid(user.id);
    this.seen.set(me, { at: this.now(), place: POLL_PLACES.has(place) ? place : 'menu' });
    if (this.seen.size > 20_000) this.dropStaleSeen();
    this.dropExpiredInvites();
    const live = this.livePlaces();
    const friends = [];
    for (const f of this.friendIds(me)) {
      const u = this.publicUser(f.id);
      if (!u) continue;
      const p = this.placeOf(f.id, live);
      friends.push({ ...u, online: Boolean(p), place: p, placeLabel: p ? PLACE_LABELS[p] || 'Online' : 'Offline', since: f.since });
    }
    friends.sort((x, y) => Number(y.online) - Number(x.online) || x.name.localeCompare(y.name, 'vi'));
    const incoming = [];
    const outgoing = [];
    for (const r of this.requests.values()) {
      if (r.to === me) { const u = this.publicUser(r.from); if (u) incoming.push({ ...u, at: r.at }); }
      else if (r.from === me) { const u = this.publicUser(r.to); if (u) outgoing.push({ ...u, at: r.at }); }
    }
    incoming.sort((x, y) => y.at - x.at);
    outgoing.sort((x, y) => y.at - x.at);
    const invites = [];
    const sentInvites = [];
    const now = this.now();
    for (const inv of this.invites.values()) {
      const status = inv.status === 'pending' && now > inv.expiresAt ? 'expired' : inv.status;
      const base = { id: inv.id, mode: inv.mode, modeLabel: INVITE_MODES[inv.mode], map: inv.map, code: inv.code, at: inv.at, expiresAt: inv.expiresAt };
      if (inv.to === me && status === 'pending') {
        const u = this.publicUser(inv.from);
        if (u) invites.push({ ...base, from: u });
      } else if (inv.from === me) {
        const u = this.publicUser(inv.to);
        if (u) sentInvites.push({ ...base, to: u, status, url: inviteUrl(inv) });
      }
    }
    invites.sort((x, y) => y.at - x.at);
    sentInvites.sort((x, y) => y.at - x.at);
    return { me: { id: user.id, name: user.name }, friends, incoming, outgoing, invites, sentInvites, limits: { friends: FRIENDS_MAX, onlineMs: ONLINE_MS, inviteSeconds: INVITE_TTL_MS / 1000 } };
  }

  dropStaleSeen() {
    const now = this.now();
    for (const [id, s] of this.seen) if (now - s.at >= ONLINE_MS) this.seen.delete(id);
  }

  // ---------- kết bạn ----------

  /** Gửi lời mời kết bạn theo tên đăng nhập. Họ đã mời mình trước thì thành bạn luôn. */
  request(user, rawName) {
    this.mustUse(user);
    const key = nameKey(rawName);
    if (!key) throw new FriendError(400, 'Nhập tên người muốn kết bạn.');
    const other = this.findByName(key);
    if (!other || other.isAdmin) throw new FriendError(404, 'Không có ai tên này.');
    const me = sid(user.id);
    const them = sid(other.id);
    if (me === them) throw new FriendError(400, 'Không tự kết bạn với mình được.');
    if (this.areFriends(me, them)) throw new FriendError(409, `${other.name} đã là bạn của bạn.`);
    if (this.requests.has(`${me}>${them}`)) throw new FriendError(409, `Đã gửi lời mời cho ${other.name}, đang chờ họ đồng ý.`);
    if (this.requests.has(`${them}>${me}`)) {
      this.makeFriends(me, them);
      return { ok: true, friend: { id: other.id, name: other.name }, became: true, message: `${other.name} đã mời bạn trước, giờ hai người là bạn.` };
    }
    this.checkRoom(me, them);
    if (this.countRequests(me, 'from') >= PENDING_MAX) throw new FriendError(409, 'Bạn đang có quá nhiều lời mời chưa được trả lời. Rút bớt rồi gửi tiếp.');
    if (this.countRequests(them, 'to') >= PENDING_MAX) throw new FriendError(409, `${other.name} đang có quá nhiều lời mời chưa xem. Thử lại sau.`);
    this.limit('req', me, REQUESTS_PER_HOUR, 60 * 60_000);
    this.requests.set(`${me}>${them}`, { from: me, to: them, at: this.now() });
    this.save();
    return { ok: true, friend: { id: other.id, name: other.name }, became: false, message: `Đã gửi lời mời kết bạn cho ${other.name}.` };
  }

  checkRoom(me, them) {
    if (this.friendIds(me).length >= FRIENDS_MAX) throw new FriendError(409, `Danh sách bạn đã đủ ${FRIENDS_MAX} người.`);
    if (this.friendIds(them).length >= FRIENDS_MAX) throw new FriendError(409, `Danh sách bạn của người này đã đầy.`);
  }

  makeFriends(a, b) {
    this.checkRoom(a, b);
    this.requests.delete(`${a}>${b}`);
    this.requests.delete(`${b}>${a}`);
    this.pairs.set(pairKey(a, b), { a: sid(a), b: sid(b), since: this.now() });
    this.save();
  }

  accept(user, otherId) {
    this.mustUse(user);
    const me = sid(user.id);
    const them = sid(otherId);
    if (!this.requests.has(`${them}>${me}`)) throw new FriendError(404, 'Lời mời này không còn nữa.');
    const u = this.publicUser(them);
    if (!u) { this.requests.delete(`${them}>${me}`); this.save(); throw new FriendError(404, 'Tài khoản này không còn nữa.'); }
    this.makeFriends(me, them);
    return { ok: true, friend: u, message: `Bạn và ${u.name} giờ là bạn bè.` };
  }

  decline(user, otherId) {
    this.mustUse(user);
    const key = `${sid(otherId)}>${sid(user.id)}`;
    if (!this.requests.delete(key)) throw new FriendError(404, 'Lời mời này không còn nữa.');
    this.save();
    return { ok: true };
  }

  cancel(user, otherId) {
    this.mustUse(user);
    const key = `${sid(user.id)}>${sid(otherId)}`;
    if (!this.requests.delete(key)) throw new FriendError(404, 'Lời mời này không còn nữa.');
    this.save();
    return { ok: true };
  }

  remove(user, otherId) {
    this.mustUse(user);
    const me = sid(user.id);
    const them = sid(otherId);
    if (!this.pairs.delete(pairKey(me, them))) throw new FriendError(404, 'Người này không có trong danh sách bạn.');
    // Lời mời vào trận giữa hai người cũng bỏ luôn.
    for (const [id, inv] of this.invites) {
      if ((inv.from === me && inv.to === them) || (inv.from === them && inv.to === me)) this.invites.delete(id);
    }
    this.save();
    return { ok: true };
  }

  // ---------- mời vào trận ----------

  dropExpiredInvites() {
    const now = this.now();
    for (const [id, inv] of this.invites) {
      // Giữ thêm một lúc sau khi hết hạn / được trả lời để người mời kịp thấy kết quả.
      if (now > inv.expiresAt + 30_000) this.invites.delete(id);
    }
  }

  newCode() {
    for (let i = 0; i < 20; i++) {
      let code = 'B';
      for (const b of randomBytes(7)) code += CODE_CHARS[b % CODE_CHARS.length];
      if (![...this.invites.values()].some(inv => inv.code === code)) return code;
    }
    return `B${this.now().toString(36).slice(-7).toUpperCase()}`;
  }

  invite(user, otherId, { mode, map } = {}) {
    this.mustUse(user);
    const me = sid(user.id);
    const them = sid(otherId);
    if (!INVITE_MODES[mode]) throw new FriendError(400, 'Chọn chế độ: Đấu Trường hoặc Đấu Làng.');
    if (!this.areFriends(me, them)) throw new FriendError(403, 'Chỉ mời được bạn bè.');
    const u = this.publicUser(them);
    if (!u) throw new FriendError(404, 'Tài khoản này không còn nữa.');
    const place = this.placeOf(them);
    if (!place) throw new FriendError(409, `${u.name} đang offline.`);
    this.dropExpiredInvites();
    const now = this.now();
    // Mời lại cùng một người: thay lời mời cũ còn chờ.
    for (const [id, inv] of this.invites) if (inv.from === me && inv.to === them && inv.status === 'pending') this.invites.delete(id);
    this.limit('inv', me, INVITES_PER_10_MIN, 10 * 60_000);
    const inv = {
      id: randomBytes(6).toString('base64url'), from: me, to: them, mode,
      map: mode === 'arena' && typeof map === 'string' && ARENA_MAP_RE.test(map) ? map : null,
      code: this.newCode(), at: now, expiresAt: now + INVITE_TTL_MS, status: 'pending',
    };
    this.invites.set(inv.id, inv);
    const busy = place === 'arena-match' || place === 'duel-match';
    return {
      ok: true,
      invite: { id: inv.id, code: inv.code, mode, map: inv.map, url: inviteUrl(inv), expiresAt: inv.expiresAt },
      message: busy ? `Đã mời ${u.name}. Họ đang trong trận, có thể phải chờ họ đánh xong.` : `Đã mời ${u.name}, đang chờ họ vào.`,
    };
  }

  pendingInviteFor(user, inviteId) {
    const inv = this.invites.get(String(inviteId || ''));
    if (!inv || inv.to !== sid(user.id) || inv.status !== 'pending' || this.now() > inv.expiresAt) throw new FriendError(404, 'Lời mời này đã hết hạn.');
    return inv;
  }

  acceptInvite(user, inviteId) {
    this.mustUse(user);
    const inv = this.pendingInviteFor(user, inviteId);
    inv.status = 'accepted';
    return { ok: true, invite: { id: inv.id, code: inv.code, mode: inv.mode, map: inv.map, url: inviteUrl(inv), from: this.publicUser(inv.from) } };
  }

  declineInvite(user, inviteId) {
    this.mustUse(user);
    const inv = this.pendingInviteFor(user, inviteId);
    inv.status = 'declined';
    return { ok: true };
  }

  cancelInvite(user, inviteId) {
    this.mustUse(user);
    const inv = this.invites.get(String(inviteId || ''));
    if (!inv || inv.from !== sid(user.id)) throw new FriendError(404, 'Lời mời này không còn nữa.');
    this.invites.delete(inv.id);
    return { ok: true };
  }
}

export function inviteUrl(inv) {
  if (inv.mode === 'duel') return `/duel.html?moi=${inv.code}`;
  return `/arena.html?moi=${inv.code}${inv.map ? `&map=${inv.map}` : ''}`;
}
