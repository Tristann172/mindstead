// Chạy nhiều trận Đấu Trường Cổ Vật máy đấu máy (luật đơn giản) để xem cân bằng giữa 4 lối đánh.
// node tools/arena-sim.mjs [--matches 20] [--map san-dinh|loi-dai-gio|all] [--seed 1]
import { STYLE_IDS, ARENA_MAP_IDS, STYLES } from '../shared/arena.mjs';
import { playArenaMatch } from '../shared/arena-brain.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
const matches = Number(args.matches || 20);
const seed = Number(args.seed || 1);
const maps = !args.map || args.map === 'all' ? ARENA_MAP_IDS : [args.map];

for (const map of maps) {
  console.log(`\n=== ${map}: ${matches} trận mỗi cặp ===`);
  const table = {};
  const reasons = { hold: 0, time: 0 };
  let totalTime = 0, n = 0;
  for (const a of STYLE_IDS) {
    table[a] = {};
    for (const b of STYLE_IDS) {
      let score = 0;
      for (let i = 0; i < matches; i++) {
        const side = i % 2;
        const styles = side ? [b, a] : [a, b];
        const s = playArenaMatch(seed * 1000 + i, { styles, map });
        score += s.winner === side ? 1 : s.winner === 'draw' ? 0.5 : 0;
        reasons[s.reason] = (reasons[s.reason] || 0) + 1;
        totalTime += s.time;
        n += 1;
      }
      table[a][b] = Math.round((score / matches) * 100);
    }
  }
  console.log('Tỉ lệ thắng (%) của hàng trước cột:');
  console.log(['', ...STYLE_IDS].map(x => x.padEnd(9)).join(''));
  for (const a of STYLE_IDS) console.log([a, ...STYLE_IDS.map(b => String(table[a][b]))].map(x => x.padEnd(9)).join(''));
  const overall = STYLE_IDS.map(a => `${STYLES[a].name} ${Math.round(STYLE_IDS.reduce((s, b) => s + table[a][b], 0) / STYLE_IDS.length)}%`);
  console.log('Trung bình:', overall.join(', '));
  console.log(`Kết thúc: giữ đủ cổ vật ${reasons.hold}, hết giờ ${reasons.time}; trận dài trung bình ${(totalTime / n).toFixed(1)} giây`);
}
