// Packs the front-end into one offline file: dist/play.html (single-player, no server needed).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { HOMESTEAD_MODELS } from '../shared/sim.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const [page, license, core, three, dqn, sim, commands, motion, homesteads, minimap, world, villageAudio, tutorial, tutorialWorld, menu, tutorialUi, session, auth, game, houseGlb, glb, valley, mapSolids, lakeside, biomeHouses, models] = await Promise.all([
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
  read('client/village-audio.mjs'),
  read('shared/tutorial.mjs'),
  read('shared/tutorial-world.mjs'),
  read('shared/menu.mjs'),
  read('client/tutorial-ui.mjs'),
  read('client/session.mjs'),
  read('client/auth.mjs'),
  read('client/game.mjs'),
  read('client/house-glb.mjs'),
  readFile(new URL('client/model/bo-ho-trang-suong.glb', root)),
  readFile(new URL('client/model/thung-lung-mindstead.glb', root)),
  read('shared/map-solids.mjs'),
  read('shared/lakeside-house-designs.mjs'),
  read('shared/biome-house-designs.mjs'),
  Promise.all(HOMESTEAD_MODELS.map(async ({ id }) => [id, gzipSync(await readFile(new URL(`assets/models/${id}.glb`, root))).toString('base64')])),
]);

const source = JSON.stringify({ core, three, dqn, sim, commands, motion, homesteads, minimap, world, villageAudio, tutorial, tutorialWorld, menu, tutorialUi, session, auth, game, houseGlb,
  mapSolids, lakeside, biomeHouses }).replaceAll('<', '\\u003c');
const glbB64 = gzipSync(glb).toString('base64');

const script = `<!--
${license}
--><script type="module">
globalThis.__MINDSTEAD_OFFLINE__=true;
globalThis.__VALLEY_GLB_B64__=${JSON.stringify(gzipSync(valley).toString("base64"))};
globalThis.__LAKE_GLB_B64__=${JSON.stringify(glbB64)};
globalThis.__HOMESTEAD_MODELS__=${JSON.stringify(Object.fromEntries(models))};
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
  const mapSolids=moduleUrl('mapSolids');
  const lakeside=moduleUrl('lakeside');
  const biomeHouses=moduleUrl('biomeHouses',{'./lakeside-house-designs.mjs':lakeside});
  const sim=moduleUrl('sim',{'./dqn.mjs':dqn,'./map-solids.mjs':mapSolids,'./lakeside-house-designs.mjs':lakeside,'./biome-house-designs.mjs':biomeHouses});
  const commands=moduleUrl('commands',{'./sim.mjs':sim});
  const motion=moduleUrl('motion');
  const homesteads=moduleUrl('homesteads',{'ben-three':three,'../shared/sim.mjs':sim});
  const minimap=moduleUrl('minimap',{'../shared/sim.mjs':sim});
  const houseGlb=moduleUrl('houseGlb');
  const world=moduleUrl('world',{'ben-three':three,'../shared/sim.mjs':sim,'./motion.mjs':motion,'./homesteads.mjs':homesteads,'./house-glb.mjs':houseGlb});
  const villageAudio=moduleUrl('villageAudio');
  const tutorial=moduleUrl('tutorial');
  const tutorialWorld=moduleUrl('tutorialWorld',{'./sim.mjs':sim,'./tutorial.mjs':tutorial});
  const menu=moduleUrl('menu');
  const tutorialUi=moduleUrl('tutorialUi',{'../shared/tutorial.mjs':tutorial});
  const session=moduleUrl('session',{'../shared/sim.mjs':sim,'../shared/commands.mjs':commands,'../shared/tutorial-world.mjs':tutorialWorld});
  const auth=moduleUrl('auth',{'../shared/sim.mjs':sim});
  await import(moduleUrl('game',{'../shared/sim.mjs':sim,'../shared/commands.mjs':commands,'../shared/menu.mjs':menu,'../shared/tutorial-world.mjs':tutorialWorld,'../shared/tutorial.mjs':tutorial,'./world.mjs':world,'./village-audio.mjs':villageAudio,'./tutorial-ui.mjs':tutorialUi,'./session.mjs':session,'./auth.mjs':auth,'./minimap.mjs':minimap}));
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
let built = page.replace(/^ *<a id="build-yard-link"[^\n]*\r?\n/m, '').replace(entry, () => script);

for (const map of ['lake','valley']) {
  const path = 'map-previews/'+map+'.jpg';
  const image = await readFile(new URL('client/'+path,root));
  built = built.replace('./'+path, 'data:image/jpeg;base64,'+image.toString('base64'));
}

await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/play.html', root), built);
console.log('Built dist/play.html:', built.length, 'bytes');
