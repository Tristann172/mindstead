// Kiểm thử bot riêng của người chơi ở Đấu Trường Cổ Vật (shared/arena-mybot.mjs + server/arena-room.mjs) và luật gượng dậy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createArena, stepArena, applyArenaInput, arenaPublicState, RELIC_COUNT, RALLY_SPEED, TICK_SECONDS } from '../shared/arena.mjs';
import { ARENA_ACTIONS, newArenaBrain, createArenaController } from '../shared/arena-brain.mjs';
import {
  LESSON_LIMIT, inferMoveAction, createTeachRecorder, applyCopyLesson, createDrillJob, runJob, newBotRecord, recordLesson,
  botSummary, saveBotRecord, loadBotRecord, cloneArenaBrain, rewardWeightsOf, bootstrapBotBrain, lessonBrain, profileBot,
} from '../shared/arena-mybot.mjs';
import { predictQ } from '../shared/dqn.mjs';
import { ArenaRooms } from '../server/arena-room.mjs';

function fakeSocket() {
  return { OPEN: 1, readyState: 1, sent: [], send(text) { this.sent.push(JSON.parse(text)); }, last(t) { return this.sent.filter(m => m.t === t).at(-1); } };
}
const user = (id, name) => ({ id, name });
const A = name => ARENA_ACTIONS.indexOf(name);

test('gượng dậy: đối thủ giữ đủ 7 cổ vật thì mình chạy nhanh hơn', () => {
  const run = foeRelics => {
    const s = createArena({ seed: 3, players: [{ style: 'boxer' }, { style: 'boxer' }] });
    s.relics = [];
    s.fighters[1].relics = foeRelics;
    s.fighters[0].invuln = s.fighters[1].invuln = 0;
    const x0 = s.fighters[0].x;
    applyArenaInput(s, 0, { mx: 1, mz: 0 });
    for (let i = 0; i < 10; i++) stepArena(s, TICK_SECONDS);
    return { moved: s.fighters[0].x - x0, rally: arenaPublicState(s).fighters[0].rally };
  };
  const normal = run(3), rally = run(RELIC_COUNT);
  assert.equal(normal.rally, false);
  assert.equal(rally.rally, true);
  assert.ok(Math.abs(rally.moved / normal.moved - (1 + RALLY_SPEED)) < 0.02, `${rally.moved} / ${normal.moved}`);
});

test('dạy theo tay: đoán đúng người chơi đang làm gì', () => {
  const s = createArena({ seed: 1, players: [{ style: 'sword' }, { style: 'boxer' }] });
  s.relics = [];
  const f = s.fighters[0], foe = s.fighters[1];
  f.x = 0; f.z = 0; foe.x = 0; foe.z = 5;
  assert.equal(inferMoveAction(s, f, { mx: 0, mz: 1, block: false }), A('approach'));
  assert.equal(inferMoveAction(s, f, { mx: 0, mz: -1, block: false }), A('retreat'));
  assert.equal(inferMoveAction(s, f, { mx: 0, mz: 0, block: false }), A('wait'));
  assert.equal(inferMoveAction(s, f, { mx: 0, mz: 1, block: true }), A('block'));
  const left = inferMoveAction(s, f, { mx: 1, mz: 0, block: false });
  const right = inferMoveAction(s, f, { mx: -1, mz: 0, block: false });
  assert.deepEqual([left, right].sort(), [A('strafeL'), A('strafeR')].sort());
  s.relics = [{ id: 1, x: 4, z: 0, lockId: -1, lockT: 0 }];
  assert.equal(inferMoveAction(s, f, { mx: 1, mz: 0, block: false }), A('relic'));
});

