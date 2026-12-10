// Expanded multi-biome map: "Thung Lũng Rừng Ánh Sáng · Mở Rộng Đa Vùng"
// Visual references: assets/map-references/ (01-biomes-terrains, 02-weather-climates, 03-village-structures, 04-architecture-wireframes)
// Follows `author-game-levels` & `three-webgl-game`:
//  1. Strictly ONE flat gameplay plane (GAMEPLAY_PLANE_Y = 0) — zero ramps, stairs, bridges, or vertical traversal.
//  2. Explicit separated layers: authored zones/anchors, simplified collision, flat 2D A* navigation, encounters/pickups/gates, and motivated local lights.
//  3. Pure simulation state completely outside Three.js objects.

export const LEVEL_META = {
  id: 'expanded_sunlit_forest_hub',
  name: 'Thung Lũng Rừng Ánh Sáng · Đa Vùng',
  biome: 'expanded_sunlit_forest_hub',
  referenceImage: 'assets/map-references/02-weather-climates/quaternius-stylized-forest-lighting.jpg',
};

export const GAMEPLAY_PLANE_Y = 0;
export const PLANE_TOLERANCE = 1e-4;
export const PLAY_RADIUS = 96;
export const SOUTH_SHORELINE_Z = 76;
export const MIN_CORRIDOR_CLEARANCE = 1.4;

// Layer 1: Authored zones & stable anchors (all y === 0)
// 1 upgraded central village + sunlit trail + Stone Archway + 6 evenly spaced surrounding ecosystems (60° intervals)
export const ZONES = [
  {
    id: 'zone_camp_clearing',
    name: 'Làng Rừng Ánh Sáng',
    purpose: 'recovery',
    biome: 'village',
    x: 0,
    y: 0,
    z: 26,
    radius: 16.5,
  },
  {
    id: 'zone_sunlit_trail',
    name: 'Lối Mòn Hoa Dại',
    purpose: 'traversal',
    biome: 'sunlit_glade',
    x: 0,
    y: 0,
    z: 0,
    radius: 12.0,
  },
  {
    id: 'zone_stone_arch',
    name: 'Cổng Vòm Đá Cổ',
    purpose: 'objective',
    biome: 'archway',
    x: 0,
    y: 0,
    z: -25,
    radius: 9.0,
  },
  {
    id: 'zone_winter_peaks',
    name: 'Đỉnh Tuyết & Tiền Đồn Đông',
    purpose: 'reward',
    biome: 'winter',
    x: 0,
    y: 0,
    z: -64,
    radius: 19.0,
  },
  {
    id: 'zone_maple_outpost',
    name: 'Rừng Phong & Chòi Canh',
    purpose: 'reward',
    biome: 'maple',
    x: 56,
    y: 0,
    z: -32,
    radius: 18.0,
  },
  {
    id: 'zone_watermill_river',
    name: 'Bến Cối Xay Nước',
    purpose: 'reward',
    biome: 'riverside',
    x: 56,
    y: 0,
    z: 32,
    radius: 18.0,
  },
  {
    id: 'zone_sunny_coast',
    name: 'Bến Thuyền & Quán Trọ Biển',
    purpose: 'reward',
    biome: 'coast',
    x: 0,
    y: 0,
    z: 64,
    radius: 16.0,
  },
  {
    id: 'zone_red_desert',
    name: 'Hẻm Núi Sa Mạc & Ốc Đảo',
    purpose: 'reward',
    biome: 'desert',
    x: -56,
    y: 0,
    z: 32,
    radius: 18.0,
  },
  {
    id: 'zone_ancient_ruins',
    name: 'Thánh Tích Đá Cổ & Sương Lam',
    purpose: 'combat',
    biome: 'ruins',
    x: -56,
    y: 0,
    z: -32,
    radius: 18.0,
  },
];

export const ANCHORS = {
  player_spawn: { id: 'player_spawn', zoneId: 'zone_camp_clearing', x: 0, y: 0, z: 21.5 },
  retry_camp: { id: 'retry_camp', zoneId: 'zone_camp_clearing', x: 1.8, y: 0, z: 22.5 },
  retry_mid_trail: { id: 'retry_mid_trail', zoneId: 'zone_sunlit_trail', x: 0, y: 0, z: -4.0 },
  ref_camera_spot: { id: 'ref_camera_spot', zoneId: 'zone_sunlit_trail', x: 0, y: 0, z: 12.0 },
  arch_threshold: { id: 'arch_threshold', zoneId: 'zone_stone_arch', x: 0, y: 0, z: -21.5 },
  arch_exit: { id: 'arch_exit', zoneId: 'zone_stone_arch', x: 0, y: 0, z: -30.5 },
  winter_center: { id: 'winter_center', zoneId: 'zone_winter_peaks', x: 0, y: 0, z: -58.0 },
  maple_center: { id: 'maple_center', zoneId: 'zone_maple_outpost', x: 52.0, y: 0, z: -30.0 },
  watermill_center: { id: 'watermill_center', zoneId: 'zone_watermill_river', x: 50.0, y: 0, z: 30.0 },
  coast_center: { id: 'coast_center', zoneId: 'zone_sunny_coast', x: 0, y: 0, z: 60.0 },
  desert_center: { id: 'desert_center', zoneId: 'zone_red_desert', x: -52.0, y: 0, z: 30.0 },
  ruins_center: { id: 'ruins_center', zoneId: 'zone_ancient_ruins', x: -45.5, y: 0, z: -29.0 },
};

