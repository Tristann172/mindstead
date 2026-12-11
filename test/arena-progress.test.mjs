// Bậc, thành tựu, nhiệm vụ ngày, khoá binh khí (shared/arena-progress.mjs) và phần máy chủ: tủ bot, binh khí phụ của bot,
// tự luyện nhiều buổi một lần, kinh nghiệm sau trận.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as P from '../shared/arena-progress.mjs';
import { ArenaRooms, SHELF_MAX } from '../server/arena-room.mjs';
import { newArenaBrain } from '../shared/arena-brain.mjs';
import { DRILL_MATCHES } from '../shared/arena-mybot.mjs';

function fakeSocket() {
  return { OPEN: 1, readyState: 1, sent: [], send(text) { this.sent.push(JSON.parse(text)); }, last(t) { return this.sent.filter(m => m.t === t).at(-1); } };
}

test('bậc: chiêu mở dần theo kinh nghiệm', () => {
  assert.deepEqual(P.unlocksForRank(0), { skill: false, swap: false, art: false });
  assert.deepEqual(P.unlocksForRank(P.rankOf(P.ARENA_RANKS[1].at)), { skill: true, swap: false, art: false });
  assert.deepEqual(P.unlocksForRank(2), { skill: true, swap: true, art: false });
  assert.deepEqual(P.unlocksForRank(3), { skill: true, swap: true, art: true });
  assert.equal(P.rankOf(0), 0);
  assert.equal(P.rankOf(1e6), P.ARENA_RANKS.length - 1);
});

test('nhiệm vụ ngày: cố định trong ngày, đổi theo ngày, xong thì được kinh nghiệm', () => {
  const day = '2026-12-11';
  assert.deepEqual(P.questsFor(7, day), P.questsFor(7, day));
  assert.equal(P.questsFor(7, day).length, P.QUESTS_PER_DAY);
  assert.ok(P.questsFor(7, day, 0).every(id => !P.QUEST_POOL.find(q => q.id === id).rank), 'bậc 0 không có nhiệm vụ cần chiêu chưa mở');
  const now = Date.parse(`${day}T10:00:00Z`);
  const p = P.newProfile(7, 'An');
  P.profileSummary(p, now);
  const q = P.QUEST_POOL.find(x => x.id === p.quests.ids[0]);
  const r = P.addProgress(p, { [q.stat]: q.need }, { now });
  assert.ok(r.quests.includes(q.id));
  assert.ok(r.xpGained >= q.xp);
  const again = P.addProgress(p, { [q.stat]: q.need }, { now });
  assert.ok(!again.quests.includes(q.id), 'mỗi nhiệm vụ chỉ nhận thưởng một lần');
  P.addProgress(p, {}, { now: now + 86400e3 });
  assert.equal(p.quests.day, '2026-12-12');
  assert.deepEqual(p.quests.done, {});
});

test('thành tựu và khoá binh khí: Song đao mở bằng Làng chính hoặc thắng 10 trận', () => {
  const p = P.newProfile(1, 'An');
  assert.equal(P.weaponUnlocked(p, 'dao'), false);
  assert.equal(P.weaponUnlocked(p, 'sword'), true, 'binh khí của 4 lối luôn mở');
  assert.equal(P.allowedSecond(p, 'boxer', 'dao'), 'sword', 'chưa mở thì lấy binh khí khác');
  const r = P.addProgress(p, { wins: 1, matches: 1 }, { xp: 25 });
  assert.ok(r.achievements.includes('first-win'));
  const v = P.syncVillage(p, { hasProgress: true, masteryRank: 2, rebirths: 0 });
  assert.ok(v.achievements.includes('village-skilled'));
  assert.deepEqual(v.newWeapons, ['dao', 'quat', 'tieu'], 'Lành nghề ở Làng mở Song đao, Thiết Phiến, Phi Tiêu');
  assert.equal(P.allowedSecond(p, 'boxer', 'dao'), 'dao');
  P.syncVillage(p, { hasProgress: true, masteryRank: 0, rebirths: 0 });
  assert.equal(p.village.masteryRank, 2, 'nhân vật làm lại không làm mất thành tựu');
  const p2 = P.newProfile(2, 'Bình');
  const r2 = P.addProgress(p2, {}, { xp: P.ARENA_RANKS[3].at });
  assert.ok(r2.achievements.includes('rank-3') && r2.newWeapons.includes('spear'), 'lên Cao thủ mở Thương');
  assert.ok(r2.rankUp);
  const sum = P.profileSummary(p2);
  assert.equal(sum.weapons.find(w => w.id === 'spear').unlocked, true);
  assert.equal(sum.achievements.length, P.ACHIEVEMENTS.length);
});

