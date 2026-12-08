// Luyện bản mẫu khởi đầu cho bộ não Người quản lý (Thủ lĩnh) trong Đấu Làng 1v1.
// Dùng: node tools/duel-hero-train.mjs [--matches 60] [--out data/duel-hero-brain.json] [--eval 10]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { loadDuelBrain } from '../shared/duel-brain.mjs';
import { newHeroBrain, loadHeroBrain, saveHeroBrain, trainHeroBrain, evaluateHeroBrain } from '../shared/duel-hero-brain.mjs';

const args = process.argv.slice(2);
const argVal = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};

const matches = Math.max(1, Number(argVal('--matches', 60)) || 60);
const evalMatches = Math.max(0, Number(argVal('--eval', 10)) || 10);
const seed = Number(argVal('--seed', 42)) || 42;
const outFile = resolve(argVal('--out', 'data/duel-hero-brain.json'));
const helperFile = resolve(argVal('--helper', 'data/duel-brain.json'));

let helperBrain = null;
if (existsSync(helperFile)) {
  try {
    helperBrain = loadDuelBrain(JSON.parse(readFileSync(helperFile, 'utf8')));
  } catch { /* ignore */ }
}

const fresh = args.includes('--fresh');
let brain = null;
let prevMatches = 0;
if (!fresh && existsSync(outFile)) {
  try {
    const raw = JSON.parse(readFileSync(outFile, 'utf8'));
    brain = loadHeroBrain(raw);
    prevMatches = raw.trainedMatches || 0;
  } catch { /* ignore */ }
}
if (!brain) brain = newHeroBrain();

console.log(`[duel-hero-train] Bắt đầu luyện ${matches} trận (đã có ${prevMatches} trận) → ${outFile}`);
const t0 = performance.now();
trainHeroBrain(brain, {
  matches,
  seed,
  every: Math.max(5, Math.round(matches / 6)),
  helperBrain,
  oppStyle: 'mixed',
  teacherStyle: 'balanced',
  demoShare: prevMatches > 0 ? 0.2 : 0.4,
  imitateSteps: 70,
  onProgress({ done, total, winRate }) {
    console.log(`  [${done}/${total}] tỉ lệ thắng gần nhất: ${Math.round(winRate * 100)}% · bước học: ${brain.trainSteps}`);
  },
});

const elapsedSec = ((performance.now() - t0) / 1000).toFixed(1);
let evalRes = null;
if (evalMatches > 0) {
  evalRes = evaluateHeroBrain(brain, { matches: evalMatches, helperBrain, oppStyle: 'balanced' });
  console.log(`[duel-hero-train] Đánh giá vs máy Cân bằng: thắng ${evalRes.wins}/${evalRes.matches} (hoà ${evalRes.draws}), hiệu số TB ${evalRes.avgDiff.toFixed(1)}`);
}

mkdirSync(dirname(outFile), { recursive: true });
const payload = saveHeroBrain(brain, {
  trainedMatches: prevMatches + matches,
  trainSteps: brain.trainSteps,
  evalWinRate: evalRes ? evalRes.winRate : null,
  savedAt: new Date().toISOString(),
});
writeFileSync(outFile, JSON.stringify(payload));
console.log(`[duel-hero-train] Đã lưu bản mẫu (${elapsedSec}s) vào ${outFile}`);
