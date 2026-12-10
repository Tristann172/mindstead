// Flat-world 5-biome level data, waypoint navigation, incidents, and a per-NPC Deep Q-Network (shared/dqn.mjs).
import { createBrain, predictQ, remember, nudge, serializeBrain, deserializeBrain, untrained, extractTopWeights, applyInheritedWeights } from './dqn.mjs';
import { MAP_SOLIDS } from './map-solids.mjs';
import { LAKESIDE_HOUSES } from './lakeside-house-designs.mjs';
import { BIOME_HOUSES } from './biome-house-designs.mjs';

export const DAY_SECONDS = 24 * 60;
const NEED_RATE = 75 / DAY_SECONDS;

export const CAMP = { x: 0, z: 0 };

export const BIOMES = [
  { id: 'lake_camp', name: 'Bờ Hồ Trăng Sương', shortName: 'Trại Hồ', x: 0, z: 0, radius: 38, speedMult: 1.0, energyMult: 1.0, nightDanger: 0.1 },
  { id: 'deep_forest', name: 'Rừng Sâu Phía Bắc', shortName: 'Rừng Sâu', x: 0, z: -58, radius: 20, speedMult: 0.92, energyMult: 1.15, nightDanger: 0.85 },
  { id: 'rocky_gorge', name: 'Bãi Đá & Khe Gió', shortName: 'Bãi Đá', x: -58, z: 0, radius: 20, speedMult: 0.9, energyMult: 1.35, nightDanger: 0.75 },
  { id: 'reed_marsh', name: 'Đầm Lầy Lau Sậy', shortName: 'Đầm Lầy', x: 0, z: 58, radius: 20, speedMult: 0.78, energyMult: 1.2, nightDanger: 0.7 },
  { id: 'ancient_ruins', name: 'Bãi Bồi Tàn Tích Cổ', shortName: 'Tàn Tích', x: 62, z: 0, radius: 20, speedMult: 0.95, energyMult: 1.25, nightDanger: 0.95 },
];

/** The open world: everything inside this radius is walkable, except obstacles below (no roads any more). */
export const WORLD_RADIUS = 116;

/** Clumps of trees between the regions: chokepoints framing the 4 biome gates + outer diagonal ridges. */
export const GROVES = [
  // North gate (pass around x=-2, z=-42)
  { x: -12, z: -43, r: 4.5 }, { x: 9, z: -43, r: 4.5 }, { x: -20, z: -45, r: 3.5 }, { x: 18, z: -44, r: 4.0 },
  // West gate (pass around x=-41, z=2)
  { x: -42, z: -6.5, r: 3.0 }, { x: -42, z: 11.0, r: 4.0 }, { x: -38, z: 19.0, r: 3.5 },
  // South gate (pass around x=0, z=42)
  { x: -11, z: 44, r: 4.5 }, { x: 11, z: 44, r: 4.5 }, { x: -21, z: 46, r: 3.5 }, { x: 22, z: 47, r: 3.5 },
  // East gate (pass around x=42, z=-2)
  { x: 42, z: -11.5, r: 4.0 }, { x: 44, z: 6.5, r: 3.0 }, { x: 38, z: -20, r: 4.0 },
  // Outer diagonal ridges
  { x: -50, z: -40, r: 3.5 }, { x: 50, z: -38, r: 3.5 },
];

/** Square building plots (PLOT_SIZE wide) grouped into 4 distinct hamlets facing shared courtyards. */
export const PLOT_SIZE = 5;
export const LAKE_PLOT_SIZE = 20;
export const plotSizeAt = state => state?.mapId === 'valley' ? PLOT_SIZE : LAKE_PLOT_SIZE;
export const HOUSE_SITE = { scale: 1.25, z: -0.9, approachX: -1.8, approachZ: 6.1 };
export const HOMESTEAD_MODELS = Object.values({ ...LAKESIDE_HOUSES, ...BIOME_HOUSES });
const modelsByBiome = new Map();
for (const model of HOMESTEAD_MODELS) {
  if (!modelsByBiome.has(model.biome)) modelsByBiome.set(model.biome, new Map());
  modelsByBiome.get(model.biome).set(model.design.style, model);
}
const tradeHouse = { wood: 'workshop', coal: 'workshop', herbs: 'garden', food: 'garden', reeds: 'fishing', relic: 'lantern', water: 'tea', support: 'tea' };
export function houseDesignForPlot(plot, npc) {
  const biome = Math.hypot(plot.x, plot.z) < 48 ? 'lake_camp' : getBiomeAt(plot.x, plot.z).id;
  const models = modelsByBiome.get(biome);
  return models.get(tradeHouse[npc?.skill] ?? 'tea');
}
const HAMLET_GROUPS = [
  {
    hamlet: 'Xóm Chợ',
    coords: [[-39, -57, 138], [-67, -31, 57], [37, -57, -35], [32, -82, 26], [62, -54, -58], [62, -79, -13]],
  },
  {
    hamlet: 'Xóm Bến Nước',
    coords: [[-39, 46, 110], [-31, 71, 159], [38, 23, -114], [33, 62, -142], [37, 87, 172], [12, 90, -178]],
  },
  {
    hamlet: 'Xóm Tiền Tiêu Tây',
    coords: [[-92, -39, 82], [-64, -60, -19], [-46, -85, 33], [-84, 35, 63], [-64, 61, 126], [-91, 10, 101]],
  },
  {
    hamlet: 'Xóm Tiền Tiêu Đông',
    coords: [[66, 33, -118], [91, 34, -83], [81, 59, -132], [92, -18, -66], [87, -43, -39], [7, -94, 15]],
  },
];
// Keep the slot IDs and hamlet assignment stable for existing saves.
export const HOUSE_PLOTS = HAMLET_GROUPS.flatMap(g =>
  g.coords.map(([x, z, degrees]) => ({ x, z, hamlet: g.hamlet, yaw: degrees * Math.PI / 180 }))
).map((p, id) => ({ id, ...p }));

const SOLID_CELL = 4;
const solidGrid = new Map();
const solidKey = (x, z) => x + z * 1024;
for (const solid of MAP_SOLIDS) {
  const [x, z, r] = solid;
  for (let a = Math.floor((x - r) / SOLID_CELL); a <= Math.floor((x + r) / SOLID_CELL); a++) {
    for (let b = Math.floor((z - r) / SOLID_CELL); b <= Math.floor((z + r) / SOLID_CELL); b++) {
      const key = solidKey(a, b);
      if (!solidGrid.has(key)) solidGrid.set(key, []);
      solidGrid.get(key).push(solid);
    }
  }
}

export function plotFitsLand(plot) {
  const h = LAKE_PLOT_SIZE / 2;
  if (MAP_SOLIDS.some(([x, z, , r]) =>
    Math.hypot(Math.max(0, Math.abs(plot.x - x) - h), Math.max(0, Math.abs(plot.z - z) - h)) <= r + 0.6)) return false;
  for (let x = -h; x <= h; x++) for (let z = -h; z <= h; z++) {
    if (!canWalk(plot.x + x, plot.z + z) || lakeAt(plot.x + x, plot.z + z)) return false;
  }
  return true;
}

function houseBounds(plot, npc, level) {
  const { width, front, landing, style } = houseDesignForPlot(plot, npc).design;
  const { scale, z } = HOUSE_SITE;
  const half = width * scale / 2 + 0.17;
  const wing = (style === 'workshop' || style === 'garden') && level >= 2;
  const bounds = [[-half, half, -front * scale + z - 0.17, front * scale + z + 0.22]];
  if (level >= 2 && (style === 'tea' || style === 'fishing')) bounds.push([-half, half, front * scale + z, landing * scale + z + 0.21]);
  if (wing) bounds.push([half - 0.25, half + 2.35, -2.48 + z, 2.86 + z]);
  return bounds;
}

function insideHouse(plot, npc, level, x, z, pad = 0) {
  const dx = x - plot.x, dz = z - plot.z;
  if (Math.abs(dx) > 10 || Math.abs(dz) > 10) return false;
  const cos = Math.cos(plot.yaw), sin = Math.sin(plot.yaw);
  const u = dx * cos - dz * sin, v = dx * sin + dz * cos;
  return houseBounds(plot, npc, level).some(([x0, x1, z0, z1]) =>
    u > x0 - pad && u < x1 + pad && v > z0 - pad && v < z1 + pad);
}

export const NPC_HIT_RADIUS = 0.52;
function houseBlocks(state, x, z) {
  if (state?.mapId === "valley") return false;
  for (const n of state?.npcs ?? []) {
    if (n.dead) continue;
    const main = HOUSE_PLOTS[n.plotId], second = HOUSE_PLOTS[n.plot2Id];
    const level = houseLevel(n);
    if (main && level) {
      if (insideHouse(main, n, level, x, z, 0.21)) return true;
      if (Math.abs(x - main.x) <= 10 && Math.abs(z - main.z) <= 10) {
        if (n.hasHearth && blocksAt(main, 7.1, 1.8, 0.69, x, z)) return true;
        if (n.hasGarden && blocksAt(main, -6.7, -1.15, 1.2, x, z)) return true;
        if (level >= 3 || (HOME_SOURCES[n.skill] && hasPerk(state, n, n.skill))) {
          const amenity = plotAmenity(main, n);
          if (blocksAt(main, amenity.x, amenity.z, 1.18, x, z)) return true;
        }
      }
    }
    if (second && insideHouse(second, n, house2Level(n), x, z, 0.21)) return true;
  }
  return false;
}

function blocksAt(plot, u, v, radius, x, z) {
  const point = pointOnPlot(plot, u, v);
  return (x - point.x) ** 2 + (z - point.z) ** 2 < radius * radius;
}
const valleyHamlets = [
  {hamlet:'Xóm Lối Chợ', entry:[27,-24], sites:[[22,-30],[31,-31],[25,-39]]},
  {hamlet:'Xóm Đường Hầm', entry:[41,-52], sites:[[35,-49],[40,-59],[48,-56]]},
  {hamlet:'Xóm Bến Nước', entry:[44,18], sites:[[42,11],[50,16],[45,25]]},
  {hamlet:'Xóm Đồng Liễu', entry:[63,21], sites:[[60,13],[69,18],[64,28]]},
  {hamlet:'Xóm Đồi Tây', entry:[-45,-22], sites:[[-50,-24],[-40,-25],[-43,-15]]},
  {hamlet:'Xóm Rìa Thông', entry:[-69,-21], sites:[[-70,-28],[-76,-18],[-68,-12]]},
  {hamlet:'Xóm Đường Mỏ', entry:[-53,56], sites:[[-60,53],[-53,62],[-46,55]]},
  {hamlet:'Xóm Rừng Nam', entry:[-36,67], sites:[[-44,69],[-37,76],[-29,68]]},
];
export const VALLEY_PLOTS=valleyHamlets.flatMap(({hamlet,entry:[faceX,faceZ],sites})=>
  sites.map(([x,z])=>({hamlet,faceX,faceZ,x,z}))
).map((plot,id)=>({id,...plot}));
export const plotsAt = state => state?.mapId==='valley' ? VALLEY_PLOTS : BUILDABLE_PLOTS;

// Resource spots. `rate` = how much grows back per game day (continuously); an empty spot gives nothing.
// Water spots are lakes: they never run dry (except in a drought) but can get polluted.
export const NODES = [
  { id: 'camp_water', name: 'Hồ Trăng Sương', x: 6.6, z: -12.6, kind: 'water', maximum: 99, amount: 99, rate: 0, biomeId: 'lake_camp' },
  { id: 'marsh_water', name: 'Hồ Đầm Lầy', x: 7.4, z: 49.6, kind: 'water', maximum: 99, amount: 99, rate: 0, biomeId: 'reed_marsh' },
  { id: 'camp_food', name: 'Vườn quả', x: -14.5, z: 9.6, kind: 'food', maximum: 15, amount: 15, rate: 4.5, biomeId: 'lake_camp' },
  { id: 'berry_nw', name: 'Bụi mâm xôi Tây Bắc', x: -28, z: -40, kind: 'food', maximum: 12, amount: 12, rate: 3.75, biomeId: 'lake_camp' },
  { id: 'berry_sw', name: 'Bụi dâu Tây Nam', x: -40, z: 32, kind: 'food', maximum: 12, amount: 12, rate: 3.75, biomeId: 'lake_camp' },
  { id: 'berry_ne', name: 'Cây sim Đông Bắc', x: 34, z: -43, kind: 'food', maximum: 12, amount: 12, rate: 3.75, biomeId: 'lake_camp' },
  { id: 'berry_se', name: 'Bụi việt quất Đông Nam', x: 52, z: 37, kind: 'food', maximum: 12, amount: 12, rate: 3.75, biomeId: 'lake_camp' },
  { id: 'camp_wood', name: 'Rừng gỗ rơi', x: -14.0, z: -6.2, kind: 'wood', maximum: 15, amount: 15, rate: 4.5, biomeId: 'lake_camp' },
  { id: 'deep_wood', name: 'Gỗ thông cổ thụ', x: 1.2, z: -67.8, kind: 'wood', yield: 2, maximum: 24, amount: 24, rate: 6, biomeId: 'deep_forest' },
  { id: 'wood_nw', name: 'Bãi gỗ Tây Bắc', x: -48, z: -36, kind: 'wood', maximum: 15, amount: 15, rate: 5.25, biomeId: 'lake_camp' },
  { id: 'wood_sw', name: 'Bãi gỗ Tây Nam', x: -49, z: 29, kind: 'wood', maximum: 15, amount: 15, rate: 5.25, biomeId: 'lake_camp' },
  { id: 'wood_ne', name: 'Bãi gỗ Đông Bắc', x: 47, z: -26, kind: 'wood', maximum: 15, amount: 15, rate: 5.25, biomeId: 'lake_camp' },
  { id: 'wood_se', name: 'Bãi gỗ Đông Nam', x: 35, z: 47, kind: 'wood', maximum: 15, amount: 15, rate: 5.25, biomeId: 'lake_camp' },
  { id: 'berry_n', name: 'Bụi việt quất Rừng Bắc', x: -25.2, z: -52, kind: 'food', maximum: 12, amount: 12, rate: 3.75, biomeId: 'deep_forest' },
  { id: 'berry_s', name: 'Bụi mâm xôi Đầm Lầy', x: -25, z: 36, kind: 'food', maximum: 12, amount: 12, rate: 3.75, biomeId: 'reed_marsh' },
  { id: 'wood_s', name: 'Bãi gỗ Đầm Lầy', x: 24, z: 38, kind: 'wood', maximum: 15, amount: 15, rate: 5.25, biomeId: 'reed_marsh' },
  { id: 'wood_w', name: 'Bãi gỗ Bãi Đá', x: -32, z: 17, kind: 'wood', maximum: 15, amount: 15, rate: 5.25, biomeId: 'rocky_gorge' },
  { id: 'camp_garden', name: 'Luống rau', x: -1.5, z: 11.2, kind: 'garden', maximum: 0, amount: 0, rate: 0, biomeId: 'lake_camp' },
  { id: 'forest_herbs', name: 'Nấm & Thảo dược', x: 10.2, z: -57.5, kind: 'herbs', maximum: 16, amount: 16, rate: 4, biomeId: 'deep_forest' },
  { id: 'gorge_coal', name: 'Đá & Vỉa than', x: -66.5, z: -1.2, kind: 'coal', maximum: 16, amount: 16, rate: 4, biomeId: 'rocky_gorge' },
  { id: 'marsh_catch', name: 'Đó cá & Lau sậy', x: 7.6, z: 58.6, kind: 'reeds', alsoFood: true, maximum: 14, amount: 14, rate: 4, biomeId: 'reed_marsh' },
  { id: 'lake_catch', name: 'Bến câu Bờ Hồ', x: 10.4, z: 9.6, kind: 'reeds', alsoFood: true, onlySkill: 'reeds', maximum: 4, amount: 4, rate: 1.0, biomeId: 'lake_camp' },
  { id: 'ruins_relics', name: 'Hạt giống & Cổ vật', x: 62.0, z: -9.0, kind: 'relic', maximum: 8, amount: 8, rate: 2, biomeId: 'ancient_ruins' },
];
const valleyRidge=(x,z,cx,cz,w,d)=>Math.exp(-(((x-cx)/w)**2)-((z-cz)/d)**2);
const valleyCenter=z=>6.1*Math.sin(z*.043)+3.2*Math.sin(z*.085)+0.28*z;
const valleyWidth=z=>4.3+0.95*Math.cos(z*.086)+0.34*Math.sin(z*.2);

const valleyClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const valleySmooth=(a,b,x)=>{const t=valleyClamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const valleyClearings=[
  [17,-15,13,12,1.75],[24,14,15,15,1.80],[-16,-17,13,13,1.72],
  [-20,18,16,12,1.88],[15,38,13,13,1.76],
];
function valleyHeight(x,z){
  const crossValley=Math.abs(x-valleyCenter(z));
  const distance=crossValley-valleyWidth(z);
  const meadow=1.61+.41*Math.cos(z*.038)+.22*Math.sin(x*.079+z*.064);
  const shoulders=3.1*valleySmooth(19,65,crossValley)
    +4.4*valleyRidge(x,z,-76,5,35,62)+5.2*valleyRidge(x,z,76,-17,36,59)
    +6.9*valleyRidge(x,z,-42,-103,54,42)+7.8*valleyRidge(x,z,63,105,49,44);
  let grade=meadow+shoulders;
  for(const [cx,cz,rx,rz,level] of valleyClearings){
    const influence=valleyRidge(x,z,cx,cz,rx,rz)*.76;
    grade+=(level-grade)*influence;
  }
  const bank=-.48+(grade+.48)*valleySmooth(-2.25,5.20,distance);
  const channel=Math.pow(1-valleySmooth(.1,valleyWidth(z)*.89,crossValley),1.55);
  const basins=.44+.23*Math.sin(z*.145)+.15*Math.cos(z*.27);
  return bank-channel*basins+.047*Math.sin(x*.24+z*.16)*valleySmooth(0,7,distance);
}


export const VALLEY_BOUNDS = { minX: -92, maxX: 92, minZ: -90, maxZ: 94 };
export const VALLEY_PONDS = [
  { id: 'east_fish_north', name: 'Hồ cá Bờ Sậy', x: -44, z: -39, rx: 10.4, rz: 7.5, dockAngle: .94, willow: false },
  { id: 'east_fish_south', name: 'Hồ cá Bờ Liễu', x: 52, z: 43, rx: 14.6, rz: 10.5, dockAngle: .97, willow: true },
];
export const VALLEY_MINES = [
  { id: 'west_mine_north', name: 'Hầm than Đồi Xám', x: -51, z: 41, angle: .89, moss: false },
  { id: 'west_mine_south', name: 'Hầm mỏ Đá Rêu', x: 49, z: -42, angle: 2.24, moss: true },
];
function pondRadius(pond, angle) {
  return 1+.06*Math.cos(angle*3+.8)+(pond.willow?.10*Math.sin(angle*2+.5):.045*Math.sin(angle*2));
}
export function valleyPondPoint(pond, angle, radius=1) {
  const rim=pondRadius(pond,angle)*radius;
  return {x:pond.x+Math.cos(angle)*pond.rx*rim,z:pond.z+Math.sin(angle)*pond.rz*rim};
}
export function valleyPondDistance(pond,x,z) {
  const dx=(x-pond.x)/pond.rx,dz=(z-pond.z)/pond.rz;
  return Math.hypot(dx,dz)/pondRadius(pond,Math.atan2(dz,dx));
}
export function valleyMinePoint(mine,forward,side=0) {
  const c=Math.cos(mine.angle),s=Math.sin(mine.angle);
  return {x:mine.x+forward*c-side*s,z:mine.z+forward*s+side*c};
}
export const valleyWaterPoint = pond => valleyPondPoint(pond,pond.dockAngle-.23,1.21);
export const valleyWaterId = pond => pond.willow ? 'marsh_water' : 'camp_water';
export const valleyPondAt = (x,z) => VALLEY_PONDS.find(pond =>
  Math.abs(x-pond.x)<pond.rx*1.17 && Math.abs(z-pond.z)<pond.rz*1.17 && valleyPondDistance(pond,x,z)<1);
export function valleyPondBed(base, x, z) {
  for (const pond of VALLEY_PONDS) {
    const distance=valleyPondDistance(pond,x,z);
    if(distance<1.75){
      const shelf=-.85+2.55*valleySmooth(.45,1,distance)+.8*valleySmooth(1,1.26,distance);
      return shelf+(base-2.50)*valleySmooth(1.20,1.75,distance);
    }
  }
  return base;
}
export const insideValleyHousing = (x,z,margin=0) => VALLEY_PLOTS.some(plot=>
  Math.hypot(x-plot.x,z-plot.z)<=3.6+margin);
const valleyPlotPads=VALLEY_PLOTS.map(plot=>({...plot,height:valleyHeight(plot.x,plot.z)}));
export function valleyPlotGround(base,x,z){
  if(!insideValleyHousing(x,z,1.9)) return base;
  let grade=base, nearest=5.5;
  for(const plot of valleyPlotPads){
    const distance=Math.hypot(x-plot.x,z-plot.z);
    if(distance>=nearest) continue;
    nearest=distance;
    grade=plot.height+(base-plot.height)*valleySmooth(3.60,5.5,distance);
  }
  return grade;
}
export function valleyGround(x,z) {
  const u=x, mid=valleyCenter(-4.25), t=(u-mid+9.65)/19.3;
  if(Math.abs(z+4.25)<1.55 && t>=0 && t<=1)
    return valleyHeight(mid-9.65,-4.25)*(1-t)+valleyHeight(mid+9.65,-4.25)*t+.1+.88*Math.sin(Math.PI*t);
  return valleyPlotGround(valleyPondBed(valleyHeight(u,z),u,z),x,z);
}
export function isValleyRiver(x,z) {
  return Math.abs(x-valleyCenter(z))<valleyWidth(z) && Math.abs(z+4.25)>1.4;
}
const valleyStations = [
  ['camp_food', 'Bụi mâm xôi sau nhà bờ tây', -15.5, 25.4, 'food'],
  ['berry_ne', 'Bụi việt quất sườn đông', 34, -6, 'food'],
  ['deep_wood', 'Bãi gỗ rơi Rừng Bắc', -25, -45, 'wood'],
  ['camp_wood', 'Bãi củi gần xưởng', 28.8, 24.2, 'wood'],
  ['lake_catch', 'Nơm cá ở khúc suối phía bắc', -10.78, -31, 'reeds'],
  ['marsh_catch', 'Bãi lau và vó phía nam', 11.14, 66, 'reeds'],
  ['forest_herbs', 'Cụm nấm sát rừng bờ tây', -24.4, -16.6, 'herbs'],
  ['east_herbs', 'Bụi thuốc tím bên sườn đông', 43.3, -24.5, 'herbs'],
  ['ruins_relics', 'Bệ đá rêu ở rìa rừng nam', -32, 56, 'relic'],
  ['east_relic', 'Chân cổng vỡ trên sườn đông bắc', 63, -53, 'relic'],
];

export const VALLEY_NODES = NODES.filter(node=>node.kind!=='coal' && node.kind!=='water').map(node => ({...node}));
for (const [id,name,u,z,kind] of valleyStations) {
  let node=VALLEY_NODES.find(n=>n.id===id);
  if(!node){node={...NODES.find(n=>n.kind===kind),id};VALLEY_NODES.push(node);}
  Object.assign(node,{name,x:u,z});
}
Object.assign(VALLEY_NODES.find(n=>n.kind==='garden'),{x:22.4,z:-18.35});
for(const node of VALLEY_NODES){
  if(isValleyRiver(node.x,node.z)){
    const mid=valleyCenter(node.z);
    node.x=mid+Math.sign(node.x-mid || 1)*(valleyWidth(node.z)+.65);
  }
}

Object.assign(VALLEY_NODES.find(node=>node.id==='berry_se'),{x:68,z:39});
Object.assign(VALLEY_NODES.find(node=>node.id==='wood_nw'),{x:-58,z:-32});
for (const pond of VALLEY_PONDS) {
  const id=valleyWaterId(pond);
  VALLEY_NODES.push({...NODES.find(node=>node.id===id), ...valleyWaterPoint(pond), name:pond.name+' · Lấy nước'});
  VALLEY_NODES.push({...NODES.find(node => node.id==='marsh_catch'),
    id:pond.id, name:pond.name, ...valleyPondPoint(pond,pond.dockAngle,1.24), maximum:18, amount:18, rate:5});
}
for (const mine of VALLEY_MINES) {
  VALLEY_NODES.push({...NODES.find(node => node.id==='gorge_coal'),
    id:mine.id, name:mine.name, ...valleyMinePoint(mine,mine.moss?2.7:2.2), maximum:22, amount:22, rate:4});
}
// A water stop on the west bank of the stream, between the hearth and the market: the ponds alone were ~60 m
// from the centre, and in test runs thirst was the second killer after the night cold. Running water: never polluted.
// (Appended last: the client draws state.nodes by index.)
VALLEY_NODES.push({ ...NODES.find(n => n.id === 'camp_water'), id: 'river_water', name: 'Bến suối giữa làng',
  x: Math.round((valleyCenter(10) - valleyWidth(10) - .65) * 100) / 100, z: 10 });
export const WATER_NODE_IDS = NODES.filter(n => n.kind === 'water').map(n => n.id);

export const OUTPOST_FIRES = [
  { id: 'camp_hearth', x: -1, z: 2.0, radius: 8.5, warmthRate: 5, biomeId: 'lake_camp' },
  { id: 'forest_fire', x: 0, z: -58, radius: 5.5, warmthRate: 12, biomeId: 'deep_forest' },
  { id: 'gorge_brazier', x: -58, z: 0, radius: 6.0, warmthRate: 14, biomeId: 'rocky_gorge' },
  { id: 'marsh_lantern', x: 0, z: 58, radius: 4.5, warmthRate: 7, biomeId: 'reed_marsh' },
  { id: 'ruins_lantern', x: 62, z: 0, radius: 4.8, warmthRate: 8, biomeId: 'ancient_ruins' },
];

const BIOME_RAD_SQ = BIOMES.map(b => b.radius * b.radius);

const LAKE_OUTLINE = [
  [8, -13], [11, -17], [18, -19], [26, -16], [30, -8], [31, 1], [28, 11], [24, 16],
  [18, 18], [13, 16], [11.5, 12], [12, 7], [10, 3], [12, -2], [11, -7],
];

function inEastLake(x, z) {
  if (x < 8 || x > 32 || z < -20 || z > 19) return false;
  let inside = false;
  for (let i = 0, j = LAKE_OUTLINE.length - 1; i < LAKE_OUTLINE.length; j = i++) {
    const a = LAKE_OUTLINE[i], b = LAKE_OUTLINE[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

/** The market stall at the north front of the Village Square: characters sell goods for coins here. */
export const MARKET = { x: 0, z: -5.8, name: 'Chợ trung tâm' };
const valleyMarket = {...MARKET, x: 17, z: -10};
export const marketAt = state => state?.mapId==='valley' ? valleyMarket : MARKET;
/** Notice board at the south gateway of the Village Square: P2P commissions & barter orders. */
export const NOTICE_BOARD = { x: 0.4, z: 7.6, name: 'Bảng ủy thác' };

const valleyBoard = {...NOTICE_BOARD,x:-16,z:-4.7};
export const noticeBoardAt = state => state?.mapId==='valley' ? valleyBoard : NOTICE_BOARD;
const valleyHearth = {...OUTPOST_FIRES[0],x:-28,z:24};
export const centerFireAt = state => state?.mapId==='valley' ? valleyHearth : OUTPOST_FIRES[0];
export const firesAt = state => state?.mapId==='valley' ? valleyFires : OUTPOST_FIRES;

export function canWalk(x, z, state = null) {
  if(state?.mapId==="valley"){
    const {minX,maxX,minZ,maxZ}=VALLEY_BOUNDS;
    if(x<=minX+.5 || x>=maxX-.5 || z<=minZ+.5 || z>=maxZ-.5 || valleyPondAt(x,z)) return false;
    for (const mine of VALLEY_MINES) {
      const dx=x-mine.x,dz=z-mine.z;
      const forward=dx*Math.cos(mine.angle)+dz*Math.sin(mine.angle);
      const side=-dx*Math.sin(mine.angle)+dz*Math.cos(mine.angle);
      if(forward>-8 && forward<1 && Math.abs(side)<5.7 && (forward<-2.8 || Math.abs(side)>1.45)) return false;
    }
    return !isValleyRiver(x,z);
  }
  if (x * x + z * z > WORLD_RADIUS * WORLD_RADIUS) return false;
  const nearby = solidGrid.get(solidKey(Math.floor(x / SOLID_CELL), Math.floor(z / SOLID_CELL)));
  if (nearby?.some(([sx, sz, r]) => (x - sx) ** 2 + (z - sz) ** 2 < r * r)) return false;
  for (let i = 0; i < GROVES.length; i++) {
    const g = GROVES[i];
    const dx = x - g.x, dz = z - g.z;
    if (dx * dx + dz * dz < g.r * g.r) return false; // trees
  }

  // Center lake_camp obstacles (Village Square layout)
  if (inEastLake(x, z)) return false;
  if ((x + 7.6) * (x + 7.6) + (z + 0.8) * (z + 0.8) < 11.56) return false; // tent (West)
  if ((x + 7.4) * (x + 7.4) + (z + 5.2) * (z + 5.2) < 4.84) return false; // woodshed (West-NW)
  if ((x + 1.0) * (x + 1.0) + (z - 2.0) * (z - 2.0) < 1.8225) return false; // campfire (Center)
  if (Math.abs(x - MARKET.x) < 1.4 && Math.abs(z - MARKET.z) < 0.75) return false; // market stall (North)
  if (Math.abs(x - NOTICE_BOARD.x) < 1.05 && Math.abs(z - NOTICE_BOARD.z) < 0.5) return false; // notice board (South)
  if (x > -6.0 && x < 2.8 && z > 11.7 && z < 18.0) return false; // 4 vegetable beds

  // Deep forest obstacles
  if (x * x + (z + 58) * (z + 58) < 1.44) return false; // forest campfire
  if ((x + 3.2) * (x + 3.2) + (z + 58) * (z + 58) < 0.49) return false; // lantern post
  if (Math.abs(x - 3.2) < 1.7 && Math.abs(z + 60) < 1.2) return false; // woodshed

  // Rocky gorge obstacles
  if ((x + 58) * (x + 58) + z * z < 1.69) return false; // brazier
  if (x < -69.5 && x > -81 && Math.abs(z) < 20) return false; // West cliff spires
  if ((x + 68.5) * (x + 68.5) + (z + 1.2) * (z + 1.2) < 1.96) return false; // coal seam core

  // Reed marsh obstacles
  if (Math.abs(x) < 1.6 && Math.abs(z - 58) < 0.9) return false; // drying rack
  if ((x + 3.2) * (x + 3.2) + (z - 56) * (z - 56) < 0.49) return false; // lantern post
  if (x * x + (z - 58) * (z - 58) <= 484 && ((x > 9.5 && z > 52) || z > 66.5)) return false; // deep marsh water

  // Ancient ruins obstacles
  if ((x - 60.6) * (x - 60.6) + (z + 1.0) * (z + 1.0) < 0.49) return false; // arch west pillar
  if ((x - 63.4) * (x - 63.4) + (z + 1.0) * (z + 1.0) < 0.49) return false; // arch east pillar
  if ((x - 62.0) * (x - 62.0) + (z - 1.0) * (z - 1.0) < 0.36) return false; // tripod lantern
  if ((x - 57.2) * (x - 57.2) + (z + 8.6) * (z + 8.6) < 1.0) return false; // ancient well
  if (x > 70.5 && x < 81.5 && Math.abs(z) < 22) return false; // East alluvial river

  return !houseBlocks(state, x, z);
}

// Outline of the marsh lake's water surface, as drawn in the 3D model (used for maps and the pollution layer).
const MARSH_OUTLINE = [[6.2,51.2], [7.6,50.6], [9.5,50.5], [11.5,50.7], [13.5,51], [15.7,51.5], [17.8,52.3], [19.5,53.5], [20.7,55.3], [21.5,57.5], [22,59.9], [21.9,62.2], [21.4,64.8], [20.4,67.3], [19,69.5], [17.2,71.3], [15.1,72.8], [12.7,74], [10.2,74.9], [7.3,75.4], [4.3,75.5], [1.5,75.2], [-1,74.7], [-3.4,73.9], [-5.3,72.9], [-6,71.5], [-5.9,69.6], [-5.2,67.7], [-4.2,66.2], [-2.6,65.5], [-0.4,65.3], [1.6,65.1], [3.1,64.5], [4.2,63.7], [5.2,62.8], [5.8,61.8], [6,60.4], [5.7,58.9], [5.4,57.3], [5.4,55.7], [5.4,54], [5.6,52.4]];
function inPolygon(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
/** Which lake's open water covers this point ('camp_water' / 'marsh_water'), or null. Used for drawing. */
export function lakeAt(x, z, state) {
  if(state?.mapId==="valley"){
    const pond=valleyPondAt(x,z);
    return pond ? valleyWaterId(pond) : null;
  }
  if (inEastLake(x, z)) return 'camp_water';
  if (x > -7 && x < 23 && z > 50 && z < 76 && inPolygon(MARSH_OUTLINE, x, z)) return 'marsh_water';
  return null;
}

export const BUILDABLE_PLOTS = HOUSE_PLOTS.filter(plotFitsLand);
const buildableIds = new Set(BUILDABLE_PLOTS.map(p => p.id));
export function canBuildOnPlot(state, npc, plot, level) {
  if (state.mapId === "valley") return Boolean(plot);
  if (!plot || !buildableIds.has(plot.id)) return false;
  return !state.npcs.some(other => other !== npc && !other.dead &&
    insideHouse(plot, npc, level, other.x, other.z, NPC_HIT_RADIUS));
}

/**
 * Valley tuning (see tools/map-check.mjs and docs): the valley used to inherit the lake's five biome circles,
 * which landed its outer hamlets in the cold "gorge" / "ruins" zones by accident. Instead the valley is mild
 * meadow (biome id lake_camp, so the AI's inputs keep their meaning) with small harsh spots at its themed places.
 * `biomes: false` restores the old behaviour (kept for comparisons); tripFatigueScale stretches the "far trip"
 * distance because the valley is about 1.6x bigger on foot.
 */
export const VALLEY_TUNING = { biomes: true, tripFatigueScale: 1.6, shelterRadius: 30 };
export const VALLEY_BIOMES = [
  { ...BIOMES[1], name: 'Rừng Bắc Thung Lũng', shortName: 'Rừng Bắc', x: -25, z: -50, radius: 18 },
  { ...BIOMES[2], name: 'Đồi Xám (hầm than)', shortName: 'Đồi Xám', x: -51, z: 41, radius: 12 },
  { ...BIOMES[2], name: 'Đá Rêu (hầm mỏ)', shortName: 'Đá Rêu', x: 49, z: -42, radius: 12 },
  { ...BIOMES[3], name: 'Bãi lau phía nam', shortName: 'Bãi Lau', x: 4, z: 74, radius: 14 },
  { ...BIOMES[4], name: 'Cổng vỡ sườn đông bắc', shortName: 'Cổng Vỡ', x: 63, z: -53, radius: 10 },
  { ...BIOMES[4], name: 'Bệ đá rêu rừng nam', shortName: 'Bệ Đá', x: -32, z: 56, radius: 10 },
];
const VALLEY_MEADOW = { ...BIOMES[0], name: 'Thung Lũng Mindstead', shortName: 'Thung Lũng' };
export function getBiomeAt(x, z, state = null) {
  if (state?.mapId === 'valley' && VALLEY_TUNING.biomes) {
    for (const b of VALLEY_BIOMES) if ((x - b.x) ** 2 + (z - b.z) ** 2 <= b.radius * b.radius) return b;
    return VALLEY_MEADOW;
  }
  let best = BIOMES[0], bestDSq = Infinity;
  for (let i = 0; i < BIOMES.length; i++) {
    const b = BIOMES[i];
    const dx = x - b.x, dz = z - b.z;
    const dSq = dx * dx + dz * dz;
    if (dSq <= BIOME_RAD_SQ[i]) return b;
    if (dSq < bestDSq) { bestDSq = dSq; best = b; }
  }
  return best;
}

/** The sheltered centre, where the cold bites less: the lake's camp biome; in the valley, near the hearth or the market. */
export function shelteredAt(state, x, z) {
  if (state?.mapId === 'valley' && VALLEY_TUNING.biomes) {
    const r = VALLEY_TUNING.shelterRadius;
    return [valleyHearth, valleyMarket].some(p => (x - p.x) ** 2 + (z - p.z) ** 2 <= r * r);
  }
  return getBiomeAt(x, z, state).id === 'lake_camp';
}
export function getTerrainAt(x, z, state = null) {
  const biome = getBiomeAt(x, z, state);
  let speedMult = biome.speedMult;
  const energyMult = biome.energyMult;
  let inBeacon = false;
  const beacons = state?.beacons;
  if (beacons?.length) {
    for (let i = 0; i < beacons.length; i++) {
      const b = beacons[i];
      const r = b.radius ?? 8.0;
      const dx = x - b.x, dz = z - b.z;
      if (dx * dx + dz * dz <= r * r) {
        inBeacon = true;
        break;
      }
    }
  }
  return { biome, speedMult, energyMult, inBeacon };
}

// ---------- free navigation: A* on a grid over the whole map ----------
const NAV_CELL = 2;
const NAV_HALF = Math.max(106, WORLD_RADIUS + 2);
const NAV_N = Math.ceil((2 * NAV_HALF) / NAV_CELL);
const NAV_STATIC = new Uint8Array(NAV_N * NAV_N);
for (let iz = 0; iz < NAV_N; iz++) {
  for (let ix = 0; ix < NAV_N; ix++) {
    NAV_STATIC[iz * NAV_N + ix] = canWalk(-NAV_HALF + (ix + 0.5) * NAV_CELL, -NAV_HALF + (iz + 0.5) * NAV_CELL, null) ? 1 : 0;
  }
}
const valleyLayout={mapId:"valley"};
const valleyGrid=NAV_STATIC.map((_,i)=>canWalk(-NAV_HALF+(i%NAV_N+.5)*NAV_CELL,-NAV_HALF+(Math.floor(i/NAV_N)+.5)*NAV_CELL,valleyLayout)?1:0);
const navG = new Float64Array(NAV_N * NAV_N);
const navPrev = new Int32Array(NAV_N * NAV_N);
const navStamp = new Uint32Array(NAV_N * NAV_N);
let navRun = 0;
const cellOf = v => Math.max(0, Math.min(NAV_N - 1, Math.floor((v + NAV_HALF) / NAV_CELL)));
const cellCenter = i => -NAV_HALF + (i + 0.5) * NAV_CELL;
function buildNavEdges(grid, layout) {
  const edges = new Uint16Array(grid.length);
  for (let z = 1; z < NAV_N - 1; z++) for (let x = 1; x < NAV_N - 1; x++) {
    const index = z * NAV_N + x;
    if (!grid[index]) continue;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dz) || !grid[(z + dz) * NAV_N + x + dx]) continue;
      if (lineWalkable(cellCenter(x), cellCenter(z), cellCenter(x + dx), cellCenter(z + dz), layout, 13)) {
        edges[index] |= 1 << ((dz + 1) * 3 + dx + 1);
      }
    }
  }
  return edges;
}
const lakeEdges = buildNavEdges(NAV_STATIC, null);
const valleyEdges = buildNavEdges(valleyGrid, valleyLayout);

function lineWalkable(ax, az, bx, bz, state, steps = 8) {
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!canWalk(ax + (bx - ax) * t, az + (bz - az) * t, state)) return false;
  }
  return true;
}

