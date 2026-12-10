// Things in the world that change with the game state and are not part of the baked 3D model:
// building plots and the houses on them (by level), the seats at the centre fire,
// the extra fruit bushes / wood piles (they shrink as they are picked) and polluted lakes.
import * as T from 'ben-three';
import { plotsAt, PLOT_SIZE, LAKE_PLOT_SIZE, HOUSE_SITE, HOUSE_BUILD_SECONDS, houseDesignForPlot, plotAmenity, homeSource, NODES, VALLEY_NODES, VALLEY_PONDS, valleyWaterId, CENTER_SEATS, centerSeatsAt, centerFireAt, marketAt, noticeBoardAt, isPolluted, houseLevel, house2Level, plotPrice, centerOpen, lakeAt, canRunClinic, hasPerk, isDisasterActive, WILDFIRE_ZONES, isWildfireNode, isRegrowthNode, FLOOD_HAMLET, floodBounds } from '../shared/sim.mjs';

const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.92, ...extra });
const M = {
  wood: mat(0x8a5a35), darkWood: mat(0x5e3d24), thatch: mat(0xc9a45a), wall: mat(0xb8875a),
  stone: mat(0x8f8a80), darkStone: mat(0x595753), blanket: mat(0xb5463a), leaf: mat(0x5f8a3a), soil: mat(0x6b4a2e),
  crop: mat(0x7fb24a), berry: mat(0xc0392b), log: mat(0x7a5232), cut: mat(0xd9b27c),
  blightLeaf: mat(0x7f6b36), blightBerry: mat(0x663826), charred: mat(0x282320), regrowth: mat(0x6ad464, { emissive: 0x1b4d1b }),
  waterWell: mat(0x3a94b8, { roughness: 0.25, emissive: 0x0d2b3a }),
  gold: mat(0xe6b84c, { roughness: 0.35, metalness: 0.45, emissive: 0x4a3108 }),
  crystal: new T.MeshBasicMaterial({ color: 0x6ef2e6 }),
  ember: new T.MeshBasicMaterial({ color: 0xff6e2b }),
  silverFish: mat(0x8bb6c9, { roughness: 0.4, metalness: 0.3 }),
  herbGreen: mat(0x34c27a, { emissive: 0x0f4025 }),
  bannerRed: mat(0xc83e32, { roughness: 0.75 }),
  bannerGold: mat(0xf4ce6a, { roughness: 0.5, emissive: 0x3b2a08 }),
  fire: new T.MeshBasicMaterial({ color: 0xffa040 }), glow: new T.MeshBasicMaterial({ color: 0xffd27a }),
  wildfire: new T.MeshBasicMaterial({ color: 0xff6b24 }),
  wildfireCore: new T.MeshBasicMaterial({ color: 0xffd564 }),
  houseSolid: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.91, flatShading: true }),
  houseGlow: new T.MeshBasicMaterial({ vertexColors: true }),
  smoke: new T.MeshBasicMaterial({ color: 0xe6e8e4, transparent: true, opacity: 0.36, depthWrite: false }),
  darkSmoke: new T.MeshBasicMaterial({ color: 0x2c2826, transparent: true, opacity: 0.48, depthWrite: false }),
  flood: new T.MeshStandardMaterial({ color: 0x3b768c, roughness: 0.25, transparent: true, opacity: 0.62, depthWrite: false }),
};
const BOX = new T.BoxGeometry(1, 1, 1);
const CYL = new T.CylinderGeometry(1, 1, 1, 8);
const TAPER = new T.CylinderGeometry(0.82, 1, 1, 8);
const CONE = new T.ConeGeometry(1, 1, 6);
const ROCK = new T.IcosahedronGeometry(1, 0);
const BALL = new T.IcosahedronGeometry(1, 1);

/** Triangular prism along X (width 1, base depth 2.4 in Z, height 1.25 in Y) for A-frame gables. */
function makeGableGeo() {
  const s = new T.Shape();
  s.moveTo(-1.22, 0); s.lineTo(1.22, 0); s.lineTo(0, 1.28); s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false });
  g.translate(0, 0, -0.07);
  g.rotateY(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}
const GABLE = makeGableGeo();

function part(geo, material, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
  return m;
}

/** Merge many colored primitives into one draw call (matches the baked world's low-poly style). */
function mergeParts(items) {
  const v = [], n = [], c = [], idx = [];
  const mat4 = new T.Matrix4(), nm = new T.Matrix3();
  const pos = new T.Vector3(), norm = new T.Vector3();
  const q = new T.Quaternion(), e = new T.Euler(), sc = new T.Vector3(), tr = new T.Vector3();
  const col = new T.Color();
  for (const p of items) {
    const g = p.geo;
    if (p.quat) q.copy(p.quat);
    else { e.set(p.rx || 0, p.ry || 0, p.rz || 0, 'XYZ'); q.setFromEuler(e); }
    tr.set(p.x || 0, p.y || 0, p.z || 0);
    sc.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    mat4.compose(tr, q, sc);
    nm.getNormalMatrix(mat4);
    col.setHex(p.color);
    const pa = g.attributes.position, na = g.attributes.normal, base = v.length / 3;
    for (let i = 0; i < pa.count; i++) {
      pos.fromBufferAttribute(pa, i).applyMatrix4(mat4);
      v.push(pos.x, pos.y, pos.z);
      if (na) { norm.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); n.push(norm.x, norm.y, norm.z); }
      else n.push(0, 1, 0);
      c.push(col.r, col.g, col.b);
    }
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i)); }
    else { for (let i = 0; i < pa.count; i++) idx.push(base + i); }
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

const UP = new T.Vector3(0, 1, 0);
function addBox(list, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  list.push({ geo: BOX, color, x, y, z, sx, sy, sz, rx, ry, rz });
}
function addCyl(list, color, x, y, z, r, h, rx = 0, ry = 0, rz = 0, geo = CYL) {
  list.push({ geo, color, x, y, z, sx: r, sy: h, sz: r, rx, ry, rz });
}
function addRock(list, color, x, y, z, sx, sy, sz, ry = 0) {
  list.push({ geo: ROCK, color, x, y, z, sx, sy, sz, ry });
}
function addBeam(list, color, a, b, r, geo = CYL) {
  const va = new T.Vector3(...a), vb = new T.Vector3(...b), d = vb.clone().sub(va);
  const len = d.length();
  if (len < 1e-4) return;
  const quat = new T.Quaternion().setFromUnitVectors(UP, d.normalize());
  list.push({ geo, color, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, sx: r, sy: len, sz: r, quat });
}

// Harmonized warm low-poly survival village palette (matches tools/lake-model/scene.mjs).
const PAL = {
  bark: 0x593b24, darkWood: 0x6b472b, wood: 0x8e6038, woodLight: 0xb48450, cut: 0xd9ae74,
  plaster: 0xdecba9, plasterShade: 0xcfb993,
  thatch1: 0xcfa558, thatch2: 0xb78c43, thatchRidge: 0xe0bf76, rope: 0x7a5c3a,
  stone1: 0x8e8779, stone2: 0x9f988a, stone3: 0x767065,
  clay: 0xa86446, iron: 0x3b3936,
  blanket: 0xb84a39, blanketTrim: 0x8d3428, pillow: 0xe9ddc4, straw: 0xc9ae6e, mat: 0xb6955a,
  herb: 0x5c8c40, herbDry: 0x7c9648, flower1: 0xe26a5a, flower2: 0xf0c752,
  relic: 0x59d2c4, relicBase: 0x4b5954,
  glowWindow: 0xffd27a, glowLantern: 0xffbf4d, glowFire: 0xff9b36, glowEmber: 0xffd86b,
};

/** Helper: detailed wooden crate with corner posts and slats. */
function addCrate(list, cx, cy, cz, s, ry = 0) {
  const cos = Math.cos(ry), sin = Math.sin(ry);
  const put = (lx, ly, lz, sx, sy, sz, col) => {
    addBox(list, col, cx + lx * cos + lz * sin, cy + ly, cz - lx * sin + lz * cos, sx, sy, sz, 0, ry, 0);
  };
  put(0, s * 0.5, 0, s * 0.92, s * 0.92, s * 0.92, PAL.darkWood);
  for (const dy of [0.16, 0.5, 0.84]) {
    put(0, s * dy, s * 0.48, s * 0.96, s * 0.16, s * 0.05, PAL.wood);
    put(0, s * dy, -s * 0.48, s * 0.96, s * 0.16, s * 0.05, PAL.wood);
    put(s * 0.48, s * dy, 0, s * 0.05, s * 0.16, s * 0.96, PAL.wood);
    put(-s * 0.48, s * dy, 0, s * 0.05, s * 0.16, s * 0.96, PAL.wood);
  }
  for (const dx of [-0.46, 0.46]) for (const dz of [-0.46, 0.46]) put(s * dx, s * 0.5, s * dz, s * 0.11, s * 1.0, s * 0.11, PAL.cut);
  put(0, s * 0.98, 0, s * 0.98, s * 0.06, s * 0.98, PAL.woodLight);
}

/** Helper: banded wooden supply barrel. */
function addBarrel(list, x, y, z, r, h) {
  addCyl(list, PAL.wood, x, y + h * 0.5, z, r, h, 0, 0, 0, TAPER);
  addCyl(list, PAL.iron, x, y + h * 0.22, z, r * 0.99, h * 0.09);
  addCyl(list, PAL.iron, x, y + h * 0.78, z, r * 0.89, h * 0.09);
  addCyl(list, PAL.cut, x, y + h + 0.015, z, r * 0.78, 0.03);
}

/** Helper: multipane cottage window with shutters & flower box. */
function addWindow(solid, glow, x, y, z, ry = 0, withBox = true) {
  const cos = Math.cos(ry), sin = Math.sin(ry);
  const p = (lx, ly, lz, sx, sy, sz, col, target = solid) => {
    addBox(target, col, x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos, sx, sy, sz, 0, ry, 0);
  };
  // Frame & warm glowing glass
  p(0, 0, 0.02, 0.58, 0.56, 0.09, PAL.bark);
  p(0, 0, 0.055, 0.44, 0.42, 0.03, PAL.glowWindow, glow);
  // Cross mullions (4 panes)
  p(0, 0, 0.075, 0.46, 0.045, 0.03, PAL.bark);
  p(0, 0, 0.075, 0.045, 0.44, 0.03, PAL.bark);
  // Shutters flanking left & right
  p(-0.37, 0, 0.04, 0.16, 0.54, 0.05, PAL.darkWood);
  p(0.37, 0, 0.04, 0.16, 0.54, 0.05, PAL.darkWood);
  // Sill
  p(0, -0.31, 0.07, 0.68, 0.07, 0.14, PAL.woodLight);
  if (withBox) {
    p(0, -0.41, 0.11, 0.56, 0.14, 0.16, PAL.wood);
    p(0, -0.32, 0.12, 0.48, 0.09, 0.12, PAL.herb);
    for (const [fx, col] of [[-0.16, PAL.flower1], [0, PAL.flower2], [0.16, PAL.flower1]]) {
      p(fx, -0.26, 0.12, 0.08, 0.08, 0.08, col);
    }
  }
}

