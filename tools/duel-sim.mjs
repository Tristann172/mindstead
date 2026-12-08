// Cho máy đấu với máy ở chế độ Đấu Làng (không cần server) để xem trận dài bao lâu và có cân không.
//   node tools/duel-sim.mjs [--matches 20] [--a balanced] [--b balanced] [--seed 1] [--verbose]
// Kiểu chơi: balanced | greedy | aggressive.
import { createDuel, stepDuel, botThink, TICK_SECONDS, MATCH_SECONDS } from '../shared/duel.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def;
};
const MATCHES = Number(opt('matches', 20));
const STYLE_A = opt('a', 'balanced');
const STYLE_B = opt('b', 'balanced');
const SEED = Number(opt('seed', 1));
const VERBOSE = args.includes('--verbose');

export function runMatch(seed, styleA, styleB) {
  const state = createDuel({ players: [{ name: `Máy A (${styleA})`, bot: true }, { name: `Máy B (${styleB})`, bot: true }], seed });
  let thinkT = 0;
  while (!state.finished && state.time < MATCH_SECONDS + 1) {
    thinkT -= TICK_SECONDS;
    if (thinkT <= 0) { botThink(state, 0, styleA); botThink(state, 1, styleB); thinkT = 0.25; }
    stepDuel(state, TICK_SECONDS);
  }
  return state;
}

const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const results = [];
for (let i = 0; i < MATCHES; i++) {
  const s = runMatch(SEED + i, STYLE_A, STYLE_B);
  results.push(s);
  if (VERBOSE) {
    console.log(`\n# Trận ${i + 1}: ${s.reason} (${fmt(s.time)})`);
    for (const t of s.teams) console.log(`  ${t.name}: ${Math.round(t.score)} Uy tín · nhà ${t.house} · cổ vật ${t.stats.relics} · tháp ${t.stats.towerPoints} · lấy trộm ${t.stats.raids} · gục ${t.stats.downs} · kho ${JSON.stringify(t.stock)}`);
    console.log(s.log.slice(0, 8).reverse().map(l => `    ${l}`).join('\n'));
  }
}

const wins = [0, 0], draws = results.filter(r => r.winner === 'draw').length;
for (const r of results) if (r.winner === 0 || r.winner === 1) wins[r.winner] += 1;
const avg = f => results.reduce((a, r) => a + f(r), 0) / results.length;
const byReason = {};
for (const r of results) {
  const key = r.reason.includes('Hết giờ') ? 'hết giờ' : r.reason.includes('hết mạng') ? 'hết mạng' : r.reason.includes('đạt') ? 'đủ 150 Uy tín' : 'khác';
  byReason[key] = (byReason[key] || 0) + 1;
}
console.log(`\n${MATCHES} trận · A=${STYLE_A} vs B=${STYLE_B}`);
console.log(`Thắng: A ${wins[0]} · B ${wins[1]} · hoà ${draws}`);
console.log(`Thời lượng trung bình: ${fmt(avg(r => r.time))} (ngắn nhất ${fmt(Math.min(...results.map(r => r.time)))}, dài nhất ${fmt(Math.max(...results.map(r => r.time)))})`);
console.log(`Kết thúc vì: ${Object.entries(byReason).map(([k, v]) => `${k} ${v}`).join(', ')}`);
for (const t of [0, 1]) {
  console.log(`Đội ${t === 0 ? 'A' : 'B'}: Uy tín ${avg(r => r.teams[t].score).toFixed(1)} · nhà ${avg(r => r.teams[t].house).toFixed(1)} · cổ vật ${avg(r => r.teams[t].stats.relics).toFixed(1)} · điểm tháp ${avg(r => r.teams[t].stats.towerPoints).toFixed(1)} · lấy trộm ${avg(r => r.teams[t].stats.raids).toFixed(1)} · Thủ lĩnh gục ${avg(r => r.teams[t].stats.downs).toFixed(2)}`);
}
