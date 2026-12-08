// Procedural 3D scene builder for the expanded multi-biome map "Thung Lũng Rừng Ánh Sáng · Đa Vùng"
// Visual references: assets/map-references/ (01-biomes-terrains, 02-weather-climates, 03-village-structures, 04-architecture-wireframes)
// Reuses Mindstead's character models & ground textures; merges static vertex-colored batches for low draw calls.
import * as T from 'ben-three';
import { makeCourier } from '../lake-model/character.mjs';
import { makePhuc, makeLanh, makeMoc } from '../lake-model/ben-suong-models.mjs';
import {
  PLAY_RADIUS,
  SOUTH_SHORELINE_Z,
  TRAILS,
  COLLIDERS,
  ENCOUNTERS,
  ANCHORS,
} from '../../shared/forest-glade.mjs';

export const scene = new T.Group();
scene.name = 'Thung Lũng Rừng Ánh Sáng · Đa Vùng';

let seed = 41827;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + (b - a) * rnd();
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const TAU = Math.PI * 2;
const UP = new T.Vector3(0, 1, 0);

// Shared base geometries
const BOX = new T.BoxGeometry(1, 1, 1);
const ICO0 = new T.IcosahedronGeometry(1, 0);
const ICO1 = new T.IcosahedronGeometry(1, 1);
const CYL = new T.CylinderGeometry(1, 1, 1, 8);
const TAPER = new T.CylinderGeometry(0.72, 1, 1, 8);
const CONE = new T.ConeGeometry(1, 1, 7);

function makeBladeGeo() {
  const g = new T.BufferGeometry();
  const v = [
    -0.14, 0, 0,
     0.14, 0, 0,
    -0.09, 0.52, 0.05,
     0.09, 0.52, 0.05,
     0.0,  1.0,  0.16,
  ];
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 0, 2, 1, 1, 2, 3, 2, 4, 3]);
  g.computeVertexNormals();
  return g;
}
const BLADE = makeBladeGeo();

