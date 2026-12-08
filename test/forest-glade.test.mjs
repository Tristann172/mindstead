import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAMEPLAY_PLANE_Y,
  PLANE_TOLERANCE,
  ZONES,
  ANCHORS,
  ROUTES,
  COLLIDERS,
  PICKUPS,
  ENCOUNTERS,
  GATES,
  LIGHT_INVENTORY,
  WORLD_LIGHTING,
  canWalkGlade,
  clearanceAt,
  findGladePath,
  createGladeState,
  stepGlade,
  commandMoveTo,
  setTorch,
  setMood,
  setEmitterEnabled,
} from '../shared/forest-glade.mjs';

const assertOnPlane = (y, label) => {
  assert.equal(typeof y, 'number', `${label} must have numeric y`);
  assert.ok(Math.abs(y - GAMEPLAY_PLANE_Y) <= PLANE_TOLERANCE, `${label} y=${y} violates flat gameplay plane`);
};

test('author-game-levels: all 9 zones, anchors, colliders, 6 pickups, encounter, and gate stay on flat plane y=0', () => {
  assert.equal(ZONES.length, 9);
  assert.equal(PICKUPS.length, 6);
  for (const z of ZONES) assertOnPlane(z.y, `zone ${z.id}`);
  for (const a of Object.values(ANCHORS)) {
    assertOnPlane(a.y, `anchor ${a.id}`);
    assert.ok(canWalkGlade(a.x, a.z, createGladeState()), `anchor ${a.id} must be walkable`);
  }
  for (const c of COLLIDERS) {
    assertOnPlane(c.y, `collider ${c.id}`);
    assert.equal(canWalkGlade(c.x, c.z), false, `collider ${c.id} center must block movement`);
  }
  for (const p of PICKUPS) assertOnPlane(p.y, `pickup ${p.id}`);
  for (const e of ENCOUNTERS) assertOnPlane(e.y, `encounter ${e.id}`);
  for (const g of GATES) assertOnPlane(g.y, `gate ${g.id}`);
});

test('author-game-levels: critical & optional routes to all surrounding ecosystems traverse cleanly on y=0', () => {
  const state = createGladeState();
  const t0 = performance.now();
  for (const route of ROUTES) {
    const start = ANCHORS[route.from];
    const end = ANCHORS[route.to];
    assert.ok(start && end, `route ${route.id} anchors must exist`);
    const path = findGladePath(state, start.x, start.z, end.x, end.z);
    assert.ok(path.length > 0, `route ${route.id} must have a valid flat path`);
    let prev = { x: start.x, z: start.z };
    for (const node of path) {
      assertOnPlane(node.y, `route ${route.id} path node`);
      assert.ok(clearanceAt(node.x, node.z, state) >= 0.44, `route ${route.id} node lacks clearance`);
      const dist = Math.hypot(node.x - prev.x, node.z - prev.z);
      const samples = Math.max(2, Math.ceil(dist / 0.4));
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const sx = prev.x + (node.x - prev.x) * t;
        const sz = prev.z + (node.z - prev.z) * t;
        assert.ok(canWalkGlade(sx, sz, state), `route ${route.id} segment hits obstacle at (${sx.toFixed(2)}, ${sz.toFixed(2)})`);
      }
      prev = node;
    }
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 250, `A* path verification across all 10 routes took too long (${elapsedMs.toFixed(1)}ms)`);
});

