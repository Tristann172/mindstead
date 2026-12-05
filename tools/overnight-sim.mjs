// Runs the shared world headless (no server, no browser) as fast as the machine allows and writes a report:
// does the world let its people live? Used by the GitHub Actions workflow .github/workflows/overnight-sim.yml.
//
//   node tools/overnight-sim.mjs [--days 60] [--minutes 330] [--players 3] [--out reports/run] [--from data/world.json]
//
// Output in --out: report.md (summary + per-day table), days.csv, summary.json, world.json (a save the server can load).
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as S from '../shared/sim.mjs';
import { loadWorld, saveWorld } from '../server/storage.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : process.env[`SIM_${name.toUpperCase()}`];
  return v == null || v === '' ? def : v;
};
const DAYS = Number(arg('days', 60));
const MAX_MINUTES = Number(arg('minutes', 330));
const PLAYERS = Number(arg('players', 3));
const OUT = arg('out', 'reports/run');
const FROM = arg('from', '');
const LABEL = arg('label', '');
const DT = 0.05; // the server steps 20 times a second
const STEPS_PER_DAY = Math.round(S.DAY_SECONDS / DT);

let state = FROM ? await loadWorld(FROM) : null;
if (FROM && !state) console.warn(`Không đọc được ${FROM}, tạo thế giới mới.`);
if (!state) {
  state = S.createGame(false);
  const skills = ['water', 'relic', 'wood', 'coal', 'herbs', 'food'];
  for (let i = 0; i < PLAYERS; i++) S.addPlayerAgent(state, `sim-${i}`, `Người chơi ${i + 1}`, skills[i % skills.length]);
}
const startDay = state.day;

// ---------- counting ----------
const blankDay = () => ({
  exh: 0, exhCause: {}, deaths: 0, deathCause: {}, rebirths: 0, sales: 0, posted: 0, delivered: 0,
  cold: 0, starving: 0, aliveSec: 0, reward: 0, decisions: 0, gathers: {},
});
let today = blankDay();
const days = [];
const total = { exh: 0, exhCause: {}, deaths: 0, deathCause: {}, rebirths: 0, sales: 0, posted: 0, delivered: 0, rounds: 0 };
const lifetimes = []; // days each character lived before dying
const bump = (map, k, n = 1) => { map[k] = (map[k] || 0) + n; };
const causeOf = p => (p.bitten ? 'sói' : p.warmth < 22 ? 'lạnh' : p.hunger < 5 || p.thirst < 5 ? 'đói/khát' : /Lọt vào|vùng/.test(p.reason || '') ? 'vùng nguy hiểm' : 'mệt');
let lastLogTop = state.log[0];
const clock = () => state.day * S.DAY_SECONDS + state.time;
const bornAt = new Map(state.npcs.map(n => [n.id, clock()]));
let lastNextId = state.noticeBoard?.nextId || 1;
let lastBank = state.bank?.coins || 0;

function snapshotDay() {
  const alive = state.npcs.filter(n => !n.dead);
  const avg = f => (alive.length ? alive.reduce((a, n) => a + f(n), 0) / alive.length : 0);
  const levels = alive.map(n => S.houseLevel(n));
  const row = {
    day: state.day - 1,
    alive: alive.length,
    people: state.npcs.length,
    exh: today.exh,
    exhCause: today.exhCause,
    deaths: today.deaths,
    deathCause: today.deathCause,
    coldPct: today.aliveSec ? (100 * today.cold) / today.aliveSec : 0,
    starvingPct: today.aliveSec ? (100 * today.starving) / today.aliveSec : 0,
    houses: levels.filter(l => l >= 1).length,
    avgHouse: avg(n => S.houseLevel(n)),
    second: alive.filter(n => n.plot2Id != null).length,
    coins: avg(n => n.coins || 0),
    worth: avg(n => (n.coins || 0) + S.houseWorth(n)),
    rebirths: today.rebirths,
    sales: today.sales,
    posted: today.posted,
    delivered: today.delivered,
    bank: state.bank?.coins || 0,
    rewardPerDecision: today.decisions ? today.reward / today.decisions : 0,
    epsilon: avg(n => n.rl?.epsilon ?? 0),
    market: { ...state.market.stock },
  };
  days.push(row);
  today = blankDay();
  return row;
}

