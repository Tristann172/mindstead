// The record brain: copied when someone reaches a new rebirth record, and kept through death, resets and saves. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../shared/sim.mjs';
import { saveableState, publicState } from '../shared/commands.mjs';

test('a new rebirth record copies that brain; a shorter chain does not replace it', () => {
  const state = S.createGame(false);
  const [a, b] = state.npcs;
  S.rebirthNpc(state, a);
  S.rebirthNpc(state, a);
  assert.equal(state.bestModel.id, a.id);
  assert.equal(state.bestModel.rebirths, 2);
  S.rebirthNpc(state, b);
  S.rebirthNpc(state, b);
  assert.equal(state.bestModel.id, a.id, 'a tie keeps the first');
  S.rebirthNpc(state, b);
  assert.equal(state.bestModel.id, b.id);
  assert.equal(state.bestModel.rebirths, 3);
});

test('the saved brain survives resetRL, a new round and a save/load, and loads back as a working network', () => {
  let state = S.createGame(false);
  const a = state.npcs[0];
  S.rebirthNpc(state, a);
  const saved = JSON.stringify(state.bestModel.rl.brain);
  S.resetRL(state);
  assert.equal(JSON.stringify(state.bestModel.rl.brain), saved, 'a copy, not the live network');
  state = S.startNewRound(state);
  assert.equal(JSON.stringify(state.bestModel.rl.brain), saved);
  const loaded = S.hydrateGame(JSON.parse(JSON.stringify(saveableState(state))));
  assert.equal(JSON.stringify(loaded.bestModel.rl.brain), saved);
  const restored = S.hydrateGame({ ...JSON.parse(JSON.stringify(saveableState(state))), npcs: JSON.parse(JSON.stringify(saveableState(state))).npcs.map((n, i) => (i === 0 ? { ...n, rl: loaded.bestModel.rl } : n)) });
  assert.ok(restored.npcs[0].rl.brain, 'the saved brain fits the current network shape');
  assert.equal(publicState(loaded).bestModel.rl, undefined, 'players never receive the weights');
});

test('an old save without a record brain takes it from the longest chain alive', () => {
  const state = S.createGame(false);
  state.npcs[3].rebirths = 2; state.npcs[4].rebirths = 1;
  const loaded = S.hydrateGame(JSON.parse(JSON.stringify(saveableState(state))));
  assert.equal(loaded.bestModel.id, state.npcs[3].id);
});

test('rebirth records the given-up houses for the reports, but the ranking counts only what is held now', () => {
  const state = S.createGame(false);
  const n = state.npcs[0];
  n.plotId = 0; n.plotPaid = 14; n.shelter = 100; n.plot2Id = 1; n.plot2Paid = 14; n.house2Level = S.SECOND_HOUSE_MAX;
  const before = S.leaderboard(state).find(r => r.id === n.id);
  S.rebirthNpc(state, n);
  const after = S.leaderboard(state).find(r => r.id === n.id);
  assert.equal(after.house, 0);
  assert.equal(after.worth, after.coins);
  assert.equal(n.rebirthWorth, before.house);
  const loaded = S.hydrateGame(JSON.parse(JSON.stringify(saveableState(state))));
  assert.equal(loaded.npcs.find(x => x.id === n.id).rebirthWorth, before.house, 'kept in the save');
});
