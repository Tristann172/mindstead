import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const dir = new URL('../../dist/woodland-village/',import.meta.url);
const read = file => readFile(new URL(file,dir));
const assets = JSON.parse(await read('manifest.json'));
assert.equal(assets.length,12);

async function parse(asset) {
  const data = await read(asset.output);
  assert.equal(data.toString('utf8',0,4),'glTF');
  assert.equal(data.readUInt32LE(4),2);
  assert.equal(data.readUInt32LE(8),data.length);
  const jsonLen = data.readUInt32LE(12), doc = JSON.parse(data.subarray(20,20+jsonLen));
  const offset = 28+jsonLen;
  assert.equal(data.readUInt32LE(offset-8),doc.buffers[0].byteLength);
  assert.equal(doc.cameras,undefined);
  assert.equal(doc.extensions?.KHR_lights_punctual,undefined);
  const meshDigest = id => {
    const hash = createHash('sha256');
    for (const primitive of doc.meshes[id].primitives) {
      hash.update(JSON.stringify(doc.materials[primitive.material]));
      for (const accessor of [...Object.values(primitive.attributes),primitive.indices]) {
        const { bufferView } = doc.accessors[accessor];
        const { byteOffset, byteLength } = doc.bufferViews[bufferView];
        assert.equal(byteOffset%4,0);
        assert(byteOffset+byteLength <= doc.buffers[0].byteLength);
        hash.update(data.subarray(offset+byteOffset,offset+byteOffset+byteLength));
      }
    }
    return hash.digest('hex');
  };
  function signature(id) {
    const node = doc.nodes[id];
    return [node.name ?? null,node.mesh === undefined ? null : meshDigest(node.mesh),
      (node.children || []).map(signature)];
  }
  return { doc, signature };
}

const village = await parse(assets.at(-1));
const groups = village.doc.nodes[0].children.map(i => village.doc.nodes[i]);
assert.equal(groups.length,6);
const buildingNodes = groups.find(n => n.name.startsWith('Buildings')).children;
assert.equal(buildingNodes.length,11);
for (const [i,asset] of assets.slice(0,-1).entries()) {
  const own = await parse(asset);
  assert.equal(own.doc.nodes[0].name,asset.name);
  assert.equal(own.doc.nodes[0].translation,undefined);
  assert.equal(own.doc.nodes[0].rotation,undefined);
  assert.deepEqual(own.signature(0),village.signature(buildingNodes[i]));
  if (asset.name.startsWith('06')) {
    const wheel = own.doc.nodes.find(n => n.name === 'Waterwheel - axle pivot');
    assert(wheel.children.length > 0);
    assert.deepEqual(wheel.extras.rotationAxis,[1,0,0]);
    assert(wheel.translation[1]>1&&wheel.translation[0]>0);
  }
}
const buildings = buildingNodes.map(i => village.doc.nodes[i]);
assert.equal(buildings[4].translation[1],buildings[6].translation[1]);
assert.equal(buildings[7].translation[1],buildings[6].translation[1]+3.22);
assert.equal(buildings[4].translation[2],buildings[7].translation[2]);
assert.equal(buildings[6].translation[2],buildings[7].translation[2]);
console.log('11 reusable GLBs match the village geometry and materials. Passage and waterwheel pivots verified.');

if (!process.argv.includes('--renders')) process.exit(0);
function jpegSize(file) {
  assert.equal(file.readUInt16BE(0),0xffd8);
  let i = 2;
  while (i < file.length) {
    const marker = file.readUInt16BE(i);
    if (marker === 0xffc0 || marker === 0xffc2) return [file.readUInt16BE(i+7),file.readUInt16BE(i+5)];
    i += file.readUInt16BE(i+2)+2;
  }
  throw new Error('JPEG has no size header');
}
const titles = ['Nhà mái đỏ có hiên bên','Nhà nhỏ cửa sổ tròn','Nhà hai tầng có ban công','Nhà chữ U có sân trong',
  'Nhà nền đá có cầu thang','Cối xay nước','Hội quán tầng trên đua ra','Hành lang gỗ có mái',
  'Tháp canh đá','Chòi quan sát gỗ','Xưởng ven rừng','Toàn làng'];
const sections = [];
for (const [i,asset] of assets.entries()) {
  const views = i === 11 ? [['overview','Toàn cảnh trên cao'],['street','Từ lối rừng']] : [['front','Góc trước'],['rear','Góc sau']];
  const previews = [];
  for (const [view,label] of views) {
    const path = 'renders/'+asset.name+'-'+view+'.jpg';
    const image = await read(path);
    assert.deepEqual(jpegSize(image),[3840,2160],path);
    previews.push(`<figure><a href="${path}"><img src="${path}" width="3840" height="2160" loading="lazy" alt="${titles[i]} · ${label}"></a><figcaption>${label}</figcaption></figure>`);
  }
  sections.push(`<section><h2>${titles[i]}</h2><a href="${asset.output}" download>Tải GLB</a><div class="views">${previews.join('')}</div></section>`);
}
const page = `<!doctype html>
<html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mindstead Woodland Village</title>
<style>body{margin:0 auto;max-width:1340px;padding:clamp(16px,4vw,60px);background:#e8ece4;color:#28392f;font:16px system-ui}h1{font:clamp(35px,5vw,72px) Georgia;margin:.1em 0 .37em}h2{font:29px Georgia;margin:0;display:inline-block}a{color:#234d41}section>a{margin-left:14px}section{padding:24px 0;border-top:1px solid #9ba99c}.views{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,390px),1fr));gap:12px;margin-top:15px}figure{margin:0}img{display:block;width:100%;height:auto;border-radius:6px}figcaption{padding:6px 0}</style>
<h1>Mindstead Woodland Village</h1>
<p>11 mô hình riêng và một mô hình toàn làng. Chọn ảnh để mở bản 4K.</p>
${[sections.at(-1),...sections.slice(0,-1)].join('\n')}
</html>`;
await writeFile(new URL('index.html',dir),page);
console.log('24 presentation images verified at 3840 x 2160. Gallery created.');
