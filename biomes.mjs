export const CAMP = { x: 0, z: 0 };
export const SHELTER = { x: -31, z: -23 };
export const STORE = { x: 18, z: -18 };
export const ORCHARD_TREES = [[-52, -97], [-19, -104], [13, -98]];
export const WOOD_TREES = [[57, -28], [89, -25], [91, 20], [57, 18], [105, -1]];
const CAMP_TREES = [...ORCHARD_TREES, ...WOOD_TREES];

export const BIOMES = [
  {
    id: 'lake_camp',
    name: 'Bờ Hồ Trăng Sương',
    shortName: 'Trại Hồ',
    x: 0,
    z: 0,
    radius: 113,
    speedMult: 1.0,
    energyMult: 1.0,
    nightDanger: 0.1,
  },
  {
    id: 'deep_forest',
    name: 'Rừng Sâu Phía Bắc',
    shortName: 'Rừng Sâu',
    x: 0,
    z: -255,
    radius: 88,
    speedMult: 0.92,
    energyMult: 1.15,
    nightDanger: 0.85,
  },
  {
    id: 'rocky_gorge',
    name: 'Bãi Đá & Khe Gió',
    shortName: 'Bãi Đá',
    x: -265,
    z: 0,
    radius: 86,
    speedMult: 0.9,
    energyMult: 1.35,
    nightDanger: 0.75,
  },
  {
    id: 'reed_marsh',
    name: 'Đầm Lầy Lau Sậy',
    shortName: 'Đầm Lầy',
    x: 0,
    z: 255,
    radius: 88,
    speedMult: 0.78,
    energyMult: 1.2,
    nightDanger: 0.7,
  },
  {
    id: 'ancient_ruins',
    name: 'Bãi Bồi Tàn Tích Cổ',
    shortName: 'Tàn Tích',
    x: 265,
    z: 0,
    radius: 86,
    speedMult: 0.95,
    energyMult: 1.25,
    nightDanger: 0.95,
  },
];

export const CORRIDORS = [
  {
    id: 'spoke_north',
    kind: 'spoke',
    from: 'lake_camp',
    to: 'deep_forest',
    halfWidth: 11,
    rockslideBlockable: false,
    points: [[0, -95], [0, -135], [0, -172]],
  },
  {
    id: 'spoke_west',
    kind: 'spoke',
    from: 'lake_camp',
    to: 'rocky_gorge',
    halfWidth: 11,
    rockslideBlockable: false,
    points: [[-70, 38], [-125, 34], [-182, 0], [-228, 0]],
  },
  {
    id: 'spoke_south',
    kind: 'spoke',
    from: 'lake_camp',
    to: 'reed_marsh',
    halfWidth: 11,
    rockslideBlockable: false,
    points: [[0, 95], [0, 135], [0, 172]],
  },
  {
    id: 'spoke_east',
    kind: 'spoke',
    from: 'lake_camp',
    to: 'ancient_ruins',
    halfWidth: 11,
    rockslideBlockable: false,
    points: [[78, 44], [128, 50], [198, 68], [265, 76], [265, 34]],
  },
  {
    id: 'ring_nw',
    kind: 'ring',
    from: 'deep_forest',
    to: 'rocky_gorge',
    halfWidth: 11,
    rockslideBlockable: true,
    points: [[-22, -238], [-52, -206], [-122, -198], [-182, -182], [-210, -120], [-228, -58], [-242, -32]],
  },
  {
    id: 'ring_sw',
    kind: 'ring',
    from: 'rocky_gorge',
    to: 'reed_marsh',
    halfWidth: 11,
    rockslideBlockable: false,
    points: [[-240, 36], [-225, 58], [-208, 120], [-182, 182], [-122, 200], [-56, 208], [-22, 240]],
  },
  {
    id: 'ring_se',
    kind: 'ring',
    from: 'reed_marsh',
    to: 'ancient_ruins',
    halfWidth: 11,
    rockslideBlockable: false,
    points: [[22, 236], [56, 208], [130, 198], [188, 182], [235, 132], [265, 76], [265, 34]],
  },
  {
    id: 'ring_ne',
    kind: 'ring',
    from: 'ancient_ruins',
    to: 'deep_forest',
    halfWidth: 11,
    rockslideBlockable: false,
    points: [[242, -26], [222, -56], [208, -124], [182, -182], [122, -198], [56, -206], [24, -238]],
  },
];

