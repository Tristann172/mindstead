// Hướng dẫn người mới (Làng thường): nội dung từng phần, cách nhận biết bước đã xong và tiến độ.
// Chỉ là dữ liệu + hàm thuần, không đụng DOM: client (game.mjs) lo vẽ mũi tên / bảng hướng dẫn,
// lưu tiến độ vào localStorage và gọi các hàm dưới đây.
//
// Mỗi bước có:
//   id      : mã duy nhất (dùng để lưu tiến độ, đừng đổi khi đã phát hành)
//   title   : tiêu đề ngắn
//   text    : lời hướng dẫn (lối chơi, vì sao nên làm)
//   target  : bộ chọn CSS của chỗ mũi tên chỉ vào (null = không chỉ, hiện bảng giữa màn hình)
//   done    : cách bước được tính là xong
//             { event: 'tên' }  client gọi tutorialEvent(progress, 'tên') khi người chơi làm việc đó
//             { ack: true }     người chơi bấm "Đã hiểu" (client gọi tutorialAck)
//             { check: 'tên' }  tự kiểm tra từ state mỗi lần cập nhật (tutorialCheckState)
//   onlyOnline : chỉ hiện khi có nhân vật riêng (làng tập sự luôn có)
//   demo    : biến cố mẫu làng tập sự tự bật khi bước này đang hiện (xem shared/tutorial-world.mjs)

export const TUTORIAL_VERSION = 1;

