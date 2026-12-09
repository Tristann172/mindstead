import {
  TUTORIAL_CHAPTERS,
  normalizeTutorialProgress,
  currentTutorialStep,
  tutorialEvent,
  tutorialCheckState,
  tutorialAck,
  tutorialSkip,
  tutorialBack,
  tutorialOpenChapter,
  tutorialHide,
  tutorialShow,
  tutorialReset,
  tutorialChapters,
} from '../shared/tutorial.mjs';

const STORAGE_KEY = 'mindstead.tutorial';
const UI_STATE_KEY = 'mindstead.tutorial.ui';

const ARROW_GRAD = '<defs><linearGradient id="tutArrGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff4c4"/><stop offset="100%" stop-color="#eda940"/></linearGradient></defs>';
const ARROW_SVGS = {
  up: `<svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">${ARROW_GRAD}<path d="M18 3 L31 18 H23 V33 H13 V18 H5 Z" fill="url(#tutArrGrad)" stroke="#1b261f" stroke-width="2.4" stroke-linejoin="round"/></svg>`,
  down: `<svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">${ARROW_GRAD}<path d="M18 33 L31 18 H23 V3 H13 V18 H5 Z" fill="url(#tutArrGrad)" stroke="#1b261f" stroke-width="2.4" stroke-linejoin="round"/></svg>`,
  left: `<svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">${ARROW_GRAD}<path d="M3 18 L18 5 V13 H33 V23 H18 V31 Z" fill="url(#tutArrGrad)" stroke="#1b261f" stroke-width="2.4" stroke-linejoin="round"/></svg>`,
  right: `<svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">${ARROW_GRAD}<path d="M33 18 L18 5 V13 H3 V23 H18 V31 Z" fill="url(#tutArrGrad)" stroke="#1b261f" stroke-width="2.4" stroke-linejoin="round"/></svg>`,
};

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function isBlockingModalOpen() {
  for (const id of ['auth', 'entry-modal', 'main-menu', 'map-picker', 'loading', 'death']) {
    const el = document.getElementById(id);
    if (el && !el.hidden) return true;
  }
  return false;
}

function isBigMapOpen() {
  const el = document.getElementById('bigmap');
  return Boolean(el && !el.hidden);
}

function isElementVisible(el) {
  if (!el || !el.isConnected) return false;
  if (el.closest('[hidden]')) return false;
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  // If bigmap modal is covering the screen, only targets inside bigmap are considered visible.
  if (isBigMapOpen() && !el.closest('#bigmap')) return false;
  return true;
}

const TARGET_FALLBACKS = {
  '#rank-toggle': '#village-toggle',
  '#board-toggle': '#village-toggle',
  '#clinic-toggle': '#village-toggle',
  '#trade-best': '#village-toggle',
  '#insp-q': '#drawer-toggle',
  '#feedback-good': '#drawer-toggle',
  '#minimap': '#tab-map',
  '.map-tools': '#tab-map',
};

function findVisibleTarget(selector) {
  if (!selector) return null;
  let list;
  try {
    list = document.querySelectorAll(selector);
  } catch {
    return null;
  }
  for (const el of list) {
    if (isElementVisible(el)) return el;
  }
  const fb = TARGET_FALLBACKS[selector];
  if (fb) {
    const fbEl = document.querySelector(fb);
    if (isElementVisible(fbEl)) return fbEl;
  }
  return null;
}

function getClippedRect(el) {
  const r = el.getBoundingClientRect();
  let left = r.left;
  let top = r.top;
  let right = r.right;
  let bottom = r.bottom;
  // Clip to scrollable side panels so the highlight ring never floats outside a panel.
  const scroller = el.closest('.drawer, .vp-body, .rank-panel, .map-panel');
  if (scroller && scroller !== el) {
    const sr = scroller.getBoundingClientRect();
    left = Math.max(left, sr.left + 2);
    top = Math.max(top, sr.top + 2);
    right = Math.min(right, sr.right - 2);
    bottom = Math.min(bottom, sr.bottom - 2);
  }
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  return { left, top, right, bottom, width, height };
}

