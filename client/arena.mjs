// Điều khiển trang Đấu Trường Cổ Vật (client/arena.html):
// Sảnh chọn lối đánh & bản đồ, kết nối WebSocket /arena, điều khiển WASD + đòn/né/đỡ, HUD và màn kết quả.
import { currentUser } from './auth.mjs';
import { createArenaWorld } from './arena-world.mjs';
import { createArenaAudio } from './arena-audio.mjs';
import { createMyBotUI } from './arena-mybot-ui.mjs';
import { STYLES, WEAPONS, ART, ARENA_MAPS, RELIC_COUNT, SWAP_CD, secondWeaponFor } from '../shared/arena.mjs';

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];

const PREF_KEY = 'mindstead_arena_prefs';
const WEAPON_ICONS = { boxer: '🥊', wrestler: '🤼', sword: '🗡️', archer: '🏹', dao: '⚔️', spear: '🔱' };
const STYLE_ICONS = WEAPON_ICONS;
const DEFAULT_ACTION_LABELS = {
  approach: 'Áp sát', retreat: 'Lùi', strafeL: 'Vòng trái', strafeR: 'Vòng phải', relic: 'Nhặt cổ vật',
  light: 'Đòn nhẹ', heavy: 'Đòn mạnh', block: 'Đỡ', dodgeOut: 'Né ra', dodgeIn: 'Né vào', wait: 'Đứng thở',
  skill: 'Võ học', art: 'Khí công', swap: 'Đổi binh khí',
};
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FALLBACK_RANKS = [
  { id: 0, name: 'Tân binh', icon: '🌱', at: 0, unlocks: [], blurb: 'Đòn nhẹ, đòn mạnh, né, đỡ và gạt đòn.' },
  { id: 1, name: 'Võ sinh', icon: '🥋', at: 60, unlocks: ['skill'], blurb: 'Mở Võ học: chiêu riêng của binh khí (phím R).' },
  { id: 2, name: 'Hiệp khách', icon: '⚔️', at: 200, unlocks: ['swap'], blurb: 'Mang thêm binh khí phụ và đổi binh khí giữa trận (phím Q).' },
  { id: 3, name: 'Cao thủ', icon: '🐉', at: 450, unlocks: ['art'], blurb: 'Mở Khí công Thái Cực Chưởng (phím F).' },
  { id: 4, name: 'Tông sư', icon: '👑', at: 900, unlocks: [], blurb: 'Danh hiệu cao nhất của Đấu Trường.' },
];

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const canvas = $('#view');
const fxLayer = $('#fx-layer');
const world = createArenaWorld(canvas, { fxLayer });
const audio = createArenaAudio();

// ---- App State ----
let user = null;
let info = null; // GET /api/arena/info
let profile = null; // GET /api/arena/me → profile (null for admin)
let ws = null;
let inMatch = false;
let waiting = false;
let mySide = 0;
let currentState = null;
let currentMapDef = null;
let autoEnabled = false;
let lastHoldSecSpoken = -1;
let currentLesson = null; // null | { mode, focus, foeStyle, botName, lessonsLeft, minSeconds }
let pendingCopyFinish = false;
let lastMatchHello = null;
let lastMatchWasLesson = false;
let prevRally = [false, false];

// Lobby selections
let activeTab = 'play'; // 'play' | 'achievements' | 'mybot'
let selectedStyle = 'boxer';
let selectedWeapon2 = secondWeaponFor('boxer', null);
let selectedMap = 'san-dinh';
let selectedMode = 'bot'; // 'bot' | 'playerbot' | 'queue' | 'code'
let selectedBotStyle = 'random';
let selectedBotOwner = null;

const myBotUi = createMyBotUI({
  onStartLesson: cfg => startLessonMatch(cfg),
  onSelectPlayerBot: ownerId => { selectedBotOwner = ownerId; },
  onSwitchTab: tab => setTabUI(tab),
  onToast: msg => showToast(msg, 3200),
  onProgressChanged: () => refreshProfile(),
});

try {
  const saved = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
  if (saved.style && STYLES[saved.style]) selectedStyle = saved.style;
  selectedWeapon2 = secondWeaponFor(selectedStyle, saved.weapon2);
  if (saved.map && ARENA_MAPS[saved.map]) selectedMap = saved.map;
  if (saved.botStyle) selectedBotStyle = saved.botStyle;
} catch { /* ignore */ }

function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({
      style: selectedStyle,
      weapon2: selectedWeapon2,
      map: selectedMap,
      botStyle: selectedBotStyle,
    }));
  } catch { /* ignore */ }
}

// Input state
const keys = new Set();
const touchDirs = new Set();
let blockKeyHeld = false;
let blockBtnHeld = false;
let pendingAct = null; // 'light' | 'heavy' | 'dodge' | null
let lastSentBlock = false;
let inputTimer = null;

// UI timers
let toastTimer = null;
let calloutTimer = null;

function showToast(msg, ms = 2400) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function showCallout(title, sub = '', tone = '', ms = 1700) {
  const box = $('#callout');
  $('#callout-title').textContent = title;
  $('#callout-sub').textContent = sub;
  box.className = `callout show${tone ? ` ${tone}` : ''}`;
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => { box.classList.remove('show'); }, ms);
}

