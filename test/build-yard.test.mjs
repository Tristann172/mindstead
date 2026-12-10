import test from 'node:test';
import assert from 'node:assert/strict';
import { createYard, inspectYard, makeBlueprint, replayBuild, stepYard, yardActions } from '../shared/build-yard.mjs';

test('masonry needs a foundation, and roofing needs four supports plus a scaffold at the active eave', () => {
  const plan = makeBlueprint(0);
  let state = createYard(plan);
  assert.equal(stepYard(state, { type: 'wall', cell: plan.corners[0] }).state, state);
  state = stepYard(state, { type: 'foundation' }).state;
  assert.equal(stepYard(state, { type: 'scaffold', side: 1 }).state, state);
  for (const cell of plan.corners) state = stepYard(state, { type: 'wall', cell }).state;
  assert.equal(stepYard(state, { type: 'roof-frame', side: 1 }).state, state);
  state = stepYard(state, { type: 'scaffold', side: 1 }).state;
  state = stepYard(state, { type: 'roof-frame', side: 1 }).state;
  assert.equal(stepYard(state, { type: 'roof', side: 3 }).state, state);
  assert.equal(stepYard(state, { type: 'scaffold', side: 3 }).state, state);
  state = stepYard(state, { type: 'roof', side: 1 }).state;
  assert.deepEqual(state.roofSides, [1]);
  assert.equal(inspectYard(state).roof, false);
  state = stepYard(state, { type: 'dismantle', side: 1 }).state;
  assert.equal(stepYard(state, { type: 'roof', side: 3 }).state, state);
  state = stepYard(state, { type: 'scaffold', side: 3 }).state;
  state = stepYard(state, { type: 'roof', side: 3 }).state;
  assert.equal(inspectYard(state).roof, true);
  assert.equal(state.stock.roof, 0);
  assert.equal(yardActions(state).some(action => action.type === 'remove' && action.cell.corner), false);
  assert.equal(stepYard(state, { type: 'finish' }).state.outcome, null);
});

test('repair restores material and cannot farm reward by repeatedly blocking an entrance', () => {
  const plan = makeBlueprint(0);
  const cell = plan.cells.find(candidate => candidate.id === plan.exterior);
  const state = stepYard(createYard(plan), { type: 'foundation' }).state;
  const placed = stepYard(state, { type: 'wall', cell });
  const removed = stepYard(placed.state, { type: 'remove', cell });
  assert.deepEqual(removed.state.stock, state.stock);
  assert.deepEqual(removed.state.blocks, state.blocks);
  assert.ok(placed.reward + removed.reward < 0);
});

test('fixed construction sequence completes each layout and supports the repair demonstration', () => {
  for (let lesson = 0; lesson < 3; lesson++) {
    for (let side = 0; side < 4; side++) {
      for (const repair of [false, true]) {
        const plan = makeBlueprint(lesson, side);
        const frames = replayBuild(plan, { repair });
        const final = frames.at(-1).state;
        assert.equal(final.outcome, 'complete', `lesson ${lesson}, side ${side}, repair ${repair}`);
        assert.ok(inspectYard(final).ready);
        assert.ok(final.steps < plan.limit);
        assert.equal(final.scaffold, null);
        assert.ok(frames.findIndex(({ action }) => action?.type === 'dismantle') < final.steps);
        if (repair) {
          assert.equal(frames[2].state.blocks[plan.exterior], 'wall');
          assert.ok(frames.some(({ action }) => action?.type === 'remove' && action.cell.id === plan.exterior));
        }
      }
    }
  }
});

test('a house with two roof slopes still needs the active scaffold removed before handover', () => {
  const plan = makeBlueprint(0);
  const frames = replayBuild(plan);
  const final = frames.at(-1).state;
  assert.equal(inspectYard(final).ready, true);
  const active = { ...final, scaffold: 3, outcome: null };
  assert.equal(inspectYard(active).ready, false);
  assert.equal(stepYard(active, { type: 'finish' }).state.outcome, null);
});

test('two-room house needs an open passage before it passes the route check', () => {
  const plan = makeBlueprint(2, 2);
  const final = replayBuild(plan).at(-1).state;
  assert.equal(inspectYard(final).access, true);
  assert.equal(inspectYard({ ...final, blocks: { ...final.blocks, '0,0': 'wall' } }).access, false);
});
