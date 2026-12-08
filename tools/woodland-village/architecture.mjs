import * as T from '../../client/vendor/three/three.module.js';
import { C, arch, batch, builder, cylinder, extrude, group, rockGeo, roundedBox, variant } from './geometry.mjs';

const tile = roundedBox(1, 1, 1, 0.075);
const boardColors = [C.wood, 0x885a3a, 0x956342, 0x8a5e42];
const edgeStone = roundedBox(1, 1, 1, 0.095);

export function facing(root, name, x, z, yaw, draw) {
  const face = group(name, x, 0, z, yaw);
  root.add(face);
  const b = builder(face);
  draw(b);
  return b.flush();
}

export function coursed(b, width, height, z = 0, bottom = 0, stone = C.stone) {
  const masonry = b.part('Coursed masonry');
  const rows = Math.ceil(height / 0.245), columns = Math.ceil(width / 0.53);
  const h = height / rows, w = width / columns;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i <= columns; i++) {
      const lo = Math.max(0, i - (row % 2) * 0.5), hi = Math.min(columns, i + 1 - (row % 2) * 0.5);
      if (lo === hi) continue;
      masonry.shape(edgeStone, variant(stone, i * 7 + row * 3), (lo + hi) * w / 2 - width / 2,
        bottom + (row + 0.5) * h, z, (hi - lo) * w - 0.019, h - 0.012, 0.12);
    }
  }
}

export function shell(root, b, w, d, base, floor, eave, overhang = 0) {
  const wall = b.part('Walls');
  wall.box(C.stone[3], 0, base / 2, 0, w + 0.05, base, d + 0.05);
  wall.box(C.plaster, 0, (floor + base) / 2, 0, w, floor - base, d);
  if (eave > floor) wall.box(C.pale, 0, (eave + floor) / 2, 0, w + overhang * 2, eave - floor, d + overhang * 2);
  for (const [x, z, yaw, width] of [[0,d/2,0,w], [0,-d/2,Math.PI,w], [w/2,0,Math.PI/2,d], [-w/2,0,-Math.PI/2,d]]) {
    facing(root, 'Masonry foundation', x, z, yaw, side => coursed(side, width + 0.05, base, 0.02));
  }
}

export function frame(b, width, bottom, top, studs, z = 0) {
  const wood = b.part('Structural timbers');
  for (const y of [bottom + 0.06, top - 0.065]) wood.box(C.oak, 0, y, z + 0.08, width + 0.05, 0.17, 0.18);
  for (const x of [-width / 2 + 0.07, ...studs, width / 2 - 0.07]) {
    wood.box(C.wood, x, (bottom + top) / 2, z + 0.078, 0.145, top - bottom, 0.18);
  }
  for (const s of [-1, 1]) wood.beam(C.wood, [s * (width / 2 - 0.14), top - 0.61, z + 0.087],
    [s * (width / 2 - 0.68), top - 0.13, z + 0.087], 0.095, 0.14);
}