export const TUTORIAL_CHAPTERS = [
  {
    id: 'camera',
    icon: '🎥',
    title: 'Nhìn quanh làng',
    intro: 'Mindstead là một ngôi làng nơi mỗi dân làng tự suy nghĩ và tự học. Trước hết hãy làm quen cách nhìn quanh.',
    steps: [
      {
        id: 'cam-move', title: 'Di chuyển camera', target: '#hint',
        text: 'Nhấn W A S D (hoặc các phím mũi tên ở góc dưới trên điện thoại) để lướt camera quanh làng.',
        done: { event: 'camera:move' },
      },
      {
        id: 'cam-rotate', title: 'Xoay và phóng to', target: '#scene',
        text: 'Kéo chuột để xoay, lăn chuột để phóng to / thu nhỏ. Trỏ chuột vào một người để xem tên và họ đang làm gì.',
        done: { event: 'camera:rotate' },
      },
      {
        id: 'cam-lock', title: 'Theo dõi nhân vật của bạn', target: '#people .chip.mine',
        text: 'Ở thanh dưới cùng, tên có viền sáng là nhân vật của bạn. Bấm vào để camera bám theo họ. Bấm lần nữa (hoặc Esc) để thả ra.',
        done: { event: 'camera:lock-own' }, onlyOnline: true,
      },
      {
        id: 'cam-fpv', title: 'Góc nhìn thứ nhất', target: '#fpv-toggle',
        text: 'Bấm nút này hoặc phím V để nhìn qua mắt nhân vật: lúc đi bạn nhìn về phía trước, lúc làm việc bạn nhìn vào chỗ họ đang làm. Bấm lại để về góc nhìn trên cao.',
        done: { event: 'fpv:on' },
      },
    ],
  },
  {
    id: 'needs',
    icon: '🎒',
    title: 'Nhân vật của bạn sống thế nào',
    intro: 'Bạn không điều khiển từng bước đi. Nhân vật tự quyết định làm gì; việc của bạn là quan sát và dạy họ.',
    steps: [
      {
        id: 'needs-stock', title: 'Kho đồ riêng', target: '#stock',
        text: 'Đây là kho của nhân vật bạn: nước, thức ăn, gỗ, xu… Họ tự đi lấy đồ ngoài bãi, mang về kho rồi dùng để ăn uống, sưởi ấm và xây nhà.',
        done: { ack: true },
      },
      {
        id: 'needs-home', title: 'Nhà, vườn, bếp', target: '#shelter',
        text: 'Nhà giúp ngủ ấm và chứa được nhiều đồ hơn, vườn cho thức ăn, bếp đá giữ ấm ban đêm. Nhân vật tự xây khi đủ gỗ và xu.',
        done: { ack: true },
      },
      {
        id: 'needs-bars', title: 'Đói, khát, mệt, lạnh', target: null,
        text: 'Mỗi người có 4 thanh: no, nước, sức, ấm (xem trong bảng RL & Cài đặt). Thanh nào cạn quá lâu thì mất 1 mạng; hết mạng là nhân vật chết và phải bắt đầu lại. Ban đêm lạnh hơn, hãy để ý thanh ấm.',
        done: { ack: true },
      },
      {
        id: 'needs-first-haul', title: 'Chờ chuyến đồ đầu tiên', target: '#stock',
        text: 'Hãy xem nhân vật đi lấy đồ và mang về kho lần đầu. Bước này tự xong khi kho của bạn có thêm đồ.',
        done: { check: 'firstHaul' }, onlyOnline: true,
      },
    ],
  },
  {
    id: 'teach',
    icon: '🧠',
    title: 'Dạy nhân vật (cách chơi chính)',
    intro: 'Mỗi dân làng có một bộ não nhỏ tự học từ kinh nghiệm. Bạn giúp nó học nhanh hơn bằng cách khen việc đúng và nhắc việc sai.',
    steps: [
      {
        id: 'teach-open', title: 'Mở bảng Tâm trí', target: '#drawer-toggle',
        text: 'Bấm nút này để mở bảng xem nhân vật đang nghĩ gì và tự đánh giá từng việc ra sao.',
        done: { event: 'panel:drawer' },
      },
      {
        id: 'teach-read', title: 'Đọc suy nghĩ', target: '#insp-q',
        text: 'Danh sách này là các việc nhân vật có thể làm, việc ở trên cùng là việc họ thấy đáng làm nhất lúc này. Khi tình hình đổi (đói, trời tối, có bão), thứ tự sẽ đổi theo.',
        done: { ack: true },
      },
      {
        id: 'teach-feedback', title: 'Khen hoặc nhắc', target: '#feedback-good',
        text: 'Chọn một việc trong ô "Đánh giá việc", rồi bấm 👍 Khen nếu đó là việc nên làm lúc này, hoặc ⚠️ Nhắc nếu không nên. Ví dụ: đang khát mà đi chặt gỗ thì nhắc, đi lấy nước thì khen.',
        done: { event: 'feedback:sent' }, onlyOnline: true,
      },
      {
        id: 'teach-tip', title: 'Mẹo dạy giỏi', target: null,
        text: 'Khen / nhắc đúng lúc quan trọng hơn khen nhiều. Mỗi lần chỉ chỉnh một chút, nên hãy kiên nhẫn: sau vài ngày trong game bạn sẽ thấy nhân vật tự biết lo trước cho đêm lạnh và bão.',
        done: { ack: true },
      },
    ],
  },
  {
    id: 'trade',
    icon: '🪙',
    title: 'Nghề, xu và chợ',
    intro: 'Mỗi nhân vật có một nghề. Làm đúng nghề thì lên bậc, làm nhanh hơn và kiếm được nhiều xu hơn.',
    steps: [
      {
        id: 'trade-rank', title: 'Bảng xếp hạng và chợ', target: '#rank-toggle',
        text: 'Mở bảng này để xem ai giàu nhất làng, bậc nghề của từng người và giá ở chợ. Top 3 mỗi sáng được thưởng xu.',
        done: { event: 'panel:rank' },
      },
      {
        id: 'trade-mastery', title: 'Lên bậc nghề', target: '#trade-best',
        text: 'Mang về đúng món của nghề mình thì được điểm: 🔰 Tập sự → 🥉 Thạo việc → 🥈 Lành nghề → 🥇 Thợ cả (mở đặc quyền riêng) → 👑 Bậc thầy.',
        done: { ack: true },
      },
      {
        id: 'trade-board', title: 'Bảng ủy thác', target: '#board-toggle',
        text: 'Dân làng dán đơn nhờ mua đồ ở đây và trả cao hơn giá chợ. Nhân vật của bạn có thể tự nhận đơn để kiếm thêm xu.',
        done: { event: 'panel:board' },
      },
      {
        id: 'trade-goal', title: 'Mục tiêu đầu tiên: lên Thạo việc', target: '#people .chip.mine',
        text: 'Hãy dạy nhân vật chăm làm đúng nghề cho tới khi lên 🥉 Thạo việc. Bước này tự xong khi đạt.',
        done: { check: 'rank1' }, onlyOnline: true,
      },
    ],
  },
  {
    id: 'danger',
    icon: '⛈',
    title: 'Biến cố và nguy hiểm',
    intro: 'Làng không phải lúc nào cũng yên bình. Biết trước nguy hiểm giúp bạn dạy nhân vật chuẩn bị.',
    steps: [
      {
        id: 'danger-weather', title: 'Thời tiết hôm nay', target: '#incident-pill',
        text: 'Ô này cho biết biến cố đang xảy ra (bão, sương mù, hạn hán, đá lở). Bấm vào để camera bay tới vùng bị ảnh hưởng.',
        done: { ack: true }, demo: 'fog',
      },
      {
        id: 'danger-forecast', title: 'Dấu hiệu sắp có thiên tai', target: '#forecast-pill',
        text: 'Khi ô vàng này hiện lên là sắp có thiên tai lớn (mùa đông khắc nghiệt, dịch bệnh, mất mùa, cháy rừng, lũ). Lúc đó nên khen nhân vật tích nước, thức ăn và củi.',
        done: { ack: true }, demo: 'forecast',
      },
      {
        id: 'danger-wolf', title: 'Sói ban đêm', target: '#wolf-pill',
        text: 'Ban đêm sói đi săn quanh rừng. Nhân vật ở gần lửa và nhà thì an toàn hơn; đi xa một mình lúc tối rất dễ gặp nạn.',
        done: { ack: true }, demo: 'fog',
      },
      {
        id: 'danger-clinic', title: 'Trạm xá', target: '#clinic-toggle',
        text: 'Khi có dịch, người bệnh yếu đi và chậm lại. Mở Trạm xá để xem ai đang ốm và ai có thể chữa.',
        done: { event: 'panel:clinic' },
      },
      {
        id: 'danger-death', title: 'Nếu nhân vật mất', target: '#revive-pill',
        text: 'Nhân vật hết mạng thì chết. Bạn chọn nghề mới và sống lại, có thể giữ lại một phần bộ não đã dạy. Đừng nản: lần sau họ sẽ khôn hơn.',
        done: { ack: true },
      },
    ],
  },
  {
    id: 'map',
    icon: '🗺',
    title: 'Bản đồ và nơi khác',
    intro: 'Thung lũng rộng, có nhiều vùng với tài nguyên khác nhau.',
    steps: [
      {
        id: 'map-mini', title: 'Bản đồ nhỏ', target: '#minimap',
        text: 'Bản đồ nhỏ cho thấy mọi người đang ở đâu. Bấm vào nó để mở bản đồ lớn, rồi bấm một chỗ để đưa camera tới đó.',
        done: { event: 'map:big' },
      },
      {
        id: 'map-biomes', title: 'Các vùng', target: '.map-tools',
        text: 'Bấm Trại, Rừng, Bãi đá, Đầm lầy, Tàn tích để bay nhanh tới từng vùng. Rừng có gỗ, đầm có cá và lau, tàn tích có cổ vật quý nhưng xa và nguy hiểm.',
        done: { event: 'camera:biome' },
      },
      {
        id: 'map-modes', title: 'Vào làng thật', target: null,
        text: 'Xong rồi! Đây là làng tập sự riêng của bạn. Về menu chính để vào Làng thường cùng mọi người, hoặc thử ⚔️ Đấu Làng 1v1. Muốn xem lại thì mở mục ❓ Hướng dẫn ở menu chính.',
        done: { ack: true },
      },
    ],
  },
];

