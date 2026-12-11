// Trang điều khiển chế độ Đấu Làng 1v1 (Thung Lũng Đôi).
// Kết nối WebSocket /duel, đồng bộ HUD, minimap, la bàn góc nhìn thứ nhất và cảnh 3D trong duel-world.mjs.
import {
  DUEL_MAP, DUEL_NODES, HOUSE_LEVELS, ORDER_LABELS, HELPER_ORDERS,
  CARDS, CARD_IDS, WIN_POINTS, UNIT, trapCost, barricadeCost,
} from '../shared/duel.mjs';
import { heroActionLabel } from '../shared/duel-hero-brain.mjs';
import { createDuelWorld } from './duel-world.mjs';
import { createDuelAudio } from './duel-audio.mjs';
import {
  createFriendsUI, readPendingSentInvite, clearPendingSentInvite,
  readAcceptedFriendInvite, clearAcceptedFriendInvite,
} from './friends-ui.mjs';

const $ = sel => document.querySelector(sel);
const audio = createDuelAudio();
const TEAM_HEX = [0x2ec4a6, 0xe86a42];

const TEAM_CSS = ['#46e2c2', '#ff8b62'];
const RES_ICONS = { water: '💧', food: '🍎', wood: '🪵', reeds: '🌾', relic: '✨', chest: '🎁' };
const RES_VI = { water: 'nước', food: 'quả', wood: 'gỗ', reeds: 'lau', relic: 'cổ vật', chest: 'Rương báu' };
const AWARD_ICONS = {
  architect: '🏰',
  collector: '✨',
  warden: '🗼',
  raider: '🥷',
  trapper: '🪤',
  wolf_tamer: '🐺',
  treasure: '🎁',
  untouched: '🛡',
  comeback: '🔥',
  firekeeper: '🕯',
};
const ORDER_SHORT = {
  water: '💧 Nước',
  food: '🍎 Quả',
  wood: '🪵 Gỗ',
  reeds: '🌾 Lau',
  relic: '✨ Cổ vật',
  tower_n: '🗼 Bắc',
  tower_s: '🗼 Nam',
  guard: '🛡 Canh',
  trap: '🪤 Bẫy',
  auto: '🧠 Tự quyết',
};
const EVENT_ICONS = { storm: '❄️', drought: '☀️', fog: '🌫' };
const ACTION_VI = {
  idle: 'Sẵn sàng',
  walk: 'Đang đi',
  gather: 'Đang thu…',
  open: '🔓 Đang mở rương…',
  raid: '🔥 Đang lẻn trại!',
  guard: '🛡 Đang canh',
  trap: '🪤 Đặt bẫy',
  down: '☠ Đang hồi sinh',
};

// ---- DOM refs ----
const canvas = $('#view');
const lobbyOverlay = $('#lobby-overlay');
const lobbyUserLine = $('#lobby-user-line');
const needLogin = $('#need-login');
const lobbyBody = $('#lobby-body');
const lobbyStatus = $('#lobby-status');
const moiCodeParam = (new URLSearchParams(location.search).get('moi') || '').trim().toUpperCase();
let friendsUi = null;
let activeFriendInvite = null; // { code, fromName }
let isSendingFriendWait = false;
const botOpts = $('#bot-opts');
const codeOpts = $('#code-opts');
const roomCodeInput = $('#room-code');
const startBtn = $('#start-btn');
const cancelWaitBtn = $('#cancel-wait');
const cardGrid = $('#card-grid');
const cardDesc = $('#card-desc');
const watchCodeInput = $('#watch-code');
const watchBtn = $('#watch-btn');
const watchStatus = $('#watch-status');
const liveList = $('#live-list');
const refreshLiveBtn = $('#refresh-live');
const ladderTbody = $('#ladder-tbody');
const ladderEmpty = $('#ladder-empty');
const brainBadge = $('#brain-badge');
const refreshLadderBtn = $('#refresh-ladder');
const replayList = $('#replay-list');
const refreshReplaysBtn = $('#refresh-replays');

// Manager Brain Studio & HUD AI controls
const heroAutoStartCb = $('#hero-auto-start');
const heroHelpersStartCb = $('#hero-helpers-start');
const lobbyBrainChip = $('#lobby-brain-chip');
const brRankIcon = $('#br-rank-icon');
const brRankName = $('#br-rank-name');
const brRankBadgePill = $('#br-rank-badge-pill');
const brRankSub = $('#br-rank-sub');
const brXpFill = $('#br-xp-fill');
const tryBrainBtn = $('#try-brain-btn');
const brTrained = $('#br-trained');
const brLive = $('#br-live');
const brLosses = $('#br-losses');
const brWr = $('#br-wr');
const brMetaLine = $('#br-meta-line');
const brLastLesson = $('#br-last-lesson');
const skEcon = $('#sk-econ');
const skEconN = $('#sk-econ-n');
const skTower = $('#sk-tower');
const skTowerN = $('#sk-tower-n');
const skRelic = $('#sk-relic');
const skRelicN = $('#sk-relic-n');
const skTactic = $('#sk-tactic');
const skTacticN = $('#sk-tactic-n');
const brVillageTitle = $('#br-village-title');
const brVillageDesc = $('#br-village-desc');
const syncVillageBtn = $('#sync-village-btn');
const trainBrainBtn = $('#train-brain-btn');
const resetBrainBtn = $('#reset-brain-btn');
const trainProgressWrap = $('#train-progress-wrap');
const trainProgressText = $('#train-progress-text');
const trainBarFill = $('#train-bar-fill');
const trainDiffBox = $('#train-diff-box');
const brainStatusEl = $('#brain-status');
const helperBrainPill = $('#helper-brain-pill');
const helperBrainSummary = $('#helper-brain-summary');
const helperChartWrap = $('#helper-chart-wrap');
const helperBrainChart = $('#helper-brain-chart');
const helperHowList = $('#helper-how-list');
const heroAutoBtn = $('#hero-auto-btn');
const heroHelpersBtn = $('#hero-helpers-btn');
const helpersAiBanner = $('#helpers-ai-banner');
const heroPraiseBtn = $('#hero-praise-btn');
const heroScoldBtn = $('#hero-scold-btn');
const heroAiGoal = $('#hero-ai-goal');
const heroAiGoalTxt = $('#hero-ai-goal-txt');
const learnDot = $('#learn-dot');
const endBrainNote = $('#end-brain-note');
const endTrainBtn = $('#end-train-btn');

const topLeftBar = $('#top-left-bar');
const muteBtn = $('#mute-btn');
const roomCodeChip = $('#room-code-chip');
const hudRoomCode = $('#hud-room-code');
const backLobbyBtn = $('#back-lobby-btn');
const topHud = $('#top-hud');
const eventBanner = $('#event-banner');
const chestBanner = $('#chest-banner');
const dangerVignette = $('#danger-vignette');
const calloutBanner = $('#callout-banner');
const calloutTitle = $('#callout-title');
const calloutSub = $('#callout-sub');
const tacticalTip = $('#tactical-tip');
const minimapWrap = $('#minimap-wrap');
const bottomDock = $('#bottom-dock');
const watchDock = $('#watch-dock');
const watchModeBadge = $('#watch-mode-badge');
const watchTeamsInfo = $('#watch-teams-info');
const watchLog = $('#watch-log');
const replayControls = $('#replay-controls');
const rpPlayBtn = $('#rp-play');
const rpSpeedBtn = $('#rp-speed');
const rpSlider = $('#rp-slider');
const rpTimeEl = $('#rp-time');
const touchPad = $('#touch-pad');
const fpvBtn = $('#fpv-btn');
const surrenderBtn = $('#surrender-btn');
const fpvVignette = $('#fpv-vignette');
const fpvDot = $('#fpv-dot');
const fpvCompass = $('#fpv-compass');
const fpvCompassCanvas = $('#fpv-compass-canvas');
const fpvCaption = $('#fpv-caption');
const minimapCanvas = $('#duel-minimap');
const buildBtn = $('#build-btn');
const trapBtn = $('#trap-btn');
const barricadeBtn = $('#barricade-btn');
const controlsHint = $('#controls-hint');
const toastEl = $('#toast');

const endOverlay = $('#end-overlay');
const endBadge = $('#end-badge');
const endTitle = $('#end-title');
const endReason = $('#end-reason');
const endElo = $('#end-elo');
const endProgressBox = $('#end-progress-box');
const endRankLine = $('#end-rank-line');
const endLevelupTag = $('#end-levelup-tag');
const endXpGain = $('#end-xp-gain');
const endXpFill = $('#end-xp-fill');
const endXpNums = $('#end-xp-nums');
const endStreakLine = $('#end-streak-line');
const endAwardsEl = $('#end-awards');
const endAwH0 = $('#end-aw-h0');
const endAwH1 = $('#end-aw-h1');
const endAw0 = $('#end-aw-0');
const endAw1 = $('#end-aw-1');
const endH0 = $('#end-h0');
const endH1 = $('#end-h1');
const endTbody = $('#end-tbody');
const watchReplayBtn = $('#watch-replay-btn');
const rematchBtn = $('#rematch-btn');

// ---- Lobby state ----
let me = null;
let joinMode = 'bot';
let botStyle = 'balanced';
let selectedCard = ''; // '' = ngẫu nhiên
let trainMatches = 15;
let trainOppStyle = 'mixed';
let trainFocusStyle = 'balanced';
let heroBrainInfo = null;
let preTrainSnap = null;
let brainPollTimer = null;
let resetBrainArmedAt = 0;
let prevHudState = null;
let calloutTimer = null;
let learnPulseTimer = null;
let climaxAnnounced = false;
let lastRaidCalloutAt = 0;
let lastHeroGoalSeen = null;

// ---- Match / Spectator / Replay state ----
let ws = null;
let world = null;
let myTeam = 0;
let isSpectator = false;
let currentRoomCode = '';
let lastReplayId = null;
let lastEloChanges = null;
let lastProgress = null;
let lastAwards = null;
let lastHeroBrainLearned = null;
let heroAutoEnabled = false;
let heroHelpersEnabled = false;
let replayData = null;
let replayCursor = 0; // floating frame index
let replayPlaying = false;
const REPLAY_SPEEDS = [1, 2, 4, 8];
let replaySpeedIdx = 0;
let matchMap = DUEL_MAP;
let matchNodes = DUEL_NODES;
let matchRules = {
  winPoints: WIN_POINTS,
  houseLevels: HOUSE_LEVELS,
  orders: HELPER_ORDERS,
  orderLabels: ORDER_LABELS,
};
let latestState = null;
let matchActive = false;
let endShown = false;
let cmdSeq = 1;
let toastTimer = null;
let surrenderArmedAt = 0;

// ---- Movement / Input state ----
const heldKeys = new Set();
const heldDirs = new Set();
let lastSentMx = 0;
let lastSentMz = 0;
let lastInputSendMs = 0;
let rafId = 0;
let lastFrameMs = performance.now();

function showToast(text, duration = 2600) {
  if (!text) return;
  toastEl.textContent = text;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, duration);
}

function showCallout(title, sub = '', tone = 'normal', duration = 3000) {
  if (!title) return;
  calloutTitle.textContent = title;
  calloutSub.textContent = sub || '';
  calloutBanner.classList.toggle('danger', tone === 'danger');
  calloutBanner.classList.toggle('good', tone === 'good');
  calloutBanner.classList.add('show');
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => calloutBanner.classList.remove('show'), duration);
}

function pulseLearnDot(note = null) {
  if (!learnDot) return;
  learnDot.classList.add('pulse');
  clearTimeout(learnPulseTimer);
  learnPulseTimer = setTimeout(() => learnDot.classList.remove('pulse'), 650);
  if (note && heroAiGoalTxt) heroAiGoalTxt.textContent = note;
}

function updateMuteUi() {
  if (!muteBtn) return;
  const muted = audio.isMuted();
  muteBtn.setAttribute('aria-pressed', String(muted));
  muteBtn.textContent = muted ? '🔇 Đã tắt tiếng' : '🔊 Âm thanh';
}
updateMuteUi();
muteBtn?.addEventListener('click', () => {
  audio.toggleMute();
  updateMuteUi();
  if (!audio.isMuted()) audio.feedback(true);
});
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
window.addEventListener('keydown', () => audio.unlock(), { once: true });

function setLobbyStatus(msg, isError = false) {
  lobbyStatus.textContent = msg || '';
  lobbyStatus.classList.toggle('err', Boolean(isError));
}

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec || 0));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function fmtCost(cost) {
  return Object.entries(cost || {})
    .map(([k, v]) => `${v}${RES_ICONS[k] || k}`)
    .join(' ');
}

function setWatchStatus(msg, isError = false) {
  watchStatus.textContent = msg || '';
  watchStatus.classList.toggle('err', Boolean(isError));
}

function fmtDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
}

// ---- Lobby Tabs, Ladder, Live & Replays ----
function switchLobbyTab(tab) {
  for (const btn of document.querySelectorAll('.tab-btn[data-tab]')) {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === tab));
  }
  for (const panel of document.querySelectorAll('.tab-panel')) {
    panel.hidden = panel.id !== `tab-${tab}`;
  }
  if (tab === 'brain') {
    loadHeroBrainInfo();
    loadHelperBrainStatus();
  }
  if (tab === 'watch' || tab === 'ladder') loadLadderAndLive();
  if (tab === 'replays') loadReplays();
}

function setBrainStatus(msg, isError = false) {
  brainStatusEl.textContent = msg || '';
  brainStatusEl.classList.toggle('err', Boolean(isError));
}

function stopBrainPoll() {
  if (brainPollTimer) { clearTimeout(brainPollTimer); brainPollTimer = null; }
}

function computeBrainRank(s) {
  const trained = s.trainedMatches || 0;
  const live = s.liveMatches || 0;
  const exp = trained + live * 2 + Math.floor((s.imitations || 0) / 15) + Math.floor((s.feedbacks || 0) / 2);
  const tiers = [
    { min: 0, max: 8, icon: '🌱', name: 'Cấp 1 · Tập sự', sub: 'Mới khởi đầu — hãy Đồng bộ Làng thường hoặc Tập nhanh 15 trận để AI quen sân.' },
    { min: 8, max: 25, icon: '🧭', name: 'Cấp 2 · Thạo việc', sub: 'AI đã biết gom đồ và giữ tháp — hãy vào trận lái tay làm mẫu hoặc Khen/Nhắc thêm!' },
    { min: 25, max: 60, icon: '⚔️', name: 'Cấp 3 · Thiện chiến', sub: 'Đã hình thành phong cách riêng — rèn thêm với đối thủ Tấn công & Kinh tế để lên cấp.' },
    { min: 60, max: 120, icon: '👑', name: 'Cấp 4 · Chiến lược gia', sub: 'Điều phối nhịp nhàng cả Thủ lĩnh lẫn 2 Phụ tá, rút kinh nghiệm sâu sau trận thua.' },
    { min: 120, max: 120, icon: '🔥', name: 'Cấp 5 · Bậc thầy Đấu Làng', sub: 'Trí khôn dày dạn thực chiến — sẵn sàng tranh hạng cao trên Bảng xếp hạng Elo!' },
  ];
  let cur = tiers[0];
  for (const t of tiers) if (exp >= t.min) cur = t;
  const pct = cur.max > cur.min ? Math.min(100, Math.round(((exp - cur.min) / (cur.max - cur.min)) * 100)) : 100;
  const remain = cur.max > cur.min ? Math.max(0, cur.max - exp) : 0;
  return { ...cur, exp, pct, remain };
}

