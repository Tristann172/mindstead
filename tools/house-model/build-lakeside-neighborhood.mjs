import * as THREE from '../../client/vendor/three/three.module.js';
import { LAKESIDE_HOUSES } from '../../shared/lakeside-house-designs.mjs';
import { BIOME_HOUSES } from '../../shared/biome-house-designs.mjs';
import { createHouseGlb } from './house-glb.mjs';

const cube = new THREE.BoxGeometry();
const up = new THREE.Vector3(0, 1, 0);
const stone = ['#747B78', '#90928A', '#A4A497'];
const gold = '#D7A869';

for (const spec of Object.values({ ...LAKESIDE_HOUSES, ...BIOME_HOUSES })) {
  const { id, design, door: { cx, floor, head, half, offset, stairs } } = spec;
  const { style, width, front, landing, eaves: [backY, frontY], roof, palette, wall, timber, trim, door } = design;
  const { block, section, geometry, polygon, rectangle, extrude, save } = createHouseGlb(id);
  const side = width / 2;
  const wing = side + 1.88;
  const tower = { x: 2.02, z: 1.07, base: 4.38, sill: 5.14, top: 6.39, w: 1.28 };
  const doorEdge = half + 0.08;
  const fishing = style === 'fishing';
  const openWing = style === 'workshop';
  const garden = style === 'garden';
  const roofWing = openWing || garden;
  const lantern = style === 'lantern';
  const tea = style === 'tea';
  const forest = spec.biome === 'deep_forest';
  const gorge = spec.biome === 'rocky_gorge';
  const marsh = spec.biome === 'reed_marsh';
  const ruins = spec.biome === 'ancient_ruins';
  const stoneArch = ruins && tea;
  const archZ = landing + 0.56;
  const stilt = marsh || (fishing && !forest && !gorge && !ruins);
  const pegLine = (start, end, count) => Array.from({ length: count }, (_, i) => start + (end - start) * i / (count - 1));

  function beam(a, b, breadth, depth, color) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const length = delta.length();
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, delta.normalize());
    geometry(cube, start.lerp(end, 0.5).toArray(), color, { size: [breadth, length, depth], rotation });
  }

  function deck(left, right, rear, edge, height) {
    const boards = Math.ceil((right - left) / 0.25);
    const size = (right - left) / boards;
    for (let i = 0; i < boards; i++) {
      block([left + (i + 0.5) * size, height - 0.06, (rear + edge) / 2],
        [size - 0.007, 0.12, edge - rear], i % 3 ? timber : trim);
    }
    for (const z of [rear + 0.12, edge - 0.12]) {
      block([(left + right) / 2, height - 0.15, z], [right - left, 0.12, 0.14], trim);
    }
  }

  function post(x, z, base, top, size = 0.15) {
    block([x, (top + base) / 2, z], [size, top - base, size], timber);
  }

  function stonePaving(left, right, rear, edge) {
    const cols = Math.ceil((right - left) / 0.46);
    const rows = Math.ceil((edge - rear) / 0.33);
    const w = (right - left) / cols, d = (edge - rear) / rows;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const color = ruins && (r === 0 || r === rows - 1) ? palette[2] : stone[(c * 7 + r) % 3];
      block([left + (c + 0.5) * w, floor - 0.019, rear + (r + 0.5) * d], [w - 0.012, 0.05, d - 0.012], color);
    }
  }

  function glazed(center, size, yaw = 0) {
    geometry(cube, center, '#ffffff', { size, yaw, material: 1 });
  }

  const facades = [
    { x: 0, z: front, yaw: 0, span: width, high: frontY, entry: true,
      windows: tea ? [[-0.5, 0.42], [1.36, 0.55], [2.55, 0.44]] : [[1.18, fishing ? 0.69 : 0.90]] },
    { x: side, z: 0, yaw: Math.PI / 2, span: front * 2, high: backY, windows: [[0.65, 0.6]], followsEave: true },
    { x: -side, z: 0, yaw: -Math.PI / 2, span: front * 2, high: frontY, windows: [[-0.65, 0.60]], followsEave: true },
    { x: 0, z: -front, yaw: Math.PI, span: width, high: backY, windows: [[-1.43, 0.52], [1.43, 0.52]] },
  ];
  function facePoint({ x, z, yaw }, u, y, depth = 0) {
    return [x + u * Math.cos(yaw) + depth * Math.sin(yaw), y, z - u * Math.sin(yaw) + depth * Math.cos(yaw)];
  }
  const windowLow = floor + 0.87;
  const windowHigh = floor + 1.80;
  const porchLeft = tea || fishing ? -side - 0.08 : cx - 0.97;
  const porchRight = tea || fishing ? side + 0.08 : cx + 0.97;

  section('Sunken foundations', () => {
    if (stoneArch) for (const x of [cx - 0.85, cx + 0.85]) {
      block([x, -0.23, archZ], [0.37, 0.58, 0.45], stone[0]);
    }
    if (stilt) {
      for (const x of [-side + 0.26, 0, side - 0.26]) {
        for (const z of [-front + 0.19, 0, front - 0.19, ...(fishing || tea ? [landing - 0.16] : [])]) {
          block([x, -0.35, z], [0.47, 0.8, 0.47], stone[0]);
          block([x, (floor - 0.29) / 2, z], [0.255, floor + 0.29, 0.255], trim);
        }
        beam([x, 0.18, -front + 0.19], [x, floor - 0.09, 0], 0.12, 0.12, timber);
        beam([x, floor - 0.09, 0], [x, 0.18, front - 0.19], 0.12, 0.12, timber);
      }
      if (!fishing && !tea) for (const x of [cx - 0.75, cx + 0.75]) {
        block([x, (floor - 0.54) / 2, landing - 0.16], [0.27, floor + 0.54, 0.27], trim);
      }
      if (roofWing) for (const z of [-1.77, 2.08]) {
        block([wing - 0.12, (floor - 0.67) / 2, z], [0.27, floor + 0.41, 0.27], trim);
      }
    } else {
      const top = floor - 0.11;
      block([0, (top - 0.85) / 2, 0], [width - 0.04, top + 0.85, front * 2 - 0.04], stone[0]);
      for (const [i, x] of pegLine(-side + 0.24, side - 0.24, Math.ceil(width / 0.46)).entries()) {
        for (const z of [-front, front]) block([x, top / 2, z], [0.426, top, 0.103], stone[i % 3]);
      }
      for (const [i, z] of pegLine(-front + 0.24, front - 0.24, Math.ceil(front * 2 / 0.46)).entries()) {
        for (const x of [-side, side]) block([x, top / 2, z], [0.103, top, 0.426], stone[(i + 1) % 3]);
      }
      if (roofWing) for (const z of [-1.73, 1.98]) block([wing - 0.13, -0.35, z], [0.36, 0.82, 0.36], stone[0]);
    }
  });

  section('Floor and timber frame', () => {
    deck(-side, side, -front, front, floor);
    for (const x of [-side, side]) {
      post(x, -front, floor, backY, 0.16);
      post(x, front, floor, frontY, 0.16);
      beam([x, backY, -front], [x, frontY, front], 0.13, 0.17, trim);
    }
    for (const [z, y] of [[-front, backY], [front, frontY]]) {
      block([0, y, z], [width + 0.12, 0.14, 0.16], trim);
    }
  });
  section('Walls with true window openings', () => {
    for (const face of facades) {
      const { yaw, span, high, entry, windows, followsEave } = face;
      const w = span / 2;
      const lower = [[-w, floor]];
      if (entry) lower.push([cx - half, floor], [cx - half, head], [cx + half, head], [cx + half, floor]);
      const leftHigh = followsEave ? 2 * ((frontY + backY) / 2) - high : high;
      const shape = polygon([...lower, [w, floor], [w, high], [-w, leftHigh]]);
      for (const [u, width] of windows) shape.holes.push(rectangle(u - width, windowLow, u + width, windowHigh, THREE.Path));
      extrude(shape, facePoint(face, 0, 0, -0.12), wall, 0.12, yaw);
      if (gorge || ruins) {
        const height = ruins ? 0.88 : 1.24;
        const rows = Math.round(height / 0.28);
        for (let r = 0; r < rows; r++) {
          const y = floor + (r + 0.5) * height / rows;
          const openings = [...(entry ? [[cx - doorEdge, cx + doorEdge]] : []),
            ...(y + height / rows / 2 > windowLow ? windows.map(([u, w]) => [u - w - 0.07, u + w + 0.07]) : [])];
          const cuts = [-w, ...openings.flat().sort((a, b) => a - b), w];
          for (let p = 0; p < cuts.length - 1; p += 2) {
            for (let start = cuts[p]; start < cuts[p + 1] - 0.06;) {
              const n = Math.round((start + w) * 16);
              const end = Math.min(cuts[p + 1], start + (r % 2 ? 0.36 : 0.56) + (n % 5) * 0.038);
              const tone = ruins ? ['#AE9871', '#BCAB83', '#9E8B6C'] : stone;
              geometry(cube, facePoint(face, (start + end) / 2, y, 0.026), tone[(n + r) % 3],
                { size: [end - start - 0.018, height / rows - 0.018, 0.106], yaw });
              start = end;
            }
          }
        }
      } else if (forest || marsh || fishing || openWing) {
        for (const y of pegLine(floor + 0.22, floor + 0.71, 4)) {
          const runs = entry ? [[-w, cx - doorEdge], [cx + doorEdge, w]] : [[-w, w]];
          for (const [left, right] of runs) {
            geometry(cube, facePoint(face, (left + right) / 2, y, 0.003), trim, { size: [right - left, 0.025, 0.016], yaw });
          }
        }
      }
      if (forest) for (const u of [-w + 0.29, w - 0.29]) {
        const highY = Math.min(high, leftHigh) - 0.12;
        beam(facePoint(face, u, highY, 0.049), facePoint(face, u + (u < 0 ? 0.66 : -0.66), highY - 0.66, 0.049), 0.08, 0.082, trim);
      }
    }
    for (const x of [cx - half - 0.057, cx + half + 0.057]) {
      block([x, (head + floor) / 2, front + 0.045], [0.114, head - floor, 0.155], trim);
    }
    block([cx, head + 0.056, front + 0.045], [2 * doorEdge + 0.10, 0.112, 0.155], trim);
  });

  section('Front door on hinge', () => {
    for (let i = 0; i < 6; i++) {
      block([0.08 + (i + 0.5) * 0.159, (head + floor) / 2, -0.026],
        [0.154, head - floor - 0.045, 0.089], i % 2 ? door : palette[0]);
    }
    for (const y of [floor + 0.27, head - 0.24]) block([half, y, 0.018], [0.95, 0.096, 0.035], trim);
    for (const z of [-0.085, 0.047]) block([0.92, floor + 1.01, z], [0.11, 0.056, 0.064], gold);
  }, [cx - half, 0, front + offset]);

  section('Window frames and glazing', () => {
    const mid = (windowLow + windowHigh) / 2;
    for (const face of facades) {
      const { yaw, windows } = face;
      for (const [u, width] of windows) {
        glazed(facePoint(face, u, mid, -0.031), [width * 2, 0.93, 0.025], yaw);
        for (const x of [u - width, u, u + width]) {
          geometry(cube, facePoint(face, x, mid, 0.028), trim, { size: [0.077, 1.04, 0.135], yaw });
        }
        for (const y of [windowLow, mid, windowHigh]) {
          geometry(cube, facePoint(face, u, y, 0.036), timber, { size: [width * 2 + 0.115, 0.078, 0.15], yaw });
        }
        geometry(cube, facePoint(face, u, windowLow - 0.061, 0.078), timber, { size: [width * 2 + 0.23, 0.10, 0.23], yaw });
      }
    }
  });

  section('Annex decking and entry steps', () => {
    deck(porchLeft, porchRight, front, landing, floor);
    if (gorge || ruins) stonePaving(porchLeft, porchRight, front, landing);
    for (let i = 1; i < stairs.length - 1; i++) {
      const [depth, height] = stairs[i];
      block([cx, height / 2, front + depth - 0.1175], [1.48, height, 0.239], fishing ? timber : stone[i % 3]);
    }
    if (roofWing) deck(side, wing, -1.83, 2.17, floor - 0.13);
  });

  section('Annex posts and joinery', () => {
    if (fishing || tea) {
      for (const [left, right] of [[porchLeft + 0.16, cx - 0.86], [cx + 0.86, porchRight - 0.16]]) {
        const y = floor + (tea ? 0.63 : 0.82);
        const z = landing - 0.13;
        for (const x of pegLine(left, right, Math.max(2, Math.ceil((right - left) / 0.33)))) post(x, z, floor, y, 0.083);
        block([(left + right) / 2, y, z], [right - left + 0.10, 0.105, 0.12], timber);
        if (tea) for (const dy of [-0.18, -0.34]) {
          block([(left + right) / 2, y + dy, z], [right - left, 0.052, 0.080], trim);
        }
      }
      if (fishing) {
        for (const x of [side - 1.15, side - 0.18]) post(x, landing - 0.48, floor, floor + 1.71, 0.12);
        block([side - 0.66, floor + 1.71, landing - 0.48], [1.13, 0.092, 0.105], trim);
      }
    }
    if (roofWing) {
      const rear = -1.79;
      const edge = 2.14;
      const base = floor - 0.13;
      const top = garden ? 2.18 : 2.48;
      for (const z of pegLine(rear, edge, 5)) post(wing - 0.08, z, base, top, 0.13);
      if (garden) {
        const w = wing - side;
        block([(wing + side) / 2, base + 0.24, edge], [w, 0.48, 0.11], trim);
        block([(wing + side) / 2, base + 0.24, rear], [w, 0.48, 0.11], trim);
        block([wing, base + 0.24, (edge + rear) / 2], [0.11, 0.48, edge - rear], trim);
        glazed([wing, (top + base + 0.48) / 2, (edge + rear) / 2], [0.035, top - base - 0.48, edge - rear]);
        for (const z of [rear, edge]) {
          post(side + 0.93, z, base, top + 0.31, 0.10);
          glazed([(side + wing) / 2, (top + base + 0.48) / 2, z], [w, top - base - 0.48, 0.035]);
        }
      }
    }
    if (!fishing && !roofWing) {
      for (const x of [porchLeft + 0.17, porchRight - 0.17]) post(x, landing - 0.13, floor, frontY - 0.33, 0.138);
      block([(porchLeft + porchRight) / 2, frontY - 0.35, landing - 0.13], [porchRight - porchLeft, 0.12, 0.15], trim);
    }
    if (stoneArch) {
      const z = archZ;
      const spring = floor + 1.55, radius = 0.85;
      const left = cx - radius, right = cx + radius;
      for (const x of [left, right]) for (let i = 0; i < 5; i++) {
        block([x, (i + 0.5) * spring / 5, z], [0.27, spring / 5 - 0.01, 0.34], stone[i % 3]);
      }
      for (let i = 0; i < 11; i++) {
        const at = (i + 0.5) * Math.PI / 11;
        const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), at - Math.PI / 2);
        geometry(cube, [cx + radius * Math.cos(at), spring + radius * Math.sin(at), z], stone[i % 3],
          { size: [0.238, 0.27, 0.33], rotation });
      }
    }
  });

  function slopePoint(axisX, along, y, span) {
    return axisX ? [along, y, span] : [span, y, along];
  }
  function buildSlope({ a, b, start, end, axisX = false, glass = false }, frame) {
    const [u0, y0] = a;
    const [u1, y1] = b;
    const middle = (start + end) / 2;
    const yaw = axisX ? Math.PI / 2 : 0;
    const pitch = -Math.atan2(y1 - y0, u1 - u0);
    const length = Math.hypot(u1 - u0, y1 - y0);
    const rows = Math.ceil(length / (marsh ? 0.49 : 0.31));
    const cols = Math.ceil((end - start) / (marsh ? 0.16 : 0.34));
    if (frame) {
      for (const at of pegLine(start, end, Math.max(3, Math.ceil(end - start) + 1))) {
        beam(slopePoint(axisX, u0, y0 - 0.05, at), slopePoint(axisX, u1, y1 - 0.05, at), 0.09, 0.11, trim);
      }
      return;
    }
    const rotation = { yaw, pitch };
    if (glass) {
      geometry(cube, slopePoint(axisX, (u0 + u1) / 2, (y0 + y1) / 2, middle), '#ffffff',
        { size: [end - start, 0.045, length], material: 1, ...rotation });
      for (const at of pegLine(start, end, 9)) {
        beam(slopePoint(axisX, u0, y0 + 0.02, at), slopePoint(axisX, u1, y1 + 0.02, at), 0.055, 0.055, timber);
      }
      for (const t of [0, 0.50, 1]) {
        const u = u0 + (u1 - u0) * t, y = y0 + (y1 - y0) * t + 0.024;
        beam(slopePoint(axisX, u, y, start), slopePoint(axisX, u, y, end), 0.061, 0.062, timber);
      }
    } else {
      const step = (end - start) / cols;
      for (let row = 0; row < rows; row++) {
        const t = (row + 0.5) / rows;
        for (let col = 0; col <= cols; col++) {
          const left = Math.max(0, col - (row % 2) / 2);
          const right = Math.min(cols, col + 1 - (row % 2) / 2);
          if (left >= right) continue;
          const shade = forest ? ((row + Math.floor(col / 3)) * 19 + col * 2 + row * col) % 13
            : (row * 19 + col * 13 + row * col) % 13;
          const color = palette[stoneArch && shade === 12 && (row + col) % 5 !== 0 ? 0
            : shade < 7 ? 0 : shade < 9 ? 1 : shade < 12 ? 2 : 3];
          const point = slopePoint(axisX, u0 + (u1 - u0) * t, y0 + (y1 - y0) * t + 0.03, start + (left + right) * step / 2);
            geometry(cube, point, color, {
              size: [(right - left) * step - (marsh ? 0.004 : 0.009), marsh ? 0.14 : 0.088,
                length / rows + (marsh ? 0.082 : stoneArch && (row === 0 || row === rows - 1) ? -0.016 : 0.021)],
              ...rotation,
            });
        }
      }
      for (const at of [start, end]) {
        beam(slopePoint(axisX, u0, y0, at), slopePoint(axisX, u1, y1, at), 0.112, 0.105, timber);
      }
    }
  }

  const peakPitch = design.pitch ?? 1;
  const teaPeaks = [[-side - 0.25, frontY], [-side / 2, frontY + 1.29 * peakPitch], [0, frontY + 0.08],
    [side / 2, frontY + 1.04 * peakPitch], [side + 0.25, frontY]];
  const points = tea ? teaPeaks : roof;
  const slopes = points.slice(1).map((b, i) => ({
    a: points[i], b, start: tea ? -front - 0.25 : -side - 0.22, end: tea ? front + 0.46 : side + 0.22, axisX: tea,
  }));
  const annexSlope = roofWing
    ? { a: [side - 0.02, garden ? 2.83 : frontY], b: [wing + 0.19, garden ? 2.19 : 2.49], start: -2.04, end: 2.42, axisX: true, glass: garden && !gorge && !ruins }
    : { a: [front - 0.04, frontY + 0.04], b: [landing + 0.24, frontY - 0.34], start: porchLeft - 0.12, end: porchRight + 0.12 };

  section('Roof rafters and closed gables', () => {
    for (const slope of [...slopes, annexSlope]) buildSlope(slope, true);
    if (tea) {
      for (const z of [-front, front]) {
        const inset = stoneArch ? 0.11 : 0;
        const peaks = teaPeaks.slice(1, -1).map(([x, y]) => [z > 0 ? x : -x, y - inset]).sort(([a], [b]) => a - b);
        const gable = polygon([[-side, frontY - inset], ...peaks, [side, frontY - inset]]);
        extrude(gable, [0, 0, z], wall, 0.085, z > 0 ? 0 : Math.PI);
        for (const [x, y] of [teaPeaks[1], teaPeaks[3]]) post(x, z + Math.sign(z) * 0.085, frontY - inset, y - inset, 0.12);
      }
    } else {
      const stack = u => {
        const i = roof.findIndex(([at]) => at >= u);
        const [lo, y0] = roof[i - 1];
        const [hi, y1] = roof[i];
        return y0 + (y1 - y0) * (u - lo) / (hi - lo);
      };
      const ridge = roof.filter(([u]) => u > -front && u < front);
      const contour = [[-front, backY - 0.02], [-front, stack(-front)], ...ridge, [front, stack(front)], [front, frontY - 0.02]];
      const eastGable = polygon(contour.map(([u, y]) => [-u, y]));
      if (forest && fishing) {
        const y = frontY + 0.78;
        const hole = new THREE.Path();
        hole.absarc(0, y, 0.38, 0, Math.PI * 2, true);
        eastGable.holes.push(hole);
        const ring = new THREE.Shape();
        ring.absarc(0, y, 0.46, 0, Math.PI * 2, false);
        const center = new THREE.Path();
        center.absarc(0, y, 0.34, 0, Math.PI * 2, true);
        ring.holes.push(center);
        extrude(ring, [side + 0.052, 0, 0], timber, 0.11, Math.PI / 2);
        geometry(new THREE.CircleGeometry(0.35, 32), [side + 0.067, y, 0], '#ffffff', { yaw: Math.PI / 2, material: 1 });
        block([side + 0.12, y, 0], [0.075, 0.053, 0.68], trim);
        block([side + 0.12, y, 0], [0.075, 0.68, 0.053], trim);
      }
      extrude(eastGable, [side, 0, 0], wall, 0.10, Math.PI / 2);
      extrude(polygon(contour), [-side, 0, 0], wall, 0.10, -Math.PI / 2);
      for (const [z, y] of [[-front, backY], [front, frontY]]) {
        block([0, (y + stack(z)) / 2, z], [width, Math.abs(stack(z) - y) + 0.04, 0.13], wall);
      }
    }
  });
  section('Main roof tiles', () => {
    for (const slope of slopes) buildSlope(slope, false);
    if (stoneArch) block([0, teaPeaks[2][1] + 0.041, (slopes[0].start + slopes[0].end) / 2],
      [0.19, 0.045, slopes[0].end - slopes[0].start], palette[1]);
    for (const [i, [u, y]] of points.slice(1, -1).entries()) {
      if (y <= points[i][1] || y <= points[i + 2][1]) continue;
      const { start, end } = slopes[0];
      beam(slopePoint(tea, u, y + 0.065, start - 0.04), slopePoint(tea, u, y + 0.065, end + 0.04), 0.17, 0.135, trim);
    }
  });
  section('Annex roof tiles and glazing', () => {
    buildSlope(annexSlope, false);
  });

  function basket(x, y, z, color, size = 1) {
    geometry(new THREE.CylinderGeometry(0.23, 0.16, 0.34, 12, 1, true), [x, y + 0.17 * size, z], color,
      { size: [size, size, size] });
    geometry(new THREE.TorusGeometry(0.225, 0.025, 5, 12), [x, y + 0.33 * size, z], trim,
      { pitch: Math.PI / 2, size: [size, size, size] });
  }
  function bundle(x, y, z, material, ends, narrow = false) {
    for (const [dx, dy] of [[-1, 0], [0, 0], [1, 0], [-0.5, 1], [0.5, 1], [0, 2]]) {
      const r = narrow ? 0.049 : 0.093;
      const center = [x + dx * r * 1.65, y + (0.5 + dy * 1.58) * r, z];
      geometry(new THREE.CylinderGeometry(r, r, 0.79, 9), center, material, { pitch: Math.PI / 2 });
      geometry(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.012, 9), [center[0], center[1], z + 0.4], ends,
        { pitch: Math.PI / 2 });
    }
  }
  section('House furnishings', () => {
    if (fishing && (forest || gorge || marsh || ruins)) {
      const x = side - 0.76, z = landing - 0.72;
      if (forest) {
        bundle(x - 0.24, floor + 0.09, z, trim, '#BB9967');
        bundle(x + 0.23, floor + 0.09, z, timber, '#D0A775');
      } else if (marsh) {
        bundle(x, floor + 0.05, z, palette[1], palette[3], true);
        basket(x - 0.56, floor, z + 0.06, palette[0]);
      } else {
        block([x, floor + 0.40, z], [1.40, 0.143, 0.41], stone[1]);
        for (const u of [-0.49, 0.49]) block([x + u, floor + 0.16, z], [0.27, 0.32, 0.43], stone[0]);
        if (ruins) basket(x - 0.98, floor, z, '#B38058', 1.38);
      }
    } else if (fishing) {
      const x = side - 0.66;
      const z = landing - 0.47;
      for (let i = 0; i <= 7; i++) {
        const shift = i * 0.13 - 0.46;
        beam([x + shift, floor + 1.64, z], [x + shift * 0.69, floor + 0.92, z + 0.097], 0.025, 0.024, '#B3A587');
      }
      for (const y of [0.99, 1.15, 1.31, 1.46]) block([x, floor + y, z + (1.64 - y) * 0.12], [0.82, 0.022, 0.025], '#B3A587');
      for (const x of [0.36, 0.63]) {
        geometry(new THREE.SphereGeometry(0.092, 8, 6), [x, floor + 0.13, landing - 0.28], '#AD7348');
      }
      geometry(new THREE.CylinderGeometry(0.27, 0.21, 0.27, 10, 1, true), [0.10, floor + 0.14, landing - 0.45], timber);
    } else if (lantern) {
      block([0.58, 2.62, front + 0.16], [0.91, 0.27, 0.073], trim);
      geometry(new THREE.CylinderGeometry(0.095, 0.095, 0.015, 12), [0.58, 2.62, front + 0.207], gold, { pitch: Math.PI / 2 });
      if (marsh) basket(porchRight - 0.17, floor, landing - 0.39, palette[0]);
      if (forest) bundle(porchRight - 0.21, floor + 0.03, landing - 0.40, timber, '#C6A06C');
      if (gorge || ruins) block([porchRight - 0.07, floor + 0.08, landing - 0.35], [0.36, 0.18, 0.36], stone[1]);
    } else if (openWing && (forest || gorge || marsh || ruins)) {
      const x = (side + wing) / 2;
      block([x, floor + 0.64, 0.25], [1.0, 0.12, 1.77], timber);
      for (const z of [-0.44, 0.94]) for (const dx of [-0.37, 0.37]) post(x + dx, z, floor - 0.13, floor + 0.64, 0.12);
      if (forest || marsh) {
        bundle(x, floor + 0.73, 0.55, forest ? trim : palette[1], forest ? '#C6A06C' : palette[3], marsh);
        if (marsh) for (const z of [-0.6, 0.7]) {
          post(x + 0.35, z, floor + 0.68, floor + 1.68, 0.07);
          block([x + 0.35, floor + 1.68, 0.05], [0.067, 0.057, 1.34], trim);
        }
      } else if (gorge) {
        for (const [i, z] of [-0.35, 0.09, 0.69].entries()) geometry(new THREE.DodecahedronGeometry(0.22 + i * 0.018),
          [x, floor + 0.81, z], stone[i], { size: [1.19, 0.75, 1.03], yaw: i * 0.58 });
      } else {
        geometry(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 16), [x, floor + 0.74, 0.62], trim);
        for (const [i, z] of [-0.42, 0.11, 0.63].entries()) basket(x, floor + 0.79, z, ['#B77C55', palette[2], '#997256'][i]);
      }
    } else if (openWing) {
      const x = (side + wing) / 2;
      const mid = floor + 0.28;
      const hull = [[0, 0.09], [0.39, 0.33], [0.47, 0.75], [0.46, 1.18], [0.32, 1.48], [0, 1.65]];
      for (const s of [-1, 1]) for (let i = 1; i < hull.length; i++) {
        const [a, za] = hull[i - 1], [b, zb] = hull[i];
        beam([x + s * a, mid, za - 0.9], [x + s * b, mid, zb - 0.9], 0.11, 0.29, timber);
      }
      for (const z of [-0.37, 0.14, 0.49]) {
        block([x, mid - 0.09, z], [0.70, 0.096, 0.14], trim);
        block([x, mid - 0.27, z], [1.14, 0.14, 0.22], timber);
      }
      beam([x + 0.44, floor, 1.84], [x + 0.44, floor + 1.62, 1.28], 0.047, 0.047, trim);
      block([x + 0.44, floor + 1.54, 1.31], [0.19, 0.42, 0.072], timber, -0.33);
    } else if (tea) {
      for (const x of [0.19, 2.03]) {
        const z = landing - 0.67;
        block([x, floor + 0.63, z], [0.83, 0.10, 0.62], timber);
        for (const p of [-0.27, 0.27]) block([x + p, floor + 0.30, z], [0.12, 0.60, 0.38], trim);
        for (const u of [-0.21, 0.20]) {
          geometry(new THREE.CylinderGeometry(0.081, 0.063, 0.10, 9), [x + u, floor + 0.73, z - 0.03], '#94A69E');
        }
      }
      for (const x of [-side + 0.43, side - 0.35]) {
        geometry(new THREE.CylinderGeometry(0.22, 0.17, 0.38, 10), [x, floor + 0.19, landing - 0.33], '#AC7459');
        geometry(new THREE.IcosahedronGeometry(0.29), [x, floor + 0.53, landing - 0.33], '#728957');
      }
    } else {
      for (const z of [-1.04, 0.28, 1.54]) {
        const x = wing - 0.42;
        block([x, floor + 0.19, z], [0.62, 0.53, 0.91], timber);
        block([x, floor + 0.46, z], [0.55, 0.04, 0.83], '#564836');
        for (const [i, dz] of [-0.27, 0, 0.27].entries()) {
          if (gorge) geometry(new THREE.DodecahedronGeometry(0.10 + i * 0.022), [x, floor + 0.59, z + dz], palette[i], { yaw: i * 0.8 });
          else if (ruins) basket(x, floor + 0.47, z + dz, palette[i], 0.52);
          else geometry(new THREE.IcosahedronGeometry(0.115 + i * 0.022), [x, floor + 0.65 + i * 0.034, z + dz],
            ['#799458', '#63814D', '#96A65C'][i], { size: [1, marsh ? 2.25 : 1.7, 1] });
        }
      }
    }
  });

  if (lantern) section('Roof lantern tower', () => {
    const { x, z, base, sill, top, w } = tower;
    block([x, (base + sill - 0.64) / 2, z], [w, sill - base + 0.64, w], wall);
    for (const a of [-1, 1]) for (const b of [-1, 1]) post(x + a * w / 2, z + b * w / 2, base - 0.64, top, 0.115);
    for (const y of [sill, top]) block([x, y, z], [w + 0.19, 0.14, w + 0.19], trim);
    for (const s of [-1, 1]) {
      glazed([x, (sill + top) / 2, z + s * w / 2], [w, top - sill, 0.03]);
      glazed([x + s * w / 2, (sill + top) / 2, z], [0.03, top - sill, w]);
      post(x, z + s * w / 2, sill, top, 0.07);
      post(x + s * w / 2, z, sill, top, 0.07);
    }
    geometry(new THREE.CylinderGeometry(0.32, 0.38, 0.67, 8), [x, (sill + top) / 2, z], '#FFD080');
    for (const y of [sill + 0.23, top - 0.21]) block([x, y, z], [0.81, 0.092, 0.81], trim);
    geometry(new THREE.ConeGeometry(1.27, 0.85, 4, 1), [x, top + 0.36, z], palette[1], { yaw: Math.PI / 4 });
    geometry(new THREE.ConeGeometry(1.30, 0.19, 4, 1), [x, top + 0.015, z], palette[2], { yaw: Math.PI / 4 });
    block([x, top + 0.92, z], [0.073, 0.32, 0.073], gold);
  });

  await save(new URL(`../../assets/models/${id}.glb`, import.meta.url));
}
