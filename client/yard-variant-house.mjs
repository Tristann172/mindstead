import * as THREE from './vendor/three/three.module.js';
import { YARD_HOUSE_SCALE } from '../shared/yard-house-variants.mjs';
import { loadYardModel } from './yard-porch-house.mjs';

function filterTriangles(mesh, accepts) {
  const original = mesh.geometry;
  const geometry = new THREE.BufferGeometry();
  for (const [key, attr] of Object.entries(original.attributes)) geometry.setAttribute(key, attr);
  const indices = [];
  const source = original.index.array;
  for (let i = 0; i < source.length; i += 3) {
    if (accepts(source[i])) indices.push(source[i], source[i + 1], source[i + 2]);
  }
  geometry.setIndex(indices);
  const result = new THREE.Mesh(geometry, mesh.material);
  result.castShadow = result.receiveShadow = true;
  return result;
}

function variantDoor(root, meshes, door) {
  const frame = meshes.get(door.node);
  if (door.hinge) {
    frame.userData.angle = Math.PI * 0.56;
    const handle = new THREE.Vector3(door.half * 1.65, door.floor + 1.01, 0.08);
    return { frame, pivot: frame, handle, from: 0, target: 0, start: 0 };
  }
  const walls = meshes.get(door.wall);
  const source = walls.children[0];
  const { position, color } = source.geometry.attributes;
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = door.slab; i < door.slab + 24; i++) {
    const point = new THREE.Vector3().fromBufferAttribute(position, i);
    min.min(point);
    max.max(point);
  }
  walls.remove(source);
  walls.add(filterTriangles(source, index => index < door.slab || index >= door.slab + 24));
  const plaster = source.material.clone();
  plaster.vertexColors = false;
  plaster.color.fromBufferAttribute(color, door.slab);
  function box(parent, material, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }
  const z = max.z - 0.075;
  for (const [left, right, low, high] of [
    [min.x, door.cx - door.half, min.y, max.y],
    [door.cx + door.half, max.x, min.y, max.y],
    [door.cx - door.half, door.cx + door.half, door.head, max.y],
  ]) {
    box(walls, plaster, (left + right) / 2, (low + high) / 2, z, right - left, high - low, 0.15);
  }
  box(walls, plaster, 0, (min.y + max.y) / 2, min.z + 0.075, max.x - min.x, max.y - min.y, 0.15);
  for (const x of [min.x + 0.075, max.x - 0.075]) {
    box(walls, plaster, x, (min.y + max.y) / 2, 0, 0.15, max.y - min.y, max.z - min.z);
  }

  const originalDoor = frame.children[0];
  const [first, last] = door.leaf;
  const leaf = filterTriangles(originalDoor, index => index >= first && index < last);
  frame.remove(originalDoor);
  if (door.arch) frame.add(filterTriangles(originalDoor, index => index < first || index >= last));
  else {
    const timber = new THREE.MeshStandardMaterial({ color: '#66452e', roughness: 0.92 });
    for (const x of [door.cx - door.half - 0.045, door.cx + door.half + 0.045]) {
      box(frame, timber, x, (door.floor + door.head) / 2, 0.12, 0.09, door.head - door.floor, 0.22);
    }
    box(frame, timber, door.cx, door.head + 0.045, 0.12, door.half * 2 + 0.18, 0.09, 0.22);
    box(leaf, timber, door.cx, (door.floor + door.head) / 2, door.offset - 0.035,
      door.half * 2 - 0.055, door.head - door.floor - 0.055, 0.045);
  }
  const pivot = new THREE.Group();
  pivot.name = 'Cửa chính';
  const onRoot = frame.parent === root;
  pivot.position.set(door.cx - door.half, 0, door.offset + (onRoot ? door.z : 0));
  leaf.position.copy(pivot.position).multiplyScalar(-1);
  pivot.add(leaf);
  frame.add(pivot);
  pivot.userData.angle = Math.PI * 0.52;
  return {
    frame, pivot, from: 0, target: 0, start: 0,
    handle: new THREE.Vector3(door.cx + door.half * 0.55, door.floor + 0.97, pivot.position.z),
  };
}

