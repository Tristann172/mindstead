// Chế độ Đấu Làng (1 đấu 1): bản đồ công bằng, luật cơ bản, và trận máy-đấu-máy kết thúc trong khoảng 20 phút.
// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../shared/duel.mjs';

function play(seed, a = 'balanced', b = 'balanced') {
  const state = D.createDuel({ players: [{ name: 'A', bot: true }, { name: 'B', bot: true }], seed });
  // Mỗi máy "phản xạ" sau một khoảng ngẫu nhiên 0,15–0,45 giây, để hai máy giống nhau không chơi y hệt nhau.
  let r = seed * 2654435761 >>> 0;
  const rand = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  const next = [0, 0];
  while (!state.finished && state.time < D.MATCH_SECONDS + 1) {
    for (const k of [0, 1]) {
      next[k] -= D.TICK_SECONDS;
      if (next[k] <= 0) { D.botThink(state, k, k ? b : a); next[k] = 0.15 + rand() * 0.3; }
    }
    D.stepDuel(state, D.TICK_SECONDS);
  }
  return state;
}

const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function summary(t, label, results) {
  const avg = f => (results.reduce((s, r) => s + f(r), 0) / results.length).toFixed(1);
  const wins = [0, 1].map(k => results.filter(r => r.winner === k).length);
  t.diagnostic(`${label}: thắng A ${wins[0]} · B ${wins[1]} · hoà ${results.length - wins[0] - wins[1]} · thời lượng TB ${fmt(results.reduce((s, r) => s + r.time, 0) / results.length)} (${results.map(r => fmt(r.time)).join(' ')})`);
  for (const k of [0, 1]) {
    t.diagnostic(`  ${k ? 'B' : 'A'}: Uy tín ${avg(r => r.teams[k].score)} · nhà ${avg(r => r.teams[k].house)} · cổ vật ${avg(r => r.teams[k].stats.relics)} · tháp ${avg(r => r.teams[k].stats.towerPoints)} · trộm ${avg(r => r.teams[k].stats.raids)} · gục ${avg(r => r.teams[k].stats.downs)} · bẫy ${avg(r => r.teams[k].stats.traps)}/dính ${avg(r => r.teams[k].stats.snares)} · bị sói cắn ${avg(r => r.teams[k].stats.wolfBites)} · dụ sói ${avg(r => r.teams[k].stats.lures)}`);
  }
  t.diagnostic(`  lý do: ${results.map(r => r.reason).join(' | ')}`);
}

test('bản đồ đối xứng tâm: mỗi điểm tài nguyên của đội 0 có điểm tương ứng của đội 1', () => {
  const key = n => `${n.kind}:${n.x},${n.z}`;
  const all = new Set(D.DUEL_NODES.map(key));
  for (const n of D.DUEL_NODES) assert.ok(all.has(`${n.kind}:${-n.x || 0},${-n.z || 0}`), `thiếu điểm đối xứng cho ${n.id}`);
  const [b0, b1] = D.DUEL_MAP.bases;
  assert.equal(b0.x, -b1.x);
  for (const r of D.DUEL_MAP.rocks) assert.ok(D.DUEL_MAP.rocks.some(o => o.x === -r.x && o.z === -r.z));
  for (const n of D.DUEL_NODES) assert.ok(D.canWalkDuel(n.x + (n.x > 0 ? 1.5 : -1.5), n.z) || D.canWalkDuel(n.x, n.z + 1.5), `${n.id} không tới được`);
});

test('suối chỉ qua được ở cầu', () => {
  assert.equal(D.canWalkDuel(0, 12), false);
  assert.equal(D.canWalkDuel(0, 0), true);
  assert.equal(D.canWalkDuel(0, -24), true);
  assert.equal(D.canWalkDuel(60, 0), false);
});

test('xây nhà trừ vật liệu và cộng Uy tín', () => {
  const s = D.createDuel({ seed: 7 });
  assert.equal(D.build(s, 0), false);
  s.teams[0].stock.wood = 8;
  assert.equal(D.build(s, 0), true);
  assert.equal(s.teams[0].house, 1);
  assert.equal(s.teams[0].stock.wood, 0);
  assert.equal(s.teams[0].score, D.HOUSE_LEVELS[0].points);
});