// Trails on y = 0 connecting the central village & sunlit glade to all 6 surrounding biomes + outer loop
export const TRAILS = [
  {
    id: 'trail_main_arch',
    width: 2.6,
    points: [
      [0, 32],
      [0, 21.5],
      [0.6, 10],
      [-0.6, 1],
      [0.4, -10],
      [0, -21],
      [0, -32],
      [0, -48],
      [0, -64],
    ],
  },
  {
    id: 'trail_ne_maple',
    width: 2.2,
    points: [
      [0, 4],
      [15, 2],
      [34, -12],
      [52, -30],
    ],
  },
  {
    id: 'trail_se_watermill',
    width: 2.2,
    points: [
      [0, 21],
      [14, 21.5],
      [32, 26],
      [50, 30],
    ],
  },
  {
    id: 'trail_s_coast',
    width: 2.4,
    points: [
      [0, 31],
      [0, 45],
      [0, 64],
    ],
  },
  {
    id: 'trail_sw_desert',
    width: 2.2,
    points: [
      [0, 21],
      [-14, 21.5],
      [-32, 26],
      [-52, 30],
    ],
  },
  {
    id: 'trail_nw_ruins',
    width: 2.2,
    points: [
      [0, 4],
      [-15, 2],
      [-34, -12],
      [-52, -30],
    ],
  },
  {
    id: 'trail_ring_east_south_west',
    width: 2.0,
    points: [
      [52, -30],
      [58, -6],
      [54, 14],
      [50, 30],
      [38, 48],
      [20, 58],
      [0, 60],
      [-20, 58],
      [-38, 48],
      [-52, 30],
      [-58, 10],
      [-58, -12],
      [-52, -30],
    ],
  },
];

// Explicit critical & optional routes for deterministic flat-plane traversal verification
export const ROUTES = [
  { id: 'route_main_arch_threshold', critical: true, from: 'player_spawn', to: 'arch_threshold' },
  { id: 'route_to_maple', critical: true, from: 'player_spawn', to: 'maple_center' },
  { id: 'route_to_watermill', critical: true, from: 'player_spawn', to: 'watermill_center' },
  { id: 'route_to_coast', critical: true, from: 'player_spawn', to: 'coast_center' },
  { id: 'route_to_desert', critical: true, from: 'player_spawn', to: 'desert_center' },
  { id: 'route_to_ruins', critical: false, from: 'player_spawn', to: 'ruins_center' },
  { id: 'route_ring_maple_mill', critical: false, from: 'maple_center', to: 'watermill_center' },
  { id: 'route_ring_mill_coast', critical: false, from: 'watermill_center', to: 'coast_center' },
  { id: 'route_ring_coast_desert', critical: false, from: 'coast_center', to: 'desert_center' },
  { id: 'route_ring_desert_ruins', critical: false, from: 'desert_center', to: 'ruins_center' },
];

