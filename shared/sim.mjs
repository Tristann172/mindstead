// Flat-world 5-biome level data, waypoint navigation, incidents, and per-NPC Q-Learning for lake-model/

export const DAY_SECONDS = 24 * 60;
const NEED_RATE = 75 / DAY_SECONDS;

export const CAMP = { x: 0, z: 0 };

export const BIOMES = [
  { id: 'lake_camp', name: 'Bờ Hồ Trăng Sương', shortName: 'Trại Hồ', x: 0, z: 0, radius: 28, speedMult: 1.0, energyMult: 1.0, nightDanger: 0.1 },
  { id: 'deep_forest', name: 'Rừng Sâu Phía Bắc', shortName: 'Rừng Sâu', x: 0, z: -58, radius: 20, speedMult: 0.92, energyMult: 1.15, nightDanger: 0.85 },
  { id: 'rocky_gorge', name: 'Bãi Đá & Khe Gió', shortName: 'Bãi Đá', x: -58, z: 0, radius: 20, speedMult: 0.9, energyMult: 1.35, nightDanger: 0.75 },
  { id: 'reed_marsh', name: 'Đầm Lầy Lau Sậy', shortName: 'Đầm Lầy', x: 0, z: 58, radius: 20, speedMult: 0.78, energyMult: 1.2, nightDanger: 0.7 },
  { id: 'ancient_ruins', name: 'Bãi Bồi Tàn Tích Cổ', shortName: 'Tàn Tích', x: 62, z: 0, radius: 20, speedMult: 0.95, energyMult: 1.25, nightDanger: 0.95 },
];

export const CORRIDORS = [
  { id: 'spoke_north', kind: 'spoke', from: 'lake_camp', to: 'deep_forest', halfWidth: 2.8, rockslideBlockable: false, points: [[-2, -13], [0, -25], [0, -39], [0, -54]] },
  { id: 'spoke_west', kind: 'spoke', from: 'lake_camp', to: 'rocky_gorge', halfWidth: 2.8, rockslideBlockable: false, points: [[-15, -2], [-28, 0], [-42, 0], [-54, 0]] },
  { id: 'spoke_south', kind: 'spoke', from: 'lake_camp', to: 'reed_marsh', halfWidth: 2.8, rockslideBlockable: false, points: [[3, 19], [0, 30], [0, 42], [0, 54]] },
  { id: 'spoke_east', kind: 'spoke', from: 'lake_camp', to: 'ancient_ruins', halfWidth: 2.8, rockslideBlockable: false, points: [[7.5, 12.5], [14, 21.5], [26, 23.5], [40, 22], [54, 17], [62, 12], [62, 6.5]] },
  { id: 'ring_nw', kind: 'ring', from: 'deep_forest', to: 'rocky_gorge', halfWidth: 2.8, rockslideBlockable: true, points: [[-4, -55], [-15, -47], [-28, -45], [-41, -41], [-46, -27], [-50, -13], [-54, -4]] },
  { id: 'ring_sw', kind: 'ring', from: 'rocky_gorge', to: 'reed_marsh', halfWidth: 2.8, rockslideBlockable: false, points: [[-54, 4], [-50, 14], [-46, 27], [-41, 41], [-27, 46], [-13, 48], [-4, 55]] },
  { id: 'ring_se', kind: 'ring', from: 'reed_marsh', to: 'ancient_ruins', halfWidth: 2.8, rockslideBlockable: false, points: [[4, 55], [14, 48], [30, 45], [45, 40], [56, 28], [62, 12], [62, 6.5]] },
  { id: 'ring_ne', kind: 'ring', from: 'ancient_ruins', to: 'deep_forest', halfWidth: 2.8, rockslideBlockable: false, points: [[56, -4], [51, -14], [47, -28], [41, -41], [27, -46], [13, -48], [4, -55]] },
];

export const NODES = [
  { id: 'camp_water', name: 'Mạch nước', x: 6.6, z: -12.6, kind: 'water', maximum: 99, amount: 99, rate: 0, biomeId: 'lake_camp' },
  { id: 'camp_food', name: 'Vườn quả', x: -14.5, z: 9.6, kind: 'food', maximum: 30, amount: 30, rate: 16, biomeId: 'lake_camp' },
  { id: 'camp_wood', name: 'Rừng gỗ rơi', x: -14.0, z: -6.2, kind: 'wood', maximum: 18, amount: 18, rate: 6, biomeId: 'lake_camp' },
  { id: 'camp_garden', name: 'Luống rau', x: -1.5, z: 11.2, kind: 'garden', maximum: 0, amount: 0, rate: 0, biomeId: 'lake_camp' },
  { id: 'deep_wood', name: 'Gỗ thông cổ thụ', x: 1.2, z: -67.8, kind: 'wood', yield: 2, maximum: 24, amount: 24, rate: 8, biomeId: 'deep_forest' },
  { id: 'forest_herbs', name: 'Nấm & Thảo dược', x: 10.2, z: -57.5, kind: 'herbs', maximum: 16, amount: 16, rate: 6, biomeId: 'deep_forest' },
  { id: 'gorge_coal', name: 'Đá & Vỉa than', x: -66.5, z: -1.2, kind: 'coal', maximum: 20, amount: 20, rate: 7, biomeId: 'rocky_gorge' },
  { id: 'marsh_catch', name: 'Đó cá & Lau sậy', x: 7.6, z: 58.6, kind: 'reeds', alsoFood: true, maximum: 20, amount: 20, rate: 7, biomeId: 'reed_marsh' },
  { id: 'ruins_relics', name: 'Hạt giống & Cổ vật', x: 62.0, z: -9.0, kind: 'relic', maximum: 12, amount: 12, rate: 4, biomeId: 'ancient_ruins' },
];

export const HAZARDS = [
  { id: 'bramble_hazard', name: 'Bụi gai độc', x: -10.5, z: -58, radius: 5.0, biomeId: 'deep_forest', speedMult: 0.72, energyDrain: 2.2 },
  { id: 'rockslide_hazard', name: 'Vùng đá lở', x: -58, z: -12.5, radius: 5.0, biomeId: 'rocky_gorge', speedMult: 0.75, energyDrain: 2.0 },
  { id: 'mud_hazard', name: 'Bãi bùn lầy', x: -10.5, z: 58.2, radius: 5.6, biomeId: 'reed_marsh', speedMult: 0.56, energyDrain: 1.8 },
  { id: 'ruins_mist_hazard', name: 'Hành lang sương lạnh', x: 51.5, z: -1.0, radius: 5.2, biomeId: 'ancient_ruins', speedMult: 0.82, energyDrain: 2.4 },
];

export const OUTPOST_FIRES = [
  { id: 'camp_hearth', x: -1, z: 2.85, radius: 8.5, warmthRate: 5, biomeId: 'lake_camp' },
  { id: 'forest_fire', x: 0, z: -58, radius: 5.5, warmthRate: 12, biomeId: 'deep_forest' },
  { id: 'gorge_brazier', x: -58, z: 0, radius: 6.0, warmthRate: 14, biomeId: 'rocky_gorge' },
  { id: 'marsh_lantern', x: 0, z: 58, radius: 4.5, warmthRate: 7, biomeId: 'reed_marsh' },
  { id: 'ruins_lantern', x: 62, z: 0, radius: 4.8, warmthRate: 8, biomeId: 'ancient_ruins' },
];

export const ROCKSLIDE_BLOCK = { x: -41, z: -41, radius: 5.5 };
const ROCKSLIDE_RAD_SQ = ROCKSLIDE_BLOCK.radius * ROCKSLIDE_BLOCK.radius;
const BIOME_RAD_SQ = BIOMES.map(b => b.radius * b.radius);
const HAZARD_RAD_SQ = HAZARDS.map(h => h.radius * h.radius);
const CORRIDOR_RAD_SQ = CORRIDORS.map(c => c.halfWidth * c.halfWidth);

const LAKE_OUTLINE = [
  [8, -13], [11, -17], [18, -19], [26, -16], [30, -8], [31, 1], [28, 11], [24, 16],
  [18, 18], [13, 16], [11.5, 12], [12, 7], [10, 3], [12, -2], [11, -7],
];

