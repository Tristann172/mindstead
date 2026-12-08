import * as T from '../../client/vendor/three/three.module.js';

export const parts = new Map();
const cube = new T.BoxGeometry();
const leaves = new T.IcosahedronGeometry(1, 0);
const oak = 0x543523, walnut = 0x795037, honey = 0xa46d45, roofColor = 0xa95340;
const cream = 0xe5cda5, mortar = 0x63625e, iron = 0x30342f;
const boards = [0x885c3b, 0x936342, 0x9f714a, 0x956647];
const stone = [0x8e897e, 0x777870, 0x87827b, 0x9a9080, 0x786f63];
const W = 'Walls', R = 'Roof', G = 'Windows', D = 'Doors', E = 'Exterior Details';
const matrix = new T.Matrix4(), local = new T.Matrix4(), direction = new T.Vector3();
const point = new T.Vector3(), normal = new T.Vector3(), nmat = new T.Matrix3();
const tint = new T.Color();

function place(x, z, yaw, draw) {
  local.makeRotationY(yaw).setPosition(x, 0, z);
  draw();
  local.identity();
}

function add(group, geometry, color, x, y, z, sx = 1, sy = 1, sz = 1, angle = 0, tilt = 0) {
  if (!parts.has(group)) parts.set(group, { position: [], normal: [], color: [], index: [] });
  const out = parts.get(group);
  const start = out.position.length / 3;
  matrix.makeRotationFromEuler(new T.Euler(tilt, 0, angle))
    .scale(direction.set(sx, sy, sz)).setPosition(x, y, z).premultiply(local);
  nmat.getNormalMatrix(matrix);
  tint.setHex(color);
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i).applyMatrix4(matrix);
    normal.fromBufferAttribute(n, i).applyNormalMatrix(nmat);
    out.position.push(point.x, point.y, point.z);
    out.normal.push(normal.x, normal.y, normal.z);
    out.color.push(tint.r, tint.g, tint.b);
  }
  const index = geometry.index;
  for (let i = 0; i < (index?.count ?? p.count); i++) out.index.push(start + (index ? index.getX(i) : i));
}
const box = (group, ...args) => add(group, cube, ...args);
function beam(group, color, x1, y1, x2, y2, z, thick = 0.15, depth = 0.17) {
  box(group, color, (x1 + x2) / 2, (y1 + y2) / 2, z, Math.hypot(x2 - x1, y2 - y1),
    thick, depth, Math.atan2(y2 - y1, x2 - x1));
}
function extrude(vertices, depth, hole) {
  const path = new T.Shape(vertices);
  if (hole) path.holes.push(new T.Path([...hole].reverse()));
  return new T.ExtrudeGeometry(path, { depth, bevelEnabled: false, curveSegments: 12 });
}
function gable(half, rise, depth) {
  return extrude([new T.Vector2(-half, 0), new T.Vector2(half, 0), new T.Vector2(0, rise)], depth);
}

function arch(radius, straight) {
  const points = [new T.Vector2(-radius, 0), new T.Vector2(radius, 0)];
  for (let i = 0; i <= 16; i++) {
    const angle = i * Math.PI / 16;
    points.push(new T.Vector2(radius * Math.cos(angle), straight + radius * Math.sin(angle)));
  }
  return points;
}
const outer = arch(0.45, 0.94);
const inner = arch(0.337, 0.94).map(point => point.setY(Math.max(0.095, point.y)));
const frame = extrude(outer, 0.18, inner);
const glass = extrude(inner, 0.025);