// Layer 2: Simplified collision geometry on y = 0 (circle footprints; never inferred from decorative grass)
export const COLLIDERS = [
  // Central village compound (stylized guildhouse, 2-story manor, cottage, L-house, well, hearth)
  { id: 'col_guildhouse', kind: 'building', x: -13.5, y: 0, z: 29.5, r: 5.2 },
  { id: 'col_timber_manor', kind: 'building', x: 14.0, y: 0, z: 29.0, r: 5.0 },
  { id: 'col_l_house_west', kind: 'building', x: -16.5, y: 0, z: 15.5, r: 4.2 },
  { id: 'col_cottage_east', kind: 'building', x: 16.5, y: 0, z: 15.5, r: 3.4 },
  { id: 'col_village_well', kind: 'prop', x: -4.8, y: 0, z: 33.0, r: 1.4 },
  { id: 'col_camp_fire', kind: 'emitter', x: 3.4, y: 0, z: 24.4, r: 1.25 },
  { id: 'col_guild_lantern', kind: 'emitter', x: -7.2, y: 0, z: 26.8, r: 0.65 },

  // Iconic slanted pale monolith rocks flanking the sunlit trail (matching quaternius-stylized-forest-lighting.jpg)
  { id: 'col_monolith_w1', kind: 'rock', x: -5.4, y: 0, z: 11.2, r: 1.65 },
  { id: 'col_monolith_e1', kind: 'rock', x: 5.2, y: 0, z: 10.6, r: 1.75 },
  { id: 'col_monolith_w2', kind: 'rock', x: -5.8, y: 0, z: -1.8, r: 1.85 },
  { id: 'col_monolith_e2', kind: 'rock', x: 5.6, y: 0, z: -3.2, r: 1.7 },
  { id: 'col_monolith_w3', kind: 'rock', x: -6.4, y: 0, z: -12.6, r: 1.9 },
  { id: 'col_monolith_e3', kind: 'rock', x: 6.2, y: 0, z: -13.0, r: 1.75 },

  // Pale Stone Archway pillars & twin braziers
  { id: 'col_arch_pillar_west', kind: 'arch', x: -3.7, y: 0, z: -25.5, r: 1.25 },
  { id: 'col_arch_pillar_east', kind: 'arch', x: 3.7, y: 0, z: -25.5, r: 1.25 },
  { id: 'col_arch_brazier_west', kind: 'emitter', x: -4.2, y: 0, z: -22.8, r: 0.75 },
  { id: 'col_arch_brazier_east', kind: 'emitter', x: 4.2, y: 0, z: -22.8, r: 0.75 },

  // Airtight pine & snow-cliff ridge sealing the Winter Peaks basin so the Stone Archway is the sole pass
  { id: 'col_ridge_w1', kind: 'cliff', x: -7.2, y: 0, z: -27.2, r: 3.6 },
  { id: 'col_ridge_w2', kind: 'cliff', x: -12.2, y: 0, z: -31.2, r: 4.0 },
  { id: 'col_ridge_w3', kind: 'cliff', x: -17.5, y: 0, z: -36.2, r: 4.4 },
  { id: 'col_ridge_w4', kind: 'cliff', x: -22.8, y: 0, z: -42.0, r: 4.8 },
  { id: 'col_ridge_w5', kind: 'cliff', x: -26.2, y: 0, z: -49.2, r: 5.0 },
  { id: 'col_ridge_w6', kind: 'cliff', x: -27.2, y: 0, z: -57.2, r: 5.2 },
  { id: 'col_ridge_w7', kind: 'cliff', x: -26.5, y: 0, z: -65.5, r: 5.2 },
  { id: 'col_ridge_w8', kind: 'cliff', x: -24.5, y: 0, z: -73.8, r: 5.2 },
  { id: 'col_ridge_w9', kind: 'cliff', x: -19.5, y: 0, z: -80.8, r: 5.2 },
  { id: 'col_ridge_w10', kind: 'cliff', x: -11.5, y: 0, z: -85.0, r: 5.2 },
  { id: 'col_ridge_n0', kind: 'cliff', x: 0.0, y: 0, z: -86.5, r: 7.5 },
  { id: 'col_ridge_e10', kind: 'cliff', x: 11.5, y: 0, z: -85.0, r: 5.2 },
  { id: 'col_ridge_e9', kind: 'cliff', x: 19.5, y: 0, z: -80.8, r: 5.2 },
  { id: 'col_ridge_e8', kind: 'cliff', x: 24.5, y: 0, z: -73.8, r: 5.2 },
  { id: 'col_ridge_e7', kind: 'cliff', x: 26.5, y: 0, z: -65.5, r: 5.2 },
  { id: 'col_ridge_e6', kind: 'cliff', x: 27.2, y: 0, z: -57.2, r: 5.2 },
  { id: 'col_ridge_e5', kind: 'cliff', x: 26.2, y: 0, z: -49.2, r: 5.0 },
  { id: 'col_ridge_e4', kind: 'cliff', x: 22.8, y: 0, z: -42.0, r: 4.8 },
  { id: 'col_ridge_e3', kind: 'cliff', x: 17.5, y: 0, z: -36.2, r: 4.4 },
  { id: 'col_ridge_e2', kind: 'cliff', x: 12.2, y: 0, z: -31.2, r: 4.0 },
  { id: 'col_ridge_e1', kind: 'cliff', x: 7.2, y: 0, z: -27.2, r: 3.6 },

  // Winter Peaks (North)
  { id: 'col_winter_outpost', kind: 'building', x: -9.5, y: 0, z: -65.0, r: 4.0 },
  { id: 'col_winter_pond', kind: 'water', x: 12.0, y: 0, z: -66.0, r: 5.2 },
  { id: 'col_winter_hearth', kind: 'emitter', x: -4.2, y: 0, z: -61.5, r: 1.05 },

  // Maple Outpost (Northeast)
  { id: 'col_maple_cabin', kind: 'building', x: 63.0, y: 0, z: -36.0, r: 4.4 },
  { id: 'col_maple_tower', kind: 'building', x: 55.5, y: 0, z: -39.5, r: 2.3 },
  { id: 'col_maple_lantern', kind: 'emitter', x: 52.5, y: 0, z: -34.0, r: 0.65 },

  // Watermill River (Southeast)
  { id: 'col_watermill_house', kind: 'building', x: 63.0, y: 0, z: 36.0, r: 4.8 },
  { id: 'col_watermill_pool', kind: 'water', x: 68.5, y: 0, z: 24.5, r: 6.2 },
  { id: 'col_mill_lantern', kind: 'emitter', x: 55.5, y: 0, z: 33.5, r: 0.65 },

  // Sunny Coast (South)
  { id: 'col_coast_tavern', kind: 'building', x: 11.5, y: 0, z: 66.5, r: 4.6 },
  { id: 'col_coast_stall', kind: 'prop', x: -9.5, y: 0, z: 65.5, r: 2.1 },
  { id: 'col_coast_lantern', kind: 'emitter', x: 4.5, y: 0, z: 65.5, r: 0.65 },

  // Red Desert & Oasis (Southwest)
  { id: 'col_desert_outpost', kind: 'building', x: -64.0, y: 0, z: 36.0, r: 4.0 },
  { id: 'col_desert_oasis', kind: 'water', x: -60.5, y: 0, z: 22.5, r: 4.8 },
  { id: 'col_desert_fire', kind: 'emitter', x: -57.5, y: 0, z: 33.0, r: 1.05 },

  // Ancient Ruins (Northwest) — 4 columns around (-56, -32) leaving wide entrances
  { id: 'col_ruins_pillar_1', kind: 'ruin', x: -61.5, y: 0, z: -37.5, r: 1.15 },
  { id: 'col_ruins_pillar_2', kind: 'ruin', x: -50.5, y: 0, z: -37.5, r: 1.15 },
  { id: 'col_ruins_pillar_3', kind: 'ruin', x: -61.5, y: 0, z: -26.5, r: 1.15 },
  { id: 'col_ruins_pillar_4', kind: 'ruin', x: -50.5, y: 0, z: -26.5, r: 1.15 },
  { id: 'col_ruins_brazier', kind: 'emitter', x: -49.5, y: 0, z: -32.0, r: 0.85 },

  // Dense decorative tree groves between corridors (non-blocking)
  { id: 'col_grove_sw', kind: 'grove', x: -24.0, y: 0, z: 8.5, r: 3.2 },
  { id: 'col_grove_se', kind: 'grove', x: 24.0, y: 0, z: 8.5, r: 3.2 },
  { id: 'col_grove_mid_e', kind: 'grove', x: 30.0, y: 0, z: 12.0, r: 3.4 },
  { id: 'col_grove_mid_w', kind: 'grove', x: -30.0, y: 0, z: 12.0, r: 3.4 },
];