export const NODES = [
  { id: 'spring', name: 'Mạch nước', x: -49, z: 6, kind: 'water', maximum: 99, amount: 99, rate: 0, biomeId: 'lake_camp' },
  { id: 'berries', name: 'Vườn quả', x: -12, z: -71, kind: 'food', maximum: 18, amount: 18, rate: 7, biomeId: 'lake_camp' },
  { id: 'wood', name: 'Rừng gỗ rơi', x: 76, z: -5, kind: 'wood', maximum: 18, amount: 18, rate: 6, biomeId: 'lake_camp' },
  { id: 'garden', name: 'Đồng cỏ', x: 9, z: 73, kind: 'garden', maximum: 0, amount: 0, rate: 0, biomeId: 'lake_camp' },
  { id: 'deep_wood', name: 'Gỗ thông cổ thụ', x: 6, z: -298, kind: 'wood', yield: 2, maximum: 24, amount: 24, rate: 8, biomeId: 'deep_forest' },
  { id: 'forest_herbs', name: 'Nấm & Thảo dược', x: 46, z: -252, kind: 'herbs', maximum: 16, amount: 16, rate: 6, biomeId: 'deep_forest' },
  { id: 'gorge_coal', name: 'Đá & Vỉa than', x: -304, z: -6, kind: 'coal', maximum: 20, amount: 20, rate: 7, biomeId: 'rocky_gorge' },
  { id: 'marsh_catch', name: 'Đó cá & Lau sậy', x: 36, z: 258, kind: 'reeds', alsoFood: true, maximum: 20, amount: 20, rate: 7, biomeId: 'reed_marsh' },
  { id: 'ruins_relics', name: 'Hạt giống & Cổ vật', x: 265, z: -42, kind: 'relic', maximum: 12, amount: 12, rate: 4, biomeId: 'ancient_ruins' },
];

export const HAZARDS = [
  { id: 'bramble_hazard', name: 'Bụi gai độc', x: -46, z: -255, radius: 22, biomeId: 'deep_forest', speedMult: 0.72, energyDrain: 2.2 },
  { id: 'rockslide_hazard', name: 'Vùng đá lở', x: -265, z: -54, radius: 22, biomeId: 'rocky_gorge', speedMult: 0.75, energyDrain: 2.0 },
  { id: 'mud_hazard', name: 'Bãi bùn lầy', x: -46, z: 256, radius: 25, biomeId: 'reed_marsh', speedMult: 0.55, energyDrain: 1.8 },
  { id: 'ruins_mist_hazard', name: 'Hành lang sương lạnh', x: 218, z: -4, radius: 24, biomeId: 'ancient_ruins', speedMult: 0.82, energyDrain: 2.4 },
];

export const OUTPOST_FIRES = [
  { id: 'camp_hearth', x: 0, z: 0, radius: 30, warmthRate: 18, biomeId: 'lake_camp' },
  { id: 'forest_fire', x: 0, z: -255, radius: 18, warmthRate: 12, biomeId: 'deep_forest' },
  { id: 'gorge_brazier', x: -265, z: 0, radius: 20, warmthRate: 14, biomeId: 'rocky_gorge' },
  { id: 'marsh_lantern', x: 0, z: 255, radius: 15, warmthRate: 7, biomeId: 'reed_marsh' },
  { id: 'ruins_lantern', x: 265, z: 0, radius: 16, warmthRate: 8, biomeId: 'ancient_ruins' },
];

