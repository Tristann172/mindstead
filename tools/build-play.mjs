// Packs the front-end into one offline file: dist/play.html (single-player, no server needed).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const [page, license, core, three, dqn, sim, commands, motion, homesteads, minimap, world, session, auth, game, houseGlb, glb, homesteadGlb] = await Promise.all([
  read('client/index.html'),
  read('client/vendor/three/LICENSE.txt'),
  read('client/vendor/three/three.core.js'),
  read('client/vendor/three/three.module.js'),
  read('shared/dqn.mjs'),
  read('shared/sim.mjs'),
  read('shared/commands.mjs'),
  read('client/motion.mjs'),
  read('client/homesteads.mjs'),
  read('client/minimap.mjs'),
  read('client/world.mjs'),
  read('client/session.mjs'),
  read('client/auth.mjs'),
  read('client/game.mjs'),
  read('client/house-glb.mjs'),
  readFile(new URL('client/model/bo-ho-trang-suong.glb', root)),
  readFile(new URL('assets/models/ruins-indigo-court-house.glb', root)),
]);

const source = JSON.stringify({ core, three, dqn, sim, commands, motion, homesteads, minimap, world, session, auth, game, houseGlb }).replaceAll('<', '\\u003c');
const glbB64 = gzipSync(glb).toString('base64');
const homesteadB64 = gzipSync(homesteadGlb).toString('base64');

const script = `<!--
${license}
--><script type="module">
globalThis.__MINDSTEAD_OFFLINE__=true;
globalThis.__LAKE_GLB_B64__=${JSON.stringify(glbB64)};
globalThis.__HOMESTEAD_GLB_B64__=${JSON.stringify(homesteadB64)};
const source=${source};
const urls=[];
function moduleUrl(name,dependencies={}) {
  const code=source[name].replace(/from '([^']+)'/g,(match,path)=>{
    if(!(path in dependencies)) throw new Error(name+': unresolved import '+path);
    return 'from '+JSON.stringify(dependencies[path]);
  });
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  urls.push(url);
  return url;
}
try {
  const core=moduleUrl('core');
  const three=moduleUrl('three',{'./three.core.js':core});
  const dqn=moduleUrl('dqn');
  const sim=moduleUrl('sim',{'./dqn.mjs':dqn});
  const commands=moduleUrl('commands',{'./sim.mjs':sim});
  const motion=moduleUrl('motion');
  const homesteads=moduleUrl('homesteads',{'ben-three':three,'../shared/sim.mjs':sim});
  const minimap=moduleUrl('minimap',{'../shared/sim.mjs':sim});
  const houseGlb=moduleUrl('houseGlb');
  const world=moduleUrl('world',{'ben-three':three,'../shared/sim.mjs':sim,'./motion.mjs':motion,'./homesteads.mjs':homesteads,'./house-glb.mjs':houseGlb});
  const session=moduleUrl('session',{'../shared/sim.mjs':sim,'../shared/commands.mjs':commands});
  const auth=moduleUrl('auth',{'../shared/sim.mjs':sim});
  await import(moduleUrl('game',{'../shared/sim.mjs':sim,'../shared/commands.mjs':commands,'./world.mjs':world,'./session.mjs':session,'./auth.mjs':auth,'./minimap.mjs':minimap}));
} catch(error) {
  const loading=document.querySelector('#loading');
  if(loading) loading.textContent='Không mở được cảnh 3D: ' + error.message;
  console.error(error);
} finally {
  urls.forEach(url=>URL.revokeObjectURL(url));
}
</script>`;

const entry = /<script type="importmap">[^<]*<\/script>\r?\n<script type="module" src="\.\/game\.mjs"><\/script>/;
if (!entry.test(page)) throw Error('Game entry point was not found in client/index.html');
const built = page.replace(/^ *<a id="build-yard-link"[^\n]*\r?\n/m, '').replace(entry, () => script);

await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/play.html', root), built);
console.log('Built dist/play.html:', built.length, 'bytes');