function setLobbyStatus(msg, isErr = false) {
  const el = $('#lobby-status');
  el.textContent = msg || '';
  el.className = isErr ? 'status-msg err' : 'status-msg';
}

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function makeCode() {
  let out = '';
  for (let i = 0; i < 6; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return out;
}

// ---- Ranks, Profile, Quests & Achievements ----

function getRanks() {
  return info?.ranks?.length ? info.ranks : FALLBACK_RANKS;
}

function rankById(id) {
  const ranks = getRanks();
  return ranks.find(r => r.id === id) || ranks[id] || ranks[0];
}

function rankForUnlock(key) {
  const ranks = getRanks();
  return ranks.find(r => Array.isArray(r.unlocks) && r.unlocks.includes(key))
    || FALLBACK_RANKS.find(r => r.unlocks.includes(key))
    || ranks[1];
}

function weaponLockOf(weaponId) {
  if (!profile) return { unlocked: true, hint: null };
  const entry = (profile.weapons || []).find(w => w.id === weaponId);
  if (!entry) return { unlocked: true, hint: null };
  return { unlocked: Boolean(entry.unlocked), hint: entry.hint || info?.weaponLocks?.[weaponId] || null };
}

function pickUnlockedSecond(styleId, preferred) {
  if (preferred && WEAPONS[preferred] && preferred !== styleId && weaponLockOf(preferred).unlocked) {
    return preferred;
  }
  const def = (info?.styles || []).find(s => s.id === styleId)?.second || STYLES[styleId]?.second;
  if (def && def !== styleId && weaponLockOf(def).unlocked) return def;
  const fallback = Object.keys(WEAPONS).find(w => w !== styleId && weaponLockOf(w).unlocked);
  return fallback || secondWeaponFor(styleId, null);
}

async function refreshProfile() {
  if (!user) return null;
  try {
    const res = await fetch('/api/arena/me', { credentials: 'same-origin' });
    if (!res.ok) return profile;
    const data = await res.json();
    profile = data?.profile || null;
  } catch { /* ignore */ }
  renderProfileBanner();
  renderDailyQuests();
  renderAchievementsTab();
  renderWeapon2Cards();
  myBotUi.setProfile?.(profile);
  return profile;
}

function renderProfileBanner() {
  const el = $('#profile-banner');
  if (!el) return;
  if (!user) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  if (!profile) {
    el.innerHTML = `
      <div class="rank-id-box">
        <div class="rank-emblem">👑</div>
        <div>
          <div class="rank-name-line">Quản trị viên</div>
          <div class="rank-xp-line">Mở toàn bộ chiêu thức &amp; binh khí</div>
        </div>
      </div>
      <div class="unlock-pills">
        <span class="unlock-pill">✓ Võ học [R]</span>
        <span class="unlock-pill">✓ Binh khí phụ [Q]</span>
        <span class="unlock-pill">✓ Khí công [F]</span>
      </div>
    `;
    return;
  }

  const ranks = getRanks();
  const curRank = rankById(profile.rank);
  const next = profile.nextRank;
  const prevAt = curRank?.at || 0;
  const pct = next
    ? Math.max(0, Math.min(100, Math.round(((profile.xp - prevAt) / Math.max(1, next.at - prevAt)) * 100)))
    : 100;
  const u = profile.unlocks || {};
  const unlockItems = [
    { key: 'skill', label: 'Võ học [R]' },
    { key: 'swap', label: 'Binh khí phụ [Q]' },
    { key: 'art', label: 'Khí công [F]' },
  ];

  el.innerHTML = `
    <div class="rank-id-box">
      <div class="rank-emblem">${esc(profile.rankIcon || curRank?.icon || '🌱')}</div>
      <div>
        <div class="rank-name-line">Bậc ${esc(profile.rankName || curRank?.name || 'Tân binh')}</div>
        <div class="rank-xp-line">${profile.xp} kinh nghiệm${ranks.length ? ` · Bậc ${profile.rank + 1}/${ranks.length}` : ''}</div>
      </div>
    </div>
    <div class="rank-prog-col">
      <div class="rank-prog-head">
        ${next
          ? `<span>Bậc kế: <b>${esc(next.icon)} ${esc(next.name)}</b> — ${esc(next.blurb)}</span><span><b>${profile.xp} / ${next.at}</b> KN</span>`
          : `<span><b>👑 Đã đạt bậc cao nhất!</b></span><span><b>${profile.xp}</b> KN</span>`}
      </div>
      <div class="xp-track"><div class="xp-fill" style="width:${pct}%"></div></div>
      <div class="unlock-pills">
        ${unlockItems.map(item => {
          const on = Boolean(u[item.key]);
          const r = rankForUnlock(item.key);
          return `<span class="unlock-pill${on ? '' : ' locked'}" title="${on ? 'Đã mở khoá' : `Mở ở bậc ${esc(r.name)} (${r.at} KN)`}">${on ? '✓' : '🔒'} ${item.label}${on ? '' : ` · ${esc(r.name)}`}</span>`;
        }).join('')}
      </div>
    </div>
  `;
}

function renderDailyQuests() {
  const box = $('#daily-quests-box');
  if (!box) return;
  const list = profile?.quests?.list || [];
  if (!list.length) {
    box.hidden = true;
    return;
  }
  const doneCount = list.filter(q => q.done).length;
  box.hidden = false;
  box.innerHTML = `
    <div class="quests-head">
      <span class="quests-title">📋 Nhiệm vụ hôm nay</span>
      <span class="mini-pill${doneCount === list.length ? ' teal' : ' gold'}">${doneCount}/${list.length} hoàn thành</span>
    </div>
    <div class="quests-list">
      ${list.map(q => {
        const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.need)) * 100));
        return `
          <div class="quest-row${q.done ? ' done' : ''}">
            <div class="quest-name">
              <span>${esc(q.icon)} ${esc(q.name)}</span>
              <span class="quest-xp">+${q.xp} KN</span>
            </div>
            <div class="quest-bar-wrap">
              <div class="quest-track"><div class="quest-fill" style="width:${pct}%"></div></div>
              <span class="quest-stat">${q.done ? '✓ Xong' : `${q.progress}/${q.need}`}</span>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderAchievementsTab() {
  const root = $('#achievements-root');
  const badge = $('#tab-ach-badge');
  if (!root) return;

  if (!profile) {
    if (badge) {
      badge.textContent = 'Mở hết';
      badge.className = 'tab-badge';
    }
    root.innerHTML = `<div class="bot-intro">Tài khoản quản trị được mở sẵn toàn bộ bậc, chiêu thức và binh khí. Đăng nhập bằng tài khoản người chơi để theo dõi kinh nghiệm, nhiệm vụ ngày và thành tựu.</div>`;
    return;
  }

  const achs = profile.achievements || [];
  const doneCount = achs.filter(a => a.done).length;
  if (badge) {
    badge.textContent = `${doneCount}/${achs.length}`;
    badge.className = doneCount > 0 ? 'tab-badge' : 'tab-badge empty';
  }

  const ranks = getRanks();
  const t = profile.totals || {};
  const arenaAchs = achs.filter(a => a.where === 'arena');
  const villageAchs = achs.filter(a => a.where === 'village');

  const renderAchCard = a => {
    const pct = Math.min(100, Math.round((a.progress / Math.max(1, a.need)) * 100));
    return `
      <div class="ach-card${a.done ? ' done' : ''}">
        <div class="ach-top">
          <span class="ach-name">${esc(a.icon)} ${esc(a.name)}</span>
          <span class="mini-pill${a.done ? ' teal' : ' gold'}">${a.done ? '✓ Đã đạt' : (a.xp > 0 ? `+${a.xp} KN` : 'Danh hiệu')}</span>
        </div>
        <div class="ach-desc">${esc(a.desc)}</div>
        <div class="ach-prog-row">
          <div class="quest-track"><div class="quest-fill" style="width:${pct}%"></div></div>
          <span class="quest-stat">${a.done ? `${a.need}/${a.need}` : `${a.progress}/${a.need}`}</span>
        </div>
      </div>
    `;
  };

  root.innerHTML = `
    <div class="section-label" style="margin-top:2px">Lộ trình bậc Đấu Trường</div>
    <div class="rank-roadmap">
      ${ranks.map(r => {
        const cls = r.id === profile.rank ? ' current' : r.id < profile.rank ? ' reached' : '';
        return `
          <div class="rank-step${cls}">
            <div class="rank-step-ico">${esc(r.icon)}</div>
            <div class="rank-step-name">${esc(r.name)}</div>
            <div class="rank-step-xp">${r.at} KN</div>
            <div class="rank-step-blurb">${esc(r.blurb)}</div>
          </div>
        `;
      }).join('')}
    </div>

    <div class="inline-row" style="margin-bottom:10px">
      <span class="mini-pill gold">🏅 ${doneCount}/${achs.length} thành tựu</span>
      <span class="mini-pill">⚔️ ${t.matches || 0} trận (${t.wins || 0}T · ${t.draws || 0}H · ${t.losses || 0}B)</span>
      <span class="mini-pill">💥 ${t.kos || 0} hạ gục</span>
      <span class="mini-pill">🛡️ ${t.parries || 0} gạt đòn</span>
      <span class="mini-pill">📜 ${t.lessons || 0} buổi dạy bot</span>
    </div>

    <div class="section-label">⚔️ Thành tựu Đấu Trường (${arenaAchs.filter(a => a.done).length}/${arenaAchs.length})</div>
    <div class="ach-grid">${arenaAchs.map(renderAchCard).join('')}</div>

    <div class="section-label">🏡 Thành tựu Làng chính (${villageAchs.filter(a => a.done).length}/${villageAchs.length})</div>
    <div style="font-size:12px;color:#b4cab9;margin:-3px 0 8px">Tiến độ ở Làng chính giúp mở sớm binh khí phụ ⚔️ Song đao và 🔱 Thương ngay khi vào Đấu Trường!</div>
    <div class="ach-grid">${villageAchs.map(renderAchCard).join('')}</div>
  `;
}

// ---- Lobby Rendering ----

function renderStyleCards() {
  const grid = $('#style-grid');
  const styles = info?.styles || Object.values(STYLES).map(s => ({
    id: s.id, icon: s.icon, name: s.name, blurb: s.blurb, hp: s.hp, speed: s.speed, second: s.second,
    moves: { light: s.light.name, heavy: s.heavy.name, dodge: s.dodge.name, skill: s.skill.name, kick: s.kick?.name || null },
  }));
  const brains = info?.brains || {};

  grid.replaceChildren(...styles.map(s => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'style-card';
    btn.dataset.styleId = s.id;
    btn.setAttribute('aria-pressed', String(s.id === selectedStyle));

    const bInfo = brains[s.id];
    const brainNote = bInfo?.inUse
      ? `<span class="brain-tag">🧠 AI ${bInfo.trainedMatches || 0} trận</span>`
      : '';

    btn.innerHTML = `
      <div class="style-top">
        <span class="style-name">${s.icon} ${s.name}</span>
        <div class="style-stats">
          <span class="stat-pill">❤️ ${s.hp}</span>
          <span class="stat-pill">⚡ ${s.speed}</span>
          ${brainNote}
        </div>
      </div>
      <p class="style-blurb">${s.blurb}</p>
      <div class="style-moves">
        <span class="move-chip">Nhẹ: ${s.moves.light}</span>
        <span class="move-chip">Mạnh: ${s.moves.heavy}</span>
        ${s.moves.skill ? `<span class="move-chip" style="border-color:rgba(255,214,102,0.45);color:#ffe488">Võ học: ${s.moves.skill}</span>` : ''}
        <span class="move-chip">Né: ${s.moves.dodge}</span>
        ${s.moves.kick ? `<span class="move-chip">Áp sát: ${s.moves.kick}</span>` : ''}
      </div>
    `;
    btn.addEventListener('click', () => {
      selectedStyle = s.id;
      selectedWeapon2 = pickUnlockedSecond(selectedStyle, selectedWeapon2 === selectedStyle ? null : selectedWeapon2);
      savePrefs();
      renderStyleCards();
      renderWeapon2Cards();
    });
    return btn;
  }));
}

function renderWeapon2Cards() {
  const grid = $('#weapon2-grid');
  if (!grid) return;
  const weapons = info?.weapons || Object.values(WEAPONS).map(w => ({
    id: w.id, icon: w.icon, name: w.name, blurb: w.blurb, speed: w.speed,
    moves: { light: w.light.name, heavy: w.heavy.name, dodge: w.dodge.name, skill: w.skill.name, kick: w.kick?.name || null },
    skillCd: w.skill.cd, chain: w.chain?.length || 1,
  }));
  const defaultSecond = (info?.styles || []).find(s => s.id === selectedStyle)?.second || STYLES[selectedStyle]?.second;
  selectedWeapon2 = pickUnlockedSecond(selectedStyle, selectedWeapon2);

  const secNote = $('#weapon2-section-note');
  if (secNote) {
    if (profile && !profile.unlocks?.swap) {
      const swapRank = rankForUnlock('swap');
      secNote.textContent = `(🔒 Đổi binh khí [Q] mở ở bậc ${swapRank.icon} ${swapRank.name})`;
    } else {
      secNote.textContent = '(đổi linh hoạt trong trận bằng phím Q)';
    }
  }

  grid.replaceChildren(...weapons.map(w => {
    const isPrimary = w.id === selectedStyle;
    const lock = weaponLockOf(w.id);
    const isLocked = !lock.unlocked;
    const isDefault = w.id === defaultSecond;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `weapon2-card${isLocked ? ' locked' : ''}`;
    btn.dataset.weapon2Id = w.id;
    btn.disabled = isPrimary || isLocked;
    btn.setAttribute('aria-pressed', String(!isPrimary && !isLocked && w.id === selectedWeapon2));
    if (isLocked && lock.hint) btn.title = lock.hint;

    const badge = isPrimary
      ? '<span class="w2-tag primary-used">Đang là chính</span>'
      : isLocked
        ? '<span class="w2-tag locked-tag">🔒 Chưa mở</span>'
        : isDefault
          ? '<span class="w2-tag">Gợi ý</span>'
          : `<span class="w2-tag">Chuỗi ${w.chain || 1}</span>`;

    btn.innerHTML = `
      <div class="w2-head">
        <span class="w2-name">${w.icon} ${esc(w.name)}</span>
        ${badge}
      </div>
      <p class="w2-blurb">${esc(w.blurb)}</p>
      <div class="w2-skill">✨ ${esc(w.moves.skill)} (${w.skillCd}s)</div>
      ${isLocked && lock.hint ? `<div class="w2-lock-hint">🔒 ${esc(lock.hint)}</div>` : ''}
    `;
    btn.addEventListener('click', () => {
      if (isPrimary || isLocked) return;
      selectedWeapon2 = w.id;
      savePrefs();
      renderWeapon2Cards();
    });
    return btn;
  }));

  const artNote = $('#art-note');
  if (artNote) {
    const a = info?.art || ART;
    const artLocked = profile && !profile.unlocks?.art;
    const artRank = rankForUnlock('art');
    artNote.innerHTML = `
      <span>${a.icon || '☯️'} Khí công chung: <b>${esc(a.name)}</b> (phím <b>F</b>) — Đòn <b>Đỏ</b> không đỡ/gạt được, gây choáng 0,9s.${artLocked ? ` <b style="color:#ffca84">🔒 Mở ở bậc ${esc(artRank.name)}</b>` : ''}</span>
      <span>⏱ Hồi ${a.cd}s</span>
    `;
  }
}

function renderMapCards() {
  const grid = $('#map-grid');
  const maps = info?.maps || Object.values(ARENA_MAPS);
  grid.replaceChildren(...maps.map(m => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-card';
    btn.dataset.mapId = m.id;
    btn.setAttribute('aria-pressed', String(m.id === selectedMap));

    const pillarTxt = m.pillars?.length ? `${m.pillars.length} cột đá` : 'Không cột · Nhịp nhanh';
    btn.innerHTML = `
      <strong>${m.icon} ${m.name}</strong>
      <span>${m.blurb}</span>
      <div class="map-meta">⏱ ${fmtClock(m.matchSeconds)} · ✨ Giữ 7 cổ vật ${m.holdSeconds}s · ${pillarTxt}</div>
    `;
    btn.addEventListener('click', () => {
      selectedMap = m.id;
      savePrefs();
      renderMapCards();
      if (!inMatch) world.setPreviewMap(m);
    });
    return btn;
  }));
}