test('lệnh từ client được kiểm tra', () => {
  assert.equal(D.sanitizeDuelCommand({ type: 'order', slot: 3, order: 'wood' }), null);
  assert.equal(D.sanitizeDuelCommand({ type: 'order', slot: 1, order: 'bay' }), null);
  assert.deepEqual(D.sanitizeDuelCommand({ type: 'input', mx: 5, mz: -0.5 }), { type: 'input', mx: 1, mz: -0.5 });
  assert.equal(D.sanitizeDuelCommand({ type: 'input', mx: 'x', mz: 0 }), null);
});

test('lẻn vào trại trống lấy được đồ, có người canh thì không', () => {
  const s = D.createDuel({ seed: 3 });
  const hero = s.units.find(u => u.team === 0 && u.role === 'hero');
  const base1 = D.DUEL_MAP.bases[1];
  for (const u of s.units) if (u.team === 1) { u.x = 0; u.z = 0; }
  hero.x = base1.x - 1; hero.z = base1.z;
  const before = s.teams[1].stock.food + s.teams[1].stock.water + s.teams[1].stock.wood;
  for (let i = 0; i < 80; i++) D.stepDuel(s, D.TICK_SECONDS);
  const after = s.teams[1].stock.food + s.teams[1].stock.water + s.teams[1].stock.wood;
  assert.ok(after < before, 'không lấy được gì');
  const guard = s.units.find(u => u.team === 1 && u.slot === 1);
  guard.x = base1.x; guard.z = base1.z; guard.order = 'guard';
  const mid = s.teams[1].stock.food + s.teams[1].stock.water + s.teams[1].stock.wood;
  for (let i = 0; i < 80; i++) D.stepDuel(s, D.TICK_SECONDS);
  assert.equal(s.teams[1].stock.food + s.teams[1].stock.water + s.teams[1].stock.wood, mid);
});

test('sói ra lúc đêm, cắn người đi lẻ, không vào gần lửa, về hang lúc sáng', () => {
  const s = D.createDuel({ seed: 11 });
  s.time = D.DAY_LENGTH * D.NIGHT_FROM - 0.01;
  s.night = false;
  const hero = s.units.find(u => u.team === 0 && u.role === 'hero');
  hero.x = -4; hero.z = -38; // ngay gần hang Bắc, một mình
  D.stepDuel(s, D.TICK_SECONDS);
  assert.ok(s.night && s.wolves.length >= 2, 'sói chưa ra');
  const before = hero.health;
  for (let i = 0; i < 60 && !hero.bitten; i++) D.stepDuel(s, D.TICK_SECONDS);
  assert.ok(hero.health < before, 'sói không cắn');
  // Thủ lĩnh chạy thẳng thì thoát được.
  hero.input = { mx: 0, mz: 1 };
  const bites = s.teams[0].stats.wolfBites;
  for (let i = 0; i < 100; i++) D.stepDuel(s, D.TICK_SECONDS);
  assert.ok(s.teams[0].stats.wolfBites - bites <= 2, 'Thủ lĩnh không chạy thoát được sói');
  // Người ở gần lửa trại thì an toàn.
  for (const u of s.units) { const b = D.DUEL_MAP.bases[u.team]; u.x = b.x; u.z = b.z; u.input = { mx: 0, mz: 0 }; }
  for (let i = 0; i < 400; i++) D.stepDuel(s, D.TICK_SECONDS);
  for (const w of s.wolves) for (const b of D.DUEL_MAP.bases) assert.ok(Math.hypot(w.x - b.x, w.z - b.z) > b.fireRadius, 'sói vào gần lửa');
  // Sáng ra sói về hang.
  s.time = D.DAY_LENGTH - 0.01;
  for (let i = 0; i < 400; i++) D.stepDuel(s, D.TICK_SECONDS);
  assert.equal(s.wolves.length, 0);
});