function renderBrainSkills(s) {
  const counts = s.actionCounts || null;
  const groups = { econ: 0, tower: 0, relic: 0, tactic: 0 };
  const mapCat = act => {
    if (['wood', 'reeds', 'food', 'water', 'build', 'home'].includes(act)) return 'econ';
    if (['tower_home', 'tower_far'].includes(act)) return 'tower';
    if (act === 'shrine') return 'relic';
    if (['raid', 'trap', 'barricade'].includes(act)) return 'tactic';
    return null;
  };
  let hasData = false;
  if (counts && typeof counts === 'object') {
    for (const [act, n] of Object.entries(counts)) {
      const cat = mapCat(act);
      if (cat && n > 0) { groups[cat] += n; hasData = true; }
    }
  }
  if (!hasData && Array.isArray(s.topActions) && s.topActions.length) {
    s.topActions.forEach((act, idx) => {
      const cat = mapCat(act);
      if (cat) { groups[cat] += 3 - idx; hasData = true; }
    });
  }
  const total = Object.values(groups).reduce((a, b) => a + b, 0);
  const setBar = (fillEl, numEl, key) => {
    if (!fillEl || !numEl) return;
    if (!hasData || !total) {
      fillEl.style.width = '18%';
      numEl.textContent = 'Mới';
      return;
    }
    const pct = Math.round((groups[key] / total) * 100);
    fillEl.style.width = `${Math.max(8, pct)}%`;
    numEl.textContent = `${pct}%`;
  };
  setBar(skEcon, skEconN, 'econ');
  setBar(skTower, skTowerN, 'tower');
  setBar(skRelic, skRelicN, 'relic');
  setBar(skTactic, skTacticN, 'tactic');
}

function renderHeroBrainInfo(data) {
  heroBrainInfo = data;
  if (!data) return;
  const s = data.summary || {};
  const v = data.village || null;
  const tr = data.training || {};

  const rank = computeBrainRank(s);
  if (brRankIcon) brRankIcon.textContent = rank.icon;
  if (brRankName) brRankName.textContent = rank.name;
  const totalExpMatches = (s.trainedMatches || 0) + (s.liveMatches || 0);
  if (brRankBadgePill) {
    brRankBadgePill.textContent = rank.remain > 0
      ? `${totalExpMatches} trận · còn ${rank.remain} điểm lên cấp`
      : `${totalExpMatches} trận · Cấp tối đa`;
  }
  if (brRankSub) brRankSub.textContent = rank.sub;
  if (brXpFill) brXpFill.style.width = `${Math.max(6, rank.pct)}%`;
  renderBrainSkills(s);

  brTrained.textContent = String(s.trainedMatches || 0);
  brLive.textContent = String(s.liveMatches || 0);
  brLosses.textContent = String(s.lossesLearned || 0);
  brWr.textContent = s.lastMatches
    ? `${Math.round((s.recentWinRate || 0) * 100)}% (${s.lastWins}/${s.lastMatches})`
    : 'Chưa tập';

  const topStr = (s.topActions || []).length
    ? ` · Sở trường nổi bật: ${s.topActions.map(a => heroActionLabel(a, 0)).join(', ')}`
    : '';
  const totalSteps = (s.trainSteps || 0) + (s.squadTrainSteps || 0);
  brMetaLine.textContent = `Mẫu học theo bạn: ${s.imitations || 0} · Lệnh điều Phụ tá: ${s.helperCommands || 0} · Khen/Nhắc: ${s.feedbacks || 0} · Tổng bước học: ${totalSteps}${topStr}`;
  if (s.lastLesson) {
    brLastLesson.textContent = `💡 Bài học gần nhất: ${s.lastLesson}`;
    brLastLesson.hidden = false;
  } else {
    brLastLesson.hidden = true;
  }

  lobbyBrainChip.textContent = tr.running
    ? `⚡ Đang tập ${tr.done}/${tr.total}…`
    : totalExpMatches > 0
      ? `${rank.icon} ${rank.name.split('·')[1]?.trim() || 'Não AI'} (${totalExpMatches} trận) ›`
      : '🧠 Mở Phòng Luyện AI ›';

  // Village Link box (Option B)
  if (v && v.hasProgress) {
    brVillageTitle.textContent = `🌿 Liên kết Làng thường · ${v.skillIcon} ${v.skillName || 'Dân làng'} (${v.masteryRankIcon} ${v.masteryRankName})`;
    const cardName = v.recommendedCard && CARDS?.[v.recommendedCard] ? CARDS[v.recommendedCard].name : 'Tự chọn';
    const syncNote = s.villageSync
      ? ` · Đã đồng bộ (${fmtDate(s.villageSync.syncedAt)})`
      : ' · Chưa đồng bộ sang 1v1';
    brVillageDesc.textContent = `Chuyển sinh: ${v.rebirths} · Trí khôn cấp ${v.wisdomLevel}/5 (học nhanh ×${v.learnMultiplier}) · Gợi ý thẻ 1v1: ${cardName}${syncNote}`;
    syncVillageBtn.disabled = Boolean(tr.running);
  } else {
    brVillageTitle.textContent = '🌿 Liên kết Làng thường';
    brVillageDesc.textContent = 'Tài khoản này chưa có nhân vật ở Làng thường — bạn vẫn rèn Não Người quản lý trực tiếp bằng Tập nhanh với máy và lái thực chiến bình thường!';
    syncVillageBtn.disabled = true;
  }

  // Highlight recommended card from Làng thường
  const recCard = v?.recommendedCard || s.villageSync?.recommendedCard || null;
  for (const el of cardGrid.querySelectorAll('.perk-btn')) {
    let tag = el.querySelector('.rec-tag');
    if (recCard && el.dataset.card === recCard) {
      if (!tag) {
        tag = document.createElement('small');
        tag.className = 'rec-tag';
        el.appendChild(tag);
      }
      tag.textContent = '🌟 Hợp nghề Làng';
    } else if (tag) {
      tag.remove();
    }
  }

  // Training progress UI
  trainBrainBtn.disabled = Boolean(tr.running);
  resetBrainBtn.disabled = Boolean(tr.running);
  if (tr.running) {
    trainProgressWrap.hidden = false;
    const pct = tr.total ? Math.round((tr.done / tr.total) * 100) : 0;
    trainBarFill.style.width = `${pct}%`;
    const modeTxt = tr.mode === 'sync' ? 'Đang truyền kinh nghiệm Làng thường' : 'Đang tập nhanh với máy';
    trainProgressText.textContent = `${modeTxt}: ${tr.done}/${tr.total} trận · Thắng ${tr.wins} · Hoà ${tr.draws}${tr.avgScore ? ` · Điểm TB ${tr.avgScore}` : ''}`;
    stopBrainPoll();
    brainPollTimer = setTimeout(() => loadHeroBrainInfo(true), 450);
  } else {
    stopBrainPoll();
    if (tr.done > 0 && tr.total > 0 && !trainProgressWrap.hidden) {
      trainBarFill.style.width = '100%';
      trainProgressText.textContent = `✅ Hoàn tất ${tr.done}/${tr.total} trận · Thắng ${tr.wins} · Hoà ${tr.draws}${tr.avgScore ? ` · Điểm TB ${tr.avgScore}` : ''}`;
    } else if (!tr.done) {
      trainProgressWrap.hidden = true;
    }
    if (tr.error) setBrainStatus(tr.error, true);
  }
}

async function loadHeroBrainInfo(fromPoll = false) {
  if (!me) return;
  try {
    const res = await fetch('/api/duel/hero-brain', { credentials: 'same-origin' });
    if (!res.ok) return;
    const data = await res.json();
    const wasRunning = Boolean(heroBrainInfo?.training?.running);
    renderHeroBrainInfo(data);
    if (fromPoll && wasRunning && !data.training?.running && !data.training?.error) {
      const tr = data.training;
      const s = data.summary || {};
      const wr = tr.total ? Math.round((tr.wins / tr.total) * 100) : 0;
      audio.build(2);
      setBrainStatus(
        tr.mode === 'sync'
          ? `✅ Đã đồng bộ trí khôn Làng thường sang Não Người quản lý (${tr.wins}/${tr.total} trận tập thắng)!`
          : `✅ Xong phiên tập nhanh: thắng ${tr.wins}/${tr.total} trận (${wr}%), điểm trung bình ${tr.avgScore}.`
      );
      if (trainDiffBox) {
        const prevSteps = preTrainSnap ? preTrainSnap.steps : 0;
        const curSteps = (s.trainSteps || 0) + (s.squadTrainSteps || 0);
        const deltaSteps = Math.max(0, curSteps - prevSteps);
        const prevMatches = preTrainSnap ? preTrainSnap.matches : 0;
        const curMatches = s.trainedMatches || 0;
        const lessonNote = s.lastLesson ? ` · Bài học mới: ${s.lastLesson}` : '';
        trainDiffBox.textContent = `📈 Báo cáo sau phiên tập: Kinh nghiệm ${prevMatches} → ${curMatches} trận · Thắng ${tr.wins}/${tr.total} (${wr}%) · Điểm TB ${tr.avgScore}${deltaSteps ? ` · Học thêm +${deltaSteps} bước quyết định` : ''}${lessonNote}`;
        trainDiffBox.hidden = false;
      }
      preTrainSnap = null;
    }
  } catch { /* ignore */ }
}

function drawHelperBrainChart(history) {
  if (!helperBrainChart || !Array.isArray(history) || history.length < 2) {
    if (helperChartWrap) helperChartWrap.hidden = true;
    return;
  }
  helperChartWrap.hidden = false;
  const ctx = helperBrainChart.getContext('2d');
  const w = helperBrainChart.width;
  const h = helperBrainChart.height;
  ctx.clearRect(0, 0, w, h);

  const padL = 36, padR = 14, padT = 12, padB = 22;
  const cw = w - padL - padR;
  const ch = h - padT - padB;

  ctx.strokeStyle = 'rgba(255,244,214,0.12)';
  ctx.lineWidth = 1;
  ctx.font = '10px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#9bb4a2';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const pct of [0, 50, 100]) {
    const y = padT + ch * (1 - pct / 100);
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();
    ctx.fillText(`${pct}%`, padL - 5, y);
  }

  const xs = history.map((pt, i) => {
    const t = history.length > 1 ? i / (history.length - 1) : 0;
    return padL + t * cw;
  });
  const plotSeries = (getter, color) => {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    history.forEach((pt, i) => {
      const rate = Math.max(0, Math.min(1, getter(pt)));
      const x = xs[i];
      const y = padT + ch * (1 - rate);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = color;
    history.forEach((pt, i) => {
      const rate = Math.max(0, Math.min(1, getter(pt)));
      ctx.beginPath();
      ctx.arc(xs[i], padT + ch * (1 - rate), 3.3, 0, Math.PI * 2);
      ctx.fill();
    });
  };
  plotSeries(p => (p.matches ? (p.rulesWins || 0) / p.matches : 0), '#ffd26a');
  plotSeries(p => (p.matches ? (p.brainWins || 0) / p.matches : 0), '#57f0cf');

  ctx.fillStyle = '#a9c1b0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const idxs = [...new Set([0, Math.floor((history.length - 1) / 2), history.length - 1])];
  for (const i of idxs) {
    const lbl = `${history[i].trainedMatches ?? i} trận`;
    ctx.fillText(lbl, xs[i], padT + ch + 5);
  }
}

async function loadHelperBrainStatus() {
  try {
    const res = await fetch('/api/duel/brain', { credentials: 'same-origin' });
    if (!res.ok) return;
    const data = await res.json();
    const h = data.helper || {};
    if (helperBrainPill) {
      helperBrainPill.textContent = h.inUse
        ? `✅ Đang dùng não AI (${h.trainedMatches || 0} trận)`
        : h.exists
          ? `📘 Tạm dùng luật đơn giản (${h.trainedMatches || 0} trận)`
          : '📘 Đang dùng luật đơn giản';
    }
    if (helperBrainSummary) {
      helperBrainSummary.textContent = h.summary || 'Chưa có thông tin bộ não Phụ tá.';
    }
    drawHelperBrainChart(h.history || []);
    if (helperHowList && Array.isArray(data.howItLearns)) {
      helperHowList.replaceChildren(...data.howItLearns.map(line => {
        const li = document.createElement('li');
        li.textContent = line;
        return li;
      }));
    }
  } catch { /* ignore */ }
}

for (const btn of document.querySelectorAll('[data-train-count]')) {
  btn.addEventListener('click', () => {
    trainMatches = Number(btn.dataset.trainCount) || 15;
    for (const b of document.querySelectorAll('[data-train-count]')) {
      b.setAttribute('aria-pressed', String(b === btn));
    }
  });
}

for (const btn of document.querySelectorAll('[data-train-opp]')) {
  btn.addEventListener('click', () => {
    trainOppStyle = btn.dataset.trainOpp || 'mixed';
    for (const b of document.querySelectorAll('[data-train-opp]')) {
      b.setAttribute('aria-pressed', String(b === btn));
    }
  });
}

for (const btn of document.querySelectorAll('[data-train-focus]')) {
  btn.addEventListener('click', () => {
    trainFocusStyle = btn.dataset.trainFocus || 'balanced';
    for (const b of document.querySelectorAll('[data-train-focus]')) {
      b.setAttribute('aria-pressed', String(b === btn));
    }
  });
}

function snapshotPreTrain() {
  const s = heroBrainInfo?.summary || {};
  preTrainSnap = {
    matches: s.trainedMatches || 0,
    steps: (s.trainSteps || 0) + (s.squadTrainSteps || 0),
  };
  if (trainDiffBox) trainDiffBox.hidden = true;
}

lobbyBrainChip?.addEventListener('click', () => switchLobbyTab('brain'));
tryBrainBtn?.addEventListener('click', () => {
  if (heroAutoStartCb) heroAutoStartCb.checked = true;
  if (heroHelpersStartCb) heroHelpersStartCb.checked = true;
  joinMode = 'bot';
  for (const b of document.querySelectorAll('[data-mode]')) {
    b.setAttribute('aria-pressed', String(b.dataset.mode === 'bot'));
  }
  botOpts.hidden = false;
  codeOpts.hidden = true;
  switchLobbyTab('play');
  connectDuel();
});
endTrainBtn?.addEventListener('click', () => {
  returnToLobby();
  switchLobbyTab('brain');
});

trainBrainBtn.addEventListener('click', async () => {
  snapshotPreTrain();
  setBrainStatus('Đang khởi động phiên tập nhanh…');
  trainProgressWrap.hidden = false;
  trainBarFill.style.width = '4%';
  trainProgressText.textContent = `Đang chuẩn bị tập ${trainMatches} trận…`;
  try {
    const res = await fetch('/api/duel/hero-brain/train', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matches: trainMatches, oppStyle: trainOppStyle, focusStyle: trainFocusStyle, card: selectedCard || undefined }),
    });
    const data = await res.json();
    if (data.info) renderHeroBrainInfo(data.info);
    setBrainStatus(data.message || '', !data.ok);
  } catch {
    setBrainStatus('Không gọi được máy chủ để tập nhanh.', true);
  }
});

