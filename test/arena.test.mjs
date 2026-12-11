// Kiểm thử Đấu Trường Cổ Vật (shared/arena.mjs) và bộ não đánh nhau (shared/arena-brain.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as AR from '../shared/arena.mjs';
import {
  N_INPUTS, N_ACTIONS, ARENA_ACTIONS, featuresOf, maskOf, heuristicAction, createArenaController, playArenaMatch,
  newArenaBrain, saveArenaBrain, loadArenaBrain, trainArenaBrain, evaluateArenaBrain, arenaBrainGoodEnough,
} from '../shared/arena-brain.mjs';

const T = AR.TICK_SECONDS;
const run = (s, seconds) => { for (let i = 0; i < Math.round(seconds / T); i++) AR.stepArena(s, T); };
const total = s => s.relics.length + s.fighters[0].relics + s.fighters[1].relics;

/** Đặt hai đấu sĩ đối mặt nhau ở giữa sân, cách nhau d. */
function faceOff(styles, d = 1.5, opts = {}) {
  const s = AR.createArena({ seed: 3, players: styles.map(style => ({ style })), ...opts });
  s.relics = []; // cổ vật ra chỗ khác cho khỏi vướng
  const [a, b] = s.fighters;
  Object.assign(a, { x: 0, z: -d / 2, invuln: 0 });
  Object.assign(b, { x: 0, z: d / 2, invuln: 0 });
  a.face = 0; b.face = Math.PI;
  return s;
}

test('đấu trường: tạo trận đúng, 7 cổ vật, hai bản đồ đối xứng qua tâm', () => {
  for (const map of AR.ARENA_MAP_IDS) {
    const m = AR.ARENA_MAPS[map];
    assert.equal(m.relicSpots.length, AR.RELIC_COUNT);
    for (const list of [m.relicSpots, m.pillars]) {
      for (const p of list) assert.ok(list.some(q => Math.abs(q.x + p.x) < 0.05 && Math.abs(q.z + p.z) < 0.05), `${map}: (${p.x}, ${p.z}) không có điểm đối xứng`);
    }
    assert.ok(Math.abs(m.spawns[0].x + m.spawns[1].x) < 1e-9 && Math.abs(m.spawns[0].z + m.spawns[1].z) < 1e-9);
    const s = AR.createArena({ map, players: [{ style: 'boxer' }, { style: 'archer' }] });
    assert.equal(s.relics.length, AR.RELIC_COUNT);
    assert.equal(s.fighters[1].hp, AR.STYLES.archer.hp);
  }
  // Lối đánh lạ thì về Đấm bốc, bản đồ lạ thì về Sân Đình.
  const s = AR.createArena({ map: 'mars', players: [{ style: 'ninja' }, {}] });
  assert.equal(s.map, AR.DEFAULT_ARENA_MAP);
  assert.equal(s.fighters[0].style, 'boxer');
});

test('đấu trường: đấm trúng trừ máu, đỡ chặn bớt, Ôm quật xuyên đỡ', () => {
  let s = faceOff(['boxer', 'boxer']);
  AR.applyArenaInput(s, 0, { act: 'light' });
  run(s, 0.3);
  assert.ok(s.fighters[1].hp < 100 && s.fighters[1].hp >= 100 - 6.01, `máu ${s.fighters[1].hp}`);

  s = faceOff(['boxer', 'boxer']);
  AR.applyArenaInput(s, 1, { block: true });
  run(s, 0.1);
  AR.applyArenaInput(s, 0, { act: 'heavy' });
  run(s, 0.5);
  const blocked = 100 - s.fighters[1].hp;
  assert.ok(blocked > 0 && blocked < 15 * 0.3, `đỡ mà vẫn mất ${blocked}`);
  assert.equal(s.fighters[1].stats.blocks, 1);

  s = faceOff(['wrestler', 'boxer']);
  AR.applyArenaInput(s, 1, { block: true });
  run(s, 0.1);
  AR.applyArenaInput(s, 0, { act: 'heavy' });
  run(s, 0.6);
  assert.ok(100 - s.fighters[1].hp >= 17.9, 'Ôm quật phải xuyên thế đỡ');
  assert.ok(s.events.some(e => e.type === 'throw'));
});

test('đấu trường: Kiếm gạt đúng lúc làm đối thủ choáng; né đúng lúc thì không trúng', () => {
  let s = faceOff(['boxer', 'sword']);
  AR.applyArenaInput(s, 0, { act: 'heavy' }); // vung 0,3 giây
  run(s, 0.2);
  AR.applyArenaInput(s, 1, { block: true }); // giơ kiếm ngay trước khi trúng
  run(s, 0.2);
  assert.equal(s.fighters[1].hp, s.fighters[1].maxHp);
  assert.equal(s.fighters[0].act?.kind, 'stun');
  assert.ok(s.events.some(e => e.type === 'parry'));

  s = faceOff(['sword', 'boxer']);
  AR.applyArenaInput(s, 0, { act: 'heavy' }); // vung 0,42 giây
  run(s, 0.3);
  AR.applyArenaInput(s, 1, { act: 'dodge', mx: 1, mz: 0 });
  run(s, 0.3);
  assert.equal(s.fighters[1].hp, 100);
});