/** Danh sách phẳng mọi bước, kèm chương. */
export const TUTORIAL_STEPS = TUTORIAL_CHAPTERS.flatMap(ch => ch.steps.map(s => ({ ...s, chapter: ch.id })));
const STEP_BY_ID = new Map(TUTORIAL_STEPS.map(s => [s.id, s]));

/** Kiểm tra tự động từ state. npc = nhân vật của người chơi, start = ảnh chụp lúc bắt đầu hướng dẫn. */
export const TUTORIAL_CHECKS = {
  // Đã lấy thêm đồ từ lúc bắt đầu hướng dẫn và đã mang về (tay không còn cầm đồ).
  firstHaul: (npc, progress) => {
    if (!npc || npc.dead || !progress.baseline) return false;
    return gatherTotal(npc) > progress.baseline.gathers && !npc.carry;
  },
  rank1: npc => Boolean(npc && !npc.dead && (npc.mastery || 0) >= 30),
};

const gatherTotal = npc => Object.values(npc?.gatherCounts || {}).reduce((a, v) => a + (Number(v) || 0), 0);

/** Các bước áp dụng cho chế độ này. online = có nhân vật riêng trên máy chủ. */
export function visibleSteps(online = true) {
  return TUTORIAL_STEPS.filter(s => online || !s.onlyOnline);
}