test('máy chủ: người mới bị khoá chiêu, đánh xong được kinh nghiệm; máy chung dùng cùng chiêu đã mở', () => {
  const rooms = new ArenaRooms({ brains: { boxer: newArenaBrain() } });
  const an = { id: 1, name: 'An' };
  const ws = fakeSocket();
  rooms.join(ws, an, { t: 'hello', style: 'boxer', weapon2: 'dao', vsBot: true, botStyle: 'sword' });
  const st = ws.last('start').state;
  const side = ws.last('start').you.side;
  assert.deepEqual(st.fighters[side].unlocks, { skill: false, swap: false, art: false });
  assert.deepEqual(st.fighters[1 - side].unlocks, { skill: false, swap: false, art: false });
  assert.notEqual(st.fighters[side].weapons[1], 'dao', 'Song đao chưa mở thì không mang được');
  const m = [...rooms.matches][0];
  m.state.time = 30;
  rooms.handleMessage(ws, JSON.stringify({ t: 'forfeit' }));
  const fin = ws.last('finished');
  assert.ok(fin.progress && fin.progress.xpGained >= P.XP_MATCH.loss);
  assert.equal(rooms.myProfile(an).profile.totals.matches, 1);

  // Trận quá ngắn: không có kinh nghiệm.
  const ws2 = fakeSocket();
  rooms.join(ws2, an, { t: 'hello', style: 'boxer', vsBot: true });
  rooms.handleMessage(ws2, JSON.stringify({ t: 'forfeit' }));
  assert.equal(ws2.last('finished').progress, null);
});

test('máy chủ: bot chọn binh khí phụ, tự luyện nhiều buổi một lần, cất bot vào tủ rồi lấy lại', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arena-shelf-'));
  try {
    const rooms = new ArenaRooms({ brains: { sword: newArenaBrain(), boxer: newArenaBrain() }, botsDir: join(dir, 'bots'), playersDir: join(dir, 'players') });
    const an = { id: 1, name: 'An' };
    assert.equal(rooms.createBot(an, { style: 'sword', name: 'Kiếm', weapon2: 'spear' }).ok, false, 'Thương chưa mở');
    assert.equal(rooms.createBot(an, { style: 'sword', name: 'Kiếm', weapon2: 'boxer' }).ok, true);
    rooms.flushJobs();
    assert.equal(rooms.myBotInfo(an).bot.weapon2, 'boxer');
    assert.equal(rooms.setBotWeapon(an, 'dao').ok, false);
    rooms.grant(an, {}, { xp: P.ARENA_RANKS[3].at }); // lên Cao thủ: mở Thương
    assert.equal(rooms.setBotWeapon(an, 'spear').ok, true);
    assert.equal(rooms.myBotInfo(an).bot.weapon2Used, 'spear');
    assert.deepEqual(rooms.myBotInfo(an).bot.unlocks, { skill: true, swap: true, art: true });

    const d = rooms.startDrill(an, { count: 2, foeStyle: 'boxer' });
    assert.equal(d.ok, true);
    assert.equal(d.count, 2);
    assert.equal(rooms.botOf(1).job.progress.total, DRILL_MATCHES * 2);
    rooms.flushJobs();
    const bot = rooms.myBotInfo(an).bot;
    assert.equal(bot.lessonsUsed, 2);
    assert.equal(bot.modeCount.drill, 2);
    assert.equal(rooms.myProfile(an).profile.totals.lessons, 2);

    // Cất vào tủ, tạo bot mới, rồi lấy bot cũ ra (bot mới vào tủ thế chỗ).
    assert.equal(rooms.shelveBot(an).ok, true);
    assert.equal(rooms.myBotInfo(an).bot, null);
    assert.equal(rooms.myBotInfo(an).shelf.length, 1);
    assert.equal(rooms.createBot(an, { style: 'boxer', name: 'Quyền' }).ok, true);
    rooms.flushJobs();
    const back = rooms.restoreBot(an, 0);
    assert.equal(back.ok, true);
    assert.equal(back.bot.name, 'Kiếm');
    assert.equal(back.bot.lessonsUsed, 2);
    assert.deepEqual(back.shelf.map(b => b.name), ['Quyền']);

    // Nạp lại từ đĩa: bot đang dùng, tủ và hồ sơ còn nguyên.
    const again = new ArenaRooms({ botsDir: join(dir, 'bots'), playersDir: join(dir, 'players') });
    assert.equal(again.myBotInfo(an).bot.name, 'Kiếm');
    assert.equal(again.myBotInfo(an).shelf[0].name, 'Quyền');
    assert.ok(again.myProfile(an).profile.rank >= 3);
    assert.equal(again.discardShelf(an, 0).ok, true);
    assert.equal(again.myBotInfo(an).shelf.length, 0);
    assert.ok(SHELF_MAX >= 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
