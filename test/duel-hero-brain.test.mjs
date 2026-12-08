// Kiểm thử bộ não AI riêng của Người quản lý (Thủ lĩnh) trong Đấu Làng 1v1 và liên kết Làng thường.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as D from '../shared/duel.mjs';
import {
  HERO_N_INPUTS, HERO_N_ACTIONS, HERO_ACTIONS, heroActionLabel,
  SQUAD_N_INPUTS, SQUAD_N_ACTIONS, SQUAD_ACTIONS, squadActionToOrder, orderToSquadAction,
  heroFeaturesOf, heroMaskOf, squadFeaturesOf, squadMaskOf,
  newHeroBrain, cloneHeroBrain, saveHeroBrain, loadHeroBrain,
  createHeroController, trainHeroBrainOneMatch, evaluateHeroBrain,
} from '../shared/duel-hero-brain.mjs';
import { DuelRooms } from '../server/duel-room.mjs';

test('heroFeaturesOf và heroMaskOf khớp kích thước, đối xứng tâm và không NaN', () => {
  const s = D.createDuel({ seed: 21, players: [{ name: 'A', card: 'woodcutter' }, { name: 'B', card: 'woodcutter' }] });
  const h0 = s.units.find(u => u.team === 0 && u.role === 'hero');
  const h1 = s.units.find(u => u.team === 1 && u.role === 'hero');
  for (const h of [h0, h1]) {
    const x = heroFeaturesOf(s, h);
    assert.equal(x.length, HERO_N_INPUTS);
    assert.ok(x.every(v => Number.isFinite(v)), 'có giá trị không hữu hạn');
    const m = heroMaskOf(s, h);
    assert.equal(m.length, HERO_N_ACTIONS);
    assert.ok(m.some(Boolean), 'không có hành động hợp lệ nào');
  }
  assert.match(heroActionLabel('tower_home', 0), /Tháp Bắc/);
  assert.match(heroActionLabel('tower_home', 1), /Tháp Nam/);

  // Kiểm tra đầu vào & đối xứng của mạng Điều phối 2 Phụ tá
  for (const h of s.units.filter(u => u.role === 'helper')) {
    const sx = squadFeaturesOf(s, h);
    assert.equal(sx.length, SQUAD_N_INPUTS);
    assert.ok(sx.every(v => Number.isFinite(v)), 'squadFeaturesOf có giá trị không hữu hạn');
    const sm = squadMaskOf(s, h);
    assert.equal(sm.length, SQUAD_N_ACTIONS);
    assert.ok(sm.some(Boolean));
  }
  assert.equal(squadActionToOrder('tower_home', 0), 'tower_n');
  assert.equal(squadActionToOrder('tower_home', 1), 'tower_s');
  assert.equal(orderToSquadAction('tower_n', 0), 'tower_home');
  assert.equal(orderToSquadAction('tower_n', 1), 'tower_far');
});

test('lưu, nạp và nhân bản não Người quản lý; tương thích bản lưu cũ không có squad; từ chối sai phiên bản', () => {
  const brain = newHeroBrain();
  const saved = saveHeroBrain(brain, { trainedMatches: 3 });
  assert.ok(saved.squad && saved.squad.inputs === SQUAD_N_INPUTS && saved.squad.actions === SQUAD_N_ACTIONS);
  const loaded = loadHeroBrain(saved);
  assert.ok(loaded);
  assert.ok(loaded.squadBrain);
  const cloned = cloneHeroBrain(loaded);
  assert.ok(cloned);
  assert.ok(cloned.squadBrain);

  // Tương thích bản lưu v1 cũ chưa có trường squad
  const legacySaved = { ...saved };
  delete legacySaved.squad;
  const loadedLegacy = loadHeroBrain(legacySaved);
  assert.ok(loadedLegacy);
  assert.ok(loadedLegacy.squadBrain, 'bản lưu cũ vẫn tự khởi tạo squadBrain');

  assert.equal(loadHeroBrain({ ...saved, version: 99 }), null);
  assert.equal(loadHeroBrain({ ...saved, inputs: HERO_N_INPUTS + 1 }), null);
});