function setTabUI(tab) {
  activeTab = tab === 'mybot' ? 'mybot' : tab === 'achievements' ? 'achievements' : 'play';
  for (const b of $$('[data-tab]')) {
    b.setAttribute('aria-selected', String(b.dataset.tab === activeTab));
  }
  $('#tab-play-panel').hidden = activeTab !== 'play';
  $('#tab-achievements-panel').hidden = activeTab !== 'achievements';
  $('#tab-mybot-panel').hidden = activeTab !== 'mybot';
  if (activeTab === 'mybot') {
    myBotUi.refreshBot();
  } else if (activeTab === 'achievements') {
    refreshProfile();
  } else if (selectedMode === 'playerbot') {
    myBotUi.refreshBots();
  }
}

function setModeUI(mode) {
  selectedMode = mode;
  for (const b of $$('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  $('#bot-opts').hidden = mode !== 'bot';
  $('#playerbot-opts').hidden = mode !== 'playerbot';
  $('#code-opts').hidden = mode !== 'code';
  const startBtn = $('#start-btn');
  if (mode === 'bot') startBtn.textContent = '🥊 Vào đấu với máy';
  else if (mode === 'playerbot') {
    startBtn.textContent = '🏆 Thách đấu bot đã chọn';
    myBotUi.refreshBots();
  }
  else if (mode === 'queue') startBtn.textContent = '🌐 Tìm đối thủ ngay';
  else startBtn.textContent = '🔑 Tạo / Vào phòng mã';
}

function setBotStyleUI(style) {
  selectedBotStyle = style;
  savePrefs();
  for (const b of $$('[data-bot-style]')) b.setAttribute('aria-pressed', String(b.dataset.botStyle === style));
}

function setWaitingUI(isWait, code = null) {
  waiting = isWait;
  $('#start-btn').disabled = isWait;
  $('#cancel-wait').hidden = !isWait;
  $('#copy-code').hidden = !code;
  if (code) $('#room-code').value = code;
}

// ---- HUD & Match State ----

function buildRelicPips(containerEl, count) {
  const total = info?.relicCount || RELIC_COUNT;
  if (containerEl.childElementCount !== total + 1) {
    containerEl.replaceChildren();
    for (let i = 0; i < total; i++) {
      const pip = document.createElement('span');
      pip.className = 'relic-pip';
      containerEl.appendChild(pip);
    }
    const lbl = document.createElement('span');
    lbl.className = 'relic-count-lbl';
    containerEl.appendChild(lbl);
  }
  const children = containerEl.children;
  for (let i = 0; i < total; i++) {
    children[i].classList.toggle('on', i < count);
  }
  children[total].textContent = `${count}/${total}`;
}

function updateSkillButton(prefix, name, cd, maxCd, enoughStam, { readyText = 'Sẵn sàng', locked = false, lockText = '' } = {}) {
  const btn = $(`#btn-${prefix}`);
  const nameEl = $(`#sk-${prefix}-name`);
  const subEl = $(`#sk-${prefix}-sub`);
  const maskEl = $(`#sk-${prefix}-cd`);
  if (!btn || !nameEl || !subEl || !maskEl) return;

  btn.classList.toggle('locked', Boolean(locked));
  btn.setAttribute('aria-disabled', String(Boolean(locked)));
  btn.dataset.locked = locked ? 'true' : 'false';

  if (locked) {
    btn.classList.remove('cooling', 'no-stam');
    maskEl.style.height = '0%';
    nameEl.textContent = `🔒 ${name}`;
    subEl.textContent = lockText || 'Chưa mở';
    return;
  }

  nameEl.textContent = name;
  const cooling = cd > 0.02;
  btn.classList.toggle('cooling', cooling);
  btn.classList.toggle('no-stam', !cooling && !enoughStam);

  if (cooling) {
    const pct = Math.min(100, Math.max(0, (cd / Math.max(0.1, maxCd)) * 100));
    maskEl.style.height = `${pct.toFixed(1)}%`;
    subEl.textContent = `${cd.toFixed(1)}s`;
  } else {
    maskEl.style.height = '0%';
    subEl.textContent = enoughStam ? readyText : 'Thiếu lực';
  }
}

function updateMatchHUD(state) {
  if (!state) return;
  const me = state.fighters[mySide];
  const foe = state.fighters[1 - mySide];
  if (!me || !foe) return;

  // Fighter 0 (left = me) & Fighter 1 (right = opponent)
  const pairs = [
    { f: me, idx: 0, isMe: true },
    { f: foe, idx: 1, isMe: false },
  ];
  for (const { f, idx } of pairs) {
    const curWeapon = f.weapon || f.style;
    const otherWeapon = (f.weapons || []).find(w => w !== curWeapon) || secondWeaponFor(f.style, null);
    const canSwap = f.unlocks ? Boolean(f.unlocks.swap) : true;
    $(`#f${idx}-icon`).textContent = WEAPON_ICONS[curWeapon] || '🥊';
    const w2El = $(`#f${idx}-w2`);
    if (w2El) {
      w2El.hidden = !canSwap;
      if (canSwap) {
        w2El.textContent = WEAPON_ICONS[otherWeapon] || '';
        w2El.title = `Binh khí phụ: ${WEAPONS[otherWeapon]?.name || otherWeapon}`;
      }
    }
    const rankEl = $(`#f${idx}-rank`);
    if (rankEl) {
      if (Number.isInteger(f.rank)) {
        const r = rankById(f.rank);
        rankEl.hidden = false;
        rankEl.textContent = r.icon;
        rankEl.title = `Bậc ${r.name}`;
      } else {
        rankEl.hidden = true;
      }
    }
    $(`#f${idx}-name`).textContent = f.ko ? `${f.name} (Gục ${Math.ceil(f.respawn)}s)` : f.name;

    const rallyOn = Boolean(f.rally) && !f.ko;
    const rallyEl = $(`#f${idx}-rally`);
    if (rallyEl) {
      const pct = Math.round((info?.rallySpeed ?? 0.15) * 100);
      rallyEl.textContent = `💨 Gượng dậy +${pct}%`;
      rallyEl.hidden = !rallyOn;
    }
    if (rallyOn && !prevRally[idx]) {
      audio.rally();
    }
    prevRally[idx] = rallyOn;
    $(`#f${idx}-hp-txt`).textContent = `${f.hp}/${f.maxHp}`;
    const hpPct = Math.max(0, Math.min(100, (f.hp / Math.max(1, f.maxHp)) * 100));
    const hpBar = $(`#f${idx}-hp-bar`);
    hpBar.style.width = `${hpPct.toFixed(1)}%`;
    hpBar.classList.toggle('hp-low', hpPct <= 28);

    $(`#f${idx}-stam-bar`).style.width = `${Math.max(0, Math.min(100, f.stamina)).toFixed(1)}%`;
    buildRelicPips($(`#f${idx}-relics`), f.relics || 0);
  }

  // Lesson progress pill (countdown to minSeconds)
  const lessonPill = $('#lesson-pill');
  if (lessonPill && currentLesson) {
    const modeObj = (info?.myBot?.modes || []).find(m => m.id === currentLesson.mode);
    const focusObj = (info?.myBot?.focuses || []).find(fc => fc.id === currentLesson.focus);
    const minSec = currentLesson.minSeconds || info?.myBot?.minLessonSeconds || 20;
    const ready = state.time >= minSec;
    lessonPill.hidden = false;
    lessonPill.classList.toggle('ready', ready);
    const modeLabel = modeObj ? `${modeObj.icon} ${modeObj.name}` : '🎓 Buổi tập';
    const focusLabel = focusObj ? `${focusObj.icon} ${focusObj.name}` : '';
    const timeLabel = ready
      ? `✅ Đủ ${minSec}s (tính lượt)`
      : `⏱ ${Math.floor(state.time)}/${minSec}s mới tính lượt`;
    lessonPill.textContent = [modeLabel, focusLabel, timeLabel].filter(Boolean).join(' · ');
  } else if (lessonPill) {
    lessonPill.hidden = true;
  }

  // Clock
  const remaining = Math.max(0, state.matchSeconds - state.time);
  const clockEl = $('#clock-time');
  clockEl.textContent = fmtClock(remaining);
  clockEl.classList.toggle('urgent', remaining <= 15);
  $('#clock-map').textContent = `${currentMapDef?.icon || '🏯'} ${currentMapDef?.name || ''}`;

  // 7-relic hold banner
  const holder = state.fighters.find(f => !f.ko && f.relics >= (info?.relicCount || RELIC_COUNT) && f.holdT > 0);
  const holdBanner = $('#hold-banner');
  if (holder && state.holdSeconds > 0) {
    const isMeHolding = holder.side === mySide;
    const left = Math.max(0, state.holdSeconds - holder.holdT);
    const pct = Math.min(100, (holder.holdT / state.holdSeconds) * 100);
    holdBanner.hidden = false;
    holdBanner.classList.toggle('danger', !isMeHolding);
    const rallyPct = Math.round((info?.rallySpeed ?? 0.15) * 100);
    $('#hold-text').textContent = isMeHolding
      ? `✨ Bạn giữ đủ 7 cổ vật! Trụ thêm ${left.toFixed(1)}s để THẮNG! (Đối thủ đang Gượng dậy +${rallyPct}%)`
      : `⚠️ ${holder.name} giữ đủ 7 cổ vật! 💨 Bạn đang Gượng dậy (+${rallyPct}% tốc độ) — chặn ngay còn ${left.toFixed(1)}s!`;
    $('#hold-fill').style.width = `${pct.toFixed(1)}%`;

    const secInt = Math.ceil(left);
    if (secInt !== lastHoldSecSpoken && secInt > 0 && secInt <= 8) {
      lastHoldSecSpoken = secInt;
      audio.holdTick(secInt <= 3);
    }
  } else {
    holdBanner.hidden = true;
    lastHoldSecSpoken = -1;
  }

  // Auto-fight button sync
  if (Boolean(me.auto) !== autoEnabled) {
    autoEnabled = Boolean(me.auto);
    syncAutoButton();
  }

  // Skill buttons with dynamic weapon, cooldowns, chain & rank locks
  const unlocks = me.unlocks || { skill: true, swap: true, art: true };
  const skillRank = rankForUnlock('skill');
  const swapRank = rankForUnlock('swap');
  const artRank = rankForUnlock('art');

  const curWId = me.weapon || me.style;
  const otherWId = (me.weapons || []).find(w => w !== curWId) || secondWeaponFor(me.style, null);
  const W = WEAPONS[curWId] || STYLES[me.style] || STYLES.boxer;
  const WOther = WEAPONS[otherWId] || WEAPONS.dao;
  const cdMult = currentMapDef?.id === 'loi-dai-gio' ? 0.8 : 1;
  const closeToFoe = !foe.ko && Math.hypot(me.x - foe.x, me.z - foe.z) < (W.kickWithin || 0);
  const lightMove = W.kick && closeToFoe ? W.kick : W.light;

  updateSkillButton('light', lightMove.name, me.cd.light, lightMove.cd * cdMult, me.stamina >= lightMove.stamina);
  const lightExtra = $('#sk-light-extra');
  if (lightExtra) {
    const chainLen = W.chain?.length || 1;
    lightExtra.textContent = me.combo > 0 ? `${((me.combo - 1) % chainLen) + 1}/${chainLen}` : '';
  }

  updateSkillButton('heavy', W.heavy.name, me.cd.heavy, W.heavy.cd * cdMult, me.stamina >= W.heavy.stamina, {
    readyText: W.heavy.unblockable ? '🔴 Không đỡ' : !W.heavy.ranged ? '🟡 Đòn nặng' : 'Sẵn sàng',
  });
  updateSkillButton('skill', W.skill.name, me.cd.skill || 0, W.skill.cd * cdMult, me.stamina >= W.skill.stamina, {
    readyText: W.skill.ranged ? 'Sẵn sàng' : '🟡 Võ học',
    locked: !unlocks.skill,
    lockText: `Mở ở bậc ${skillRank.name}`,
  });
  const skOtherEl = $('#sk-skill-other');
  if (skOtherEl) {
    if (unlocks.skill && unlocks.swap) {
      const ocd = me.cd.skillOther || 0;
      skOtherEl.textContent = ocd > 0.05 ? `${WOther.icon}${ocd.toFixed(0)}s` : `${WOther.icon}✓`;
    } else {
      skOtherEl.textContent = '';
    }
  }

  updateSkillButton('art', `${ART.icon} ${ART.name}`, me.cd.art || 0, ART.cd * cdMult, me.stamina >= ART.stamina, {
    readyText: '🔴 Không đỡ',
    locked: !unlocks.art,
    lockText: `Mở ở bậc ${artRank.name}`,
  });

  const swapCd = me.cd.swap || 0;
  updateSkillButton('swap', unlocks.swap ? `⇄ ${WOther.icon} ${WOther.name}` : 'Binh khí phụ', swapCd, SWAP_CD, true, {
    readyText: 'Sẵn sàng',
    locked: !unlocks.swap,
    lockText: `Mở ở bậc ${swapRank.name}`,
  });
  const swapExtra = $('#sk-swap-extra');
  if (swapExtra) {
    if (unlocks.swap && unlocks.skill) {
      const ocd = me.cd.skillOther || 0;
      swapExtra.textContent = ocd > 0.05 ? `Võ ${ocd.toFixed(0)}s` : 'Võ ✓';
    } else {
      swapExtra.textContent = '';
    }
  }

  updateSkillButton('dodge', W.dodge.name, me.cd.dodge, W.dodge.cd * cdMult, me.stamina >= W.dodge.stamina);

  const blockBtn = $('#btn-block');
  const blockingNow = blockKeyHeld || blockBtnHeld || me.act?.kind === 'block';
  blockBtn.classList.toggle('active-hold', blockingNow);
  $('#sk-block-sub').textContent = W.parry ? 'Gạt 0,25s' : 'Gạt 0,18s';

  // Combo floating banner above skill dock (simplified: chain only)
  const comboBanner = $('#combo-banner');
  if (comboBanner) {
    if (!me.ko && me.combo >= 2) {
      comboBanner.hidden = false;
      $('#combo-text').textContent = `🔥 CHUỖI ×${me.combo}`;
      $('#combo-hint').textContent = 'Đánh liền để giữ chuỗi';
    } else {
      comboBanner.hidden = true;
    }
  }
}

function syncAutoButton() {
  const btn = $('#auto-btn');
  btn.disabled = Boolean(currentLesson);
  btn.setAttribute('aria-pressed', String(autoEnabled));
  if (currentLesson) {
    btn.textContent = '🎓 Đang tập (tự đánh)';
    btn.title = 'Không thể bật máy đánh thay trong buổi tập cho bot.';
  } else {
    btn.textContent = autoEnabled ? '🤖 Đánh thay: BẬT [T]' : '🤖 Đánh thay [T]';
    btn.title = 'Bật/tắt máy đánh thay bạn (phím T). Bấm di chuyển hoặc ra đòn sẽ tự tắt.';
  }
}

function handleEventsAudioAndCallout(state) {
  if (!Array.isArray(state.events)) return;
  for (const ev of state.events) {
    switch (ev.type) {
      case 'windup': {
        const w = ev.weapon || (typeof ev.who === 'number' ? state.fighters?.[ev.who]?.weapon : null);
        if (ev.glow === 'red') {
          audio.charge({ unblockable: true });
        } else if (ev.glow === 'gold') {
          audio.charge({ gold: true });
        } else if (ev.move === 'heavy' || ev.move === 'skill') {
          audio.charge({ ranged: w === 'archer' || (w === 'sword' && ev.move === 'skill') });
        }
        break;
      }
      case 'skill': {
        audio.skill(ev.weapon || 'sword');
        const icon = WEAPON_ICONS[ev.weapon] || '✨';
        const isMe = ev.who === mySide;
        showCallout(
          `${icon} ${(ev.name || 'VÕ HỌC').toUpperCase()}!`,
          isMe ? 'Tuyệt chiêu võ học!' : `${state.fighters?.[ev.who]?.name || 'Đối thủ'} tung võ học!`,
          isMe ? 'good' : 'danger',
          1250
        );
        break;
      }
      case 'art': {
        audio.art();
        const isMe = ev.who === mySide;
        showCallout(
          `☯️ ${(ev.name || 'THÁI CỰC CHƯỞNG').toUpperCase()}!`,
          isMe ? 'Khí công đỏ — không thể đỡ, choáng 0,9s!' : 'Đòn Đỏ không thể đỡ — né ngay!',
          isMe ? 'good' : 'danger',
          1450
        );
        break;
      }
      case 'swap': {
        audio.swap();
        break;
      }
      case 'hit':
        audio.hit({
          heavy: Boolean(ev.heavy),
          combo: Boolean(ev.combo),
          skill: Boolean(ev.skill),
          art: Boolean(ev.art),
        });
        break;
      case 'throw':
        audio.throwSlam();
        break;
      case 'block':
        audio.block();
        break;
      case 'parry':
        audio.parry(Boolean(ev.gold));
        if (ev.who === mySide) {
          showCallout(
            ev.gold ? '✨ GẠT ĐÒN VÀNG CHUẨN!' : '✨ GẠT ĐÒN CHUẨN!',
            'Đối thủ bị khựng — phản công ngay!',
            'good',
            1450
          );
        } else {
          showCallout('⚡ Bị đối thủ gạt đòn!', 'Bạn bị khựng trong giây lát!', 'danger', 1350);
        }
        break;
      case 'dodge':
        audio.dodge();
        break;
      case 'evade':
        audio.evade();
        break;
      case 'whiff':
        audio.whiff();
        break;
      case 'shot':
        audio.shot(Boolean(ev.heavy), { skill: Boolean(ev.skill), weapon: ev.weapon });
        break;
      case 'thud':
        audio.thud();
        break;
      case 'pickup':
        audio.pickup(ev.n || 1);
        if (ev.n >= (info?.relicCount || RELIC_COUNT)) {
          if (ev.who === mySide) showCallout('✨ BẠN ĐÃ ĐỦ 7 CỔ VẬT!', `Giữ vững ${state.holdSeconds} giây để chiến thắng!`, 'good', 2200);
          else showCallout('⚠️ ĐỐI THỦ ĐỦ 7 CỔ VẬT!', 'Đánh đòn mạnh hoặc hạ gục để làm rơi cổ vật!', 'danger', 2400);
        }
        break;
      case 'drop':
        audio.drop();
        break;
      case 'ko':
        audio.ko();
        if (ev.who === mySide) showCallout('☠ BẠN ĐÃ BỊ HẠ GỤC!', 'Đánh rơi hết cổ vật · Hồi sinh sau 3 giây', 'danger', 2400);
        else showCallout('🔥 HẠ GỤC ĐỐI THỦ!', 'Nhặt ngay số cổ vật vừa rơi ra!', 'good', 2000);
        break;
      case 'respawn':
        audio.respawn();
        break;
      default:
        break;
    }
  }
}

// ---- WebSocket & Match Lifecycle ----

function closeSocket() {
  if (inputTimer) { clearInterval(inputTimer); inputTimer = null; }
  if (ws) {
    try { ws.close(); } catch { /* ignore */ }
    ws = null;
  }
}

function setMatchOverlaysVisible(active) {
  $('#fight-hud').hidden = !active;
  $('#top-left-bar').hidden = !active;
  $('#action-dock').hidden = !active;
  $('#touch-pad').hidden = !active;
  if (!active) {
    $('#hold-banner').hidden = true;
    $('#lesson-pill').hidden = true;
  }
}

function startLessonMatch({ mode, focus, botStyle, style, map }) {
  const hello = { t: 'hello', lesson: mode, focus, map };
  if (mode === 'copy') {
    if (botStyle && STYLES[botStyle]) hello.botStyle = botStyle;
    const myBotStyle = myBotUi.getMyBot()?.style || selectedStyle;
    hello.weapon2 = secondWeaponFor(myBotStyle, selectedWeapon2);
  } else if (mode === 'spar') {
    hello.style = STYLES[style] ? style : selectedStyle;
    hello.weapon2 = secondWeaponFor(hello.style, selectedWeapon2);
  }
  startConnection(hello, { isLesson: true });
}

function startConnection(customHello = null, { isLesson = false } = {}) {
  audio.unlock();
  closeSocket();
  setLobbyStatus('');
  myBotUi.setMyBotStatus('');
  pendingCopyFinish = false;

  let hello = customHello;
  if (!hello) {
    hello = {
      t: 'hello',
      style: selectedStyle,
      weapon2: secondWeaponFor(selectedStyle, selectedWeapon2),
      map: selectedMap,
    };
    if (selectedMode === 'bot') {
      hello.vsBot = true;
      if (selectedBotStyle !== 'random' && STYLES[selectedBotStyle]) hello.botStyle = selectedBotStyle;
    } else if (selectedMode === 'playerbot') {
      const ownerId = selectedBotOwner || myBotUi.getSelectedBotOwner();
      if (!ownerId) {
        setLobbyStatus('Hãy chọn một bot người chơi trong danh sách (hoặc tạo bot ở mục Bot của tôi).', true);
        return;
      }
      hello.vsBot = true;
      hello.botOwner = ownerId;
    } else if (selectedMode === 'code') {
      let code = $('#room-code').value.trim().toUpperCase();
      if (!code) {
        code = makeCode();
        $('#room-code').value = code;
      }
      if (!/^[A-Za-z0-9]{3,12}$/.test(code)) {
        setLobbyStatus('Mã phòng cần từ 3 đến 12 ký tự chữ hoặc số.', true);
        return;
      }
      hello.code = code;
    }
  }

  lastMatchHello = { ...hello };
  lastMatchWasLesson = Boolean(isLesson || hello.lesson);

  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sock = new WebSocket(`${proto}//${location.host}/arena`);
  ws = sock;
  setWaitingUI(true);
  if (lastMatchWasLesson) myBotUi.setMyBotStatus('Đang mở buổi tập…');
  else setLobbyStatus('Đang kết nối Đấu Trường…');

  sock.addEventListener('open', () => {
    sock.send(JSON.stringify(hello));
  });

  sock.addEventListener('message', ev => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }

    if (msg.t === 'waiting') {
      setWaitingUI(true, msg.code || null);
      setLobbyStatus(msg.code
        ? `Phòng mã ${msg.code} đã mở — gửi mã này cho bạn để vào đấu!`
        : `Đang tìm đối thủ trên sân ${ARENA_MAPS[selectedMap]?.name || selectedMap}…`);
      return;
    }

    if (msg.t === 'start') {
      inMatch = true;
      myBotUi.setInMatch(true);
      setWaitingUI(false);
      setLobbyStatus('');
      myBotUi.setMyBotStatus('');
      mySide = msg.you.side;
      currentState = msg.state;
      currentLesson = msg.lesson || null;
      prevRally = [false, false];
      const mapsList = msg.info?.maps || info?.maps || Object.values(ARENA_MAPS);
      currentMapDef = mapsList.find(m => m.id === msg.state.map) || ARENA_MAPS[msg.state.map] || ARENA_MAPS['san-dinh'];
      autoEnabled = Boolean(msg.state.fighters[mySide]?.auto);
      syncAutoButton();
      pendingAct = null;
      lastSentBlock = false;
      lastHoldSecSpoken = -1;

      $('#lobby-overlay').hidden = true;
      $('#end-overlay').hidden = true;
      setMatchOverlaysVisible(true);

      world.loadMatch({
        mapDef: currentMapDef,
        side: mySide,
        state: msg.state,
        labels: { ...DEFAULT_ACTION_LABELS, ...(info?.actionLabels || {}) },
      });
      updateMatchHUD(msg.state);
      audio.matchStart();

      const me = msg.state.fighters[mySide];
      const foe = msg.state.fighters[1 - mySide];
      if (currentLesson) {
        const isCopy = currentLesson.mode === 'copy';
        const minS = currentLesson.minSeconds || 20;
        showCallout(
          isCopy ? `🪞 BUỔI TẬP: DẠY THEO TAY` : `🥋 ĐẤU TẬP VỚI "${currentLesson.botName || foe.name}"`,
          isCopy
            ? `Đánh ít nhất ${minS}s — bot đang ghi nhớ từng bước đi và đòn đánh của bạn!`
            : `Đánh ít nhất ${minS}s — bot đang học trực tiếp từ trận đấu này!`,
          'good',
          2600
        );
      } else {
        showCallout(
          `🥊 KHAI CUỘC · ${currentMapDef.name.toUpperCase()}`,
          `${STYLE_ICONS[me.style]} ${me.name} vs ${STYLE_ICONS[foe.style]} ${foe.name}`,
          'good',
          2000
        );
      }

      if (inputTimer) clearInterval(inputTimer);
      inputTimer = setInterval(() => sendInput(false), 50);
      return;
    }

    if (msg.t === 'state') {
      currentState = msg.state;
      world.applyState(msg.state);
      updateMatchHUD(msg.state);
      handleEventsAudioAndCallout(msg.state);
      return;
    }

    if (msg.t === 'auto') {
      autoEnabled = Boolean(msg.enabled);
      syncAutoButton();
      if (msg.reason === 'lesson') {
        showToast('🚫 Không thể bật Đánh thay trong buổi tập cho bot!');
      } else if (msg.reason === 'manual') {
        showToast('🎮 Đã trả quyền điều khiển về tay bạn');
      } else if (autoEnabled) {
        showToast(msg.brain ? '🤖 Đã bật Não AI đánh thay' : '🤖 Đã bật Máy đánh thay (bấm phím để lấy lại tay)');
      } else {
        showToast('🎮 Đã tắt Máy đánh thay');
      }
      return;
    }

    if (msg.t === 'opponentLeft') {
      showCallout('🚪 Đối thủ đã rời sân', 'Bạn giành chiến thắng!', 'good', 2400);
      return;
    }

    if (msg.t === 'finished') {
      inMatch = false;
      myBotUi.setInMatch(false);
      if (inputTimer) { clearInterval(inputTimer); inputTimer = null; }
      showEndOverlay(msg);
      return;
    }

    if (msg.t === 'lessonDone') {
      pendingCopyFinish = false;
      if (msg.lesson) {
        renderEndLessonBox(msg.lesson, true);
        if (msg.lesson.bot) myBotUi.applyBotSnapshot(msg.lesson.bot);
        myBotUi.refreshBots();
        const rematchBtn = $('#rematch-now-btn');
        if (rematchBtn) {
          const left = msg.lesson.lessonsLeft ?? 0;
          rematchBtn.disabled = left <= 0;
          rematchBtn.hidden = left <= 0;
        }
        showToast('🪞 Bot đã học bắt chước xong!', 2600);
      }
      return;
    }

    if (msg.t === 'error') {
      setWaitingUI(false);
      const errMsg = msg.message || 'Có lỗi xảy ra.';
      if (lastMatchWasLesson) myBotUi.setMyBotStatus(errMsg, true);
      else setLobbyStatus(errMsg, true);
      showToast(errMsg, 3200);
      closeSocket();
    }
  });

  sock.addEventListener('close', () => {
    if (ws !== sock) return;
    ws = null;
    if (inputTimer) { clearInterval(inputTimer); inputTimer = null; }
    if (waiting) {
      setWaitingUI(false);
      const m = 'Đã ngắt kết nối khỏi máy chủ.';
      if (lastMatchWasLesson) myBotUi.setMyBotStatus(m, true);
      else setLobbyStatus(m, true);
    } else if (inMatch) {
      inMatch = false;
      myBotUi.setInMatch(false);
      showToast('Mất kết nối tới trận đấu.');
      returnToLobby();
    } else if (pendingCopyFinish && !$('#end-overlay').hidden) {
      // Socket closed while background copy training finished -> refresh from REST
      pendingCopyFinish = false;
      myBotUi.refreshBot().then(bot => {
        if (!bot || bot.busy) return;
        const last = bot.lessons?.[bot.lessons.length - 1];
        if (last) {
          renderEndLessonBox({
            mode: last.mode,
            focus: last.focus,
            counted: true,
            lessonsLeft: bot.lessonsLeft,
            result: last.result,
            bot,
          }, true);
        }
      });
    }
  });
}

