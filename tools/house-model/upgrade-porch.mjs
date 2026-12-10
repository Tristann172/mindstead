import { readFile, writeFile } from 'node:fs/promises';
import * as THREE from '../../client/vendor/three/three.module.js';
import { TERRACOTTA_PALETTE } from './terracotta.mjs';
import { writer } from './glb-writer.mjs';

const modelPath = new URL('../../assets/models/01-red-roof-porch-house.glb', import.meta.url);
const actorPath = new URL('../../assets/models/an-kha-builder.glb', import.meta.url);
const WIDTHS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TYPES = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

async function readGlb(path) {
  const bytes = await readFile(path);
  const length = bytes.readUInt32LE(12);
  return { doc: JSON.parse(bytes.toString('utf8', 20, 20 + length)), bin: bytes.subarray(28 + length) };
}

function sourceValues({ doc, bin }, index) {
  const a = doc.accessors[index];
  const v = doc.bufferViews[a.bufferView];
  return new TYPES[a.componentType](bin.buffer, bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count * WIDTHS[a.type]);
}

function boxBatch() {
  const pos = [], normals = [], colors = [], indices = [];
  const box = new THREE.BoxGeometry();
  function add(center, size, color, angle = 0) {
    const p = box.getAttribute('position');
    const n = box.getAttribute('normal');
    const offset = pos.length / 3;
    const v = new THREE.Vector3();
    const axis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).multiply(new THREE.Vector3(...size)).applyAxisAngle(axis, angle);
      pos.push(v.x + center[0], v.y + center[1], v.z + center[2]);
      v.fromBufferAttribute(n, i).applyAxisAngle(axis, angle);
      normals.push(v.x, v.y, v.z);
      colors.push(...color);
    }
    for (const index of box.index.array) indices.push(offset + index);
  }
  function primitive(writer, material = 0) {
    return {
      attributes: {
        POSITION: writer.accessor(Float32Array.from(pos), 'VEC3', true),
        NORMAL: writer.accessor(Float32Array.from(normals), 'VEC3'),
        COLOR_0: writer.accessor(Float32Array.from(colors), 'VEC3'),
      },
      indices: writer.accessor(Uint16Array.from(indices), 'SCALAR'), material,
    };
  }
  return { add, primitive };
}

const palette = TERRACOTTA_PALETTE.map(hex => new THREE.Color(hex).toArray());
const tileColor = (row, col, side) => palette[((row * 19 + col * 11 + row * col * 2 + side * 13) % palette.length + palette.length) % palette.length];

function paintRoofs(source, write) {
  const doc = source.doc;
  const main = doc.meshes[doc.nodes[34].mesh].primitives[0];
  const roof = sourceValues(source, main.attributes.POSITION);
  const colors = sourceValues(source, main.attributes.COLOR_0);
  if (roof.length / 3 !== 428 * 108 + 16 * 58) throw Error('Unexpected primary roof geometry.');
  for (let tile = 0; tile < 428; tile++) {
    const first = tile * 108;
    const x = roof[(first + 20) * 3];
    const z = roof[(first + 20) * 3 + 2];
    const color = tileColor(Math.floor(Math.abs(z) / 0.21), Math.round((x + 2.53) / 0.16), z < 0 ? 0 : 1);
    for (let v = first; v < first + 108; v++) colors.set(color, v * 3);
  }
  const porch = doc.meshes[doc.nodes[39].mesh].primitives[0];
  const positions = sourceValues(source, porch.attributes.POSITION);
  const normals = sourceValues(source, porch.attributes.NORMAL);
  const indices = sourceValues(source, porch.indices);
  const p = [], n = [], c = [], idx = [];
  if (positions.length / 3 !== 8 * 13 * 84 || indices.length !== 8 * 13 * 84) throw Error('Unexpected porch roof geometry.');
  for (let row = 0; row < 8; row++) {
    const count = row % 2 ? 14 : 13;
    let left = -1.57;
    for (let col = 0; col < count; col++) {
      const width = count === 14 && (col === 0 || col === 13) ? 0.14 : 0.28;
      const input = (row * 13 + Math.min(col, 12)) * 84;
      const oldX = -1.43 + Math.min(col, 12) * 0.28;
      const newX = left + width / 2;
      const factor = width / 0.28;
      const offset = p.length / 3;
      const color = tileColor(row, col, 2);
      for (let v = input; v < input + 84; v++) {
        p.push(newX + (positions[v * 3] - oldX) * factor, positions[v * 3 + 1], positions[v * 3 + 2]);
        const normal = new THREE.Vector3(normals[v * 3] / factor, normals[v * 3 + 1], normals[v * 3 + 2]).normalize();
        n.push(...normal);
        c.push(...color);
        idx.push(offset + indices[v] - input);
      }
      left += width;
    }
  }
  porch.attributes = {
    POSITION: write.accessor(Float32Array.from(p), 'VEC3', true),
    NORMAL: write.accessor(Float32Array.from(n), 'VEC3'),
    COLOR_0: write.accessor(Float32Array.from(c), 'VEC3'),
  };
  porch.indices = write.accessor(Uint16Array.from(idx), 'SCALAR');
}