function makePineBoughGeo(lobes = 8) {
  const v = [], idx = [];
  for (let k = 0; k < lobes; k++) {
    const a = (k / lobes) * TAU;
    const da = (TAU / lobes) * 0.52;
    const r = 0.92 + 0.08 * Math.cos(k * 2.3);
    const pt = (rad, y, ang) => [rad * Math.cos(ang), y, rad * Math.sin(ang)];
    const pts = [pt(0.06, 1.0, a), pt(0.65, 0.34, a - da), pt(r, -0.08, a), pt(0.68, 0.30, a + da)];
    const base = v.length / 3;
    for (const p of pts) v.push(...p);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const PINE_TIER = makePineBoughGeo(8);

function mergeColored(parts) {
  const v = [], n = [], c = [], idx = [];
  const m = new T.Matrix4(), nm = new T.Matrix3();
  const pos = new T.Vector3(), norm = new T.Vector3();
  const q = new T.Quaternion(), e = new T.Euler(), sc = new T.Vector3(), tr = new T.Vector3();
  const col = new T.Color();
  for (const p of parts) {
    const g = p.geo;
    if (p.quat) q.copy(p.quat);
    else { e.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ'); q.setFromEuler(e); }
    tr.set(p.x || 0, p.y || 0, p.z || 0);
    sc.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    m.compose(tr, q, sc);
    nm.getNormalMatrix(m);
    col.setHex(p.color);
    const pa = g.attributes.position, na = g.attributes.normal, base = v.length / 3;
    for (let i = 0; i < pa.count; i++) {
      pos.fromBufferAttribute(pa, i).applyMatrix4(m);
      v.push(pos.x, pos.y, pos.z);
      if (na) {
        norm.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
        n.push(norm.x, norm.y, norm.z);
      } else {
        n.push(0, 1, 0);
      }
      c.push(col.r, col.g, col.b);
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    } else {
      for (let i = 0; i < pa.count; i++) idx.push(base + i);
    }
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  out.setIndex(idx);
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

// Local transform helper for assembling multi-part buildings cleanly at any (ox, oz, ry)
function localTransformer(ox, oz, ry = 0) {
  const cos = Math.cos(ry), sin = Math.sin(ry);
  const toWorld = (lx, ly, lz) => [ox + lx * cos + lz * sin, ly, oz - lx * sin + lz * cos];
  return {
    box: (list, color, lx, ly, lz, sx, sy, sz, rx = 0, lry = 0, rz = 0) => {
      const [wx, wy, wz] = toWorld(lx, ly, lz);
      list.push({ geo: BOX, color, x: wx, y: wy, z: wz, sx, sy, sz, rx, ry: ry + lry, rz });
    },
    cyl: (list, color, lx, ly, lz, r, h, rx = 0, lry = 0, rz = 0, geo = CYL) => {
      const [wx, wy, wz] = toWorld(lx, ly, lz);
      list.push({ geo, color, x: wx, y: wy, z: wz, sx: r, sy: h, sz: r, rx, ry: ry + lry, rz });
    },
    rock: (list, color, lx, ly, lz, sx, sy, sz, lry = 0) => {
      const [wx, wy, wz] = toWorld(lx, ly, lz);
      list.push({ geo: ICO0, color, x: wx, y: wy, z: wz, sx, sy, sz, ry: ry + lry });
    },
    beam: (list, color, a, b, rTop, rBot = rTop) => {
      const wa = toWorld(...a), wb = toWorld(...b);
      pushBeam(list, color, wa, wb, rTop, rBot);
    },
  };
}

function pushBeam(list, color, a, b, rTop, rBot = rTop) {
  const va = new T.Vector3(...a), vb = new T.Vector3(...b);
  const d = vb.clone().sub(va);
  const len = d.length();
  if (len < 1e-4) return;
  const quat = new T.Quaternion().setFromUnitVectors(UP, d.normalize());
  list.push({
    geo: Math.abs(rTop - rBot) > 0.01 ? TAPER : CYL,
    color,
    x: (a[0] + b[0]) / 2,
    y: (a[1] + b[1]) / 2,
    z: (a[2] + b[2]) / 2,
    sx: rBot,
    sy: len,
    sz: rBot,
    quat,
  });
}

// Materials
const matVertexFlat = new T.MeshStandardMaterial({
  name: 'ForestVertexFlat',
  vertexColors: true,
  roughness: 0.9,
  flatShading: true,
  side: T.DoubleSide,
});
const matHouseGlow = new T.MeshStandardMaterial({
  name: 'HouseGlowWindows',
  vertexColors: true,
  roughness: 0.45,
  emissive: new T.Color(0xffb84d),
  emissiveIntensity: 0.16,
  flatShading: true,
});
const matMeadow = new T.MeshStandardMaterial({
  name: 'MeadowGrass',
  color: 0xb7e888,
  roughness: 0.94,
});
matMeadow.userData.texture = 'grass-detail.png';

const matEarth = new T.MeshStandardMaterial({
  name: 'TrailEarth',
  color: 0xd8be90,
  roughness: 0.94,
  side: T.DoubleSide,
});
matEarth.userData.texture = 'earth-detail.png';

const matFlame = new T.MeshStandardMaterial({
  name: 'EmissiveFlame',
  color: 0xffa325,
  roughness: 0.4,
});
matFlame.userData.unlit = true;

const matBlueFlame = new T.MeshStandardMaterial({
  name: 'EmissiveBlueFlame',
  color: 0x7ce8ff,
  roughness: 0.35,
});
matBlueFlame.userData.unlit = true;

const matSeal = new T.MeshStandardMaterial({
  name: 'ArchSealGlow',
  color: 0x5be7e2,
  roughness: 0.35,
});
matSeal.userData.unlit = true;

// Unified low-poly palette across all biomes & reference sheets
const PAL = {
  // Sunlit core
  birchBark: 0xeeede6, birchStripe: 0x45413e, oakBark: 0x6f5138, pineBark: 0x7b5a3c,
  birchLeaves: [0xc6a83e, 0xd8bd4c, 0xa89639, 0xe2ca5e],
  crimsonLeaves: [0xd94a4d, 0xea6967, 0xc33940, 0xf2857e],
  spruceLeaves: [0x88c444, 0xa6da52, 0x6ba638, 0xbfe460],
  springLeaves: [0x5fc252, 0x7ad666, 0x4aa442, 0x93e276],
  shrubGreens: [0x46b345, 0x5bc952, 0x389c3b, 0x70d861],
  grassGreens: [0x55be49, 0x6fd158, 0x45a73e, 0x88dc66],
  paleRocks: [0xdbe3dd, 0xc8d4cd, 0xeaf1ec, 0xb7c6be],
  archStone: [0xebf2ed, 0xdce6e0, 0xcbd8d1],
  blueFlowers: [0x2cb7ff, 0x5cd6ff],
  purpleFlowers: [0xa855f7, 0xc77dff],
  creamFlowers: [0xfff1a1, 0xfde047],
  // Architecture (from Guildhouse, Manor, Watermill, Timber Tavern, Pine Village references)
  plaster: 0xe6dac2, plasterShade: 0xd4c4a6,
  stoneWall: 0x7d828a, stoneDark: 0x5f646c,
  timber: 0x7c4c2b, darkWood: 0x52341f, lightWood: 0xc18c4a,
  roofRed: 0xb24336, roofRedDark: 0x8d3228, roofGoldTrim: 0xd19442,
  cloth: 0xefe3c8, clothShade: 0xdac8a3,
  stallStripeA: 0xcf563d, stallStripeB: 0xf2d7a4,
  stallBlue: 0x4a6984,
  windowWarm: 0xffd57e,
  flagWhite: 0xf6f3e8,
  charcoal: 0x3b3938,
  // Biome palettes
  winterSnow: [0xf2f7fa, 0xe0ecf2, 0xcfdde6],
  winterCliff: [0x464f57, 0x5c6670],
  winterPine: [0x436a4e, 0x527d5c],
  mapleLeaves: [0xe67e22, 0xf39c12, 0xd35400, 0xf5b041],
  riverWater: [0x48b9c7, 0x64ced6, 0x8de2e6],
  seaWater: 0x38afc4,
  palmFrond: [0x5ab846, 0x72cf56, 0x459938],
  sandCoast: 0xeed598,
  desertSand: 0xdc8c4c,
  mesaRed: [0xc46936, 0xd97d43, 0xa85227],
  cactusGreen: [0x5e9c46, 0x70b052],
  ruinMoss: [0x889982, 0x6f826c, 0x9ead98],
  horizon1: 0x8fcfcb, horizon2: 0xa7dfdc, horizon3: 0xc2eeec,
};

// 1. Flat Ground Plane, Biome Ground Tints, Water Pools & Dirt Trails (strictly on y = 0)
const groundGroup = new T.Group();
groundGroup.name = 'Ground_And_Trails';
scene.add(groundGroup);

const yard = new T.PlaneGeometry(380, 380);
yard.rotateX(-Math.PI / 2);
const uvAttr = yard.attributes.uv;
for (let i = 0; i < uvAttr.count; i++) uvAttr.setXY(i, uvAttr.getX(i) * 42, uvAttr.getY(i) * 42);
const groundMesh = new T.Mesh(yard, matMeadow);
groundMesh.name = 'FlatGroundPlane';
groundGroup.add(groundMesh);

// Biome ground color patches & water pools (merged into one flat vertex-colored mesh on y = 0.015)
const biomeGroundParts = [];
function addGroundDisc(cx, cz, radius, color, y = 0.012, sx = 1, sz = 1) {
  biomeGroundParts.push({
    geo: CYL,
    color,
    x: cx,
    y,
    z: cz,
    sx: radius * sx,
    sy: 0.008,
    sz: radius * sz,
  });
}

// Biome regions evenly distributed around the sunlit center
addGroundDisc(0, -64, 31, 0xeef6fa, 0.012, 1.05, 0.92); // Winter snowfield
addGroundDisc(56, -32, 26, 0xd8bf6a, 0.012, 1.08, 0.96); // Maple autumn meadow
addGroundDisc(56, 32, 26, 0x75c65f, 0.012, 1.05, 1.0); // Watermill lush bank
addGroundDisc(0, 62, 27, PAL.sandCoast, 0.012, 1.35, 0.72); // Southern sandy coast
addGroundDisc(-56, 32, 27, PAL.desertSand, 0.012, 1.08, 0.98); // Red desert
addGroundDisc(-56, -32, 24, 0x8ea78e, 0.012, 1.0, 1.0); // Ancient ruins mossy clearing

// Non-walkable stylized water features (ice pond, river pool, desert oasis, southern sea)
addGroundDisc(12.0, -66.0, 4.9, 0x9be2f5, 0.021, 1.05, 0.9); // Frozen winter pond
addGroundDisc(68.5, 24.5, 5.9, PAL.riverWater[0], 0.021, 1.08, 0.95); // Watermill pool
addGroundDisc(65.0, 30.2, 2.2, PAL.riverWater[1], 0.020, 1.4, 2.2); // Mill channel
addGroundDisc(-60.5, 22.5, 4.5, 0x3ec2b8, 0.021, 1.1, 0.92); // Desert oasis pool
biomeGroundParts.push({
  geo: BOX,
  color: PAL.seaWater,
  x: 0,
  y: 0.015,
  z: 112,
  sx: 260,
  sy: 0.02,
  sz: 72, // starts cleanly at z = 76 (SOUTH_SHORELINE_Z)
});
const biomeGroundMesh = new T.Mesh(mergeColored(biomeGroundParts), matVertexFlat);
biomeGroundMesh.name = 'Biome_Ground_Tints';
groundGroup.add(biomeGroundMesh);

// Trails & plazas
const sampledRoadPoints = [];
function buildRibbon(points, halfWidth) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal');
  const steps = points.length * 14;
  const v = [], uv = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    sampledRoadPoints.push([p.x, p.z, halfWidth + 0.55]);
    const wobble = 1 + 0.07 * Math.sin(i * 0.7) + 0.04 * Math.cos(i * 1.9);
    for (const side of [-1, 1]) {
      const w = side * halfWidth * wobble;
      const x = p.x + tan.z * w;
      const z = p.z - tan.x * w;
      v.push(x, 0.027, z);
      uv.push(x / 8, z / 8);
    }
    if (i > 0) {
      const j = i * 2;
      idx.push(j - 2, j, j - 1, j, j + 1, j - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new T.Mesh(g, matEarth);
}

for (const tr of TRAILS) {
  const m = buildRibbon(tr.points, tr.width * 0.5);
  m.name = tr.id;
  groundGroup.add(m);
}

for (const [name, cx, cz, rx, rz] of [
  ['VillagePlazaEarth', 0, 26.5, 11.5, 8.8],
  ['ArchEarthPatch', 0, -24.5, 5.4, 4.2],
  ['WinterEarthPatch', -2, -61.5, 7.5, 5.8],
  ['MapleEarthPatch', 54.5, -32.5, 7.2, 6.2],
  ['MillEarthPatch', 54.0, 32.5, 7.5, 6.2],
  ['CoastEarthPatch', 0, 62.5, 8.2, 5.5],
  ['DesertEarthPatch', -54.5, 31.5, 7.2, 6.0],
]) {
  const disc = new T.CircleGeometry(1, 32);
  disc.rotateX(-Math.PI / 2);
  const m = new T.Mesh(disc, matEarth);
  m.name = name;
  m.position.set(cx, 0.025, cz);
  m.scale.set(rx, 1, rz);
  groundGroup.add(m);
  sampledRoadPoints.push([cx, cz, Math.max(rx, rz) * 0.85]);
}

function onRoadOrCollider(x, z, pad = 0.45) {
  if (z > SOUTH_SHORELINE_Z - 1.5) return true;
  for (const [rx, rz, rw] of sampledRoadPoints) {
    if ((x - rx) ** 2 + (z - rz) ** 2 < (rw + pad) ** 2) return true;
  }
  for (const c of COLLIDERS) {
    if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true;
  }
  return false;
}

// Mesh part batches
const buildingParts = [];
const windowGlowParts = [];
const archAndRocksParts = [];
const treeParts = [];
const floraParts = [];

// 2. Modular Architectural Builders (from references 03 & 04)
function addPitchedRoof(tf, parts, lx, baseY, lz, w, d, h, ridgeAlongX = true, roofCol = PAL.roofRed, snowCap = false) {
  const span = ridgeAlongX ? d : w;
  const len = ridgeAlongX ? w : d;
  const slope = Math.atan2(h, span * 0.5);
  const panelLen = Math.hypot(span * 0.55, h);
  for (const s of [-1, 1]) {
    if (ridgeAlongX) {
      tf.box(parts, s < 0 ? roofCol : PAL.roofRedDark, lx, baseY + h * 0.48, lz + s * span * 0.26, len + 0.45, 0.16, panelLen, s * slope, 0, 0);
      if (snowCap) tf.box(parts, PAL.winterSnow[0], lx, baseY + h * 0.56, lz + s * span * 0.25, len + 0.5, 0.12, panelLen * 0.96, s * slope, 0, 0);
    } else {
      tf.box(parts, s < 0 ? roofCol : PAL.roofRedDark, lx + s * span * 0.26, baseY + h * 0.48, lz, panelLen, 0.16, len + 0.45, 0, 0, -s * slope);
      if (snowCap) tf.box(parts, PAL.winterSnow[0], lx + s * span * 0.25, baseY + h * 0.56, lz, panelLen * 0.96, 0.12, len + 0.5, 0, 0, -s * slope);
    }
  }
  // Wooden ridge beam with flared eave tips
  if (ridgeAlongX) {
    tf.box(parts, PAL.lightWood, lx, baseY + h + 0.05, lz, len + 0.65, 0.2, 0.22);
  } else {
    tf.box(parts, PAL.lightWood, lx, baseY + h + 0.05, lz, 0.22, 0.2, len + 0.65);
  }
}

function addHalfTimberBlock(tf, parts, glowParts, lx, baseY, lz, w, h, d, wallCol = PAL.plaster, trimCol = PAL.timber) {
  tf.box(parts, wallCol, lx, baseY + h * 0.5, lz, w, h, d);
  // Corner timber posts & horizontal girdle beams
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      tf.box(parts, trimCol, lx + sx * w * 0.49, baseY + h * 0.5, lz + sz * d * 0.49, 0.22, h, 0.22);
    }
  }
  tf.box(parts, trimCol, lx, baseY + h - 0.1, lz, w + 0.16, 0.22, d + 0.16);
  // Glowing windows on front/back & sides
  for (const sz of [-1, 1]) {
    tf.box(glowParts, PAL.windowWarm, lx - w * 0.22, baseY + h * 0.52, lz + sz * (d * 0.5 + 0.04), 0.55, 0.68, 0.08);
    tf.box(glowParts, PAL.windowWarm, lx + w * 0.22, baseY + h * 0.52, lz + sz * (d * 0.5 + 0.04), 0.55, 0.68, 0.08);
  }
}

function addVillageFence(tf, parts, x0, z0, x1, z1, posts = 5) {
  const dx = x1 - x0, dz = z1 - z0;
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    tf.box(parts, PAL.timber, x0 + dx * t, 0.48, z0 + dz * t, 0.14, 0.96, 0.14);
  }
  tf.beam(parts, PAL.lightWood, [x0, 0.72, z0], [x1, 0.72, z1], 0.05);
  tf.beam(parts, PAL.lightWood, [x0, 0.36, z0], [x1, 0.36, z1], 0.05);
}

function addCrateAndBarrel(tf, parts, lx, lz) {
  tf.box(parts, PAL.darkWood, lx, 0.35, lz, 0.72, 0.7, 0.72);
  tf.box(parts, PAL.lightWood, lx, 0.72, lz, 0.76, 0.08, 0.76);
  tf.cyl(parts, PAL.timber, lx + 0.72, 0.38, lz + 0.2, 0.28, 0.76);
  tf.cyl(parts, PAL.stoneDark, lx + 0.72, 0.58, lz + 0.2, 0.295, 0.07);
}

function addMarketStall(parts, ox, oz, ry = 0, stripe = PAL.stallStripeA) {
  const tf = localTransformer(ox, oz, ry);
  tf.box(parts, PAL.timber, 0, 0.48, 0, 2.2, 0.96, 1.15);
  for (const sx of [-1, 1]) {
    tf.beam(parts, PAL.darkWood, [sx * 1.05, 0, -0.52], [sx * 1.05, 2.1, -0.52], 0.07);
    tf.beam(parts, PAL.darkWood, [sx * 1.05, 0, 0.52], [sx * 1.05, 1.85, 0.52], 0.07);
  }
  for (let i = 0; i < 5; i++) {
    tf.box(parts, i % 2 === 0 ? stripe : PAL.stallStripeB, -0.9 + i * 0.45, 2.02, 0, 0.46, 0.08, 1.48, 0.22, 0, 0);
  }
  addCrateAndBarrel(tf, parts, 1.4, 0.2);
}

function addWoodenCart(tf, parts, lx, lz, lry = 0) {
  const c = Math.cos(lry), s = Math.sin(lry);
  const px = (x, z) => lx + x * c + z * s, pz = (x, z) => lz - x * s + z * c;
  tf.box(parts, PAL.timber, lx, 0.52, lz, 1.65, 0.45, 1.05, 0, lry, 0);
  tf.box(parts, PAL.darkWood, px(-1.1, -0.3), 0.44, pz(-1.1, -0.3), 0.95, 0.09, 0.09, 0, lry, 0);
  tf.box(parts, PAL.darkWood, px(-1.1, 0.3), 0.44, pz(-1.1, 0.3), 0.95, 0.09, 0.09, 0, lry, 0);
  for (const side of [-1, 1]) {
    tf.cyl(parts, PAL.darkWood, px(0.1, side * 0.62), 0.42, pz(0.1, side * 0.62), 0.42, 0.14, Math.PI / 2, lry, 0);
  }
}

// Landmark 1: Village Guildhouse & Watchtower (stylized-guildhouse-day-front / night-lighting)
function addGuildhouseAndTower(parts, glowParts, ox, oz, ry) {
  const tf = localTransformer(ox, oz, ry);
  // Stone plinth
  tf.box(parts, PAL.stoneWall, 0, 0.35, 0, 7.6, 0.7, 5.4);
  // Main Hall + Side Wing
  addHalfTimberBlock(tf, parts, glowParts, -0.8, 0.7, 0.3, 4.6, 2.7, 3.8);
  addPitchedRoof(tf, parts, -0.8, 3.4, 0.3, 4.8, 4.0, 2.2, true);
  addHalfTimberBlock(tf, parts, glowParts, 2.2, 0.7, -0.4, 2.8, 2.4, 3.0);
  addPitchedRoof(tf, parts, 2.2, 3.1, -0.4, 3.0, 3.2, 1.7, false);
  // Tall Watchtower Belfry
  tf.box(parts, PAL.stoneWall, 0.2, 3.1, -1.3, 2.1, 4.8, 2.1);
  tf.box(parts, PAL.timber, 0.2, 6.2, -1.3, 2.35, 1.5, 2.35);
  tf.box(glowParts, PAL.windowWarm, 0.2, 6.2, -1.3, 2.42, 0.95, 1.4);
  tf.box(glowParts, PAL.windowWarm, 0.2, 6.2, -1.3, 1.4, 0.95, 2.42);
  tf.box(parts, PAL.roofRed, 0.2, 7.8, -1.3, 2.2, 1.9, 2.2, 0, Math.PI / 4, 0);
  tf.beam(parts, PAL.darkWood, [0.2, 8.7, -1.3], [0.2, 9.7, -1.3], 0.05);
  tf.box(parts, PAL.flagWhite, 0.65, 9.45, -1.3, 0.85, 0.45, 0.05);
  // Chimney + Entrance door + Notice Board
  tf.box(parts, PAL.stoneDark, -2.2, 4.6, 0.8, 0.65, 2.5, 0.65);
  tf.box(parts, PAL.darkWood, -0.8, 1.45, 2.22, 0.95, 1.5, 0.14);
  tf.box(parts, PAL.stoneDark, -0.8, 0.35, 2.75, 1.5, 0.7, 1.0);
  // Wooden cart & barrels out front
  addWoodenCart(tf, parts, 3.1, 2.3, 0.4);
  addCrateAndBarrel(tf, parts, -3.5, 2.2);
}

// Landmark 2: Half-Timber Manor / Cottage / L-House / Tavern variants (wireframe & village refs)
function addHalfTimberHouse(parts, glowParts, { x, z, ry = 0, variant = 'cottage' }) {
  const tf = localTransformer(x, z, ry);
  if (variant === 'manor') {
    tf.box(parts, PAL.stoneWall, 0, 0.32, 0, 6.8, 0.64, 5.0);
    addHalfTimberBlock(tf, parts, glowParts, 0, 0.64, 0, 6.2, 2.2, 4.4);
    addHalfTimberBlock(tf, parts, glowParts, 0, 2.84, 0, 6.4, 2.1, 4.6);
    addPitchedRoof(tf, parts, 0, 4.94, 0, 6.6, 4.8, 2.4, true);
    // Front wooden balcony + chimney + fence
    tf.box(parts, PAL.timber, 0, 2.85, 2.7, 2.6, 0.16, 1.1);
    tf.beam(parts, PAL.darkWood, [-1.1, 0, 3.15], [-1.1, 2.85, 3.15], 0.11);
    tf.beam(parts, PAL.darkWood, [1.1, 0, 3.15], [1.1, 2.85, 3.15], 0.11);
    tf.box(parts, PAL.stoneDark, -2.0, 5.4, -0.8, 0.7, 3.2, 0.7);
    tf.box(parts, PAL.darkWood, 0, 1.35, 2.22, 0.9, 1.45, 0.12);
    addVillageFence(tf, parts, -3.6, 3.5, -1.6, 3.5, 3);
    addVillageFence(tf, parts, 1.6, 3.5, 3.6, 3.5, 3);
    addCrateAndBarrel(tf, parts, 2.8, 2.4);
  } else if (variant === 'l_house') {
    tf.box(parts, PAL.stoneWall, -0.5, 0.28, 0, 5.6, 0.56, 3.6);
    tf.box(parts, PAL.stoneWall, 1.3, 0.28, 1.2, 3.0, 0.56, 3.6);
    addHalfTimberBlock(tf, parts, glowParts, -0.5, 0.56, 0, 5.2, 2.2, 3.2);
    addHalfTimberBlock(tf, parts, glowParts, 1.3, 0.56, 1.2, 2.6, 2.2, 3.2);
    addPitchedRoof(tf, parts, -0.5, 2.76, 0, 5.4, 3.4, 1.85, true);
    addPitchedRoof(tf, parts, 1.3, 2.76, 1.2, 2.8, 3.4, 1.75, false);
    addVillageFence(tf, parts, -3.2, 2.6, -0.5, 2.6, 4);
    addCrateAndBarrel(tf, parts, -2.6, 2.0);
  } else if (variant === 'tavern') {
    tf.box(parts, PAL.stoneWall, 0, 0.3, 0, 5.8, 0.6, 4.4);
    addHalfTimberBlock(tf, parts, glowParts, 0, 0.6, 0, 5.4, 2.2, 3.9, PAL.lightWood, PAL.darkWood);
    addHalfTimberBlock(tf, parts, glowParts, 0, 2.8, 0, 5.5, 1.9, 4.0, PAL.plaster, PAL.timber);
    addPitchedRoof(tf, parts, 0, 4.7, 0, 5.7, 4.2, 2.2, true);
    tf.box(parts, PAL.stoneDark, 1.8, 5.2, -0.6, 0.65, 2.8, 0.65);
    addCrateAndBarrel(tf, parts, -2.5, 2.4);
  } else {
    // Small 1-story cottage
    tf.box(parts, PAL.stoneWall, 0, 0.25, 0, 4.2, 0.5, 3.6);
    addHalfTimberBlock(tf, parts, glowParts, 0, 0.5, 0, 3.8, 2.1, 3.2);
    addPitchedRoof(tf, parts, 0, 2.6, 0, 4.0, 3.4, 1.95, false);
    tf.box(parts, PAL.stoneDark, -1.1, 3.3, -0.6, 0.55, 2.2, 0.55);
    tf.box(parts, PAL.darkWood, 0, 1.15, 1.62, 0.8, 1.3, 0.12);
    addVillageFence(tf, parts, -2.4, 2.3, 2.4, 2.3, 6);
    addCrateAndBarrel(tf, parts, 1.8, 1.9);
  }
}

function addVillageWell(parts, ox, oz) {
  const tf = localTransformer(ox, oz, 0.2);
  tf.cyl(parts, PAL.stoneWall, 0, 0.45, 0, 0.95, 0.9);
  tf.cyl(parts, PAL.riverWater[0], 0, 0.85, 0, 0.75, 0.12);
  for (const s of [-1, 1]) tf.beam(parts, PAL.timber, [s * 0.85, 0.8, 0], [s * 0.85, 2.1, 0], 0.08);
  addPitchedRoof(tf, parts, 0, 2.0, 0, 2.0, 1.6, 0.75, true, PAL.timber);
}

// Landmark 3: Watermill House + separate animated waterwheel group (watermill references)
function addWatermillHouse(parts, glowParts, ox, oz, ry) {
  const tf = localTransformer(ox, oz, ry);
  tf.box(parts, PAL.stoneWall, 0, 0.42, 0, 5.2, 0.84, 5.0);
  addHalfTimberBlock(tf, parts, glowParts, 0, 0.84, 0, 4.6, 2.2, 4.4);
  addHalfTimberBlock(tf, parts, glowParts, 0, 3.04, 0, 4.6, 2.0, 4.4);
  addPitchedRoof(tf, parts, 0, 5.04, 0, 4.8, 4.6, 2.4, false);
  // Riverside wooden deck platform
  tf.box(parts, PAL.timber, 2.8, 0.65, -0.8, 3.4, 0.22, 6.2);
  for (const sx of [1.4, 4.2]) for (const sz of [-3.6, 2.0]) tf.beam(parts, PAL.darkWood, [sx, 0, sz], [sx, 0.65, sz], 0.11);
  // Clay amphora jars & striped stall next to mill
  tf.cyl(parts, PAL.roofRed, 1.8, 1.1, 1.5, 0.22, 0.65);
  tf.cyl(parts, PAL.roofRed, 2.3, 1.05, 1.5, 0.19, 0.55);
  addMarketStall(parts, ox - 5.2, oz - 1.2, ry + 0.35, PAL.stallStripeA);
}

// Animated waterwheel node placed beside the Watermill riverside channel
const watermillWheel = new T.Group();
watermillWheel.name = 'watermill_wheel';
watermillWheel.position.set(65.0, 1.45, 30.2);
{
  const wheelParts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    wheelParts.push({
      geo: BOX,
      color: PAL.timber,
      x: 0,
      y: Math.sin(a) * 0.72,
      z: Math.cos(a) * 0.72,
      sx: 0.72,
      sy: 0.12,
      sz: 1.48,
      rx: -a,
    });
    wheelParts.push({
      geo: BOX,
      color: PAL.darkWood,
      x: 0,
      y: Math.sin(a) * 1.42,
      z: Math.cos(a) * 1.42,
      sx: 0.88,
      sy: 0.32,
      sz: 0.12,
      rx: -a,
    });
  }
  wheelParts.push({ geo: CYL, color: PAL.stoneDark, x: 0, y: 0, z: 0, sx: 0.25, sy: 1.15, sz: 0.25, rz: Math.PI / 2 });
  const wMesh = new T.Mesh(mergeColored(wheelParts), matVertexFlat);
  wMesh.name = 'watermill_wheel_mesh';
  watermillWheel.add(wMesh);
}
scene.add(watermillWheel);

// Landmark 4: Maple Outpost Watchtower + Red-Roofed Timber Cabin (forest-outpost-watchtower-camp.jpg)
function addMapleOutpost(parts, glowParts, cabinX, cabinZ, towerX, towerZ, ry) {
  addHalfTimberHouse(parts, glowParts, { x: cabinX, z: cabinZ, ry, variant: 'cottage' });
  const tf = localTransformer(towerX, towerZ, 0.25);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) tf.beam(parts, PAL.darkWood, [sx * 1.15, 0, sz * 1.15], [sx * 1.0, 5.4, sz * 1.0], 0.12);
  for (const y of [1.8, 3.6, 5.2]) tf.box(parts, PAL.timber, 0, y, 0, 2.5, 0.16, 2.5);
  // Diagonal scaffold braces
  tf.beam(parts, PAL.timber, [-1.1, 0.3, 1.1], [1.0, 1.8, 1.1], 0.08);
  tf.beam(parts, PAL.timber, [1.0, 2.0, -1.0], [-1.0, 3.6, -1.0], 0.08);
  // Firewood log pile + white fieldstone low wall
  for (let i = 0; i < 4; i++) tf.cyl(parts, PAL.pineBark, -2.5 + i * 0.35, 0.22, 1.6, 0.16, 1.4, Math.PI / 2);
  for (let i = 0; i < 6; i++) tf.rock(parts, PAL.paleRocks[i % 3], -3.5 + i * 0.85, 0.25, 2.9, 0.42, 0.34, 0.38, i);
}

// Landmark 5: Winter Stone Outpost (snow-capped)
function addWinterStoneOutpost(parts, glowParts, ox, oz, ry) {
  const tf = localTransformer(ox, oz, ry);
  tf.box(parts, PAL.stoneDark, 0, 0.35, 0, 5.0, 0.7, 4.4);
  addHalfTimberBlock(tf, parts, glowParts, 0, 0.7, 0, 4.4, 2.3, 3.8, PAL.stoneWall, PAL.darkWood);
  addPitchedRoof(tf, parts, 0, 3.0, 0, 4.7, 4.0, 2.1, true, PAL.roofRedDark, true);
  tf.box(parts, PAL.stoneDark, -1.4, 3.7, -0.7, 0.65, 2.6, 0.65);
  tf.box(parts, PAL.winterSnow[0], -1.4, 5.05, -0.7, 0.75, 0.16, 0.75);
}

// Landmark 6: Desert Oasis Adobe Outpost
function addDesertOutpost(parts, glowParts, ox, oz, ry) {
  const tf = localTransformer(ox, oz, ry);
  tf.box(parts, 0xc87d44, 0, 1.35, 0, 4.6, 2.7, 4.0);
  tf.box(parts, 0xe09b5c, 0, 2.8, 0, 4.9, 0.28, 4.3);
  for (const sx of [-1.8, -0.6, 0.6, 1.8]) tf.cyl(parts, PAL.timber, sx, 2.65, 2.15, 0.09, 0.6, Math.PI / 2);
  tf.box(parts, PAL.stallStripeB, 0, 2.15, 2.7, 4.4, 0.08, 1.7, 0.28, 0, 0);
  tf.box(glowParts, PAL.windowWarm, -1.1, 1.5, 2.03, 0.6, 0.7, 0.08);
  tf.box(glowParts, PAL.windowWarm, 1.1, 1.5, 2.03, 0.6, 0.7, 0.08);
  addCrateAndBarrel(tf, parts, 2.2, 2.2);
}

// Assemble all buildings & village props
addGuildhouseAndTower(buildingParts, windowGlowParts, -13.5, 29.5, 0.55);
addHalfTimberHouse(buildingParts, windowGlowParts, { x: 14.0, z: 29.0, ry: -0.5, variant: 'manor' });
addHalfTimberHouse(buildingParts, windowGlowParts, { x: -16.5, z: 15.5, ry: 0.75, variant: 'l_house' });
addHalfTimberHouse(buildingParts, windowGlowParts, { x: 16.5, z: 15.5, ry: -0.75, variant: 'cottage' });
addVillageWell(buildingParts, -4.8, 33.0);

addWinterStoneOutpost(buildingParts, windowGlowParts, -9.5, -65.0, 0.45);
addMapleOutpost(buildingParts, windowGlowParts, 63.0, -36.0, 55.5, -39.5, -2.35);
addWatermillHouse(buildingParts, windowGlowParts, 63.0, 36.0, -0.6);
addHalfTimberHouse(buildingParts, windowGlowParts, { x: 11.5, z: 66.5, ry: -2.4, variant: 'tavern' });
addMarketStall(buildingParts, -9.5, 65.5, 0.6, PAL.stallBlue);
// Southern wooden pier & docked skiff over the coastal sea (non-walkable beyond SOUTH_SHORELINE_Z)
{
  const tf = localTransformer(0, 77.5, 0);
  tf.box(buildingParts, PAL.timber, 0, 0.38, 0, 3.2, 0.18, 9.5);
  for (const sx of [-1.3, 1.3]) for (const sz of [-4.0, 0, 4.0]) tf.beam(buildingParts, PAL.darkWood, [sx, -0.3, sz], [sx, 0.6, sz], 0.11);
  // Docked low-poly wooden boat
  tf.box(buildingParts, PAL.lightWood, 2.8, 0.18, 2.5, 1.3, 0.38, 3.4, 0, 0.2, 0);
  tf.box(buildingParts, PAL.darkWood, 2.8, 0.35, 2.5, 1.0, 0.16, 2.6, 0, 0.2, 0);
}
addDesertOutpost(buildingParts, windowGlowParts, -64.0, 36.0, 0.72);

// 3. Ancient Ruins Sanctuary + Pale Stone Archway + Trail Monoliths (y = 0)
const archZ = -25.5;
const archSpan = 3.7;
const pillarH = 5.4;
for (const side of [-1, 1]) {
  const px = side * archSpan;
  archAndRocksParts.push({ geo: BOX, color: PAL.archStone[2], x: px, y: 0.35, z: archZ, sx: 2.1, sy: 0.7, sz: 2.1 });
  archAndRocksParts.push({ geo: BOX, color: PAL.archStone[1], x: px, y: 0.88, z: archZ, sx: 1.72, sy: 0.42, sz: 1.72 });
  archAndRocksParts.push({ geo: CYL, color: PAL.archStone[0], x: px, y: 1.05 + pillarH * 0.5, z: archZ, sx: 0.72, sy: pillarH, sz: 0.72 });
  archAndRocksParts.push({ geo: BOX, color: PAL.archStone[1], x: px, y: 1.05 + pillarH + 0.25, z: archZ, sx: 1.76, sy: 0.5, sz: 1.76 });
}
for (let i = 0; i < 13; i++) {
  const am = ((i + 0.5) / 13) * Math.PI;
  const vx = -Math.cos(am) * archSpan;
  const vy = 1.05 + pillarH + 0.45 + Math.sin(am) * (archSpan * 0.92);
  const key = i === 6;
  archAndRocksParts.push({
    geo: BOX, color: PAL.archStone[i % 2], x: vx, y: vy, z: archZ,
    sx: key ? 1.15 : 0.96, sy: key ? 1.32 : 1.05, sz: key ? 1.52 : 1.32, rz: am - Math.PI * 0.5,
  });
}

// Slanted pale monolith rocks flanking the sunlit center trail
for (const m of [
  { x: -5.4, z: 11.2, w: 1.45, h: 3.1, d: 1.3, tiltZ: -0.34, ry: 0.3 },
  { x: 5.2, z: 10.6, w: 1.55, h: 3.3, d: 1.35, tiltZ: 0.3, ry: -0.25 },
  { x: -5.8, z: -1.8, w: 1.65, h: 3.7, d: 1.4, tiltZ: -0.38, ry: 0.42 },
  { x: 5.6, z: -3.2, w: 1.5, h: 3.2, d: 1.3, tiltZ: 0.28, ry: -0.35 },
  { x: -6.4, z: -12.6, w: 1.75, h: 4.2, d: 1.5, tiltZ: -0.26, ry: 0.18 },
  { x: 6.2, z: -13.0, w: 1.55, h: 3.6, d: 1.4, tiltZ: 0.32, ry: -0.2 },
]) {
  archAndRocksParts.push({ geo: ICO0, color: PAL.paleRocks[0], x: m.x, y: m.h * 0.42, z: m.z, sx: m.w, sy: m.h, sz: m.d, ry: m.ry, rz: m.tiltZ });
  archAndRocksParts.push({ geo: ICO0, color: PAL.paleRocks[1], x: m.x + (m.x < 0 ? -0.9 : 0.9), y: m.h * 0.22, z: m.z + 0.65, sx: m.w * 0.72, sy: m.h * 0.48, sz: m.d * 0.75, ry: m.ry + 1.1 });
}

// Ancient Ruins Sanctuary columns, flagstone floor & telegraph circle at (-56, -32)
archAndRocksParts.push({ geo: CYL, color: PAL.ruinMoss[2], x: -56.0, y: 0.025, z: -32.0, sx: 6.8, sy: 0.03, sz: 6.8 });
for (const [px, pz, h] of [[-61.5, -37.5, 4.8], [-50.5, -37.5, 4.2], [-61.5, -26.5, 3.6], [-50.5, -26.5, 4.6]]) {
  archAndRocksParts.push({ geo: BOX, color: PAL.ruinMoss[1], x: px, y: 0.3, z: pz, sx: 1.8, sy: 0.6, sz: 1.8 });
  archAndRocksParts.push({ geo: CYL, color: PAL.ruinMoss[0], x: px, y: 0.6 + h * 0.5, z: pz, sx: 0.62, sy: h, sz: 0.62 });
}
const enc = ENCOUNTERS[0];
for (let k = 0; k < 12; k++) {
  const a = (k / 12) * TAU;
  const rx = enc.x + Math.cos(a) * enc.telegraphRadius;
  const rz = enc.z + Math.sin(a) * enc.telegraphRadius;
  if (onRoadOrCollider(rx, rz, -0.3)) continue;
  archAndRocksParts.push({ geo: ICO0, color: 0x9ab4bc, x: rx, y: 0.32, z: rz, sx: 0.48, sy: 0.72, sz: 0.45, ry: a });
}

// Non-walkable stylized waterfall & mossy cliff behind Watermill pool (74, 19)
{
  const tf = localTransformer(74.5, 19.5, -2.35);
  for (let i = 0; i < 9; i++) {
    const lx = -5.5 + i * 1.4, h = 6.5 + Math.sin(i * 1.4) * 2.2;
    tf.rock(archAndRocksParts, PAL.stoneWall, lx, h * 0.45, -1.8, 2.2, h, 2.4, i);
  }
  tf.box(archAndRocksParts, PAL.riverWater[1], 0, 3.6, -0.4, 3.0, 7.2, 0.6);
  tf.box(archAndRocksParts, 0xd8fafd, 0, 0.25, 0.2, 3.4, 0.4, 1.2);
}

// Non-walkable Snow Cliff Wall sealing Winter Peaks ridge (z = -42..-87) & Forest Pines near Arch flanks
for (const c of COLLIDERS) {
  if (c.kind !== 'cliff') continue;
  if (c.z > -40) {
    // Near the Pale Stone Archway flanks: blend seamlessly with sunlit pines & pale boulders
    archAndRocksParts.push({ geo: ICO0, color: PAL.paleRocks[1], x: c.x, y: 1.1, z: c.z, sx: c.r * 0.85, sy: 2.2, sz: c.r * 0.8 });
    addSpruceTree(treeParts, c.x, c.z, range(9.0, 11.5));
  } else {
    // Faceted dark-slate mountains capped with white snow (`winter-mountains-fga.jpg`)
    const h = range(7.5, 13.0);
    archAndRocksParts.push({ geo: ICO0, color: pick(PAL.winterCliff), x: c.x, y: h * 0.38, z: c.z, sx: c.r * 0.95, sy: h * 0.85, sz: c.r * 0.9, ry: c.x });
    archAndRocksParts.push({ geo: ICO0, color: PAL.winterSnow[0], x: c.x, y: h * 0.68, z: c.z, sx: c.r * 0.65, sy: h * 0.42, sz: c.r * 0.62, ry: c.z });
  }
}

// Non-walkable Red Desert Terraced Mesas along SW perimeter
for (const [mx, mz, w, h, d] of [
  [-86, 44, 9.5, 11.0, 7.5],
  [-82, 22, 8.0, 9.2, 7.0],
  [-74, 58, 10.5, 12.5, 8.0],
]) {
  archAndRocksParts.push({ geo: ICO0, color: PAL.mesaRed[0], x: mx, y: h * 0.36, z: mz, sx: w, sy: h * 0.72, sz: d, ry: mx * 0.1 });
  archAndRocksParts.push({ geo: ICO0, color: PAL.mesaRed[1], x: mx + 0.5, y: h * 0.66, z: mz - 0.4, sx: w * 0.72, sy: h * 0.36, sz: d * 0.72, ry: mz * 0.1 });
}

// 4. Biome-Specific Tree & Flora Builders
function addShrub(list, x, z, r = 1.0, palette = PAL.shrubGreens) {
  list.push({ geo: ICO1, color: pick(palette), x, y: r * 0.48, z, sx: r * 1.15, sy: r * 0.78, sz: r * 1.05, ry: rnd() * TAU });
}

function addFlowerCluster(list, x, z, palette) {
  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * TAU + rnd() * 0.4;
    list.push({ geo: BLADE, color: pick(PAL.grassGreens), x: x + Math.cos(a) * 0.12, y: 0, z: z + Math.sin(a) * 0.12, sx: 0.35, sy: range(0.42, 0.68), sz: 0.35, rx: 0.24, ry: a });
  }
  for (let f = 0; f < 4; f++) {
    const a = rnd() * TAU, d = range(0.05, 0.25), h = range(0.38, 0.62);
    list.push({ geo: ICO0, color: pick(palette), x: x + Math.cos(a) * d, y: h, z: z + Math.sin(a) * d, sx: 0.11, sy: 0.08, sz: 0.11, ry: a });
  }
}