function renderEndLessonBox(lesson, isDoneNow = false) {
  const box = $('#end-lesson-box');
  if (!box) return;
  if (!lesson) {
    box.hidden = true;
    return;
  }

  const limit = info?.myBot?.lessonLimit || 30;
  const minSec = currentLesson?.minSeconds || info?.myBot?.minLessonSeconds || 20;
  const modeObj = (info?.myBot?.modes || []).find(m => m.id === lesson.mode);
  const focusObj = (info?.myBot?.focuses || []).find(fc => fc.id === lesson.focus);
  const modeTxt = modeObj ? `${modeObj.icon} ${modeObj.name}` : '🎓 Buổi tập';
  const focusTxt = focusObj ? `${focusObj.icon} ${focusObj.name}` : '';
  const r = lesson.result || {};

  box.hidden = false;
  if (!lesson.counted) {
    box.className = 'end-lesson-box skipped';
    box.innerHTML = `
      <div class="end-lesson-title">⏱ Buổi tập chưa đủ ${minSec} giây — Không tốn lượt</div>
      <div>${modeTxt}${focusTxt ? ` · ${focusTxt}` : ''} mới kéo dài <b>${r.seconds ?? 0}s</b> nên bot chưa thay đổi. Còn nguyên <b>${lesson.lessonsLeft}/${limit}</b> lượt tập.</div>
    `;
    return;
  }

  if (lesson.learning && !isDoneNow) {
    box.className = 'end-lesson-box learning';
    box.innerHTML = `
      <div class="end-lesson-title">⏳ Đang dạy bot bắt chước… (${r.samples ?? 0} mẫu hành động)</div>
      <div>Bot đang học theo các bước bạn vừa đánh trong <b>${r.seconds ?? 0}s</b> (${focusTxt}). Chờ vài giây để hoàn tất…</div>
    `;
    return;
  }

  box.className = 'end-lesson-box';
  const extra = lesson.mode === 'copy'
    ? `Đã ghi <b>${r.samples ?? 0} mẫu</b>${typeof r.agree === 'number' ? ` · Độ khớp với bạn: <b>${Math.round(r.agree * 100)}%</b>` : ''}. `
    : `Bot đã học tăng cường suốt <b>${r.seconds ?? 0}s</b> trận đấu. `;
  box.innerHTML = `
    <div class="end-lesson-title">✅ Hoàn thành buổi ${modeTxt}! (Đã tính 1 lượt)</div>
    <div>${extra}Bài tập: ${focusTxt} · Còn lại <b>${lesson.lessonsLeft}/${limit}</b> lượt tập.</div>
  `;
}

