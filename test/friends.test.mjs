// Kiểm thử bạn bè (server/friends.mjs): lời mời kết bạn cần đồng ý, ai online, mời vào trận, lưu lại sau khi khởi động lại.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Friends, FriendError, ONLINE_MS, INVITE_TTL_MS, PENDING_MAX } from '../server/friends.mjs';

function setup(extra = {}) {
  const users = [
    { id: 1, name: 'An', key: 'an' },
    { id: 2, name: 'Bình Minh', key: 'bình minh' },
    { id: 3, name: 'Chi', key: 'chi' },
    { id: 9, name: 'admin', key: 'admin', isAdmin: true },
  ];
  let now = 1_000_000;
  const live = new Map();
  const f = new Friends({
    findById: id => users.find(u => String(u.id) === String(id)) || null,
    findByName: key => users.find(u => u.key === key) || null,
    livePlaces: () => live,
    now: () => now,
    ...extra,
  });
  const [an, binh, chi, admin] = users;
  return { f, users, an, binh, chi, admin, live, tick: ms => { now += ms; } };
}

const throwsStatus = (fn, status) => assert.throws(fn, e => e instanceof FriendError && e.status === status);

test('kết bạn: gửi lời mời theo tên, bên kia phải đồng ý mới thành bạn', () => {
  const { f, an, binh } = setup();
  const r = f.request(an, '  bình   MINH ');
  assert.equal(r.became, false);
  assert.equal(f.areFriends(1, 2), false, 'chưa đồng ý thì chưa là bạn');
  assert.deepEqual(f.overview(an).outgoing.map(x => x.name), ['Bình Minh']);
  assert.deepEqual(f.overview(binh).incoming.map(x => x.name), ['An']);
  assert.equal(f.overview(binh).friends.length, 0);

  throwsStatus(() => f.request(an, 'Bình Minh'), 409); // gửi lại
  f.accept(binh, 1);
  assert.equal(f.areFriends(1, 2), true);
  assert.equal(f.overview(an).outgoing.length, 0);
  assert.equal(f.overview(binh).incoming.length, 0);
  assert.deepEqual(f.overview(an).friends.map(x => x.name), ['Bình Minh']);
  throwsStatus(() => f.request(an, 'bình minh'), 409); // đã là bạn
});

test('kết bạn: từ chối, rút lời mời, hai bên cùng mời thì thành bạn luôn, huỷ kết bạn', () => {
  const { f, an, binh, chi } = setup();
  f.request(an, 'chi');
  f.decline(chi, 1);
  assert.equal(f.overview(an).outgoing.length, 0);
  throwsStatus(() => f.accept(chi, 1), 404);

  f.request(an, 'chi');
  f.cancel(an, 3);
  assert.equal(f.overview(chi).incoming.length, 0);

  f.request(binh, 'an');
  const r = f.request(an, 'Bình Minh');
  assert.equal(r.became, true);
  assert.equal(f.areFriends(1, 2), true);

  f.remove(binh, 1);
  assert.equal(f.areFriends(1, 2), false);
  throwsStatus(() => f.remove(binh, 1), 404);
});

test('kết bạn: tên sai, tự kết bạn, khách và quản trị bị chặn', () => {
  const { f, an, admin } = setup();
  throwsStatus(() => f.request(an, 'không có'), 404);
  throwsStatus(() => f.request(an, ''), 400);
  throwsStatus(() => f.request(an, 'An'), 400);
  throwsStatus(() => f.request(an, 'admin'), 404);
  throwsStatus(() => f.request(admin, 'an'), 403);
  throwsStatus(() => f.overview({ id: 'g1', name: 'Lan', isGuest: true }), 403);
});

test('kết bạn: giới hạn lời mời chờ và số lần gửi', () => {
  const users = [{ id: 1, name: 'An', key: 'an' }];
  for (let i = 0; i < PENDING_MAX + 2; i++) users.push({ id: 100 + i, name: `Người ${i}`, key: `người ${i}` });
  const f = new Friends({ findById: id => users.find(u => String(u.id) === String(id)), findByName: k => users.find(u => u.key === k) });
  let err = null;
  for (let i = 0; i < PENDING_MAX + 1 && !err; i++) {
    try { f.request(users[0], `người ${i}`); } catch (e) { err = e; }
  }
  assert.ok(err instanceof FriendError, 'phải bị chặn trước khi gửi quá giới hạn');
  assert.ok(err.status === 409 || err.status === 429);
});