// Layer 4: Pickups, Encounters, Gates & Objectives (all y = 0)
export const PICKUPS = [
  {
    id: 'pickup_maple_amber',
    kind: 'amber',
    name: 'Nhựa Phong Mùa Thu',
    zoneId: 'zone_maple_outpost',
    x: 52.0,
    y: 0,
    z: -30.0,
    radius: 1.9,
  },
  {
    id: 'pickup_sun_cactus',
    kind: 'cactus_blossom',
    name: 'Hoa Xương Rồng Nắng',
    zoneId: 'zone_red_desert',
    x: -52.0,
    y: 0,
    z: 30.0,
    radius: 1.9,
  },
  {
    id: 'pickup_river_pearl',
    kind: 'pearl',
    name: 'Ngọc Cối Xay Nước',
    zoneId: 'zone_watermill_river',
    x: 50.0,
    y: 0,
    z: 30.0,
    radius: 1.9,
  },
  {
    id: 'pickup_sea_shell',
    kind: 'shell',
    name: 'Vỏ Ốc Biển Nam',
    zoneId: 'zone_sunny_coast',
    x: 0,
    y: 0,
    z: 60.0,
    radius: 1.9,
  },
  {
    id: 'pickup_moon_fern',
    kind: 'relic_leaf',
    name: 'Dương Xỉ Thánh Tích',
    zoneId: 'zone_ancient_ruins',
    x: -56.0,
    y: 0,
    z: -32.0,
    radius: 1.9,
  },
  {
    id: 'pickup_frost_crystal',
    kind: 'frost',
    name: 'Tinh Thể Băng Đỉnh Tuyết',
    zoneId: 'zone_winter_peaks',
    x: 0,
    y: 0,
    z: -58.0,
    radius: 2.0,
  },
];

export const ENCOUNTERS = [
  {
    id: 'enc_mist_guardian_wolf',
    name: 'Sói Thánh Tích Sương Lam',
    zoneId: 'zone_ancient_ruins',
    x: -56.0,
    y: 0,
    z: -32.0,
    telegraphRadius: 8.5,
    leashRadius: 9.5,
    patrolRadius: 3.6,
    speed: 3.7,
    torchRepelRadius: 4.8,
    retryAnchorId: 'retry_mid_trail',
  },
];

export const GATES = [
  {
    id: 'gate_stone_arch',
    name: 'Phong Ấn Cổng Vòm Đá',
    zoneId: 'zone_stone_arch',
    x: 0,
    y: 0,
    z: -25.5,
    halfWidth: 2.6,
    halfDepth: 0.9,
    requiredPickups: ['pickup_maple_amber', 'pickup_sun_cactus'],
    exitAnchorId: 'winter_center',
    exitRadius: 2.6,
  },
];

export const OBJECTIVES = [
  {
    id: 'obj_gather_offerings',
    title: 'Tìm Nhựa Phong (Đông Bắc) & Hoa Xương Rồng (Tây Nam) để mở Cổng Đá',
    requiredPickups: ['pickup_maple_amber', 'pickup_sun_cactus'],
  },
  {
    id: 'obj_explore_all',
    title: 'Khám phá đủ 6 hệ sinh thái quanh thung lũng',
    optional: true,
    requiredPickups: PICKUPS.map(p => p.id),
  },
  {
    id: 'obj_pass_arch',
    title: 'Bước qua Cổng Vòm Đá Cổ lên Đỉnh Tuyết lấy Tinh Thể Băng',
    gateId: 'gate_stone_arch',
  },
];

// Layer 5: Global World Lighting (documented separately from local emitters) & Motivated Local Light Inventory
export const WORLD_LIGHTING = {
  day: {
    label: '☀️ Nắng sớm',
    background: 0xaeeef2,
    fogColor: 0xbcefed,
    fogNear: 78,
    fogFar: 210,
    hemiSky: 0xfff9e6,
    hemiGround: 0x4d8a4b,
    hemiIntensity: 1.18,
    sunColor: 0xfff0c2,
    sunIntensity: 2.75,
    sunOffset: [26, 42, -28],
    windowEmissive: 0.16,
  },
  dusk: {
    label: '🌅 Hoàng hôn',
    background: 0x6c808f,
    fogColor: 0x7e8a92,
    fogNear: 64,
    fogFar: 185,
    hemiSky: 0xffcda0,
    hemiGround: 0x354d39,
    hemiIntensity: 0.68,
    sunColor: 0xffa756,
    sunIntensity: 1.35,
    sunOffset: [-28, 18, -32],
    windowEmissive: 0.85,
  },
  night: {
    label: '🌙 Đêm trăng',
    background: 0x102036,
    fogColor: 0x162942,
    fogNear: 52,
    fogFar: 165,
    hemiSky: 0x5c85b8,
    hemiGround: 0x182b24,
    hemiIntensity: 0.42,
    sunColor: 0x9ec6ff,
    sunIntensity: 0.65,
    sunOffset: [22, 34, 24],
    windowEmissive: 1.45,
  },
};

