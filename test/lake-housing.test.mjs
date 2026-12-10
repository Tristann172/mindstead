import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from '../client/vendor/three/three.module.js';
import { decodeHouseModel } from '../client/house-glb.mjs';
import { MAP_SOLIDS } from '../shared/map-solids.mjs';
import { YARD_HOUSES } from '../shared/yard-house-variants.mjs';
import {
  BUILDABLE_PLOTS, HOUSE_BUILD_SECONDS, HOUSE_LEVELS, HOUSE_PLOTS, HOUSE_SITE, INCIDENT_DEFS, NODES, LAKE_PLOT_SIZE, WORLD_RADIUS,
  canBuildOnPlot, canNpcStep, canWalk, createGame, findPath, getTerrainAt, houseDesignForPlot, houseLevel, housePos,
  hydrateGame, lakeAt, plotFitsLand, plotPrice, stepGame,
} from '../shared/sim.mjs';

test('the resized plots are dry, separated, and reachable from camp', () => {
  const half = LAKE_PLOT_SIZE / 2;
  assert.deepEqual(BUILDABLE_PLOTS, HOUSE_PLOTS);
  assert.ok(new Set(HOUSE_PLOTS.map(p => p.yaw)).size > 12);
  assert.equal(HOUSE_PLOTS.length, 24);
  assert.ok(HOUSE_PLOTS.some(p => Math.hypot(p.x, p.z) > 80));
  assert.equal(canWalk(WORLD_RADIUS + 1, 0), false);
  for (const plot of HOUSE_PLOTS) {
    for (let dx = -half; dx <= half; dx++) for (let dz = -half; dz <= half; dz++) {
      const x = plot.x + dx, z = plot.z + dz;
      assert.ok(canWalk(x, z) && !lakeAt(x, z), `plot ${plot.id}: (${x}, ${z})`);
    }
    for (const n of NODES) {
      assert.ok(Math.abs(n.x - plot.x) > half + 1 || Math.abs(n.z - plot.z) > half + 1, `plot ${plot.id} overlaps ${n.id}`);
    }
    for (const other of HOUSE_PLOTS.slice(plot.id + 1)) {
      assert.ok(Math.abs(plot.x - other.x) >= LAKE_PLOT_SIZE + 5 || Math.abs(plot.z - other.z) >= LAKE_PLOT_SIZE + 5);
    }
    const entry = housePos(plot);
    const route = findPath(null, 0, 0, entry.x, entry.z, plot.id);
    assert.deepEqual(route.at(-1), entry);
    let previous = { x: 0, z: 0 };
    for (const point of route) {
      const n = Math.ceil(Math.hypot(point.x - previous.x, point.z - previous.z) * 2);
      for (let i = 1; i <= n; i++) {
        assert.ok(canWalk(previous.x + (point.x - previous.x) * i / n,
          previous.z + (point.z - previous.z) * i / n), `route to plot ${plot.id}`);
      }
      previous = point;
    }
  }
});

test('an NPC buys an outlying plot, builds its four upgrades, and keeps ownership on reload', () => {
  const state = createGame();
  const npc = state.npcs[0];
  for (const other of state.npcs.slice(1)) other.dead = true;
  const plot = HOUSE_PLOTS[17];
  state.time = 720;
  const startWork = () => Object.assign(npc, {
    ...housePos(plot), action: 'build_or_garden', task: 'build_or_garden', phase: 'work', actionElapsed: 0, work: 0,
    energy: 100, hunger: 100, thirst: 100, warmth: 100,
  });
  startWork();
  Object.assign(npc, { ...housePos(plot), plotTarget: plot.id, coins: 260 });
  stepGame(state, 0.25);
  assert.equal(npc.plotId, plot.id);
  assert.equal(npc.coins, 260 - plotPrice(plot.id));
  for (const definition of HOUSE_LEVELS) {
    Object.assign(npc.stock, definition.cost);
    startWork();
    npc.plotTarget = null;
    stepGame(state, 0.25);
    assert.equal(npc.houseBuildPlot, plot.id);
    assert.equal(houseLevel(npc), definition.level - 1);
    for (let i = 0; i < HOUSE_BUILD_SECONDS * 4 && houseLevel(npc) < definition.level; i++) stepGame(state, 0.25);
    assert.equal(houseLevel(npc), definition.level);
  }
  const loaded = hydrateGame(JSON.parse(JSON.stringify(state)));
  assert.equal(loaded.npcs[0].plotId, plot.id);
  assert.equal(houseLevel(loaded.npcs[0]), HOUSE_LEVELS.length);
});