function addBirchTree(list, x, z, h = 8.8, leafPalette = PAL.birchLeaves) {
  const lx = range(-0.4, 0.4), lz = range(-0.4, 0.4);
  pushBeam(list, PAL.birchBark, [x, 0, z], [x + lx, h * 0.74, z + lz], h * 0.022, h * 0.036);
  for (let b = 1; b <= 5; b++) {
    const t = b / 6;
    list.push({ geo: CYL, color: PAL.birchStripe, x: x + lx * t, y: h * 0.74 * t, z: z + lz * t, sx: h * 0.034, sy: 0.09, sz: h * 0.034 });
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + rnd() * 0.5;
    const bx = x + lx + Math.cos(a) * h * 0.18, by = h * range(0.78, 0.94), bz = z + lz + Math.sin(a) * h * 0.18;
    const cr = h * range(0.19, 0.25);
    list.push({ geo: ICO1, color: pick(leafPalette), x: bx, y: by + cr * 0.22, z: bz, sx: cr * 1.18, sy: cr * 0.84, sz: cr * 1.1, ry: a });
  }
  list.push({ geo: ICO1, color: pick(leafPalette), x: x + lx, y: h * 0.92, z: z + lz, sx: h * 0.27, sy: h * 0.21, sz: h * 0.26, ry: rnd() * TAU });
}

