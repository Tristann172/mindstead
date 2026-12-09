// Làng tập sự: thế giới riêng của một người chơi để học hướng dẫn, tách khỏi Làng thường.
// Chạy ngay trong trình duyệt (LocalSession), không cần máy chủ, không ai khác vào được.
//   - state.calm = true: không tự có biến cố hay thiên tai, sói không săn người.
//   - Có sẵn một nhân vật của người chơi (ownerId = TUTORIAL_OWNER) để làm các bước "dạy nhân vật".
//   - Phần "Biến cố và nguy hiểm" tự bật biến cố mẫu (sương mù, dấu hiệu thiên tai) cho người chơi nhìn thấy,
//     rời bước đó thì tắt (applyTutorialDemo).
import { createGame, addPlayerAgent, revivePlayerAgent, triggerIncident, DAY_SECONDS, SKILL_INFO } from './sim.mjs';
import { TUTORIAL_STEPS } from './tutorial.mjs';

export const TUTORIAL_OWNER = 'tutorial';
export const TUTORIAL_DEFAULT_SKILL = 'food';

/** Tạo làng tập sự mới trên bản đồ mapId, kèm nhân vật của người chơi. */
export function createTutorialGame(mapId = 'lake', { name = 'Bạn', skill = TUTORIAL_DEFAULT_SKILL } = {}) {
  const state = createGame(false, mapId);
  state.calm = true;
  state.tutorialDemo = null;
  state.log = ['Ngày 1 · Chào mừng tới làng tập sự! Ở đây trời yên, sói không săn người: cứ thong thả học cách chơi.'];
  addPlayerAgent(state, TUTORIAL_OWNER, cleanName(name), Object.hasOwn(SKILL_INFO, skill) ? skill : TUTORIAL_DEFAULT_SKILL);
  return state;
}

const cleanName = name => (typeof name === 'string' && name.trim() ? name.trim().slice(0, 24) : 'Bạn');

/** Nhân vật của người chơi trong làng tập sự (có thể đã chết), hoặc null. */
export const tutorialAgent = state => state?.npcs?.find(n => n.ownerId === TUTORIAL_OWNER) || null;

/** Nhân vật chết trong làng tập sự: sống lại ngay với nghề đã chọn. Trả về nhân vật mới hoặc null. */
export function reviveTutorialAgent(state, skill) {
  const own = tutorialAgent(state);
  if (!own?.dead) return null;
  return revivePlayerAgent(state, TUTORIAL_OWNER, Object.hasOwn(SKILL_INFO, skill) ? skill : own.skill);
}

/** Các biến cố mẫu mà bước hướng dẫn có thể bật. */
export const TUTORIAL_DEMOS = {
  // Sương mù: hiện ô biến cố, và vì sương mù nên sói ra khỏi hang (ô sói hiện) nhưng không săn ai.
  fog: {
    start: state => triggerIncident(state, 'fog', DAY_SECONDS * 0.5),
    stop: state => { if (state.incident?.type === 'fog') triggerIncident(state, 'none'); },
  },
  // Dấu hiệu sắp có Mùa Đông Khắc Nghiệt: hiện ô vàng báo trước. Làng tập sự không có thiên tai thật nên nó không tới.
  forecast: {
    start: state => {
      const d = state.disasters;
      if (d?.forecast) d.forecast.winter = { in: DAY_SECONDS };
    },
    stop: state => { if (state.disasters?.forecast) state.disasters.forecast.winter = null; },
  },
};

/**
 * Gọi mỗi khi bước hướng dẫn đang hiện thay đổi (stepId hoặc null khi không hiện bước nào).
 * Bật biến cố mẫu của bước đó, tắt biến cố mẫu của bước trước. Chỉ có tác dụng ở làng tập sự.
 * Trả về true nếu state vừa đổi.
 */
export function applyTutorialDemo(state, stepId) {
  if (!state?.calm) return false;
  const step = stepId ? TUTORIAL_STEPS.find(s => s.id === stepId) : null;
  const want = step?.demo && TUTORIAL_DEMOS[step.demo] ? step.demo : null;
  const had = state.tutorialDemo || null;
  if (want === had) return false;
  if (had) TUTORIAL_DEMOS[had]?.stop(state);
  if (want) TUTORIAL_DEMOS[want].start(state);
  state.tutorialDemo = want;
  return true;
}