export const ROCKSLIDE_BLOCK = { x: -182, z: -182, radius: 24 };
const ROCKSLIDE_RADIUS_SQ = ROCKSLIDE_BLOCK.radius * ROCKSLIDE_BLOCK.radius;
const BIOME_RADII_SQ = BIOMES.map(b => b.radius * b.radius);
const HAZARD_RADII_SQ = HAZARDS.map(h => h.radius * h.radius);
const CORRIDOR_RADII_SQ = CORRIDORS.map(c => c.halfWidth * c.halfWidth);

function distPointToSegmentSq(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq === 0) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

export function pointInCorridor(x, z, corridor) {
  const maxSq = corridor.halfWidth * corridor.halfWidth;
  const pts = corridor.points;
  for (let i = 1; i < pts.length; i++) {
    if (distPointToSegmentSq(x, z, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= maxSq) return true;
  }
  return false;
}

export function canWalk(x, z, state = null) {
  let insideRegion = false;
  for (let i = 0; i < BIOMES.length; i++) {
    const b = BIOMES[i];
    const dx = x - b.x;
    const dz = z - b.z;
    if (dx * dx + dz * dz <= BIOME_RADII_SQ[i]) {
      insideRegion = true;
      break;
    }
  }
  if (!insideRegion) {
    for (let c = 0; c < CORRIDORS.length; c++) {
      const pts = CORRIDORS[c].points;
      const maxSq = CORRIDOR_RADII_SQ[c];
      for (let i = 1; i < pts.length; i++) {
        if (distPointToSegmentSq(x, z, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= maxSq) {
          insideRegion = true;
          break;
        }
      }
      if (insideRegion) break;
    }
  }
  if (!insideRegion) return false;

  // Center lake_camp obstacles
  if ((x + 72) * (x + 72) + (z - 6) * (z - 6) < 484) return false;
  if (Math.abs(x - SHELTER.x) < 11.5 && Math.abs(z - SHELTER.z) < 10.5) return false;
  if (Math.abs(x - STORE.x) < 9 && Math.abs(z - STORE.z) < 7) return false;
  for (let i = 0; i < CAMP_TREES.length; i++) {
    const dx = x - CAMP_TREES[i][0];
    const dz = z - CAMP_TREES[i][1];
    if (dx * dx + dz * dz < 10.89) return false;
  }

  // Deep forest obstacles (campfire ring, lantern post, woodshed)
  if (x * x + (z + 255) * (z + 255) < 20.25) return false;
  if ((x + 14) * (x + 14) + (z + 255) * (z + 255) < 4.84) return false;
  if (Math.abs(x - 14) < 7 && Math.abs(z + 264) < 5) return false;

  // Rocky gorge obstacles (brazier, west rock wall, coal seam core)
  if ((x + 265) * (x + 265) + z * z < 25) return false;
  if (x < -316 && Math.abs(z) < 90) return false;
  if ((x + 314) * (x + 314) + (z + 6) * (z + 6) < 36) return false;

  // Reed marsh obstacles (reed drying rack, lantern post, east-south deep water)
  if (Math.abs(x) < 6.5 && Math.abs(z - 255) < 3.5) return false;
  if ((x + 14) * (x + 14) + (z - 246) * (z - 246) < 4.84) return false;
  if (x * x + (z - 255) * (z - 255) <= 9025 && ((x > 46 && z > 232) || z > 292)) return false;

  // Ancient ruins obstacles (arch pillars, tripod lantern, stone well, east river)
  if ((x - 259) * (x - 259) + (z + 4) * (z + 4) < 5.76) return false;
  if ((x - 271) * (x - 271) + (z + 4) * (z + 4) < 5.76) return false;
  if ((x - 265) * (x - 265) + (z - 4) * (z - 4) < 4.41) return false;
  if ((x - 244) * (x - 244) + (z + 38) * (z + 38) < 12.96) return false;
  if (x > 304 && Math.abs(z) < 92) return false;

  // Dynamic rockslide blockage on ring_nw
  if (state?.incident?.type === 'rockslide') {
    const dx = x - ROCKSLIDE_BLOCK.x;
    const dz = z - ROCKSLIDE_BLOCK.z;
    if (dx * dx + dz * dz < ROCKSLIDE_RADIUS_SQ) return false;
  }
  return true;
}

export function getBiomeAt(x, z) {
  let best = BIOMES[0];
  let bestDistSq = Infinity;
  for (let i = 0; i < BIOMES.length; i++) {
    const biome = BIOMES[i];
    const dx = x - biome.x;
    const dz = z - biome.z;
    const dSq = dx * dx + dz * dz;
    if (dSq <= BIOME_RADII_SQ[i]) return biome;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = biome;
    }
  }
  return best;
}

export function getTerrainAt(x, z, state = null) {
  const biome = getBiomeAt(x, z);
  let speedMult = biome.speedMult;
  const energyMult = biome.energyMult;
  let hazard = null;
  for (let i = 0; i < HAZARDS.length; i++) {
    const h = HAZARDS[i];
    const dx = x - h.x;
    const dz = z - h.z;
    if (dx * dx + dz * dz <= HAZARD_RADII_SQ[i]) {
      hazard = h;
      speedMult = Math.min(speedMult, h.speedMult);
      break;
    }
  }
  let inBeacon = false;
  const beacons = state?.beacons;
  if (beacons?.length) {
    for (let i = 0; i < beacons.length; i++) {
      const b = beacons[i];
      const r = b.radius ?? 34;
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx * dx + dz * dz <= r * r) {
        inBeacon = true;
        break;
      }
    }
  }
  return { biome, speedMult, energyMult, hazard, inBeacon };
}