export const LIGHT_INVENTORY = [
  {
    lightId: 'light_camp_fire',
    emitterId: 'emitter_camp_fire',
    label: 'Bếp lửa Làng Trung Tâm',
    type: 'point',
    attach: { x: 3.4, y: 0.95, z: 24.4 },
    color: 0xff9d3b,
    intensity: 2.6,
    range: 16,
    occlusionIntent: 'open_camp_hearth_no_wall_bleed',
    enabledByDefault: true,
    movable: false,
    fallback: 'emissive_flame_mesh',
  },
  {
    lightId: 'light_guild_lantern',
    emitterId: 'emitter_guild_lantern',
    label: 'Đèn lồng Hội Quán Làng',
    type: 'point',
    attach: { x: -7.2, y: 2.35, z: 26.8 },
    color: 0xffcb70,
    intensity: 2.1,
    range: 14,
    occlusionIntent: 'post_mounted_village_square',
    enabledByDefault: true,
    movable: false,
    fallback: 'emissive_lantern_glass',
  },
  {
    lightId: 'light_arch_brazier_west',
    emitterId: 'emitter_arch_brazier_west',
    label: 'Đài lửa Tây Cổng Vòm Đá',
    type: 'point',
    attach: { x: -4.2, y: 1.55, z: -22.8 },
    color: 0xffae42,
    intensity: 2.4,
    range: 14,
    occlusionIntent: 'arch_pillar_frontal_illumination',
    enabledByDefault: false,
    movable: false,
    fallback: 'unlit_charcoal_bowl_when_disabled',
  },
  {
    lightId: 'light_arch_brazier_east',
    emitterId: 'emitter_arch_brazier_east',
    label: 'Đài lửa Đông Cổng Vòm Đá',
    type: 'point',
    attach: { x: 4.2, y: 1.55, z: -22.8 },
    color: 0xffae42,
    intensity: 2.4,
    range: 14,
    occlusionIntent: 'arch_pillar_frontal_illumination',
    enabledByDefault: false,
    movable: false,
    fallback: 'unlit_charcoal_bowl_when_disabled',
  },
  {
    lightId: 'light_winter_hearth',
    emitterId: 'emitter_winter_hearth',
    label: 'Lửa trại Tiền Đồn Đỉnh Tuyết',
    type: 'point',
    attach: { x: -4.2, y: 0.95, z: -61.5 },
    color: 0xff9b3d,
    intensity: 2.5,
    range: 16,
    occlusionIntent: 'open_snow_outpost_hearth',
    enabledByDefault: true,
    movable: false,
    fallback: 'emissive_flame_mesh',
  },
  {
    lightId: 'light_maple_lantern',
    emitterId: 'emitter_maple_lantern',
    label: 'Đèn lồng Rừng Phong',
    type: 'point',
    attach: { x: 52.5, y: 2.35, z: -34.0 },
    color: 0xffc466,
    intensity: 2.0,
    range: 14,
    occlusionIntent: 'post_mounted_maple_outpost',
    enabledByDefault: true,
    movable: false,
    fallback: 'emissive_lantern_glass',
  },
  {
    lightId: 'light_mill_lantern',
    emitterId: 'emitter_mill_lantern',
    label: 'Đèn lồng Bến Cối Xay Nước',
    type: 'point',
    attach: { x: 55.5, y: 2.35, z: 33.5 },
    color: 0xffc466,
    intensity: 2.0,
    range: 14,
    occlusionIntent: 'post_mounted_watermill_deck',
    enabledByDefault: true,
    movable: false,
    fallback: 'emissive_lantern_glass',
  },
  {
    lightId: 'light_coast_lantern',
    emitterId: 'emitter_coast_lantern',
    label: 'Đèn hải đăng Bến Biển Nam',
    type: 'point',
    attach: { x: 4.5, y: 2.35, z: 65.5 },
    color: 0xffcb70,
    intensity: 2.1,
    range: 15,
    occlusionIntent: 'post_mounted_coastal_pier',
    enabledByDefault: true,
    movable: false,
    fallback: 'emissive_lantern_glass',
  },
  {
    lightId: 'light_desert_fire',
    emitterId: 'emitter_desert_fire',
    label: 'Bếp lửa Trại Sa Mạc',
    type: 'point',
    attach: { x: -57.5, y: 0.95, z: 33.0 },
    color: 0xff9d3b,
    intensity: 2.4,
    range: 15,
    occlusionIntent: 'open_oasis_campfire',
    enabledByDefault: true,
    movable: false,
    fallback: 'emissive_flame_mesh',
  },
  {
    lightId: 'light_ruins_brazier',
    emitterId: 'emitter_ruins_brazier',
    label: 'Đài lửa Thánh Tích Sương Lam',
    type: 'point',
    attach: { x: -49.5, y: 1.45, z: -32.0 },
    color: 0x7ce8ff,
    intensity: 2.3,
    range: 15,
    occlusionIntent: 'ancient_stone_altar_brazier',
    enabledByDefault: true,
    movable: false,
    fallback: 'emissive_flame_mesh',
  },
  {
    lightId: 'light_player_torch',
    emitterId: 'emitter_player_torch',
    label: 'Đuốc cầm tay của An Kha',
    type: 'point',
    attach: { x: 0, y: 1.45, z: 21.5, offsetRight: 0.35, offsetForward: 0.28 },
    color: 0xffa63d,
    intensity: 2.3,
    range: 13,
    occlusionIntent: 'handheld_follow_player_disable_on_stow',
    enabledByDefault: false,
    movable: true,
    fallback: 'hidden_when_disabled',
  },
];

