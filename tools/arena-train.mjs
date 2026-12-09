// Luyện bộ não đánh nhau cho từng lối đánh của Đấu Trường Cổ Vật rồi chấm điểm.
//   node tools/arena-train.mjs [--style boxer|wrestler|sword|archer|all] [--matches 200] [--eval 24] [--fresh] [--out data/arena-brains]
// Mặc định luyện tiếp từ não đã lưu (nếu có). Mỗi não lưu ở <out>/<lối đánh>.json kèm kết quả chấm (`eval`):
// máy chủ chỉ dùng não khi nó không thua luật đơn giản (arenaBrainGoodEnough).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { STYLE_IDS, STYLES } from '../shared/arena.mjs';
import {
  newArenaBrain, saveArenaBrain, loadArenaBrain, trainArenaBrain, evaluateArenaBrain, arenaBrainGoodEnough,
} from '../shared/arena-brain.mjs';

const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};
const styles = arg('style', 'all') === 'all' ? STYLE_IDS : [arg('style')];
const matches = Number(arg('matches', 200));
const evalMatches = Number(arg('eval', 24));
const fresh = argv.includes('--fresh');
const outDir = resolve(arg('out', 'data/arena-brains'));
mkdirSync(outDir, { recursive: true });

for (const style of styles) {
  if (!STYLES[style]) { console.error(`Không có lối đánh "${style}". Chọn: ${STYLE_IDS.join(', ')}`); process.exit(1); }
  const file = join(outDir, `${style}.json`);
  let brain = null, prevMatches = 0;
  if (!fresh && existsSync(file)) {
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'));
      brain = loadArenaBrain(raw, style);
      if (brain) prevMatches = raw.trainedMatches || 0;
    } catch (err) {
      console.warn(`Không đọc được ${file}: ${err.message}`);
    }
  }
  brain ||= newArenaBrain();
  console.log(`\n== ${STYLES[style].icon} ${STYLES[style].name}: luyện ${matches} trận (đã luyện ${prevMatches}) ==`);
  const t0 = Date.now();
  trainArenaBrain(brain, style, {
    matches,
    seed: (Date.now() & 0xffff) + prevMatches,
    every: Math.max(1, Math.round(matches / 10)),
    demoShare: prevMatches ? 0.1 : 0.3,
    onProgress: p => console.log(`  ${p.done}/${p.total}  thử ngẫu nhiên ${(p.epsilon * 100).toFixed(0)}%  giống luật ${p.agree === null ? '–' : (p.agree * 100).toFixed(0) + '%'}  thắng ${p.winRate === null ? '–' : (p.winRate * 100).toFixed(0) + '%'}  (${((Date.now() - t0) / 1000).toFixed(0)} giây)`),
  });
  console.log('  Chấm điểm...');
  const evBrain = evaluateArenaBrain(brain, style, { matches: evalMatches });
  const evRules = evaluateArenaBrain(null, style, { matches: evalMatches });
  const ev = { brain: evBrain, rules: evRules, at: new Date().toISOString() };
  const good = arenaBrainGoodEnough(ev);
  console.log(`  Não: ${(evBrain.score * 100).toFixed(0)}% điểm (${evBrain.wins} thắng, ${evBrain.draws} hoà / ${evBrain.matches}), luật đơn giản: ${(evRules.score * 100).toFixed(0)}%. ${good ? 'Đủ tốt, máy chủ sẽ dùng não này.' : 'Chưa bằng luật đơn giản, máy chủ vẫn dùng luật đơn giản (luyện thêm).'}`);
  writeFileSync(file, JSON.stringify(saveArenaBrain(brain, style, { trainedMatches: prevMatches + matches, savedAt: new Date().toISOString(), eval: ev })));
  console.log(`  Đã lưu ${file}`);
}
