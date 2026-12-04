import {
  BIOMES,
  CORRIDORS,
  HAZARDS,
  NODES,
  OUTPOST_FIRES,
  ROCKSLIDE_BLOCK,
  CAMP,
  SHELTER,
  STORE,
  ORCHARD_TREES,
  WOOD_TREES,
  canWalk,
  getBiomeAt,
  getTerrainAt,
  findPath,
  pointInCorridor,
} from './biomes.mjs';
import {
  RL_ACTIONS,
  ACTION_LABELS,
  createAgentMemory,
  encodeState,
  describeState,
  getValidActions,
  selectAction,
  learnTransition,
  applyPlayerFeedback,
  rollingAverageReward,
  hydrateAgentMemory,
} from './rl-agent.mjs';

export {
  BIOMES,
  CORRIDORS,
  HAZARDS,
  NODES,
  OUTPOST_FIRES,
  ROCKSLIDE_BLOCK,
  CAMP,
  SHELTER,
  STORE,
  ORCHARD_TREES,
  WOOD_TREES,
  canWalk,
  getBiomeAt,
  getTerrainAt,
  findPath,
  pointInCorridor,
  ACTION_LABELS,
  describeState,
  rollingAverageReward,
};

export const DAY_SECONDS = 24 * 60;
const NEED_RATE = 75 / DAY_SECONDS;

export const INCIDENT_DEFS = {
  none: { type: 'none', name: 'Trời yên', duration: 0 },
  storm: { type: 'storm', name: 'Đêm Bão Lớn', duration: DAY_SECONDS * 0.18 },
  fog: { type: 'fog', name: 'Sương Mù Dày', duration: DAY_SECONDS * 0.22 },
  drought: { type: 'drought', name: 'Hạn Hán', duration: DAY_SECONDS * 0.28 },
  rockslide: { type: 'rockslide', name: 'Đá Lở Chặn Đường', duration: DAY_SECONDS * 0.26 },
};

const INCIDENT_ORDER = ['storm', 'fog', 'drought', 'rockslide'];