/** Build shared geometry bundles for all 4 house tiers once (reused across all 24 plots). */
function buildHouseTemplates() {
  const levels = [];
  // Roof math: ridge along X at (z=0, y=3.45), eaves at (z=±1.68, y=2.02)
  const roofPitch = Math.atan2(3.45 - 2.02, 1.68); // ~0.705 rad

  // ================= LEVEL 1 · MÁI CHE =================
  // Raised plank deck on corner stones, timber post-and-beam frame with knee braces,
  // layered golden reed thatch A-frame roof, ridge cap with rope ties, entry step & woven mat.
  {
    const s = [];
    // Stone corner & mid footings
    for (const [x, z, r] of [[-1.62, -1.26, 0.28], [0, -1.28, 0.24], [1.62, -1.26, 0.28], [-1.62, 1.26, 0.28], [1.62, 1.26, 0.28]]) {
      addRock(s, PAL.stone1, x, 0.09, z, r, 0.14, r * 0.9, x * 2 + z);
    }
    // Perimeter timber sleepers & plank deck (top at y = 0.24)
    addBox(s, PAL.bark, 0, 0.12, -1.26, 3.48, 0.14, 0.18);
    addBox(s, PAL.bark, 0, 0.12, 1.26, 3.48, 0.14, 0.18);
    addBox(s, PAL.bark, -1.64, 0.12, 0, 0.18, 0.14, 2.52);
    addBox(s, PAL.bark, 1.64, 0.12, 0, 0.18, 0.14, 2.52);
    for (let i = 0; i < 7; i++) {
      const z = -1.14 + i * 0.38;
      const col = i % 2 === 0 ? PAL.wood : PAL.woodLight;
      addBox(s, col, 0, 0.21, z, 3.44, 0.06, 0.34);
    }
    // Front wooden entry step & woven reed mat on the deck
    addBox(s, PAL.wood, 0, 0.09, 1.54, 1.15, 0.14, 0.34);
    addBox(s, PAL.mat, -0.05, 0.255, 0.15, 1.65, 0.025, 1.15);
    // 4 sturdy corner posts + 2 gable king posts
    for (const [x, z] of [[-1.52, -1.18], [1.52, -1.18], [-1.52, 1.18], [1.52, 1.18]]) {
      addCyl(s, PAL.bark, x, 1.21, z, 0.105, 1.98);
      // Diagonal knee braces along X and Z
      const sx = x < 0 ? 1 : -1, sz = z < 0 ? 1 : -1;
      addBeam(s, PAL.darkWood, [x, 1.72, z], [x + sx * 0.44, 2.16, z], 0.048);
      addBeam(s, PAL.darkWood, [x, 1.72, z], [x, 2.16, z + sz * 0.44], 0.048);
    }
    for (const x of [-1.52, 1.52]) {
      addCyl(s, PAL.bark, x, 2.8, 0, 0.085, 1.24);
      addBeam(s, PAL.darkWood, [x, 2.18, -1.24], [x, 2.18, 1.24], 0.075);
    }
    // Wall plates & ridge pole with light cut-wood ends
    addBeam(s, PAL.darkWood, [-1.88, 2.18, -1.18], [1.88, 2.18, -1.18], 0.075);
    addBeam(s, PAL.darkWood, [-1.88, 2.18, 1.18], [1.88, 2.18, 1.18], 0.075);
    addBeam(s, PAL.bark, [-2.12, 3.42, 0], [2.12, 3.42, 0], 0.085);
    for (const x of [-2.13, 2.13]) addCyl(s, PAL.cut, x, 3.42, 0, 0.078, 0.025, 0, 0, Math.PI / 2);
    // Visible rafters under the thatch
    for (const x of [-1.52, -0.5, 0.5, 1.52]) {
      addBeam(s, PAL.darkWood, [x, 3.36, 0], [x, 1.96, -1.66], 0.048);
      addBeam(s, PAL.darkWood, [x, 3.36, 0], [x, 1.96, 1.66], 0.048);
    }
    // Layered golden reed thatch A-roof (main slope + stepped overlapping reed courses)
    const cosP = Math.cos(roofPitch), sinP = Math.sin(roofPitch);
    for (const side of [-1, 1]) {
      const rx = side * roofPitch;
      // Main thick thatch slope resting cleanly on the rafters
      addBox(s, PAL.thatch1, 0, 2.77, side * 0.84, 4.06, 0.16, 2.28, rx, 0, 0);
      // Stepped lower reed course near eaves for layered thatch silhouette
      addBox(s, PAL.thatch2, 0, 2.38 + 0.06 * cosP, side * (1.30 + 0.06 * sinP), 4.14, 0.12, 1.04, rx, 0, 0);
      // Upper crown reed course near ridge
      addBox(s, PAL.thatchRidge, 0, 3.14 + 0.07 * cosP, side * (0.40 + 0.07 * sinP), 4.04, 0.12, 0.90, rx, 0, 0);
    }
    // Tied reed ridge cap & rope bindings
    addCyl(s, PAL.thatchRidge, 0, 3.51, 0, 0.16, 4.12, 0, 0, Math.PI / 2);
    for (let i = -2; i <= 2; i++) addBox(s, PAL.rope, i * 0.84, 3.51, 0, 0.07, 0.33, 0.33);
    levels.push({ solid: mergeParts(s), glow: null });
  }

  // ================= LEVEL 2 · GIƯỜNG & BẾP PHỤ =================
  // Half-timbered wattle-and-daub back & side walls + gables, shuttered side window,
  // detailed wooden bed (frame, posts, straw mattress, blanket, pillow),
  // indoor clay & stone stove with iron pot, glowing embers & firewood stack.
  {
    const s = [], g = [];
    // Stone plinth along back & sides
    addBox(s, PAL.stone1, 0, 0.39, -1.20, 3.12, 0.32, 0.19);
    addBox(s, PAL.stone2, -1.52, 0.39, 0, 0.19, 0.32, 2.42);
    addBox(s, PAL.stone2, 1.52, 0.39, 0, 0.19, 0.32, 2.42);
    // Warm cream plaster walls (back, left, right)
    addBox(s, PAL.plaster, 0, 1.36, -1.20, 2.98, 1.64, 0.13);
    addBox(s, PAL.plasterShade, -1.52, 1.36, 0, 0.13, 1.64, 2.32);
    addBox(s, PAL.plasterShade, 1.52, 1.36, 0, 0.13, 1.64, 2.32);
    // Half-timber wall framing (mid-rails & vertical studs)
    addBox(s, PAL.darkWood, 0, 1.32, -1.20, 3.04, 0.09, 0.17);
    addBox(s, PAL.darkWood, -1.52, 1.32, 0, 0.17, 0.09, 2.36);
    addBox(s, PAL.darkWood, 1.52, 1.32, 0, 0.17, 0.09, 2.36);
    for (const x of [-0.52, 0.52]) addBox(s, PAL.darkWood, x, 1.36, -1.20, 0.09, 1.64, 0.17);
    // Triangular gable walls closing left & right roof peaks + attic timber trim
    s.push({ geo: GABLE, color: PAL.plasterShade, x: -1.52, y: 2.16, z: 0 });
    s.push({ geo: GABLE, color: PAL.plasterShade, x: 1.52, y: 2.16, z: 0 });
    for (const x of [-1.52, 1.52]) {
      addBox(s, PAL.darkWood, x, 2.18, 0, 0.18, 0.10, 2.44);
      addBox(s, PAL.bark, x * 1.03, 2.74, 0, 0.06, 0.28, 0.28); // small attic vent
    }
    // Small shuttered side window on left wall
    addWindow(s, g, -1.57, 1.24, 0.05, -Math.PI / 2, false);

    // ---- Detailed Wooden Bed (left interior) ----
    const bx = -0.82, bz = -0.44;
    for (const [dx, dz, h] of [[-0.46, -0.56, 0.74], [0.46, -0.56, 0.74], [-0.46, 0.56, 0.54], [0.46, 0.56, 0.54]]) {
      addBox(s, PAL.bark, bx + dx, 0.24 + h * 0.5, bz + dz, 0.09, h, 0.09);
    }
    addBox(s, PAL.darkWood, bx, 0.72, bz - 0.56, 0.94, 0.36, 0.07); // headboard
    addBox(s, PAL.wood, bx, 0.44, bz, 0.96, 0.14, 1.16); // bed frame
    addBox(s, PAL.straw, bx, 0.55, bz, 0.88, 0.12, 1.06); // mattress
    addBox(s, PAL.blanket, bx, 0.62, bz + 0.14, 0.92, 0.09, 0.78); // folded blanket
    addBox(s, PAL.blanketTrim, bx, 0.668, bz - 0.18, 0.92, 0.025, 0.11); // blanket fold trim
    addBox(s, PAL.pillow, bx, 0.65, bz - 0.36, 0.62, 0.13, 0.26); // linen pillow

    // ---- Indoor Clay & Stone Stove (right interior) ----
    const sx = 0.88, sz = -0.66;
    addCyl(s, PAL.stone1, sx, 0.31, sz, 0.44, 0.14); // stone hearth base
    addCyl(s, PAL.clay, sx, 0.62, sz, 0.35, 0.52, 0, 0, 0, TAPER); // clay stove body
    addBox(s, PAL.iron, sx, 0.52, sz + 0.30, 0.24, 0.22, 0.08); // firebox opening frame
    addBox(g, PAL.glowFire, sx, 0.50, sz + 0.33, 0.16, 0.14, 0.04); // glowing embers
    // Iron cooking pot on top of stove
    addCyl(s, PAL.iron, sx, 0.98, sz, 0.23, 0.24, 0, 0, 0, TAPER);
    addCyl(s, PAL.darkWood, sx, 1.11, sz, 0.21, 0.04); // pot lid
    addCyl(s, PAL.iron, sx + 0.16, 1.65, sz - 0.14, 0.075, 1.45); // flue pipe up to roof
    // Small firewood bundle beside stove
    for (let i = 0; i < 3; i++) {
      addCyl(s, PAL.bark, 1.24, 0.32 + (i === 2 ? 0.11 : 0), -0.05 + (i === 2 ? 0.05 : i * 0.12), 0.06, 0.42, 0, 0, Math.PI / 2);
    }
    levels.push({ solid: mergeParts(s), glow: mergeParts(g) });
  }

  // ================= LEVEL 3 · BÀN CHẾ TẠO & KHO =================
  // Right side: covered workshop lean-to with sturdy workbench, iron anvil, tools,
  // hanging dried herbs (3 herbs cost) & glowing jade relic stand (1 relic cost).
  // Left side: covered supply depot with detailed slatted crates, banded barrel & firewood stack.
  {
    const s = [], g = [];
    // ---- Right Workshop Lean-to (x = +1.55 .. +2.78) ----
    for (const z of [-0.95, 0.95]) {
      addCyl(s, PAL.bark, 2.66, 0.85, z, 0.08, 1.68);
      addRock(s, PAL.stone1, 2.66, 0.07, z, 0.18, 0.12, 0.18, z);
      addBeam(s, PAL.darkWood, [2.66, 1.32, z], [2.25, 1.66, z], 0.04);
      addBeam(s, PAL.darkWood, [1.54, 2.04, z], [2.78, 1.60, z], 0.055);
    }
    addBeam(s, PAL.darkWood, [2.66, 1.64, -1.06], [2.66, 1.64, 1.06], 0.06);
    // Plank awning roof over workshop
    for (let i = 0; i < 6; i++) {
      const z = -0.92 + i * 0.37;
      addBox(s, i % 2 === 0 ? PAL.wood : PAL.darkWood, 2.16, 1.86, z, 1.34, 0.07, 0.34, 0, 0, -0.34);
    }
    // Craftsman's Workbench
    addBox(s, PAL.woodLight, 2.15, 0.80, 0.05, 0.78, 0.09, 1.56); // tabletop
    addBox(s, PAL.wood, 2.15, 0.32, 0.05, 0.64, 0.06, 1.36); // lower shelf
    for (const [x, z] of [[1.84, -0.58], [2.46, -0.58], [1.84, 0.68], [2.46, 0.68]]) {
      addBox(s, PAL.bark, x, 0.40, z, 0.09, 0.78, 0.09);
    }
    // Mini iron anvil on front end of bench
    addBox(s, PAL.iron, 2.18, 0.88, 0.48, 0.22, 0.08, 0.32);
    addBox(s, PAL.iron, 2.18, 0.96, 0.48, 0.14, 0.12, 0.18);
    addBox(s, PAL.iron, 2.18, 1.04, 0.50, 0.22, 0.09, 0.40);
    // Wooden mallet lying on bench
    addBox(s, PAL.cut, 2.12, 0.87, -0.05, 0.06, 0.05, 0.32, 0, 0.4, 0);
    addBox(s, PAL.darkWood, 2.22, 0.89, -0.18, 0.14, 0.11, 0.10, 0, 0.4, 0);
    // Ancient jade relic crystal on wooden pedestal (back of bench)
    addBox(s, PAL.relicBase, 2.15, 0.89, -0.48, 0.24, 0.10, 0.24);
    g.push({ geo: ROCK, color: PAL.relic, x: 2.15, y: 1.08, z: -0.48, sx: 0.11, sy: 0.18, sz: 0.11, ry: 0.5 });
    // 3 hanging herb bundles under workshop eave
    for (let i = 0; i < 3; i++) {
      const hz = -0.55 + i * 0.52;
      addBeam(s, PAL.rope, [2.56, 1.64, hz], [2.56, 1.38, hz], 0.014);
      s.push({ geo: CONE, color: i % 2 === 0 ? PAL.herb : PAL.herbDry, x: 2.56, y: 1.24, z: hz, sx: 0.11, sy: 0.26, sz: 0.11, rx: Math.PI });
    }

    // ---- Left Covered Storage Nook (x = -2.72 .. -1.55) ----
    for (const z of [-0.95, 0.95]) {
      addCyl(s, PAL.bark, -2.62, 0.84, z, 0.075, 1.66);
      addBeam(s, PAL.darkWood, [-1.54, 2.02, z], [-2.74, 1.60, z], 0.055);
    }
    addBeam(s, PAL.darkWood, [-2.62, 1.62, -1.04], [-2.62, 1.62, 1.04], 0.055);
    for (let i = 0; i < 6; i++) {
      const z = -0.92 + i * 0.37;
      addBox(s, i % 2 === 0 ? PAL.darkWood : PAL.wood, -2.14, 1.84, z, 1.28, 0.07, 0.34, 0, 0, 0.34);
    }
    // Detailed slatted crates & banded supply barrel
    addCrate(s, -2.18, 0.0, 0.45, 0.62, 0.22);
    addCrate(s, -2.14, 0.62, 0.40, 0.44, -0.35);
    addBarrel(s, -2.18, 0.0, -0.52, 0.28, 0.72);
    // Stacked cut firewood logs along left plinth
    for (let row = 0; row < 2; row++) {
      for (let k = 0; k < 3 - row; k++) {
        const lz = -0.18 + k * 0.17 + row * 0.085, ly = 0.09 + row * 0.145;
        addCyl(s, PAL.bark, -1.78, ly, lz, 0.075, 0.56, 0, 0, Math.PI / 2);
        addCyl(s, PAL.cut, -2.07, ly, lz, 0.068, 0.015, 0, 0, Math.PI / 2);
      }
    }
    levels.push({ solid: mergeParts(s), glow: mergeParts(g) });
  }

  // ================= LEVEL 4 · NHÀ HOÀN CHỈNH =================
  // Full half-timbered front wall, paneled wooden door with iron handle & stone step,
  // gabled front porch portico with hanging warm village lantern,
  // 2 glowing multipane front windows with shutters & flower boxes,
  // tall masonry stone chimney with stepped cap, decorative roof bargeboards & relic ridge finials.
  {
    const s = [], g = [];
    // Stone plinth & timber-framed front wall (z = +1.18) leaving doorway x ∈ [-0.44, +0.44]
    for (const side of [-1, 1]) {
      addBox(s, PAL.stone1, side * 1.00, 0.39, 1.18, 1.12, 0.32, 0.19);
      addBox(s, PAL.plaster, side * 1.00, 1.36, 1.18, 1.06, 1.64, 0.13);
      addBox(s, PAL.darkWood, side * 1.00, 1.32, 1.18, 1.08, 0.09, 0.17);
    }
    // Over-door wall & lintel
    addBox(s, PAL.plaster, 0, 1.98, 1.18, 0.92, 0.42, 0.13);
    addBox(s, PAL.bark, 0, 1.78, 1.20, 1.04, 0.11, 0.20); // heavy lintel beam
    for (const x of [-0.46, 0.46]) addBox(s, PAL.bark, x, 1.01, 1.20, 0.10, 1.54, 0.18); // door jambs

    // Paneled wooden front door + battens + iron ring handle + stone threshold
    addBox(s, PAL.wood, 0, 1.00, 1.19, 0.82, 1.48, 0.08);
    for (const dx of [-0.24, 0, 0.24]) addBox(s, PAL.darkWood, dx, 1.00, 1.235, 0.03, 1.46, 0.02);
    for (const dy of [0.58, 1.42]) addBox(s, PAL.darkWood, 0, dy, 1.24, 0.78, 0.09, 0.03);
    addBox(s, PAL.iron, 0.28, 0.98, 1.26, 0.09, 0.12, 0.05); // iron handle plate
    addRock(s, PAL.stone2, 0, 0.08, 1.78, 0.76, 0.12, 0.34, 0.08); // front stepping stone

    // Front Porch Portico (z = 1.20 .. 1.84)
    for (const x of [-0.76, 0.76]) {
      addCyl(s, PAL.bark, x, 1.06, 1.72, 0.075, 1.92);
      addRock(s, PAL.stone1, x, 0.08, 1.72, 0.18, 0.12, 0.18, x);
      addBeam(s, PAL.darkWood, [x, 1.62, 1.72], [x, 1.96, 1.32], 0.042);
    }
    addBeam(s, PAL.darkWood, [-0.88, 1.96, 1.72], [0.88, 1.96, 1.72], 0.065);
    // Porch small gabled roof & jade relic crest
    addBox(s, PAL.thatch1, -0.48, 2.18, 1.52, 1.04, 0.11, 0.92, 0, 0, 0.42);
    addBox(s, PAL.thatch1, 0.48, 2.18, 1.52, 1.04, 0.11, 0.92, 0, 0, -0.42);
    addBox(s, PAL.thatchRidge, 0, 2.40, 1.52, 0.16, 0.12, 0.94);
    g.push({ geo: ROCK, color: PAL.relic, x: 0, y: 2.22, z: 1.96, sx: 0.09, sy: 0.12, sz: 0.06, ry: 0.4 });

    // Hanging Warm Village Lantern on right porch post (matches scene.mjs camp lantern)
    addBeam(s, PAL.bark, [0.76, 1.88, 1.72], [1.06, 1.88, 1.76], 0.036);
    addBeam(s, PAL.rope, [1.02, 1.88, 1.76], [1.02, 1.66, 1.76], 0.016);
    addBox(s, PAL.iron, 1.02, 1.63, 1.76, 0.22, 0.05, 0.22); // lantern cap
    addBox(s, PAL.iron, 1.02, 1.36, 1.76, 0.20, 0.05, 0.20); // lantern base
    addBox(g, PAL.glowLantern, 1.02, 1.50, 1.76, 0.16, 0.22, 0.16); // warm glowing glass

    // Two Lit Front Windows with Shutters & Flower Boxes
    addWindow(s, g, -1.00, 1.18, 1.24, 0, true);
    addWindow(s, g, 1.00, 1.18, 1.24, 0, true);

    // Tall Masonry Stone Chimney rising above the L2 stove (x = +0.92, z = -0.66)
    const cx = 0.92, cz = -0.66;
    const tiers = [
      [2.35, 0.56, 0.56, PAL.stone1], [2.85, 0.52, 0.52, PAL.stone2],
      [3.35, 0.48, 0.48, PAL.stone3], [3.82, 0.46, 0.46, PAL.stone1],
    ];
    for (const [y, w, h, col] of tiers) addBox(s, col, cx, y, cz, w, h, w);
    // Corner masonry collar at roof join & stepped chimney crown
    addBox(s, PAL.stone3, cx, 2.94, cz, 0.62, 0.16, 0.62);
    addBox(s, PAL.stone2, cx, 4.10, cz, 0.62, 0.14, 0.62);
    addBox(s, PAL.stone3, cx, 4.21, cz, 0.42, 0.12, 0.42);
    addBox(s, PAL.iron, cx, 4.28, cz, 0.26, 0.04, 0.26); // dark flue top

    // Grand Roof Bargeboards & Crossed Ridge Finials (distinctive L4 crown silhouette)
    for (const x of [-2.06, 2.06]) {
      addBeam(s, PAL.bark, [x, 3.52, 0], [x, 2.04, -1.72], 0.058);
      addBeam(s, PAL.bark, [x, 3.52, 0], [x, 2.04, 1.72], 0.058);
      // Crossed ridge finial horns
      addBeam(s, PAL.bark, [x, 3.42, -0.14], [x, 3.76, 0.16], 0.045);
      addBeam(s, PAL.bark, [x, 3.42, 0.14], [x, 3.76, -0.16], 0.045);
    }
    levels.push({ solid: mergeParts(s), glow: mergeParts(g) });
  }

  return levels;
}

