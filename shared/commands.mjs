// Player commands, validated and applied to a game state.
// Used by the server (shared world) and by the offline client (play.html / .exe),
// so both modes follow exactly the same rules.
import {
  startNewRound,
  findNpc,
  setPriority,
  setSpeed,
  triggerIncident,
  toggleBeacon,
  giveFeedback,
  resetRL,
  INCIDENT_DEFS,
  ACTION_LABELS,
  FEEDBACK_WEIGHT,
  currentStateKey,
  currentQRow,
  saveableRl,
  SKILL_INFO,
  setSkillsOn,
  RECIPES,
  DISASTER_DEFS,
  triggerDisaster,
  WORLD_RADIUS,
} from './sim.mjs';

export const FEEDBACK_DELTA = 15;
export const MAP_LIMIT = WORLD_RADIUS;
export const SPEED_STEPS = [1, 4, 10, 20];
export const PRIORITY_VALUES = ['balanced', 'water', 'food', 'shelter', 'coal'];

/**
 * Commands that change the shared environment. In the online world only admins may use them;
 * normal players can only reward or punish their own agent ('feedback').
 */
export const ADMIN_COMMANDS = new Set(['speed', 'restart', 'resetRL', 'priority', 'incident', 'disaster', 'beacon', 'skills']);

const finite = v => typeof v === 'number' && Number.isFinite(v);

/**
 * Checks the shape of a command coming from an untrusted client.
 * Returns a clean copy, or null when the command is malformed.
 */
export function sanitizeCommand(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') return null;
  switch (raw.type) {
    case 'priority':
      return PRIORITY_VALUES.includes(raw.value) ? { type: 'priority', value: raw.value } : null;
    case 'incident':
      return typeof raw.value === 'string' && Object.hasOwn(INCIDENT_DEFS, raw.value) ? { type: 'incident', value: raw.value } : null;
    case 'disaster':
      return typeof raw.value === 'string' && (raw.value === 'clear' || Object.hasOwn(DISASTER_DEFS, raw.value)) ? { type: 'disaster', value: raw.value } : null;
    case 'clinic':
      if (!Number.isInteger(raw.reqId) || raw.reqId < 1 || typeof raw.accept !== 'boolean') return null;
      return { type: 'clinic', reqId: raw.reqId, accept: raw.accept };
    case 'beacon':
      if (!finite(raw.x) || !finite(raw.z)) return null;
      return {
        type: 'beacon',
        x: Math.max(-MAP_LIMIT, Math.min(MAP_LIMIT, raw.x)),
        z: Math.max(-MAP_LIMIT, Math.min(MAP_LIMIT, raw.z)),
      };
    case 'feedback':
      if (!Number.isInteger(raw.npc) || raw.npc < 0 || raw.npc > 1e9) return null;
      if (raw.sign !== 1 && raw.sign !== -1) return null;
      if (typeof raw.action !== 'string' || !Object.hasOwn(ACTION_LABELS, raw.action)) return null;
      return { type: 'feedback', npc: raw.npc, action: raw.action, sign: raw.sign };
    case 'speed':
      return SPEED_STEPS.includes(raw.value) ? { type: 'speed', value: raw.value } : null;
    case 'restart':
    case 'resetRL':
      return { type: raw.type };
    case 'skills':
      return typeof raw.value === 'boolean' ? { type: 'skills', value: raw.value } : null;
    case 'revive':
      return typeof raw.skill === 'string' && Object.hasOwn(SKILL_INFO, raw.skill)
        ? { type: 'revive', skill: raw.skill, useSaved: Boolean(raw.useSaved) }
        : null;
    case 'saveModel':
      return { type: 'saveModel' };
    case 'craft':
      return typeof raw.recipe === 'string' && Object.hasOwn(RECIPES, raw.recipe) ? { type: 'craft', recipe: raw.recipe } : null;
    default:
      return null;
  }
}

/**
 * Applies a sanitized command.
 * Returns { ok, message, state } — `state` is the (possibly replaced) game state.
 */
