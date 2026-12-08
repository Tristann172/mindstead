// Kiểm thử bộ não AI của Phụ tá Đấu Làng (shared/duel-brain.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../shared/duel.mjs';
import {
  N_INPUTS, N_ACTIONS, featuresOf, maskOf, newDuelBrain,
  saveDuelBrain, loadDuelBrain, createAutoController, trainDuelBrain,
} from '../shared/duel-brain.mjs';

test('featuresOf và maskOf khớp kích thước đầu vào/đầu ra và không NaN', () => {
  const s = D.createDuel({ seed: 12, players: [{ name: 'A', card: 'woodcutter' }, { name: 'B', card: 'scout' }] });
  const h0 = s.units.find(u => u.team === 0 && u.role === 'helper');
  const h1 = s.units.find(u => u.team === 1 && u.role === 'helper');
  for (const u of [h0, h1]) {
    const x = featuresOf(s, u);
    assert.equal(x.length, N_INPUTS);
    assert.ok(x.every(v => Number.isFinite(v)), 'có giá trị không hữu hạn');
    const m = maskOf(s, u);
    assert.equal(m.length, N_ACTIONS);
    assert.ok(m.some(Boolean), 'không có hành động hợp lệ nào');
  }
});

test('lưu và nạp não AI giữ nguyên cấu trúc; từ chối sai phiên bản', () => {
  const brain = newDuelBrain();
  const saved = saveDuelBrain(brain, { trainedMatches: 5 });
  const loaded = loadDuelBrain(saved);
  assert.ok(loaded);
  assert.equal(loadDuelBrain({ ...saved, version: 999 }), null);
  assert.equal(loadDuelBrain({ ...saved, inputs: N_INPUTS + 1 }), null);
});

test('createAutoController chọn việc cho Phụ tá Tự quyết và luyện nhanh không lỗi', () => {
  const brain = newDuelBrain();
  trainDuelBrain(brain, { matches: 1, seed: 7, demoShare: 1, imitateSteps: 5 });
  const s = D.createDuel({ seed: 15 });
  D.setOrder(s, 0, 1, 'auto');
  const ctl = createAutoController(brain, { learn: false, epsilon: 0 });
  for (let i = 0; i < 100; i++) {
    ctl.step(s, D.TICK_SECONDS);
    D.stepDuel(s, D.TICK_SECONDS);
  }
  const h = s.units.find(u => u.team === 0 && u.slot === 1);
  assert.ok(ctl.decisions >= 1);
  assert.ok(D.TASKS.includes(h.task));
  ctl.finish(s);
});