function renderEndProgressBox(progress, snapshotProfile = profile) {
  const box = $('#end-progress-box');
  if (!box) return;
  if (user?.isAdmin) {
    box.hidden = true;
    return;
  }
  if (!progress) {
    box.hidden = false;
    box.className = 'end-progress-box short';
    box.innerHTML = '⏱ Trận đấu ngắn hơn 20 giây — chưa tính kinh nghiệm và nhiệm vụ.';
    return;
  }

  const ranks = getRanks();
  const rObj = rankById(progress.rank);
  const nextObj = ranks.find(r => r.id === progress.rank + 1) || null;
  const prevAt = rObj?.at || 0;
  const pct = nextObj
    ? Math.max(0, Math.min(100, Math.round(((progress.xp - prevAt) / Math.max(1, nextObj.at - prevAt)) * 100)))
    : 100;

  const questLookup = id => (snapshotProfile?.quests?.list || []).find(q => q.id === id);
  const achLookup = id => (snapshotProfile?.achievements || []).find(a => a.id === id);
  const weaponLookup = id => (info?.weapons || []).find(w => w.id === id) || WEAPONS[id];

  const unlockedNames = (rObj?.unlocks || []).map(k => (
    k === 'skill' ? 'Võ học (R)' : k === 'swap' ? 'Binh khí phụ & Đổi binh khí (Q)' : k === 'art' ? 'Khí công Thái Cực Chưởng (F)' : k
  ));

  const rewards = [];
  for (const id of progress.newWeapons || []) {
    const w = weaponLookup(id);
    rewards.push(`<div class="end-reward-item weapon"><span>🔓 Mở khoá binh khí mới: ${esc(w?.icon || '⚔️')} ${esc(w?.name || id)}</span><span>Dùng ngay!</span></div>`);
  }
  for (const id of progress.achievements || []) {
    const a = achLookup(id);
    rewards.push(`<div class="end-reward-item"><span>🏅 Thành tựu mới: <b>${esc(a?.icon || '🏅')} ${esc(a?.name || id)}</b></span><span style="color:#ffe28a">${a?.xp ? `+${a.xp} KN` : '✓'}</span></div>`);
  }
  for (const id of progress.quests || []) {
    const q = questLookup(id);
    rewards.push(`<div class="end-reward-item"><span>📋 Xong nhiệm vụ: <b>${esc(q?.icon || '✓')} ${esc(q?.name || id)}</b></span><span style="color:#7ef7dc">${q?.xp ? `+${q.xp} KN` : '✓'}</span></div>`);
  }

  box.hidden = false;
  box.className = 'end-progress-box';
  box.innerHTML = `
    <div class="end-xp-row">
      <span class="end-xp-gain">+${progress.xpGained} kinh nghiệm</span>
      <span>${esc(rObj.icon)} <b>Bậc ${esc(rObj.name)}</b> · ${nextObj ? `${progress.xp}/${nextObj.at} KN` : `${progress.xp} KN (Tối đa)`}</span>
    </div>
    <div class="xp-track"><div class="xp-fill" style="width:${pct}%"></div></div>
    ${progress.rankUp ? `
      <div class="end-rankup-banner">
        <div class="end-rankup-title">🎉 LÊN BẬC ${esc(rObj.icon)} ${esc(rObj.name.toUpperCase())}!</div>
        <div>${unlockedNames.length ? `Đã mở: <b>${esc(unlockedNames.join(', '))}</b> — ` : ''}${esc(rObj.blurb)}</div>
      </div>
    ` : ''}
    ${rewards.length ? `<div class="end-rewards-list">${rewards.join('')}</div>` : ''}
  `;
}

