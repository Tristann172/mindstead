// Notice board money: posting holds the payment and the bank fee, delivering moves them, expiry gives them back.
// No coin or good may appear or vanish on the way. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../shared/sim.mjs';

const at = hour => ((hour - 6 + 24) % 24) * S.DAY_SECONDS / 24;

/** A morning on day 2 (centre open) with an empty water shelf, so a buy order for water is allowed. */
function world() {
  const state = S.createGame(false);
  state.day = 2;
  state.time = at(8);
  state.market.stock.water = 0;
  const poster = state.npcs[2], worker = state.npcs[3];
  for (const n of [poster, worker]) for (const k of S.STOCK_KEYS) n.stock[k] = 0;
  poster.stock.food = 6; poster.stock.wood = 8;
  return { state, poster, worker };
}

/** Every coin (people, held on the board, bank) and every good (people, held on the board). */
function totals(state) {
  const goods = Object.fromEntries(S.STOCK_KEYS.map(k => [k, 0]));
  let coins = state.bank?.coins || 0;
  for (const n of state.npcs) {
    coins += n.coins || 0;
    for (const k of S.STOCK_KEYS) goods[k] += n.stock[k] || 0;
  }
  for (const o of state.noticeBoard.orders) {
    coins += (o.offerCoins || 0) + (o.fee || 0);
    for (const [k, q] of Object.entries(o.offerItems || {})) goods[k] += q;
  }
  return { coins, goods };
}

test('paid in coins: post, deliver, bank gets 1 coin from each side', () => {
  const { state, poster, worker } = world();
  poster.coins = 200;
  worker.stock.water = 20;
  const start = totals(state);
  S.performNoticeBoard(state, poster);
  const order = state.noticeBoard.orders[0];
  assert.ok(order?.want.water > 0, 'a water order is posted');
  assert.ok(order.offerCoins > 0);
  assert.deepEqual(totals(state), start);

  const workerCoins = worker.coins, fundBefore = state.bank.coins;
  S.performNoticeBoard(state, worker);
  assert.equal(state.noticeBoard.orders.length, 0, 'delivered on the spot');
  assert.equal(state.bank.coins, fundBefore + 2 * S.BANK_FEE);
  assert.equal(worker.coins, workerCoins + order.offerCoins - S.BANK_FEE);
  assert.equal(poster.stock.water, order.want.water);
  assert.deepEqual(totals(state), start); // water moved from worker to poster, coins to worker and bank
});

test('short of coins: spare goods make up the rest, worth at least the price at market rates', () => {
  const { state, poster } = world();
  poster.coins = 3;
  poster.stock.relics = 6; // keeps 2, 4 spare
  const start = totals(state);
  S.performNoticeBoard(state, poster);
  const order = state.noticeBoard.orders[0];
  assert.ok(order, 'an order is posted');
  const goodsValue = Object.entries(order.offerItems).reduce((a, [k, q]) => a + q * S.sellPrice(state, k), 0);
  const price = S.commissionQuote(state, 'water', order.want.water, poster, 1).totalCoins;
  assert.ok(goodsValue > 0, 'some goods are offered');
  assert.ok(order.offerCoins + goodsValue >= price, `coins ${order.offerCoins} + goods ${goodsValue} >= ${price}`);
  assert.ok(!order.offerItems.water, 'never pays with the wanted kind');
  assert.deepEqual(totals(state), start);
});

test('not enough coins and goods: nothing is posted', () => {
  const { state, poster } = world();
  poster.coins = 2;
  poster.stock.food = 0; poster.stock.wood = 0;
  S.performNoticeBoard(state, poster);
  assert.equal(state.noticeBoard.orders.length, 0);
});

test('expired with nobody taking it: payment and fee go back to the poster', () => {
  const { state, poster } = world();
  poster.coins = 3;
  poster.stock.relics = 6;
  const before = { coins: poster.coins, stock: { ...poster.stock }, fund: state.bank.coins };
  S.performNoticeBoard(state, poster);
  assert.equal(state.noticeBoard.orders.length, 1);
  state.noticeBoard.orders[0].expiresAt = -1;
  S.stepNoticeBoard(state);
  assert.equal(state.noticeBoard.orders.length, 0);
  assert.equal(poster.coins, before.coins);
  assert.deepEqual(poster.stock, before.stock);
  assert.equal(state.bank.coins, before.fund);
});

test('a house in a bad spot is given back, but not while the store holds more than it could keep afterwards', () => {
  const state = S.createGame(false);
  state.day = 3;
  const n = state.npcs[0];
  n.gatherCounts = { water: 30 }; // a water carrier...
  n.coins = 100;
  for (const k of S.STOCK_KEYS) n.stock[k] = 0;
  const bad = S.HOUSE_PLOTS.find(p => { n.plotId = p.id; return S.salePlan(state, n) === 'sell_main'; });
  assert.ok(bad, '...has some plot it would rather leave');
  n.plotId = bad.id; n.shelter = 25; // level 1 house: keeps 20 of each, 12 without it
  n.stock.wood = S.ECONOMY.baseCapacity;
  assert.equal(S.salePlan(state, n), 'sell_main');
  n.stock.wood = S.ECONOMY.baseCapacity + 1;
  assert.equal(S.salePlan(state, n), null, 'one wood would be lost: keep the house');
});

test('claimed order is not abandoned overnight while the notice board is closed', () => {
  const { state, poster, worker } = world();
  state.time = at(11.98); // posted near noon, expires near noon the next day
  poster.coins = 200;
  S.performNoticeBoard(state, poster);
  const order = state.noticeBoard.orders[0];
  assert.ok(order);
  // Worker claims at 14:00 (after morning closes) and holds until 09:00 next morning (2h of open board).
  state.time = at(14);
  S.performNoticeBoard(state, worker);
  assert.equal(order.claimedBy, worker.id);
  state.day += 1;
  state.time = at(9);
  S.stepNoticeBoard(state);
  assert.equal(state.noticeBoard.orders.length, 1);
  assert.equal(order.claimedBy, worker.id, 'still claimed after 19h overnight (only 2h open)');
  // Past 4.8h of open board (next morning 11:54 = 4.9h open): released back to the board.
  state.time = at(11.9);
  S.stepNoticeBoard(state);
  assert.equal(state.noticeBoard.orders.length, 1);
  assert.equal(order.claimedBy, null, 'released after exceeding ORDER_ABANDON_AFTER of open board time');
});