// Deterministic flat-plane waypoint navigation graph (all waypoints strictly at y = 0)
export const NAV_WAYPOINTS = [
  // Lake camp hub & exits
  { id: 'camp_center', x: 0, z: 0 },
  { id: 'camp_nw', x: -42, z: -48 },
  { id: 'camp_ne', x: 46, z: -28 },
  { id: 'camp_sw', x: -45, z: 42 },
  { id: 'camp_se', x: 48, z: 44 },
  { id: 'camp_n_exit', x: 0, z: -95 },
  { id: 'camp_w_exit', x: -70, z: 38 },
  { id: 'camp_s_exit', x: 0, z: 95 },
  { id: 'camp_e_exit', x: 78, z: 44 },

  // Spoke midpoints
  { id: 'spoke_n_mid', x: 0, z: -135 },
  { id: 'spoke_w_mid', x: -125, z: 34 },
  { id: 'spoke_s_mid', x: 0, z: 135 },
  { id: 'spoke_e_mid1', x: 128, z: 50 },
  { id: 'spoke_e_mid2', x: 198, z: 68 },

  // Deep forest (North)
  { id: 'forest_s_entry', x: 0, z: -172 },
  { id: 'forest_hub_s', x: 0, z: -222 },
  { id: 'forest_hub_e', x: 30, z: -252 },
  { id: 'forest_hub_w', x: -24, z: -255 },
  { id: 'forest_hub_n', x: 4, z: -282 },
  { id: 'forest_nw', x: -52, z: -206 },
  { id: 'forest_ne', x: 56, z: -206 },

  // Rocky gorge (West)
  { id: 'gorge_e_entry', x: -182, z: 0 },
  { id: 'gorge_hub_e', x: -232, z: 0 },
  { id: 'gorge_hub_n', x: -265, z: -26 },
  { id: 'gorge_hub_s', x: -265, z: 28 },
  { id: 'gorge_hub_w', x: -292, z: -4 },
  { id: 'gorge_nw', x: -228, z: -58 },
  { id: 'gorge_sw', x: -225, z: 58 },

  // Reed marsh (South)
  { id: 'marsh_n_entry', x: 0, z: 172 },
  { id: 'marsh_hub_n', x: 0, z: 224 },
  { id: 'marsh_hub_e', x: 26, z: 255 },
  { id: 'marsh_hub_w', x: -24, z: 255 },
  { id: 'marsh_sw', x: -56, z: 208 },
  { id: 'marsh_se', x: 56, z: 208 },

  // Ancient ruins (East)
  { id: 'ruins_s_entry', x: 265, z: 76 },
  { id: 'ruins_hub_s', x: 265, z: 36 },
  { id: 'ruins_hub_w', x: 238, z: 0 },
  { id: 'ruins_hub_e', x: 290, z: 0 },
  { id: 'ruins_hub_n', x: 265, z: -26 },
  { id: 'ruins_ne', x: 222, z: -56 },

  // Outer ring midpoints
  { id: 'ring_nw_mid1', x: -122, z: -198 },
  { id: 'ring_nw_mid2', x: -182, z: -182 },
  { id: 'ring_nw_mid3', x: -210, z: -120 },
  { id: 'ring_sw_mid1', x: -208, z: 120 },
  { id: 'ring_sw_mid2', x: -182, z: 182 },
  { id: 'ring_sw_mid3', x: -122, z: 200 },
  { id: 'ring_se_mid1', x: 130, z: 198 },
  { id: 'ring_se_mid2', x: 188, z: 182 },
  { id: 'ring_se_mid3', x: 235, z: 132 },
  { id: 'ring_ne_mid1', x: 208, z: -124 },
  { id: 'ring_ne_mid2', x: 182, z: -182 },
  { id: 'ring_ne_mid3', x: 122, z: -198 },
];

