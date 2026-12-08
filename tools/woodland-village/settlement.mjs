import * as T from '../../client/vendor/three/three.module.js';
import { C, builder, coloredMesh, cone, cylinder, group, rockGeo, variant } from './geometry.mjs';
import { crate, deck, rail, stairs } from './architecture.mjs';
import { transferY } from './buildings.mjs';

const bank = 0.10, square = 1.44, upper = 2.96, summit = 4.29;
const forestPath = [[23.7,4.7],[20.7,3.5],[17.1,2.1],[14.3,0.8],[12,-0.3],[10.7,-2.0],[8.7,-4.2],[6.5,-5.3],[3.1,-4.95],[0.8,-3.78]];
const soilColors = [0x87916b,0x89936e,0x8b9370,0x87906d,0x8a906d,0x8c9471];
const sandColors = [0xa99d81,0xb1a485,0xb3aa8c,0xaa9f86];
const pavers = [0xaca699,0x93978e,0xbeb4a1,0x9c9a8d,0xb2a893];
const waterColors = [0x639390,0x60908e,0x62918f,0x659592,0x639696];
const zBack = -23, zFront = 23.4;

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const rand = randomGenerator(411098);
const range = (a,b) => a + rand() * (b - a);

function meshFromTriangles(name, triangles) {
  const p = [], n = [], c = [], indices = [];
  const a = new T.Vector3(), b = new T.Vector3(), normal = new T.Vector3(), color = new T.Color();
  for (const [x, y, z, tint] of triangles) {
    a.set(y[0]-x[0],y[1]-x[1],y[2]-x[2]);
    b.set(z[0]-x[0],z[1]-x[1],z[2]-x[2]);
    normal.crossVectors(a,b).normalize();
    color.setHex(tint);
    for (const v of [x,y,z]) {
      indices.push(p.length / 3);
      p.push(...v); n.push(...normal); c.push(color.r,color.g,color.b);
    }
  }
  return coloredMesh(name,p,n,c,indices);
}