/** Routing cost of player-placed warning beacons. */
function cellExtra(state, x, z) {
  if (houseBlocks(state, x, z)) return Infinity;
  let extra = 0;
  const beacons = state?.beacons;
  if (beacons?.length) {
    for (const b of beacons) {
      const r = b.radius ?? 8.0;
      const dx = x - b.x, dz = z - b.z;
      if (dx * dx + dz * dz < r * r) extra += 30;
    }
  }
  return extra;
}

/** A straight segment is fine if it stays walkable and out of danger zones. */
function segmentSafe(state, ax, az, bx, bz) {
  const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / (state?.mapId === "valley" ? 0.14 : 0.2)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (!canWalk(x, z, state) || cellExtra(state, x, z) > 0) return false;
  }
  return true;
}

// Small binary heap for A*.
const heapIdx = [], heapF = [];
function heapPush(i, f) {
  let k = heapIdx.length; heapIdx.push(i); heapF.push(f);
  while (k > 0) { const p = (k - 1) >> 1; if (heapF[p] <= f) break; heapIdx[k] = heapIdx[p]; heapF[k] = heapF[p]; k = p; }
  heapIdx[k] = i; heapF[k] = f;
}
function heapPop() {
  const top = heapIdx[0], lastI = heapIdx.pop(), lastF = heapF.pop();
  if (heapIdx.length) {
    let k = 0; const n = heapIdx.length;
    for (;;) {
      let c = 2 * k + 1; if (c >= n) break;
      if (c + 1 < n && heapF[c + 1] < heapF[c]) c++;
      if (heapF[c] >= lastF) break;
      heapIdx[k] = heapIdx[c]; heapF[k] = heapF[c]; k = c;
    }
    heapIdx[k] = lastI; heapF[k] = lastF;
  }
  return top;
}

function nearestOpenCell(x, z, grid) {
  const cx = cellOf(x), cz = cellOf(z);
  for (let r = 0; r < 6; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const ix = cx + dx, iz = cz + dz;
      if (ix < 0 || iz < 0 || ix >= NAV_N || iz >= NAV_N) continue;
      if (grid[iz * NAV_N + ix]) return iz * NAV_N + ix;
    }
  }
  return cz * NAV_N + cx;
}

/**
 * Path from A to B over the open map. `seed` adds a little per-character, per-day noise to the
 * cost of each cell, so different characters (and the same one on another day) take different routes.
 */
export function findPath(state, fromX, fromZ, toX, toZ, seed = 0) {
  if (segmentSafe(state, fromX, fromZ, toX, toZ)) return [{ x: toX, z: toZ }];
  const grid = state?.mapId==="valley" ? valleyGrid : NAV_STATIC;
  const edges = grid === valleyGrid ? valleyEdges : lakeEdges;
  const occupied = grid === NAV_STATIC ? (state?.npcs ?? []).flatMap(n => n.dead ? [] : [houseLevel(n) ? HOUSE_PLOTS[n.plotId] : null, HOUSE_PLOTS[n.plot2Id]].filter(Boolean)) : [];
  const start = nearestOpenCell(fromX, fromZ, grid), goal = nearestOpenCell(toX, toZ, grid);
  if (start === goal) return [{ x: toX, z: toZ }];
  navRun++;
  heapIdx.length = 0; heapF.length = 0;
  const gx = goal % NAV_N, gz = (goal / NAV_N) | 0;
  navStamp[start] = navRun; navG[start] = 0; navPrev[start] = -1;
  heapPush(start, 0);
  let found = false;
  const seedMix = (seed * 2654435761) >>> 0;
  while (heapIdx.length) {
    const cur = heapPop();
    if (cur === goal) { found = true; break; }
    const cx = cur % NAV_N, cz = (cur / NAV_N) | 0;
    const g0 = navG[cur];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= NAV_N || nz >= NAV_N) continue;
      const ni = nz * NAV_N + nx;
      if (!grid[ni]) continue;
      if (dx && dz && (!grid[cz * NAV_N + nx] || !grid[nz * NAV_N + cx])) continue; // no corner cutting
      if (!(edges[cur] & (1 << ((dz + 1) * 3 + dx + 1)))) continue;
      const x = cellCenter(nx), z = cellCenter(nz);
      if (occupied.some(p => Math.abs(p.x - x) < 12 && Math.abs(p.z - z) < 12) &&
          !lineWalkable(cellCenter(cx), cellCenter(cz), x, z, state, 13)) continue;
      const extra = cellExtra(state, cellCenter(nx), cellCenter(nz));
      if (extra === Infinity) continue;
      const noise = (((nx * 73856093) ^ (nz * 19349663) ^ seedMix) >>> 0) / 4294967296;
      const step = (dx && dz ? 1.414 : 1) * (1 + extra + noise * 0.8);
      const g = g0 + step;
      if (navStamp[ni] === navRun && navG[ni] <= g) continue;
      navStamp[ni] = navRun; navG[ni] = g; navPrev[ni] = cur;
      heapPush(ni, g + Math.hypot(nx - gx, nz - gz));
    }
  }
  if (!found) return [{ x: toX, z: toZ }];
  const cells = [];
  for (let c = goal; c !== -1; c = navPrev[c]) cells.push({ x: cellCenter(c % NAV_N), z: cellCenter((c / NAV_N) | 0) });
  cells.reverse();
  cells.push({ x: toX, z: toZ });
  // String pulling: skip ahead while the straight line stays safe, so walks look natural.
  const out = [];
  let ax = fromX, az = fromZ, i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !segmentSafe(state, ax, az, cells[j].x, cells[j].z)) j--;
    out.push(cells[j]);
    ax = cells[j].x; az = cells[j].z; i = j + 1;
  }
  return out;
}

// =====================================================================
// RL AGENT + SIMULATION
// =====================================================================

export const ACTION_LABELS = {
  gather_water: 'Lấy nước',
  gather_food: 'Hái quả / thức ăn',
  gather_wood: 'Lấy gỗ',
  gather_coal: 'Khai thác đá & than',
  gather_marsh: 'Ra đầm lầy / bến câu (cá & lau)',
  gather_herbs: 'Hái thảo dược',
  gather_relic: 'Tìm cổ vật',
  deliver: 'Mang đồ về kho',
  eat_drink_rest: 'Ăn uống & sưởi ấm',
  build_or_garden: 'Xây / nâng nhà, bếp đá, vườn',
  assist_ally: 'Hỗ trợ đồng đội',
  trade: 'Đổi đồ lấy xu / mua ở chợ',
  notice_board: 'Xem / dán / trả ủy thác',
};

export const ACTION_KEYS = Object.keys(ACTION_LABELS);

const TIME_LABELS = { day: 'Ban ngày', night: 'Ban đêm', storm: 'Bão lớn', fog: 'Sương mù', drought: 'Hạn hán' };
const VITAL_LABELS = { crit: 'Nguy kịch', low: 'Mệt / đói', ok: 'Khỏe' };
const STOCK_LABELS = { water: 'Thiếu nước', food: 'Thiếu ăn', shelter: 'Cần dựng trú', wood: 'Thiếu gỗ', coal: 'Thiếu than', balanced: 'Kho ổn' };

export const INCIDENT_DEFS = {
  none: { type: 'none', name: 'Trời yên', duration: 0 },
  storm: { type: 'storm', name: 'Đêm Bão Lớn', duration: DAY_SECONDS * 0.18 },
  fog: { type: 'fog', name: 'Sương Mù Dày', duration: DAY_SECONDS * 0.22 },
  drought: { type: 'drought', name: 'Hạn Hán', duration: DAY_SECONDS * 0.28 },
};
const INCIDENT_TYPES = ['storm', 'fog', 'drought'];
/** Time between incidents (game seconds, 1 game day = 1440). */
const INCIDENT_FIRST_DELAY = DAY_SECONDS * 0.25;
const INCIDENT_GAP = DAY_SECONDS * 0.35;
/** Signs show up this long before an incident (game seconds), so characters can get ready. */
export const FORECAST_LEAD = DAY_SECONDS * 0.15;
const FORECAST_TYPES = ['storm', 'fog', 'drought'];
export const FORECAST_SIGNS = {
  storm: 'Mây đen kéo tới, gió trở lạnh: sắp có bão',
  fog: 'Hơi nước bốc lên từ đầm: sắp có sương mù',
  drought: 'Gió khô và nóng, mặt hồ hạ thấp: sắp hạn hán',
};
export function forecastText(forecast) {
  if (!forecast) return '';
  return FORECAST_SIGNS[forecast.type] || '';
}
/** Game seconds left before the forecast incident starts (0 if there is no forecast). */
export const forecastIn = state => (state.forecast ? Math.max(0, state.incident?.cooldown || 0) : 0);

// ---------- Step 3: major disasters & healer clinic ----------
export const DISASTER_DEFS = {
  winter: { type: 'winter', name: 'Mùa Đông Khắc Nghiệt', icon: '❄️', interval: [12, 15], warnDays: 1.0, durationDays: 1.5, coldDelta: -5, outpostFireMult: 0.7 },
  blight: { type: 'blight', name: 'Mất Mùa', icon: '🥀', interval: [7, 10], warnDays: 0.5, durationDays: 2.0, foodMult: 0.5, masterGardenMult: 0.75 },
  plague: { type: 'plague', name: 'Dịch Bệnh', icon: '🤒', interval: [10, 14], warnDays: 0.5, durationDays: 2.0 },
  wildfire: { type: 'wildfire', name: 'Cháy Rừng', icon: '🔥', interval: [10, 14], warnDays: 0.25, durationDays: 1.5, regrowthDays: 2.0, regrowthMult: 1.5, droughtPaceMult: 2 },
  flood: { type: 'flood', name: 'Lũ Lụt', icon: '🌊', afterStormChance: 0.4, durationDays: 1.0, stockLossShare: 0.2, fishMult: 1.8, slowMult: 0.8 },
};
export const WILDFIRE_ZONES = [
  { id: 'north', name: 'Rừng Bắc', nodes: ['deep_wood', 'wood_nw', 'wood_ne'] },
  { id: 'south', name: 'Rừng Nam', nodes: ['wood_sw', 'wood_s', 'wood_se'] },
  { id: 'west', name: 'Rừng Tây', nodes: ['camp_wood', 'wood_w'] },
];
export const FLOOD_HAMLET = 'Xóm Bến Nước';
export const PLAGUE_RULES = {
  minCases: 1, maxCases: 3, maxEnergy: 70, slowMult: 0.85,
  fatalAfter: DAY_SECONDS * 2, selfCureHerbs: 3, selfCureTime: DAY_SECONDS * 0.5,
  hungryColdWeight: 2.5, fatalPenalty: -55,
};
/** Everyday sporadic sickness outside a plague (lower rate; cold/hungry/wet villagers catch it more easily). */
export const SPORADIC_SICK = { dailyChancePerNpc: 0.04, coldHungryMult: 2.2, maxActiveRatio: 0.15 };
export const CLINIC_RULES = {
  herbs: 2, coins: 7, treatSeconds: 30, masteryPoints: 20, doctorBaseReward: 18, patientCuredReward: 14,
};
/** Richer villages face disasters more often, up to maxPace (1.15x). */
export const DISASTER_PACE = { lowWorth: 80, highWorth: 350, maxPace: 1.15 };
/** Minimum calm buffer after any major weather disaster ends so two weather crises never chain back-to-back. */
export const DISASTER_WEATHER_COOLDOWN = DAY_SECONDS * 1.5;
export const ACTIVITY_METABOLISM = { rest: 0.65, walk: 1.0, work: 1.45 };
/** Field rations taken from the character's store while away from home (water, food, and warming herbs); crafting a bag triples the allowance and eases trip fatigue. */
export const TRIP_RATIONS = {
  baseCap: 1, bagCap: 3, triggerBelow: 25,
  waterRestore: 24, foodRestore: 24, fishRestore: 20,
  herbWarmBelow: 20, herbWarmRestore: 45, herbEnergyRestore: 15,
  bagFatigueMult: 0.85,
};
export const tripRationsCap = npc => (npc?.hasBag ? TRIP_RATIONS.bagCap : TRIP_RATIONS.baseCap);
export const maxEnergyOf = npc => (npc?.sick ? PLAGUE_RULES.maxEnergy : 100);
const clampEnergy = (npc, v) => Math.max(0, Math.min(maxEnergyOf(npc), v));

const randRange = ([lo, hi]) => (lo + Math.random() * (hi - lo)) * DAY_SECONDS;
const newDisasters = () => ({
  active: { winter: null, blight: null, wildfire: null, flood: null, plague: null },
  forecast: { winter: null, blight: null, wildfire: null, plague: null },
  timers: {
    winter: randRange(DISASTER_DEFS.winter.interval),
    blight: randRange(DISASTER_DEFS.blight.interval),
    wildfire: randRange(DISASTER_DEFS.wildfire.interval),
    plague: randRange(DISASTER_DEFS.plague.interval),
  },
  weatherCooldown: 0,
});
const ensureDisasters = state => {
  if (!state.disasters || typeof state.disasters !== 'object') state.disasters = newDisasters();
  const base = newDisasters();
  state.disasters.active = { ...base.active, ...(state.disasters.active || {}) };
  state.disasters.forecast = { ...base.forecast, ...(state.disasters.forecast || {}) };
  state.disasters.timers = { ...base.timers, ...(state.disasters.timers || {}) };
  if (typeof state.disasters.weatherCooldown !== 'number') state.disasters.weatherCooldown = 0;
  return state.disasters;
};
export const isDisasterActive = (state, type) => Boolean(state?.disasters?.active?.[type]?.remaining > 0);
export const isWildfireNode = (state, nodeId) => {
  const wf = state?.disasters?.active?.wildfire;
  if (!wf || !(wf.remaining > 0)) return false;
  const zone = WILDFIRE_ZONES.find(z => z.id === wf.zone);
  return Boolean(zone?.nodes.includes(nodeId));
};
export const isRegrowthNode = (state, nodeId) => {
  const wf = state?.disasters?.active?.wildfire;
  if (!wf || (wf.remaining || 0) > 0 || !(wf.regrowth > 0)) return false;
  const zone = WILDFIRE_ZONES.find(z => z.id === wf.zone);
  return Boolean(zone?.nodes.includes(nodeId));
};
export const isFloodPlot = (plotId,state) => plotId != null && plotsAt(state)[plotId]?.hamlet === FLOOD_HAMLET;
export const floodBounds = state => state?.mapId==='valley' ? [38,7,54,29] : [-18,20,16,40];
export const inFloodZone = (x,z,state) => {
  const [left,top,right,bottom]=floodBounds(state);
  return (x>=left && x<=right && z>=top && z<=bottom) || (state?.mapId !== 'valley' &&
    BUILDABLE_PLOTS.some(p => p.hamlet === FLOOD_HAMLET && Math.abs(x - p.x) <= LAKE_PLOT_SIZE / 2 && Math.abs(z - p.z) <= LAKE_PLOT_SIZE / 2));
};
export function disasterPace(state) {
  const alive = (state?.npcs || []).filter(n => !n.dead);
  if (!alive.length) return 1;
  const avgWorth = alive.reduce((a, n) => a + (n.coins || 0) + houseWorth(n), 0) / alive.length;
  const t = Math.max(0, Math.min(1, (avgWorth - DISASTER_PACE.lowWorth) / (DISASTER_PACE.highWorth - DISASTER_PACE.lowWorth)));
  return 1 + (DISASTER_PACE.maxPace - 1) * t;
}

// ---------- wild wolves ----------
/** One wolf per den in the wild biomes. Wolves come out at night and in fog, hunt characters walking
 *  alone, and keep away from the camp, fires, houses, torches and groups. */
export const WOLF_DENS = [
  { id: 0, x: 10, z: -72, biomeId: 'deep_forest' },
  { id: 1, x: -63, z: 14, biomeId: 'rocky_gorge' },
  { id: 2, x: 63, z: 14, biomeId: 'ancient_ruins' },
  { id: 3, x: -18, z: 52, biomeId: 'reed_marsh' },
];
export const WOLF = {
  range: 28, // how far from its den a wolf goes
  sight: 12, // how far it spots a lone character
  roamSpeed: 2.1, chaseSpeed: 4.0,
  chaseMax: 14, // gives up after this many seconds
  bite: 18, // energy lost
  cooldown: 70, // seconds before it hunts again
  campSafe: 26, // never comes this close to the centre
  torchRadius: 7, groupRadius: 5, houseSafe: 5, fireSafe: 3,
};
/** A torch (1 wood) is lit automatically when walking out of camp while wolves are out. */
export const TORCH = { seconds: DAY_SECONDS * 0.12, minWood: 3, campRadius: 24 };
export const wolvesOut = state => daylightAt(state.time) < 0.18 || state.incident?.type === 'fog';
const makeWolves = () => WOLF_DENS.map(d => ({ id: d.id, den: d.id, x: d.x, z: d.z, heading: 0, mode: 'den', target: null, wander: null, cooldown: 0, chaseFor: 0, moveSpeed: 0 }));

/** Reward / penalty values in one place so the balance is easy to tune. */
export const REWARDS = {
  exhausted: -45, // energy reached 0 outside (2 lives left)
  exhaustedLastLife: -75, // down to the last life
  death: -120, // lost the last life
  timeout: -10, // spent 48 s on a task without finishing
  nodeEmpty: -6, // walked to a resource that ran out
  pollutedWater: -8, // walked to a lake that turned out to be polluted
  tradeNothing: -5, // went to the market with nothing to sell or buy
  rankTop: 6, // at dawn, in the richer half of the coin ranking
  rankBottom: -6, // at dawn, in the poorer half
  taxUnpaid: -4, // not enough coins for the house tax
  buildNothing: -5, // tried to build without materials / nothing left to build
  restWhenHealthy: -4, // wasted time resting while fine
  restNoFood: -5, // went to eat but its own store had nothing to eat / drink
  hoarding: -6, // delivering to a full personal stock (>= capacityOf)
  surplus: -2, // delivering something the character already has plenty of (>= 14)
  fixesNeed: 4, // delivering exactly what the character is short of
  beaconPerSec: 3.0, // inside an admin warning beacon
  coldPerSec: 1.2, // freezing (warmth < 22) during a storm or at night
  starvingPerSec: 1.5, // hunger or thirst at 0
  noFuelNight: -14, // no wood / coal to burn for the night
  weakAtDawn: -10, // starts a new day weak, hungry or thirsty
  healthyAtDawn: 8,
  incidentSurvived: 12,
  incidentSurvivedWeak: 2,
  prepared: 5, // an incident that was forecast starts and the character got ready for it
  unprepared: -5, // ... and it did not
  wolfBite: -18, // bitten by a wolf while walking alone
  stormExposedPerSec: 0.8, // out in a storm instead of sheltering in its own house or at a centre seat
  stormNoShelter: -10, // sat out a storm by a fire in the open
  boardPost: 2, // posted a valid commission or barter order
  boardAccept: 2, // claimed an open order from the notice board
  orderFulfilledPoster: 6, // poster receives needed goods from another character
  boardWasted: -4, // visited notice board with nothing to post, claim, or turn in
};

/** How strongly one player 👍 / ⚠️ moves a Q-value (feedback ±15 × weight). */
export const FEEDBACK_WEIGHT = 0.35;
/** Needs, warmth and upkeep: what each character uses up, so every resource keeps mattering. */
export const ECONOMY = {
  hungerPerDay: 130, // hunger lost per game day (one meal = mealFood)
  thirstPerDay: 170,
  mealFood: 32,
  mealWater: 36,
  // Temperature (°C): warmest early afternoon, coldest after midnight; warmth drifts toward comfort.
  tempMean: 12,
  tempSwing: 12,
  comfortTemp: 18,
  warmthPerDegree: 0.04, // warmth change per second per °C away from comfort (no fire)
  sunWarmthCap: 85, // the sun alone warms a character up to this much
  stormChill: 0.4, // extra loss per second outside in a storm
  campChill: 0.6, // the centre is sheltered: cold hits 60%
  baseCapacity: 12, // most of each resource a character can keep without a house
  capacityPerLevel: 8, // + this per house level
  // Far trips tire: each step costs tripFatigue x (distance walked since home / last rest) / tripFatigueRange extra energy,
  // so short errands are almost free and long trips get harder and harder (up to tripFatigueMax x).
  tripFatigue: 0.012,
  tripFatigueRange: 60,
  tripFatigueMax: 3,
  pollutionChance: 0.35, // each dawn, chance that each clean lake gets polluted for 1-2 days (both can be at once)
  warmthPerWood: 50, // warmth one wood gives at the camp fire (coal = coalWood woods)
  coalWood: 3,
  outpostFireMult: 0.22, // outpost fires are free but modest: enough to hold off night cold in outer biomes
  relicWearDays: 2, // one relic (tool) wears out every N days
};
const fuelUnits = s => (s.wood || 0) + (s.coal || 0) * ECONOMY.coalWood;

/**
 * The gathering spots were sized for about POP_BASELINE characters. With more of them alive, every spot
 * (lakes aside) grows back that much faster and holds that much more: x (alive / baseline), between 1 and POP_SCALE_MAX.
 * A kind can have its own baseline (POP_BASELINE_BY_KIND): a smaller one gives more of it per character
 * (coal and herbs: alive / 4, so with 12 alive the mine and the herbs give x3, the rest x2).
 */
export const POP_BASELINE = 6;
export const POP_BASELINE_BY_KIND = { coal: 4, herbs: 4, reeds: 4, relic: 4 };
export const POP_SCALE_MAX = 5;
/** Extra spot regrowth when multiple specialists share a specialized trade node (gentle diminishing relief, not infinite). */
export const SPECIALIST_SCALE = { kinds: new Set(['herbs', 'reeds', 'relic']), perExtra: 0.15, maxBonus: 0.45 };
const aliveCount = state => state.npcs.filter(n => !n.dead).length;
export const popScale = (state, kind = null, alive = aliveCount(state)) =>
  Math.min(POP_SCALE_MAX, Math.max(1, alive / (POP_BASELINE_BY_KIND[kind] ?? POP_BASELINE)));
export function specialistBonus(state, kind) {
  if (!kind || !SPECIALIST_SCALE.kinds.has(kind)) return 1;
  const count = (state?.npcs || []).filter(n => !n.dead && n.skill === kind).length;
  return count > 1 ? 1 + Math.min(SPECIALIST_SCALE.maxBonus, (count - 1) * SPECIALIST_SCALE.perExtra) : 1;
}
export const nodeMax = (state, node, scale = popScale(state, node.kind)) => (node.kind === 'water' ? node.maximum : node.maximum * scale);

/**
 * Starving (food or water at 0): the body runs down and rest brings back only half the energy, so an empty
 * stomach can no longer be ignored (it still takes a long time to kill: a character new to the world must
 * have time to learn to eat).
 */
export const STARVING = { drainPerSec: 0.06, restRegen: 0.5 };

/**
 * Share of each kind in a character's own store that goes bad every dawn. A fraction of a unit is lost
 * with that chance, so on average exactly this share is lost. Relics wear out separately (relicWearDays).
 */
export const SPOIL_RATES = { water: 0.1, food: 0.15, wood: 0.05, coal: 0, reeds: 0.1, herbs: 0.1, relics: 0 };
/**
 * Keeping a sensible amount: each dawn the value (coins) of what is EXPECTED to go bad (stock x rate x value)
 * is compared with an allowance: what would go bad from the amounts the character is meant to keep
 * (keepAmount of each kind: half its store of water / food / wood, materials for its next level...).
 * So a big house may keep more; only goods held ABOVE what it keeps cost points. Under it: a small bonus.
 * No bonus while short of the basics (an empty store is not "good keeping").
 */
export const SPOIL_REWARD = { perCoin: 0.5, maxBonus: 4, maxPenalty: -10, basics: 3 };
export const spoilValue = npc => Object.entries(SPOIL_RATES).reduce((a, [k, r]) => a + (npc.stock[k] || 0) * r * COIN_VALUE[k], 0);
export function spoilAllowance(npc) {
  const cap = capacityOf(npc);
  const v = Object.entries(SPOIL_RATES).reduce((a, [k, r]) => a + Math.min(cap, keepAmount(npc, k)) * r * COIN_VALUE[k], 0);
  return Math.round(v * 10) / 10;
}
function spoilReward(npc) {
  const r = SPOIL_REWARD;
  let reward = (spoilAllowance(npc) - spoilValue(npc)) * r.perCoin;
  const short = (npc.stock.water || 0) < r.basics || (npc.stock.food || 0) < r.basics || fuelUnits(npc.stock) < r.basics;
  if (reward > 0 && short) reward = 0;
  return Math.max(r.maxPenalty, Math.min(r.maxBonus, reward));
}

function spoilStock(state, npc) {
  const lost = {};
  for (const [k, base] of Object.entries(SPOIL_RATES)) {
    const halfSpoil = (k === 'reeds' && hasPerk(state, npc, 'reeds')) || (k === 'food' && skillsOn(state) && npc.skill === 'food');
    let rate = halfSpoil ? base / 2 : base;
    if (npc.hasVault) rate *= 0.5;
    const have = npc.stock[k] || 0;
    if (!rate || !have) continue;
    const exact = have * rate;
    const gone = Math.min(have, Math.floor(exact) + (Math.random() < exact % 1 ? 1 : 0));
    if (gone) { npc.stock[k] = have - gone; lost[k] = gone; }
  }
  npc.spoiledLast = lost;
}

/**
 * Newcomers (a villager back from the dead, a revived player, anyone joining after day 1) get one day of help:
 * coins enough for a plot, no ranking tax or mark-up, and the market pays them at least the base value.
 */
export const NEWCOMER = { seconds: DAY_SECONDS, sellFloor: 1 };
export const isNewcomer = (state, npc) => (npc?.newUntil || 0) > worldClock(state);

// ---------- houses ----------
/** House levels: what the next level costs and what it gives. Level n => shelter n*25 %. */
export const HOUSE_BUILD_SECONDS = 5;
export const HOUSE_LEVELS = [
  { level: 1, name: 'Mái che', coins: 10, cost: { wood: 6, reeds: 4 }, reward: 16, perk: 'Trú bão trong nhà không mất ấm; lửa nhà sưởi được' },
  { level: 2, name: 'Giường & bếp phụ', coins: 25, cost: { wood: 8, reeds: 4, coal: 3 }, reward: 18, perk: 'Hồi sức nhanh; lửa đêm tốn ít củi hơn' },
  { level: 3, name: 'Bàn chế tạo & kho', coins: 50, cost: { wood: 10, coal: 4, herbs: 3, relics: 1 }, reward: 20, perk: 'Làm việc nhanh hơn; mỗi chuyến mang thêm 1' },
  { level: 4, name: 'Nhà hoàn chỉnh', coins: 90, cost: { wood: 14, reeds: 6, coal: 6, relics: 2 }, reward: 26, perk: 'Lửa nhà ấm gấp rưỡi' },
];
/** A second, small house (level 1) on another plot, for owners of a level 3+ house: more storage, shorter trips. */
export const SECOND_HOUSE = { minLevel: 3, coins: 40, cost: { wood: 6, reeds: 4 }, capacity: 12, reward: 14 };
/** The second house can be raised to level 3 (only after the main house is complete, level 4). */
export const SECOND_HOUSE_LEVELS = [
  { level: 2, name: 'Nhà phụ cấp 2', coins: 30, cost: { wood: 8, reeds: 4, coal: 3 }, capacity: 8, reward: 14 },
  { level: 3, name: 'Nhà phụ cấp 3', coins: 50, cost: { wood: 10, coal: 4, herbs: 3, relics: 1 }, capacity: 8, reward: 18 },
];
export const SECOND_HOUSE_MAX = 1 + SECOND_HOUSE_LEVELS.length;
export const house2Level = npc => (npc.plot2Id == null ? 0 : Math.max(1, Math.min(SECOND_HOUSE_MAX, npc.house2Level || 1)));
const nextSecondLevel = npc => (npc.plot2Id == null ? null : SECOND_HOUSE_LEVELS[house2Level(npc) - 1] || null);
/**
 * Rebirth: once everything is built (main house 4, second house 3, hearth, garden) the character starts over
 * from nothing (stock, coins, houses), keeping what it learned. rebirths counts it; dying resets the chain.
 * (Later: perks or skins by rebirth count.)
 */
export const REBIRTH = { reward: 40, workSeconds: 6, kit: { water: 6, food: 6, wood: 8 } };
/** Longest rebirth chain a character ever had (kept through death, revival and new rounds). */
export const bestRebirthsOf = npc => Math.max(npc?.bestRebirths || 0, npc?.rebirths || 0);
/**
 * Rebirth chains, highest record first (then the chain running now): every character, the dead included.
 */
export function rebirthBoard(state) {
  return state.npcs
    .map(n => ({ id: n.id, name: n.name, ownerId: n.ownerId, dead: Boolean(n.dead), current: n.dead ? 0 : n.rebirths || 0, best: bestRebirthsOf(n) }))
    .sort((a, b) => b.best - a.best || b.current - a.current || a.id - b.id);
}

/**
 * The network of whoever set the rebirth record, copied the moment the record went up. It stays in the world
 * (through death, resetRL and new rounds) so the best brain the village ever grew is never lost.
 */
export function recordBestModel(state, npc) {
  if (!npc?.rl?.brain || (npc.rebirths || 0) <= (state.bestModel?.rebirths || 0)) return false;
  state.bestModel = {
    id: npc.id, name: npc.name, ownerId: npc.ownerId ?? null, skill: npc.skill,
    rebirths: npc.rebirths, day: state.day,
    rl: JSON.parse(JSON.stringify(saveableRl(npc.rl))),
  };
  return true;
}
const fullyBuilt = npc => houseLevel(npc) >= HOUSE_LEVELS.length && house2Level(npc) >= SECOND_HOUSE_MAX && npc.hasHearth && npc.hasGarden;
/** Other things a character can make at its house (bag expands field rations; amulet saves from death once; vault halves spoilage, blocks flood loss, and boosts work speed). */
export const CRAFT_COSTS = {
  hearth: { coal: 4 },
  garden: { wood: 2, food: 3 },
  bag: { reeds: 4, wood: 2 },
  amulet: { relics: 3, herbs: 2 },
  vault: { relics: 3, wood: 4, coal: 4 },
};
export const houseLevel = npc => Math.round((npc.shelter || 0) / 25);
export const capacityOf = npc => ECONOMY.baseCapacity + ECONOMY.capacityPerLevel * houseLevel(npc) +
  (npc.plot2Id != null ? SECOND_HOUSE.capacity + SECOND_HOUSE_LEVELS.slice(0, house2Level(npc) - 1).reduce((a, l) => a + l.capacity, 0) : 0);
const nextHouse = npc => HOUSE_LEVELS[houseLevel(npc)] || null;
const canAfford = (stock, cost) => Object.entries(cost).every(([k, v]) => (stock[k] || 0) >= v);
const spend = (stock, cost) => { for (const [k, v] of Object.entries(cost)) stock[k] = Math.max(0, (stock[k] || 0) - v); };
export const plotOf = (state, npc) => (npc.plotId == null ? null : plotsAt(state)[npc.plotId] || null);
/** The house door: faces its hamlet courtyard (or the centre if ungrouped). */
export const housePos = plot => {
  if (Number.isFinite(plot.yaw)) return pointOnPlot(plot, HOUSE_SITE.approachX, HOUSE_SITE.approachZ);
  const fx = (plot.faceX ?? 0) - plot.x, fz = (plot.faceZ ?? 0) - plot.z;
  const d = Math.hypot(fx, fz) || 1;
  return { x: plot.x + (fx / d) * 2.2, z: plot.z + (fz / d) * 2.2 };
};
export function pointOnPlot(plot, x, z) {
  const sin = Math.sin(plot.yaw), cos = Math.cos(plot.yaw);
  return { x: plot.x + x * cos + z * sin, z: plot.z - x * sin + z * cos };
}

