import * as THREE from './vendor/three/three.module.js';
import { decodeHouseModel } from './house-glb.mjs';
import {
  MAIN_ROOF_TILES, PORCH_ASSET, PORCH_DOORS, PORCH_ROOT, ROOF_HALVES, ROOF_NODES, STORY_HEIGHT, STORY_NODES, storyPart,
} from '../shared/porch-house.mjs';

export async function loadYardModel(path) {
  const response = await fetch(path);
  if (!response.ok) throw Error(`${path}: HTTP ${response.status}`);
  const data = await response.arrayBuffer();
  return decodeHouseModel(THREE, data);
}

export async function loadYardBuilder() {
  const { root } = await loadYardModel('/assets/models/an-kha-builder.glb');
  const bounds = new THREE.Box3().setFromObject(root, true);
  const actor = new THREE.Group();
  root.position.y -= bounds.min.y;
  actor.add(root);
  const joints = ['Arm Near', 'Arm Far', 'Leg Near', 'Leg Far', 'Elbow Near', 'Chest'].map(name => root.getObjectByName(name));
  const rest = joints.map(joint => joint.rotation.z);
  let previousTime;
  let firstPerson = false;
  let appearance;
  const parts = [];
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    let arm = false;
    for (let parent = mesh.parent; parent && parent !== root; parent = parent.parent) {
      if (parent.name.startsWith('Arm ') || parent.name.startsWith('Elbow ')) arm = true;
    }
    parts.push({ mesh, arm });
  });
  function pose(time, motion) {
    const nextAppearance = !firstPerson ? 'full' : motion === 'work' || motion === 'reach' ? 'hands' : 'hidden';
    if (nextAppearance !== appearance) {
      for (const { mesh, arm } of parts) mesh.visible = nextAppearance === 'full' || (nextAppearance === 'hands' && arm);
      appearance = nextAppearance;
    }
    const cycle = time * (motion === 'walk' ? 0.013 : 0.009);
    const swing = Math.sin(cycle);
    const moving = motion === 'walk' || motion === 'climb';
    const offsets = motion === 'climb' ? [-1.06 - swing * 0.30, -1.06 + swing * 0.30, swing * 0.36, -swing * 0.36, -0.42, 0]
      : moving ? [-swing * 0.42, swing * 0.42, swing * 0.51, -swing * 0.51, -0.12, swing * 0.035]
      : motion === 'reach' ? [-0.92, -0.19, 0, 0, -0.51, 0.06]
        : motion === 'work' ? [-0.72 + swing * 0.22, -0.23, 0, 0, -0.6 + swing * 0.16, swing * 0.025]
        : motion === 'rest' ? [-0.32, -0.2, 0, 0, -0.35, 0.085]
        : [0, 0, 0, 0, 0, 0];
    const blend = previousTime === undefined ? 1 : 1 - Math.exp(-0.019 * Math.max(1, time - previousTime));
    previousTime = time;
    joints.forEach((joint, i) => { joint.rotation.z = THREE.MathUtils.lerp(joint.rotation.z, rest[i] + offsets[i], blend); });
  }
  return { actor, bounds: bounds.getSize(new THREE.Vector3()), pose, setFirstPerson(active) { firstPerson = active; } };
}