function addCanopyTree(list, x, z, h = 9.0, leafPalette = PAL.crimsonLeaves) {
  const mid = [x + range(-0.25, 0.25), h * 0.52, z + range(-0.25, 0.25)];
  pushBeam(list, PAL.oakBark, [x, 0, z], mid, h * 0.038, h * 0.056);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + range(-0.25, 0.25), sp = h * range(0.22, 0.3);
    const tip = [mid[0] + Math.cos(a) * sp, h * range(0.75, 0.9), mid[2] + Math.sin(a) * sp];
    pushBeam(list, PAL.oakBark, mid, tip, h * 0.018, h * 0.03);
    const cr = h * range(0.22, 0.28);
    list.push({ geo: ICO1, color: pick(leafPalette), x: tip[0], y: tip[1] + cr * 0.2, z: tip[2], sx: cr * 1.24, sy: cr * 0.82, sz: cr * 1.2, ry: a });
  }
  list.push({ geo: ICO1, color: pick(leafPalette), x: mid[0], y: h * 0.96, z: mid[2], sx: h * 0.31, sy: h * 0.22, sz: h * 0.3, ry: rnd() * TAU });
}

function addSpruceTree(list, x, z, h = 9.5, snowy = false) {
  pushBeam(list, PAL.pineBark, [x, 0, z], [x, h * 0.75, z], h * 0.018, h * 0.042);
  for (let tier = 0; tier < 5; tier++) {
    const t = tier / 5;
    const w = h * 0.31 * (1 - 0.74 * t), th = h * (0.34 - 0.12 * t), ry = tier * 0.72 + rnd() * 0.3;
    const col = snowy ? PAL.winterPine[tier % 2] : PAL.spruceLeaves[tier % PAL.spruceLeaves.length];
    list.push({ geo: PINE_TIER, color: col, x, y: h * (0.24 + t * 0.68), z, sx: w, sy: th, sz: w, ry });
    if (snowy) {
      list.push({ geo: PINE_TIER, color: PAL.winterSnow[0], x, y: h * (0.255 + t * 0.68), z, sx: w * 0.88, sy: th * 0.76, sz: w * 0.88, ry });
    }
  }
}