// Layer 3: Flat 2D collision & binary-heap A* navigation on y = 0
export function isGateOpen(state, gateId = 'gate_stone_arch') {
  return Boolean(state?.gatesOpen?.[gateId]);
}

export function canWalkGlade(x, z, state = null, actorRadius = 0.45) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.hypot(x, z) > PLAY_RADIUS - actorRadius) return false;
  if (z > SOUTH_SHORELINE_Z - actorRadius) return false;
  for (const c of COLLIDERS) {
    const minD = c.r + actorRadius;
    if ((x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < minD * minD) return false;
  }
  for (const g of GATES) {
    if (!isGateOpen(state, g.id)) {
      if (
        Math.abs(x - g.x) < g.halfWidth + actorRadius &&
        Math.abs(z - g.z) < g.halfDepth + actorRadius
      ) {
        return false;
      }
    }
  }
  return true;
}

export function clearanceAt(x, z, state = null) {
  let min = Math.min(PLAY_RADIUS - Math.hypot(x, z), SOUTH_SHORELINE_Z - z);
  for (const c of COLLIDERS) {
    min = Math.min(min, Math.hypot(x - c.x, z - c.z) - c.r);
  }
  for (const g of GATES) {
    if (!isGateOpen(state, g.id)) {
      const dx = Math.max(0, Math.abs(x - g.x) - g.halfWidth);
      const dz = Math.max(0, Math.abs(z - g.z) - g.halfDepth);
      min = Math.min(min, Math.hypot(dx, dz));
    }
  }
  return min;
}

export const NAV_CELL = 2.0;
export const NAV_HALF = PLAY_RADIUS + 4;
export const NAV_N = Math.ceil((2 * NAV_HALF) / NAV_CELL);

const cellOf = v => Math.max(0, Math.min(NAV_N - 1, Math.floor((v + NAV_HALF) / NAV_CELL)));
const cellCenter = i => -NAV_HALF + (i + 0.5) * NAV_CELL;

function segmentWalkable(ax, az, bx, bz, state, actorRadius = 0.45) {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(2, Math.ceil(dist / 0.45));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!canWalkGlade(ax + (bx - ax) * t, az + (bz - az) * t, state, actorRadius)) return false;
  }
  return true;
}

export function findGladePath(state, fromX, fromZ, toX, toZ) {
  if (segmentWalkable(fromX, fromZ, toX, toZ, state)) {
    return [{ x: toX, y: GAMEPLAY_PLANE_Y, z: toZ }];
  }
  const sx = cellOf(fromX), sz = cellOf(fromZ);
  let gx = cellOf(toX), gz = cellOf(toZ);

  if (!canWalkGlade(cellCenter(gx), cellCenter(gz), state)) {
    let best = null, bestD = Infinity;
    for (let r = 1; r <= 6 && !best; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = gx + dx, nz = gz + dz;
          if (nx < 0 || nz < 0 || nx >= NAV_N || nz >= NAV_N) continue;
          const cx = cellCenter(nx), cz = cellCenter(nz);
          if (!canWalkGlade(cx, cz, state)) continue;
          const d = (cx - toX) ** 2 + (cz - toZ) ** 2;
          if (d < bestD) { bestD = d; best = [nx, nz]; }
        }
      }
    }
    if (!best) return [];
    [gx, gz] = best;
  }

  const total = NAV_N * NAV_N;
  const gScore = new Float64Array(total).fill(Infinity);
  const parent = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const startIdx = sz * NAV_N + sx;
  const goalIdx = gz * NAV_N + gx;
  gScore[startIdx] = 0;

  // Binary min-heap for O(log N) A* node extraction across the expanded 192m world
  const hIdx = [], hF = [];
  const push = (idx, f) => {
    let i = hIdx.length;
    hIdx.push(idx); hF.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hF[p] <= f) break;
      hIdx[i] = hIdx[p]; hF[i] = hF[p];
      i = p;
    }
    hIdx[i] = idx; hF[i] = f;
  };
  const pop = () => {
    const top = hIdx[0];
    const lastIdx = hIdx.pop(), lastF = hF.pop();
    if (hIdx.length) {
      let i = 0, n = hIdx.length;
      while (true) {
        let l = i * 2 + 1, r = l + 1, sm = i;
        if (l < n && hF[l] < lastF) sm = l;
        if (r < n && hF[r] < (sm === i ? lastF : hF[l])) sm = r;
        if (sm === i) break;
        hIdx[i] = hIdx[sm]; hF[i] = hF[sm];
        i = sm;
      }
      hIdx[i] = lastIdx; hF[i] = lastF;
    }
    return top;
  };

  push(startIdx, Math.hypot(sx - gx, sz - gz));
  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  ];

  while (hIdx.length) {
    const cur = pop();
    if (cur === goalIdx) break;
    if (closed[cur]) continue;
    closed[cur] = 1;

    const cx = cur % NAV_N, cz = (cur - cx) / NAV_N;
    for (const [dx, dz, cost] of dirs) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= NAV_N || nz >= NAV_N) continue;
      const nIdx = nz * NAV_N + nx;
      if (closed[nIdx]) continue;
      const wx = cellCenter(nx), wz = cellCenter(nz);
      if (!canWalkGlade(wx, wz, state)) continue;
      const tentative = gScore[cur] + cost;
      if (tentative < gScore[nIdx]) {
        gScore[nIdx] = tentative;
        parent[nIdx] = cur;
        push(nIdx, tentative + Math.hypot(nx - gx, nz - gz));
      }
    }
  }

  if (parent[goalIdx] === -1 && startIdx !== goalIdx) return [];
  const raw = [];
  for (let at = goalIdx; at !== -1 && at !== startIdx; at = parent[at]) {
    const ix = at % NAV_N, iz = (at - ix) / NAV_N;
    raw.push({ x: cellCenter(ix), y: GAMEPLAY_PLANE_Y, z: cellCenter(iz) });
  }
  raw.reverse();
  if (canWalkGlade(toX, toZ, state)) raw.push({ x: toX, y: GAMEPLAY_PLANE_Y, z: toZ });
  if (!raw.length) return [];

  // String-pull smoothing on the flat plane
  const smooth = [];
  let ax = fromX, az = fromZ, i = 0;
  while (i < raw.length) {
    let furthest = i;
    for (let j = raw.length - 1; j > i; j--) {
      if (segmentWalkable(ax, az, raw[j].x, raw[j].z, state)) {
        furthest = j;
        break;
      }
    }
    smooth.push(raw[furthest]);
    ax = raw[furthest].x;
    az = raw[furthest].z;
    i = furthest + 1;
  }
  return smooth;
}