test('dạy theo tay: ghi lại đòn người chơi ra rồi bot bắt chước được', () => {
  const s = createArena({ seed: 2, players: [{ style: 'boxer' }, { style: 'boxer' }] });
  const rec = createTeachRecorder(0);
  const f = s.fighters[0], foe = s.fighters[1];
  foe.x = f.x; foe.z = f.z + 1.6;
  for (let i = 0; i < 60; i++) {
    applyArenaInput(s, 0, { mx: 0, mz: 0, act: i % 8 === 0 ? 'heavy' : null });
    applyArenaInput(s, 1, { mx: 0, mz: 0 });
    rec.before(s);
    stepArena(s, TICK_SECONDS);
    rec.after(s);
  }
  const heavy = rec.samples.filter(x => x.action === A('heavy'));
  assert.ok(heavy.length >= 2, `phải ghi được đòn mạnh, có ${heavy.length}`);
  const brain = newArenaBrain();
  const res = applyCopyLesson(brain, heavy, { steps: 120 });
  assert.equal(res.samples, heavy.length);
  const q = predictQ(brain, heavy[0].x);
  const best = q.indexOf(Math.max(...q.filter((_, i) => heavy[0].mask[i])));
  assert.equal(best, A('heavy'), 'học xong thì bot chọn đòn mạnh ở tình huống đó');
});

test('dạy theo tay: bước tiến ngay trước cú đánh được tính là cú đánh (bot học lúc nào ra đòn)', () => {
  const s = createArena({ seed: 2, players: [{ style: 'boxer' }, { style: 'boxer' }] });
  s.relics = [];
  const rec = createTeachRecorder(0, { every: 0.05 });
  const f = s.fighters[0], foe = s.fighters[1];
  foe.x = f.x; foe.z = f.z + 2.2;
  for (let i = 0; i < 6; i++) {
    applyArenaInput(s, 0, { mx: 0, mz: Math.sign(foe.z - f.z), act: i === 5 ? 'light' : null });
    applyArenaInput(s, 1, { mx: 0, mz: 0 });
    rec.before(s);
    stepArena(s, TICK_SECONDS);
    rec.after(s);
  }
  const lights = rec.samples.filter(x => x.action === A('light')).length;
  assert.ok(lights >= 4, `mẫu tiến tới sát cú đánh phải thành đòn nhẹ, có ${lights}/${rec.samples.length}`);
});

test('bot bị đánh đau trong đấu tập không chuyển sang chỉ lùi / đứng', () => {
  // Não mới học theo luật đơn giản (biết đánh), rồi đấu tập 2 trận với luật đơn giản mạnh tay.
  const brain = bootstrapBotBrain('boxer', null, { matches: 6, steps: 500, seed: 3 });
  const lb = lessonBrain(brain);
  for (let i = 0; i < 2; i++) {
    const st = createArena({ seed: 40 + i, matchSeconds: 60, players: [{ style: 'boxer', bot: true }, { style: 'boxer', bot: true }] });
    const human = createArenaController([null, null], { sides: [0] });
    const bot = createArenaController([null, lb], { sides: [1], learn: [false, true], epsilon: 0.06 });
    while (!st.finished) { human.step(st, TICK_SECONDS); bot.step(st, TICK_SECONDS); stepArena(st, TICK_SECONDS); }
    bot.finish(st);
  }
  const { mix } = profileBot(lb, 'boxer');
  const passive = mix.retreat + mix.wait + mix.block;
  const strikes = mix.light + mix.heavy + mix.skill + mix.art; // võ học, khí công cũng là ra đòn
  assert.ok(passive < 0.6, `bot thụ động quá: ${JSON.stringify(mix)}`);
  assert.ok(strikes > 0.08, `bot phải còn ra đòn: ${JSON.stringify(mix)}`);
});

test('bài tập đổi cách chấm thưởng; tự luyện chạy xong và trả kết quả', () => {
  assert.ok(rewardWeightsOf('attack').dealt > rewardWeightsOf('balanced').dealt);
  assert.ok(rewardWeightsOf('defense').taken > rewardWeightsOf('balanced').taken);
  assert.ok(rewardWeightsOf('relic').hold > rewardWeightsOf('balanced').hold);
  assert.deepEqual(rewardWeightsOf('lung tung'), rewardWeightsOf('balanced'));
  const brain = newArenaBrain();
  const job = createDrillJob(brain, 'wrestler', { foeStyle: 'archer', matches: 2, focus: 'attack', seed: 5 });
  assert.equal(job.step(0), false, 'hết giờ thì dừng giữa chừng');
  const r = runJob(job);
  assert.equal(r.matches, 2);
  assert.equal(job.progress.done, 2);
  assert.ok(r.wins + r.draws <= 2);
});