test('đấu trường: đòn mạnh làm rơi cổ vật, gục thì rơi hết, tổng cổ vật luôn là 7', () => {
  const s = faceOff(['boxer', 'boxer']);
  s.relics = [];
  s.fighters[1].relics = 5;
  s.fighters[0].relics = 2;
  AR.applyArenaInput(s, 0, { act: 'heavy' });
  run(s, 0.4);
  assert.equal(s.fighters[1].relics, 4);
  assert.equal(total(s), 7);
  s.fighters[1].hp = 3;
  Object.assign(s.fighters[1], { x: 0, z: 0.75, act: null });
  Object.assign(s.fighters[0], { x: 0, z: -0.75, act: null, face: 0 });
  s.fighters[0].cd.light = 0;
  AR.applyArenaInput(s, 0, { act: 'light' });
  run(s, 0.3);
  assert.equal(s.fighters[1].ko, true);
  assert.equal(s.fighters[1].relics, 0);
  assert.equal(s.fighters[0].stats.kos, 1);
  assert.equal(total(s), 7);
  run(s, AR.RESPAWN_SECONDS + 0.1);
  assert.equal(s.fighters[1].ko, false);
  assert.equal(s.fighters[1].hp, 100);
});

test('đấu trường: giữ đủ 7 cổ vật đủ lâu thì thắng; hết giờ thì ai nhiều cổ vật hơn thắng', () => {
  let s = AR.createArena({ seed: 1, players: [{ style: 'boxer' }, { style: 'archer' }] });
  s.relics = [];
  s.fighters[0].relics = 7;
  run(s, s.holdSeconds + 0.2);
  assert.equal(s.finished, true);
  assert.equal(s.winner, 0);
  assert.equal(s.reason, 'hold');

  s = AR.createArena({ seed: 1, matchSeconds: 2, players: [{ style: 'boxer' }, { style: 'archer' }] });
  s.relics = [];
  s.fighters[0].relics = 3;
  s.fighters[1].relics = 4;
  run(s, 2.1);
  assert.equal(s.winner, 1);
  assert.equal(s.reason, 'time');
});

test('đấu trường: Cung bắn tên bay tới trúng; cột đá chặn tên', () => {
  let s = faceOff(['archer', 'boxer'], 10);
  AR.applyArenaInput(s, 0, { act: 'light' });
  run(s, 0.3);
  assert.equal(s.projectiles.length, 1);
  run(s, 0.6);
  assert.ok(s.fighters[1].hp < 100);
  assert.equal(s.projectiles.length, 0);

  // Cột ở (6,36; 6,36): đứng hai bên cột thì tên cắm vào cột.
  s = faceOff(['archer', 'boxer']);
  const p = AR.ARENA_MAPS['san-dinh'].pillars[0];
  Object.assign(s.fighters[0], { x: p.x - 4, z: p.z });
  Object.assign(s.fighters[1], { x: p.x + 4, z: p.z });
  AR.applyArenaInput(s, 0, { act: 'light' });
  run(s, 1);
  assert.equal(s.fighters[1].hp, 100);
  assert.ok(s.events.some(e => e.type === 'thud'));
});

test('đấu trường: dữ liệu gửi client gọn và lọc input lạ', () => {
  const s = AR.createArena({ seed: 2 });
  const pub = AR.arenaPublicState(s);
  assert.equal(pub.fighters.length, 2);
  assert.equal(pub.relics.length, 7);
  assert.doesNotThrow(() => JSON.stringify(pub));
  assert.deepEqual(AR.sanitizeArenaInput({ mx: 5, mz: 'x', act: 'nuke', block: 1 }), { mx: 1, mz: 0, act: null, block: true, aim: null });
  assert.equal(AR.sanitizeArenaInput(null), null);
  const info = AR.arenaInfo();
  assert.equal(info.styles.length, 4);
  assert.equal(info.maps.length, 2);
});

test('não đánh nhau: đầu vào / đầu ra đúng kích thước, không NaN, mọi lối đánh', () => {
  for (const style of AR.STYLE_IDS) {
    const s = AR.createArena({ seed: 5, players: [{ style }, { style: 'archer' }] });
    run(s, 0.5);
    for (const f of s.fighters) {
      const x = featuresOf(s, f);
      assert.equal(x.length, N_INPUTS);
      assert.ok(x.every(Number.isFinite));
      const m = maskOf(s, f);
      assert.equal(m.length, N_ACTIONS);
      const h = heuristicAction(s, f);
      assert.ok(m[h] || ARENA_ACTIONS[h] === 'wait', `luật đơn giản chọn việc bị cấm: ${ARENA_ACTIONS[h]}`);
    }
  }
});