test('bẫy giữ chân đối thủ, đồng đội đi qua không sao, đối thủ không nhìn thấy bẫy', () => {
  const s = D.createDuel({ seed: 5, players: [{ name: 'A', card: 'woodcutter' }, { name: 'B', card: 'forager' }] });
  s.teams[0].stock.wood = 10;
  const h0 = s.units.find(u => u.team === 0 && u.role === 'hero');
  h0.x = -6; h0.z = 0;
  assert.equal(D.applyDuelCommand(s, 0, { type: 'trap' }).ok, true);
  assert.equal(s.teams[0].stock.wood, 10 - (D.TRAP.cost - 1), 'Tiều phu đặt bẫy rẻ hơn 1 gỗ');
  assert.equal(D.duelPublicState(s, 1).traps.length, 0);
  assert.equal(D.duelPublicState(s, 0).traps.length, 1);
  assert.equal(D.duelPublicState(s, null).traps.length, 0);
  h0.x = -10; h0.z = 0;
  const h1 = s.units.find(u => u.team === 1 && u.role === 'hero');
  h1.x = -6; h1.z = 0.5; h1.input = { mx: -1, mz: 0 };
  D.stepDuel(s, D.TICK_SECONDS);
  assert.ok(h1.snared > 0, 'đối thủ không dính bẫy');
  const x = h1.x;
  for (let i = 0; i < 20; i++) D.stepDuel(s, D.TICK_SECONDS);
  assert.equal(h1.x, x, 'dính bẫy mà vẫn đi được');
  assert.equal(s.traps.length, 0);
  assert.equal(s.teams[0].stats.snares, 1);
});

test('rào cầu chặn đối thủ nhưng không chặn đội mình', () => {
  const s = D.createDuel({ seed: 9, players: [{ name: 'A', card: 'scout' }, { name: 'B', card: 'scout' }] });
  const h0 = s.units.find(u => u.team === 0 && u.role === 'hero');
  const h1 = s.units.find(u => u.team === 1 && u.role === 'hero');
  h0.x = -5; h0.z = 0;
  assert.equal(D.applyDuelCommand(s, 0, { type: 'barricade' }).ok, false, 'chưa có gỗ');
  s.teams[0].stock.wood = 10;
  assert.equal(D.applyDuelCommand(s, 0, { type: 'barricade' }).ok, true);
  assert.equal(D.applyDuelCommand(s, 0, { type: 'barricade' }).ok, false, 'đang chờ hồi');
  h1.x = 5; h1.z = 0; h1.input = { mx: -1, mz: 0 };
  h0.input = { mx: 1, mz: 0 };
  for (let i = 0; i < 40; i++) D.stepDuel(s, D.TICK_SECONDS);
  assert.ok(h1.x > D.DUEL_MAP.river.halfWidth, 'đối thủ vẫn qua được cầu bị rào');
  assert.ok(h0.x > 0, 'đội mình bị chính rào của mình chặn');
  for (let i = 0; i < (D.BARRICADE.seconds + 1) / D.TICK_SECONDS; i++) D.stepDuel(s, D.TICK_SECONDS);
  assert.equal(s.barricades.length, 0);
});

test('thẻ nghề áp cho cả đội; thẻ không hợp lệ thì bốc ngẫu nhiên', () => {
  const s = D.createDuel({ seed: 2, players: [{ name: 'A', card: 'scout' }, { name: 'B', card: 'hack' }] });
  assert.equal(s.teams[0].card, 'scout');
  assert.ok(D.CARD_IDS.includes(s.teams[1].card));
  for (const u of s.units.filter(u => u.team === 0)) assert.equal(u.speedMult, D.CARDS.scout.speedMult);
});

test('Phụ tá Tự quyết tự chọn việc và làm việc đó', () => {
  const s = D.createDuel({ seed: 4 });
  assert.equal(D.setOrder(s, 0, 1, 'auto'), true);
  for (let i = 0; i < 20; i++) D.stepDuel(s, D.TICK_SECONDS);
  const u = s.units.find(x => x.team === 0 && x.slot === 1);
  assert.equal(u.order, 'auto');
  assert.ok(D.TASKS.includes(u.task), `việc lạ: ${u.task}`);
  s.teams[0].stock.wood = 10;
  u.task = 'trap';
  for (let i = 0; i < 400 && !s.traps.length; i++) D.stepDuel(s, D.TICK_SECONDS);
  assert.equal(s.traps.length, 1, 'Phụ tá không đặt bẫy');
});

