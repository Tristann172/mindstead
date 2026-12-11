// Khách: người mở link thách đấu mà chưa có tài khoản. Chỉ giữ trong bộ nhớ (máy chủ khởi động lại thì mất),
// chỉ vào được Đấu Trường để đánh trận thách đấu (xem server/arena-room.mjs). Không lưu hồ sơ, không có bot.
import { createHash, randomBytes } from 'node:crypto';

export const GUEST_COOKIE = 'ms_guest';
export const GUEST_HOURS = 24;
const MAX_GUESTS = 5000;

const tokenHash = token => createHash('sha256').update(token).digest('hex');

/** Tên khách: 2–20 ký tự chữ / số / khoảng trắng; sai hoặc trống thì "Khách ####". */
export function cleanGuestName(raw) {
  const name = typeof raw === 'string' ? raw.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 20) : '';
  if (name.length >= 2 && /^[\p{L}\p{N}][\p{L}\p{N}_. -]*$/u.test(name)) return name;
  return `Khách ${String(Math.floor(1000 + Math.random() * 9000))}`;
}

export class Guests {
  constructor({ now = () => Date.now() } = {}) {
    this.now = now;
    this.byHash = new Map(); // băm token → { user, expiresAt }
  }

  /** Tạo khách mới. Trả về { user, token, maxAge (giây) }. */
  create(rawName) {
    this.dropExpired();
    if (this.byHash.size >= MAX_GUESTS) {
      // Bỏ khách cũ nhất để không phình bộ nhớ.
      const oldest = this.byHash.keys().next().value;
      this.byHash.delete(oldest);
    }
    const token = randomBytes(24).toString('base64url');
    const user = { id: `g${randomBytes(6).toString('hex')}`, name: cleanGuestName(rawName), isGuest: true };
    this.byHash.set(tokenHash(token), { user, expiresAt: this.now() + GUEST_HOURS * 3_600_000 });
    return { user, token, maxAge: GUEST_HOURS * 3600 };
  }

  userForToken(token) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    const g = this.byHash.get(tokenHash(token));
    if (!g) return null;
    if (g.expiresAt <= this.now()) { this.byHash.delete(tokenHash(token)); return null; }
    return g.user;
  }

  dropExpired() {
    const now = this.now();
    for (const [h, g] of this.byHash) if (g.expiresAt <= now) this.byHash.delete(h);
  }
}
