// Kiểm thử phòng Đấu Trường Cổ Vật trên máy chủ (server/arena-room.mjs) bằng socket giả.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaRooms } from '../server/arena-room.mjs';
import { newArenaBrain } from '../shared/arena-brain.mjs';

function fakeSocket() {
  return { OPEN: 1, readyState: 1, sent: [], send(text) { this.sent.push(JSON.parse(text)); }, last(t) { return this.sent.filter(m => m.t === t).at(-1); } };
}
const user = (id, name) => ({ id, name });

test('phòng đấu trường: đấu với máy, gửi điều khiển, bật não đánh thay, bỏ cuộc', () => {
  const rooms = new ArenaRooms({ brains: { boxer: newArenaBrain() } });
  const ws = fakeSocket();
  rooms.join(ws, user(1, 'An'), { t: 'hello', style: 'sword', map: 'loi-dai-gio', vsBot: true, botStyle: 'boxer' });
  const start = ws.last('start');
  assert.ok(start, 'phải có tin start');
  const side = start.you.side;
  assert.equal(start.state.map, 'loi-dai-gio');
  assert.equal(start.state.fighters[side].style, 'sword');
  assert.equal(start.state.fighters[1 - side].style, 'boxer');
  assert.equal(start.info.styles.length, 4);

  assert.equal(rooms.handleMessage(ws, JSON.stringify({ t: 'input', mx: 1, mz: 0, act: 'light' })), true);
  for (let i = 0; i < 20; i++) rooms.tick();
  rooms.broadcastAll();
  const st = ws.last('state');
  assert.ok(st);
  assert.equal(st.state.ai[1 - side] !== null, true, 'máy phải có việc đang làm');

  rooms.handleMessage(ws, JSON.stringify({ t: 'auto', enabled: true }));
  assert.equal(ws.last('auto').enabled, true);
  rooms.handleMessage(ws, JSON.stringify({ t: 'input', mx: 0, mz: 1 }));
  assert.equal(ws.last('auto').enabled, false, 'tự bấm thì tắt đánh thay');

  rooms.handleMessage(ws, JSON.stringify({ t: 'forfeit' }));
  const fin = ws.last('finished');
  assert.equal(fin.winner, 1 - side);
  assert.equal(fin.reason, 'forfeit');
});

test('phòng đấu trường: ghép hai người theo mã phòng và theo hàng chờ cùng bản đồ', () => {
  const rooms = new ArenaRooms();
  const a = fakeSocket(), b = fakeSocket();
  rooms.join(a, user(1, 'An'), { style: 'archer', code: 'abc12' });
  assert.equal(a.last('waiting').code, 'ABC12');
  rooms.join(b, user(2, 'Bình'), { style: 'wrestler', code: 'ABC12' });
  assert.ok(a.last('start') && b.last('start'));
  assert.notEqual(a.last('start').you.side, b.last('start').you.side);

  const c = fakeSocket(), d = fakeSocket(), e = fakeSocket();
  rooms.join(c, user(3, 'Chi'), { style: 'boxer', map: 'san-dinh' });
  rooms.join(d, user(4, 'Dũng'), { style: 'boxer', map: 'loi-dai-gio' });
  assert.ok(!c.last('start') && !d.last('start'), 'khác bản đồ thì chưa ghép');
  rooms.join(e, user(5, 'Én'), { style: 'sword', map: 'san-dinh' });
  assert.ok(c.last('start') && e.last('start'));

  // Một người thoát: người kia thắng.
  rooms.leave(c);
  assert.equal(e.last('opponentLeft')?.t, 'opponentLeft');
  assert.equal(e.last('finished').winner, e.last('start').you.side);
  assert.equal(rooms.getInfo().styles.length, 4);
});
