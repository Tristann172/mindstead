// Kiểm thử link thách đấu ở Đấu Trường (server/arena-room.mjs) và khách không cần tài khoản (server/guests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newArenaBrain } from '../shared/arena-brain.mjs';
import { ArenaRooms, CHALLENGE_CODE_RE } from '../server/arena-room.mjs';
import { Guests, cleanGuestName } from '../server/guests.mjs';

function fakeSocket() {
  return { OPEN: 1, readyState: 1, sent: [], send(text) { this.sent.push(JSON.parse(text)); }, last(t) { return this.sent.filter(m => m.t === t).at(-1); } };
}
const user = (id, name) => ({ id, name });

test('khách: tạo, đọc lại bằng token, hết hạn; tên được làm sạch', () => {
  let now = 1000;
  const g = new Guests({ now: () => now });
  const { user: u, token, maxAge } = g.create('  Lan  ');
  assert.equal(u.name, 'Lan');
  assert.equal(u.isGuest, true);
  assert.ok(maxAge > 0);
  assert.equal(g.userForToken(token), u);
  assert.equal(g.userForToken('x'.repeat(30)), null);
  now += maxAge * 1000 + 1;
  assert.equal(g.userForToken(token), null, 'hết hạn');
  assert.match(cleanGuestName(''), /^Khách \d{4}$/);
  assert.match(cleanGuestName('<script>'), /^Khách \d{4}$/);
});

test('link thách đấu: khách đánh với bot của chủ link, chủ nhận kết quả, đổi mã thì link cũ hết dùng', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arena-chal-'));
  try {
    const base = newArenaBrain();
    const rooms = new ArenaRooms({ brains: { sword: base, boxer: base }, botsDir: dir });
    const an = user(1, 'An');
    const guest = { id: 'gabc', name: 'Lan', isGuest: true };

    // Chưa có bot thì chưa có link.
    assert.equal(rooms.myChallenge(an).code, null);
    rooms.createBot(an, { style: 'sword', name: 'Kiếm Nhỏ' });
    rooms.flushJobs();
    const mine = rooms.myChallenge(an);
    assert.match(mine.code, CHALLENGE_CODE_RE);
    assert.equal(mine.url, `/arena.html?thach=${mine.code}`);
    assert.equal(mine.bot.name, 'Kiếm Nhỏ');
    assert.equal(rooms.myChallenge(an).code, mine.code, 'mã giữ nguyên giữa các lần xem');

    // Thông tin link công khai.
    const info = rooms.challengeInfo(mine.code.toLowerCase());
    assert.equal(info.ok, true);
    assert.equal(info.bot.ownerName, 'An');
    assert.equal(rooms.challengeInfo('ZZZZZZZZ').ok, false);

    // Khách không vào được trận thường / hàng chờ.
    const wsBad = fakeSocket();
    rooms.join(wsBad, guest, { t: 'hello', style: 'boxer' });
    assert.ok(wsBad.last('error'));
    rooms.leave(wsBad);

    // Chủ đang mở Đấu Trường (đang chờ trận) để nhận báo ngay.
    const wsOwner = fakeSocket();
    rooms.join(wsOwner, an, { t: 'hello', style: 'sword', code: 'PHONGAN' });

    // Khách đánh qua link.
    const ws = fakeSocket();
    rooms.join(ws, guest, { t: 'hello', challenge: mine.code, style: 'boxer', weapon2: 'spear' });
    const start = ws.last('start');
    assert.ok(start, 'phải vào trận');
    const foe = start.state.fighters[1 - start.you.side];
    assert.equal(foe.name, 'Kiếm Nhỏ');
    const me = start.state.fighters[start.you.side];
    assert.deepEqual(me.unlocks, foe.unlocks, 'khách dùng chiêu như bot đối diện');
    const m = [...rooms.matches].at(-1);
    for (let i = 0; i < 60 && !m.state.finished; i++) { m.lastTick = performance.now() - 50; rooms.tick(); }
    rooms.handleMessage(ws, JSON.stringify({ t: 'forfeit' }));
    const fin = ws.last('finished');
    assert.equal(fin.progress, null, 'khách không có hồ sơ / kinh nghiệm');
    assert.equal(rooms.profiles.has('gabc'), false);

    const live = wsOwner.last('challengeResult');
    assert.ok(live, 'chủ đang online nhận kết quả ngay');
    assert.equal(live.result.foeName, 'Lan');
    assert.equal(live.result.guest, true);
    assert.equal(live.result.botWon, true, 'khách bỏ cuộc thì bot thắng');
    assert.equal(live.unseen, 1);

    let after = rooms.myChallenge(an);
    assert.equal(after.results.length, 1);
    assert.equal(after.unseen, 1);
    assert.deepEqual(after.totals, { plays: 1, botWins: 1, botLosses: 0, draws: 0 });
    assert.equal(rooms.botOf(1).rec.record.wins, 1, 'bot cũng được ghi thắng');
    rooms.seenChallenge(an);
    assert.equal(rooms.myChallenge(an).unseen, 0);

    // Chủ tự mở link của mình: không ghi vào nhật ký.
    const wsSelf = fakeSocket();
    rooms.join(wsSelf, an, { t: 'hello', challenge: mine.code, style: 'boxer' });
    rooms.handleMessage(wsSelf, JSON.stringify({ t: 'forfeit' }));
    assert.equal(rooms.myChallenge(an).totals.plays, 1);

    // Đọc lại từ ổ đĩa.
    const again = new ArenaRooms({ brains: { sword: base }, botsDir: dir });
    after = again.myChallenge(an);
    assert.equal(after.code, mine.code);
    assert.equal(after.results.length, 1);

    // Đổi mã: link cũ hết dùng, nhật ký giữ nguyên.
    const renewed = again.renewChallenge(an);
    assert.equal(renewed.ok, true);
    assert.notEqual(renewed.code, mine.code);
    assert.equal(again.challengeInfo(mine.code).ok, false);
    assert.equal(again.challengeInfo(renewed.code).ok, true);
    assert.equal(renewed.results.length, 1);
    const ws2 = fakeSocket();
    again.join(ws2, guest, { t: 'hello', challenge: mine.code, style: 'boxer' });
    assert.ok(ws2.last('error'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
