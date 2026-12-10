import * as T from '../../client/vendor/three/three.module.js';
import { parts as balconyParts } from '../house-model/balcony.mjs';
import { C, arch, builder, coloredMesh, cylinder, cone, extrude, group, rockGeo, variant } from './geometry.mjs';
import { chimney, coursed, crate, deck, door, facing, flowers, frame, gabled, lantern, leanTo, rail, shell, stairs, window } from './architecture.mjs';

export const transferY = 3.22;
const halfHall = 3.30, halfRaised = 2.06;
export const passageLength = 3.18;

function facades(root, w, d, draw) {
  for (const [name, x, z, yaw, width] of [
    ['Front', 0, d / 2, 0, w], ['Rear', 0, -d / 2, Math.PI, w],
    ['Right side', w / 2, 0, Math.PI / 2, d], ['Left side', -w / 2, 0, -Math.PI / 2, d],
  ]) facing(root, name, x, z, yaw, side => draw(side, name, width));
}

function house(id, author) {
  const root = group(id);
  const b = builder(root);
  author(root, b);
  return b.flush();
}

function redHouse() {
  return house('01-red-roof-porch-house', (root, b) => {
    const w = 4.95, d = 4.45, base = 0.49, floor = 2.77, eave = 5.02;
    shell(root, b, w, d, base, floor, eave, 0.07);
    facades(root, w, d, (s, face, width) => {
      frame(s, width, base, floor, [-width * 0.24, width * 0.24]);
      frame(s, width + 0.14, floor, eave, [0], 0.07);
      for (const x of [-width * 0.33, width * 0.33]) {
        window(s, x, 3.84, 0.095, 0.79, 0.90);
        if (face !== 'Right side') {
          window(s, x, 1.65, 0.02, 0.76, 0.79);
          if (face === 'Front') flowers(s, x, 1.08, 0.066, 0.93);
        }
      }
      if (face === 'Front') {
        door(s, 0, base, 0.022);
        stairs(s, 0, 0.09, base, 1.45, 3, 0.28);
        for (const x of [-0.73, 0.73]) lantern(s, x, 1.92, 0.08);
      }
      if (face === 'Right side') door(s, 0, base, 0.035, 0.92, 2.10);
    });
    gabled(root, w, d, eave, 2.42, true);
    chimney(b, -1.49, 5.76, -1.35, 1.53);

    facing(root, 'Covered side porch', w / 2, 0, Math.PI / 2, p => {
      deck(p, 0.25, base, 0.91, 3.12, 1.78);
      const supports = p.part('Porch posts and braces');
      supports.box(C.oak, 0.25, 0.35, 1.72, 3.28, 0.25, 0.18);
      for (const x of [-1.28, 1.78]) {
        supports.box(C.stone[1], x, 0.11, 1.73, 0.32, 0.22, 0.32);
        supports.box(C.oak, x, 1.35, 1.73, 0.19, 2.40, 0.19);
        supports.beam(C.wood, [x, 1.87, 1.73], [x * 0.76, 2.48, 1.73], 0.12);
        supports.beam(C.wood, [x, 1.87, 1.73], [x, 2.53, 0.96], 0.12);
      }
      leanTo(p, 0.25, 2.81, 0.94, 3.63, 2.10, 0.24);
      stairs(p, 0.3, 1.82, base, 1.18, 3, 0.23);
    });
  });
}

function cottage() {
  return house('02-round-window-cottage', (root, b) => {
    const w = 4.3, d = 3.62, base = 0.36, eave = 2.91;
    shell(root, b, w, d, base, eave, eave);
    facades(root, w, d, (s, face, width) => {
      frame(s, width, base, eave, face === 'Front' ? [-0.03] : [0.11]);
      if (face === 'Front') {
        door(s, -0.79, base, 0.03, 0.98);
        window(s, 0.91, 1.62, 0.034, 0.95, 0.95, 'round');
        stairs(s, -0.79, 0.08, base, 1.24, 2, 0.28);
      } else if (face === 'Rear') {
        window(s, -0.91, 1.63, 0.03);
        window(s, 0.94, 1.63, 0.03, 0.58, 0.73);
      } else window(s, -0.65, 1.61, 0.03, 0.83, 0.86);
    });
    gabled(root, w, d, eave, 2.23, true);
    chimney(b, 1.12, 3.65, -0.88, 1.17);
  });
}