export function window(b, x, y, z, w = 0.82, h = 0.89, mode = 'square', shutters = true) {
  const frames = b.part('Windows');
  const pane = b.part('Window panes');
  const glass = 0x92967a;
  if (mode === 'round') {
    const radius = w / 2;
    const points = r => Array.from({ length: 24 }, (_, i) => {
      const a = i * Math.PI * 2 / 24;
      return [r * Math.cos(a), r * Math.sin(a)];
    });
    frames.shape(extrude(points(radius + 0.085), 0.14, [points(radius)]), C.oak, x, y, z, 1, 1, 1);
    pane.shape(extrude(points(radius), 0.035), glass, x, y, z + 0.017, 1, 1, 1);
    frames.box(C.wood, x, y, z + 0.08, w, 0.06, 0.065);
    frames.box(C.wood, x, y, z + 0.08, 0.06, w, 0.065);
    return;
  }
  if (mode === 'arch') {
    const base = y - h / 2, radius = w / 2, straight = h - radius;
    frames.shape(extrude(arch(radius + 0.10, straight), 0.18, [arch(radius - 0.01, straight, 0.09)]),
      C.oak, x, base, z, 1, 1, 1);
    pane.shape(extrude(arch(radius, straight, 0.065), 0.018), glass, x, base, z + 0.029, 1, 1, 1);
    for (const dx of [-radius / 3, radius / 3]) {
      const top = straight + Math.sqrt(radius ** 2 - dx ** 2) - 0.02;
      frames.box(C.wood, x + dx, base + top / 2, z + 0.093, 0.036, top, 0.072);
    }
  } else {
    pane.box(glass, x, y, z + 0.028, w, h, 0.04);
    for (const s of [-1, 1]) {
      frames.box(C.oak, x + s * (w / 2 + 0.052), y, z + 0.084, 0.108, h + 0.16, 0.177);
      frames.box(C.wood, x, y + s * (h / 2 + 0.035), z + 0.084, w + 0.22, 0.102, 0.177);
      if (shutters) {
        const sw = w * 0.32;
        const cx = x + s * (w / 2 + 0.11 + sw / 2);
        for (let i = 0; i < 3; i++) frames.box(variant([C.green, 0x4d6c57, 0x526e5b], i), cx + (i - 1) * sw / 3,
          y, z + 0.081, sw / 3 - 0.008, h * 0.97, 0.08);
        for (const dy of [-0.28, 0.28]) frames.box(0x304c42, cx, y + h * dy, z + 0.136, sw, 0.055, 0.04);
      }
    }
    frames.box(C.wood, x, y, z + 0.087, w, 0.046, 0.075);
    frames.box(C.wood, x, y, z + 0.087, 0.046, h, 0.075);
  }
  frames.box(C.edge, x, y - h / 2 - 0.059, z + 0.10, w + 0.24, 0.10, 0.29);
}

export function door(b, x, y, z, w = 1.00, h = 2.10, arched = false) {
  const d = b.part('Doors');
  if (arched) {
    d.shape(extrude(arch(w / 2 + 0.13, h - w / 2), 0.16), C.oak, x, y, z, 1, 1, 1);
    d.shape(extrude(arch(w / 2, h - w / 2 - 0.04), 0.14), C.wood, x, y + 0.025, z + 0.08, 1, 1, 1);
  } else {
    d.box(C.oak, x, y + h / 2, z + 0.065, w + 0.28, h + 0.15, 0.17);
  }
  for (let i = 0; i < 7; i++) {
    const dx = (i - 3) * w / 7;
    const top = arched ? h - w / 2 - 0.055 + Math.sqrt(Math.max(0, (w / 2) ** 2 - (Math.abs(dx) + w / 14) ** 2)) : h - 0.04;
    d.box(variant(boardColors, i), x + dx, y + top / 2 + 0.025, z + 0.229, w / 7 - 0.011, top, 0.055);
  }
  for (const oy of [0.35, 1.47]) {
    d.box(C.oak, x, y + oy, z + 0.27, w + 0.03, 0.088, 0.041);
    d.box(C.iron, x - w * 0.36, y + oy, z + 0.30, 0.19, 0.055, 0.039);
  }
  d.box(C.iron, x + w * 0.27, y + 1.00, z + 0.28, 0.095, 0.14, 0.037);
  d.shape(cylinder, C.gold, x + w * 0.27, y + 1.00, z + 0.317, 0.036, 0.063, 0.036, Math.PI / 2);
}

export function stairs(b, x, z, rise, width, runs, run = 0.30, dark = false) {
  const s = b.part('Stone stairs');
  const shades = dark ? [C.stone[3], 0x545e5b, C.stone[0]] : C.stone;
  for (let i = 0; i < runs; i++) {
    const height = rise * (runs - i) / runs;
    s.box(variant(shades, i + 2), x, height / 2, z + (i + 0.5) * run, width - 0.045, height, run + 0.014);
    s.shape(edgeStone, variant(shades, i), x, height - 0.028, z + (i + 0.5) * run + 0.024, width, 0.056, run + 0.033);
  }
}