test('phòng Đấu Làng: ghép theo mã, nhận lệnh, người rời thì máy chơi thay', async () => {
  const { DuelRooms } = await import('../server/duel-room.mjs');
  const fake = () => ({ OPEN: 1, readyState: 1, bufferedAmount: 0, sent: [], send(t) { this.sent.push(JSON.parse(t)); } });
  const rooms = new DuelRooms();
  const a = fake(), b = fake();
  rooms.join(a, { id: 1, name: 'An' }, { t: 'hello', code: 'abc12' });
  assert.equal(a.sent.at(-1).t, 'waiting');
  rooms.join(b, { id: 2, name: 'Bình' }, { t: 'hello', code: 'ABC12' });
  assert.equal(a.sent.at(-1).t, 'start');
  assert.equal(b.sent.at(-1).t, 'start');
  const teamA = a.sent.at(-1).you.team;
  assert.notEqual(teamA, b.sent.at(-1).you.team);
  const [match] = rooms.matches;
  rooms.handleMessage(a, JSON.stringify({ t: 'input', mx: 1, mz: 0 }));
  assert.equal(match.state.units.find(u => u.team === teamA && u.role === 'hero').input.mx, 1);
  rooms.handleMessage(a, JSON.stringify({ t: 'cmd', id: 5, cmd: { type: 'order', slot: 2, order: 'tower_n' } }));
  assert.deepEqual(a.sent.at(-1), { t: 'ack', id: 5, ok: true, message: 'Phụ tá: Giữ Tháp Bắc.' });
  rooms.leave(b);
  assert.equal(a.sent.at(-1).t, 'opponentLeft');
  assert.equal(match.sides[1 - teamA].bot, true);
  rooms.thinkBots();
  rooms.leave(a);
  assert.equal(rooms.matches.size, 0);
  const c = fake();
  rooms.join(c, { id: 3, name: 'Chi' }, { t: 'hello', vsBot: true });
  assert.equal(c.sent.at(-1).t, 'start');
  rooms.stop();
});