function window(x, y, z, size = 1) {
  add(G, frame, oak, x, y, z, size, size, 1);
  add('Amber glass', glass, 0xc08652, x, y, z + 0.099, size, size, 1);
  for (const dx of [-0.115, 0.115]) {
    const top = 0.94 + Math.sqrt(0.337 ** 2 - dx ** 2) - 0.014;
    box(G, walnut, x + dx * size, y + (top + 0.092) / 2 * size, z + 0.143, 0.038 * size, (top - 0.092) * size, 0.066);
  }
  box(G, honey, x, y + 0.94 * size, z + 0.16, 0.68 * size, 0.042, 0.046);
  box(G, walnut, x, y - 0.015, z + 0.078, 1.03 * size, 0.12, 0.33);
  box(G, honey, x, y - 0.042, z + 0.117, 0.9 * size, 0.048, 0.285);
}
function plantBox(x, y, z, size = 1) {
  box(E, oak, x, y, z, 0.86 * size, 0.15, 0.27);
  box(E, honey, x, y + 0.064, z + 0.10, 0.9 * size, 0.052, 0.085);
  for (let i = 0; i < 7; i++) {
    const px = x + (i - 3) * 0.112 * size;
    add(E, leaves, i % 2 ? 0x567744 : 0x718b47, px, y + 0.115, z, 0.091, 0.091, 0.105);
    if (i % 3 !== 1) add(E, leaves, i % 2 ? 0xd69264 : 0xbc635f, px, y + 0.2, z + 0.012,
      0.047, 0.046, 0.048);
  }
}

const eave = 4.98, floor = 2.65, base = 0.56, halfX = 4.45, halfZ = 2.53;
box(W, mortar, 0, 0.28, 0, 9.01, 0.56, 5.17);
box(W, cream, 0, (base + eave) / 2, 0, 8.9, eave - base, 5.06);
const endWall = extrude([
  new T.Vector2(-halfZ, 0), new T.Vector2(halfZ, 0), new T.Vector2(halfZ, 0.3),
  new T.Vector2(0, 2.49), new T.Vector2(-halfZ, 0.3),
], 8.9).rotateY(Math.PI / 2);
add(W, endWall, 0xdcc29c, -halfX, eave, 0);
for (const face of [
  { x: 0, z: halfZ, yaw: 0, half: halfX },
  { x: 0, z: -halfZ, yaw: Math.PI, half: halfX },
  { x: halfX, z: 0, yaw: Math.PI / 2, half: halfZ },
  { x: -halfX, z: 0, yaw: -Math.PI / 2, half: halfZ },
]) {
  const front = face.yaw === 0, rear = face.yaw === Math.PI, side = !front && !rear;
  const edge = face.half;
  place(face.x, face.z, face.yaw, () => {
    const count = Math.ceil(edge * 2 / 0.64), step = edge * 2 / count;
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < count; i++) {
        const x = (i + 0.5) * step - edge;
        box(W, stone[(i + 2 * row) % stone.length], x, 0.145 + 0.26 * row, 0.066,
          step - 0.018, 0.242, 0.136);
      }
    }
    for (const y of [0.57, floor, 4.92]) box(W, y === floor ? oak : walnut, 0, y, 0.058, edge * 2, 0.16, 0.175);
    const studs = side ? [-edge + 0.07, 0, edge - 0.07] : [-edge + 0.07, -2.25, -0.91, 0.91, 2.25, edge - 0.07];
    for (const x of studs) box(W, oak, x, 2.72, 0.072, 0.145, 4.29, 0.16);
    for (const sign of [-1, 1]) {
      beam(W, walnut, sign * (edge - 0.13), 4.16, sign * (edge - 0.77), 4.86, 0.083, 0.117);
      beam(W, walnut, sign * (edge - 0.13), 0.72, sign * (edge - 0.66), 1.24, 0.082, 0.105);
    }
    const columns = side ? [-1.18, 1.18] : [-3.14, -1.57, 1.57, 3.14];
    for (const x of columns) {
      window(x, 1.05, 0.035);
      window(x, 3.16, 0.035);
      if ((front || rear) && Math.abs(x) > 3) plantBox(x, 0.86, 0.218);
    }
    if (side) {
      beam(W, walnut, -edge, 4.98, 0, 7.45, 0.05);
      beam(W, walnut, edge, 4.98, 0, 7.45, 0.05);
      beam(W, oak, -1.52, 5.87, 1.52, 5.87, 0.06);
      window(0, 5.37, 0.075, 0.74);
    }
    if (rear) window(0, 3.21, 0.04, 0.79);
  });
}

