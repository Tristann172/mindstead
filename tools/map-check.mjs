// Checks a survival map's layout without running the game: is every spot reachable, how far people walk
// (along real paths, not straight lines) from plots / market / hearth to each kind of resource,
// how much of each resource grows back per day, and whether the fires sit on walkable ground.
//   node tools/map-check.mjs [lake|valley|both]      (default both, side by side)
import * as S from '../shared/sim.mjs';

const which = ['lake', 'valley', 'both'].includes(process.argv[2]) ? process.argv[2] : 'both';
const maps = which === 'both' ? ['lake', 'valley'] : [which];
const KINDS = ['water', 'food', 'wood', 'coal', 'reeds', 'herbs', 'relic'];

function walk(state, a, b) {
  const path = S.findPath(state, a.x, a.z, b.x, b.z);
  let d = 0, x = a.x, z = a.z;
  for (const p of path) { d += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; }
  const end = Math.hypot(x - b.x, z - b.z);
  return { d, ok: end < 1.5 && path.length > 0, straight: Math.hypot(a.x - b.x, a.z - b.z) };
}
const mean = v => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
const f = (v, d = 0) => (Number.isFinite(v) ? v.toFixed(d) : '–');

function check(mapId) {
  const state = S.createGame(false, mapId);
  const plots = S.plotsAt(state), market = S.marketAt(state), hearth = S.centerFireAt(state), board = S.noticeBoardAt(state);
  const nodes = state.nodes.filter(n => n.kind !== 'garden');
  const out = { mapId, problems: [], kinds: {}, nodes: [], fires: [], plots: [] };
  const flag = msg => out.problems.push(msg);

  // Every spot: on walkable ground? Reachable from the hearth?
  for (const n of nodes) {
    const w = walk(state, hearth, n);
    const ground = S.canWalk(n.x, n.z, state);
    out.nodes.push({ id: n.id, kind: n.kind, x: n.x, z: n.z, fromHearth: w.d, detour: w.d / Math.max(1, w.straight), ok: w.ok, ground });
    if (!w.ok) flag(`Không đi tới được ${n.name} (${n.kind}) từ bếp lửa giữa`);
    else if (w.d / Math.max(1, w.straight) > 1.8) flag(`Đường tới ${n.name} vòng gấp ${f(w.d / w.straight, 1)} lần đường chim bay`);
  }
  for (const fire of S.firesAt(state)) {
    // A fire itself may be solid: it counts as reachable if the walk ends inside its warm circle.
    // Walked from the market (the hearth itself may stand on solid ground).
    const path = S.findPath(state, market.x, market.z, fire.x, fire.z);
    let d = 0, x = market.x, z = market.z, reach = Infinity;
    for (const p of path) { d += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; if (S.canWalk(x, z, state)) reach = Math.min(reach, Math.hypot(x - fire.x, z - fire.z)); }
    const ok = reach < fire.radius;
    out.fires.push({ id: fire.id, x: fire.x, z: fire.z, radius: fire.radius, fromHearth: d, ok });
    if (!ok) flag(`Đống lửa ${fire.id} (${fire.x}, ${fire.z}) không đi tới được vòng ấm`);
  }
  for (const [name, spot] of [['chợ', market], ['bảng ủy thác', board]]) {
    if (!walk(state, hearth, spot).ok) flag(`Không đi tới được ${name} từ bếp lửa`);
  }

  // Per kind: how many spots, stock, regrowth per day, walk from the hearth / from the average plot.
  for (const k of KINDS) {
    const ks = nodes.filter(n => n.kind === k);
    const nearest = from => Math.min(...ks.map(n => walk(state, from, n).d));
    out.kinds[k] = {
      spots: ks.length,
      stock: ks.reduce((a, n) => a + (n.maximum || 0), 0),
      perDay: ks.reduce((a, n) => a + (n.rate || 0) * (n.yield || 1), 0),
      fromHearth: ks.length ? nearest(hearth) : NaN,
      fromPlot: ks.length ? mean(plots.map(p => nearest(p))) : NaN,
    };
    if (!ks.length) flag(`Không có chỗ nào cho ${k}`);
  }

  // Plots: walk to market, hearth, and the sum of nearest-of-each-kind (one round of chores).
  for (const p of plots) {
    const toMarket = walk(state, p, market).d, toHearth = walk(state, p, hearth).d;
    const chores = KINDS.filter(k => out.kinds[k].spots)
      .reduce((a, k) => a + Math.min(...nodes.filter(n => n.kind === k).map(n => walk(state, p, n).d)), 0);
    out.plots.push({ id: p.id, hamlet: p.hamlet, toMarket, toHearth, chores, price: S.plotPrice(p.id, state) });
  }
  return out;
}

