export const RL_ACTIONS = [
  'gather_water',
  'gather_food',
  'gather_wood',
  'gather_coal',
  'gather_marsh',
  'explore_ruins',
  'deliver',
  'eat_drink_rest',
  'build_or_garden',
  'assist_ally',
];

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

const TIME_LABELS = {
  day: 'Ban ngày',
  night: 'Ban đêm',
  storm: 'Bão lớn',
  fog: 'Sương mù',
  drought: 'Hạn hán',
  rockslide: 'Đá lở',
};

const VITAL_LABELS = {
  crit: 'Nguy kịch',
  low: 'Mệt / đói',
  ok: 'Khỏe',
};

const STOCK_LABELS = {
  water: 'Thiếu nước',
  food: 'Thiếu ăn',
  shelter: 'Cần dựng trú',
  wood: 'Thiếu gỗ',
  coal: 'Thiếu than',
  balanced: 'Kho ổn',
};

export function createAgentMemory(name) {
  return {
    name,
    q: {},
    updates: 0,
    totalReward: 0,
    recentRewards: [],
    epsilon: 0.38,
    alpha: 0.28,
    gamma: 0.88,
    lessons: [],
  };
}

export function encodeState(state, npc, daylightAt) {
  const vital =
    npc.energy < 28 || npc.hunger < 30 || npc.thirst < 30 || npc.warmth < 28
      ? 'crit'
      : npc.energy < 58 || npc.hunger < 55 || npc.thirst < 55 || npc.warmth < 55
        ? 'low'
        : 'ok';

  const incType = state.incident?.type && state.incident.type !== 'none'
    ? state.incident.type
    : daylightAt(state.time) < 0.18
      ? 'night'
      : 'day';

  const s = state.stock;
  let stockNeed = 'balanced';
  if (s.water < 4) stockNeed = 'water';
  else if (s.food < 4) stockNeed = 'food';
  else if (state.shelter < 100 && (s.wood >= 4 || s.reeds >= 3)) stockNeed = 'shelter';
  else if (s.wood < 5) stockNeed = 'wood';
  else if (s.coal < 3) stockNeed = 'coal';

  const distCamp = Math.hypot(npc.x, npc.z);
  const loc = distCamp < 44 ? 'camp' : 'outer';

  const allyDown = state.npcs.some(other => other !== npc && other.energy < 30) ? 'ally' : 'solo';
  return `${vital}|${incType}|${stockNeed}|${loc}|${allyDown}`;
}

export function describeState(stateKey) {
  if (!stateKey) return 'Chưa quan sát';
  const [vital, timeInc, stockNeed, loc, ally] = stateKey.split('|');
  const parts = [
    VITAL_LABELS[vital] || vital,
    TIME_LABELS[timeInc] || timeInc,
    STOCK_LABELS[stockNeed] || stockNeed,
    loc === 'camp' ? 'Gần trại' : 'Ngoài vùng xa',
  ];
  if (ally === 'ally') parts.push('Đồng đội yếu');
  return parts.join(' · ');
}

export function getValidActions(state, npc) {
  if (npc.carry) {
    if (npc.energy < 20 || npc.warmth < 20) return ['eat_drink_rest', 'deliver'];
    return ['deliver'];
  }
  const actions = ['eat_drink_rest'];
  const nodeById = id => state.nodes.find(n => n.id === id);

  const spring = nodeById('spring');
  if (spring && spring.amount > 0) actions.push('gather_water');

  const berries = nodeById('berries');
  if (berries && berries.amount > 0) actions.push('gather_food');

  const wood = nodeById('wood');
  const deepWood = nodeById('deep_wood');
  if ((wood && wood.amount > 0) || (deepWood && deepWood.amount > 0)) {
    actions.push('gather_wood');
  }

  const coal = nodeById('gorge_coal');
  if (coal && coal.amount > 0) actions.push('gather_coal');

  const marsh = nodeById('marsh_catch');
  if (marsh && marsh.amount > 0) actions.push('gather_marsh');

  const herbs = nodeById('forest_herbs');
  const relics = nodeById('ruins_relics');
  if ((herbs && herbs.amount > 0) || (relics && relics.amount > 0)) {
    actions.push('explore_ruins');
  }

  const canBuild =
    (state.shelter < 100 && (state.stock.wood >= 4 || state.stock.reeds >= 3)) ||
    (!state.gardenReady && state.stock.wood >= 2 && state.stock.food >= 3 && state.shelter >= 35) ||
    (!state.stoneHearth && state.stock.coal >= 4);
  if (canBuild) actions.push('build_or_garden');

  if (state.npcs.some(other => other !== npc && other.energy < 35)) {
    actions.push('assist_ally');
  }

  return actions;
}

function getQ(agent, stateKey, action) {
  return agent.q[stateKey]?.[action] ?? 0;
}