function balcony() {
  const root = group('03-two-story-balcony-house');
  for (const [name, data] of balconyParts) {
    const { position, normal, color, index } = data;
    root.add(coloredMesh(name, position, normal, color, index, name === 'Amber glass'));
  }
  return root;
}

function courtyard() {
  return house('04-courtyard-house', (root, b) => {
    const base = 0.30, eave = 2.98;
    const back = group('Recessed central residence', 0, 0, -1.93);
    root.add(back);
    const rear = builder(back);
    shell(back, rear, 7.62, 2.48, base, eave, eave);
    rear.flush();
    facades(back, 7.62, 2.48, (s, face, width) => {
      frame(s, width, base, eave, [0].filter(() => face !== 'Front'));
      if (face === 'Front') {
        door(s, 0, base, 0.045, 1.08);
        stairs(s, 0, 0.09, base, 1.45, 2, 0.31);
        for (const x of [-1.44, 1.44]) window(s, x, 1.64, 0.031, 0.67, 0.9);
      } else if (face === 'Rear') for (const x of [-2.4, -1.18, 1.18, 2.4]) window(s, x, 1.63, 0.034, 0.65, 0.86, 'square', false);
    });
    gabled(back, 7.62, 2.48, eave, 1.47);
    for (const x of [-2.47, 2.47]) {
      const wing = group(x < 0 ? 'West wing' : 'East wing', x, 0, 0.82);
      root.add(wing);
      const wb = builder(wing);
      shell(wing, wb, 2.69, 4.03, base, 2.80, 2.80);
      wb.flush();
      facades(wing, 2.69, 4.03, (s, face, width) => {
        if (face === 'Rear') return;
        frame(s, width, base, 2.80, face === 'Front' ? [] : [0]);
        window(s, face === 'Front' ? 0 : -0.90, 1.62, 0.037, 1.15, 0.91, 'square', face !== 'Front');
        if (face === 'Front') flowers(s, 0, 0.98, 0.08, 1.12);
      });
      gabled(wing, 2.69, 4.03, 2.80, 1.50, true);
    }
    for (const x of [-1.10, 1.10]) rail(b, x, 0, 2.79, 0.58, 0, false);
    chimney(b, -2.87, 3.19, -2.18, 1.18);
  });
}

function raised() {
  return house('05-raised-stair-house', (root, b) => {
    const w = halfRaised * 2, d = 4.72, base = 0.99, eave = 5.56;
    shell(root, b, w, d, base, transferY, eave, 0.055);
    facades(root, w, d, (s, face, width) => {
      frame(s, width, base, transferY, []);
      frame(s, width + 0.12, transferY, eave, [0], 0.06);
      if (face === 'Front') {
        door(s, 0, base, 0.039, 1.35, 2.12, true);
        stairs(s, 0, 0.10, base, 1.74, 6, 0.305, true);
        for (const x of [-1.02, 1.02]) window(s, x, 4.38, 0.1, 0.76, 0.91, 'arch', false);
        for (const x of [-0.96, 0.96]) s.part('Stair cheek walls').box(C.stone[3], x, 0.46, 0.95, 0.19, 0.92, 1.72, -0.30);
      } else {
        for (const x of [-width * 0.31, width * 0.31]) {
          window(s, x, 2.09, 0.03, 0.73, 0.82, 'square', false);
          if (face !== 'Left side') window(s, x, 4.30, 0.11, 0.73, 0.84);
        }
        if (face === 'Left side') {
          door(s, 0, transferY, 0.07, 1.22, 2.09, true);
          s.part('Upper threshold').box(C.wood, 0, transferY - 0.049, 0.24, 1.47, 0.098, 0.54);
        }
      }
    });
    gabled(root, w, d, eave, 2.60, true);
    for (const sign of [-1, 1]) {
      const x = sign * 2.66, z = sign < 0 ? -2.35 : -1.08;
      const annex = group('Low side extension', x, 0, z);
      root.add(annex);
      const ab = builder(annex);
      shell(annex, ab, 1.58, 2.25, 0.44, 2.66, 2.66);
      window(ab, 0.06, 1.47, 1.14, 0.67, 0.78);
      ab.flush();
      gabled(annex, 1.58, 2.25, 2.66, 0.88, true);
    }
    chimney(b, 1.21, 6.28, -1.49, 1.45);
  });
}