const HOUSE_TEMPLATES = buildHouseTemplates();

/** A house in 4 steps; level n shows the parts of levels 1..n. Door faces +z (towards the centre). */
export function makeHouse() {
  const levels = HOUSE_TEMPLATES.map(tpl => {
    const g = new T.Group();
    const solid = new T.Mesh(tpl.solid, M.houseSolid);
    solid.castShadow = true;
    solid.receiveShadow = true;
    g.add(solid);
    if (tpl.glow) {
      const glow = new T.Mesh(tpl.glow, M.houseGlow);
      g.add(glow);
    }
    return g;
  });
  // Animated rising chimney smoke puffs on Level 4
  const smoke = [];
  for (let i = 0; i < 3; i++) {
    const puff = new T.Mesh(BALL, M.smoke);
    puff.position.set(0.92, 4.45 + i * 0.38, -0.66);
    puff.scale.setScalar(0.14 + i * 0.04);
    levels[3].add(puff);
    smoke.push(puff);
  }
  const g = new T.Group();
  g.add(...levels);
  return { group: g, levels, smoke };
}

function makeHearth() {
  const s = [], fl = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    addRock(s, i % 2 === 0 ? PAL.stone1 : PAL.stone2, Math.cos(a) * 0.52, 0.11, Math.sin(a) * 0.52, 0.19, 0.14, 0.17, a);
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 1.05;
    addCyl(s, PAL.bark, 0, 0.12 + i * 0.04, 0, 0.06, 0.72, Math.PI / 2, a, 0);
  }
  fl.push({ geo: CONE, color: PAL.glowFire, x: 0, y: 0.34, z: 0, sx: 0.22, sy: 0.46, sz: 0.22 });
  fl.push({ geo: CONE, color: PAL.glowEmber, x: 0.06, y: 0.30, z: -0.04, sx: 0.14, sy: 0.34, sz: 0.14, rz: -0.18 });
  const g = new T.Group();
  const base = new T.Mesh(mergeParts(s), M.houseSolid);
  base.castShadow = true; base.receiveShadow = true;
  const flame = new T.Mesh(mergeParts(fl), M.houseGlow);
  g.add(base, flame);
  return g;
}

function makeGarden() {
  const s = [];
  // Timber-framed raised garden bed
  addBox(s, PAL.wood, 0, 0.10, -0.94, 1.72, 0.18, 0.10);
  addBox(s, PAL.wood, 0, 0.10, 0.94, 1.72, 0.18, 0.10);
  addBox(s, PAL.wood, -0.82, 0.10, 0, 0.10, 0.18, 1.88);
  addBox(s, PAL.wood, 0.82, 0.10, 0, 0.10, 0.18, 1.88);
  addBox(s, 0x6b4a2e, 0, 0.08, 0, 1.56, 0.12, 1.78);
  // Furrowed soil ridges & leafy crop rows
  for (let r = 0; r < 3; r++) {
    const rx = -0.48 + r * 0.48;
    addBox(s, 0x573a22, rx, 0.15, 0, 0.26, 0.05, 1.62);
    for (let c = 0; c < 4; c++) {
      const cz = -0.66 + c * 0.44;
      const col = (r + c) % 2 === 0 ? 0x7fb24a : 0x5f8a3a;
      s.push({ geo: ROCK, color: col, x: rx, y: 0.24, z: cz, sx: 0.16, sy: 0.13, sz: 0.16, ry: r + c });
    }
  }
  const m = new T.Mesh(mergeParts(s), M.houseSolid);
  m.castShadow = true; m.receiveShadow = true;
  const g = new T.Group();
  g.add(m);
  return g;
}

