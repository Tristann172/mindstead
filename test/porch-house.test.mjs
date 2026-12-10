import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../client/vendor/three/three.module.js';
import {
  MAIN_ROOF_TILES, PORCH_ASSET, PORCH_ROOT, ROOF_HALVES, STORY_NODES, createPorchSupplies, exteriorWaypoints,
  CHEST_CAPACITY, porchBlueprint, replayPorchHouse, storyPart, transferPorchChest, usePorchUtility,
} from '../shared/porch-house.mjs';

test('porch construction reveals every original GLB part and removes the scaffold before handover', () => {
  const bytes = readFileSync(new URL(`..${PORCH_ASSET}`, import.meta.url));
  const jsonLength = bytes.readUInt32LE(12);
  const source = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  assert.equal(source.nodes[0].name, PORCH_ROOT);
  assert.equal(source.nodes[MAIN_ROOF_TILES].name, 'Roof tiles');
  const modelNodes = source.nodes.flatMap((node, i) => node.mesh === undefined || node.extras?.door ? [] : [i]);
  const frames = replayPorchHouse(porchBlueprint());
  const final = frames.at(-1);
  assert.equal(final.state.outcome, 'complete');
  assert.equal(final.state.scaffold, null);
  assert.deepEqual(frames.filter(frame => frame.action?.type === 'scaffold').map(frame => frame.action.side), [3, 1]);
  const sections = modelNodes.flatMap(id => id === MAIN_ROOF_TILES ? ROOF_HALVES
    : STORY_NODES.includes(id) ? [storyPart(1, id), storyPart(2, id)] : [id]);
  assert.deepEqual(new Set(final.revealed), new Set(sections));
  assert.equal(final.revealed.length, new Set(final.revealed).size);
});

test('all five handovers follow construction prerequisites and retain previously installed parts', () => {
  const phases = replayPorchHouse(porchBlueprint()).filter(frame => frame.milestone);
  assert.deepEqual(phases.map(frame => frame.phase), [1, 2, 3, 4, 5]);
  assert.ok(phases[0].state.foundation);
  assert.ok(phases[1].revealed.includes(storyPart(1, 41)));
  assert.ok(phases[1].revealed.every(id => !String(id).startsWith('story-2:')));
  assert.ok(phases[2].revealed.includes(storyPart(2, 41)));
  assert.equal(phases[2].state.roofFrame, false);
  assert.deepEqual(phases[3].state.roofSides, [3, 1]);
  assert.equal(phases[3].state.scaffold, null);
  assert.ok(phases[3].revealed.includes(36) && phases[3].revealed.includes(39));
  assert.equal(phases[4].state.outcome, 'complete');
  assert.deepEqual(phases[4].decor, ['ground', 'upper', 'outside']);
  assert.ok(phases.slice(0, 4).every(frame => frame.decor.length === 0));
  for (let i = 1; i < phases.length; i++) {
    assert.ok(phases[i - 1].revealed.every(node => phases[i].revealed.includes(node)));
  }
});

test('stage utilities respect unlocks, stock and energy limits', () => {
  let supplies = createPorchSupplies();
  assert.equal(usePorchUtility(supplies, 2, 5).supplies, supplies);
  assert.equal(usePorchUtility(supplies, 2, 2).supplies, supplies);
  supplies = usePorchUtility(supplies, 1, 1).supplies;
  assert.equal(supplies.timber, 3);
  supplies = usePorchUtility(supplies, 2, 2).supplies;
  assert.deepEqual([supplies.timber, supplies.boards], [1, 1]);
  supplies = usePorchUtility(supplies, 3, 3).supplies;
  assert.deepEqual([supplies.timber, supplies.sheltered], [5, false]);
  supplies = usePorchUtility(supplies, 4, 4).supplies;
  assert.equal(supplies.sheltered, true);
  supplies = usePorchUtility(supplies, 5, 5).supplies;
  assert.equal(supplies.energy, 86);
  assert.equal(usePorchUtility(supplies, 5, 5).supplies.energy, 100);
  const nearFull = { ...supplies, timber: 23 };
  assert.equal(usePorchUtility(nearFull, 5, 3).supplies, nearFull);
});

test('the linked chest inventory transfers supplies without losing items or exceeding capacity', () => {
  let supplies = { ...createPorchSupplies(), timber: 4, boards: 2 };
  supplies = transferPorchChest(supplies, 'timber', 'store');
  supplies = transferPorchChest(supplies, 'boards', 'store');
  assert.deepEqual(supplies.chest, { timber: 1, boards: 1 });
  assert.deepEqual([supplies.timber, supplies.boards], [3, 1]);
  supplies = transferPorchChest(supplies, 'timber', 'take');
  assert.deepEqual(supplies.chest, { timber: 0, boards: 1 });
  assert.equal(supplies.timber, 4);
  const full = { ...supplies, chest: { timber: CHEST_CAPACITY - 1, boards: 1 } };
  assert.equal(transferPorchChest(full, 'timber', 'store'), full);
  assert.equal(transferPorchChest({ ...supplies, timber: 24 }, 'boards', 'take').boards, 2);
});