const shoreline = x => 16.15 + 0.54 * Math.sin(x * 0.29);
const farShore = x => 21.67 + 0.37 * Math.sin(x * 0.31 + 1);
const left = z => -23 + 0.9 * Math.cos(z * 0.37) + 2.3 * (Math.abs(z) / 24) ** 3;
const right = z => 24.9 - 0.9 * Math.cos(z * 0.41) - 1.9 * (Math.abs(z) / 24) ** 3;
const groundRegions = [
  [zBack, -16, summit], [-16, -5.9, upper], [-5.9, 9.75, square], [9.75, 16.15, bank],
];
function groundAt(z) {
  return groundRegions.find(([, end]) => z < end)?.[2] ?? bank;
}
function ground(root) {
  const terrain = group('Terrain - hillside terraces');
  root.add(terrain);
  const land = [];
  const slices = [
    [() => zBack, () => -16, summit, soilColors],
    [() => -16, () => -5.9, upper, soilColors],
    [() => -5.9, () => 9.75, square, soilColors],
    [() => 9.75, shoreline, bank, soilColors],
    [shoreline, farShore, -0.52, [0x6e7464,0x7c7d66,0x85836e]],
    [farShore, () => zFront, 0.25, soilColors],
  ];
  const cols = 38;
  for (const [start, end, height, palette] of slices) {
    const rows = Math.ceil(Math.abs(end(0) - start(0)) / 1.7);
    const point = (i,j) => {
      const t = i / cols, x0 = -23 + t * 48, fraction = j / rows;
      const z = start(x0) + (end(x0) - start(x0)) * fraction;
      const x = left(z) + (right(z) - left(z)) * t;
      return [x,height,z];
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = point(i,j), b = point(i+1,j), c = point(i,j+1), d = point(i+1,j+1);
        land.push([a,c,d,variant(palette,Math.floor(range(0,20)))],[a,d,b,variant(palette,Math.floor(range(0,20)))]);
      }
      for (const i of [0,cols]) {
        const a = point(i,j), b = point(i,j+1), below = v => [v[0],-1.55,v[2]];
        if (i === 0) land.push([a,below(a),below(b),0x675d4c],[a,below(b),b,0x6d6350]);
        else land.push([a,below(b),below(a),0x6d6350],[a,b,below(b),0x706853]);
      }
    }
    for (const j of [0, rows]) {
      for (let i = 0; i < cols; i++) {
        const a = point(i,j), b = point(i+1,j);
        const base = v => [v[0],j === rows ? -1.55 : v[1] - 0.02,v[2]];
        if (j === rows) land.push([a,base(a),base(b),0x796e59],[a,base(b),b,0x756956]);
        else if (height === summit) {
          const lower = v => [v[0],-1.55,v[2]];
          land.push([a,lower(b),lower(a),0x6b604c],[a,b,lower(b),0x766955]);
        }
      }
    }
  }
  terrain.add(meshFromTriangles('Terrace earth and stream bed',land));
  const build = builder(terrain);
  const ledges = build.part('Terrace retaining stone');
  for (const [z,base,high,gap,gapWidth] of [[-16,upper,summit,-3.1,1.7],[-5.9,square,upper,0.45,2.13],[9.75,bank,square,0.54,2.16]]) {
    const rows = Math.ceil((high - base) / 0.265);
    const h = (high - base) / rows, step = 0.76;
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < 60; i++) {
        const x = left(z) + (i + 0.4 + 0.5 * (row % 2)) * step;
        if (Math.abs(x - gap) < gapWidth / 2 + 0.17) continue;
        ledges.shape(rockGeo, variant(C.stone,i * 3 + row), x, base + (row + 0.46) * h, z + 0.062,
          range(0.41,0.47), h * 0.60, range(0.23,0.36), 0, range(-0.17,0.17));
      }
    }
  }
  build.part('Cottage shelf').shape(cylinder, 0x8d9270, -10.05, bank + 0.16, 12.6, 3.73, 0.32, 2.68, 0, 0.18);
  build.flush();
  const waterRoot = group('Water - shallow woodland stream');
  root.add(waterRoot);
  const wet = [];
  for (let row = 0; row < 8; row++) for (let i = 0; i < 38; i++) {
    const point = (u,v) => {
      const dx = -23 + u / 38 * 48, z = shoreline(dx) + (farShore(dx) - shoreline(dx)) * v / 8;
      return [left(z) + (right(z) - left(z)) * u / 38,0.169,z];
    };
    const a = point(i,row), b = point(i+1,row), c = point(i,row+1), d = point(i+1,row+1);
    wet.push([a,c,d,variant(waterColors,i+row*2)],[a,d,b,variant(waterColors,i+row*2+1)]);
  }
  waterRoot.add(meshFromTriangles('Water',wet));
  const banks = builder(waterRoot);
  const bankside = banks.part('Streambank cobbles');
  const ripples = banks.part('Water ripples');
  for (let i = 0; i < 118; i++) {
    const x = range(-22.5,23), z = shoreline(x) + range(-0.23,0.48);
    if (x > -7.5 && x < 0) continue;
    bankside.shape(rockGeo, variant(C.stone,i), x, range(0.06,0.13), z,
      range(0.18,0.46), range(0.09,0.23), range(0.14,0.33), 0, range(0,Math.PI));
  }
  for (let i = 0; i < 65; i++) {
    const x = range(-21,22), z = range(17,22);
    ripples.box(variant([0x87b3a8,0x7ba8a1,0xa8c8b8],i),x,0.176,z,range(0.27,1.12),0.006,range(0.022,0.055),0,range(-0.14,0.14));
  }
  banks.flush();
}