export function lantern(b, x, y, z) {
  const metal = b.part('Lantern fittings');
  metal.box(C.iron, x, y + 0.11, z + 0.025, 0.078, 0.32, 0.065);
  metal.box(C.iron, x, y + 0.19, z + 0.19, 0.061, 0.053, 0.34);
  metal.shape(cylinder, C.iron, x, y + 0.12, z + 0.26, 0.113, 0.072, 0.113);
  metal.shape(cylinder, C.iron, x, y - 0.13, z + 0.26, 0.097, 0.057, 0.097);
  b.part('Lantern glass').box(C.glow, x, y - 0.003, z + 0.26, 0.138, 0.205, 0.138);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    metal.box(C.iron, x + sx * 0.075, y - 0.006, z + 0.26 + sz * 0.075, 0.024, 0.233, 0.026);
  }
}

export function flowers(b, x, y, z, w = 0.9) {
  const planter = b.part('Planters');
  planter.shape(edgeStone, C.wood, x, y, z + 0.172, w, 0.18, 0.31);
  planter.box(C.edge, x, y + 0.07, z + 0.27, w + 0.03, 0.05, 0.073);
  for (let i = 0; i < 7; i++) {
    const dx = (i - 3) * w / 8;
    planter.shape(rockGeo, variant([0x56673e,0x698053,0x7f8e55], i), x + dx, y + 0.12, z + 0.18, 0.087, 0.089, 0.115);
    if (i % 3 !== 1) planter.shape(rockGeo, i % 2 === 0 ? 0xd6a364 : 0xa95d58,
      x + dx, y + 0.20, z + 0.21, 0.047, 0.051, 0.048);
  }
}

export function chimney(b, x, y, z, height = 1.5) {
  const s = b.part('Chimney');
  s.box(C.stone[3], x, y + height / 2, z, 0.57, height, 0.57);
  for (let i = 0; i < Math.floor(height / 0.21); i++) {
    for (const sign of [-1, 1]) for (const dx of [-0.145, 0.145]) {
      const py = y + (i + 0.5) * 0.212, a = dx + 0.018 * (i % 2);
      const col = variant(C.stone, i * 2 + (dx > 0 ? 1 : 0) + sign);
      s.shape(edgeStone, col, x + a, py, z + sign * 0.288, 0.265, 0.195, 0.063);
      s.shape(edgeStone, col, x + sign * 0.287, py, z + a, 0.06, 0.195, 0.264);
    }
  }
  s.shape(edgeStone, C.stone[2], x, y + height, z, 0.72, 0.15, 0.71);
  s.box(C.iron, x, y + height + 0.087, z, 0.43, 0.033, 0.43);
}

export function deck(b, x, y, z, width, depth) {
  const timber = b.part('Plank decking');
  const n = Math.ceil(width / 0.195), step = width / n;
  for (let i = 0; i < n; i++) timber.box(variant(boardColors, i), x + (i + 0.5) * step - width / 2,
    y - 0.036, z, step - 0.009, 0.072, depth);
}
export function rail(b, x, y, z, width, yaw = 0, close = true) {
  const wood = b.part('Timber railings'), cos = Math.cos(yaw), sin = Math.sin(yaw);
  const put = (u, h, w, sy, sz, color) => wood.box(color, x + u * cos, y + h, z - u * sin, w, sy, sz, 0, yaw);
  const count = Math.ceil(width / (close ? 0.165 : 1.5));
  for (const dy of close ? [0.15, 0.85] : [0.38, 0.73]) put(0, dy, width, 0.09, 0.13, C.wood);
  for (let i = 0; i <= count; i++) {
    const end = i === 0 || i === count;
    put((i / count - 0.5) * width, 0.43, end ? 0.15 : 0.065, 0.86, end ? 0.15 : 0.077, C.oak);
  }
}