test('routes between work sites go around both the main shell and the finished porch', () => {
  for (const [from, to, porch] of [[[-4, 0], [4, 0], false], [[6.74, -0.37], [-4.75, 4.65], true]]) {
    const path = [from, ...exteriorWaypoints(from, to, porch)];
    assert.deepEqual(path.at(-1), to);
    assert.ok(path.length > 2);
    for (let i = 1; i < path.length; i++) for (let t = 0; t < 1; t += 0.05) {
      const x = path[i - 1][0] * (1 - t) + path[i][0] * t;
      const z = path[i - 1][1] * (1 - t) + path[i][1] * t;
      assert.ok(!(x > -3.44 && x < (porch ? 6.64 : 3.44) && Math.abs(z) < 3.16));
    }
  }
});

function parse(asset) {
  const bytes = readFileSync(new URL(asset, import.meta.url));
  const length = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  const read = index => {
    const a = doc.accessors[index];
    const view = doc.bufferViews[a.bufferView];
    const Type = { 5123: Uint16Array, 5126: Float32Array }[a.componentType];
    return new Type(bytes.buffer, bytes.byteOffset + 28 + length + (view.byteOffset ?? 0) + (a.byteOffset ?? 0),
      a.count * (a.type === 'VEC3' ? 3 : 1));
  };
  return { doc, read };
}

test('all four foundation faces stay solid below grade, including beside their corners', () => {
  const { doc, read } = parse(`..${PORCH_ASSET}`);
  assert.equal(doc.asset.extras.foundationDepth * doc.nodes[0].scale[1], 1.75);
  for (const id of [2, 4, 6, 8]) {
    const buried = doc.meshes[doc.nodes[id].mesh].primitives.at(-1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(read(buried.attributes.POSITION), 3));
    geometry.setIndex(new THREE.BufferAttribute(read(buried.indices), 1));
    const face = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    const edge = id <= 4 ? 2.55 : 2.30;
    for (const [x, y] of [[-edge + 0.01, -0.02], [-edge / 2, -0.54], [0, -0.93], [edge - 0.01, -1.39]]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 0.26), new THREE.Vector3(0, 0, -1), 0, 0.3);
      assert.ok(ray.intersectObject(face).length > 0, `Missing support on node ${id} at ${x}, ${y}`);
    }
  }
});

test('the authored GLB contains colored tiles, clear glass, hinged doors and actual holes in the walls', () => {
  const { doc, read } = parse(`..${PORCH_ASSET}`);
  const primitive = node => doc.meshes[doc.nodes[node].mesh].primitives[0];
  for (const node of [34, 39]) {
    const colors = read(primitive(node).attributes.COLOR_0);
    const palette = new Set();
    for (let i = 0; i < colors.length; i += 3) palette.add(colors.subarray(i, i + 3).join(','));
    assert.ok(palette.size >= 7);
  }
  assert.equal(doc.accessors[primitive(39).attributes.POSITION].count, 108 * 84);
  for (const node of [12, 21, 25, 30]) {
    const glass = doc.materials[primitive(node).material];
    assert.equal(glass.alphaMode, 'BLEND');
    assert.ok(glass.pbrMetallicRoughness.baseColorFactor[3] < 0.3);
  }
  assert.equal(doc.animations.length, 4);
  const walls = primitive(41);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(read(walls.attributes.POSITION), 3));
  geometry.setIndex(new THREE.BufferAttribute(read(walls.indices), 1));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  // Looking through the front door or the front window reaches the interior without hitting plaster.
  for (const [x, y] of [[0, 1.65], [-1.63, 1.70], [1.63, 3.7]]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 2.65), new THREE.Vector3(0, 0, -1), 0, 0.95);
    assert.equal(ray.intersectObject(mesh).length, 0);
  }
});

test('An Kha retains the game mesh scale and fits both doors through their clear openings', () => {
  const { doc, read } = parse('../assets/models/an-kha-builder.glb');
  assert.equal(doc.nodes[0].name, 'An Kha');
  const bounds = new THREE.Box3();
  function include(index, parent) {
    const node = doc.nodes[index];
    const world = parent.clone().multiply(new THREE.Matrix4().compose(
      new THREE.Vector3().fromArray(node.translation ?? [0, 0, 0]),
      new THREE.Quaternion().fromArray(node.rotation ?? [0, 0, 0, 1]),
      new THREE.Vector3().fromArray(node.scale ?? [1, 1, 1]),
    ));
    for (const primitive of doc.meshes[node.mesh]?.primitives ?? []) {
      const values = read(primitive.attributes.POSITION);
      for (let i = 0; i < values.length; i += 3) {
        bounds.expandByPoint(new THREE.Vector3().fromArray(values, i).applyMatrix4(world));
      }
    }
    for (const child of node.children ?? []) include(child, world);
  }
  include(0, new THREE.Matrix4());
  const size = bounds.getSize(new THREE.Vector3());
  const house = parse(`..${PORCH_ASSET}`).doc;
  const [scale, scaleY] = house.nodes[0].scale;
  assert.ok(Math.abs(size.y - 2.16) < 0.02);
  for (const { extras } of house.nodes.filter(node => node.extras?.door)) {
    assert.ok(extras.height * scaleY > size.y + 0.2);
    assert.ok(extras.width * scale > size.z + 0.1);
  }
});