test('createHeroController tự lái, điều phối 2 Phụ tá, Khen/Nhắc, bắt chước và rút kinh nghiệm sau trận thua', () => {
  const brain = newHeroBrain();
  const s = D.createDuel({ seed: 33, players: [{ name: 'Quản lý', card: 'scout' }, { name: 'Máy', bot: true }] });
  const ctl = createHeroController(brain, { team: 0, autoStart: true, autoHelpers: true, learn: true, imitateHuman: true, epsilon: 0 });

  for (let i = 0; i < 160; i++) {
    ctl.step(s, D.TICK_SECONDS);
    D.stepDuel(s, D.TICK_SECONDS);
  }
  const hero = s.units.find(u => u.team === 0 && u.role === 'hero');
  assert.equal(hero.aiAuto, true);
  assert.equal(hero.aiHelpers, true);
  assert.ok(HERO_ACTIONS.includes(hero.aiGoal));
  assert.ok(ctl.decisions >= 3);

  // Kiểm tra học theo lệnh người chơi bấm cho Phụ tá + tạm giữ lệnh tay 12s
  const beforeImitHelper = ctl.imitations;
  D.setOrder(s, 0, 1, 'guard');
  ctl.recordHumanCmd(s, 0, 'order', { type: 'order', slot: 1, order: 'guard' });
  assert.equal(ctl.imitations, beforeImitHelper + 1);
  ctl.step(s, D.TICK_SECONDS);
  const h1 = s.units.find(u => u.team === 0 && u.slot === 1);
  assert.equal(h1.order, 'guard', 'AI Quản lý phải tôn trọng lệnh tay của người chơi trong thời gian tạm giữ');

  const praised = ctl.feedback(0, 4, s);
  assert.equal(praised.ok, true);
  assert.ok(praised.after > praised.before);

  const prevGoal = hero.aiGoal;
  const scolded = ctl.feedback(0, -4, s);
  assert.equal(scolded.ok, true);
  ctl.step(s, D.TICK_SECONDS);
  assert.notEqual(hero.aiGoal, prevGoal, 'sau khi Nhắc AI phải đổi sang mục tiêu khác');

  // Tắt tự lái Thủ lĩnh → học bắt chước khi người chơi xây nhà
  ctl.setAuto(0, false, s);
  assert.equal(hero.aiAuto, false);
  assert.equal(hero.aiHelpers, true, 'tắt lái Thủ lĩnh không tắt điều phối 2 Phụ tá');
  s.teams[0].stock.wood = 20;
  const beforeImit = ctl.imitations;
  ctl.recordHumanCmd(s, 0, 'build');
  assert.equal(ctl.imitations, beforeImit + 1);

  // Mô phỏng thua trận và kiểm tra rút kinh nghiệm sau trận thua
  s.teams[1].score = 45;
  s.teams[1].house = 2;
  s.finished = true;
  s.winner = 1;
  s.reason = 'Máy thắng thử nghiệm';
  const reviews = ctl.finish(s);
  assert.equal(reviews[0].lost, true);
  assert.ok(reviews[0].lossLessons > 0, 'phải rút ra bài học sửa sai khi thua trận');
  assert.match(reviews[0].lesson, /Rút kinh nghiệm trận thua/);
  assert.ok(brain.replay.length > 0);
});

test('trainHeroBrainOneMatch và evaluateHeroBrain chạy ổn định', () => {
  const brain = newHeroBrain();
  const r = trainHeroBrainOneMatch(brain, { matchIndex: 0, totalMatches: 2, seed: 5, demoShare: 1, imitateSteps: 5 });
  assert.ok(r.decisions > 0);
  const ev = evaluateHeroBrain(brain, { matches: 1, seed: 9 });
  assert.equal(ev.matches, 1);
  assert.ok(Number.isFinite(ev.avgDiff));
});

