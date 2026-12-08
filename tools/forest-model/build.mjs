// Builds client/model/rung-anh-sang.glb (GLB 2.0) from tools/forest-model/scene.mjs
// following Mindstead's zero-dependency GLB packer convention and `web-3d-asset-pipeline` rules.
import { registerHooks } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'ben-three') {
      return { url: new URL('../../client/vendor/three/three.module.js', import.meta.url).href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const { scene } = await import('./scene.mjs');
const local = name => new URL(name, import.meta.url);

const doc = {
  asset: { version: '2.0', generator: 'Mindstead · Rừng Ánh Sáng GLB Builder' },
  scene: 0,
  scenes: [{ name: 'Thung Lũng Rừng Ánh Sáng', nodes: [] }],
  nodes: [],
  meshes: [],
  accessors: [],
  bufferViews: [],
  buffers: [],
  materials: [],
  textures: [],
  images: [],
};

let size = 0;
const chunks = [];

function view(data, target) {
  const buffer = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const id = doc.bufferViews.length;
  doc.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: buffer.length, ...(target ? { target } : {}) });
  const pad = Buffer.alloc((4 - (buffer.length % 4)) % 4);
  chunks.push(buffer, pad);
  size += buffer.length + pad.length;
  return id;
}

function accessor(attr, semantic) {
  const data = attr.array;
  const type = ['', 'SCALAR', 'VEC2', 'VEC3', 'VEC4'][attr.itemSize];
  const id = doc.accessors.length;
  const acc = {
    bufferView: view(data, semantic === 'INDEX' ? 34963 : 34962),
    componentType: data instanceof Uint32Array ? 5125 : data instanceof Uint16Array ? 5123 : 5126,
    count: attr.count,
    type,
  };
  if (semantic === 'POSITION') {
    acc.min = [Infinity, Infinity, Infinity];
    acc.max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < data.length; i++) {
      const k = i % 3;
      acc.min[k] = Math.min(acc.min[k], data[i]);
      acc.max[k] = Math.max(acc.max[k], data[i]);
    }
  }
  doc.accessors.push(acc);
  return id;
}

const textures = new Map();
for (const name of ['grass-detail.png', 'earth-detail.png']) {
  const id = doc.images.length;
  doc.images.push({
    name,
    bufferView: view(await readFile(local('../../assets/' + name))),
    mimeType: 'image/png',
  });
  doc.textures.push({ source: id });
  textures.set(name, id);
}

const surfaces = new Map(), shapes = new Map(), meshes = new Map();

function surface(mat) {
  if (surfaces.has(mat)) return surfaces.get(mat);
  const pbr = {
    baseColorFactor: [...mat.color.toArray(), 1],
    metallicFactor: 0,
    roughnessFactor: mat.roughness ?? 0.91,
  };
  if (mat.userData?.texture) pbr.baseColorTexture = { index: textures.get(mat.userData.texture) };
  const m = {
    name: mat.name || mat.userData?.texture || mat.color.getHexString(),
    doubleSided: mat.side === 2,
    pbrMetallicRoughness: pbr,
  };
  if (mat.userData?.unlit) {
    m.extensions = { KHR_materials_unlit: {} };
    if (!doc.extensionsUsed) doc.extensionsUsed = ['KHR_materials_unlit'];
  }
  if (mat.emissive?.getHex()) {
    m.emissiveFactor = mat.emissive.toArray().map(x => x * (mat.emissiveIntensity ?? 1));
  } else if ([0xffa325, 0x7ce8ff, 0x5be7e2].includes(mat.color.getHex())) {
    m.emissiveFactor = mat.color.toArray().map(x => x * 0.9);
  }
  const id = doc.materials.push(m) - 1;
  surfaces.set(mat, id);
  return id;
}

function shape(g) {
  if (shapes.has(g)) return shapes.get(g);
  if (!g.attributes.normal) g.computeVertexNormals();
  const attributes = {
    POSITION: accessor(g.attributes.position, 'POSITION'),
    NORMAL: accessor(g.attributes.normal, 'NORMAL'),
  };
  if (g.attributes.color) attributes.COLOR_0 = accessor(g.attributes.color, 'COLOR');
  if (g.attributes.uv) {
    const uv = g.attributes.uv.clone();
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    attributes.TEXCOORD_0 = accessor(uv, 'UV');
  }
  const out = { attributes };
  if (g.index) out.indices = accessor(g.index, 'INDEX');
  shapes.set(g, out);
  return out;
}

