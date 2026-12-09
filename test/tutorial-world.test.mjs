import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepGame, hydrateGame, startNewRound, DAY_SECONDS } from '../shared/sim.mjs';
import { saveableState } from '../shared/commands.mjs';
import {
  createTutorialGame, tutorialAgent, reviveTutorialAgent, applyTutorialDemo, TUTORIAL_OWNER, TUTORIAL_DEMOS,
} from '../shared/tutorial-world.mjs';
import { TUTORIAL_STEPS } from '../shared/tutorial.mjs';

const run = (state, seconds) => { for (let t = 0; t < seconds; t += 0.25) stepGame(state, 0.25); };

test('làng tập sự: yên bình, có sẵn nhân vật của người chơi', () => {
  for (const mapId of ['lake', 'valley']) {
    const state = createTutorialGame(mapId, { name: 'Minh', skill: 'wood' });
    assert.equal(state.mapId, mapId);
    assert.equal(state.calm, true);
    const own = tutorialAgent(state);
    assert.ok(own, 'có nhân vật riêng');
    assert.equal(own.ownerId, TUTORIAL_OWNER);
    assert.equal(own.name, 'Minh');
    assert.equal(own.skill, 'wood');
  }
  // Nghề lạ / tên trống thì dùng mặc định.
  const fallback = createTutorialGame('lake', { name: '   ', skill: 'hack' });
  assert.equal(tutorialAgent(fallback).name, 'Bạn');
  assert.equal(tutorialAgent(fallback).skill, 'food');
});

test('làng tập sự: trọn một ngày không có biến cố, thiên tai, sói không bắt ai', () => {
  const state = createTutorialGame('lake');
  for (const t of Object.keys(state.disasters.timers)) state.disasters.timers[t] = 1; // làng thường sẽ nổ ngay
  state.incident.cooldown = 1;
  run(state, DAY_SECONDS);
  assert.equal(state.incident.type, 'none');
  assert.equal(state.forecast, null);
  assert.ok(Object.values(state.disasters.active).every(v => !v), 'không có thiên tai');
  assert.ok(Object.values(state.disasters.forecast).every(v => !v), 'không báo trước thiên tai');
  assert.ok(state.wolves.every(w => w.mode !== 'chase'), 'sói không đuổi ai');
});

test('làng tập sự: lưu rồi nạp lại vẫn là làng tập sự, ván mới cũng vậy', () => {
  const state = createTutorialGame('valley');
  const loaded = hydrateGame(JSON.parse(JSON.stringify(saveableState(state))), false);
  assert.equal(loaded.calm, true);
  assert.ok(tutorialAgent(loaded));
  const next = startNewRound(loaded);
  assert.equal(next.calm, true);
  assert.ok(tutorialAgent(next), 'nhân vật người chơi vẫn còn sau ván mới');
});

test('làng tập sự: nhân vật chết thì sống lại được', () => {
  const state = createTutorialGame('lake');
  assert.equal(reviveTutorialAgent(state, 'water'), null, 'đang sống thì không hồi sinh');
  tutorialAgent(state).dead = true;
  const npc = reviveTutorialAgent(state, 'water');
  assert.ok(npc && !npc.dead);
  assert.equal(npc.skill, 'water');
  assert.equal(tutorialAgent(state), npc);
});

test('biến cố mẫu: bật khi tới bước, tắt khi rời bước', () => {
  const state = createTutorialGame('lake');
  assert.equal(applyTutorialDemo(state, 'cam-move'), false, 'bước thường không bật gì');

  assert.equal(applyTutorialDemo(state, 'danger-weather'), true);
  assert.equal(state.incident.type, 'fog');
  assert.equal(applyTutorialDemo(state, 'danger-weather'), false, 'gọi lại không đổi gì');

  applyTutorialDemo(state, 'danger-forecast');
  assert.equal(state.incident.type, 'none', 'tắt sương mù');
  assert.ok(state.disasters.forecast.winter, 'hiện dấu hiệu thiên tai');
  run(state, 60);
  assert.ok(state.disasters.forecast.winter, 'dấu hiệu vẫn còn trong lúc đọc');
  assert.ok(!state.disasters.active.winter, 'thiên tai không tới thật');

  applyTutorialDemo(state, 'danger-wolf');
  assert.equal(state.disasters.forecast.winter, null);
  assert.equal(state.incident.type, 'fog');

  applyTutorialDemo(state, null);
  assert.equal(state.incident.type, 'none');
  assert.equal(state.tutorialDemo, null);
});

test('biến cố mẫu không bao giờ chạy ở làng thật', () => {
  const state = createTutorialGame('lake');
  delete state.calm;
  assert.equal(applyTutorialDemo(state, 'danger-weather'), false);
  assert.equal(state.incident.type, 'none');
});

test('mọi bước có biến cố mẫu đều trỏ tới biến cố có thật', () => {
  for (const s of TUTORIAL_STEPS) if (s.demo) assert.ok(TUTORIAL_DEMOS[s.demo], `${s.id}: ${s.demo}`);
});
