// Luyện bộ não Phụ tá Đấu Làng bằng cách cho máy tự đấu với máy, rồi chấm nó so với luật đơn giản.
//   npm run train:duel -- [--matches 200] [--eval 20] [--from data/duel-brain.json] [--out data/duel-brain.json] [--seed 1]
//   npm run train:duel -- --matches 0 --eval 40 --from data/duel-brain.json     chỉ chấm lại (ghi kết quả vào file --from)
//
// Cách luyện (chi tiết trong docs/dau-lang-1v1.md, mục "Bộ não học thế nào"):
//   1. Học theo mẫu (35% số trận đầu): Phụ tá làm theo luật đơn giản, não bắt chước.
//   2. Tự chơi: não tự chọn việc, thử ngẫu nhiên giảm dần, học từ điểm thưởng (Uy tín hơn đối thủ, thắng/thua).
//   3. Chấm thi: Tự quyết bằng não và Tự quyết bằng luật đơn giản cùng đấu `--eval` trận với Phụ tá theo kịch bản.
// Kết quả chấm được ghi vào file não (trường eval, kèm lịch sử các lần chấm). Máy chủ chỉ dùng não khi nó thắng
// ít nhất ngang luật đơn giản (server/duel-room.mjs, brainGoodEnough); chưa thì Phụ tá Tự quyết dùng luật đơn giản.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { newDuelBrain, loadDuelBrain, saveDuelBrain, trainDuelBrain, evaluateDuelBrain } from '../shared/duel-brain.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[i + 1] : def;
};
const MATCHES = Number(opt('matches', 200));
const EVAL = Number(opt('eval', 20));
const SEED = Number(opt('seed', 1));
const FROM = opt('from', null);
const OUT = opt('out', MATCHES > 0 ? 'data/duel-brain.json' : FROM);
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let brain = null, trained = 0, history = [], savedAt = null;
if (FROM) {
  const data = JSON.parse(readFileSync(resolve(FROM), 'utf8'));
  brain = loadDuelBrain(data);
  if (!brain) throw new Error(`Không nạp được não từ ${FROM} (sai phiên bản?)`);
  trained = data.trainedMatches || 0;
  history = data.eval?.history || [];
  savedAt = data.savedAt || null;
}
brain ||= newDuelBrain();

const t0 = Date.now();
if (MATCHES > 0) {
  console.log(`Luyện ${MATCHES} trận (đã học trước đó: ${trained}). ${Math.round(MATCHES * 0.35)} trận đầu học theo mẫu, sau đó tự chơi.`);
  trainDuelBrain(brain, {
    matches: MATCHES, seed: SEED,
    onProgress: p => console.log(`trận ${p.done}/${p.total} · ${p.teacher ? 'học theo mẫu' : 'tự chơi'} · thử ngẫu nhiên ${(p.epsilon * 100).toFixed(0)}% · giống luật ${p.agree === null ? '?' : (p.agree * 100).toFixed(0) + '%'} · thắng kịch bản ${p.winRate === null ? '?' : (p.winRate * 100).toFixed(0) + '%'} · ${((Date.now() - t0) / 1000).toFixed(0)} giây`),
  });
  trained += MATCHES;
  savedAt = new Date().toISOString();
}

let evalResult = null;
if (EVAL > 0) {
  const res = {};
  for (const [key, label, b] of [['brain', 'bộ não', brain], ['rules', 'luật đơn giản', null]]) {
    const r = evaluateDuelBrain(b, { matches: EVAL });
    const s = r.stats;
    res[key] = r;
    console.log(`Tự quyết bằng ${label} vs kịch bản: thắng ${r.wins}/${r.matches} (hoà ${r.draws}) · hơn ${r.avgDiff.toFixed(1)} Uy tín/trận · ${fmt(r.avgTime)} · bẫy ${s.traps.toFixed(1)}, dính ${s.snares.toFixed(1)}, cổ vật ${s.relics.toFixed(1)}, điểm tháp ${s.towerPoints.toFixed(1)}, bị sói cắn ${s.wolfBites.toFixed(1)}`);
  }
  const point = { at: new Date().toISOString(), trainedMatches: trained, matches: EVAL, brainWins: res.brain.wins, rulesWins: res.rules.wins };
  evalResult = {
    ...point,
    brainDraws: res.brain.draws, rulesDraws: res.rules.draws,
    brainAvgDiff: Math.round(res.brain.avgDiff * 10) / 10, rulesAvgDiff: Math.round(res.rules.avgDiff * 10) / 10,
    history: [...history, point].slice(-30),
  };
  const good = evalResult.brainWins + evalResult.brainDraws / 2 >= evalResult.rulesWins + evalResult.rulesDraws / 2;
  console.log(good
    ? 'KẾT LUẬN: bộ não chơi ít nhất ngang luật đơn giản → máy chủ sẽ dùng nó cho Phụ tá Tự quyết.'
    : 'KẾT LUẬN: bộ não còn kém luật đơn giản → máy chủ tạm dùng luật đơn giản. Luyện thêm: npm run train:duel -- --from data/duel-brain.json --matches 400');
}

if (OUT && (MATCHES > 0 || evalResult)) {
  const file = resolve(OUT);
  mkdirSync(dirname(file), { recursive: true });
  const prev = existsSync(file) && MATCHES === 0 ? JSON.parse(readFileSync(file, 'utf8')) : null;
  writeFileSync(file, JSON.stringify(saveDuelBrain(brain, { ...(prev ? { ...prev, brain: undefined } : {}), trainedMatches: trained, savedAt, eval: evalResult || prev?.eval || null })));
  console.log(`Đã lưu vào ${OUT} (đã học tổng ${trained} trận)`);
}
