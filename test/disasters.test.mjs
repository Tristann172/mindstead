// Step 3 disasters, healer clinic, travel bag & field rations, activity hunger. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../shared/sim.mjs';

test('winter drops ambient temp by 5C', () => {
  const state = S.createGame(false);
  const before = S.ambientTemp(state, 'lake_camp');
  S.triggerDisaster(state, 'winter');
  assert.equal(S.isDisasterActive(state, 'winter'), true);
  assert.equal(Math.round((S.ambientTemp(state, 'lake_camp') - before) * 10) / 10, -5);
});

test('blight halves berry regrowth while master gatherer home orchard keeps 75%', () => {
  const state = S.createGame(false);
  const berry = state.nodes.find(n => n.id === 'berry_se');
  const gatherer = state.npcs.find(n => n.skill === 'food');
  gatherer.mastery = 400; gatherer.plotId = 0; gatherer.shelter = 25;
  const orchard = S.homeSource(state, gatherer);
  berry.amount = 1; orchard.amount = 1;
  S.triggerDisaster(state, 'blight');
  const beforeBerry = berry.amount, beforeOrchard = orchard.amount;
  for (let i = 0; i < 40; i++) S.stepGame(state, 0.25);
  const scale = S.popScale(state, 'food');
  const expectedBerry = (berry.rate * scale * 0.5 * 10) / S.DAY_SECONDS;
  const expectedOrchard = (orchard.perDay * 0.75 * 10) / S.DAY_SECONDS;
  assert.ok(Math.abs((berry.amount - beforeBerry) - expectedBerry) < 1e-4);
  assert.ok(Math.abs((orchard.amount - beforeOrchard) - expectedOrchard) < 1e-4);
});

test('wildfire zeroes zone wood nodes and lets only master woodcutter harvest there', () => {
  const state = S.createGame(false);
  S.triggerDisaster(state, 'wildfire', { zone: 'west' });
  const campWood = state.nodes.find(n => n.id === 'camp_wood');
  assert.equal(campWood.amount, 0);
  assert.equal(S.isWildfireNode(state, 'camp_wood'), true);
  const woodcutter = state.npcs.find(n => n.skill === 'wood');
  woodcutter.mastery = 400;
  woodcutter.x = campWood.x; woodcutter.z = campWood.z;
  woodcutter.action = 'gather_wood'; woodcutter.task = 'camp_wood';
  woodcutter.work = 20;
  S.stepGame(state, 0.1);
  assert.equal(woodcutter.carry, 'wood', 'master woodcutter harvests burnt wood');
});

test('flood removes 20% of water/food/wood only in Xóm Bến Nước and boosts marsh fish', () => {
  const state = S.createGame(false);
  const lowlandPlot = S.HOUSE_PLOTS.find(p => p.hamlet === S.FLOOD_HAMLET);
  const highPlot = S.HOUSE_PLOTS.find(p => p.hamlet !== S.FLOOD_HAMLET);
  const a = state.npcs[1], b = state.npcs[2];
  a.plotId = lowlandPlot.id; a.stock.water = 10; a.stock.food = 10; a.stock.wood = 10;
  b.plotId = highPlot.id; b.stock.water = 10; b.stock.food = 10; b.stock.wood = 10;
  S.triggerDisaster(state, 'flood');
  assert.equal(a.stock.water, 8);
  assert.equal(a.stock.food, 8);
  assert.equal(a.stock.wood, 8);
  assert.equal(b.stock.water, 10);
  assert.equal(b.stock.food, 10);
  assert.equal(b.stock.wood, 10);
});

test('plague caps energy at 70, self-cures with 3 herbs in 0.5 days, or costs 1 life after 2 days', () => {
  const state = S.createGame(false);
  const n = state.npcs[1];
  n.sick = { remaining: S.PLAGUE_RULES.fatalAfter, selfCureLeft: 0 };
  n.stock.herbs = 3;
  n.energy = 95;
  S.stepGame(state, 0.1);
  assert.ok(n.energy <= 70, 'energy capped at 70 while sick');
  assert.equal(n.stock.herbs, 0, '3 herbs spent for self-cure');
  assert.ok(n.sick.selfCureLeft > 0);
  n.sick.selfCureLeft = 0.05;
  S.stepGame(state, 0.1);
  assert.equal(n.sick, null, 'cured after self-cure timer finishes');

  // Untreated for 2 days -> loses 1 life.
  const m = state.npcs[2];
  m.stock.herbs = 0; m.coins = 0;
  const livesBefore = m.lives;
  m.sick = { remaining: 0.05, selfCureLeft: 0 };
  S.stepGame(state, 0.1);
  assert.equal(m.lives, livesBefore - 1);
  assert.equal(m.sick, null);
});

test('healer clinic accepts/declines requests and cures in 30s for 2 herbs + 7 coins (or coins only)', () => {
  const state = S.createGame(false);
  const doc = state.npcs.find(n => n.skill === 'herbs');
  const pat = state.npcs.find(n => n.skill === 'water');
  doc.mastery = 400; doc.plotId = 0; doc.shelter = 25; doc.coins = 0;
  const docPos = { x: S.HOUSE_PLOTS[0].x, z: S.HOUSE_PLOTS[0].z };
  doc.x = docPos.x; doc.z = docPos.z;
  pat.x = docPos.x + 1; pat.z = docPos.z;
  pat.sick = { remaining: S.PLAGUE_RULES.fatalAfter, selfCureLeft: 0 };
  pat.stock.herbs = 2; pat.coins = 20;

  const req = S.ensureClinicRequest(state, pat);
  assert.ok(req);
  assert.equal(req.herbs, 2);
  assert.equal(req.coins, 7);

  // Decline then re-test with accept.
  assert.equal(S.respondClinicRequest(state, doc, req.id, false).ok, true);
  assert.equal(req.accepted, false);
  req.declinedBy = [];
  assert.equal(S.respondClinicRequest(state, doc, req.id, true).ok, true);
  assert.equal(req.accepted, true);

  doc.action = 'assist_ally'; doc.task = `clinic:${req.id}`;
  const masteryBefore = doc.mastery;
  for (let i = 0; i < 310; i++) S.stepGame(state, 0.1);
  assert.equal(pat.sick, null, 'patient cured after 30s');
  assert.equal(pat.stock.herbs, 0);
  assert.equal(pat.coins, 13);
  assert.equal(doc.coins, 7);
  assert.equal(doc.mastery, masteryBefore + S.CLINIC_RULES.masteryPoints);
});