function addPalmTree(list, x, z, h = 7.2) {
  let px = x, pz = z;
  const lean = rnd() * TAU;
  for (let s = 0; s < 5; s++) {
    const nx = px + Math.cos(lean) * 0.28, nz = pz + Math.sin(lean) * 0.28;
    pushBeam(list, PAL.pineBark, [px, s * (h / 5), pz], [nx, (s + 1) * (h / 5), nz], 0.22 - s * 0.02, 0.25 - s * 0.02);
    px = nx; pz = nz;
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + rnd() * 0.3;
    list.push({
      geo: BOX,
      color: pick(PAL.palmFrond),
      x: px + Math.cos(a) * 1.15,
      y: h - 0.15,
      z: pz + Math.sin(a) * 1.15,
      sx: 0.45,
      sy: 0.08,
      sz: 2.3,
      rx: 0.35,
      ry: -a + Math.PI / 2,
    });
  }
}

function addCactus(list, x, z, h = 2.6) {
  list.push({ geo: CYL, color: PAL.cactusGreen[0], x, y: h * 0.5, z, sx: 0.24, sy: h, sz: 0.24 });
  list.push({ geo: ICO1, color: PAL.cactusGreen[0], x, y: h, z, sx: 0.24, sy: 0.24, sz: 0.24 });
  for (const s of [-1, 1]) {
    list.push({ geo: CYL, color: PAL.cactusGreen[1], x: x + s * 0.42, y: h * 0.58, z, sx: 0.16, sy: 0.75, sz: 0.16, rz: s * 0.6 });
    list.push({ geo: CYL, color: PAL.cactusGreen[1], x: x + s * 0.62, y: h * 0.78, z, sx: 0.15, sy: 0.65, sz: 0.15 });
  }
}