export function plotAmenity(plot, npc) {
  const { width, style } = houseDesignForPlot(plot, npc).design;
  const wide = style === 'workshop' || style === 'garden';
  return { x: -(width * HOUSE_SITE.scale / 2 + (wide ? 1.65 : 2.25)), z: 1.6, kind: npc.skill, spare: !wide && style !== 'tea' };
}
/** Plots owned by living characters (main houses and second houses). */
const takenPlots = state => {
  const t = new Set();
  for (const n of state.npcs) if (!n.dead) { if (n.plotId != null) t.add(n.plotId); if (n.plot2Id != null) t.add(n.plot2Id); }
  return t;
};
/** The character's houses: its main one (any level, even a bare plot) and its second one (level 1-3). */
const ownHouses = (state,npc) => {
  const out = [];
  if (npc.plotId != null && plotsAt(state)[npc.plotId]) out.push({ plot: plotsAt(state)[npc.plotId], level: houseLevel(npc), main: true });
  if (npc.plot2Id != null && plotsAt(state)[npc.plot2Id]) out.push({ plot: plotsAt(state)[npc.plot2Id], level: house2Level(npc), main: false });
  return out;
};
const nearestOwnHouse = (state,npc, builtOnly) => {
  let best = null, bestD = Infinity;
  for (const h of ownHouses(state,npc)) {
    if (builtOnly && h.level < 1) continue;
    const d = Math.hypot(npc.x - h.plot.x, npc.z - h.plot.z);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best;
};
/** The built house the character is standing in, if any. */
const houseHere = (state,npc) => ownHouses(state,npc).find(h => h.level >= 1 && (state?.mapId === 'valley' ? Math.hypot(npc.x - h.plot.x, npc.z - h.plot.z) < 3.2
  : Math.abs(npc.x - h.plot.x) < LAKE_PLOT_SIZE / 2 && Math.abs(npc.z - h.plot.z) < LAKE_PLOT_SIZE / 2)) || null;
const atHouse = (state, npc) => Boolean(houseHere(state,npc));

/** Gives a free plot (no charge) to a house from an old save that had none. */
function claimPlot(state, npc) {
  if (npc.plotId != null) return plotOf(state, npc);
  const taken = takenPlots(state);
  const free = plotsAt(state).filter(p => !taken.has(p.id));
  if (!free.length) return null;
  const plot = free[Math.floor(Math.random() * free.length)];
  npc.plotId = plot.id;
  log(state, `${npc.name} chọn ô đất số ${plot.id + 1} để dựng nhà.`);
  return plot;
}

// ---------- coins, the centre market and the coin ranking ----------
/**
 * What one unit is worth (coins) when the centre store is short of it, from how far / hard it is to get:
 * water is next door and endless, relics are rare and far away.
 */
export const COIN_VALUE = { water: 3, food: 5, wood: 5, reeds: 6, coal: 8, herbs: 8, relics: 20 };
/** How many of each kind the centre store holds (water has its own price steps, WATER_PRICE_STEPS). */
export const MARKET_CAP = { water: 90, food: 60, wood: 60, reeds: 35, coal: 35, herbs: 28, relics: 20 };
/** Price curve: the market pays value x (high - slope x fill), never under floor x value (a full shelf). */
export const MARKET_PRICE = { high: 1.3, slope: 0.8, floor: 0.5 };
/**
 * Water: full value up to 30 in the store, then -20% above 30, -30% above 50, -50% above 70, -70% above 80;
 * at 90 the market buys no more.
 */
export const WATER_PRICE_STEPS = [[80, 0.3], [70, 0.5], [50, 0.7], [30, 0.8]];
const waterPriceMult = held => (WATER_PRICE_STEPS.find(([above]) => held > above)?.[1] ?? 1);
/**
 * Dawn ranking: the top 3 get 6 / 4 / 2 coins, the top half buys 10% cheaper, the bottom half pays 5% of its coins
 * into the village fund, and whoever grew its wealth most since the last dawn gets 4. Prizes come out of the fund
 * (only as far as it goes). Newcomers sit the ranking out for their first 3 days.
 */
export const RANK_RULES = { topDiscount: 0.9, bottomMarkup: 1, bottomTax: 0.05, topPrizes: [6, 4, 2], progressPrize: 4, exemptDays: 3 };
/** The village fund (state.bank): starts with this, takes the house tax, the ranking tax and the notice-board fees, pays prizes and rescue bounties. */
export const FUND_START = 150;
const marketFill = (state, k) => Math.min(1, (state.market?.stock?.[k] || 0) / MARKET_CAP[k]);
/** Coins paid for one unit: 1.3x value when the store is empty, falling evenly to 0.5x when its shelf is full (MARKET_PRICE). */
export const sellPrice = (state, k, npc = null) => {
  const price = COIN_VALUE[k] * Math.max(isNewcomer(state, npc) ? NEWCOMER.sellFloor : 0.25,
    k === 'water' ? waterPriceMult(state.market?.stock?.water || 0) : Math.max(MARKET_PRICE.floor, MARKET_PRICE.high - MARKET_PRICE.slope * marketFill(state, k)));
  // Bậc thầy: its own trade's goods sell for the base price or today's price + 20%, whichever is more.
  const own = npc && skillsOn(state) && (npc.skill === 'relic' ? 'relics' : npc.skill) === k && masteryRank(npc) >= GRANDMASTER_RANK;
  return own ? Math.max(COIN_VALUE[k], price * MASTERY.masterSellBonus) : price;
};
/** Selling only earns RL reward for units the market still wants (paid at least half their value). */
export const SALE_REWARD = { perCoin: 0.5, max: 12, minPriceShare: 0.5 };
/** Buying costs this much more than the market pays for the same unit at that moment. */
export const BUY_MARKUP = 1.2;
/**
 * Coins to buy one unit: 1.2x what the market pays for it right now, -20% for the top half / +10% for the bottom half, rounded up.
 * Always above the selling price (at least the next whole coin), so buying and selling back never pays.
 */
export function buyPrice(state, k, npc = null) {
  const sell = sellPrice(state, k);
  const half = npc ? rankHalf(state, npc) : null;
  let mult = half === 'top' ? RANK_RULES.topDiscount : half === 'bottom' ? RANK_RULES.bottomMarkup : 1;
  if (npc && skillsOn(state) && npc.skill === 'support' && masteryRank(npc) >= GRANDMASTER_RANK) mult *= RESCUE_BOUNTY.grandmasterBuyDiscount;
  return Math.max(Math.floor(sell) + 1, Math.ceil(sell * BUY_MARKUP * mult));
}
/** Renting one of the centre seats for one rest (coins, destroyed). */
export const SEAT_RENT = { day: 1, night: 2 };
/** A potion sold at the centre market that gives back one life. */
export const POTION = { name: 'Thần dược', price: 80, reward: 10 };
/** Coins due each dawn per house level (the second house counts its own levels). */
export const HOUSE_TAX = 1;
/** No house tax (and no penalty) for a character holding fewer coins than this. */
export const HOUSE_TAX_FREE_BELOW = 5;
export const START_COINS = 10;
/** Coins with at most one decimal, Vietnamese style (2,5). */
export const formatCoins = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
/** A character's coins including the kept fraction (shown in the HUD). */
export const coinsOf = npc => (npc?.coins || 0) + (npc?.coinFrac || 0);
/** The centre (market and seats) is open two days, then closed one day. */
export const centerOpen = state => state.day % 3 !== 0;
export const nextOpenDay = state => (centerOpen(state) ? state.day : state.day + 1);
/** Each dawn the centre store loses this share of its everyday goods (evaporates, rots). */
export const MARKET_DECAY = { water: 0.25, food: 0.08, wood: 0.05, herbs: 0.05 };
/**
 * A travelling merchant comes by every dawn: of each good (not water) whose shelf is more than half full, it buys 20% of
 * what is above half, paying 50% of the base value into the village fund. Shelves stop sitting full and the fund gets an income.
 */
export const MERCHANT = { above: 0.5, share: 0.2, pay: 0.75, relicKeep: 2, relicShare: 0.5 };

// ---------- plots: price by how good the routes from there are ----------
const ROUTE_KINDS = ['water', 'food', 'wood', 'coal', 'reeds', 'herbs', 'relic'];
/** From each plot: distance to the nearest spot of every kind of resource. */
const straight=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
/** Length of the walk from a to b along the path a character would take (the valley's river and ponds make detours). */
function walkLength(state,a,b){
  let d=0,x=a.x,z=a.z;
  for(const p of findPath(state,a.x,a.z,b.x,b.z)){d+=Math.hypot(p.x-x,p.z-z);x=p.x;z=p.z;}
  return d;
}
function plotEconomy(plots,nodes,market,distance=straight){
  const routes=plots.map(p=>({...Object.fromEntries(ROUTE_KINDS.map(kind=>[kind,
    Math.min(...nodes.filter(n=>n.kind===kind).map(n=>distance(p,n)))])),market:distance(p,market)}));
  const trips=plots.map(p=>ROUTE_KINDS.reduce((sum,kind)=>sum+routes[p.id][kind],0)+routes[p.id].market);
  const shortest=Math.min(...trips),longest=Math.max(...trips);
  const prices=trips.map(trip=>Math.round(6+14*(longest-trip)/(longest-shortest)));
  return {routes,prices};
}
const lakePlotEconomy=plotEconomy(HOUSE_PLOTS,NODES,MARKET);
// The valley prices plots by real walking distance; worked out on first use (a few hundred path searches).
let valleyPlotEconomy=null;
const plotEconomyAt = state => state?.mapId==='valley'
  ? (valleyPlotEconomy ??= plotEconomy(VALLEY_PLOTS,VALLEY_NODES,valleyMarket,(a,b)=>walkLength({mapId:'valley'},a,b)))
  : lakePlotEconomy;
export const PLOT_PRICES = lakePlotEconomy.prices;
export const plotPrice = (id,state) => plotEconomyAt(state).prices[id] ?? 10;
/** Coins the character is saving up for: its plot, then its next house level. */
const savingsGoal = (state, npc) => (npc.plotId == null ? cheapestFreePlot(state) : nextHouse(npc)?.coins || 0);
export const cheapestFreePlot = state => {
  const taken = takenPlots(state);
  let best = Infinity;
  for (const p of plotsAt(state)) if (!taken.has(p.id)) best = Math.min(best, plotPrice(p.id,state));
  return best;
};
/**
 * How a character weighs plots. A newcomer has no gathering history yet, so its trade counts as if it had already
 * gathered its own item tradePrior times: it settles near its trade's source instead of on the cheapest (worst) plot.
 * The prior fades as real history builds up. priceWeight: how much a coin of plot price counts against a metre of trip.
 */
// tradePrior is off for now: in a 12-day A/B (3 worlds each) it did not cut resales and more people died, since characters
// gather their own trade only 0.5-10 times a day out of ~30. Worth trying again once trade mastery makes the trade pay.
export const PLOT_CHOICE = { tradePrior: 0, priceWeight: 0.6 };
function plotUses(state, npc) {
  const uses = { ...(npc.gatherCounts || {}) };
  if (skillsOn(state) && ROUTE_KINDS.includes(npc.skill)) uses[npc.skill] = (uses[npc.skill] || 0) + PLOT_CHOICE.tradePrior;
  return uses;
}
/**
 * The free plot that suits this character best within its budget: short trips to what IT gathers most
 * (its own history), to the market, and a fair price.
 */
function bestPlot(state, npc, budget) {
  const taken = takenPlots(state);
  let best = null, bestScore = Infinity;
  for (const p of plotsAt(state)) {
    if (taken.has(p.id) || plotPrice(p.id,state) > budget) continue;
    const score = plotTrip(state, npc, p.id) + plotPrice(p.id,state) * PLOT_CHOICE.priceWeight + Math.random() * 2;
    if (score < bestScore) { bestScore = score; best = p; }
  }
  return best;
}

/** Value of a character's houses (plots paid + coins and goods put into every level) for the ranking. */
export function houseWorth(npc) {
  const goods = cost => Object.entries(cost).reduce((a, [k, v]) => a + v * (COIN_VALUE[k] || 0), 0);
  let worth = npc.plotPaid || 0;
  for (let i = 0; i < houseLevel(npc); i++) worth += HOUSE_LEVELS[i].coins + goods(HOUSE_LEVELS[i].cost);
  if (npc.plot2Id != null) {
    worth += (npc.plot2Paid || 0) + SECOND_HOUSE.coins + goods(SECOND_HOUSE.cost);
    for (const l of SECOND_HOUSE_LEVELS.slice(0, house2Level(npc) - 1)) worth += l.coins + goods(l.cost);
  }
  return Math.round(worth);
}

/** Worth of a fully built estate (main house 4, second house 3) on plots of average price. */
function estateWorth(state) {
  const prices=plotEconomyAt(state).prices;
  const avg=prices.reduce((sum,price)=>sum+price,0)/prices.length;
  return houseWorth({ plotPaid: avg, shelter: 100, plot2Id: 0, plot2Paid: avg, house2Level: SECOND_HOUSE_MAX });
}

// ---------- giving a house back ----------
/**
 * A character whose house (or bare plot) turns out to be in a bad spot can give it back for 80% of what went into it
 * (plot price, coins and goods of every level, hearth and garden) and settle somewhere better.
 * "Bad spot": from its own gathering history, a free plot it could afford would cut its average trip by 25% and
 * at least 6 m. It needs some history first (20 gathers), and one sale per 2 days at most.
 */
export const HOUSE_RESALE = { share: 0.8, better: 0.75, minGain: 6, minGathers: 20, cooldown: DAY_SECONDS * 2, reward: 4 };
const goodsWorth = cost => Object.entries(cost).reduce((a, [k, v]) => a + v * (COIN_VALUE[k] || 0), 0);
/** Main house: plot, levels, hearth and garden. */
export function mainHouseValue(npc) {
  let v = npc.plotPaid || 0;
  for (let i = 0; i < houseLevel(npc); i++) v += HOUSE_LEVELS[i].coins + goodsWorth(HOUSE_LEVELS[i].cost);
  if (npc.hasHearth) v += goodsWorth(CRAFT_COSTS.hearth);
  if (npc.hasGarden) v += goodsWorth(CRAFT_COSTS.garden);
  if (npc.hasVault) v += goodsWorth(CRAFT_COSTS.vault);
  return v;
}
/** Second house: plot and its levels. */
export function secondHouseValue(npc) {
  if (npc.plot2Id == null) return 0;
  let v = (npc.plot2Paid || 0) + SECOND_HOUSE.coins + goodsWorth(SECOND_HOUSE.cost);
  for (const l of SECOND_HOUSE_LEVELS.slice(0, house2Level(npc) - 1)) v += l.coins + goodsWorth(l.cost);
  return v;
}
export const resaleCoins = value => Math.round(value * HOUSE_RESALE.share);
/** Average trip (m) from this plot, weighted by what the character gathers most (as bestPlot judges plots). */
function plotTrip(state, npc, plotId) {
  const uses = plotUses(state, npc);
  const total = ROUTE_KINDS.reduce((a, k) => a + 1 + (uses[k] || 0), 0) + 2;
  const p = plotsAt(state)[plotId];
  const routes = plotEconomyAt(state).routes[plotId];
  let trip = 2 * routes.market;
  for (const k of ROUTE_KINDS) trip += routes[k] * (1 + (uses[k] || 0));
  return trip / total;
}
/** Shortest average trip among free plots within the budget. */
function bestFreeTrip(state, npc, budget) {
  const taken = takenPlots(state);
  let best = Infinity;
  for (const p of plotsAt(state)) if (!taken.has(p.id) && plotPrice(p.id,state) <= budget) best = Math.min(best, plotTrip(state, npc, p.id));
  return best;
}
/** 'sell_second' / 'sell_main' when that house sits in a bad spot (the second house first: the main one goes last). */
// Exported for tests (test/notice-board.test.mjs).
export function salePlan(state, npc) {
  if (isNewcomer(state, npc) || worldClock(state) - (npc.soldAt ?? -Infinity) < HOUSE_RESALE.cooldown) return null;
  const gathers = Object.values(npc.gatherCounts || {}).reduce((a, b) => a + b, 0);
  if (gathers < HOUSE_RESALE.minGathers) return null;
  const bad = (plotId, value, extraCoins) => {
    const own = plotTrip(state, npc, plotId);
    const best = bestFreeTrip(state, npc, (npc.coins || 0) + resaleCoins(value) - extraCoins);
    return best <= own * HOUSE_RESALE.better && own - best >= HOUSE_RESALE.minGain;
  };
  // Not while the store holds more than it could keep afterwards: the extra would be lost.
  const fits = cap => STOCK_KEYS.every(k => (npc.stock?.[k] || 0) <= cap);
  const mainOnly = ECONOMY.baseCapacity + ECONOMY.capacityPerLevel * houseLevel(npc);
  if (npc.plot2Id != null && fits(mainOnly) && bad(npc.plot2Id, secondHouseValue(npc), SECOND_HOUSE.coins)) return 'sell_second';
  if (npc.plotId != null && npc.plot2Id == null && fits(ECONOMY.baseCapacity) && bad(npc.plotId, mainHouseValue(npc), 0)) return 'sell_main';
  return null;
}
/** Gives the main or the second house back for 80% of its value. Returns what happened, for the log / reward. */
export function sellHouse(state, npc, main) {
  const id = main ? npc.plotId : npc.plot2Id;
  if (id == null) return null;
  const value = main ? mainHouseValue(npc) : secondHouseValue(npc);
  const coins = resaleCoins(value);
  const what = main ? (houseLevel(npc) ? `nhà cấp ${houseLevel(npc)} và ô đất số ${id + 1}` : `ô đất số ${id + 1}`) : `nhà phụ cấp ${house2Level(npc)} (ô đất số ${id + 1})`;
  npc.coins = (npc.coins || 0) + coins;
  npc.soldAt = worldClock(state);
  if (main) { npc.plotId = null; npc.plotPaid = 0; npc.shelter = 0; npc.hasHearth = false; npc.hasGarden = false; npc.hasVault = false; }
  else { npc.plot2Id = null; npc.plot2Paid = 0; npc.house2Level = 0; }
  if (npc.rest?.at === 'house') npc.rest = null;
  refreshTools(npc);
  log(state, `🏚 ${npc.name} thấy chỗ ở không tốt, trả lại ${what}, nhận ${coins} xu (80% của ${Math.round(value)}).`);
  return `Trả lại ${what} (+${coins} xu) để tìm chỗ tốt hơn`;
}

const newMarket =() => ({ stock: { water: 6, food: 6, wood: 6, coal: 2, reeds: 2, herbs: 2, relics: 0 }, lots: {}, paid: 0, taken: 0 });

/*
 * Who sold what into the centre store: market.lots[kind] = [[npcId, qty], ...], oldest first.
 * Items not in any lot (the starting stock) belong to nobody. When a character dies, what it sold
 * and nobody has bought yet is thrown out, so the store does not fill up with goods of the dead.
 */
const lotsOf = (m, k) => (m.lots ||= {})[k] ||= [];
const lotTotal = (m, k) => lotsOf(m, k).reduce((a, l) => a + l[1], 0);
function addToStore(m, k, id, qty) {
  m.stock[k] = (m.stock[k] || 0) + qty;
  const lots = lotsOf(m, k), last = lots[lots.length - 1];
  if (last && last[0] === id) last[1] += qty; else lots.push([id, qty]);
}
/** Takes qty out of the store: unowned items first, then the oldest lots. */
function takeFromStore(m, k, qty) {
  qty = Math.min(qty, m.stock[k] || 0);
  if (qty <= 0) return 0;
  m.stock[k] -= qty;
  let fromLots = qty - Math.max(0, m.stock[k] + qty - lotTotal(m, k));
  const lots = lotsOf(m, k);
  while (fromLots > 0 && lots.length) {
    const n = Math.min(fromLots, lots[0][1]);
    lots[0][1] -= n; fromLots -= n;
    if (lots[0][1] <= 0) lots.shift();
  }
  return qty;
}
/** Throws out what a dead character sold that is still in the store. Returns { kind: qty } removed. */
function dropContributions(state, npc) {
  const m = state.market, gone = {};
  if (!m) return gone;
  for (const k of STOCK_KEYS) {
    const lots = lotsOf(m, k);
    let n = 0;
    for (let i = lots.length - 1; i >= 0; i--) if (lots[i][0] === npc.id) { n += lots[i][1]; lots.splice(i, 1); }
    if (n) { m.stock[k] = Math.max(0, (m.stock[k] || 0) - n); gone[k] = n; }
  }
  return gone;
}

/** Living characters by wealth (coins + houses), richest first; the first half (rounded up) is the top half. */
export function leaderboard(state) {
  const rows = state.npcs.filter(n => !n.dead).map(n => {
    const coins = Math.floor(n.coins || 0), house = houseWorth(n);
    return { id: n.id, name: n.name, ownerId: n.ownerId, coins, house, worth: coins + house };
  });
  rows.sort((a, b) => b.worth - a.worth || a.id - b.id);
  const half = Math.ceil(rows.length / 2);
  return rows.map((r, i) => ({ ...r, rank: i + 1, top: i < half }));
}
/** Which half the character was put in at the last dawn ('top' / 'bottom' / null before the first one). */
export function rankHalf(state, npc) {
  if (isNewcomer(state, npc)) return null; // newcomers are left out of the ranking for their first day
  if (state.ranking?.top?.includes(npc.id)) return 'top';
  if (state.ranking?.bottom?.includes(npc.id)) return 'bottom';
  return null;
}

/** Each dawn: prizes for the top 3 and the most progress, a discount for the top half, a tax into the fund for the bottom half. */
function settleRanking(state) {
  const fund = ensureBank(state);
  const pay = (n, coins, why) => {
    const c = Math.min(coins, Math.floor(fund.coins));
    if (c <= 0) return 0;
    fund.coins -= c; n.coins = (n.coins || 0) + c;
    n.pendingReward += c * GATHER.rewardPerCoin; n.pendingReason = why;
    return c;
  };
  // Newcomers sit it out for their first days (no prize, no tax); the halves are made from everyone else.
  const exempt = n => (n.newUntil || 0) + (RANK_RULES.exemptDays - 1) * DAY_SECONDS > worldClock(state);
  const board = leaderboard(state).filter(r => !exempt(findNpc(state, r.id)));
  const half = Math.ceil(board.length / 2);
  const top = [], bottom = [], prizes = [];
  let taxed = 0;
  for (const [i, row] of board.entries()) {
    const n = findNpc(state, row.id);
    if (i < half || board.length < 2) {
      top.push(n.id);
      if (board.length >= 2) { n.pendingReward += REWARDS.rankTop; n.pendingReason = `Hạng ${i + 1} · nửa trên bảng tài sản`; }
      const prize = board.length >= 2 ? RANK_RULES.topPrizes[i] || 0 : 0;
      if (prize && pay(n, prize, `Hạng ${i + 1} bảng tài sản`)) prizes.push(`${n.name} ${prize}`);
    } else {
      bottom.push(n.id);
      const tax = Math.ceil((n.coins || 0) * RANK_RULES.bottomTax);
      n.coins = (n.coins || 0) - tax; taxed += tax; fund.coins += tax;
      n.pendingReward += REWARDS.rankBottom; n.pendingReason = `Hạng ${i + 1} · nửa dưới bảng tài sản`;
    }
  }
  // Most progress since the last dawn (wealth gained), so a late starter can win too.
  let best = null, bestGain = 0;
  for (const row of board) {
    const n = findNpc(state, row.id);
    const gain = n.worthAtDawn == null ? 0 : row.worth - n.worthAtDawn;
    if (gain > bestGain) { bestGain = gain; best = n; }
  }
  if (best && board.length >= 2 && pay(best, RANK_RULES.progressPrize, 'Tiến bộ nhất hôm qua')) prizes.push(`tiến bộ nhất: ${best.name} +${Math.round(bestGain)} → ${RANK_RULES.progressPrize}`);
  for (const row of leaderboard(state)) findNpc(state, row.id).worthAtDawn = row.worth;
  state.ranking = { day: state.day, top, bottom, progress: best?.id ?? null };
  if (board.length >= 2) log(state, `Xếp hạng tài sản: thưởng ${prizes.join(', ') || 'không (quỹ làng hết tiền)'}; ${bottom.length} người nửa dưới nộp ${taxed} xu vào quỹ làng (còn ${Math.floor(fund.coins)} xu).`);
}

const SELL_ORDER = ['relics', 'herbs', 'coal', 'reeds', 'wood', 'food', 'water'];
/**
 * How much of a kind a character keeps for itself before selling the rest: everyday goods up to half its store,
 * rare goods only what it really uses (its next house level, a little fuel / medicine, a couple of tools).
 */
function keepAmount(npc, k) {
  const half = Math.ceil(capacityOf(npc) * 0.5);
  const forHouse = nextHouse(npc)?.cost?.[k] || 0;
  switch (k) {
    case 'water': case 'food': return Math.max(4, half);
    case 'wood': return Math.max(6, half, forHouse + 3);
    case 'coal': return Math.max(3, forHouse + 2);
    case 'reeds': return Math.max(2, forHouse);
    case 'herbs': return Math.max(3, forHouse);
    case 'relics': return Math.max(houseLevel(npc) >= 1 && (!npc.hasAmulet || (houseLevel(npc) >= 2 && !npc.hasVault)) ? 3 : 2, forHouse);
    default: return half;
  }
}
/** Rare goods are worth a trip even for a single spare one. */
const minSell = k => (COIN_VALUE[k] >= 6 ? 1 : 2);

/** What the character would sell (surplus) and what it wants to buy (survival needs, last bits for its house). */
function tradePlan(state, npc) {
  const s = npc.stock, sell = [], wants = [];
  if (s.water < 3) wants.push(['water', 3 - s.water, 'need']);
  if (s.food < 3) wants.push(['food', 3 - s.food, 'need']);
  if (fuelUnits(s) < 3) wants.push(['wood', 3 - fuelUnits(s), 'need']);
  const herbUrgent = Boolean(npc.sick || isDisasterActive(state, 'plague') || state.disasters?.forecast?.plague || isDisasterActive(state, 'winter') || state.disasters?.forecast?.winter);
  const herbGoal = npc.sick ? PLAGUE_RULES.selfCureHerbs : herbUrgent ? 2 : ((npc.coins || 0) >= buyPrice(state, 'herbs', npc) + 6 ? 1 : 0);
  if (herbGoal > 0 && (s.herbs || 0) < herbGoal) wants.push(['herbs', herbGoal - (s.herbs || 0), 'need']);
  if ((s.relics || 0) < 1 && (npc.coins || 0) >= buyPrice(state, 'relics', npc) + 10) wants.push(['relics', 1, 'travel']);
  const next = nextHouse(npc);
  if (next) {
    const short = Object.entries(next.cost).map(([k, v]) => [k, v - (s[k] || 0), 'house']).filter(w => w[1] > 0);
    if (short.reduce((a, w) => a + w[1], 0) <= 4) wants.push(...short);
  }
  // Buying beats a long trip: with coins to spare, get what it is short of when the nearest source is far from home.
  const home = homeSpot(state, npc);
  const potionFirst = (npc.lives ?? MAX_LIVES) < MAX_LIVES && (npc.coins || 0) >= POTION.price ? POTION.price : 0;
  const spare = (npc.coins || 0) - potionFirst - Math.max(10, savingsGoal(state, npc));
  for (const k of ['coal', 'reeds', 'herbs', 'relics', 'wood', 'food']) {
    if (wants.some(w => w[0] === k)) continue;
    const short = keepAmount(npc, k) - (s[k] || 0);
    if (short <= 0 || (state.market?.stock?.[k] || 0) < 1 || spare < buyPrice(state, k, npc)) continue;
    const kind = k === 'relics' ? 'relic' : k;
    const near = Math.min(...state.nodes.filter(n => n.kind === kind && n.amount >= 1).map(n => dist(home, n)));
    if (near > 35) wants.push([k, Math.min(3, short), 'travel']);
  }
  // A potion that gives a life back: only with plenty of coins.
  const potion = (npc.lives ?? MAX_LIVES) < MAX_LIVES && (npc.coins || 0) >= POTION.price;
  const wanted = new Set(wants.map(w => w[0]));
  const activeOrder = npc.activeOrderId != null ? state.noticeBoard?.orders?.find(o => o.id === npc.activeOrderId && o.claimedBy === npc.id) : null;
  for (const k of SELL_ORDER) {
    const reserved = activeOrder?.want?.[k] || 0;
    const extra = (s[k] || 0) - keepAmount(npc, k) - reserved;
    const room = MARKET_CAP[k] - (state.market?.stock?.[k] || 0);
    if (extra >= minSell(k) && room > 0 && !wanted.has(k)) sell.push([k, Math.min(extra, room)]);
  }
  const canBuy = wants.some(([k]) => (state.market?.stock?.[k] || 0) >= 1 && (npc.coins || 0) >= buyPrice(state, k, npc));
  return { sell, wants, potion, worthIt: centerOpen(state) && (sell.length > 0 || canBuy || potion) };
}

function performTrade(state, npc) {
  const m = state.market;
  if (!centerOpen(state)) return { reward: REWARDS.tradeNothing, reason: `Chợ đóng cửa hôm nay (mở lại ngày ${nextOpenDay(state)})` };
  const plan = tradePlan(state, npc);
  let earned = 0, wanted = 0, spent = 0, needsMet = 0, houseBits = 0, saved = 0;
  const sold = [], bought = [];
  for (const [k, qty] of plan.sell) {
    for (let i = 0; i < qty; i++) {
      const price = sellPrice(state, k, npc);
      earned += price;
      if (price >= COIN_VALUE[k] * SALE_REWARD.minPriceShare) wanted += price;
      addToStore(m, k, npc.id, 1);
    }
    npc.stock[k] -= qty;
    sold.push(`${qty} ${STOCK_NAMES[k]}`);
  }
  // Fractions of a coin are kept (coinFrac) and paid out once they add up to a whole coin.
  const total = earned + (npc.coinFrac || 0);
  const whole = Math.floor(total + 1e-9);
  npc.coinFrac = Math.max(0, total - whole);
  npc.coins = (npc.coins || 0) + whole;
  // A life first, goods after.
  let potionBought = false;
  if (plan.potion && npc.coins >= POTION.price && (npc.lives ?? MAX_LIVES) < MAX_LIVES) {
    npc.coins -= POTION.price; spent += POTION.price; npc.lives++; npc.lifeRegenDays = 0; potionBought = true;
    bought.push(POTION.name);
    log(state, `${npc.name} mua ${POTION.name} với giá ${POTION.price} xu, hồi lại 1 mạng (${npc.lives}/${MAX_LIVES}).`);
  }
  for (const [k, qty, why] of plan.wants) {
    let got = 0;
    while (got < qty && (m.stock[k] || 0) >= 1 && npc.stock[k] < capacityOf(npc)) {
      const price = buyPrice(state, k, npc);
      if (npc.coins < price) break;
      npc.coins -= price; spent += price; takeFromStore(m, k, 1); npc.stock[k]++; got++;
    }
    if (got) { bought.push(`${got} ${STOCK_NAMES[k]}`); if (why === 'need') needsMet++; else if (why === 'house') houseBits++; else saved++; }
  }
  m.paid += whole; m.taken += spent;
  refreshTools(npc); // relics may have been sold or bought
  if (!sold.length && !bought.length) return { reward: REWARDS.tradeNothing, reason: 'Ra chợ nhưng không có gì để đổi' };
  const parts = [];
  if (sold.length) parts.push(`bán ${sold.join(', ')} được ${formatCoins(earned)} xu`);
  if (bought.length) parts.push(`mua ${bought.join(', ')} hết ${spent} xu`);
  npc.activity = `Chợ: ${parts.join('; ')}`;
  const reward = Math.min(SALE_REWARD.max, wanted * SALE_REWARD.perCoin) + Math.min(12, needsMet * 8) + houseBits * 4 + saved * 3 + (potionBought ? POTION.reward : 0);
  return { reward, reason: `Chợ trung tâm: ${parts.join('; ')}` };
}

// ---------- the centre: 7 seats around the fire ----------
export const CENTER_SEATS = [
  { x: -3.65, z: 1.0 }, { x: -3.55, z: 3.35 }, { x: -2.15, z: 4.65 },
  { x: 0.25, z: 4.6 }, { x: 1.6, z: 3.25 }, { x: 1.75, z: 1.1 }, { x: 0.55, z: -0.45 },
];
const valleySeats=CENTER_SEATS.map(({x,z})=>({x:x+valleyHearth.x+1,z:z+valleyHearth.z-2}));
export const centerSeatsAt = state => state?.mapId==='valley' ? valleySeats : CENTER_SEATS;
const seatTaken = (state, i, except) => state.npcs.some(n => n !== except && !n.dead && n.seat === i);
const freeSeat = (state, npc) => (centerOpen(state) ? CENTER_SEATS.findIndex((_, i) => !seatTaken(state, i, npc)) : -1);
export const centerSeatsFree = state => (centerOpen(state) ? CENTER_SEATS.filter((_, i) => !seatTaken(state, i, null)).length : 0);
/** Seat rent right now: the first day is free (everyone settles in), after that 1 coin by day, 2 by night. */
export const seatRent = state => (state.day <= 1 ? 0 : daylightAt(state.time) < 0.18 ? SEAT_RENT.night : SEAT_RENT.day);

// ---------- notice board: P2P commissions & barter ----------
/** An order stays on the board 24 game hours from when it is posted (so it can be delivered the next morning). */
export const ORDER_DURATION = DAY_SECONDS;
/** A claimed order that is not delivered within this long goes back to the board. */
export const ORDER_ABANDON_AFTER = DAY_SECONDS * 0.2;
export const MAX_ORDERS_PER_NPC = 2;
/** Most orders one character may post in one game day. */
export const MAX_POSTS_PER_DAY = 2;
/** Posting and delivering only in the morning (7:00-12:00); claiming any time. */
export const BOARD_HOURS = { from: 7, to: 12 };
const clockHour = state => (6 + state.time / (DAY_SECONDS / 24)) % 24;
export const boardMorning = state => { const h = clockHour(state); return h >= BOARD_HOURS.from && h < BOARD_HOURS.to; };
/** Game seconds the notice board was open (BOARD_HOURS) between two worldClock timestamps. */
export function openBoardDuration(from, to) {
  if (!(to > from)) return 0;
  const hour = DAY_SECONDS / 24;
  const openStart = (BOARD_HOURS.from - 6) * hour;
  const openEnd = (BOARD_HOURS.to - 6) * hour;
  let total = 0;
  const firstDay = Math.floor(from / DAY_SECONDS);
  const lastDay = Math.floor(to / DAY_SECONDS);
  for (let d = firstDay; d <= lastDay; d++) {
    const lo = Math.max(from, d * DAY_SECONDS + openStart);
    const hi = Math.min(to, d * DAY_SECONDS + openEnd);
    if (hi > lo) total += hi - lo;
  }
  return total;
}
const postsToday = (state, npc) => (npc.posts?.day === state.day ? npc.posts.count : 0);
/** Delivering pays for speed (claim to delivery) plus a share of what the goods are worth. */
export const ORDER_PAY = { speedMax: 8, speedWindow: DAY_SECONDS * 5 / 24, valueShare: 0.1, min: 2, max: 14 };
/** The poster loses points when its order expires without anyone taking it. */
export const ORDER_UNCLAIMED_PENALTY = -4;
export const BOARD_READ_INTERVAL = DAY_SECONDS * 0.12;

export const TRADE_PRESETS = {
  small: { relics: 2, herbs: 3, coal: 4 },
  medium: { wood: 5, reeds: 6, food: 4, water: 5 },
  bulk: { wood: 10, water: 10, food: 8, reeds: 8 },
};

const newNoticeBoard = () => ({ nextId: 1, orders: [], history: [] });
const ensureNoticeBoard = state => {
  if (!state.noticeBoard || typeof state.noticeBoard !== 'object') state.noticeBoard = newNoticeBoard();
  if (!Array.isArray(state.noticeBoard.orders)) state.noticeBoard.orders = [];
  if (!Array.isArray(state.noticeBoard.history)) state.noticeBoard.history = [];
  if (!Number.isInteger(state.noticeBoard.nextId) || state.noticeBoard.nextId < 1) state.noticeBoard.nextId = 1;
  return state.noticeBoard;
};

const bundleValue = map => Object.entries(map || {}).reduce((a, [k, q]) => a + (COIN_VALUE[k] || 0) * q, 0);
const formatBundle = map => Object.entries(map || {}).map(([k, q]) => `${q} ${STOCK_NAMES[k] || k}`).join(', ');
/** What an order pays: coins, goods, or both. */
const paymentText = order => [order.offerCoins > 0 ? `${order.offerCoins} xu` : '', formatBundle(order.offerItems)].filter(Boolean).join(' + ') || '0 xu';

/**
 * A buy order pays above the market: the poster's own market price (what it would pay at the stall now)
 * plus 10% for something it merely wants, up to 25% for something it badly needs (need 0..1).
 */
export const ORDER_MARKUP = { min: 0.10, max: 0.25 };
/** On a successful order the buyer and the seller each pay the bank this many coins. */
export const BANK_FEE = 1;
export const orderMarkup = need => ORDER_MARKUP.min + (ORDER_MARKUP.max - ORDER_MARKUP.min) * Math.max(0, Math.min(1, need || 0));
/**
 * A buy order is only for what the shop cannot sell right now: the centre is closed that day, or its store
 * holds fewer than the character needs (it ran out: drought, everyone short...). Otherwise buy at the stall.
 */
export const shopCannotSell = (state, k, qty) => !centerOpen(state) || (state.market?.stock?.[k] || 0) < qty;
export function commissionQuote(state, key, qty, poster, need = 0) {
  const markup = orderMarkup(need);
  const totalCoins = Math.max(BANK_FEE + 1, Math.ceil(buyPrice(state, key, poster) * (1 + markup) * qty));
  return {
    totalCoins,
    markup,
    unitPrice: Number((totalCoins / qty).toFixed(2)),
    tier: qty >= 6 ? 'bulk' : qty >= 3 ? 'medium' : 'small',
  };
}
/** The village fund (shown as Quỹ làng): order fees and the ranking tax go in, prizes and rescue bounties come out. */
const ensureBank = state => {
  if (!state.bank || typeof state.bank !== 'object') state.bank = { coins: FUND_START };
  if (!Number.isFinite(state.bank.coins)) state.bank.coins = 0;
  return state.bank;
};

function choosePresetQty(key, short, capRoom, wantBulk = false) {
  if (short <= 2) return Math.min(capRoom, short);
  const candidates = wantBulk
    ? [TRADE_PRESETS.bulk[key], TRADE_PRESETS.medium[key], TRADE_PRESETS.small[key]]
    : [TRADE_PRESETS.small[key], TRADE_PRESETS.medium[key], TRADE_PRESETS.bulk[key]];
  for (const q of candidates) {
    if (q && q <= capRoom && q >= Math.min(short, 2)) return q;
  }
  return Math.min(capRoom, Math.max(1, short));
}

/** Determines whether an NPC wants to post a commission or barter order right now. */
export function planPostOrder(state, npc) {
  if (!boardMorning(state) || postsToday(state, npc) >= MAX_POSTS_PER_DAY) return null;
  const board = state.noticeBoard;
  const ownOrders = (board?.orders || []).filter(o => o.posterId === npc.id);
  if (ownOrders.length >= MAX_ORDERS_PER_NPC) return null;
  const alreadyWanted = new Set(ownOrders.flatMap(o => Object.keys(o.want || {})));
  const s = npc.stock || {};
  const cap = capacityOf(npc);
  const needs = [];
  const droughtSoon = state.incident?.type === 'drought' || state.forecast?.type === 'drought';
  const stormSoon = state.incident?.type === 'storm' || state.forecast?.type === 'storm';

  // [what, how many, how badly 0..1]: out of something to live on is the worst (+25%), a nice-to-have the least (+10%).
  const lifeNeed = have => (have <= 0 ? 1 : 0.7);
  if ((s.water || 0) < (droughtSoon ? 5 : 3)) needs.push(['water', droughtSoon ? 5 : 3, lifeNeed(s.water || 0)]);
  if ((s.food || 0) < 3) needs.push(['food', 3, lifeNeed(s.food || 0)]);
  if (fuelUnits(s) < (stormSoon ? 4 : 3)) needs.push(['wood', 4, lifeNeed(fuelUnits(s))]);

  const next = nextHouse(npc);
  if (next) {
    const missing = Object.entries(next.cost)
      .map(([k, v]) => [k, v - (s[k] || 0)])
      .filter(([, q]) => q > 0)
      .sort((a, b) => a[1] - b[1]);
    const totalMissing = missing.reduce((a, [, q]) => a + q, 0);
    if (missing.length && totalMissing <= 6) {
      const [k, q] = missing[0];
      needs.push([k, q, totalMissing <= 2 ? 0.5 : 0.3]);
    }
  } else if (houseLevel(npc) >= 1) {
    if (!npc.hasHearth) {
      const needCoal = CRAFT_COSTS.hearth.coal - (s.coal || 0);
      if (needCoal > 0) needs.push(['coal', needCoal, needCoal <= 2 ? 0.4 : 0.2]);
    }
    if (!npc.hasGarden) {
      for (const [k, v] of Object.entries(CRAFT_COSTS.garden)) {
        if ((s[k] || 0) < v) needs.push([k, v - (s[k] || 0), 0.1]);
      }
    }
    if (!npc.hasBag) {
      for (const [k, v] of Object.entries(CRAFT_COSTS.bag)) {
        if ((s[k] || 0) < v) needs.push([k, v - (s[k] || 0), 0.1]);
      }
    }
    if (!npc.hasAmulet) {
      for (const [k, v] of Object.entries(CRAFT_COSTS.amulet)) {
        if ((s[k] || 0) < v) needs.push([k, v - (s[k] || 0), 0.18]);
      }
    }
    if (houseLevel(npc) >= 2 && !npc.hasVault) {
      for (const [k, v] of Object.entries(CRAFT_COSTS.vault)) {
        if ((s[k] || 0) < v) needs.push([k, v - (s[k] || 0), 0.15]);
      }
    }
  }

  const home = homeSpot(state, npc);
  for (const k of ['relics', 'herbs', 'coal', 'reeds', 'wood', 'food', 'water']) {
    if (needs.some(([nk]) => nk === k)) continue;
    const short = keepAmount(npc, k) - (s[k] || 0);
    if (short <= 0) continue;
    const kind = k === 'relics' ? 'relic' : k;
    const near = Math.min(...state.nodes.filter(n => n.kind === kind && n.amount >= 1).map(n => dist(home, n)));
    if (!centerOpen(state) || near > 32) {
      needs.push([k, short, 0]);
    }
  }

  for (const [wantKey, rawShort, need] of needs) {
    const urgent = need >= 0.7;
    if (alreadyWanted.has(wantKey)) continue;
    const capRoom = Math.max(0, cap - (s[wantKey] || 0));
    if (capRoom < 1) continue;
    const wantQty = choosePresetQty(wantKey, rawShort, capRoom, !centerOpen(state) || droughtSoon);
    if (wantQty < 1) continue;
    if (!shopCannotSell(state, wantKey, wantQty)) continue; // the shop has it: go buy it there

    // Paid above the market price, in coins and, when coins fall short, spare goods worth the rest.
    // The bank fee is always one coin, held with the payment. Not enough of both: wait until there is.
    const quote = commissionQuote(state, wantKey, wantQty, npc, need);
    const keepCoins = urgent ? 0 : Math.min(savingsGoal(state, npc), 10);
    const spendable = (npc.coins || 0) - BANK_FEE - keepCoins;
    if (spendable < 0) continue;
    const pay = paymentFor(state, npc, wantKey, quote.totalCoins, spendable);
    if (!pay) continue;
    return {
      kind: 'commission',
      want: { [wantKey]: wantQty },
      offerCoins: pay.coins,
      offerItems: pay.items,
      urgent,
      markup: quote.markup,
      tier: quote.tier,
      unitPrice: quote.unitPrice,
    };
  }
  return null;
}

/**
 * How a poster pays `price` coins' worth: coins first (up to `spendable`), then spare goods (above what it keeps for
 * itself, never the wanted kind) valued at what the market pays for them now, so the taker can always sell them for
 * at least the price. Overshoot from the last whole unit comes off the coins. Null when coins and goods fall short.
 */
function paymentFor(state, npc, wantKey, price, spendable) {
  let coins = Math.min(price, spendable), rest = price - coins;
  const items = {};
  if (rest > 0) {
    const spare = STOCK_KEYS.filter(k => k !== wantKey)
      .map(k => ({ k, n: Math.max(0, (npc.stock?.[k] || 0) - keepAmount(npc, k)), v: sellPrice(state, k) }))
      .filter(g => g.n > 0 && g.v > 0)
      .sort((a, b) => b.v - a.v);
    for (const g of spare) { // whole units that fit under what is still owed, dearest first
      const take = Math.min(g.n, Math.floor(rest / g.v));
      if (take > 0) { items[g.k] = take; g.n -= take; rest -= take * g.v; }
    }
    const last = spare.filter(g => g.n > 0).sort((a, b) => a.v - b.v)[0]; // one more unit of the cheapest left covers the rest
    if (rest > 1e-9 && last) { items[last.k] = (items[last.k] || 0) + 1; rest -= last.v; }
    if (rest > 1e-9) return null;
    coins = Math.max(0, coins - Math.floor(-rest));
  }
  return { coins, items };
}

function getKnownEligibleOrders(state, npc) {
  const orders = state.noticeBoard?.orders || [];
  const known = new Set(npc.knownCommissions || []);
  return orders.filter(o => o.claimedBy == null && o.posterId !== npc.id && known.has(o.id));
}

function scoreClaimCandidate(state, npc, order) {
  const entries = Object.entries(order.want || {});
  if (!entries.length) return -1;
  const cap = capacityOf(npc);
  for (const [k, q] of entries) {
    if (q > cap) return -1;
    const kind = k === 'relics' ? 'relic' : k;
    const hasNode = state.nodes.some(n => n.kind === kind && n.amount >= 1 && !(kind === 'water' && isPolluted(state, n.id)));
    if (!hasNode && (npc.stock?.[k] || 0) < q) return -1;
  }
  const wantVal = Math.max(1, bundleValue(order.want));
  const rewardVal = (order.offerCoins || 0) + bundleValue(order.offerItems);
  let score = (rewardVal / wantVal) * 10 + (order.urgent ? 4 : 0);
  if (skillsOn(state)) {
    for (const [k] of entries) {
      if (npc.skill === k || (npc.skill === 'relic' && k === 'relics')) score += 12;
    }
  }
  return score;
}

function completeOrder(state, board, order, worker) {
  const now = worldClock(state);
  const poster = findNpc(state, order.posterId);
  spend(worker.stock, order.want);
  if (poster && !poster.dead) {
    const pCap = capacityOf(poster);
    for (const [k, q] of Object.entries(order.want)) {
      poster.stock[k] = Math.min(pCap, (poster.stock[k] || 0) + q);
    }
    refreshTools(poster);
    poster.pendingReward += REWARDS.orderFulfilledPoster;
    poster.pendingReason = `Nhận ${formatBundle(order.want)} từ ủy thác của ${worker.name}`;
  }
  // The seller gets the price minus its bank fee; the buyer's fee was held with the payment.
  const bank = ensureBank(state);
  worker.coins = (worker.coins || 0) + (order.offerCoins || 0);
  const workerFee = Math.min(BANK_FEE, worker.coins);
  worker.coins -= workerFee;
  bank.coins += workerFee + (order.fee || 0);
  const wCap = capacityOf(worker);
  for (const [k, q] of Object.entries(order.offerItems || {})) {
    worker.stock[k] = Math.min(wCap, (worker.stock[k] || 0) + q);
  }
  refreshTools(worker);
  const idx = board.orders.indexOf(order);
  if (idx >= 0) board.orders.splice(idx, 1);
  worker.activeOrderId = null;
  const rewardStr = paymentText(order);
  const wantStr = formatBundle(order.want);
  board.history.unshift({
    id: order.id,
    day: state.day,
    time: gameClock(state.time),
    posterName: order.posterName,
    workerName: worker.name,
    kind: order.kind,
    want: { ...order.want },
    offerCoins: order.offerCoins || 0,
    offerItems: { ...(order.offerItems || {}) },
  });
  board.history.length = Math.min(board.history.length, 12);
  log(state, `📋 ${worker.name} giao ${wantStr} cho ${order.posterName}, nhận ${rewardStr}${workerFee || order.fee ? ` (mỗi bên nộp ngân hàng ${BANK_FEE} xu)` : ''}.`);
  worker.activity = `Hoàn thành ủy thác: +${rewardStr}`;
  const took = openBoardDuration(order.claimedAt || now, now);
  const speed = ORDER_PAY.speedMax * Math.max(0, 1 - took / ORDER_PAY.speedWindow);
  const rlReward = Math.round(Math.min(ORDER_PAY.max, Math.max(ORDER_PAY.min, speed + bundleValue(order.want) * ORDER_PAY.valueShare)) * 10) / 10;
  return { reward: rlReward, reason: `Hoàn thành đơn ủy thác #${order.id} (${wantStr})` };
}

// Exported for tests (test/notice-board.test.mjs).
export function performNoticeBoard(state, npc) {
  const board = ensureNoticeBoard(state);
  const now = worldClock(state);

  // 1. Turn in active claimed order if ready.
  if (npc.activeOrderId != null) {
    const claimed = board.orders.find(o => o.id === npc.activeOrderId && o.claimedBy === npc.id);
    if (!claimed) {
      npc.activeOrderId = null;
    } else if (canAfford(npc.stock, claimed.want) && boardMorning(state)) {
      return completeOrder(state, board, claimed, npc);
    }
  }

  // 2. Read the board (strict no-global-knowledge update of personal memory).
  const prevKnown = new Set(npc.knownCommissions || []);
  npc.knownCommissions = board.orders.map(o => o.id);
  npc.lastBoardRead = now;
  const discoveredNew = board.orders.some(o => o.claimedBy == null && o.posterId !== npc.id && !prevKnown.has(o.id));

  // 3. Claim an open order (or fulfill immediately on the spot if spare stock suffices).
  if (npc.activeOrderId == null) {
    const openOrders = board.orders.filter(o => o.claimedBy == null && o.posterId !== npc.id);
    const keepFloor = k => (k === 'water' || k === 'food' ? 3 : k === 'wood' ? 2 : 0);
    const instant = boardMorning(state) && openOrders.find(o => Object.entries(o.want).every(([k, q]) => (npc.stock?.[k] || 0) - q >= keepFloor(k)));
    if (instant) {
      instant.claimedBy = npc.id;
      instant.claimedName = npc.name;
      instant.claimedAt = now;
      npc.activeOrderId = instant.id;
      return completeOrder(state, board, instant, npc);
    }
    let best = null, bestScore = 0;
    for (const o of openOrders) {
      const score = scoreClaimCandidate(state, npc, o);
      if (score > bestScore) { bestScore = score; best = o; }
    }
    if (best) {
      best.claimedBy = npc.id;
      best.claimedName = npc.name;
      best.claimedAt = now;
      npc.activeOrderId = best.id;
      const wantStr = formatBundle(best.want);
      npc.activity = `Nhận đơn giao ${wantStr} cho ${best.posterName}`;
      log(state, `📋 ${npc.name} nhận đơn #${best.id}: tìm ${wantStr} cho ${best.posterName}.`);
      return { reward: REWARDS.boardAccept, reason: `Nhận đơn ủy thác #${best.id} (${wantStr})` };
    }
  }

  // 4. Post a new commission or barter order (with immediate escrow).
  const plan = planPostOrder(state, npc);
  if (plan) {
    const fee = BANK_FEE;
    npc.coins = (npc.coins || 0) - plan.offerCoins - fee;
    if (Object.keys(plan.offerItems).length) spend(npc.stock, plan.offerItems);
    const order = {
      id: board.nextId++,
      posterId: npc.id,
      posterName: npc.name,
      kind: plan.kind,
      want: plan.want,
      offerCoins: plan.offerCoins,
      offerItems: plan.offerItems,
      fee,
      markup: plan.markup || 0,
      urgent: plan.urgent,
      tier: plan.tier,
      unitPrice: plan.unitPrice,
      claimedBy: null,
      claimedName: null,
      claimedAt: 0,
      createdAt: now,
      expiresAt: now + ORDER_DURATION,
    };
    board.orders.push(order);
    npc.knownCommissions.push(order.id);
    npc.posts = { day: state.day, count: postsToday(state, npc) + 1 };
    const rewardStr = paymentText(order);
    const wantStr = formatBundle(order.want);
    npc.activity = `Dán đơn cần ${wantStr}`;
    log(state, `📋 ${npc.name} dán đơn #${order.id}: cần ${wantStr} (trả ${rewardStr}, cao hơn giá chợ ${Math.round(order.markup * 100)}%).`);
    return { reward: REWARDS.boardPost, reason: `Dán đơn ủy thác #${order.id} (${wantStr})` };
  }

  if (discoveredNew) {
    npc.activity = 'Đọc bảng ủy thác';
    return { reward: 0, reason: 'Đọc bảng ủy thác' }; // reading alone earns nothing
  }
  return { reward: REWARDS.boardWasted, reason: 'Tới bảng ủy thác nhưng chưa có đơn phù hợp' };
}

function refundOrderEscrow(poster, order) {
  if (!poster || poster.dead) return;
  poster.coins = (poster.coins || 0) + (order.offerCoins || 0) + (order.fee || 0);
  const cap = capacityOf(poster);
  for (const [k, q] of Object.entries(order.offerItems || {})) {
    poster.stock[k] = Math.min(cap, (poster.stock[k] || 0) + q);
  }
  refreshTools(poster);
}

function cancelOrdersOf(state, npc) {
  const board = state.noticeBoard;
  if (!board?.orders?.length) return;
  for (let i = board.orders.length - 1; i >= 0; i--) {
    const o = board.orders[i];
    if (o.posterId === npc.id) {
      if (o.claimedBy != null) {
        const claimer = findNpc(state, o.claimedBy);
        if (claimer && claimer.activeOrderId === o.id) claimer.activeOrderId = null;
      }
      board.orders.splice(i, 1);
    } else if (o.claimedBy === npc.id) {
      o.claimedBy = null;
      o.claimedName = null;
      o.claimedAt = 0;
    }
  }
  npc.activeOrderId = null;
}

export function stepNoticeBoard(state) {
  const board = ensureNoticeBoard(state);
  if (!board.orders.length) return;
  const now = worldClock(state);
  for (let i = board.orders.length - 1; i >= 0; i--) {
    const o = board.orders[i];
    const poster = findNpc(state, o.posterId);
    if (!poster || poster.dead) {
      if (o.claimedBy != null) {
        const claimer = findNpc(state, o.claimedBy);
        if (claimer && claimer.activeOrderId === o.id) claimer.activeOrderId = null;
      }
      board.orders.splice(i, 1);
      continue;
    }
    if (now >= o.expiresAt) {
      refundOrderEscrow(poster, o);
      if (o.claimedBy == null) { poster.pendingReward += ORDER_UNCLAIMED_PENALTY; poster.pendingReason = `Đơn ủy thác #${o.id} hết hạn mà không ai nhận`; }
      if (o.claimedBy != null) {
        const claimer = findNpc(state, o.claimedBy);
        if (claimer && claimer.activeOrderId === o.id) claimer.activeOrderId = null;
      }
      board.orders.splice(i, 1);
      log(state, `📋 Đơn #${o.id} của ${poster.name} hết hạn, hoàn lại cọc.`);
      continue;
    }
    if (o.claimedBy != null) {
      const claimer = findNpc(state, o.claimedBy);
      if (!claimer || claimer.dead || openBoardDuration(o.claimedAt || 0, now) > ORDER_ABANDON_AFTER) {
        if (claimer && claimer.activeOrderId === o.id) claimer.activeOrderId = null;
        o.claimedBy = null;
        o.claimedName = null;
        o.claimedAt = 0;
      }
    }
  }
}

// ---------- temperature ----------
const BIOME_TEMP = { lake_camp: 0, deep_forest: -2, rocky_gorge: -4, reed_marsh: -1, ancient_ruins: -3 };
const INCIDENT_TEMP = { storm: -6, fog: -3, drought: 3 };
/** Air temperature (°C) at the character's place and time. */
export function ambientTemp(state, biomeId = 'lake_camp') {
  const t = ECONOMY.tempMean + ECONOMY.tempSwing * Math.sin((2 * Math.PI * (state.time - 90)) / DAY_SECONDS);
  const winter = isDisasterActive(state, 'winter') ? DISASTER_DEFS.winter.coldDelta : 0;
  return t + (BIOME_TEMP[biomeId] || 0) + (INCIDENT_TEMP[state.incident?.type] || 0) + winter;
}

// ---------- lakes ----------
export const isPolluted = (state, nodeId) => (state.pollution?.[nodeId] || 0) > 0;

export const canUseNode = (state, npc, node) => !node?.onlySkill || !skillsOn(state) || npc?.skill === node.onlySkill;

/** Picks where to gather a kind of resource: a non-empty spot, nearest first with some randomness. */
function chooseNode(state, npc, kinds) {
  const masterWood = hasPerk(state, npc, 'wood');
  const usable = n => canUseNode(state, npc, n) && (n.kind === 'water' ? !isPolluted(state, n.id) : n.amount >= 1 || (n.kind === 'wood' && masterWood && isWildfireNode(state, n.id)));
  const spots = state.nodes.filter(n => kinds.includes(n.kind) && usable(n));
  const own = homeSource(state, npc);
  if (own && kinds.includes(own.kind) && own.amount >= 1) spots.push(own);
  const pool = spots.length ? spots : state.nodes.filter(n => kinds.includes(n.kind) && canUseNode(state, npc, n) && !(n.kind === 'wood' && isWildfireNode(state, n.id) && !masterWood));
  const list = pool.length ? pool : state.nodes.filter(n => kinds.includes(n.kind) && canUseNode(state, npc, n));
  let best = null, bestScore = Infinity;
  for (const n of list) {
    const score = dist(npc, n) + Math.random() * 18;
    if (score < bestScore) { bestScore = score; best = n; }
  }
  return best;
}

/** Lives: exhaustion costs one, a dead character is gone for good. */
export const MAX_LIVES = 3;
const LIFE_REGEN_DAYS = 3; // one life comes back after this many days without exhausting
/** A rescuer is paid this share of the rescued character's coins; its goods are left alone. */
export const RESCUE_SHARE = 0.2;
const RESCUE_COOLDOWN = DAY_SECONDS * 0.25; // the same character can't be rescued (and looted) again before this
const worldClock = state => state.day * DAY_SECONDS + state.time;
export const isAlive = npc => Boolean(npc) && !npc.dead;


export function gameClock(seconds) {
  const minutes = (6 * 60 + Math.floor(seconds)) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
export function daylightAt(seconds) {
  return Math.max(0, Math.sin((seconds / DAY_SECONDS) * Math.PI * 2));
}

function createAgentMemory(name) {
  return { name, brain: createBrain(N_FEATURES, ACTION_KEYS.length), updates: 0, totalReward: 0, recentRewards: [], epsilon: EPSILON_START, lessons: [] };
}

// ---------- what the network sees: N_FEATURES numbers, mostly in 0..1 ----------
const EPSILON_START = 0.38, EPSILON_MIN = 0.05, EPSILON_DECAY = 0.988;
// Retired inputs stay at zero for existing DQN weights.
const INCIDENT_ONEHOT = ['none', 'storm', 'fog', 'drought', null];
const BIOME_IDS = BIOMES.map(b => b.id);
const FEATURE_KINDS = ['water', 'food', 'wood', 'coal', 'reeds', 'herbs', 'relic'];
const PRIORITY_IDS = ['balanced', 'water', 'food', 'shelter', 'coal'];
const STOCK_ORDER = ['water', 'food', 'wood', 'coal', 'reeds', 'herbs', 'relics'];
export const N_FEATURES = 4 + 1 + 3 + INCIDENT_ONEHOT.length + 1 + STOCK_ORDER.length + 4 + 1 + BIOME_IDS.length + 3 +
  FEATURE_KINDS.length + WATER_NODE_IDS.length + 4 + 3 + 1 + FORECAST_TYPES.length + 1 + 3 + PRIORITY_IDS.length + 5 + 13;

/** The character's situation as numbers (the DQN input). */
export function featuresOf(state, npc) {
  const f = [];
  const onehot = (list, v) => { for (const x of list) f.push(x === v ? 1 : 0); };
  const cap = v => Math.min(1.5, v);
  f.push(npc.energy / 100, npc.hunger / 100, npc.thirst / 100, npc.warmth / 100);
  f.push((npc.lives ?? MAX_LIVES) / MAX_LIVES);
  const phase = (state.time / DAY_SECONDS) * Math.PI * 2;
  f.push(Math.sin(phase), Math.cos(phase), daylightAt(state.time) < 0.18 ? 1 : 0);
  const inc = state.incident?.type || 'none';
  onehot(INCIDENT_ONEHOT, inc);
  const incDef = INCIDENT_DEFS[inc];
  f.push(inc !== 'none' && incDef?.duration ? Math.max(0, state.incident.remaining) / incDef.duration : 0);
  const capacity = capacityOf(npc);
  for (const k of STOCK_ORDER) f.push(cap((npc.stock?.[k] ?? 0) / capacity));
  f.push(cap(fuelUnits(npc.stock || {}) / 20), houseLevel(npc) / 4, npc.hasGarden ? 1 : 0, npc.hasHearth ? 1 : 0);
  f.push(Math.min(1, Math.hypot(npc.x, npc.z) / 90));
  onehot(BIOME_IDS, npc.currentBiome || getBiomeAt(npc.x, npc.z, state).id);
  f.push(npc.carry ? 1 : 0);
  f.push(state.npcs.some(o => canBeRescued(state, npc, o, 35)) ? 1 : 0);
  f.push(0);
  // How much of each kind is left out there (water: share of clean lakes).
  for (const kind of FEATURE_KINDS) {
    const spots = state.nodes.filter(n => n.kind === kind && canUseNode(state, npc, n));
    if (kind === 'water') { f.push(spots.filter(n => !isPolluted(state, n.id) && n.amount >= 1).length / Math.max(1, spots.length)); continue; }
    const max = spots.reduce((a, n) => a + nodeMax(state, n), 0);
    f.push(max ? Math.min(1, spots.reduce((a, n) => a + n.amount, 0) / max) : 0);
  }
  for (const id of WATER_NODE_IDS) f.push(isPolluted(state, id) ? 1 : 0);
  f.push((ambientTemp(state, npc.currentBiome) - ECONOMY.tempMean) / ECONOMY.tempSwing);
  f.push(capacity / (ECONOMY.baseCapacity + 4 * ECONOMY.capacityPerLevel));
  f.push(centerSeatsFree(state) / CENTER_SEATS.length);
  f.push(npc.plotId != null ? 1 : 0);
  // Coins and where the character stands on the coin ranking (0 = richest, 1 = poorest).
  const board = leaderboard(state);
  const pos = board.findIndex(r => r.id === npc.id);
  f.push(Math.min(1.5, (npc.coins || 0) / 100), board.length > 1 && pos >= 0 ? pos / (board.length - 1) : 0);
  f.push(Math.min(1.5, (npc.tripDist || 0) / 100));
  f.push((npc.toolBonus || 1) - 1);
  // Signs of what is coming, and how soon (0 = just noticed, 1 = about to start).
  onehot(FORECAST_TYPES, state.forecast?.type);
  f.push(state.forecast ? 1 - Math.min(1, forecastIn(state) / FORECAST_LEAD) : 0);
  // Wolves: how close the nearest one is, whether they are out, whether this character carries a torch.
  const wolf = nearestWolf(state, npc);
  f.push(wolf ? Math.max(0, 1 - wolf.d / 30) : 0, wolvesOut(state) ? 1 : 0, npc.torch > 0 ? 1 : 0);
  onehot(PRIORITY_IDS, state.priority);
  // P2P Notice Board features (5): strictly based on personal memory (knownCommissions / lastBoardRead).
  const knownEligible = getKnownEligibleOrders(state, npc).length;
  const activeOrder = npc.activeOrderId != null ? state.noticeBoard?.orders?.find(o => o.id === npc.activeOrderId && o.claimedBy === npc.id) : null;
  const claimedReady = activeOrder && canAfford(npc.stock, activeOrder.want) ? 1 : 0;
  const boardStaleness = Math.min(1, Math.max(0, (worldClock(state) - (npc.lastBoardRead ?? -DAY_SECONDS)) / (DAY_SECONDS * 0.25)));
  const postPlan = planPostOrder(state, npc);
  const postReadiness = postPlan ? (postPlan.urgent ? 1 : 0.6) : 0;
  f.push(Math.min(1, knownEligible / 3), activeOrder ? 1 : 0, claimedReady, boardStaleness, postReadiness);
  // Step 3 disasters, sickness/clinic, trade rank & field rations (13 features).
  const dSig = type => {
    if (isDisasterActive(state, type)) return 1;
    const fc = state.disasters?.forecast?.[type];
    const lead = (DISASTER_DEFS[type]?.warnDays || 0.5) * DAY_SECONDS;
    return fc ? 0.5 * (1 - Math.min(1, Math.max(0, fc.in) / Math.max(1, lead))) : 0;
  };
  const floodRisk = isDisasterActive(state, 'flood') && (inFloodZone(npc.x, npc.z,state) || isFloodPlot(npc.plotId,state) || isFloodPlot(npc.plot2Id,state)) ? 1 : 0;
  const sickUrgency = npc.sick ? Math.max(0, Math.min(1, 1 - npc.sick.remaining / PLAGUE_RULES.fatalAfter)) : 0;
  const clinicWait = canRunClinic(state, npc) && Boolean(findClinicWorkForDoctor(state, npc)) ? 1 : 0;
  const needClinic = npc.sick && !npc.sick.selfCureLeft && Boolean(activeClinicRequestForPatient(state, npc.id)) ? 1 : 0;
  const rCap = tripRationsCap(npc);
  const wLeft = Math.max(0, Math.min(rCap - (npc.tripWaterUsed || 0), npc.stock?.water || 0)) / rCap;
  const fLeft = Math.max(0, Math.min(rCap - (npc.tripFoodUsed || 0), (npc.stock?.food || 0) + (hasPerk(state, npc, 'reeds') ? (npc.stock?.reeds || 0) : 0))) / rCap;
  f.push(
    dSig('winter'), dSig('blight'), dSig('wildfire'), isDisasterActive(state, 'flood') ? 1 : 0, dSig('plague'), floodRisk,
    sickUrgency, clinicWait, needClinic,
    masteryRank(npc) / GRANDMASTER_RANK, npc.hasBag ? 1 : 0, wLeft, fLeft,
  );
  return f;
}

const validMask = valid => ACTION_KEYS.map(a => (valid.includes(a) ? 1 : 0));

function encodeState(state, npc) {
  const vital = npc.energy < 28 || npc.hunger < 30 || npc.thirst < 30 || npc.warmth < 28 ? 'crit' : npc.energy < 58 || npc.hunger < 55 || npc.thirst < 55 || npc.warmth < 55 ? 'low' : 'ok';
  const incType = state.incident?.type && state.incident.type !== 'none' ? state.incident.type : daylightAt(state.time) < 0.18 ? 'night' : 'day';
  // Each character only looks at its OWN stock.
  const s = npc.stock;
  let stockNeed = 'balanced';
  if (s.water < 3) stockNeed = 'water';
  else if (s.food < 3) stockNeed = 'food';
  else if (fuelUnits(s) < 5) stockNeed = 'wood';
  else if (nextHouse(npc) && canAfford(s, nextHouse(npc).cost)) stockNeed = 'shelter';
  else if (s.coal < 2) stockNeed = 'coal';
  const loc = Math.hypot(npc.x, npc.z) < 15 ? 'camp' : 'outer';
  const ally = state.npcs.some(o => o !== npc && !o.dead && o.energy < 30) ? 'ally' : 'solo';
  return `${vital}|${incType}|${stockNeed}|${loc}|${ally}`;
}

export function describeState(stateKey) {
  if (!stateKey) return 'Chưa quan sát';
  const [vital, timeInc, stockNeed, loc, ally] = stateKey.split('|');
  const parts = [VITAL_LABELS[vital] || vital, TIME_LABELS[timeInc] || timeInc, STOCK_LABELS[stockNeed] || stockNeed, loc === 'camp' ? 'Gần trại' : 'Ngoài vùng xa'];
  if (ally === 'ally') parts.push('Đồng đội yếu');
  return parts.join(' · ');
}

function getValidActions(state, npc) {
  if (npc.carry) return (npc.energy < 20 || npc.warmth < 20) ? ['eat_drink_rest', 'deliver'] : ['deliver'];
  const actions = ['eat_drink_rest'];
  const s = npc.stock;
  // A full store is not worth another trip: those gather actions are off until it drops.
  const capacity = capacityOf(npc);
  const room = key => (s[key] ?? 0) < capacity;
  const own = homeSource(state, npc);
  const masterWood = hasPerk(state, npc, 'wood');
  const any = kind => (own?.kind === kind && own.amount >= 1) || state.nodes.some(n => n.kind === kind && canUseNode(state, npc, n) && (kind === 'water' ? !isPolluted(state, n.id) : n.amount >= 1 || (kind === 'wood' && masterWood && isWildfireNode(state, n.id))));
  if (any('water') && room('water')) actions.push('gather_water');
  if (any('food') && room('food')) actions.push('gather_food');
  if (any('wood') && room('wood')) actions.push('gather_wood');
  if (any('coal') && room('coal')) actions.push('gather_coal');
  if (any('reeds') && (room('reeds') || room('food'))) actions.push('gather_marsh');
  if (any('herbs') && room('herbs')) actions.push('gather_herbs');
  if (any('relic') && room('relics')) actions.push('gather_relic');
  if (buildPlan(state, npc)) actions.push('build_or_garden');
  if (state.market && tradePlan(state, npc).worthIt) actions.push('trade');
  const activeOrder = npc.activeOrderId != null ? state.noticeBoard?.orders?.find(o => o.id === npc.activeOrderId && o.claimedBy === npc.id) : null;
  const claimedReady = Boolean(activeOrder && canAfford(npc.stock, activeOrder.want));
  const boardDue = worldClock(state) - (npc.lastBoardRead ?? -DAY_SECONDS) >= BOARD_READ_INTERVAL;
  const knownOpen = !activeOrder && getKnownEligibleOrders(state, npc).length > 0;
  // Morning (7-12h): post, deliver, claim, read. Other hours: only to claim an order (or read when due, with nothing in hand).
  const morning = boardMorning(state);
  if ((morning && (claimedReady || planPostOrder(state, npc))) || boardDue && !activeOrder || knownOpen) actions.push('notice_board');
  if (state.npcs.some(o => canBeRescued(state, npc, o, 35)) || (canRunClinic(state, npc) && findClinicWorkForDoctor(state, npc))) actions.push('assist_ally');
  return actions;
}

function selectAction(agent, x, validActions) {
  agent.epsilon = Math.max(EPSILON_MIN, EPSILON_START * Math.pow(EPSILON_DECAY, agent.updates), agent.explore || 0);
  if (agent.explore) agent.explore = agent.explore > 0.06 ? agent.explore * MASTERY.rebirthExploreDecay : 0;
  const q = predictQ(agent.brain, x);
  const scored = validActions.map(action => ({ action, label: ACTION_LABELS[action] || action, q: q[ACTION_KEYS.indexOf(action)] }));
  scored.sort((a, b) => b.q - a.q);
  let chosen = scored[0]?.action ?? 'eat_drink_rest';
  // A brand-new network only has noise for Q-values: pick at random until it has learned something.
  if (validActions.length > 1 && (Math.random() < agent.epsilon || untrained(agent.brain))) {
    chosen = validActions[Math.floor(Math.random() * validActions.length)];
  } else {
    const topQ = scored[0]?.q ?? 0;
    const ties = scored.filter(item => Math.abs(item.q - topQ) < 0.05);
    if (ties.length > 1) chosen = ties[Math.floor(Math.random() * ties.length)].action;
  }
  return { action: chosen, topChoices: scored.slice(0, 3) };
}

function recordLesson(agent, day, stateKey, action, reward, reason = '') {
  const actLabel = ACTION_LABELS[action] || action;
  const [, timeInc] = (stateKey || '').split('|');
  const ctx = TIME_LABELS[timeInc] || 'Trại';
  const sign = reward >= 0 ? `+${Math.round(reward)}` : `${Math.round(reward)}`;
  const text = reason ? `Ngày ${day}: ${reason} (${sign})` : reward >= 0 ? `Ngày ${day}: ${actLabel} khi ${ctx.toLowerCase()} hiệu quả (${sign})` : `Ngày ${day}: Tránh ${actLabel.toLowerCase()} khi ${ctx.toLowerCase()} (${sign})`;
  agent.lessons = [text, ...agent.lessons.filter(x => x !== text)].slice(0, 5);
}

function learnTransition(agent, prevX, prevKey, action, reward, nextX, nextValid, done, day, reason = '') {
  const a = ACTION_KEYS.indexOf(action);
  if (!prevX || a < 0 || !Number.isFinite(reward)) return;
  remember(agent.brain, prevX, a, reward, nextX, validMask(nextValid || []), done);
  agent.updates++;
  agent.totalReward = Number((agent.totalReward + reward).toFixed(2));
  agent.recentRewards.push(reward);
  if (agent.recentRewards.length > 25) agent.recentRewards.shift();
  if (Math.abs(reward) >= 8 || reason) recordLesson(agent, day, prevKey, action, reward, reason);
}

export function rollingAverageReward(agent) {
  if (!agent?.recentRewards?.length) return 0;
  return agent.recentRewards.reduce((a, b) => a + b, 0) / agent.recentRewards.length;
}

// The village: the first 4 came with the camp; the other 5 each know one more trade.
const SPAWN = [[6.65, -11.8], [6.7, 12.8], [-14.7, 10.9], [-15.25, -7.6], [0.5, -9], [-7, -12], [-18.5, 1.5], [-5, 7.5], [8.2, 5.2]];
export const VILLAGER_NAMES = ['An Kha', 'Phúc', 'Lành', 'Mộc', 'Hòa', 'Sen', 'Thảo', 'Khang', 'Bình'];
const NAMES = VILLAGER_NAMES;
const SKILLS = ['support', 'water', 'food', 'wood', 'wood', 'reeds', 'herbs', 'relic', 'food'];
/**
 * Trades. A character earns a small extra reward for bringing home the item of its trade
 * (support: for rescuing an exhausted ally instead), so over time each one leans towards it.
 */
export const SKILL_INFO = {
  water: { name: 'Gánh nước', icon: '💧', item: 'nước', hint: 'Thưởng thêm khi mang nước về kho.' },
  food: { name: 'Hái lượm', icon: '🍎', item: 'thức ăn', hint: 'Thưởng thêm khi mang thức ăn về kho.' },
  wood: { name: 'Tiều phu', icon: '🪵', item: 'gỗ', hint: 'Thưởng thêm khi mang gỗ về kho.' },
  reeds: { name: 'Ngư dân', icon: '🎣', item: 'cá & lau', hint: 'Thưởng thêm khi mang cá & lau về kho.' },
  herbs: { name: 'Thầy thuốc', icon: '🌿', item: 'thảo dược', hint: 'Thưởng thêm khi mang thảo dược về kho.' },
  relic: { name: 'Thợ tìm cổ vật', icon: '🏺', item: 'cổ vật', hint: 'Thưởng thêm khi mang cổ vật về kho.' },
  support: { name: 'Cứu hộ', icon: '🤝', item: null, hint: 'Thưởng thêm khi cứu đồng đội kiệt sức.' },
};
export const SKILL_KEYS = Object.keys(SKILL_INFO);
const SKILL_ITEM_BONUS = 6;
/** Trades can be switched off by the admin (state.skillsOn = false) to compare with and without them. */
export const skillsOn = state => state.skillsOn !== false;

// ---------- trade mastery ----------
/**
 * Bringing home your own trade's goods earns mastery points by their value (a rescue, for rescuers). Five ranks: each one
 * gathers the trade 10% faster and gives a chance of one extra item. From Thợ cả each trade has a perk of its own
 * (PERKS); Bậc thầy also sells its trade's goods for the better of the base price and today's price + 20%.
 * Death and rebirth start the count again (masteryTotal keeps a life's whole count for the reports).
 */
export const MASTERY = {
  points: { water: 3, food: 6, wood: 3, reeds: 8, coal: 8, herbs: 13, relic: 30 },
  rescuePoints: 30,
  ranks: [
    { name: 'Tập sự', icon: '🔰', at: 0, extra: 0 },
    { name: 'Thạo việc', icon: '🥉', at: 30, extra: 0.05 },
    { name: 'Lành nghề', icon: '🥈', at: 120, extra: 0.15 },
    { name: 'Thợ cả', icon: '🥇', at: 400, extra: 0.35 },
    { name: 'Bậc thầy', icon: '👑', at: 1000, extra: 0.7 },
  ],
  speedPerRank: 0.1,
  masterSellBonus: 1.2,
  rebirthExplore: 0.12, // brief exploration right after a rebirth, so the kept brain relearns what the lower rank pays
  rebirthExploreDecay: 0.97,
};
export const MASTER_RANK = 3, GRANDMASTER_RANK = 4;
export function masteryRank(npc) {
  const p = npc?.mastery || 0;
  let r = 0;
  MASTERY.ranks.forEach((x, i) => { if (p >= x.at) r = i; });
  return r;
}
export const masteryInfo = npc => MASTERY.ranks[masteryRank(npc)];
/** Thợ cả or better in this trade (any trade when skill is left out), with trades switched on. */
export const hasPerk = (state, npc, skill) => skillsOn(state) && Boolean(npc) && (!skill || npc.skill === skill) && masteryRank(npc) >= MASTER_RANK;
export const PERKS = {
  water: 'Giếng nhà: 30 nước, hồi 10 mỗi ngày',
  food: 'Vườn cây nhà: 20 thức ăn, hồi 6 mỗi ngày',
  wood: 'Chế tạo: đốt 2 gỗ thành 1 than',
  reeds: 'Ăn được cá khi hết thức ăn; cá hỏng chậm một nửa',
  herbs: 'Trạm xá: chữa bệnh (2 thảo dược + 7 xu, hoặc trả toàn bộ bằng xu)',
  relic: 'Tìm cổ vật nhanh gấp đôi',
  support: 'Chạy đi cứu mệt một nửa; cứu thưởng 6 xu (quỹ cạn vẫn đảm bảo lương)',
};
const ownTrade = (state, npc, kind) => skillsOn(state) && npc.skill === kind;
function addMastery(state, npc, points) {
  if (!skillsOn(state) || !(points > 0)) return;
  const before = masteryRank(npc);
  npc.mastery = (npc.mastery || 0) + points;
  npc.masteryTotal = (npc.masteryTotal || 0) + points;
  const after = masteryRank(npc);
  if (after > before) {
    const r = MASTERY.ranks[after];
    log(state, `${r.icon} ${npc.name} lên bậc ${r.name} nghề ${SKILL_INFO[npc.skill]?.name || npc.skill}${after === MASTER_RANK ? ` · mở đặc quyền: ${PERKS[npc.skill]}` : ''}.`);
  }
}
/** Seconds to gather one load: faster in your own trade, twice as fast for relic hunters from Thợ cả. */
function gatherTime(state, npc, kind) {
  let t = gatherSeconds(kind);
  if (ownTrade(state, npc, kind)) t /= 1 + MASTERY.speedPerRank * masteryRank(npc);
  if (kind === 'relic' && hasPerk(state, npc, 'relic')) t /= 2;
  return t;
}
/** Water carriers get a well and gatherers an orchard by their house (only the owner takes from it). */
const HOME_SOURCES = {
  water: { kind: 'water', name: 'Giếng nhà', max: 30, perDay: 10 },
  food: { kind: 'food', name: 'Vườn cây nhà', max: 20, perDay: 6 },
};
export function homeSource(state, npc) {
  const def = HOME_SOURCES[npc?.skill];
  const plot = def && hasPerk(state, npc) ? plotOf(state, npc) : null;
  if (!plot) return null;
  const amenity = state.mapId === 'valley' ? null : plotAmenity(plot, npc);
  const door = housePos(plot);
  const access = amenity ? pointOnPlot(plot, amenity.x - 0.8, amenity.z + 1.3)
    : { x: (door.x + plot.x) / 2, z: (door.z + plot.z) / 2 };
  const src = npc.homeSource ||= { amount: def.max };
  return Object.assign(src, { id: `home:${npc.id}`, kind: def.kind, name: `${def.name} của ${npc.name}`, ...access, maximum: def.max, perDay: def.perDay, private: true });
}
/** Trade crafting (from Thợ cả): the agent does it by itself while resting, a player can also order it. */
export const RECIPES = { coal: { name: 'Đốt than', skill: 'wood', from: { wood: 2 }, to: { coal: 1 } } };
export function canCraft(state, npc, key) {
  const r = RECIPES[key];
  return Boolean(r && npc && !npc.dead && hasPerk(state, npc, r.skill) && canAfford(npc.stock, r.from)
    && Object.keys(r.to).every(k => (npc.stock[k] || 0) < capacityOf(npc)));
}
export function craft(state, npc, key) {
  if (!canCraft(state, npc, key)) return false;
  const r = RECIPES[key];
  spend(npc.stock, r.from);
  for (const [k, v] of Object.entries(r.to)) npc.stock[k] = Math.min(capacityOf(npc), (npc.stock[k] || 0) + v);
  npc.crafted = (npc.crafted || 0) + 1;
  return true;
}
/** Fishers from Thợ cả eat fish when the food runs out (a smaller meal). */
const FISH_MEAL = 24;
/**
 * The village pays whoever saves someone: 2 coins (rescuers 4), twice a day (rescuers three times); past that only
 * saving someone with no coins at all still pays, 1 (rescuers 2). RL reward: the same 0.6 per coin as gathering.
 */
// Paid out of the village fund (state.bank); rescuers keep a guaranteed floor even when the fund runs dry.
export const RESCUE_BOUNTY = {
  coins: 2, supportCoins: 4, supportMasterCoins: 6,
  perDay: 2, supportPerDay: 3,
  poorCoins: 1, supportPoorCoins: 2,
  supportFloor: 3, supportPoorFloor: 2,
  grandmasterDailyPay: 5, grandmasterDailyFloor: 3, grandmasterBuyDiscount: 0.9,
};
export function rescueBounty(state, npc, poor) {
  const support = skillsOn(state) && npc.skill === 'support';
  if (npc.bountyDay !== state.day) { npc.bountyDay = state.day; npc.bountyCount = 0; }
  const B = RESCUE_BOUNTY;
  let want = 0, floor = 0;
  if (npc.bountyCount < (support ? B.supportPerDay : B.perDay)) {
    want = support ? (hasPerk(state, npc, 'support') ? B.supportMasterCoins : B.supportCoins) : B.coins;
    floor = support ? B.supportFloor : 0;
    npc.bountyCount++;
  } else if (poor) {
    want = support ? B.supportPoorCoins : B.poorCoins;
    floor = support ? B.supportPoorFloor : 0;
  }
  const fund = ensureBank(state);
  const fromFund = Math.max(0, Math.min(want, Math.floor(fund.coins)));
  fund.coins -= fromFund;
  const coins = Math.max(fromFund, floor);
  npc.coins = (npc.coins || 0) + coins;
  state.bountyPaid = (state.bountyPaid || 0) + coins;
  return coins;
}
export function setSkillsOn(state, on) {
  state.skillsOn = Boolean(on);
  log(state, on ? 'Nghề nghiệp được bật lại: mang đúng món của nghề được thưởng thêm.' : 'Nghề nghiệp tạm tắt: không ai được thưởng thêm theo nghề.');
}
const SKILL_RESCUE_BONUS = 6;
/** Saves from before the 5 new villagers had this many. */
const OLD_VILLAGER_COUNT = 4;
const PRIORITIES = {
  balanced: { water: 1, food: 1, wood: 1, coal: 1 },
  water: { water: 1.8, food: 1, wood: 1, coal: 1 },
  food: { water: 1, food: 1.8, wood: 1, coal: 1 },
  shelter: { water: 1, food: 1, wood: 1.8, coal: 1.2 },
  coal: { water: 1, food: 1, wood: 1.1, coal: 1.9 },
};
const clamp = v => Math.max(0, Math.min(100, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Number of character looks baked into the 3D model (An Kha, Phúc, Lành, Mộc). */
export const LOOK_COUNT = 4;
/** Ids below this belong to the village NPCs; player agents get ids from here up. */
export const FIRST_PLAYER_NPC_ID = 100;

function makeNpc({ id, name, skill, look, x, z, ownerId = null }) {
  return {
    id, name, skill, look, ownerId, spawnX: x, spawnZ: z, x, z,
    heading: Math.atan2(2.0 - z, -1 - x), moveSpeed: 0,
    hunger: 88, thirst: 88, energy: 92, warmth: 92, carry: null, carryAmount: 0,
    task: null, action: null, path: [], targetKey: '', phase: 'idle', work: 0, recover: 0, actionElapsed: 0, repathCooldown: 0,
    activity: 'Ở trại', currentBiome: 'lake_camp', rl: createAgentMemory(name),
    pendingReward: 0, pendingReason: '', lastStateKey: null, lastAction: null, topChoices: [],
    // Personal belongings: every character lives from its own stock and builds its own camp.
    stock: newStock(), shelter: 0, hasGarden: false, hasHearth: false, hasBag: false, hasAmulet: false, hasVault: false, toolBonus: 1,
    tripWaterUsed: 0, tripFoodUsed: 0, tripHerbsUsed: 0, sick: null,
    // House: a plot claimed at the first build, level = shelter / 25. Seat: one of the 7 places by the centre fire.
    plotId: null, plot2Id: null, plotPaid: 0, plot2Paid: 0, plotTarget: null, gatherCounts: {}, seat: null, rest: null,
    // P2P Notice Board personal knowledge & claimed order (no global knowledge).
    knownCommissions: [], lastBoardRead: -DAY_SECONDS, activeOrderId: null,
    // Lives: each exhaustion costs one; at 0 the character dies for good.
    lives: MAX_LIVES, lifeRegenDays: 0, dead: false, deadFor: 0, rescuedUntil: 0,
    coins: START_COINS, coinFrac: 0, tripDist: 0, newUntil: 0, house2Level: 0, rebirths: 0, bestRebirths: 0, rebirthWorth: 0,
    mastery: 0, masteryTotal: 0, homeSource: null,
  };
}

export const STOCK_KEYS = ['water', 'food', 'wood', 'coal', 'reeds', 'herbs', 'relics'];
export const STOCK_NAMES = { water: 'nước', food: 'thức ăn', wood: 'gỗ', coal: 'than', reeds: 'lau', herbs: 'thảo dược', relics: 'cổ vật' };
function newStock() {
  return { water: 4, food: 4, wood: 2, coal: 0, reeds: 0, herbs: 0, relics: 0 };
}

export function findNpc(state, id) {
  return state.npcs.find(n => n.id === id) || null;
}

/** Picks a walkable spot around the camp for a new player agent. */
function playerSpawn(state, id) {
  for (let k = 0; k < 24; k++) {
    const a = id * 2.39996 + k * 0.7;
    const r = 6 + (k % 4) * 1.5;
    const x = Math.cos(a) * r, z = 4 + Math.sin(a) * r;
    if (canWalk(x, z, state)) return { x, z };
  }
  return { x: 0.8, z: 5.8 };
}

export const PLAYER_MODEL_SHARE = 0.15;
/** Minimum RL updates before a player's agent counts as "played" and can save a 15% skill snapshot. */
export const PLAYER_MODEL_MIN_UPDATES = 10;

export function exportSkillSnapshot(npc, ratio = PLAYER_MODEL_SHARE) {
  if (!npc?.rl?.brain || (npc.rl.updates || 0) < PLAYER_MODEL_MIN_UPDATES) return null;
  const weights = extractTopWeights(npc.rl.brain, ratio);
  if (!weights) return null;
  return {
    skill: npc.skill,
    updates: npc.rl.updates || 0,
    rebirths: Math.max(npc.bestRebirths || 0, npc.rebirths || 0),
    masteryTotal: Math.round(npc.masteryTotal || 0),
    avgReward: Number(rollingAverageReward(npc.rl).toFixed(2)),
    savedAt: new Date().toISOString(),
    weights,
  };
}

export function applySkillSnapshot(npc, snapshot) {
  if (!npc?.rl?.brain || !snapshot?.weights) return false;
  if (snapshot.skill && snapshot.skill !== npc.skill) return false;
  const ok = applyInheritedWeights(npc.rl.brain, snapshot.weights);
  if (ok) {
    npc.rl.explore = 0.22;
    npc.inheritedFrom = { skill: npc.skill, ratio: snapshot.weights.ratio || PLAYER_MODEL_SHARE, savedAt: snapshot.savedAt || null };
  }
  return ok;
}

/**
 * Adds the agent that belongs to a player account (or returns the existing one).
 * Each account owns exactly one agent; it stays in the world while the player is offline.
 */
export function addPlayerAgent(state, ownerId, name, skill, { snapshot = null } = {}) {
  const existing = state.npcs.find(n => n.ownerId === ownerId);
  if (existing) return existing;
  const id = Math.max(FIRST_PLAYER_NPC_ID, state.nextNpcId || FIRST_PLAYER_NPC_ID);
  state.nextNpcId = id + 1;
  const look = id % LOOK_COUNT;
  const spot = playerSpawn(state, id);
  const npc = makeNpc({ id, name, skill: validSkill(skill) || SKILLS[look], look, x: spot.x, z: spot.z, ownerId });
  const inherited = snapshot ? applySkillSnapshot(npc, snapshot) : false;
  state.npcs.push(npc);
  welcomeNewcomer(state, npc);
  log(state, `${name} gia nhập trại${SKILL_INFO[npc.skill] ? ` với nghề ${SKILL_INFO[npc.skill].name}` : ''}${inherited ? ' (kế thừa 15% trọng số cũ)' : ''}.`);
  return npc;
}

/**
 * Someone arriving in a world that has been running: one day of newcomer help, and enough coins
 * for the cheapest free plot (the others have had days to save up).
 */
function welcomeNewcomer(state, npc) {
  if (state.day <= 1) return; // on the first day everyone starts together
  npc.newUntil = worldClock(state) + NEWCOMER.seconds;
  const plot = cheapestFreePlot(state);
  npc.coins = Math.max(npc.coins || 0, START_COINS, Number.isFinite(plot) ? plot : 0);
}

const validSkill = skill => (typeof skill === 'string' && Object.hasOwn(SKILL_INFO, skill) ? skill : null);

/** Counts total NPCs (alive or waiting to respawn) per trade key. */
export function skillCounts(state) {
  const counts = Object.fromEntries(SKILL_KEYS.map(k => [k, 0]));
  for (const n of state?.npcs || []) if (n?.skill && Object.hasOwn(counts, n.skill)) counts[n.skill]++;
  return counts;
}
/** When a village bot respawns out of an overcrowded trade (>= crowdedAt), it fills the scarcest trade (<= scarceAt). */
export const BOT_REBALANCE = { crowdedAt: 3, scarceAt: 1 };
export function rebalancedBotSkill(state, oldSkill) {
  if (!validSkill(oldSkill)) return oldSkill;
  const counts = skillCounts(state);
  if ((counts[oldSkill] || 0) < BOT_REBALANCE.crowdedAt) return oldSkill;
  let bestSkill = null, bestCount = Infinity;
  for (const k of SKILL_KEYS) {
    const c = counts[k] || 0;
    if (c <= BOT_REBALANCE.scarceAt && c < bestCount) { bestCount = c; bestSkill = k; }
  }
  return bestSkill || oldSkill;
}

/**
 * A player whose character died (or who chose to reset / switch trades) comes back: a brand-new
 * character (fresh stock, coins and memory) with the trade they picked, keeping the same id and look.
 */
export function revivePlayerAgent(state, ownerId, skill, { snapshot = null, reason = null } = {}) {
  const i = state.npcs.findIndex(n => n.ownerId === ownerId);
  const old = state.npcs[i];
  if (!old || !old.dead) return null;
  for (const o of state.noticeBoard?.orders || []) if (o.claimedBy === old.id) { o.claimedBy = null; o.claimedName = null; o.claimedAt = 0; }
  clearClinicForNpc(state, old.id);
  const spot = playerSpawn(state, old.id);
  const npc = makeNpc({ id: old.id, name: old.name, skill: validSkill(skill) || old.skill, look: old.look, x: spot.x, z: spot.z, ownerId });
  npc.bestRebirths = bestRebirthsOf(old);
  const inherited = snapshot ? applySkillSnapshot(npc, snapshot) : false;
  state.npcs[i] = npc;
  welcomeNewcomer(state, npc);
  const verb = reason === 'reset' ? 'bắt đầu lại với nghề' : 'sống lại với nghề';
  log(state, `${npc.name} ${verb} ${SKILL_INFO[npc.skill]?.name || npc.skill}${inherited ? ' (kế thừa 15% trọng số cũ)' : ', bắt đầu lại từ đầu'}.`);
  return npc;
}

/** Anyone who died (villager or player character) comes back after this long, as a new person: no memory, no belongings. */
export const VILLAGER_RESPAWN_AFTER = DAY_SECONDS * 0.1;
function respawnVillager(state, old) {
  const i = state.npcs.indexOf(old);
  const nextSkill = rebalancedBotSkill(state, old.skill);
  const npc = makeNpc({ id: old.id, name: old.name, skill: nextSkill, look: old.look, x: old.spawnX, z: old.spawnZ });
  npc.bestRebirths = bestRebirthsOf(old);
  state.npcs[i] = npc;
  welcomeNewcomer(state, npc);
  if (nextSkill !== old.skill) {
    log(state, `${npc.name} trở lại làng và đổi sang nghề ${SKILL_INFO[nextSkill]?.name || nextSkill} đang thiếu người.`);
  } else {
    log(state, `${npc.name} trở lại làng như một người mới (mất hết trí nhớ và đồ đạc).`);
  }
}

/**
 * Starts a fully built character over: houses, plots, stock and coins are given up, the trade, look and
 * memory stay, and the rebirth chain grows by one.
 */
export function rebirthNpc(state, npc) {
  // An order it had claimed on the notice board goes back to the board for someone else.
  for (const o of state.noticeBoard?.orders || []) if (o.claimedBy === npc.id) { o.claimedBy = null; o.claimedName = null; o.claimedAt = 0; }
  clearClinicForNpc(state, npc.id);
  const fresh = makeNpc({ id: npc.id, name: npc.name, skill: npc.skill, look: npc.look, x: npc.x, z: npc.z, ownerId: npc.ownerId });
  const keep = new Set(['id', 'name', 'skill', 'look', 'ownerId', 'spawnX', 'spawnZ', 'x', 'z', 'heading', 'rl', 'lastStateKey', 'lastAction', 'lastFeatures', 'topChoices', 'pendingReward', 'pendingReason', 'rebirths', 'bestRebirths', 'rebirthWorth', 'masteryTotal']);
  // What it gives up is recorded (for the reports), not counted on the ranking.
  npc.rebirthWorth = (npc.rebirthWorth || 0) + houseWorth(npc);
  // The trade rank starts again; the kept brain explores a little to relearn what the lower rank pays.
  if (npc.rl) npc.rl.explore = MASTERY.rebirthExplore;
  for (const [k, v] of Object.entries(fresh)) if (!keep.has(k)) npc[k] = v;
  npc.rebirths = (npc.rebirths || 0) + 1;
  npc.bestRebirths = Math.max(npc.bestRebirths || 0, npc.rebirths);
  if (recordBestModel(state, npc)) log(state, `🧠 Lưu bộ não của ${npc.name}: kỷ lục mới ${npc.rebirths} lần chuyển sinh.`);
  // A starter kit, and the same help as anyone arriving late (a day of newcomer help, coins for a plot).
  Object.assign(npc.stock, REBIRTH.kit);
  welcomeNewcomer(state, npc);
  log(state, `🔁 ${npc.name} chuyển sinh lần ${npc.rebirths}: bỏ lại nhà cửa, bắt đầu lại từ đầu (vẫn nhớ những gì đã học).`);
}

/**
 * New round: fresh world, everyone starts again at camp. Player agents follow the same rule as
 * villagers: by default every memory is wiped; with keepMemory, those still alive keep what they
 * learned (one that died comes back with no memory).
 */
export function startNewRound(prev, { keepMemory = false } = {}) {
  const next = createGame(false, prev.mapId);
  if (prev.calm) next.calm = true; // làng tập sự vẫn là làng tập sự
  next.nextNpcId = prev.nextNpcId;
  if (prev.bestModel) next.bestModel = prev.bestModel;
  for (const npc of next.npcs) {
    const old = findNpc(prev, npc.id);
    if (!old) continue;
    npc.bestRebirths = bestRebirthsOf(old); // the record always stays
    if (keepMemory && !old.dead) { npc.rl = old.rl; npc.rebirths = old.rebirths || 0; }
  }
  for (const old of prev.npcs) {
    if (old.ownerId == null) continue;
    const npc = makeNpc({ id: old.id, name: old.name, skill: old.skill, look: old.look, x: old.spawnX, z: old.spawnZ, ownerId: old.ownerId });
    npc.bestRebirths = bestRebirthsOf(old);
    if (keepMemory && !old.dead) { npc.rl = old.rl; npc.rebirths = old.rebirths || 0; }
    next.npcs.push(npc);
  }
  return next;
}

export function createGame(controlled = false, mapId = "lake") {
  return {
    mapId,
    time: 85,
    day: 1,
    priority: 'balanced',
    controlled,
    speed: 1,
    finished: false,
    outcome: '',
    milestone7: false,
    exhaustions: 0,
    lastIncident: 'none',
    incident: { type: 'none', name: 'Trời yên', remaining: 0, cooldown: INCIDENT_FIRST_DELAY },
    forecast: null,
    disasters: newDisasters(),
    clinicRequests: [],
    nextClinicId: 1,
    wolves: makeWolves(),
    beacons: [],
    nodes: (mapId==="valley"?VALLEY_NODES:NODES).map(n => ({ ...n })),
    market: newMarket(),
    noticeBoard: newNoticeBoard(),
    bank: { coins: FUND_START, funded: true },
    ranking: { day: 0, top: [], bottom: [] },
    nextNpcId: FIRST_PLAYER_NPC_ID,
    npcs: NAMES.map((name, i) => makeNpc({ id: i, name, skill: SKILLS[i], look: i % LOOK_COUNT, x: mapId==="valley" && !canWalk(...SPAWN[i],{mapId}) ? valleyCenter(SPAWN[i][1])+valleyWidth(SPAWN[i][1])+2 : SPAWN[i][0], z: SPAWN[i][1] })),
    log: ['Ngày 1 · Mô hình 3D 5 vùng khởi động với Reinforcement Learning cho từng nhân vật.'],
  };
}

export function hydrateGame(saved, defaultControlled = false) {
  if (!saved || !Array.isArray(saved.npcs) || saved.npcs.length < OLD_VILLAGER_COUNT) return null;
  const fresh = createGame(defaultControlled, saved.mapId);
  // A saved network is reloaded; anything else (e.g. an old Q-table) starts a fresh network.
  const restoreRl = (name, old) => {
    const fresh = createAgentMemory(name);
    const r = old.rl;
    if (!r || typeof r !== 'object') return fresh;
    const brain = deserializeBrain(r.brain, N_FEATURES, ACTION_KEYS.length);
    if (!brain) return { ...fresh, lessons: (r.lessons || []).slice(0, 5) };
    return {
      ...fresh, brain,
      updates: r.updates || 0, totalReward: r.totalReward || 0, epsilon: r.epsilon ?? fresh.epsilon,
      recentRewards: (r.recentRewards || []).slice(-25), lessons: (r.lessons || []).slice(0, 5),
    };
  };
  const transient = { path: [], targetKey: '', repathCooldown: 0, moveSpeed: 0, lastFeatures: null, plotTarget: null };
  // Personal stock: keep valid numbers only (older saves had one shared camp stock).
  const restoreOwn = old => {
    const stock = newStock();
    for (const k of STOCK_KEYS) if (Number.isFinite(old?.stock?.[k])) stock[k] = Math.max(0, old.stock[k]);
    return {
      stock,
      shelter: Number.isFinite(old?.shelter) ? Math.min(100, Math.round(old.shelter / 25) * 25) : 0,
      plotId: Number.isInteger(old?.plotId) && plotsAt(fresh)[old.plotId] ? old.plotId : null,
      plot2Id: Number.isInteger(old?.plot2Id) && plotsAt(fresh)[old.plot2Id] ? old.plot2Id : null,
      house2Level: Number.isInteger(old?.house2Level) ? Math.max(0, Math.min(SECOND_HOUSE_MAX, old.house2Level)) : 0,
      rebirths: Number.isInteger(old?.rebirths) && old.rebirths > 0 ? old.rebirths : 0,
      bestRebirths: Math.max(Number.isInteger(old?.bestRebirths) ? old.bestRebirths : 0, Number.isInteger(old?.rebirths) ? old.rebirths : 0),
      // Saves from before the legacy existed: each rebirth counts as one fully built estate on an average plot.
      rebirthWorth: !(old?.rebirths > 0) ? 0 : Number.isFinite(old.rebirthWorth) && old.rebirthWorth > 0 ? old.rebirthWorth : old.rebirths * estateWorth(fresh),
      hasGarden: old?.hasGarden === true,
      hasHearth: old?.hasHearth === true,
      hasBag: old?.hasBag === true,
      hasAmulet: old?.hasAmulet === true,
      hasVault: old?.hasVault === true,
      tripWaterUsed: Number.isFinite(old?.tripWaterUsed) ? Math.max(0, Math.floor(old.tripWaterUsed)) : 0,
      tripFoodUsed: Number.isFinite(old?.tripFoodUsed) ? Math.max(0, Math.floor(old.tripFoodUsed)) : 0,
      tripHerbsUsed: Number.isFinite(old?.tripHerbsUsed) ? Math.max(0, Math.floor(old.tripHerbsUsed)) : 0,
      sick: old?.sick && Number.isFinite(old.sick.remaining) ? {
        remaining: Math.max(0, old.sick.remaining),
        selfCureLeft: Number.isFinite(old.sick.selfCureLeft) ? Math.max(0, old.sick.selfCureLeft) : 0,
      } : null,
      toolBonus: Number.isFinite(old?.toolBonus) ? old.toolBonus : 1,
      coins: Number.isFinite(old?.coins) ? Math.max(0, old.coins) : 0,
    };
  };
  // Saves from before accounts existed have villagers at index 0-3 without ids beyond that.
  // Villagers that did not exist yet in the save (the 5 new ones) arrive fresh.
  const legacy = i => (i < OLD_VILLAGER_COUNT && saved.npcs[i] && saved.npcs[i].ownerId == null ? saved.npcs[i] : null);
  const savedVillager = i => saved.npcs.find(n => n.id === i && n.ownerId == null) || legacy(i) || {};
  const players = saved.npcs
    .filter(n => n && n.ownerId != null && Number.isInteger(n.id))
    .map(old => {
      const base = makeNpc({ id: old.id, name: old.name, skill: old.skill, look: old.look ?? old.id % LOOK_COUNT, x: old.spawnX ?? 0.8, z: old.spawnZ ?? 5.8, ownerId: old.ownerId });
      return { ...base, ...old, ...transient, ...restoreOwn(old), skill: validSkill(old.skill) || 'wood', rl: restoreRl(base.name, old) };
    });
  const maxPlayerId = players.reduce((m, n) => Math.max(m, n.id + 1), FIRST_PLAYER_NPC_ID);
  const hydrated = {
    ...fresh,
    ...saved,
    controlled: typeof saved.controlled === 'boolean' ? saved.controlled : defaultControlled,
    speed: 1,
    incident: { ...fresh.incident, ...(saved.incident || {}) },
    beacons: Array.isArray(saved.beacons) ? saved.beacons : [],
    nodes: fresh.nodes.map(base => {
      const old = Array.isArray(saved.nodes) ? saved.nodes.find(n => n.id === base.id) : null;
      return old ? { ...base, amount: old.amount ?? base.amount } : base;
    }),
    nextNpcId: Math.max(maxPlayerId, Number.isInteger(saved.nextNpcId) ? saved.nextNpcId : 0),
    npcs: [
      ...fresh.npcs.map((base, i) => {
        const old = savedVillager(i);
        return { ...base, ...old, ...transient, ...restoreOwn(old), id: i, name: base.name, skill: validSkill(old?.skill) || base.skill, look: base.look, ownerId: null, spawnX: base.spawnX, spawnZ: base.spawnZ, rl: restoreRl(base.name, old) };
      }),
      ...players,
    ],
  };
  if(hydrated.mapId==='valley'){
    for(const npc of hydrated.npcs){
      if(npc.rest?.at==='house'){
        const plot=plotsAt(hydrated)[npc.rest.plotId];
        npc.rest=plot ? {...npc.rest,...housePos(plot)} : null;
      }
      if(npc.rest?.at==='seat' && valleySeats[npc.seat]) Object.assign(npc.rest,valleySeats[npc.seat]);
      if(npc.rest?.at==='outside' && !canWalk(npc.rest.x,npc.rest.z,{mapId:'valley'})) npc.rest={at:'outside',...rimSpot(hydrated,npc)};
      if(!canWalk(npc.spawnX,npc.spawnZ,{mapId:'valley'})){
        const spawn=playerSpawn(hydrated,npc.id);
        npc.spawnX=spawn.x;
        npc.spawnZ=spawn.z;
      }
      if(!canWalk(npc.x,npc.z,{mapId:'valley'})){
        npc.x=npc.spawnX;
        npc.z=npc.spawnZ;
      }
    }
  }
  // Drop the old shared-camp fields.
  for (const k of ['stock', 'shelter', 'gardenReady', 'stoneHearth', 'toolBonus', 'nextIncidentIndex']) delete hydrated[k];
  hydrated.pollution = saved.pollution && typeof saved.pollution === 'object' ? { ...saved.pollution } : {};
  hydrated.forecast = FORECAST_TYPES.includes(saved.forecast?.type) ? saved.forecast : null;
  if (hydrated.incident?.type === 'rockslide') hydrated.incident = { type: 'none', name: 'Trời yên', remaining: 0, cooldown: INCIDENT_GAP };
  hydrated.disasters = ensureDisasters({ disasters: saved.disasters });
  hydrated.clinicRequests = Array.isArray(saved.clinicRequests) ? saved.clinicRequests.filter(r => r && Number.isInteger(r.id) && Number.isInteger(r.patientId)).map(r => ({ ...r, declinedBy: Array.isArray(r.declinedBy) ? r.declinedBy : [] })) : [];
  hydrated.nextClinicId = Number.isInteger(saved.nextClinicId) && saved.nextClinicId > 0
    ? Math.max(saved.nextClinicId, hydrated.clinicRequests.reduce((m, r) => Math.max(m, r.id + 1), 1))
    : hydrated.clinicRequests.reduce((m, r) => Math.max(m, r.id + 1), 1);
  // Wolves keep where they were (a bad or old save puts them back at their dens).
  const okWolf = w => w && Number.isFinite(w.x) && Number.isFinite(w.z) && Number.isInteger(w.den) && WOLF_DENS[w.den];
  hydrated.wolves = Array.isArray(saved.wolves) && saved.wolves.length === WOLF_DENS.length && saved.wolves.every(okWolf)
    ? saved.wolves.map(w => ({ ...w, wander: w.wander || null, cooldown: w.cooldown || 0, chaseFor: w.chaseFor || 0 }))
    : makeWolves();
  const market = newMarket();
  if (saved.market?.stock) for (const k of STOCK_KEYS) if (Number.isFinite(saved.market.stock[k])) market.stock[k] = Math.max(0, saved.market.stock[k]);
  market.paid = saved.market?.paid || 0; market.taken = saved.market?.taken || 0;
  for (const k of STOCK_KEYS) {
    const lots = (Array.isArray(saved.market?.lots?.[k]) ? saved.market.lots[k] : [])
      .filter(l => Array.isArray(l) && Number.isInteger(l[0]) && Number.isFinite(l[1]) && l[1] > 0)
      .map(([id, q]) => [id, Math.floor(q)]);
    // Never more owned than is in the store (oldest lots go first).
    let extra = lots.reduce((a, l) => a + l[1], 0) - market.stock[k];
    while (extra > 0 && lots.length) { const n = Math.min(extra, lots[0][1]); lots[0][1] -= n; extra -= n; if (!lots[0][1]) lots.shift(); }
    if (lots.length) market.lots[k] = lots;
  }
  hydrated.market = market;
  const nb = newNoticeBoard();
  if (saved.noticeBoard && typeof saved.noticeBoard === 'object') {
    const orders = Array.isArray(saved.noticeBoard.orders)
      ? saved.noticeBoard.orders.filter(o => o && Number.isInteger(o.id) && Number.isInteger(o.posterId) && o.want && typeof o.want === 'object' && Number.isFinite(o.expiresAt))
      : [];
    nb.orders = orders.map(o => ({ ...o }));
    nb.history = Array.isArray(saved.noticeBoard.history) ? saved.noticeBoard.history.slice(0, 12) : [];
    nb.nextId = Number.isInteger(saved.noticeBoard.nextId) && saved.noticeBoard.nextId > 0
      ? Math.max(saved.noticeBoard.nextId, orders.reduce((m, o) => Math.max(m, o.id + 1), 1))
      : orders.reduce((m, o) => Math.max(m, o.id + 1), 1);
  }
  hydrated.noticeBoard = nb;
  // Saves from before the village fund get its starting coins once (funded marks it).
  const kept = Number.isFinite(saved.bank?.coins) && saved.bank.coins >= 0 ? saved.bank.coins : 0;
  hydrated.bank = { coins: saved.bank?.funded ? kept : kept + FUND_START, funded: true };
  for (const n of hydrated.npcs) {
    n.knownCommissions = Array.isArray(n.knownCommissions) ? n.knownCommissions.filter(Number.isInteger) : [];
    n.lastBoardRead = Number.isFinite(n.lastBoardRead) ? n.lastBoardRead : -DAY_SECONDS;
    const validOrder = Number.isInteger(n.activeOrderId) && nb.orders.some(o => o.id === n.activeOrderId && o.claimedBy === n.id && !n.dead);
    n.activeOrderId = validOrder ? n.activeOrderId : null;
  }
  stepNoticeBoard(hydrated);
  hydrated.ranking = saved.ranking?.top ? saved.ranking : { day: 0, top: [], bottom: [] };
  // The record holder's saved network; a save from before it existed takes it from whoever is on the longest chain now.
  hydrated.bestModel = saved.bestModel?.rl?.brain && Number.isInteger(saved.bestModel.rebirths) ? saved.bestModel : null;
  if (!hydrated.bestModel) for (const n of hydrated.npcs) if (!n.dead) recordBestModel(hydrated, n);
  // Houses built before plots existed get a plot now; two characters never share one.
  const used = new Set();
  for (const n of hydrated.npcs) {
    if (n.dead || n.plotId == null || used.has(n.plotId)) n.plotId = null;
    else used.add(n.plotId);
    if (n.dead || n.plot2Id == null || used.has(n.plot2Id)) n.plot2Id = null;
    else used.add(n.plot2Id);
  }
  for (const n of hydrated.npcs) {
    if (!n.dead && houseLevel(n) >= 1 && n.plotId == null) claimPlot(hydrated, n);
    refreshTools(n);
  }
  // Villagers that were not in the save yet arrive in a running world: they get the newcomer help.
  for (const n of hydrated.npcs) if (n.ownerId == null && !Object.keys(savedVillager(n.id)).length) welcomeNewcomer(hydrated, n);
  return hydrated;
}

export function log(state, message) {
  state.log.unshift(`Ngày ${state.day} · ${message}`);
  state.log.length = Math.min(state.log.length, 14);
}
export function setPriority(state, p) { if (!PRIORITIES[p]) return false; state.priority = p; return true; }
export function setSpeed(state, s) { state.speed = [1, 4, 10, 20].includes(s) ? s : 1; return state.speed; }

export function triggerIncident(state, type, duration, { warned = false } = {}) {
  const def = INCIDENT_DEFS[type] || INCIDENT_DEFS.none;
  const prevType = state.incident?.type || 'none';
  state.incident = { type: def.type, name: def.name, remaining: duration ?? def.duration, cooldown: INCIDENT_GAP };
  state.forecast = null;
  if (def.type === 'none') {
    if (prevType === 'drought') for (const sp of state.nodes) if (sp.kind === 'water') sp.amount = sp.maximum;
    if (prevType !== 'none') log(state, `Biến cố ${INCIDENT_DEFS[prevType]?.name || prevType} đã kết thúc.`);
    for (const npc of state.npcs) npc.path = [];
    return state.incident;
  }
  state.lastIncident = def.type;
  log(state, `Biến cố: ${def.name}!`);
  // Characters were warned: those that got ready are rewarded, the others learn the hard way.
  if (warned) {
    for (const npc of state.npcs) {
      if (npc.dead) continue;
      const ready = preparedFor(state, npc, def.type);
      if (ready === null) continue;
      npc.pendingReward += ready ? REWARDS.prepared : REWARDS.unprepared;
      npc.pendingReason = ready ? `Đã chuẩn bị trước ${def.name}` : `Không chuẩn bị cho ${def.name}`;
    }
  }
  if (def.type === 'drought') for (const sp of state.nodes) if (sp.kind === 'water') sp.amount = Math.min(sp.amount, 5);
  if (def.type === 'storm') {
    for (const npc of state.npcs) if (!npc.carry && npc.phase !== 'work') {
      npc.task = null; npc.action = null; npc.path = []; npc.targetKey = ''; npc.actionElapsed = 0; npc.pendingReward = 0; npc.pendingReason = '';
      npc.seat = null; npc.rest = null;
    }
  }
  return state.incident;
}

export function toggleBeacon(state, x, z, label = 'Biển cảnh báo') {
  const idx = state.beacons.findIndex(b => Math.hypot(b.x - x, b.z - z) < 7);
  if (idx >= 0) {
    state.beacons.splice(idx, 1);
    for (const n of state.npcs) n.path = [];
    return false;
  }
  if (state.beacons.length >= 6) state.beacons.shift();
  const biome = getBiomeAt(x, z, state);
  state.beacons.push({ id: `b_${Date.now()}`, x, z, radius: 8.0, biomeId: biome.id, label });
  log(state, `Đặt ${label} tại ${biome.name}.`);
  for (const n of state.npcs) n.path = [];
  return true;
}

/** The situation key the character is in right now (what Q-values it would look up). */
/** The agent memory as it goes to disk (network weights as base64). */
export function saveableRl(rl) {
  const { brain, ...rest } = rl;
  return { ...rest, brain: brain ? serializeBrain(brain) : null };
}

export function currentStateKey(state, npc) {
  return encodeState(state, npc);
}

/** Q-values of every action in the character's current situation (for the UI). */
export function currentQRow(state, npc) {
  const q = predictQ(npc.rl.brain, featuresOf(state, npc));
  return Object.fromEntries(ACTION_KEYS.map((a, i) => [a, Number(q[i].toFixed(2))]));
}

/**
 * Player feedback: praise (+) or warn (−) about doing `action` in the character's CURRENT situation.
 * The player picks the action, so it no longer has to be the one the character just did.
 * Feedback shapes the Q-table only; it is not counted in the character's own reward stats.
 */
export function giveFeedback(state, npcId, delta, action) {
  const npc = findNpc(state, npcId);
  if (!npc || !Object.hasOwn(ACTION_LABELS, action)) return false;
  const agent = npc.rl;
  const key = encodeState(state, npc);
  nudge(agent.brain, featuresOf(state, npc), ACTION_KEYS.indexOf(action), delta * FEEDBACK_WEIGHT);
  const verb = delta >= 0 ? 'Người chơi khen' : 'Người chơi nhắc';
  const ctx = (TIME_LABELS[key.split('|')[1]] || '').toLowerCase();
  recordLesson(agent, state.day, key, action, delta, `${verb} "${ACTION_LABELS[action]}" khi ${ctx}`);
  return true;
}

export function resetRL(state) {
  for (const npc of state.npcs) {
    npc.rl = createAgentMemory(npc.name);
    npc.lastStateKey = null; npc.lastFeatures = null; npc.lastAction = null; npc.topChoices = []; npc.pendingReward = 0;
    // Drop the running task too, but keep whatever is in hand so it still gets delivered.
    if (!npc.carry) { npc.action = null; npc.task = null; npc.path = []; npc.actionElapsed = 0; npc.seat = null; npc.rest = null; }
  }
  log(state, 'Đã đặt lại trí nhớ RL của cả 4 nhân vật.');
}

const OUTER_FIRES = OUTPOST_FIRES.filter(f => f.id !== 'camp_hearth');
const CENTER_FIRE = OUTPOST_FIRES.find(f => f.id === 'camp_hearth');

export const VALLEY_CAMP_FIRE = {id:"valley_camp", x:1.6,z:78.5,radius:5.5,warmthRate:12,biomeId:"reed_marsh"};
/** Two small free fires in the courtyards of the far hamlets: the east ones were 93–111 m from the hearth,
 *  so tired walkers froze on the way back at night. East: between Xóm Bến Nước and Xóm Đồng Liễu;
 *  west: between Xóm Đồi Tây and Xóm Rìa Thông. */
export const VALLEY_HAMLET_FIRES = [
  { id: 'east_hamlet_fire', name: 'Lửa xóm Đông', x: 56, z: 21, radius: 4.5, warmthRate: 12, biomeId: 'lake_camp' },
  { id: 'west_hamlet_fire', name: 'Lửa xóm Tây', x: -57, z: -21, radius: 4.5, warmthRate: 12, biomeId: 'lake_camp' },
];
const valleyOuterFires = [...OUTER_FIRES,VALLEY_CAMP_FIRE,...VALLEY_HAMLET_FIRES];
const valleyFires = [valleyHearth,...valleyOuterFires];
const outerFires = state => state.mapId==="valley" ? valleyOuterFires : OUTER_FIRES;
function nearestOuterFire(state,npc) {
  let best = OUTER_FIRES[0], bestD = Infinity;
  for (const spot of outerFires(state)) {
    const d = Math.hypot(npc.x - spot.x, npc.z - spot.z);
    if (d < bestD) { bestD = d; best = spot; }
  }
  return best;
}

/** A spot of its own on the edge of the centre (a small fire there): for characters without a house or a seat. */
function rimSpot(state, npc) {
  const fire=centerFireAt(state);
  for (let k = 0; k < 16; k++) {
    const a = npc.id * 2.39996 + k * 0.45;
    const r = 11 + (k % 3) * 1.5;
    const x = fire.x + Math.cos(a) * r, z = fire.z + Math.sin(a) * r;
    if (canWalk(x, z, state)) return { x, z };
  }
  return { x: -8, z: 8 };
}

/** Where the character keeps its stock: its house, or a spot on the edge of the centre until it has one. */
function homeSpot(state, npc) {
  const h = nearestOwnHouse(state,npc, false);
  return h ? housePos(h.plot) : rimSpot(state, npc);
}

/**
 * Where to rest: its own house; otherwise one of the seats by the centre fire; otherwise the
 * nearest outer fire when close by; otherwise its spot on the edge. In a storm only the house and the
 * seats are a shelter (fires in the open go out).
 */
// ---------- healer clinic & disasters runtime ----------
export const canRunClinic = (state, npc) => Boolean(npc && !npc.dead && hasPerk(state, npc, 'herbs') && houseLevel(npc) >= 1 && plotOf(state, npc));
export function clinicPriceFor(state, patient) {
  const s = patient?.stock || {};
  const coins = patient?.coins || 0;
  if ((s.herbs || 0) >= CLINIC_RULES.herbs && coins >= CLINIC_RULES.coins) {
    return { mode: 'herbs_coins', herbs: CLINIC_RULES.herbs, coins: CLINIC_RULES.coins };
  }
  const fullCoins = CLINIC_RULES.coins + CLINIC_RULES.herbs * buyPrice(state, 'herbs', patient);
  if (coins >= fullCoins) return { mode: 'coins_only', herbs: 0, coins: fullCoins };
  return null;
}
export function activeClinicRequestForPatient(state, patientId) {
  return (state.clinicRequests || []).find(r => r.patientId === patientId) || null;
}
function doctorCanTreatRequest(state, doctor, req) {
  if (!canRunClinic(state, doctor) || !req) return false;
  if (req.patientId === doctor.id) return false;
  if (req.accepted) return req.doctorId === doctor.id;
  if ((req.declinedBy || []).includes(doctor.id)) return false;
  const patient = findNpc(state, req.patientId);
  if (!patient || patient.dead || !patient.sick) return false;
  if (req.mode === 'coins_only' && (doctor.stock?.herbs || 0) < CLINIC_RULES.herbs) return false;
  return true;
}
export function findClinicWorkForDoctor(state, doctor) {
  if (!canRunClinic(state, doctor)) return null;
  const list = state.clinicRequests || [];
  const own = list.find(r => r.accepted && r.doctorId === doctor.id);
  if (own) return own;
  return list.find(r => !r.accepted && doctorCanTreatRequest(state, doctor, r)) || null;
}
export function ensureClinicRequest(state, patient) {
  if (!patient || patient.dead || !patient.sick || patient.sick.selfCureLeft > 0) return null;
  if (!Array.isArray(state.clinicRequests)) state.clinicRequests = [];
  const existing = activeClinicRequestForPatient(state, patient.id);
  if (existing) return existing;
  // Only post if at least one healer runs a clinic and the patient can afford one of the two payment modes.
  if (!state.npcs.some(n => canRunClinic(state, n) && n.id !== patient.id)) return null;
  const price = clinicPriceFor(state, patient);
  if (!price) return null;
  const req = {
    id: state.nextClinicId = (state.nextClinicId || 1) + 1,
    patientId: patient.id,
    patientName: patient.name,
    mode: price.mode,
    herbs: price.herbs,
    coins: price.coins,
    doctorId: null,
    doctorName: null,
    accepted: false,
    progress: 0,
    declinedBy: [],
  };
  state.clinicRequests.push(req);
  const payDesc = req.herbs > 0 ? `${req.herbs} thảo dược + ${req.coins} xu` : `${req.coins} xu`;
  log(state, `🏥 ${patient.name} gửi yêu cầu chữa bệnh ở Trạm xá (${payDesc}).`);
  return req;
}
export function respondClinicRequest(state, doctor, reqId, accept) {
  if (!canRunClinic(state, doctor)) return { ok: false, message: 'Cần Thầy thuốc bậc Thợ cả trở lên và có nhà để mở Trạm xá.' };
  const req = (state.clinicRequests || []).find(r => r.id === reqId);
  if (!req) return { ok: false, message: 'Không tìm thấy yêu cầu chữa bệnh.' };
  if (req.accepted && req.doctorId !== doctor.id) return { ok: false, message: 'Ca bệnh này đã có Thầy thuốc khác nhận.' };
  if (!accept) {
    if (req.doctorId === doctor.id) { req.accepted = false; req.doctorId = null; req.doctorName = null; req.progress = 0; }
    if (!req.declinedBy.includes(doctor.id)) req.declinedBy.push(doctor.id);
    log(state, `🏥 ${doctor.name} từ chối ca bệnh của ${req.patientName}.`);
    return { ok: true, message: `Đã từ chối ca bệnh của ${req.patientName}.` };
  }
  if (!doctorCanTreatRequest(state, doctor, req)) {
    return { ok: false, message: req.mode === 'coins_only' ? `Cần ít nhất ${CLINIC_RULES.herbs} thảo dược để chữa ca trả bằng xu.` : 'Không thể nhận ca bệnh này.' };
  }
  req.accepted = true;
  req.doctorId = doctor.id;
  req.doctorName = doctor.name;
  log(state, `🏥 ${doctor.name} nhận chữa bệnh cho ${req.patientName} tại Trạm xá.`);
  return { ok: true, message: `Đã nhận chữa cho ${req.patientName}.` };
}
function clearClinicForNpc(state, npcId) {
  if (!Array.isArray(state.clinicRequests)) return;
  for (let i = state.clinicRequests.length - 1; i >= 0; i--) {
    const r = state.clinicRequests[i];
    if (r.patientId === npcId) state.clinicRequests.splice(i, 1);
    else if (r.doctorId === npcId) { r.accepted = false; r.doctorId = null; r.doctorName = null; r.progress = 0; }
  }
}
function completeClinicTreatment(state, req, doctor, patient) {
  if (req.herbs > 0) {
    if ((patient.stock.herbs || 0) < req.herbs || (patient.coins || 0) < req.coins) {
      clearClinicForNpc(state, patient.id);
      return false;
    }
    patient.stock.herbs -= req.herbs;
    patient.coins -= req.coins;
    doctor.coins = (doctor.coins || 0) + req.coins;
    // The herbs are consumed to brew the medicine; doctor keeps the coin fee.
  } else {
    if ((patient.coins || 0) < req.coins || (doctor.stock.herbs || 0) < CLINIC_RULES.herbs) {
      clearClinicForNpc(state, patient.id);
      return false;
    }
    patient.coins -= req.coins;
    doctor.stock.herbs -= CLINIC_RULES.herbs;
    doctor.coins = (doctor.coins || 0) + req.coins;
  }
  patient.sick = null;
  patient.pendingReward += CLINIC_RULES.patientCuredReward;
  patient.pendingReason = `Được ${doctor.name} chữa khỏi bệnh tại Trạm xá`;
  addMastery(state, doctor, CLINIC_RULES.masteryPoints);
  const idx = state.clinicRequests.indexOf(req);
  if (idx >= 0) state.clinicRequests.splice(idx, 1);
  const payDesc = req.herbs > 0 ? `${req.herbs} thảo dược + ${req.coins} xu` : `${req.coins} xu`;
  log(state, `🏥 ${doctor.name} chữa khỏi bệnh cho ${patient.name} tại Trạm xá (${payDesc}).`);
  return true;
}

export function triggerDisaster(state, type, opts = {}) {
  const d = ensureDisasters(state);
  if (type === 'clear' || type === 'none') {
    for (const k of Object.keys(d.active)) d.active[k] = null;
    for (const k of Object.keys(d.forecast)) d.forecast[k] = null;
    for (const n of state.npcs) n.sick = null;
    state.clinicRequests = [];
    log(state, 'Đã xoá mọi thiên tai đang diễn ra.');
    return true;
  }
  const def = DISASTER_DEFS[type];
  if (!def) return false;
  if (type === 'winter') {
    d.forecast.winter = null;
    d.active.winter = { remaining: def.durationDays * DAY_SECONDS };
    d.timers.winter = randRange(def.interval);
    log(state, `❄️ ${def.name} bắt đầu (${def.durationDays} ngày): lạnh thêm ${Math.abs(def.coldDelta)}°C, lửa trạm ngoài còn ${Math.round(def.outpostFireMult * 100)}%!`);
    if (opts.warned) {
      for (const n of state.npcs) {
        if (n.dead) continue;
        const ready = (houseLevel(n) >= 1 && fuelUnits(n.stock) >= 6) || ((n.coins || 0) >= SEAT_RENT.night * 2 && centerOpen(state));
        n.pendingReward += ready ? REWARDS.prepared : REWARDS.unprepared;
        n.pendingReason = ready ? 'Đã trữ củi trước Mùa Đông' : 'Thiếu củi khi Mùa Đông tới';
      }
    }
    return true;
  }
  if (type === 'blight') {
    d.forecast.blight = null;
    d.active.blight = { remaining: def.durationDays * DAY_SECONDS };
    d.timers.blight = randRange(def.interval);
    log(state, `🥀 ${def.name} bắt đầu (${def.durationDays} ngày): bụi quả và vườn giảm 50% sản lượng!`);
    return true;
  }
  if (type === 'wildfire') {
    const zoneId = opts.zone || d.forecast.wildfire?.zone || WILDFIRE_ZONES[Math.floor(Math.random() * WILDFIRE_ZONES.length)].id;
    const zone = WILDFIRE_ZONES.find(z => z.id === zoneId) || WILDFIRE_ZONES[0];
    d.forecast.wildfire = null;
    d.active.wildfire = { zone: zone.id, zoneName: zone.name, remaining: def.durationDays * DAY_SECONDS, regrowth: def.regrowthDays * DAY_SECONDS };
    d.timers.wildfire = randRange(def.interval);
    for (const sp of state.nodes) if (zone.nodes.includes(sp.id)) sp.amount = 0;
    log(state, `🔥 ${def.name} tại ${zone.name} (${def.durationDays} ngày): bãi gỗ cháy rụi, chỉ Tiều phu Thợ cả chặt được!`);
    return true;
  }
  if (type === 'flood') {
    d.active.flood = { remaining: def.durationDays * DAY_SECONDS };
    const victims = [];
    for (const n of state.npcs) {
      if (n.dead || n.hasVault || (!isFloodPlot(n.plotId,state) && !isFloodPlot(n.plot2Id,state))) continue;
      let lostAny = false;
      for (const k of ['water', 'food', 'wood']) {
        const have = n.stock?.[k] || 0;
        const loss = have >= 3 ? Math.max(1, Math.floor(have * def.stockLossShare)) : Math.floor(have * def.stockLossShare);
        if (loss > 0) { n.stock[k] = have - loss; lostAny = true; }
      }
      if (lostAny) victims.push(n.name);
    }
    log(state, `🌊 ${def.name} sau bão (${def.durationDays} ngày): ${FLOOD_HAMLET} ngập lụt${victims.length ? ` (${victims.join(', ')} mất 20% kho)` : ''}; đầm nhiều cá hơn!`);
    return true;
  }
  if (type === 'plague') {
    d.forecast.plague = null;
    d.active.plague = { remaining: def.durationDays * DAY_SECONDS };
    d.timers.plague = randRange(def.interval);
    const pool = state.npcs.filter(n => !n.dead && !n.sick);
    const targetCount = Math.min(pool.length, PLAGUE_RULES.minCases + Math.floor(Math.random() * (PLAGUE_RULES.maxCases - PLAGUE_RULES.minCases + 1)));
    const infected = [];
    for (let k = 0; k < targetCount && pool.length; k++) {
      const weights = pool.map(n => (n.hunger < 40 ? PLAGUE_RULES.hungryColdWeight : 1) * (n.warmth < 35 ? PLAGUE_RULES.hungryColdWeight : 1));
      const sum = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * sum, pick = 0;
      for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { pick = i; break; } }
      const victim = pool.splice(pick, 1)[0];
      victim.sick = { remaining: PLAGUE_RULES.fatalAfter, selfCureLeft: 0 };
      victim.energy = Math.min(victim.energy, PLAGUE_RULES.maxEnergy);
      infected.push(victim.name);
      ensureClinicRequest(state, victim);
    }
    if (infected.length) log(state, `🤒 ${def.name} bùng phát: ${infected.join(', ')} mắc bệnh (tối đa 70 sức, chậm 15%)!`);
    return true;
  }
  return false;
}

function stepDisasters(state, dt) {
  const d = ensureDisasters(state);
  const pace = disasterPace(state);
  // Active timers tick down in real game time.
  for (const type of ['winter', 'blight', 'flood', 'plague']) {
    const a = d.active[type];
    if (!a) continue;
    a.remaining -= dt;
    if (a.remaining <= 0) {
      d.active[type] = null;
      if (type === 'winter' || type === 'blight') d.weatherCooldown = Math.max(d.weatherCooldown || 0, DISASTER_WEATHER_COOLDOWN);
      log(state, `${DISASTER_DEFS[type].icon} ${DISASTER_DEFS[type].name} đã kết thúc.`);
    }
  }
  if (d.active.wildfire) {
    const wf = d.active.wildfire;
    if (wf.remaining > 0) {
      wf.remaining -= dt;
      if (wf.remaining <= 0) {
        wf.remaining = 0;
        d.weatherCooldown = Math.max(d.weatherCooldown || 0, DISASTER_WEATHER_COOLDOWN);
        log(state, `🌱 ${wf.zoneName} tắt cháy, gỗ bắt đầu mọc lại nhanh gấp rưỡi!`);
      }
    } else if (wf.regrowth > 0) {
      wf.regrowth -= dt;
      if (wf.regrowth <= 0) d.active.wildfire = null;
    } else {
      d.active.wildfire = null;
    }
  }
  if (d.weatherCooldown > 0) d.weatherCooldown = Math.max(0, d.weatherCooldown - dt);
  if (state.calm) return; // làng tập sự: thiên tai đang có vẫn hết dần, nhưng không có thiên tai mới
  // Major weather disasters (winter, blight, wildfire) do not overlap or chain back-to-back; plague runs on its own schedule.
  const weatherBusy = Boolean(d.active.winter || d.active.blight || (d.active.wildfire && d.active.wildfire.remaining > 0) || (d.weatherCooldown || 0) > 0);
  const drought = state.incident?.type === 'drought';
  for (const type of ['winter', 'blight', 'wildfire', 'plague']) {
    const isWeather = type !== 'plague';
    if (d.active[type] && (type !== 'wildfire' || d.active.wildfire.remaining > 0)) continue;
    if (isWeather && weatherBusy) continue;
    if (type === 'winter' && d.active.wildfire && d.active.wildfire.regrowth > 0) continue;
    const speed = pace * (type === 'wildfire' && drought ? DISASTER_DEFS.wildfire.droughtPaceMult : 1);
    d.timers[type] = (d.timers[type] ?? randRange(DISASTER_DEFS[type].interval)) - dt * speed;
    const warnSec = DISASTER_DEFS[type].warnDays * DAY_SECONDS;
    if (!d.forecast[type] && d.timers[type] <= warnSec) {
      if (type === 'wildfire') {
        const zone = WILDFIRE_ZONES[Math.floor(Math.random() * WILDFIRE_ZONES.length)];
        d.forecast.wildfire = { in: Math.max(0, d.timers[type]), zone: zone.id, zoneName: zone.name };
        log(state, `⚠ Khói bốc lên ở ${zone.name}: sắp có Cháy Rừng!`);
      } else {
        d.forecast[type] = { in: Math.max(0, d.timers[type]) };
        const signs = {
          winter: '⚠ Gió bắc lạnh buốt tràn về: sắp có Mùa Đông Khắc Nghiệt (1 ngày nữa)!',
          blight: '⚠ Lá cây héo úa bất thường: sắp có Mất Mùa (nửa ngày nữa)!',
          plague: '⚠ Vài người ho sốt nhẹ trong làng: nguy cơ Dịch Bệnh (nửa ngày nữa)!',
        };
        log(state, signs[type]);
      }
    } else if (d.forecast[type]) {
      d.forecast[type].in = Math.max(0, d.timers[type]);
    }
    if (d.timers[type] <= 0) {
      triggerDisaster(state, type, { warned: true });
    }
  }
}

function stepSickness(state, npc, dt) {
  if (!npc.sick || npc.dead) return;
  npc.energy = Math.min(npc.energy, PLAGUE_RULES.maxEnergy);
  if (npc.sick.selfCureLeft > 0) {
    npc.sick.selfCureLeft -= dt;
    if (npc.sick.selfCureLeft <= 0) {
      npc.sick = null;
      clearClinicForNpc(state, npc.id);
      npc.pendingReward += 10;
      npc.pendingReason = 'Tự chữa khỏi bệnh bằng thảo dược';
      log(state, `🌿 ${npc.name} đã tự khỏi bệnh sau khi dùng thảo dược.`);
    }
    return;
  }
  // Self-cure when holding 3 herbs and not currently accepted at a clinic.
  const req = activeClinicRequestForPatient(state, npc.id);
  if (!req?.accepted && (npc.stock?.herbs || 0) >= PLAGUE_RULES.selfCureHerbs) {
    npc.stock.herbs -= PLAGUE_RULES.selfCureHerbs;
    npc.sick.selfCureLeft = PLAGUE_RULES.selfCureTime;
    clearClinicForNpc(state, npc.id);
    log(state, `🌿 ${npc.name} tự sắc ${PLAGUE_RULES.selfCureHerbs} thảo dược chữa bệnh, sẽ khỏi sau nửa ngày.`);
    return;
  }
  if (!req) ensureClinicRequest(state, npc);
  npc.sick.remaining -= dt;
  if (npc.sick.remaining <= 0) {
    npc.sick = null;
    clearClinicForNpc(state, npc.id);
    state.exhaustions++;
    npc.lives = Math.max(0, (npc.lives ?? MAX_LIVES) - 1);
    npc.lifeRegenDays = 0;
    const terrain = getTerrainAt(npc.x, npc.z, state);
    if (npc.lives === 0) {
      if (trySaveWithAmulet(state, npc, 'dịch bệnh nguy kịch')) return;
      npc.pendingReason = 'Mắc dịch bệnh không được chữa';
      finishRLStep(state, npc, REWARDS.death, 'Mất mạng vì dịch bệnh không được chữa', true);
      killNpc(state, npc, terrain);
      return;
    }
    npc.pendingReward += PLAGUE_RULES.fatalPenalty;
    npc.pendingReason = 'Bệnh nặng không chữa kịp, mất 1 mạng';
    log(state, `🤒 ${npc.name} bệnh quá 2 ngày không chữa kịp, mất 1 mạng (còn ${npc.lives} mạng)!`);
  }
}

function stepClinic(state) {
  if (!Array.isArray(state.clinicRequests)) { state.clinicRequests = []; return; }
  for (let i = state.clinicRequests.length - 1; i >= 0; i--) {
    const r = state.clinicRequests[i];
    const patient = findNpc(state, r.patientId);
    if (!patient || patient.dead || !patient.sick || patient.sick.selfCureLeft > 0) {
      state.clinicRequests.splice(i, 1);
      continue;
    }
    if (r.accepted) {
      const doctor = findNpc(state, r.doctorId);
      if (!doctor || !canRunClinic(state, doctor)) {
        r.accepted = false; r.doctorId = null; r.doctorName = null; r.progress = 0;
      }
    }
  }
}

function chooseRest(state, npc) {
  // If accepted at a healer's clinic, head there to receive treatment.
  const clinicReq = npc.sick ? activeClinicRequestForPatient(state, npc.id) : null;
  if (clinicReq?.accepted) {
    const doc = findNpc(state, clinicReq.doctorId);
    const docPlot = doc ? plotOf(state, doc) : null;
    if (docPlot) return { at: 'clinic', reqId: clinicReq.id, doctorId: doc.id, ...housePos(docPlot) };
  }
  const fire = nearestOuterFire(state,npc);
  const house = nearestOwnHouse(state,npc, true);
  if (house) return { at: 'house', plotId: house.plot.id, ...housePos(house.plot) };
  // A seat at the centre costs rent (only on open days); without the coins, a small fire on the edge.
  // Rent is only worth it with coins to spare beyond what it saves for, or when chilled / in a storm.
  const seat = freeSeat(state, npc);
  const urgent = npc.warmth < 35 || state.incident.type === 'storm' || isDisasterActive(state, 'winter');
  const spareCoins = (npc.coins || 0) - seatRent(state) - (urgent ? 0 : savingsGoal(state, npc));
  if (seat >= 0 && (npc.coins || 0) >= seatRent(state) && spareCoins >= 0) { npc.seat = seat; return { at: 'seat', paid: false, ...centerSeatsAt(state)[seat] }; }
  if (dist(npc, fire) < 26) return { at: 'fire', fireId: fire.id, ...personalTarget(state, npc, fire, 2.3) };
  return { at: 'outside', ...rimSpot(state, npc) };
}

/**
 * What the build action would do now: buy a plot first; then the next house level (goods + coins);
 * a hearth / garden; with a level 3+ house, a second house on another plot (raised to level 3 once the main
 * house is complete); with everything built, rebirth.
 */
function buildPlan(state, npc) {
  const coins = npc.coins || 0;
  if (npc.plotId == null) return coins >= cheapestFreePlot(state) ? 'plot' : null;
  const sale = salePlan(state, npc);
  if (sale) return sale;
  const next = nextHouse(npc);
  if (next && canAfford(npc.stock, next.cost) && coins >= next.coins) return 'house';
  if (houseLevel(npc) >= SECOND_HOUSE.minLevel && npc.plot2Id == null && canAfford(npc.stock, SECOND_HOUSE.cost) &&
    coins >= SECOND_HOUSE.coins + cheapestFreePlot(state)) return 'second';
  const up2 = houseLevel(npc) >= HOUSE_LEVELS.length ? nextSecondLevel(npc) : null;
  if (up2 && canAfford(npc.stock, up2.cost) && coins >= up2.coins) return 'second_up';
  if (houseLevel(npc) >= 1 && !npc.hasHearth && canAfford(npc.stock, CRAFT_COSTS.hearth)) return 'hearth';
  if (houseLevel(npc) >= 1 && !npc.hasGarden && canAfford(npc.stock, CRAFT_COSTS.garden)) return 'garden';
  if (houseLevel(npc) >= 1 && !npc.hasBag && canAfford(npc.stock, CRAFT_COSTS.bag)) return 'bag';
  if (houseLevel(npc) >= 1 && !npc.hasAmulet && canAfford(npc.stock, CRAFT_COSTS.amulet)) return 'amulet';
  if (houseLevel(npc) >= 2 && !npc.hasVault && canAfford(npc.stock, CRAFT_COSTS.vault)) return 'vault';
  if (fullyBuilt(npc)) return 'rebirth';
  return null;
}

function resolveActionTarget(state, npc, action) {
  switch (action) {
    case 'gather_water': return { kind: 'node', node: chooseNode(state, npc, ['water']) };
    case 'gather_food': return { kind: 'node', node: chooseNode(state, npc, ['food']) };
    case 'gather_wood': return { kind: 'node', node: chooseNode(state, npc, ['wood']) };
    case 'gather_coal': return { kind: 'node', node: chooseNode(state, npc, ['coal']) };
    case 'gather_marsh': return { kind: 'node', node: chooseNode(state, npc, ['reeds']) };
    case 'gather_herbs': return { kind: 'node', node: chooseNode(state, npc, ['herbs']) };
    case 'gather_relic': return { kind: 'node', node: chooseNode(state, npc, ['relic']) };
    case 'deliver': return { kind: 'camp', task: 'deliver' };
    case 'build_or_garden': return { kind: 'camp', task: 'build_or_garden' };
    case 'trade': return { kind: 'camp', task: 'trade' };
    case 'notice_board': return { kind: 'camp', task: 'notice_board' };
    case 'assist_ally': {
      const clinicWork = findClinicWorkForDoctor(state, npc);
      if (clinicWork) return { kind: 'clinic', reqId: clinicWork.id };
      const needy = state.npcs.filter(o => canBeRescued(state, npc, o, 40)).sort((a, b) => a.energy - b.energy)[0];
      return needy ? { kind: 'ally', ally: needy } : { kind: 'camp', task: 'eat_drink_rest' };
    }
    default: return { kind: 'camp', task: 'eat_drink_rest' };
  }
}

function refreshTools(npc) {
  npc.toolBonus = Number((Math.min(2.0, 1 + (npc.stock?.relics || 0) * 0.15) + (houseLevel(npc) >= 3 ? 0.25 : 0) + (npc.hasVault ? 0.2 : 0)).toFixed(2));
}

function canBeRescued(state, helper, other, below) {
  return other !== helper && !other.dead && other.energy < below && (other.rescuedUntil || 0) <= worldClock(state);
}

function finishRLStep(state, npc, reward, reason = '', done = false) {
  if (npc.lastFeatures && npc.lastAction) {
    learnFrom(state, npc, reward, reason, done);
  }
  // Always end the current task, even with nothing to learn from (e.g. right after Reset RL
  // or loading an old save); otherwise the character repeats a finished task forever.
  npc.pendingReward = 0; npc.pendingReason = ''; npc.action = null; npc.task = null; npc.path = []; npc.actionElapsed = 0;
  npc.seat = null; npc.rest = null;
}

function learnFrom(state, npc, reward, reason, done) {
  const samePeers = state.npcs.filter(o => o !== npc && o.lastAction === npc.lastAction).length;
  const diversity = npc.lastAction.startsWith('gather_') && samePeers === 0 ? 2 : 0;
  const total = reward + npc.pendingReward + diversity;
  learnTransition(npc.rl, npc.lastFeatures, npc.lastStateKey, npc.lastAction, total, featuresOf(state, npc),
    getValidActions(state, npc), done, state.day, reason || npc.pendingReason);
}

function selectNextRLAction(state, npc) {
  const key = encodeState(state, npc);
  const x = featuresOf(state, npc);
  const valid = getValidActions(state, npc);
  const choice = selectAction(npc.rl, x, valid);
  npc.lastStateKey = key; npc.lastFeatures = x; npc.lastAction = choice.action; npc.action = choice.action;
  npc.topChoices = choice.topChoices; npc.actionElapsed = 0; npc.path = [];
  const res = resolveActionTarget(state, npc, choice.action);
  if (res.kind === 'node' && res.node) npc.task = res.node.id;
  else if (res.kind === 'clinic') npc.task = `clinic:${res.reqId}`;
  else if (res.kind === 'ally') npc.task = `assist:${res.ally.id}`;
  else npc.task = res.task || 'eat_drink_rest';
  if (npc.task === 'eat_drink_rest') npc.rest = chooseRest(state, npc);
  if (npc.task === 'build_or_garden') {
    // Buying land: pick the plot now and walk there.
    const plan = buildPlan(state, npc);
    const budget = plan === 'plot' ? npc.coins : plan === 'second' ? npc.coins - SECOND_HOUSE.coins : 0;
    npc.plotTarget = plan === 'plot' || plan === 'second' ? bestPlot(state, npc, budget)?.id ?? null
      : plan === 'sell_main' ? npc.plotId : plan === 'sell_second' ? npc.plot2Id : null;
  }
}

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function turnToward(current, target, maxStep) {
  const diff = wrapAngle(target - current);
  if (Math.abs(diff) <= maxStep) return wrapAngle(target);
  return wrapAngle(current + Math.sign(diff) * maxStep);
}

/** A spot next to a target, a little different for every character so they don't stand on each other. */
function personalTarget(state, npc, rawTarget, radius = 1.45) {
  const baseAngle = npc.id * 2.39996 + 0.35;
  const offsets = [0, 0.55, -0.55, 1.1, -1.1, 1.75, -1.75, Math.PI];
  for (let k = 0; k < offsets.length; k++) {
    const a = baseAngle + offsets[k];
    const ox = rawTarget.x + Math.cos(a) * radius;
    const oz = rawTarget.z + Math.sin(a) * radius;
    if (canWalk(ox, oz, state)) return { x: ox, z: oz };
  }
  return rawTarget;
}

const STEER_MAGS = [0.3, 0.6, 0.95, 1.35, 1.75, 2.2, 2.7];

function rayClear(state, x, z, angle, stride) {
  const fx = Math.cos(angle), fz = Math.sin(angle);
  const d1 = Math.max(stride, 0.16);
  const d2 = Math.max(stride * 2.2, 0.48);
  const d3 = Math.max(stride * 3.5, 0.9);
  return canWalk(x + fx * d1, z + fz * d1, state) &&
    canWalk(x + fx * d2, z + fz * d2, state) &&
    canWalk(x + fx * d3, z + fz * d3, state);
}

export function canNpcStep(state, npc, x, z) {
  if (!canWalk(x, z, state)) return false;
  const diameter = NPC_HIT_RADIUS * 2;
  return !state.npcs.some(peer => peer !== npc && !peer.dead &&
    (peer.x - x) ** 2 + (peer.z - z) ** 2 < Math.min(diameter ** 2, (peer.x - npc.x) ** 2 + (peer.z - npc.z) ** 2));
}

/** Where the NPC is looking (for the first-person camera): a point it faces while working. */
function setLook(npc, x, z) {
  npc.lookX = Math.round(x * 100) / 100;
  npc.lookZ = Math.round(z * 100) / 100;
}

const LOOK_AHEAD = 4.5;

/** While walking: a point about LOOK_AHEAD ahead along the planned path (smoother than the steering heading). */
function setLookAhead(npc, target) {
  let px = npc.x, pz = npc.z, left = LOOK_AHEAD;
  for (const pt of [...npc.path, target]) {
    const seg = Math.hypot(pt.x - px, pt.z - pz);
    if (seg >= left) {
      const k = left / seg;
      setLook(npc, px + (pt.x - px) * k, pz + (pt.z - pz) * k);
      return;
    }
    left -= seg;
    px = pt.x;
    pz = pt.z;
  }
  setLook(npc, px, pz);
}

function move(state, npc, target, dt, terrain, arriveDist = 1.15) {
  const dx = target.x - npc.x, dz = target.z - npc.z;
  const gap = Math.hypot(dx, dz);
  if (gap < arriveDist) {
    npc.path = [];
    npc.moveSpeed = 0;
    return true;
  }
  const key = `${target.x.toFixed(1)}:${target.z.toFixed(1)}`;
  if (!npc.path.length || npc.targetKey !== key) {
    npc.path = findPath(state, npc.x, npc.z, target.x, target.z, npc.id * 31 + state.day);
    npc.targetKey = key;
  }
  while (npc.path.length > 1 && Math.hypot(npc.path[0].x - npc.x, npc.path[0].z - npc.z) < 1.2) npc.path.shift();
  const nextPt = npc.path[0] || target;
  setLookAhead(npc, target);
  const wx = nextPt.x - npc.x, wz = nextPt.z - npc.z, wGap = Math.hypot(wx, wz);
  if (wGap < 0.02) {
    if (npc.path.length > 1) npc.path.shift();
    npc.moveSpeed = 0;
    return gap < arriveDist + 0.1;
  }

  let steerX = wx / wGap;
  let steerZ = wz / wGap;
  let forwardYield = 1;
  const fhx = Math.cos(npc.heading), fhz = Math.sin(npc.heading);
  const peerWeight = Math.min(1, gap / 2.6);
  for (let i = 0; i < state.npcs.length; i++) {
    const peer = state.npcs[i];
    if (peer === npc) continue;
    const toPeerX = peer.x - npc.x, toPeerZ = peer.z - npc.z;
    const pd = Math.hypot(toPeerX, toPeerZ);
    if (pd > 0.01 && pd < 1.85) {
      const aheadDot = (toPeerX * fhx + toPeerZ * fhz) / pd;
      if (aheadDot > 0.35) forwardYield = Math.min(forwardYield, 0.35);
    }
    if (peerWeight > 0.05 && pd > 0.01 && pd < 2.6) {
      const push = ((2.6 - pd) / 2.6) * 0.95 * peerWeight;
      steerX -= (toPeerX / pd) * push;
      steerZ -= (toPeerZ / pd) * push;
    }
  }
  const desiredHeading = Math.atan2(steerZ, steerX);
  const prevX = npc.x, prevZ = npc.z;
  const sickMult = npc.sick ? PLAGUE_RULES.slowMult : 1;
  const floodMult = isDisasterActive(state, 'flood') && inFloodZone(npc.x, npc.z,state) && !(skillsOn(state) && npc.skill === 'reeds') ? DISASTER_DEFS.flood.slowMult : 1;
  const baseSpeed = 3.6 * terrain.speedMult * sickMult * floodMult * (state.incident.type === 'fog' ? 0.88 : 1) * (npc.energy < 20 ? 0.72 : 1) * forwardYield;

  let targetHeading = desiredHeading;
  const lookStride = Math.max(0.18, Math.min(wGap, baseSpeed * dt));
  if (!rayClear(state, npc.x, npc.z, desiredHeading, lookStride)) {
    const curSide = wrapAngle(npc.heading - desiredHeading) >= 0 ? 1 : -1;
    for (let i = 0; i < STEER_MAGS.length; i++) {
      const a1 = desiredHeading + curSide * STEER_MAGS[i];
      if (rayClear(state, npc.x, npc.z, a1, lookStride)) {
        targetHeading = a1;
        break;
      }
      const a2 = desiredHeading - curSide * STEER_MAGS[i];
      if (rayClear(state, npc.x, npc.z, a2, lookStride)) {
        targetHeading = a2;
        break;
      }
    }
  }

  const turnRate = targetHeading === desiredHeading ? 5.8 * dt : 8.2 * dt;
  npc.heading = turnToward(npc.heading, targetHeading, turnRate);
  const remainingDiff = Math.abs(wrapAngle(targetHeading - npc.heading));
  if (remainingDiff > 0.32) {
    if (npc.repathCooldown > 0) npc.repathCooldown = Math.max(0, npc.repathCooldown - dt);
    npc.moveSpeed = 0;
    return false;
  }

  const align = Math.max(0.5, Math.cos(remainingDiff));
  const stride = Math.min(wGap, baseSpeed * align * dt);
  const nx = npc.x + Math.cos(npc.heading) * stride;
  const nz = npc.z + Math.sin(npc.heading) * stride;

  if (canNpcStep(state, npc, nx, nz)) {
    npc.x = nx;
    npc.z = nz;
  } else {
    let moved = false;
    const lookTest = Math.max(stride, 0.25);
    const curSide = wrapAngle(npc.heading - desiredHeading) >= 0 ? 1 : -1;
    for (let i = 0; i < STEER_MAGS.length; i++) {
      for (const sgn of [curSide, -curSide]) {
        const candidate = npc.heading + sgn * STEER_MAGS[i];
        const sx = npc.x + Math.cos(candidate) * lookTest;
        const sz = npc.z + Math.sin(candidate) * lookTest;
        if (canNpcStep(state, npc, sx, sz)) {
          npc.heading = turnToward(npc.heading, candidate, 9.5 * dt);
          if (Math.abs(wrapAngle(candidate - npc.heading)) <= 0.32) {
            const hx = npc.x + Math.cos(npc.heading) * stride;
            const hz = npc.z + Math.sin(npc.heading) * stride;
            if (canNpcStep(state, npc, hx, hz)) {
              npc.x = hx;
              npc.z = hz;
            }
          }
          moved = true;
          break;
        }
      }
      if (moved) break;
    }
    if (!moved && (npc.repathCooldown || 0) <= 0) {
      npc.path = findPath(state, npc.x, npc.z, target.x, target.z, npc.id * 31 + state.day);
      npc.repathCooldown = 0.5;
    }
  }

  if (npc.repathCooldown > 0) npc.repathCooldown = Math.max(0, npc.repathCooldown - dt);
  const walked = Math.hypot(npc.x - prevX, npc.z - prevZ);
  npc.moveSpeed = dt > 0 ? walked / dt : 0;
  // The longer the trip away from home / a rest, the more each step costs.
  npc.tripDist = (npc.tripDist || 0) + walked;
  const easy = String(npc.task).startsWith('assist:') && hasPerk(state, npc, 'support') ? 0.5 : 1;
  const bagMult = npc.hasBag ? TRIP_RATIONS.bagFatigueMult : 1;
  const tripCost = easy * bagMult * walked * ECONOMY.tripFatigue * Math.min(ECONOMY.tripFatigueMax, npc.tripDist / (ECONOMY.tripFatigueRange * (state.mapId === 'valley' ? VALLEY_TUNING.tripFatigueScale : 1)));
  npc.energy = clampEnergy(npc, npc.energy - (dt * 0.085 + tripCost) * terrain.energyMult);
  return Math.hypot(target.x - npc.x, target.z - npc.z) < arriveDist;
}

function separateNpcs(state, dt) {
  const minSep = 2 * NPC_HIT_RADIUS;
  const maxPush = Math.min(1, dt * 8);
  const npcs = state.npcs;
  for (let i = 0; i < npcs.length; i++) {
    for (let j = i + 1; j < npcs.length; j++) {
      const a = npcs[i], b = npcs[j];
      if (a.dead || b.dead) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d >= minSep) continue;
      const angle = d > 0.001 ? Math.atan2(dz, dx) : (a.id + 1) * 1.7;
      const ux = Math.cos(angle), uz = Math.sin(angle);
      const step = Math.min(0.45, (minSep - d) * 0.52) * maxPush;
      const ax = a.x - ux * step, az = a.z - uz * step;
      if (canWalk(ax, az, state)) { a.x = ax; a.z = az; }
      const bx = b.x + ux * step, bz = b.z + uz * step;
      if (canWalk(bx, bz, state)) { b.x = bx; b.z = bz; }
    }
  }
}

function performDelivery(state, npc) {
  const item = npc.carry, qty = npc.carryAmount || 1;
  if (!item) return { reward: -2, reason: '' };
  // Everything goes into the character's OWN stock; rewards depend on what IT is short of.
  let reward = 0;
  const s = npc.stock;
  const key = item === 'relic' ? 'relics' : item;
  const before = s[key] ?? 0;
  const capacity = capacityOf(npc);
  const needWeight = PRIORITIES[state.priority]?.[item] ?? 1;
  const stockNeedBefore = encodeState(state, npc).split('|')[2];
  if (item === 'reeds') {
    const scarce = s.reeds < 4 || s.food < 4;
    s.reeds += qty; s.food += 1;
    if (scarce) reward += 10;
    else if (s.reeds < 10) reward += 3;
    if (s.food < 3) reward += 6;
  } else if (item === 'herbs') {
    s.herbs += qty;
    reward += before < 3 ? 10 : before < 8 ? 3 : 0;
  } else if (item === 'relic') {
    s.relics += qty;
    refreshTools(npc);
    reward += before < 3 ? 14 : 3;
  } else {
    s[key] = before + qty;
    if (before < 3) reward += 13;
    else if (before < 8) reward += 7;
    else if (before < 14) reward += 2;
  }
  // Nothing beyond what the store can hold is kept.
  for (const k of STOCK_KEYS) s[k] = Math.min(capacity, s[k]);
  // Bringing home what you already have plenty of is wasted time; fixing what you lack pays extra.
  if (before >= capacity) reward += REWARDS.hoarding;
  else if (before >= capacity * 0.7) reward += REWARDS.surplus;
  if (stockNeedBefore === key || (stockNeedBefore === 'food' && item === 'reeds')) reward += REWARDS.fixesNeed;
  if (needWeight > 1.2 && before < 14) reward += 5;
  if (skillsOn(state) && npc.skill === item && before < 14) reward += SKILL_ITEM_BONUS;
  if (npc.activeOrderId != null) {
    const order = state.noticeBoard?.orders?.find(o => o.id === npc.activeOrderId && o.claimedBy === npc.id);
    if (order?.want?.[key] > 0 && before < order.want[key]) reward += 3;
  }
  if (ownTrade(state, npc, item)) addMastery(state, npc, (MASTERY.points[item] || 0) * qty);
  const labels = { water: 'nước', food: 'thức ăn', wood: 'gỗ', coal: 'than & đá', reeds: 'cá & lau', herbs: 'thảo dược', relic: 'cổ vật' };
  npc.activity = `Đã cất ${labels[item] || item}`;
  npc.carry = null; npc.carryAmount = 0; npc.recover = 0.5;
  npc.tripDist = 0; // back home
  npc.tripWaterUsed = 0; npc.tripFoodUsed = 0; npc.tripHerbsUsed = 0;
  return { reward, reason: `Cất ${labels[item] || item} vào ${houseLevel(npc) >= 1 ? 'kho nhà' : 'kho riêng'}` };
}

function trySaveWithAmulet(state, npc, cause) {
  if (!npc?.hasAmulet) return false;
  npc.hasAmulet = false;
  npc.lives = Math.max(1, npc.lives || 0);
  npc.sick = null;
  clearClinicForNpc(state, npc.id);
  npc.energy = Math.max(60, npc.energy || 0);
  npc.warmth = Math.max(55, npc.warmth || 0);
  npc.rescuedUntil = worldClock(state) + RESCUE_COOLDOWN;
  const back = houseLevel(npc) >= 1 && plotOf(state, npc) ? housePos(plotOf(state, npc)) : { x: npc.spawnX, z: npc.spawnZ };
  npc.x = back.x; npc.z = back.z; npc.tripDist = 0;
  npc.tripWaterUsed = 0; npc.tripFoodUsed = 0; npc.tripHerbsUsed = 0;
  npc.recover = 2;
  npc.phase = 'work'; npc.activity = 'Bùa Hộ Mệnh cứu sống tại nhà';
  log(state, `🛡 Bùa Hộ Mệnh của ${npc.name} vỡ tan, cứu sống khỏi ${cause} (+60 sức)!`);
  finishRLStep(state, npc, -15, `Bùa Hộ Mệnh cứu khỏi ${cause}`);
  return true;
}

function killNpc(state, npc, terrain) {
  npc.death = { day: state.day, place: terrain.biome.name, cause: npc.bittenAt != null && worldClock(state) - npc.bittenAt < 30 ? 'Bị sói tấn công' : npc.pendingReason || 'Kiệt sức' };
  npc.dead = true; npc.deadFor = 0; npc.lives = 0;
  // Death ends the rebirth chain; the longest one is kept as the record.
  npc.bestRebirths = bestRebirthsOf(npc); npc.rebirths = 0; npc.rebirthWorth = 0;
  npc.energy = 0; npc.carry = null; npc.carryAmount = 0;
  npc.task = null; npc.action = null; npc.path = []; npc.phase = 'idle'; npc.moveSpeed = 0;
  npc.seat = null; npc.rest = null; npc.sick = null;
  cancelOrdersOf(state, npc);
  clearClinicForNpc(state, npc.id);
  for (const id of [npc.plotId, npc.plot2Id]) if (id != null) log(state, `Ô đất số ${id + 1} được bỏ trống.`);
  npc.plotId = null; npc.plot2Id = null;
  npc.activity = 'Đã mất';
  log(state, `☠ ${npc.name} đã mất mạng tại ${terrain.biome.name}.`);
  const gone = Object.entries(dropContributions(state, npc));
  if (gone.length) log(state, `Kho chung bỏ ${gone.map(([k, q]) => `${q} ${STOCK_NAMES[k]}`).join(', ')} mà ${npc.name} từng bán vào.`);
}

const REST_LABELS = { house: 'Nghỉ trong nhà', seat: 'Ngồi sưởi ở trung tâm', fire: 'Sưởi ở lửa trạm', outside: 'Nhóm lửa nhỏ ở rìa trại', clinic: 'Đang chờ chữa bệnh ở Trạm xá' };
const REST_WALK_LABELS = { house: 'Về nhà nghỉ', seat: 'Về ghế ở trung tâm', fire: 'Đến lửa trạm gần nhất', outside: 'Về rìa trại nghỉ', clinic: 'Đến Trạm xá chữa bệnh' };

/**
 * In a storm only a roof counts: the character's own built house or one of the centre seats (under the tent).
 * A fire in the open (outer fire, its own small fire on the edge) is put out by the rain.
 */
function stormShelter(state, npc) {
  if (atHouse(state, npc)) return true;
  const rest = npc.rest;
  return npc.task === 'eat_drink_rest' && rest?.at === 'seat' && dist(npc, rest) <= 2.5;
}

/**
 * Firewood: a character keeps the wood and coal its next house level needs and only burns what is above that,
 * unless it is freezing: once warmth falls below FUEL_RESERVE.emergencyBelow it may burn the reserve too,
 * until it is back up to FUEL_RESERVE.emergencyTo (so it does not hover at the freezing line all night).
 */
export const FUEL_RESERVE = { emergencyBelow: 30, emergencyTo: 60, warmTo: 80 };
const fuelReserve = npc => nextHouse(npc)?.cost || {};
/** Wood / coal it may burn right now (coal counts as coalWood wood). */
function burnableFuel(npc) {
  const keep = npc.fireEmergency ? {} : fuelReserve(npc);
  return Math.max(0, (npc.stock.wood || 0) - (keep.wood || 0)) + Math.max(0, (npc.stock.coal || 0) - (keep.coal || 0)) * ECONOMY.coalWood;
}
/** Burns one unit: spare wood first, then spare coal. Returns the wood-equivalent burnt (0 if nothing may burn). */
function burnOneFuel(npc) {
  const keep = npc.fireEmergency ? {} : fuelReserve(npc);
  if ((npc.stock.wood || 0) > (keep.wood || 0)) { npc.stock.wood--; return 1; }
  if ((npc.stock.coal || 0) > (keep.coal || 0)) { npc.stock.coal--; return ECONOMY.coalWood; }
  return 0;
}

/** The fire the character is sitting at right now, if any: rate, whether it burns own fuel, and how fast. */
function sittingFire(state, npc) {
  const rest = npc.rest;
  if (npc.task !== 'eat_drink_rest' || !rest || dist(npc, rest) > 2.5) return null;
  // The rain puts out fires in the open.
  if (state.incident.type === 'storm' && (rest.at === 'outside' || rest.at === 'fire')) return null;
  if (rest.at === 'seat') return { rate: CENTER_FIRE.warmthRate, own: true, fuelMult: 1 };
  // No house and no seat: a small fire of its own on the edge of the camp, weaker and hungrier for wood.
  if (rest.at === 'outside') return { rate: CENTER_FIRE.warmthRate * 0.6, own: true, fuelMult: 1.3 };
  const house = rest.at === 'house' ? houseHere(state,npc) : null;
  if (house) {
    const hearth = house.main && npc.hasHearth;
    return {
      rate: CENTER_FIRE.warmthRate * (hearth ? 1.4 : 1) * (house.level >= 4 ? 1.5 : 1),
      own: true,
      fuelMult: (hearth ? 0.75 : 1) * (house.level >= 2 ? 0.8 : 1),
    };
  }
  if (rest.at === 'fire') {
    const f = outerFires(state).find(o => o.id === rest.fireId);
    const winterFire = isDisasterActive(state, 'winter') ? DISASTER_DEFS.winter.outpostFireMult : 1;
    if (f && dist(npc, f) <= f.radius + 2.5) return { rate: f.warmthRate * ECONOMY.outpostFireMult * winterFire, own: false };
  }
  return null;
}

/** Fishers know the marsh and relic hunters know the ruins: no slower and no more tiring than home ground there. */
const TRADE_HOME_BIOME = { reeds: 'reed_marsh', relic: 'ancient_ruins' };
function stepNpc(state, npc, dt) {
  npc.houseBuildPlot = null;
  if (!canWalk(npc.x, npc.z, state)) {
    const { x, z } = npc;
    for (let r = 0.65; r < 8 && !canWalk(npc.x, npc.z, state); r += 0.65) {
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8, nx = x + r * Math.cos(a), nz = z + r * Math.sin(a);
        if (!canNpcStep(state, npc, nx, nz)) continue;
        npc.x = nx; npc.z = nz; npc.path = [];
        break;
      }
    }
  }
  const ground = getTerrainAt(npc.x, npc.z, state);
  const tradeAtHome = skillsOn(state) && TRADE_HOME_BIOME[npc.skill] === ground.biome.id;
  const terrain = tradeAtHome ? { ...ground, speedMult: 1, energyMult: 1 } : ground;
  npc.currentBiome = terrain.biome.id;
  const isNight = daylightAt(state.time) < 0.18;
  const storm = state.incident.type === 'storm';
  const fog = state.incident.type === 'fog';

  // Torch: lit with 1 wood when heading out of camp while wolves are out (keeps wolves away), put out by day.
  if (!wolvesOut(state)) npc.torch = 0;
  else if (npc.torch > 0) npc.torch = Math.max(0, npc.torch - dt);
  else if (npc.phase === 'walk' && Math.hypot(npc.x, npc.z) > TORCH.campRadius && (npc.stock?.wood || 0) >= TORCH.minWood) {
    npc.stock.wood--; npc.torch = TORCH.seconds;
  }

  stepSickness(state, npc, dt);
  if (npc.dead) return;

  // Hunger & thirst scale with activity: resting saves rations, working / hauling burns faster.
  const metab = (npc.phase === 'work' && npc.task === 'eat_drink_rest') || npc.recover > 0
    ? ACTIVITY_METABOLISM.rest
    : (npc.carry || (npc.phase === 'work' && npc.work > 0))
      ? ACTIVITY_METABOLISM.work
      : ACTIVITY_METABOLISM.walk;
  npc.hunger = clamp(npc.hunger - dt * (ECONOMY.hungerPerDay / DAY_SECONDS) * metab);
  npc.thirst = clamp(npc.thirst - dt * (ECONOMY.thirstPerDay / DAY_SECONDS) * metab * (state.incident.type === 'drought' ? 1.25 : 1));

  // Emergency field rations on the road (up to 1 water + 1 food per trip, or 3 + 3 with a crafted bag).
  if (npc.task !== 'eat_drink_rest') {
    const rCap = tripRationsCap(npc);
    if (npc.thirst < TRIP_RATIONS.triggerBelow && (npc.tripWaterUsed || 0) < rCap && (npc.stock?.water || 0) > 0) {
      npc.stock.water--;
      npc.thirst = clamp(npc.thirst + TRIP_RATIONS.waterRestore);
      npc.tripWaterUsed = (npc.tripWaterUsed || 0) + 1;
    }
    if (npc.hunger < TRIP_RATIONS.triggerBelow && (npc.tripFoodUsed || 0) < rCap) {
      if ((npc.stock?.food || 0) > 0) {
        npc.stock.food--;
        npc.hunger = clamp(npc.hunger + TRIP_RATIONS.foodRestore);
        npc.tripFoodUsed = (npc.tripFoodUsed || 0) + 1;
      } else if ((npc.stock?.reeds || 0) > 0 && hasPerk(state, npc, 'reeds')) {
        npc.stock.reeds--;
        npc.hunger = clamp(npc.hunger + TRIP_RATIONS.fishRestore);
        npc.tripFoodUsed = (npc.tripFoodUsed || 0) + 1;
      }
    }
    if (npc.warmth < TRIP_RATIONS.herbWarmBelow && (npc.tripHerbsUsed || 0) < rCap && (npc.stock?.herbs || 0) > 0) {
      npc.stock.herbs--;
      npc.warmth = clamp(npc.warmth + TRIP_RATIONS.herbWarmRestore);
      npc.energy = clampEnergy(npc, npc.energy + TRIP_RATIONS.herbEnergyRestore);
      npc.tripHerbsUsed = (npc.tripHerbsUsed || 0) + 1;
    }
  }
  if (npc.hunger === 0 || npc.thirst === 0) {
    npc.energy = clampEnergy(npc, npc.energy - dt * STARVING.drainPerSec);
    npc.pendingReward -= dt * REWARDS.starvingPerSec;
    npc.pendingReason = npc.hunger === 0 ? 'Để bụng đói lả' : 'Để khát khô họng';
  }

  // Warmth follows the air temperature (warm afternoons, cold nights) and a fire.
  // A fire only warms a character that sits down by it: a seat at the centre fire or its own house
  // both burn the character's OWN wood / coal; outer fires are free but weak.
  const fire = sittingFire(state, npc);
  // Freezing by its own fire: burn the reserved wood too, until comfortably warm again.
  // (The flag stays on between rests, so getting up and sitting down again does not reset it.)
  if (npc.warmth >= FUEL_RESERVE.emergencyTo) npc.fireEmergency = false;
  else if (fire?.own && npc.warmth < FUEL_RESERVE.emergencyBelow) npc.fireEmergency = true;
  // An own fire is only fed with spare fuel (not what the next house level needs) and only up to a comfortable warmth.
  if (fire && (!fire.own || burnableFuel(npc) > 0 || (npc.fuelUsed || 0) < 0)) { // < 0: coal already paid for
    const target = fire.own ? FUEL_RESERVE.warmTo : 100;
    const gained = Math.max(0, Math.min(target - npc.warmth, dt * fire.rate));
    npc.warmth = clamp(npc.warmth + gained);
    if (fire.own && gained > 0) {
      npc.fuelUsed = (npc.fuelUsed || 0) + (gained / ECONOMY.warmthPerWood) * fire.fuelMult;
      while (npc.fuelUsed >= 1) {
        const burnt = burnOneFuel(npc);
        if (!burnt) { npc.fuelUsed = Math.min(npc.fuelUsed, 1); break; }
        npc.fuelUsed -= burnt;
      }
    }
  } else {
    let change = (ambientTemp(state, terrain.biome.id) - ECONOMY.comfortTemp) * ECONOMY.warmthPerDegree;
    const home = atHouse(state, npc);
    if (change > 0) {
      // The sun warms, but only up to a point.
      if (npc.warmth < ECONOMY.sunWarmthCap) npc.warmth = Math.min(ECONOMY.sunWarmthCap, npc.warmth + dt * change);
    } else {
      if (home) change *= 1 - 0.2 * houseHere(state,npc).level; // walls keep the cold out
      else if (shelteredAt(state, npc.x, npc.z)) change *= ECONOMY.campChill;
      if (storm && !home) change -= ECONOMY.stormChill;
      npc.warmth = clamp(npc.warmth + dt * change);
    }
  }
  if (npc.warmth < 22) {
    npc.energy = clamp(npc.energy - dt * (storm ? 0.42 : 0.18));
    npc.pendingReward -= dt * REWARDS.coldPerSec * (storm ? 1 : isNight ? 0.6 : 0.35);
    npc.pendingReason = storm ? 'Nhiễm lạnh ngoài trời khi bão' : isNight ? 'Lạnh cóng ban đêm' : 'Bị lạnh vì thiếu lửa sưởi';
  }
  // A storm has to be sat out under a roof: its own house or a centre seat. Anywhere else costs points.
  if (storm && !stormShelter(state, npc)) {
    npc.pendingReward -= dt * REWARDS.stormExposedPerSec;
    if (npc.warmth >= 22) npc.pendingReason = 'Ở ngoài trời khi bão (phải trú trong nhà / trung tâm)';
  }
  if (terrain.inBeacon) {
    npc.pendingReward -= dt * REWARDS.beaconPerSec; npc.pendingReason = 'Đi vào vùng biển cảnh báo';
  }

  if (npc.energy <= 0.2) {
    state.exhaustions++;
    npc.lives = Math.max(0, (npc.lives ?? MAX_LIVES) - 1);
    npc.lifeRegenDays = 0;
    if (npc.lives === 0) {
      if (trySaveWithAmulet(state, npc, `kiệt sức tại ${terrain.biome.name}`)) return;
      finishRLStep(state, npc, REWARDS.death, 'Mất mạng sau nhiều lần kiệt sức', true);
      killNpc(state, npc, terrain);
      return;
    }
    log(state, `${npc.name} kiệt sức tại ${terrain.biome.name}, còn ${npc.lives} mạng!`);
    finishRLStep(state, npc, npc.lives === 1 ? REWARDS.exhaustedLastLife : REWARDS.exhausted,
      npc.lives === 1 ? 'Kiệt sức, chỉ còn 1 mạng' : 'Kiệt sức ngoài trời');
    const back = houseLevel(npc) >= 1 && plotOf(state, npc) ? housePos(plotOf(state, npc)) : { x: npc.spawnX, z: npc.spawnZ };
    npc.x = back.x; npc.z = back.z; npc.tripDist = 0;
    npc.energy = 58; npc.warmth = 78; npc.carry = null; npc.carryAmount = 0; npc.recover = 3;
    npc.phase = 'work'; npc.activity = 'Hồi phục tại trại';
    return;
  }

  if (npc.recover > 0) { npc.recover = Math.max(0, npc.recover - dt); npc.phase = 'work'; return; }
  // Stay put while a healer is actively treating this character at the clinic.
  if (npc.sick) {
    const activeReq = activeClinicRequestForPatient(state, npc.id);
    if (activeReq?.accepted) {
      const doc = findNpc(state, activeReq.doctorId);
      if (doc && !doc.dead && doc.task === `clinic:${activeReq.id}` && dist(npc, doc) <= 3.6) {
        npc.phase = 'work'; npc.moveSpeed = 0;
        npc.activity = `Đang được ${doc.name} chữa bệnh (${Math.min(100, Math.round((100 * (activeReq.progress || 0)) / CLINIC_RULES.treatSeconds))}%)`;
        return;
      }
    }
  }
  if (!npc.action) selectNextRLAction(state, npc);
  npc.actionElapsed += dt;
  const inClinic = String(npc.task || '').startsWith('clinic:') || npc.rest?.at === 'clinic';
  const timeout = npc.task === 'build_or_garden' ? WORLD_RADIUS : inClinic ? 90 : 48;
  if (npc.actionElapsed > timeout && !npc.carry) { finishRLStep(state, npc, REWARDS.timeout, 'Hết giờ hoàn thành mục tiêu'); return; }

  if (npc.task?.startsWith('clinic:')) {
    const reqId = Number(npc.task.split(':')[1]);
    const req = (state.clinicRequests || []).find(r => r.id === reqId);
    const patient = req ? findNpc(state, req.patientId) : null;
    if (!req || !patient || patient.dead || !patient.sick || !canRunClinic(state, npc)) {
      finishRLStep(state, npc, 0, 'Ca bệnh không còn cần chữa');
      return;
    }
    if (!req.accepted) {
      const res = respondClinicRequest(state, npc, req.id, true);
      if (!res.ok) { finishRLStep(state, npc, 0, 'Không thể nhận ca bệnh'); return; }
    } else if (req.doctorId !== npc.id) {
      finishRLStep(state, npc, 0, 'Ca bệnh đã có Thầy thuốc khác nhận');
      return;
    }
    // Wait at the clinic (own house), or walk over to the patient if they haven't arrived yet.
    const clinicPos = housePos(plotOf(state, npc));
    const meetTarget = dist(patient, clinicPos) <= 4.5 || npc.actionElapsed < 10 ? clinicPos : patient;
    if (dist(npc, patient) > 3.5) {
      if (!move(state, npc, meetTarget, dt, terrain, 2.2)) {
        npc.phase = 'walk';
        npc.activity = `Đến Trạm xá chữa cho ${patient.name}`;
        return;
      }
      if (dist(npc, patient) > 3.5) {
        npc.phase = 'work'; npc.moveSpeed = 0;
        npc.activity = `Chờ ${patient.name} tới Trạm xá`;
        return;
      }
    }
    npc.phase = 'work'; npc.moveSpeed = 0;
    npc.heading = turnToward(npc.heading, Math.atan2(patient.z - npc.z, patient.x - npc.x), 4.8 * dt);
    setLook(npc, patient.x, patient.z);
    req.progress = (req.progress || 0) + dt;
    npc.activity = `Chữa bệnh cho ${patient.name} (${Math.min(100, Math.round((100 * req.progress) / CLINIC_RULES.treatSeconds))}%)`;
    if (req.progress >= CLINIC_RULES.treatSeconds) {
      const earned = req.coins || 0;
      const ok = completeClinicTreatment(state, req, npc, patient);
      finishRLStep(state, npc, ok ? CLINIC_RULES.doctorBaseReward + earned * GATHER.rewardPerCoin : 0, ok ? `Chữa khỏi bệnh cho ${patient.name}` : 'Không hoàn tất ca chữa bệnh');
    }
    return;
  }

  if (npc.task?.startsWith('assist:')) {
    const ally = findNpc(state, Number(npc.task.split(':')[1]));
    if (!ally || ally.dead || ally.energy >= 55 || (ally.rescuedUntil || 0) > worldClock(state)) { finishRLStep(state, npc, 0, 'Đồng đội không còn cần giúp'); return; }
    if (!move(state, npc, ally, dt, terrain, 2.25)) { npc.phase = 'walk'; npc.activity = `Đến hỗ trợ ${ally.name}`; return; }
    npc.phase = 'work';
    npc.moveSpeed = 0;
    npc.heading = turnToward(npc.heading, Math.atan2(ally.z - npc.z, ally.x - npc.x), 4.8 * dt);
    setLook(npc, ally.x, ally.z);
    ally.energy = clampEnergy(ally, ally.energy + 30); ally.warmth = clamp(ally.warmth + 22);
    // Rescuing no longer burns rare herbs; trained rescuers don't spend food either.
    if (!(skillsOn(state) && npc.skill === 'support') && npc.stock.food > 0) npc.stock.food--;
    // The rescuer is paid with a share of the rescued character's coins (its goods stay its own), and by the village.
    const poor = !((ally.coins || 0) >= 1);
    const paid = [];
    const coinShare = Math.floor((ally.coins || 0) * RESCUE_SHARE);
    if (coinShare > 0) { ally.coins -= coinShare; npc.coins = (npc.coins || 0) + coinShare; paid.push(`${coinShare} xu`); }
    ally.rescuedUntil = worldClock(state) + RESCUE_COOLDOWN;
    const bounty = rescueBounty(state, npc, poor);
    if (bounty) paid.push(`${bounty} xu làng thưởng`);
    if (skillsOn(state) && npc.skill === 'support') addMastery(state, npc, MASTERY.rescuePoints);
    log(state, `${npc.name} cứu ${ally.name}${paid.length ? `, nhận ${paid.join(', ')}` : ''}.`);
    finishRLStep(state, npc, 18 + (coinShare > 0 ? 4 : 0) + bounty * GATHER.rewardPerCoin + (skillsOn(state) && npc.skill === 'support' ? SKILL_RESCUE_BONUS : 0), `Cứu ${ally.name}`);
    return;
  }

  const node = state.nodes.find(n => n.id === npc.task) || (String(npc.task).startsWith('home:') ? homeSource(state, npc) : null);
  if (npc.task === 'eat_drink_rest' && !npc.rest) npc.rest = chooseRest(state, npc);
  const plot = plotOf(state, npc);
  const target = node ? personalTarget(state, npc, node)
    : npc.task === 'eat_drink_rest' ? npc.rest
    : npc.task === 'trade' ? personalTarget(state, npc, marketAt(state), 1.7)
    : npc.task === 'notice_board' ? personalTarget(state, npc, noticeBoardAt(state), 1.8)
    : npc.task === 'build_or_garden' && npc.plotTarget != null ? housePos(plotsAt(state)[npc.plotTarget])
    : homeSpot(state, npc);
  if (!move(state, npc, target, dt, terrain, npc.rest?.at === 'seat' && !node ? 0.6 : 1.15)) {
    npc.phase = 'walk';
    npc.activity = node ? `Đi đến ${node.name}`
      : npc.carry ? (houseLevel(npc) >= 1 ? 'Mang về nhà' : 'Mang về kho')
      : npc.task === 'build_or_garden' ? (npc.plotTarget != null ? `Đi xem ô đất số ${npc.plotTarget + 1}` : 'Đến ô đất của mình')
      : npc.task === 'trade' ? 'Ra chợ trung tâm'
      : npc.task === 'notice_board' ? 'Đến bảng ủy thác'
      : REST_WALK_LABELS[npc.rest?.at] || 'Về nghỉ';
    return;
  }

  npc.phase = 'work';
  npc.moveSpeed = 0;
  const restFire = npc.rest?.at === 'fire' ? outerFires(state).find(f => f.id === npc.rest.fireId) : null;
  const lookAt = node || restFire || (npc.task === 'trade' ? marketAt(state) : npc.task === 'notice_board' ? noticeBoardAt(state) : null) || (plot && npc.task !== 'eat_drink_rest' || npc.rest?.at === 'house' ? plot : centerFireAt(state));
  npc.heading = turnToward(npc.heading, Math.atan2(lookAt.z - npc.z, lookAt.x - npc.x), 4.8 * dt);
  setLook(npc, lookAt.x, lookAt.z);
  if (!node) {
    if (npc.task === 'deliver') {
      const r = performDelivery(state, npc);
      finishRLStep(state, npc, r.reward, r.reason);
      return;
    }
    if (npc.task === 'trade') {
      const r = performTrade(state, npc);
      finishRLStep(state, npc, r.reward, r.reason);
      return;
    }
    if (npc.task === 'notice_board') {
      const r = performNoticeBoard(state, npc);
      finishRLStep(state, npc, r.reward, r.reason);
      return;
    }
    if (npc.task === 'build_or_garden') {
      const plan = buildPlan(state, npc);
      const target = npc.plotTarget != null ? plotsAt(state)[npc.plotTarget] : null;
      if ((plan === 'plot' || plan === 'second') && target) {
        const price = plotPrice(target.id,state);
        const extra = plan === 'second' ? SECOND_HOUSE.coins : 0;
        if ((state.mapId !== "valley" && !buildableIds.has(target.id)) || takenPlots(state).has(target.id) || npc.coins < price + extra) { finishRLStep(state, npc, REWARDS.buildNothing, `Ô đất số ${target.id + 1} không mua được nữa`); return; }
        if (plan === 'plot') {
          npc.coins -= price; npc.plotId = target.id; npc.plotPaid = price;
          log(state, `${npc.name} mua ô đất số ${target.id + 1} giá ${price} xu.`);
          finishRLStep(state, npc, 6, `Mua ô đất số ${target.id + 1}`);
          return;
        }
        if (!canBuildOnPlot(state, npc, target, 1)) { npc.activity = 'Đợi lô nhà phụ trống để xây'; return; }
        npc.houseBuildPlot = target.id;
        npc.work += dt; npc.activity = 'Dựng nhà phụ';
        if (npc.work >= HOUSE_BUILD_SECONDS) {
          npc.work = 0;
          for (const [k, v] of Object.entries(SECOND_HOUSE.cost)) npc.stock[k] -= v;
          npc.coins -= price + extra; npc.plot2Id = target.id; npc.plot2Paid = price;
          log(state, `${npc.name} mua ô đất số ${target.id + 1} và dựng nhà phụ (${price + extra} xu).`);
          finishRLStep(state, npc, SECOND_HOUSE.reward, 'Dựng nhà phụ');
        }
        return;
      }
      if (plan === 'sell_main' || plan === 'sell_second') {
        npc.work += dt; npc.activity = plan === 'sell_main' ? 'Trả lại nhà và đất' : 'Trả lại nhà phụ';
        if (npc.work >= 3) {
          npc.work = 0;
          const what = sellHouse(state, npc, plan === 'sell_main');
          finishRLStep(state, npc, what ? HOUSE_RESALE.reward : REWARDS.buildNothing, what || 'Không có nhà để trả');
        }
        return;
      }
      if (plan === 'house') {
        const next = nextHouse(npc);
        if (!canBuildOnPlot(state, npc, plot, next.level)) { npc.activity = 'Đợi khu xây trống'; return; }
        npc.houseBuildPlot = npc.plotId;
        npc.work += dt; npc.activity = `Xây ${next.name}`;
        if (npc.work >= HOUSE_BUILD_SECONDS) {
          npc.work = 0;
          for (const [k, v] of Object.entries(next.cost)) npc.stock[k] -= v;
          npc.coins -= next.coins;
          npc.shelter = next.level * 25;
          refreshTools(npc);
          log(state, `${npc.name} xây xong ${next.name} (nhà cấp ${next.level}).`);
          finishRLStep(state, npc, next.reward, `Nâng nhà lên cấp ${next.level}: ${next.name}`);
        }
        return;
      }
      if (plan === 'second_up') {
        const up = nextSecondLevel(npc);
        if (!canBuildOnPlot(state, npc, plotsAt(state)[npc.plot2Id], up.level)) { npc.activity = 'Đợi khu xây nhà phụ trống'; return; }
        npc.houseBuildPlot = npc.plot2Id;
        npc.work += dt; npc.activity = `Nâng ${up.name}`;
        if (npc.work >= HOUSE_BUILD_SECONDS) {
          npc.work = 0;
          spend(npc.stock, up.cost); npc.coins -= up.coins; npc.house2Level = up.level;
          log(state, `${npc.name} nâng nhà phụ lên cấp ${up.level}.`);
          finishRLStep(state, npc, up.reward, `Nâng nhà phụ lên cấp ${up.level}`);
        }
        return;
      }
      if (plan === 'rebirth') {
        npc.work += dt; npc.activity = 'Chuẩn bị chuyển sinh';
        if (npc.work >= REBIRTH.workSeconds) {
          npc.work = 0;
          finishRLStep(state, npc, REBIRTH.reward, 'Xây xong tất cả, chuyển sinh');
          rebirthNpc(state, npc);
        }
        return;
      }
      if (plan === 'hearth') {
        npc.work += dt; npc.activity = 'Xây bếp đá trong nhà';
        if (npc.work >= 4) { npc.work = 0; spend(npc.stock, CRAFT_COSTS.hearth); npc.hasHearth = true; log(state, `${npc.name} dựng xong Bếp đá!`); finishRLStep(state, npc, 18, 'Xây bếp đá trong nhà'); }
        return;
      }
      if (plan === 'garden') {
        npc.work += dt; npc.activity = 'Trồng vườn cạnh nhà';
        if (npc.work >= 3.5) { npc.work = 0; spend(npc.stock, CRAFT_COSTS.garden); npc.hasGarden = true; log(state, `${npc.name} trồng xong vườn rau.`); finishRLStep(state, npc, 15, 'Trồng vườn'); }
        return;
      }
      if (plan === 'bag') {
        npc.work += dt; npc.activity = 'Đan túi hành trang';
        if (npc.work >= 3) { npc.work = 0; spend(npc.stock, CRAFT_COSTS.bag); npc.hasBag = true; log(state, `🎒 ${npc.name} làm xong Túi hành trang (mang được 3 phần nước, thức ăn & thảo dược đi đường).`); finishRLStep(state, npc, 12, 'Làm túi hành trang'); }
        return;
      }
      if (plan === 'amulet') {
        npc.work += dt; npc.activity = 'Chế tạo Bùa Hộ Mệnh';
        if (npc.work >= 3.5) { npc.work = 0; spend(npc.stock, CRAFT_COSTS.amulet); npc.hasAmulet = true; refreshTools(npc); log(state, `🛡 ${npc.name} chế tạo xong Bùa Hộ Mệnh (tự vỡ để cứu 1 lần mất mạng cuối)!`); finishRLStep(state, npc, 18, 'Chế tạo Bùa Hộ Mệnh'); }
        return;
      }
      if (plan === 'vault') {
        npc.work += dt; npc.activity = 'Dựng Bảo Tháp Giữ Kho';
        if (npc.work >= 4.5) { npc.work = 0; spend(npc.stock, CRAFT_COSTS.vault); npc.hasVault = true; refreshTools(npc); log(state, `🗿 ${npc.name} dựng xong Bảo Tháp Giữ Kho (giảm 50% hỏng đồ, chống Lũ Lụt, +20% tốc độ làm việc)!`); finishRLStep(state, npc, 22, 'Dựng Bảo Tháp Giữ Kho'); }
        return;
      }
      finishRLStep(state, npc, REWARDS.buildNothing, plot ? 'Không đủ vật liệu / xu để xây' : 'Không đủ xu mua đất'); return;
    }

    const tired = npc.energy < Math.min(52, maxEnergyOf(npc) - 18) || npc.warmth < 50;
    const hungry = npc.hunger < 52 || npc.thirst < 52;
    if (npc.task === 'eat_drink_rest') {
      if (npc.thirst < 65 && npc.stock.water > 0) { npc.stock.water--; npc.thirst = clamp(npc.thirst + ECONOMY.mealWater); }
      if (npc.hunger < 65 && npc.stock.food > 0) { npc.stock.food--; npc.hunger = clamp(npc.hunger + ECONOMY.mealFood); }
      if (npc.hunger < 65 && npc.stock.food === 0 && npc.stock.reeds > 0 && hasPerk(state, npc, 'reeds')) { npc.stock.reeds--; npc.hunger = clamp(npc.hunger + FISH_MEAL); }
      // Herbs are reserved for house level 3, rescues, and curing plague (no longer burnt for stamina or tea).
      // Woodcutters turn spare wood into coal (up to two batches a rest).
      for (let i = 0; i < 2 && npc.stock.wood >= keepAmount(npc, 'wood') + 2 && npc.stock.coal < keepAmount(npc, 'coal'); i++) craft(state, npc, 'coal');
    }
    // Hungry with an empty store, or cold with no fuel: sitting at camp does not fix anything.
    const stillHungry = npc.hunger < 40 || npc.thirst < 40 || (npc.warmth < 35 && fuelUnits(npc.stock) === 0);
    const wasLow = tired || (hungry && !stillHungry);
    const restAt = npc.rest?.at || 'outside';
    npc.tripDist = 0;
    npc.tripWaterUsed = 0; npc.tripFoodUsed = 0; npc.tripHerbsUsed = 0;
    if (restAt === 'clinic') {
      const req = activeClinicRequestForPatient(state, npc.id);
      if (!npc.sick || !req?.accepted) {
        finishRLStep(state, npc, npc.sick ? 0 : 6, npc.sick ? 'Rời Trạm xá' : 'Đã khỏi bệnh tại Trạm xá');
        return;
      }
      npc.energy = clampEnergy(npc, npc.energy + dt * 8);
      npc.activity = `Chữa bệnh tại Trạm xá (${Math.min(100, Math.round((100 * (req.progress || 0)) / CLINIC_RULES.treatSeconds))}%)`;
      return;
    }
    // Rent for a centre seat, paid on sitting down (centre closed or no coins: move to the edge).
    if (restAt === 'seat' && !npc.rest.paid) {
      const rent = seatRent(state);
      if (centerOpen(state) && npc.coins >= rent) { npc.coins -= rent; npc.rest.paid = true; state.market.taken += rent; }
      else { npc.seat = null; npc.rest = { at: 'outside', ...rimSpot(state, npc) }; return; }
    }
    const starving = npc.hunger === 0 || npc.thirst === 0;
    npc.energy = clampEnergy(npc, npc.energy + dt * (starving ? STARVING.restRegen : 1) * (restAt === 'house' ? 12 + (houseLevel(npc) >= 2 ? 5 : 0) : restAt === 'outside' ? 8 : 10));
    // Staying in at night / in fog is a sensible choice: one long stay, no penalty.
    // Also when its store already has enough of everything: nothing useful is left to fetch.
    const stockedUp = encodeState(state, npc).split('|')[2] === 'balanced';
    const shelterTime = !storm && (isNight || fog || stockedUp) && !wasLow;
    const roofed = storm && stormShelter(state, npc);
    npc.activity = storm ? (roofed ? 'Trú bão & sưởi ấm' : 'Chịu bão ngoài trời, lửa bị dập') : shelterTime ? (isNight ? (restAt === 'house' ? 'Ngủ đêm trong nhà' : 'Trú đêm') : stockedUp ? 'Nghỉ ngơi · kho đã đủ' : 'Tránh sương mù') : REST_LABELS[restAt];
    const minStay = storm ? 5.0 : wasLow ? 1.2 : shelterTime ? 18 : 4.5;
    const ready = npc.energy >= Math.min(80, maxEnergyOf(npc) - 2) && npc.warmth >= 75 && npc.actionElapsed >= minStay;
    if (!ready && npc.actionElapsed < 14) return;
    if (shelterTime) {
      if (npc.actionElapsed < minStay) return;
      finishRLStep(state, npc, 0, isNight ? 'Trú đêm an toàn' : stockedUp ? 'Kho đã đủ, nghỉ ngơi' : 'Tránh sương mù');
      return;
    }
    if (!wasLow && !storm) npc.recover = 1.2;
    if (stillHungry && !storm) { finishRLStep(state, npc, REWARDS.restNoFood, npc.warmth < 35 && fuelUnits(npc.stock) === 0 ? 'Lạnh mà kho hết củi' : 'Đói mà kho không còn đồ ăn / nước'); return; }
    if (storm && !roofed) { finishRLStep(state, npc, REWARDS.stormNoShelter, 'Trú bão ngoài trời, không có mái che'); return; }
    finishRLStep(state, npc, wasLow || storm ? 12 : REWARDS.restWhenHealthy, storm ? (restAt === 'house' ? 'Trú bão trong nhà' : 'Trú bão ở trung tâm') : wasLow ? 'Nghỉ hồi sức' : 'Nghỉ khi sung sức');
    return;
  }

  if (!canUseNode(state, npc, node)) { finishRLStep(state, npc, 0, `${node.name} dành riêng cho nghề khác`); return; }
  if (node.kind === 'water' && isPolluted(state, node.id)) { finishRLStep(state, npc, REWARDS.pollutedWater, `${node.name} đang bị ô nhiễm`); return; }
  const burntWoodSalvage = node.kind === 'wood' && isWildfireNode(state, node.id) && hasPerk(state, npc, 'wood');
  if (node.amount < 1 && !burntWoodSalvage) { finishRLStep(state, npc, REWARDS.nodeEmpty, `${node.name} đã bị hái hết`); return; }
  npc.work += dt * (npc.toolBonus || 1);
  npc.activity = burntWoodSalvage ? 'Chặt gỗ cháy xém trong rừng cháy' : (ACTION_LABELS[npc.action] || 'Thu thập');
  if (npc.work < gatherTime(state, npc, node.kind)) return;
  npc.work = 0;
  if (!burntWoodSalvage && (node.private || node.kind !== 'water' || state.incident.type === 'drought')) node.amount = Math.max(0, node.amount - 1);
  npc.carry = node.kind; npc.carryAmount = (node.yield || 1) + (houseLevel(npc) >= 3 ? 1 : 0);
  // Fishers bring two fish per catch (the trap loses one, as for anyone).
  if (node.kind === 'reeds' && ownTrade(state, npc, 'reeds')) npc.carryAmount++;
  if (ownTrade(state, npc, node.kind) && Math.random() < masteryInfo(npc).extra) npc.carryAmount++;
  npc.energy = clampEnergy(npc, npc.energy - 2);
  npc.gatherCounts = npc.gatherCounts || {};
  npc.gatherCounts[node.kind] = (npc.gatherCounts[node.kind] || 0) + 1;
  const stockKey = node.kind === 'relic' ? 'relics' : node.kind;
  const gatherBonus = ((npc.stock[stockKey] ?? 0) < 6 ? 6 : 0) + gatherReward(node.kind);
  finishRLStep(state, npc, gatherBonus, `Thu được ${node.name.toLowerCase()}`);
  npc.lastStateKey = encodeState(state, npc);
  npc.lastFeatures = featuresOf(state, npc);
  npc.lastAction = 'deliver'; npc.action = 'deliver'; npc.task = 'deliver';
}

/**
 * Goods that sell for more take longer to gather and are worth more reward:
 * time = 3 s x sqrt(value / 3) (water 3 s, food / wood 3.9 s, coal / herbs 4.9 s, relics 7.7 s),
 * reward = 0.6 x value (water +1.8, food / wood +3, coal / herbs +4.8, relics +12).
 */
export const GATHER = { baseSeconds: 3, baseValue: 3, rewardPerCoin: 0.6 };
const valueOfKind = kind => COIN_VALUE[kind === 'relic' ? 'relics' : kind] || GATHER.baseValue;
export const gatherSeconds = kind => GATHER.baseSeconds * Math.sqrt(valueOfKind(kind) / GATHER.baseValue);
export const gatherReward = kind => Math.round(valueOfKind(kind) * GATHER.rewardPerCoin * 10) / 10;

// ---------- wolves ----------
function nearestWolf(state, npc) {
  let best = null;
  for (const w of state.wolves || []) {
    if (w.mode === 'den') continue;
    const d = Math.hypot(w.x - npc.x, w.z - npc.z);
    if (!best || d < best.d) best = { w, d };
  }
  return best;
}

/** Whether a point is protected: near a built house or a fire. */
function wolfSafeSpot(state, x, z) {
  if (Math.hypot(x, z) < WOLF.campSafe) return true;
  for (const f of firesAt(state)) if (Math.hypot(x - f.x, z - f.z) < f.radius + WOLF.fireSafe) return true;
  for (const n of state.npcs) {
    if (n.dead) continue;
    for (const h of ownHouses(state,n)) {
      if (h.level < 1) continue;
      const pos = housePos(h.plot);
      if (Math.hypot(x - pos.x, z - pos.z) < WOLF.houseSafe) return true;
    }
  }
  return false;
}

/** A wolf only goes for a character that is alone, without a torch, out in its territory. */
function wolfCanHunt(state, w, prey) {
  if (state.calm) return false; // làng tập sự (hướng dẫn): sói chỉ đi dạo, không săn
  if (!prey || prey.dead || prey.torch > 0) return false;
  const den = WOLF_DENS[w.den];
  if (Math.hypot(prey.x - den.x, prey.z - den.z) > WOLF.range + 6) return false;
  if (wolfSafeSpot(state, prey.x, prey.z)) return false;
  for (const o of state.npcs) {
    if (o === prey || o.dead) continue;
    if (Math.hypot(o.x - prey.x, o.z - prey.z) < WOLF.groupRadius) return false; // safety in numbers
    if (o.torch > 0 && Math.hypot(o.x - prey.x, o.z - prey.z) < WOLF.torchRadius) return false;
  }
  return true;
}

function pickWander(den) {
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * (WOLF.range - 6);
    const x = den.x + Math.cos(a) * r, z = den.z + Math.sin(a) * r;
    if (canWalk(x, z, null) && Math.hypot(x, z) > WOLF.campSafe + 2) return { x, z };
  }
  return { x: den.x, z: den.z };
}