test('the fitted house and its free-standing stone gate fit the lot', () => {
  const bytes = readFileSync(new URL('../assets/models/ruins-indigo-court-house.glb', import.meta.url));
  const length = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  const bounds = node => doc.meshes[node.mesh].primitives.map(p => doc.accessors[p.attributes.POSITION]);
  const half = LAKE_PLOT_SIZE / 2;
  for (const node of doc.nodes.filter(node => node.mesh !== undefined)) {
    const [dx, , dz] = node.translation ?? [0, 0, 0];
    for (const { min, max } of bounds(node)) {
      assert.ok((min[0] + dx) * HOUSE_SITE.scale >= -half && (max[0] + dx) * HOUSE_SITE.scale <= half);
      assert.ok((min[2] + dz) * HOUSE_SITE.scale + HOUSE_SITE.z >= -half && (max[2] + dz) * HOUSE_SITE.scale + HOUSE_SITE.z <= half);
    }
  }
  const awning = bounds(doc.nodes[10])[0];
  const annex = bounds(doc.nodes[7])[0];
  assert.ok(annex.max[2] - awning.max[2] > 0.35, 'the gate extends separately in front of the awning');
  assert.ok(annex.max[2] * HOUSE_SITE.scale + HOUSE_SITE.z < HOUSE_SITE.approachZ, 'the approach is outside the gate');
});

test('the largest catalog footprint fits within a lot at every allowed heading', () => {
  for (const spec of Object.values(YARD_HOUSES)) {
    const file = readFileSync(new URL(`../assets/models/${spec.id}.glb`, import.meta.url));
    const { root } = decodeHouseModel(THREE, file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    root.scale.multiplyScalar(HOUSE_SITE.scale);
    root.position.z = HOUSE_SITE.z;
    const group = new THREE.Group();
    group.add(root);
    for (const { yaw } of HOUSE_PLOTS) {
      group.rotation.y = yaw;
      const { min, max } = new THREE.Box3().setFromObject(group);
      assert.ok(Math.max(-min.x, -min.z, max.x, max.z) < LAKE_PLOT_SIZE / 2, spec.id);
    }
  }
});

test('trees, occupied houses and NPCs block movement or construction while old danger rings are gone', () => {
  const [x, z] = MAP_SOLIDS.find(([x, z]) => Math.hypot(x, z) < 50);
  assert.equal(canWalk(x, z), false);
  assert.equal(plotFitsLand({ x, z }), false);
  const state = createGame();
  const [npc, other, ...rest] = state.npcs;
  rest.forEach(n => { n.dead = true; });
  const plot = BUILDABLE_PLOTS[8];
  Object.assign(npc, housePos(plot));
  Object.assign(other, { x: plot.x, z: plot.z });
  assert.equal(canBuildOnPlot(state, npc, plot, 1), false);
  assert.equal(canNpcStep(state, npc, other.x, other.z), false);
  Object.assign(other, { x: plot.x, z: plot.z + 8 });
  assert.equal(canBuildOnPlot(state, npc, plot, 1), true);
  npc.plotId = plot.id;
  npc.shelter = 25;
  assert.equal(canWalk(plot.x, plot.z, state), false);
  assert.equal(canWalk(npc.x, npc.z, state), true);
  assert.notEqual(houseDesignForPlot(plot, { skill: 'wood' }).id, houseDesignForPlot(plot, { skill: 'water' }).id);
  assert.equal(INCIDENT_DEFS.rockslide, undefined);
  assert.equal(getTerrainAt(-58, -12.5).hazard, undefined);
  state.incident.type = 'rockslide';
  state.forecast = { type: 'rockslide' };
  const loaded = hydrateGame(state);
  assert.equal(loaded.incident.type, 'none');
  assert.equal(loaded.forecast, null);
});
