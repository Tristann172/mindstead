// Layout check of both survival maps (tools/map-check.mjs) and the valley's own climate zones.
// Print the full table with: node tools/map-check.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mapReport } from '../tools/map-check.mjs';
import { createGame, getBiomeAt, shelteredAt, plotsAt, centerFireAt, marketAt, plotPrice, VALLEY_BIOMES, VALLEY_HAMLET_FIRES, firesAt, canWalk, PLOT_SIZE } from '../shared/sim.mjs';

test('bản đồ: mọi chỗ tài nguyên và đống lửa đều đi bộ tới được', () => {
  const { results } = mapReport(['lake', 'valley']);
  for (const r of results) {
    assert.deepEqual(r.nodes.filter(n => !n.ok).map(n => n.id), [], r.mapId);
    assert.deepEqual(r.fires.filter(f => !f.ok).map(f => f.id), [], r.mapId);
  }
});

test('thung lũng có vùng khí hậu riêng: xóm ở đồng cỏ ôn hoà, chỗ khắc nghiệt chỉ ở hầm mỏ / rừng / tàn tích', () => {
  const valley = createGame(false, 'valley'), lake = createGame(false);
  for (const p of plotsAt(valley)) assert.equal(getBiomeAt(p.x, p.z, valley).id, 'lake_camp', `${p.hamlet} ${p.id}`);
  for (const b of VALLEY_BIOMES) assert.notEqual(getBiomeAt(b.x, b.z, valley).id, 'lake_camp', b.name);
  // Sheltered: around the hearth and the market, not out in the far hamlets.
  assert.ok(shelteredAt(valley, centerFireAt(valley).x, centerFireAt(valley).z));
  assert.ok(shelteredAt(valley, marketAt(valley).x, marketAt(valley).z));
  assert.ok(!shelteredAt(valley, -70, -28));
  // The lake is unchanged.
  assert.equal(getBiomeAt(-58, 0, lake).id, 'rocky_gorge');
  assert.ok(shelteredAt(lake, 0, 0));
});

test('thung lũng có 2 đống lửa nhỏ ở các xóm xa phía đông và phía tây (bản đồ Hồ không có)', () => {
  const valley = createGame(false, 'valley'), lake = createGame(false);
  const ids = firesAt(valley).map(f => f.id);
  for (const f of VALLEY_HAMLET_FIRES) {
    assert.ok(ids.includes(f.id), f.id);
    assert.ok(!firesAt(lake).some(l => l.id === f.id), f.id);
    assert.ok(canWalk(f.x, f.z, valley), `${f.id} đặt trên đất đi được`);
    // Not on top of a house plot.
    for (const p of plotsAt(valley)) assert.ok(Math.max(Math.abs(p.x - f.x), Math.abs(p.z - f.z)) > PLOT_SIZE, `${f.id} đè nền ${p.id}`);
  }
  // Every plot of the far hamlets has one within ~20 m.
  for (const h of ['Xóm Bến Nước', 'Xóm Đồng Liễu', 'Xóm Đồi Tây', 'Xóm Rìa Thông']) {
    for (const p of plotsAt(valley).filter(q => q.hamlet === h)) {
      const d = Math.min(...VALLEY_HAMLET_FIRES.map(f => Math.hypot(p.x - f.x, p.z - f.z)));
      assert.ok(d < 20, `${h} ${p.id}: ${d.toFixed(1)} m`);
    }
  }
});

test('giá đất thung lũng theo quãng đường đi bộ thật: xóm gần chợ đắt hơn xóm xa', () => {
  const valley = createGame(false, 'valley');
  const mean = h => { const ps = plotsAt(valley).filter(p => p.hamlet === h); return ps.reduce((a, p) => a + plotPrice(p.id, valley), 0) / ps.length; };
  assert.ok(mean('Xóm Lối Chợ') > mean('Xóm Rừng Nam'));
  for (const p of plotsAt(valley)) assert.ok(plotPrice(p.id, valley) >= 6 && plotPrice(p.id, valley) <= 20);
});