function road(builder, points, y, width, dirt = false) {
  const curve = new T.CatmullRomCurve3(points.map(([x,z]) => new T.Vector3(x,y,z)));
  const base = builder.part(dirt ? 'Woodland trail' : 'Compacted roadbed');
  const top = builder.part(dirt ? 'Irregular stepping stones' : 'Cobblestone courses');
  const intervals = Math.ceil(curve.getLength() / (dirt ? 0.72 : 0.30));
  const across = dirt ? 2 : Math.max(3, Math.ceil(width / 0.32));
  const radius = width / across;
  for (let i = 0; i < intervals; i++) {
    const t = (i + 0.5) / intervals, point = curve.getPointAt(t), v = curve.getTangentAt(t);
    const angle = Math.atan2(v.x,v.z);
    base.shape(cylinder, variant(sandColors,i), point.x,y+0.007,point.z,width*0.535,0.037,width*0.51,0,angle);
    for (let k = 0; k < across; k++) {
      const offset = (k + 0.5 - across / 2) * radius + range(-0.07,0.07);
      top.shape(rockGeo, variant(pavers, i * 3 + k), point.x + v.z * offset, y + 0.026,
        point.z - v.x * offset, radius * range(0.42,0.54), dirt ? 0.046 : 0.026,
        dirt ? range(0.22,0.33) : range(0.12,0.19), 0, angle + range(-0.3,0.3));
    }
  }
}

function paths(root) {
  const paths = group('Roads - lanes square and steps');
  root.add(paths);
  const b = builder(paths);
  const plaza = b.part('Village square weathered setts');
  for (let i = -16; i <= 16; i++) for (let j = -14; j <= 14; j++) {
    const x = i * 0.29 + (j % 2) * 0.13, z = 1.1 + j * 0.28;
    if ((x / 4.8) ** 2 + ((z - 1.1) / 4.4) ** 2 > 1 + range(-0.10,0.08)) continue;
    plaza.shape(rockGeo, variant(pavers, i * 17 + j * 3), x, square+0.025,z,
      range(0.14,0.18),0.029,range(0.13,0.17),0,range(-0.23,0.23));
  }
  road(b,[[0.54,9.55],[-0.61,7.79],[-1.48,6.10],[-1.16,4.2],[-0.14,1.85],[0.60,-1.8],[0.45,-3.90]],square,2.62);
  road(b,[[-4.8,2.8],[-6.1,2.6],[-7.0,2.2]],square,1.31);
  road(b,[[3.5,0.35],[4.8,0.57],[6.33,0.68]],square,1.20);
  road(b,[[2.6,4.2],[4.2,6.1],[4.72,7.53],[5.48,8.71],[6.18,9.21]],square,1.43);
  road(b,[[0.54,11.85],[-0.35,12.10],[-1.16,11.65],[-1.88,10.67]],bank,1.38);
  road(b,[[-1.88,10.67],[-3.2,10.42],[-5.7,10.34],[-7.39,10.28],[-8.83,10.24]],bank,0.90,true);
  road(b,[[0.45,-6.13],[0.25,-7.98],[0.18,-10.6],[0.04,-12.45],[-2.9,-13.37],[-3.1,-14.03]],upper,1.97);
  road(b,[[-4.67,-6.30],[-2.68,-6.65],[0.45,-6.67],[2.09,-6.35],[4.22,-6.33]],upper,1.56);
  road(b,[[-3.1,-16.28],[-3.54,-17.35]],summit,1.46,true);
  road(b,forestPath,square,1.7,true);
  road(b,[[19.15,8.97],[16.18,7.69],[13.38,5.80],[11.64,4.62],[9.41,3.63],[7.14,3.97],[5.53,4.77],[4.59,6.24],[4.17,7.77],[3.66,8.92]],square,1.23,true);
  road(b,[[21.65,1.70],[21.0,2.85],[20.0,3.23]],square,1.06,true);
  for (const [x, z, low, high, w] of [[0.54,9.68,bank,square,2.05],[0.45,-5.94,square,upper,2.08],[-3.1,-16.05,upper,summit,1.58]]) {
    const steps = group('Terrace staircase',x,low,z);
    paths.add(steps);
    const bs = builder(steps);
    stairs(bs,0,0,high-low,w,8,0.273,true);
    bs.flush();
  }
  const cottageRamp = group('Cottage approach steps',-8.83,bank,10.32,Math.PI/2);
  paths.add(cottageRamp);
  const sr = builder(cottageRamp);
  stairs(sr,0,0,0.32,1.25,2,0.27);
  sr.flush();
  b.flush();
}