// Keep the iconic sunlit trail trees around center (-10..+10, -18..+14)
for (const [tx, tz, kind, th] of [
  [-7.2, 13.5, 'crimson', 9.8], [-8.6, 6.2, 'birch', 9.2], [-7.8, 2.2, 'birch', 8.6],
  [-9.2, -2.5, 'crimson', 10.2], [-10.4, -10.5, 'birch', 8.9], [-8.8, -17.5, 'crimson', 9.4],
  [6.8, 13.0, 'spruce', 10.4], [8.4, 8.8, 'spruce', 9.4], [8.2, 1.0, 'spring', 9.2],
  [9.4, -3.5, 'spruce', 10.0], [8.8, -10.8, 'spring', 9.5], [9.2, -17.2, 'spruce', 9.8],
]) {
  if (kind === 'birch') addBirchTree(treeParts, tx, tz, th);
  else if (kind === 'crimson') addCanopyTree(treeParts, tx, tz, th, PAL.crimsonLeaves);
  else if (kind === 'spruce') addSpruceTree(treeParts, tx, tz, th);
  else addCanopyTree(treeParts, tx, tz, th, PAL.springLeaves);
}

// Scatter ecosystem-appropriate trees & props across all 6 surrounding biomes + perimeter
for (let i = 0; i < 230; i++) {
  const a = (i * 0.61803398875 % 1) * TAU;
  const r = range(19, PLAY_RADIUS + 8);
  const tx = Math.cos(a) * r, tz = Math.sin(a) * r;
  if (onRoadOrCollider(tx, tz, 2.2)) continue;
  if (Math.abs(tx) < 10.5 && tz > -26 && tz < 16) continue; // preserve central trail sightline
  if (tz > SOUTH_SHORELINE_Z - 3.5) continue;

  const h = range(7.5, 11.4);
  if (tz < -38 && Math.abs(tx) < 32) {
    // North: Winter Peaks (snowy conifers & bare winter trunks)
    if (i % 4 === 0) pushBeam(treeParts, PAL.oakBark, [tx, 0, tz], [tx + 0.4, h * 0.55, tz], 0.14, 0.28);
    else addSpruceTree(treeParts, tx, tz, h, true);
  } else if (tx > 24 && tz < 0) {
    // Northeast: Maple Forest
    addCanopyTree(treeParts, tx, tz, h, PAL.mapleLeaves);
    if (i % 3 === 0) floraParts.push({ geo: CONE, color: 0xd93829, x: tx + 1.2, y: 0.42, z: tz + 0.8, sx: 0.34, sy: 0.25, sz: 0.34 });
  } else if (tx > 24 && tz >= 0) {
    // Southeast: Watermill Riverside
    addCanopyTree(treeParts, tx, tz, h, PAL.springLeaves);
  } else if (tz > 42 && Math.abs(tx) < 30) {
    // South: Sunny Coast
    addPalmTree(treeParts, tx, tz, range(5.8, 8.2));
  } else if (tx < -24 && tz >= 0) {
    // Southwest: Red Desert
    if (i % 2 === 0) addCactus(treeParts, tx, tz, range(2.0, 3.4));
    else if (Math.hypot(tx + 60.5, tz - 22.5) < 11) addPalmTree(treeParts, tx, tz, range(5.5, 7.5));
    else pushBeam(treeParts, 0x6b4b32, [tx, 0, tz], [tx + range(-0.8, 0.8), range(2.8, 4.6), tz], 0.12, 0.25);
  } else if (tx < -24 && tz < 0) {
    // Northwest: Ancient Ruins
    if (i % 3 === 0) addBirchTree(treeParts, tx, tz, h);
    else addCanopyTree(treeParts, tx, tz, h, PAL.ruinMoss);
  } else {
    // Transitional sunlit forest belt
    if (i % 3 === 0) addBirchTree(treeParts, tx, tz, h);
    else if (i % 3 === 1) addSpruceTree(treeParts, tx, tz, h);
    else addCanopyTree(treeParts, tx, tz, h, PAL.crimsonLeaves);
  }
}

