// Compares overnight simulation runs (tools/overnight-sim.mjs): overall and per trade.
// Reads every summary.json under the given folder and averages the worlds of each group.
//   node tools/compare-sims.mjs reports            groups by head count (12 vs 20 people)
//   node tools/compare-sims.mjs reports --by version   old vs new code, separately for each head count;
//     the version comes from the folder name: "cu" / "old" = old, "moi" / "new" = new (e.g. mo-phong-moi-12-nguoi-the-gioi-1)
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

async function findSummaries(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await findSummaries(p));
    else if (e.name === 'summary.json') out.push(p);
  }
  return out;
}
const versionOf = file => (/(^|[\/-])(moi|new)([\/-]|$)/.test(file) ? 'mới' : /(^|[\/-])(cu|old)([\/-]|$)/.test(file) ? 'cũ' : '?');

const byVersion = process.argv.includes('--by') && process.argv[process.argv.indexOf('--by') + 1] === 'version';
const runs = [];
for (const file of await findSummaries(process.argv[2] || 'reports')) {
  try { runs.push({ ...JSON.parse(await readFile(file, 'utf8')), version: versionOf(file) }); } catch (error) { console.error(`Bỏ qua ${file}: ${error.message}`); }
}
if (!runs.length) { console.log('Không có kết quả nào để so sánh.'); process.exit(0); }