/** A square outline on the ground (PLOT_SIZE wide). */
function plotOutline(size) {
  const h = size / 2, w = 0.14;
  const shape = new T.Shape([new T.Vector2(-h, -h), new T.Vector2(h, -h), new T.Vector2(h, h), new T.Vector2(-h, h)]);
  shape.holes.push(new T.Path([new T.Vector2(-h + w, -h + w), new T.Vector2(-h + w, h - w), new T.Vector2(h - w, h - w), new T.Vector2(h - w, -h + w)]));
  const geo = new T.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

// The shelter already has its main roof at level 1. The porch and finish follow with the upgrades.
const HOMESTEAD_PARTS = [[], [1, 2, 3, 4, 5, 6, 8, 9], [7], [10], [11]];

function makeHomestead(model) {
  const group = new T.Group();
  const stages = HOMESTEAD_PARTS.map(ids => ids.map(id => model.meshes.get(id).clone(true)));
  if (model.meshes.has(12)) stages[4].push(model.meshes.get(12).clone(true));
  group.add(...stages.flat());
  group.scale.setScalar(HOUSE_SITE.scale);
  group.position.z = HOUSE_SITE.z;
  return { group, stages };
}

function createTradeAmenity(kind) {
  const g = new T.Group();
  if (kind === 'water') {
    g.add(part(CYL, M.stone, 0, 0.27, 0, 0.63, 0.54, 0.63), part(CYL, M.darkWood, 0, 0.58, 0, 0.49, 0.06, 0.49));
    for (const x of [-0.55, 0.55]) g.add(part(BOX, M.wood, x, 0.79, 0, 0.11, 1.57, 0.14));
    g.add(part(BOX, M.darkWood, 0, 1.56, 0, 1.23, 0.11, 0.18));
  } else if (kind === 'food' || kind === 'herbs') {
    g.add(makeGarden());
  } else if (kind === 'wood' || kind === 'reeds') {
    g.add(part(BOX, M.darkWood, 0, 0.16, 0, 1.32, 0.22, 1.13));
    for (const [x, y] of [[-0.38, 0.37], [0, 0.37], [0.38, 0.37], [-0.2, 0.68], [0.2, 0.68]]) {
      const log = part(CYL, kind === 'wood' ? M.log : M.wood, x, y, 0, 0.19, 1.29, 0.19);
      log.rotation.x = Math.PI / 2;
      g.add(log, part(CYL, M.wood, x, y, 0.654, 0.165, 0.035, 0.165));
      g.children.at(-1).rotation.x = Math.PI / 2;
    }
  } else {
    for (const x of [-0.51, 0.51]) g.add(part(BOX, M.darkWood, x, 0.43, 0, 0.12, 0.86, 0.58));
    g.add(part(BOX, M.wood, 0, 0.9, 0, 1.38, 0.15, 0.72),
      part(BOX, kind === 'coal' ? M.stone : M.darkWood, 0.28, 1.05, 0, 0.32, 0.20, 0.35));
  }
  return g;
}

export function createHomesteads(scene, makeLabel, loadHouse, floor = () => 0, valley = false) {
  const root = new T.Group();
  root.name = 'homesteads';
  scene.add(root);

  // ---- plots & houses ----
  const plotSize = valley ? PLOT_SIZE : LAKE_PLOT_SIZE;
  const outlineGeo = plotOutline(plotSize);
  const fillGeo = new T.PlaneGeometry(plotSize, plotSize);
  fillGeo.rotateX(-Math.PI / 2);
  const freeLine = new T.MeshBasicMaterial({ color: 0xf3e2b0, transparent: true, opacity: 0.55, depthWrite: false });
  const takenLine = new T.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9, depthWrite: false });
  const fillMat = new T.MeshBasicMaterial({ color: 0x8a6a42, transparent: true, opacity: 0.22, depthWrite: false });
  const clinicBoardMat = new T.MeshBasicMaterial({ color: 0xf4fbf8 });
  const clinicCrossMat = new T.MeshBasicMaterial({ color: 0x22c58b });
  function makeClinicSign() {
    const s = new T.Group();
    s.add(part(CYL, M.darkWood, 0, 0.9, 0, 0.06, 1.8, 0.06));
    s.add(part(BOX, clinicBoardMat, 0, 1.75, 0, 0.85, 0.85, 0.1));
    s.add(part(BOX, clinicCrossMat, 0, 1.75, 0.06, 0.52, 0.16, 0.04));
    s.add(part(BOX, clinicCrossMat, 0, 1.75, 0.06, 0.16, 0.52, 0.04));
    s.add(part(BOX, clinicCrossMat, 0, 1.75, -0.06, 0.52, 0.16, 0.04));
    s.add(part(BOX, clinicCrossMat, 0, 1.75, -0.06, 0.16, 0.52, 0.04));
    s.position.set(valley ? 1.75 : 5.7, 0, valley ? 1.75 : 4.9);
    s.visible = false;
    return s;
  }

  // 🗿 Bảo Tháp Giữ Kho (relic-crafted vault tower, back-left corner of plot).
  function makeVault() {
    const g = new T.Group();
    g.add(part(BOX, M.darkStone, 0, 0.18, 0, 0.95, 0.36, 0.95));
    g.add(part(TAPER, M.stone, 0, 0.85, 0, 0.44, 1.05, 0.44));
    g.add(part(BOX, M.gold, 0, 0.52, 0, 0.72, 0.08, 0.72));
    g.add(part(BOX, M.gold, 0, 1.38, 0, 0.62, 0.09, 0.62));
    g.add(part(CONE, M.darkStone, 0, 1.66, 0, 0.44, 0.48, 0.44));
    const gem = part(ROCK, M.crystal, 0, 2.12, 0, 0.18, 0.28, 0.18);
    g.add(gem);
    g.userData.gem = gem;
    g.position.set(-1.75, 0, -1.65);
    g.visible = false;
    return g;
  }

  // 7 Trade-perk landmarks for Thợ cả+ (built lazily per plot, placed at back-right corner (1.75, 0, -1.55)).
  function makeTradePerk(skill) {
    const g = new T.Group();
    g.position.set(1.75, 0, -1.55);
    if (skill === 'water') {
      // 💧 Giếng nhà: stone well, blue water, twin posts & thatch roof.
      g.add(part(CYL, M.stone, 0, 0.36, 0, 0.56, 0.72, 0.56));
      g.add(part(CYL, M.waterWell, 0, 0.68, 0, 0.43, 0.08, 0.43));
      for (const sx of [-0.46, 0.46]) g.add(part(CYL, M.darkWood, sx, 1.15, 0, 0.06, 1.2, 0.06));
      g.add(part(CYL, M.wood, 0, 1.35, 0, 0.04, 0.92, 0.04, 0, 0, Math.PI / 2));
      g.add(part(CYL, M.darkWood, 0, 1.02, 0, 0.14, 0.24, 0.14)); // hanging bucket
      g.add(part(BOX, M.thatch, 0, 1.82, -0.24, 1.25, 0.1, 0.66, 0, 0.48, 0));
      g.add(part(BOX, M.thatch, 0, 1.82, 0.24, 1.25, 0.1, 0.66, 0, -0.48, 0));
    } else if (skill === 'food') {
      // 🍎 Vườn cây nhà: lush mini fruit tree with bright red apples (wilts during blight).
      g.add(part(CYL, M.darkWood, 0, 0.65, 0, 0.14, 1.3, 0.14));
      const foliage = [];
      const fruits = [];
      for (const [cx, cy, cz, r] of [[0, 1.55, 0, 0.68], [-0.4, 1.35, 0.25, 0.46], [0.42, 1.38, -0.22, 0.44]]) {
        const leaf = part(BALL, M.leaf, cx, cy, cz, r, r * 0.85, r);
        g.add(leaf); foliage.push(leaf);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const fr = part(BALL, M.berry, Math.cos(a) * 0.56, 1.38 + (i % 2) * 0.26, Math.sin(a) * 0.56, 0.12, 0.12, 0.12);
        g.add(fr); fruits.push(fr);
      }
      g.userData.foliage = foliage;
      g.userData.fruits = fruits;
    } else if (skill === 'wood') {
      // 🪵 Lò đốt than: domed charcoal kiln with glowing orange ember mouth & smoke puff.
      g.add(part(TAPER, M.darkStone, 0, 0.55, 0, 0.62, 1.1, 0.62));
      g.add(part(CONE, M.darkStone, 0, 1.25, 0, 0.46, 0.42, 0.46));
      const ember = part(BOX, M.ember, 0, 0.34, 0.54, 0.38, 0.34, 0.12);
      g.add(ember);
      const puff = part(BALL, M.smoke, 0, 1.75, 0, 0.18, 0.18, 0.18);
      g.add(puff);
      g.userData.ember = ember;
      g.userData.puff = puff;
    } else if (skill === 'reeds') {
      // 🎣 Giàn phơi cá: twin timber posts, crossbar, 3 hanging silver fish & woven trap.
      for (const sx of [-0.55, 0.55]) g.add(part(CYL, M.darkWood, sx, 0.72, 0, 0.06, 1.44, 0.06));
      g.add(part(CYL, M.wood, 0, 1.38, 0, 0.05, 1.3, 0.05, 0, 0, Math.PI / 2));
      for (const fx of [-0.32, 0, 0.32]) {
        g.add(part(BALL, M.silverFish, fx, 1.05, 0, 0.09, 0.28, 0.05));
        g.add(part(CONE, M.silverFish, fx, 0.78, 0, 0.08, 0.14, 0.04));
      }
      g.add(part(CYL, M.thatch, 0, 0.22, 0.25, 0.26, 0.55, 0.26, 0, 0, Math.PI / 2));
    } else if (skill === 'herbs') {
      // 🌿 Kệ thuốc Trạm xá: apothecary herb-drying shelf + glowing green tonic jars.
      g.add(part(BOX, M.darkWood, 0, 0.52, 0, 1.05, 0.1, 0.5));
      g.add(part(BOX, M.wood, 0, 1.02, 0, 1.05, 0.08, 0.46));
      for (const sx of [-0.46, 0.46]) g.add(part(CYL, M.darkWood, sx, 0.75, 0, 0.05, 1.5, 0.05));
      g.add(part(BOX, M.thatch, 0, 1.52, 0, 1.18, 0.1, 0.68, 0, 0.18, 0));
      for (const bx of [-0.28, 0, 0.28]) {
        g.add(part(CYL, M.herbGreen, bx, 0.72, 0.04, 0.1, 0.28, 0.1));
        g.add(part(BALL, M.leaf, bx, 1.18, 0, 0.14, 0.12, 0.14));
      }
    } else if (skill === 'relic') {
      // 🏺 Đài Cổ Vật: stone pedestal + rotating golden artifact orb & rune ring.
      g.add(part(BOX, M.darkStone, 0, 0.15, 0, 0.82, 0.3, 0.82));
      g.add(part(CYL, M.stone, 0, 0.68, 0, 0.32, 0.8, 0.32));
      const relicOrb = part(ROCK, M.gold, 0, 1.48, 0, 0.26, 0.26, 0.26);
      const ring = new T.Mesh(new T.TorusGeometry(0.42, 0.035, 6, 18), M.crystal);
      ring.position.y = 1.48;
      g.add(relicOrb, ring);
      g.userData.relicOrb = relicOrb;
      g.userData.ring = ring;
    } else if (skill === 'support') {
      // 🤝 Cột cờ Cứu hộ: tall rescue banner pole with crimson-gold pennant & bright beacon top.
      g.add(part(CYL, M.darkWood, 0, 1.2, 0, 0.06, 2.4, 0.06));
      const flag = new T.Group();
      flag.position.set(0.05, 1.92, 0);
      flag.add(part(BOX, M.bannerRed, 0.42, 0, 0, 0.84, 0.56, 0.05));
      flag.add(part(BOX, M.bannerGold, 0.42, 0, 0.03, 0.36, 0.12, 0.03));
      flag.add(part(BOX, M.bannerGold, 0.42, 0, 0.03, 0.12, 0.36, 0.03));
      flag.add(part(BOX, M.bannerGold, 0.42, 0, -0.03, 0.36, 0.12, 0.03));
      flag.add(part(BOX, M.bannerGold, 0.42, 0, -0.03, 0.12, 0.36, 0.03));
      const topOrb = part(BALL, M.glow, 0, 2.46, 0, 0.15, 0.15, 0.15);
      g.add(flag, topOrb);
      g.userData.flag = flag;
    }
    return g;
  }

  const plots = plotsAt(valley ? {mapId: 'valley'} : null).map(p => {
    const g = new T.Group();
    g.position.set(p.x, floor(p.x, p.z), p.z);
    if (valley) g.rotation.y = Math.atan2((p.faceX ?? 0) - p.x, (p.faceZ ?? 0) - p.z);
    const layout = new T.Group();
    layout.rotation.y = p.yaw ?? 0;
    const line = new T.Mesh(outlineGeo, freeLine);
    line.position.y = 0.1;
    const fill = new T.Mesh(fillGeo, fillMat);
    fill.position.y = 0.08;
    const hearth = makeHearth(); hearth.position.set(valley ? 1.25 : 7.1, 0, 1.8);
    const garden = makeGarden(); garden.position.set(valley ? -1.25 : -6.7, 0, valley ? 1.5 : -1.15);
    if (valley) garden.scale.set(0.95, 1, 0.6);
    const clinicSign = makeClinicSign();
    const vault = makeVault();
    if (!valley) vault.position.set(-6.5, 0, -4.2);
    const house = valley ? makeHouse() : null;
    if (house) {
      house.group.scale.setScalar(0.8);
      house.group.position.z = -0.55;
      layout.add(house.group);
    }
    layout.add(hearth, garden, clinicSign, vault);
    g.add(line, fill, layout);
    root.add(g);
    return { p, g, layout, line, hearth, garden, clinicSign, vault, perkSkill: null, perkMesh: null,
      tag: null, tagText: '', modelId: null, house, amenity: null };
  });

  // ---- the market stall: goods sold for coins pile up here (the centre store) ----
  const stall = new T.Group();
  const market=marketAt(valley ? {mapId:"valley"} : null);
  stall.position.set(market.x, floor(market.x,market.z), market.z);
  stall.rotation.y = 0; // faces South (+z) into the Village Square
  stall.add(part(BOX, M.darkWood, 0, 0.55, 0, 2.2, 1.1, 0.8));
  stall.add(part(BOX, M.wood, 0, 1.12, 0, 2.4, 0.08, 1.0));
  for (const x of [-1.1, 1.1]) stall.add(part(CYL, M.wood, x, 1.2, -0.45, 0.07, 2.4, 0.07));
  stall.add(part(BOX, mat(0xc0563a), 0, 2.45, -0.15, 2.6, 0.08, 1.3, 0, -0.35));
  const pileMats = [M.berry, M.log, M.stone, M.crop];
  const piles = pileMats.map((m, i) => { const b = part(BALL, m, -0.8 + i * 0.53, 1.25, 0.05, 0.2, 0.14, 0.2); stall.add(b); return b; });
  root.add(stall);
  const marketTag = makeLabel('🪙 Chợ trung tâm', '#f0cf6a');
  marketTag.position.set(market.x, floor(market.x,market.z)+4.4, market.z);
  marketTag.scale.set(6.2, 1.2, 1);
  root.add(marketTag);

  // ---- the village notice board: P2P commissions & barter + open/closed lantern ----
  const boardGroup = new T.Group();
  const board=noticeBoardAt(layout);
  boardGroup.position.set(board.x, floor(board.x,board.z), board.z);
  const nbSolid = [];
  // Stone footings & twin timber posts
  for (const x of [-0.95, 0.95]) {
    addRock(nbSolid, PAL.stone1, x, 0.1, 0, 0.24, 0.14, 0.24, x * 2);
    addCyl(nbSolid, PAL.bark, x, 1.25, 0, 0.09, 2.45);
    addBeam(nbSolid, PAL.darkWood, [x, 1.95, 0], [x + (x < 0 ? 0.35 : -0.35), 2.35, 0], 0.045);
  }
  // Wooden backing board & frame
  addBox(nbSolid, PAL.wood, 0, 1.48, 0, 1.82, 1.16, 0.10);
  addBox(nbSolid, PAL.bark, 0, 2.08, 0, 1.92, 0.10, 0.16);
  addBox(nbSolid, PAL.bark, 0, 0.88, 0, 1.92, 0.10, 0.16);
  // Small pitched wooden/thatch roof over the board
  addBox(nbSolid, PAL.thatch1, 0, 2.58, -0.28, 2.32, 0.10, 0.72, 0.45, 0, 0);
  addBox(nbSolid, PAL.thatch2, 0, 2.58, 0.28, 2.32, 0.10, 0.72, -0.45, 0, 0);
  addCyl(nbSolid, PAL.thatchRidge, 0, 2.74, 0, 0.09, 2.36, 0, 0, Math.PI / 2);
  // Side arm for hanging center open/closed status lantern
  addBeam(nbSolid, PAL.bark, [0.95, 2.22, 0], [1.34, 2.22, 0], 0.04);
  addBeam(nbSolid, PAL.rope, [1.30, 2.22, 0], [1.30, 1.98, 0], 0.016);
  addBox(nbSolid, PAL.iron, 1.30, 1.96, 0, 0.22, 0.05, 0.22);
  addBox(nbSolid, PAL.iron, 1.30, 1.66, 0, 0.20, 0.05, 0.20);
  const nbMesh = new T.Mesh(mergeParts(nbSolid), M.houseSolid);
  nbMesh.castShadow = true; nbMesh.receiveShadow = true;
  boardGroup.add(nbMesh);

  const openBulbMat = new T.MeshBasicMaterial({ color: 0xffc65c });
  const closedBulbMat = new T.MeshBasicMaterial({ color: 0xff5a4a });
  const statusBulb = new T.Mesh(BOX, openBulbMat);
  statusBulb.position.set(1.30, 1.81, 0);
  statusBulb.scale.set(0.16, 0.24, 0.16);
  boardGroup.add(statusBulb);

  const noteGeo = new T.BoxGeometry(0.32, 0.36, 0.02);
  const noteCommissionMat = new T.MeshStandardMaterial({ color: 0xf6e6be, roughness: 0.85 });
  const noteBarterMat = new T.MeshStandardMaterial({ color: 0x9ce3d4, roughness: 0.85 });
  const noteSlots = [];
  for (let i = 0; i < 8; i++) {
    const col = i % 4, row = Math.floor(i / 4);
    const nx = -0.60 + col * 0.40, ny = 1.72 - row * 0.46, rz = ((i % 3) - 1) * 0.07;
    const front = new T.Mesh(noteGeo, noteCommissionMat);
    front.position.set(nx, ny, 0.065); front.rotation.z = rz;
    const back = new T.Mesh(noteGeo, noteCommissionMat);
    back.position.set(-nx, ny, -0.065); back.rotation.z = -rz;
    front.visible = back.visible = false;
    boardGroup.add(front, back);
    noteSlots.push([front, back]);
  }
  root.add(boardGroup);
  const boardTag = makeLabel('📋 Bảng ủy thác · 0 đơn', '#7be3d4');
  boardTag.position.set(board.x, floor(board.x,board.z)+3.85, board.z);
  boardTag.scale.set(6.2, 1.2, 1);
  root.add(boardTag);
  let boardText = '';

  // ---- the seats at the centre fire ----
  const centre = centerFireAt(layout);
  const seatFree = mat(0x8a6a48), seatUsed = mat(0xe0a24a, { emissive: 0x5a3000 });
  const seats = centerSeatsAt(layout).map(s => { const m = part(CYL, seatFree, s.x, floor(s.x,s.z)+0.22, s.z, 0.38, 0.44, 0.38); root.add(m); return m; });
  const centreTag = makeLabel(`🔥 ${valley ? "Lửa trại bờ tây" : "Trung tâm"} · ${CENTER_SEATS.length} chỗ`, '#ffb347');
  centreTag.position.set(centre.x, floor(centre.x,centre.z)+5.6, centre.z);
  centreTag.scale.set(7, 1.3, 1);
  root.add(centreTag);
  let centreText = '';

  // ---- fruit bushes, wood piles & lake fishing spot that were not in the baked model ----
  const baked = new Set(['camp_water', 'camp_food', 'camp_wood', 'deep_wood', 'camp_garden', 'forest_herbs', 'gorge_coal', 'marsh_catch', 'ruins_relics', 'marsh_water']);
  const spots = (valley?VALLEY_NODES:NODES).filter(n => !baked.has(n.id) && !(valley && ["berry_ne","lake_catch"].includes(n.id)) && (n.kind === 'food' || n.kind === 'wood' || n.kind === 'reeds')).map(n => {
    const g = new T.Group();
    g.position.set(n.x, floor(n.x,n.z), n.z);
    const items = [];
    const foliage = [];
    if (n.kind === 'food') {
      for (let i = 0; i < 4; i++) { const a = i * 1.7; const f = part(BALL, M.leaf, Math.cos(a) * 0.9, 0.55, Math.sin(a) * 0.9, 0.85, 0.65, 0.85, a); g.add(f); foliage.push(f); }
      for (let i = 0; i < n.maximum; i++) {
        const a = i * 2.39996, r = 0.6 + (i % 3) * 0.35;
        const b = part(BALL, M.berry, Math.cos(a) * r, 0.75 + (i % 2) * 0.35, Math.sin(a) * r, 0.16, 0.16, 0.16);
        g.add(b); items.push(b);
      }
    } else if (n.kind === 'reeds') {
      // A small wooden jetty & fish trap at the lake edge, with reed tufts that shrink as fish/reeds are taken.
      g.add(part(BOX, M.wood, 0.85, 0.24, 0, 2.0, 0.12, 1.05));
      for (const [px, pz] of [[0.1, -0.42], [0.1, 0.42], [1.65, -0.42], [1.65, 0.42]]) g.add(part(CYL, M.darkWood, px, 0.22, pz, 0.08, 0.56, 0.08));
      g.add(part(CYL, M.thatch, 1.55, 0.18, 0.72, 0.28, 0.65, 0.28, 0, 0.25, Math.PI / 2)); // woven fish trap
      for (let i = 0; i < n.maximum; i++) {
        const a = -1.1 + (i / Math.max(1, n.maximum - 1)) * 2.2;
        const clump = new T.Group();
        clump.position.set(0.35 + Math.cos(a) * 0.9, 0, Math.sin(a) * 1.35);
        clump.add(part(CYL, M.crop, 0, 0.55, 0, 0.05, 1.1, 0.05, 0, 0.12, -0.08));
        clump.add(part(CYL, M.leaf, 0.11, 0.46, 0.08, 0.045, 0.92, 0.045, 0, -0.1, 0.12));
        clump.add(part(CYL, M.thatch, 0, 1.08, 0, 0.07, 0.24, 0.07));
        g.add(clump); items.push(clump);
      }
    } else {
      g.add(part(CYL, M.cut, 1.4, 0.3, -0.9, 0.45, 0.6, 0.45)); // a chopping stump
      for (let i = 0; i < n.maximum; i++) {
        const row = Math.floor(i / 4), k = i % 4;
        const log = part(CYL, M.log, -0.75 + k * 0.5 + (row % 2) * 0.25, 0.22 + row * 0.38, 0, 0.21, 1.9, 0.21, 0, 0, Math.PI / 2);
        g.add(log); items.push(log);
      }
    }
    root.add(g);
    return { n, items, foliage };
  });

  // ---- 🌊 Lũ Lụt: organic shoreline floodwater (soft irregular edge, flowing currents, foam & bobbing driftwood) ----
  function makeFloodTexture() {
    const W = 256, H = 160;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    for (let j = 0; j < H; j++) {
      const ny = (j / (H - 1)) * 2 - 1;
      for (let i = 0; i < W; i++) {
        const nx = (i / (W - 1)) * 2 - 1;
        const ang = Math.atan2(ny, nx);
        const edgeNoise = 0.14 * Math.sin(ang * 3 + 0.6) + 0.09 * Math.sin(ang * 5 - 1.2) + 0.06 * Math.cos(ang * 7 + 2.1);
        const r = Math.hypot(nx * 0.96, ny * 1.02) + edgeNoise;
        if (r >= 1.02) continue;
        // Soft natural shoreline transition: muddy edge -> deep swirling floodwater
        const shore = Math.max(0, Math.min(1, (1.02 - r) / 0.28));
        const flow = Math.sin(nx * 14 + ny * 6) * 0.5 + Math.sin(nx * 24 - ny * 11) * 0.3 + Math.cos(ny * 18 + nx * 5) * 0.2;
        const foam = shore < 0.42 && shore > 0.12 && flow > 0.32 ? 1 : flow > 0.72 ? 0.65 : 0;
        const deep = Math.max(0, Math.min(1, (0.78 - r) / 0.65));
        const k = (j * W + i) * 4;
        // Blend murky river-mud near shore into rich river-teal in deeper pools, with frothy foam streaks
        let red = 78 - 32 * deep + 12 * flow + 115 * foam;
        let grn = 110 - 18 * deep + 16 * flow + 115 * foam;
        let blu = 114 + 14 * deep + 18 * flow + 110 * foam;
        img.data[k] = Math.max(0, Math.min(255, red));
        img.data[k + 1] = Math.max(0, Math.min(255, grn));
        img.data[k + 2] = Math.max(0, Math.min(255, blu));
        img.data[k + 3] = Math.round((0.35 + 0.5 * shore) * (shore < 0.25 ? shore / 0.25 : 1) * 235);
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  const floodGroup = new T.Group();
  const floodTex = makeFloodTexture();
  if(valley){
    const [left,top,right,bottom]=floodBounds(layout);
    const x=(left+right)/2,z=(top+bottom)/2;
    floodGroup.scale.set((right-left)/34,1,(bottom-top)/20);
    floodGroup.position.set(x+floodGroup.scale.x,floor(x,z),z-30*floodGroup.scale.z);
  }
  const floodBaseMat = new T.MeshStandardMaterial({ map: floodTex, roughness: 0.18, metalness: 0.12, transparent: true, opacity: 0.88, depthWrite: false });
  const floodPlane = new T.Mesh(new T.PlaneGeometry(38, 24), floodBaseMat);
  floodPlane.rotation.x = -Math.PI / 2;
  floodPlane.position.set(-1, 0.22, 30);
  const floodSheenMat = new T.MeshBasicMaterial({ map: floodTex, color: 0xaadce8, transparent: true, opacity: 0.28, depthWrite: false });
  const floodSheen = new T.Mesh(new T.PlaneGeometry(34, 21), floodSheenMat);
  floodSheen.rotation.x = -Math.PI / 2;
  floodSheen.position.set(-1, 0.26, 30);
  // Expanding water ripple rings + bobbing driftwood logs on the floodwater
  const rippleRingGeo = new T.RingGeometry(0.4, 0.56, 24);
  rippleRingGeo.rotateX(-Math.PI / 2);
  const floodRipples = Array.from({ length: 6 }, (_, i) => {
    const rm = new T.MeshBasicMaterial({ color: 0xd9f2f7, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false });
    const mesh = new T.Mesh(rippleRingGeo, rm);
    const bx = -11 + (i % 3) * 10 + (i > 2 ? 3 : -2);
    const bz = 25 + Math.floor(i / 3) * 9 + (i % 2) * 2;
    mesh.position.set(bx, 0.28, bz);
    floodGroup.add(mesh);
    return { mesh, mat: rm, seed: i * 0.37 };
  });
  const floodDebris = [[-10, 26], [-3, 33], [5, 27], [9, 32], [-6, 29], [2, 35]].map(([dx, dz], i) => {
    const d = part(CYL, i % 2 ? M.darkWood : M.log, dx, 0.24, dz, 0.12, 1.35 + (i % 3) * 0.25, 0.12, i * 0.9, 0, Math.PI / 2);
    floodGroup.add(d);
    return { mesh: d, bx: dx, bz: dz, seed: i * 1.4 };
  });
  const floodTag = makeLabel(`🌊 ${FLOOD_HAMLET} ngập lụt`, '#8ce2fa');
  floodTag.position.set(-1, 5.2, 30);
  floodTag.scale.set(11, 2.0, 1);
  floodGroup.add(floodPlane, floodSheen, floodTag);
  floodGroup.visible = false;
  root.add(floodGroup);

  // ---- 🔥 Cháy Rừng: 5-layer cinematic wildfire (scorched glowing earth, soft additive flame sheets, billowing smoke sprites & regrowth) ----
  function makeScorchTexture() {
    const W = 192, H = 192;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    for (let j = 0; j < H; j++) {
      const ny = (j / (H - 1)) * 2 - 1;
      for (let i = 0; i < W; i++) {
        const nx = (i / (W - 1)) * 2 - 1;
        const ang = Math.atan2(ny, nx);
        const edge = 0.16 * Math.sin(ang * 3 + 0.5) + 0.1 * Math.cos(ang * 5 - 1.1) + 0.06 * Math.sin(ang * 8);
        const r = Math.hypot(nx, ny) + edge;
        if (r >= 1.0) continue;
        const fall = Math.max(0, Math.min(1, (1.0 - r) / 0.45));
        const crack = Math.abs(Math.sin(nx * 14 + Math.cos(ny * 11) * 1.4) * Math.cos(ny * 13 - Math.sin(nx * 9) * 1.2));
        const hot = r < 0.72 && crack < 0.085 ? Math.max(0, 1 - r / 0.72) : 0;
        const glow = Math.max(0, 1 - r * 1.45) * 0.45;
        const k = (j * W + i) * 4;
        img.data[k] = Math.min(255, Math.round(28 + 225 * hot + 140 * glow));
        img.data[k + 1] = Math.min(255, Math.round(22 + 110 * hot + 42 * glow));
        img.data[k + 2] = Math.min(255, Math.round(20 + 25 * hot));
        img.data[k + 3] = Math.round(fall * fall * 235);
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function makeFlameTexture() {
    const W = 128, H = 192;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    for (let j = 0; j < H; j++) {
      const v = 1 - j / (H - 1); // 0 = base, 1 = tip
      for (let i = 0; i < W; i++) {
        const u = (i / (W - 1)) * 2 - 1;
        // 3 organic licking flame tongues rising upward
        const sway = Math.sin(v * 7.5 + u * 2.2) * 0.14 * v;
        const tMain = Math.max(0, 1 - Math.abs(u - sway) / (0.62 * (1 - v * 0.78) + 0.04)) * Math.pow(1 - v, 0.45);
        const tLeft = Math.max(0, 1 - Math.abs(u + 0.34 - sway * 1.2) / (0.36 * (1 - v * 0.92) + 0.03)) * Math.pow(Math.max(0, 1 - v * 1.18), 0.55);
        const tRight = Math.max(0, 1 - Math.abs(u - 0.32 + sway) / (0.38 * (1 - v * 0.88) + 0.03)) * Math.pow(Math.max(0, 1 - v * 1.12), 0.55);
        const baseFade = Math.min(1, v / 0.12);
        const raw = Math.min(1, Math.max(tMain, tLeft * 0.85, tRight * 0.88)) * baseFade;
        const ripple = 0.88 + 0.12 * Math.sin(v * 20 + u * 9);
        const d = Math.max(0, Math.min(1, raw * ripple));
        if (d < 0.03) continue;
        const k = (j * W + i) * 4;
        // White-yellow hot core -> rich fiery orange -> deep ember red at tips
        const core = Math.pow(d, 2.1);
        const mid = Math.pow(d, 1.15);
        img.data[k] = Math.min(255, Math.round(255 * Math.min(1, d * 1.6)));
        img.data[k + 1] = Math.min(255, Math.round(70 * d + 135 * mid + 50 * core));
        img.data[k + 2] = Math.min(255, Math.round(20 * mid + 175 * core));
        img.data[k + 3] = Math.min(255, Math.round(Math.pow(d, 0.85) * 245));
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function makeSmokeTexture() {
    const S = 128;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(S * 0.48, S * 0.46, S * 0.08, S * 0.5, S * 0.5, S * 0.5);
    grd.addColorStop(0, 'rgba(38, 30, 27, 0.72)');
    grd.addColorStop(0.45, 'rgba(54, 42, 36, 0.46)');
    grd.addColorStop(0.78, 'rgba(72, 54, 44, 0.16)');
    grd.addColorStop(1, 'rgba(72, 54, 44, 0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    // Soft cloud sub-lobes so smoke reads fluffy, not circular
    for (const [ox, oy, rad] of [[0.36, 0.54, 0.28], [0.64, 0.52, 0.26], [0.5, 0.34, 0.24]]) {
      const sub = g.createRadialGradient(S * ox, S * oy, 2, S * ox, S * oy, S * rad);
      sub.addColorStop(0, 'rgba(46, 35, 30, 0.38)');
      sub.addColorStop(1, 'rgba(46, 35, 30, 0)');
      g.fillStyle = sub;
      g.fillRect(0, 0, S, S);
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  const scorchTex = makeScorchTexture();
  const flameTex = makeFlameTexture();
  const smokeTex = makeSmokeTexture();
  const scorchGeo = new T.PlaneGeometry(1, 1);
  scorchGeo.rotateX(-Math.PI / 2);
  const flamePlaneGeo = new T.PlaneGeometry(1, 1);
  flamePlaneGeo.translate(0, 0.5, 0); // pivot at ground base so stretching scales upward naturally

  const nodeById = new Map((valley?VALLEY_NODES:NODES).map(n => [n.id, n]));
  const wildfireFx = WILDFIRE_ZONES.map(zone => {
    const g = new T.Group();
    const scorches = [];
    const flameSheets = [];
    const smokes = [];
    const sprouts = [];
    let cx = 0, cz = 0, cnt = 0;
    for (const id of zone.nodes) {
      const n = nodeById.get(id);
      if (!n) continue;
      cx += n.x; cz += n.z; cnt++;
      // Layer 1: organic scorched earth & pulsing molten ember cracks
      const scMat = new T.MeshBasicMaterial({ map: scorchTex, transparent: true, opacity: 0.9, depthWrite: false });
      const sc = new T.Mesh(scorchGeo, scMat);
      sc.position.set(n.x, floor(n.x,n.z)+0.14, n.z);
      sc.scale.set(13.5, 1, 13.5);
      sc.rotation.y = (n.x * 0.13 + n.z * 0.07);
      g.add(sc);
      scorches.push({ mesh: sc, mat: scMat, seed: n.x * 0.1 });

      // Layer 2: 6 organic multi-height crossed additive flame clusters spread around each burning grove
      const offsets = [[0, 0, 3.6, 5.4], [2.4, -1.5, 2.8, 4.3], [-2.6, 1.4, 3.0, 4.6], [1.2, 2.8, 2.4, 3.7], [-1.9, -2.5, 2.6, 4.1], [3.6, 1.1, 2.1, 3.2]];
      offsets.forEach(([ox, oz, w, h], k) => {
        const cluster = new T.Group();
        cluster.position.set(n.x + ox, floor(n.x+ox,n.z+oz)+0.08, n.z + oz);
        const fMat = new T.MeshBasicMaterial({
          map: flameTex,
          transparent: true,
          opacity: 0.92,
          blending: T.AdditiveBlending,
          depthWrite: false,
          side: T.DoubleSide,
        });
        const p1 = new T.Mesh(flamePlaneGeo, fMat);
        const p2 = new T.Mesh(flamePlaneGeo, fMat);
        p1.rotation.y = k * 0.7;
        p2.rotation.y = k * 0.7 + Math.PI / 2;
        cluster.add(p1, p2);
        cluster.scale.set(w, h, w);
        g.add(cluster);
        flameSheets.push({ cluster, mat: fMat, bw: w, bh: h, seed: k * 1.9 + n.x * 0.13 });
      });

      // Layer 3: 5 soft billowing smoke sprites rising & drifting from each grove
      for (let s = 0; s < 5; s++) {
        const smMat = new T.SpriteMaterial({ map: smokeTex, color: 0x3b2e28, transparent: true, opacity: 0.6, depthWrite: false });
        const sp = new T.Sprite(smMat);
        g.add(sp);
        smokes.push({ sp, mat: smMat, bx: n.x + ((s % 3) - 1) * 1.8, bz: n.z + (s - 2) * 0.9, seed: s / 5 + n.x * 0.02 });
      }
      // Regrowth saplings shown after wildfire extinguishes
      for (let p = 0; p < 5; p++) {
        const a = p * 1.25;
        const rad = 1.4 + (p % 2) * 1.5;
        const sp = part(CONE, M.regrowth, n.x + Math.cos(a) * rad, floor(n.x+Math.cos(a)*rad,n.z+Math.sin(a)*rad)+0.5, n.z + Math.sin(a) * rad, 0.36, 1.0, 0.36);
        sp.visible = false;
        g.add(sp);
        sprouts.push(sp);
      }
    }
    const tag = makeLabel(`🔥 Cháy rừng · ${zone.name}`, '#ffaa55');
    tag.position.set(cnt ? cx / cnt : 0, 8.6, cnt ? cz / cnt : 0);
    tag.scale.set(12, 2.2, 1);
    g.add(tag);
    g.visible = false;
    root.add(g);
    return { zone, g, scorches, flameSheets, smokes, sprouts, tag };
  });

  // ---- polluted lakes: a murky layer over the lake's whole surface (shape taken from the simulation) ----
  const LAKE_AREAS = {
    camp_water: { x0: 7, x1: 33, z0: -21, z1: 20, y: 0.2, tagX: 20, tagZ: 0 },
    marsh_water: { x0: -7, x1: 23, z0: 50, z1: 76, y: 0.18, tagX: 12, tagZ: 63 },
  };
  if(valley) for(const pond of VALLEY_PONDS){
    LAKE_AREAS[valleyWaterId(pond)]={
      x0:pond.x-pond.rx*1.2,x1:pond.x+pond.rx*1.2,z0:pond.z-pond.rz*1.2,z1:pond.z+pond.rz*1.2,
      y:1.74,tagX:pond.x,tagZ:pond.z,
    };
  }
  function scumTexture(id, a) {
    const W = 192, H = Math.round(W * (a.z1 - a.z0) / (a.x1 - a.x0));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const x = a.x0 + ((i + 0.5) / W) * (a.x1 - a.x0), z = a.z0 + ((j + 0.5) / H) * (a.z1 - a.z0);
        if (lakeAt(x, z, valley?{mapId:"valley"}:null) !== id) continue;
        const n = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) + 0.35 * Math.sin(x * 3.7 + z * 2.9);
        const k = (j * W + i) * 4;
        img.data[k] = 92 + 30 * n; img.data[k + 1] = 96 + 22 * n; img.data[k + 2] = 34 + 8 * n;
        img.data[k + 3] = n > 0.95 ? 245 : 205;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  const dirty = (valley?VALLEY_NODES:NODES).filter(n => n.kind === 'water' && LAKE_AREAS[n.id]).map(n => {
    const a = LAKE_AREAS[n.id];
    const g = new T.Group();
    const disc = new T.Mesh(new T.PlaneGeometry(a.x1 - a.x0, a.z1 - a.z0), new T.MeshBasicMaterial({ map: scumTexture(n.id, a), transparent: true, opacity: 0.85, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set((a.x0 + a.x1) / 2, a.y, (a.z0 + a.z1) / 2);
    const tag = makeLabel(`☣ ${n.name} bị ô nhiễm`, '#c6d23a');
    tag.position.set(a.tagX, 6.5, a.tagZ);
    tag.scale.set(13, 2.4, 1);
    // A warning post at the drawing spot, where characters come for water.
    const post = makeLabel('☣ Nước bẩn · không lấy được', '#c6d23a');
    post.position.set(n.x, floor(n.x,n.z)+3.2, n.z);
    post.scale.set(7, 1.3, 1);
    g.add(disc, tag, post);
    g.visible = false;
    root.add(g);
    return { n, g, disc };
  });

  // ---- Valley village stream water dock ("Bến suối giữa làng") ----
  const riverDockRipples = [];
  const riverNode = valley ? VALLEY_NODES.find(n => n.id === 'river_water') : null;
  if (riverNode) {
    const dockGroup = new T.Group();
    dockGroup.position.set(riverNode.x, 0, riverNode.z);
    // Bank runs SE-NW (dx/dz ≈ +0.785 at z=10); outward normal into the stream is (+0.786, -0.618).
    const bankNormalLen = Math.hypot(1, -0.785);
    const nx = 1 / bankNormalLen, nz = -0.785 / bankNormalLen;
    dockGroup.rotation.y = Math.atan2(nx, nz);

    const s = [], g = [];
    const deckY = 0.46; // sits cleanly over ground y ≈ 0.42 at (1.87, 10)

    // 1. Stone steps descending the west bank (local -Z is uphill, +Z extends out into the stream).
    const steps = [
      { z: -1.86, y: 1.62, w: 2.05 },
      { z: -1.38, y: 1.29, w: 2.10 },
      { z: -0.92, y: 0.97, w: 2.15 },
      { z: -0.46, y: 0.69, w: 2.20 },
    ];
    steps.forEach((st, idx) => {
      // Two wide hewn stone slabs per step embedded into the slope
      addBox(s, idx % 2 === 0 ? PAL.stone1 : PAL.stone2, -st.w * 0.24, st.y - 0.22, st.z, st.w * 0.49, 0.44, 0.49, 0, (idx % 2 ? 0.03 : -0.02), 0);
      addBox(s, idx % 2 === 0 ? PAL.stone2 : PAL.stone3, st.w * 0.25, st.y - 0.22, st.z + 0.01, st.w * 0.48, 0.44, 0.48, 0, (idx % 2 ? -0.02 : 0.03), 0);
      // Flanking riverbank curb boulders along the stone steps
      addRock(s, PAL.stone3, -1.24, st.y - 0.08, st.z, 0.28, 0.22, 0.26, idx * 1.1);
      addRock(s, PAL.stone1, 1.24, st.y - 0.08, st.z, 0.26, 0.20, 0.25, idx * 1.7 + 0.5);
    });

    // 2. Timber pilings driven into the streambed & cross-bracing under the landing deck.
    for (const pz of [0.04, 1.04, 2.06]) {
      for (const px of [-0.94, 0.94]) {
        const postTop = pz < 0.5 ? 0.88 : pz > 1.5 ? 0.96 : 0.84;
        const postBot = -1.05;
        const h = postTop - postBot;
        addCyl(s, PAL.bark, px, (postTop + postBot) * 0.5, pz, 0.105, h);
        addCyl(s, PAL.cut, px, postTop + 0.01, pz, 0.095, 0.022);
      }
      if (pz > 0.5) addBeam(s, PAL.darkWood, [-0.96, 0.24, pz], [0.96, 0.24, pz], 0.06);
    }
    // Longitudinal stringers supporting the planks
    for (const sx of [-0.82, 0, 0.82]) {
      addBox(s, PAL.darkWood, sx, deckY - 0.11, 0.96, 0.12, 0.12, 2.42);
    }
    // Weathered wooden deck planks (top surface at y = deckY = 0.46)
    for (let i = 0; i < 8; i++) {
      const pz = -0.18 + i * 0.33;
      const col = i % 3 === 0 ? PAL.wood : i % 3 === 1 ? PAL.woodLight : PAL.darkWood;
      addBox(s, col, 0, deckY - 0.035, pz, 2.24, 0.07, 0.29, 0, (i % 2 ? 0.008 : -0.008), 0);
    }
    // Low dipping step at the front edge just above the clear stream water (y = 0.05)
    addBox(s, PAL.darkWood, 0.36, 0.24, 2.38, 1.06, 0.07, 0.34);
    addCyl(s, PAL.bark, -0.06, -0.36, 2.40, 0.065, 1.2);
    addCyl(s, PAL.bark, 0.78, -0.36, 2.40, 0.065, 1.2);

    // Left handrail + rope coiled around front-right mooring bollard
    addBeam(s, PAL.wood, [-0.94, 0.82, -0.15], [-0.94, 0.82, 1.12], 0.045);
    for (let k = 0; k < 3; k++) addCyl(s, PAL.rope, 0.94, 0.62 + k * 0.07, 2.06, 0.13, 0.05);

    // 3. Water buckets (wood + iron bands + shimmering clear water inside) & side supply barrel
    const addWaterBucket = (bx, by, bz, scale = 1, ry = 0) => {
      const r = 0.17 * scale, h = 0.32 * scale;
      addCyl(s, PAL.wood, bx, by + h * 0.5, bz, r, h, 0, ry, 0, TAPER);
      addCyl(s, PAL.iron, bx, by + h * 0.24, bz, r * 0.99, h * 0.09);
      addCyl(s, PAL.iron, bx, by + h * 0.78, bz, r * 0.88, h * 0.09);
      addCyl(s, 0x62cbe3, bx, by + h * 0.88, bz, r * 0.76, 0.025); // clear stream water inside
      // Arched handle resting over rim
      addBeam(s, PAL.iron, [bx - r * 0.8, by + h * 0.88, bz], [bx, by + h * 1.32, bz], 0.015 * scale);
      addBeam(s, PAL.iron, [bx + r * 0.8, by + h * 0.88, bz], [bx, by + h * 1.32, bz], 0.015 * scale);
    };
    addWaterBucket(-0.68, deckY, 1.58, 1.05, 0.4);
    addWaterBucket(0.62, deckY, 1.84, 0.9, -0.6);
    addBarrel(s, 1.22, deckY - 0.12, 0.16, 0.26, 0.66);

    // 4. Warm village lantern post on the uphill-left side so the dock reads cleanly day & night
    addCyl(s, PAL.bark, -1.20, 1.30, -0.18, 0.075, 2.55);
    addRock(s, PAL.stone2, -1.20, 0.48, -0.18, 0.24, 0.18, 0.22, 0.5);
    addBeam(s, PAL.darkWood, [-1.20, 2.38, -0.18], [-0.74, 2.48, 0.14], 0.036);
    addBeam(s, PAL.darkWood, [-1.20, 1.98, -0.18], [-0.96, 2.42, -0.02], 0.028);
    addBeam(s, PAL.rope, [-0.78, 2.46, 0.11], [-0.78, 2.22, 0.11], 0.015);
    addBox(s, PAL.iron, -0.78, 2.19, 0.11, 0.22, 0.05, 0.22);
    addBox(s, PAL.iron, -0.78, 1.92, 0.11, 0.20, 0.05, 0.20);
    addBox(g, PAL.glowLantern, -0.78, 2.06, 0.11, 0.16, 0.22, 0.16);

    // 5. Shoreline pebbles & reed tufts framing the dock naturally
    for (const [rx, ry, rz, sx, sy, sz] of [
      [-1.38, 0.14, 0.52, 0.34, 0.18, 0.28], [-1.62, 0.06, 0.95, 0.26, 0.14, 0.22],
      [1.42, 0.16, 0.62, 0.32, 0.18, 0.30], [1.65, 0.05, 1.08, 0.24, 0.13, 0.24],
    ]) addRock(s, PAL.stone2, rx, ry, rz, sx, sy, sz, rx * 2 + rz);
    for (const [gx, gz, h] of [[-1.46, 0.78, 0.58], [-1.32, 0.92, 0.46], [1.48, 0.88, 0.54], [1.60, 0.72, 0.44]]) {
      s.push({ geo: CONE, color: PAL.herb, x: gx, y: 0.08 + h * 0.5, z: gz, sx: 0.07, sy: h, sz: 0.07, rz: (gx > 0 ? -0.14 : 0.14) });
    }

    const dockSolid = new T.Mesh(mergeParts(s), M.houseSolid);
    dockSolid.castShadow = dockSolid.receiveShadow = true;
    const dockGlow = new T.Mesh(mergeParts(g), M.houseGlow);
    dockGroup.add(dockSolid, dockGlow);

    // 6. Subtle animated clear-water ripples on the flowing stream surface (y = 0.075)
    const rippleGeo = new T.RingGeometry(0.45, 0.58, 22);
    rippleGeo.rotateX(-Math.PI / 2);
    for (const [rx, rz, seed] of [[0.35, 2.48, 0.0], [-0.94, 2.06, 0.37], [0.94, 1.65, 0.71]]) {
      const matR = new T.MeshBasicMaterial({ color: 0xb6f1ff, transparent: true, opacity: 0.4, side: T.DoubleSide, depthWrite: false });
      const meshR = new T.Mesh(rippleGeo, matR);
      meshR.position.set(rx, 0.075, rz);
      dockGroup.add(meshR);
      riverDockRipples.push({ mesh: meshR, mat: matR, seed });
    }

    // 7. Landmark label above the village water dock
    const dockTag = makeLabel('💧 Bến suối giữa làng', '#8fe0ef');
    dockTag.position.set(0, 2.95, 0.65);
    dockTag.scale.set(3.4, 0.64, 1);
    dockGroup.add(dockTag);

    root.add(dockGroup);
  }

  function update(state, elapsed = 0) {
    const st = state.market?.stock || {};
    const kinds = [st.food || 0, st.wood || 0, (st.coal || 0) + (st.relics || 0), (st.herbs || 0) + (st.reeds || 0)];
    piles.forEach((b, i) => { const k = Math.min(1, kinds[i] / 30); b.visible = kinds[i] > 0; b.scale.set(0.12 + 0.2 * k, 0.08 + 0.22 * k, 0.12 + 0.2 * k); });
    // Main houses (any level) and second houses (level 1-3, no hearth / garden).
    const owners = new Map();
    const builders = new Map();
    for (const npc of state.npcs) {
      if (npc.dead) continue;
      if (npc.plotId != null) owners.set(npc.plotId, { npc, second: false });
      if (npc.plot2Id != null) owners.set(npc.plot2Id, { npc, second: true });
      if (npc.houseBuildPlot != null && npc.task === 'build_or_garden' && npc.phase === 'work' && !builders.has(npc.houseBuildPlot)) {
        builders.set(npc.houseBuildPlot, npc);
      }
    }
    for (const pl of plots) {
      const own = owners.get(pl.p.id);
      const owner = own?.npc;
      const level = owner ? (own.second ? house2Level(owner) : houseLevel(owner)) : 0;
      pl.line.material = owner ? takenLine : freeLine;
      let design;
      if (valley) pl.house.levels.forEach((g, i) => { g.visible = level > i; });
      else {
      const renderLevel = own?.second && level === 3 ? 4 : level;
      const worker = builders.get(pl.p.id);
      const progress = worker && (!owner || worker === owner) ? worker.work / HOUSE_BUILD_SECONDS : 0;
      const builder = owner ?? worker;
      design = builder && (level || progress ? houseDesignForPlot(pl.p, builder) : null);
      const id = design?.id ?? null;
      if (pl.modelId !== id) {
        pl.house?.group.removeFromParent();
        pl.house = null;
        pl.modelId = id;
        if (id) loadHouse(id).then(model => {
          if (pl.modelId !== id || pl.house) return;
          pl.house = makeHomestead(model);
          pl.layout.add(pl.house.group);
        }).catch(error => console.error('Không tải được nhà', id, error));
      }
      pl.house?.stages.forEach((parts, i) => parts.forEach((part, j) => {
        part.visible = i <= renderLevel || (i === renderLevel + 1 && progress >= (j + 1) / (parts.length + 1));
      }));
      const amenity = owner && !own.second && (level >= 3 || (level >= 1 && homeSource(state, owner))) ? plotAmenity(pl.p, owner) : null;
      if (pl.amenity?.kind !== amenity?.kind) {
        pl.amenity?.group.removeFromParent();
        pl.amenity = null;
        if (amenity) {
          const group = new T.Group();
          const station = createTradeAmenity(amenity.kind);
          station.position.set(amenity.x, 0, amenity.z);
          group.add(station);
          if (amenity.spare) {
            const planter = part(BOX, M.wood, amenity.x, 0.15, -2.65, 0.85, 0.30, 0.62);
            group.add(planter, part(ROCK, M.leaf, amenity.x, 0.39, -2.65, 0.42, 0.45, 0.33));
          }
          pl.layout.add(group);
          pl.amenity = { kind: amenity.kind, group };
        }
      }
      }
      pl.hearth.visible = Boolean(owner?.hasHearth) && !own.second && level >= 1;
      pl.garden.visible = Boolean(owner?.hasGarden) && !own.second && level >= 1;
      const isClinic = Boolean(owner) && !own.second && canRunClinic(state, owner);
      pl.clinicSign.visible = isClinic;
      const showVault = Boolean(owner?.hasVault) && !own.second && level >= 2;
      pl.vault.visible = showVault;
      if (showVault) {
        const gem = pl.vault.userData.gem;
        gem.rotation.y = elapsed * 1.8 + pl.p.id;
        gem.position.y = 2.12 + 0.08 * Math.sin(elapsed * 2.6 + pl.p.id);
      }
      // Trade-perk landmark (Thợ cả+ on main house).
      const activePerk = owner && !own.second && level >= 1 && hasPerk(state, owner, owner.skill) ? owner.skill : null;
      if (activePerk !== pl.perkSkill) {
        if (pl.perkMesh) { pl.perkMesh.removeFromParent(); pl.perkMesh = null; }
        pl.perkSkill = activePerk;
        if (activePerk) {
          pl.perkMesh = makeTradePerk(activePerk);
          if (!valley) {
            const { x, z } = plotAmenity(pl.p, owner);
            pl.perkMesh.position.set(x, 0, z);
          }
          pl.layout.add(pl.perkMesh);
        }
      }
      if (pl.amenity) pl.amenity.group.visible = !pl.perkMesh;
      if (pl.perkMesh) {
        if (activePerk === 'wood') {
          const t = (elapsed * 0.45 + pl.p.id * 0.23) % 1;
          pl.perkMesh.userData.puff.position.set(Math.sin(elapsed * 1.8 + pl.p.id) * 0.12 * t, 1.65 + t * 1.15, 0);
          pl.perkMesh.userData.puff.scale.setScalar(0.14 + t * 0.22 * (1 - t * 0.4));
        } else if (activePerk === 'relic') {
          pl.perkMesh.userData.relicOrb.rotation.y = elapsed * 1.4 + pl.p.id;
          pl.perkMesh.userData.relicOrb.position.y = 1.48 + 0.07 * Math.sin(elapsed * 2.3 + pl.p.id);
          pl.perkMesh.userData.ring.rotation.x = Math.PI / 3 + 0.25 * Math.sin(elapsed * 1.7);
          pl.perkMesh.userData.ring.rotation.y = elapsed * 2.1;
        } else if (activePerk === 'support') {
          pl.perkMesh.userData.flag.rotation.y = 0.25 * Math.sin(elapsed * 4.5 + pl.p.id);
        } else if (activePerk === 'food') {
          const bl = isDisasterActive(state, 'blight');
          for (const lf of pl.perkMesh.userData.foliage) lf.material = bl ? M.blightLeaf : M.leaf;
          for (const fr of pl.perkMesh.userData.fruits) fr.material = bl ? M.blightBerry : M.berry;
        }
      }
      // Owned: owner and level (plus clinic badge for master healers); free: its price.
      const text = owner ? (own.second ? `${owner.name} · nhà phụ cấp ${level}` : isClinic ? `🏥 Trạm xá · ${owner.name} · cấp ${level}` : level ? `${owner.name} · ${design?.name ?? 'Nhà'} · cấp ${level}` : `${owner.name} · đất đã mua`)
        : `Lô ${pl.p.id + 1} · ${plotSize} × ${plotSize} · 🪙 ${plotPrice(pl.p.id,state)}`;
      if (text !== pl.tagText) {
        if (pl.tag) { pl.g.remove(pl.tag); pl.tag.material.map.dispose(); pl.tag.material.dispose(); pl.tag = null; }
        if (text) {
          pl.tag = makeLabel(text, isClinic ? '#6ef2c2' : owner ? '#ffb347' : '#cfd8c4');
          pl.tag.position.y = level ? 6.3 : 1.6;
          pl.tag.scale.set(owner ? 7.3 : 6.4, 1.05, 1);
          pl.g.add(pl.tag);
        }
        pl.tagText = text;
      }
    }
    let used = 0;
    seats.forEach((m, i) => {
      const taken = state.npcs.some(n => !n.dead && n.seat === i);
      if (taken) used++;
      m.material = taken ? seatUsed : seatFree;
    });
    const text = centerOpen(state) ? `🔥 ${valley ? "Lửa trại bờ tây" : "Trung tâm"} · ${used}/${CENTER_SEATS.length} chỗ` : `🔒 Trung tâm đóng cửa · mở lại ngày ${state.day + 1}`;
    if (text !== centreText) {
      const fresh = makeLabel(text, !centerOpen(state) || used >= CENTER_SEATS.length ? '#ff6a4a' : '#ffb347');
      centreTag.material.map.dispose();
      centreTag.material.map = fresh.material.map;
      centreTag.material.needsUpdate = true;
      centreText = text;
    }
    statusBulb.material = centerOpen(state) ? openBulbMat : closedBulbMat;
    const orders = state.noticeBoard?.orders || [];
    noteSlots.forEach(([front, back], i) => {
      const ord = orders[i];
      front.visible = back.visible = Boolean(ord);
      if (ord) {
        const m = ord.kind === 'barter' ? noteBarterMat : noteCommissionMat;
        front.material = back.material = m;
      }
    });
    const nbText = `📋 Bảng ủy thác · ${orders.length} đơn`;
    if (nbText !== boardText) {
      const fresh = makeLabel(nbText, orders.length ? '#7be3d4' : '#b8cbc2');
      boardTag.material.map.dispose();
      boardTag.material.map = fresh.material.map;
      boardTag.material.needsUpdate = true;
      boardText = nbText;
    }
    const blightOn = isDisasterActive(state, 'blight');
    for (const s of spots) {
      const live = state.nodes.find(n => n.id === s.n.id);
      const left = Math.floor(live?.amount ?? 0);
      const burnt = s.n.kind === 'wood' && isWildfireNode(state, s.n.id);
      s.items.forEach((m, i) => {
        m.visible = burnt ? i < 3 : i < left;
        if (s.n.kind === 'food') m.material = blightOn ? M.blightBerry : M.berry;
        else if (s.n.kind === 'wood') m.material = burnt ? M.charcoal || M.charred : M.log;
      });
      if (s.n.kind === 'food') for (const f of s.foliage) f.material = blightOn ? M.blightLeaf : M.leaf;
    }
    const floodOn = isDisasterActive(state, 'flood');
    floodGroup.visible = floodOn;
    if (floodOn) {
      floodPlane.position.y = 0.22 + 0.03 * Math.sin(elapsed * 2.0);
      floodSheen.position.set(-1 + Math.sin(elapsed * 0.7) * 0.85, 0.26 + 0.025 * Math.cos(elapsed * 2.3), 30 + Math.cos(elapsed * 0.5) * 0.55);
      floodSheenMat.opacity = 0.24 + 0.08 * Math.sin(elapsed * 1.6);
      for (const rp of floodRipples) {
        const t = (elapsed * 0.45 + rp.seed) % 1;
        rp.mesh.scale.setScalar(0.8 + t * 5.2);
        rp.mat.opacity = (1 - t) * 0.52;
      }
      for (const db of floodDebris) {
        db.mesh.position.set(db.bx + Math.sin(elapsed * 0.8 + db.seed) * 0.55, 0.24 + 0.05 * Math.sin(elapsed * 2.6 + db.seed), db.bz + Math.cos(elapsed * 0.6 + db.seed) * 0.35);
        db.mesh.rotation.y = db.seed + 0.18 * Math.sin(elapsed * 1.4 + db.seed);
        db.mesh.rotation.x = 0.08 * Math.sin(elapsed * 2.4 + db.seed);
      }
    }
    const wf = state.disasters?.active?.wildfire;
    for (const fx of wildfireFx) {
      const burning = Boolean(wf && wf.zone === fx.zone.id && wf.remaining > 0);
      const regrow = Boolean(wf && wf.zone === fx.zone.id && !(wf.remaining > 0) && wf.regrowth > 0);
      fx.g.visible = burning || regrow;
      fx.tag.visible = burning;
      for (const sc of fx.scorches) {
        sc.mesh.visible = burning || regrow;
        sc.mat.opacity = burning ? 0.85 + 0.12 * Math.sin(elapsed * 5 + sc.seed) : 0.42;
      }
      if (burning) {
        for (const fl of fx.flameSheets) {
          fl.cluster.visible = true;
          const flickH = 0.82 + 0.28 * Math.sin(elapsed * 9.5 + fl.seed) + 0.14 * Math.cos(elapsed * 16.3 + fl.seed * 1.7);
          const flickW = 0.92 + 0.12 * Math.sin(elapsed * 7.2 + fl.seed * 2.1);
          fl.cluster.scale.set(fl.bw * flickW, fl.bh * flickH, fl.bw * flickW);
          fl.cluster.rotation.z = 0.08 * Math.sin(elapsed * 4.5 + fl.seed);
          fl.mat.opacity = 0.8 + 0.16 * Math.sin(elapsed * 12 + fl.seed);
        }
        for (const sm of fx.smokes) {
          sm.sp.visible = true;
          const t = (elapsed * 0.22 + sm.seed) % 1;
          sm.sp.position.set(sm.bx + Math.sin(elapsed * 1.1 + sm.seed * 8) * 1.8 * t + t * 2.8, 2.2 + t * 11.5, sm.bz + t * 1.4);
          const sz = 2.6 + t * 6.4;
          sm.sp.scale.set(sz, sz * 0.88, 1);
          // Warm fire-lit smoke near base, dark charcoal higher up, smoothly fading out
          sm.mat.color.setRGB(0.28 + (1 - t) * 0.42, 0.18 + (1 - t) * 0.18, 0.15 + (1 - t) * 0.05);
          sm.mat.opacity = Math.sin(t * Math.PI) * 0.68;
        }
        for (const sp of fx.sprouts) sp.visible = false;
      } else if (regrow) {
        for (const fl of fx.flameSheets) fl.cluster.visible = false;
        for (const sm of fx.smokes) sm.sp.visible = false;
        const pulse = 0.85 + 0.2 * Math.sin(elapsed * 2.4);
        for (const sp of fx.sprouts) { sp.visible = true; sp.scale.set(0.36, 1.0 * pulse, 0.36); }
      }
    }
    for (const d of dirty) {
      d.g.visible = isPolluted(state, d.n.id);
      if (d.g.visible) d.disc.material.opacity = 0.75 + 0.12 * Math.sin(elapsed * 1.6);
    }
    for (const rp of riverDockRipples) {
      const t = (elapsed * 0.42 + rp.seed) % 1;
      rp.mesh.scale.setScalar(0.55 + t * 1.85);
      rp.mat.opacity = Math.sin(t * Math.PI) * 0.42;
    }
  }

  return { update };
}
