import { makeBlueprint, replayBuild } from './build-yard.mjs';
import { PORCH_PHASES } from './porch-house.mjs';
import { LAKESIDE_HOUSES } from './lakeside-house-designs.mjs';
import { BIOME_HOUSES } from './biome-house-designs.mjs';

export const YARD_HOUSES = {
  'lakeside-porch-house': {
    id: '12-lakeside-porch-house', name: 'Nhà hiên soi bóng · Bờ Hồ Trăng Sương', biome: 'lake_camp',
    width: 8, depth: 8, deck: 3.55,
    door: { node: 4, hinge: true, cx: -1.12, z: 2.15, offset: 0.12, floor: 0.42, head: 2.57, half: 0.55,
      stairs: [[2.48, 0], [2.21, 0.14], [1.91, 0.28], [1.55, 0.42]] },
    names: ['Móng đá ven hồ', 'Tầng 1', 'Hiên hướng hồ', 'Lợp mái xanh hồ', 'Hoàn thiện'],
    steps: [
      [['móng đá chìm và nền nhà', [1]]],
      [['sàn gỗ và khung tường', [2, 3]], ['cửa chính và kính cửa sổ', [4, 5]]],
      [['sàn hiên và bậc thềm', [6]], ['cột và lan can hiên', [7]]],
      [['xà mái và hai đầu hồi', [8]], ['ngói xanh hồ trên mái chính và mái hiên', [9, 10]]],
      [['ghế băng dưới cửa sổ và đèn hiên', [11]]],
    ],
  },
  ...LAKESIDE_HOUSES,
  ...BIOME_HOUSES,
  'round-window-cottage': {
    id: '02-round-window-cottage', name: 'Nhà cửa sổ tròn',
    width: 6, depth: 5, deck: 3.25,
    door: { node: 11, wall: 31, cx: -0.79, z: 1.81, offset: 0.255, floor: 0.36, head: 2.46, half: 0.50, leaf: [24, 376], slab: 24,
      stairs: [[0.78, 0], [0.51, 0.18], [0.24, 0.36]] },
    names: ['Móng đá', 'Khung gỗ', 'Vách và cửa', 'Mái ngói', 'Hoàn thiện'],
    steps: [
      [['móng đá bốn mặt', [2, 4, 6, 8]]],
      [['khung gỗ quanh nhà', [10, 16, 20, 24]]],
      [['sàn và vách', [31]], ['cửa chính và bậc thềm', [11, 14]], ['các cụm cửa sổ', [12, 13, 17, 18, 21, 22, 25, 26]]],
      [['đầu hồi và xà mái', [28, 29]], ['ngói đất nung', [30]]],
      [['ống khói', [32]]],
    ],
  },
  'two-story-balcony-house': {
    id: '03-two-story-balcony-house', name: 'Nhà hai tầng có ban công',
    width: 11, depth: 7, deck: 6,
    door: { node: 5, wall: 1, cx: 0, z: 2.53, offset: 0.24, floor: 0.56, head: 2.535, half: 0.57, leaf: [216, 708], slab: 24, arch: true,
      stairs: [[1.35, 0], [1.02, 0.187], [0.70, 0.373], [0.42, 0.56]] },
    slices: { base: { node: 1, max: 0.57 }, 'lower-walls': { node: 1, max: 2.79 }, 'lower-windows': { node: 2, max: 2.79 }, 'lower-glass': { node: 3, max: 2.79 } },
    names: ['Móng đá', 'Tầng 1', 'Tầng 2 và ban công', 'Mái ngói', 'Hoàn thiện'],
    steps: [
      [['móng đá', ['base']]],
      [['sàn và vách tầng 1', ['lower-walls']], ['cửa sổ tầng 1', ['lower-windows', 'lower-glass']]],
      [['tầng 2 và vách trên', [1, 2, 3]], ['ban công, bậc thềm và cửa', [4, 5]]],
      [['khung và các lớp ngói chính', [6]]],
      [],
    ],
  },
  'courtyard-house': {
    id: '04-courtyard-house', name: 'Nhà sân trong',
    width: 10, depth: 8, deck: 3.4,
    door: { node: 13, wall: 10, cx: 0, z: -0.69, offset: 0.255, floor: 0.30, head: 2.41, half: 0.55, leaf: [24, 376], slab: 24,
      stairs: [[0.83, 0], [0.55, 0.15], [0.30, 0.30]] },
    names: ['Móng ba khối', 'Nhà chính', 'Hai cánh sân', 'Mái ngói', 'Hoàn thiện sân'],
    steps: [
      [['móng nhà chính', [3, 5, 7, 9]], ['móng hai cánh', [31, 33, 35, 37, 59, 61, 63, 65]]],
      [['sàn, vách và khung nhà chính', [10, 12, 18, 22, 24]], ['cửa chính, thềm và cửa sổ', [13, 14, 15, 16, 19, 20]]],
      [['cánh tây', [38, 40, 41, 42, 46, 47, 48, 50, 51, 52]], ['cánh đông', [66, 68, 69, 70, 74, 75, 76, 78, 79, 80]]],
      [['khung mái chính và cánh', [26, 27, 54, 55, 82, 83]], ['ngói cả ba mái', [28, 56, 84]]],
      [['lan can, ống khói và bồn hoa', [43, 71, 85, 86]]],
    ],
  },
  'raised-stair-house': {
    id: '05-raised-stair-house', name: 'Nhà sàn cao có cầu thang',
    width: 10, depth: 8, deck: 4.2,
    door: { node: 11, wall: 66, cx: 0, z: 2.36, offset: 0.24, floor: 0.99, head: 3.11, half: 0.67, leaf: [192, 736], slab: 24, arch: true,
      stairs: [[2.13, 0], [1.78, 0.165], [1.48, 0.33], [1.17, 0.495], [0.86, 0.66], [0.55, 0.825], [0.29, 0.99]] },
    slices: Object.fromEntries([66, 10, 17, 21, 25, 13, 14, 18, 19, 22, 23, 26, 27].map(node =>
      [`lower-${node}`, { node, max: 3.22 }])),
    names: ['Móng và bệ cao', 'Thân nhà và cầu thang', 'Tầng trên và nhà phụ', 'Mái ngói', 'Hoàn thiện'],
    steps: [
      [['móng bệ cao', [2, 4, 6, 8]], ['móng khối phụ', [36, 38, 40, 42, 52, 54, 56, 58]]],
      [['thân nhà, cửa chính và cầu thang', ['lower-66', 'lower-10', 11, 12, 15]],
        ['khung và cửa sổ tầng dưới', [17, 21, 25, 13, 14, 18, 19, 22, 23, 26, 27].map(node => `lower-${node}`)]],
      [['khung, vách và cửa tầng trên', [66, 10, 17, 21, 25, 13, 14, 18, 19, 22, 23, 26, 27, 28, 29]],
        ['hai khối nhà phụ', [43, 44, 45, 59, 60, 61]]],
      [['khung mái chính và mái phụ', [31, 32, 47, 48, 63, 64]], ['ngói đất nung', [33, 49, 65]]],
      [['ống khói', [67]]],
    ],
  },
};