export function createTutorialUi({ isOnline, onCompleteSound, onStepChange, onGoToMenu } = {}) {
  const toggleBtn = document.getElementById('tutorial-toggle');
  const menuEl = document.getElementById('tut-menu');
  const menuProgressEl = document.getElementById('tut-menu-progress');
  const menuBarFillEl = document.getElementById('tut-menu-bar-fill');
  const menuResumeBtn = document.getElementById('tut-menu-resume');
  const menuListEl = document.getElementById('tut-menu-list');
  const menuHomeBtn = document.getElementById('tut-menu-home');
  const menuResetBtn = document.getElementById('tut-menu-reset');
  const menuCloseBtn = document.getElementById('tut-menu-close');

  const ringEl = document.getElementById('tut-ring');
  const arrowEl = document.getElementById('tut-arrow');
  const cardEl = document.getElementById('tut-card');
  const chapterEl = document.getElementById('tut-chapter');
  const stepBadgeEl = document.getElementById('tut-step-badge');
  const closeBtn = document.getElementById('tut-close');
  const progressFillEl = document.getElementById('tut-progress-fill');
  const flashEl = document.getElementById('tut-flash');
  const introEl = document.getElementById('tut-intro');
  const titleEl = document.getElementById('tut-title');
  const textEl = document.getElementById('tut-text');
  const actionHintEl = document.getElementById('tut-action-hint');
  const backBtn = document.getElementById('tut-back');
  const skipBtn = document.getElementById('tut-skip');
  const ackBtn = document.getElementById('tut-ack');

  const rawSaved = readJson(STORAGE_KEY);
  const progress = normalizeTutorialProgress(rawSaved);
  const savedUi = rawSaved ? (readJson(UI_STATE_KEY) || {}) : {};

  let welcomePending = !rawSaved && !progress.hidden && !progress.finished && Object.keys(progress.done).length === 0;
  let congratsOpen = false;
  let congratsShown = Boolean(savedUi.congratsShown || progress.finished);
  let menuOpen = false;
  let lastStepId = null;
  let lastScrolledTarget = null;
  let flashTimer = 0;
  let flashMessage = '';
  let lastOnline = Boolean(isOnline?.());
  let wasBlocked = false;
  let reportedStepId;

  function notifyStepChange(stepId) {
    const next = stepId || null;
    if (reportedStepId === next) return;
    reportedStepId = next;
    onStepChange?.(next);
  }

  const onlineNow = () => {
    lastOnline = Boolean(isOnline?.());
    return lastOnline;
  };

  function saveProgress() {
    writeJson(STORAGE_KEY, progress);
    writeJson(UI_STATE_KEY, { congratsShown });
  }

  function stepTitleById(id) {
    for (const ch of TUTORIAL_CHAPTERS) {
      const found = ch.steps.find(s => s.id === id);
      if (found) return found.title;
    }
    return '';
  }

  function showFlash(text) {
    flashMessage = text;
    flashEl.textContent = text;
    flashEl.hidden = false;
    flashEl.classList.remove('pop');
    void flashEl.offsetWidth;
    flashEl.classList.add('pop');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flashMessage = '';
      flashEl.hidden = true;
    }, 2600);
  }

  function handleFinishedTransition(wasFinished) {
    if (!wasFinished && progress.finished && !congratsShown) {
      congratsShown = true;
      congratsOpen = true;
      saveProgress();
      onCompleteSound?.('finish');
    }
  }

  function positionMenu() {
    if (!menuOpen) return;
    const btnRect = toggleBtn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mw = menuEl.offsetWidth || Math.min(310, vw - 24);
    const mh = menuEl.offsetHeight || 320;
    const left = clamp(btnRect.right - mw, 12, vw - mw - 12);
    const preferBelow = btnRect.bottom + 8 + mh <= vh - 12 || btnRect.top < vh / 2;
    const top = preferBelow
      ? clamp(btnRect.bottom + 8, 12, vh - mh - 12)
      : clamp(btnRect.top - mh - 8, 12, vh - mh - 12);
    menuEl.style.left = `${Math.round(left)}px`;
    menuEl.style.top = `${Math.round(top)}px`;
  }

  function setMenuOpen(open) {
    menuOpen = Boolean(open);
    menuEl.hidden = !menuOpen;
    toggleBtn.setAttribute('aria-expanded', String(menuOpen));
    toggleBtn.setAttribute('aria-pressed', String(menuOpen));
    if (menuOpen) {
      renderMenu();
      positionMenu();
    }
  }

  function renderMenu() {
    const online = onlineNow();
    const chapters = tutorialChapters(progress, online);
    const totalDone = chapters.reduce((a, c) => a + c.done, 0);
    const totalSteps = chapters.reduce((a, c) => a + c.total, 0);
    const pct = totalSteps ? Math.round((totalDone / totalSteps) * 100) : 0;
    menuProgressEl.textContent = `${totalDone}/${totalSteps} bước (${pct}%)`;
    menuBarFillEl.style.width = `${pct}%`;

    const shown = currentTutorialStep(progress, online);
    const activeChapterId = shown?.chapter?.id || null;
    menuResumeBtn.hidden = !progress.hidden || progress.finished;

    menuListEl.replaceChildren(
      ...chapters.map(ch => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `tut-ch-btn${ch.complete ? ' done' : ''}${ch.id === activeChapterId && !progress.hidden ? ' active' : ''}`;
        const left = document.createElement('span');
        left.className = 'tut-ch-name';
        left.textContent = `${ch.icon} ${ch.title}`;
        const badge = document.createElement('span');
        badge.className = `tut-ch-stat${ch.complete ? ' complete' : ''}`;
        badge.textContent = ch.complete ? '✓ Xong' : `${ch.done}/${ch.total}`;
        btn.append(left, badge);
        btn.addEventListener('click', () => {
          welcomePending = false;
          congratsOpen = false;
          tutorialOpenChapter(progress, ch.id, onlineNow());
          saveProgress();
          setMenuOpen(false);
          render();
        });
        return btn;
      })
    );
  }

  function updateToggleButton() {
    const online = onlineNow();
    const chapters = tutorialChapters(progress, online);
    const totalDone = chapters.reduce((a, c) => a + c.done, 0);
    const totalSteps = chapters.reduce((a, c) => a + c.total, 0);
    const hasPending = !progress.finished && totalDone < totalSteps;
    toggleBtn.classList.toggle('has-pending', hasPending && progress.hidden);
    const countEl = document.getElementById('tut-toggle-count');
    if (countEl) {
      countEl.textContent = progress.finished ? '' : `${totalDone}/${totalSteps}`;
      countEl.hidden = progress.finished;
    } else {
      toggleBtn.textContent = progress.finished
        ? '❓ Hướng dẫn'
        : `❓ Hướng dẫn (${totalDone}/${totalSteps})`;
    }
  }

  function setCenterLayout(tuckTop = false) {
    ringEl.hidden = true;
    arrowEl.hidden = true;
    if (tuckTop) {
      cardEl.classList.remove('centered');
      const vw = window.innerWidth;
      const cardW = cardEl.offsetWidth || Math.min(350, vw - 24);
      cardEl.style.left = `${Math.round(clamp((vw - cardW) / 2, 12, vw - cardW - 12))}px`;
      cardEl.style.top = '14px';
    } else {
      cardEl.classList.add('centered');
      cardEl.style.left = '';
      cardEl.style.top = '';
    }
  }

  function positionCardAndArrow(targetEl) {
    if (!targetEl || !isElementVisible(targetEl)) {
      setCenterLayout(isBigMapOpen());
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 12;
    const gap = 36; // space for the bouncing arrow between card and target

    cardEl.classList.remove('centered');
    const cardW = cardEl.offsetWidth || Math.min(340, vw - 24);
    const cardH = cardEl.offsetHeight || 200;

    const rect = getClippedRect(targetEl);
    if (rect.width < 2 || rect.height < 2) {
      setCenterLayout();
      return;
    }

    // Full-screen target (e.g. #scene 3D canvas): place card near top-center and point down into the scene.
    if (rect.width > vw * 0.72 && rect.height > vh * 0.72) {
      ringEl.hidden = true;
      const left = clamp((vw - cardW) / 2, pad, vw - cardW - pad);
      const top = clamp(Math.max(88, vh * 0.14), pad, vh - cardH - 54);
      cardEl.style.left = `${Math.round(left)}px`;
      cardEl.style.top = `${Math.round(top)}px`;

      arrowEl.innerHTML = ARROW_SVGS.down;
      arrowEl.dataset.dir = 'down';
      arrowEl.style.left = `${Math.round(left + cardW / 2 - 16)}px`;
      arrowEl.style.top = `${Math.round(top + cardH + 6)}px`;
      arrowEl.hidden = false;
      return;
    }

    // Highlight ring over target element.
    const rPad = 4;
    ringEl.style.left = `${Math.round(rect.left - rPad)}px`;
    ringEl.style.top = `${Math.round(rect.top - rPad)}px`;
    ringEl.style.width = `${Math.round(rect.width + rPad * 2)}px`;
    ringEl.style.height = `${Math.round(rect.height + rPad * 2)}px`;
    ringEl.hidden = false;

    const tcx = rect.left + rect.width / 2;
    const tcy = rect.top + rect.height / 2;

    const spaceBelow = vh - rect.bottom - pad;
    const spaceAbove = rect.top - pad;
    const spaceLeft = rect.left - pad;
    const spaceRight = vw - rect.right - pad;

    // Choose best placement side so the card doesn't cover the target or sibling top-bar buttons.
    const inTopBar = Boolean(targetEl.closest('.hud-tr, .hud-tl')) || rect.top < 88;
    const candidates = [
      { side: 'below', fit: spaceBelow >= cardH + gap, score: spaceBelow + (inTopBar ? 600 : tcy < vh * 0.4 ? 90 : -20) },
      { side: 'above', fit: spaceAbove >= cardH + gap, score: spaceAbove + (tcy > vh * 0.6 ? 90 : -20) },
      { side: 'left', fit: spaceLeft >= cardW + gap, score: spaceLeft + (inTopBar ? -400 : tcx > vw * 0.55 ? 80 : -40) },
      { side: 'right', fit: spaceRight >= cardW + gap, score: spaceRight + (inTopBar ? -400 : tcx < vw * 0.45 ? 80 : -40) },
    ];
    const fitting = candidates.filter(c => c.fit);
    const chosen = (fitting.length ? fitting : candidates).sort((a, b) => b.score - a.score)[0].side;

    let cardLeft = 0;
    let cardTop = 0;
    let arrowDir = 'up';
    let arrowLeft = 0;
    let arrowTop = 0;

    if (chosen === 'below') {
      cardLeft = clamp(tcx - cardW / 2, pad, vw - cardW - pad);
      cardTop = clamp(rect.bottom + gap, pad, vh - cardH - pad);
      arrowDir = 'up';
      arrowLeft = clamp(tcx - 16, cardLeft + 14, cardLeft + cardW - 46);
      arrowTop = Math.max(rect.bottom + 2, cardTop - 34);
    } else if (chosen === 'above') {
      cardLeft = clamp(tcx - cardW / 2, pad, vw - cardW - pad);
      cardTop = clamp(rect.top - gap - cardH, pad, vh - cardH - pad);
      arrowDir = 'down';
      arrowLeft = clamp(tcx - 16, cardLeft + 14, cardLeft + cardW - 46);
      arrowTop = Math.min(rect.top - 34, cardTop + cardH + 2);
    } else if (chosen === 'left') {
      cardLeft = clamp(rect.left - gap - cardW, pad, vw - cardW - pad);
      cardTop = clamp(tcy - cardH / 2, pad, vh - cardH - pad);
      arrowDir = 'right';
      arrowLeft = Math.min(rect.left - 34, cardLeft + cardW + 2);
      arrowTop = clamp(tcy - 16, cardTop + 14, cardTop + cardH - 46);
    } else {
      cardLeft = clamp(rect.right + gap, pad, vw - cardW - pad);
      cardTop = clamp(tcy - cardH / 2, pad, vh - cardH - pad);
      arrowDir = 'left';
      arrowLeft = Math.max(rect.right + 2, cardLeft - 34);
      arrowTop = clamp(tcy - 16, cardTop + 14, cardTop + cardH - 46);
    }

    cardEl.style.left = `${Math.round(cardLeft)}px`;
    cardEl.style.top = `${Math.round(cardTop)}px`;

    arrowEl.innerHTML = ARROW_SVGS[arrowDir];
    arrowEl.dataset.dir = arrowDir;
    arrowEl.style.left = `${Math.round(clamp(arrowLeft, 4, vw - 36))}px`;
    arrowEl.style.top = `${Math.round(clamp(arrowTop, 4, vh - 36))}px`;
    arrowEl.hidden = false;
  }

  function syncForceHint(show) {
    const hint = document.getElementById('hint');
    if (hint) hint.classList.toggle('tut-force-show', Boolean(show));
  }

  function render() {
    updateToggleButton();
    if (menuOpen) renderMenu();

    const blocked = isBlockingModalOpen();
    wasBlocked = blocked;
    if (blocked) {
      syncForceHint(false);
      cardEl.hidden = true;
      ringEl.hidden = true;
      arrowEl.hidden = true;
      notifyStepChange(null);
      return;
    }

    const online = onlineNow();

    // 1) Congratulations modal shown once upon finishing all steps.
    if (congratsOpen) {
      syncForceHint(false);
      notifyStepChange(null);
      cardEl.hidden = false;
      cardEl.classList.add('congrats');
      chapterEl.textContent = '🎉 Hoàn thành hướng dẫn';
      stepBadgeEl.textContent = '6/6 phần';
      progressFillEl.style.width = '100%';
      flashEl.hidden = true;
      introEl.hidden = true;
      titleEl.textContent = 'Bạn đã sẵn sàng vào làng thật!';
      textEl.textContent = 'Bạn đã đi qua cả 6 phần cơ bản trong làng tập sự. Hãy quay về Menu chính để vào Làng thường cùng mọi người hoặc thử ⚔️ Đấu Làng 1v1. Bạn luôn có thể mở lại mục ❓ Hướng dẫn từ Menu bất cứ lúc nào.';
      actionHintEl.hidden = true;
      backBtn.hidden = true;
      skipBtn.hidden = false;
      skipBtn.textContent = 'Ở lại tập tiếp';
      ackBtn.hidden = false;
      ackBtn.textContent = onGoToMenu ? '🏡 Về Menu vào làng thật →' : 'Chơi tiếp →';
      setCenterLayout();
      return;
    }
    cardEl.classList.remove('congrats');

    // 2) Welcome greeting on very first entry (chapter 1 intro -> Start).
    if (welcomePending && !progress.hidden && !progress.finished) {
      syncForceHint(false);
      notifyStepChange(null);
      const ch1 = TUTORIAL_CHAPTERS[0];
      cardEl.hidden = false;
      chapterEl.textContent = `${ch1.icon} Chào mừng tới làng tập sự`;
      stepBadgeEl.textContent = 'Phần 1/6';
      progressFillEl.style.width = '0%';
      flashEl.hidden = true;
      introEl.textContent = ch1.intro;
      introEl.hidden = false;
      titleEl.textContent = 'Hướng dẫn nhanh cho người mới';
      textEl.textContent = 'Đây là làng tập sự riêng của bạn: trời yên, không sói săn. Chỉ mất khoảng 5 phút với 6 phần ngắn, có mũi tên chỉ tận nơi từng nút cần bấm. Bạn có thể thu gọn hoặc mở lại bất kỳ phần nào ở nút ❓ Hướng dẫn góc trên phải.';
      actionHintEl.hidden = true;
      backBtn.hidden = true;
      skipBtn.hidden = false;
      skipBtn.textContent = 'Để sau';
      ackBtn.hidden = false;
      ackBtn.textContent = 'Bắt đầu hướng dẫn →';
      setCenterLayout();
      return;
    }

    // 3) Active tutorial step.
    const cur = currentTutorialStep(progress, online);
    if (!cur) {
      syncForceHint(false);
      notifyStepChange(null);
      cardEl.hidden = true;
      ringEl.hidden = true;
      arrowEl.hidden = true;
      return;
    }

    const { step, chapter, index, total, chapterIndex, chapterTotal, reviewing, isDone } = cur;
    syncForceHint(step.target === '#hint');
    notifyStepChange(step.id);
    const chapterNum = TUTORIAL_CHAPTERS.findIndex(c => c.id === chapter.id) + 1;
    const stepChanged = lastStepId !== step.id;
    lastStepId = step.id;

    cardEl.hidden = false;
    chapterEl.textContent = `${chapter.icon} ${chapter.title}${reviewing ? ' · Xem lại' : ''}`;
    stepBadgeEl.textContent = `Bước ${chapterIndex + 1}/${chapterTotal}`;
    progressFillEl.style.width = `${Math.round(((index + 1) / Math.max(1, total)) * 100)}%`;
    progressFillEl.parentElement.title = `Tiến độ: bước ${index + 1}/${total}`;

    // Show chapter intro at the beginning of each chapter (and for chapter 1 when reviewing).
    const showChapterIntro = chapterIndex === 0 && (chapterNum > 1 || reviewing);
    if (showChapterIntro && chapter.intro) {
      introEl.textContent = chapter.intro;
      introEl.hidden = false;
    } else {
      introEl.hidden = true;
    }

    flashEl.hidden = !flashMessage;
    titleEl.textContent = step.title;
    textEl.textContent = step.text;

    const canAck = Boolean(step.done.ack || reviewing || isDone);
    if (canAck) {
      actionHintEl.hidden = true;
    } else if (step.done.check) {
      actionHintEl.textContent = '⏳ Bước này tự hoàn thành khi nhân vật đạt mục tiêu (có thể bấm Bỏ qua để xem tiếp).';
      actionHintEl.hidden = false;
    } else {
      actionHintEl.textContent = '👉 Thực hiện thao tác theo mũi tên để tự động qua bước tiếp theo.';
      actionHintEl.hidden = false;
    }

    backBtn.hidden = false;
    backBtn.disabled = index === 0;

    if (canAck) {
      ackBtn.hidden = false;
      if (reviewing && chapterIndex === chapterTotal - 1) {
        ackBtn.textContent = 'Xong phần này ✓';
      } else if (!reviewing && index === total - 1 && step.done.ack) {
        ackBtn.textContent = 'Hoàn thành ✓';
      } else {
        ackBtn.textContent = step.done.ack && !reviewing ? 'Đã hiểu →' : 'Tiếp →';
      }
      skipBtn.hidden = true;
    } else {
      ackBtn.hidden = true;
      skipBtn.hidden = false;
      skipBtn.textContent = 'Bỏ qua';
    }

    const targetEl = findVisibleTarget(step.target);
    if (stepChanged && targetEl && targetEl !== lastScrolledTarget) {
      lastScrolledTarget = targetEl;
      if (targetEl.closest('.drawer, .vp-body, .rank-panel, .map-panel')) {
        try {
          targetEl.scrollIntoView({ block: 'center' });
        } catch {
          targetEl.scrollIntoView();
        }
      }
    }

    positionCardAndArrow(targetEl);
  }

  function reposition() {
    if (cardEl.hidden || congratsOpen || welcomePending) return;
    const cur = currentTutorialStep(progress, onlineNow());
    if (!cur) return;
    positionCardAndArrow(findVisibleTarget(cur.step.target));
  }

  function emit(name) {
    const online = onlineNow();
    const wasFinished = progress.finished;
    const fresh = tutorialEvent(progress, name, online);
    if (!fresh.length) return;
    if (welcomePending) welcomePending = false;
    saveProgress();
    const label = stepTitleById(fresh[0]);
    showFlash(label ? `✓ Xong: ${label}!` : '✓ Xong!');
    onCompleteSound?.('step');
    handleFinishedTransition(wasFinished);
    render();
  }

  function checkState(npc) {
    const blocked = isBlockingModalOpen();
    if (blocked !== wasBlocked) {
      render();
      return;
    }
    const online = onlineNow();
    const hadBaseline = Boolean(progress.baseline);
    const wasFinished = progress.finished;
    const fresh = tutorialCheckState(progress, npc, online);
    if (fresh.length) {
      if (welcomePending) welcomePending = false;
      saveProgress();
      const label = stepTitleById(fresh[0]);
      showFlash(label ? `✓ Xong: ${label}!` : '✓ Xong!');
      onCompleteSound?.('step');
      handleFinishedTransition(wasFinished);
      render();
    } else if (!hadBaseline && progress.baseline) {
      saveProgress();
    } else if (!cardEl.hidden) {
      reposition();
    }
  }

  // ---------- Button wiring ----------
  toggleBtn.addEventListener('click', event => {
    event.stopPropagation();
    setMenuOpen(!menuOpen);
  });

  menuCloseBtn.addEventListener('click', () => setMenuOpen(false));

  menuResumeBtn.addEventListener('click', () => {
    congratsOpen = false;
    tutorialShow(progress);
    saveProgress();
    setMenuOpen(false);
    render();
  });

  if (menuHomeBtn) {
    menuHomeBtn.hidden = !onGoToMenu;
    menuHomeBtn.addEventListener('click', () => {
      setMenuOpen(false);
      onGoToMenu?.();
    });
  }

  menuResetBtn.addEventListener('click', () => {
    tutorialReset(progress);
    welcomePending = true;
    congratsOpen = false;
    congratsShown = false;
    lastStepId = null;
    lastScrolledTarget = null;
    saveProgress();
    setMenuOpen(false);
    render();
  });

  closeBtn.addEventListener('click', () => {
    if (congratsOpen) {
      congratsOpen = false;
      render();
      return;
    }
    welcomePending = false;
    tutorialHide(progress);
    saveProgress();
    render();
  });

  backBtn.addEventListener('click', () => {
    tutorialBack(progress, onlineNow());
    saveProgress();
    render();
  });

  skipBtn.addEventListener('click', event => {
    if (congratsOpen) {
      event.stopPropagation();
      congratsOpen = false;
      render();
      return;
    }
    if (welcomePending) {
      welcomePending = false;
      tutorialHide(progress);
      saveProgress();
      render();
      return;
    }
    const before = currentTutorialStep(progress, onlineNow())?.step?.id;
    tutorialSkip(progress, onlineNow());
    const after = currentTutorialStep(progress, onlineNow())?.step?.id;
    saveProgress();
    if (before && before === after) {
      showFlash('Đây là bước chưa xong cuối cùng — bấm × để tạm ẩn!');
    }
    render();
  });

  ackBtn.addEventListener('click', () => {
    if (congratsOpen) {
      congratsOpen = false;
      render();
      onGoToMenu?.();
      return;
    }
    if (welcomePending) {
      welcomePending = false;
      saveProgress();
      render();
      return;
    }
    const wasFinished = progress.finished;
    const fresh = tutorialAck(progress, onlineNow());
    saveProgress();
    if (fresh.length) {
      const label = stepTitleById(fresh[0]);
      showFlash(label ? `✓ Xong: ${label}!` : '✓ Xong!');
    }
    handleFinishedTransition(wasFinished);
    render();
  });

  document.addEventListener('click', event => {
    if (menuOpen && !menuEl.contains(event.target) && !toggleBtn.contains(event.target)) {
      setMenuOpen(false);
    }
  });

  window.addEventListener('resize', () => {
    reposition();
    positionMenu();
  }, { passive: true });
  for (const scroller of document.querySelectorAll('.drawer, .vp-body, .rank-panel, .map-panel')) {
    scroller.addEventListener('scroll', reposition, { passive: true });
  }

  render();

  return {
    emit,
    checkState,
    refresh: render,
    reposition,
    isMenuOpen: () => menuOpen,
    closeMenu: () => setMenuOpen(false),
    getProgress: () => progress,
  };
}