const NAV_BY_ID = Object.fromEntries(NAV_WAYPOINTS.map(w => [w.id, w]));

const NAV_EDGES = [
  ['camp_center', 'camp_nw'], ['camp_center', 'camp_ne'], ['camp_center', 'camp_sw'], ['camp_center', 'camp_se'],
  ['camp_nw', 'camp_n_exit'], ['camp_ne', 'camp_n_exit'],
  ['camp_sw', 'camp_w_exit'], ['camp_sw', 'camp_s_exit'],
  ['camp_se', 'camp_s_exit'], ['camp_se', 'camp_e_exit'],
  ['camp_nw', 'camp_ne'], ['camp_ne', 'camp_se'], ['camp_se', 'camp_sw'],

  ['camp_n_exit', 'spoke_n_mid'], ['spoke_n_mid', 'forest_s_entry'],
  ['camp_w_exit', 'spoke_w_mid'], ['spoke_w_mid', 'gorge_e_entry'],
  ['camp_s_exit', 'spoke_s_mid'], ['spoke_s_mid', 'marsh_n_entry'],
  ['camp_e_exit', 'spoke_e_mid1'], ['spoke_e_mid1', 'spoke_e_mid2'], ['spoke_e_mid2', 'ruins_s_entry'],

  // Deep forest local mesh
  ['forest_s_entry', 'forest_hub_s'], ['forest_s_entry', 'forest_nw'], ['forest_s_entry', 'forest_ne'],
  ['forest_hub_s', 'forest_hub_e'], ['forest_hub_s', 'forest_hub_w'],
  ['forest_hub_e', 'forest_hub_n'], ['forest_hub_w', 'forest_hub_n'],
  ['forest_hub_s', 'forest_nw'], ['forest_hub_s', 'forest_ne'],

  // Rocky gorge local mesh
  ['gorge_e_entry', 'gorge_hub_e'], ['gorge_e_entry', 'gorge_nw'], ['gorge_e_entry', 'gorge_sw'],
  ['gorge_hub_e', 'gorge_hub_n'], ['gorge_hub_e', 'gorge_hub_s'],
  ['gorge_hub_n', 'gorge_hub_w'], ['gorge_hub_s', 'gorge_hub_w'],
  ['gorge_hub_n', 'gorge_nw'], ['gorge_hub_s', 'gorge_sw'],

  // Reed marsh local mesh
  ['marsh_n_entry', 'marsh_hub_n'], ['marsh_n_entry', 'marsh_sw'], ['marsh_n_entry', 'marsh_se'],
  ['marsh_hub_n', 'marsh_hub_e'], ['marsh_hub_n', 'marsh_hub_w'],
  ['marsh_hub_n', 'marsh_sw'], ['marsh_hub_n', 'marsh_se'],

  // Ancient ruins local mesh
  ['ruins_s_entry', 'ruins_hub_s'], ['ruins_hub_s', 'ruins_hub_w'], ['ruins_hub_s', 'ruins_hub_e'],
  ['ruins_hub_w', 'ruins_hub_n'], ['ruins_hub_e', 'ruins_hub_n'], ['ruins_hub_n', 'ruins_ne'],

  // Outer ring roads
  ['forest_nw', 'ring_nw_mid1'], ['ring_nw_mid1', 'ring_nw_mid2'], ['ring_nw_mid2', 'ring_nw_mid3'], ['ring_nw_mid3', 'gorge_nw'],
  ['gorge_sw', 'ring_sw_mid1'], ['ring_sw_mid1', 'ring_sw_mid2'], ['ring_sw_mid2', 'ring_sw_mid3'], ['ring_sw_mid3', 'marsh_sw'],
  ['marsh_se', 'ring_se_mid1'], ['ring_se_mid1', 'ring_se_mid2'], ['ring_se_mid2', 'ring_se_mid3'], ['ring_se_mid3', 'ruins_s_entry'],
  ['ruins_ne', 'ring_ne_mid1'], ['ring_ne_mid1', 'ring_ne_mid2'], ['ring_ne_mid2', 'ring_ne_mid3'], ['ring_ne_mid3', 'forest_ne'],
];