function watermill() {
  return house('06-watermill', (root, b) => {
    const w = 4.28, d = 4.72, base = 0.43, floor = 2.69, eave = 5.18;
    shell(root, b, w, d, base, floor, eave);
    facades(root, w, d, (s, face, width) => {
      frame(s, width, base, floor, []);
      frame(s, width, floor, eave, [0]);
      for (const x of [-width * 0.25, width * 0.25]) window(s, x, 3.99, 0.031, 0.70, 0.90, 'arch', false);
      if (face === 'Front') door(s, 0, base, 0.027, 1.22);
      if (face === 'Rear' || face === 'Left side') window(s, 0, 1.57, 0.03, 0.68, 0.8);
    });
    deck(b, 0, base, 3.00, 3.9, 1.33);
    for (const x of [-1.87, 1.87]) rail(b, x, base, 3.00, 1.28, Math.PI / 2, false);
    for (const x of [-1.32, 1.32]) rail(b, x, base, 3.63, 1.08, 0, false);
    stairs(b, 0, 3.64, base, 1.35, 3, 0.23);
    gabled(root, w, d, eave, 2.25, true);
    chimney(b, -1.2, 5.95, -1.51, 1.19);

    const center = [2.70, 1.60, -1.77], structure = b.part('Waterwheel axle supports');
    for (const z of [-2.77, -0.77]) {
      structure.box(C.stone[1], 3.30, 0.16, z, 0.53, 0.32, 0.51);
      structure.beam(C.oak, [3.30, 0.29, z], [3.34, 1.57, -1.77], 0.20);
    }
    const wheel = group('Waterwheel - axle pivot', ...center);
    wheel.userData = { rotationAxis: [1, 0, 0] };
    root.add(wheel);
    const wb = builder(wheel);
    const spokes = wb.part('Hub axle spokes and paddles');
    spokes.shape(cylinder, C.oak, 0, 0, 0, 0.118, 1.77, 0.118, 0, 0, Math.PI / 2);
    spokes.shape(cylinder, C.iron, 0, 0, 0, 0.24, 0.97, 0.24, 0, 0, Math.PI / 2);
    for (const x of [-0.38, 0.38]) {
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI * 2 / 16, next = a + Math.PI * 2 / 16;
        spokes.beam(i % 2 ? C.oak : C.wood, [x, 1.42 * Math.cos(a), 1.42 * Math.sin(a)],
          [x, 1.42 * Math.cos(next), 1.42 * Math.sin(next)], 0.137);
        if (i % 2 === 0) spokes.beam(C.wood, [x, 0, 0], [x, 1.39 * Math.cos(a), 1.39 * Math.sin(a)], 0.102);
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI * 2 / 16;
      spokes.box(variant([C.wood, C.edge, C.oak], i), 0, 1.405 * Math.cos(a), 1.405 * Math.sin(a), 0.93, 0.12, 0.34, a);
    }
    wb.flush();
  });
}