function door(x, y, z, height, width) {
  const r = width / 2, straight = height - r;
  add(D, extrude(arch(r + 0.09, straight), 0.2), oak, x, y, z);
  add(D, extrude(arch(r, straight - 0.02), 0.11), walnut, x, y + 0.015, z + 0.135);
  for (let i = 0; i < 6; i++) {
    const px = (i - 2.5) * width / 6, top = straight - 0.066 + Math.sqrt(Math.max(0, r ** 2 - (Math.abs(px) + width / 13) ** 2));
    box(D, boards[i % boards.length], x + px, y + 0.045 + top / 2, z + 0.25, width / 6 - 0.012, top, 0.043);
  }
  for (const dy of [0.31, straight * 0.86]) box(D, oak, x, y + dy, z + 0.28, width, 0.085, 0.055);
  box(D, iron, x + width * 0.32, y + 0.89, z + 0.303, 0.087, 0.15, 0.039);
  add(D, leaves, 0xc49457, x + width * 0.32, y + 0.89, z + 0.339, 0.04, 0.04, 0.036);
}
door(0, base, halfZ + 0.015, 1.91, 1.14);
door(0, floor + 0.029, halfZ - 0.015, 1.96, 1.1);
place(0, -halfZ, Math.PI, () => door(0, base, 0.015, 1.88, 1.06));

for (const sign of [-1, 1]) {
  for (let i = 0; i < 3; i++) {
    const h = base * (i + 1) / 3;
    const z = sign * (3.54 - 0.31 * i);
    box(E, stone[i], 0, h / 2, z, 1.61 - i * 0.055, h, 0.34);
    box(E, stone[i + 2], 0, h - 0.025, z + sign * 0.021, 1.66 - i * 0.055, 0.05, 0.36);
  }
  box(E, stone[2], 0, base / 2, sign * 2.64, 1.5, base, 0.32);
  const x = sign * 1.88;
  box(E, stone[1], x, 0.12, 4.15, 0.48, 0.24, 0.48);
  box(E, stone[3], x, 0.265, 4.15, 0.42, 0.1, 0.42);
  box(E, oak, x, 1.41, 4.15, 0.235, 2.25, 0.25);
  beam(E, walnut, x, 1.82, x - sign * 0.65, 2.54, 4.15, 0.17, 0.2);
  place(x, 4.15, Math.PI / 2, () => beam(E, walnut, 0, 1.76, 0.78, 2.54, 0, 0.15, 0.18));
  box(E, walnut, x, 3.05, 4.15, 0.15, 0.77, 0.15);
  box(E, honey, x, 3.47, 4.15, 0.19, 0.1, 0.19);
  const lx = sign * 0.79;
  box(E, iron, lx, 1.92, 2.69, 0.065, 0.072, 0.24);
  box(E, iron, lx, 1.87, 2.83, 0.23, 0.075, 0.22);
  box(E, iron, lx, 1.59, 2.83, 0.19, 0.056, 0.19);
  box('Amber glass', 0xe5a353, lx, 1.73, 2.83, 0.142, 0.21, 0.144);
  for (const dx of [-0.08, 0.08]) for (const dz of [-0.081, 0.081]) {
    box(E, iron, lx + dx, 1.735, 2.83 + dz, 0.031, 0.24, 0.03);
  }
}
box(E, oak, 0, 2.55, 4.15, 4.08, 0.23, 0.26);
box(E, oak, 0, 2.56, 2.65, 4.08, 0.20, 0.24);
for (let i = 0; i < 7; i++) box(E, walnut, (i - 3) * 0.6, 2.59, 3.42, 0.13, 0.18, 1.71);
for (let i = 0; i < 21; i++) {
  box(E, boards[i % boards.length], (i - 10) * 0.196, 2.684, 3.42, 0.186, 0.08, 1.73);
}

