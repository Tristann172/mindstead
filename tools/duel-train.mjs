// Luyện bộ não Phụ tá Đấu Làng bằng cách cho máy tự đấu với máy, rồi so với Phụ tá làm theo kịch bản.
//   npm run train:duel -- [--matches 200] [--eval 20] [--from data/duel-brain.json] [--out data/duel-brain.json] [--seed 1]
//   npm run train:duel -- --matches 0 --eval 40 --from data/duel-brain.json     chỉ đánh giá
// Máy chủ đọc não ở data/duel-brain.json (chưa có thì tự luyện lúc khởi động, xem server/duel-room.mjs).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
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
const OUT = opt('out', MATCHES > 0 ? 'data/duel-brain.json' : null);
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let brain = null, trained = 0;
if (FROM) {
  const data = JSON.parse(readFileSync(resolve(FROM), 'utf8'));
  brain = loadDuelBrain(data);
  if (!brain) throw new Error(`Không nạp được não từ ${FROM} (sai phiên bản?)`);
  trained = data.trainedMatches || 0;
}
brain ||= newDuelBrain();

const t0 = Date.now();
if (MATCHES > 0) {
  trainDuelBrain(brain, {
    matches: MATCHES, seed: SEED,
    onProgress: p => console.log(`trận ${p.done}/${p.total} · thử ngẫu nhiên ${(p.epsilon * 100).toFixed(0)}% · Tự quyết thắng kịch bản ${p.winRate === null ? '?' : (p.winRate * 100).toFixed(0)}% · ${((Date.now() - t0) / 1000).toFixed(0)} giây`),
  });
  if (OUT) {
    const file = resolve(OUT);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(saveDuelBrain(brain, { trainedMatches: trained + MATCHES, savedAt: new Date().toISOString() })));
    console.log(`Đã lưu não vào ${OUT}`);
  }
}

if (EVAL > 0) {
  for (const [label, b] of [['não', brain], ['luật đơn giản', null]]) {
    const r = evaluateDuelBrain(b, { matches: EVAL });
    const s = r.stats;
    console.log(`Tự quyết bằng ${label} vs kịch bản: thắng ${r.wins}/${r.matches} (hoà ${r.draws}) · hơn ${r.avgDiff.toFixed(1)} Uy tín/trận · ${fmt(r.avgTime)} · bẫy ${s.traps.toFixed(1)}, dính ${s.snares.toFixed(1)}, cổ vật ${s.relics.toFixed(1)}, điểm tháp ${s.towerPoints.toFixed(1)}, bị sói cắn ${s.wolfBites.toFixed(1)}`);
  }
}