export async function loadYardVariant(spec) {
  const { root, meshes } = await loadYardModel(`/assets/models/${spec.id}.glb`);
  root.scale.multiplyScalar(YARD_HOUSE_SCALE);
  const door = spec.door;
  const front = variantDoor(root, meshes, door);
  const { frame, pivot } = front;
  const originals = new Set(meshes.keys());
  const roof = new Set([...meshes].filter(([, section]) => /roof|gable|rafters|chimney/i.test(section.name)).map(([id]) => id));
  const slices = spec.slices ?? {};
  for (const [key, { node, max }] of Object.entries(slices)) {
    const original = meshes.get(node);
    const clone = original.clone(true);
    clone.name = key;
    clone.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.material = mesh.material.clone();
      mesh.material.clipShadows = true;
      mesh.material.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), max * YARD_HOUSE_SCALE)];
    });
    original.parent.add(clone);
    meshes.set(key, clone);
  }
  const positions = new Map([...meshes].map(([id, node]) => [id, new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3())]));
  const originalMaterials = new Set();
  for (const id of originals) meshes.get(id).traverse(node => {
    if (node.isMesh) originalMaterials.add(node.material);
  });
  const cut = [new THREE.Plane(new THREE.Vector3(0, -1, 0), (door.floor + 1.65) * YARD_HOUSE_SCALE)];
  let assembly;

  function show(revealed, complete, view) {
    const ready = new Set(revealed);
    for (const material of originalMaterials) {
      material.clipShadows = true;
      material.clippingPlanes = view ? cut : null;
    }
    for (const [id, mesh] of meshes) {
      mesh.visible = (complete ? originals.has(id) : ready.has(id)) && (!view || !roof.has(id));
      if (slices[id] && (ready.has(slices[id].node) || (id === 'base' && ready.has('lower-walls')))) mesh.visible = false;
    }
    if (!frame.visible) { pivot.rotation.y = 0; front.target = 0; }
  }
  function setDoor(kind, open, time, immediate) {
    if (kind !== 'front' || !frame.visible) return false;
    front.from = pivot.rotation.y;
    front.target = open ? pivot.userData.angle : 0;
    front.start = time;
    if (immediate) pivot.rotation.y = front.target;
    return true;
  }
  function animateDoors(time) {
    if (pivot.rotation.y === front.target) return false;
    const t = THREE.MathUtils.clamp((time - front.start) / 500, 0, 1);
    pivot.rotation.y = t === 1 ? front.target : THREE.MathUtils.lerp(front.from, front.target, t * t * (3 - 2 * t));
    return t < 1;
  }
  function finishAssembly() {
    if (!assembly) return;
    for (const { node, y } of assembly.parts) { node.position.y = y; node.visible = true; }
    assembly = null;
  }
  function beginAssembly(section, start, duration) {
    finishAssembly();
    const parts = section.nodes.map(id => meshes.get(id)).filter(node => node?.visible).map(node => ({ node, y: node.position.y }));
    assembly = { parts, start, duration };
    for (const part of parts) part.node.visible = false;
  }
  function animateAssembly(time) {
    if (!assembly) return false;
    if (time < assembly.start) return true;
    const t = Math.min((time - assembly.start) / assembly.duration, 1);
    if (t === 1) { finishAssembly(); return false; }
    for (const { node, y } of assembly.parts) { node.visible = true; node.position.y = y + 0.25 * (1 - t) ** 3; }
    return true;
  }
  function location(section) {
    const center = new THREE.Vector3();
    for (const id of section.nodes) center.add(positions.get(id));
    return center.divideScalar(section.count);
  }
  return {
    root, count: originals.size + Object.keys(slices).length, doors: { front },
    doorway: { front: { width: door.half * 2 * YARD_HOUSE_SCALE, height: (door.head - door.floor) * YARD_HOUSE_SCALE } },
    show, location, setDoor, animateDoors, beginAssembly, animateAssembly, finishAssembly,
  };
}