const front = { node: 14, parent: 9, width: 1.06, x: -0.515, z: 0.25, name: 'Cửa chính' };
const side = { node: 26, parent: 22, width: 0.98, x: -0.475, z: 0.263, name: 'Cửa hiên' };
const doorBottom = 0.49;
const doorTop = 2.62;
const doorAngle = 95 * Math.PI / 180;

function addOpenings(source, write) {
  const doc = source.doc;
  const paneNodes = [12, 21, 25, 30];
  const glass = doc.materials.push({
    name: 'Window glass',
    alphaMode: 'BLEND',
    doubleSided: true,
    pbrMetallicRoughness: { baseColorFactor: [0.81, 0.94, 0.98, 0.22], metallicFactor: 0, roughnessFactor: 0.16 },
  }) - 1;
  const sourceWall = doc.meshes[doc.nodes[41].mesh].primitives[0];
  const wallColors = sourceValues(source, sourceWall.attributes.COLOR_0);
  const walls = boxBatch();
  for (const [face, node] of paneNodes.entries()) {
    const pane = doc.meshes[doc.nodes[node].mesh].primitives[0];
    pane.material = glass;
    delete pane.attributes.COLOR_0;
    const p = sourceValues(source, pane.attributes.POSITION);
    const holes = [];
    for (let start = 0; start < p.length; start += 24 * 3) {
      const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
      for (let i = start; i < start + 24 * 3; i += 3) {
        min[0] = Math.min(min[0], p[i]); max[0] = Math.max(max[0], p[i]);
        min[1] = Math.min(min[1], p[i + 1]); max[1] = Math.max(max[1], p[i + 1]);
      }
      holes.push([min[0] - 0.018, max[0] + 0.018, min[1] - 0.018, max[1] + 0.018]);
    }
    const door = [front, null, side, null][face];
    if (door) holes.push([-door.width / 2, door.width / 2, doorBottom, doorTop]);
    const angle = [0, Math.PI, Math.PI / 2, -Math.PI / 2][face];
    const sin = Math.sin(angle), cos = Math.cos(angle);
    for (const [story, [bottom, top, halfX, halfZ]] of [[0.49, 2.77, 2.475, 2.225], [2.77, 5.02, 2.545, 2.295]].entries()) {
      const across = face < 2 ? halfX : halfZ;
      const outside = (face < 2 ? halfZ : halfX) - 0.075;
      const local = holes.filter(([, , lo, hi]) => lo < top && hi > bottom);
      const xs = [...new Set([-across, ...local.flatMap(h => h.slice(0, 2)), across])].sort((a, b) => a - b);
      const ys = [...new Set([bottom, ...local.flatMap(h => h.slice(2).map(y => Math.max(bottom, Math.min(y, top)))), top])].sort((a, b) => a - b);
      const color = [...wallColors.subarray((24 * (1 + story) + 8) * 3, (24 * (1 + story) + 8) * 3 + 3)];
      for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
        const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2;
        if (local.some(([left, right, low, high]) => x > left && x < right && y > low && y < high)) continue;
        walls.add([x * cos + outside * sin, y, -x * sin + outside * cos], [xs[i + 1] - xs[i], ys[j + 1] - ys[j], 0.15], color, angle);
      }
    }
  }
  const base = [...wallColors.subarray(0, 3)];
  walls.add([0, 0.245, 0], [5, 0.49, 4.5], base);
  const oak = new THREE.Color('#88613d').toArray();
  for (const y of [0.47, 2.73]) {
    for (let i = 0; i < 15; i++) walls.add([(i - 7) * 0.318, y, 0], [0.315, 0.079, 4.2], oak);
  }
  doc.meshes[doc.nodes[41].mesh].primitives = [walls.primitive(write)];

  doc.animations = [];
  for (const door of [front, side]) {
    const doorNode = doc.nodes[door.node];
    const original = doc.meshes[doorNode.mesh].primitives[0];
    const v = sourceValues(source, original.attributes.POSITION);
    const pos = Float32Array.from(v.subarray(24 * 3));
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] -= door.x;
      pos[i + 2] -= door.z;
    }
    const leaf = {
      ...original,
      attributes: {
        POSITION: write.accessor(pos, 'VEC3', true),
        NORMAL: write.accessor(sourceValues(source, original.attributes.NORMAL).subarray(24 * 3), 'VEC3'),
        COLOR_0: write.accessor(sourceValues(source, original.attributes.COLOR_0).subarray(24 * 3), 'VEC3'),
      },
      indices: write.accessor(Uint16Array.from(sourceValues(source, original.indices).filter(i => i >= 24), i => i - 24), 'SCALAR'),
    };
    const brown = new THREE.Color('#57361f').toArray();
    const backing = boxBatch();
    backing.add([-door.x, 1.545, -0.041], [door.width - 0.08, 2.06, 0.052], new THREE.Color('#79502e').toArray());
    const frame = boxBatch();
    for (const x of [-1, 1]) frame.add([x * (door.width / 2 + 0.045), 1.575, 0.11], [0.09, 2.18, 0.25], brown);
    frame.add([0, 2.663, 0.11], [door.width + 0.18, 0.086, 0.25], brown);
    doc.meshes[doorNode.mesh].primitives = [frame.primitive(write)];
    const mesh = doc.meshes.push({ name: door.name, primitives: [leaf, backing.primitive(write)] }) - 1;
    const node = doc.nodes.push({
      name: door.name,
      translation: [door.x, 0, door.z],
      mesh,
      extras: { door: door.node === 14 ? 'front' : 'porch', angle: doorAngle, width: door.width, height: doorTop - 0.5095 },
    }) - 1;
    doorNode.children = [node];
    const seconds = Float32Array.from([0, 0.125, 0.25, 0.375, 0.5]);
    const input = write.accessor(seconds, 'SCALAR', true);
    for (const [action, reverse] of [['Mở', false], ['Đóng', true]]) {
      const rotations = Float32Array.from([...seconds].flatMap(second => {
        const t = reverse ? 1 - second * 2 : second * 2;
        const rotation = doorAngle * t * t * (3 - 2 * t);
        return [0, Math.sin(rotation / 2), 0, Math.cos(rotation / 2)];
      }));
      doc.animations.push({ name: `${action} ${door.name.toLowerCase()}`, samplers: [{ input, output: write.accessor(rotations, 'VEC4'), interpolation: 'LINEAR' }],
        channels: [{ sampler: 0, target: { node, path: 'rotation' } }] });
    }
  }
}