test('hồ sơ bot: giới hạn lượt học, lưu và đọc lại', () => {
  const rec = newBotRecord({ ownerId: 7, ownerName: 'An', style: 'archer', name: '  <b>Tên rất rất dài quá mức cho phép</b>  ' });
  assert.ok(rec.name.length <= 20 && !rec.name.includes('<'));
  assert.equal(rec.lessonLimit, LESSON_LIMIT);
  for (let i = 0; i < 3; i++) recordLesson(rec, { mode: 'drill', focus: 'defense' });
  const sum = botSummary(rec);
  assert.equal(sum.lessonsUsed, 3);
  assert.equal(sum.lessonsLeft, LESSON_LIMIT - 3);
  assert.equal(sum.focusCount.defense, 3);
  const brain = newArenaBrain();
  const back = loadBotRecord(JSON.parse(JSON.stringify(saveBotRecord(rec, brain))));
  assert.equal(back.rec.lessonsUsed, 3);
  assert.equal(back.rec.style, 'archer');
  const x = new Array(brain.net.sizes[0]).fill(0.3);
  assert.deepEqual(Array.from(predictQ(back.brain, x)), Array.from(predictQ(brain, x)));
  assert.deepEqual(Array.from(predictQ(cloneArenaBrain(brain), x)), Array.from(predictQ(brain, x)));
  // Bot của phiên bản não cũ: giữ tên, lối đánh, thành tích; trả lại lượt học, não làm lại.
  rec.record.wins = 4;
  const old = loadBotRecord({ ...saveBotRecord(rec, brain), version: 99 });
  assert.equal(old.upgraded, true);
  assert.equal(old.brain, null);
  assert.equal(old.rec.style, 'archer');
  assert.equal(old.rec.name, rec.name);
  assert.equal(old.rec.record.wins, 4);
  assert.equal(old.rec.lessonsUsed, 0);
  assert.equal(loadBotRecord({ version: 2 }), null);
});

