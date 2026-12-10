import * as THREE from '../../client/vendor/three/three.module.js';
import { YARD_HOUSES } from '../../shared/yard-house-variants.mjs';
import { createHouseGlb } from './house-glb.mjs';

const spec = YARD_HOUSES['lakeside-porch-house'];
const { cx, z: front, offset, floor, head, half } = spec.door;
const width = 6.2;
const eave = 2.98;
const timber = '#8B8479';
const trim = '#585950';
const plaster = '#DDD9C8';
const stone = ['#757D7B', '#858782', '#92928A', '#696F6D'];
const planks = ['#958879', '#9D8E7D', '#A29584', '#8C8172'];
const roofColors = ['#526E7B', '#526E7B', '#526E7B', '#435D6B', '#637E8A', '#8197A1'];
const round = { x: 1.26, y: 1.92, r: 0.57 };
const { block, geometry, section, polygon, extrude, rectangle, save } = createHouseGlb(spec.id);

section('Foundation and sunken footings', () => {
  block([0, -0.27, 0], [width - 0.12, 1.17, front * 2 - 0.10], stone[0]);
  for (const [row, y] of [0.07, 0.24].entries()) {
    for (let i = 0; i < 12; i++) {
      const x = (i - 5.5) * 0.51;
      for (const side of [-1, 1]) block([x, y, side * 2.12], [0.497, 0.16, 0.105], stone[(i * 7 + row + side + 1) % 4]);
    }
    for (let i = 0; i < 8; i++) {
      for (const side of [-1, 1]) block([side * 3.075, y, (i - 3.5) * 0.53], [0.105, 0.16, 0.515], stone[(i + 2 * row + side + 1) % 4]);
    }
  }
  for (const x of [-2.91, -0.28, 2.91]) block([x, -0.27, 3.66], [0.43, 0.82, 0.43], stone[1]);
});
section('Floor and timber frame', () => {
  for (let i = 0; i < 24; i++) block([(i - 11.5) * 0.256, floor - 0.065, 0], [0.251, 0.13, front * 2], planks[i % 4]);
  for (const z of [-front, front]) for (const y of [0.41, eave]) block([0, y, z], [width + 0.12, 0.17, 0.19], trim);
  for (const x of [-3.1, 3.1]) {
    for (const z of [-front, front]) block([x, 1.68, z], [0.19, 2.57, 0.19], timber);
    for (const y of [0.41, eave]) block([x, y, 0], [0.19, 0.17, front * 2], trim);
  }
});
section('Ivory infill with window and door openings', () => {
  const wall = polygon([[-3.1, floor], [cx - half, floor], [cx - half, head], [cx + half, head],
    [cx + half, floor], [3.1, floor], [3.1, eave], [-3.1, eave]]);
  const opening = new THREE.Path();
  opening.absarc(round.x, round.y, round.r, 0, Math.PI * 2, true);
  wall.holes.push(opening);
  extrude(wall, [0, 0, front - 0.13], plaster, 0.13);
  for (const [x, z, yaw, span] of [
    [0, -front, Math.PI, width], [3.1, 0, Math.PI / 2, front * 2], [-3.1, 0, -Math.PI / 2, front * 2],
  ]) {
    const wall = rectangle(-span / 2, floor, span / 2, eave);
    wall.holes.push(rectangle(-0.63, 1.36, 0.63, 2.32, THREE.Path));
    extrude(wall, [x - Math.sin(yaw) * 0.13, 0, z - Math.cos(yaw) * 0.13], plaster, 0.13, yaw);
  }
  for (const x of [-2.45, 0.06, 2.57]) block([x, 1.66, front + 0.018], [0.095, 2.47, 0.086], timber);
  for (const x of [cx - half - 0.056, cx + half + 0.056]) block([x, (head + floor) / 2, front + 0.064], [0.112, head - floor, 0.18], trim);
  block([cx, head + 0.055, front + 0.064], [1.32, 0.11, 0.18], trim);
});
section('Front door on hinge', () => {
  for (let i = 0; i < 6; i++) {
    block([0.04 + (i + 0.5) * 0.169, (head + floor) / 2, -0.034], [0.165, head - floor - 0.05, 0.099], i % 2 ? '#72868B' : '#687C83');
  }
  for (const y of [0.79, 2.13]) block([half, y, 0.015], [1.016, 0.107, 0.053], trim);
  for (const side of [-1, 1]) block([0.91, floor + 1.01, side * 0.079 - 0.025], [0.13, 0.06, 0.081], '#A38555');
}, [cx - half, 0, front + offset]);
section('Round lake window and side glazing', () => {
  const ring = new THREE.Shape();
  ring.absarc(0, 0, round.r + 0.09, 0, 2 * Math.PI, false);
  const opening = new THREE.Path();
  opening.absarc(0, 0, round.r - 0.05, 0, 2 * Math.PI, true);
  ring.holes.push(opening);
  extrude(ring, [round.x, round.y, front - 0.155], timber, 0.254);
  geometry(new THREE.CircleGeometry(round.r - 0.025, 48), [round.x, round.y, front - 0.025], '#ffffff', { material: 1 });
  block([round.x, round.y, front + 0.022], [0.061, 1.07, 0.074], trim);
  block([round.x, round.y, front + 0.022], [1.07, 0.061, 0.074], trim);
  for (const [x, z, yaw] of [[0, -front, Math.PI], [3.1, 0, Math.PI / 2], [-3.1, 0, -Math.PI / 2]]) {
    function detail(u, y, depth, size, color, material = 0) {
      const s = Math.sin(yaw), c = Math.cos(yaw);
      geometry(box, [x + u * c + depth * s, y, z - u * s + depth * c], color, { size, yaw, material });
    }
    for (const u of [-0.63, 0.63]) detail(u, 1.84, 0.006, [0.12, 1.08, 0.20], timber);
    for (const y of [1.36, 2.32]) detail(0, y, 0.015, [1.38, 0.11, 0.23], timber);
    detail(0, 1.84, -0.025, [1.20, 0.89, 0.015], '#ffffff', 1);
    detail(0, 1.84, 0.006, [0.06, 0.90, 0.09], trim);
    detail(0, 1.84, 0.006, [1.19, 0.06, 0.09], trim);
  }
});
section('Porch floor and steps', () => {
  for (let i = 0; i < 23; i++) block([(i - 11) * 0.27, floor - 0.058, 2.974], [0.263, 0.116, 1.65], planks[(i * 7) % 4]);
  for (const z of [2.24, 3.75]) block([0, 0.275, z], [6.25, 0.17, 0.17], trim);
  block([cx, 0.14, 4.071], [1.53, 0.28, 0.538], stone[1]);
  block([cx, 0.07, 4.48], [1.65, 0.14, 0.306], stone[2]);
});
section('Porch posts and balustrade', () => {
  for (const x of [-2.91, -0.28, 2.91]) {
    block([x, 1.50, 3.66], [0.18, 2.16, 0.18], timber);
    block([x, 0.49, 3.66], [0.23, 0.14, 0.23], trim);
  }
  block([0, 2.60, 3.66], [6.29, 0.16, 0.18], timber);
  for (const [left, right] of [[-2.91, -2.05], [-0.28, 2.91]]) {
    const span = right - left;
    const count = Math.ceil(span / 0.36);
    block([(left + right) / 2, 1.14, 3.66], [span, 0.11, 0.14], timber);
    for (let i = 0; i <= count; i++) block([left + i * span / count, 0.78, 3.66], [0.075, 0.72, 0.075], trim);
  }
  for (const x of [-2.91, 2.91]) {
    block([x, 1.14, 3.01], [0.14, 0.11, 1.30], timber);
    for (const z of [2.42, 2.83, 3.25]) block([x, 0.78, z], [0.08, 0.72, 0.08], trim);
  }
});