test('online: chỉ bạn bè thấy, nhờ kết nối đang mở hoặc vừa hỏi danh sách; hết hạn thì offline', () => {
  const { f, an, binh, chi, live, tick } = setup();
  f.request(an, 'bình minh');
  f.accept(binh, 1);
  f.request(an, 'chi');
  f.accept(chi, 1);

  let list = f.overview(an).friends;
  // Bình Minh và Chi vừa gọi overview khi accept? Không: accept không ghi online. Chưa ai online.
  assert.ok(list.every(x => !x.online));

  f.overview(chi, 'village');
  live.set('2', 'arena-match');
  list = f.overview(an).friends;
  assert.equal(list[0].online, true);
  const byName = Object.fromEntries(list.map(x => [x.name, x]));
  assert.equal(byName['Bình Minh'].place, 'arena-match');
  assert.match(byName['Bình Minh'].placeLabel, /Đấu Trường/);
  assert.equal(byName.Chi.place, 'village');

  live.clear();
  tick(ONLINE_MS + 1);
  list = f.overview(an).friends;
  assert.ok(list.every(x => !x.online && x.placeLabel === 'Offline'));
});

test('mời vào trận: chỉ mời bạn đang online, bạn nhận / từ chối, người mời thấy kết quả, hết hạn', () => {
  const { f, an, binh, chi, tick } = setup();
  f.request(an, 'bình minh');
  f.accept(binh, 1);

  throwsStatus(() => f.invite(an, 3, { mode: 'arena' }), 403); // chưa là bạn
  throwsStatus(() => f.invite(an, 2, { mode: 'arena' }), 409); // offline
  f.overview(binh, 'menu');
  throwsStatus(() => f.invite(an, 2, { mode: 'cờ vua' }), 400);

  const sent = f.invite(an, 2, { mode: 'arena', map: 'loi-dai-gio' });
  assert.match(sent.invite.code, /^[A-Z0-9]{8}$/);
  assert.equal(sent.invite.url, `/arena.html?moi=${sent.invite.code}&map=loi-dai-gio`);

  const inbox = f.overview(binh).invites;
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].from.name, 'An');
  assert.equal(inbox[0].modeLabel, 'Đấu Trường');
  assert.equal(f.overview(chi).invites.length, 0, 'người khác không thấy');

  throwsStatus(() => f.acceptInvite(chi, inbox[0].id), 404);
  const acc = f.acceptInvite(binh, inbox[0].id);
  assert.equal(acc.invite.code, sent.invite.code, 'hai người cùng mã phòng');
  assert.equal(f.overview(an).sentInvites[0].status, 'accepted');
  assert.equal(f.overview(binh).invites.length, 0);
  throwsStatus(() => f.acceptInvite(binh, inbox[0].id), 404);

  // Mời Đấu Làng rồi bị từ chối.
  const d = f.invite(an, 2, { mode: 'duel' });
  assert.equal(d.invite.url, `/duel.html?moi=${d.invite.code}`);
  f.declineInvite(binh, d.invite.id);
  assert.equal(f.overview(an).sentInvites.find(x => x.id === d.invite.id).status, 'declined');

  // Hết hạn.
  const e = f.invite(an, 2, { mode: 'arena' });
  tick(INVITE_TTL_MS + 1);
  f.overview(binh);
  throwsStatus(() => f.acceptInvite(binh, e.invite.id), 404);
  assert.equal(f.overview(binh).invites.length, 0);

  // Mời lại cùng người thì thay lời mời cũ; người mời rút lại được.
  const g1 = f.invite(an, 2, { mode: 'arena' });
  const g2 = f.invite(an, 2, { mode: 'arena' });
  assert.deepEqual(f.overview(binh).invites.map(x => x.id), [g2.invite.id]);
  assert.notEqual(g1.invite.id, g2.invite.id);
  f.cancelInvite(an, g2.invite.id);
  assert.equal(f.overview(binh).invites.length, 0);

  // Huỷ kết bạn thì lời mời vào trận cũng mất.
  const h = f.invite(an, 2, { mode: 'arena' });
  f.remove(an, 2);
  throwsStatus(() => f.acceptInvite(binh, h.invite.id), 404);
});

test('lưu lại: bạn bè và lời mời kết bạn còn sau khi khởi động lại', () => {
  const dir = mkdtempSync(join(tmpdir(), 'friends-'));
  try {
    const file = join(dir, 'friends.json');
    const a = setup({ file });
    a.f.request(a.an, 'bình minh');
    a.f.accept(a.binh, 1);
    a.f.request(a.an, 'chi');
    a.f.saveNow();
    const b = setup({ file });
    assert.equal(b.f.areFriends(1, 2), true);
    assert.deepEqual(b.f.overview(b.chi).incoming.map(x => x.name), ['An']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