test('máy chủ: tạo bot, tự luyện, đấu tập, dạy theo tay, đấu với bot người khác, làm lại', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arena-bots-'));
  try {
    const base = newArenaBrain();
    const rooms = new ArenaRooms({ brains: { sword: base, boxer: base }, botsDir: dir });
    const an = user(1, 'An'), binh = user(2, 'Bình');

    // Tạo bot (chép não chung của Kiếm), làm ở nền.
    const made = rooms.createBot(an, { style: 'sword', name: 'Kiếm Nhỏ' });
    assert.equal(made.ok, true);
    assert.equal(made.bot.busy.mode, 'create');
    assert.equal(rooms.createBot(an, { style: 'boxer' }).ok, false, 'mỗi người một bot');
    rooms.flushJobs();
    assert.equal(rooms.myBotInfo(an).bot.busy, null);
    assert.ok(rooms.myBotInfo(an).bot.profile.top.length > 0);
    assert.equal(readdirSync(dir).length, 1, 'đã lưu file bot');

    // Tự luyện: tốn 1 lượt.
    const drill = rooms.startDrill(an, { foeStyle: 'boxer', focus: 'defense' });
    assert.equal(drill.ok, true);
    assert.equal(rooms.startDrill(an, {}).ok, false, 'đang tập thì không tập thêm được');
    rooms.flushJobs();
    let bot = rooms.myBotInfo(an).bot;
    assert.equal(bot.lessonsUsed, 1);
    assert.equal(bot.lessons[0].mode, 'drill');
    assert.equal(bot.lessons[0].result.matches > 0, true);

    // Đấu tập: thoát quá sớm thì không tính lượt.
    const ws = fakeSocket();
    rooms.join(ws, an, { t: 'hello', lesson: 'spar', style: 'boxer', focus: 'attack' });
    const start = ws.last('start');
    assert.equal(start.lesson.mode, 'spar');
    assert.equal(start.state.fighters[1 - start.you.side].name, 'Kiếm Nhỏ');
    rooms.handleMessage(ws, JSON.stringify({ t: 'auto', enabled: true }));
    assert.equal(ws.last('auto').reason, 'lesson', 'buổi tập không cho đánh thay');
    rooms.handleMessage(ws, JSON.stringify({ t: 'forfeit' }));
    assert.equal(ws.last('finished').lesson.counted, false);
    assert.equal(rooms.myBotInfo(an).bot.lessonsUsed, 1);

    // Đấu tập đủ lâu: bot học ngay trong trận và tính 1 lượt.
    const ws2 = fakeSocket();
    rooms.join(ws2, an, { t: 'hello', lesson: 'spar', style: 'boxer', map: 'loi-dai-gio' });
    const m = [...rooms.matches].at(-1);
    // Không để trận kết thúc sớm vì giữ đủ cổ vật (bot đôi khi thắng trước mốc 20 s, làm test hỏng ngẫu nhiên).
    while (!m.state.finished && m.state.time < 30) {
      for (const f of m.state.fighters) f.holdT = 0;
      m.lastTick = performance.now() - 50;
      rooms.tick();
    }
    assert.ok(m.state.time >= 20, `trận tập phải kéo đủ 20 s (được ${m.state.time.toFixed(1)} s)`);
    rooms.handleMessage(ws2, JSON.stringify({ t: 'forfeit' }));
    const fin = ws2.last('finished');
    assert.equal(fin.lesson.counted, true);
    assert.equal(rooms.myBotInfo(an).bot.lessonsUsed, 2);

    // Dạy theo tay: người chơi đánh bằng lối của bot; học xong gửi lessonDone.
    const ws3 = fakeSocket();
    rooms.join(ws3, an, { t: 'hello', lesson: 'copy', botStyle: 'archer', focus: 'relic' });
    const st3 = ws3.last('start');
    assert.equal(st3.state.fighters[st3.you.side].style, 'sword');
    assert.equal(st3.state.fighters[1 - st3.you.side].style, 'archer');
    const m3 = [...rooms.matches].at(-1);
    let k = 0;
    while (m3.state.time < 25) {
      rooms.handleMessage(ws3, JSON.stringify({ t: 'input', mx: k % 40 < 20 ? 1 : -1, mz: 0.3, act: k % 15 === 0 ? 'light' : undefined }));
      m3.lastTick = performance.now() - 50;
      rooms.tick();
      k++;
    }
    assert.ok(m3.lesson.recorder.samples.length > 50);
    rooms.handleMessage(ws3, JSON.stringify({ t: 'forfeit' }));
    assert.equal(ws3.last('finished').lesson.learning, true);
    rooms.flushJobs();
    const done = ws3.last('lessonDone');
    assert.ok(done, 'phải có tin lessonDone');
    assert.equal(done.lesson.bot.lessonsUsed, 3);

    // Người khác đấu với bot của An: ghi thắng thua cho bot.
    assert.equal(rooms.listBots()[0].name, 'Kiếm Nhỏ');
    const wb = fakeSocket();
    rooms.join(wb, binh, { t: 'hello', vsBot: true, botOwner: 1, style: 'boxer' });
    assert.equal(wb.last('start').state.fighters[1 - wb.last('start').you.side].name, 'Kiếm Nhỏ');
    rooms.handleMessage(wb, JSON.stringify({ t: 'forfeit' }));
    assert.equal(rooms.myBotInfo(an).bot.record.wins, 1);
    const bad = fakeSocket();
    rooms.join(bad, binh, { t: 'hello', vsBot: true, botOwner: 999 });
    assert.ok(bad.last('error'));

    // Nạp lại từ đĩa giữ nguyên.
    const again = new ArenaRooms({ botsDir: dir });
    assert.equal(again.myBotInfo(an).bot.lessonsUsed, 3);

    // Hết lượt thì không tập được nữa; làm lại từ đầu thì xoá bot.
    again.botOf(1).rec.lessonsUsed = LESSON_LIMIT;
    assert.equal(again.startDrill(an, {}).ok, false);
    assert.equal(again.resetBot(an).ok, true);
    assert.equal(again.myBotInfo(an).bot, null);
    assert.equal(readdirSync(dir).length, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- luật gỡ: bot không được đứng / lùi suông ----------
import { guardAction, maskOf as guardMaskOf, STUCK_SECONDS, DECIDE_SECONDS } from '../shared/arena-brain.mjs';
import { isPassiveProfile, refundBrokenDrills, createRepairJob } from '../shared/arena-mybot.mjs';

const PASSIVE_SET = new Set(['wait', 'retreat', 'block', 'dodgeOut', 'strafeL', 'strafeR', 'relic']);

test('luật gỡ: đối thủ giữ đủ 7 cổ vật thì bot không được đứng yên / lùi, phải đuổi đánh', () => {
  const state = createArena({ seed: 3, players: [{ style: 'boxer', bot: true }, { style: 'sword', bot: true }] });
  const [f, foe] = state.fighters;
  foe.relics = RELIC_COUNT;
  state.relics.length = 0;
  const g = { passiveT: 0, commitT: 0 };
  for (const a of ['wait', 'retreat', 'block', 'strafeL']) {
    const got = ARENA_ACTIONS[guardAction(state, f, A(a), guardMaskOf(state, f), g, () => new Array(ARENA_ACTIONS.length).fill(0), () => 0.9)];
    assert.ok(!PASSIVE_SET.has(got), `${a} → ${got}`);
  }
  // Mình giữ đủ 7 thì cứ để não chạy giữ.
  foe.relics = 0; f.relics = RELIC_COUNT;
  assert.equal(guardAction(state, f, A('retreat'), guardMaskOf(state, f), g, () => [], () => 0.9), A('retreat'));
});

test('luật gỡ: đứng / lùi suông quá lâu thì bị buộc lao vào đánh một lúc', () => {
  const state = createArena({ seed: 4, players: [{ style: 'boxer', bot: true }, { style: 'boxer', bot: true }] });
  const f = state.fighters[0];
  const g = { passiveT: 0, commitT: 0 };
  const q = () => new Array(ARENA_ACTIONS.length).fill(0);
  const steps = Math.ceil(STUCK_SECONDS / DECIDE_SECONDS);
  let first = null;
  for (let i = 0; i < steps + 1; i++) {
    const got = guardAction(state, f, A('retreat'), guardMaskOf(state, f), g, q, () => 0.9);
    if (got !== A('retreat')) { first = i; break; }
  }
  assert.ok(first !== null && first >= steps - 1, `bị buộc ở lần ${first}`);
  // Đang cam kết: lần sau vẫn không được lùi.
  assert.notEqual(guardAction(state, f, A('wait'), guardMaskOf(state, f), g, q, () => 0.9), A('wait'));
});

test('bot đã hỏng "chỉ lùi": nhận ra, trả lượt các buổi tự luyện hỏng (một lần), sửa não chạy được', () => {
  assert.equal(isPassiveProfile({ mix: { retreat: 0.52, wait: 0.24 } }), true);
  assert.equal(isPassiveProfile({ mix: { approach: 0.3, retreat: 0.2, block: 0.1 } }), false);
  assert.equal(isPassiveProfile(null), false);
  const rec = newBotRecord({ ownerId: 1, ownerName: 'A', style: 'boxer' });
  recordLesson(rec, { mode: 'copy', focus: 'balanced', result: { dealt: 100, taken: 600 } });
  recordLesson(rec, { mode: 'drill', focus: 'attack', result: { matches: 60, wins: 0, draws: 0, dealt: 21, taken: 112 }, count: 10 });
  recordLesson(rec, { mode: 'drill', focus: 'attack', result: { matches: 60, wins: 9, draws: 0, dealt: 150, taken: 200 }, count: 5 });
  assert.equal(rec.lessonsUsed, 16);
  assert.equal(refundBrokenDrills(rec), 10);
  assert.equal(rec.lessonsUsed, 6);
  assert.equal(refundBrokenDrills(rec), 0);
  const brain = runJob(createRepairJob(newArenaBrain(), 'boxer', { matches: 1, steps: 10, seed: 2 }));
  assert.ok(brain);
});