/** Tiến độ mới. Client lưu nguyên object này vào localStorage (JSON). */
export function createTutorialProgress() {
  return {
    version: TUTORIAL_VERSION,
    done: {},          // stepId -> true
    cursor: null,      // stepId đang hiện (null = tự chọn bước chưa xong đầu tiên)
    review: null,      // chapterId khi người chơi mở lại một phần để xem lại
    hidden: false,     // người chơi đã thu gọn / bỏ qua hướng dẫn
    finished: false,   // đã xong hết các bước
    baseline: null,    // { gathers } lúc bắt đầu, cho kiểm tra 'firstHaul'
  };
}

/** Đọc tiến độ đã lưu (có thể hỏng / cũ), trả về object hợp lệ. */
export function normalizeTutorialProgress(raw) {
  const p = createTutorialProgress();
  if (!raw || typeof raw !== 'object') return p;
  if (raw.done && typeof raw.done === 'object') {
    for (const id of Object.keys(raw.done)) if (STEP_BY_ID.has(id) && raw.done[id]) p.done[id] = true;
  }
  if (typeof raw.cursor === 'string' && STEP_BY_ID.has(raw.cursor)) p.cursor = raw.cursor;
  if (typeof raw.review === 'string' && TUTORIAL_CHAPTERS.some(c => c.id === raw.review)) p.review = raw.review;
  p.hidden = raw.hidden === true;
  p.finished = raw.finished === true;
  if (raw.baseline && Number.isFinite(raw.baseline.gathers)) p.baseline = { gathers: raw.baseline.gathers };
  return p;
}

function firstUndone(progress, online) {
  return visibleSteps(online).find(s => !progress.done[s.id]) || null;
}

/**
 * Bước đang hiện cho người chơi, hoặc null khi đã xong / đang ẩn.
 * Trả về { step, chapter, index, total, chapterIndex, chapterTotal, reviewing }.
 */
export function currentTutorialStep(progress, online = true) {
  if (progress.hidden) return null;
  const steps = visibleSteps(online);
  let step = progress.cursor ? steps.find(s => s.id === progress.cursor) : null;
  if (!step && !progress.review) step = firstUndone(progress, online);
  if (!step) return null;
  const chapter = TUTORIAL_CHAPTERS.find(c => c.id === step.chapter);
  const inChapter = steps.filter(s => s.chapter === chapter.id);
  return {
    step,
    chapter,
    index: steps.indexOf(step),
    total: steps.length,
    chapterIndex: inChapter.indexOf(step),
    chapterTotal: inChapter.length,
    reviewing: Boolean(progress.review),
    isDone: Boolean(progress.done[step.id]),
  };
}

/** Đi tiếp sau khi bước đang hiện xong (hoặc bấm "Tiếp" khi xem lại). */
function advance(progress, online) {
  const steps = visibleSteps(online);
  const cur = steps.find(s => s.id === progress.cursor);
  if (progress.review) {
    const inChapter = steps.filter(s => s.chapter === progress.review);
    const i = cur ? inChapter.indexOf(cur) : -1;
    const next = inChapter[i + 1];
    if (next) { progress.cursor = next.id; return; }
    progress.review = null; // xem lại xong phần này: trở về bước chưa xong
  }
  progress.cursor = null;
  const next = firstUndone(progress, online);
  if (!next) progress.finished = true;
}

function markDone(progress, ids, online) {
  const fresh = ids.filter(id => !progress.done[id]);
  for (const id of fresh) progress.done[id] = true;
  const shown = currentTutorialStep(progress, online);
  // Bước đang hiện vừa xong thì chuyển sang bước sau.
  if (shown && ids.includes(shown.step.id)) {
    progress.cursor = shown.step.id;
    advance(progress, online);
  } else if (!progress.review) {
    progress.cursor = null;
    if (!firstUndone(progress, online)) progress.finished = true;
  }
  return fresh;
}