// ---------- run ----------
const started = Date.now();
const deadline = started + MAX_MINUTES * 60_000;
let stoppedBy = 'days';
console.log(`Mô phỏng ${DAYS} ngày (tối đa ${MAX_MINUTES} phút), ${state.npcs.length} nhân vật, bắt đầu ngày ${startDay}.`);
outer:
while (state.day < startDay + DAYS) {
  const dayNow = state.day;
  while (state.day === dayNow) {
    const before = new Map(state.npcs.map(n => [n.id, {
      lives: n.lives, dead: n.dead, warmth: n.warmth, hunger: n.hunger, thirst: n.thirst, reason: n.pendingReason,
      bitten: n.bittenAt != null && clock() - n.bittenAt < 30, rebirths: n.rebirths || 0, updates: n.rl?.updates || 0, total: n.rl?.totalReward || 0,
    }]));
    S.stepGame(state, DT);
    for (const n of state.npcs) {
      const p = before.get(n.id);
      if (!p) { bornAt.set(n.id, clock()); continue; }
      if (!n.dead) {
        today.aliveSec += DT;
        if (n.warmth < 20) today.cold += DT;
        if (n.hunger <= 0 || n.thirst <= 0) today.starving += DT;
      }
      if (!p.dead && (n.lives < p.lives || n.dead)) { const c = causeOf(p); today.exh++; bump(today.exhCause, c); total.exh++; bump(total.exhCause, c); }
      if (!p.dead && n.dead) {
        const c = causeOf(p);
        today.deaths++; bump(today.deathCause, c); total.deaths++; bump(total.deathCause, c);
        lifetimes.push((clock() - (bornAt.get(n.id) ?? 0)) / S.DAY_SECONDS);
      }
      if (p.dead && !n.dead) bornAt.set(n.id, clock()); // came back as a new person
      if ((n.rebirths || 0) > p.rebirths) { today.rebirths++; total.rebirths++; }
      const du = (n.rl?.updates || 0) - p.updates;
      if (du > 0) { today.decisions += du; today.reward += (n.rl?.totalReward || 0) - p.total; }
    }
    // New log lines (newest first): house sales.
    const top = state.log.indexOf(lastLogTop);
    for (const line of top < 0 ? state.log : state.log.slice(0, top)) if (line.includes('🏚')) { today.sales++; total.sales++; }
    lastLogTop = state.log[0];
    const nextId = state.noticeBoard?.nextId || 1;
    if (nextId > lastNextId) { today.posted += nextId - lastNextId; total.posted += nextId - lastNextId; }
    lastNextId = nextId;
    const bank = state.bank?.coins || 0;
    if (bank > lastBank) { const d = Math.round((bank - lastBank) / (2 * S.BANK_FEE)); today.delivered += d; total.delivered += d; }
    lastBank = bank;
    // Everyone dead: a new round, as the server does (nobody is left alive, so all start over).
    if (state.finished) {
      total.rounds++;
      state = S.startNewRound(state, { keepMemory: true });
      S.log(state, 'Ván mới tự bắt đầu (mô phỏng).');
      lastLogTop = state.log[0];
      lastNextId = state.noticeBoard?.nextId || 1; lastBank = state.bank?.coins || 0;
      for (const n of state.npcs) bornAt.set(n.id, clock());
      break;
    }
    if (Date.now() > deadline) { stoppedBy = 'time'; break outer; }
  }
  const r = snapshotDay();
  const mins = ((Date.now() - started) / 60_000).toFixed(1);
  console.log(`Ngày ${r.day}: sống ${r.alive}/${r.people}, kiệt sức ${r.exh}, chết ${r.deaths}, nhà ${r.houses}, xu TB ${r.coins.toFixed(0)} (${mins} phút)`);
}
if (today.aliveSec > 0 && stoppedBy === 'time') snapshotDay();

// ---------- report ----------
const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '–');
const causes = m => Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || '–';
const part = (from, to) => days.slice(from, to);
const perPersonDay = (rows, key) => {
  const pd = rows.reduce((a, r) => a + r.alive, 0);
  return pd ? rows.reduce((a, r) => a + r[key], 0) / pd : 0;
};
const q = Math.max(1, Math.floor(days.length / 4));
const early = part(0, q), late = part(days.length - q);
const exhEarly = perPersonDay(early, 'exh'), exhLate = perPersonDay(late, 'exh');
const deathEarly = perPersonDay(early, 'deaths'), deathLate = perPersonDay(late, 'deaths');
const meanLife = lifetimes.length ? lifetimes.reduce((a, b) => a + b, 0) / lifetimes.length : null;
const final = days[days.length - 1] || {};
// A simple verdict: deaths per person per day in the last quarter, and whether it is falling.
const verdict = deathLate <= 0.02 && exhLate <= 0.15
  ? '✅ Sống ổn: cuối đợt ít ai chết (≤ 1 người / 50 người-ngày) và ít kiệt sức.'
  : deathLate <= 0.05
    ? '🟡 Tạm được: vẫn có người chết đều đặn, nhưng không sập.'
    : '🔴 Chưa ổn: cuối đợt vẫn chết nhiều (> 1 người / 20 người-ngày).';