/** Straight-line steering (wolves stay in open wild ground), sidestepping obstacles. */
function moveWolf(state, w, goal, speed, dt) {
  w.moveSpeed = 0;
  if (!goal) return;
  const gap = Math.hypot(goal.x - w.x, goal.z - w.z);
  if (gap < 0.6) return;
  const want = Math.atan2(goal.z - w.z, goal.x - w.x);
  const step = Math.min(gap, speed * dt);
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
    const h = want + turn;
    const nx = w.x + Math.cos(h) * step, nz = w.z + Math.sin(h) * step;
    if (!canWalk(nx, nz, state) || Math.hypot(nx, nz) < WOLF.campSafe - 2) continue;
    w.x = nx; w.z = nz;
    w.heading = turnToward(w.heading, h, 9 * dt);
    w.moveSpeed = speed;
    return;
  }
  w.wander = null; // stuck: pick somewhere else
}

function wolfBite(state, w, prey) {
  prey.energy = clamp(prey.energy - WOLF.bite);
  prey.warmth = clamp(prey.warmth - 6);
  const lost = prey.carry ? ', rơi mất đồ đang mang' : '';
  prey.carry = null; prey.carryAmount = 0;
  prey.bittenAt = worldClock(state);
  log(state, `🐺 Sói tấn công ${prey.name} ở ${getBiomeAt(prey.x, prey.z, state).name}${lost}!`);
  if (!(prey.id === 0 && state.controlled)) finishRLStep(state, prey, REWARDS.wolfBite, 'Bị sói tấn công khi đi một mình');
  w.mode = 'roam'; w.target = null; w.cooldown = WOLF.cooldown;
  w.wander = { x: WOLF_DENS[w.den].x, z: WOLF_DENS[w.den].z };
}