/**
 * Báo một việc người chơi vừa làm (vd 'camera:move', 'panel:drawer', 'feedback:sent').
 * Mọi bước dùng sự kiện đó đều được tính là xong, kể cả bước chưa tới (người chơi làm trước).
 * Trả về mảng id bước vừa xong lần đầu (để client hiện "✓ Xong").
 */
export function tutorialEvent(progress, name, online = true) {
  const ids = visibleSteps(online).filter(s => s.done.event === name).map(s => s.id);
  return ids.length ? markDone(progress, ids, online) : [];
}

/** Người chơi bấm "Đã hiểu" / "Tiếp" ở bước đang hiện. */
export function tutorialAck(progress, online = true) {
  const shown = currentTutorialStep(progress, online);
  if (!shown) return [];
  const { step } = shown;
  if (step.done.ack) return markDone(progress, [step.id], online);
  // Bước cần làm thật (event / check): "Tiếp" chỉ đi qua khi đang xem lại hoặc đã từng xong,
  // và không tính là đã làm.
  if (!progress.review && !progress.done[step.id]) return [];
  progress.cursor = step.id;
  advance(progress, online);
  return [];
}

/** Bỏ qua bước đang hiện mà không đánh dấu xong (người chơi không làm được lúc này). */
export function tutorialSkip(progress, online = true) {
  const shown = currentTutorialStep(progress, online);
  if (!shown) return;
  progress.cursor = shown.step.id;
  if (progress.review) { advance(progress, online); return; }
  const steps = visibleSteps(online);
  const after = steps.slice(shown.index + 1).find(s => !progress.done[s.id])
    || steps.slice(0, shown.index).find(s => !progress.done[s.id]);
  progress.cursor = after && after.id !== shown.step.id ? after.id : null;
}

/** Quay lại bước trước (trong cả danh sách), để đọc lại. */
export function tutorialBack(progress, online = true) {
  const shown = currentTutorialStep(progress, online);
  if (!shown || shown.index === 0) return;
  const steps = visibleSteps(online);
  const prev = steps[shown.index - 1];
  progress.review = prev.chapter; // xem lại từ phần chứa bước trước, xong phần đó thì về bước chưa xong
  progress.cursor = prev.id;
}

/** Mở lại một phần từ đầu để xem lại (menu ❓ Hướng dẫn). */
export function tutorialOpenChapter(progress, chapterId, online = true) {
  const first = visibleSteps(online).find(s => s.chapter === chapterId);
  if (!first) return false;
  progress.review = chapterId;
  progress.cursor = first.id;
  progress.hidden = false;
  return true;
}

/** Thu gọn hướng dẫn (nút ×). Mở lại bằng tutorialShow. */
export function tutorialHide(progress) { progress.hidden = true; }
export function tutorialShow(progress) { progress.hidden = false; }

/** Làm lại toàn bộ hướng dẫn từ đầu. */
export function tutorialReset(progress) {
  Object.assign(progress, createTutorialProgress());
}

/**
 * Kiểm tra các bước tự động từ state. Gọi mỗi lần nhận state mới (vài lần mỗi giây là đủ).
 * npc = nhân vật của người chơi (hoặc null). Trả về id bước vừa xong.
 */
export function tutorialCheckState(progress, npc, online = true) {
  if (npc && !npc.dead && !progress.baseline) progress.baseline = { gathers: gatherTotal(npc) };
  const ids = visibleSteps(online)
    .filter(s => s.done.check && !progress.done[s.id] && TUTORIAL_CHECKS[s.done.check]?.(npc, progress))
    .map(s => s.id);
  return ids.length ? markDone(progress, ids, online) : [];
}

/** Tóm tắt từng phần cho menu ❓ Hướng dẫn: [{ id, icon, title, done, total, complete }]. */
export function tutorialChapters(progress, online = true) {
  const steps = visibleSteps(online);
  return TUTORIAL_CHAPTERS.map(ch => {
    const own = steps.filter(s => s.chapter === ch.id);
    const done = own.filter(s => progress.done[s.id]).length;
    return { id: ch.id, icon: ch.icon, title: ch.title, intro: ch.intro, done, total: own.length, complete: done === own.length };
  }).filter(c => c.total > 0);
}