syncVillageBtn.addEventListener('click', async () => {
  snapshotPreTrain();
  setBrainStatus('Đang đồng bộ kinh nghiệm từ Làng thường…');
  trainProgressWrap.hidden = false;
  trainBarFill.style.width = '5%';
  try {
    const res = await fetch('/api/duel/hero-brain/sync', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data = await res.json();
    if (data.info) renderHeroBrainInfo(data.info);
    setBrainStatus(data.message || '', !data.ok);
  } catch {
    setBrainStatus('Không đồng bộ được với Làng thường.', true);
  }
});

resetBrainBtn.addEventListener('click', async () => {
  const now = performance.now();
  if (now - resetBrainArmedAt > 3500) {
    resetBrainArmedAt = now;
    resetBrainBtn.textContent = '⚠️ Bấm lại để xác nhận đặt lại';
    setTimeout(() => {
      if (performance.now() - resetBrainArmedAt >= 3400) resetBrainBtn.textContent = '🗑 Đặt lại bản mẫu';
    }, 3500);
    return;
  }
  resetBrainArmedAt = 0;
  resetBrainBtn.textContent = '🗑 Đặt lại bản mẫu';
  try {
    const res = await fetch('/api/duel/hero-brain/reset', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const data = await res.json();
    if (data.info) renderHeroBrainInfo(data.info);
    trainProgressWrap.hidden = true;
    setBrainStatus(data.message || '', !data.ok);
  } catch {
    setBrainStatus('Không đặt lại được não Người quản lý.', true);
  }
});

for (const btn of document.querySelectorAll('.tab-btn[data-tab]')) {
  btn.addEventListener('click', () => switchLobbyTab(btn.dataset.tab));
}

async function loadLadderAndLive() {
  try {
    const res = await fetch('/api/duel/ladder', { credentials: 'same-origin' });
    if (!res.ok) return;
    const data = await res.json();
    brainBadge.hidden = !data.hasBrain;
    renderLadder(data.ladder || []);
    renderLiveMatches(data.live || []);
  } catch { /* ignore */ }
}

function renderLadder(players) {
  ladderEmpty.hidden = players.length > 0;
  ladderTbody.replaceChildren(...players.map((p, idx) => {
    const tr = document.createElement('tr');
    if (me && String(p.id) === String(me.id)) tr.className = 'me-row';

    const tdRankIdx = document.createElement('td');
    tdRankIdx.textContent = idx === 0 ? '🥇 1' : idx === 1 ? '🥈 2' : idx === 2 ? '🥉 3' : String(idx + 1);

    const tdName = document.createElement('td');
    tdName.textContent = p.name || '';
    if ((p.streak || 0) >= 2) {
      const stPill = document.createElement('span');
      stPill.className = 'streak-pill';
      stPill.title = `Chuỗi thắng hiện tại: ${p.streak} (Kỷ lục: ${p.bestStreak || p.streak})`;
      stPill.textContent = `🔥${p.streak}`;
      tdName.appendChild(stPill);
    }

    const tdTier = document.createElement('td');
    const pill = document.createElement('span');
    pill.className = 'rank-pill';
    pill.textContent = `Cấp ${p.level || 1} · ${p.rank || 'Tân binh'}`;
    const totalAwards = p.awardCounts ? Object.values(p.awardCounts).reduce((a, b) => a + (Number(b) || 0), 0) : 0;
    if (totalAwards > 0) pill.title = `${p.xp || 0} kinh nghiệm · ${totalAwards} danh hiệu`;
    tdTier.appendChild(pill);

    const tdElo = document.createElement('td');
    tdElo.className = 'num';
    tdElo.textContent = String(p.elo ?? 1000);

    const tdWdl = document.createElement('td');
    tdWdl.className = 'num';
    tdWdl.textContent = `${p.wins || 0} / ${p.draws || 0} / ${p.losses || 0}`;

    const tdGames = document.createElement('td');
    tdGames.className = 'num';
    tdGames.textContent = String(p.games || 0);

    tr.append(tdRankIdx, tdName, tdTier, tdElo, tdWdl, tdGames);
    return tr;
  }));
}

function renderLiveMatches(live) {
  if (!live.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-note';
    empty.textContent = 'Hiện chưa có trận nào đang diễn ra. Bạn có thể tạo trận rồi gửi mã phòng cho bạn bè vào xem!';
    liveList.replaceChildren(empty);
    return;
  }
  liveList.replaceChildren(...live.map(m => {
    const row = document.createElement('div');
    row.className = 'list-card';
    const info = document.createElement('div');
    const title = document.createElement('div');
    title.innerHTML = `<strong style="color:${TEAM_CSS[0]}"></strong> vs <strong style="color:${TEAM_CSS[1]}"></strong>`;
    title.children[0].textContent = `${m.teams[0]?.name || 'Đội Đông'} (${m.teams[0]?.score ?? 0})`;
    title.children[1].textContent = `${m.teams[1]?.name || 'Đội Tây'} (${m.teams[1]?.score ?? 0})`;
    const meta = document.createElement('div');
    meta.className = 'list-card-meta';
    meta.textContent = `Mã: ${m.code} · Còn ${fmtClock(m.timeLeft)} · ${m.spectators || 0} người đang xem`;
    info.append(title, meta);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'primary';
    btn.textContent = '👁 Xem ngay';
    btn.addEventListener('click', () => connectWatch(m.code));
    row.append(info, btn);
    return row;
  }));
}

async function loadReplays() {
  try {
    const res = await fetch('/api/duel/replays', { credentials: 'same-origin' });
    if (!res.ok) return;
    const data = await res.json();
    renderReplays(data.replays || []);
  } catch { /* ignore */ }
}

function renderReplays(list) {
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-note';
    empty.textContent = 'Chưa có trận nào được lưu. Khi một trận Đấu Làng kết thúc, bản xem lại sẽ tự hiện ở đây (lưu 50 trận gần nhất).';
    replayList.replaceChildren(empty);
    return;
  }
  replayList.replaceChildren(...list.map(r => {
    const row = document.createElement('div');
    row.className = 'list-card';
    const info = document.createElement('div');
    const title = document.createElement('div');
    const t0 = r.teams?.[0], t1 = r.teams?.[1];
    const w0 = r.winner === 0 ? '🏆 ' : '';
    const w1 = r.winner === 1 ? '🏆 ' : '';
    const s0 = document.createElement('strong');
    s0.style.color = TEAM_CSS[0];
    s0.textContent = `${w0}${t0?.name || 'Đội Đông'} (${t0?.score ?? 0})`;
    const vs = document.createTextNode('  vs  ');
    const s1 = document.createElement('strong');
    s1.style.color = TEAM_CSS[1];
    s1.textContent = `${w1}${t1?.name || 'Đội Tây'} (${t1?.score ?? 0})`;
    title.append(s0, vs, s1);
    const meta = document.createElement('div');
    meta.className = 'list-card-meta';
    meta.textContent = `Thời lượng ${fmtClock(r.duration)} · ${fmtDate(r.savedAt)} · ${r.reason || ''}`;
    info.append(title, meta);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '▶ Xem lại';
    btn.addEventListener('click', () => openReplay(r.id));
    row.append(info, btn);
    return row;
  }));
}

refreshLiveBtn.addEventListener('click', () => loadLadderAndLive());
refreshLadderBtn.addEventListener('click', () => loadLadderAndLive());
refreshReplaysBtn.addEventListener('click', () => loadReplays());
watchBtn.addEventListener('click', () => {
  const code = watchCodeInput.value.trim().toUpperCase();
  if (!/^[A-Z0-9]{3,12}$/.test(code)) {
    setWatchStatus('Mã phòng cần 3–12 ký tự chữ hoặc số.', true);
    watchCodeInput.focus();
    return;
  }
  connectWatch(code);
});

for (const btn of document.querySelectorAll('[data-cam-follow]')) {
  btn.addEventListener('click', () => {
    const val = btn.dataset.camFollow;
    const team = val === '0' ? 0 : val === '1' ? 1 : null;
    world?.setFollowTeam(team);
    for (const b of document.querySelectorAll('[data-cam-follow]')) {
      b.classList.toggle('active', b === btn);
    }
  });
}

roomCodeChip.addEventListener('click', async () => {
  if (!currentRoomCode) return;
  try {
    await navigator.clipboard?.writeText(currentRoomCode);
    showToast(`📋 Đã chép mã phòng ${currentRoomCode} — gửi bạn bè để vào xem!`);
  } catch {
    showToast(`🔑 Mã phòng để bạn bè vào xem: ${currentRoomCode}`);
  }
});

function returnToLobby() {
  cleanupMatch();
  endOverlay.hidden = true;
  lobbyOverlay.hidden = false;
  startBtn.disabled = false;
  cancelWaitBtn.hidden = true;
  setLobbyStatus('');
  setWatchStatus('');
  loadHeroBrainInfo();
  loadHelperBrainStatus();
  loadLadderAndLive();
  loadReplays();
}

backLobbyBtn.addEventListener('click', returnToLobby);
watchReplayBtn.addEventListener('click', () => {
  if (lastReplayId) openReplay(lastReplayId);
});

// ---- Replay Controls ----
rpPlayBtn.addEventListener('click', () => {
  if (!replayData) return;
  if (replayCursor >= replayData.frames.length - 1) replayCursor = 0;
  replayPlaying = !replayPlaying;
  rpPlayBtn.textContent = replayPlaying ? '⏸ Tạm dừng' : '▶ Phát tiếp';
});

rpSpeedBtn.addEventListener('click', () => {
  replaySpeedIdx = (replaySpeedIdx + 1) % REPLAY_SPEEDS.length;
  rpSpeedBtn.textContent = `⏩ ${REPLAY_SPEEDS[replaySpeedIdx]}×`;
});

rpSlider.addEventListener('input', () => {
  if (!replayData) return;
  replayCursor = Math.max(0, Math.min(replayData.frames.length - 1, Number(rpSlider.value) || 0));
  applyReplayFrame(Math.floor(replayCursor));
});

function applyReplayFrame(idx) {
  if (!replayData || !replayData.frames?.length) return;
  const clamped = Math.max(0, Math.min(replayData.frames.length - 1, idx));
  latestState = replayData.frames[clamped];
  rpSlider.value = String(clamped);
  const hz = replayData.hz || 2;
  const curSec = clamped / hz;
  const totalSec = (replayData.frames.length - 1) / hz;
  rpTimeEl.textContent = `${fmtClock(curSec)} / ${fmtClock(totalSec)}`;
  updateHud(latestState);
}

async function openReplay(id) {
  try {
    const res = await fetch(`/api/duel/replays/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
    if (!res.ok) {
      showToast('⚠️ Không tải được bản xem lại này.');
      return;
    }
    const data = await res.json();
    if (!data?.frames?.length) {
      showToast('⚠️ Bản xem lại bị trống.');
      return;
    }
    cleanupMatch(true);
    replayData = data;
    replayCursor = 0;
    replayPlaying = true;
    replaySpeedIdx = 0;
    isSpectator = true;
    myTeam = 0;
    currentRoomCode = '';
    matchMap = data.map || DUEL_MAP;
    matchNodes = data.nodes || DUEL_NODES;
    matchRules = { ...matchRules, ...(data.rules || {}) };
    latestState = data.frames[0];
    matchActive = true;
    endShown = false;

    lobbyOverlay.hidden = true;
    endOverlay.hidden = true;
    topLeftBar.hidden = false;
    fpvBtn.hidden = true;
    surrenderBtn.hidden = true;
    roomCodeChip.hidden = true;
    backLobbyBtn.hidden = false;
    topHud.hidden = false;
    minimapWrap.hidden = false;
    bottomDock.hidden = true;
    touchPad.hidden = true;
    watchDock.hidden = false;
    replayControls.hidden = false;
    watchModeBadge.textContent = '🎞 Đang xem lại trận';
    rpPlayBtn.textContent = '⏸ Tạm dừng';
    rpSpeedBtn.textContent = '⏩ 1×';
    rpSlider.max = String(Math.max(0, data.frames.length - 1));
    rpSlider.value = '0';

    for (const el of document.querySelectorAll('.win-goal')) {
      el.textContent = String(matchRules.winPoints || WIN_POINTS);
    }
    for (const b of document.querySelectorAll('[data-cam-follow]')) {
      b.classList.toggle('active', b.dataset.camFollow === 'all');
    }

    world = createDuelWorld(canvas, {
      myTeam: null,
      spectator: true,
      map: matchMap,
      nodeDefs: matchNodes,
    });
    applyReplayFrame(0);
    showToast('🎞 Đang phát lại trận đấu (Space tạm dừng · WASD di chuyển camera · Q/E xoay)', 3500);
    lastFrameMs = performance.now();
    rafId = requestAnimationFrame(loop);
  } catch {
    showToast('⚠️ Lỗi khi tải bản xem lại.');
  }
}

// ---- Lobby Setup ----
function buildCardPicker() {
  if (!CARDS || !CARD_IDS?.length) return;
  const items = [
    { id: '', name: '🎲 Ngẫu nhiên', desc: 'Hệ thống bốc ngẫu nhiên một thẻ nghề khi vào trận.' },
    ...CARD_IDS.map(id => ({ id, name: CARDS[id].name, desc: CARDS[id].desc })),
  ];
  cardGrid.replaceChildren(...items.map(item => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'perk-btn';
    b.dataset.card = item.id;
    b.setAttribute('aria-pressed', String(item.id === selectedCard));
    const title = document.createElement('b');
    title.textContent = item.name;
    b.appendChild(title);
    b.addEventListener('click', () => {
      selectedCard = item.id;
      for (const el of cardGrid.querySelectorAll('.perk-btn')) {
        el.setAttribute('aria-pressed', String(el.dataset.card === selectedCard));
      }
      cardDesc.textContent = item.desc;
    });
    return b;
  }));
  cardDesc.textContent = items[0].desc;
}

for (const btn of document.querySelectorAll('[data-mode]')) {
  btn.addEventListener('click', () => {
    joinMode = btn.dataset.mode;
    for (const b of document.querySelectorAll('[data-mode]')) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === joinMode));
    }
    botOpts.hidden = joinMode !== 'bot';
    codeOpts.hidden = joinMode !== 'code';
    setLobbyStatus('');
  });
}

for (const btn of document.querySelectorAll('[data-bot-style]')) {
  btn.addEventListener('click', () => {
    botStyle = btn.dataset.botStyle;
    for (const b of document.querySelectorAll('[data-bot-style]')) {
      b.setAttribute('aria-pressed', String(b.dataset.botStyle === botStyle));
    }
  });
}

$('#gen-code').addEventListener('click', () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  roomCodeInput.value = code;
  roomCodeInput.focus();
});

cancelWaitBtn.addEventListener('click', () => {
  closeSocket();
  setLobbyStatus('Đã huỷ chờ.');
  startBtn.disabled = false;
  cancelWaitBtn.hidden = true;
});

startBtn.addEventListener('click', () => connectDuel());
rematchBtn.addEventListener('click', returnToLobby);

// ---- Auth check ----
async function checkLogin() {
  try {
    const res = await fetch('/api/me', { credentials: 'same-origin' });
    if (res.ok) {
      const data = await res.json();
      me = data.user || null;
    }
  } catch {
    me = null;
  }
  if (!me) {
    lobbyUserLine.textContent = 'Chưa đăng nhập.';
    needLogin.hidden = false;
    lobbyBody.hidden = true;
    return;
  }
  lobbyUserLine.textContent = `Đăng nhập với tên: ${me.name} · Trận riêng 20 phút, không ảnh hưởng thế giới chung.`;
  needLogin.hidden = true;
  lobbyBody.hidden = false;
  loadHeroBrainInfo();
  loadHelperBrainStatus();
  loadLadderAndLive();
  loadReplays();

  if (!me.admin) {
    friendsUi = createFriendsUI({
      place: 'duel',
      button: $('#duel-friends-btn'),
      badgeEl: $('#duel-friends-btn .fr-badge'),
      isInMatch: () => matchActive,
      onStartOwnInvite: inv => { startOwnFriendInvite(inv); return true; },
      onAcceptIncoming: inv => { openIncomingFriendInvite(inv); return true; },
      onNotify: msg => showToast(msg, 3800),
    });
  }

  if (moiCodeParam && /^[A-Z0-9]{3,12}$/.test(moiCodeParam)) {
    const savedSent = readPendingSentInvite(moiCodeParam);
    if (savedSent && friendsUi) {
      startOwnFriendInvite(savedSent);
    } else {
      const overview = friendsUi ? await friendsUi.poll() : null;
      const matchedSent = (overview?.sentInvites || []).find(s => String(s.code).toUpperCase() === moiCodeParam);
      if (matchedSent && friendsUi) {
        if (matchedSent.status === 'pending') {
          startOwnFriendInvite({
            id: matchedSent.id,
            code: matchedSent.code,
            toName: matchedSent.to?.name || '',
            mode: 'duel',
            expiresAt: matchedSent.expiresAt,
          });
        } else if (matchedSent.status === 'declined') {
          const msg = `${matchedSent.to?.name || 'Bạn'} đã từ chối lời mời.`;
          setLobbyStatus(msg, true);
          showToast(msg, 3800);
          clearMoiFromUrl();
        } else if (matchedSent.status === 'expired') {
          setLobbyStatus('Lời mời đã hết hạn.', true);
          showToast('Lời mời đã hết hạn.', 3800);
          clearMoiFromUrl();
        }
      } else {
        const accepted = readAcceptedFriendInvite(moiCodeParam);
        openIncomingFriendInvite({
          code: moiCodeParam,
          fromName: accepted?.fromName || '',
        });
      }
    }
  }
}

function clearMoiFromUrl() {
  if (!new URLSearchParams(location.search).has('moi')) return;
  try { history.replaceState(null, '', '/duel.html'); } catch { /* ignore */ }
}

function setFriendInviteStatus(msg, isErr = false) {
  const el = $('#fi-status');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('err', Boolean(isErr));
}

function renderFriendInviteCards() {
  const grid = $('#fi-card-grid');
  const desc = $('#fi-card-desc');
  if (!grid || !CARDS || !CARD_IDS?.length) return;
  const items = [
    { id: '', name: '🎲 Ngẫu nhiên', desc: 'Hệ thống bốc ngẫu nhiên một thẻ nghề khi vào trận.' },
    ...CARD_IDS.map(id => ({ id, name: CARDS[id].name, desc: CARDS[id].desc })),
  ];
  grid.replaceChildren(...items.map(item => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'perk-btn';
    b.dataset.card = item.id;
    b.setAttribute('aria-pressed', String(item.id === selectedCard));
    const title = document.createElement('b');
    title.textContent = item.name;
    b.appendChild(title);
    b.addEventListener('click', () => {
      selectedCard = item.id;
      for (const el of cardGrid.querySelectorAll('.perk-btn')) {
        el.setAttribute('aria-pressed', String(el.dataset.card === selectedCard));
      }
      cardDesc.textContent = item.desc;
      renderFriendInviteCards();
    });
    return b;
  }));
  const cur = items.find(i => i.id === selectedCard) || items[0];
  if (desc) desc.textContent = cur.desc;
}

function buildDuelInviteHello(code) {
  const hello = { t: 'hello', code };
  if (selectedCard) hello.card = selectedCard;
  if (heroAutoStartCb?.checked) hello.heroAuto = true;
  hello.heroHelpers = Boolean(heroHelpersStartCb?.checked);
  return hello;
}

function openIncomingFriendInvite({ code, fromName = '' }) {
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{3,12}$/.test(cleanCode)) return;
  activeFriendInvite = { code: cleanCode, fromName };
  $('#fi-title').textContent = fromName
    ? `⚔️ Lời mời từ ${fromName} · Đấu Làng`
    : '⚔️ Vào phòng mời Đấu Làng';
  $('#fi-meta-pill').textContent = `Thung Lũng Đôi · Mã ${cleanCode}`;
  setFriendInviteStatus('');
  endOverlay.hidden = true;
  lobbyOverlay.hidden = false;
  lobbyBody.hidden = true;
  $('#friend-invite-panel').hidden = false;
  renderFriendInviteCards();
}

function closeIncomingFriendInvite() {
  closeSocket();
  activeFriendInvite = null;
  clearAcceptedFriendInvite();
  clearMoiFromUrl();
  setFriendInviteStatus('');
  $('#friend-invite-panel').hidden = true;
  if (me) lobbyBody.hidden = false;
  startBtn.disabled = false;
  cancelWaitBtn.hidden = true;
}

function startOwnFriendInvite(inv) {
  activeFriendInvite = null;
  $('#friend-invite-panel').hidden = true;
  endOverlay.hidden = true;
  lobbyOverlay.hidden = false;
  lobbyBody.hidden = false;

  isSendingFriendWait = true;
  friendsUi?.startWaitingInvite({
    id: inv.id,
    code: inv.code,
    toName: inv.toName || '',
    mode: 'duel',
    expiresAt: inv.expiresAt,
    message: inv.message || '',
    onCancel: () => {
      isSendingFriendWait = false;
      closeSocket();
      startBtn.disabled = false;
      cancelWaitBtn.hidden = true;
      clearMoiFromUrl();
      setLobbyStatus('Đã huỷ lời mời.');
    },
    onOutcome: (_kind, msg) => {
      isSendingFriendWait = false;
      closeSocket();
      startBtn.disabled = false;
      cancelWaitBtn.hidden = true;
      clearMoiFromUrl();
      setLobbyStatus(msg, true);
    },
  });

  closeSocket();
  startBtn.disabled = true;
  openDuelSocket(buildDuelInviteHello(inv.code), false);
}

$('#fi-cancel-btn')?.addEventListener('click', () => closeIncomingFriendInvite());
$('#fi-join-btn')?.addEventListener('click', () => {
  if (!activeFriendInvite || !me) return;
  setFriendInviteStatus('Đang vào phòng Đấu Làng…');
  closeSocket();
  openDuelSocket(buildDuelInviteHello(activeFriendInvite.code), false);
});

// ---- WebSocket Connection ----
function closeSocket() {
  if (ws) {
    try { ws.onclose = null; ws.close(); } catch { /* ignore */ }
    ws = null;
  }
}

function sendJson(obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

function sendCmd(cmd) {
  if (!matchActive || isSpectator || !ws || ws.readyState !== WebSocket.OPEN) return;
  sendJson({ t: 'cmd', id: cmdSeq++, cmd });
}

function connectWatch(code) {
  if (!me) return;
  closeSocket();
  setWatchStatus(`Đang vào xem phòng ${code}…`);
  openDuelSocket({ t: 'hello', watch: code }, true);
}

function connectDuel() {
  if (!me) return;
  let hello = { t: 'hello' };
  if (joinMode === 'bot') {
    hello.vsBot = true;
    hello.style = botStyle;
  } else if (joinMode === 'code') {
    const code = roomCodeInput.value.trim().toUpperCase();
    if (!/^[A-Z0-9]{3,12}$/.test(code)) {
      setLobbyStatus('Mã phòng cần 3–12 ký tự chữ hoặc số (không dấu).', true);
      roomCodeInput.focus();
      return;
    }
    hello.code = code;
  }
  if (selectedCard) hello.card = selectedCard;
  if (heroAutoStartCb?.checked) hello.heroAuto = true;
  hello.heroHelpers = Boolean(heroHelpersStartCb?.checked);

  closeSocket();
  startBtn.disabled = true;
  setLobbyStatus('Đang kết nối tới máy chủ Đấu Làng…');
  openDuelSocket(hello, false);
}

function openDuelSocket(hello, watching) {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sock = new WebSocket(`${proto}//${location.host}/duel`);
  ws = sock;

  sock.addEventListener('open', () => {
    sock.send(JSON.stringify(hello));
  });

  sock.addEventListener('message', ev => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.t === 'error') {
      if (isSendingFriendWait) {
        isSendingFriendWait = false;
        friendsUi?.stopWaitingInvite();
        clearMoiFromUrl();
      }
      if (watching) setWatchStatus(msg.message || 'Không vào xem được phòng này.', true);
      else if (activeFriendInvite && !$('#friend-invite-panel').hidden) {
        setFriendInviteStatus(msg.message || 'Không thể vào trận.', true);
      } else {
        startBtn.disabled = false;
        setLobbyStatus(msg.message || 'Không thể vào trận.', true);
      }
      closeSocket();
      return;
    }
    if (msg.t === 'waiting') {
      if (activeFriendInvite && !$('#friend-invite-panel').hidden) {
        setFriendInviteStatus(`Đang chờ đối thủ vào phòng ${msg.code || activeFriendInvite.code}…`);
      } else if (!isSendingFriendWait) {
        cancelWaitBtn.hidden = false;
        setLobbyStatus(
          msg.code
            ? `Đang chờ bạn bè vào cùng mã phòng: ${msg.code} (gửi mã này cho bạn để vào cùng trận).`
            : 'Đang trong hàng chờ ghép đối thủ…'
        );
      }
      return;
    }
    if (msg.t === 'start') {
      startMatch(msg);
      return;
    }
    if (msg.t === 'state') {
      latestState = msg.state;
      updateHud(latestState);
      if (latestState?.finished && !endShown) showEndScreen(latestState);
      return;
    }
    if (msg.t === 'finished') {
      lastReplayId = msg.replayId || null;
      lastEloChanges = msg.eloChanges || null;
      lastProgress = msg.progress || null;
      lastAwards = msg.awards || null;
      lastHeroBrainLearned = msg.heroBrainLearned || null;
      updateEndExtras();
      return;
    }
    if (msg.t === 'heroAuto') {
      heroAutoEnabled = Boolean(msg.enabled);
      syncHeroAutoUi();
      if (msg.reason === 'manual') showToast('🕹 Bạn vừa cầm lái tay — AI Quản lý đang quan sát để học theo!', 2400);
      return;
    }
    if (msg.t === 'heroHelpers') {
      heroHelpersEnabled = Boolean(msg.enabled);
      syncHeroAutoUi();
      return;
    }
    if (msg.t === 'ack') {
      if (msg.message) showToast(msg.ok ? msg.message : `⚠️ ${msg.message}`);
      return;
    }
    if (msg.t === 'opponentLeft') {
      showToast('⚠️ Đối thủ đã rời trận — máy sẽ chơi thay để bạn đánh tiếp!', 4200);
    }
  });

  sock.addEventListener('close', () => {
    if (ws !== sock) return;
    ws = null;
    if (!matchActive) {
      if (isSendingFriendWait) {
        isSendingFriendWait = false;
        friendsUi?.stopWaitingInvite();
        clearMoiFromUrl();
      }
      startBtn.disabled = false;
      cancelWaitBtn.hidden = true;
      if (activeFriendInvite && !$('#friend-invite-panel').hidden) setFriendInviteStatus('Kết nối đã đóng. Thử bấm lại nhé.', true);
      else if (!watching) setLobbyStatus('Kết nối đã đóng. Vui lòng thử lại hoặc đăng nhập lại.', true);
    } else if (!endShown && !replayData) {
      showToast('⚠️ Mất kết nối với máy chủ trận đấu.', 4500);
    }
  });

  sock.addEventListener('error', () => {
    if (!matchActive) {
      if (watching) setWatchStatus('Không kết nối được máy chủ Đấu Làng.', true);
      else setLobbyStatus('Không kết nối được máy chủ Đấu Làng.', true);
    }
  });
}

// ---- Match Lifecycle ----
function buildHelperOrderButtons(orders) {
  const list = Array.isArray(orders) && orders.length ? orders : HELPER_ORDERS;
  for (const slot of [1, 2]) {
    const box = $(`#h${slot}-orders`);
    box.replaceChildren(...list.map(order => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'order-btn';
      b.dataset.order = order;
      b.textContent = ORDER_SHORT[order] || matchRules.orderLabels?.[order] || order;
      b.title = matchRules.orderLabels?.[order] || ORDER_LABELS[order] || order;
      b.addEventListener('click', () => {
        sendCmd({ type: 'order', slot, order });
        pulseLearnDot(`📝 Đã ghi nhớ lệnh Phụ tá: ${ORDER_SHORT[order] || order}`);
      });
      return b;
    }));
  }
}

