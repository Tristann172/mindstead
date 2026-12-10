import { makeBlueprint, replayBuild } from './build-yard.mjs';

export const PORCH_ASSET = '/assets/models/01-red-roof-porch-house.glb';
export const PORCH_ROOT = '01-red-roof-porch-house';
export const MAIN_ROOF_TILES = 34;
export const ROOF_NODES = [32, 33, MAIN_ROOF_TILES, 38, 39, 42];
export const ROOF_HALVES = ['west-roof', 'east-roof'];
export const PORCH_DOORS = { front: 14, porch: 26 };
export const STORY_NODES = [10, 19, 23, 28, 41, 11, 12, 20, 21, 29, 30];
export const STORY_HEIGHT = 3.36;
export const storyPart = (floor, id) => `story-${floor}:${id}`;
export const PORCH_PHASES = [
  { name: 'Móng đá', utility: 'Kho vật liệu', action: 'Cất gỗ', description: 'Kê gỗ trên pallet để tập kết vật liệu cho các bước sau.' },
  { name: 'Tầng 1', utility: 'Bàn gia công', action: 'Xẻ gỗ thành ván', description: 'Dùng 2 gỗ đã cất để gia công 1 ván.' },
  { name: 'Tầng 2', utility: 'Điểm giao nhận', action: 'Nhận kiện gỗ', description: 'Nhận một kiện 4 gỗ ở bãi giao nhận và đưa vào kho.' },
  { name: 'Nhà có mái', utility: 'Chỗ trú mưa', action: 'Vào trú mưa', description: 'Mái chính, mái hiên và cửa kính che chỗ trú.' },
  { name: 'Hoàn thiện', utility: 'Giường nghỉ', action: 'Nghỉ lấy sức', description: 'Dùng giường để hồi 24 điểm thể lực, tối đa 100.' },
];

export function porchBlueprint() {
  return { ...makeBlueprint(1), eaves: [3, 1], model: PORCH_ROOT };
}

export function replayPorchHouse(plan) {
  const construction = replayBuild(plan);
  const transition = (type, side) => construction.find(({ action }) =>
    action?.type === type && (side === undefined || action.side === side));
  const walls = construction.filter(({ action }) => action?.type === 'wall');
  const frames = [{ ...construction[0], revealed: [], phase: 0 }];
  const revealed = [];
  const decor = [];
  let phase = 0;

  function add(label, nodes, base) {
    revealed.push(...nodes);
    frames.push({
      ...base,
      action: { type: 'assembly', side: base.state.scaffold ?? undefined },
      section: { label, count: nodes.length, nodes },
      revealed: [...revealed],
      decor: [...decor],
      phase,
      milestone: false,
    });
  }
  function carry(base) {
    frames.push({ ...base, revealed: [...revealed], decor: [...decor], phase, milestone: false });
  }
  function furnish(label, area) {
    decor.push(area);
    add(label, [], current());
    current().section.area = area;
  }
  function current() { return frames.at(-1); }
  function handover() {
    current().phase = ++phase;
    current().milestone = true;
  }

  const foundation = transition('foundation');
  add('móng phía nam', [2], current());
  add('móng phía bắc', [4], current());
  add('móng phía đông', [6], current());
  add('móng phía tây', [8], foundation);
  handover();
  const framesBySide = [[10, 'nam'], [19, 'bắc'], [23, 'đông'], [28, 'tây']];
  const windowsBySide = [[11, 12, 'nam'], [20, 21, 'bắc'], [24, 25, 'đông'], [29, 30, 'tây']];
  for (const [i, [id, direction]] of framesBySide.entries()) {
    add(`khung tầng 1 phía ${direction}`, [storyPart(1, id)], walls[i]);
  }
  add('sàn và vách tầng 1', [storyPart(1, 41)], walls.at(-1));
  add('cửa chính và bậc đá', [14, 15], transition('door'));
  add('cửa bên hiên', [26], current());
  for (const [frame, pane, direction] of windowsBySide.filter(([id]) => id !== 24)) {
    add(`cửa sổ tầng 1 phía ${direction}`, [storyPart(1, frame), storyPart(1, pane)], current());
  }
  handover();
  add('sàn và vách tầng 2', [storyPart(2, 41)], current());
  for (const [id, direction] of framesBySide) {
    add(`khung tầng 2 phía ${direction}`, [storyPart(2, id)], current());
  }
  for (const [frame, pane, direction] of windowsBySide) {
    const ids = frame === 24 ? [frame, pane] : [storyPart(2, frame), storyPart(2, pane)];
    add(`cửa sổ tầng 2 phía ${direction}`, ids, current());
  }
  handover();
  const westScaffold = transition('scaffold', 3);
  carry(westScaffold);
  add('cụm đầu hồi', [32], westScaffold);
  add('xà mái và diềm mái', [33], transition('roof-frame', 3));
  add('mặt ngói phía tây', [ROOF_HALVES[0]], transition('roof', 3));
  carry(transition('dismantle', 3));
  carry(transition('scaffold', 1));
  add('mặt ngói phía đông', [ROOF_HALVES[1]], transition('roof', 1));
  add('ống khói', [42], current());
  carry(transition('dismantle', 1));
  add('sàn hiên và bậc đá', [36, 40], current());
  add('cột và giằng hiên', [37], current());
  add('khung mái hiên', [38], current());
  add('ngói mái hiên', [39], current());
  handover();
  add('đèn hiên và bồn hoa', [13, 16, 17], current());
  furnish('rương, thảm đỏ và đồ tầng 1', 'ground');
  furnish('giường, rương và đồ tầng 2', 'upper');
  furnish('ghế hiên và chậu cây ngoài nhà', 'outside');
  carry(transition('finish'));
  handover();
  return frames;
}