function guild() {
  return house('07-jettied-guildhall', (root, b) => {
    const w = halfHall * 2, d = 5.12, base = 0.62, eave = 5.85, jetty = 0.32;
    const structure = b.part('Stone core and upper story');
    structure.box(C.stone[3], 0, transferY / 2, 0, w, transferY, d);
    structure.box(C.pale, 0, (transferY + eave) / 2, 0, w + jetty * 2, eave - transferY, d + jetty * 2);
    facades(root, w, d, (s, face, width) => {
      coursed(s, width, transferY - 0.09, 0.023);
      frame(s, width + jetty * 2, transferY, eave, [-width / 4, 0, width / 4], jetty + 0.01);
      const trim = s.part('Jettied beam ends and curved brackets');
      for (let x = -width / 2 + 0.35; x < width / 2; x += 0.7) {
        trim.box(C.oak, x, transferY + 0.025, 0.25, 0.13, 0.21, 0.72);
        for (let i = 0; i < 6; i++) {
          const a = i / 6, next = (i + 1) / 6;
          const point = t => [x, transferY - 0.61 * (1 - t), 0.09 + 0.43 * t ** 1.90];
          trim.beam(C.wood, point(a), point(next), 0.138, 0.135);
        }
      }
      for (const sign of [-1, 1]) {
        window(s, sign * width * 0.29, 1.68, 0.08, 0.97, 1.42, 'arch', false);
        if (face !== 'Front') window(s, sign * width * 0.28, 4.49, jetty + 0.027, 0.84, 1.16, 'arch', false);
      }
      if (face === 'Front') {
        door(s, 0, base, 0.08, 1.79, 2.16, true);
        stairs(s, 0, 0.12, base, 2.65, 4, 0.32);
        deck(s, 0, transferY + 0.03, 0.70, 5.11, 1.43);
        rail(s, 0, transferY + 0.03, 1.34, 5.12);
        for (const x of [-2.53, 2.53]) {
          rail(s, x, transferY + 0.03, 0.70, 1.25, Math.PI / 2);
          trim.box(C.oak, x, (transferY + eave) / 2, 1.28, 0.19, eave - transferY, 0.19);
          trim.beam(C.wood, [x, eave - 0.72, 1.28], [x * 0.82, eave - 0.04, 1.28], 0.14);
          lantern(s, Math.sign(x) * 1.25, 2.17, 0.19);
        }
        for (const x of [-1.43, 0, 1.43]) window(s, x, 4.51, jetty + 0.055, 0.89, 1.27, 'arch', false);
      }
      if (face === 'Right side') {
        door(s, 0, transferY, jetty + 0.03, 1.22, 2.09, true);
        trim.box(C.wood, 0, transferY - 0.049, jetty + 0.22, 1.49, 0.098, 0.57);
      }
      const ivy = s.part('Plinth ivy');
      for (const x of [-width * 0.44, width * 0.45]) {
        for (let i = 0; i < 12; i++) {
          const y = 0.14 + i * 0.095;
          ivy.shape(rockGeo, variant([0x4b633c,0x637745,0x506a49], i),
            x + Math.sin(i * 12.61) * (0.30 - i * 0.018), y, 0.105,
            0.13 + (i % 3) * 0.026, 0.105, 0.068);
        }
      }
    });
    gabled(root, w + jetty * 2, d + jetty * 2, eave, 2.76, true, 0, 0.32);
    chimney(b, -1.94, 6.55, -1.58, 1.35);
  });
}

function passage() {
  return house('08-covered-timber-passage', (root, b) => {
    const length = passageLength, d = 1.60;
    deck(b, 0, 0, 0, length, d);
    const wood = b.part('Passage framing and end brackets');
    for (const s of [-1, 1]) {
      wood.box(C.oak, 0, -0.13, s * 0.71, length, 0.20, 0.19);
      wood.box(C.wood, 0, 0.50, s * 0.77, length, 1, 0.12);
      for (const x of [-length / 2 + 0.06, 0, length / 2 - 0.06]) {
        wood.box(C.oak, x, 1.12, s * 0.78, 0.145, 2.24, 0.14);
      }
      for (const end of [-1, 1]) wood.beam(C.wood, [end * (length / 2 - 0.025), -0.69, s * 0.62],
        [end * (length / 2 - 0.59), -0.09, s * 0.62], 0.159);
      facing(root, 'Passage screen', 0, s * 0.76, s > 0 ? 0 : Math.PI, face => {
        const screen = face.part('Pierced timber screens');
        const posts = [-0.92, 0, 0.92];
        const holes = posts.map(x => arch(0.244, 0.49).map(([u,v]) => [x+u,v+1.02]));
        screen.shape(extrude([[-length/2,1],[length/2,1],[length/2,2.175],[-length/2,2.175]],0.12,holes),
          C.wood,0,0,-0.071,1,1,1);
        for (const x of posts) {
          screen.shape(extrude(arch(0.30,0.49),0.075,[arch(0.243,0.49,0.034)]),C.oak,x,1.02,0.037,1,1,1);
          screen.box(C.edge,x,0.99,0.060,0.63,0.073,0.17);
        }
      });
    }
    gabled(root, length, d, 2.23, 0.74);
  });
}