export function selectAction(agent, state, npc, validActions, rng = Math.random, explicitStateKey = '') {
  const stateKey = explicitStateKey || npc.lastStateKeyCandidate || '';
  agent.epsilon = Math.max(0.06, 0.38 * Math.pow(0.988, agent.updates));

  const scored = validActions.map(action => ({
    action,
    label: ACTION_LABELS[action] || action,
    q: getQ(agent, stateKey, action),
  }));
  scored.sort((a, b) => b.q - a.q);

  let chosen = scored[0]?.action ?? 'eat_drink_rest';
  let explored = false;

  if (validActions.length > 1 && rng() < agent.epsilon) {
    chosen = validActions[Math.floor(rng() * validActions.length)];
    explored = true;
  } else {
    const topQ = scored[0]?.q ?? 0;
    const ties = scored.filter(item => Math.abs(item.q - topQ) < 0.05);
    if (ties.length > 1) {
      chosen = ties[Math.floor(rng() * ties.length)].action;
    }
  }

  return {
    action: chosen,
    explored,
    topChoices: scored.slice(0, 3),
  };
}

export function recordLesson(agent, day, stateKey, action, reward, reason = '') {
  const actLabel = ACTION_LABELS[action] || action;
  const [, timeInc] = (stateKey || '').split('|');
  const ctx = TIME_LABELS[timeInc] || 'Trại';
  const sign = reward >= 0 ? `+${Math.round(reward)}` : `${Math.round(reward)}`;
  const text = reason
    ? `Ngày ${day}: ${reason} (${sign})`
    : reward >= 0
      ? `Ngày ${day}: ${actLabel} khi ${ctx.toLowerCase()} hiệu quả (${sign})`
      : `Ngày ${day}: Tránh ${actLabel.toLowerCase()} khi ${ctx.toLowerCase()} (${sign})`;

  agent.lessons = [text, ...agent.lessons.filter(item => item !== text)].slice(0, 5);
}

export function learnTransition(agent, prevKey, action, reward, nextKey, nextValidActions, day = 1, reason = '') {
  if (!prevKey || !action || !Number.isFinite(reward)) return;
  if (!agent.q[prevKey]) agent.q[prevKey] = {};

  let maxNextQ = 0;
  if (nextValidActions && nextValidActions.length > 0) {
    maxNextQ = -Infinity;
    for (const nextAct of nextValidActions) {
      const val = getQ(agent, nextKey, nextAct);
      if (val > maxNextQ) maxNextQ = val;
    }
    if (!Number.isFinite(maxNextQ)) maxNextQ = 0;
  }

  const oldQ = getQ(agent, prevKey, action);
  const nextQ = Math.max(-120, Math.min(120, oldQ + agent.alpha * (reward + agent.gamma * maxNextQ - oldQ)));
  agent.q[prevKey][action] = Number(nextQ.toFixed(3));

  agent.updates++;
  agent.totalReward = Number((agent.totalReward + reward).toFixed(2));
  agent.recentRewards.push(reward);
  if (agent.recentRewards.length > 25) agent.recentRewards.shift();

  if (Math.abs(reward) >= 8 || reason) {
    recordLesson(agent, day, prevKey, action, reward, reason);
  }
}

export function applyPlayerFeedback(agent, lastStateKey, lastAction, delta, day = 1) {
  if (!lastStateKey || !lastAction) return false;
  if (!agent.q[lastStateKey]) agent.q[lastStateKey] = {};
  const oldQ = getQ(agent, lastStateKey, lastAction);
  agent.q[lastStateKey][lastAction] = Number(Math.max(-120, Math.min(120, oldQ + delta * 0.65)).toFixed(3));
  agent.totalReward = Number((agent.totalReward + delta).toFixed(2));
  agent.recentRewards.push(delta);
  if (agent.recentRewards.length > 25) agent.recentRewards.shift();
  const verb = delta >= 0 ? 'Người chơi khen' : 'Người chơi nhắc';
  recordLesson(agent, day, lastStateKey, lastAction, delta, `${verb} "${ACTION_LABELS[lastAction] || lastAction}"`);
  return true;
}

export function rollingAverageReward(agent) {
  if (!agent?.recentRewards?.length) return 0;
  const sum = agent.recentRewards.reduce((acc, v) => acc + v, 0);
  return sum / agent.recentRewards.length;
}

export function hydrateAgentMemory(saved, name) {
  const fresh = createAgentMemory(name);
  if (!saved || typeof saved !== 'object') return fresh;
  return {
    name,
    q: saved.q && typeof saved.q === 'object' ? saved.q : {},
    updates: Number.isFinite(saved.updates) ? saved.updates : 0,
    totalReward: Number.isFinite(saved.totalReward) ? saved.totalReward : 0,
    recentRewards: Array.isArray(saved.recentRewards) ? saved.recentRewards.slice(-25) : [],
    epsilon: Number.isFinite(saved.epsilon) ? saved.epsilon : 0.38,
    alpha: 0.28,
    gamma: 0.88,
    lessons: Array.isArray(saved.lessons) ? saved.lessons.slice(0, 5) : [],
  };
}