function showEndOverlay(msg) {
  const { winner, reason, you, stats, lesson, progress } = msg;
  const won = winner === you;
  const draw = winner === 'draw';

  $('#end-badge').textContent = draw ? '🤝' : won ? '🏆' : '💀';
  $('#end-title').textContent = draw ? 'HOÀ TRẬN!' : won ? 'CHIẾN THẮNG!' : 'THẤT BẠI!';

  const reasonText = reason === 'hold'
    ? (won ? 'Bạn đã giữ đủ 7 cổ vật trọn vẹn thời gian quy định!' : 'Đối thủ đã giữ đủ 7 cổ vật đủ lâu để giành chiến thắng.')
    : reason === 'forfeit'
      ? (won ? 'Đối thủ đã bỏ cuộc giữa trận.' : 'Bạn đã bỏ cuộc.')
      : (draw ? 'Hết giờ — hai bên ngang tài ngang sức!' : won ? 'Hết giờ — bạn dẫn trước đối thủ!' : 'Hết giờ — đối thủ dẫn trước.');
  $('#end-reason').textContent = reasonText;

  // Progress & rank-up box (render immediately, then refresh profile to ensure names & lobby sync)
  const prevProfile = profile;
  renderEndProgressBox(progress || null, prevProfile);
  refreshProfile().then(fresh => {
    if (!$('#end-overlay').hidden && progress) {
      renderEndProgressBox(progress, fresh || prevProfile);
    }
  });

  // Lesson result card & bot snapshot sync
  pendingCopyFinish = Boolean(lesson?.learning);
  renderEndLessonBox(lesson || null, false);
  if (lesson?.bot) {
    myBotUi.applyBotSnapshot(lesson.bot);
  }
  myBotUi.refreshBots();

  const rematchBtn = $('#rematch-now-btn');
  const backBtn = $('#back-lobby-btn');
  if (lesson) {
    const left = lesson.lessonsLeft ?? 0;
    rematchBtn.textContent = '🔄 Tập thêm buổi nữa';
    rematchBtn.hidden = left <= 0;
    rematchBtn.disabled = Boolean(lesson.learning) || left <= 0;
    backBtn.textContent = '🧠 Về trang Bot của tôi';
  } else {
    rematchBtn.textContent = '🔄 Đấu lại ngay';
    rematchBtn.hidden = false;
    rematchBtn.disabled = false;
    backBtn.textContent = '⚙️ Đổi lối đánh';
  }

  const meS = stats[you] || {};
  const foeS = stats[1 - you] || {};
  $('#end-h0').textContent = `${STYLE_ICONS[meS.style] || ''} ${meS.name || 'Bạn'}`;
  $('#end-h1').textContent = `${STYLE_ICONS[foeS.style] || ''} ${foeS.name || 'Đối thủ'}`;

  const rows = [
    ['✨ Cổ vật cuối trận', `${meS.relics ?? 0} / 7`, `${foeS.relics ?? 0} / 7`, true],
    ['☠ Hạ gục đối thủ', meS.kos ?? 0, foeS.kos ?? 0, true],
    ['💥 Sát thương gây ra', meS.dealt ?? 0, foeS.dealt ?? 0, false],
    ['🎯 Đòn đánh trúng', meS.hits ?? 0, foeS.hits ?? 0, false],
    ['🌀 Võ học / Khí công', `${meS.skills ?? 0} / ${meS.arts ?? 0}`, `${foeS.skills ?? 0} / ${foeS.arts ?? 0}`, false],
    ['✨ Gạt đòn / Đỡ', `${meS.parries ?? 0} / ${meS.blocks ?? 0}`, `${foeS.parries ?? 0} / ${foeS.blocks ?? 0}`, false],
    ['📥 Số lần nhặt cổ vật', meS.picks ?? 0, foeS.picks ?? 0, false],
  ];
  $('#end-tbody').innerHTML = rows.map(([label, v0, v1, hl]) =>
    `<tr class="${hl ? 'hl' : ''}"><td>${label}</td><td>${v0}</td><td>${v1}</td></tr>`
  ).join('');

  $('#end-overlay').hidden = false;
  if (progress?.rankUp) audio.rankUp();
  else if (won) audio.victory();
  else if (!draw) audio.defeat();
}