// Simulation state & deterministic game loop
export function createGladeState() {
  const lights = {};
  for (const item of LIGHT_INVENTORY) {
    lights[item.lightId] = {
      enabled: item.enabledByDefault,
      x: item.attach.x,
      y: item.attach.y,
      z: item.attach.z,
    };
  }
  return {
    time: 0,
    mood: 'day', // 'day' | 'dusk' | 'night'
    completed: false,
    message: 'Khám phá Làng & tìm Nhựa Phong (Đông Bắc) + Hoa Xương Rồng (Tây Nam) để mở Cổng Đá.',
    player: {
      id: 'an_kha',
      name: 'An Kha',
      x: ANCHORS.player_spawn.x,
      y: GAMEPLAY_PLANE_Y,
      z: ANCHORS.player_spawn.z,
      facing: Math.PI, // facing north (-Z) toward the Pale Stone Archway
      speed: 7.4,
      torchOn: false,
      target: null,
      path: [],
      hits: 0,
    },
    companions: [
      { id: 'phuc', name: 'Phúc', x: 1.8, y: 0, z: 31.5, homeX: 1.8, homeZ: 31.5, phase: 0.4, facing: 2.7 },
      { id: 'lanh', name: 'Lành', x: 49.5, y: 0, z: -27.0, homeX: 49.5, homeZ: -27.0, phase: 2.1, facing: -0.6 },
      { id: 'moc', name: 'Mộc', x: -6.0, y: 0, z: 22.0, homeX: -6.0, homeZ: 22.0, phase: 4.0, facing: 0.8 },
    ],
    wolf: {
      id: 'enc_mist_guardian_wolf',
      x: ENCOUNTERS[0].x + 2.4,
      y: GAMEPLAY_PLANE_Y,
      z: ENCOUNTERS[0].z,
      angle: 0,
      facing: 0,
      state: 'patrol', // 'patrol' | 'chase' | 'repelled'
    },
    collected: {}, // pickupId -> true (prevents duplicate rewards)
    gatesOpen: { gate_stone_arch: false },
    lights,
  };
}

export function setTorch(state, enabled) {
  state.player.torchOn = Boolean(enabled);
  const l = state.lights.light_player_torch;
  if (l) l.enabled = state.player.torchOn;
  state.message = state.player.torchOn
    ? 'Đã thắp đuốc cầm tay — ánh lửa đi theo An Kha và xua Sói Thánh Tích.'
    : 'Đã tắt đuốc cầm tay.';
}

export function setMood(state, mood) {
  state.mood = Object.hasOwn(WORLD_LIGHTING, mood) ? mood : 'day';
}

export function setEmitterEnabled(state, lightId, enabled) {
  if (state.lights[lightId]) state.lights[lightId].enabled = Boolean(enabled);
}

export function commandMoveTo(state, tx, tz) {
  const path = findGladePath(state, state.player.x, state.player.z, tx, tz);
  if (path.length) {
    state.player.path = path;
    state.player.target = { x: path[path.length - 1].x, y: 0, z: path[path.length - 1].z };
    return true;
  }
  return false;
}