// Wildflowers & grass tufts (merged into floraParts)
for (const tr of TRAILS) {
  for (let i = 0; i < tr.points.length - 1; i++) {
    const [ax, az] = tr.points[i], [bx, bz] = tr.points[i + 1];
    for (let s = 0; s < 4; s++) {
      const t = (s + 0.5) / 4;
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      for (const side of [-1, 1]) {
        const fx = px + side * (tr.width * 0.5 + range(0.6, 1.8));
        const fz = pz + range(-0.5, 0.5);
        if (Math.hypot(fx, fz) > PLAY_RADIUS - 2 || onRoadOrCollider(fx, fz, 0.1)) continue;
        if (fz < -40 || (fx < -30 && fz > 5)) continue;
        addFlowerCluster(floraParts, fx, fz, (i + s) % 3 === 0 ? PAL.blueFlowers : (i + s) % 2 ? PAL.purpleFlowers : PAL.creamFlowers);
      }
    }
  }
}

for (let i = 0; i < 2200; i++) {
  const a = rnd() * TAU, r = Math.sqrt(rnd()) * PLAY_RADIUS;
  const gx = Math.cos(a) * r, gz = Math.sin(a) * r;
  if (onRoadOrCollider(gx, gz, 0.2)) continue;
  if ((gz < -40 && Math.abs(gx) < 28) || (gx < -32 && gz > 8)) continue;
  const h = range(0.32, 0.65);
  const col = gz > 44 && Math.abs(gx) < 25 ? PAL.palmFrond[0] : (gx > 28 && gz < 0 ? 0xd99b26 : pick(PAL.grassGreens));
  for (let b = 0; b < 3; b++) {
    const ba = (b / 3) * TAU + rnd() * 0.5;
    floraParts.push({ geo: BLADE, color: col, x: gx + Math.cos(ba) * 0.08, y: 0, z: gz + Math.sin(ba) * 0.08, sx: 0.34, sy: h, sz: 0.34, rx: 0.24, ry: ba });
  }
}

