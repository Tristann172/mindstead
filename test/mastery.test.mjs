// Trade mastery: ranks, perks, rescue bounty and the miner trade's removal. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../shared/sim.mjs';
import { saveableState } from '../shared/commands.mjs';

const rankAt = points => S.masteryRank({ mastery: points });

test('ranks: 0 / 30 / 120 / 400 / 1000 points', () => {
  assert.deepEqual([0, 29, 30, 119, 120, 399, 400, 999, 1000].map(rankAt), [0, 0, 1, 1, 2, 2, 3, 3, 4]);
  assert.deepEqual(S.MASTERY.ranks.map(r => r.extra), [0, 0.05, 0.15, 0.35, 0.7]);
  assert.equal(S.MASTERY.points.relic, 30);
  const lakeCatch = S.NODES.find(n => n.id === 'lake_catch');
  assert.ok(lakeCatch && lakeCatch.kind === 'reeds' && lakeCatch.onlySkill === 'reeds' && lakeCatch.maximum === 4 && lakeCatch.rate === 1 && S.canWalk(lakeCatch.x, lakeCatch.z), 'lake fishing spot is fisher-only and reduced');
  const st = S.createGame(false);
  assert.equal(S.canUseNode(st, st.npcs.find(n => n.skill === 'reeds'), lakeCatch), true);
  assert.equal(S.canUseNode(st, st.npcs.find(n => n.skill === 'water'), lakeCatch), false);
});

test('the miner trade is gone: villagers and old saves become woodcutters', () => {
  assert.equal(S.SKILL_INFO.coal, undefined);
  const state = S.createGame(false);
  assert.ok(state.npcs.every(n => n.skill !== 'coal'));
  const p = S.addPlayerAgent(state, 1, 'Mỏ', 'wood');
  p.skill = 'coal';
  const loaded = S.hydrateGame(JSON.parse(JSON.stringify(saveableState(state))));
  assert.equal(loaded.npcs.find(n => n.id === p.id).skill, 'wood');
});

test('a master water carrier with a house gets a well by the house; others do not', () => {
  const state = S.createGame(false);
  const n = S.addPlayerAgent(state, 1, 'Nước', 'water');
  n.plotId = 0; n.shelter = 25;
  assert.equal(S.homeSource(state, n), null, 'no well before Thợ cả');
  n.mastery = 400;
  const well = S.homeSource(state, n);
  assert.equal(well.kind, 'water');
  assert.equal(well.amount, 30);
  const other = S.addPlayerAgent(state, 2, 'Gỗ', 'wood');
  other.mastery = 400; other.plotId = 1;
  assert.equal(S.homeSource(state, other), null);
  state.skillsOn = false;
  assert.equal(S.homeSource(state, n), null, 'trades off: no perks');
});

test('woodcutter master turns 2 wood into 1 coal', () => {
  const state = S.createGame(false);
  const n = S.addPlayerAgent(state, 1, 'Gỗ', 'wood');
  n.stock.wood = 5; n.stock.coal = 0;
  assert.equal(S.craft(state, n, 'coal'), false, 'not before Thợ cả');
  n.mastery = 400;
  assert.equal(S.craft(state, n, 'coal'), true);
  assert.equal(n.stock.wood, 3);
  assert.equal(n.stock.coal, 1);
});

test('Bậc thầy sells its own trade goods for at least the base price, +20% on today\'s price', () => {
  const state = S.createGame(false);
  const n = S.addPlayerAgent(state, 1, 'Cổ', 'relic');
  state.market.stock.relics = 40; // a full market pays little
  const low = S.sellPrice(state, 'relics', n);
  n.mastery = 1000;
  assert.equal(S.sellPrice(state, 'relics', n), Math.max(S.COIN_VALUE.relics, low * 1.2));
  assert.equal(S.sellPrice(state, 'wood', n), S.sellPrice(state, 'wood'), 'other goods: the normal price');
});

test('rebirth starts the trade rank again', () => {
  const state = S.createGame(false);
  const n = state.npcs[1];
  n.mastery = 500; n.masteryTotal = 500;
  S.rebirthNpc(state, n);
  assert.equal(n.mastery, 0);
  assert.equal(n.masteryTotal, 500, 'the life total stays for the reports');
  assert.ok(n.rl.explore > 0);
});

test('rescuer keeps guaranteed bounty when village fund is empty; specialist scaling, bot rebalance, and reset cleanup', () => {
  assert.equal(S.MASTERY.points.herbs, 13);
  assert.equal(S.MASTERY.points.food, 6);
  assert.equal(S.MASTERY.rescuePoints, 30);
  assert.equal(S.POP_SCALE_MAX, 5);
  assert.equal(S.NODES.find(n => n.id === 'forest_herbs').rate, 4);
  const state = S.createGame(false);
  state.bank.coins = 0;
  const rescuer = state.npcs.find(n => n.skill === 'support');
  const other = state.npcs.find(n => n.skill === 'water');
  const rBefore = rescuer.coins, oBefore = other.coins;
  assert.equal(S.rescueBounty(state, rescuer, false), S.RESCUE_BOUNTY.supportFloor);
  assert.equal(rescuer.coins, rBefore + S.RESCUE_BOUNTY.supportFloor);
  assert.equal(S.rescueBounty(state, other, false), 0, 'non-rescuer gets 0 when fund is empty');
  assert.equal(other.coins, oBefore);

  // Specialist bonus scales up when multiple healers share forest_herbs (capped at +45%).
  assert.equal(S.specialistBonus(state, 'herbs'), 1);
  S.addPlayerAgent(state, 10, 'H2', 'herbs');
  S.addPlayerAgent(state, 11, 'H3', 'herbs');
  assert.ok(Math.abs(S.specialistBonus(state, 'herbs') - 1.3) < 1e-6);

  // Crowded herbs (3) with scarce reeds (1) -> respawning bot shifts to scarce trade.
  const picked = S.rebalancedBotSkill(state, 'herbs');
  assert.equal(S.skillCounts(state)[picked], 1);

  // Resetting a player character releases claimed notice-board orders and switches trade cleanly.
  const p = S.addPlayerAgent(state, 12, 'Tester', 'herbs');
  state.noticeBoard = { orders: [{ id: 1, claimedBy: p.id, claimedName: p.name, claimedAt: 10 }] };
  p.dead = true;
  const fresh = S.revivePlayerAgent(state, 12, 'reeds', { reason: 'reset' });
  assert.equal(fresh.skill, 'reeds');
  assert.equal(state.noticeBoard.orders[0].claimedBy, null);
});