export function gabled(root, w, d, eave, rise, front = false, x = 0, z = 0) {
  const roofRoot = group('Terracotta gabled roof', x, 0, z, front ? Math.PI / 2 : 0);
  root.add(roofRoot);
  const b = builder(roofRoot), span = (front ? d : w), depth = (front ? w : d);
  const run = depth / 2 + 0.30, half = span / 2 + 0.31;
  const height = t => eave + rise * (1 - t) ** 1.12;
  const walls = b.part('Gable ends');
  const cross = depth / 2;
  const shoulder = height(cross / run) - eave;
  walls.shape(extrude([[-cross,0],[cross,0],[cross,shoulder],[0,rise-0.045],[-cross,shoulder]], span)
    .rotateY(Math.PI / 2), C.pale, -span / 2, eave, 0, 1, 1, 1);
  const beams = b.part('Rafters and fascia');
  for (const s of [-1, 1]) {
    beams.box(C.oak, s * (span / 2 + 0.025), eave + rise * 0.45, 0, 0.14, rise * 0.90, 0.155);
    beams.box(C.wood, s * (span / 2 + 0.027), eave + 0.16, 0, 0.15, 0.158, depth);
  }
  const rows = Math.ceil(Math.hypot(run, rise) / 0.285), cols = Math.ceil(2 * half / 0.32), tileW = 2 * half / cols;
  const roof = b.part('Roof tiles');
  for (const s of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      const a = row / rows, c = (row + 1) / rows, yt = height(a), yb = height(c);
      const y = (yt + yb) / 2, cz = s * run * (a + c) / 2;
      const angle = s * Math.atan2(yt - yb, run / rows), length = Math.hypot(yt - yb, run / rows);
      beams.box(C.darkRoof, 0, y - 0.058, cz, half * 2, 0.14, length + 0.021, angle);
      for (const px of [-half, half]) beams.box(C.wood, px, y, cz, 0.125, 0.14, length + 0.035, angle);
      for (let j = 0; j <= cols; j++) {
        const left = Math.max(0, j - row % 2 / 2), right = Math.min(cols, j + 1 - row % 2 / 2);
        if (left === right) continue;
        roof.shape(tile, C.roof, (left + right) * tileW / 2 - half, y + 0.046, cz,
          (right - left) * tileW - 0.009, 0.087, length - 0.002, angle);
        roof.box(C.roof, (left + right) * tileW / 2 - half, y + 0.058 - (yt - yb) * 0.42,
          cz + s * run / rows * 0.43, (right - left) * tileW - 0.012, 0.072, length * 0.22, angle);
      }
    }
    for (let x = -span / 2 + 0.16; x < span / 2; x += 0.49) {
      const angle = s * Math.atan(rise / run) * 0.64;
      beams.box(C.oak, x, eave - 0.08, s * (run - 0.14), 0.11, 0.145, 0.49, angle);
    }
  }
  const ridge = new T.CylinderGeometry(0.112, 0.112, 1, 9).rotateZ(Math.PI / 2);
  for (let i = 0; i < cols; i++) roof.shape(ridge, C.roof, (i + 0.5) * tileW - half,
    eave + rise + 0.037, 0, tileW - 0.008, 1, 1);
  b.flush();
}

export function leanTo(b, x, y, z, width, depth, pitch) {
  const support = b.part('Porch roof frame'), tiles = b.part('Roof tiles');
  support.box(C.oak, x, y - 0.045, z, width, 0.15, depth, pitch);
  const rows = Math.ceil(depth / 0.28), cols = Math.ceil(width / 0.28), cw = width / cols, cd = depth / rows;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const v = (i + 0.5) * cd - depth / 2;
    tiles.shape(tile, C.roof, x + (j + 0.5) * cw - width / 2,
      y - Math.sin(pitch) * v + 0.045, z + Math.cos(pitch) * v, cw - 0.012, 0.084, cd - 0.004, pitch);
  }
  for (const dx of [-width / 2, width / 2]) support.box(C.wood, x + dx, y - 0.02, z, 0.13, 0.16, depth + 0.03, pitch);
}

export function crate(b, x, y, z, size) {
  const wood = b.part('Workshop supplies');
  wood.box(C.wood, x, y + size / 2, z, size, size, size);
  for (const side of [-1, 1]) {
    for (const dx of [-0.44, 0.44]) wood.box(C.oak, x + dx * size, y + size * 0.5, z + side * size * 0.50,
      size * 0.16, size, size * 0.1);
    for (const dy of [0.06, 0.47, 0.91]) wood.box(C.edge, x, y + dy * size, z + side * size * 0.528,
      size, size * 0.125, size * 0.075);
  }
}