async function exportBuilder() {
  const { doc: src, bin } = await readGlb(new URL('../../client/model/bo-ho-trang-suong.glb', import.meta.url));
  const actor = src.nodes.findIndex(node => node.name === 'An Kha' && node.children?.length);
  if (actor < 0) throw Error('Không tìm thấy An Kha trong GLB của game.');
  const doc = {
    asset: { version: '2.0', generator: 'Mindstead · An Kha' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [], meshes: [], materials: [], buffers: [{}], bufferViews: [], accessors: [],
  };
  const write = writer(doc);
  const accessors = new Map();
  function copyAccessor(id) {
    if (!accessors.has(id)) {
      const source = src.accessors[id];
      const view = src.bufferViews[source.bufferView];
      const bufferView = write.view(bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength));
      accessors.set(id, doc.accessors.push({ ...source, bufferView }) - 1);
    }
    return accessors.get(id);
  }
  const meshes = new Map();
  const materials = new Map();
  function copyMaterial(id) {
    if (!materials.has(id)) {
      const material = src.materials[id];
      if (material.pbrMetallicRoughness?.baseColorTexture) throw Error('Unexpected texture on An Kha.');
      materials.set(id, doc.materials.push(material) - 1);
    }
    return materials.get(id);
  }
  function copyNode(i) {
    const original = src.nodes[i];
    const node = { ...original };
    if (i === actor) {
      delete node.translation;
      delete node.rotation;
    }
    const id = doc.nodes.push(node) - 1;
    if (original.mesh !== undefined) {
      if (!meshes.has(original.mesh)) {
        const mesh = src.meshes[original.mesh];
        const primitives = mesh.primitives.map(primitive => ({
          ...primitive,
          attributes: Object.fromEntries(Object.entries(primitive.attributes).map(([name, accessor]) => [name, copyAccessor(accessor)])),
          material: copyMaterial(primitive.material),
          indices: copyAccessor(primitive.indices),
        }));
        meshes.set(original.mesh, doc.meshes.push({ ...mesh, primitives }) - 1);
      }
      node.mesh = meshes.get(original.mesh);
    }
    if (original.children) node.children = original.children.map(copyNode);
    return id;
  }
  copyNode(actor);
  await write.save(actorPath);
}