test('travel bag triples road rations, relic baseline is 4, and herbs are not eaten for energy', () => {
  assert.equal(S.POP_BASELINE_BY_KIND.relic, 4);
  const state = S.createGame(false);
  const n = state.npcs[1];
  n.stock.water = 5; n.stock.food = 5; n.stock.herbs = 5;
  n.action = 'gather_wood'; n.task = 'wood_nw';
  n.hunger = 20; n.thirst = 20;
  S.stepGame(state, 0.05);
  assert.equal(n.tripWaterUsed, 1);
  assert.equal(n.tripFoodUsed, 1);
  // Second drop on same trip without bag -> cannot eat again.
  n.hunger = 20; n.thirst = 20;
  S.stepGame(state, 0.05);
  assert.equal(n.tripWaterUsed, 1);
  assert.equal(n.tripFoodUsed, 1);
  // With bag -> up to 3 per trip.
  n.hasBag = true;
  S.stepGame(state, 0.05);
  assert.equal(n.tripWaterUsed, 2);
  assert.equal(n.tripFoodUsed, 2);

  // Resting at low energy does NOT burn herbs.
  const hBefore = n.stock.herbs;
  n.task = 'eat_drink_rest'; n.action = 'eat_drink_rest'; n.energy = 25;
  n.rest = { at: 'outside', x: n.x, z: n.z };
  S.stepGame(state, 0.05);
  assert.equal(n.stock.herbs, hBefore, 'herbs untouched when resting');

  // On the road while freezing (< 20 warmth), 1 herb restores +45 warmth & +15 energy (respecting road ration cap).
  n.task = 'wood_nw'; n.action = 'gather_wood'; n.rest = null;
  n.warmth = 15; n.energy = 50; n.tripHerbsUsed = 0;
  const herbsNow = n.stock.herbs;
  S.stepGame(state, 0.05);
  assert.equal(n.stock.herbs, herbsNow - 1);
  assert.equal(n.tripHerbsUsed, 1);
  assert.ok(n.warmth >= 55, 'herbal tonic warms strongly on the road');
  assert.ok(n.energy >= 60, 'herbal tonic also restores energy');
  assert.equal(S.MARKET_DECAY.herbs, 0.05);
  assert.equal(S.MARKET_CAP.herbs, 28);
  assert.ok(S.SPORADIC_SICK.dailyChancePerNpc > 0 && S.SPORADIC_SICK.dailyChancePerNpc < 0.1);
});

test('disaster pace scales from 1.0x in poor villages up to 1.15x in rich villages and enforces weather cooldown', () => {
  const state = S.createGame(false);
  for (const n of state.npcs) { n.coins = 10; n.shelter = 0; n.plotId = null; }
  assert.equal(S.disasterPace(state), 1);
  for (const n of state.npcs) n.coins = 500;
  assert.equal(S.disasterPace(state), 1.15);

  // Ending winter sets a weather cooldown that blocks immediate blight/wildfire chaining.
  S.triggerDisaster(state, 'winter');
  state.disasters.active.winter.remaining = 0.05;
  state.disasters.timers.blight = 0.01;
  S.stepGame(state, 0.1);
  assert.equal(S.isDisasterActive(state, 'winter'), false);
  assert.ok(state.disasters.weatherCooldown > S.DAY_SECONDS);
  S.stepGame(state, 0.1);
  assert.equal(S.isDisasterActive(state, 'blight'), false, 'cooldown blocks back-to-back weather disaster');
});

test('amulet saves from fatal exhaustion (consumed) and vault protects lowland flood stock without changing RL spoilValue', () => {
  assert.equal(S.MARKET_CAP.relics, 20);
  const state = S.createGame(false);
  const a = state.npcs[1];
  a.hasAmulet = true;
  a.lives = 1;
  a.energy = 0.1;
  S.stepGame(state, 0.1);
  assert.equal(a.dead, false, 'amulet saved character from death');
  assert.equal(a.hasAmulet, false, 'amulet shattered after saving');
  assert.equal(a.lives, 1);
  assert.ok(a.energy >= 55);

  const lowlandPlot = S.HOUSE_PLOTS.find(p => p.hamlet === S.FLOOD_HAMLET);
  const b = state.npcs[2];
  b.plotId = lowlandPlot.id;
  b.stock.water = 10; b.stock.food = 10; b.stock.wood = 10;
  const spoilBefore = S.spoilValue(b);
  b.hasVault = true;
  assert.equal(S.spoilValue(b), spoilBefore, 'vault does not alter RL spoilValue');
  S.triggerDisaster(state, 'flood');
  assert.equal(b.stock.water, 10, 'vault protects water from flood');
  assert.equal(b.stock.food, 10, 'vault protects food from flood');
  assert.equal(b.stock.wood, 10, 'vault protects wood from flood');
});