export function createPorchSupplies() {
  return { timber: 0, boards: 0, energy: 62, sheltered: false, chest: { timber: 0, boards: 0 } };
}

export const CHEST_CAPACITY = 24;

export function transferPorchChest(supplies, item, direction) {
  if (item !== 'timber' && item !== 'boards') return supplies;
  const chest = supplies.chest;
  if (direction === 'store' && supplies[item] > 0 && chest.timber + chest.boards < CHEST_CAPACITY) {
    return { ...supplies, [item]: supplies[item] - 1, chest: { ...chest, [item]: chest[item] + 1 } };
  }
  if (direction === 'take' && chest[item] > 0 && (item !== 'timber' || supplies.timber < 24)) {
    return { ...supplies, [item]: supplies[item] + 1, chest: { ...chest, [item]: chest[item] - 1 } };
  }
  return supplies;
}

export function usePorchUtility(supplies, phase, utility) {
  if (utility < 1 || utility > phase) return { supplies, message: 'Tiện ích này chưa mở.' };
  switch (utility) {
    case 1:
      return supplies.timber + 3 > 24
        ? { supplies, message: 'Pallet không còn đủ chỗ cho một bó 3 gỗ.' }
        : { supplies: { ...supplies, timber: supplies.timber + 3, sheltered: false }, message: 'An Kha đã cất một bó gỗ lên pallet.' };
    case 2:
      return supplies.timber < 2
        ? { supplies, message: 'Cần cất ít nhất 2 gỗ vào kho trước khi xẻ ván.' }
        : { supplies: { ...supplies, timber: supplies.timber - 2, boards: supplies.boards + 1, sheltered: false }, message: 'An Kha đã xẻ 2 gỗ thành 1 ván.' };
    case 3:
      return supplies.timber + 4 > 24
        ? { supplies, message: 'Kho thiếu chỗ cho 4 gỗ, kiện hàng vẫn ở bãi giao nhận.' }
        : { supplies: { ...supplies, timber: supplies.timber + 4, sheltered: false }, message: 'An Kha đã nhận kiện gỗ.' };
    case 4:
      return { supplies: { ...supplies, sheltered: true }, message: 'An Kha đang ở trong nhà, dưới mái kín.' };
    case 5:
      return { supplies: { ...supplies, energy: Math.min(100, supplies.energy + 24), sheltered: true }, message: 'An Kha đã nghỉ trên giường và hồi thể lực.' };
    default:
      return { supplies, message: 'Tiện ích này chưa mở.' };
  }
}

export function exteriorWaypoints(from, to, roofedPorch = false, footprint) {
  // Coordinates lie outside the main house, including clearance for An Kha's shoulders.
  const minX = footprint ? -footprint.x : -3.45;
  const maxX = footprint ? footprint.maxX ?? footprint.x : roofedPorch ? 6.65 : 3.45;
  const minZ = footprint ? -footprint.z : -3.17;
  const maxZ = footprint ? footprint.maxZ ?? footprint.z : 3.17;
  const corners = [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]];
  function clear(a, b) {
    let enter = 0, leave = 1;
    for (const [axis, min, max] of [[0, minX + 0.01, maxX - 0.01], [1, minZ + 0.01, maxZ - 0.01]]) {
      const delta = b[axis] - a[axis];
      if (!delta) {
        if (a[axis] <= min || a[axis] >= max) return true;
        continue;
      }
      const t1 = (min - a[axis]) / delta;
      const t2 = (max - a[axis]) / delta;
      enter = Math.max(enter, Math.min(t1, t2));
      leave = Math.min(leave, Math.max(t1, t2));
    }
    return enter >= leave;
  }
  const points = [from, to, ...corners];
  const distance = [0, ...points.slice(1).map(() => Infinity)];
  const previous = points.map(() => -1);
  const pending = new Set(points.keys());
  while (pending.size) {
    const current = [...pending].reduce((a, b) => distance[a] < distance[b] ? a : b);
    if (!Number.isFinite(distance[current]) || current === 1) break;
    pending.delete(current);
    for (const next of pending) {
      const a = points[current], b = points[next];
      const length = distance[current] + Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (length >= distance[next] || !clear(a, b)) continue;
      distance[next] = length;
      previous[next] = current;
    }
  }
  const route = [to];
  for (let i = previous[1]; i > 0; i = previous[i]) route.unshift(points[i]);
  return route;
}
