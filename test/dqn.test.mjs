// Dueling Double DQN + PER + feature vector consistency. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../shared/sim.mjs';
import { createBrain, predictQ, remember, nudge, serializeBrain, deserializeBrain, extractTopWeights, applyInheritedWeights } from '../shared/dqn.mjs';

test('featuresOf length matches N_FEATURES and herbs/relic are separate actions', () => {
  const state = S.createGame(false);
  const f = S.featuresOf(state, state.npcs[0]);
  assert.equal(f.length, S.N_FEATURES);
  assert.ok(f.every(Number.isFinite), 'all features are finite numbers');
  assert.ok(S.ACTION_KEYS.includes('gather_herbs'));
  assert.ok(S.ACTION_KEYS.includes('gather_relic'));
  assert.ok(!S.ACTION_KEYS.includes('explore_ruins'));
  assert.equal(S.MASTERY.points.reeds, 8);
  const lakeCatch = S.NODES.find(n => n.id === 'lake_catch');
  assert.equal(lakeCatch.maximum, 5);
  assert.equal(lakeCatch.rate, 1.5);
});

test('dueling DQN with N-step return trains with PER, nudges Q-values, and survives serialize/deserialize', () => {
  const nIn = 8, nAct = 4;
  const brain = createBrain(nIn, nAct, { minReplay: 16, batch: 8, replaySize: 200, nStep: 3 });
  const xGood = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0]);
  const xMid = new Float32Array([0, 1, 0, 0, 1, 0, 0, 0]);
  const xNext = new Float32Array([0, 1, 0, 0, 0, 1, 0, 0]);
  const mask = [1, 1, 1, 1];
  for (let i = 0; i < 30; i++) {
    // 3-step episode where reward arrives at step 3: N-step return propagates it back to step 1 (action 1).
    remember(brain, xGood, 1, 0, xMid, mask, false);
    remember(brain, xMid, 1, 0, xNext, mask, false);
    remember(brain, xNext, 1, 24, xNext, mask, true);
    remember(brain, xGood, 0, -10, xNext, mask, true);
  }
  const q = predictQ(brain, xGood);
  assert.equal(q.length, nAct);
  assert.ok(q[1] > q[0], `expected Q[1] (${q[1].toFixed(2)}) > Q[0] (${q[0].toFixed(2)})`);

  const nRes = nudge(brain, xGood, 2, 12);
  assert.ok(nRes.after > nRes.before + 5, 'nudge pushes chosen action Q upward');

  const saved = serializeBrain(brain);
  assert.equal(saved.arch, 'dueling');
  const loaded = deserializeBrain(saved, nIn, nAct);
  assert.ok(loaded, 'dueling save reloads');
  assert.deepEqual(predictQ(loaded, xGood).map(v => Math.round(v * 1000)), predictQ(brain, xGood).map(v => Math.round(v * 1000)));
  assert.equal(deserializeBrain({ ...saved, arch: undefined }, nIn, nAct), null, 'rejects legacy non-dueling saves');
});

test('per-player 15% top-weight snapshot requires played updates and copies exactly 15% of each layer', () => {
  const state = S.createGame(false);
  const p = S.addPlayerAgent(state, 42, 'Nam', 'relic');
  // Too few updates -> cannot save yet.
  p.rl.updates = 3;
  assert.equal(S.exportSkillSnapshot(p), null);

  // After playing -> exports exactly ~15% strongest weights.
  p.rl.updates = 25;
  const snap = S.exportSkillSnapshot(p, 0.15);
  assert.ok(snap && snap.skill === 'relic');
  for (let i = 0; i < p.rl.brain.net.layers.length; i++) {
    const W = p.rl.brain.net.layers[i].W;
    assert.equal(snap.weights.layers[i].W.count, Math.max(1, Math.round(W.length * 0.15)));
  }

  // Applying to a fresh agent of the same trade copies those 15% while leaving 85% fresh.
  const freshBrain = createBrain(S.N_FEATURES, S.ACTION_KEYS.length);
  const beforeLayer0 = freshBrain.net.layers[0].W.slice();
  assert.equal(applyInheritedWeights(freshBrain, snap.weights), true);
  let changed = 0;
  for (let i = 0; i < beforeLayer0.length; i++) if (freshBrain.net.layers[0].W[i] !== beforeLayer0[i]) changed++;
  assert.equal(changed, snap.weights.layers[0].W.count);

  // Wrong trade is rejected by applySkillSnapshot.
  const other = S.addPlayerAgent(state, 43, 'An', 'food');
  assert.equal(S.applySkillSnapshot(other, snap), false);
});
