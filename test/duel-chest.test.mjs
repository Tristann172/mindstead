// Đấu Làng: Rương báu giữa trận và danh hiệu cuối trận.
// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../shared/duel.mjs';

const hero = (s, team) => s.units.find(u => u.team === team && u.role === 'hero');
const run = (s, seconds) => { for (let i = 0; i < seconds / D.TICK_SECONDS; i++) D.stepDuel(s, D.TICK_SECONDS); };

test('rương báu: chỗ rơi cách đều hai trại và đi tới được', () => {
  for (const p of D.CHEST.spots) {
    assert.equal(p.x, 0);
    assert.ok(D.canWalkDuel(p.x, p.z), `không đứng được ở (${p.x}, ${p.z})`);
  }
  const s = D.createDuel({ seed: 7 });
  assert.equal(s.chestPlan.length, D.CHEST.times.length);
  assert.ok(!('chestPlan' in D.duelPublicState(s, 0)), 'client không được biết trước chỗ rơi');
});

test('rương báu: báo trước, rơi đúng giờ, Thủ lĩnh mở rồi mang về trại được Uy tín và quà', () => {
  const s = D.createDuel({ seed: 11 });
  const at = s.chestPlan[0].at;
  run(s, at - D.CHEST.warn + 1);
  assert.ok(s.chestForecast, 'phải báo trước');
  run(s, D.CHEST.warn);
  const chest = s.loot.find(p => p.kind === 'chest');
  assert.ok(chest, 'rương phải rơi');

  // Phụ tá không mở được rương.
  const helper = s.units.find(u => u.team === 0 && u.role === 'helper');
  helper.order = 'relic'; helper.x = chest.x - 1; helper.z = chest.z;

  const h = hero(s, 0);
  h.x = chest.x - 1; h.z = chest.z;
  D.setHeroInput(s, 0, { mx: 0, mz: 0 });
  const before = s.teams[0].score;
  for (let i = 0; i < 20 && h.carry.kind !== 'chest'; i++) { h.x = chest.x - 1; h.z = chest.z; run(s, 0.25); }
  assert.equal(h.carry.kind, 'chest');
  assert.ok(!s.loot.some(p => p.kind === 'chest'));

  // Đưa về trại.
  const base = D.baseOf(0);
  h.x = base.x + 1; h.z = base.z;
  const stock = Object.values(s.teams[0].stock).reduce((a, b) => a + b, 0);
  run(s, 0.1);
  assert.equal(h.carry.n, 0);
  assert.equal(s.teams[0].stats.chests, 1);
  assert.ok(s.teams[0].score - before >= D.CHEST.points);
  assert.ok(Object.values(s.teams[0].stock).reduce((a, b) => a + b, 0) > stock - 3, 'có quà vào kho');
});

test('rương báu: Thủ lĩnh gục thì rương rơi tại chỗ', () => {
  const s = D.createDuel({ seed: 3 });
  const h = hero(s, 1);
  h.x = 10; h.z = 0;
  h.carry = { kind: 'chest', n: 1 };
  h.health = 0.001; h.food = 0;
  run(s, 0.1);
  assert.ok(h.down > 0);
  const pile = s.loot.find(p => p.kind === 'chest');
  assert.ok(pile, 'rương phải rơi lại');
  assert.equal(pile.ttl > 90, true);
});

test('danh hiệu cuối trận: có ở state khi hết trận, đúng điều kiện', () => {
  const s = D.createDuel({ seed: 5 });
  s.teams[0].house = 3;
  s.teams[1].stats.snares = 2;
  D.applyDuelCommand(s, 1, { type: 'surrender' });
  assert.ok(s.finished);
  const ids = s.awards.map(list => list.map(a => a.id));
  assert.ok(ids[0].includes('builder'));
  assert.ok(ids[1].includes('trapper'));
  assert.ok(!ids[1].includes('builder'));
  assert.ok(ids[0].includes('untouched'));
});

test('cấp bậc: kinh nghiệm, lên cấp, chuỗi thắng', async () => {
  const { grantXp, levelOf, XP } = await import('../server/duel-room.mjs');
  assert.equal(levelOf(0), 1);
  assert.equal(levelOf(100), 2);
  assert.equal(levelOf(3200), 10);
  assert.equal(levelOf(4000), 11);
  const rec = {};
  let r = grantXp(rec, { result: 0 });
  assert.equal(r.xpGained, XP.loss);
  assert.equal(r.streak, 0);
  r = grantXp(rec, { result: 1, awards: 2 });
  assert.equal(r.xpGained, XP.win + 2 * XP.award);
  assert.equal(r.leveledUp, true);
  r = grantXp(rec, { result: 1 });
  assert.equal(r.streak, 2);
  assert.equal(r.xpGained, XP.win + XP.streakBonus, 'thắng liên tiếp có thưởng');
  r = grantXp(rec, { result: 0.5 });
  assert.equal(r.streak, 0);
  assert.equal(r.bestStreak, 2);
});

test('chỉ dùng não Phụ tá khi đã chấm và không kém luật đơn giản', async () => {
  const { brainGoodEnough } = await import('../server/duel-room.mjs');
  assert.equal(brainGoodEnough(null), false);
  assert.equal(brainGoodEnough({ matches: 20, brainWins: 5, brainDraws: 0, rulesWins: 20, rulesDraws: 0 }), false);
  assert.equal(brainGoodEnough({ matches: 20, brainWins: 14, brainDraws: 1, rulesWins: 14, rulesDraws: 0 }), true);
});

test('máy chơi có tranh rương báu', () => {
  let opened = 0;
  for (const seed of [21, 22]) {
    const s = D.createDuel({ players: [{ name: 'A', bot: true }, { name: 'B', bot: true }], seed });
    const next = [0, 0];
    while (!s.finished && s.time < D.MATCH_SECONDS + 1) {
      for (const k of [0, 1]) { next[k] -= D.TICK_SECONDS; if (next[k] <= 0) { D.botThink(s, k, 'balanced'); next[k] = 0.3; } }
      D.stepDuel(s, D.TICK_SECONDS);
    }
    opened += s.teams[0].stats.chests + s.teams[1].stats.chests;
  }
  assert.ok(opened >= 2, `máy chỉ mở ${opened} rương trong 2 trận`);
});