export { check as checkMap };
export function mapReport(maps) {
const results = maps.map(check);
const md = [];
md.push(`# Kiểm tra bản đồ: ${maps.join(' vs ')}`, '');
md.push('## Tài nguyên theo loại', '');
md.push(`| Loại | ${results.map(r => `${r.mapId}: số chỗ / tối đa / mọc mỗi ngày / đi từ bếp / đi TB từ nhà`).join(' | ')} |`);
md.push(`|---|${results.map(() => '---').join('|')}|`);
for (const k of KINDS) md.push(`| ${k} | ${results.map(r => { const v = r.kinds[k]; return `${v.spots} / ${v.stock} / ${f(v.perDay, 1)} / ${f(v.fromHearth)} / ${f(v.fromPlot)}`; }).join(' | ')} |`);
md.push('');
md.push('## Nền nhà', '');
md.push(`| | ${results.map(r => r.mapId).join(' | ')} |`);
md.push(`|---|${results.map(() => '---').join('|')}|`);
const row = (label, fn) => md.push(`| ${label} | ${results.map(fn).join(' | ')} |`);
row('Số nền', r => r.plots.length);
row('Đi tới chợ TB (min–max)', r => `${f(mean(r.plots.map(p => p.toMarket)))} (${f(Math.min(...r.plots.map(p => p.toMarket)))}–${f(Math.max(...r.plots.map(p => p.toMarket)))})`);
row('Đi tới bếp lửa TB', r => f(mean(r.plots.map(p => p.toHearth))));
row('Một vòng việc (tổng tới chỗ gần nhất mỗi loại) TB', r => f(mean(r.plots.map(p => p.chores))));
row('Giá đất min–max', r => `${Math.min(...r.plots.map(p => p.price))}–${Math.max(...r.plots.map(p => p.price))}`);
md.push('');
for (const r of results) {
  md.push(`## ${r.mapId}: theo xóm`, '');
  md.push('| Xóm | Đi tới chợ | Tới bếp | Một vòng việc | Giá |', '|---|---|---|---|---|');
  const hamlets = [...new Set(r.plots.map(p => p.hamlet))];
  for (const h of hamlets) {
    const ps = r.plots.filter(p => p.hamlet === h);
    md.push(`| ${h || '–'} | ${f(mean(ps.map(p => p.toMarket)))} | ${f(mean(ps.map(p => p.toHearth)))} | ${f(mean(ps.map(p => p.chores)))} | ${ps.map(p => p.price).join(', ')} |`);
  }
  md.push('', '| Đống lửa | x, z | Đi từ chợ | Tới được vòng ấm |', '|---|---|---|---|');
  for (const fi of r.fires) md.push(`| ${fi.id} | ${fi.x}, ${fi.z} | ${f(fi.fromHearth)} | ${fi.ok ? 'có' : '**không**'} |`);
  md.push('', `### Vấn đề (${r.problems.length})`, '', ...(r.problems.length ? r.problems.map(p => `- ${p}`) : ['- Không thấy vấn đề.']), '');
}
return { results, text: md.join('\n') };
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) console.log(mapReport(maps).text);