export async function loadYardPorchHouse() {
  const { doc, root, meshes } = await loadYardModel(PORCH_ASSET);
  if (root.name !== PORCH_ROOT || doc.nodes[MAIN_ROOF_TILES].name !== 'Roof tiles') {
    throw Error('Cấu trúc nhà mái đỏ đã đổi.');
  }
  const fullRoof = meshes.get(MAIN_ROOF_TILES);
  const [sourceMesh] = fullRoof.children;
  const { attributes, index } = sourceMesh.geometry;
  const indices = [[], []];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    // The roof node turns local Z into east–west in the yard.
    const side = attributes.position.getZ(a) + attributes.position.getZ(b) + attributes.position.getZ(c) <= 0 ? 0 : 1;
    indices[side].push(a, b, c);
  }
  for (const [i, roofId] of ROOF_HALVES.entries()) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, value] of Object.entries(attributes)) geometry.setAttribute(name, value);
    geometry.setIndex(indices[i]);
    const mesh = new THREE.Mesh(geometry, sourceMesh.material);
    mesh.name = roofId;
    mesh.castShadow = mesh.receiveShadow = true;
    fullRoof.parent.add(mesh);
    meshes.set(roofId, mesh);
  }
  const upperStart = new THREE.Plane(new THREE.Vector3(0, 1, 0), -STORY_HEIGHT);
  const lowerEnd = new THREE.Plane(new THREE.Vector3(0, -1, 0), STORY_HEIGHT);
  const upperEnd = new THREE.Plane(new THREE.Vector3(0, -1, 0), 5.04);
  const sliceMaterials = [new Map(), new Map()];
  for (const id of STORY_NODES) {
    const original = meshes.get(id);
    for (const floor of [1, 2]) {
      const slice = original.clone(true);
      const key = storyPart(floor, id);
      slice.name = key;
      slice.traverse(node => {
        if (!node.isMesh) return;
        const cache = sliceMaterials[floor - 1];
        if (!cache.has(node.material)) cache.set(node.material, node.material.clone());
        node.material = cache.get(node.material);
      });
      original.parent.add(slice);
      meshes.set(key, slice);
    }
  }
  root.updateMatrixWorld(true);
  const positions = new Map([...meshes].map(([id, node]) => [
    id, new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()),
  ]));
  const roofNodes = new Set([...ROOF_NODES, ...ROOF_HALVES]);
  const sliceMaterialSet = new Set(sliceMaterials.flatMap(cache => [...cache.values()]));
  const materials = new Set();
  root.traverse(node => { if (node.isMesh && !sliceMaterialSet.has(node.material)) materials.add(node.material); });
  const viewPlanes = [null, [lowerEnd], [upperStart, upperEnd]];
  let assembly = null;
  const doors = {};
  for (const [kind, id] of Object.entries(PORCH_DOORS)) {
    const frame = meshes.get(id);
    const pivot = frame.children.find(node => node.userData.door === kind);
    if (!pivot) throw Error('Không tìm được bản lề cửa.');
    doors[kind] = { frame, pivot, target: 0, from: 0, start: 0 };
  }
  function show(revealed, complete, view) {
    const added = new Set(revealed);
    for (const material of materials) {
      material.clipShadows = true;
      material.clippingPlanes = viewPlanes[view];
    }
    for (const [i, cache] of sliceMaterials.entries()) for (const material of cache.values()) {
      material.clipShadows = true;
      material.clippingPlanes = view === 2 ? viewPlanes[2] : i === 0 ? viewPlanes[1] : [upperStart];
    }
    for (const [id, node] of meshes) {
      if (node.userData.door) continue;
      const original = typeof id === 'number';
      const floor = original || roofNodes.has(id) ? 0 : Number(id[6]);
      node.visible = (complete ? original : added.has(id)) &&
        (view === 0 || !roofNodes.has(id)) && (!view || !floor || floor === view);
    }
    for (const door of Object.values(doors)) {
      if (!door.frame.visible) {
        door.pivot.rotation.y = 0;
        door.target = 0;
      }
    }
  }
  function finishAssembly() {
    if (!assembly) return;
    for (const { node, y, visible } of assembly.parts) {
      node.position.y = y;
      node.visible = visible;
    }
    assembly = null;
  }
  function beginAssembly(section, start, duration) {
    finishAssembly();
    const parts = section.nodes.map(id => meshes.get(id)).filter(node => node.visible)
      .map(node => ({ node, y: node.position.y, visible: true }));
    assembly = { parts, start, duration };
    for (const { node } of parts) node.visible = false;
  }
  function animateAssembly(time) {
    if (!assembly) return false;
    if (time < assembly.start) return true;
    const t = Math.min((time - assembly.start) / assembly.duration, 1);
    if (t === 1) {
      finishAssembly();
      return false;
    }
    for (const part of assembly.parts) {
      part.node.visible = true;
      part.node.position.y = part.y + 0.32 * (1 - t) ** 3;
    }
    return true;
  }
  function setDoor(kind, open, time, immediate) {
    const door = doors[kind];
    if (!door.frame.visible) return false;
    door.target = open ? door.pivot.userData.angle : 0;
    door.from = door.pivot.rotation.y;
    door.start = time;
    if (immediate) door.pivot.rotation.y = door.target;
    return true;
  }
  function animateDoors(time) {
    let moving = false;
    for (const door of Object.values(doors)) {
      if (door.pivot.rotation.y === door.target) continue;
      const t = THREE.MathUtils.clamp((time - door.start) / 500, 0, 1);
      door.pivot.rotation.y = t === 1 ? door.target : THREE.MathUtils.lerp(door.from, door.target, t * t * (3 - 2 * t));
      if (t < 1) moving = true;
    }
    return moving;
  }
  function location(section) {
    const center = new THREE.Vector3();
    for (const id of section.nodes) center.add(positions.get(id));
    return center.divideScalar(section.count);
  }
  const doorway = Object.fromEntries(Object.entries(doors).map(([kind, { pivot }]) => [
    kind, { width: pivot.userData.width * root.scale.x, height: pivot.userData.height * root.scale.y },
  ]));
  const count = meshes.size - Object.keys(doors).length - 1 - STORY_NODES.length;
  return { root, count, show, location, doors, doorway, setDoor, animateDoors, beginAssembly, animateAssembly, finishAssembly };
}