function updateFpvUi(isFpv) {
  fpvBtn.setAttribute('aria-pressed', String(isFpv));
  fpvBtn.textContent = isFpv ? '🗺 Góc nhìn trên cao (V)' : '👁 Góc nhìn thứ 1 (V)';
  fpvVignette.hidden = !isFpv;
  fpvDot.hidden = !isFpv;
  fpvCompass.hidden = !isFpv;
  controlsHint.textContent = isFpv
    ? 'Bấm màn hình để khoá chuột nhìn xung quanh (ESC mở chuột) · WASD đi theo hướng nhìn · V về toàn cảnh'
    : 'WASD đi · Đứng cạnh tài nguyên tự thu · Vào trại tự cất · Q/E xoay camera · V góc nhìn thứ 1';
}

function startMatch(msg) {
  cleanupMatch(false);
  if (isSendingFriendWait) {
    isSendingFriendWait = false;
    friendsUi?.stopWaitingInvite();
  }
  if (activeFriendInvite) {
    activeFriendInvite = null;
    $('#friend-invite-panel').hidden = true;
    lobbyBody.hidden = false;
  }
  clearMoiFromUrl();
  clearPendingSentInvite();
  clearAcceptedFriendInvite();
  isSpectator = Boolean(msg.you?.spectator) || msg.you?.team === null || msg.you?.team === undefined;
  myTeam = isSpectator ? 0 : (msg.you?.team ?? 0);
  currentRoomCode = msg.code || '';
  lastReplayId = null;
  lastEloChanges = null;
  lastProgress = null;
  lastAwards = null;
  lastHeroBrainLearned = null;
  const startHero = msg.state?.units?.find(u => u.team === myTeam && u.role === 'hero');
  heroAutoEnabled = Boolean(!isSpectator && startHero?.aiAuto);
  heroHelpersEnabled = Boolean(!isSpectator && startHero?.aiHelpers);
  syncHeroAutoUi();
  replayData = null;
  matchMap = msg.map || DUEL_MAP;
  matchNodes = msg.nodes || DUEL_NODES;
  matchRules = { ...matchRules, ...(msg.rules || {}) };
  latestState = msg.state;
  prevHudState = null;
  climaxAnnounced = false;
  lastRaidCalloutAt = 0;
  lastHeroGoalSeen = null;
  matchActive = true;
  endShown = false;

  lobbyOverlay.hidden = true;
  endOverlay.hidden = true;
  topLeftBar.hidden = false;
  fpvBtn.hidden = isSpectator;
  surrenderBtn.hidden = isSpectator;
  backLobbyBtn.hidden = !isSpectator;
  roomCodeChip.hidden = !currentRoomCode;
  if (currentRoomCode) hudRoomCode.textContent = currentRoomCode;
  topHud.hidden = false;
  minimapWrap.hidden = false;
  bottomDock.hidden = isSpectator;
  touchPad.hidden = isSpectator;
  watchDock.hidden = !isSpectator;
  replayControls.hidden = true;
  if (isSpectator) {
    watchModeBadge.textContent = `👁 Khán giả · Mã ${currentRoomCode}`;
    for (const b of document.querySelectorAll('[data-cam-follow]')) {
      b.classList.toggle('active', b.dataset.camFollow === 'all');
    }
  }

  for (const el of document.querySelectorAll('.win-goal')) {
    el.textContent = String(matchRules.winPoints || WIN_POINTS);
  }
  if (!isSpectator) buildHelperOrderButtons(matchRules.orders);

  world = createDuelWorld(canvas, {
    myTeam: isSpectator ? null : myTeam,
    spectator: isSpectator,
    map: matchMap,
    nodeDefs: matchNodes,
    onFirstPersonChange: isFpv => updateFpvUi(isFpv),
  });
  updateFpvUi(false);
  updateHud(latestState);

  audio.matchStart();
  if (!isSpectator) {
    showCallout('⚔️ ĐẤU LÀNG BẮT ĐẦU!', `Đua ${matchRules.winPoints || WIN_POINTS} Uy tín · Xây nhà, giữ Tháp & săn Cổ vật`, 'good', 3200);
  }
  showToast(
    isSpectator
      ? `👁 Đang xem trực tiếp trận phòng ${currentRoomCode} (WASD di chuyển camera · Q/E xoay)`
      : `⚔️ Trận bắt đầu! Bạn ở ${matchMap.bases[myTeam].name}. Mã xem: ${currentRoomCode}`,
    3400
  );
  lastFrameMs = performance.now();
  rafId = requestAnimationFrame(loop);
}

