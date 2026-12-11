// Chẩn đoán "Tự luyện" của bot riêng ở Đấu Trường: sau mỗi đợt tự luyện bot hay làm gì, có đánh không, và lúc đối thủ
// giữ đủ 7 cổ vật thì bot có lao vào đánh không.
// node tools/arena-drill-diag.mjs [style=boxer] [focus=attack] [rounds=3] [lessonsPerRound=10] [weapon2=dao] [botFile]
// botFile (không bắt buộc): file JSON một bot đã lưu, chỉ đọc, để xem bot thật hành xử ra sao.
import { readFileSync } from 'node:fs';
import { createArena, stepArena, TICK_SECONDS, ARENA_MAP_IDS, RELIC_COUNT, STYLE_IDS } from '../shared/arena.mjs';
import { createArenaController } from '../shared/arena-brain.mjs';
import { bootstrapBotBrain, lessonBrain, createDrillJob, createRepairJob, runJob, profileBot, loadBotRecord, isPassiveProfile, DRILL_MATCHES } from '../shared/arena-mybot.mjs';

const [style = 'boxer', focus = 'attack', roundsArg = '3', perArg = '10', weapon2Arg = 'dao', botFile] = process.argv.slice(2);
const rounds = Number(roundsArg), per = Number(perArg);
const weapon2 = weapon2Arg === 'null' ? null : weapon2Arg;

const pct = v => `${Math.round(v * 100)}%`;
const mixStr = p => Object.entries(p.mix).filter(([, v]) => v > 0.03).map(([k, v]) => `${k} ${pct(v)}`).join(', ');

const TRIALS = 24;
/** Đặt đối thủ (lần lượt 4 lối) giữ đủ 7 cổ vật ở xa rồi xem bot (brain = null: luật đơn giản) làm gì trong 15 giây. */
function foeHoldsTest(brain) {
  const counts = {};
  let hitsBack = 0, total = 0;
  for (let i = 0; i < TRIALS; i++) {
    const state = createArena({ seed: 50 + i, map: ARENA_MAP_IDS[i % 2], players: [{ style, bot: true, weapon2 }, { style: STYLE_IDS[i % STYLE_IDS.length], bot: true }] });
    state.fighters[1].relics = RELIC_COUNT;
    state.relics.length = 0;
    const ctl = createArenaController([brain, null], { sides: [0], epsilon: 0 });
    const foe = createArenaController([null, null], { sides: [1] });
    let seen = 0;
    for (let t = 0; t < 15 / TICK_SECONDS && !state.finished; t++) {
      ctl.step(state, TICK_SECONDS);
      foe.step(state, TICK_SECONDS);
      if (ctl.decisions !== seen) { seen = ctl.decisions; const a = ctl.actionOf(0); counts[a] = (counts[a] || 0) + 1; total += 1; }
      stepArena(state, TICK_SECONDS);
    }
    if (state.winner !== 1) hitsBack += 1;
  }
  const mix = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${pct(v / total)}`).join(', ');
  return `đối thủ giữ 7: ${mix} · chặn được (đối thủ không thắng nhờ giữ 7) ${hitsBack}/${TRIALS} lần`;
}

if (botFile) {
  console.log(`Máy (luật đơn giản): ${foeHoldsTest(null)}`);
  const loaded = loadBotRecord(JSON.parse(readFileSync(botFile, 'utf8')));
  if (!loaded?.brain) { console.log('Không đọc được bot.'); process.exit(1); }
  const p = profileBot(loaded.brain, loaded.rec.style);
  console.log(`Bot trong file (${loaded.rec.style}): ${mixStr(p)}`);
  console.log('  ' + foeHoldsTest(loaded.brain));
  if (isPassiveProfile(loaded.rec.profile)) {
    const fixed = runJob(createRepairJob(lessonBrain(loaded.brain), loaded.rec.style, { weapon2: loaded.rec.weapon2, unlocks: { skill: false, swap: false, art: false } }));
    console.log(`Sau khi sửa: ${mixStr(profileBot(fixed, loaded.rec.style))}`);
    console.log('  ' + foeHoldsTest(fixed));
  }
  process.exit(0);
}

console.log(`Máy (luật đơn giản): ${foeHoldsTest(null)}`);
let brain = bootstrapBotBrain(style);
console.log(`Bot mới: ${mixStr(profileBot(brain, style))}`);
console.log('  ' + foeHoldsTest(brain));
for (let r = 0; r < rounds; r++) {
  const b = lessonBrain(brain);
  const res = runJob(createDrillJob(b, style, { focus, matches: DRILL_MATCHES * per, seed: 100 + r, weapon2 }));
  brain = b;
  const p = profileBot(brain, style);
  console.log(`Sau ${(r + 1) * per} buổi tự luyện (${focus}): thắng ${res.wins}/${res.matches}, gây ${res.dealt} / nhận ${res.taken} · ${mixStr(p)}`);
  console.log('  ' + foeHoldsTest(brain));
}