test('não đánh nhau: trận máy đấu máy chạy tới kết thúc, tổng cổ vật giữ nguyên', () => {
  for (const map of AR.ARENA_MAP_IDS) {
    const s = playArenaMatch(11, { styles: ['wrestler', 'sword'], map });
    assert.equal(s.finished, true);
    assert.ok([0, 1, 'draw'].includes(s.winner));
    assert.equal(total(s), 7);
    assert.ok(s.fighters[0].stats.dealt + s.fighters[1].stats.dealt > 0, 'không ai đánh ai');
  }
});

test('não đánh nhau: lưu / nạp, luyện nhanh và chấm không lỗi', () => {
  const brain = newArenaBrain();
  trainArenaBrain(brain, 'boxer', { matches: 2, demoShare: 0.5, imitateSteps: 3, matchSeconds: 20, holdSeconds: 5 });
  const saved = saveArenaBrain(brain, 'boxer', { trainedMatches: 2 });
  assert.ok(loadArenaBrain(saved, 'boxer'));
  assert.equal(loadArenaBrain(saved, 'archer'), null);
  assert.equal(loadArenaBrain({ ...saved, inputs: N_INPUTS + 1 }), null);
  const ev = evaluateArenaBrain(brain, 'boxer', { matches: 2, matchSeconds: 15 });
  assert.equal(ev.matches, 2);
  assert.equal(arenaBrainGoodEnough(null), false);
  assert.equal(arenaBrainGoodEnough({ brain: { score: 0.5 }, rules: { score: 0.51 } }), true);
  assert.equal(arenaBrainGoodEnough({ brain: { score: 0.3 }, rules: { score: 0.5 } }), false);
  const ctl = createArenaController([brain, null], { epsilon: 0 });
  const s = AR.createArena({ seed: 9, matchSeconds: 5 });
  while (!s.finished) { ctl.step(s, T); AR.stepArena(s, T); }
  assert.ok(ctl.decisions > 10);
});

test('võ hiệp (bản đơn giản): mang 2 binh khí, chỉ đổi lúc rảnh, không còn tăng sức khi đổi', () => {
  let s = AR.createArena({ players: [{ style: 'archer', weapon2: 'spear' }, { style: 'sword', weapon2: 'sword' }] });
  assert.deepEqual(s.fighters[0].weapons, ['archer', 'spear']);
  assert.deepEqual(s.fighters[1].weapons, ['sword', 'spear'], 'binh khí phụ trùng binh khí chính thì lấy mặc định');
  s = faceOff(['boxer', 'boxer']);
  const [a] = s.fighters;
  assert.equal(a.weapon, 'boxer');
  AR.applyArenaInput(s, 0, { act: 'light' });
  run(s, 0.15); // đang hồi đòn
  assert.equal(a.act?.phase, 'recover');
  assert.equal(AR.canSwap(a), false, 'đang hồi đòn thì không đổi được');
  run(s, 0.3);
  AR.applyArenaInput(s, 0, { act: 'swap' });
  run(s, 0.05);
  assert.equal(a.weapon, 'dao', 'rảnh thì đổi sang Song đao');
  assert.equal(AR.arenaPublicState(s).fighters[0].swapBonus, false);
  AR.applyArenaInput(s, 0, { act: 'swap' });
  run(s, 0.1);
  assert.equal(a.weapon, 'dao', 'đổi binh khí có hồi chiêu');
});


test('chiêu mở theo bậc: chưa mở thì không dùng được (cả não máy)', () => {
  const s = faceOff(['boxer', 'boxer']);
  s.fighters[0].unlocks = { skill: false, swap: false, art: false };
  const a = s.fighters[0];
  for (const act of ['skill', 'art', 'swap']) assert.equal(AR.canDo(s, a, act), false, act);
  assert.equal(AR.canDo(s, a, 'light'), true);
  AR.applyArenaInput(s, 0, { act: 'skill' });
  run(s, 0.3);
  assert.equal(a.stats.skills, 0);
  const mask = maskOf(s, a);
  for (const act of ['skill', 'art', 'swap']) assert.equal(mask[ARENA_ACTIONS.indexOf(act)], false, act);
  const pub = AR.arenaPublicState(s);
  assert.deepEqual(pub.fighters[0].unlocks, { skill: false, swap: false, art: false });
  assert.deepEqual(pub.fighters[1].unlocks, { skill: true, swap: true, art: true }, 'không truyền unlocks thì mở hết');
});


