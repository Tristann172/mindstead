import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Color } from '../client/vendor/three/three.module.js';
import { TERRACOTTA_PALETTE } from '../tools/house-model/terracotta.mjs';
import { YARD_HOUSES, replayVariantHouse, variantBlueprint } from '../shared/yard-house-variants.mjs';

for (const spec of Object.values(YARD_HOUSES)) {
  const bytes = readFileSync(new URL(`../assets/models/${spec.id}.glb`, import.meta.url));
  const length = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  if (spec.lastSection) test(`${spec.id} installs its tower as the last assembly after the roof`, () => {
    const [, [tower]] = spec.lastSection;
    const frames = replayVariantHouse(spec, variantBlueprint(spec));
    const roof = frames.findIndex(frame => frame.milestone && frame.phase === 4);
    const lastAssembly = frames.findLastIndex(frame => frame.section);
    assert.ok(lastAssembly > roof);
    assert.ok(frames.slice(0, lastAssembly).every(frame => !frame.revealed.includes(tower)));
    assert.deepEqual(frames[lastAssembly].section.nodes, [tower]);
    assert.equal(frames[lastAssembly].state.scaffold, 1);
    assert.match(doc.nodes[tower].name, /tower/i);
  });
  if (spec.design?.key === 'lake-boat-workshop') test('the boat workshop has no free-standing posts on its front steps', () => {
    const annex = doc.meshes[doc.nodes[7].mesh];
    for (const primitive of annex.primitives) {
      assert.ok(doc.accessors[primitive.attributes.POSITION].max[2] <= spec.design.front);
    }
  });
  test(`${spec.id} builds all source parts through five distinct handovers`, () => {
    const stages = replayVariantHouse(spec, variantBlueprint(spec)).filter(frame => frame.milestone);
    assert.deepEqual(stages.map(frame => frame.phase), [1, 2, 3, 4, 5]);
    assert.equal(stages[2].state.roofFrame, false);
    assert.equal(stages[3].state.scaffold, null);
    assert.equal(stages[3].state.roofSides.length, 2);
    assert.equal(stages.at(-1).state.outcome, 'complete');
    const meshNodes = doc.nodes.flatMap(({ mesh }, i) => mesh === undefined ? [] : [i]);
    assert.deepEqual(new Set(stages.at(-1).revealed), new Set([...meshNodes, ...Object.keys(spec.slices ?? {})]));
    for (let i = 1; i < stages.length; i++) assert.ok(stages[i - 1].revealed.every(part => stages[i].revealed.includes(part)));
  });
  test(`${spec.id} uses its roof palette`, () => {
    const rgb = (values, i) => [0, 1, 2].map(axis => values[i + axis].toFixed(5)).join(',');
    const palette = spec.design?.palette ?? (spec.biome === 'lake_camp'
      ? ['#435D6B', '#526E7B', '#637E8A', '#8197A1'] : TERRACOTTA_PALETTE);
    const expected = new Set(palette.map(hex => rgb(new Color(hex).toArray(), 0)));
    const seen = new Set();
    for (const node of doc.nodes.filter(n => /^(roof|roof tiles|main roof tiles)$|blue slate tiles$/i.test(n.name))) {
      for (const primitive of doc.meshes[node.mesh].primitives) {
        const attr = doc.accessors[primitive.attributes.COLOR_0];
        const view = doc.bufferViews[attr.bufferView];
        const values = new Float32Array(bytes.buffer, bytes.byteOffset + 28 + length + (view.byteOffset ?? 0) + (attr.byteOffset ?? 0), attr.count * 3);
        for (let i = 0; i < values.length; i += 3) {
          const key = rgb(values, i);
          if (expected.has(key)) seen.add(key);
        }
      }
    }
    assert.deepEqual(seen, expected);
  });
}