export function applyCommand(state, cmd, actor = 'Người chơi') {
  switch (cmd.type) {
    case 'priority':
      setPriority(state, cmd.value);
      return { ok: true, message: 'Đã đổi ưu tiên tài nguyên.', state };
    case 'incident':
      triggerIncident(state, cmd.value);
      return { ok: true, message: `Đã kích hoạt: ${state.incident.name}`, state };
    case 'disaster':
      triggerDisaster(state, cmd.value);
      return { ok: true, message: cmd.value === 'clear' ? 'Đã xoá thiên tai.' : `Đã kích hoạt thiên tai: ${DISASTER_DEFS[cmd.value]?.name || cmd.value}`, state };
    case 'beacon': {
      const added = toggleBeacon(state, cmd.x, cmd.z);
      return {
        ok: true,
        message: added ? 'Đã cắm biển cảnh báo tại tâm camera (RL sẽ tránh vùng này).' : 'Đã gỡ biển cảnh báo.',
        state,
      };
    }
    case 'feedback': {
      const npc = findNpc(state, cmd.npc);
      if (!npc) return { ok: false, message: 'Không tìm thấy nhân vật.', state };
      if (npc.dead) return { ok: false, message: `${npc.name} đã mất, không thể huấn luyện nữa.`, state };
      const ok = giveFeedback(state, cmd.npc, cmd.sign * FEEDBACK_DELTA, cmd.action);
      if (!ok) return { ok: false, message: 'Không đánh giá được việc này.', state };
      const verb = cmd.sign > 0 ? `${actor} khen` : `${actor} nhắc`;
      const target = npc.name === actor ? 'nhân vật của mình' : npc.name;
      const q = (cmd.sign * FEEDBACK_DELTA * FEEDBACK_WEIGHT).toFixed(1);
      return { ok: true, message: `${verb} ${target} việc "${ACTION_LABELS[cmd.action]}" (Q ${cmd.sign > 0 ? '+' : ''}${q})`, state };
    }
    case 'speed':
      setSpeed(state, cmd.value);
      return { ok: true, message: `Tốc độ ${state.speed}×`, state };
    case 'restart':
      return { ok: true, message: 'Ván mới bắt đầu. Mọi nhân vật (cả của người chơi) bắt đầu lại từ đầu.', state: startNewRound(state) };
    case 'resetRL':
      resetRL(state);
      return { ok: true, message: 'Đã đặt lại trí nhớ RL của mọi nhân vật.', state };
    case 'skills':
      setSkillsOn(state, cmd.value);
      return { ok: true, message: cmd.value ? 'Đã bật nghề nghiệp.' : 'Đã tắt nghề nghiệp (không ai được thưởng thêm theo nghề).', state };
    case 'craft':
    case 'clinic':
    case 'revive':
    case 'saveModel':
      // Handled by the server room, which knows whose character it is.
      return { ok: false, message: 'Chỉ dùng được trong thế giới online.', state };
    default:
      return { ok: false, message: 'Lệnh không hợp lệ.', state };
  }
}

/** The part of the state that clients need (drops the large Q-tables and paths). */
export function publicState(state) {
  const best = state.bestModel;
  return {
    ...state,
    // Who holds the saved record brain; the network itself stays on the server.
    bestModel: best ? { id: best.id, name: best.name, rebirths: best.rebirths, day: best.day } : null,
    npcs: state.npcs.map(({ path, rl, lastFeatures, ...npc }) => ({
      ...npc,
      // The situation the agent is in right now and what it has learned about it:
      // the feedback panel shows this next to each action.
      stateNow: currentStateKey(state, { ...npc, rl }),
      qNow: currentQRow(state, { ...npc, rl }),
      rl: {
        epsilon: rl.epsilon,
        updates: rl.updates,
        totalReward: rl.totalReward,
        recentRewards: rl.recentRewards,
        lessons: rl.lessons,
      },
    })),
  };
}

/** Compact per-NPC motion data, sent often. */
export function motionFrame(state) {
  return {
    time: state.time,
    day: state.day,
    npcs: state.npcs.map(n => [
      n.id,
      Math.round(n.x * 100) / 100,
      Math.round(n.z * 100) / 100,
      Math.round(n.heading * 1000) / 1000,
      Math.round((n.moveSpeed ?? 0) * 100) / 100,
      n.phase,
      n.task,
      // Point the NPC is heading to (walking, ~4.5 ahead on its path) or working at; null if unknown.
      n.lookX ?? null,
      n.lookZ ?? null,
    ]),
    // Wolves as [id, x, z, heading, speed].
    wolves: (state.wolves || []).map(w => [w.id, Math.round(w.x * 100) / 100, Math.round(w.z * 100) / 100, Math.round(w.heading * 1000) / 1000, Math.round((w.moveSpeed ?? 0) * 100) / 100]),
  };
}

/** State to write to disk: everything except per-frame helpers. */
export function saveableState(state) {
  return { ...state, npcs: state.npcs.map(({ path, topChoices, lastFeatures, rl, ...rest }) => ({ ...rest, rl: saveableRl(rl) })) };
}