function stepWolves(state, dt) {
  if (!Array.isArray(state.wolves) || state.wolves.length !== WOLF_DENS.length) state.wolves = makeWolves();
  const out = wolvesOut(state);
  for (const w of state.wolves) {
    const den = WOLF_DENS[w.den];
    w.cooldown = Math.max(0, (w.cooldown || 0) - dt);
    if (!out) {
      // Daytime: back to the den to sleep.
      w.target = null;
      if (Math.hypot(w.x - den.x, w.z - den.z) < 1) { w.mode = 'den'; w.moveSpeed = 0; continue; }
      w.mode = 'roam';
      moveWolf(state, w, den, WOLF.roamSpeed * 1.4, dt);
      continue;
    }
    if (w.mode === 'chase') {
      const prey = findNpc(state, w.target);
      w.chaseFor += dt;
      if (!wolfCanHunt(state, w, prey) || w.chaseFor > WOLF.chaseMax) {
        w.mode = 'roam'; w.target = null; w.cooldown = Math.max(w.cooldown, 10); w.wander = null;
      } else if (Math.hypot(prey.x - w.x, prey.z - w.z) < 1.3) {
        wolfBite(state, w, prey);
        continue;
      } else {
        moveWolf(state, w, prey, WOLF.chaseSpeed, dt);
        continue;
      }
    }
    w.mode = 'roam';
    if (!w.cooldown) {
      let prey = null, best = WOLF.sight;
      for (const n of state.npcs) {
        const d = Math.hypot(n.x - w.x, n.z - w.z);
        if (d < best && wolfCanHunt(state, w, n)) { best = d; prey = n; }
      }
      if (prey) {
        w.mode = 'chase'; w.target = prey.id; w.chaseFor = 0;
        moveWolf(state, w, prey, WOLF.chaseSpeed, dt);
        continue;
      }
    }
    if (!w.wander || Math.hypot(w.wander.x - w.x, w.wander.z - w.z) < 1) w.wander = pickWander(den);
    moveWolf(state, w, w.wander, WOLF.roamSpeed, dt);
  }
}

