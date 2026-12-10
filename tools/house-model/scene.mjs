import * as T from '../../client/vendor/three/three.module.js';

const box = new T.BoxGeometry();
const stone = new T.DodecahedronGeometry(1);
const iron = 0x3c4140;
const oak = 0x603827;
const trim = 0x98603b;
const plaster = [0xe9cc9b, 0xe4c397, 0xe0bd8c];
const slate = [0x686a67, 0x7d7b73, 0x888174, 0x747674];
const tile = [0x934a39, 0xa95741, 0xb9674b, 0x98513e, 0xaf6148];
const board = [0xa16a44, 0xb27b50, 0x95613d, 0xac734b];
const pick = (palette, a, b = 0) => palette[(a * 13 + b * 7 + a * b) % palette.length];

const parts = new Map();
const matrix = new T.Matrix4(), base = new T.Vector3(), rotation = new T.Quaternion();
const scale = new T.Vector3(), vertex = new T.Vector3(), normal = new T.Vector3();
const normalMatrix = new T.Matrix3(), color = new T.Color(), axis = new T.Vector3(0, 0, 1);

function piece(name, geometry, tint, x, y, z, sx, sy, sz, angle = 0) {
  if (!parts.has(name)) parts.set(name, { position: [], normal: [], color: [], index: [] });
  const out = parts.get(name);
  const start = out.position.length / 3;
  matrix.compose(base.set(x, y, z), rotation.setFromAxisAngle(axis, angle), scale.set(sx, sy, sz));
  normalMatrix.getNormalMatrix(matrix);
  color.setHex(tint);
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    vertex.fromBufferAttribute(p, i).applyMatrix4(matrix);
    normal.fromBufferAttribute(n, i).applyNormalMatrix(normalMatrix);
    out.position.push(...vertex);
    out.normal.push(...normal);
    out.color.push(...color.toArray());
  }
  const index = geometry.index;
  for (let i = 0; i < (index?.count ?? p.count); i++) out.index.push(start + (index ? index.getX(i) : i));
}

const block = (name, ...args) => piece(name, box, ...args);
const frame = (...args) => block('Timber frame', ...args);
function beam(a, b, z, width = 0.14, tint = oak) {
  frame(tint, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z,
    Math.hypot(b[0] - a[0], b[1] - a[1]), width, 0.18, Math.atan2(b[1] - a[1], b[0] - a[0]));
}

function gable(name, tint, x, y, width, height, depth) {
  const shape = new T.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const infill = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  piece(name, infill, tint, x, y, -depth / 2, 1, 1, 1);
}

function roof(name, cx, cy, cz, run, rise, depth, rows, columns) {
  const height = t => cy + rise * (1 - t) ** 1.2;
  const cell = depth / columns;
  for (const side of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const from = row / rows, to = (row + 1) / rows;
      const span = Math.hypot(run / rows, height(from) - height(to));
      const angle = -side * Math.atan2(height(from) - height(to), run / rows);
      const x = cx + side * run * (from + to) / 2, y = (height(from) + height(to)) / 2;
      block(name, 0x733e31, x, y - 0.053, cz, span + 0.04, 0.12, depth, angle);
      for (let col = 0; col <= columns; col++) {
        const begin = Math.max(0, (col - (row % 2) * 0.5) * cell);
        const end = Math.min(depth, (col + 1 - (row % 2) * 0.5) * cell);
        if (end <= begin) continue;
        block(name, pick(tile, row, col + (side > 0 ? 3 : 0)), x, y + 0.043,
          cz - depth / 2 + (begin + end) / 2, span + 0.036, 0.082, end - begin - 0.022, angle);
      }
      for (const z of [cz - depth / 2, cz + depth / 2]) {
        block(name, trim, x, y, z, span + 0.05, 0.16, 0.14, angle);
      }
    }
  }
  block(name, 0x74472f, cx, cy + rise + 0.035, cz, 0.22, 0.18, depth + 0.26);
  block(name, 0xaa7448, cx, cy + rise + 0.13, cz, 0.12, 0.065, depth + 0.34);
}