function watchtower() {
  return house('09-stone-watchtower', (root, b) => {
    const w = 3.13, shaft = 8.24, cap = 10.30;
    b.part('Tower masonry core').box(C.stone[3], 0, shaft / 2, 0, w, shaft, w);
    b.part('Upper lookout').box(C.plaster, 0, (shaft + cap) / 2, 0, w + 0.52, cap - shaft, w + 0.52);
    facades(root, w, w, (s, face, width) => {
      coursed(s, width + 0.026, shaft, 0.033);
      const timber = s.part('Tower timber bands');
      for (const y of [0.32, 3.02, 5.69, shaft - 0.18, shaft + 0.11, cap - 0.16]) {
        timber.box(C.oak, 0, y, y < shaft ? 0.054 : 0.29,
          width + (y < shaft ? 0.22 : 0.65), 0.18, y < shaft ? 0.19 : 0.21);
      }
      for (const x of [-1.51, 1.51]) timber.beam(C.wood, [x, shaft - 0.56, 0.075], [x, shaft + 0.24, 0.34], 0.16);
      for (const y of [3.95, 6.65]) window(s, 0, y, 0.09, 0.21, 1.05, 'arch', false);
      for (const x of [-0.9, 0.9]) window(s, x, 9.19, 0.28, 0.64, 1.07, 'arch', false);
      if (face === 'Front') {
        door(s, 0, 0.33, 0.10, 1.04, 2.12, true);
        stairs(s, 0, 0.15, 0.33, 1.51, 2);
      }
    });
    const r = 2.15, rise = 3.30;
    for (let side = 0; side < 4; side++) facing(root, 'Tiled pyramidal crown', 0, 0, side * Math.PI / 2, roof => {
      const tiles = roof.part('Roof tiles');
      const rows = 17, angle = Math.atan2(rise, r), slope = Math.hypot(rise, r);
      for (let row = 0; row < rows; row++) {
        const t = (row + 0.5) / rows;
        const half = r * (1 - t), cols = Math.max(1, Math.ceil(half * 2 / 0.29));
        for (let i = 0; i < cols; i++) tiles.box(C.roof, ((i + 0.5) / cols * 2 - 1) * half,
          cap + rise * t, half, 2 * half / cols - 0.010, 0.105, slope / rows + 0.015, angle);
      }
      const hips = roof.part('Roof hips');
      hips.beam(C.roof, [-r, cap, r], [0, cap + rise, 0], 0.155);
    });
    b.part('Tower finial').shape(cone, C.roof, 0, cap + rise + 0.13, 0, 0.15, 0.32, 0.15);
  });
}

function lookout() {
  return house('10-open-timber-lookout', (root, b) => {
    const frame = b.part('Uprights and cross-bracing'), span = 1.22;
    for (const x of [-span, span]) for (const z of [-span, span]) {
      frame.box(C.stone[1], x, 0.12, z, 0.39, 0.24, 0.39);
      frame.box(C.oak, x, 2.75, z, 0.19, 5.20, 0.19);
    }
    for (const y of [2.62, 5.27]) {
      deck(b, 0.67, y, 0, 1.39, 2.73);
      deck(b, -0.70, y, -0.56, 1.35, 1.61);
      for (const z of [-span, span]) frame.box(C.wood, 0, y - 0.12, z, 2.72, 0.20, 0.18);
      for (const x of [-span, span]) frame.box(C.wood, x, y - 0.12, 0, 0.18, 0.20, 2.72);
      for (const x of [-1.28, 1.28]) rail(b, x, y, 0, 2.62, Math.PI / 2, false);
      rail(b, 0, y, -1.28, 2.58, 0, false);
      rail(b, 0.56, y, 1.28, 1.42, 0, false);
    }
    for (const x of [-span, span]) for (const y of [0.25, 2.69]) {
      frame.beam(C.wood, [x, y, -span], [x, y + 2.27, span], 0.13);
      frame.beam(C.oak, [x - Math.sign(x) * 0.09, y, span], [x - Math.sign(x) * 0.09, y + 2.27, -span], 0.12);
    }
    for (const y of [0.25, 2.70]) frame.beam(C.wood, [-span, y, -span], [span, y + 2.34, -span], 0.145);
    const ladder = b.part('Access ladders');
    for (const [low, z0, z1] of [[0,2.02,0.60], [2.61,0.65,1.33]]) {
      for (const x of [-0.97,-0.38]) ladder.beam(C.oak, [x, low + 0.04, z0], [x, low + 2.59, z1], 0.09);
      for (let i = 1; i <= 9; i++) {
        const t = i / 10;
        ladder.box(C.edge, -0.68, low + t * 2.63, z0 + (z1 - z0) * t, 0.66, 0.068, 0.118);
      }
    }
  });
}