function cleanupMatch(closeWs = true) {
  matchActive = false;
  isSpectator = false;
  replayData = null;
  replayPlaying = false;
  replayCursor = 0;
  currentRoomCode = '';
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  heldKeys.clear();
  heldDirs.clear();
  lastSentMx = 0;
  lastSentMz = 0;
  if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  if (world) { world.dispose(); world = null; }
  if (closeWs) closeSocket();
  topLeftBar.hidden = true;
  roomCodeChip.hidden = true;
  backLobbyBtn.hidden = true;
  topHud.hidden = true;
  eventBanner.hidden = true;
  if (chestBanner) chestBanner.hidden = true;
  minimapWrap.hidden = true;
  bottomDock.hidden = true;
  watchDock.hidden = true;
  replayControls.hidden = true;
  touchPad.hidden = true;
  fpvVignette.hidden = true;
  fpvDot.hidden = true;
  fpvCompass.hidden = true;
  dangerVignette?.classList.remove('active');
  calloutBanner?.classList.remove('show');
  prevHudState = null;
}

// ---- HUD Actions ----
fpvBtn.addEventListener('click', () => {
  if (!world) return;
  world.setFirstPerson(!world.isFirstPerson());
});

buildBtn.addEventListener('click', () => sendCmd({ type: 'build' }));
trapBtn.addEventListener('click', () => sendCmd({ type: 'trap' }));
barricadeBtn.addEventListener('click', () => sendCmd({ type: 'barricade' }));

function syncHeroAutoUi(goal = null) {
  heroAutoBtn.setAttribute('aria-pressed', String(heroAutoEnabled));
  heroAutoBtn.textContent = heroAutoEnabled ? '🤖 Thủ lĩnh: Tự lái [T]' : '🤖 Thủ lĩnh: Tắt [T]';
  heroHelpersBtn.setAttribute('aria-pressed', String(heroHelpersEnabled));
  heroHelpersBtn.textContent = heroHelpersEnabled ? '👥 Phụ tá: AI [H]' : '👥 Phụ tá: Tay [H]';
  helpersAiBanner.hidden = !heroHelpersEnabled;
  const anyAi = heroAutoEnabled || heroHelpersEnabled;
  heroPraiseBtn.hidden = !anyAi;
  heroScoldBtn.hidden = !anyAi;
  const targetEl = heroAiGoalTxt || heroAiGoal;
  if (heroAutoEnabled) {
    targetEl.textContent = goal ? `Đang chọn: ${heroActionLabel(goal, myTeam)}` : '🤖 AI Quản lý đang tính nước đi…';
    if (goal && goal !== lastHeroGoalSeen) {
      lastHeroGoalSeen = goal;
      pulseLearnDot();
    }
  } else if (heroHelpersEnabled) {
    targetEl.textContent = '👥 AI điều phối 2 Phụ tá · quan sát bạn lái';
  } else {
    targetEl.textContent = 'Đang quan sát & học theo cách bạn lái';
  }
}

heroAutoStartCb?.addEventListener('change', () => {
  if (heroAutoStartCb.checked && heroHelpersStartCb) heroHelpersStartCb.checked = true;
});

heroAutoBtn.addEventListener('click', () => {
  sendCmd({ type: 'heroAuto', enabled: !heroAutoEnabled });
});
heroHelpersBtn.addEventListener('click', () => {
  sendCmd({ type: 'heroHelpers', enabled: !heroHelpersEnabled });
});
heroPraiseBtn.addEventListener('click', () => {
  sendCmd({ type: 'heroFeedback', delta: 4 });
  audio.feedback(true);
  pulseLearnDot('👍 Đã khen — AI sẽ ưu tiên lặp lại nước này!');
  const h = latestState?.units?.find(u => u.team === myTeam && u.role === 'hero');
  if (h && world) world.triggerEffect('popup', h.x, h.z, { text: '👍 AI ghi nhớ!', color: '#8efae2', burstColor: 0x46e2c2 });
});
heroScoldBtn.addEventListener('click', () => {
  sendCmd({ type: 'heroFeedback', delta: -4 });
  audio.feedback(false);
  pulseLearnDot('👎 Đã nhắc — AI sẽ tránh nước này & đổi hướng!');
  const h = latestState?.units?.find(u => u.team === myTeam && u.role === 'hero');
  if (h && world) world.triggerEffect('popup', h.x, h.z, { text: '👎 AI đổi hướng!', color: '#ffb59c', burstColor: 0xff8b62 });
});

surrenderBtn.addEventListener('click', () => {
  const now = performance.now();
  if (now - surrenderArmedAt < 3500) {
    surrenderArmedAt = 0;
    surrenderBtn.textContent = '🏳 Xin thua';
    sendCmd({ type: 'surrender' });
  } else {
    surrenderArmedAt = now;
    surrenderBtn.textContent = '⚠️ Bấm lại để xin thua';
    setTimeout(() => {
      if (performance.now() - surrenderArmedAt >= 3400) {
        surrenderBtn.textContent = '🏳 Xin thua';
      }
    }, 3500);
  }
});

// ---- Keyboard & Touch Input ----
const MOVE_CODES = new Set(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE']);

window.addEventListener('keydown', ev => {
  if (!matchActive || endShown) return;
  if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;
  if (MOVE_CODES.has(ev.code)) {
    heldKeys.add(ev.code);
    if (ev.code.startsWith('Arrow')) ev.preventDefault();
    return;
  }
  if (ev.repeat) return;
  if (replayData && ev.code === 'Space') {
    ev.preventDefault();
    rpPlayBtn.click();
    return;
  }
  if (isSpectator) return;
  if (ev.code === 'KeyV') {
    world?.setFirstPerson(!world.isFirstPerson());
  } else if (ev.code === 'KeyB') {
    sendCmd({ type: 'build' });
  } else if (ev.code === 'KeyF') {
    sendCmd({ type: 'trap' });
  } else if (ev.code === 'KeyR') {
    sendCmd({ type: 'barricade' });
  } else if (ev.code === 'KeyT') {
    sendCmd({ type: 'heroAuto', enabled: !heroAutoEnabled });
  } else if (ev.code === 'KeyH') {
    sendCmd({ type: 'heroHelpers', enabled: !heroHelpersEnabled });
  } else if (ev.code === 'KeyM') {
    audio.toggleMute();
    updateMuteUi();
  }
});

window.addEventListener('keyup', ev => {
  heldKeys.delete(ev.code);
});

function stopMovement() {
  heldKeys.clear();
  heldDirs.clear();
  if (world) world.setMoveInput(0, 0);
  if (lastSentMx !== 0 || lastSentMz !== 0) {
    lastSentMx = 0;
    lastSentMz = 0;
    sendJson({ t: 'input', mx: 0, mz: 0 });
  }
}
window.addEventListener('blur', stopMovement);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopMovement(); });

for (const btn of touchPad.querySelectorAll('button[data-dir]')) {
  const dir = btn.dataset.dir;
  const down = ev => { ev.preventDefault(); heldDirs.add(dir); };
  const up = () => heldDirs.delete(dir);
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
}

// ---- HUD Rendering (called on state updates at 10 Hz) ----
function setVital(id, val) {
  const n = Math.max(0, Math.min(100, Math.round(val ?? 0)));
  const fill = $(`#v-${id}`);
  const num = $(`#v-${id}-n`);
  fill.style.width = `${n}%`;
  fill.classList.toggle('low', n <= 25);
  num.textContent = String(n);
}