// The front faces +Z. A stone plinth sets the ground pivot at Y=0.
block('Stone foundation', slate[0], 0, 0.32, 0, 4.8, 0.64, 3.78);
block('Stone foundation', slate[2], 0, 0.65, 0, 4.9, 0.12, 3.84);
for (let row = 0; row < 2; row++) {
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 0.59 + (row ? 0.035 : -0.035);
    for (const side of [-1, 1]) {
      block('Stone foundation', pick(slate, i, row), x, 0.15 + row * 0.29, side * 1.91, 0.55, 0.26, 0.08);
    }
  }
  for (let i = 0; i < 6; i++) {
    for (const side of [-1, 1]) {
      block('Stone foundation', pick(slate, i + 2, row), side * 2.42, 0.15 + row * 0.29,
        (i - 2.5) * 0.61, 0.08, 0.26, 0.57);
    }
  }
}
block('Plaster walls', plaster[1], 0, 1.55, 0, 4.6, 1.72, 3.6);
block('Plaster walls', plaster[0], 0, 3.26, 0, 4.82, 1.68, 3.78);
gable('Plaster walls', plaster[2], 0, 4.08, 4.82, 1.92, 3.75);

for (const side of [-1, 1]) {
  const z = side * 1.91;
  for (const y of [0.73, 2.42, 4.09]) frame(y === 2.42 ? trim : oak, 0, y, z, 4.95, 0.16, 0.17);
  for (const x of [-2.33, -0.82, 0.82, 2.33]) {
    frame(oak, x, 1.58, side * 1.81, 0.14, 1.8, 0.18);
    frame(oak, x, 3.27, z, 0.14, 1.7, 0.18);
  }
  beam([-2.38, 4.13], [0, 6.04], z, 0.14);
  beam([2.38, 4.13], [0, 6.04], z, 0.14);
  frame(oak, 0, 5.01, z, 0.16, 1.79, 0.18);
  beam([-1.53, 4.77], [1.53, 4.77], z, 0.11, trim);
}
for (const x of [-2.4, 2.4]) {
  for (const y of [0.73, 2.42, 4.09]) frame(oak, x, y, 0, 0.17, 0.15, 3.8);
  for (const z of [-1.72, 0, 1.72]) frame(trim, x, 3.27, z, 0.14, 1.65, 0.15);
}
roof('Terracotta main roof', 0, 4.07, 0, 2.71, 2.13, 4.28, 9, 11);

function windowAt(x, y, z, facing) {
  const pane = (name, tint, u, v, w, width, height, depth) => {
    const side = Math.abs(facing) === 1;
    block(name, tint, x + (side ? facing * w : u), y + v, z + (side ? u : facing / 2 * w),
      side ? depth : width, height, side ? width : depth);
  };
  const wood = (...args) => pane('Window joinery', ...args);
  wood(oak, 0, 0, 0.023, 0.73, 0.86, 0.11);
  pane('Amber glass', 0xffba61, 0, 0, 0.088, 0.53, 0.65, 0.027);
  wood(trim, 0, 0, 0.111, 0.05, 0.67, 0.036);
  wood(trim, 0, 0.045, 0.111, 0.56, 0.055, 0.036);
  wood(oak, 0, -0.44, 0.084, 0.81, 0.09, 0.24);
  for (const u of [-0.49, 0.49]) {
    wood(0x36625d, u, 0, 0.07, 0.24, 0.75, 0.085);
    for (const v of [-0.22, 0.22]) wood(0x508277, u, v, 0.12, 0.24, 0.057, 0.039);
  }
}
for (const side of [-1, 1]) {
  for (const x of [-1.49, 1.49]) windowAt(x, 3.23, side * 1.91, side * 2);
  for (const z of [-0.88, 0.88]) windowAt(side * 2.41, 3.22, z, side);
}
windowAt(-1.48, 1.61, 1.82, 2);
windowAt(-1.32, 1.58, -1.82, -2);
windowAt(1.31, 1.58, -1.82, -2);
windowAt(-2.32, 1.61, 0.32, -1);