export function gameClock(seconds) {
  const minutes = (6 * 60 + Math.floor(seconds)) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function daylightAt(seconds) {
  return Math.max(0, Math.sin((seconds / DAY_SECONDS) * Math.PI * 2));
}

const spawn = [[-15, 15], [-3, -5], [-3, 20], [18, 9]];
const names = ['An Kha', 'Phúc', 'Lành', 'Mộc'];
const skills = ['support', 'water', 'food', 'wood'];
const priorities = {
  balanced: { water: 1, food: 1, wood: 1, coal: 1 },
  water: { water: 1.8, food: 1, wood: 1, coal: 1 },
  food: { water: 1, food: 1.8, wood: 1, coal: 1 },
  shelter: { water: 1, food: 1, wood: 1.8, coal: 1.2 },
  coal: { water: 1, food: 1, wood: 1.1, coal: 1.9 },
};

const clamp = value => Math.max(0, Math.min(100, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function makeNpc(name, skill, idx) {
  return {
    id: idx,
    name,
    skill,
    x: spawn[idx][0],
    z: spawn[idx][1],
    heading: 0,
    hunger: 88,
    thirst: 88,
    energy: 92,
    warmth: 92,
    carry: null,
    task: null,
    action: null,
    path: [],
    targetKey: '',
    phase: 'idle',
    work: 0,
    recover: 0,
    actionElapsed: 0,
    activity: 'Ở trại',
    currentBiome: 'lake_camp',
    rl: createAgentMemory(name),
    pendingReward: 0,
    pendingReason: '',
    lastStateKey: null,
    lastAction: null,
    topChoices: [],
    explored: false,
  };
}

export function createGame() {
  return {
    time: 85,
    day: 1,
    priority: 'balanced',
    controlled: true,
    speed: 1,
    finished: false,
    outcome: '',
    milestone7: false,
    exhaustions: 0,
    nextIncidentIndex: 0,
    stock: { water: 8, food: 8, wood: 4, coal: 2, reeds: 0, herbs: 0, relics: 0 },
    shelter: 0,
    gardenReady: false,
    stoneHearth: false,
    toolBonus: 1,
    incident: { type: 'none', name: 'Trời yên', remaining: 0, cooldown: DAY_SECONDS * 0.42 },
    beacons: [],
    nodes: NODES.map(node => ({ ...node })),
    npcs: names.map((name, i) => makeNpc(name, skills[i], i)),
    log: ['Ngày 1 · Bốn người dựng trại bên Hồ Trăng Sương, sẵn sàng khám phá 4 vùng đất mới.'],
  };
}

export function hydrateGame(saved) {
  if (!saved || !Array.isArray(saved.npcs) || saved.npcs.length !== 4) return null;
  const fresh = createGame();
  const merged = {
    ...fresh,
    ...saved,
    stock: { ...fresh.stock, ...(saved.stock || {}) },
    incident: { ...fresh.incident, ...(saved.incident || {}) },
    beacons: Array.isArray(saved.beacons) ? saved.beacons : [],
    nodes: fresh.nodes.map(base => {
      const old = Array.isArray(saved.nodes) ? saved.nodes.find(n => n.id === base.id) : null;
      return old ? { ...base, amount: old.amount ?? base.amount } : base;
    }),
    npcs: fresh.npcs.map((base, i) => {
      const old = saved.npcs[i] || {};
      return {
        ...base,
        ...old,
        id: i,
        name: base.name,
        skill: base.skill,
        warmth: Number.isFinite(old.warmth) ? old.warmth : 90,
        path: [],
        targetKey: '',
        rl: hydrateAgentMemory(old.rl, base.name),
      };
    }),
  };
  merged.controlled = true;
  merged.speed = 1;
  return merged;
}

export function log(state, message) {
  state.log.unshift(`Ngày ${state.day} · ${message}`);
  state.log.length = Math.min(state.log.length, 16);
}

export function setPriority(state, priority) {
  if (!priorities[priority]) return false;
  state.priority = priority;
  return true;
}

export function setSpeed(state, speed) {
  state.speed = [1, 4, 10, 20].includes(speed) ? speed : 1;
  return state.speed;
}

export function triggerIncident(state, type, duration) {
  const def = INCIDENT_DEFS[type] || INCIDENT_DEFS.none;
  const prevType = state.incident?.type || 'none';
  state.incident = {
    type: def.type,
    name: def.name,
    remaining: duration ?? def.duration,
    cooldown: DAY_SECONDS * 0.55,
  };

  if (def.type === 'none') {
    if (prevType === 'drought') {
      const spring = state.nodes.find(n => n.id === 'spring');
      if (spring) spring.amount = spring.maximum;
    }
    if (prevType !== 'none') log(state, `Biến cố ${INCIDENT_DEFS[prevType]?.name || prevType} đã qua đi.`);
    for (const npc of state.npcs) npc.path = [];
    return state.incident;
  }

  log(state, `Biến cố xảy ra: ${def.name}!`);
  if (def.type === 'drought') {
    const spring = state.nodes.find(n => n.id === 'spring');
    if (spring) spring.amount = Math.min(spring.amount, 5);
  }
  if (def.type === 'rockslide') {
    for (const npc of state.npcs) {
      npc.path = [];
      if (Math.hypot(npc.x - ROCKSLIDE_BLOCK.x, npc.z - ROCKSLIDE_BLOCK.z) < ROCKSLIDE_BLOCK.radius + 3) {
        npc.x = -122;
        npc.z = -198;
        npc.pendingReward -= 12;
        npc.pendingReason = 'Gặp đá lở trên đường vòng';
      }
    }
  }
  if (def.type === 'storm') {
    for (const npc of state.npcs) {
      if (!npc.carry && npc.phase !== 'work') {
        npc.task = null;
        npc.action = null;
        npc.path = [];
        npc.targetKey = '';
        npc.actionElapsed = 0;
        npc.pendingReward = 0;
        npc.pendingReason = '';
      }
    }
  }
  return state.incident;
}

export function toggleBeacon(state, x, z, label = 'Biển cảnh báo') {
  const existingIdx = state.beacons.findIndex(b => Math.hypot(b.x - x, b.z - z) < 26);
  if (existingIdx >= 0) {
    state.beacons.splice(existingIdx, 1);
    log(state, 'Đã gỡ biển cảnh báo trên bản đồ.');
    for (const npc of state.npcs) npc.path = [];
    return false;
  }
  if (state.beacons.length >= 6) state.beacons.shift();
  const biome = getBiomeAt(x, z);
  state.beacons.push({ id: `beacon_${Date.now()}`, x, z, radius: 34, biomeId: biome.id, label });
  log(state, `Đặt ${label} tại ${biome.name}.`);
  for (const npc of state.npcs) npc.path = [];
  return true;
}

export function clearBeacons(state) {
  state.beacons = [];
  for (const npc of state.npcs) npc.path = [];
}

export function giveFeedback(state, npcIndex, delta) {
  const npc = state.npcs[npcIndex];
  if (!npc) return false;
  const ok = applyPlayerFeedback(npc.rl, npc.lastStateKey, npc.lastAction, delta, state.day);
  if (ok) {
    log(state, `${delta >= 0 ? 'Khen' : 'Nhắc nhở'} ${npc.name} (${delta >= 0 ? '+' : ''}${delta} điểm RL).`);
  }
  return ok;
}

export function resetRL(state) {
  for (const npc of state.npcs) {
    npc.rl = createAgentMemory(npc.name);
    npc.lastStateKey = null;
    npc.lastAction = null;
    npc.topChoices = [];
    npc.pendingReward = 0;
  }
  log(state, 'Đã đặt lại toàn bộ trí nhớ Reinforcement Learning của 4 nhân vật.');
}

function nearestHeatedSpot(npc) {
  let best = CAMP;
  let bestDist = Infinity;
  for (const spot of OUTPOST_FIRES) {
    const d = Math.hypot(npc.x - spot.x, npc.z - spot.z);
    if (d < bestDist) {
      bestDist = d;
      best = spot;
    }
  }
  return best;
}

function chooseWoodNode(state, npc) {
  const campWood = state.nodes.find(n => n.id === 'wood');
  const deepWood = state.nodes.find(n => n.id === 'deep_wood');
  if (campWood?.amount > 0 && deepWood?.amount > 0) {
    if (daylightAt(state.time) < 0.2 || state.incident.type === 'storm') return campWood;
    return campWood.amount >= 6 && npc.skill === 'wood' ? deepWood : campWood;
  }
  return campWood?.amount > 0 ? campWood : deepWood;
}

function resolveActionTarget(state, npc, action) {
  const nodeById = id => state.nodes.find(n => n.id === id);
  switch (action) {
    case 'gather_water':
      return { kind: 'node', node: nodeById('spring') };
    case 'gather_food': {
      const berries = nodeById('berries');
      if (berries && berries.amount > 0) return { kind: 'node', node: berries };
      return { kind: 'node', node: nodeById('marsh_catch') };
    }
    case 'gather_wood':
      return { kind: 'node', node: chooseWoodNode(state, npc) };
    case 'gather_coal':
      return { kind: 'node', node: nodeById('gorge_coal') };
    case 'gather_marsh':
      return { kind: 'node', node: nodeById('marsh_catch') };
    case 'explore_ruins': {
      const relics = nodeById('ruins_relics');
      const herbs = nodeById('forest_herbs');
      if (relics && relics.amount > 0 && (npc.skill === 'support' || !herbs || herbs.amount === 0)) {
        return { kind: 'node', node: relics };
      }
      if (herbs && herbs.amount > 0) return { kind: 'node', node: herbs };
      return { kind: 'node', node: relics };
    }
    case 'deliver':
      return { kind: 'camp', task: 'deliver', pos: CAMP };
    case 'build_or_garden':
      return { kind: 'camp', task: 'build_or_garden', pos: CAMP };
    case 'eat_drink_rest': {
      if (state.incident.type === 'storm' && distance(npc, CAMP) > 100 && npc.hunger > 35 && npc.thirst > 35) {
        return { kind: 'warm_spot', task: 'warm_spot', pos: nearestHeatedSpot(npc) };
      }
      return { kind: 'camp', task: 'eat_drink_rest', pos: CAMP };
    }
    case 'assist_ally': {
      const needy = state.npcs
        .filter(other => other !== npc)
        .sort((a, b) => a.energy - b.energy)[0];
      if (needy && needy.energy < 40) return { kind: 'ally', ally: needy, pos: needy };
      return { kind: 'camp', task: 'eat_drink_rest', pos: CAMP };
    }
    default:
      return { kind: 'camp', task: 'eat_drink_rest', pos: CAMP };
  }
}

function updateTerrainAndVitals(state, npc, dt) {
  const terrain = getTerrainAt(npc.x, npc.z, state);
  npc.currentBiome = terrain.biome.id;
  const isNight = daylightAt(state.time) < 0.18;
  const storm = state.incident.type === 'storm';
  const fog = state.incident.type === 'fog';

  // Hunger and thirst ticks
  npc.hunger = clamp(npc.hunger - dt * 0.35 * NEED_RATE);
  npc.thirst = clamp(npc.thirst - dt * 0.5 * NEED_RATE * (state.incident.type === 'drought' ? 1.25 : 1));
  if (npc.hunger === 0 || npc.thirst === 0) {
    npc.energy = clamp(npc.energy - dt * 0.65 * NEED_RATE);
  }

  // Warmth & fire proximity
  const fireSpot = OUTPOST_FIRES.find(f => distance(npc, f) <= f.radius + 10);
  const campHasFuel = state.stock.wood > 0 || state.stock.coal > 0 || state.stoneHearth;
  if (fireSpot && (fireSpot.id !== 'camp_hearth' || campHasFuel)) {
    const bonus = state.stoneHearth && fireSpot.id === 'camp_hearth' ? 1.4 : 1;
    npc.warmth = clamp(npc.warmth + dt * fireSpot.warmthRate * bonus);
  } else if (!storm && !isNight) {
    npc.warmth = clamp(npc.warmth + dt * 0.55);
  } else {
    const coldRate = storm ? 0.92 : 0.28 * terrain.biome.nightDanger;
    npc.warmth = clamp(npc.warmth - dt * coldRate);
  }

  if (npc.warmth < 22) {
    npc.energy = clamp(npc.energy - dt * (storm ? 0.42 : 0.18));
    if (storm) {
      npc.pendingReward -= dt * 0.45;
      npc.pendingReason = 'Nhiễm lạnh ngoài trời khi bão';
    }
  }

  // Hazard and beacon penalties
  if (terrain.hazard) {
    const mult = isNight || fog || storm ? 1.15 : 0.5;
    npc.energy = clamp(npc.energy - dt * terrain.hazard.energyDrain * 0.45 * mult);
    npc.pendingReward -= dt * 0.75 * mult;
    npc.pendingReason = `Vào ${terrain.hazard.name}`;
  }
  if (terrain.inBeacon) {
    npc.pendingReward -= dt * 1.8;
    npc.pendingReason = 'Đi vào vùng biển cảnh báo';
  }
  return terrain;
}

function move(state, npc, target, dt, terrain) {
  const dx = target.x - npc.x;
  const dz = target.z - npc.z;
  const gap = Math.hypot(dx, dz);
  if (gap < 3.4) {
    npc.path = [];
    return true;
  }

  const key = `${Math.round(target.x)}:${Math.round(target.z)}`;
  if (!npc.path.length || npc.targetKey !== key) {
    npc.path = findPath(state, npc.x, npc.z, target.x, target.z);
    npc.targetKey = key;
  }

  while (npc.path.length > 1 && Math.hypot(npc.path[0].x - npc.x, npc.path[0].z - npc.z) < 4.5) {
    npc.path.shift();
  }

  const nextPt = npc.path[0] || target;
  const wx = nextPt.x - npc.x;
  const wz = nextPt.z - npc.z;
  const wGap = Math.hypot(wx, wz);
  if (wGap < 0.05) {
    if (npc.path.length > 1) npc.path.shift();
    return gap < 3.5;
  }

  const fogMult = state.incident.type === 'fog' ? 0.88 : 1;
  const speed = 15 * terrain.speedMult * fogMult * (npc.energy < 20 ? 0.72 : 1);
  const stride = Math.min(wGap, speed * dt);
  const nx = npc.x + (wx / wGap) * stride;
  const nz = npc.z + (wz / wGap) * stride;

  if (canWalk(nx, nz, state)) {
    npc.x = nx;
    npc.z = nz;
  } else if (canWalk(nx, npc.z, state)) {
    npc.x = nx;
  } else if (canWalk(npc.x, nz, state)) {
    npc.z = nz;
  } else if ((npc.repathCooldown || 0) <= 0) {
    npc.path = findPath(state, npc.x, npc.z, target.x, target.z);
    npc.repathCooldown = 0.6;
  }
  if (npc.repathCooldown > 0) npc.repathCooldown = Math.max(0, npc.repathCooldown - dt);

  npc.heading = Math.atan2(wz, wx);
  npc.energy = clamp(npc.energy - dt * 0.085 * terrain.energyMult);
  return Math.hypot(target.x - npc.x, target.z - npc.z) < 3.4;
}

function finishRLStep(state, npc, reward, reason = '') {
  if (!npc.lastStateKey || !npc.lastAction) {
    npc.pendingReward = 0;
    npc.pendingReason = '';
    return;
  }
  const samePeers = state.npcs.filter(o => o !== npc && o.lastAction === npc.lastAction).length;
  const diversityBonus = npc.lastAction.startsWith('gather_') && samePeers === 0 ? 2 : 0;
  const totalReward = reward + npc.pendingReward + diversityBonus;
  const finalReason = reason || npc.pendingReason;

  const nextStateKey = encodeState(state, npc, daylightAt);
  const nextValid = getValidActions(state, npc);
  learnTransition(
    npc.rl,
    npc.lastStateKey,
    npc.lastAction,
    totalReward,
    nextStateKey,
    nextValid,
    state.day,
    finalReason
  );
  npc.pendingReward = 0;
  npc.pendingReason = '';
  npc.action = null;
  npc.task = null;
  npc.path = [];
  npc.actionElapsed = 0;
}

function selectNextRLAction(state, npc) {
  const stateKey = encodeState(state, npc, daylightAt);
  const valid = getValidActions(state, npc);
  npc.lastStateKeyCandidate = stateKey;
  const choice = selectAction(npc.rl, state, npc, valid, Math.random, stateKey);
  npc.lastStateKey = stateKey;
  npc.lastAction = choice.action;
  npc.action = choice.action;
  npc.explored = choice.explored;
  npc.topChoices = choice.topChoices;
  npc.actionElapsed = 0;
  npc.path = [];

  const resolved = resolveActionTarget(state, npc, choice.action);
  if (resolved.kind === 'node' && resolved.node) {
    npc.task = resolved.node.id;
  } else if (resolved.kind === 'ally') {
    npc.task = `assist:${resolved.ally.id}`;
  } else {
    npc.task = resolved.task || 'eat_drink_rest';
  }
}

function performDelivery(state, npc) {
  const item = npc.carry;
  const qty = npc.carryAmount || 1;
  if (!item) return { reward: -2, reason: '' };

  let reward = 0;
  const needWeight = priorities[state.priority]?.[item] ?? 1;
  if (item === 'reeds') {
    const scarce = state.stock.reeds < 14 || state.stock.food < 14;
    state.stock.reeds += qty;
    state.stock.food += 1;
    if (scarce) reward += 10;
    else if (state.stock.reeds < 24) reward += 3;
    if (state.stock.food < 6) reward += 6;
  } else if (item === 'herbs') {
    const scarce = state.stock.herbs < 12;
    state.stock.herbs += qty;
    state.stock.food += 1;
    if (scarce) reward += 10;
    else if (state.stock.herbs < 24) reward += 3;
  } else if (item === 'relic') {
    const scarce = state.stock.relics < 6;
    state.stock.relics += qty;
    state.toolBonus = Number(Math.min(2.0, 1 + state.stock.relics * 0.15).toFixed(2));
    reward += scarce ? 14 : 3;
  } else {
    const cur = state.stock[item] ?? 0;
    const lowStock = cur < 6;
    const moderate = cur < 18;
    state.stock[item] = cur + qty;
    if (lowStock) reward += 13;
    else if (moderate) reward += 7;
    else if (cur < 28) reward += 2;
  }
  if (needWeight > 1.2 && (state.stock[item] ?? 0) < 24) reward += 5;
  if (npc.skill === item && (state.stock[item] ?? 0) < 24) reward += 3;

  const labels = {
    water: 'nước',
    food: 'thức ăn',
    wood: 'gỗ',
    coal: 'than & đá',
    reeds: 'cá & lau sậy',
    herbs: 'nấm & thảo dược',
    relic: 'hạt giống & cổ vật',
  };
  npc.activity = `Đã mang ${labels[item] || item} về kho`;
  npc.carry = null;
  npc.carryAmount = 0;
  npc.recover = 0.55;
  return { reward, reason: `Gửi ${labels[item] || item} về kho` };
}

function workAtCamp(state, npc, dt) {
  if (npc.task === 'deliver') {
    const res = performDelivery(state, npc);
    finishRLStep(state, npc, res.reward, res.reason);
    return;
  }

  if (npc.task === 'build_or_garden') {
    if (!state.stoneHearth && state.stock.coal >= 4) {
      npc.work += dt;
      npc.activity = 'Xây bếp đá giữ than';
      if (npc.work >= 4.2) {
        npc.work = 0;
        state.stock.coal -= 4;
        state.stoneHearth = true;
        log(state, `${npc.name} đã dựng xong Bếp đá giữ ấm qua bão!`);
        finishRLStep(state, npc, 18, 'Xây bếp đá chống bão');
      }
      return;
    }
    if (state.shelter < 100 && (state.stock.reeds >= 3 || state.stock.wood >= 4)) {
      npc.work += dt;
      npc.activity = 'Dựng nơi trú';
      if (npc.work >= 4.2) {
        npc.work = 0;
        if (state.stock.reeds >= 3) state.stock.reeds -= 3;
        else state.stock.wood -= 4;
        state.shelter = Math.min(100, state.shelter + 25);
        log(state, `${npc.name} đã dựng ${state.shelter}% nơi trú.`);
        finishRLStep(state, npc, 16, `Dựng nơi trú đạt ${state.shelter}%`);
      }
      return;
    }
    if (!state.gardenReady && state.stock.wood >= 2 && state.stock.food >= 3 && state.shelter >= 35) {
      npc.work += dt;
      npc.activity = 'Chuẩn bị vườn';
      if (npc.work >= 3.8) {
        npc.work = 0;
        state.stock.wood -= 2;
        state.stock.food -= 3;
        state.gardenReady = true;
        log(state, `${npc.name} đã trồng vườn đầu tiên.`);
        finishRLStep(state, npc, 15, 'Trồng vườn lương thực');
      }
      return;
    }
    finishRLStep(state, npc, -2);
    return;
  }

  // eat_drink_rest or warm_spot
  const wasLow = npc.energy < 52 || npc.hunger < 52 || npc.thirst < 52 || npc.warmth < 50;
  const inStorm = state.incident.type === 'storm';

  if (npc.task === 'eat_drink_rest' && distance(npc, CAMP) < 12) {
    if (npc.thirst < 65 && state.stock.water > 0) {
      state.stock.water--;
      npc.thirst = clamp(npc.thirst + 62);
    }
    if (npc.hunger < 65 && state.stock.food > 0) {
      state.stock.food--;
      npc.hunger = clamp(npc.hunger + 64);
    }
    if (npc.energy < 38 && state.stock.herbs > 0) {
      state.stock.herbs--;
      npc.energy = clamp(npc.energy + 32);
    }
  }

  npc.energy = clamp(npc.energy + dt * (state.shelter >= 100 ? 14 : 10));
  npc.warmth = clamp(npc.warmth + dt * 18);
  npc.activity = inStorm ? 'Trú bão & sưởi ấm' : 'Nghỉ ngơi & hồi sức';

  const minStay = inStorm ? 5.0 : wasLow ? 1.2 : 4.5;
  const ready = npc.energy >= 80 && npc.warmth >= 75 && npc.actionElapsed >= minStay;
  if (!ready && npc.actionElapsed < 14) return;

  const reward = wasLow || inStorm ? 12 : -1;
  const reason = inStorm ? 'Trú bão an toàn tại lửa ấm' : wasLow ? 'Ăn uống nghỉ ngơi đúng lúc' : 'Nghỉ khi đang sung sức';
  if (!wasLow && !inStorm) npc.recover = 1.2;
  finishRLStep(state, npc, reward, reason);
}

function handleExhaustion(state, npc) {
  state.exhaustions++;
  log(state, `${npc.name} bị kiệt sức tại ${getBiomeAt(npc.x, npc.z).name}, được đưa về trại hồi sức!`);
  finishRLStep(state, npc, -26, 'Kiệt sức ngoài trời');
  npc.x = spawn[npc.id][0];
  npc.z = spawn[npc.id][1];
  npc.energy = 58;
  npc.warmth = 78;
  npc.carry = null;
  npc.carryAmount = 0;
  npc.recover = 3.0;
  npc.phase = 'work';
  npc.activity = 'Hồi phục tại trại';

  if (state.npcs.every(n => n.energy < 8)) {
    state.finished = true;
    state.outcome = 'Cả nhóm kiệt sức cùng lúc. Hãy dùng biển cảnh báo hoặc nhắc nhở RL để điều chỉnh.';
  }
}

function stepNpc(state, npc, dt) {
  const terrain = updateTerrainAndVitals(state, npc, dt);

  if (npc.energy <= 0.2) {
    handleExhaustion(state, npc);
    return;
  }

  if (npc.recover > 0) {
    npc.recover = Math.max(0, npc.recover - dt);
    npc.phase = 'work';
    return;
  }

  if (!npc.action) selectNextRLAction(state, npc);
  npc.actionElapsed += dt;

  // Timeout safeguard so no NPC ever loops forever on a single macro-action
  if (npc.actionElapsed > 48 && !npc.carry) {
    finishRLStep(state, npc, -4, 'Hết giờ hoàn thành mục tiêu');
    return;
  }

  // Handle ally assistance
  if (npc.task?.startsWith('assist:')) {
    const allyId = Number(npc.task.split(':')[1]);
    const ally = state.npcs[allyId];
    if (!ally || ally.energy >= 55) {
      finishRLStep(state, npc, 4);
      return;
    }
    if (!move(state, npc, ally, dt, terrain)) {
      npc.phase = 'walk';
      npc.activity = `Đến hỗ trợ ${ally.name}`;
      return;
    }
    npc.phase = 'work';
    ally.energy = clamp(ally.energy + 30);
    ally.warmth = clamp(ally.warmth + 22);
    if (state.stock.herbs > 0) state.stock.herbs--;
    else if (state.stock.food > 0) state.stock.food--;
    log(state, `${npc.name} đã hỗ trợ ${ally.name} hồi phục sức lực!`);
    finishRLStep(state, npc, 18, `Hỗ trợ đồng đội ${ally.name}`);
    return;
  }

  const node = state.nodes.find(item => item.id === npc.task);
  let target = node;
  if (!target) {
    if (npc.task === 'warm_spot') target = nearestHeatedSpot(npc);
    else target = CAMP;
  }

  if (!move(state, npc, target, dt, terrain)) {
    npc.phase = 'walk';
    npc.activity = node
      ? `Đi đến ${node.name}`
      : npc.carry
        ? 'Mang về kho'
        : npc.task === 'warm_spot'
          ? 'Tìm lửa sưởi ấm'
          : 'Về trại';
    return;
  }

  npc.phase = 'work';
  if (!node) {
    workAtCamp(state, npc, dt);
    return;
  }

  if (!node.amount && node.kind !== 'water') {
    finishRLStep(state, npc, -3, `${node.name} tạm hết tài nguyên`);
    return;
  }

  const workSpeed = state.toolBonus || 1;
  npc.work += dt * workSpeed;
  const gatherLabels = {
    water: 'Lấy nước',
    food: 'Hái quả',
    wood: 'Khai thác gỗ',
    coal: 'Cuốc đá & than',
    reeds: 'Thu hoạch cá & lau',
    herbs: 'Hái nấm & thảo dược',
    relic: 'Tìm hạt giống & cổ vật',
  };
  npc.activity = gatherLabels[node.kind] || 'Thu thập';
  if (npc.work < 3.0) return;

  npc.work = 0;
  if (node.kind !== 'water' || state.incident.type === 'drought') {
    node.amount = Math.max(0, node.amount - 1);
  }
  npc.carry = node.kind;
  npc.carryAmount = node.yield || 1;
  npc.energy = clamp(npc.energy - 2);

  // Reward gathering step when stock isn't already overstocked, then transition into deliver
  const stockKey = node.kind === 'relic' ? 'relics' : node.kind;
  const gatherBonus = (state.stock[stockKey] ?? 0) < 16 ? 6 : 0;
  finishRLStep(state, npc, gatherBonus, `Thu được ${gatherLabels[node.kind]?.toLowerCase() || node.kind}`);
  npc.lastStateKeyCandidate = encodeState(state, npc, daylightAt);
  npc.lastStateKey = npc.lastStateKeyCandidate;
  npc.lastAction = 'deliver';
  npc.action = 'deliver';
  npc.task = 'deliver';
}

export function stepGame(state, dt) {
  if (state.finished || dt <= 0) return;
  dt = Math.min(dt, 0.25);
  state.time += dt;

  // Incident timer and automatic scheduler
  if (state.incident.type !== 'none') {
    state.incident.remaining -= dt;
    if (state.incident.remaining <= 0) {
      const survivedType = state.incident.type;
      triggerIncident(state, 'none');
      // Reward NPCs for surviving the incident
      for (const npc of state.npcs) {
        if (npc.id !== 0 || !state.controlled) {
          npc.pendingReward += npc.energy > 30 ? 12 : 4;
          npc.pendingReason = `Vượt qua ${INCIDENT_DEFS[survivedType]?.name || 'biến cố'}`;
        }
      }
    }
  } else {
    state.incident.cooldown -= dt;
    if (state.incident.cooldown <= 0) {
      const nextType = INCIDENT_ORDER[state.nextIncidentIndex % INCIDENT_ORDER.length];
      state.nextIncidentIndex++;
      triggerIncident(state, nextType);
    }
  }

  for (const [i, npc] of state.npcs.entries()) {
    if (i !== 0 || !state.controlled) stepNpc(state, npc, dt);
  }

  if (state.controlled) {
    const player = state.npcs[0];
    player.currentBiome = getBiomeAt(player.x, player.z).id;
    if (distance(player, CAMP) < 18) {
      if (player.thirst < 45 && state.stock.water > 0) {
        state.stock.water--;
        player.thirst = clamp(player.thirst + 62);
      }
      if (player.hunger < 45 && state.stock.food > 0) {
        state.stock.food--;
        player.hunger = clamp(player.hunger + 64);
      }
      if (player.energy < 35) player.energy = clamp(player.energy + dt * 8);
      player.warmth = clamp(player.warmth + dt * 16);
    } else {
      const fireSpot = OUTPOST_FIRES.find(f => distance(player, f) <= f.radius);
      if (fireSpot) player.warmth = clamp(player.warmth + dt * fireSpot.warmthRate);
      else if (state.incident.type === 'storm') player.warmth = clamp(player.warmth - dt * 2.6);
    }
  }

  if (state.time < DAY_SECONDS) return;
  state.time -= DAY_SECONDS;
  state.day++;

  for (const node of state.nodes) {
    if (node.kind === 'water' && state.incident.type === 'drought') {
      node.amount = Math.min(node.maximum, node.amount + 2);
    } else {
      node.amount = Math.min(node.maximum, node.amount + node.rate);
    }
  }
  if (state.gardenReady) {
    state.stock.food += 5 + Math.min(3, state.stock.relics);
    log(state, `Vườn thu hoạch được ${5 + Math.min(3, state.stock.relics)} phần thức ăn.`);
  }

  const nightFuel = state.incident.type === 'storm' && !state.stoneHearth ? 3 : 2;
  if (state.stock.coal >= 1 && state.stoneHearth) {
    state.stock.coal--;
  } else if (state.stock.wood >= nightFuel) {
    state.stock.wood -= nightFuel;
  } else {
    state.stock.wood = 0;
    for (const npc of state.npcs) npc.energy = clamp(npc.energy - 10);
  }

  for (const npc of state.npcs) {
    if (npc.id !== 0 || !state.controlled) {
      if (npc.energy > 30 && npc.hunger > 25 && npc.thirst > 25) {
        npc.pendingReward += 8;
      }
    }
  }

  if (state.day === 8 && !state.milestone7) {
    state.milestone7 = true;
    const msg = state.shelter >= 100
      ? 'Cột mốc 7 ngày hoàn tất! Nhóm đã dựng xong nơi trú và tiếp tục thích nghi sinh tồn.'
      : 'Qua 7 ngày sinh tồn! Tiếp tục huấn luyện RL thích nghi các vùng đất mới.';
    state.outcome = msg;
    log(state, msg);
  } else {
    log(state, 'Một ngày mới bắt đầu.');
  }
}

export function interact(state) {
  const npc = state.npcs[0];
  if (!state.controlled || state.finished) return '';
  const nearest = state.nodes
    .filter(node => node.kind !== 'garden')
    .sort((a, b) => distance(npc, a) - distance(npc, b))[0];

  if (npc.carry && distance(npc, CAMP) < 18) {
    const res = performDelivery(state, npc);
    return `An Kha: ${res.reason}.`;
  }
  if (!npc.carry && nearest && distance(npc, nearest) < 20 && (nearest.amount > 0 || (nearest.kind === 'water' && state.incident.type !== 'drought'))) {
    if (nearest.kind !== 'water' || state.incident.type === 'drought') {
      nearest.amount = Math.max(0, nearest.amount - 1);
    }
    npc.carry = nearest.kind;
    npc.carryAmount = nearest.yield || 1;
    return `An Kha lấy từ ${nearest.name}. Mang về trại.`;
  }
  if (distance(npc, CAMP) < 18) return 'Đến gần nguồn tài nguyên ở các vùng để lấy.';
  return 'Đến gần nguồn tài nguyên hoặc trở về kho.';
}