test('author-game-levels: closed archway blocks winter_peaks until maple & desert offerings unlock gate and braziers', () => {
  const state = createGladeState();
  const gate = GATES[0];
  assert.equal(canWalkGlade(gate.x, gate.z, state), false, 'closed gate must block threshold');
  assert.deepEqual(
    findGladePath(state, ANCHORS.player_spawn.x, ANCHORS.player_spawn.z, ANCHORS.winter_center.x, ANCHORS.winter_center.z),
    [],
    'closed Stone Archway + snow ridge must seal winter_center without bypass'
  );

  // Collect Maple Amber (NE)
  const maplePk = PICKUPS.find(p => p.id === 'pickup_maple_amber');
  state.player.x = maplePk.x; state.player.z = maplePk.z;
  stepGlade(state, 0.05);
  assert.equal(state.collected.pickup_maple_amber, true);
  assert.equal(state.gatesOpen.gate_stone_arch, false);

  // Idempotent pickup check
  stepGlade(state, 0.05);
  assert.deepEqual(Object.keys(state.collected), ['pickup_maple_amber']);

  // Collect Sun Cactus (SW) -> gate unlocks & twin arch braziers light up
  const cactusPk = PICKUPS.find(p => p.id === 'pickup_sun_cactus');
  state.player.x = cactusPk.x; state.player.z = cactusPk.z;
  stepGlade(state, 0.05);
  assert.equal(state.gatesOpen.gate_stone_arch, true);
  assert.equal(state.lights.light_arch_brazier_west.enabled, true);
  assert.equal(state.lights.light_arch_brazier_east.enabled, true);
  assert.equal(canWalkGlade(gate.x, gate.z, state), true, 'unlocked gate must allow flat traversal');

  // Now A* navigates cleanly from sunlit trail right through the archway into Winter Peaks to collect Frost Crystal
  state.player.x = ANCHORS.arch_threshold.x; state.player.z = ANCHORS.arch_threshold.z;
  const winterPk = PICKUPS.find(p => p.id === 'pickup_frost_crystal');
  assert.equal(commandMoveTo(state, winterPk.x, winterPk.z), true);
  for (let i = 0; i < 300 && !state.completed; i++) stepGlade(state, 0.05);
  assert.equal(state.collected.pickup_frost_crystal, true);
  assert.equal(state.completed, true, 'reaching frost crystal in Winter Peaks completes exploration');
  assertOnPlane(state.player.y, 'player final y');
});

test('author-game-levels: wolf stays leashed to ancient_ruins, resets cleanly on y=0, and is repelled by torch', () => {
  const state = createGladeState();
  const enc = ENCOUNTERS[0];

  for (let i = 0; i < 40; i++) {
    stepGlade(state, 0.05);
    assert.ok(Math.hypot(state.wolf.x - enc.x, state.wolf.z - enc.z) <= enc.leashRadius);
  }

  state.player.x = state.wolf.x + 0.3;
  state.player.z = state.wolf.z;
  stepGlade(state, 0.05);
  assert.equal(state.player.hits, 1);
  assert.equal(state.player.x, ANCHORS.retry_mid_trail.x);
  assert.equal(state.player.z, ANCHORS.retry_mid_trail.z);
  assertOnPlane(state.player.y, 'player reset y');

  setTorch(state, true);
  state.player.x = enc.x; state.player.z = enc.z;
  state.wolf.x = enc.x + 2.0; state.wolf.z = enc.z;
  const beforeDist = Math.hypot(state.wolf.x - state.player.x, state.wolf.z - state.player.z);
  stepGlade(state, 0.1);
  const afterDist = Math.hypot(state.wolf.x - state.player.x, state.wolf.z - state.player.z);
  assert.equal(state.wolf.state, 'repelled');
  assert.ok(afterDist > beforeDist, 'lit torch must repel wolf');
});

test('author-game-levels: motivated light inventory (11 emitters) & 3 moods transition cleanly', () => {
  assert.equal(LIGHT_INVENTORY.length, 11);
  assert.deepEqual(Object.keys(WORLD_LIGHTING), ['day', 'dusk', 'night']);
  const ids = new Set(), emitters = new Set();
  for (const item of LIGHT_INVENTORY) {
    assert.ok(item.lightId && !ids.has(item.lightId), `duplicate or missing lightId ${item.lightId}`);
    assert.ok(item.emitterId && !emitters.has(item.emitterId), `duplicate or missing emitterId ${item.emitterId}`);
    ids.add(item.lightId);
    emitters.add(item.emitterId);
    assert.equal(item.type, 'point');
    assert.ok(item.range > 0 && item.intensity > 0);
    assert.ok(item.occlusionIntent && item.fallback);
  }

  const state = createGladeState();
  setMood(state, 'night');
  assert.equal(state.mood, 'night');
  setTorch(state, true);
  assert.equal(state.lights.light_player_torch.enabled, true);

  const startTorchZ = state.lights.light_player_torch.z;
  stepGlade(state, 0.1, { moveX: 0, moveZ: -1 });
  assert.ok(state.lights.light_player_torch.z < startTorchZ, 'moving torch light must follow player');

  setTorch(state, false);
  setEmitterEnabled(state, 'light_camp_fire', false);
  stepGlade(state, 0.05);
  assert.equal(state.lights.light_player_torch.enabled, false);
  assert.equal(state.lights.light_camp_fire.enabled, false);
});