test('phòng Đấu Làng: thẻ nghề từ sảnh, não AI, khán giả, Elo và xem lại trận', async () => {
  const { mkdtempSync, writeFileSync, rmSync, existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { DuelRooms } = await import('../server/duel-room.mjs');
  const { newDuelBrain, saveDuelBrain } = await import('../shared/duel-brain.mjs');

  const dir = mkdtempSync(join(tmpdir(), 'mindstead-duel-'));
  try {
    const brainPath = join(dir, 'duel-brain.json');
    // Não đã được chấm và thắng ngang luật đơn giản thì máy chủ mới dùng.
    const ev = { matches: 20, brainWins: 12, brainDraws: 0, rulesWins: 12, rulesDraws: 0 };
    writeFileSync(brainPath, JSON.stringify(saveDuelBrain(newDuelBrain(), { trainedMatches: 1, eval: ev })));

    const fake = () => ({ OPEN: 1, readyState: 1, bufferedAmount: 0, sent: [], send(t) { this.sent.push(JSON.parse(t)); } });
    const rooms = new DuelRooms({ dataDir: dir, brainFile: brainPath });
    assert.ok(rooms.brain, 'chưa nạp được não AI');

    // 1. Thẻ nghề ở sảnh + chơi với máy
    const p1 = fake();
    rooms.join(p1, { id: 101, name: 'Lan' }, { t: 'hello', vsBot: true, card: 'healer' });
    const startMsg = p1.sent.at(-1);
    assert.equal(startMsg.t, 'start');
    const team1 = startMsg.you.team;
    assert.equal(startMsg.state.teams[team1].card, 'healer');
    assert.ok(D.CARD_IDS.includes(startMsg.state.teams[1 - team1].card));
    assert.ok(startMsg.code && startMsg.code.length >= 3);

    // Máy có não AI -> botThink dùng autoHelpers
    const [match] = rooms.matches;
    rooms.thinkBots();
    const botHelpers = match.state.units.filter(u => u.team === 1 - team1 && u.role === 'helper');
    assert.ok(botHelpers.every(h => h.order === 'auto'), 'đội máy chưa dùng chế độ Tự quyết khi có não AI');

    // 2. Khán giả vào xem bằng mã phòng
    const spec = fake();
    rooms.join(spec, { id: 202, name: 'Khách' }, { t: 'hello', watch: startMsg.code });
    assert.equal(spec.sent.at(-1).t, 'start');
    assert.equal(spec.sent.at(-1).you.spectator, true);
    assert.equal(spec.sent.at(-1).you.team, null);
    assert.equal(rooms.listLive().length, 1);
    assert.equal(rooms.listLive()[0].spectators, 1);

    // Khán giả gửi lệnh phải bị từ chối và không ảnh hưởng trận
    rooms.handleMessage(spec, JSON.stringify({ t: 'cmd', id: 9, cmd: { type: 'surrender' } }));
    assert.equal(spec.sent.at(-1).ok, false);
    assert.equal(match.state.finished, false);

    // Đặt bẫy: đội đặt thấy bẫy, khán giả không thấy bẫy khi chưa hết trận
    match.state.teams[team1].stock.wood = 10;
    const h1 = match.state.units.find(u => u.team === team1 && u.role === 'hero');
    h1.x = team1 === 0 ? -6 : 6; h1.z = 0;
    rooms.handleMessage(p1, JSON.stringify({ t: 'cmd', id: 10, cmd: { type: 'trap' } }));
    assert.equal(p1.sent.at(-1).ok, true);
    rooms.broadcast(match);
    assert.equal(p1.sent.at(-1).state.traps.length, 1);
    assert.equal(spec.sent.at(-1).state.traps.length, 0);

    // Khán giả rời không ảnh hưởng người chơi
    rooms.leave(spec);
    assert.equal(Boolean(match.sides[team1].bot), false);

    // 3. Kết thúc trận -> ghi Elo + lưu replay 2 Hz
    for (let i = 0; i < 15; i++) {
      match.lastTick -= 50;
      rooms.tick();
    }
    rooms.handleMessage(p1, JSON.stringify({ t: 'cmd', id: 11, cmd: { type: 'surrender' } }));
    assert.equal(match.state.finished, true);
    rooms.tick();

    const finMsg = p1.sent.find(m => m.t === 'finished');
    assert.ok(finMsg && finMsg.replayId, 'chưa gửi gói finished kèm replayId');
    assert.ok(finMsg.eloChanges[team1], 'chưa cập nhật Elo cho người chơi');
    const prog = finMsg.progress[team1];
    assert.ok(prog && prog.xpGained > 0 && prog.level >= 1 && prog.rank, 'chưa cộng kinh nghiệm / cấp bậc');
    assert.equal(prog.streak, 0, 'xin thua thì chuỗi thắng về 0');
    assert.equal(finMsg.progress[1 - team1], null, 'máy không có kinh nghiệm');
    assert.ok(Array.isArray(finMsg.awards[team1]));
    assert.equal(rooms.getBrainStatus().helper.inUse, true);
    assert.ok(existsSync(join(dir, 'duel-ladder.json')));
    assert.ok(existsSync(join(dir, 'duel-replays', `${finMsg.replayId}.json`)));

    // Đọc lại từ đĩa với DuelRooms mới
    const rooms2 = new DuelRooms({ dataDir: dir, brainFile: brainPath });
    assert.equal(rooms2.getLadder().length, 1);
    assert.equal(rooms2.getLadder()[0].name, 'Lan');
    assert.equal(rooms2.listReplays().length, 1);
    const rep = rooms2.getReplay(finMsg.replayId);
    assert.ok(rep && rep.frames.length >= 2 && rep.frames.at(-1).finished === true);
    assert.equal(rooms2.getReplay('../bad'), null);

    // Mã xem không tồn tại trả lỗi sạch
    const bad = fake();
    rooms2.join(bad, { id: 303, name: 'Ai' }, { t: 'hello', watch: 'NOPE99' });
    assert.equal(bad.sent.at(-1).t, 'error');

    rooms.stop();
    rooms2.stop();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('máy đấu máy: trận kết thúc trong 20 phút, có người thắng, không ai bị lợi thế vì bên trái/phải', t => {
  const results = [];
  for (let i = 0; i < 20; i++) results.push(play(100 + i));
  summary(t, 'cân bằng vs cân bằng', results);
  for (const r of results) assert.ok(r.finished && r.time <= D.MATCH_SECONDS + 0.1);
  const wins = [0, 1].map(k => results.filter(r => r.winner === k).length);
  assert.ok(Math.abs(wins[0] - wins[1]) <= 8, `lệch bên: ${wins}`);
  const avg = results.reduce((s, r) => s + r.time, 0) / results.length;
  assert.ok(avg >= 10 * 60, `trận quá ngắn: ${fmt(avg)}`);
});

test('máy đấu máy theo các lối chơi khác nhau', t => {
  for (const [a, b] of [['aggressive', 'balanced'], ['greedy', 'balanced'], ['aggressive', 'greedy']]) {
    const results = [];
    for (let i = 0; i < 8; i++) results.push(i % 2 ? play(200 + i, a, b) : (() => {
      // Đổi bên để lối chơi nào cũng chơi cả hai phía bản đồ.
      const r = play(200 + i, b, a);
      r.teams.reverse();
      if (r.winner === 0 || r.winner === 1) r.winner = 1 - r.winner;
      return r;
    })());
    summary(t, `${a} (A) vs ${b} (B)`, results);
  }
});