function addBuriedFoundation(doc, write) {
  const depth = 1.4;
  const baseColor = new THREE.Color('#776e60').toArray();
  const stones = ['#82786b', '#746c60', '#8a8070'].map(color => new THREE.Color(color).toArray());
  for (const [side, id] of [2, 4, 6, 8].entries()) {
    const node = doc.nodes[id];
    if (node.name !== 'Coursed masonry') throw Error('Không tìm thấy mặt móng nhà mái đỏ.');
    const half = side < 2 ? 2.55 : 2.30;
    const top = 0.012;
    const base = boxBatch();
    base.add([0, (top - depth) / 2, -0.035], [2 * half, top + depth, 0.21], baseColor);
    const courses = 7;
    for (let row = 0; row < courses; row++) {
      const y = -(row + 0.5) * depth / courses;
      const span = (2 * half) / (side < 2 ? 13 : 12);
      for (let i = -1; i * span < 2 * half; i++) {
        const start = (i + (row % 2) / 2) * span - half;
        const left = Math.max(-half, start + 0.012);
        const right = Math.min(half, start + span - 0.012);
        if (right <= left) continue;
        base.add([(left + right) / 2, y, 0.065],
          [right - left, depth / courses - 0.021, 0.03], stones[(row + i + 3) % stones.length]);
      }
    }
    doc.meshes[node.mesh].primitives.push(base.primitive(write));
  }
  doc.asset.extras.foundationDepth = depth;
}

const source = await readGlb(process.argv[2] ?? modelPath);
if (!source.doc.asset.extras?.constructionUpgrade || !source.doc.asset.extras?.foundationDepth) {
  const write = writer(source.doc, source.bin);
  if (!source.doc.asset.extras?.constructionUpgrade) {
    paintRoofs(source, write);
    addOpenings(source, write);
    source.doc.nodes[0].scale = [1.25, 1.25, 1.25];
    source.doc.asset.extras = { ...source.doc.asset.extras, constructionUpgrade: true };
  }
  if (!source.doc.asset.extras.foundationDepth) addBuriedFoundation(source.doc, write);
  await write.save(modelPath);
}
await exportBuilder();
