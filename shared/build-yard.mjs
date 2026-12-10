export const MAP_SIZE = 15;
export const PLOT_SIZE = 7;
export const SIDES = ['nam', 'đông', 'bắc', 'tây'];
export const EAVES = [1, 3];
export const LESSONS = [
  { size: 3, rooms: 1 },
  { size: 5, rooms: 1 },
  { size: 7, rooms: 2 },
];

const key = (x, z) => `${x},${z}`;
const neighbors = (x, z) => [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]];

export function makeBlueprint(lesson, side = 0, entryColumn = lesson === 2 ? -1 : 0) {
  const { size, rooms } = LESSONS[lesson];
  const edge = (size - 1) / 2;
  const entry = [[entryColumn, edge], [edge, 0], [entryColumn, -edge], [-edge, 0]][side];
  const exterior = key(...entry);
  const cells = [];
  for (let z = -edge; z <= edge; z++) {
    for (let x = -edge; x <= edge; x++) {
      const perimeter = Math.abs(x) === edge || Math.abs(z) === edge;
      if (!perimeter && !(rooms === 2 && x === 0)) continue;
      const id = key(x, z);
      const corner = Math.abs(x) === edge && Math.abs(z) === edge;
      const door = id === exterior || (!perimeter && rooms === 2 && z === 0);
      const axis = perimeter ? (Math.abs(z) === edge ? 'x' : 'z') : 'z';
      cells.push({ id, x, z, perimeter, corner, door, axis });
    }
  }
  const wallCount = cells.filter(cell => !cell.door).length;
  const doorCount = cells.length - wallCount;
  return {
    size, width: size, depth: size, rooms, side, entry, exterior, cells,
    corners: cells.filter(cell => cell.corner),
    targets: rooms === 2 ? [[-1, 0], [1, 0]] : [[0, 0]],
    stock: { wall: wallCount + 1, door: doorCount, roof: EAVES.length },
    limit: cells.length * 3 + 8,
  };
}

export function createYard(plan) {
  return {
    plan, blocks: {}, foundation: false, roofFrame: false, roofSides: [], scaffold: null,
    stock: { ...plan.stock }, steps: 0, score: 0, milestones: [], outcome: null,
  };
}

export function inspectYard(state) {
  const { plan, blocks, roofSides, scaffold } = state;
  const roof = roofSides.length === EAVES.length;
  const supports = plan.corners.filter(cell => blocks[cell.id] === 'wall').length;
  const correct = cell => blocks[cell.id] === (cell.door ? 'door' : 'wall');
  const matching = plan.cells.filter(correct).length;
  const walls = plan.cells.every(cell => cell.door || correct(cell));
  const doors = plan.cells.every(cell => !cell.door || correct(cell));
  const axis = plan.cells.find(cell => cell.id === plan.exterior).axis;
  const [x, z] = plan.entry;
  const outside = axis === 'x' ? [x, z + Math.sign(z)] : [x + Math.sign(x), z];
  const inside = axis === 'x' ? [x, z - Math.sign(z)] : [x - Math.sign(x), z];
  const visited = new Set();
  if (blocks[plan.exterior] === 'door' && blocks[key(...inside)] !== 'wall') {
    // Start immediately inside the prescribed door, so an open wall cannot count as an entrance.
    const queue = [inside];
    visited.add(key(...inside));
    for (const [cx, cz] of queue) {
      for (const [nx, nz] of neighbors(cx, cz)) {
        if (Math.abs(nx) >= (plan.width - 1) / 2 || Math.abs(nz) >= (plan.depth - 1) / 2) continue;
        const id = key(nx, nz);
        if (visited.has(id) || blocks[id] === 'wall') continue;
        visited.add(id);
        queue.push([nx, nz]);
      }
    }
  }
  const access = plan.targets.every(target => visited.has(key(...target)));
  const ready = state.foundation && supports === 4 && state.roofFrame && roof && walls && doors && access && scaffold === null;
  return { supports, matching, walls, doors, access, outside, roof, ready };
}