block('Front door', oak, 0, 1.51, 1.85, 1.18, 1.64, 0.17);
for (let i = 0; i < 6; i++) {
  block('Front door', pick(board, i), (i - 2.5) * 0.162, 1.49, 1.95, 0.153, 1.49, 0.05);
}
for (const y of [0.98, 1.99]) block('Front door', oak, 0, y, 1.99, 0.97, 0.082, 0.04);
block('Front door', iron, 0.36, 1.43, 2.02, 0.082, 0.12, 0.06);
for (let i = 0; i < 3; i++) {
  const height = (i + 1) * 0.23;
  block('Entry stairs', slate[i], 0, height / 2, 2.72 - i * 0.34, 1.19 - i * 0.05, height, 0.36);
}

// An open side porch and its lean-to clay roof keep the silhouette asymmetric.
const porch = 'Side porch';
block(porch, oak, 3.12, 0.18, 0.65, 1.5, 0.24, 2.21);
for (let i = 0; i < 8; i++) block(porch, pick(board, i), 3.14, 0.31, -0.34 + i * 0.28, 1.52, 0.055, 0.26);
for (const z of [-0.43, 1.69]) {
  block(porch, oak, 3.79, 1.06, z, 0.17, 2, 0.17);
  block(porch, slate[2], 3.79, 0.11, z, 0.27, 0.22, 0.27);
}
block(porch, oak, 3.79, 1.94, 0.63, 0.19, 0.17, 2.38);
block(porch, oak, 3.77, 0.91, 0.63, 0.08, 0.1, 2.2);
for (const z of [0.02, 0.43, 0.84, 1.25]) block(porch, trim, 3.77, 0.62, z, 0.08, 0.6, 0.085);
block(porch, 0x733e31, 3.16, 2.286, 0.665, 1.8, 0.1, 2.67, -0.4);
for (let i = 0; i < 8; i++) {
  for (let j = 0; j < 4; j++) {
    block(porch, pick(tile, i, j), 2.53 + j * 0.42, 2.61 - j * 0.18, -0.49 + i * 0.33,
      0.445, 0.097, 0.315, -0.4);
  }
}
block(porch, slate[0], 3.09, 0.076, 1.93, 0.91, 0.152, 0.44);
block(porch, trim, 3.13, 0.57, -0.11, 0.51, 0.45, 0.47);
for (const x of [2.91, 3.35]) block(porch, oak, x, 0.59, 0.13, 0.068, 0.5, 0.047);

const chimney = 'Masonry chimney';
block(chimney, slate[0], -0.93, 5.6, -0.94, 0.67, 1.64, 0.67);
for (let row = 0; row < 6; row++) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const d = (i ? 0.16 : -0.16) + (row % 2 ? 0.02 : -0.02);
      const tint = pick(slate, i, row + (side > 0 ? 2 : 0));
      block(chimney, tint, -0.93 + d, 4.94 + row * 0.25, -0.94 + side * 0.344, 0.296, 0.226, 0.06);
      block(chimney, tint, -0.93 + side * 0.344, 4.94 + row * 0.25, -0.94 + d, 0.06, 0.226, 0.29);
    }
  }
}
block(chimney, slate[2], -0.93, 6.48, -0.94, 0.81, 0.17, 0.81);
block(chimney, iron, -0.93, 6.575, -0.94, 0.48, 0.045, 0.48);

for (const x of [-0.67, 0.67]) {
  block('Lantern hardware', iron, x, 1.91, 2.04, 0.055, 0.16, 0.26);
  block('Lantern hardware', iron, x, 1.8, 2.15, 0.2, 0.055, 0.2);
  block('Lantern hardware', iron, x, 1.53, 2.15, 0.18, 0.055, 0.18);
  block('Amber glass', 0xffba61, x, 1.67, 2.15, 0.15, 0.22, 0.15);
}

const planter = 'Flower boxes';
for (const [x, y] of [[-1.48, 1.05], [1.49, 2.67]]) {
  block(planter, trim, x, y, 2.07, 0.74, 0.18, 0.28);
  for (let i = 0; i < 5; i++) {
    const dx = (i - 2) * 0.125;
    piece(planter, stone, i % 2 ? 0x647e47 : 0x496539, x + dx, y + 0.112, 2.08, 0.092, 0.1, 0.1);
    piece(planter, stone, i % 2 ? 0xd77768 : 0xe8b563, x + dx, y + 0.192, 2.095, 0.052, 0.055, 0.052);
  }
}

export { parts };
