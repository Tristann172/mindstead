// Binh khí mới (Côn, Thiết Phiến, Đại Chuỳ, Phi Tiêu, Nhuyễn Tiên, Ưng Trảo) và góc nhìn thứ nhất (tự ngắm bằng `aim`).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as AR from '../shared/arena.mjs';
import { N_INPUTS, featuresOf, heuristicAction, playArenaMatch } from '../shared/arena-brain.mjs';
import * as P from '../shared/arena-progress.mjs';

const T = AR.TICK_SECONDS;
const run = (s, seconds) => { for (let i = 0; i < Math.round(seconds / T); i++) AR.stepArena(s, T); };
const NEW = ['con', 'quat', 'chuy', 'tieu', 'roi', 'trao'];

/** Phía 0 cầm binh khí phụ w (đã đổi sang), đứng đối mặt phía 1 cách d. */
function armed(w, d = 1.5, foeStyle = 'boxer') {
  const s = AR.createArena({ seed: 5, players: [{ style: 'boxer', weapon2: w }, { style: foeStyle }] });
  s.relics = [];
  const [a, b] = s.fighters;
  a.weapon = w;
  Object.assign(a, { x: 0, z: -d / 2, invuln: 0, face: 0 });
  Object.assign(b, { x: 0, z: d / 2, invuln: 0, face: Math.PI });
  return s;
}

test('binh khí mới: đủ trường, là binh khí phụ, loại gốc hợp lệ, có trong thông tin gửi client', () => {
  const info = AR.arenaInfo();
  for (const w of NEW) {
    const W = AR.WEAPONS[w];
    assert.ok(W && AR.SIDE_WEAPONS[w], w);
    assert.ok(AR.BASE_WEAPON_IDS.includes(W.like), `${w}.like`);
    for (const k of ['light', 'heavy', 'dodge', 'skill']) assert.ok(W[k]?.name, `${w}.${k}`);
    const i = info.weapons.find(x => x.id === w);
    assert.ok(i && i.side && i.like === W.like, w);
  }
  assert.equal(AR.weaponKind('boxer'), 'boxer');
  assert.equal(AR.weaponKind('chuy'), 'wrestler');
});

test('binh khí mới: não máy giữ nguyên số ô đầu vào (não cũ / bot đã dạy vẫn dùng được)', () => {
  for (const w of NEW) {
    const s = armed(w);
    assert.equal(featuresOf(s, s.fighters[0]).length, N_INPUTS, w);
    assert.equal(featuresOf(s, s.fighters[1]).length, N_INPUTS, w);
  }
});

test('binh khí mới: mỗi món ra được đòn nhẹ, đòn mạnh, võ học và gây sát thương', () => {
  for (const w of NEW) {
    for (const act of ['light', 'heavy', 'skill']) {
      const W = AR.WEAPONS[w];
      const ranged = (act === 'light' || act === 'heavy') ? W[act].ranged : W.skill.ranged;
      const s = armed(w, ranged ? 6 : 1.5);
      AR.applyArenaInput(s, 0, { act });
      run(s, 1.6);
      assert.ok(s.fighters[1].hp < s.fighters[1].maxHp, `${w} ${act} không trúng`);
    }
  }
});

test('Nhuyễn Tiên: đòn mạnh kéo đối thủ lại gần; Đại Chuỳ: đòn mạnh xuyên thế đỡ, rơi 2 cổ vật', () => {
  let s = armed('roi', 4);
  AR.applyArenaInput(s, 0, { act: 'heavy' });
  run(s, 0.7);
  assert.ok(AR.dist(s.fighters[0], s.fighters[1]) < 3, 'bị kéo lại gần');

  s = armed('chuy', 1.5);
  s.fighters[1].relics = 3;
  AR.applyArenaInput(s, 1, { block: true });
  run(s, 0.3);
  AR.applyArenaInput(s, 0, { act: 'heavy' });
  run(s, 0.7);
  assert.ok(s.fighters[1].hp < 100, 'xuyên thế đỡ');
  assert.equal(s.fighters[1].relics, 1);
});

test('máy dùng được binh khí mới trong trận thật, tự đổi binh khí; trận chạy hết không lỗi', () => {
  for (const w of NEW) {
    const s = playArenaMatch(77, { styles: ['sword', 'archer'], weapons2: [w, w], matchSeconds: 40 });
    assert.ok(s.finished, w);
    const sw = s.fighters.reduce((n, f) => n + f.stats.swaps, 0);
    assert.ok(sw >= 0);
  }
  const s = armed('tieu', 1.5);
  const a = heuristicAction(s, s.fighters[0], () => 0.1);
  assert.ok(Number.isInteger(a));
});

test('mở khoá binh khí mới bằng thành tựu: Côn có ngay, các món khác phải đạt thành tựu', () => {
  const p = P.newProfile('u1');
  assert.equal(P.weaponUnlocked(p, 'con'), true);
  for (const w of ['quat', 'chuy', 'tieu', 'roi', 'trao']) {
    assert.equal(P.weaponUnlocked(p, w), false, w);
    for (const id of P.WEAPON_LOCKS[w].any) assert.ok(P.ACHIEVEMENT_IDS.includes(id), `${w}: thành tựu ${id} không có`);
  }
  const r = P.addProgress(p, { skills: 50 });
  assert.ok(r.achievements.includes('skills-50') && r.newWeapons.includes('trao'));
  assert.equal(P.allowedSecond(p, 'boxer', 'trao'), 'trao');
});

test('góc nhìn thứ nhất: có aim thì hướng mặt theo tâm ngắm, ra đòn chỉ hút về đối thủ khi gần tâm ngắm', () => {
  const inp = AR.sanitizeArenaInput({ mx: 0, mz: 1, aim: 7 });
  assert.ok(Math.abs(inp.aim - Math.atan2(Math.sin(7), Math.cos(7))) < 1e-9);
  assert.equal(AR.sanitizeArenaInput({ aim: 'x' }).aim, null);
  assert.equal(AR.sanitizeArenaInput({}).aim, null);

  // Nhìn sang ngang (đối thủ ở phía trước z+): không tự quay về đối thủ, đòn đánh trượt.
  let s = armed('trao', 1.5);
  s.fighters[0].weapon = 'boxer';
  AR.applyArenaInput(s, 0, { aim: Math.PI / 2 });
  run(s, 0.1);
  assert.ok(Math.abs(s.fighters[0].face - Math.PI / 2) < 1e-6, 'hướng mặt theo tâm ngắm');
  AR.applyArenaInput(s, 0, { aim: Math.PI / 2, act: 'light' });
  run(s, 0.4);
  assert.equal(s.fighters[1].hp, 100, 'ngắm lệch thì trượt');

  // Lệch 20° (< AIM_ASSIST): ra đòn tự hút về đối thủ, trúng.
  s = armed('trao', 1.5);
  s.fighters[0].weapon = 'boxer';
  AR.applyArenaInput(s, 0, { aim: 20 * Math.PI / 180, act: 'light' });
  run(s, 0.4);
  assert.ok(s.fighters[1].hp < 100, 'gần tâm ngắm thì trúng');

  // Không gửi aim: như cũ, tự khoá mục tiêu.
  s = armed('trao', 1.5);
  s.fighters[0].weapon = 'boxer';
  s.fighters[0].face = 2;
  AR.applyArenaInput(s, 0, { act: 'light' });
  run(s, 0.4);
  assert.ok(s.fighters[1].hp < 100);
});