const trend = deathLate < deathEarly * 0.8 ? 'giảm (agent đang học được)' : deathLate > deathEarly * 1.2 ? 'tăng (xấu đi)' : 'gần như không đổi';

const summary = {
  label: LABEL, days: days.length, stoppedBy, minutes: (Date.now() - started) / 60_000, rounds: total.rounds,
  people: state.npcs.length, finalAlive: final.alive, totals: total,
  exhPerPersonDay: { early: exhEarly, late: exhLate }, deathPerPersonDay: { early: deathEarly, late: deathLate },
  meanLifeDays: meanLife, verdict, trend,
};
const md = [];
md.push(`# Mô phỏng xuyên đêm${LABEL ? ` · ${LABEL}` : ''}`);
md.push('');
md.push(`**${verdict}**`);
md.push('');
md.push(`- Đã chạy **${days.length} ngày game** trong ${fmt(summary.minutes, 0)} phút${stoppedBy === 'time' ? ' (dừng vì hết giờ)' : ''}; ${state.npcs.length} nhân vật (gồm ${PLAYERS} người chơi giả lập)${total.rounds ? `; **${total.rounds} lần cả làng chết hết** (sang ván mới)` : ''}.`);
md.push(`- Chết: **${total.deaths}** (${causes(total.deathCause)}). Kiệt sức (mất 1 mạng): **${total.exh}** (${causes(total.exhCause)}).`);
md.push(`- Chết mỗi người mỗi ngày: đầu đợt ${fmt(deathEarly, 3)} → cuối đợt ${fmt(deathLate, 3)}, xu hướng **${trend}**. Kiệt sức mỗi người mỗi ngày: ${fmt(exhEarly, 2)} → ${fmt(exhLate, 2)}.`);
md.push(`- Một đời sống trung bình (người đã chết): ${meanLife == null ? 'chưa ai chết' : `${fmt(meanLife)} ngày`}.`);
md.push(`- Cuối đợt: ${final.alive}/${final.people} còn sống, ${final.houses} người có nhà (cấp TB ${fmt(final.avgHouse)}), ${final.second} có nhà phụ, xu TB ${fmt(final.coins, 0)}, tài sản TB ${fmt(final.worth, 0)}.`);
md.push(`- Chuyển sinh: ${total.rebirths}. Trả lại nhà / đất: ${total.sales}. Bảng ủy thác: dán ${total.posted}, giao ${total.delivered}, ngân hàng ${final.bank ?? 0} xu.`);
md.push('');
md.push('## Theo ngày');
md.push('');
md.push('| Ngày | Sống | Kiệt sức | Nguyên nhân | Chết | Lạnh % | Đói % | Có nhà | Cấp TB | Xu TB | Chuyển sinh | Trả nhà | Đơn dán / giao | Thưởng / quyết định | ε |');
md.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of days) {
  md.push(`| ${r.day} | ${r.alive}/${r.people} | ${r.exh} | ${causes(r.exhCause)} | ${r.deaths} | ${fmt(r.coldPct)} | ${fmt(r.starvingPct)} | ${r.houses} | ${fmt(r.avgHouse)} | ${fmt(r.coins, 0)} | ${r.rebirths} | ${r.sales} | ${r.posted} / ${r.delivered} | ${fmt(r.rewardPerDecision, 2)} | ${fmt(r.epsilon, 2)} |`);
}
md.push('');
md.push('*Lạnh %*: phần thời gian (của người còn sống) có độ ấm dưới 20. *Đói %*: phần thời gian đói hoặc khát về 0. *ε*: tỉ lệ thử ngẫu nhiên của agent (giảm dần khi học).');

const csvHead = ['day', 'alive', 'people', 'exh', 'deaths', 'coldPct', 'starvingPct', 'houses', 'avgHouse', 'second', 'coins', 'worth', 'rebirths', 'sales', 'posted', 'delivered', 'bank', 'rewardPerDecision', 'epsilon'];
const csv = [csvHead.join(','), ...days.map(r => csvHead.map(k => (typeof r[k] === 'number' ? Number(r[k].toFixed(3)) : r[k])).join(','))].join('\n');

await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, 'report.md'), md.join('\n') + '\n');
await writeFile(join(OUT, 'days.csv'), csv + '\n');
await writeFile(join(OUT, 'summary.json'), JSON.stringify({ ...summary, days }, null, 2));
await saveWorld(join(OUT, 'world.json'), state);
console.log(`\n${verdict}\nBáo cáo: ${join(OUT, 'report.md')}`);