function returnToLobby(targetTab = null) {
  closeSocket();
  inMatch = false;
  pendingCopyFinish = false;
  const wasLesson = Boolean(currentLesson || lastMatchWasLesson);
  currentLesson = null;
  myBotUi.setInMatch(false);
  setWaitingUI(false);
  setMatchOverlaysVisible(false);
  $('#end-overlay').hidden = true;
  $('#lobby-overlay').hidden = false;
  setTabUI(targetTab || (wasLesson ? 'mybot' : 'play'));
  refreshProfile();
  myBotUi.refreshBot();
  myBotUi.refreshBots();
  const mapObj = (info?.maps || Object.values(ARENA_MAPS)).find(m => m.id === selectedMap) || ARENA_MAPS['san-dinh'];
  world.setPreviewMap(mapObj);
}

// ---- Input Reading & Sending ----

function computeMoveVector() {
  let forward = 0;
  let right = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp') || touchDirs.has('up')) forward += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown') || touchDirs.has('down')) forward -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight') || touchDirs.has('right')) right += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft') || touchDirs.has('left')) right -= 1;
  if (!forward && !right) return { mx: 0, mz: 0 };

  const cam = world.getCameraVectors();
  let mx = cam.fwdX * forward + cam.rightX * right;
  let mz = cam.fwdZ * forward + cam.rightZ * right;
  const len = Math.hypot(mx, mz) || 1;
  return { mx: mx / len, mz: mz / len };
}