function propping(root) {
  const props = group('Props - well stalls cart fences and walls');
  root.add(props);
  const b = builder(props), well = b.part('Stone square well');
  const center = [0.35,1.1];
  well.shape(cylinder,0x466f70,center[0],square+0.41,center[1],0.62,0.026,0.62);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 14; i++) {
    const a = (i + row % 2 * 0.5) * Math.PI * 2 / 14;
    well.box(variant(C.stone,i+row),center[0]+0.64*Math.cos(a),square+0.12+row*0.19,center[1]+0.64*Math.sin(a),
      row === 3 ? 0.33 : 0.29, row === 3 ? 0.21 : 0.184,0.28,0,-a);
  }
  for (const x of [-0.68,0.68]) well.box(C.oak,center[0]+x,square+1.03,center[1],0.12,1.95,0.13);
  well.beam(C.wood,[center[0]-0.81,square+1.68,center[1]],[center[0]+0.81,square+1.68,center[1]],0.118);
  well.box(0x856a4a,center[0],square+1.25,center[1],0.027,0.82,0.027);
  well.shape(cylinder,C.wood,center[0],square+0.87,center[1],0.175,0.24,0.175);

  function stall(x,z,yaw,cloth) {
    const prop = group('Market stall',x,square,z,yaw);
    props.add(prop);
    const k = builder(prop), wood = k.part('Market timber and wares'), canopy = k.part('Canvas canopy');
    for (const px of [-1,1]) for (const pz of [-0.51,0.51]) {
      wood.box(C.wood,px,1.05,pz,0.105,2.1,0.105);
    }
    wood.box(C.edge,0,0.91,0.06,2.13,0.12,1.19);
    wood.box(C.oak,0,0.42,0.11,2.03,0.092,0.92);
    for (let i = 0; i < 9; i++) {
      const dx = (i - 4) * 0.24;
      canopy.box(i % 2 ? 0xc9b994 : cloth,dx,2.15,0,0.241,0.055,1.36,0.17);
      canopy.box(i % 2 ? 0xc9b994 : cloth,dx,1.97,0.66,0.239,0.16,0.044);
    }
    for (let i = 0; i < 16; i++) wood.shape(rockGeo,i % 3 ? 0x99624c : 0x81975c,
      -0.67+i%8*0.19,1.02,Math.floor(i/8)*0.23-0.16,0.105,0.096,0.112);
    crate(k,-0.70,0,-0.77,0.38);
    k.flush();
  }
  stall(3.04,1.83,-0.34,0x678582);
  stall(3.34,-1.32,-0.80,0xa56c56);

  const cart = group('Wooden handcart',-3.55,square,3.65,-0.49);
  props.add(cart);
  const cb = builder(cart), frame = cb.part('Cart deck wheels and shafts');
  deck(cb,0,0.62,0,1.07,1.63);
  for (const x of [-0.55,0.55]) {
    frame.box(C.wood,x,0.75,-0.04,0.10,0.30,1.61);
    frame.beam(C.oak,[x,0.46,0.32],[x,0.57,1.55],0.068);
    frame.shape(cylinder,C.oak,x*1.19,0.33,-0.09,0.34,0.10,0.34,0,0,Math.PI/2);
    frame.shape(cylinder,C.wood,x*1.30,0.33,-0.09,0.297,0.065,0.297,0,0,Math.PI/2);
    frame.shape(cylinder,C.iron,x*1.38,0.33,-0.09,0.084,0.11,0.084,0,0,Math.PI/2);
  }
  crate(cb,0,0.62,-0.25,0.60);
  cb.flush();
  for (const [x,z,width,yaw] of [[-5.6,5.23,3.60,0.13],[15.28,2.5,4.30,-0.38],[19.6,5.40,4.2,-0.44],[-6.25,8.46,4.1,0.13],[12.6,-3.95,3.3,0.48]]) {
    rail(b,x,square,z,width,yaw,false);
  }
  const walls = b.part('Village low fieldstone walls');
  for (const [cx,z,width] of [[-5.7,-3.05,3.25],[2.6,6.85,2.07],[6.4,4.33,1.8],[-12.1,8.12,3.7]]) {
    const n = Math.ceil(width / 0.38);
    for (let i = 0; i < n; i++) {
      const x = cx + ((i + 0.5) / n - 0.5) * width;
      for (let row = 0; row < 2; row++) walls.shape(rockGeo,variant(C.stone,i + row * 2),
        x + row * 0.072,square + 0.12 + row * 0.195,z + range(-0.048,0.048),0.24,0.14,0.18,0,range(-0.33,0.33));
    }
  }
  b.flush();
}