export function stepGlade(state, dt, input = { moveX: 0, moveZ: 0 }) {
  const clampedDt = Math.min(0.1, Math.max(0, dt));
  state.time += clampedDt;
  const p = state.player;

  // 1. Player movement on flat plane y = 0
  const hasDirect = Math.hypot(input.moveX || 0, input.moveZ || 0) > 0.05;
  if (hasDirect) {
    p.path = [];
    p.target = null;
    const len = Math.hypot(input.moveX, input.moveZ);
    const vx = (input.moveX / len) * p.speed * clampedDt;
    const vz = (input.moveZ / len) * p.speed * clampedDt;
    if (canWalkGlade(p.x + vx, p.z + vz, state)) {
      p.x += vx; p.z += vz;
    } else if (canWalkGlade(p.x + vx, p.z, state)) {
      p.x += vx;
    } else if (canWalkGlade(p.x, p.z + vz, state)) {
      p.z += vz;
    }
    p.facing = Math.atan2(input.moveX, input.moveZ);
  } else if (p.path.length) {
    const wp = p.path[0];
    const dx = wp.x - p.x, dz = wp.z - p.z;
    const dist = Math.hypot(dx, dz);
    const step = p.speed * clampedDt;
    if (dist <= Math.max(0.18, step)) {
      p.x = wp.x; p.z = wp.z;
      p.path.shift();
      if (!p.path.length) p.target = null;
    } else {
      const nx = p.x + (dx / dist) * step;
      const nz = p.z + (dz / dist) * step;
      if (canWalkGlade(nx, nz, state)) {
        p.x = nx; p.z = nz;
      } else {
        p.path = []; p.target = null;
      }
      p.facing = Math.atan2(dx, dz);
    }
  }
  p.y = GAMEPLAY_PLANE_Y;

  // 2. Sync moving torch emitter strictly to player's hand position
  const torchLight = state.lights.light_player_torch;
  if (torchLight) {
    const spec = LIGHT_INVENTORY.find(l => l.lightId === 'light_player_torch').attach;
    const sin = Math.sin(p.facing), cos = Math.cos(p.facing);
    torchLight.x = p.x + cos * spec.offsetRight + sin * spec.offsetForward;
    torchLight.y = spec.y;
    torchLight.z = p.z - sin * spec.offsetRight + cos * spec.offsetForward;
    torchLight.enabled = Boolean(p.torchOn);
  }

  // 3. Gentle companion ambient loops on y = 0
  for (const c of state.companions) {
    const a = state.time * 0.45 + c.phase;
    const tx = c.homeX + Math.cos(a) * 1.35;
    const tz = c.homeZ + Math.sin(a * 0.8) * 1.15;
    if (canWalkGlade(tx, tz, state, 0.35)) {
      c.facing = Math.atan2(tx - c.x, tz - c.z);
      c.x = tx; c.z = tz;
    }
    c.y = GAMEPLAY_PLANE_Y;
  }

  // 4. Pickups (idempotent: never grants duplicate reward)
  for (const pk of PICKUPS) {
    if (state.collected[pk.id]) continue;
    if (Math.hypot(p.x - pk.x, p.z - pk.z) <= pk.radius) {
      state.collected[pk.id] = true;
      state.message = `Đã thu thập: ${pk.name}!`;
    }
  }

  // 5. Gate unlock & motivated arch braziers activation
  const gate = GATES[0];
  if (!state.gatesOpen[gate.id]) {
    if (gate.requiredPickups.every(id => Boolean(state.collected[id]))) {
      state.gatesOpen[gate.id] = true;
      state.lights.light_arch_brazier_west.enabled = true;
      state.lights.light_arch_brazier_east.enabled = true;
      state.message = 'Hai đài lửa đã bừng sáng! Cổng Vòm Đá Cổ mở lối lên Đỉnh Tuyết phía Bắc!';
    }
  } else if (!state.completed && state.collected.pickup_frost_crystal) {
    state.completed = true;
    const count = PICKUPS.filter(pk => state.collected[pk.id]).length;
    state.message = `Hoàn thành chinh phục 6 hệ sinh thái! (${count}/${PICKUPS.length} bảo vật)`;
  }

  // 6. Encounter zone: Ruins Wolf (strictly leashed to zone_ancient_ruins, repelled by torch)
  const enc = ENCOUNTERS[0];
  const w = state.wolf;
  const distPlayerToEnc = Math.hypot(p.x - enc.x, p.z - enc.z);
  const distWolfToPlayer = Math.hypot(p.x - w.x, p.z - w.z);

  if (distPlayerToEnc <= enc.leashRadius) {
    if (p.torchOn && distWolfToPlayer <= enc.torchRepelRadius) {
      w.state = 'repelled';
      const rx = w.x - p.x, rz = w.z - p.z;
      const rl = Math.hypot(rx, rz) || 1;
      const nx = w.x + (rx / rl) * enc.speed * clampedDt;
      const nz = w.z + (rz / rl) * enc.speed * clampedDt;
      if (Math.hypot(nx - enc.x, nz - enc.z) <= enc.leashRadius - 0.5 && canWalkGlade(nx, nz, state, 0.4)) {
        w.x = nx; w.z = nz;
      }
      w.facing = Math.atan2(rx, rz);
    } else {
      w.state = 'chase';
      const dx = p.x - w.x, dz = p.z - w.z;
      const dl = Math.hypot(dx, dz) || 1;
      const nx = w.x + (dx / dl) * enc.speed * clampedDt;
      const nz = w.z + (dz / dl) * enc.speed * clampedDt;
      if (Math.hypot(nx - enc.x, nz - enc.z) <= enc.leashRadius && canWalkGlade(nx, nz, state, 0.4)) {
        w.x = nx; w.z = nz;
      }
      w.facing = Math.atan2(dx, dz);
      if (dl <= 1.05) {
        const retry = ANCHORS[enc.retryAnchorId];
        p.x = retry.x; p.z = retry.z; p.y = GAMEPLAY_PLANE_Y;
        p.path = []; p.target = null; p.hits += 1;
        w.x = enc.x; w.z = enc.z; w.state = 'patrol';
        state.message = 'Sói Thánh Tích đẩy lùi bạn về Lối Mòn! Gợi ý: bật Đuốc (F) để xua sói.';
      }
    }
  } else {
    w.state = 'patrol';
    w.angle += clampedDt * 0.85;
    const tx = enc.x + Math.cos(w.angle) * enc.patrolRadius;
    const tz = enc.z + Math.sin(w.angle) * enc.patrolRadius;
    w.facing = Math.atan2(tx - w.x, tz - w.z);
    w.x = tx; w.z = tz;
  }
  w.y = GAMEPLAY_PLANE_Y;
}