// ---- State-Diff Juice (SFX, 3D VFX, Callout Banners & Smart Tactical Guide) ----
function processStateTransitions(prev, st) {
  if (!prev || !st || !world || replayData) return;
  const winGoal = matchRules.winPoints || WIN_POINTS;

  // 1. Day -> Night transition
  if (!prev.night && st.night) {
    audio.nightFall();
    showCallout('🌙 ĐÊM LẠNH ĐÃ XUỐNG!', 'Sói bắt đầu rời hang — giữ lửa trại cháy & tránh đi lẻ!', 'danger', 3400);
  } else if (prev.night && !st.night) {
    showCallout(`☀️ BÌNH MINH NGÀY ${st.day}`, 'Trời sáng rồi — đẩy mạnh săn Cổ vật & chiếm Tháp!', 'good', 2600);
  }

  // 2. Weather Event starts
  if (!prev.event && st.event) {
    audio.weatherEvent();
    const ic = EVENT_ICONS[st.event.type] || '⚠️';
    showCallout(`${ic} ${st.event.name.toUpperCase()}!`, `Kéo dài ${Math.ceil(st.event.remaining)}s — điều chỉnh chiến thuật ngay!`, 'danger', 3400);
  }

  // 3. House upgrades
  for (const idx of [0, 1]) {
    const ph = prev.teams?.[idx]?.house ?? 0;
    const ch = st.teams?.[idx]?.house ?? 0;
    if (ch > ph) {
      const base = matchMap.bases[idx];
      const pts = (matchRules.houseLevels?.[ch - 1]?.points) || (ch === 1 ? 10 : ch === 2 ? 15 : 25);
      world.triggerEffect('build', base.x, base.z, { text: `+${pts} 🏠 Nhà bậc ${ch}!` });
      if (isSpectator || idx === myTeam) {
        audio.build(ch);
        showCallout(`🏰 NHÀ BẬC ${ch} HOÀN THÀNH!`, `+${pts} Uy tín · Tăng sức mang cho Thủ lĩnh`, 'good', 3000);
      } else {
        showCallout(`⚠️ Đối thủ lên Nhà bậc ${ch}!`, 'Hãy đẩy nhanh tiến độ hoặc chiếm Tháp để bám đuổi!', 'danger', 2800);
      }
    }
  }

  // 4. Tower ownership flips
  for (let i = 0; i < (st.towers?.length || 0); i++) {
    const pTw = prev.towers?.[i];
    const cTw = st.towers[i];
    if (pTw && cTw && pTw.owner !== cTw.owner && cTw.owner !== null) {
      const isMine = !isSpectator && cTw.owner === myTeam;
      world.triggerEffect('tower', cTw.x, cTw.z, {
        colorHex: TEAM_HEX[cTw.owner],
        color: TEAM_CSS[cTw.owner],
        text: `🗼 ${cTw.name}!`,
      });
      audio.towerCapture(isSpectator ? true : isMine);
      showCallout(
        isMine ? `🗼 ĐÃ CHIẾM ${cTw.name.toUpperCase()}!` : `🗼 ${st.teams[cTw.owner]?.name} chiếm ${cTw.name}`,
        isMine ? '+1 Uy tín mỗi 10 giây — giữ vững nhé!' : 'Điều Phụ tá hoặc Thủ lĩnh ra tranh lại ngay!',
        isMine ? 'good' : 'danger',
        2800
      );
    }
  }

  // 5. Relic spawn at Ancient Shrine
  const shrineIdx = matchNodes.findIndex(n => n.kind === 'relic');
  if (shrineIdx >= 0) {
    const pa = Math.floor(prev.nodes?.[shrineIdx]?.amount || 0);
    const ca = Math.floor(st.nodes?.[shrineIdx]?.amount || 0);
    if (ca > pa) {
      const nd = matchNodes[shrineIdx];
      world.triggerEffect('popup', nd.x, nd.z, { text: '✨ CỔ VẬT MỚI!', color: '#ffe47a', burstColor: 0xffd252 });
      showCallout('✨ CỔ VẬT MỚI TẠI ĐỀN CỔ!', 'Mang về trại nhận ngay +6 Uy tín!', 'good', 2600);
    }
  }

  // 5b. Treasure Chest Forecast & Drop
  if (!prev.chestForecast && st.chestForecast) {
    audio.weatherEvent();
    showCallout('🎁 RƯƠNG BÁU SẮP RƠI!', `Xuất hiện sau ${Math.ceil(st.chestForecast.in)}s — Thủ lĩnh tay không mở được (+12 Uy tín + quà)!`, 'good', 3400);
  }
  const prevChests = (prev.loot || []).filter(p => p.kind === 'chest');
  const curChests = (st.loot || []).filter(p => p.kind === 'chest');
  if (curChests.length > prevChests.length) {
    const nc = curChests[curChests.length - 1];
    audio.deposit(true);
    world.triggerEffect('build', nc.x, nc.z, { text: '🎁 RƯƠNG BÁU ĐÃ RƠI!' });
    showCallout('🎁 RƯƠNG BÁU ĐÃ RƠI!', 'Chạy tới đứng yên cạnh rương 2,5 giây để mở!', 'good', 3000);
  }
  for (const idx of [0, 1]) {
    const ph = prev.units?.find(u => u.team === idx && u.role === 'hero');
    const ch = st.units?.find(u => u.team === idx && u.role === 'hero');
    if (!ph || !ch) continue;
    const pHas = ph.carry?.kind === 'chest' && ph.carry.n > 0;
    const cHas = ch.carry?.kind === 'chest' && ch.carry.n > 0;
    if (!pHas && cHas) {
      audio.deposit(true);
      world.triggerEffect('popup', ch.x, ch.z, { text: '🎁 ĐÃ MỞ RƯƠNG!', color: '#ffe066', burstColor: 0xffd252 });
      const isMine = !isSpectator && idx === myTeam;
      showCallout(
        isMine ? '🎁 BẠN ĐANG VÁC RƯƠNG BÁU!' : `⚠️ ${ch.name} ĐANG VÁC RƯƠNG BÁU!`,
        isMine ? 'Chạy về Trại nhà để nhận +12 Uy tín và quà lớn!' : 'Đặt bẫy hoặc rào cầu chặn đường về trại đối thủ!',
        isMine ? 'good' : 'danger',
        3200
      );
    }
    const pChests = prev.teams?.[idx]?.stats?.chests || 0;
    const cChests = st.teams?.[idx]?.stats?.chests || 0;
    if (cChests > pChests) {
      const b = matchMap.bases[idx];
      world.triggerEffect('build', b.x, b.z, { text: '+12 🎁 RƯƠNG BÁU!' });
      if (isSpectator || idx === myTeam) {
        audio.build(3);
        showCallout('🎁 GIAO RƯƠNG BÁU THÀNH CÔNG!', '+12 Uy tín + quà tặng đặc biệt vào kho!', 'good', 3200);
      }
    }
  }

  // 6. Climax alert (either team within 35 pts of victory)
  if (!climaxAnnounced) {
    const maxScore = Math.max(st.teams?.[0]?.score || 0, st.teams?.[1]?.score || 0);
    if (maxScore >= winGoal - 35 && !st.finished) {
      climaxAnnounced = true;
      audio.weatherEvent();
      showCallout('⚡ GIAI ĐOẠN NƯỚC RÚT!', `Chỉ còn dưới 35 Uy tín nữa là chạm mốc ${winGoal} thắng trận!`, 'danger', 3600);
    }
  }

  // 7. Traps placed & barricades raised
  if (!isSpectator) {
    const prevTraps = (prev.traps || []).filter(t => t.team === myTeam).length;
    const curTraps = (st.traps || []).filter(t => t.team === myTeam).length;
    if (curTraps > prevTraps) audio.trapPlace();
    if ((st.barricades?.length || 0) > (prev.barricades?.length || 0)) audio.barricade();
  }

  // 8. My Hero & Enemy Raid personal feedback
  if (!isSpectator) {
    const pHero = prev.units?.find(u => u.team === myTeam && u.role === 'hero');
    const cHero = st.units?.find(u => u.team === myTeam && u.role === 'hero');
    const myBase = matchMap.bases[myTeam];
    if (pHero && cHero) {
      const pn = pHero.carry?.n || 0;
      const cn = cHero.carry?.n || 0;
      if (cn > pn) {
        const kind = cHero.carry?.kind || 'wood';
        audio.gather(kind);
        world.triggerEffect('gather', cHero.x, cHero.z, { res: kind, text: `+${cn - pn} ${RES_ICONS[kind] || ''}` });
      } else if (pn > 0 && cn === 0 && cHero.down <= 0 && Math.hypot(cHero.x - myBase.x, cHero.z - myBase.z) <= myBase.radius + 2.5) {
        const wasRelic = pHero.carry?.kind === 'relic';
        audio.deposit(wasRelic);
        world.triggerEffect('deposit', myBase.x, myBase.z, {
          isRelic: wasRelic,
          text: wasRelic ? `+${pn * 6} ✨ UY TÍN!` : `📦 +${pn} ${RES_ICONS[pHero.carry?.kind] || ''}`,
        });
      }
      if ((cHero.bitten || 0) > (pHero.bitten || 0)) {
        audio.wolfBite();
        world.triggerEffect('hit', cHero.x, cHero.z, { text: '🐺 SÓI CẮN!' });
      }
      if ((cHero.snared || 0) > (pHero.snared || 0)) {
        audio.trapSnap();
        world.triggerEffect('hit', cHero.x, cHero.z, { text: '⛓ DÍNH BẪY!' });
      }
      if (cHero.down > 0 && !(pHero.down > 0)) {
        audio.wolfBite();
        world.triggerEffect('hit', cHero.x, cHero.z, { text: '☠ GỤC NGÃ!' });
        showCallout('☠ THỦ LĨNH ĐÃ GỤC!', `Hồi sinh sau ${Math.ceil(cHero.down)}s · Đối thủ nhận +10 Uy tín`, 'danger', 3200);
      }
    }

    // Enemy raiding our base!
    const enemyRaiding = (st.units || []).some(u => u.team !== myTeam && u.action === 'raid' && !(u.down > 0));
    if (enemyRaiding && performance.now() - lastRaidCalloutAt > 5500) {
      lastRaidCalloutAt = performance.now();
      audio.raidAlert();
      world.triggerEffect('raid', myBase.x, myBase.z, { text: '🔥 TRẠI BỊ LẺN!' });
      showCallout('🔥 CẢNH BÁO: ĐỐI THỦ LẺN TRẠI!', 'Chạy về Trại nhà hoặc bấm Phụ tá Canh trại ngay!', 'danger', 3200);
    }
  }
}

function updateTacticalGuide(st, team, hero) {
  if (!tacticalTip || isSpectator || !team || !hero) {
    world?.setObjectiveGuide(null);
    return;
  }
  const myBase = matchMap.bases[myTeam];
  const enemyRaiding = (st.units || []).some(u => u.team !== myTeam && u.action === 'raid' && !(u.down > 0));
  const shrineIdx = matchNodes.findIndex(n => n.kind === 'relic');
  const shrineAvail = shrineIdx >= 0 ? Math.floor(st.nodes?.[shrineIdx]?.amount || 0) : 0;
  const activeChest = (st.loot || []).find(p => p.kind === 'chest') || null;
  const chestFc = st.chestForecast || null;
  const cap = UNIT.hero.carry + (team.house || 0);

  let text = '⚔️ Đốn gỗ, chiếm Tháp & săn Cổ vật để chạm mốc Uy tín trước!';
  let cls = '';
  let guide = null;

  if (enemyRaiding) {
    text = '🔥 BÁO ĐỘNG: Đối thủ đang lẻn Trại nhà — quay về đuổi ngay!';
    cls = 'urgent';
    guide = { x: myBase.x, z: myBase.z, colorHex: 0xff4c3b };
  } else if (!team.fireLit && st.night) {
    text = '❄️ Lửa trại đã tắt trong đêm! Mang gỗ về trại để thắp lại ngay!';
    cls = 'urgent';
    guide = { x: myBase.x, z: myBase.z, colorHex: 0xff9b42 };
  } else if (hero.health <= 32 || hero.food <= 22 || hero.water <= 22 || hero.warmth <= 25) {
    text = '⚠️ Thủ lĩnh đang yếu/đói/lạnh — về Trại hồi sức ngay tránh mất mạng!';
    cls = 'urgent';
    guide = { x: myBase.x, z: myBase.z, colorHex: 0xff7050 };
  } else if (hero.action === 'open') {
    text = '🔓 Đang mở Rương báu… giữ đứng yên 2,5 giây để mở xong!';
    cls = 'ready';
  } else if (hero.carry?.kind === 'chest' && hero.carry.n > 0) {
    text = '🎁 Đang vác Rương báu! Chạy về Trại nhà nhận +12 Uy tín + quà (đi chậm 15%)!';
    cls = 'ready';
    guide = { x: myBase.x, z: myBase.z, colorHex: 0xffe066 };
  } else if (activeChest && Math.hypot(hero.x - activeChest.x, hero.z - activeChest.z) <= 10) {
    text = (hero.carry?.n || 0) > 0
      ? '🎁 Đang cầm đồ khác — cất đồ ở Trại rồi quay lại mở Rương báu!'
      : '🎁 Đứng yên cạnh Rương báu để mở (2,5 giây · +12 Uy tín + quà)!';
    cls = 'ready';
    guide = (hero.carry?.n || 0) > 0
      ? { x: myBase.x, z: myBase.z, colorHex: 0x57f0cf }
      : { x: activeChest.x, z: activeChest.z, colorHex: 0xffe066 };
  } else if (st.canBuild?.[myTeam]) {
    text = `🏠 ĐÃ ĐỦ ĐỒ XÂY NHÀ BẬC ${team.house + 1} — Bấm phím [B] nhận ngay Uy tín!`;
    cls = 'ready';
    guide = { x: myBase.x, z: myBase.z, colorHex: 0xffe478 };
  } else if (activeChest) {
    text = '🎁 Rương báu đang trên bản đồ! Chạy tới đứng yên cạnh rương để mở (+12 Uy tín)!';
    cls = 'ready';
    guide = { x: activeChest.x, z: activeChest.z, colorHex: 0xffe066 };
  } else if (chestFc) {
    text = `🎁 Rương báu sắp rơi sau ${Math.ceil(chestFc.in)}s — chuẩn bị tay không ra đón!`;
    cls = 'ready';
    guide = { x: chestFc.x, z: chestFc.z, colorHex: 0xffe066 };
  } else if (hero.carry?.kind === 'relic' && hero.carry.n > 0) {
    text = `✨ Đang ôm ${hero.carry.n} Cổ vật — chạy thẳng về Trại nhận +${hero.carry.n * 6} Uy tín!`;
    cls = 'ready';
    guide = { x: myBase.x, z: myBase.z, colorHex: 0xffd252 };
  } else if ((hero.carry?.n || 0) >= cap) {
    text = '🎒 Túi đã đầy — mang về Trại cất kho để không phí chuyến!';
    cls = 'ready';
    guide = { x: myBase.x, z: myBase.z, colorHex: 0x57f0cf };
  } else if (shrineAvail > 0) {
    text = `✨ Đền Cổ giữa bản đồ đang có ${shrineAvail} Cổ vật (+6 Uy tín/viên)!`;
    cls = 'ready';
    guide = { x: 0, z: 0, colorHex: 0xffd252 };
  } else {
    const enemyTower = (st.towers || []).find(t => t.owner !== myTeam);
    if (enemyTower && (st.elapsed || 0) >= 80) {
      text = `🗼 Tranh ${enemyTower.name} để cộng Uy tín liên tục mỗi 10 giây!`;
      guide = { x: enemyTower.x, z: enemyTower.z, colorHex: TEAM_HEX[myTeam] };
    }
  }

  tacticalTip.textContent = text;
  tacticalTip.classList.toggle('urgent', cls === 'urgent');
  tacticalTip.classList.toggle('ready', cls === 'ready');
  world?.setObjectiveGuide(guide);

  const inDanger = enemyRaiding || hero.health <= 32 || (hero.bitten || 0) > 0 || (hero.snared || 0) > 0 || (!team.fireLit && st.night);
  dangerVignette?.classList.toggle('active', Boolean(inDanger && !(hero.down > 0)));
}