test('DuelRooms quản lý não Người quản lý theo tài khoản, liên kết Làng thường, tập nhanh và tự lái/nhường tay', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mindstead-hero-brain-'));
  try {
    const rooms = new DuelRooms({
      dataDir: dir,
      villageProfileFn: () => ({
        hasProgress: true,
        hasAliveNpc: true,
        skill: 'wood',
        skillName: 'Tiều phu',
        skillIcon: '🪵',
        masteryRank: 3,
        masteryRankName: 'Thợ cả',
        masteryRankIcon: '🥇',
        masteryTotal: 450,
        rebirths: 1,
        villageUpdates: 320,
        wisdomLevel: 3,
        learnMultiplier: 1.45,
        recommendedCard: 'woodcutter',
        preferredStyle: 'greedy',
      }),
    });

    const user = { id: 'u42', name: 'Nam' };
    const info0 = rooms.getHeroBrainInfo(user);
    assert.equal(info0.village.skill, 'wood');
    assert.equal(info0.village.recommendedCard, 'woodcutter');
    assert.equal(info0.summary.trainedMatches, 0);

    // Chạy tập nhanh 1 trận (bất đồng bộ)
    const started = rooms.startHeroTraining(user, { matches: 1, oppStyle: 'balanced', focusStyle: 'greedy' });
    assert.equal(started.ok, true);
    for (let i = 0; i < 200; i++) {
      await new Promise(r => setTimeout(r, 25));
      if (!rooms.getHeroBrainInfo(user).training.running) break;
    }
    const info1 = rooms.getHeroBrainInfo(user);
    assert.equal(info1.training.running, false);
    assert.equal(info1.summary.trainedMatches, 1);
    assert.ok(existsSync(join(dir, 'duel-hero-brains', 'u42.json')));

    // Vào trận với heroAuto = true (mặc định bật cả điều phối 2 Phụ tá), kiểm tra bật/tắt, Khen và tự nhường khi bấm WASD
    const sent = [];
    const sock = { readyState: 1, OPEN: 1, bufferedAmount: 0, send(txt) { sent.push(JSON.parse(txt)); } };
    const match = rooms.join(sock, user, { t: 'hello', vsBot: true, heroAuto: true, heroHelpers: true, card: 'woodcutter' });
    const myTeam = match.sides.findIndex(s => s.socket === sock);
    assert.equal(match.heroCtls[myTeam].ctl.isAuto(myTeam), true);
    assert.equal(match.heroCtls[myTeam].ctl.isAutoHelpers(myTeam), true);

    // Chạy vài giây để AI Quản lý quyết định cho Thủ lĩnh và 2 Phụ tá
    for (let i = 0; i < 80; i++) {
      match.heroCtls[myTeam].ctl.step(match.state, D.TICK_SECONDS);
      D.stepDuel(match.state, D.TICK_SECONDS);
    }
    // Khen quyết định AI
    rooms.handleMessage(sock, JSON.stringify({ t: 'cmd', id: 1, cmd: { type: 'heroFeedback', delta: 4 } }));
    const fbAck = sent.find(m => m.t === 'ack' && m.id === 1);
    assert.equal(fbAck?.ok, true);

    // Bấm WASD -> tự chuyển Thủ lĩnh sang lái tay nhưng vẫn giữ AI điều phối 2 Phụ tá
    rooms.handleMessage(sock, JSON.stringify({ t: 'input', mx: 1, mz: 0 }));
    assert.equal(match.heroCtls[myTeam].ctl.isAuto(myTeam), false);
    assert.equal(match.heroCtls[myTeam].ctl.isAutoHelpers(myTeam), true);
    assert.ok(sent.some(m => m.t === 'heroAuto' && m.enabled === false && m.reason === 'manual'));

    // Bật lại AI Thủ lĩnh và thử tắt/bật điều phối Phụ tá
    rooms.handleMessage(sock, JSON.stringify({ t: 'cmd', id: 2, cmd: { type: 'heroAuto', enabled: true } }));
    assert.equal(match.heroCtls[myTeam].ctl.isAuto(myTeam), true);
    rooms.handleMessage(sock, JSON.stringify({ t: 'cmd', id: 21, cmd: { type: 'heroHelpers', enabled: false } }));
    assert.equal(match.heroCtls[myTeam].ctl.isAutoHelpers(myTeam), false);
    rooms.handleMessage(sock, JSON.stringify({ t: 'cmd', id: 22, cmd: { type: 'heroHelpers', enabled: true } }));
    assert.equal(match.heroCtls[myTeam].ctl.isAutoHelpers(myTeam), true);

    // Xin thua (thua trận) và kiểm tra lưu bài học sau trận thua
    rooms.handleMessage(sock, JSON.stringify({ t: 'cmd', id: 3, cmd: { type: 'surrender' } }));
    rooms.tick();
    const finMsg = sent.find(m => m.t === 'finished' && Array.isArray(m.heroBrainLearned));
    assert.ok(finMsg);
    assert.equal(finMsg.heroBrainLearned[myTeam].lost, true);
    assert.ok(finMsg.heroBrainLearned[myTeam].lossLessons > 0);
    assert.match(finMsg.heroBrainLearned[myTeam].lesson, /Rút kinh nghiệm trận thua/);
    const infoAfter = rooms.getHeroBrainInfo(user);
    assert.equal(infoAfter.summary.liveMatches, 1);
    assert.ok(infoAfter.summary.lossesLearned >= 1);
    assert.ok(infoAfter.summary.lastLesson);

    // Đặt lại bản mẫu
    const resetRes = rooms.resetHeroBrain(user);
    assert.equal(resetRes.ok, true);
    assert.equal(rooms.getHeroBrainInfo(user).summary.trainedMatches, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