function sendInput(immediate = false) {
  if (!inMatch || !ws || ws.readyState !== WebSocket.OPEN) return;
  const { mx, mz } = computeMoveVector();
  const block = blockKeyHeld || blockBtnHeld;
  const act = pendingAct;
  pendingAct = null;

  // Khi đang bật Đánh thay, chỉ gửi nếu người chơi thực sự bấm di chuyển / đòn / đỡ
  if (autoEnabled && !immediate && Math.hypot(mx, mz) < 0.1 && !act && !block && !lastSentBlock) {
    return;
  }
  lastSentBlock = block;
  const payload = { t: 'input', mx: Math.round(mx * 100) / 100, mz: Math.round(mz * 100) / 100, block };
  if (act) payload.act = act;
  ws.send(JSON.stringify(payload));
}

function triggerAct(act) {
  if (!inMatch) return;
  audio.unlock();
  const u = currentState?.fighters?.[mySide]?.unlocks;
  if (u && (act === 'skill' || act === 'swap' || act === 'art') && !u[act]) {
    const r = rankForUnlock(act);
    const label = act === 'skill' ? 'Võ học [R]' : act === 'swap' ? 'Đổi binh khí [Q]' : 'Khí công [F]';
    showToast(`🔒 ${label} mở ở bậc ${r.icon} ${r.name}!`, 1900);
    return;
  }
  pendingAct = act;
  sendInput(true);
}

// ---- Event Listeners ----

window.addEventListener('keydown', ev => {
  if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;
  audio.unlock();

  if (ev.code === 'KeyM' && !ev.repeat) {
    const muted = audio.toggleMute();
    syncMuteBtn();
    showToast(muted ? '🔇 Đã tắt âm thanh' : '🔊 Đã bật âm thanh', 1400);
    return;
  }

  if (!inMatch) return;

  if (ev.code === 'Space') {
    ev.preventDefault();
    if (!ev.repeat) triggerAct('dodge');
    return;
  }
  if (ev.code === 'KeyJ' && !ev.repeat) {
    triggerAct('light');
    return;
  }
  if (ev.code === 'KeyK' && !ev.repeat) {
    triggerAct('heavy');
    return;
  }
  if ((ev.code === 'KeyR' || ev.code === 'KeyU') && !ev.repeat) {
    triggerAct('skill');
    return;
  }
  if ((ev.code === 'KeyF' || ev.code === 'KeyI') && !ev.repeat) {
    triggerAct('art');
    return;
  }
  if (ev.code === 'KeyQ' && !ev.repeat) {
    triggerAct('swap');
    return;
  }
  if (ev.code === 'KeyT' && !ev.repeat) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: 'auto', enabled: !autoEnabled }));
    }
    return;
  }
  if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight' || ev.code === 'KeyL') {
    if (!blockKeyHeld) {
      blockKeyHeld = true;
      sendInput(true);
    }
    return;
  }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyZ', 'KeyC'].includes(ev.code)) {
    ev.preventDefault();
    keys.add(ev.code);
  }
});

window.addEventListener('keyup', ev => {
  keys.delete(ev.code);
  if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight' || ev.code === 'KeyL') {
    blockKeyHeld = false;
    sendInput(true);
  }
});

window.addEventListener('blur', () => {
  keys.clear();
  touchDirs.clear();
  blockKeyHeld = false;
  blockBtnHeld = false;
});

// Mouse combat on canvas: Left = light, Right = heavy, Wheel = zoom
canvas.addEventListener('contextmenu', ev => ev.preventDefault());
canvas.addEventListener('pointerdown', ev => {
  if (!inMatch) return;
  audio.unlock();
  if (ev.button === 0) triggerAct('light');
  else if (ev.button === 2) triggerAct('heavy');
});
canvas.addEventListener('wheel', ev => {
  if (!inMatch) return;
  world.adjustZoom(ev.deltaY * 0.008);
}, { passive: true });

// Skill bar clickable/tappable buttons
$('#btn-light').addEventListener('pointerdown', ev => { ev.preventDefault(); triggerAct('light'); });
$('#btn-heavy').addEventListener('pointerdown', ev => { ev.preventDefault(); triggerAct('heavy'); });
$('#btn-skill').addEventListener('pointerdown', ev => { ev.preventDefault(); triggerAct('skill'); });
$('#btn-art').addEventListener('pointerdown', ev => { ev.preventDefault(); triggerAct('art'); });
$('#btn-swap').addEventListener('pointerdown', ev => { ev.preventDefault(); triggerAct('swap'); });
$('#btn-dodge').addEventListener('pointerdown', ev => { ev.preventDefault(); triggerAct('dodge'); });

const blockBtn = $('#btn-block');
blockBtn.addEventListener('pointerdown', ev => {
  ev.preventDefault();
  audio.unlock();
  blockBtnHeld = true;
  sendInput(true);
});
const releaseBlockBtn = () => {
  if (!blockBtnHeld) return;
  blockBtnHeld = false;
  sendInput(true);
};
blockBtn.addEventListener('pointerup', releaseBlockBtn);
blockBtn.addEventListener('pointerleave', releaseBlockBtn);
blockBtn.addEventListener('pointercancel', releaseBlockBtn);

// Mobile D-pad
for (const btn of $$('#touch-pad [data-dir]')) {
  const dir = btn.dataset.dir;
  btn.addEventListener('pointerdown', ev => { ev.preventDefault(); touchDirs.add(dir); });
  const stop = () => touchDirs.delete(dir);
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointerleave', stop);
  btn.addEventListener('pointercancel', stop);
}

// Top-left match buttons
$('#auto-btn').addEventListener('click', () => {
  audio.unlock();
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ t: 'auto', enabled: !autoEnabled }));
  }
});

function syncMuteBtn() {
  const muted = audio.isMuted();
  const btn = $('#mute-btn');
  btn.textContent = muted ? '🔇' : '🔊';
  btn.setAttribute('aria-pressed', String(muted));
}
$('#mute-btn').addEventListener('click', () => {
  audio.toggleMute();
  syncMuteBtn();
});
syncMuteBtn();

$('#forfeit-btn').addEventListener('click', () => {
  if (!inMatch) return returnToLobby();
  if (!confirm('Bạn có chắc muốn bỏ cuộc trận này không?')) return;
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'forfeit' }));
});

// Lobby tabs & buttons
for (const b of $$('[data-tab]')) b.addEventListener('click', () => setTabUI(b.dataset.tab));
for (const b of $$('[data-mode]')) b.addEventListener('click', () => setModeUI(b.dataset.mode));
for (const b of $$('[data-bot-style]')) b.addEventListener('click', () => setBotStyleUI(b.dataset.botStyle));

$('#gen-code').addEventListener('click', () => {
  $('#room-code').value = makeCode();
});
$('#copy-code').addEventListener('click', async () => {
  const code = $('#room-code').value.trim();
  if (!code) return;
  try {
    await navigator.clipboard.writeText(code);
    showToast(`📋 Đã sao chép mã phòng ${code}`);
  } catch {
    showToast(`Mã phòng: ${code}`);
  }
});
$('#start-btn').addEventListener('click', () => startConnection());
$('#cancel-wait').addEventListener('click', () => {
  closeSocket();
  setWaitingUI(false);
  setLobbyStatus('Đã huỷ chờ.');
});

// End overlay buttons
$('#rematch-now-btn').addEventListener('click', () => {
  $('#end-overlay').hidden = true;
  if (lastMatchWasLesson && lastMatchHello) {
    startConnection({ ...lastMatchHello }, { isLesson: true });
  } else {
    startConnection();
  }
});
$('#back-lobby-btn').addEventListener('click', () => returnToLobby());

window.addEventListener('resize', () => world.resize());

// ---- Main Animation Loop ----
let lastFrame = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
  lastFrame = now;
  if (inMatch) {
    if (keys.has('KeyZ')) world.adjustYaw(-1.75 * dt);
    if (keys.has('KeyC')) world.adjustYaw(1.75 * dt);
  }
  world.render(dt);
}
requestAnimationFrame(loop);

// ---- Bootstrap ----
async function init() {
  setModeUI(selectedMode);
  setBotStyleUI(selectedBotStyle);

  const [meUser, arenaRes] = await Promise.all([
    currentUser(),
    fetch('/api/arena/info', { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  user = meUser;
  info = arenaRes;

  const initMap = (info?.maps || Object.values(ARENA_MAPS)).find(m => m.id === selectedMap) || ARENA_MAPS['san-dinh'];
  world.setPreviewMap(initMap);

  if (!user) {
    $('#lobby-user-line').textContent = 'Chưa đăng nhập tài khoản Mindstead.';
    $('#need-login').hidden = false;
    $('#lobby-body').hidden = true;
    return;
  }

  const liveTxt = info && info.live > 0 ? ` · 🟢 ${info.live} trận đang diễn ra` : '';
  $('#lobby-user-line').textContent = `Đấu sĩ: ${user.name}${liveTxt}`;
  $('#need-login').hidden = true;
  $('#lobby-body').hidden = false;
  await refreshProfile();
  renderStyleCards();
  renderWeapon2Cards();
  renderMapCards();
  setTabUI('play');
  await myBotUi.init({ user, info, profile });
}

init();