function rail(width, count) {
  box(E, oak, 0, 2.84, 0, width, 0.082, 0.1);
  box(E, walnut, 0, 3.43, 0, width, 0.112, 0.15);
  box(E, honey, 0, 3.496, 0, width, 0.04, 0.158);
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * width;
    box(E, oak, x, 3.13, 0, 0.061, 0.55, 0.064);
    box(E, walnut, x, 3.15, 0, 0.089, 0.15, 0.083);
  }
}
place(0, 4.15, 0, () => rail(3.78, 23));
for (const x of [-1.88, 1.88]) place(x, 3.39, Math.PI / 2, () => rail(1.59, 10));

function tiled(half, startZ, endZ, ridge, low) {
  const run = (endZ - startZ) / 2;
  const rise = ridge - low, span = Math.hypot(run, rise), mid = (startZ + endZ) / 2;
  const rows = Math.ceil(span / 0.235), cols = Math.ceil(half * 2 / 0.3), cell = half * 2 / cols;
  for (const side of [-1, 1]) {
    const angle = side * Math.atan2(rise, run);
    box(R, walnut, 0, (ridge + low) / 2 - 0.07, mid + side * run / 2, half * 2, 0.16, span + 0.015, 0, angle);
    for (let row = 0; row < rows; row++) {
      const t = (row + 0.5) / rows;
      for (let col = 0; col <= cols; col++) {
        const l = Math.max(0, col - (row % 2) / 2), r = Math.min(cols, col + 1 - (row % 2) / 2);
        if (r <= l) continue;
        box(R, roofColor, -half + (l + r) * cell / 2, ridge - rise * t + 0.037, mid + side * run * t,
          (r - l) * cell - 0.012, 0.075, span / rows - 0.004, 0, angle);
      }
    }
    for (const x of [-half, half]) box(R, oak, x, (ridge + low) / 2, mid + side * run / 2,
      0.14, 0.16, span + 0.125, 0, angle);
  }
  const caps = new T.CylinderGeometry(0.115, 0.115, 1, 8).rotateZ(Math.PI / 2);
  for (let i = 0; i < cols; i++) add(R, caps, roofColor, -half + (i + 0.5) * cell, ridge + 0.026, mid,
    cell - 0.009, 1, 1);
}
tiled(4.83, -2.92, 2.92, 7.54, eave);

// The rear of the dormer intersects the main roof, forming one continuous enclosure.
box(W, cream, 0, 6.26, 1.38, 1.65, 1.42, 2.12);
add(W, gable(0.825, 0.70, 2.12), cream, 0, 6.97, 0.32);
for (const x of [-0.77, 0.77]) box(W, oak, x, 6.41, 2.443, 0.13, 1.09, 0.16);
beam(W, walnut, -0.8, 6.96, 0.8, 6.96, 2.443, 0.11);
window(0, 5.95, 2.466, 0.74);
plantBox(0, 5.77, 2.66, 0.85);
place(0, 1.39, Math.PI / 2, () => tiled(1.20, -1.04, 1.04, 7.65, 6.95));

const cx = -2.9, cz = -0.97;
box(E, mortar, cx, 6.85, cz, 0.59, 1.29, 0.61);
for (let row = 0; row < 6; row++) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const shift = (i - 0.5) * 0.28 + (row % 2 ? 0.019 : -0.019), y = 6.27 + row * 0.219;
      const color = stone[(row + i + (side > 0 ? 1 : 0)) % stone.length];
      box(E, color, cx + shift, y, cz + side * 0.31, 0.27, 0.2, 0.045);
      box(E, color, cx + side * 0.299, y, cz + shift, 0.05, 0.2, 0.27);
    }
  }
}
box(E, stone[3], cx, 7.56, cz, 0.75, 0.14, 0.75);
for (const sign of [-1, 1]) {
  box(E, stone[1], cx + sign * 0.24, 7.66, cz, 0.13, 0.11, 0.6);
  box(E, stone[1], cx, 7.66, cz + sign * 0.24, 0.35, 0.11, 0.13);
}
box(E, iron, cx, 7.635, cz, 0.35, 0.035, 0.36);