/** Whether the character got ready for an incident that was forecast. */
function preparedFor(state, npc, type) {
  if (type === 'storm') return houseLevel(npc) >= 1 ? fuelUnits(npc.stock) >= 2 : (npc.coins || 0) >= SEAT_RENT.night && centerOpen(state);
  if (type === 'drought') return npc.stock.water >= 4;
  if (type === 'fog') return shelteredAt(state, npc.x, npc.z);
  return null;
}

export function stepGame(state, dt) {
  if (state.finished || dt <= 0) return;
  dt = Math.min(dt, 0.25);
  state.time += dt;

  if (state.incident.type !== 'none') {
    state.incident.remaining -= dt;
    if (state.incident.remaining <= 0) {
      const survived = state.incident.type;
      triggerIncident(state, 'none');
      if (survived === 'storm' && !isDisasterActive(state, 'flood') && Math.random() < DISASTER_DEFS.flood.afterStormChance) {
        triggerDisaster(state, 'flood');
      }
      for (const npc of state.npcs) {
        if (npc.dead) continue;
        npc.pendingReward += npc.energy > 30 ? REWARDS.incidentSurvived : REWARDS.incidentSurvivedWeak;
        npc.pendingReason = `Vượt qua ${INCIDENT_DEFS[survived]?.name || 'biến cố'}`;
      }
    }
  } else if (!state.calm) { // làng tập sự: không tự có biến cố (hướng dẫn tự bật biến cố mẫu)
    state.incident.cooldown -= dt;
    // Signs come first: the next incident is picked early and announced (random, never the same twice in a row).
    if (!state.forecast && state.incident.cooldown <= FORECAST_LEAD) {
      const options = INCIDENT_TYPES.filter(t => t !== state.lastIncident);
      const type = options[Math.floor(Math.random() * options.length)];
      state.forecast = { type };
      log(state, `Dấu hiệu: ${forecastText(state.forecast)}.`);
    }
    if (state.incident.cooldown <= 0) {
      const f = state.forecast;
      triggerIncident(state, f.type, undefined, { warned: true });
    }
  }

  stepDisasters(state, dt);

  // Spots grow back slowly all the time (lakes only refill during a drought).
  const drought = state.incident.type === 'drought';
  const blight = isDisasterActive(state, 'blight');
  const flood = isDisasterActive(state, 'flood');
  const alive = aliveCount(state);
  for (const node of state.nodes) {
    const scale = popScale(state, node.kind, alive);
    let rate = node.kind === 'water' ? (drought ? 3 : 0) : node.rate * scale * specialistBonus(state, node.kind);
    if (blight && node.kind === 'food') rate *= DISASTER_DEFS.blight.foodMult;
    if (node.kind === 'wood' && isWildfireNode(state, node.id)) rate = 0;
    else if (node.kind === 'wood' && isRegrowthNode(state, node.id)) rate *= DISASTER_DEFS.wildfire.regrowthMult;
    if (flood && node.id === 'marsh_catch') rate *= DISASTER_DEFS.flood.fishMult;
    const max = nodeMax(state, node, scale);
    if (rate > 0 && node.amount < max) node.amount = Math.min(max, node.amount + (rate * dt) / DAY_SECONDS);
  }
  for (const n of state.npcs) {
    const src = n.dead ? null : homeSource(state, n);
    const mult = src && blight && src.kind === 'food' ? DISASTER_DEFS.blight.masterGardenMult : 1;
    if (src && src.amount < src.maximum) src.amount = Math.min(src.maximum, src.amount + (src.perDay * mult * dt) / DAY_SECONDS);
  }
  if (!state.pollution) state.pollution = {};
  for (const id of Object.keys(state.pollution)) {
    state.pollution[id] -= dt;
    if (state.pollution[id] <= 0) {
      delete state.pollution[id];
      log(state, `${state.nodes.find(n => n.id === id)?.name || 'Hồ'} đã sạch trở lại.`);
    }
  }

  for (const [i, npc] of state.npcs.entries()) {
    if (npc.dead) { npc.deadFor = (npc.deadFor || 0) + dt; continue; }
    if (i !== 0 || !state.controlled) stepNpc(state, npc, dt);
  }
  // Anyone who died comes back after a while as a new person (no memory, no belongings). A player's
  // character does too, keeping its trade, even with nobody logged in; its owner may bring it back
  // sooner with a trade of its choice (revivePlayerAgent).
  for (const dead of state.npcs.filter(n => n.dead && n.deadFor >= VILLAGER_RESPAWN_AFTER)) {
    if (dead.ownerId == null) respawnVillager(state, dead);
    else revivePlayerAgent(state, dead.ownerId);
  }
  if (!state.finished && state.npcs.length && state.npcs.every(n => n.dead)) {
    state.finished = true; state.outcome = 'Không còn ai sống sót.';
    log(state, state.outcome);
    return;
  }
  separateNpcs(state, dt);
  stepWolves(state, dt);
  stepNoticeBoard(state);
  stepClinic(state);

  if (state.controlled) {
    const player = state.npcs[0];
    player.currentBiome = getBiomeAt(player.x, player.z, state).id;
    if (dist(player, state.mapId==='valley' ? valleyHearth : {x:0,z:2}) < 8.5) {
      if (player.thirst < 45 && player.stock.water > 0) { player.stock.water--; player.thirst = clamp(player.thirst + 62); }
      if (player.hunger < 45 && player.stock.food > 0) { player.stock.food--; player.hunger = clamp(player.hunger + 64); }
      if (player.energy < 35) player.energy = clamp(player.energy + dt * 8);
      player.warmth = clamp(player.warmth + dt * 16);
    } else {
      const fireSpot = firesAt(state).find(f => dist(player, f) <= f.radius + 1.5);
      if (fireSpot) player.warmth = clamp(player.warmth + dt * fireSpot.warmthRate);
      else if (state.incident.type === 'storm') player.warmth = clamp(player.warmth - dt * 2.6);
    }
  }

  if (state.time < DAY_SECONDS) return;
  state.time -= DAY_SECONDS;
  state.day++;
  // Bad luck: each clean lake may get polluted for 1-2 days, both lakes at once too.
  for (const id of WATER_NODE_IDS) {
    if (isPolluted(state, id)) continue;
    if (Math.random() < ECONOMY.pollutionChance) {
      state.pollution[id] = DAY_SECONDS * (1 + Math.random());
      log(state, `${state.nodes.find(n => n.id === id)?.name} bị ô nhiễm! Phải lấy nước ở hồ khác.`);
      for (const n of state.npcs) if (n.task === id) n.path = [];
    }
  }
  // Each character burns its own fuel overnight and is judged on how it starts the day.
  for (const n of state.npcs) {
    if (n.dead) continue;
    if ((n.lives ?? MAX_LIVES) < MAX_LIVES && ++n.lifeRegenDays >= LIFE_REGEN_DAYS) {
      n.lives++; n.lifeRegenDays = 0;
      log(state, `${n.name} hồi lại 1 mạng (${n.lives}/${MAX_LIVES}).`);
    }
    // The garden needs a bucket of water to give a harvest.
    const capacity = capacityOf(n);
    // It only picks what the character keeps for itself (half its store); the rest is left on the plants.
    const gardenKeep = Math.min(capacity, keepAmount(n, 'food'));
    if (n.hasGarden && n.stock.water > 0 && n.stock.food < gardenKeep) {
      n.stock.water--;
      const rawHarvest = 4 + Math.min(3, n.stock.relics);
      const harvestMult = isDisasterActive(state, 'blight')
        ? (hasPerk(state, n, 'food') ? DISASTER_DEFS.blight.masterGardenMult : DISASTER_DEFS.blight.foodMult)
        : 1;
      n.stock.food = Math.min(gardenKeep, n.stock.food + Math.max(1, Math.round(rawHarvest * harvestMult)));
    }
    // Every dawn part of what is kept goes bad (water goes stale, food rots, wood gets damp).
    const keepReward = spoilReward(n);
    if (keepReward) {
      n.pendingReward += keepReward;
      if (keepReward < 0) n.pendingReason = `Giữ quá nhiều đồ, hỏng ~${spoilValue(n).toFixed(1)} xu (mức ${spoilAllowance(n)})`;
    }
    spoilStock(state, n);
    // Tools made from relics wear out.
    if (n.stock.relics > 0 && state.day % ECONOMY.relicWearDays === 0) {
      n.stock.relics--;
      refreshTools(n);
    }
    // Keeping the night fire going (a house with a bed & stove, or a hearth, saves fuel in storms).
    const nightFuel = state.incident.type === 'storm' && !n.hasHearth && houseLevel(n) < 2 ? 2 : 1;
    let cold = false;
    if (n.stock.coal >= 1 && n.hasHearth) n.stock.coal--;
    else if (n.stock.wood >= nightFuel) n.stock.wood -= nightFuel;
    else { n.stock.wood = 0; n.energy = clamp(n.energy - 10); n.warmth = clamp(n.warmth - 20); cold = true; }
    // Grandmaster rescuers get a daily village stipend (guaranteed floor even if the fund is empty).
    if (skillsOn(state) && n.skill === 'support' && masteryRank(n) >= GRANDMASTER_RANK) {
      const fund = ensureBank(state);
      const fromFund = Math.min(RESCUE_BOUNTY.grandmasterDailyPay, Math.floor(fund.coins));
      fund.coins -= fromFund;
      const stipend = Math.max(fromFund, RESCUE_BOUNTY.grandmasterDailyFloor);
      n.coins = (n.coins || 0) + stipend;
    }
    if (n.id === 0 && state.controlled) continue;
    if (cold) { n.pendingReward += REWARDS.noFuelNight; n.pendingReason = 'Hết củi sưởi qua đêm'; }
    if (n.energy < 30 || n.hunger < 25 || n.thirst < 25) { n.pendingReward += REWARDS.weakAtDawn; n.pendingReason = 'Kiệt quệ khi trời sáng'; }
    else n.pendingReward += REWARDS.healthyAtDawn;
  }
  // Everyday sporadic sickness outside a plague (lower rate; cold/hungry/wet villagers catch it more easily).
  if (!isDisasterActive(state, 'plague')) {
    const living = state.npcs.filter(n => !n.dead);
    const maxSporadic = Math.max(1, Math.ceil(living.length * SPORADIC_SICK.maxActiveRatio));
    let activeSick = living.filter(n => n.sick).length;
    for (const n of living) {
      if (activeSick >= maxSporadic) break;
      if (n.sick) continue;
      const stressed = n.warmth < 35 || n.hunger < 40 || state.incident?.type === 'storm' || isDisasterActive(state, 'winter') || isDisasterActive(state, 'flood');
      const p = SPORADIC_SICK.dailyChancePerNpc * (stressed ? SPORADIC_SICK.coldHungryMult : 1);
      if (Math.random() < p) {
        n.sick = { remaining: PLAGUE_RULES.fatalAfter, selfCureLeft: 0 };
        n.energy = Math.min(n.energy, PLAGUE_RULES.maxEnergy);
        ensureClinicRequest(state, n);
        activeSick++;
        log(state, `🤒 ${n.name} bị cảm bệnh (có thể tự uống 3 thảo dược hoặc tới 🏥 Trạm xá).`);
      }
    }
  }
  if (state.market) {
    // The centre store slowly loses everyday goods (water evaporates, food and wood rot).
    for (const [k, rate] of Object.entries(MARKET_DECAY)) takeFromStore(state.market, k, Math.floor((state.market.stock[k] || 0) * rate));
    const bought = [];
    let merchantPaid = 0;
    for (const k of STOCK_KEYS) {
      if (k === 'water') continue;
      const qty = k === 'relics'
        ? ((state.market.stock[k] || 0) > MERCHANT.relicKeep ? Math.ceil(((state.market.stock[k] || 0) - MERCHANT.relicKeep) * MERCHANT.relicShare) : 0)
        : (() => {
            const extra = (state.market.stock[k] || 0) - MARKET_CAP[k] * MERCHANT.above;
            return extra > 0 ? Math.ceil(extra * MERCHANT.share) : 0;
          })();
      if (!qty) continue;
      takeFromStore(state.market, k, qty);
      merchantPaid += qty * COIN_VALUE[k] * MERCHANT.pay;
      bought.push(`${qty} ${STOCK_NAMES[k]}`);
    }
    if (bought.length) {
      ensureBank(state).coins += Math.round(merchantPaid);
      log(state, `🐎 Thương lái mua ${bought.join(', ')} ở chợ, trả ${Math.round(merchantPaid)} xu vào quỹ làng.`);
    }
    // House tax.
    for (const n of state.npcs) {
      if (n.dead) continue;
      const tax = HOUSE_TAX * (houseLevel(n) + house2Level(n));
      if (!tax || (n.coins || 0) < HOUSE_TAX_FREE_BELOW) continue; // too poor: no tax today
      const paid = Math.min(tax, Math.floor(n.coins || 0));
      n.coins = (n.coins || 0) - paid; ensureBank(state).coins += paid; // into the village fund
      if (paid < tax) { n.pendingReward += REWARDS.taxUnpaid; n.pendingReason = `Thiếu ${tax - paid} xu thuế nhà`; }
    }
    settleRanking(state);
    // Open two days, closed the third: everyone sitting at the centre has to move.
    if (!centerOpen(state)) {
      for (const n of state.npcs) if (n.seat != null) { n.seat = null; n.rest = null; }
      log(state, `Hôm nay trung tâm đóng cửa (chợ và ghế nghỉ), mở lại ngày ${state.day + 1}.`);
    }
  }
  if (state.day === 8 && !state.milestone7) {
    state.milestone7 = true;
    state.outcome = state.npcs.some(n => n.shelter >= 100)
      ? 'Cột mốc 7 ngày hoàn tất! Nhóm đã dựng xong nơi trú và tiếp tục thích nghi sinh tồn.'
      : 'Qua 7 ngày sinh tồn! Tiếp tục huấn luyện RL thích nghi các vùng đất mới.';
    log(state, state.outcome);
  } else {
    log(state, 'Một ngày mới bắt đầu.');
  }
}

export function interact(state) {
  const npc = state.npcs[0];
  if (!state.controlled || state.finished) return '';
  const nearest = state.nodes
    .filter(node => node.kind !== 'garden')
    .sort((a, b) => dist(npc, a) - dist(npc, b))[0];

  if (npc.carry && dist(npc, { x: 0, z: 2 }) < 9.0) {
    const res = performDelivery(state, npc);
    return `An Kha: ${res.reason}.`;
  }
  if (!npc.carry && nearest && dist(npc, nearest) < 6.0 && (nearest.amount > 0 || (nearest.kind === 'water' && state.incident.type !== 'drought'))) {
    if (nearest.kind !== 'water' || state.incident.type === 'drought') {
      nearest.amount = Math.max(0, nearest.amount - 1);
    }
    npc.carry = nearest.kind;
    npc.carryAmount = nearest.yield || 1;
    return `An Kha lấy từ ${nearest.name}. Mang về trại.`;
  }
  if (dist(npc, { x: 0, z: 2 }) < 9.0) return 'Đến gần nguồn tài nguyên ở các vùng để lấy.';
  return 'Đến gần nguồn tài nguyên hoặc trở về kho.';
}