function forest(root) {
  const region = group('Vegetation - pine stands and undergrowth');
  root.add(region);
  const b = builder(region), pine = b.part('Pine crowns'), trunks = b.part('Pine trunks');
  const clutter = b.part('Heather grass and stones');
  const greens = [0x32564b,0x426654,0x476d57,0x53765c,0x365e53,0x618165];
  function tree(x,z,h,i) {
    const y = groundAt(z);
    trunks.shape(cylinder,variant([0x574735,0x6a5136,0x72583e],i),x,y+h*0.30,z,h*0.026,h*0.60,h*0.028,0,i);
    for (let layer = 0; layer < 5; layer++) {
      const r = h * (0.204-layer*0.028);
      pine.shape(cone,variant(greens,i+layer),x+(layer-2)*h*0.009,y+h*(0.32+layer*0.12),z,r,h*0.38,r*0.84,0,i*0.71+layer*0.43);
    }
  }
  const clusters = [
    [-17.8,-17.6,4.1,3.9,22], [15.8,-17.3,5.9,4.7,26], [21.8,-8.2,2.9,4.2,17],
    [20.9,8.5,2.3,2.6,11], [-18.1,3.6,3.3,3.6,12], [-17.6,14.6,3.0,1.4,7], [16.8,13.1,4.1,2.6,12],
    [20.8,0.2,1.8,0.9,5], [21.5,5.7,1.9,0.8,4],
  ];
  let count = 0;
  for (const [cx,cz,rx,rz,n] of clusters) for (let i = 0; i < n; i++) {
    const a = i * 2.39996, r = Math.sqrt((i + 0.35) / n);
    const x = cx + Math.cos(a) * r * rx, z = cz + Math.sin(a) * r * rz;
    tree(x,z,range(2.4,5.65),count++);
  }
  for (const [cx,cz,rx,rz,n] of [[-17,-1.0,4,10,51],[13.8,2.7,8.0,8.8,77],[-13,13.5,4.8,2,26],[10.2,-15.5,9,5.3,65],[-15.4,-14.3,4.8,5.3,39]]) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, r = Math.sqrt((i + 0.45) / n), x = cx + Math.cos(a) * r * rx, z = cz + Math.sin(a) * r * rz;
      if (z > -5.90 && z < 5.85 && x > 5.8 && x < 12.9) continue;
      if (forestPath.some(([px,pz]) => Math.hypot(px-x,pz-z) < 1.75)) continue;
      const y = groundAt(z);
      const size = range(0.11,0.37);
      clutter.shape(i%6===0 ? rockGeo : cone,i%6===0 ? variant(C.stone,i) : variant(greens,i),
        x,y+size*0.32,z,size*range(0.7,1.4),size*range(0.7,1.6),size*0.83,0,i,range(-0.23,0.23));
    }
  }
  b.flush();
}

const placement = [
  [8.8,square,7.54,-1.00], [-10.03,bank+0.32,12.56,2.98], [-8.30,square,1.30,1.35],
  [8.05,square,-0.52,-1.39], [4.00,upper,-10.65,0], [-2.58,bank,14.57,2.99],
  [-4.76,upper,-10.65,0], [0.27,upper+transferY,-10.65,0], [-3.65,summit,-18.10,0.09],
  [18.65,square,1.41,-0.80], [15.00,square,-2.80,0.43],
];

export function assemble(buildings) {
  const village = group('Mindstead Woodland Village');
  const buildingsNode = group('Buildings - 11 reusable assets');
  village.add(buildingsNode);
  buildings.forEach((asset,i) => {
    const [x,y,z,yaw] = placement[i];
    const instance = asset.clone();
    instance.position.set(x,y,z);
    instance.rotation.y = yaw;
    buildingsNode.add(instance);
  });
  ground(village);
  paths(village);
  propping(village);
  forest(village);
  return village;
}
