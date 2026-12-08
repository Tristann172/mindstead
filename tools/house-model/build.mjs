import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const balcony = process.argv[2] === '--balcony';
const { parts } = await import(balcony ? './balcony.mjs' : './scene.mjs');

const local = path => new URL(path, import.meta.url);
const name = balcony ? 'Nhà gỗ Ban Công' : 'Nhà gỗ Mái Đỏ';
const file = balcony ? 'nha-go-ban-cong' : 'nha-go-mai-do';
const doc = {
  asset: { version: '2.0', generator: 'Mindstead' },
  scene: 0,
  scenes: [{ name, nodes: [0] }],
  nodes: [{ name, children: [] }],
  meshes: [],
  materials: [
    { name: 'Matte painted surfaces', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.91 } },
    { name: 'Amber window glass', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.56 },
      emissiveFactor: [0.68, 0.26, 0.055] },
  ],
  accessors: [],
  bufferViews: [],
  buffers: [],
};
const chunks = [];
let bytes = 0;

function accessor(array, index = false) {
  const data = Buffer.from(array.buffer);
  const bufferView = doc.bufferViews.push({
    buffer: 0, byteOffset: bytes, byteLength: data.length, target: index ? 34963 : 34962,
  }) - 1;
  const padding = Buffer.alloc((4 - data.length % 4) % 4);
  chunks.push(data, padding);
  bytes += data.length + padding.length;
  return doc.accessors.push({
    bufferView, componentType: index ? 5123 : 5126, count: index ? array.length : array.length / 3,
    type: index ? 'SCALAR' : 'VEC3',
  }) - 1;
}

let triangles = 0;
for (const [part, data] of parts) {
  const count = data.position.length / 3;
  assert(count <= 65536 && data.index.every(i => i >= 0 && i < count));
  assert(data.position.length === data.normal.length && data.position.length === data.color.length);
  assert(data.index.length % 3 === 0);
  triangles += data.index.length / 3;
  const attributes = {
    POSITION: accessor(Float32Array.from(data.position)),
    NORMAL: accessor(Float32Array.from(data.normal)),
    COLOR_0: accessor(Float32Array.from(data.color)),
  };
  const position = doc.accessors[attributes.POSITION];
  position.min = [Infinity, Infinity, Infinity];
  position.max = [-Infinity, -Infinity, -Infinity];
  data.position.forEach((n, i) => {
    const axis = i % 3;
    position.min[axis] = Math.min(position.min[axis], Math.fround(n));
    position.max[axis] = Math.max(position.max[axis], Math.fround(n));
  });
  assert(position.min.every(Number.isFinite) && position.max.every(Number.isFinite));
  assert(position.min[1] >= -1e-6);
  const primitive = { attributes, indices: accessor(Uint16Array.from(data.index), true), material: part === 'Amber glass' ? 1 : 0 };
  const mesh = doc.meshes.push({ name: part, primitives: [primitive] }) - 1;
  doc.nodes[0].children.push(doc.nodes.push({ name: part, mesh }) - 1);
}

doc.buffers = [{ byteLength: bytes }];
const json = Buffer.from(JSON.stringify(doc));
const jsonSize = (json.length + 3) & ~3;
const glb = Buffer.alloc(28 + jsonSize + bytes);
glb.write('glTF');
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(jsonSize, 12);
glb.write('JSON', 16);
glb.fill(32, 20, 20 + jsonSize);
json.copy(glb, 20);
glb.writeUInt32LE(bytes, 20 + jsonSize);
glb.write('BIN\0', 24 + jsonSize);
Buffer.concat(chunks).copy(glb, 28 + jsonSize);

const read = path => readFile(local(path), 'utf8');
const [template, core, three, license] = await Promise.all([
  read('viewer.html'), read('../../client/vendor/three/three.core.js'),
  read('../../client/vendor/three/three.module.js'), read('../../client/vendor/three/LICENSE.txt'),
]);
const styledTemplate = balcony ? template
  .replaceAll('Nhà gỗ Mái Đỏ', name)
  .replaceAll('nha-go-mai-do', file)
  .replace('4.65, 4.35, 0.34, 9', '6.5, 6.2, 0.34, 12')
  .replace('0.25, -0.17, 0.16', '0, -0.17, 0.38')
  .replace('0.38, 3.08, 0.12', '0, 3.6, 0.40')
  .replace('17.2, 12.5 / camera.aspect', '21.4, 18.7 / camera.aspect')
  .replaceAll('yaw = 0.61', 'yaw = 0.32')
  .replaceAll('pitch = 0.27', 'pitch = 0.21')
  .replace('0xadb9a6', '0xbac8cd')
  .replace('0xa4a36b', '0x9b9c77')
  .replace('0x8f784f', '0x847762')
  .replace('sun.position.set(-7, 12, 8)', 'sun.position.set(-5, 12, 9)')
  : template;
const html = styledTemplate
  .replace('<!-- THREE_LICENSE -->', () => '<!--\n' + license + '\n-->')
  .replace('/* THREE_SOURCES */ null', () => JSON.stringify([core, three]).replaceAll('<', '\\u003c'))
  .replace('MODEL_DATA', () => gzipSync(glb).toString('base64'));

await mkdir(local('../../dist/'), { recursive: true });
await Promise.all([
  writeFile(local('../../client/model/' + file + '.glb'), glb),
  writeFile(local('../../dist/xem-' + file + '.html'), html),
]);
console.log(`${name} · ${doc.meshes.length} meshes · ${triangles} triangles · ${Math.round(glb.length / 1024)} KiB`);
