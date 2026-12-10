import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TUTORIAL_CHAPTERS, TUTORIAL_STEPS, visibleSteps,
  createTutorialProgress, normalizeTutorialProgress, currentTutorialStep,
  tutorialEvent, tutorialAck, tutorialSkip, tutorialBack, tutorialOpenChapter,
  tutorialCheckState, tutorialChapters, tutorialHide, tutorialShow, tutorialReset,
} from '../shared/tutorial.mjs';

test('hướng dẫn: mỗi bước có id duy nhất, lời, và cách tính xong hợp lệ', () => {
  const ids = new Set();
  for (const s of TUTORIAL_STEPS) {
    assert.ok(!ids.has(s.id), `trùng id ${s.id}`);
    ids.add(s.id);
    assert.ok(s.title && s.text, s.id);
    const kinds = ['event', 'ack', 'check'].filter(k => s.done[k]);
    assert.equal(kinds.length, 1, s.id);
  }
  assert.ok(TUTORIAL_CHAPTERS.length >= 5);
  assert.ok(visibleSteps(false).length < visibleSteps(true).length);
  assert.ok(visibleSteps(false).every(s => !s.onlyOnline));
});

test('hướng dẫn: bắt đầu ở bước đầu, làm đúng việc thì sang bước sau', () => {
  const p = createTutorialProgress();
  assert.equal(currentTutorialStep(p).step.id, 'cam-move');
  assert.deepEqual(tutorialEvent(p, 'khong-lien-quan'), []);
  assert.equal(currentTutorialStep(p).step.id, 'cam-move');
  assert.deepEqual(tutorialEvent(p, 'camera:move'), ['cam-move']);
  const cur = currentTutorialStep(p);
  assert.equal(cur.step.id, 'cam-rotate');
  assert.equal(cur.index, 1);
  assert.equal(cur.chapterTotal, 4);
});

test('hướng dẫn: làm trước bước sau thì bước đó được tính, không hỏi lại', () => {
  const p = createTutorialProgress();
  tutorialEvent(p, 'fpv:on');
  assert.ok(p.done['cam-fpv']);
  tutorialEvent(p, 'camera:move');
  assert.equal(currentTutorialStep(p).step.id, 'cam-rotate');
  tutorialEvent(p, 'camera:rotate');
  tutorialEvent(p, 'camera:lock-own');
  assert.equal(currentTutorialStep(p).step.id, 'needs-stock'); // bỏ qua cam-fpv đã xong
});

test('hướng dẫn: bước "Đã hiểu" xong bằng ack, bước cần làm thì ack không qua được', () => {
  const p = createTutorialProgress();
  assert.deepEqual(tutorialAck(p), []); // cam-move cần làm thật
  assert.equal(currentTutorialStep(p).step.id, 'cam-move');
  for (const e of ['camera:move', 'camera:rotate', 'camera:lock-own', 'fpv:on']) tutorialEvent(p, e);
  assert.deepEqual(tutorialAck(p), ['needs-stock']);
  assert.equal(currentTutorialStep(p).step.id, 'needs-home');
});

test('hướng dẫn: bỏ qua thì sang bước chưa xong kế tiếp, không đánh dấu xong', () => {
  const p = createTutorialProgress();
  tutorialSkip(p);
  assert.equal(currentTutorialStep(p).step.id, 'cam-rotate');
  assert.ok(!p.done['cam-move']);
});

test('hướng dẫn: quay lại bước trước và xem lại một phần', () => {
  const p = createTutorialProgress();
  for (const e of ['camera:move', 'camera:rotate', 'camera:lock-own', 'fpv:on']) tutorialEvent(p, e);
  tutorialAck(p); // needs-stock
  tutorialBack(p);
  let cur = currentTutorialStep(p);
  assert.equal(cur.step.id, 'needs-stock');
  assert.ok(cur.reviewing && cur.isDone);
  tutorialBack(p);
  cur = currentTutorialStep(p);
  assert.equal(cur.step.id, 'cam-fpv');
  assert.equal(cur.chapter.id, 'camera');
  // Xem lại: "Tiếp" đi qua cả bước cần làm đã xong; hết phần thì về bước chưa xong.
  tutorialAck(p);
  assert.equal(currentTutorialStep(p).step.id, 'needs-home');
  assert.equal(p.review, null);

  assert.ok(tutorialOpenChapter(p, 'teach'));
  cur = currentTutorialStep(p);
  assert.equal(cur.step.id, 'teach-open');
  assert.equal(cur.chapterIndex, 0);
  tutorialAck(p); // đang xem lại thì được đi tiếp kể cả chưa làm
  assert.equal(currentTutorialStep(p).step.id, 'teach-read');
  assert.ok(!p.done['teach-open']); // nhưng không tính là đã làm
});

test('hướng dẫn: tự nhận biết mang đồ về lần đầu và lên Thạo việc', () => {
  const p = createTutorialProgress();
  const npc = { dead: false, carry: null, gatherCounts: { wood: 3 }, mastery: 0 };
  assert.deepEqual(tutorialCheckState(p, npc), []);
  assert.deepEqual(p.baseline, { gathers: 3 });
  npc.gatherCounts.wood = 4; npc.carry = 'wood';
  assert.deepEqual(tutorialCheckState(p, npc), []); // còn đang cầm, chưa về kho
  npc.carry = null;
  assert.deepEqual(tutorialCheckState(p, npc), ['needs-first-haul']);
  npc.mastery = 30;
  assert.deepEqual(tutorialCheckState(p, npc), ['trade-goal']);
  assert.deepEqual(tutorialCheckState(p, npc), []); // không báo lại
});

test('hướng dẫn: xong hết thì kết thúc, menu đếm đúng từng phần', () => {
  const p = createTutorialProgress();
  let guard = 0;
  while (currentTutorialStep(p, false) && guard++ < 100) {
    const { step } = currentTutorialStep(p, false);
    if (step.done.event) tutorialEvent(p, step.done.event, false);
    else tutorialAck(p, false);
  }
  assert.equal(currentTutorialStep(p, false), null);
  assert.ok(p.finished);
  const chapters = tutorialChapters(p, false);
  assert.ok(chapters.every(c => c.complete));
  assert.ok(!chapters.some(c => c.id === 'x'));
});

test('hướng dẫn: ẩn / hiện, làm lại, và đọc tiến độ đã lưu hỏng', () => {
  const p = createTutorialProgress();
  tutorialHide(p);
  assert.equal(currentTutorialStep(p), null);
  tutorialShow(p);
  assert.ok(currentTutorialStep(p));
  tutorialEvent(p, 'camera:move');
  const saved = JSON.parse(JSON.stringify(p));
  const loaded = normalizeTutorialProgress(saved);
  assert.ok(loaded.done['cam-move']);
  const bad = normalizeTutorialProgress({ done: { 'khong-co': true, 'cam-move': true }, cursor: 'xx', review: 'yy', baseline: { gathers: 'a' } });
  assert.deepEqual(Object.keys(bad.done), ['cam-move']);
  assert.equal(bad.cursor, null);
  assert.equal(bad.review, null);
  assert.equal(bad.baseline, null);
  assert.deepEqual(normalizeTutorialProgress('rác'), createTutorialProgress());
  tutorialReset(p);
  assert.deepEqual(p, createTutorialProgress());
});