const WP_COUNT = NAV_WAYPOINTS.length;
const WP_INDEX_BY_ID = Object.fromEntries(NAV_WAYPOINTS.map((w, i) => [w.id, i]));
const WP_STATIC_WALKABLE = NAV_WAYPOINTS.map(w => canWalk(w.x, w.z, null));
const WP_ROCKSLIDE_BLOCKED = NAV_WAYPOINTS.map(w => {
  const dx = w.x - ROCKSLIDE_BLOCK.x;
  const dz = w.z - ROCKSLIDE_BLOCK.z;
  return dx * dx + dz * dz < ROCKSLIDE_RADIUS_SQ;
});

const ADJACENCY_IDX = Array.from({ length: WP_COUNT }, () => []);
for (const [a, b] of NAV_EDGES) {
  const ia = WP_INDEX_BY_ID[a];
  const ib = WP_INDEX_BY_ID[b];
  const wa = NAV_WAYPOINTS[ia];
  const wb = NAV_WAYPOINTS[ib];
  const d = Math.hypot(wa.x - wb.x, wa.z - wb.z);
  const mx = (wa.x + wb.x) * 0.5;
  const mz = (wa.z + wb.z) * 0.5;
  const rdx = mx - ROCKSLIDE_BLOCK.x;
  const rdz = mz - ROCKSLIDE_BLOCK.z;
  const rockslideBlockedMid = rdx * rdx + rdz * rdz < ROCKSLIDE_RADIUS_SQ;
  ADJACENCY_IDX[ia].push({ idx: ib, cost: d, rockslideBlockedMid });
  ADJACENCY_IDX[ib].push({ idx: ia, cost: d, rockslideBlockedMid });
}

const dijkstraDist = new Float64Array(WP_COUNT);
const dijkstraPrev = new Int16Array(WP_COUNT);
const dijkstraVisited = new Uint8Array(WP_COUNT);