export function yardActions(state) {
  if (state.outcome) return [];
  if (!state.foundation) return [{ type: 'foundation' }];
  const actions = [];
  for (const cell of state.plan.cells) {
    const block = state.blocks[cell.id];
    if (!block) {
      if (state.stock.wall) actions.push({ type: 'wall', cell });
      if (state.stock.door) actions.push({ type: 'door', cell });
    } else if (!(state.roofFrame && cell.corner && block === 'wall')) {
      actions.push({ type: 'remove', cell });
    }
  }
  if (state.plan.corners.every(cell => state.blocks[cell.id] === 'wall')) {
    if (state.scaffold === null) {
      for (const side of state.plan.eaves ?? EAVES) {
        if (!state.roofSides.includes(side)) actions.push({ type: 'scaffold', side });
      }
    } else {
      const side = state.scaffold;
      if (!state.roofFrame) actions.push({ type: 'roof-frame', side });
      else if (!state.roofSides.includes(side)) actions.push({ type: 'roof', side });
      actions.push({ type: 'dismantle', side });
    }
  }
  actions.push({ type: 'finish' });
  return actions;
}

export function stepYard(state, action) {
  const allowed = yardActions(state).find(candidate =>
    candidate.type === action?.type && candidate.cell?.id === action?.cell?.id && candidate.side === action?.side);
  if (!allowed) return { state, reward: 0 };
  const before = inspectYard(state);
  const next = { ...state, blocks: { ...state.blocks }, stock: { ...state.stock }, steps: state.steps + 1 };
  const { type, cell } = allowed;
  if (type === 'remove') {
    next.stock[next.blocks[cell.id]]++;
    delete next.blocks[cell.id];
  } else if (type === 'foundation') {
    next.foundation = true;
  } else if (type === 'roof-frame') {
    next.roofFrame = true;
  } else if (type === 'scaffold') {
    next.scaffold = allowed.side;
  } else if (type === 'dismantle') {
    next.scaffold = null;
  } else if (type === 'roof') {
    next.roofSides = [...state.roofSides, allowed.side];
    next.stock.roof--;
  } else if (type === 'wall' || type === 'door') {
    next.blocks[cell.id] = type;
    next.stock[type]--;
  }
  const after = inspectYard(next);
  const milestones = [
    ['supports', after.supports === 4],
    ['weatherproof', after.roof],
    ['access', after.access],
  ].filter(([name, met]) => met && !state.milestones.includes(name)).map(([name]) => name);
  next.milestones = [...state.milestones, ...milestones];
  let reward = -1 + 3 * (after.matching - before.matching) + 2 * milestones.length;
  if (type === 'remove' && before.matching === after.matching) reward += 3;
  if ((type === 'wall' || type === 'door') && before.matching === after.matching) reward -= 3;
  if (type === 'foundation' || type === 'roof-frame' || type === 'roof' || type === 'scaffold') reward += 3;
  if (type === 'dismantle') reward += state.roofSides.includes(allowed.side) ? 3 : -3;
  if (type === 'finish') {
    if (after.ready) next.outcome = 'complete';
    reward += after.ready ? 30 : -7;
  }
  if (!next.outcome && next.steps >= state.plan.limit) {
    next.outcome = 'timeout';
    reward -= 12;
  }
  next.score += reward;
  return { state: next, reward };
}

export function replayBuild(plan, { repair = false } = {}) {
  const doors = plan.cells.filter(cell => cell.door);
  const walls = plan.cells.filter(cell => !cell.corner && !cell.door);
  const entry = doors.find(cell => cell.id === plan.exterior);
  const actions = [
    { type: 'foundation' },
    ...(repair ? [{ type: 'wall', cell: entry }, { type: 'remove', cell: entry }] : []),
    ...[...plan.corners, ...walls].map(cell => ({ type: 'wall', cell })),
    ...doors.map(cell => ({ type: 'door', cell })),
    ...(plan.eaves ?? EAVES).flatMap((side, i) => [
      { type: 'scaffold', side },
      ...(i === 0 ? [{ type: 'roof-frame', side }] : []),
      { type: 'roof', side },
      { type: 'dismantle', side },
    ]),
    { type: 'finish' },
  ];
  let state = createYard(plan);
  const frames = [{ state, action: null, reward: 0 }];
  for (const action of actions) {
    const result = stepYard(state, action);
    if (result.state === state) throw Error(`Bước thi công không hợp lệ: ${action.type}`);
    state = result.state;
    frames.push({ state, action, reward: result.reward });
  }
  if (state.outcome !== 'complete') throw Error('Công trình chưa đạt điều kiện bàn giao.');
  return frames;
}