const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '–');
const mean = values => { const v = values.filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
/** One cell: the group values side by side; with two groups, also the change. */
const cell = (values, d) => {
  const text = values.map(v => fmt(v, d)).join(' → ');
  if (values.length !== 2 || !Number.isFinite(values[0]) || !Number.isFinite(values[1])) return text;
  const [a, b] = values;
  const change = Math.abs(a) > 1e-9 ? `${b >= a ? '+' : ''}${Math.round((100 * (b - a)) / Math.abs(a))}%` : b === a ? '±0' : 'mới có';
  return `${text} (${change})`;
};
const md = [];

/** One report: groups (Map key -> runs), in the order of keys, named by name(key). */
function report(title, groups, keys, name) {
  const sizes = keys;
  md.push(`# ${title}`);
  md.push('');
  md.push(`Nhóm: ${sizes.map(n => `**${name(n)}** (${groups.get(n).length} thế giới)`).join(', ')}. Mỗi ô là trung bình các thế giới cùng nhóm${sizes.length === 2 ? `, theo thứ tự ${name(sizes[0])} → ${name(sizes[1])}, kèm mức thay đổi` : ''}.`);
  md.push('');
// ---------- overall ----------
const lastDay = r => r.days?.[r.days.length - 1] || {};
const overall = [
  ['Đánh giá', g => null, g => g.map(r => r.verdict?.slice(0, 2)).join(' ')],
  ['Số ngày đã chạy', g => mean(g.map(r => r.days?.length)), null, 0],
  ['Chết / người-ngày (1/4 đầu)', g => mean(g.map(r => r.deathPerPersonDay?.early)), null, 3],
  ['Chết / người-ngày (1/4 cuối)', g => mean(g.map(r => r.deathPerPersonDay?.late)), null, 3],
  ['Kiệt sức / người-ngày (1/4 cuối)', g => mean(g.map(r => r.exhPerPersonDay?.late)), null, 2],
  ['Đời sống TB (ngày)', g => mean(g.map(r => r.meanLifeDays)), null, 1],
  ['Tỉ lệ có nhà cuối đợt %', g => mean(g.map(r => (100 * (lastDay(r).houses ?? NaN)) / r.people)), null, 0],
  ['Cấp nhà TB cuối đợt', g => mean(g.map(r => lastDay(r).avgHouse)), null, 1],
  ['Xu TB cuối đợt', g => mean(g.map(r => lastDay(r).coins)), null, 0],
  ['Tài sản TB cuối đợt', g => mean(g.map(r => lastDay(r).worth)), null, 0],
  ['Chuyển sinh / người', g => mean(g.map(r => r.totals?.rebirths / r.people)), null, 1],
  ['Trả nhà / người', g => mean(g.map(r => r.totals?.sales / r.people)), null, 1],
  ['Đơn ủy thác giao / người', g => mean(g.map(r => r.totals?.delivered / r.people)), null, 1],
];
md.push('## Toàn làng');
md.push('');
md.push(`| | ${sizes.map(n => name(n)).join(' | ')} |${sizes.length === 2 ? ' Thay đổi |' : ''}`);
md.push(`|---|${sizes.map(() => '---').join('|')}|${sizes.length === 2 ? '---|' : ''}`);
for (const [label, num, text, d] of overall) {
  if (text) { md.push(`| ${label} | ${sizes.map(n => text(groups.get(n))).join(' | ')} |${sizes.length === 2 ? ' |' : ''}`); continue; }
  const values = sizes.map(n => num(groups.get(n)));
  const change = cell(values, d).match(/\((.*)\)$/)?.[1] ?? '';
  md.push(`| ${label} | ${values.map(v => fmt(v, d)).join(' | ')} |${sizes.length === 2 ? ` ${change} |` : ''}`);
}
md.push('');

// ---------- per trade ----------
const skills = [];
for (const r of [...groups.values()].flat()) for (const [k, b] of Object.entries(r.bySkill || {})) if (!skills.some(s => s.key === k)) skills.push({ key: k, name: b.name, icon: b.icon });
if (skills.length) {
  const metrics = [
    ['Số người', 'people', 1],
    ['Chết / người-ngày (cuối)', 'deathPerPersonDayLate', 3],
    ['Kiệt sức / người-ngày (cuối)', 'exhPerPersonDayLate', 2],
    ['Lạnh %', 'coldPct', 1],
    ['Đói %', 'starvingPct', 1],
    ['Thu hoạch / người-ngày', 'gathersPerDay', 1],
    ['Đúng nghề %', 'ownPct', 0],
    ['Điểm nghề / người-ngày', 'masteryPerPersonDay', 1],
    ['Thợ cả+', 'masters', 1],
    ['Chuyển sinh / người', 'rebirthsPerPerson', 1],
    ['Xu TB', 'coins', 0],
    ['Cấp nhà TB', 'house', 1],
    ['Tài sản TB', 'worth', 0],
    ['Thưởng / quyết định', 'rewardPerDecision', 2],
  ];
  md.push('## Theo nghề');
  md.push('');
  md.push(`| Nghề | ${metrics.map(m => m[0]).join(' | ')} |`);
  md.push(`|---|${metrics.map(() => '---').join('|')}|`);
  for (const s of skills) {
    const cells = metrics.map(([, key, d]) => (s.key === 'support' && key === 'ownPct'
      ? '–'
      : cell(sizes.map(n => mean(groups.get(n).map(r => r.bySkill?.[s.key]?.[key]))), d)));
    md.push(`| ${s.icon} ${s.name} | ${cells.join(' | ')} |`);
  }
  md.push('');
  md.push('*(cuối)*: 1/4 cuối đợt. *Số người, xu, cấp nhà, tài sản*: trung bình 10 ngày cuối. *Đúng nghề %*: phần thu hoạch là món của nghề mình. Mỗi nghề chỉ có 1–3 người mỗi thế giới, nên chênh lệch nhỏ có thể chỉ là may rủi.');
  md.push('');
}

// ---------- each world ----------
md.push('## Từng thế giới');
md.push('');
md.push('| Thế giới | Bản | Người | Ngày | Đánh giá | Chết (cả đợt) | Chết / người-ngày (đầu → cuối) | Có nhà cuối đợt |');
md.push('|---|---|---|---|---|---|---|---|');
for (const n of sizes) {
  for (const r of groups.get(n)) {
    const l = lastDay(r);
    md.push(`| ${r.label || '–'} | ${r.version} | ${r.people} | ${r.days?.length ?? '–'} | ${r.verdict?.split(':')[0] || '–'} | ${r.totals?.deaths ?? '–'} | ${fmt(r.deathPerPersonDay?.early, 3)} → ${fmt(r.deathPerPersonDay?.late, 3)} | ${l.houses ?? '–'}/${r.people} |`);
  }
}
}

const groupBy = (list, key) => { const g = new Map(); for (const r of list) { const k = key(r); if (!g.has(k)) g.set(k, []); g.get(k).push(r); } return g; };
if (byVersion) {
  for (const [people, list] of [...groupBy(runs, r => r.people)].sort((a, b) => a[0] - b[0])) {
    const g = groupBy(list, r => r.version);
    report(`Bản cũ → bản mới · ${people} người`, g, ['cũ', 'mới', '?'].filter(k => g.has(k)), k => `bản ${k}`);
    md.push('');
  }
} else {
  const g = groupBy(runs, r => r.people);
  report('So sánh theo số người', g, [...g.keys()].sort((a, b) => a - b), n => `${n} người`);
}
console.log(md.join('\n'));
