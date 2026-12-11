// Giao diện Bạn bè dùng chung cho Menu chính, Làng, Đấu Trường và Đấu Làng.
// Gọi GET /api/friends?at=<place> định kỳ (~10s, hoặc ~2.5s khi có lời mời đang chờ)
// để vừa báo online vừa cập nhật danh sách bạn, lời mời kết bạn và lời mời vào trận.

const STYLE_ID = 'mindstead-friends-ui-style';
const PENDING_INVITE_KEY = 'mindstead_pending_friend_invite';
const ACCEPTED_INVITE_KEY = 'mindstead_accepted_friend_invite';
const POLL_NORMAL_MS = 10_000;
const POLL_FAST_MS = 2_500;
const POLL_HIDDEN_MS = 15_000;

const ARENA_MAP_LIST = [
  { id: 'san-dinh', name: '🏯 Sân Đình' },
  { id: 'loi-dai-gio', name: '🌬️ Lôi Đài Gió' },
];
const ARENA_MAP_NAMES = Object.fromEntries(ARENA_MAP_LIST.map(m => [m.id, m.name]));

const PLACE_ICONS = {
  'arena-match': '⚔️',
  'duel-match': '🏰',
  arena: '🥊',
  duel: '⚔️',
  village: '🏡',
  menu: '',
};

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtCountdown(expiresAt, now = Date.now()) {
  const sec = Math.max(0, Math.ceil((Number(expiresAt) - now) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function readStorageJson(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorageJson(key, value) {
  try {
    if (value == null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch { /* ignore */ }
}

/** Đọc lời mời mình vừa gửi (người mời) khớp mã phòng, nếu còn hạn gần đây. */
export function readPendingSentInvite(code) {
  const saved = readStorageJson(PENDING_INVITE_KEY);
  if (!saved || !code) return null;
  if (String(saved.code || '').toUpperCase() !== String(code).toUpperCase()) return null;
  if (saved.expiresAt && Date.now() > Number(saved.expiresAt) + 60_000) {
    writeStorageJson(PENDING_INVITE_KEY, null);
    return null;
  }
  return saved;
}

export function clearPendingSentInvite() {
  writeStorageJson(PENDING_INVITE_KEY, null);
}

/** Đọc lời mời mình vừa bấm "Vào" (người được mời) khớp mã phòng. */
export function readAcceptedFriendInvite(code) {
  const saved = readStorageJson(ACCEPTED_INVITE_KEY);
  if (!saved || !code) return null;
  if (String(saved.code || '').toUpperCase() !== String(code).toUpperCase()) return null;
  if (saved.at && Date.now() - Number(saved.at) > 5 * 60_000) {
    writeStorageJson(ACCEPTED_INVITE_KEY, null);
    return null;
  }
  return saved;
}

export function clearAcceptedFriendInvite() {
  writeStorageJson(ACCEPTED_INVITE_KEY, null);
}

export function arenaMapLabel(mapId) {
  return ARENA_MAP_NAMES[mapId] || '🏯 Sân Đình';
}

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .fr-trigger-btn {
      position: relative;
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 6px 12px; min-height: 34px; border-radius: 10px;
      border: 1px solid rgba(114, 186, 158, 0.45);
      background: rgba(24, 44, 36, 0.9);
      color: #eef5ec; font: 600 13px/1.1 "Segoe UI", system-ui, sans-serif;
      cursor: pointer; white-space: nowrap;
      transition: background 0.14s, border-color 0.14s, transform 0.08s;
    }
    .fr-trigger-btn:hover {
      background: rgba(36, 66, 54, 0.96);
      border-color: rgba(110, 240, 206, 0.72);
    }
    .fr-trigger-btn:active { transform: scale(0.98); }
    .fr-badge {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px;
      background: #e8483c; color: #fff;
      font-size: 11px; font-weight: 800; line-height: 1;
      box-shadow: 0 0 0 2px rgba(14, 24, 20, 0.92);
    }
    .fr-badge[hidden] { display: none; }
    .fr-online-pip {
      width: 7px; height: 7px; border-radius: 50%;
      background: #5ce68a; box-shadow: 0 0 7px rgba(92, 230, 138, 0.85);
      flex: none;
    }
    .fr-online-pip[hidden] { display: none; }

    /* Modal Backdrop & Panel */
    .fr-backdrop {
      position: fixed; inset: 0; z-index: 90;
      display: flex; align-items: center; justify-content: center;
      padding: 12px;
      background: rgba(6, 12, 10, 0.68);
      backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);
    }
    .fr-backdrop[hidden] { display: none; }
    .fr-modal {
      width: min(460px, calc(100vw - 16px));
      max-height: min(86dvh, 660px);
      display: flex; flex-direction: column;
      background: rgba(13, 23, 19, 0.97);
      border: 1px solid rgba(229, 191, 125, 0.44);
      border-radius: 16px;
      box-shadow: 0 22px 60px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 244, 214, 0.08);
      color: #f3ead6;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      overflow: hidden;
    }
    .fr-head {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 13px 16px 11px;
      border-bottom: 1px solid rgba(116, 144, 121, 0.28);
      background: linear-gradient(180deg, rgba(28, 48, 39, 0.68), rgba(14, 24, 20, 0.2));
    }
    .fr-title {
      margin: 0; font-size: 16.5px; font-weight: 800; color: #ffe6aa;
      display: flex; align-items: center; gap: 8px;
    }
    .fr-sub-pill {
      font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px;
      background: rgba(70, 226, 194, 0.14); border: 1px solid rgba(70, 226, 194, 0.38);
      color: #a4f8e4;
    }
    .fr-close {
      min-width: 34px; min-height: 34px; padding: 0; border-radius: 9px;
      border: 1px solid rgba(255, 244, 214, 0.18);
      background: rgba(34, 49, 41, 0.85); color: #efe5cf;
      font-size: 16px; cursor: pointer;
    }
    .fr-close:hover { background: rgba(56, 78, 65, 0.95); border-color: #f4ce90; }

    .fr-body {
      flex: 1; overflow-y: auto; padding: 13px 16px 16px;
      display: flex; flex-direction: column; gap: 13px;
      scrollbar-width: thin; scrollbar-color: rgba(154, 186, 162, 0.4) transparent;
    }

    /* Add Friend Form */
    .fr-add-form {
      display: flex; gap: 7px; align-items: stretch;
    }
    .fr-add-input {
      flex: 1; min-width: 0; padding: 8px 11px; border-radius: 10px;
      border: 1px solid rgba(124, 160, 134, 0.42);
      background: rgba(10, 18, 15, 0.9); color: #fff6e0;
      font: 500 13.5px/1.2 "Segoe UI", system-ui, sans-serif;
    }
    .fr-add-input:focus { outline: none; border-color: #46e2c2; box-shadow: 0 0 0 2px rgba(70, 226, 194, 0.2); }
    .fr-add-btn {
      padding: 8px 13px; border-radius: 10px; white-space: nowrap;
      border: 1px solid #63f0d4;
      background: linear-gradient(135deg, #2ec4a6, #1b8c76);
      color: #061d18; font: 700 13px/1 "Segoe UI", system-ui, sans-serif;
      cursor: pointer;
    }
    .fr-add-btn:hover:not(:disabled) { background: linear-gradient(135deg, #3fd9ba, #22a38a); }
    .fr-add-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .fr-feedback {
      margin: -6px 0 0; font-size: 12.5px; line-height: 1.4; color: #8af4d8;
      min-height: 16px;
    }
    .fr-feedback[hidden] { display: none; }
    .fr-feedback.err { color: #ff9c8a; }

    /* Sections */
    .fr-sec { display: flex; flex-direction: column; gap: 7px; }
    .fr-sec-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      font-size: 11.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.7px;
      color: #a9c4b0;
    }
    .fr-sec-count {
      font-size: 11px; font-weight: 700; padding: 1px 7px; border-radius: 999px;
      background: rgba(255, 244, 214, 0.08); color: #f0dfbe;
    }
    .fr-sec-count.hot { background: rgba(232, 72, 60, 0.28); color: #ffd4cc; border: 1px solid rgba(255, 130, 114, 0.5); }

    .fr-list { display: flex; flex-direction: column; gap: 7px; }
    .fr-item {
      padding: 9px 11px; border-radius: 11px;
      background: rgba(22, 36, 29, 0.85);
      border: 1px solid rgba(116, 144, 121, 0.3);
      display: flex; flex-direction: column; gap: 8px;
    }
    .fr-item.invite-hl {
      background: linear-gradient(135deg, rgba(24, 58, 48, 0.92), rgba(44, 42, 24, 0.88));
      border-color: rgba(244, 206, 144, 0.58);
    }
    .fr-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .fr-who {
      display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1;
    }
    .fr-dot {
      width: 9px; height: 9px; border-radius: 50%; flex: none;
      background: rgba(154, 174, 160, 0.45);
    }
    .fr-dot.on {
      background: #5ce68a;
      box-shadow: 0 0 8px rgba(92, 230, 138, 0.85);
    }
    .fr-info { min-width: 0; flex: 1; }
    .fr-name {
      font-size: 13.5px; font-weight: 700; color: #fff6df;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .fr-place {
      font-size: 11.5px; color: #9db6a4; margin-top: 1px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .fr-place.on { color: #97e8c6; }
    .fr-acts { display: flex; align-items: center; gap: 6px; flex: none; }

    .fr-btn {
      padding: 6px 10px; min-height: 32px; border-radius: 8px;
      border: 1px solid rgba(255, 244, 214, 0.2);
      background: rgba(34, 52, 43, 0.9); color: #f3ead6;
      font: 600 12px/1 "Segoe UI", system-ui, sans-serif;
      cursor: pointer; white-space: nowrap;
      transition: background 0.12s, border-color 0.12s;
    }
    .fr-btn:hover:not(:disabled) { background: rgba(50, 74, 61, 0.96); border-color: rgba(244, 206, 144, 0.65); }
    .fr-btn:disabled { opacity: 0.42; cursor: not-allowed; }
    .fr-btn.primary {
      background: linear-gradient(135deg, #2ec4a6, #1b8c76);
      border-color: #63f0d4; color: #061d18; font-weight: 700;
    }
    .fr-btn.primary:hover:not(:disabled) { background: linear-gradient(135deg, #3fd9ba, #22a38a); }
    .fr-btn.danger {
      background: rgba(124, 42, 34, 0.84); border-color: rgba(255, 144, 126, 0.55); color: #ffe6e0;
    }
    .fr-btn.danger:hover:not(:disabled) { background: rgba(154, 52, 42, 0.94); }
    .fr-btn.ghost {
      padding: 5px 8px; min-height: 30px;
      background: transparent; border-color: transparent; color: #8da695;
    }
    .fr-btn.ghost:hover:not(:disabled) {
      background: rgba(124, 42, 34, 0.35); border-color: rgba(255, 144, 126, 0.45); color: #ffc6bc;
    }

    /* Inline Invite Mode Picker */
    .fr-invite-picker {
      padding: 9px 10px; border-radius: 9px;
      background: rgba(12, 22, 18, 0.85);
      border: 1px solid rgba(70, 226, 194, 0.32);
      display: flex; flex-direction: column; gap: 8px;
    }
    .fr-chip-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .fr-chip-lbl { font-size: 11.5px; color: #a9c4b0; min-width: 54px; flex: none; }
    .fr-chip {
      padding: 5px 10px; min-height: 30px; border-radius: 8px;
      border: 1px solid rgba(255, 244, 214, 0.18);
      background: rgba(28, 44, 36, 0.88); color: #dbe9dd;
      font: 600 12px/1 "Segoe UI", system-ui, sans-serif; cursor: pointer;
    }
    .fr-chip[aria-pressed="true"] {
      background: rgba(46, 196, 166, 0.24);
      border-color: #54e8ca; color: #eafff9;
    }
    .fr-confirm-bar {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      padding: 7px 9px; border-radius: 8px;
      background: rgba(94, 30, 24, 0.55); border: 1px solid rgba(255, 138, 120, 0.45);
      font-size: 12px; color: #ffdcd4;
    }
    .fr-empty {
      padding: 12px; border-radius: 10px; text-align: center;
      background: rgba(18, 30, 24, 0.55); border: 1px dashed rgba(124, 152, 130, 0.35);
      font-size: 12.5px; color: #9eb7a6; line-height: 1.45;
    }

    /* Floating Incoming Match Invite Stack (top-right so it never covers bottom-right CTA buttons) */
    .fr-toast-stack {
      position: fixed; right: 14px; top: 14px; z-index: 95;
      display: flex; flex-direction: column; gap: 8px;
      width: min(350px, calc(100vw - 20px));
      pointer-events: none;
    }
    .fr-toast-stack:empty { display: none; }
    .fr-invite-toast {
      pointer-events: auto;
      padding: 11px 13px; border-radius: 13px;
      background: linear-gradient(135deg, rgba(14, 32, 27, 0.97), rgba(26, 40, 32, 0.96));
      border: 1.5px solid rgba(244, 206, 144, 0.68);
      box-shadow: 0 14px 34px rgba(0, 0, 0, 0.58), 0 0 22px rgba(70, 226, 194, 0.16);
      color: #f4ecd9;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      display: flex; flex-direction: column; gap: 8px;
      animation: frPopIn 0.2s ease-out;
    }
    @keyframes frPopIn {
      from { opacity: 0; transform: translateY(10px) scale(0.97); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .fr-it-top { display: flex; align-items: flex-start; gap: 9px; }
    .fr-it-ico { font-size: 20px; line-height: 1.1; flex: none; }
    .fr-it-text { flex: 1; min-width: 0; }
    .fr-it-title { font-size: 13.5px; font-weight: 800; color: #fff5dc; line-height: 1.3; }
    .fr-it-sub {
      font-size: 11.5px; color: #a7d9c8; margin-top: 2px;
      display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    }
    .fr-it-timer {
      font-variant-numeric: tabular-nums; font-weight: 700;
      padding: 1px 6px; border-radius: 999px;
      background: rgba(244, 206, 144, 0.16); color: #ffe4a0;
    }
    .fr-it-acts { display: flex; gap: 7px; justify-content: flex-end; }
    .fr-it-err { font-size: 11.5px; color: #ff9c8a; margin-top: -2px; }

    /* Waiting For Friend Overlay (Sender) */
    .fr-wait-overlay {
      position: fixed; inset: 0; z-index: 88;
      display: flex; align-items: center; justify-content: center;
      padding: 14px;
      background: rgba(8, 15, 12, 0.72);
      backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px);
    }
    .fr-wait-overlay[hidden] { display: none; }
    .fr-wait-card {
      width: min(400px, calc(100vw - 24px));
      padding: 20px 20px 18px; border-radius: 16px; text-align: center;
      background: rgba(14, 24, 20, 0.97);
      border: 1.5px solid rgba(70, 226, 194, 0.55);
      box-shadow: 0 22px 56px rgba(0, 0, 0, 0.65);
      color: #f3ead6;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      display: flex; flex-direction: column; align-items: center; gap: 10px;
    }
    .fr-wait-ico {
      font-size: 34px; line-height: 1;
      animation: frWaitPulse 1.5s ease-in-out infinite;
    }
    @keyframes frWaitPulse {
      0%, 100% { transform: scale(1); opacity: 0.9; }
      50% { transform: scale(1.1); opacity: 1; }
    }
    .fr-wait-title { margin: 0; font-size: 18px; font-weight: 800; color: #fff6dc; }
    .fr-wait-sub { margin: 0; font-size: 13px; color: #b9d2c2; line-height: 1.45; }
    .fr-wait-meta {
      display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center;
      padding: 5px 12px; border-radius: 999px;
      background: rgba(46, 196, 166, 0.14); border: 1px solid rgba(70, 226, 194, 0.35);
      font-size: 12.5px; color: #b2faea; font-variant-numeric: tabular-nums;
    }
    .fr-wait-actions { display: flex; gap: 8px; margin-top: 4px; }

    /* Small notice toast for sender declined/expired */
    .fr-notice {
      position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
      z-index: 98; padding: 9px 15px; border-radius: 12px;
      background: rgba(18, 30, 25, 0.96);
      border: 1.5px solid rgba(244, 206, 144, 0.6);
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.52);
      color: #fff5dc; font: 600 13px/1.35 "Segoe UI", system-ui, sans-serif;
      max-width: calc(100vw - 24px); text-align: center;
    }
    .fr-notice.err { border-color: rgba(255, 138, 120, 0.72); color: #ffdcd4; }
    .fr-notice[hidden] { display: none; }

    @media (max-width: 820px) {
      .fr-toast-stack {
        top: 54px; bottom: auto; left: 8px; right: 8px; width: auto;
      }
      .fr-invite-toast { padding: 9px 11px; gap: 6px; }
      .fr-modal { max-height: 84dvh; }
      .fr-head { padding: 11px 13px 10px; }
      .fr-body { padding: 11px 13px 14px; }
      .fr-trigger-btn { padding: 5px 9px; font-size: 12px; min-height: 32px; }
    }
  `;
  document.head.appendChild(style);
}

async function apiJson(url, body = null) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  return { ok: res.ok, status: res.status, data };
}

/**
 * Khởi tạo hệ thống Bạn bè trên một trang.
 * @param {object} opts
 * @param {'menu'|'village'|'duel'|'arena'} opts.place Nơi hiện tại để báo online.
 * @param {HTMLElement|null} [opts.button] Nút "Bạn bè" có sẵn (nếu có sẽ tự gắn click + badge).
 * @param {HTMLElement|null} [opts.badgeEl] Phần tử badge số trên nút (tuỳ chọn, sẽ tự tạo nếu chưa có).
 * @param {string} [opts.defaultArenaMap] Sân mặc định khi mời Đấu Trường.
 * @param {() => boolean} [opts.isInMatch] Cho biết đang trong trận hay không.
 * @param {(invite: object) => boolean|void} [opts.onStartOwnInvite] Nếu trả true, trang tự xử lý vào phòng mời mà không cần điều hướng.
 * @param {(invite: object) => boolean|void} [opts.onAcceptIncoming] Nếu trả true, trang tự mở phòng mời đến mà không cần điều hướng.
 * @param {(msg: string, isErr?: boolean) => void} [opts.onNotify] Thông báo nhỏ (fallback dùng fr-notice nội bộ).
 */
export function createFriendsUI(opts = {}) {
  injectStyles();

  const place = opts.place || 'menu';
  const defaultArenaMap = opts.defaultArenaMap || 'san-dinh';
  let disabled = false;
  let pollTimer = null;
  let tickTimer = null;
  let noticeTimer = null;
  let modalOpen = false;
  let lastData = null;

  // Trạng thái thao tác inline trong bảng Bạn bè
  let invitingFriendId = null;
  let inviteDraftMode = place === 'duel' ? 'duel' : 'arena';
  let inviteDraftMap = defaultArenaMap;
  let confirmRemoveId = null;
  let feedbackText = '';
  let feedbackIsErr = false;
  let busyKey = '';

  // Theo dõi lời mời mình đang chờ trên màn hình chờ (khi ở arena/duel)
  let watchedInvite = null; // { id, code, toName, mode, map, expiresAt, message, onCancel, onOutcome }
  const dismissedToastErrs = new Map();

  // ---- Trigger button & badge ----
  const triggerBtn = opts.button || null;
  let badgeEl = opts.badgeEl || null;
  let onlinePipEl = null;
  if (triggerBtn) {
    if (!badgeEl) {
      badgeEl = triggerBtn.querySelector('.fr-badge');
      if (!badgeEl) {
        badgeEl = document.createElement('span');
        badgeEl.className = 'fr-badge';
        badgeEl.hidden = true;
        triggerBtn.appendChild(badgeEl);
      }
    }
    onlinePipEl = triggerBtn.querySelector('.fr-online-pip');
    if (!onlinePipEl && !triggerBtn.classList.contains('hud-btn')) {
      onlinePipEl = document.createElement('span');
      onlinePipEl.className = 'fr-online-pip';
      onlinePipEl.hidden = true;
      triggerBtn.prepend(onlinePipEl);
    }
    triggerBtn.hidden = false;
    triggerBtn.addEventListener('click', () => openModal());
  }

  // ---- Root DOM (Modal + Incoming Toast Stack + Waiting Overlay + Notice) ----
  const backdrop = document.createElement('div');
  backdrop.className = 'fr-backdrop';
  backdrop.hidden = true;
  backdrop.innerHTML = `
    <div class="fr-modal" role="dialog" aria-modal="true" aria-labelledby="fr-modal-title">
      <div class="fr-head">
        <h2 id="fr-modal-title" class="fr-title">👥 Bạn bè <span class="fr-sub-pill" data-fr-online-pill>0 online</span></h2>
        <button type="button" class="fr-close" data-fr-close aria-label="Đóng bảng bạn bè">✕</button>
      </div>
      <div class="fr-body">
        <form class="fr-add-form" data-fr-add-form>
          <input class="fr-add-input" data-fr-add-input type="text" maxlength="24" autocomplete="off" spellcheck="false" placeholder="Nhập tên tài khoản để kết bạn…">
          <button type="submit" class="fr-add-btn" data-fr-add-btn>+ Kết bạn</button>
        </form>
        <p class="fr-feedback" data-fr-feedback hidden role="status"></p>
        <div data-fr-sections></div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const toastStack = document.createElement('div');
  toastStack.className = 'fr-toast-stack';
  toastStack.setAttribute('aria-live', 'polite');
  document.body.appendChild(toastStack);

  const waitOverlay = document.createElement('div');
  waitOverlay.className = 'fr-wait-overlay';
  waitOverlay.hidden = true;
  waitOverlay.innerHTML = `
    <div class="fr-wait-card" role="dialog" aria-modal="true">
      <div class="fr-wait-ico">⚔️</div>
      <h2 class="fr-wait-title" data-fr-wait-title>Đang chờ bạn…</h2>
      <p class="fr-wait-sub" data-fr-wait-sub></p>
      <div class="fr-wait-meta" data-fr-wait-meta></div>
      <div class="fr-wait-actions">
        <button type="button" class="fr-btn danger" data-fr-wait-cancel>Huỷ lời mời</button>
      </div>
    </div>
  `;
  document.body.appendChild(waitOverlay);

  const noticeEl = document.createElement('div');
  noticeEl.className = 'fr-notice';
  noticeEl.hidden = true;
  noticeEl.setAttribute('role', 'status');
  document.body.appendChild(noticeEl);

  const onlinePillEl = backdrop.querySelector('[data-fr-online-pill]');
  const addForm = backdrop.querySelector('[data-fr-add-form]');
  const addInput = backdrop.querySelector('[data-fr-add-input]');
  const addBtn = backdrop.querySelector('[data-fr-add-btn]');
  const feedbackEl = backdrop.querySelector('[data-fr-feedback]');
  const sectionsEl = backdrop.querySelector('[data-fr-sections]');

  const waitTitleEl = waitOverlay.querySelector('[data-fr-wait-title]');
  const waitSubEl = waitOverlay.querySelector('[data-fr-wait-sub]');
  const waitMetaEl = waitOverlay.querySelector('[data-fr-wait-meta]');
  const waitCancelBtn = waitOverlay.querySelector('[data-fr-wait-cancel]');

  function showNotice(msg, isErr = false, ms = 3600) {
    if (!msg) return;
    if (opts.onNotify) {
      opts.onNotify(msg, isErr);
      return;
    }
    noticeEl.textContent = msg;
    noticeEl.classList.toggle('err', Boolean(isErr));
    noticeEl.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { noticeEl.hidden = true; }, ms);
  }

  function setFeedback(msg, isErr = false) {
    feedbackText = msg || '';
    feedbackIsErr = Boolean(isErr);
    feedbackEl.textContent = feedbackText;
    feedbackEl.classList.toggle('err', feedbackIsErr);
    feedbackEl.hidden = !feedbackText;
  }

  function disableSelf() {
    disabled = true;
    stop();
    if (triggerBtn) triggerBtn.hidden = true;
    backdrop.hidden = true;
    modalOpen = false;
    toastStack.replaceChildren();
  }

  function updateTriggerBadge() {
    if (!triggerBtn || !lastData) return;
    const count = (lastData.incoming?.length || 0) + (lastData.invites?.length || 0);
    const onlineCount = (lastData.friends || []).filter(f => f.online).length;
    if (badgeEl) {
      badgeEl.hidden = count <= 0;
      badgeEl.textContent = count > 99 ? '99+' : String(count);
    }
    if (onlinePipEl) {
      onlinePipEl.hidden = count > 0 || onlineCount <= 0;
    }
    triggerBtn.title = count > 0
      ? `Bạn bè (${count} thông báo mới · ${onlineCount} bạn đang online)`
      : `Bạn bè (${onlineCount} bạn đang online)`;
  }

  function renderIncomingToasts() {
    if (disabled || !lastData) {
      toastStack.replaceChildren();
      return;
    }
    const now = Date.now();
    const list = (lastData.invites || []).filter(inv => !inv.expiresAt || Number(inv.expiresAt) > now).slice(0, 3);
    if (!list.length) {
      toastStack.replaceChildren();
      return;
    }
    toastStack.replaceChildren(...list.map(inv => {
      const card = document.createElement('div');
      card.className = 'fr-invite-toast';
      card.dataset.inviteId = inv.id;
      const modeName = inv.modeLabel || (inv.mode === 'duel' ? 'Đấu Làng' : 'Đấu Trường');
      const mapPart = inv.mode === 'arena' ? ` · ${arenaMapLabel(inv.map)}` : '';
      const errMsg = dismissedToastErrs.get(inv.id) || '';
      const isBusy = busyKey === `inv:${inv.id}`;
      card.innerHTML = `
        <div class="fr-it-top">
          <span class="fr-it-ico">${inv.mode === 'duel' ? '⚔️' : '🥊'}</span>
          <div class="fr-it-text">
            <div class="fr-it-title">${esc(inv.from?.name || 'Bạn')} mời bạn vào ${esc(modeName)}</div>
            <div class="fr-it-sub">
              <span>${esc(modeName)}${esc(mapPart)}</span>
              <span class="fr-it-timer" data-fr-countdown="${Number(inv.expiresAt) || 0}">⏱ ${fmtCountdown(inv.expiresAt, now)}</span>
            </div>
          </div>
        </div>
        ${errMsg ? `<div class="fr-it-err">${esc(errMsg)}</div>` : ''}
        <div class="fr-it-acts">
          <button type="button" class="fr-btn" data-toast-decline="${esc(inv.id)}" ${isBusy ? 'disabled' : ''}>Từ chối</button>
          <button type="button" class="fr-btn primary" data-toast-accept="${esc(inv.id)}" ${isBusy ? 'disabled' : ''}>⚔️ Vào</button>
        </div>
      `;
      return card;
    }));
  }

  function renderModal() {
    if (!modalOpen) return;
    if (!lastData) {
      sectionsEl.innerHTML = '<div class="fr-empty">Đang tải danh sách bạn bè…</div>';
      return;
    }
    const now = Date.now();
    const friends = lastData.friends || [];
    const incoming = lastData.incoming || [];
    const outgoing = lastData.outgoing || [];
    const invites = (lastData.invites || []).filter(inv => !inv.expiresAt || Number(inv.expiresAt) > now);
    const onlineCount = friends.filter(f => f.online).length;
    onlinePillEl.textContent = `${onlineCount}/${friends.length} online`;

    const parts = [];

    // 1. Lời mời vào trận đến (nếu có)
    if (invites.length) {
      const itemsHtml = invites.map(inv => {
        const modeName = inv.modeLabel || (inv.mode === 'duel' ? 'Đấu Làng' : 'Đấu Trường');
        const mapPart = inv.mode === 'arena' ? ` · ${arenaMapLabel(inv.map)}` : '';
        const isBusy = busyKey === `inv:${inv.id}`;
        return `
          <div class="fr-item invite-hl">
            <div class="fr-row">
              <div class="fr-who">
                <span class="fr-dot on"></span>
                <div class="fr-info">
                  <div class="fr-name">${esc(inv.from?.name || 'Bạn')} mời vào ${esc(modeName)}</div>
                  <div class="fr-place on">${esc(modeName)}${esc(mapPart)} · <span data-fr-countdown="${Number(inv.expiresAt) || 0}">⏱ ${fmtCountdown(inv.expiresAt, now)}</span></div>
                </div>
              </div>
              <div class="fr-acts">
                <button type="button" class="fr-btn primary" data-fr-act="inv-accept" data-id="${esc(inv.id)}" ${isBusy ? 'disabled' : ''}>Vào</button>
                <button type="button" class="fr-btn" data-fr-act="inv-decline" data-id="${esc(inv.id)}" ${isBusy ? 'disabled' : ''}>Từ chối</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
      parts.push(`
        <section class="fr-sec">
          <div class="fr-sec-head">
            <span>⚔️ Lời mời vào trận</span>
            <span class="fr-sec-count hot">${invites.length}</span>
          </div>
          <div class="fr-list">${itemsHtml}</div>
        </section>
      `);
    }

    // 2. Lời mời kết bạn đến
    if (incoming.length) {
      const itemsHtml = incoming.map(req => {
        const isBusy = busyKey === `req:${req.id}`;
        return `
          <div class="fr-item">
            <div class="fr-row">
              <div class="fr-who">
                <span class="fr-dot on"></span>
                <div class="fr-info">
                  <div class="fr-name">${esc(req.name)}</div>
                  <div class="fr-place">Muốn kết bạn với bạn</div>
                </div>
              </div>
              <div class="fr-acts">
                <button type="button" class="fr-btn primary" data-fr-act="accept" data-id="${esc(req.id)}" ${isBusy ? 'disabled' : ''}>Đồng ý</button>
                <button type="button" class="fr-btn" data-fr-act="decline" data-id="${esc(req.id)}" ${isBusy ? 'disabled' : ''}>Từ chối</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
      parts.push(`
        <section class="fr-sec">
          <div class="fr-sec-head">
            <span>📩 Lời mời kết bạn</span>
            <span class="fr-sec-count hot">${incoming.length}</span>
          </div>
          <div class="fr-list">${itemsHtml}</div>
        </section>
      `);
    }

    // 3. Danh sách bạn bè
    let friendsHtml = '';
    if (!friends.length) {
      friendsHtml = '<div class="fr-empty">Chưa có bạn bè nào. Nhập tên tài khoản của bạn ở ô trên để gửi lời mời kết bạn!</div>';
    } else {
      friendsHtml = friends.map(f => {
        const fid = String(f.id);
        const icon = f.online ? (PLACE_ICONS[f.place] ?? '') : '';
        const placeText = icon ? `${icon} ${f.placeLabel || 'Online'}` : (f.placeLabel || (f.online ? 'Online' : 'Offline'));
        const showPicker = invitingFriendId === fid && f.online;
        const showConfirm = confirmRemoveId === fid;
        const isBusy = busyKey === `fr:${fid}`;

        let extraHtml = '';
        if (showPicker) {
          extraHtml = `
            <div class="fr-invite-picker">
              <div class="fr-chip-row">
                <span class="fr-chip-lbl">Chế độ:</span>
                <button type="button" class="fr-chip" data-fr-pick-mode="arena" aria-pressed="${inviteDraftMode === 'arena'}">🥊 Đấu Trường</button>
                <button type="button" class="fr-chip" data-fr-pick-mode="duel" aria-pressed="${inviteDraftMode === 'duel'}">⚔️ Đấu Làng</button>
              </div>
              ${inviteDraftMode === 'arena' ? `
                <div class="fr-chip-row">
                  <span class="fr-chip-lbl">Sân:</span>
                  ${ARENA_MAP_LIST.map(m => `<button type="button" class="fr-chip" data-fr-pick-map="${m.id}" aria-pressed="${inviteDraftMap === m.id}">${m.name}</button>`).join('')}
                </div>
              ` : ''}
              <div class="fr-chip-row" style="justify-content:flex-end">
                <button type="button" class="fr-btn" data-fr-act="invite-close">Huỷ</button>
                <button type="button" class="fr-btn primary" data-fr-act="invite-send" data-id="${esc(fid)}" data-name="${esc(f.name)}" ${isBusy ? 'disabled' : ''}>📨 Gửi lời mời</button>
              </div>
            </div>
          `;
        } else if (showConfirm) {
          extraHtml = `
            <div class="fr-confirm-bar">
              <span>Huỷ kết bạn với <b>${esc(f.name)}</b>?</span>
              <div class="fr-acts">
                <button type="button" class="fr-btn" data-fr-act="remove-cancel">Không</button>
                <button type="button" class="fr-btn danger" data-fr-act="remove-confirm" data-id="${esc(fid)}" data-name="${esc(f.name)}" ${isBusy ? 'disabled' : ''}>Huỷ kết bạn</button>
              </div>
            </div>
          `;
        }

        return `
          <div class="fr-item" data-friend-id="${esc(fid)}">
            <div class="fr-row">
              <div class="fr-who">
                <span class="fr-dot ${f.online ? 'on' : ''}"></span>
                <div class="fr-info">
                  <div class="fr-name">${esc(f.name)}</div>
                  <div class="fr-place ${f.online ? 'on' : ''}">${esc(placeText)}</div>
                </div>
              </div>
              <div class="fr-acts">
                <button type="button" class="fr-btn ${f.online ? 'primary' : ''}" data-fr-act="invite-open" data-id="${esc(fid)}" ${f.online ? '' : 'disabled title="Bạn đang offline"'}>⚔️ Mời đánh</button>
                <button type="button" class="fr-btn ghost" data-fr-act="remove-ask" data-id="${esc(fid)}" title="Huỷ kết bạn" aria-label="Huỷ kết bạn với ${esc(f.name)}">✕</button>
              </div>
            </div>
            ${extraHtml}
          </div>
        `;
      }).join('');
    }
    parts.push(`
      <section class="fr-sec">
        <div class="fr-sec-head">
          <span>👥 Danh sách bạn bè</span>
          <span class="fr-sec-count">${onlineCount}/${friends.length} online</span>
        </div>
        <div class="fr-list">${friendsHtml}</div>
      </section>
    `);

    // 4. Đã gửi
    if (outgoing.length) {
      const itemsHtml = outgoing.map(req => {
        const isBusy = busyKey === `out:${req.id}`;
        return `
          <div class="fr-item">
            <div class="fr-row">
              <div class="fr-who">
                <span class="fr-dot"></span>
                <div class="fr-info">
                  <div class="fr-name">${esc(req.name)}</div>
                  <div class="fr-place">Đang chờ họ đồng ý…</div>
                </div>
              </div>
              <div class="fr-acts">
                <button type="button" class="fr-btn" data-fr-act="cancel" data-id="${esc(req.id)}" ${isBusy ? 'disabled' : ''}>Rút lại</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
      parts.push(`
        <section class="fr-sec">
          <div class="fr-sec-head">
            <span>📤 Đã gửi</span>
            <span class="fr-sec-count">${outgoing.length}</span>
          </div>
          <div class="fr-list">${itemsHtml}</div>
        </section>
      `);
    }

    sectionsEl.innerHTML = parts.join('');
  }

  function updateWaitingOverlay() {
    if (!watchedInvite) {
      waitOverlay.hidden = true;
      return;
    }
    const modeName = watchedInvite.mode === 'duel' ? 'Đấu Làng' : 'Đấu Trường';
    const mapPart = watchedInvite.mode === 'arena' ? ` · ${arenaMapLabel(watchedInvite.map)}` : '';
    waitTitleEl.textContent = `Đang chờ ${watchedInvite.toName || 'bạn'}…`;
    waitSubEl.textContent = watchedInvite.message || `Đã gửi lời mời vào ${modeName}. Khi họ bấm Vào, hai người sẽ vào cùng trận ngay.`;
    const cd = watchedInvite.expiresAt ? fmtCountdown(watchedInvite.expiresAt) : '--:--';
    waitMetaEl.innerHTML = `<span>${esc(modeName)}${esc(mapPart)}</span><span>·</span><span>Mã ${esc(watchedInvite.code)}</span><span>·</span><span data-fr-wait-cd>⏱ ${cd}</span>`;
    waitOverlay.hidden = false;
  }

  function checkWatchedInviteFromOverview(data) {
    if (!watchedInvite || !data) return;
    const sent = (data.sentInvites || []).find(s =>
      (watchedInvite.id && s.id === watchedInvite.id)
      || (watchedInvite.code && String(s.code).toUpperCase() === String(watchedInvite.code).toUpperCase())
    );
    if (sent) {
      if (!watchedInvite.id) watchedInvite.id = sent.id;
      if (!watchedInvite.toName && sent.to?.name) watchedInvite.toName = sent.to.name;
      if (!watchedInvite.expiresAt && sent.expiresAt) watchedInvite.expiresAt = sent.expiresAt;
      updateWaitingOverlay();

      if (sent.status === 'declined') {
        const w = watchedInvite;
        stopWaitingInvite();
        const msg = `${w.toName || sent.to?.name || 'Bạn'} đã từ chối lời mời.`;
        showNotice(msg, true, 4200);
        w.onOutcome?.('declined', msg);
        return;
      }
      if (sent.status === 'expired') {
        const w = watchedInvite;
        stopWaitingInvite();
        const msg = 'Lời mời đã hết hạn.';
        showNotice(msg, true, 4200);
        w.onOutcome?.('expired', msg);
      }
    } else if (watchedInvite.expiresAt && Date.now() > Number(watchedInvite.expiresAt) + 2000) {
      const w = watchedInvite;
      stopWaitingInvite();
      const msg = 'Lời mời đã hết hạn.';
      showNotice(msg, true, 4200);
      w.onOutcome?.('expired', msg);
    }
  }

  function updateCountdowns() {
    const now = Date.now();
    let anyExpiredToast = false;
    for (const el of document.querySelectorAll('[data-fr-countdown]')) {
      const exp = Number(el.getAttribute('data-fr-countdown')) || 0;
      if (!exp) continue;
      if (now >= exp) {
        el.textContent = '⏱ Hết hạn';
        anyExpiredToast = true;
      } else {
        el.textContent = `⏱ ${fmtCountdown(exp, now)}`;
      }
    }
    if (watchedInvite && !waitOverlay.hidden) {
      const cdEl = waitOverlay.querySelector('[data-fr-wait-cd]');
      if (cdEl && watchedInvite.expiresAt) {
        if (now >= Number(watchedInvite.expiresAt)) {
          cdEl.textContent = '⏱ Hết hạn';
          const w = watchedInvite;
          stopWaitingInvite();
          const msg = 'Lời mời đã hết hạn.';
          showNotice(msg, true, 4200);
          w.onOutcome?.('expired', msg);
        } else {
          cdEl.textContent = `⏱ ${fmtCountdown(watchedInvite.expiresAt, now)}`;
        }
      }
    }
    if (anyExpiredToast) {
      renderIncomingToasts();
      if (modalOpen) renderModal();
    }
  }

  function schedulePoll() {
    clearTimeout(pollTimer);
    if (disabled) return;
    const hasUrgent = Boolean(watchedInvite) || Boolean(lastData?.invites?.length) || modalOpen;
    const delay = document.hidden ? POLL_HIDDEN_MS : (hasUrgent ? POLL_FAST_MS : POLL_NORMAL_MS);
    pollTimer = setTimeout(() => poll(), delay);
  }

  async function poll() {
    if (disabled) return null;
    clearTimeout(pollTimer);
    try {
      const { ok, status, data } = await apiJson(`/api/friends?at=${encodeURIComponent(place)}`);
      if (status === 401 || status === 403) {
        disableSelf();
        return null;
      }
      if (ok && data) {
        const prevFriendCount = lastData?.friends?.length ?? 0;
        lastData = data;
        if (!feedbackIsErr && feedbackText && (data.friends?.length || 0) > prevFriendCount) {
          setFeedback('');
        }
        updateTriggerBadge();
        renderIncomingToasts();
        if (modalOpen) renderModal();
        checkWatchedInviteFromOverview(data);
      }
    } catch {
      /* mất mạng tạm thời, chờ lần poll sau */
    }
    schedulePoll();
    return lastData;
  }

  // ---- Actions ----
  async function sendFriendRequest() {
    const name = addInput.value.trim();
    if (!name) {
      setFeedback('Nhập tên tài khoản muốn kết bạn.', true);
      addInput.focus();
      return;
    }
    addBtn.disabled = true;
    setFeedback('');
    try {
      const { ok, data } = await apiJson('/api/friends/request', { name });
      if (!ok) {
        setFeedback(data.error || 'Không gửi được lời mời kết bạn.', true);
        return;
      }
      addInput.value = '';
      setFeedback(data.message || 'Đã gửi lời mời kết bạn.', false);
      await poll();
    } catch {
      setFeedback('Không kết nối được máy chủ.', true);
    } finally {
      addBtn.disabled = false;
    }
  }

  async function handleFriendAction(action, id, name = '') {
    if (action === 'invite-open') {
      invitingFriendId = invitingFriendId === id ? null : id;
      confirmRemoveId = null;
      renderModal();
      return;
    }
    if (action === 'invite-close') {
      invitingFriendId = null;
      renderModal();
      return;
    }
    if (action === 'remove-ask') {
      confirmRemoveId = confirmRemoveId === id ? null : id;
      invitingFriendId = null;
      renderModal();
      return;
    }
    if (action === 'remove-cancel') {
      confirmRemoveId = null;
      renderModal();
      return;
    }

    setFeedback('');
    if (action === 'accept' || action === 'decline') {
      busyKey = `req:${id}`;
      renderModal();
      try {
        const { ok, data } = await apiJson(`/api/friends/${action}`, { id });
        if (!ok) setFeedback(data.error || 'Thao tác không thành công.', true);
        else if (data.message) setFeedback(data.message, false);
      } catch {
        setFeedback('Không kết nối được máy chủ.', true);
      } finally {
        busyKey = '';
        await poll();
      }
      return;
    }

    if (action === 'cancel') {
      busyKey = `out:${id}`;
      renderModal();
      try {
        const { ok, data } = await apiJson('/api/friends/cancel', { id });
        if (!ok) setFeedback(data.error || 'Không rút được lời mời.', true);
        else setFeedback('Đã rút lại lời mời kết bạn.', false);
      } catch {
        setFeedback('Không kết nối được máy chủ.', true);
      } finally {
        busyKey = '';
        await poll();
      }
      return;
    }

    if (action === 'remove-confirm') {
      busyKey = `fr:${id}`;
      renderModal();
      try {
        const { ok, data } = await apiJson('/api/friends/remove', { id });
        if (!ok) setFeedback(data.error || 'Không huỷ kết bạn được.', true);
        else {
          confirmRemoveId = null;
          setFeedback(`Đã huỷ kết bạn với ${name || 'người này'}.`, false);
        }
      } catch {
        setFeedback('Không kết nối được máy chủ.', true);
      } finally {
        busyKey = '';
        await poll();
      }
      return;
    }

    if (action === 'invite-send') {
      busyKey = `fr:${id}`;
      renderModal();
      try {
        const payload = { id, mode: inviteDraftMode };
        if (inviteDraftMode === 'arena') payload.map = inviteDraftMap;
        const { ok, data } = await apiJson('/api/friends/invite', payload);
        if (!ok) {
          setFeedback(data.error || 'Không gửi được lời mời vào trận.', true);
          return;
        }
        invitingFriendId = null;
        const inv = data.invite;
        const pendingRecord = {
          id: inv.id,
          code: inv.code,
          mode: inv.mode,
          map: inv.map || null,
          url: inv.url,
          expiresAt: inv.expiresAt,
          toName: name,
          message: data.message || '',
        };
        writeStorageJson(PENDING_INVITE_KEY, pendingRecord);
        closeModal();

        const samePage = (inv.mode === 'arena' && place === 'arena') || (inv.mode === 'duel' && place === 'duel');
        const inMatchNow = Boolean(opts.isInMatch?.());
        if (samePage && !inMatchNow && opts.onStartOwnInvite?.(pendingRecord) === true) {
          return;
        }
        location.href = inv.url;
      } catch {
        setFeedback('Không kết nối được máy chủ.', true);
      } finally {
        busyKey = '';
        if (modalOpen) renderModal();
      }
      return;
    }

    if (action === 'inv-accept') {
      await acceptIncomingInvite(id);
      return;
    }
    if (action === 'inv-decline') {
      await declineIncomingInvite(id);
    }
  }

  async function acceptIncomingInvite(id) {
    busyKey = `inv:${id}`;
    renderIncomingToasts();
    if (modalOpen) renderModal();
    try {
      const { ok, data } = await apiJson('/api/friends/invite/accept', { id });
      if (!ok) {
        const err = data.error || 'Lời mời này đã hết hạn.';
        dismissedToastErrs.set(id, err);
        showNotice(err, true, 3600);
        if (modalOpen) setFeedback(err, true);
        await poll();
        return;
      }
      const inv = data.invite;
      const acceptedRecord = {
        id: inv.id,
        code: inv.code,
        mode: inv.mode,
        map: inv.map || null,
        url: inv.url,
        fromName: inv.from?.name || '',
        at: Date.now(),
      };
      clearPendingSentInvite();
      writeStorageJson(ACCEPTED_INVITE_KEY, acceptedRecord);
      closeModal();

      const samePage = (inv.mode === 'arena' && place === 'arena') || (inv.mode === 'duel' && place === 'duel');
      const inMatchNow = Boolean(opts.isInMatch?.());
      if (samePage && !inMatchNow && opts.onAcceptIncoming?.(acceptedRecord) === true) {
        await poll();
        return;
      }
      location.href = inv.url;
    } catch {
      showNotice('Không kết nối được máy chủ.', true);
    } finally {
      busyKey = '';
      renderIncomingToasts();
      if (modalOpen) renderModal();
    }
  }

  async function declineIncomingInvite(id) {
    busyKey = `inv:${id}`;
    renderIncomingToasts();
    if (modalOpen) renderModal();
    try {
      const { ok, data } = await apiJson('/api/friends/invite/decline', { id });
      if (!ok) showNotice(data.error || 'Lời mời này không còn nữa.', true);
    } catch {
      showNotice('Không kết nối được máy chủ.', true);
    } finally {
      busyKey = '';
      await poll();
    }
  }

  async function cancelWatchedInvite() {
    if (!watchedInvite) return;
    const w = watchedInvite;
    stopWaitingInvite();
    if (w.id) {
      try { await apiJson('/api/friends/invite/cancel', { id: w.id }); } catch { /* ignore */ }
    }
    w.onCancel?.();
    poll();
  }

  function startWaitingInvite(cfg) {
    watchedInvite = {
      id: cfg.id || null,
      code: cfg.code,
      toName: cfg.toName || '',
      mode: cfg.mode || place,
      map: cfg.map || null,
      expiresAt: cfg.expiresAt || null,
      message: cfg.message || '',
      onCancel: cfg.onCancel || null,
      onOutcome: cfg.onOutcome || null,
    };
    updateWaitingOverlay();
    schedulePoll();
    // Kiểm tra ngay xem bên kia đã trả lời trước khi mình kịp mở trang chưa
    poll();
  }

  function stopWaitingInvite() {
    watchedInvite = null;
    waitOverlay.hidden = true;
    clearPendingSentInvite();
  }

  function openModal() {
    if (disabled) return;
    modalOpen = true;
    setFeedback('');
    backdrop.hidden = false;
    renderModal();
    poll();
  }

  function closeModal() {
    modalOpen = false;
    invitingFriendId = null;
    confirmRemoveId = null;
    backdrop.hidden = true;
    schedulePoll();
  }

  // ---- Events ----
  backdrop.addEventListener('click', e => {
    if (e.target === backdrop) closeModal();
  });
  backdrop.querySelector('[data-fr-close]').addEventListener('click', closeModal);
  addForm.addEventListener('submit', e => {
    e.preventDefault();
    sendFriendRequest();
  });
  sectionsEl.addEventListener('click', e => {
    const modeBtn = e.target.closest('[data-fr-pick-mode]');
    if (modeBtn) {
      inviteDraftMode = modeBtn.getAttribute('data-fr-pick-mode') || 'arena';
      renderModal();
      return;
    }
    const mapBtn = e.target.closest('[data-fr-pick-map]');
    if (mapBtn) {
      inviteDraftMap = mapBtn.getAttribute('data-fr-pick-map') || defaultArenaMap;
      renderModal();
      return;
    }
    const actBtn = e.target.closest('[data-fr-act]');
    if (actBtn) {
      handleFriendAction(
        actBtn.getAttribute('data-fr-act'),
        actBtn.getAttribute('data-id') || '',
        actBtn.getAttribute('data-name') || ''
      );
    }
  });

  toastStack.addEventListener('click', e => {
    const acc = e.target.closest('[data-toast-accept]');
    if (acc) {
      acceptIncomingInvite(acc.getAttribute('data-toast-accept'));
      return;
    }
    const dec = e.target.closest('[data-toast-decline]');
    if (dec) {
      declineIncomingInvite(dec.getAttribute('data-toast-decline'));
    }
  });

  waitCancelBtn.addEventListener('click', () => cancelWatchedInvite());

  const onKeyDown = e => {
    if (e.key === 'Escape' && modalOpen) {
      e.preventDefault();
      e.stopPropagation();
      closeModal();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);

  const onVisChange = () => {
    if (!disabled && !document.hidden) poll();
  };
  document.addEventListener('visibilitychange', onVisChange);

  function start() {
    if (disabled) return;
    clearInterval(tickTimer);
    tickTimer = setInterval(updateCountdowns, 1000);
    poll();
  }

  function stop() {
    clearTimeout(pollTimer);
    pollTimer = null;
    clearInterval(tickTimer);
    tickTimer = null;
  }

  start();

  return {
    open: openModal,
    close: closeModal,
    isOpen: () => modalOpen,
    poll,
    stop,
    getData: () => lastData,
    startWaitingInvite,
    stopWaitingInvite,
    showNotice,
  };
}