function workshop() {
  return house('11-forest-workshop', (root, b) => {
    const w = 4.35, d = 4.01, eave = 3.08, base = 0.19;
    const walls = b.part('Workshop walls');
    walls.box(C.stone[1], 0, base / 2, -0.12, w, base, d);
    walls.box(C.plaster, 0, (eave + base) / 2, -1.92, w, eave - base, 0.20);
    for (const x of [-2.05, 2.05]) walls.box(C.plaster, x, (eave + base) / 2, -0.05, 0.23, eave - base, d);
    for (const x of [-2.08, 2.08]) {
      for (const z of [-1.91, 1.89]) walls.box(C.oak, x, 1.53, z, 0.223, 3.06, 0.223);
      walls.beam(C.wood, [x, eave - 0.74, 1.90], [x * 0.69, eave - 0.09, 1.90], 0.148);
    }
    walls.box(C.oak, 0, eave - 0.1, 1.89, w + 0.09, 0.23, 0.24);
    deck(b, 0, base + 0.06, -0.04, 4.10, 3.98);
    const ramp = b.part('Handcart ramp');
    ramp.shape(extrude([[0,0],[0.81,0],[0.81,base+0.06]],2.75).rotateY(Math.PI/2),
      C.wood,-1.375,0,2.77,1,1,1);
    for (let i=0;i<13;i++) ramp.box(i%2 ? C.wood : C.edge,(i-6)*0.208,0.128,2.372,0.196,0.043,0.826,0.299);
    const furnishings = b.part('Workbench and hand tools');
    furnishings.box(C.edge, 0.52, 1.04, -1.38, 2.07, 0.14, 0.62);
    for (const x of [-0.40, 1.42]) for (const z of [-1.62, -1.13]) furnishings.box(C.oak, x, 0.60, z, 0.114, 0.78, 0.114);
    furnishings.box(C.wood, 0.52, 0.55, -1.39, 1.97, 0.075, 0.53);
    furnishings.box(C.iron, 0.72, 1.16, -1.48, 0.34, 0.18, 0.19);
    furnishings.box(C.wood, -0.33, 1.13, -1.36, 0.37, 0.055, 0.06, 0, 0.29);
    crate(b, -1.54, base, 0.32, 0.62);
    crate(b, -1.43, base, -0.43, 0.48);
    facing(root, 'Rear workshop elevation', 0, -d/2, Math.PI, face => {
      frame(face,w,base,eave,[-1.1,1.1]);
      window(face,0,1.67,0.035,0.83,0.67,'square',false);
    });
    facing(root, 'Forest-side workroom', -w/2, 0, -Math.PI/2, face => {
      frame(face,d,base,eave,[0]);
      window(face,-0.93,1.76,0.035,0.67,0.82);
    });
    gabled(root, w, d, eave, 1.80, true);

    facing(root, 'Covered firewood store', 2.17, 0, Math.PI / 2, s => {
      const wood = s.part('Lean-to posts and log pile');
      deck(s, 0.25, 0.19, 0.76, 2.74, 1.54);
      for (const x of [-1.06, 1.55]) {
        wood.box(C.oak, x, 1.08, 1.45, 0.17, 2.13, 0.17);
        wood.beam(C.wood, [x,1.47,1.45], [x,2.08,0.78],0.119);
      }
      leanTo(s, 0.25, 2.33, 0.77, 3.14, 1.84, 0.27);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 7 - row; i++) {
        const x = (i - 3 + row / 2) * 0.275 + 0.23, y = 0.31 + row * 0.22;
        wood.shape(cylinder, C.oak, x, y, 0.64, 0.132, 0.79, 0.132, Math.PI / 2);
        wood.shape(cylinder, variant([0xbc8e5f, 0xaf7c53, 0xbc9465], i + row), x, y, 1.040, 0.122, 0.027, 0.122, Math.PI / 2);
      }
    });
  });
}

export function createBuildings() {
  return [redHouse(), cottage(), balcony(), courtyard(), raised(), watermill(), guild(), passage(), watchtower(), lookout(), workshop()];
}