const run = 2.49;
const rise = 1.48;
const porchPitch = Math.atan2(0.38, 1.94);
section('Roof rafters and gables', () => {
  for (const side of [-1, 1]) {
    extrude(polygon([[-front, eave], [front, eave], [0, eave + rise]]),
      [side * 3.1, 0, 0], plaster, 0.10, side * Math.PI / 2);
    block([side * 3.23, eave + 0.64, 0], [0.12, 1.30, 0.12], timber);
    const pitch = side * Math.atan2(rise, run);
    for (const x of [-3.34, -2.34, -1.17, 0, 1.17, 2.34, 3.34]) {
      block([x, eave + rise / 2 - 0.018, side * run / 2], [0.11, 0.13, Math.hypot(run, rise)], trim, pitch);
    }
  }
  for (const x of [-3.19, -2.31, -1.54, -0.77, 0, 0.77, 1.54, 2.31, 3.19]) {
    block([x, 2.775, 3.06], [0.105, 0.12, 2.02], timber, porchPitch);
  }
});
function tiles(xSpan, z0, z1, top, drop, rows, cols, side) {
  const pitch = Math.atan2(drop, z1 - z0) - (z1 < z0 ? Math.PI : 0);
  const rowLength = Math.hypot(drop, z1 - z0) / rows;
  const step = xSpan / cols;
  for (let row = 0; row < rows; row++) {
    const t = (row + 0.5) / rows;
    for (let col = 0; col <= cols; col++) {
      const left = Math.max(0, col - (row % 2) / 2);
      const right = Math.min(cols, col + 1 - (row % 2) / 2);
      if (left >= right) continue;
      const lightEdge = row >= rows - 2 && (col + side) % 5 === 0;
      const shade = lightEdge ? 5 : (col * 11 + row * 17 + row * col + side * 3) % 5;
      block([(left + right - cols) * step / 2, top - drop * t + 0.048, z0 + (z1 - z0) * t],
        [(right - left) * step - 0.012, 0.078, rowLength + 0.026], roofColors[shade], pitch);
    }
  }
  for (const x of [-xSpan / 2, xSpan / 2]) {
    block([x, top - drop / 2, (z0 + z1) / 2], [0.10, 0.15, Math.hypot(drop, z1 - z0) + 0.08], timber, pitch);
  }
}
section('Main roof blue slate tiles', () => {
  for (const side of [-1, 1]) tiles(6.78, 0, side * run, eave + rise, rise, 12, 21, side + 2);
  for (let i = 0; i < 21; i++) block([(i - 10) * 0.325, eave + rise + 0.091, 0], [0.318, 0.12, 0.18], roofColors[i % 5]);
});
section('Porch roof blue slate tiles', () => {
  tiles(6.41, 2.09, 4.03, 3.014, 0.38, 8, 20, 3);
  block([0, 2.615, 4.02], [6.51, 0.14, 0.106], timber);
});
section('Porch bench, lanterns and rain barrel', () => {
  for (const z of [2.38, 2.57, 2.76]) block([round.x, 0.94, z], [1.82, 0.082, 0.178], planks[1]);
  for (const x of [round.x - 0.68, round.x + 0.68]) block([x, 0.66, 2.58], [0.12, 0.48, 0.44], trim);
  for (const y of [1.14, 1.31]) block([round.x, y, 2.32], [1.82, 0.155, 0.072], timber);
  for (const x of [-2.49, -0.25]) {
    block([x, 2.43, 2.32], [0.075, 0.07, 0.26], trim);
    block([x, 2.22, 2.40], [0.17, 0.22, 0.165], '#D8AF71');
    for (const y of [2.09, 2.37]) block([x, y, 2.40], [0.23, 0.063, 0.22], '#3E4B50');
  }
  const barrel = new THREE.CylinderGeometry(0.255, 0.228, 0.65, 12);
  geometry(barrel, [2.67, 0.745, 2.50], timber);
  for (const y of [0.56, 0.91]) geometry(new THREE.CylinderGeometry(0.259, 0.259, 0.055, 12), [2.67, y, 2.50], trim);
});

await save(new URL(`../../assets/models/${spec.id}.glb`, import.meta.url));