function updateHud(st) {
  if (!st) return;
  processStateTransitions(prevHudState, st);
  prevHudState = st;
  const winGoal = matchRules.winPoints || WIN_POINTS;

  // Teams & Scoreboard
  for (const idx of [0, 1]) {
    const t = st.teams[idx];
    if (!t) continue;
    const isMe = !isSpectator && idx === myTeam;
    $(`#t${idx}-name`).textContent = isMe ? `${t.name} (Bạn)` : t.name;
    $(`#t${idx}-score`).textContent = String(t.score);
    $(`#t${idx}-house`).textContent = String(t.house);
    $(`#t${idx}-bar`).style.width = `${Math.min(100, (t.score / winGoal) * 100)}%`;
    const cardEl = $(`#t${idx}-card`);
    if (t.card && CARDS?.[t.card]) {
      cardEl.textContent = CARDS[t.card].name;
      cardEl.hidden = false;
    } else {
      cardEl.hidden = true;
    }
  }

  $('#clock-time').textContent = fmtClock(st.timeLeft);
  $('#clock-day').textContent = `Ngày ${st.day}/3 · ${st.night ? '🌙 Đêm lạnh' : '☀️ Ban ngày'}`;

  // Weather Event / Forecast Banner & Treasure Chest Banner
  if (st.event) {
    const ic = EVENT_ICONS[st.event.type] || '⚠️';
    eventBanner.textContent = `${ic} ${st.event.name} · còn ${Math.ceil(st.event.remaining)}s`;
    eventBanner.classList.remove('forecast');
    eventBanner.hidden = false;
  } else if (st.forecast) {
    const ic = EVENT_ICONS[st.forecast.type] || '⚠️';
    eventBanner.textContent = `${ic} Sắp có ${st.forecast.name} sau ${Math.ceil(st.forecast.in)}s`;
    eventBanner.classList.add('forecast');
    eventBanner.hidden = false;
  } else {
    eventBanner.hidden = true;
  }
  if (chestBanner) {
    const chestCarrier = (st.units || []).find(u => u.carry?.kind === 'chest' && u.carry.n > 0 && !(u.down > 0));
    const groundChest = (st.loot || []).find(p => p.kind === 'chest');
    if (st.chestForecast) {
      const br = (matchMap.bridges || []).reduce((best, b) => (!best || Math.abs(b.z - st.chestForecast.z) < Math.abs(best.z - st.chestForecast.z) ? b : best), null);
      chestBanner.textContent = `🎁 Rương báu sắp rơi ở ${br?.name || 'giữa bản đồ'} sau ${Math.ceil(st.chestForecast.in)}s!`;
      chestBanner.hidden = false;
    } else if (chestCarrier) {
      chestBanner.textContent = `🎁 ${chestCarrier.name} đang vác Rương báu về trại!`;
      chestBanner.hidden = false;
    } else if (groundChest) {
      chestBanner.textContent = `🎁 Rương báu đã rơi! Đứng yên cạnh rương 2,5s để mở (+12 Uy tín)`;
      chestBanner.hidden = false;
    } else {
      chestBanner.hidden = true;
    }
    chestBanner.classList.toggle('shifted', !eventBanner.hidden);
  }
  fpvCompass.classList.toggle('shifted', !eventBanner.hidden || (chestBanner && !chestBanner.hidden));

  // Spectator / Replay Bottom Bar
  if (isSpectator) {
    const parts = [0, 1].map(idx => {
      const t = st.teams[idx];
      const h = st.units?.find(u => u.team === idx && u.role === 'hero');
      const lives = '❤️'.repeat(Math.max(0, h?.lives ?? 0));
      const dot = idx === 0 ? '🟢' : '🟠';
      return `${dot} ${t.name}: 💧${t.stock.water || 0} 🍎${t.stock.food || 0} 🪵${t.stock.wood || 0} 🌾${t.stock.reeds || 0} ✨${t.stock.relic || 0} ${lives}`;
    });
    watchTeamsInfo.textContent = parts.join('   |   ');
    const entries = (st.log || []).slice(0, 3);
    watchLog.replaceChildren(...entries.map(line => {
      const d = document.createElement('div');
      d.textContent = line;
      return d;
    }));
    return;
  }

  // My Team Stock & Build Button
  const team = st.teams[myTeam];
  if (team) {
    $('#st-water').textContent = String(team.stock.water || 0);
    $('#st-food').textContent = String(team.stock.food || 0);
    $('#st-wood').textContent = String(team.stock.wood || 0);
    $('#st-reeds').textContent = String(team.stock.reeds || 0);
    $('#st-relic').textContent = String(team.stock.relic || 0);

    const levels = matchRules.houseLevels || HOUSE_LEVELS;
    const nextLvl = levels[team.house];
    const ready = Boolean(st.canBuild?.[myTeam]);
    if (!nextLvl) {
      buildBtn.textContent = '🏰 Nhà đã tối đa (3/3)';
      buildBtn.disabled = true;
      buildBtn.classList.remove('ready');
    } else {
      buildBtn.textContent = `🏠 Xây nhà bậc ${team.house + 1} (${fmtCost(nextLvl.cost)}) [B]`;
      buildBtn.disabled = !ready;
      buildBtn.classList.toggle('ready', ready);
    }

    // Tactical buttons (Trap & Barricade) — only shown when state includes trap/barricade support
    const hasTactics = Array.isArray(st.traps) || Array.isArray(st.barricades);
    trapBtn.hidden = !hasTactics;
    barricadeBtn.hidden = !hasTactics;
    if (hasTactics) {
      const tCost = trapCost(st, myTeam);
      const myTraps = (st.traps || []).filter(tr => tr.team === myTeam).length;
      trapBtn.textContent = `🪤 Bẫy ${myTraps}/3 (${tCost}🪵) [F]`;
      trapBtn.disabled = (team.stock.wood || 0) < tCost || myTraps >= 3;

      const bCost = barricadeCost(st, myTeam);
      const cd = Math.ceil(team.barricadeCd || 0);
      barricadeBtn.textContent = cd > 0 ? `🚧 Rào cầu (${cd}s)` : `🚧 Rào cầu (${bCost}🪵) [R]`;
      barricadeBtn.disabled = cd > 0 || (team.stock.wood || 0) < bCost;
    }
  }

  // Hero Vitals
  const hero = st.units.find(u => u.team === myTeam && u.role === 'hero');
  if (hero) {
    $('#hero-title').textContent = `★ ${hero.name}`;
    const lives = Math.max(0, hero.lives ?? 0);
    $('#hero-lives').textContent = '❤️'.repeat(lives) + '🖤'.repeat(Math.max(0, 3 - lives));
    setVital('hp', hero.health);
    setVital('food', hero.food);
    setVital('water', hero.water);
    setVital('warm', hero.warmth);

    const cap = UNIT.hero.carry + (team?.house || 0);
    const carryEl = $('#hero-carry');
    if (hero.carry?.n > 0) {
      carryEl.textContent = `🎒 ${RES_ICONS[hero.carry.kind] || ''} ${hero.carry.n}/${cap} ${RES_VI[hero.carry.kind] || ''}`;
    } else {
      carryEl.textContent = `🎒 Trống (0/${cap})`;
    }

    const badge = $('#hero-state');
    let label = ACTION_VI[hero.action] || hero.action;
    let danger = false;
    if (hero.down > 0) { label = `☠ Hồi sinh ${Math.ceil(hero.down)}s`; danger = true; }
    else if (hero.snared > 0) { label = `⛓ Dính bẫy (${Math.ceil(hero.snared)}s)`; danger = true; }
    else if (hero.bitten > 0) { label = `🐺 Bị sói cắn!`; danger = true; }
    else if (!team?.fireLit && st.night) { label = '❄ Lửa trại tắt!'; danger = true; }
    badge.textContent = label;
    badge.classList.toggle('danger', danger);
    heroAutoEnabled = Boolean(hero.aiAuto);
    heroHelpersEnabled = Boolean(hero.aiHelpers);
    syncHeroAutoUi(hero.aiGoal || null);
    updateTacticalGuide(st, team, hero);
  }

  // 2 Helpers
  for (const slot of [1, 2]) {
    const h = st.units.find(u => u.team === myTeam && u.slot === slot);
    if (!h) continue;
    $(`#h${slot}-name`).textContent = h.name;
    const carryTxt = h.carry?.n > 0 ? ` · ${RES_ICONS[h.carry.kind] || ''}${h.carry.n}` : '';
    const autoTaskTxt = h.order === 'auto' && h.task && h.task !== 'auto'
      ? `🧠 ${ORDER_LABELS[h.task] || h.task} · `
      : '';
    const statTxt = h.down > 0
      ? `☠ Hồi sinh ${Math.ceil(h.down)}s`
      : `${autoTaskTxt}Sức ${Math.round(h.health)}${carryTxt}`;
    $(`#h${slot}-stat`).textContent = statTxt;
    for (const btn of $(`#h${slot}-orders`).querySelectorAll('.order-btn')) {
      btn.classList.toggle('active', btn.dataset.order === h.order);
    }
  }

  // Mini Log (top 6)
  const logBox = $('#mini-log');
  const entries = (st.log || []).slice(0, 6);
  logBox.replaceChildren(...entries.map(line => {
    const d = document.createElement('div');
    d.textContent = line;
    return d;
  }));
}

function renderEndAwards(awardsList, st) {
  if (!endAwardsEl) return;
  const list = awardsList || st?.awards || null;
  const hasAny = Array.isArray(list) && ((list[0]?.length || 0) > 0 || (list[1]?.length || 0) > 0);
  endAwardsEl.hidden = !hasAny;
  if (!hasAny) return;
  const t0 = st?.teams?.[0], t1 = st?.teams?.[1];
  if (endAwH0) endAwH0.textContent = `🏅 ${t0?.name || 'Đội Đông'}`;
  if (endAwH1) endAwH1.textContent = `🏅 ${t1?.name || 'Đội Tây'}`;
  const fillCol = (el, items) => {
    if (!el) return;
    if (!items || !items.length) {
      const sp = document.createElement('span');
      sp.style.cssText = 'font-size:11px;color:#8fa695';
      sp.textContent = 'Chưa có danh hiệu';
      el.replaceChildren(sp);
      return;
    }
    el.replaceChildren(...items.map(a => {
      const chip = document.createElement('span');
      chip.className = 'award-chip';
      chip.title = a.desc || a.name;
      chip.textContent = `${AWARD_ICONS[a.id] || '🏅'} ${a.name}`;
      return chip;
    }));
  };
  fillCol(endAw0, list[0]);
  fillCol(endAw1, list[1]);
}

function updateEndExtras() {
  watchReplayBtn.hidden = !lastReplayId;
  const change = !isSpectator && lastEloChanges ? lastEloChanges[myTeam] : null;
  if (change) {
    const sign = change.delta >= 0 ? '+' : '';
    endElo.textContent = `🏆 Elo của bạn: ${change.elo} (${sign}${change.delta})`;
    endElo.hidden = false;
  } else {
    endElo.hidden = true;
  }
  const prog = !isSpectator && lastProgress ? lastProgress[myTeam] : null;
  if (endProgressBox && prog) {
    endProgressBox.hidden = false;
    endProgressBox.classList.toggle('levelup', Boolean(prog.leveledUp));
    endRankLine.textContent = `🎖 Cấp ${prog.level} · ${prog.rank}`;
    endLevelupTag.hidden = !prog.leveledUp;
    if (prog.leveledUp) {
      endLevelupTag.textContent = `🎉 LÊN CẤP: ${prog.rank}!`;
      audio.build(3);
    }
    endXpGain.textContent = `+${prog.xpGained} kinh nghiệm`;
    const span = Math.max(1, (prog.nextLevelXp || prog.xp) - (prog.levelXp || 0));
    const pct = prog.nextLevelXp && prog.nextLevelXp > prog.levelXp
      ? Math.max(4, Math.min(100, Math.round(((prog.xp - prog.levelXp) / span) * 100)))
      : 100;
    endXpFill.style.width = '0%';
    requestAnimationFrame(() => { endXpFill.style.width = `${pct}%`; });
    endXpNums.textContent = prog.nextLevelXp && prog.nextLevelXp > prog.levelXp
      ? `${prog.xp} / ${prog.nextLevelXp} kinh nghiệm`
      : `${prog.xp} kinh nghiệm (Cấp tối đa)`;
    endStreakLine.textContent = prog.streak >= 2
      ? `🔥 Chuỗi thắng: ${prog.streak} (Kỷ lục: ${prog.bestStreak || prog.streak})`
      : prog.bestStreak >= 2 ? `Kỷ lục chuỗi thắng: ${prog.bestStreak}` : '';
  } else if (endProgressBox) {
    endProgressBox.hidden = true;
  }
  renderEndAwards(lastAwards, latestState);

  const learned = !isSpectator && lastHeroBrainLearned ? lastHeroBrainLearned[myTeam] : null;
  if (learned && (learned.decisions > 0 || learned.helperCommands > 0 || learned.imitations > 0 || learned.feedbacks > 0 || learned.lossLessons > 0 || learned.lesson)) {
    const parts = [];
    if (learned.decisions > 0) parts.push(`${learned.decisions} nước Thủ lĩnh`);
    if (learned.helperCommands > 0) parts.push(`${learned.helperCommands} lệnh điều Phụ tá`);
    if (learned.imitations > 0) parts.push(`${learned.imitations} mẫu học theo bạn`);
    if (learned.feedbacks > 0) parts.push(`${learned.feedbacks} Khen/Nhắc`);
    if (learned.lossLessons > 0) parts.push(`${learned.lossLessons} bài học sửa sai`);
    const summaryPrefix = parts.length ? `🧠 Não Quản lý đã ghi nhớ: ${parts.join(' · ')}` : '🧠 Não Quản lý đã cập nhật kinh nghiệm trận này';
    endBrainNote.textContent = learned.lesson ? `${summaryPrefix} — ${learned.lesson}` : summaryPrefix;
    endBrainNote.hidden = false;
  } else {
    endBrainNote.hidden = true;
  }
}

// ---- End Match Screen ----
function showEndScreen(st) {
  endShown = true;
  stopMovement();
  if (document.pointerLockElement === canvas) document.exitPointerLock?.();

  const won = !isSpectator && st.winner === myTeam;
  const draw = st.winner === 'draw';
  if (!isSpectator) {
    if (won) audio.victory();
    else if (!draw) audio.defeat();
  }
  if (isSpectator) {
    endBadge.textContent = draw ? '🤝' : '🏁';
    endTitle.textContent = draw
      ? 'Trận đấu Hoà!'
      : `${st.teams[st.winner]?.name || 'Đội thắng'} chiến thắng!`;
  } else {
    endBadge.textContent = draw ? '🤝' : won ? '🏆' : '🛡';
    endTitle.textContent = draw ? 'Trận đấu Hoà!' : won ? 'Chiến thắng!' : 'Thất bại';
  }
  endReason.textContent = st.reason || '';

  const t0 = st.teams[0], t1 = st.teams[1];
  endH0.textContent = !isSpectator && myTeam === 0 ? `${t0.name} (Bạn)` : t0.name;
  endH1.textContent = !isSpectator && myTeam === 1 ? `${t1.name} (Bạn)` : t1.name;
  endH0.style.color = TEAM_CSS[0];
  endH1.style.color = TEAM_CSS[1];

  const rows = [
    ['Uy tín', t0.score, t1.score],
    ['Nhà đã xây', `${t0.house}/3`, `${t1.house}/3`],
    ['Rương báu mở', t0.stats?.chests || 0, t1.stats?.chests || 0],
    ['Cổ vật dâng', t0.stats?.relics || 0, t1.stats?.relics || 0],
    ['Điểm tháp canh', t0.stats?.towerPoints || 0, t1.stats?.towerPoints || 0],
    ['Lần lẻn trại', t0.stats?.raids || 0, t1.stats?.raids || 0],
    ['Thủ lĩnh gục', t0.stats?.downs || 0, t1.stats?.downs || 0],
  ];
  endTbody.replaceChildren(...rows.map(([k, a, b]) => {
    const tr = document.createElement('tr');
    for (const v of [k, a, b]) {
      const td = document.createElement('td');
      td.textContent = String(v);
      tr.appendChild(td);
    }
    return tr;
  }));
  updateEndExtras();
  endOverlay.hidden = false;
}