function packNode(obj) {
  const n = {};
  if (obj.name) n.name = obj.name;
  if (obj.isMesh) {
    const mat = surface(obj.material);
    const key = obj.geometry.id + '/' + mat;
    if (!meshes.has(key)) {
      meshes.set(key, doc.meshes.push({ primitives: [{ ...shape(obj.geometry), material: mat }] }) - 1);
    }
    n.mesh = meshes.get(key);
  }
  if (obj.position.lengthSq() > 1e-10) n.translation = obj.position.toArray();
  if (Math.abs(obj.quaternion.w - 1) > 1e-8 || obj.quaternion.x || obj.quaternion.y || obj.quaternion.z) {
    n.rotation = obj.quaternion.toArray();
  }
  if (obj.scale.x !== 1 || obj.scale.y !== 1 || obj.scale.z !== 1) n.scale = obj.scale.toArray();
  const id = doc.nodes.push(n) - 1;
  if (obj.children.length) n.children = obj.children.map(packNode);
  return id;
}

doc.scenes[0].nodes = scene.children.map(packNode);
doc.buffers = [{ byteLength: size }];

const json = Buffer.from(JSON.stringify(doc));
const jsonSize = (json.length + 3) & ~3;
const glb = Buffer.alloc(28 + jsonSize + size);
glb.write('glTF', 0);
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(jsonSize, 12);
glb.write('JSON', 16);
glb.fill(32, 20, 20 + jsonSize);
json.copy(glb, 20);
glb.writeUInt32LE(size, 20 + jsonSize);
glb.write('BIN\0', 24 + jsonSize);
Buffer.concat(chunks).copy(glb, 28 + jsonSize);

await mkdir(local('../../client/model/'), { recursive: true });
await writeFile(local('../../client/model/rung-anh-sang.glb'), glb);
console.log(`[build:forest] ${doc.nodes.length} nodes, ${doc.meshes.length} meshes, ${doc.materials.length} materials, ${(glb.length / 1024).toFixed(1)} KB -> client/model/rung-anh-sang.glb`);

// Also pack standalone single-file offline HTML: dist/rung-anh-sang.html
const readText = p => readFile(local(p), 'utf8');
const [htmlPage, license, core, three, glade, worldCode, gameCode, refJpg] = await Promise.all([
  readText('../../client/forest.html'),
  readText('../../client/vendor/three/LICENSE.txt'),
  readText('../../client/vendor/three/three.core.js'),
  readText('../../client/vendor/three/three.module.js'),
  readText('../../shared/forest-glade.mjs'),
  readText('../../client/forest-world.mjs'),
  readText('../../client/forest.mjs'),
  readFile(local('../../assets/map-references/02-weather-climates/quaternius-stylized-forest-lighting.jpg')),
]);

const srcMap = JSON.stringify({ core, three, glade, worldCode, gameCode }).replaceAll('<', '\\u003c');
const glbB64 = gzipSync(glb).toString('base64');
const refB64 = `data:image/jpeg;base64,${refJpg.toString('base64')}`;

const inlineScript = `<!--
${license}
--><script type="module">
globalThis.__FOREST_GLB_B64__=${JSON.stringify(glbB64)};
const source=${srcMap};
const urls=[];
function mod(name,deps={}){
  const code=source[name].replace(/from '([^']+)'/g,(m,p)=>{
    if(!(p in deps))throw new Error(name+': unresolved '+p);
    return 'from '+JSON.stringify(deps[p]);
  });
  const u=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  urls.push(u);return u;
}
try{
  const core=mod('core');
  const three=mod('three',{'./three.core.js':core});
  const glade=mod('glade');
  const world=mod('worldCode',{'ben-three':three,'../shared/forest-glade.mjs':glade});
  await import(mod('gameCode',{'../shared/forest-glade.mjs':glade,'./forest-world.mjs':world}));
}finally{
  urls.forEach(u=>URL.revokeObjectURL(u));
}
</script>`;

const standalone = htmlPage
  .replace('/assets/map-references/02-weather-climates/quaternius-stylized-forest-lighting.jpg', () => refB64)
  .replace(/<script type="importmap">[^<]*<\/script>\r?\n<script type="module" src="\.\/forest\.mjs"><\/script>/, () => inlineScript);

await mkdir(local('../../dist/'), { recursive: true });
await writeFile(local('../../dist/rung-anh-sang.html'), standalone);
console.log(`[build:forest] Standalone offline HTML -> dist/rung-anh-sang.html (${(standalone.length / 1024).toFixed(1)} KB)`);