function inEastLake(x, z) {
  if (x < 8 || x > 32 || z < -20 || z > 19) return false;
  let inside = false;
  for (let i = 0, j = LAKE_OUTLINE.length - 1; i < LAKE_OUTLINE.length; j = i++) {
    const a = LAKE_OUTLINE[i], b = LAKE_OUTLINE[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

function distPointToSegSq(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq === 0) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const cx = ax + vx * t, cz = az + vz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

export function pointInCorridor(x, z, corridor) {
  const maxSq = corridor.halfWidth * corridor.halfWidth;
  const pts = corridor.points;
  for (let i = 1; i < pts.length; i++) {
    if (distPointToSegSq(x, z, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= maxSq) return true;
  }
  return false;
}

export function canWalk(x, z, state = null) {
  let inside = false;
  for (let i = 0; i < BIOMES.length; i++) {
    const b = BIOMES[i];
    const dx = x - b.x, dz = z - b.z;
    if (dx * dx + dz * dz <= BIOME_RAD_SQ[i]) {
      inside = true;
      break;
    }
  }
  if (!inside) {
    for (let c = 0; c < CORRIDORS.length; c++) {
      const pts = CORRIDORS[c].points;
      const maxSq = CORRIDOR_RAD_SQ[c];
      for (let i = 1; i < pts.length; i++) {
        if (distPointToSegSq(x, z, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= maxSq) {
          inside = true;
          break;
        }
      }
      if (inside) break;
    }
  }
  if (!inside) return false;

  // Center lake_camp obstacles
  if (inEastLake(x, z)) return false;
  if ((x + 4.4) * (x + 4.4) + (z + 1.4) * (z + 1.4) < 11.56) return false; // tent
  if ((x - 3.0) * (x - 3.0) + (z + 2.0) * (z + 2.0) < 4.84) return false; // woodshed
  if ((x + 1.0) * (x + 1.0) + (z - 2.85) * (z - 2.85) < 1.8225) return false; // campfire
  if (x > -6.0 && x < 2.8 && z > 11.7 && z < 18.0) return false; // 4 vegetable beds

  // Deep forest obstacles
  if (x * x + (z + 58) * (z + 58) < 1.44) return false; // forest campfire
  if ((x + 3.2) * (x + 3.2) + (z + 58) * (z + 58) < 0.49) return false; // lantern post
  if (Math.abs(x - 3.2) < 1.7 && Math.abs(z + 60) < 1.2) return false; // woodshed

  // Rocky gorge obstacles
  if ((x + 58) * (x + 58) + z * z < 1.69) return false; // brazier
  if (x < -69.5 && Math.abs(z) < 20) return false; // West cliff spires
  if ((x + 68.5) * (x + 68.5) + (z + 1.2) * (z + 1.2) < 1.96) return false; // coal seam core

  // Reed marsh obstacles
  if (Math.abs(x) < 1.6 && Math.abs(z - 58) < 0.9) return false; // drying rack
  if ((x + 3.2) * (x + 3.2) + (z - 56) * (z - 56) < 0.49) return false; // lantern post
  if (x * x + (z - 58) * (z - 58) <= 484 && ((x > 9.5 && z > 52) || z > 66.5)) return false; // deep marsh water

  // Ancient ruins obstacles
  if ((x - 60.6) * (x - 60.6) + (z + 1.0) * (z + 1.0) < 0.49) return false; // arch west pillar
  if ((x - 63.4) * (x - 63.4) + (z + 1.0) * (z + 1.0) < 0.49) return false; // arch east pillar
  if ((x - 62.0) * (x - 62.0) + (z - 1.0) * (z - 1.0) < 0.36) return false; // tripod lantern
  if ((x - 57.2) * (x - 57.2) + (z + 8.6) * (z + 8.6) < 1.0) return false; // ancient well
  if (x > 70.5 && Math.abs(z) < 22) return false; // East alluvial river

  // Dynamic rockslide barricade on ring_nw
  if (state?.incident?.type === 'rockslide') {
    const dx = x - ROCKSLIDE_BLOCK.x, dz = z - ROCKSLIDE_BLOCK.z;
    if (dx * dx + dz * dz < ROCKSLIDE_RAD_SQ) return false;
  }
  return true;
}

export function getBiomeAt(x, z) {
  let best = BIOMES[0], bestDSq = Infinity;
  for (let i = 0; i < BIOMES.length; i++) {
    const b = BIOMES[i];
    const dx = x - b.x, dz = z - b.z;
    const dSq = dx * dx + dz * dz;
    if (dSq <= BIOME_RAD_SQ[i]) return b;
    if (dSq < bestDSq) { bestDSq = dSq; best = b; }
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
    const dx = x - h.x, dz = z - h.z;
    const r = state ? hazardRadius(state, h) : h.radius;
    if (dx * dx + dz * dz <= r * r) {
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
      const r = b.radius ?? 8.0;
      const dx = x - b.x, dz = z - b.z;
      if (dx * dx + dz * dz <= r * r) {
        inBeacon = true;
        break;
      }
    }
  }
  return { biome, speedMult, energyMult, hazard, inBeacon };
}

export const NAV_WAYPOINTS = [
  // Camp hub & exits
  { id: 'camp_center', x: 0.8, z: 5.8 },
  { id: 'camp_n', x: 1.5, z: -7.5 },
  { id: 'camp_n_exit', x: -2, z: -13 },
  { id: 'camp_w', x: -10, z: -2 },
  { id: 'camp_w_exit', x: -15, z: -2 },
  { id: 'camp_s', x: -7.5, z: 10.5 },
  { id: 'camp_se', x: 6.0, z: 10.5 },
  { id: 'camp_s_exit', x: 3, z: 19 },
  { id: 'camp_e_exit', x: 7.5, z: 12.5 },

  // Spokes
  { id: 'spoke_n1', x: 0, z: -25 },
  { id: 'spoke_n2', x: 0, z: -39 },
  { id: 'spoke_w1', x: -28, z: 0 },
  { id: 'spoke_w2', x: -42, z: 0 },
  { id: 'spoke_s1', x: 0, z: 30 },
  { id: 'spoke_s2', x: 0, z: 42 },
  { id: 'spoke_e1', x: 14, z: 21.5 },
  { id: 'spoke_e2', x: 26, z: 23.5 },
  { id: 'spoke_e3', x: 40, z: 22 },
  { id: 'spoke_e4', x: 54, z: 17 },

  // Deep forest
  { id: 'forest_s', x: 0, z: -50 },
  { id: 'forest_e', x: 6, z: -58 },
  { id: 'forest_n', x: 0.5, z: -64 },
  { id: 'forest_nw', x: -6, z: -52 },
  { id: 'forest_ne', x: 6, z: -52 },

  // Rocky gorge
  { id: 'gorge_e', x: -51, z: 0 },
  { id: 'gorge_n', x: -58, z: -5.5 },
  { id: 'gorge_s', x: -58, z: 6 },
  { id: 'gorge_w', x: -63.5, z: -1 },
  { id: 'gorge_nw', x: -53, z: -6 },
  { id: 'gorge_sw', x: -53, z: 7 },

  // Reed marsh
  { id: 'marsh_n', x: 0, z: 50 },
  { id: 'marsh_e', x: 5.5, z: 58 },
  { id: 'marsh_w', x: -5.5, z: 58 },
  { id: 'marsh_sw', x: -6, z: 53 },
  { id: 'marsh_se', x: 6, z: 53 },

  // Ancient ruins
  { id: 'ruins_s_entry', x: 62, z: 12 },
  { id: 'ruins_s', x: 62, z: 7 },
  { id: 'ruins_e', x: 67, z: 0 },
  { id: 'ruins_w', x: 56.5, z: 0 },
  { id: 'ruins_n', x: 62, z: -6 },
  { id: 'ruins_ne', x: 55, z: -7 },

  // Outer ring midpoints
  { id: 'ring_nw1', x: -15, z: -47 },
  { id: 'ring_nw2', x: -28, z: -45 },
  { id: 'ring_nw3', x: -41, z: -41 },
  { id: 'ring_nw4', x: -46, z: -27 },
  { id: 'ring_nw5', x: -50, z: -13 },
  { id: 'ring_sw1', x: -50, z: 14 },
  { id: 'ring_sw2', x: -46, z: 27 },
  { id: 'ring_sw3', x: -41, z: 41 },
  { id: 'ring_sw4', x: -27, z: 46 },
  { id: 'ring_sw5', x: -13, z: 48 },
  { id: 'ring_se1', x: 14, z: 48 },
  { id: 'ring_se2', x: 30, z: 45 },
  { id: 'ring_se3', x: 45, z: 40 },
  { id: 'ring_se4', x: 56, z: 28 },
  { id: 'ring_ne1', x: 51, z: -14 },
  { id: 'ring_ne2', x: 47, z: -28 },
  { id: 'ring_ne3', x: 41, z: -41 },
  { id: 'ring_ne4', x: 27, z: -46 },
  { id: 'ring_ne5', x: 13, z: -48 },
];

const NAV_BY_ID = Object.fromEntries(NAV_WAYPOINTS.map(w => [w.id, w]));
const NAV_EDGES = [
  ['camp_center', 'camp_n'], ['camp_center', 'camp_w'], ['camp_center', 'camp_s'], ['camp_center', 'camp_se'], ['camp_center', 'camp_e_exit'],
  ['camp_n', 'camp_n_exit'], ['camp_w', 'camp_w_exit'], ['camp_s', 'camp_s_exit'], ['camp_se', 'camp_s_exit'], ['camp_se', 'camp_e_exit'],
  ['camp_n', 'camp_w'], ['camp_w', 'camp_s'], ['camp_n', 'camp_e_exit'], ['camp_s', 'camp_se'],

  ['camp_n_exit', 'spoke_n1'], ['spoke_n1', 'spoke_n2'], ['spoke_n2', 'forest_s'],
  ['camp_w_exit', 'spoke_w1'], ['spoke_w1', 'spoke_w2'], ['spoke_w2', 'gorge_e'],
  ['camp_s_exit', 'spoke_s1'], ['spoke_s1', 'spoke_s2'], ['spoke_s2', 'marsh_n'],
  ['camp_e_exit', 'spoke_e1'], ['spoke_e1', 'spoke_e2'], ['spoke_e2', 'spoke_e3'], ['spoke_e3', 'spoke_e4'], ['spoke_e4', 'ruins_s_entry'], ['ruins_s_entry', 'ruins_s'],

  ['forest_s', 'forest_e'], ['forest_s', 'forest_nw'], ['forest_s', 'forest_ne'], ['forest_e', 'forest_n'],
  ['gorge_e', 'gorge_n'], ['gorge_e', 'gorge_s'], ['gorge_n', 'gorge_w'], ['gorge_s', 'gorge_w'], ['gorge_n', 'gorge_nw'], ['gorge_s', 'gorge_sw'],
  ['marsh_n', 'marsh_e'], ['marsh_n', 'marsh_w'], ['marsh_n', 'marsh_sw'], ['marsh_n', 'marsh_se'],
  ['ruins_s', 'ruins_e'], ['ruins_s', 'ruins_w'], ['ruins_e', 'ruins_n'], ['ruins_w', 'ruins_n'], ['ruins_n', 'ruins_ne'],

  ['forest_nw', 'ring_nw1'], ['ring_nw1', 'ring_nw2'], ['ring_nw2', 'ring_nw3'], ['ring_nw3', 'ring_nw4'], ['ring_nw4', 'ring_nw5'], ['ring_nw5', 'gorge_nw'],
  ['gorge_sw', 'ring_sw1'], ['ring_sw1', 'ring_sw2'], ['ring_sw2', 'ring_sw3'], ['ring_sw3', 'ring_sw4'], ['ring_sw4', 'ring_sw5'], ['ring_sw5', 'marsh_sw'],
  ['marsh_se', 'ring_se1'], ['ring_se1', 'ring_se2'], ['ring_se2', 'ring_se3'], ['ring_se3', 'ring_se4'], ['ring_se4', 'ruins_s_entry'],
  ['ruins_ne', 'ring_ne1'], ['ring_ne1', 'ring_ne2'], ['ring_ne2', 'ring_ne3'], ['ring_ne3', 'ring_ne4'], ['ring_ne4', 'ring_ne5'], ['ring_ne5', 'forest_ne'],
];

const WP_COUNT = NAV_WAYPOINTS.length;
const WP_INDEX_BY_ID = Object.fromEntries(NAV_WAYPOINTS.map((w, i) => [w.id, i]));
const WP_STATIC_WALKABLE = NAV_WAYPOINTS.map(w => canWalk(w.x, w.z, null));
const WP_ROCKSLIDE_BLOCKED = NAV_WAYPOINTS.map(w => {
  const dx = w.x - ROCKSLIDE_BLOCK.x, dz = w.z - ROCKSLIDE_BLOCK.z;
  return dx * dx + dz * dz < ROCKSLIDE_RAD_SQ;
});

const ADJ_IDX = Array.from({ length: WP_COUNT }, () => []);
for (const [a, b] of NAV_EDGES) {
  const ia = WP_INDEX_BY_ID[a], ib = WP_INDEX_BY_ID[b];
  const wa = NAV_WAYPOINTS[ia], wb = NAV_WAYPOINTS[ib];
  const d = Math.hypot(wa.x - wb.x, wa.z - wb.z);
  const mx = (wa.x + wb.x) * 0.5, mz = (wa.z + wb.z) * 0.5;
  const rdx = mx - ROCKSLIDE_BLOCK.x, rdz = mz - ROCKSLIDE_BLOCK.z;
  const rockslideBlockedMid = rdx * rdx + rdz * rdz < ROCKSLIDE_RAD_SQ;
  ADJ_IDX[ia].push({ idx: ib, cost: d, rockslideBlockedMid });
  ADJ_IDX[ib].push({ idx: ia, cost: d, rockslideBlockedMid });
}

const dDist = new Float64Array(WP_COUNT);
const dPrev = new Int16Array(WP_COUNT);
const dVisited = new Uint8Array(WP_COUNT);

function wpWalkable(idx, isRockslide) {
  return WP_STATIC_WALKABLE[idx] && !(isRockslide && WP_ROCKSLIDE_BLOCKED[idx]);
}

function lineWalkable(ax, az, bx, bz, state, steps = 8) {
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!canWalk(ax + (bx - ax) * t, az + (bz - az) * t, state)) return false;
  }
  return true;
}

function nearestWaypointIdx(x, z, isRockslide) {
  let best = 0, bestDSq = Infinity;
  for (let i = 0; i < WP_COUNT; i++) {
    if (!wpWalkable(i, isRockslide)) continue;
    const w = NAV_WAYPOINTS[i];
    const dx = x - w.x, dz = z - w.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDSq) { bestDSq = dSq; best = i; }
  }
  return best;
}

export function findPath(state, fromX, fromZ, toX, toZ) {
  const dx = toX - fromX, dz = toZ - fromZ;
  if (dx * dx + dz * dz < 324 && lineWalkable(fromX, fromZ, toX, toZ, state, 16)) {
    return [{ x: toX, z: toZ }];
  }
  const isRockslide = state?.incident?.type === 'rockslide';
  const startIdx = nearestWaypointIdx(fromX, fromZ, isRockslide);
  const endIdx = nearestWaypointIdx(toX, toZ, isRockslide);
  if (startIdx === endIdx) return [{ x: toX, z: toZ }];

  dDist.fill(Infinity);
  dPrev.fill(-1);
  dVisited.fill(0);
  dDist[startIdx] = 0;

  const beacons = state?.beacons;
  const hasBeacons = Boolean(beacons?.length);

  for (let iter = 0; iter < WP_COUNT; iter++) {
    let curIdx = -1, curD = Infinity;
    for (let i = 0; i < WP_COUNT; i++) {
      if (!dVisited[i] && dDist[i] < curD) { curD = dDist[i]; curIdx = i; }
    }
    if (curIdx === -1 || curD === Infinity || curIdx === endIdx) break;
    dVisited[curIdx] = 1;
    const edges = ADJ_IDX[curIdx];
    for (let e = 0; e < edges.length; e++) {
      const edge = edges[e];
      const nextIdx = edge.idx;
      if (dVisited[nextIdx] || !wpWalkable(nextIdx, isRockslide)) continue;
      if (isRockslide && edge.rockslideBlockedMid) continue;
      let cost = edge.cost;
      if (hasBeacons) {
        const nextWp = NAV_WAYPOINTS[nextIdx];
        for (let b = 0; b < beacons.length; b++) {
          const beacon = beacons[b];
          const r = beacon.radius ?? 8.0;
          const bdx = nextWp.x - beacon.x, bdz = nextWp.z - beacon.z;
          if (bdx * bdx + bdz * bdz <= r * r) cost += 65;
        }
      }
      const alt = curD + cost;
      if (alt < dDist[nextIdx]) {
        dDist[nextIdx] = alt;
        dPrev[nextIdx] = curIdx;
      }
    }
  }

  const chain = [];
  if (dPrev[endIdx] !== -1 || endIdx === startIdx) {
    let c = endIdx;
    while (c !== -1) {
      const wp = NAV_WAYPOINTS[c];
      chain.push({ x: wp.x, z: wp.z });
      c = dPrev[c];
    }
    chain.reverse();
  }
  chain.push({ x: toX, z: toZ });
  if (chain.length > 2) {
    const fdx = chain[0].x - fromX, fdz = chain[0].z - fromZ;
    if (fdx * fdx + fdz * fdz < 3.24) chain.shift();
  }
  return chain;
}

// =====================================================================
// RL AGENT + SIMULATION
// =====================================================================

export const ACTION_LABELS = {
  gather_water: 'Lấy nước',
  gather_food: 'Hái quả / thức ăn',
  gather_wood: 'Lấy gỗ',
  gather_coal: 'Khai thác đá & than',
  gather_marsh: 'Ra đầm lầy (cá & lau)',
  explore_ruins: 'Tìm thảo dược / cổ vật',
  deliver: 'Mang đồ về kho',
  eat_drink_rest: 'Ăn uống & sưởi ấm',
  build_or_garden: 'Dựng trú / bếp đá / vườn',
  assist_ally: 'Hỗ trợ đồng đội',
};

const TIME_LABELS = { day: 'Ban ngày', night: 'Ban đêm', storm: 'Bão lớn', fog: 'Sương mù', drought: 'Hạn hán', rockslide: 'Đá lở' };
const VITAL_LABELS = { crit: 'Nguy kịch', low: 'Mệt / đói', ok: 'Khỏe' };
const STOCK_LABELS = { water: 'Thiếu nước', food: 'Thiếu ăn', shelter: 'Cần dựng trú', wood: 'Thiếu gỗ', coal: 'Thiếu than', balanced: 'Kho ổn' };

export const INCIDENT_DEFS = {
  none: { type: 'none', name: 'Trời yên', duration: 0 },
  storm: { type: 'storm', name: 'Đêm Bão Lớn', duration: DAY_SECONDS * 0.18 },
  fog: { type: 'fog', name: 'Sương Mù Dày', duration: DAY_SECONDS * 0.22 },
  drought: { type: 'drought', name: 'Hạn Hán', duration: DAY_SECONDS * 0.28 },
  rockslide: { type: 'rockslide', name: 'Đá Lở Chặn Đường', duration: DAY_SECONDS * 0.26 },
};
const INCIDENT_TYPES = ['storm', 'fog', 'drought', 'rockslide'];
/** Time between incidents (game seconds, 1 game day = 1440). */
const INCIDENT_FIRST_DELAY = DAY_SECONDS * 0.25;
const INCIDENT_GAP = DAY_SECONDS * 0.35;

/** Reward / penalty values in one place so the balance is easy to tune. */
export const REWARDS = {
  exhausted: -45, // energy reached 0 outside
  rockslideHit: -20, // caught near the rockslide
  timeout: -10, // spent 48 s on a task without finishing
  nodeEmpty: -6, // walked to a resource that ran out
  buildNothing: -5, // tried to build without materials / nothing left to build
  restWhenHealthy: -4, // wasted time resting while fine
  restNoFood: -5, // went to eat but its own store had nothing to eat / drink
  hoarding: -6, // delivering to a full personal stock (>= STOCK_FULL)
  surplus: -2, // delivering something the character already has plenty of (>= 14)
  fixesNeed: 4, // delivering exactly what the character is short of
  hazardPerSec: 2.0, // standing in a danger zone (x1.6 at night / bad weather)
  beaconPerSec: 3.0, // inside an admin warning beacon
  coldPerSec: 1.2, // freezing (warmth < 22) during a storm or at night
  starvingPerSec: 1.5, // hunger or thirst at 0
  noFuelNight: -14, // no wood / coal to burn for the night
  weakAtDawn: -10, // starts a new day weak, hungry or thirsty
  healthyAtDawn: 8,
  incidentSurvived: 12,
  incidentSurvivedWeak: 2,
};

/** How strongly one player 👍 / ⚠️ moves a Q-value (feedback ±15 × weight). */
export const FEEDBACK_WEIGHT = 0.35;
/** Needs, warmth and upkeep: what each character uses up, so every resource keeps mattering. */
export const ECONOMY = {
  hungerPerDay: 80, // hunger lost per game day (one meal = mealFood)
  thirstPerDay: 105,
  mealFood: 40,
  mealWater: 45,
  dayChill: 0.55, // warmth lost per second away from a lit fire, daytime
  nightChill: 0.6, // x (0.4 + biome nightDanger) at night
  fogChill: 0.2, // extra in fog
  stormChill: 0.92,
  campChill: 0.25, // the lake camp is sheltered from the wind
  warmthPerWood: 50, // warmth one wood gives at the camp fire (coal = coalWood woods)
  coalWood: 3,
  outpostFireMult: 0.35, // outpost fires are free but weaker
  relicWearDays: 2, // one relic (tool) wears out every N days
  shelterDecay: 8, // % lost each night (storm: x2)
  spoilAbove: 12, // food above this spoils by spoilRate each dawn
  spoilRate: 0.25,
};
const fuelUnits = s => (s.wood || 0) + (s.coal || 0) * ECONOMY.coalWood;

/** At this much of one resource the character stops gathering it. */
export const STOCK_FULL = 20;

/**
 * Danger zones grow at night and during matching incidents, so they really matter.
 * Returns the current radius of a hazard.
 */
const HAZARD_GROWTH = {
  bramble_hazard: { storm: 2.2 },
  rockslide_hazard: { rockslide: 2.4, storm: 1.5 },
  mud_hazard: { storm: 2.0, fog: 1.5 },
  ruins_mist_hazard: { fog: 2.4, storm: 1.4 },
};
export function hazardRadius(state, hazard) {
  let scale = 1;
  const inc = state?.incident?.type;
  if (inc && HAZARD_GROWTH[hazard.id]?.[inc]) scale = HAZARD_GROWTH[hazard.id][inc];
  if (state && daylightAt(state.time) < 0.18) scale *= 1.3;
  return hazard.radius * scale;
}

export function gameClock(seconds) {
  const minutes = (6 * 60 + Math.floor(seconds)) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
export function daylightAt(seconds) {
  return Math.max(0, Math.sin((seconds / DAY_SECONDS) * Math.PI * 2));
}

function createAgentMemory(name) {
  return { name, q: {}, updates: 0, totalReward: 0, recentRewards: [], epsilon: 0.38, alpha: 0.28, gamma: 0.88, lessons: [] };
}

function encodeState(state, npc) {
  const vital = npc.energy < 28 || npc.hunger < 30 || npc.thirst < 30 || npc.warmth < 28 ? 'crit' : npc.energy < 58 || npc.hunger < 55 || npc.thirst < 55 || npc.warmth < 55 ? 'low' : 'ok';
  const incType = state.incident?.type && state.incident.type !== 'none' ? state.incident.type : daylightAt(state.time) < 0.18 ? 'night' : 'day';
  // Each character only looks at its OWN stock.
  const s = npc.stock;
  let stockNeed = 'balanced';
  if (s.water < 3) stockNeed = 'water';
  else if (s.food < 3) stockNeed = 'food';
  else if (fuelUnits(s) < 5) stockNeed = 'wood';
  else if (npc.shelter < 100 && (s.wood >= 4 || s.reeds >= 3)) stockNeed = 'shelter';
  else if (s.coal < 2) stockNeed = 'coal';
  const loc = Math.hypot(npc.x, npc.z) < 15 ? 'camp' : 'outer';
  const ally = state.npcs.some(o => o !== npc && o.energy < 30) ? 'ally' : 'solo';
  return `${vital}|${incType}|${stockNeed}|${loc}|${ally}`;
}

export function describeState(stateKey) {
  if (!stateKey) return 'Chưa quan sát';
  const [vital, timeInc, stockNeed, loc, ally] = stateKey.split('|');
  const parts = [VITAL_LABELS[vital] || vital, TIME_LABELS[timeInc] || timeInc, STOCK_LABELS[stockNeed] || stockNeed, loc === 'camp' ? 'Gần trại' : 'Ngoài vùng xa'];
  if (ally === 'ally') parts.push('Đồng đội yếu');
  return parts.join(' · ');
}

function getValidActions(state, npc) {
  if (npc.carry) return (npc.energy < 20 || npc.warmth < 20) ? ['eat_drink_rest', 'deliver'] : ['deliver'];
  const actions = ['eat_drink_rest'];
  const byId = id => state.nodes.find(n => n.id === id);
  const s = npc.stock;
  // A full store is not worth another trip: those gather actions are off until it drops.
  const room = key => (s[key] ?? 0) < STOCK_FULL;
  if (byId('camp_water')?.amount > 0 && room('water')) actions.push('gather_water');
  if ((byId('camp_food')?.amount > 0 || byId('marsh_catch')?.amount > 0) && room('food')) actions.push('gather_food');
  if ((byId('camp_wood')?.amount > 0 || byId('deep_wood')?.amount > 0) && room('wood')) actions.push('gather_wood');
  if (byId('gorge_coal')?.amount > 0 && room('coal')) actions.push('gather_coal');
  if (byId('marsh_catch')?.amount > 0 && (room('reeds') || room('food'))) actions.push('gather_marsh');
  if (byId('forest_herbs')?.amount > 0 || byId('ruins_relics')?.amount > 0) actions.push('explore_ruins');
  const canBuild = (npc.shelter < 100 && (s.wood >= 4 || s.reeds >= 3)) ||
    (!npc.hasGarden && s.wood >= 2 && s.food >= 3 && npc.shelter >= 35) ||
    (!npc.hasHearth && s.coal >= 4);
  if (canBuild) actions.push('build_or_garden');
  if (state.npcs.some(o => o !== npc && o.energy < 35)) actions.push('assist_ally');
  return actions;
}

function selectAction(agent, stateKey, validActions) {
  agent.epsilon = Math.max(0.06, 0.38 * Math.pow(0.988, agent.updates));
  const scored = validActions.map(action => ({ action, label: ACTION_LABELS[action] || action, q: agent.q[stateKey]?.[action] ?? 0 }));
  scored.sort((a, b) => b.q - a.q);
  let chosen = scored[0]?.action ?? 'eat_drink_rest';
  if (validActions.length > 1 && Math.random() < agent.epsilon) {
    chosen = validActions[Math.floor(Math.random() * validActions.length)];
  } else {
    const topQ = scored[0]?.q ?? 0;
    const ties = scored.filter(item => Math.abs(item.q - topQ) < 0.05);
    if (ties.length > 1) chosen = ties[Math.floor(Math.random() * ties.length)].action;
  }
  return { action: chosen, topChoices: scored.slice(0, 3) };
}

function recordLesson(agent, day, stateKey, action, reward, reason = '') {
  const actLabel = ACTION_LABELS[action] || action;
  const [, timeInc] = (stateKey || '').split('|');
  const ctx = TIME_LABELS[timeInc] || 'Trại';
  const sign = reward >= 0 ? `+${Math.round(reward)}` : `${Math.round(reward)}`;
  const text = reason ? `Ngày ${day}: ${reason} (${sign})` : reward >= 0 ? `Ngày ${day}: ${actLabel} khi ${ctx.toLowerCase()} hiệu quả (${sign})` : `Ngày ${day}: Tránh ${actLabel.toLowerCase()} khi ${ctx.toLowerCase()} (${sign})`;
  agent.lessons = [text, ...agent.lessons.filter(x => x !== text)].slice(0, 5);
}

function learnTransition(agent, prevKey, action, reward, nextKey, nextValid, day, reason = '') {
  if (!prevKey || !action || !Number.isFinite(reward)) return;
  if (!agent.q[prevKey]) agent.q[prevKey] = {};
  let maxNextQ = 0;
  if (nextValid?.length) {
    maxNextQ = Math.max(...nextValid.map(a => agent.q[nextKey]?.[a] ?? 0));
  }
  const oldQ = agent.q[prevKey][action] ?? 0;
  const nextQ = Math.max(-120, Math.min(120, oldQ + agent.alpha * (reward + agent.gamma * maxNextQ - oldQ)));
  agent.q[prevKey][action] = Number(nextQ.toFixed(3));
  agent.updates++;
  agent.totalReward = Number((agent.totalReward + reward).toFixed(2));
  agent.recentRewards.push(reward);
  if (agent.recentRewards.length > 25) agent.recentRewards.shift();
  if (Math.abs(reward) >= 8 || reason) recordLesson(agent, day, prevKey, action, reward, reason);
}

export function rollingAverageReward(agent) {
  if (!agent?.recentRewards?.length) return 0;
  return agent.recentRewards.reduce((a, b) => a + b, 0) / agent.recentRewards.length;
}

const SPAWN = [[6.65, -11.8], [6.7, 12.8], [-14.7, 10.9], [-15.25, -7.6]];
const CAMP_SLOTS = [
  { x: -2.0, z: 5.0 },
  { x: 0.5, z: 5.5 },
  { x: 3.1, z: 4.6 },
  { x: 1.9, z: 1.9 },
];
const NAMES = ['An Kha', 'Phúc', 'Lành', 'Mộc'];
const SKILLS = ['support', 'water', 'food', 'wood'];
const PRIORITIES = {
  balanced: { water: 1, food: 1, wood: 1, coal: 1 },
  water: { water: 1.8, food: 1, wood: 1, coal: 1 },
  food: { water: 1, food: 1.8, wood: 1, coal: 1 },
  shelter: { water: 1, food: 1, wood: 1.8, coal: 1.2 },
  coal: { water: 1, food: 1, wood: 1.1, coal: 1.9 },
};
const clamp = v => Math.max(0, Math.min(100, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Number of character looks baked into the 3D model (An Kha, Phúc, Lành, Mộc). */
export const LOOK_COUNT = 4;
/** Ids below this belong to the 4 village NPCs; player agents get ids from here up. */
export const FIRST_PLAYER_NPC_ID = 100;

function makeNpc({ id, name, skill, look, x, z, ownerId = null }) {
  return {
    id, name, skill, look, ownerId, spawnX: x, spawnZ: z, x, z,
    heading: Math.atan2(2.85 - z, -1 - x), moveSpeed: 0,
    hunger: 88, thirst: 88, energy: 92, warmth: 92, carry: null, carryAmount: 0,
    task: null, action: null, path: [], targetKey: '', phase: 'idle', work: 0, recover: 0, actionElapsed: 0, repathCooldown: 0,
    activity: 'Ở trại', currentBiome: 'lake_camp', rl: createAgentMemory(name),
    pendingReward: 0, pendingReason: '', lastStateKey: null, lastAction: null, topChoices: [],
    // Personal belongings: every character lives from its own stock and builds its own camp.
    stock: newStock(), shelter: 0, hasGarden: false, hasHearth: false, toolBonus: 1,
  };
}

export const STOCK_KEYS = ['water', 'food', 'wood', 'coal', 'reeds', 'herbs', 'relics'];
function newStock() {
  return { water: 4, food: 4, wood: 2, coal: 0, reeds: 0, herbs: 0, relics: 0 };
}

export function findNpc(state, id) {
  return state.npcs.find(n => n.id === id) || null;
}

/** Picks a walkable spot around the camp for a new player agent. */
function playerSpawn(state, id) {
  for (let k = 0; k < 24; k++) {
    const a = id * 2.39996 + k * 0.7;
    const r = 6 + (k % 4) * 1.5;
    const x = Math.cos(a) * r, z = 4 + Math.sin(a) * r;
    if (canWalk(x, z, state)) return { x, z };
  }
  return { x: 0.8, z: 5.8 };
}

/**
 * Adds the agent that belongs to a player account (or returns the existing one).
 * Each account owns exactly one agent; it stays in the world while the player is offline.
 */
export function addPlayerAgent(state, ownerId, name) {
  const existing = state.npcs.find(n => n.ownerId === ownerId);
  if (existing) return existing;
  const id = Math.max(FIRST_PLAYER_NPC_ID, state.nextNpcId || FIRST_PLAYER_NPC_ID);
  state.nextNpcId = id + 1;
  const look = id % LOOK_COUNT;
  const spot = playerSpawn(state, id);
  const npc = makeNpc({ id, name, skill: SKILLS[look], look, x: spot.x, z: spot.z, ownerId });
  state.npcs.push(npc);
  log(state, `${name} gia nhập trại.`);
  return npc;
}

/**
 * New round: fresh world, village NPCs reset, player agents come back to camp.
 * Player agents always keep what they learned; village NPCs keep it only if asked.
 */
export function startNewRound(prev, { keepVillagerMemory = false } = {}) {
  const next = createGame(false);
  next.nextNpcId = prev.nextNpcId;
  if (keepVillagerMemory) {
    for (const npc of next.npcs) {
      const old = findNpc(prev, npc.id);
      if (old) npc.rl = old.rl;
    }
  }
  for (const old of prev.npcs) {
    if (old.ownerId == null) continue;
    const npc = makeNpc({ id: old.id, name: old.name, skill: old.skill, look: old.look, x: old.spawnX, z: old.spawnZ, ownerId: old.ownerId });
    npc.rl = old.rl;
    next.npcs.push(npc);
  }
  return next;
}

export function createGame(controlled = false) {
  return {
    time: 85,
    day: 1,
    priority: 'balanced',
    controlled,
    speed: 1,
    finished: false,
    outcome: '',
    milestone7: false,
    exhaustions: 0,
    lastIncident: 'none',
    incident: { type: 'none', name: 'Trời yên', remaining: 0, cooldown: INCIDENT_FIRST_DELAY },
    beacons: [],
    nodes: NODES.map(n => ({ ...n })),
    nextNpcId: FIRST_PLAYER_NPC_ID,
    npcs: NAMES.map((name, i) => makeNpc({ id: i, name, skill: SKILLS[i], look: i, x: SPAWN[i][0], z: SPAWN[i][1] })),
    log: ['Ngày 1 · Mô hình 3D 5 vùng khởi động với Reinforcement Learning cho từng nhân vật.'],
  };
}

export function hydrateGame(saved, defaultControlled = false) {
  if (!saved || !Array.isArray(saved.npcs) || saved.npcs.length < NAMES.length) return null;
  const fresh = createGame(defaultControlled);
  const restoreRl = (name, old) => old.rl && typeof old.rl === 'object'
    ? { ...createAgentMemory(name), ...old.rl, recentRewards: (old.rl.recentRewards || []).slice(-25), lessons: (old.rl.lessons || []).slice(0, 5) }
    : createAgentMemory(name);
  const transient = { path: [], targetKey: '', repathCooldown: 0, moveSpeed: 0 };
  // Personal stock: keep valid numbers only (older saves had one shared camp stock).
  const restoreOwn = old => {
    const stock = newStock();
    for (const k of STOCK_KEYS) if (Number.isFinite(old?.stock?.[k])) stock[k] = Math.max(0, old.stock[k]);
    return {
      stock,
      shelter: Number.isFinite(old?.shelter) ? old.shelter : 0,
      hasGarden: old?.hasGarden === true,
      hasHearth: old?.hasHearth === true,
      toolBonus: Number.isFinite(old?.toolBonus) ? old.toolBonus : 1,
    };
  };
  // Saves from before accounts existed have villagers at index 0-3 without ids beyond that.
  const savedVillager = i => saved.npcs.find(n => n.id === i && n.ownerId == null) || saved.npcs[i] || {};
  const players = saved.npcs
    .filter(n => n && n.ownerId != null && Number.isInteger(n.id))
    .map(old => {
      const base = makeNpc({ id: old.id, name: old.name, skill: old.skill, look: old.look ?? old.id % LOOK_COUNT, x: old.spawnX ?? 0.8, z: old.spawnZ ?? 5.8, ownerId: old.ownerId });
      return { ...base, ...old, ...transient, ...restoreOwn(old), rl: restoreRl(base.name, old) };
    });
  const maxPlayerId = players.reduce((m, n) => Math.max(m, n.id + 1), FIRST_PLAYER_NPC_ID);
  const hydrated = {
    ...fresh,
    ...saved,
    controlled: typeof saved.controlled === 'boolean' ? saved.controlled : defaultControlled,
    speed: 1,
    incident: { ...fresh.incident, ...(saved.incident || {}) },
    beacons: Array.isArray(saved.beacons) ? saved.beacons : [],
    nodes: fresh.nodes.map(base => {
      const old = Array.isArray(saved.nodes) ? saved.nodes.find(n => n.id === base.id) : null;
      return old ? { ...base, amount: old.amount ?? base.amount } : base;
    }),
    nextNpcId: Math.max(maxPlayerId, Number.isInteger(saved.nextNpcId) ? saved.nextNpcId : 0),
    npcs: [
      ...fresh.npcs.map((base, i) => {
        const old = savedVillager(i);
        return { ...base, ...old, ...transient, ...restoreOwn(old), id: i, name: base.name, skill: base.skill, look: base.look, ownerId: null, spawnX: base.spawnX, spawnZ: base.spawnZ, rl: restoreRl(base.name, old) };
      }),
      ...players,
    ],
  };
  // Drop the old shared-camp fields.
  for (const k of ['stock', 'shelter', 'gardenReady', 'stoneHearth', 'toolBonus', 'nextIncidentIndex']) delete hydrated[k];
  return hydrated;
}

export function log(state, message) {
  state.log.unshift(`Ngày ${state.day} · ${message}`);
  state.log.length = Math.min(state.log.length, 14);
}
export function setPriority(state, p) { if (!PRIORITIES[p]) return false; state.priority = p; return true; }
export function setSpeed(state, s) { state.speed = [1, 4, 10, 20].includes(s) ? s : 1; return state.speed; }

export function triggerIncident(state, type, duration) {
  const def = INCIDENT_DEFS[type] || INCIDENT_DEFS.none;
  const prevType = state.incident?.type || 'none';
  state.incident = { type: def.type, name: def.name, remaining: duration ?? def.duration, cooldown: INCIDENT_GAP };
  if (def.type === 'none') {
    if (prevType === 'drought') {
      const sp = state.nodes.find(n => n.id === 'camp_water');
      if (sp) sp.amount = sp.maximum;
    }
    if (prevType !== 'none') log(state, `Biến cố ${INCIDENT_DEFS[prevType]?.name || prevType} đã kết thúc.`);
    for (const npc of state.npcs) npc.path = [];
    return state.incident;
  }
  state.lastIncident = def.type;
  log(state, `Biến cố: ${def.name}!`);
  if (def.type === 'drought') {
    const sp = state.nodes.find(n => n.id === 'camp_water');
    if (sp) sp.amount = Math.min(sp.amount, 5);
  }
  if (def.type === 'rockslide') {
    for (const npc of state.npcs) {
      npc.path = [];
      if (Math.hypot(npc.x - ROCKSLIDE_BLOCK.x, npc.z - ROCKSLIDE_BLOCK.z) < ROCKSLIDE_BLOCK.radius + 1) {
        npc.x = -28; npc.z = -45;
        npc.pendingReward += REWARDS.rockslideHit; npc.pendingReason = 'Gặp đá lở trên đường vòng';
        npc.energy = clamp(npc.energy - 15);
      }
    }
  }
  if (def.type === 'storm') {
    for (const npc of state.npcs) if (!npc.carry && npc.phase !== 'work') {
      npc.task = null; npc.action = null; npc.path = []; npc.targetKey = ''; npc.actionElapsed = 0; npc.pendingReward = 0; npc.pendingReason = '';
    }
  }
  return state.incident;
}

export function toggleBeacon(state, x, z, label = 'Biển cảnh báo') {
  const idx = state.beacons.findIndex(b => Math.hypot(b.x - x, b.z - z) < 7);
  if (idx >= 0) {
    state.beacons.splice(idx, 1);
    for (const n of state.npcs) n.path = [];
    return false;
  }
  if (state.beacons.length >= 6) state.beacons.shift();
  const biome = getBiomeAt(x, z);
  state.beacons.push({ id: `b_${Date.now()}`, x, z, radius: 8.0, biomeId: biome.id, label });
  log(state, `Đặt ${label} tại ${biome.name}.`);
  for (const n of state.npcs) n.path = [];
  return true;
}

/** The situation key the character is in right now (what Q-values it would look up). */
export function currentStateKey(state, npc) {
  return encodeState(state, npc);
}

/** Q-values of every action in the character's current situation (for the UI). */
export function currentQRow(state, npc) {
  const row = npc.rl.q[encodeState(state, npc)] || {};
  return Object.fromEntries(Object.keys(ACTION_LABELS).map(a => [a, row[a] ?? 0]));
}

/**
 * Player feedback: praise (+) or warn (−) about doing `action` in the character's CURRENT situation.
 * The player picks the action, so it no longer has to be the one the character just did.
 * Feedback shapes the Q-table only; it is not counted in the character's own reward stats.
 */
export function giveFeedback(state, npcId, delta, action) {
  const npc = findNpc(state, npcId);
  if (!npc || !Object.hasOwn(ACTION_LABELS, action)) return false;
  const agent = npc.rl;
  const key = encodeState(state, npc);
  if (!agent.q[key]) agent.q[key] = {};
  const oldQ = agent.q[key][action] ?? 0;
  agent.q[key][action] = Number(Math.max(-120, Math.min(120, oldQ + delta * FEEDBACK_WEIGHT)).toFixed(3));
  const verb = delta >= 0 ? 'Người chơi khen' : 'Người chơi nhắc';
  const ctx = (TIME_LABELS[key.split('|')[1]] || '').toLowerCase();
  recordLesson(agent, state.day, key, action, delta, `${verb} "${ACTION_LABELS[action]}" khi ${ctx}`);
  return true;
}

export function resetRL(state) {
  for (const npc of state.npcs) {
    npc.rl = createAgentMemory(npc.name);
    npc.lastStateKey = null; npc.lastAction = null; npc.topChoices = []; npc.pendingReward = 0;
    // Drop the running task too, but keep whatever is in hand so it still gets delivered.
    if (!npc.carry) { npc.action = null; npc.task = null; npc.path = []; npc.actionElapsed = 0; }
  }
  log(state, 'Đã đặt lại trí nhớ RL của cả 4 nhân vật.');
}

function nearestHeatedSpot(npc) {
  let best = CAMP, bestD = Infinity;
  for (const spot of OUTPOST_FIRES) {
    const d = Math.hypot(npc.x - spot.x, npc.z - spot.z);
    if (d < bestD) { bestD = d; best = spot; }
  }
  return best;
}

function chooseWoodNode(state, npc) {
  const campWood = state.nodes.find(n => n.id === 'camp_wood');
  const deepWood = state.nodes.find(n => n.id === 'deep_wood');
  if (campWood?.amount > 0 && deepWood?.amount > 0) {
    if (daylightAt(state.time) < 0.2 || state.incident.type === 'storm') return campWood;
    return campWood.amount >= 6 && npc.skill === 'wood' ? deepWood : campWood;
  }
  return campWood?.amount > 0 ? campWood : deepWood;
}

function resolveActionTarget(state, npc, action) {
  const byId = id => state.nodes.find(n => n.id === id);
  switch (action) {
    case 'gather_water': return { kind: 'node', node: byId('camp_water') };
    case 'gather_food': return { kind: 'node', node: byId('camp_food')?.amount > 0 ? byId('camp_food') : byId('marsh_catch') };
    case 'gather_wood': return { kind: 'node', node: chooseWoodNode(state, npc) };
    case 'gather_coal': return { kind: 'node', node: byId('gorge_coal') };
    case 'gather_marsh': return { kind: 'node', node: byId('marsh_catch') };
    case 'explore_ruins': {
      const r = byId('ruins_relics'), h = byId('forest_herbs');
      if (r?.amount > 0 && (npc.skill === 'support' || !h?.amount)) return { kind: 'node', node: r };
      return { kind: 'node', node: h?.amount > 0 ? h : r };
    }
    case 'deliver': return { kind: 'camp', task: 'deliver' };
    case 'build_or_garden': return { kind: 'camp', task: 'build_or_garden' };
    case 'eat_drink_rest':
      if (state.incident.type === 'storm' && dist(npc, CAMP) > 25 && npc.hunger > 35 && npc.thirst > 35) return { kind: 'warm', task: 'warm_spot' };
      return { kind: 'camp', task: 'eat_drink_rest' };
    case 'assist_ally': {
      const needy = state.npcs.filter(o => o !== npc).sort((a, b) => a.energy - b.energy)[0];
      return needy && needy.energy < 40 ? { kind: 'ally', ally: needy } : { kind: 'camp', task: 'eat_drink_rest' };
    }
    default: return { kind: 'camp', task: 'eat_drink_rest' };
  }
}

function finishRLStep(state, npc, reward, reason = '') {
  if (npc.lastStateKey && npc.lastAction) {
    learnFrom(state, npc, reward, reason);
  }
  // Always end the current task, even with nothing to learn from (e.g. right after Reset RL
  // or loading an old save); otherwise the character repeats a finished task forever.
  npc.pendingReward = 0; npc.pendingReason = ''; npc.action = null; npc.task = null; npc.path = []; npc.actionElapsed = 0;
}

function learnFrom(state, npc, reward, reason) {
  const samePeers = state.npcs.filter(o => o !== npc && o.lastAction === npc.lastAction).length;
  const diversity = npc.lastAction.startsWith('gather_') && samePeers === 0 ? 2 : 0;
  const total = reward + npc.pendingReward + diversity;
  const nextKey = encodeState(state, npc);
  learnTransition(npc.rl, npc.lastStateKey, npc.lastAction, total, nextKey, getValidActions(state, npc), state.day, reason || npc.pendingReason);
}

function selectNextRLAction(state, npc) {
  const key = encodeState(state, npc);
  const valid = getValidActions(state, npc);
  const choice = selectAction(npc.rl, key, valid);
  npc.lastStateKey = key; npc.lastAction = choice.action; npc.action = choice.action;
  npc.topChoices = choice.topChoices; npc.actionElapsed = 0; npc.path = [];
  const res = resolveActionTarget(state, npc, choice.action);
  if (res.kind === 'node' && res.node) npc.task = res.node.id;
  else if (res.kind === 'ally') npc.task = `assist:${res.ally.id}`;
  else npc.task = res.task || 'eat_drink_rest';
}

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function turnToward(current, target, maxStep) {
  const diff = wrapAngle(target - current);
  if (Math.abs(diff) <= maxStep) return wrapAngle(target);
  return wrapAngle(current + Math.sign(diff) * maxStep);
}

function personalTarget(state, npc, rawTarget, isCamp = false, radius = 1.45) {
  if (isCamp) {
    // The 4 villagers have fixed seats by the fire; player agents spread out around them.
    const slot = npc.id < CAMP_SLOTS.length ? CAMP_SLOTS[npc.id] : null;
    if (slot && canWalk(slot.x, slot.z, state)) return slot;
    if (!slot) radius = 2.6 + (npc.id % 3) * 1.1;
  }
  const baseAngle = npc.id < CAMP_SLOTS.length ? npc.id * (Math.PI / 2) + 0.35 : npc.id * 2.39996;
  const offsets = [0, 0.55, -0.55, 1.1, -1.1, 1.75, -1.75, Math.PI];
  for (let k = 0; k < offsets.length; k++) {
    const a = baseAngle + offsets[k];
    const ox = rawTarget.x + Math.cos(a) * radius;
    const oz = rawTarget.z + Math.sin(a) * radius;
    if (canWalk(ox, oz, state)) return { x: ox, z: oz };
  }
  return rawTarget;
}

const STEER_MAGS = [0.3, 0.6, 0.95, 1.35, 1.75, 2.2, 2.7];

function rayClear(state, x, z, angle, stride) {
  const fx = Math.cos(angle), fz = Math.sin(angle);
  const d1 = Math.max(stride, 0.16);
  const d2 = Math.max(stride * 2.2, 0.48);
  const d3 = Math.max(stride * 3.5, 0.9);
  return canWalk(x + fx * d1, z + fz * d1, state) &&
    canWalk(x + fx * d2, z + fz * d2, state) &&
    canWalk(x + fx * d3, z + fz * d3, state);
}

function move(state, npc, target, dt, terrain, arriveDist = 1.15) {
  const dx = target.x - npc.x, dz = target.z - npc.z;
  const gap = Math.hypot(dx, dz);
  if (gap < arriveDist) {
    npc.path = [];
    npc.moveSpeed = 0;
    return true;
  }
  const key = `${target.x.toFixed(1)}:${target.z.toFixed(1)}`;
  if (!npc.path.length || npc.targetKey !== key) {
    npc.path = findPath(state, npc.x, npc.z, target.x, target.z);
    npc.targetKey = key;
  }
  while (npc.path.length > 1 && Math.hypot(npc.path[0].x - npc.x, npc.path[0].z - npc.z) < 1.2) npc.path.shift();
  const nextPt = npc.path[0] || target;
  const wx = nextPt.x - npc.x, wz = nextPt.z - npc.z, wGap = Math.hypot(wx, wz);
  if (wGap < 0.02) {
    if (npc.path.length > 1) npc.path.shift();
    npc.moveSpeed = 0;
    return gap < arriveDist + 0.1;
  }

  let steerX = wx / wGap;
  let steerZ = wz / wGap;
  let forwardYield = 1;
  const fhx = Math.cos(npc.heading), fhz = Math.sin(npc.heading);
  const peerWeight = Math.min(1, gap / 2.6);
  for (let i = 0; i < state.npcs.length; i++) {
    const peer = state.npcs[i];
    if (peer === npc) continue;
    const toPeerX = peer.x - npc.x, toPeerZ = peer.z - npc.z;
    const pd = Math.hypot(toPeerX, toPeerZ);
    if (pd > 0.01 && pd < 1.85) {
      const aheadDot = (toPeerX * fhx + toPeerZ * fhz) / pd;
      if (aheadDot > 0.35) forwardYield = Math.min(forwardYield, 0.35);
    }
    if (peerWeight > 0.05 && pd > 0.01 && pd < 2.6) {
      const push = ((2.6 - pd) / 2.6) * 0.95 * peerWeight;
      steerX -= (toPeerX / pd) * push;
      steerZ -= (toPeerZ / pd) * push;
    }
  }
  const desiredHeading = Math.atan2(steerZ, steerX);
  const prevX = npc.x, prevZ = npc.z;
  const baseSpeed = 3.6 * terrain.speedMult * (state.incident.type === 'fog' ? 0.88 : 1) * (npc.energy < 20 ? 0.72 : 1) * forwardYield;

  let targetHeading = desiredHeading;
  const lookStride = Math.max(0.18, Math.min(wGap, baseSpeed * dt));
  if (!rayClear(state, npc.x, npc.z, desiredHeading, lookStride)) {
    const curSide = wrapAngle(npc.heading - desiredHeading) >= 0 ? 1 : -1;
    for (let i = 0; i < STEER_MAGS.length; i++) {
      const a1 = desiredHeading + curSide * STEER_MAGS[i];
      if (rayClear(state, npc.x, npc.z, a1, lookStride)) {
        targetHeading = a1;
        break;
      }
      const a2 = desiredHeading - curSide * STEER_MAGS[i];
      if (rayClear(state, npc.x, npc.z, a2, lookStride)) {
        targetHeading = a2;
        break;
      }
    }
  }

  const turnRate = targetHeading === desiredHeading ? 5.8 * dt : 8.2 * dt;
  npc.heading = turnToward(npc.heading, targetHeading, turnRate);
  const remainingDiff = Math.abs(wrapAngle(targetHeading - npc.heading));
  if (remainingDiff > 0.32) {
    if (npc.repathCooldown > 0) npc.repathCooldown = Math.max(0, npc.repathCooldown - dt);
    npc.moveSpeed = 0;
    return false;
  }

  const align = Math.max(0.5, Math.cos(remainingDiff));
  const stride = Math.min(wGap, baseSpeed * align * dt);
  const nx = npc.x + Math.cos(npc.heading) * stride;
  const nz = npc.z + Math.sin(npc.heading) * stride;

  if (canWalk(nx, nz, state)) {
    npc.x = nx;
    npc.z = nz;
  } else {
    let moved = false;
    const lookTest = Math.max(stride, 0.25);
    const curSide = wrapAngle(npc.heading - desiredHeading) >= 0 ? 1 : -1;
    for (let i = 0; i < STEER_MAGS.length; i++) {
      for (const sgn of [curSide, -curSide]) {
        const candidate = npc.heading + sgn * STEER_MAGS[i];
        const sx = npc.x + Math.cos(candidate) * lookTest;
        const sz = npc.z + Math.sin(candidate) * lookTest;
        if (canWalk(sx, sz, state)) {
          npc.heading = turnToward(npc.heading, candidate, 9.5 * dt);
          if (Math.abs(wrapAngle(candidate - npc.heading)) <= 0.32) {
            const hx = npc.x + Math.cos(npc.heading) * stride;
            const hz = npc.z + Math.sin(npc.heading) * stride;
            if (canWalk(hx, hz, state)) {
              npc.x = hx;
              npc.z = hz;
            }
          }
          moved = true;
          break;
        }
      }
      if (moved) break;
    }
    if (!moved && (npc.repathCooldown || 0) <= 0) {
      npc.path = findPath(state, npc.x, npc.z, target.x, target.z);
      npc.repathCooldown = 0.5;
    }
  }

  if (npc.repathCooldown > 0) npc.repathCooldown = Math.max(0, npc.repathCooldown - dt);
  npc.moveSpeed = dt > 0 ? Math.hypot(npc.x - prevX, npc.z - prevZ) / dt : 0;
  npc.energy = clamp(npc.energy - dt * 0.085 * terrain.energyMult);
  return Math.hypot(target.x - npc.x, target.z - npc.z) < arriveDist;
}

function separateNpcs(state, dt) {
  const minSep = 1.65;
  const maxPush = Math.min(1, dt * 8);
  const npcs = state.npcs;
  for (let i = 0; i < npcs.length; i++) {
    for (let j = i + 1; j < npcs.length; j++) {
      const a = npcs[i], b = npcs[j];
      if (a.phase === 'walk' || b.phase === 'walk') continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d >= minSep) continue;
      const angle = d > 0.001 ? Math.atan2(dz, dx) : (a.id + 1) * 1.7;
      const ux = Math.cos(angle), uz = Math.sin(angle);
      const step = Math.min(0.45, (minSep - d) * 0.52) * maxPush;
      const ax = a.x - ux * step, az = a.z - uz * step;
      if (canWalk(ax, az, state)) { a.x = ax; a.z = az; }
      const bx = b.x + ux * step, bz = b.z + uz * step;
      if (canWalk(bx, bz, state)) { b.x = bx; b.z = bz; }
    }
  }
}

function performDelivery(state, npc) {
  const item = npc.carry, qty = npc.carryAmount || 1;
  if (!item) return { reward: -2, reason: '' };
  // Everything goes into the character's OWN stock; rewards depend on what IT is short of.
  let reward = 0;
  const s = npc.stock;
  const key = item === 'relic' ? 'relics' : item;
  const before = s[key] ?? 0;
  const needWeight = PRIORITIES[state.priority]?.[item] ?? 1;
  const stockNeedBefore = encodeState(state, npc).split('|')[2];
  if (item === 'reeds') {
    const scarce = s.reeds < 4 || s.food < 4;
    s.reeds += qty; s.food += 1;
    if (scarce) reward += 10;
    else if (s.reeds < 10) reward += 3;
    if (s.food < 3) reward += 6;
  } else if (item === 'herbs') {
    s.herbs += qty; s.food += 1;
    reward += before < 3 ? 10 : before < 8 ? 3 : 0;
  } else if (item === 'relic') {
    s.relics += qty;
    npc.toolBonus = Number(Math.min(2.0, 1 + s.relics * 0.15).toFixed(2));
    reward += before < 3 ? 14 : 3;
  } else {
    s[key] = before + qty;
    if (before < 3) reward += 13;
    else if (before < 8) reward += 7;
    else if (before < 14) reward += 2;
  }
  // Bringing home what you already have plenty of is wasted time; fixing what you lack pays extra.
  if (before >= STOCK_FULL) reward += REWARDS.hoarding;
  else if (before >= 14) reward += REWARDS.surplus;
  if (stockNeedBefore === key || (stockNeedBefore === 'food' && (item === 'reeds' || item === 'herbs'))) reward += REWARDS.fixesNeed;
  if (needWeight > 1.2 && before < 14) reward += 5;
  if (npc.skill === item && before < 14) reward += 3;
  const labels = { water: 'nước', food: 'thức ăn', wood: 'gỗ', coal: 'than & đá', reeds: 'cá & lau', herbs: 'thảo dược', relic: 'cổ vật' };
  npc.activity = `Đã cất ${labels[item] || item}`;
  npc.carry = null; npc.carryAmount = 0; npc.recover = 0.5;
  return { reward, reason: `Cất ${labels[item] || item} vào kho riêng` };
}

function stepNpc(state, npc, dt) {
  const terrain = getTerrainAt(npc.x, npc.z, state);
  npc.currentBiome = terrain.biome.id;
  const isNight = daylightAt(state.time) < 0.18;
  const storm = state.incident.type === 'storm';
  const fog = state.incident.type === 'fog';

  npc.hunger = clamp(npc.hunger - dt * ECONOMY.hungerPerDay / DAY_SECONDS);
  npc.thirst = clamp(npc.thirst - dt * ECONOMY.thirstPerDay / DAY_SECONDS * (state.incident.type === 'drought' ? 1.25 : 1));
  if (npc.hunger === 0 || npc.thirst === 0) {
    npc.energy = clamp(npc.energy - dt * 0.65 * NEED_RATE);
    npc.pendingReward -= dt * REWARDS.starvingPerSec;
    npc.pendingReason = npc.hunger === 0 ? 'Để bụng đói lả' : 'Để khát khô họng';
  }

  // Warmth only comes from a fire. The camp fire burns the character's OWN wood / coal
  // (a stone hearth burns 25% less); outpost fires are free but weaker.
  // Walking past is not enough: a fire only warms a character that sits down by it.
  const sitting = npc.task === 'eat_drink_rest' || npc.task === 'warm_spot' || npc.recover > 0;
  const fireSpot = sitting ? OUTPOST_FIRES.find(f => dist(npc, f) <= f.radius + 2.5) : null;
  const atCampFire = fireSpot?.id === 'camp_hearth';
  if (fireSpot && (!atCampFire || fuelUnits(npc.stock) > 0)) {
    const rate = fireSpot.warmthRate * (atCampFire ? (npc.hasHearth ? 1.4 : 1) : ECONOMY.outpostFireMult);
    const gained = Math.min(100 - npc.warmth, dt * rate);
    npc.warmth = clamp(npc.warmth + gained);
    if (atCampFire && gained > 0) {
      npc.fuelUsed = (npc.fuelUsed || 0) + (gained / ECONOMY.warmthPerWood) * (npc.hasHearth ? 0.75 : 1);
      while (npc.fuelUsed >= 1 && fuelUnits(npc.stock) > 0) {
        if (npc.stock.wood > 0) { npc.stock.wood--; npc.fuelUsed -= 1; }
        else { npc.stock.coal--; npc.fuelUsed -= ECONOMY.coalWood; }
      }
      npc.fuelUsed = Math.max(0, npc.fuelUsed);
    }
  } else {
    let chill = storm ? ECONOMY.stormChill
      : isNight ? ECONOMY.nightChill * (0.4 + terrain.biome.nightDanger)
      : ECONOMY.dayChill * (terrain.biome.id === 'lake_camp' ? ECONOMY.campChill : 1);
    if (fog) chill += ECONOMY.fogChill;
    if (terrain.biome.id === 'lake_camp') chill *= 1 - 0.4 * (npc.shelter || 0) / 100; // own shelter blocks wind
    npc.warmth = clamp(npc.warmth - dt * chill);
  }
  if (npc.warmth < 22) {
    npc.energy = clamp(npc.energy - dt * (storm ? 0.42 : 0.18));
    npc.pendingReward -= dt * REWARDS.coldPerSec * (storm ? 1 : isNight ? 0.6 : 0.35);
    npc.pendingReason = storm ? 'Nhiễm lạnh ngoài trời khi bão' : isNight ? 'Lạnh cóng ban đêm' : 'Bị lạnh vì thiếu lửa sưởi';
  }
  if (terrain.hazard) {
    const mult = isNight || fog || storm ? 1.6 : 1;
    npc.energy = clamp(npc.energy - dt * terrain.hazard.energyDrain * 0.45 * mult);
    npc.pendingReward -= dt * REWARDS.hazardPerSec * mult;
    npc.pendingReason = `Lọt vào ${terrain.hazard.name}`;
  }
  if (terrain.inBeacon) {
    npc.pendingReward -= dt * REWARDS.beaconPerSec; npc.pendingReason = 'Đi vào vùng biển cảnh báo';
  }

  if (npc.energy <= 0.2) {
    state.exhaustions++;
    log(state, `${npc.name} kiệt sức tại ${terrain.biome.name}, đưa về trại hồi phục!`);
    finishRLStep(state, npc, REWARDS.exhausted, 'Kiệt sức ngoài trời');
    npc.x = npc.spawnX; npc.z = npc.spawnZ;
    npc.energy = 58; npc.warmth = 78; npc.carry = null; npc.carryAmount = 0; npc.recover = 3;
    npc.phase = 'work'; npc.activity = 'Hồi phục tại trại';
    if (state.npcs.every(n => n.energy < 8)) {
      state.finished = true; state.outcome = 'Cả nhóm kiệt sức cùng lúc.';
    }
    return;
  }

  if (npc.recover > 0) { npc.recover = Math.max(0, npc.recover - dt); npc.phase = 'work'; return; }
  if (!npc.action) selectNextRLAction(state, npc);
  npc.actionElapsed += dt;
  if (npc.actionElapsed > 48 && !npc.carry) { finishRLStep(state, npc, REWARDS.timeout, 'Hết giờ hoàn thành mục tiêu'); return; }

  if (npc.task?.startsWith('assist:')) {
    const ally = findNpc(state, Number(npc.task.split(':')[1]));
    if (!ally || ally.energy >= 55) { finishRLStep(state, npc, 4); return; }
    if (!move(state, npc, ally, dt, terrain, 2.25)) { npc.phase = 'walk'; npc.activity = `Đến hỗ trợ ${ally.name}`; return; }
    npc.phase = 'work';
    npc.moveSpeed = 0;
    npc.heading = turnToward(npc.heading, Math.atan2(ally.z - npc.z, ally.x - npc.x), 4.8 * dt);
    ally.energy = clamp(ally.energy + 30); ally.warmth = clamp(ally.warmth + 22);
    if (npc.stock.herbs > 0) npc.stock.herbs--; else if (npc.stock.food > 0) npc.stock.food--;
    log(state, `${npc.name} hỗ trợ ${ally.name} hồi sức!`);
    finishRLStep(state, npc, 18, `Hỗ trợ ${ally.name}`);
    return;
  }

  const node = state.nodes.find(n => n.id === npc.task);
  const isWarmSpot = npc.task === 'warm_spot';
  const rawTarget = node || (isWarmSpot ? nearestHeatedSpot(npc) : { x: 0.8, z: 5.8 });
  const target = personalTarget(state, npc, rawTarget, !node && !isWarmSpot, isWarmSpot ? 2.3 : 1.45);
  if (!move(state, npc, target, dt, terrain)) {
    npc.phase = 'walk';
    npc.activity = node ? `Đi đến ${node.name}` : npc.carry ? 'Mang về kho' : 'Về trại';
    return;
  }

  npc.phase = 'work';
  npc.moveSpeed = 0;
  const lookAt = node || (isWarmSpot ? rawTarget : { x: -1, z: 2.85 });
  npc.heading = turnToward(npc.heading, Math.atan2(lookAt.z - npc.z, lookAt.x - npc.x), 4.8 * dt);
  if (!node) {
    if (npc.task === 'deliver') {
      const r = performDelivery(state, npc);
      finishRLStep(state, npc, r.reward, r.reason);
      return;
    }
    if (npc.task === 'build_or_garden') {
      if (!npc.hasHearth && npc.stock.coal >= 4) {
        npc.work += dt; npc.activity = 'Xây bếp đá';
        if (npc.work >= 4) { npc.work = 0; npc.stock.coal -= 4; npc.hasHearth = true; log(state, `${npc.name} dựng xong Bếp đá!`); finishRLStep(state, npc, 18, 'Xây bếp đá chống bão'); }
        return;
      }
      if (npc.shelter < 100 && (npc.stock.reeds >= 3 || npc.stock.wood >= 4)) {
        npc.work += dt; npc.activity = 'Dựng nơi trú';
        if (npc.work >= 4) {
          npc.work = 0; if (npc.stock.reeds >= 3) npc.stock.reeds -= 3; else npc.stock.wood -= 4;
          npc.shelter = Math.min(100, npc.shelter + 25); log(state, `${npc.name} dựng ${npc.shelter}% nơi trú.`);
          finishRLStep(state, npc, 16, `Dựng nơi trú đạt ${npc.shelter}%`);
        }
        return;
      }
      if (!npc.hasGarden && npc.stock.wood >= 2 && npc.stock.food >= 3 && npc.shelter >= 35) {
        npc.work += dt; npc.activity = 'Trồng vườn';
        if (npc.work >= 3.5) { npc.work = 0; npc.stock.wood -= 2; npc.stock.food -= 3; npc.hasGarden = true; log(state, `${npc.name} trồng xong vườn rau.`); finishRLStep(state, npc, 15, 'Trồng vườn'); }
        return;
      }
      finishRLStep(state, npc, REWARDS.buildNothing, 'Không đủ vật liệu để xây'); return;
    }

    const tired = npc.energy < 52 || npc.warmth < 50;
    const hungry = npc.hunger < 52 || npc.thirst < 52;
    if (npc.task === 'eat_drink_rest' && dist(npc, CAMP) < 8.5) {
      if (npc.thirst < 65 && npc.stock.water > 0) { npc.stock.water--; npc.thirst = clamp(npc.thirst + ECONOMY.mealWater); }
      if (npc.hunger < 65 && npc.stock.food > 0) { npc.stock.food--; npc.hunger = clamp(npc.hunger + ECONOMY.mealFood); }
      if (npc.energy < 38 && npc.stock.herbs > 0) { npc.stock.herbs--; npc.energy = clamp(npc.energy + 32); }
      // Herbal tea when chilled.
      if (npc.warmth < 40 && npc.stock.herbs > 0) { npc.stock.herbs--; npc.warmth = clamp(npc.warmth + 25); }
    }
    // Hungry with an empty store, or cold with no fuel: sitting at camp does not fix anything.
    const stillHungry = npc.hunger < 40 || npc.thirst < 40 || (npc.warmth < 35 && fuelUnits(npc.stock) === 0);
    const wasLow = tired || (hungry && !stillHungry);
    npc.energy = clamp(npc.energy + dt * (10 + 4 * (npc.shelter || 0) / 100));
    // Staying in at night / in fog is a sensible choice: one long stay, no penalty.
    // Also when its store already has enough of everything: nothing useful is left to fetch.
    const stockedUp = encodeState(state, npc).split('|')[2] === 'balanced';
    const shelterTime = !storm && (isNight || fog || stockedUp) && !wasLow;
    npc.activity = storm ? 'Trú bão & sưởi ấm' : shelterTime ? (isNight ? 'Trú đêm tại trại' : stockedUp ? 'Nghỉ ngơi · kho đã đủ' : 'Tránh sương mù') : 'Nghỉ ngơi';
    const minStay = storm ? 5.0 : wasLow ? 1.2 : shelterTime ? 18 : 4.5;
    const ready = npc.energy >= 80 && npc.warmth >= 75 && npc.actionElapsed >= minStay;
    if (!ready && npc.actionElapsed < 14) return;
    if (shelterTime) {
      if (npc.actionElapsed < minStay) return;
      finishRLStep(state, npc, 0, isNight ? 'Trú đêm an toàn' : stockedUp ? 'Kho đã đủ, nghỉ ngơi' : 'Tránh sương mù');
      return;
    }
    if (!wasLow && !storm) npc.recover = 1.2;
    if (stillHungry && !storm) { finishRLStep(state, npc, REWARDS.restNoFood, npc.warmth < 35 && fuelUnits(npc.stock) === 0 ? 'Lạnh mà kho hết củi' : 'Đói mà kho không còn đồ ăn / nước'); return; }
    finishRLStep(state, npc, wasLow || storm ? 12 : REWARDS.restWhenHealthy, storm ? 'Trú bão tại lửa ấm' : wasLow ? 'Nghỉ hồi sức' : 'Nghỉ khi sung sức');
    return;
  }

  if (!node.amount && node.kind !== 'water') { finishRLStep(state, npc, REWARDS.nodeEmpty, `${node.name} tạm hết`); return; }
  npc.work += dt * (npc.toolBonus || 1);
  npc.activity = ACTION_LABELS[npc.action] || 'Thu thập';
  if (npc.work < 3.0) return;
  npc.work = 0;
  if (node.kind !== 'water' || state.incident.type === 'drought') node.amount = Math.max(0, node.amount - 1);
  npc.carry = node.kind; npc.carryAmount = node.yield || 1;
  npc.energy = clamp(npc.energy - 2);
  const stockKey = node.kind === 'relic' ? 'relics' : node.kind;
  const gatherBonus = (npc.stock[stockKey] ?? 0) < 6 ? 6 : 0;
  finishRLStep(state, npc, gatherBonus, `Thu được ${node.name.toLowerCase()}`);
  npc.lastStateKey = encodeState(state, npc);
  npc.lastAction = 'deliver'; npc.action = 'deliver'; npc.task = 'deliver';
}

export function stepGame(state, dt) {
  if (state.finished || dt <= 0) return;
  dt = Math.min(dt, 0.25);
  state.time += dt;

  if (state.incident.type !== 'none') {
    state.incident.remaining -= dt;
    if (state.incident.remaining <= 0) {
      const survived = state.incident.type;
      triggerIncident(state, 'none');
      for (const npc of state.npcs) {
        npc.pendingReward += npc.energy > 30 ? REWARDS.incidentSurvived : REWARDS.incidentSurvivedWeak;
        npc.pendingReason = `Vượt qua ${INCIDENT_DEFS[survived]?.name || 'biến cố'}`;
      }
    }
  } else {
    state.incident.cooldown -= dt;
    if (state.incident.cooldown <= 0) {
      // Random pick, never the same incident twice in a row.
      const options = INCIDENT_TYPES.filter(t => t !== state.lastIncident);
      const next = options[Math.floor(Math.random() * options.length)];
      triggerIncident(state, next);
    }
  }

  for (const [i, npc] of state.npcs.entries()) {
    if (i !== 0 || !state.controlled) stepNpc(state, npc, dt);
  }
  separateNpcs(state, dt);

  if (state.controlled) {
    const player = state.npcs[0];
    player.currentBiome = getBiomeAt(player.x, player.z).id;
    if (dist(player, { x: 0, z: 2 }) < 8.5) {
      if (player.thirst < 45 && player.stock.water > 0) { player.stock.water--; player.thirst = clamp(player.thirst + 62); }
      if (player.hunger < 45 && player.stock.food > 0) { player.stock.food--; player.hunger = clamp(player.hunger + 64); }
      if (player.energy < 35) player.energy = clamp(player.energy + dt * 8);
      player.warmth = clamp(player.warmth + dt * 16);
    } else {
      const fireSpot = OUTPOST_FIRES.find(f => dist(player, f) <= f.radius + 1.5);
      if (fireSpot) player.warmth = clamp(player.warmth + dt * fireSpot.warmthRate);
      else if (state.incident.type === 'storm') player.warmth = clamp(player.warmth - dt * 2.6);
    }
  }

  if (state.time < DAY_SECONDS) return;
  state.time -= DAY_SECONDS;
  state.day++;
  for (const node of state.nodes) {
    node.amount = node.kind === 'water' && state.incident.type === 'drought'
      ? Math.min(node.maximum, node.amount + 2)
      : Math.min(node.maximum, node.amount + node.rate);
  }
  // Each character burns its own fuel overnight and is judged on how it starts the day.
  for (const n of state.npcs) {
    // The garden needs a bucket of water to give a harvest.
    if (n.hasGarden && n.stock.water > 0) { n.stock.water--; n.stock.food += 4 + Math.min(3, n.stock.relics); }
    // Food beyond what can be kept fresh spoils.
    if (n.stock.food > ECONOMY.spoilAbove) n.stock.food -= Math.ceil((n.stock.food - ECONOMY.spoilAbove) * ECONOMY.spoilRate);
    // Wind and rain wear the shelter down; it needs repairs (wood / reeds).
    n.shelter = Math.max(0, (n.shelter || 0) - ECONOMY.shelterDecay * (state.incident.type === 'storm' ? 2 : 1));
    // Tools made from relics wear out.
    if (n.stock.relics > 0 && state.day % ECONOMY.relicWearDays === 0) {
      n.stock.relics--;
      n.toolBonus = Number(Math.min(2.0, 1 + n.stock.relics * 0.15).toFixed(2));
    }
    // Keeping the night fire going.
    const nightFuel = state.incident.type === 'storm' && !n.hasHearth ? 2 : 1;
    let cold = false;
    if (n.stock.coal >= 1 && n.hasHearth) n.stock.coal--;
    else if (n.stock.wood >= nightFuel) n.stock.wood -= nightFuel;
    else { n.stock.wood = 0; n.energy = clamp(n.energy - 10); n.warmth = clamp(n.warmth - 20); cold = true; }
    if (n.id === 0 && state.controlled) continue;
    if (cold) { n.pendingReward += REWARDS.noFuelNight; n.pendingReason = 'Hết củi sưởi qua đêm'; }
    if (n.energy < 30 || n.hunger < 25 || n.thirst < 25) { n.pendingReward += REWARDS.weakAtDawn; n.pendingReason = 'Kiệt quệ khi trời sáng'; }
    else n.pendingReward += REWARDS.healthyAtDawn;
  }
  if (state.day === 8 && !state.milestone7) {
    state.milestone7 = true;
    state.outcome = state.npcs.some(n => n.shelter >= 100)
      ? 'Cột mốc 7 ngày hoàn tất! Nhóm đã dựng xong nơi trú và tiếp tục thích nghi sinh tồn.'
      : 'Qua 7 ngày sinh tồn! Tiếp tục huấn luyện RL thích nghi các vùng đất mới.';
    log(state, state.outcome);
  } else {
    log(state, 'Một ngày mới bắt đầu.');
  }
}

export function interact(state) {
  const npc = state.npcs[0];
  if (!state.controlled || state.finished) return '';
  const nearest = state.nodes
    .filter(node => node.kind !== 'garden')
    .sort((a, b) => dist(npc, a) - dist(npc, b))[0];

  if (npc.carry && dist(npc, { x: 0, z: 2 }) < 9.0) {
    const res = performDelivery(state, npc);
    return `An Kha: ${res.reason}.`;
  }
  if (!npc.carry && nearest && dist(npc, nearest) < 6.0 && (nearest.amount > 0 || (nearest.kind === 'water' && state.incident.type !== 'drought'))) {
    if (nearest.kind !== 'water' || state.incident.type === 'drought') {
      nearest.amount = Math.max(0, nearest.amount - 1);
    }
    npc.carry = nearest.kind;
    npc.carryAmount = nearest.yield || 1;
    return `An Kha lấy từ ${nearest.name}. Mang về trại.`;
  }
  if (dist(npc, { x: 0, z: 2 }) < 9.0) return 'Đến gần nguồn tài nguyên ở các vùng để lấy.';
  return 'Đến gần nguồn tài nguyên hoặc trở về kho.';
}