test('võ hiệp: võ học lao tới đánh nhiều nhát, hồi chiêu riêng từng binh khí', () => {
  const s = faceOff(['boxer', 'boxer'], 4.5);
  AR.applyArenaInput(s, 0, { act: 'skill' });
  run(s, 0.9);
  const hits = s.events.filter(e => e.type === 'hit' && e.skill);
  assert.equal(hits.length, 3, 'Liên Hoàn Quyền đấm 3 cú');
  assert.ok(s.fighters[0].skillCd.boxer > 0 && s.fighters[0].skillCd.dao === 0);
  assert.equal(AR.canDo(s, s.fighters[0], 'skill'), false);
  // Kiếm Khí bay xa.
  const t = faceOff(['sword', 'boxer'], 8);
  AR.applyArenaInput(t, 0, { act: 'skill' });
  run(t, 0.4);
  assert.equal(t.projectiles.length, 1);
  run(t, 0.6);
  assert.ok(t.fighters[1].hp < 100);
});

test('gạt đòn (mọi binh khí): không mất máu, người đánh bị khựng; không còn vỡ thế / kết liễu', () => {
  let s = faceOff(['boxer', 'wrestler']);
  AR.applyArenaInput(s, 0, { act: 'heavy' }); // vung 0,3 giây
  run(s, 0.2);
  AR.applyArenaInput(s, 1, { block: true });
  run(s, 0.25);
  assert.ok(s.events.some(e => e.type === 'parry'), 'Vật cũng gạt được');
  assert.equal(s.fighters[1].hp, 130);
  assert.equal(s.fighters[0].act?.kind, 'stun', 'người bị gạt khựng lại');

  s = faceOff(['boxer', 'boxer']);
  const [a, b] = s.fighters;
  for (let i = 0; i < 6; i++) {
    Object.assign(a, { x: 0, z: -0.75, face: 0 });
    Object.assign(b, { x: 0, z: 0.75, hp: 100 });
    a.cd.heavy = 0;
    AR.applyArenaInput(s, 0, { act: 'heavy' });
    run(s, 0.9);
  }
  assert.ok(!s.events.some(e => e.type === 'posturebreak' || e.type === 'finisher'), 'không còn vỡ thế / kết liễu');
  assert.equal(b.broken, 0);
});


test('khí công không đỡ được (đỏ), né thì tránh được', () => {
  let s = faceOff(['sword', 'boxer']);
  AR.applyArenaInput(s, 1, { block: true });
  run(s, 0.3);
  AR.applyArenaInput(s, 0, { act: 'art' });
  assert.equal(s.fighters[0].act, null);
  run(s, 0.1);
  assert.equal(s.fighters[0].act.glow, 'red');
  run(s, 0.5);
  assert.ok(s.fighters[1].hp < 100, 'khí công xuyên thế đỡ');
  assert.ok(s.fighters[0].cd.art > 0);
  const pub = AR.arenaPublicState(s);
  const f = pub.fighters[0];
  for (const k of ['weapon', 'weapons', 'poise', 'poiseMax', 'broken', 'swapBonus', 'combo', 'unlocks']) assert.ok(k in f, k);
  for (const k of ['skill', 'skillOther', 'art', 'swap']) assert.ok(k in f.cd, k);
  const info = AR.arenaInfo();
  assert.equal(info.weapons.length, AR.WEAPON_IDS.length);
  assert.equal(info.art.name, AR.ART.name);
});

test('cân bằng lối đánh (chỉ ghi số liệu, không bắt buộc)', t => {
  const lines = [];
  for (const map of AR.ARENA_MAP_IDS) {
    const reasons = {};
    let time = 0, n = 0;
    const row = {}, detail = {};
    for (const a of AR.STYLE_IDS) {
      let sc = 0, m = 0;
      const d = { dealt: 0, taken: 0, kos: 0, picks: 0, hits: 0 };
      for (const b of AR.STYLE_IDS) {
        if (a === b) continue;
        for (let i = 0; i < 4; i++) {
          const side = i % 2;
          const s = playArenaMatch(500 + i * 13 + AR.STYLE_IDS.indexOf(b), { styles: side ? [b, a] : [a, b], map });
          sc += s.winner === side ? 1 : s.winner === 'draw' ? 0.5 : 0;
          for (const k of Object.keys(d)) d[k] += s.fighters[side].stats[k] / 12;
          m += 1;
          reasons[s.reason] = (reasons[s.reason] || 0) + 1;
          time += s.time; n += 1;
        }
      }
      row[a] = Math.round((sc / m) * 100);
      detail[a] = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Math.round(v)]));
    }
    lines.push(`${map} trung bình mỗi trận: ${JSON.stringify(detail)}`);
    lines.push(`${map}: thắng% ${JSON.stringify(row)} kết thúc ${JSON.stringify(reasons)} dài TB ${(time / n).toFixed(0)}s`);
  }
  for (const l of lines) t.diagnostic(l);
});
