import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [page, license, core, three, sim, motion, world, game, glb] = await Promise.all([
  read('./index.html'),
  read('./vendor/three/LICENSE.txt'),
  read('./vendor/three/three.core.js'),
  read('./vendor/three/three.module.js'),
  read('./lake-model/sim.mjs'),
  read('./motion.mjs'),
  read('./world.mjs'),
  read('./game.mjs'),
  readFile(new URL('./lake-model/bo-ho-trang-suong.glb', import.meta.url)),
]);

const source = JSON.stringify({
  core,
  three,
  sim,
  motion,
  world,
  game,
}).replaceAll('<', '\\u003c');

const glbB64 = gzipSync(glb).toString('base64');

const script = `<!--
${license}
--><script type="module">
globalThis.__LAKE_GLB_B64__=${JSON.stringify(glbB64)};
const source=${source};
const urls=[];
function moduleUrl(name,dependencies={}) {
  const code=source[name].replace(/from '([^']+)'/g,(match,path)=>
    dependencies[path]?'from '+JSON.stringify(dependencies[path]):match);
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  urls.push(url);
  return url;
}
try {
  const core=moduleUrl('core');
  const three=moduleUrl('three',{'./three.core.js':core});
  const sim=moduleUrl('sim');
  const motion=moduleUrl('motion');
  const world=moduleUrl('world',{'ben-three':three,'./lake-model/sim.mjs':sim,'./motion.mjs':motion});
  await import(moduleUrl('game',{'./lake-model/sim.mjs':sim,'./world.mjs':world}));
} catch(error) {
  const goal=document.querySelector('#goal');
  goal.textContent='Không mở được cảnh 3D. Hãy dùng trình duyệt có WebGL 2.';
  const loading=document.querySelector('#loading');
  if(loading) loading.textContent='Không mở được cảnh 3D: ' + error.message;
  console.error(error);
} finally {
  urls.forEach(url=>URL.revokeObjectURL(url));
}
</script>`;

const built = page.replace(
  '<script type="importmap">{"imports":{"ben-three":"./vendor/three/three.module.js"}}</script>\n<script type="module" src="./game.mjs"></script>',
  () => script
);
const builtNormalized = built === page
  ? page.replace(
      '<script type="importmap">{"imports":{"ben-three":"./vendor/three/three.module.js"}}</script>\r\n<script type="module" src="./game.mjs"></script>',
      () => script
    )
  : built;

if (builtNormalized === page) throw Error('Game entry point was not found');
await writeFile(new URL('./play.html', import.meta.url), builtNormalized);
console.log('Built play.html successfully:', builtNormalized.length, 'bytes (lake-model GLB base)');