function wpWalkable(idx, isRockslide) {
  return WP_STATIC_WALKABLE[idx] && !(isRockslide && WP_ROCKSLIDE_BLOCKED[idx]);
}

function lineIsWalkable(ax, az, bx, bz, state, steps = 8) {
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!canWalk(ax + (bx - ax) * t, az + (bz - az) * t, state)) return false;
  }
  return true;
}

function nearestWalkableWaypointIdx(x, z, isRockslide) {
  let best = 0;
  let bestScore = Infinity;
  for (let i = 0; i < WP_COUNT; i++) {
    if (!wpWalkable(i, isRockslide)) continue;
    const wp = NAV_WAYPOINTS[i];
    const dx = x - wp.x;
    const dz = z - wp.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestScore) {
      bestScore = dSq;
      best = i;
    }
  }
  return best;
}

export function findPath(state, fromX, fromZ, toX, toZ) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  if (dx * dx + dz * dz < 3600 && lineIsWalkable(fromX, fromZ, toX, toZ, state, 10)) {
    return [{ x: toX, z: toZ }];
  }
  const isRockslide = state?.incident?.type === 'rockslide';
  const startIdx = nearestWalkableWaypointIdx(fromX, fromZ, isRockslide);
  const endIdx = nearestWalkableWaypointIdx(toX, toZ, isRockslide);
  if (startIdx === endIdx) {
    return [{ x: toX, z: toZ }];
  }

  dijkstraDist.fill(Infinity);
  dijkstraPrev.fill(-1);
  dijkstraVisited.fill(0);
  dijkstraDist[startIdx] = 0;

  const beacons = state?.beacons;
  const hasBeacons = Boolean(beacons?.length);

  for (let iter = 0; iter < WP_COUNT; iter++) {
    let curIdx = -1;
    let curDist = Infinity;
    for (let i = 0; i < WP_COUNT; i++) {
      if (!dijkstraVisited[i] && dijkstraDist[i] < curDist) {
        curDist = dijkstraDist[i];
        curIdx = i;
      }
    }
    if (curIdx === -1 || curDist === Infinity || curIdx === endIdx) break;
    dijkstraVisited[curIdx] = 1;

    const edges = ADJACENCY_IDX[curIdx];
    for (let e = 0; e < edges.length; e++) {
      const edge = edges[e];
      const nextIdx = edge.idx;
      if (dijkstraVisited[nextIdx]) continue;
      if (!wpWalkable(nextIdx, isRockslide)) continue;
      if (isRockslide && edge.rockslideBlockedMid) continue;

      let stepCost = edge.cost;
      if (hasBeacons) {
        const nextWp = NAV_WAYPOINTS[nextIdx];
        for (let b = 0; b < beacons.length; b++) {
          const beacon = beacons[b];
          const r = beacon.radius ?? 34;
          const bdx = nextWp.x - beacon.x;
          const bdz = nextWp.z - beacon.z;
          if (bdx * bdx + bdz * bdz <= r * r) {
            stepCost += 240;
          }
        }
      }
      const alt = curDist + stepCost;
      if (alt < dijkstraDist[nextIdx]) {
        dijkstraDist[nextIdx] = alt;
        dijkstraPrev[nextIdx] = curIdx;
      }
    }
  }

  const chain = [];
  if (dijkstraPrev[endIdx] !== -1 || endIdx === startIdx) {
    let cursor = endIdx;
    while (cursor !== -1) {
      const wp = NAV_WAYPOINTS[cursor];
      chain.push({ x: wp.x, z: wp.z });
      cursor = dijkstraPrev[cursor];
    }
    chain.reverse();
  }
  chain.push({ x: toX, z: toZ });
  if (chain.length > 2) {
    const fdx = chain[0].x - fromX;
    const fdz = chain[0].z - fromZ;
    if (fdx * fdx + fdz * fdz < 36) chain.shift();
  }
  return chain;
}
