import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createBuildings } from './buildings.mjs';
import { assemble } from './settlement.mjs';

const dest = new URL('../../dist/woodland-village/', import.meta.url);
const buildings = createBuildings();
const village = assemble(buildings);
assert.equal(buildings.length, 11);

function pack(root) {
  const doc = { asset: { version: '2.0', generator: 'Mindstead' }, scene: 0,
    scenes: [{ nodes: [0] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
  const chunks = [], materials = new Map(), shapes = new Map();
  let offset = 0, triangles = 0;
  function accessor(attribute, target, position = false) {
    const a = attribute.array;
    const bytes = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    const bufferView = doc.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target }) - 1;
    const padding = Buffer.alloc((4 - bytes.length % 4) % 4);
    chunks.push(bytes,padding);
    offset += bytes.length + padding.length;
    const acc = {
      bufferView, count: attribute.count, type: target === 34963 ? 'SCALAR' : 'VEC3',
      componentType: a instanceof Uint32Array ? 5125 : a instanceof Uint16Array ? 5123 : 5126,
    };
    if (position) {
      acc.min = [Infinity,Infinity,Infinity]; acc.max = [-Infinity,-Infinity,-Infinity];
      for (let i = 0; i < a.length; i++) {
        const axis = i % 3;
        acc.min[axis] = Math.min(acc.min[axis],a[i]); acc.max[axis] = Math.max(acc.max[axis],a[i]);
      }
      assert(acc.min.every(Number.isFinite) && acc.max.every(Number.isFinite));
    }
    return doc.accessors.push(acc) - 1;
  }
  function material(mat) {
    if (!materials.has(mat)) {
      const entry = { name: mat.emissive.getHex() ? 'Warm glass' : mat.roughness < 0.5 ? 'Stream water' : 'Matte surfaces',
        pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: mat.roughness } };
      if (mat.emissive.getHex()) entry.emissiveFactor = mat.emissive.toArray();
      materials.set(mat,doc.materials.push(entry) - 1);
    }
    return materials.get(mat);
  }
  function mesh(object) {
    const g = object.geometry;
    if (!shapes.has(g)) {
      const { position, normal, color } = g.attributes;
      assert(position.count === normal.count && position.count === color.count && g.index.count % 3 === 0);
      assert(g.index.array.every(i => i < position.count));
      triangles += g.index.count / 3;
      const primitive = { attributes: {
        POSITION: accessor(position,34962,true), NORMAL: accessor(normal,34962), COLOR_0: accessor(color,34962),
      }, indices: accessor(g.index,34963), material: material(object.material) };
      shapes.set(g,doc.meshes.push({ name: object.name, primitives: [primitive] }) - 1);
    }
    return shapes.get(g);
  }
  function node(object) {
    const entry = { name: object.name };
    const id = doc.nodes.push(entry) - 1;
    if (object.position.lengthSq()) entry.translation = object.position.toArray();
    if (object.quaternion.x || object.quaternion.y || object.quaternion.z || object.quaternion.w !== 1) {
      entry.rotation = object.quaternion.toArray();
    }
    if (Object.keys(object.userData).length > 0) entry.extras = object.userData;
    if (object.isMesh) entry.mesh = mesh(object);
    if (object.children.length) entry.children = object.children.map(node);
    return id;
  }
  node(root);
  doc.buffers.push({ byteLength: offset });
  const json = Buffer.from(JSON.stringify(doc));
  const padded = (json.length + 3) & ~3;
  const header = Buffer.alloc(28 + padded,0x20);
  header.write('glTF');
  header.writeUInt32LE(2,4);
  header.writeUInt32LE(header.length + offset,8);
  header.writeUInt32LE(padded,12);
  header.write('JSON',16);
  json.copy(header,20);
  header.writeUInt32LE(offset,20+padded);
  header.write('BIN\0',24+padded);
  return { data: Buffer.concat([header,...chunks],header.length+offset), triangles };
}

await mkdir(new URL('models/',dest),{recursive:true});
await mkdir(new URL('renders/',dest),{recursive:true});
const entries = buildings.map(asset => ({ name: asset.name, scene: asset, output: 'models/' + asset.name + '.glb' }));
entries.push({ name: 'woodland-village', scene: village, output: 'woodland-village.glb' });
for (const { name, scene, output } of entries) {
  const { data, triangles } = pack(scene);
  await writeFile(new URL(output,dest),data);
  console.log(name, triangles.toLocaleString('en-US'), 'triangles', Math.round(data.length/1024), 'KiB');
}
await writeFile(new URL('manifest.json',dest),JSON.stringify(entries.map(({ name,output }) => ({ name,output })),null,2));
