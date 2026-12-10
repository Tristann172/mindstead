import { readFile, writeFile } from 'node:fs/promises';
import { Color } from '../../client/vendor/three/three.module.js';
import { TERRACOTTA_PALETTE } from './terracotta.mjs';
import { YARD_HOUSES } from '../../shared/yard-house-variants.mjs';

const palette = TERRACOTTA_PALETTE.map(hex => new Color(hex).toArray());
const terracotta = (r, g, b) => r > 0.33 && g < 0.12 && b < 0.075;
const paletteMatch = (r, g, b) => palette.some(color =>
  Math.abs(color[0] - r) < 1e-6 && Math.abs(color[1] - g) < 1e-6 && Math.abs(color[2] - b) < 1e-6);

for (const { id } of Object.values(YARD_HOUSES)) {
  const path = new URL(`../../assets/models/${id}.glb`, import.meta.url);
  const bytes = await readFile(path);
  const length = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  const array = (i, width) => {
    const info = doc.accessors[i];
    const view = doc.bufferViews[info.bufferView];
    const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[info.componentType];
    return new Type(bytes.buffer, bytes.byteOffset + 28 + length + (view.byteOffset ?? 0) + (info.byteOffset ?? 0), info.count * width);
  };
  let changed = 0;
  for (const node of doc.nodes.filter(node => ['Roof tiles', 'Roof'].includes(node.name))) {
    for (const primitive of doc.meshes[node.mesh].primitives) {
      const positions = array(primitive.attributes.POSITION, 3);
      const colors = array(primitive.attributes.COLOR_0, 3);
      const indices = array(primitive.indices, 1);
      const count = positions.length / 3;
      const roots = Int32Array.from({ length: count }, (_, i) => i);
      const allowed = new Uint8Array(count);
      const known = new Map();
      function root(i) {
        while (roots[i] !== i) {
          roots[i] = roots[roots[i]];
          i = roots[i];
        }
        return i;
      }
      function join(a, b) { roots[root(a)] = root(b); }
      for (let i = 0; i < count; i++) {
        const color = colors.subarray(i * 3, i * 3 + 3);
        if (!terracotta(...color) || paletteMatch(...color)) continue;
        allowed[i] = 1;
        const key = positions.subarray(i * 3, i * 3 + 3).map(v => Math.round(v * 1e5)).join(':');
        if (known.has(key)) join(i, known.get(key));
        else known.set(key, i);
      }
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i], b = indices[i + 1], c = indices[i + 2];
        if (allowed[a] && allowed[b] && allowed[c]) {
          join(a, b);
          join(a, c);
        }
      }
      const pieces = new Map();
      for (let i = 0; i < count; i++) {
        if (!allowed[i]) continue;
        const key = root(i);
        if (!pieces.has(key)) pieces.set(key, []);
        pieces.get(key).push(i);
      }
      let previousColor;
      let previousEnd = -2;
      for (const vertices of pieces.values()) {
        let color;
        if (vertices.length === 24 && vertices[0] === previousEnd + 1 && previousColor) {
          color = previousColor;
        } else {
          const center = [0, 0, 0];
          for (const i of vertices) for (let axis = 0; axis < 3; axis++) center[axis] += positions[i * 3 + axis] / vertices.length;
          const [x, y, z] = center.map(value => Math.round(value * 10));
          color = palette[((x * 17 + y * 31 + z * 13 + x * z * 2) % palette.length + palette.length) % palette.length];
        }
        for (const vertex of vertices) colors.set(color, vertex * 3);
        previousColor = color;
        previousEnd = vertices.at(-1);
        changed++;
      }
    }
  }
  if (changed) await writeFile(path, bytes);
  console.log(`${id}: ${changed} cụm ngói được phối màu.`);
}
