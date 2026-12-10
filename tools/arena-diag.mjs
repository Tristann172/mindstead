// Chẩn đoán bot riêng ở Đấu Trường: bot mới, sau "Dạy theo tay" và sau "Đấu tập" thì hay làm gì, đánh có trúng không.
// "Người" ở đây là luật đơn giản (heuristicAction) đóng vai người chơi.
// node tools/arena-diag.mjs [style=boxer] [lessons=3]
import { createArena, stepArena, TICK_SECONDS, ARENA_MAP_IDS } from '../shared/arena.mjs';
import { createArenaController, evaluateArenaBrain } from '../shared/arena-brain.mjs';
import {
  bootstrapBotBrain, lessonBrain, createTeachRecorder, applyCopyLesson, profileBot, rewardWeightsOf,
} from '../shared/arena-mybot.mjs';

const style = process.argv[2] || 'boxer';
const lessons = Number(process.argv[3] || 3);

const show = (label, brain) => {
  const p = profileBot(brain, style);
  const ev = evaluateArenaBrain(brain, style, { matches: 8 });
  const mix = Object.entries(p.mix).filter(([, v]) => v > 0.02).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ');
  console.log(`${label}: điểm ${ev.score.toFixed(2)} · gây ${ev.avg.dealt.toFixed(0)} / nhận ${ev.avg.taken.toFixed(0)} · ${mix}`);
};

function humanMatch(seed, botBrain, mode) {
  // phía 0: "người" (luật đơn giản); phía 1: máy (copy) hoặc bot đang học (spar)
  const state = createArena({ seed, map: ARENA_MAP_IDS[seed % 2], players: [{ style, bot: true }, { style: mode === 'spar' ? style : 'boxer', bot: true }] });
  const human = createArenaController([null, null], { sides: [0] });
  const brains = [null, mode === 'spar' ? botBrain : null];
  const foe = createArenaController(brains, { sides: [1], learn: [false, mode === 'spar'], epsilon: 0.06, rewardWeights: rewardWeightsOf('balanced') });
  const rec = mode === 'copy' ? createTeachRecorder(0) : null;
  while (!state.finished) {
    human.step(state, TICK_SECONDS);
    foe.step(state, TICK_SECONDS);
    rec?.before(state);
    stepArena(state, TICK_SECONDS);
    rec?.after(state);
  }
  foe.finish(state);
  return rec;
}

let brain = bootstrapBotBrain(style);
show('Bot mới', brain);
for (const mode of ['copy', 'spar']) {
  let b = brain;
  for (let i = 0; i < lessons; i++) {
    const lb = lessonBrain(b);
    const rec = humanMatch(100 + i, lb, mode);
    if (rec) {
      const counts = {};
      for (const s of rec.samples) counts[s.action] = (counts[s.action] || 0) + 1;
      if (i === 0) console.log('  mẫu ghi được:', rec.samples.length, JSON.stringify(counts));
      applyCopyLesson(lb, rec.samples);
    }
    b = lb;
  }
  show(`Sau ${lessons} buổi ${mode}`, b);
}