// ---- Minimap 2D ----
const mmCtx = minimapCanvas.getContext('2d');
function drawMinimap(st) {
  if (!st || !world) return;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  const cx = w / 2, cy = h / 2;
  const scale = (w * 0.45) / matchMap.radius;
  const toX = x => cx + x * scale;
  const toY = z => cy + z * scale;

  mmCtx.clearRect(0, 0, w, h);

  // Valley disc
  mmCtx.save();
  mmCtx.beginPath();
  mmCtx.arc(cx, cy, matchMap.radius * scale, 0, Math.PI * 2);
  mmCtx.fillStyle = st.night ? '#162520' : '#263d31';
  mmCtx.fill();
  mmCtx.lineWidth = 2;
  mmCtx.strokeStyle = 'rgba(220, 212, 174, 0.35)';
  mmCtx.stroke();
  mmCtx.clip();

  // Central river
  const rw = matchMap.river.halfWidth * 2 * scale;
  mmCtx.fillStyle = '#256c8a';
  mmCtx.fillRect(cx - rw / 2, 0, rw, h);

  // 3 Bridges + Barricades
  for (const b of matchMap.bridges) {
    const bx = cx - (rw / 2 + 3);
    const by = toY(b.z - b.halfLength);
    const bh = b.halfLength * 2 * scale;
    mmCtx.fillStyle = '#9c734b';
    mmCtx.fillRect(bx, by, rw + 6, bh);
    const bar = (st.barricades || []).find(x => x.bridge === b.id);
    if (bar) {
      mmCtx.strokeStyle = TEAM_CSS[bar.team] || '#ff6644';
      mmCtx.lineWidth = 3;
      mmCtx.beginPath();
      mmCtx.moveTo(bx - 1, toY(b.z));
      mmCtx.lineTo(bx + rw + 7, toY(b.z));
      mmCtx.stroke();
    }
  }

  // Rocks
  mmCtx.fillStyle = '#5e6660';
  for (const r of matchMap.rocks) {
    mmCtx.beginPath();
    mmCtx.arc(toX(r.x), toY(r.z), r.r * scale, 0, Math.PI * 2);
    mmCtx.fill();
  }

  // 2 Bases
  matchMap.bases.forEach((b, idx) => {
    mmCtx.beginPath();
    mmCtx.arc(toX(b.x), toY(b.z), b.radius * scale, 0, Math.PI * 2);
    mmCtx.fillStyle = idx === 0 ? 'rgba(70,226,194,0.22)' : 'rgba(255,139,98,0.22)';
    mmCtx.fill();
    mmCtx.lineWidth = 1.6;
    mmCtx.strokeStyle = TEAM_CSS[idx];
    mmCtx.stroke();
  });

  // 13 Resource Nodes
  for (let i = 0; i < matchNodes.length; i++) {
    const nd = matchNodes[i];
    const sn = st.nodes[i];
    const avail = (sn?.amount ?? 1) >= 1;
    mmCtx.beginPath();
    mmCtx.arc(toX(nd.x), toY(nd.z), nd.kind === 'relic' ? 5 : 3.2, 0, Math.PI * 2);
    const col = { water: '#54c6eb', food: '#f07154', wood: '#a37141', reeds: '#9ac758', relic: '#ffd252' }[nd.kind] || '#fff';
    mmCtx.fillStyle = avail ? col : 'rgba(140,150,145,0.35)';
    mmCtx.fill();
  }

  // 2 Watchtowers
  for (const tw of st.towers || []) {
    const col = tw.owner === 0 ? TEAM_CSS[0] : tw.owner === 1 ? TEAM_CSS[1] : '#e4dec6';
    mmCtx.beginPath();
    mmCtx.arc(toX(tw.x), toY(tw.z), 5.5, 0, Math.PI * 2);
    mmCtx.fillStyle = col;
    mmCtx.fill();
    mmCtx.lineWidth = 1.5;
    mmCtx.strokeStyle = '#111a16';
    mmCtx.stroke();
  }

  // Visible Traps
  for (const tr of st.traps || []) {
    if (!isSpectator && !st.finished && tr.team !== myTeam) continue;
    mmCtx.fillStyle = TEAM_CSS[tr.team] || '#ffe56e';
    mmCtx.fillRect(toX(tr.x) - 2, toY(tr.z) - 2, 4, 4);
  }

  // Treasure Chest Forecast pulse on minimap
  if (st.chestForecast) {
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.01);
    const fx = toX(st.chestForecast.x);
    const fy = toY(st.chestForecast.z);
    mmCtx.beginPath();
    mmCtx.arc(fx, fy, 6 + pulse * 5, 0, Math.PI * 2);
    mmCtx.strokeStyle = '#ffe066';
    mmCtx.lineWidth = 2;
    mmCtx.stroke();
    mmCtx.fillStyle = 'rgba(255, 224, 102, 0.32)';
    mmCtx.fill();
  }

  // Dropped Loot & Blinking Treasure Chests
  const blink = 0.5 + 0.5 * Math.sin(performance.now() * 0.012);
  for (const p of st.loot || []) {
    if (p.kind === 'chest') {
      const px = toX(p.x), py = toY(p.z);
      mmCtx.beginPath();
      mmCtx.arc(px, py, 6.5 + blink * 3.5, 0, Math.PI * 2);
      mmCtx.strokeStyle = `rgba(255, 224, 102, ${0.45 + blink * 0.5})`;
      mmCtx.lineWidth = 2;
      mmCtx.stroke();
      mmCtx.fillStyle = '#ffd84d';
      mmCtx.save();
      mmCtx.translate(px, py);
      mmCtx.rotate(Math.PI / 4);
      mmCtx.fillRect(-4, -4, 8, 8);
      mmCtx.restore();
    } else {
      mmCtx.fillStyle = '#ffe27a';
      mmCtx.beginPath();
      mmCtx.arc(toX(p.x), toY(p.z), 2.3, 0, Math.PI * 2);
      mmCtx.fill();
    }
  }

  // Wolves
  for (const wv of st.wolves || []) {
    mmCtx.fillStyle = '#ff4b4b';
    mmCtx.beginPath();
    mmCtx.arc(toX(wv.x), toY(wv.z), 3.2, 0, Math.PI * 2);
    mmCtx.fill();
  }

  // FPV view cone
  const view = world.getHeroView();
  if (view) {
    const hx = toX(view.x), hy = toY(view.z);
    if (view.firstPerson) {
      mmCtx.beginPath();
      mmCtx.moveTo(hx, hy);
      mmCtx.arc(hx, hy, 26, view.lookAngle - 0.55, view.lookAngle + 0.55);
      mmCtx.closePath();
      mmCtx.fillStyle = 'rgba(255, 240, 178, 0.22)';
      mmCtx.fill();
    }
  }

  // 6 Units (respect fog-of-war visibility for enemy units)
  for (const u of st.units || []) {
    if (u.down > 0) continue;
    if (!world.isEnemyVisible(st, u)) continue;
    const isMyHero = !isSpectator && u.team === myTeam && u.role === 'hero';
    const ux = isMyHero && view ? view.x : u.x;
    const uz = isMyHero && view ? view.z : u.z;
    mmCtx.beginPath();
    mmCtx.arc(toX(ux), toY(uz), u.role === 'hero' ? 4.8 : 3.2, 0, Math.PI * 2);
    mmCtx.fillStyle = isMyHero ? '#fff9d6' : TEAM_CSS[u.team];
    mmCtx.fill();
    mmCtx.lineWidth = isMyHero ? 2 : 1.2;
    mmCtx.strokeStyle = isMyHero ? TEAM_CSS[myTeam] : '#0e1713';
    mmCtx.stroke();
    if (u.carry?.kind === 'chest' && u.carry.n > 0) {
      mmCtx.beginPath();
      mmCtx.arc(toX(ux), toY(uz), 8.5, 0, Math.PI * 2);
      mmCtx.strokeStyle = '#ffe066';
      mmCtx.lineWidth = 2;
      mmCtx.stroke();
    }
  }

  mmCtx.restore();
}

// ---- FPV Compass ----
const cpCtx = fpvCompassCanvas.getContext('2d');
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function drawCompass(st) {
  if (!world || !st || fpvCompass.hidden) return;
  const view = world.getHeroView();
  const w = fpvCompassCanvas.width;
  const h = fpvCompassCanvas.height;
  const cx = w / 2;
  const span = 1.65; // radians half-width shown

  cpCtx.clearRect(0, 0, w, h);

  // Cardinal directions: in map (x, z), lookAngle = atan2(dz, dx):
  // 0 = +X (Tây Nắng / Phải), PI/2 = +Z (Nam), -PI/2 = -Z (Bắc), PI = -X (Đông Sương / Trái)
  const marks = [
    { a: -Math.PI / 2, label: 'B', color: '#ffe5a8' },
    { a: 0, label: 'T', color: '#ffab88' },
    { a: Math.PI / 2, label: 'N', color: '#ffe5a8' },
    { a: Math.PI, label: 'Đ', color: '#70edd2' },
  ];
  cpCtx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  cpCtx.textAlign = 'center';
  cpCtx.textBaseline = 'middle';
  for (const m of marks) {
    const diff = wrapAngle(m.a - view.lookAngle);
    if (Math.abs(diff) > span) continue;
    const x = cx + (diff / span) * (w * 0.45);
    cpCtx.fillStyle = m.color;
    cpCtx.fillText(m.label, x, 11);
  }

  // Key landmarks: Shrine, 2 Towers, Own Base, Enemy Base
  const pois = [
    { x: 0, z: 0, icon: '✨', color: '#ffd252' },
    { x: 0, z: -24, icon: '🗼', color: '#e6e0c8' },
    { x: 0, z: 24, icon: '🗼', color: '#e6e0c8' },
    { x: matchMap.bases[myTeam].x, z: matchMap.bases[myTeam].z, icon: '🏠', color: TEAM_CSS[myTeam] },
    { x: matchMap.bases[1 - myTeam].x, z: matchMap.bases[1 - myTeam].z, icon: '⚔', color: TEAM_CSS[1 - myTeam] },
  ];
  const activeChestPoi = (st.loot || []).find(p => p.kind === 'chest') || st.chestForecast;
  if (activeChestPoi) pois.push({ x: activeChestPoi.x, z: activeChestPoi.z, icon: '🎁', color: '#ffe066' });
  cpCtx.font = '12px "Segoe UI Emoji", "Segoe UI", sans-serif';
  for (const p of pois) {
    const dist = Math.hypot(p.x - view.x, p.z - view.z);
    if (dist < 2.2) continue;
    const ang = Math.atan2(p.z - view.z, p.x - view.x);
    const diff = wrapAngle(ang - view.lookAngle);
    if (Math.abs(diff) > span) continue;
    const x = cx + (diff / span) * (w * 0.45);
    cpCtx.fillStyle = p.color;
    cpCtx.fillText(p.icon, x, 23);
  }

  // Center tick
  cpCtx.fillStyle = '#fff8de';
  cpCtx.fillRect(cx - 1, 0, 2, 6);

  const locked = document.pointerLockElement === canvas;
  fpvCaption.textContent = locked
    ? 'Di chuyển chuột để nhìn · ESC thả chuột · V về trên cao'
    : 'Bấm vào màn hình để khoá chuột nhìn xung quanh (hoặc kéo chuột)';
}

// ---- Main Render & Input Loop ----
function loop(now) {
  rafId = requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) / 1000));
  lastFrameMs = now;
  if (!world || !latestState) return;

  // Camera Q/E rotation
  const turn = (heldKeys.has('KeyE') ? 1 : 0) - (heldKeys.has('KeyQ') ? 1 : 0);
  if (turn) world.turnCamera(turn, dt);

  // Replay Playback Step
  if (replayData && replayPlaying) {
    const hz = replayData.hz || 2;
    const prevIdx = Math.floor(replayCursor);
    replayCursor += dt * hz * REPLAY_SPEEDS[replaySpeedIdx];
    if (replayCursor >= replayData.frames.length - 1) {
      replayCursor = replayData.frames.length - 1;
      replayPlaying = false;
      rpPlayBtn.textContent = '▶ Phát lại';
    }
    const nextIdx = Math.floor(replayCursor);
    if (nextIdx !== prevIdx) applyReplayFrame(nextIdx);
  }

  // Movement WASD / Arrows / Touch
  const fwd = (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') || heldDirs.has('up') ? 1 : 0)
    - (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') || heldDirs.has('down') ? 1 : 0);
  const right = (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') || heldDirs.has('right') ? 1 : 0)
    - (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') || heldDirs.has('left') ? 1 : 0);

  if (isSpectator) {
    const pan = world.controlsToWorldInput(fwd, right);
    world.panSpectator(pan.mx, pan.mz, dt);
  } else {
    const { mx, mz } = endShown ? { mx: 0, mz: 0 } : world.controlsToWorldInput(fwd, right);
    world.setMoveInput(mx, mz);

    // Send input to server when changed (throttled ~20 Hz; zero sent immediately!)
    const stopping = mx === 0 && mz === 0 && (lastSentMx !== 0 || lastSentMz !== 0);
    const changed = Math.hypot(mx - lastSentMx, mz - lastSentMz) > 0.04;
    if (!endShown && (!heroAutoEnabled || Math.hypot(mx, mz) > 0.1) && (stopping || (changed && now - lastInputSendMs >= 50))) {
      lastSentMx = mx;
      lastSentMz = mz;
      lastInputSendMs = now;
      sendJson({ t: 'input', mx: Math.round(mx * 1000) / 1000, mz: Math.round(mz * 1000) / 1000 });
    }
  }

  world.render(latestState, dt);
  drawMinimap(latestState);
  if (world.isFirstPerson()) drawCompass(latestState);
}

// ---- Boot ----
buildCardPicker();
checkLogin();
