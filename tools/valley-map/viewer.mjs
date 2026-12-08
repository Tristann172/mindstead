import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const output=new URL('../../dist/map-mindstead/',import.meta.url);
const [template,core,three,glb]=await Promise.all([
  readFile(new URL('viewer.html',import.meta.url),'utf8'),
  readFile(new URL('../../client/vendor/three/three.core.js',import.meta.url)),
  readFile(new URL('../../client/vendor/three/three.module.js',import.meta.url)),
  readFile(new URL('thung-lung-mindstead.glb',output)),
]);
const bundle=JSON.stringify([core,three,glb].map(value=>gzipSync(value).toString('base64')));
await writeFile(new URL('xem-map-mindstead-3d.html',output),
  template.replace('/* MAP_BUNDLE */ null',()=>bundle));