export const YARD_HOUSE_SCALE = 1.25;

export function variantBlueprint(spec) {
  return { ...makeBlueprint(1), width: spec.width, depth: spec.depth, eaves: [3, 1], model: spec.id };
}

export function variantPhases(spec) {
  return PORCH_PHASES.map((phase, i) => ({ ...phase, name: spec.names[i] }));
}

export function replayVariantHouse(spec, plan) {
  const construction = replayBuild({ ...plan, width: 5, depth: 5 });
  const origin = { ...construction[0], state: { ...construction[0].state, plan }, revealed: [], phase: 0 };
  const frames = [origin];
  const revealed = [];
  const get = (type, side) => construction.find(({ action }) => action?.type === type && (side === undefined || action.side === side));
  const state = () => frames.at(-1).state;
  function step(action, source = state(), section, decor = frames.at(-1).decor ?? []) {
    frames.push({ state: { ...source, plan }, action, reward: 0, section, decor, phase: frames.at(-1).phase, revealed: revealed.slice() });
  }
  function doWork(label, nodes) {
    revealed.push(...nodes);
    step({ type: 'assembly', side: state().scaffold ?? undefined }, state(), { label, nodes, count: nodes.length });
  }
  const snapshots = [get('foundation'), construction.filter(({ action }) => action?.type === 'wall').at(-1), get('door'), get('dismantle', 1), get('finish')];
  for (const [i, sections] of spec.steps.entries()) {
    if (i === 3) {
      for (const side of [3, 1]) {
        const scaffold = get('scaffold', side);
        step(scaffold.action, scaffold.state);
        const half = side === 3 ? sections.slice(0, -1) : sections.slice(-1);
        for (const [label, nodes] of half) doWork(label, nodes);
        const dismantle = get('dismantle', side);
        step(dismantle.action, dismantle.state);
      }
    } else {
      for (const [label, nodes] of sections) doWork(label, nodes);
    }
    if (i === 4) {
      for (const [label, area] of [['đồ dùng và chỗ nghỉ trong nhà', 'ground'], ['đồ trang trí ngoài nhà', 'outside']]) {
        step({ type: 'assembly' }, state(), { label, nodes: [], count: 0, area }, [...(frames.at(-1).decor ?? []), area]);
      }
      if (spec.lastSection) {
        step(get('scaffold', 1).action, { ...state(), scaffold: 1 });
        doWork(...spec.lastSection);
        step(get('dismantle', 1).action, { ...state(), scaffold: null });
      }
      step({ type: 'finish' }, snapshots[i].state);
    }
    const milestone = frames.at(-1);
    milestone.state = { ...snapshots[i].state, plan };
    milestone.phase = i + 1;
    milestone.milestone = true;
  }
  return frames;
}