const staticEnv = new T.Group();
staticEnv.name = 'Merged_World_Environment';
staticEnv.add(
  Object.assign(new T.Mesh(mergeColored(buildingParts), matVertexFlat), { name: 'Buildings_Batch' }),
  Object.assign(new T.Mesh(mergeColored(windowGlowParts), matHouseGlow), { name: 'HouseGlowWindows' }),
  Object.assign(new T.Mesh(mergeColored(archAndRocksParts), matVertexFlat), { name: 'Arch_Rocks_Mountains_Batch' }),
  Object.assign(new T.Mesh(mergeColored(treeParts), matVertexFlat), { name: 'Biome_Trees_Batch' }),
  Object.assign(new T.Mesh(mergeColored(floraParts), matVertexFlat), { name: 'Flora_Batch' })
);
scene.add(staticEnv);

// 5. Motivated Local Light Emitter Props (exact 1-to-1 match with LIGHT_INVENTORY emitterIds)
const emittersGroup = new T.Group();
emittersGroup.name = 'Light_Emitters';
scene.add(emittersGroup);

function addFlameEmitter(emitterId, parts, flamePos, flameScale, blue = false) {
  const grp = new T.Group();
  grp.name = emitterId;
  const body = new T.Mesh(mergeColored(parts), matVertexFlat);
  body.name = `${emitterId}_body`;
  grp.add(body);
  const flame = new T.Mesh(CONE, blue ? matBlueFlame : matFlame);
  flame.name = `${emitterId}_flame`;
  flame.position.set(...flamePos);
  flame.scale.set(...flameScale);
  grp.add(flame);
  emittersGroup.add(grp);
}

function makeCampFireEmitter(emitterId, cx, cz) {
  const parts = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    parts.push({ geo: ICO0, color: PAL.paleRocks[k % 3], x: cx + Math.cos(a) * 0.82, y: 0.18, z: cz + Math.sin(a) * 0.82, sx: 0.28, sy: 0.22, sz: 0.26, ry: a });
  }
  for (let k = 0; k < 3; k++) parts.push({ geo: CYL, color: PAL.darkWood, x: cx, y: 0.2 + k * 0.06, z: cz, sx: 0.11, sy: 1.2, sz: 0.11, rx: Math.PI / 2, ry: k * 1.05 });
  addFlameEmitter(emitterId, parts, [cx, 0.7, cz], [0.36, 0.95, 0.36]);
}

function makeLanternPostEmitter(emitterId, lx, lz) {
  const parts = [];
  pushBeam(parts, PAL.darkWood, [lx, 0, lz], [lx, 2.75, lz], 0.09, 0.11);
  pushBeam(parts, PAL.timber, [lx - 0.15, 2.65, lz], [lx + 0.55, 2.65, lz], 0.065);
  parts.push({ geo: BOX, color: PAL.darkWood, x: lx + 0.45, y: 2.52, z: lz, sx: 0.4, sy: 0.08, sz: 0.4 });
  parts.push({ geo: BOX, color: PAL.darkWood, x: lx + 0.45, y: 2.08, z: lz, sx: 0.36, sy: 0.08, sz: 0.36 });
  addFlameEmitter(emitterId, parts, [lx + 0.45, 2.3, lz], [0.18, 0.36, 0.18]);
}

function makeBrazierEmitter(emitterId, bx, bz, blue = false) {
  const parts = [
    { geo: BOX, color: PAL.archStone[1], x: bx, y: 0.22, z: bz, sx: 0.95, sy: 0.44, sz: 0.95 },
    { geo: CYL, color: PAL.archStone[0], x: bx, y: 0.78, z: bz, sx: 0.32, sy: 0.72, sz: 0.32 },
    { geo: CYL, color: PAL.charcoal, x: bx, y: 1.2, z: bz, sx: 0.54, sy: 0.24, sz: 0.54 },
  ];
  addFlameEmitter(emitterId, parts, [bx, 1.62, bz], [0.3, 0.78, 0.3], blue);
}

makeCampFireEmitter('emitter_camp_fire', 3.4, 24.4);
makeCampFireEmitter('emitter_winter_hearth', -4.2, -61.5);
makeCampFireEmitter('emitter_desert_fire', -57.5, 33.0);

makeLanternPostEmitter('emitter_guild_lantern', -7.2, 26.8);
makeLanternPostEmitter('emitter_maple_lantern', 52.5, -34.0);
makeLanternPostEmitter('emitter_mill_lantern', 55.5, 33.5);
makeLanternPostEmitter('emitter_coast_lantern', 4.5, 65.5);

makeBrazierEmitter('emitter_arch_brazier_west', -4.2, -22.8, false);
makeBrazierEmitter('emitter_arch_brazier_east', 4.2, -22.8, false);
makeBrazierEmitter('emitter_ruins_brazier', -49.5, -32.0, true);

// Gate seal bar across Archway threshold
const sealMesh = new T.Mesh(BOX, matSeal);
sealMesh.name = 'gate_stone_arch_seal';
sealMesh.position.set(0, 0.45, -25.5);
sealMesh.scale.set(5.2, 0.16, 0.12);
scene.add(sealMesh);

// 6. Distant Non-Walkable Misty Horizon Hills & Sky Backdrop (r = 112..145)
const horizonGroup = new T.Group();
horizonGroup.name = 'Distant_Misty_Hills';
for (let layer = 0; layer < 3; layer++) {
  const v = [], c = [], idx = [];
  const segs = 128, rad = 114 + layer * 16;
  const col = new T.Color([PAL.horizon1, PAL.horizon2, PAL.horizon3][layer]);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * TAU;
    const h = 11.0 + layer * 4.8 + Math.sin(a * (5 + layer) + layer) * 4.5 + Math.cos(a * 11) * 1.8;
    v.push(Math.cos(a) * (rad - 4), -0.5, Math.sin(a) * (rad - 4));
    v.push(Math.cos(a) * rad, h, Math.sin(a) * rad);
    c.push(col.r * 0.88, col.g * 0.92, col.b * 0.92, col.r, col.g, col.b);
    if (i > 0) {
      const k = i * 2;
      idx.push(k - 2, k, k - 1, k, k + 1, k - 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  horizonGroup.add(new T.Mesh(g, matVertexFlat));
}
scene.add(horizonGroup);

// 7. Existing Rigged Characters (An Kha, Phúc, Lành, Mộc) exported directly in GLB
const actorsGroup = new T.Group();
actorsGroup.name = 'Rigged_Actors';
for (const [name, create, pos] of [
  ['An Kha', () => makeCourier().root, [ANCHORS.player_spawn.x, 0.04, ANCHORS.player_spawn.z]],
  ['Phúc', makePhuc, [1.8, 0.04, 31.5]],
  ['Lành', makeLanh, [49.5, 0.04, -27.0]],
  ['Mộc', makeMoc, [-6.0, 0.04, 22.0]],
]) {
  const actor = create();
  actor.name = name;
  actor.scale.multiplyScalar(0.041);
  actor.position.set(...pos);
  actorsGroup.add(actor);
}
scene.add(actorsGroup);
