// Giao diện quản lý "Bot của tôi" (tạo bot, 3 kiểu buổi tập × 4 bài tập, tiến độ nền, tính cách & lịch sử)
// và danh sách bot người chơi khác cho mục "Đấu bot người khác" trong Đấu Trường Cổ Vật.
import { STYLES, WEAPONS, ARENA_MAPS } from '../shared/arena.mjs';

const DRILL_COUNT_CHOICES = [1, 3, 5, 10];

const STYLE_ICONS = { boxer: '🥊', wrestler: '🤼', sword: '🗡️', archer: '🏹', dao: '⚔️', spear: '🔱' };
const DEFAULT_ACTION_LABELS = {
  approach: 'Áp sát', retreat: 'Lùi', strafeL: 'Vòng trái', strafeR: 'Vòng phải', relic: 'Nhặt cổ vật',
  light: 'Đòn nhẹ', heavy: 'Đòn mạnh', block: 'Đỡ', dodgeOut: 'Né ra', dodgeIn: 'Né vào', wait: 'Đứng thở',
  skill: 'Võ học', art: 'Khí công', swap: 'Đổi binh khí',
};
const DEFAULT_MODES = [
  { id: 'copy', icon: '🪞', name: 'Dạy theo tay', blurb: 'Bạn tự đánh với máy, bot xem và bắt chước từng bước đi, cú né, đòn đánh.' },
  { id: 'spar', icon: '🥋', name: 'Đấu tập', blurb: 'Bạn đánh với chính bot của mình. Bot học tăng cường ngay trong trận.' },
  { id: 'drill', icon: '⚙️', name: 'Tự luyện', blurb: 'Bot tự đánh 6 trận nhanh với máy theo lối đánh bạn chọn, chạy ở nền.' },
];
const DEFAULT_FOCUSES = [
  { id: 'balanced', icon: '⚖️', name: 'Cân bằng', blurb: 'Thưởng đều cho đánh trúng, giữ máu và giữ cổ vật.' },
  { id: 'attack', icon: '🔥', name: 'Tấn công', blurb: 'Thưởng nhiều cho đánh trúng và hạ gục, ít ngại bị đánh.' },
  { id: 'defense', icon: '🛡️', name: 'Phòng thủ', blurb: 'Phạt nặng khi bị đánh trúng: bot học đỡ, né, giữ khoảng cách.' },
  { id: 'relic', icon: '🏺', name: 'Săn cổ vật', blurb: 'Thưởng nhiều cho nhặt và giữ cổ vật lâu nhất.' },
];

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtShortTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    return `${hh}:${mm} ${dd}/${mo}`;
  } catch {
    return '';
  }
}

export function createMyBotUI({
  onStartLesson,
  onSelectPlayerBot,
  onSwitchTab,
  onToast,
  onProgressChanged,
} = {}) {
  const rootEl = document.querySelector('#mybot-root');
  const statusEl = document.querySelector('#mybot-status');
  const badgeEl = document.querySelector('#tab-mybot-badge');
  const pbotListEl = document.querySelector('#playerbot-list');
  const pbotCountEl = document.querySelector('#pbot-count');
  const refreshPbotsBtn = document.querySelector('#refresh-pbots');

  let user = null;
  let info = null;
  let profile = null;
  let myBot = null;
  let shelf = [];
  let shelfMax = 5;
  let botList = [];
  let selectedBotOwner = null;
  let inMatch = false;
  let pollTimer = null;
  let wasBusyMode = null;
  let pendingReq = false;

  // Local form state
  let createStyle = 'boxer';
  let createWeapon2 = null; // null = mặc định của lối
  let createNameDraft = '';
  let renaming = false;
  let renameDraft = '';
  let lessonMode = 'copy'; // 'copy' | 'spar' | 'drill'
  let lessonFocus = 'balanced'; // 'balanced' | 'attack' | 'defense' | 'relic'
  let lessonFoeStyle = 'random'; // for copy & drill
  let lessonMyStyle = 'boxer'; // for spar
  let lessonMap = 'san-dinh'; // 'san-dinh' | 'loi-dai-gio' | 'random' (for drill)
  let drillCount = 1; // 1 | 3 | 5 | 10

  const getModes = () => info?.myBot?.modes || DEFAULT_MODES;
  const getFocuses = () => info?.myBot?.focuses || DEFAULT_FOCUSES;
  const getStyles = () => info?.styles || Object.values(STYLES);
  const getWeapons = () => info?.weapons || Object.values(WEAPONS);
  const getMaps = () => info?.maps || Object.values(ARENA_MAPS);
  const getLabels = () => ({ ...DEFAULT_ACTION_LABELS, ...(info?.actionLabels || {}) });
  const styleName = id => WEAPONS[id]?.name || STYLES[id]?.name || id || 'Ngẫu nhiên';
  const styleIcon = id => STYLE_ICONS[id] || '🎲';
  const modeMeta = id => getModes().find(m => m.id === id) || { id, icon: '🎓', name: id };
  const focusMeta = id => getFocuses().find(f => f.id === id) || { id, icon: '⚖️', name: id };

  function weaponLockOf(weaponId) {
    if (!profile) return { unlocked: true, hint: null };
    const entry = (profile.weapons || []).find(w => w.id === weaponId);
    if (!entry) return { unlocked: true, hint: null };
    return { unlocked: Boolean(entry.unlocked), hint: entry.hint || info?.weaponLocks?.[weaponId] || null };
  }

  function setStatus(msg = '', isErr = false) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className = isErr ? 'status-msg err' : 'status-msg';
  }

  async function apiJson(url, body = null) {
    const opts = { credentials: 'same-origin' };
    if (body !== null) {
      opts.method = 'POST';
      opts.headers = { 'Content-Type': 'application/json' };
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return { ok: res.ok, status: res.status, data };
  }

  function updateTabBadge() {
    if (!badgeEl) return;
    if (!myBot) {
      badgeEl.textContent = shelf.length > 0 ? `Tủ (${shelf.length})` : 'Chưa tạo';
      badgeEl.className = shelf.length > 0 ? 'tab-badge' : 'tab-badge empty';
      return;
    }
    if (myBot.busy) {
      const b = myBot.busy;
      if (b.mode === 'drill' && b.total) badgeEl.textContent = `⏳ ${b.done || 0}/${b.total}`;
      else if (b.mode === 'create') badgeEl.textContent = '⏳ Đang tạo';
      else badgeEl.textContent = '⏳ Đang học';
      badgeEl.className = 'tab-badge busy';
      return;
    }
    badgeEl.textContent = myBot.lessonsLeft > 0 ? `${myBot.lessonsLeft}/${myBot.lessonLimit}` : 'Hết lượt';
    badgeEl.className = 'tab-badge';
  }

  function schedulePoll() {
    clearTimeout(pollTimer);
    pollTimer = null;
    if (inMatch || !myBot?.busy) return;
    pollTimer = setTimeout(async () => {
      await refreshBot({ fromPoll: true });
    }, 1000);
  }

  async function refreshBot({ fromPoll = false } = {}) {
    if (!user) return null;
    try {
      const { ok, data } = await apiJson('/api/arena/bot');
      if (!ok || !data) return myBot;
      const prevBusy = wasBusyMode;
      if (Array.isArray(data.shelf)) shelf = data.shelf;
      if (Number.isInteger(data.shelfMax)) shelfMax = data.shelfMax;
      applyBotSnapshot(data.bot);

      // Detect completion of background job (create / drill / copy)
      if (fromPoll && prevBusy && !myBot?.busy && myBot) {
        refreshBots();
        onProgressChanged?.();
        if (prevBusy === 'create') {
          onToast?.(`✨ Bot "${myBot.name}" đã khởi tạo xong và sẵn sàng tập luyện!`);
        } else if (prevBusy === 'drill') {
          const last = myBot.lessons?.[myBot.lessons.length - 1];
          const w = last?.result?.wins;
          const m = last?.result?.matches || info?.myBot?.drillMatches || 6;
          const cntTxt = last?.count > 1 ? ` (${last.count} buổi)` : '';
          onToast?.(w !== undefined
            ? `⚙️ Bot đã tự luyện xong${cntTxt}! Thắng ${w}/${m} trận (còn ${myBot.lessonsLeft}/${myBot.lessonLimit} lượt).`
            : `⚙️ Bot đã tự luyện xong!`);
        } else if (prevBusy === 'copy') {
          onToast?.(`🪞 Bot đã học bắt chước xong!`);
        }
      }
      return myBot;
    } catch {
      return myBot;
    }
  }

  function applyBotSnapshot(bot, nextShelf = undefined) {
    myBot = bot || null;
    if (Array.isArray(nextShelf)) shelf = nextShelf;
    wasBusyMode = myBot?.busy?.mode || null;
    updateTabBadge();
    renderMyBot();
    schedulePoll();
  }

  async function refreshBots() {
    try {
      const { ok, data } = await apiJson('/api/arena/bots');
      if (!ok || !data) return botList;
      botList = Array.isArray(data.bots) ? data.bots : [];
      // Preserve selection if still present, else default to first bot
      if (selectedBotOwner && !botList.some(b => b.ownerId === selectedBotOwner)) {
        selectedBotOwner = null;
      }
      if (!selectedBotOwner && botList.length) {
        // Prefer an opponent's bot first if available, else own bot
        const other = botList.find(b => b.ownerId !== String(user?.id));
        selectedBotOwner = (other || botList[0]).ownerId;
        onSelectPlayerBot?.(selectedBotOwner);
      }
      renderPlayerBots();
      return botList;
    } catch {
      return botList;
    }
  }

  function dominantFocusOf(focusCount) {
    if (!focusCount) return null;
    let bestId = null;
    let bestN = 0;
    for (const [id, n] of Object.entries(focusCount)) {
      if (n > bestN) { bestN = n; bestId = id; }
    }
    return bestId ? focusMeta(bestId) : null;
  }

  // ---- Render Player Bots List ("Đấu bot người khác") ----

  function renderPlayerBots() {
    if (!pbotListEl) return;
    if (pbotCountEl) {
      pbotCountEl.textContent = botList.length
        ? `Chọn 1 trong ${botList.length} bot đã sẵn sàng để thách đấu:`
        : 'Chưa có bot người chơi nào sẵn sàng.';
    }

    if (!botList.length) {
      pbotListEl.innerHTML = `
        <div class="pbot-empty">
          <div>Chưa có người chơi nào tạo bot ở Đấu Trường.</div>
          <button type="button" id="pbot-goto-create" class="primary" style="padding:7px 14px;font-size:12.5px">🧠 Tạo bot đầu tiên của bạn</button>
        </div>
      `;
      pbotListEl.querySelector('#pbot-goto-create')?.addEventListener('click', () => {
        onSwitchTab?.('mybot');
      });
      return;
    }

    const labels = getLabels();
    const myUid = String(user?.id ?? '');
    const limit = info?.myBot?.lessonLimit || 30;

    pbotListEl.replaceChildren(...botList.map(b => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pbot-card';
      btn.setAttribute('aria-pressed', String(b.ownerId === selectedBotOwner));

      const isMine = b.ownerId === myUid;
      const topActions = (b.profile?.top || []).slice(0, 3)
        .map(a => labels[a] || a)
        .filter(Boolean);
      const domFocus = dominantFocusOf(b.focusCount);
      const rec = b.record || { wins: 0, draws: 0, losses: 0 };

      btn.innerHTML = `
        <div class="pbot-top">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span class="pbot-title">${styleIcon(b.style)} ${esc(b.name)}</span>
            <span class="pbot-owner">của ${esc(b.ownerName || 'Ẩn danh')}</span>
            ${isMine ? '<span class="pbot-mine">Bot của bạn</span>' : ''}
          </div>
          <div class="pbot-tags">
            <span class="mini-pill gold">🎓 ${b.lessonsUsed}/${limit} buổi</span>
            <span class="mini-pill">🏆 ${rec.wins}T · ${rec.draws}H · ${rec.losses}B</span>
          </div>
        </div>
        <div class="pbot-tags">
          <span class="mini-pill">${esc(styleName(b.style))}${b.weapon2 ? ` + ${styleIcon(b.weapon2)} ${esc(styleName(b.weapon2))}` : ''}</span>
          ${domFocus ? `<span class="mini-pill teal">${domFocus.icon} Thiên về ${esc(domFocus.name)}</span>` : ''}
          ${topActions.length ? `<span class="mini-pill">Hay dùng: ${esc(topActions.join(' · '))}</span>` : ''}
        </div>
      `;

      btn.addEventListener('click', () => {
        selectedBotOwner = b.ownerId;
        onSelectPlayerBot?.(selectedBotOwner);
        renderPlayerBots();
      });
      return btn;
    }));
  }

  // ---- Shared Helpers: Bot Weapon2 Picker & Shelf ----

  function renderBotWeapon2Grid({ styleId, selectedId, dataAttr, disabled = false }) {
    const weapons = getWeapons().filter(w => w.id !== styleId);
    const defaultBtn = `
      <button type="button" class="bot-w2-btn" ${dataAttr}="" aria-pressed="${!selectedId}" ${disabled ? 'disabled' : ''}>
        <strong>✨ Mặc định của lối</strong>
        <span>Tự chọn binh khí phụ phù hợp nhất</span>
      </button>
    `;
    const otherBtns = weapons.map(w => {
      const lock = weaponLockOf(w.id);
      const isLocked = !lock.unlocked;
      const isSel = selectedId === w.id;
      return `
        <button type="button" class="bot-w2-btn${isLocked ? ' locked' : ''}" ${dataAttr}="${esc(w.id)}" aria-pressed="${!isLocked && isSel}" ${disabled || isLocked ? 'disabled' : ''} ${isLocked && lock.hint ? `title="${esc(lock.hint)}"` : ''}>
          <strong>${w.icon} ${esc(w.name)}${isLocked ? ' 🔒' : ''}</strong>
          <span>${isLocked ? esc(lock.hint || 'Chưa mở khoá') : `✨ ${esc(w.moves?.skill || '')}`}</span>
        </button>
      `;
    }).join('');
    return `<div class="bot-w2-grid">${defaultBtn}${otherBtns}</div>`;
  }

  function renderShelfSection() {
    const maxS = info?.myBot?.shelfMax || shelfMax || 5;
    const labels = getLabels();
    if (!shelf.length) {
      return `
        <div class="section-label" style="margin-top:14px">📦 Tủ bot (0 / ${maxS})</div>
        <div style="font-size:12px;color:#9ab3a3;padding:2px 0">Tủ trống. Bạn có thể bấm "📦 Cất vào tủ" để lưu bot đang dùng (tối đa ${maxS} bot) rồi tạo và nuôi thêm bot lối đánh khác!</div>
      `;
    }
    const busyCur = Boolean(myBot?.busy);
    return `
      <div class="section-label" style="margin-top:14px">📦 Tủ bot (${shelf.length} / ${maxS})</div>
      <div class="shelf-list">
        ${shelf.map(s => {
          const rec = s.record || { wins: 0, draws: 0, losses: 0 };
          const topActs = (s.profile?.top || []).slice(0, 3).map(a => labels[a] || a).filter(Boolean);
          const w2Txt = s.weapon2 ? ` + ${styleIcon(s.weapon2)} ${styleName(s.weapon2)}` : '';
          return `
            <div class="shelf-card">
              <div class="shelf-info">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <strong style="color:#fff6dc;font-size:13.5px">${styleIcon(s.style)} ${esc(s.name)}</strong>
                  <span class="mini-pill">${esc(styleName(s.style))}${esc(w2Txt)}</span>
                  <span class="mini-pill gold">🎓 ${s.lessonsUsed}/${s.lessonLimit} buổi</span>
                  <span class="mini-pill">🏆 ${rec.wins}T · ${rec.draws}H · ${rec.losses}B</span>
                </div>
                <div style="font-size:11.5px;color:#9eb8a8">
                  ${topActs.length ? `Hay dùng: ${esc(topActs.join(' · '))}` : 'Chưa có thống kê thói quen'}${s.shelvedAt ? ` · Cất lúc ${esc(fmtShortTime(s.shelvedAt))}` : ''}
                </div>
              </div>
              <div class="shelf-actions">
                <button type="button" class="primary" data-shelf-restore="${s.index}" ${busyCur || pendingReq ? 'disabled' : ''} title="${myBot ? 'Lấy bot này ra dùng (bot hiện tại sẽ được cất vào tủ thế chỗ)' : 'Lấy bot này ra dùng'}">📤 Lấy ra dùng</button>
                <button type="button" class="warn-btn" data-shelf-discard="${s.index}" ${pendingReq ? 'disabled' : ''}>🗑️ Bỏ hẳn</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function wireShelfEvents() {
    for (const btn of rootEl.querySelectorAll('[data-shelf-restore]')) {
      btn.addEventListener('click', async () => {
        if (pendingReq || myBot?.busy) return;
        const idx = Number(btn.dataset.shelfRestore);
        pendingReq = true;
        setStatus('Đang lấy bot từ tủ ra…');
        renderMyBot();
        try {
          const { ok, data } = await apiJson('/api/arena/bot/restore', { index: idx });
          pendingReq = false;
          if (!ok || !data?.ok) {
            setStatus(data?.error || 'Không lấy được bot từ tủ.', true);
            renderMyBot();
            return;
          }
          setStatus('');
          renaming = false;
          applyBotSnapshot(data.bot, data.shelf);
          refreshBots();
          onToast?.(`📤 Đã lấy bot "${data.bot.name}" ra sử dụng!`);
        } catch {
          pendingReq = false;
          setStatus('Lỗi mạng khi lấy bot từ tủ.', true);
          renderMyBot();
        }
      });
    }
    for (const btn of rootEl.querySelectorAll('[data-shelf-discard]')) {
      btn.addEventListener('click', async () => {
        if (pendingReq) return;
        const idx = Number(btn.dataset.shelfDiscard);
        const target = shelf.find(s => s.index === idx);
        if (!confirm(`Bạn có chắc muốn bỏ hẳn bot "${target?.name || 'trong tủ'}" không?\n\nBot này sẽ bị xoá vĩnh viễn và không thể khôi phục.`)) {
          return;
        }
        pendingReq = true;
        setStatus('Đang bỏ bot khỏi tủ…');
        renderMyBot();
        try {
          const { ok, data } = await apiJson('/api/arena/bot/discard', { index: idx });
          pendingReq = false;
          if (!ok || !data?.ok) {
            setStatus(data?.error || 'Không xoá được bot khỏi tủ.', true);
            renderMyBot();
            return;
          }
          setStatus('');
          shelf = Array.isArray(data.shelf) ? data.shelf : shelf;
          updateTabBadge();
          renderMyBot();
          onToast?.(`🗑️ Đã bỏ hẳn bot "${target?.name || ''}" khỏi tủ.`);
        } catch {
          pendingReq = false;
          setStatus('Lỗi mạng khi bỏ bot khỏi tủ.', true);
          renderMyBot();
        }
      });
    }
  }

  // ---- Render "Bot của tôi" Tab ----

  function renderCreateView() {
    const styles = getStyles();
    const limit = info?.myBot?.lessonLimit || 30;
    const minSec = info?.myBot?.minLessonSeconds || 20;
    if (createWeapon2 === createStyle || (createWeapon2 && !weaponLockOf(createWeapon2).unlocked)) {
      createWeapon2 = null;
    }

    rootEl.innerHTML = `
      <div class="bot-intro">
        <b>Huấn luyện võ sĩ AI riêng của bạn!</b> Mỗi bot có <b>${limit} buổi tập</b> (Dạy theo tay, Đấu tập, Tự luyện nhiều buổi × 4 bài tập). Buổi tập dưới ${minSec} giây không tốn lượt. Bạn có thể cất tối đa <b>${info?.myBot?.shelfMax || shelfMax} bot</b> vào tủ để nuôi nhiều lối đánh khác nhau!
      </div>

      <div class="section-label">1. Chọn lối đánh (binh khí chính) cho bot</div>
      <div class="bot-create-styles" id="mb-create-styles">
        ${styles.map(s => `
          <button type="button" class="pick-card" data-create-style="${esc(s.id)}" aria-pressed="${s.id === createStyle}">
            <strong>${s.icon} ${esc(s.name)} <span style="font-size:11px;color:#a9c8b6;font-weight:700">· ❤️ ${s.hp} · ⚡ ${s.speed}</span></strong>
            <span>${esc(s.blurb)}</span>
          </button>
        `).join('')}
      </div>

      <div class="section-label">2. Chọn binh khí phụ cho bot (dùng khi bậc của bạn mở Đổi binh khí)</div>
      ${renderBotWeapon2Grid({ styleId: createStyle, selectedId: createWeapon2, dataAttr: 'data-create-w2', disabled: pendingReq })}

      <div class="section-label">3. Đặt tên cho bot</div>
      <div class="inline-row">
        <input id="mb-create-name" class="text-input" type="text" maxlength="20" placeholder="VD: Đệ Tử ${esc(user?.name || 'Đấu Trường')}" value="${esc(createNameDraft)}">
        <button id="mb-create-btn" type="button" class="primary" ${pendingReq ? 'disabled' : ''}>✨ Tạo Bot của tôi</button>
      </div>

      ${shelf.length ? renderShelfSection() : ''}
    `;

    for (const b of rootEl.querySelectorAll('[data-create-style]')) {
      b.addEventListener('click', () => {
        createStyle = b.dataset.createStyle;
        if (createWeapon2 === createStyle) createWeapon2 = null;
        renderMyBot();
      });
    }
    for (const b of rootEl.querySelectorAll('[data-create-w2]')) {
      b.addEventListener('click', () => {
        createWeapon2 = b.dataset.createW2 || null;
        renderMyBot();
      });
    }
    const nameInput = rootEl.querySelector('#mb-create-name');
    nameInput?.addEventListener('input', () => { createNameDraft = nameInput.value; });

    rootEl.querySelector('#mb-create-btn')?.addEventListener('click', async () => {
      if (pendingReq) return;
      pendingReq = true;
      setStatus('Đang tạo bot…');
      renderMyBot();
      try {
        const { ok, data } = await apiJson('/api/arena/bot/create', {
          style: createStyle,
          name: createNameDraft.trim() || undefined,
          weapon2: createWeapon2 || null,
        });
        pendingReq = false;
        if (!ok || !data?.ok) {
          setStatus(data?.error || 'Không tạo được bot.', true);
          renderMyBot();
          return;
        }
        setStatus('');
        createNameDraft = '';
        applyBotSnapshot(data.bot);
        onToast?.(`✨ Đã tạo bot "${data.bot.name}"! Đang khởi tạo não ban đầu…`);
      } catch {
        pendingReq = false;
        setStatus('Lỗi mạng khi tạo bot.', true);
        renderMyBot();
      }
    });

    wireShelfEvents();
  }

  function renderBusyCard(busy) {
    const total = busy.total || 0;
    const done = busy.done || 0;
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 100;
    const fc = busy.focus ? focusMeta(busy.focus) : null;

    let title = '⏳ Bot đang bận…';
    let sub = 'Hệ thống đang cập nhật tiến độ mỗi giây…';
    if (busy.mode === 'create') {
      title = `✨ Đang khởi tạo bộ não ban đầu (${pct}%)`;
      sub = 'Bot đang học các bước cơ bản của lối đánh trước buổi tập đầu tiên (chỉ mất vài giây).';
    } else if (busy.mode === 'drill') {
      const foeTxt = busy.foeStyle ? `${styleIcon(busy.foeStyle)} ${styleName(busy.foeStyle)}` : '🎲 Ngẫu nhiên';
      const cntTxt = busy.count > 1 ? ` (${busy.count} buổi)` : '';
      title = `⚙️ Bot đang Tự luyện${cntTxt}: ${done}/${total || info?.myBot?.drillMatches || 6} trận (${pct}%)`;
      sub = `Bài tập: ${fc ? `${fc.icon} ${fc.name}` : 'Cân bằng'} · Đối thủ: ${foeTxt} · Tự động lưu khi xong.`;
    } else if (busy.mode === 'copy') {
      title = busy.learning
        ? `🪞 Bot đang học bắt chước các nước đánh của bạn (${pct}%)`
        : '🪞 Bot đang trong buổi Dạy theo tay…';
      sub = 'Đang huấn luyện mạng thần kinh từ mẫu hành động vừa ghi lại.';
    } else if (busy.mode === 'spar') {
      title = '🥋 Bot đang trong buổi Đấu tập…';
      sub = 'Hoàn thành trận đấu tập để lưu kết quả học.';
    }

    return `
      <div class="bot-busy-card">
        <div class="bot-busy-title">${esc(title)}</div>
        <div class="bot-progress-track">
          <div class="bot-progress-fill" style="width:${total > 0 ? pct : 60}%"></div>
        </div>
        <div class="bot-busy-sub">${esc(sub)}</div>
      </div>
    `;
  }

  function formatLessonSummary(l) {
    const r = l.result || {};
    if (l.mode === 'drill') {
      const total = r.matches || info?.myBot?.drillMatches || 6;
      const drawTxt = r.draws ? ` · ${r.draws}H` : '';
      return `Thắng ${r.wins ?? 0}/${total}${drawTxt} · ST ${r.dealt ?? 0}/${r.taken ?? 0}`;
    }
    const outcome = r.draw ? 'Hoà' : r.won ? 'Bạn thắng' : 'Bạn thua';
    const secTxt = r.seconds ? `${r.seconds}s` : '';
    if (l.mode === 'copy') {
      const agreeTxt = typeof r.agree === 'number' ? ` · khớp ${Math.round(r.agree * 100)}%` : '';
      const sampTxt = r.samples ? `${r.samples} mẫu` : '';
      return [outcome, sampTxt + agreeTxt, secTxt].filter(Boolean).join(' · ');
    }
    return [outcome, `ST ${r.dealt ?? 0}/${r.taken ?? 0}`, secTxt].filter(Boolean).join(' · ');
  }

  function renderMyBot() {
    if (!rootEl) return;
    if (!myBot) {
      renderCreateView();
      return;
    }

    const bot = myBot;
    const busy = bot.busy;
    const modes = getModes();
    const focuses = getFocuses();
    const maps = getMaps();
    const labels = getLabels();
    const usedPct = Math.min(100, Math.round((bot.lessonsUsed / Math.max(1, bot.lessonLimit)) * 100));
    const rec = bot.record || { wins: 0, draws: 0, losses: 0 };
    const totalGames = rec.wins + rec.draws + rec.losses;
    const winRate = totalGames > 0 ? Math.round((rec.wins / totalGames) * 100) : null;

    // Ensure spar style defaults sensibly
    if (!STYLES[lessonMyStyle]) lessonMyStyle = bot.style;
    if (lessonMode !== 'drill' && !ARENA_MAPS[lessonMap]) lessonMap = 'san-dinh';

    const topList = (bot.profile?.top || []).slice(0, 3);
    const mix = bot.profile?.mix || {};
    const traitHtml = topList.length
      ? topList.map(actId => {
          const pct = Math.round((mix[actId] || 0) * 100);
          return `
            <div class="trait-row">
              <span class="trait-name">${esc(labels[actId] || actId)}</span>
              <div class="trait-track"><div class="trait-bar" style="width:${Math.min(100, Math.max(6, pct * 2.2))}%"></div></div>
              <span class="trait-pct">${pct}%</span>
            </div>
          `;
        }).join('')
      : `<div style="font-size:12px;color:#9eb5a6">${busy?.mode === 'create' ? 'Đang khởi tạo tính cách ban đầu…' : 'Chưa có dữ liệu tính cách.'}</div>`;

    const focusCountHtml = focuses.map(f => `
      <div class="fc-item">
        <span>${f.icon} ${esc(f.name)}</span>
        <b>${bot.focusCount?.[f.id] ?? 0}</b>
      </div>
    `).join('');

    const canTrain = !busy && bot.lessonsLeft > 0 && !pendingReq;
    const minSec = info?.myBot?.minLessonSeconds || 20;
    const drillMatches = info?.myBot?.drillMatches || 6;
    const drillBatchMax = Math.max(1, info?.myBot?.drillBatchMax || 10);
    const maxAllowedDrill = Math.max(1, Math.min(drillBatchMax, bot.lessonsLeft || 1));
    if (drillCount > maxAllowedDrill) drillCount = maxAllowedDrill;
    const effDrillCount = Math.max(1, Math.min(drillCount, maxAllowedDrill));
    const maxShelf = info?.myBot?.shelfMax || shelfMax || 5;
    const shelfFull = shelf.length >= maxShelf;

    const botUnlocks = bot.unlocks || {};
    const unlockChips = [
      { on: Boolean(botUnlocks.skill), lbl: 'Võ học' },
      { on: Boolean(botUnlocks.swap), lbl: 'Đổi binh khí' },
      { on: Boolean(botUnlocks.art), lbl: 'Khí công' },
    ].map(x => `<span class="unlock-pill${x.on ? '' : ' locked'}">${x.on ? '✓' : '🔒'} ${x.lbl}</span>`).join('');

    // Mode-specific opponent/style options
    const stylePills = (currentVal, includeRandom, dataAttr) => {
      const items = includeRandom
        ? [{ id: 'random', icon: '🎲', name: 'Ngẫu nhiên' }, ...getStyles()]
        : getStyles();
      return items.map(s => `
        <button type="button" ${dataAttr}="${esc(s.id)}" aria-pressed="${s.id === currentVal}" ${!canTrain ? 'disabled' : ''}>
          ${s.icon} ${esc(s.name)}
        </button>
      `).join('');
    };

    const mapPills = (includeRandom) => {
      const items = includeRandom
        ? [{ id: 'random', icon: '🎲', name: 'Ngẫu nhiên' }, ...maps]
        : maps;
      return items.map(m => `
        <button type="button" data-lesson-map="${esc(m.id)}" aria-pressed="${m.id === lessonMap}" ${!canTrain ? 'disabled' : ''}>
          ${m.icon} ${esc(m.name)}
        </button>
      `).join('');
    };

    let extraOptHtml = '';
    if (lessonMode === 'copy') {
      extraOptHtml = `
        <div style="font-size:12px;color:#cde4d6;margin-bottom:7px">
          Bạn sẽ cầm lối đánh của bot (<b>${styleIcon(bot.style)} ${esc(styleName(bot.style))}</b>) đánh với máy để bot bắt chước. Đánh ít nhất <b>${minSec}s</b> mới tính 1 lượt.
        </div>
        <div class="inline-row" style="margin-bottom:7px">
          <span style="font-size:12px;color:#9fc0ad">Lối đánh của máy:</span>
          ${stylePills(lessonFoeStyle, true, 'data-lesson-foe')}
        </div>
        <div class="inline-row">
          <span style="font-size:12px;color:#9fc0ad">Sân tập:</span>
          ${mapPills(false)}
        </div>
      `;
    } else if (lessonMode === 'spar') {
      extraOptHtml = `
        <div style="font-size:12px;color:#cde4d6;margin-bottom:7px">
          Bạn trực tiếp đấu với <b>${esc(bot.name)}</b> (${styleIcon(bot.style)} ${esc(styleName(bot.style))}) để bot học từ trận đấu. Đánh ít nhất <b>${minSec}s</b> mới tính 1 lượt.
        </div>
        <div class="inline-row" style="margin-bottom:7px">
          <span style="font-size:12px;color:#9fc0ad">Lối đánh của BẠN:</span>
          ${stylePills(lessonMyStyle, false, 'data-lesson-mystyle')}
        </div>
        <div class="inline-row">
          <span style="font-size:12px;color:#9fc0ad">Sân tập:</span>
          ${mapPills(false)}
        </div>
      `;
    } else {
      const totalDrillGames = effDrillCount * drillMatches;
      const countButtons = DRILL_COUNT_CHOICES.filter(n => n <= drillBatchMax).map(n => {
        const okCount = n <= bot.lessonsLeft;
        return `<button type="button" data-drill-count="${n}" aria-pressed="${effDrillCount === n}" ${!canTrain || !okCount ? 'disabled' : ''}>${n} buổi (${n * drillMatches} trận)</button>`;
      }).join('');
      extraOptHtml = `
        <div style="font-size:12px;color:#cde4d6;margin-bottom:7px">
          <b>${esc(bot.name)}</b> sẽ tự đánh <b>${totalDrillGames} trận</b> (${effDrillCount} buổi) nhanh ở nền với máy — bạn không cần điều khiển.
        </div>
        <div class="inline-row" style="margin-bottom:7px">
          <span style="font-size:12px;color:#9fc0ad">Số buổi gộp:</span>
          ${countButtons}
        </div>
        <div class="inline-row" style="margin-bottom:7px">
          <span style="font-size:12px;color:#9fc0ad">Đối thủ tập:</span>
          ${stylePills(lessonFoeStyle, true, 'data-lesson-foe')}
        </div>
        <div class="inline-row">
          <span style="font-size:12px;color:#9fc0ad">Sân tập:</span>
          ${mapPills(true)}
        </div>
      `;
    }

    const startLessonLabel = lessonMode === 'copy'
      ? `🪞 Vào buổi Dạy theo tay (tốn 1 lượt)`
      : lessonMode === 'spar'
        ? `🥋 Vào Đấu tập với ${bot.name} (tốn 1 lượt)`
        : `⚙️ Bắt đầu Tự luyện ${effDrillCount} buổi · ${effDrillCount * drillMatches} trận (tốn ${effDrillCount} lượt)`;

    const history = [...(bot.lessons || [])].reverse();
    const historyHtml = history.length
      ? history.map(l => {
          const mm = modeMeta(l.mode);
          const fm = focusMeta(l.focus);
          const foeTxt = l.foeStyle ? `${styleIcon(l.foeStyle)} ${styleName(l.foeStyle)}` : '🎲 Ngẫu nhiên';
          const cntPill = l.count > 1 ? `<span class="mini-pill gold">×${l.count} buổi</span>` : '';
          return `
            <div class="history-row">
              <div class="hist-left">
                <span>${mm.icon} ${esc(mm.name)}</span>
                ${cntPill}
                <span class="mini-pill teal">${fm.icon} ${esc(fm.name)}</span>
                <span class="mini-pill">vs ${esc(foeTxt)}</span>
              </div>
              <div class="hist-right">
                <span>${esc(formatLessonSummary(l))}</span>
                <span class="hist-time">${esc(fmtShortTime(l.at))}</span>
              </div>
            </div>
          `;
        }).join('')
      : `<div style="font-size:12px;color:#9ab3a3;padding:4px 0">Chưa có buổi tập nào. Hãy chọn kiểu tập bên trên để bắt đầu dạy bot!</div>`;

    const usedW2 = bot.weapon2Used || bot.weapon2;
    rootEl.innerHTML = `
      <div class="bot-hero">
        <div class="bot-hero-top">
          <div class="bot-identity">
            <div class="bot-avatar">${styleIcon(bot.style)}</div>
            <div>
              <div class="bot-name-line">${esc(bot.name)}</div>
              <div class="bot-style-sub">Lối chính: ${esc(styleName(bot.style))}${usedW2 ? ` · Binh khí phụ đang dùng: ${styleIcon(usedW2)} ${esc(styleName(usedW2))}` : ''}</div>
            </div>
          </div>
          <div class="bot-hero-btns">
            <button id="mb-rename-toggle" type="button" ${busy ? 'disabled' : ''}>✏️ Đổi tên</button>
            <button id="mb-shelve-btn" type="button" ${busy || pendingReq || shelfFull ? 'disabled' : ''} title="${shelfFull ? `Tủ đã đầy (${maxShelf}/${maxShelf})` : 'Cất bot này vào tủ để tạo bot mới'}">📦 Cất vào tủ</button>
            <button id="mb-reset-btn" type="button" class="warn-btn" ${busy || pendingReq ? 'disabled' : ''}>🔄 Làm lại bot</button>
          </div>
        </div>

        <div class="inline-row" style="gap:5px">
          <span style="font-size:11px;color:#9fc0ad;font-weight:700">Chiêu bot dùng được (theo bậc của bạn):</span>
          ${unlockChips}
        </div>

        ${renaming ? `
          <div class="rename-row">
            <input id="mb-rename-input" class="text-input" type="text" maxlength="20" value="${esc(renameDraft)}" placeholder="Nhập tên mới (tối đa 20 ký tự)">
            <button id="mb-rename-save" type="button" class="primary" style="padding:7px 12px" ${pendingReq ? 'disabled' : ''}>Lưu</button>
            <button id="mb-rename-cancel" type="button" style="padding:7px 10px">Huỷ</button>
          </div>
        ` : ''}

        <div class="bot-metrics">
          <div>
            <div class="quota-head">
              <span>Lượt tập còn lại: <b>${bot.lessonsLeft} / ${bot.lessonLimit}</b></span>
              <span style="font-size:11.5px;color:#a9c4b3">Đã tập ${bot.lessonsUsed} buổi</span>
            </div>
            <div class="bot-progress-track">
              <div class="bot-progress-fill ${bot.lessonsLeft <= 0 ? 'full' : ''}" style="width:${usedPct}%"></div>
            </div>
          </div>
          <div class="record-box">
            <span class="mini-pill gold">🏆 ${rec.wins} Thắng</span>
            <span class="mini-pill">🤝 ${rec.draws} Hoà</span>
            <span class="mini-pill">💀 ${rec.losses} Thua</span>
            ${winRate !== null ? `<span class="mini-pill teal">${winRate}% thắng</span>` : ''}
          </div>
        </div>
      </div>

      ${busy ? renderBusyCard(busy) : ''}

      <div class="section-label" style="margin-top:11px">Binh khí phụ của bot ${usedW2 && !bot.weapon2 ? `(Mặc định → ${styleIcon(usedW2)} ${esc(styleName(usedW2))})` : ''}</div>
      ${renderBotWeapon2Grid({ styleId: bot.style, selectedId: bot.weapon2 || null, dataAttr: 'data-bot-w2', disabled: Boolean(busy || pendingReq) })}

      <div class="bot-grid-2">
        <div class="bot-box">
          <div class="bot-box-title">🎭 Tính cách hiện tại (Hay làm nhất)</div>
          ${traitHtml}
        </div>
        <div class="bot-box">
          <div class="bot-box-title">📚 Bài tập đã rèn (${bot.lessonsUsed} buổi)</div>
          <div class="focus-counts">${focusCountHtml}</div>
        </div>
      </div>

      <div class="section-label">Huấn luyện buổi tiếp theo ${bot.lessonsLeft <= 0 ? '(Đã hết lượt — cất vào tủ hoặc làm lại bot)' : ''}</div>
      <div class="lesson-mode-grid">
        ${modes.map(m => `
          <button type="button" class="pick-card" data-lmode="${esc(m.id)}" aria-pressed="${m.id === lessonMode}" ${!canTrain ? 'disabled' : ''}>
            <strong>${m.icon} ${esc(m.name)}</strong>
            <span>${esc(m.blurb)}</span>
          </button>
        `).join('')}
      </div>

      <div class="section-label" style="margin-top:10px">Chọn bài tập (định hình tính cách)</div>
      <div class="focus-grid">
        ${focuses.map(f => `
          <button type="button" class="pick-card" data-lfocus="${esc(f.id)}" aria-pressed="${f.id === lessonFocus}" ${!canTrain ? 'disabled' : ''}>
            <strong>${f.icon} ${esc(f.name)}</strong>
            <span>${esc(f.blurb)}</span>
          </button>
        `).join('')}
      </div>

      <div class="sub-panel">
        ${extraOptHtml}
      </div>

      <div class="lobby-actions" style="margin-top:11px">
        <span style="font-size:12px;color:#a8c1b1">
          ${bot.lessonsLeft <= 0
            ? 'Bot đã hoàn thành toàn bộ lượt tập!'
            : `Còn ${bot.lessonsLeft} lượt · ${focusMeta(lessonFocus).icon} ${focusMeta(lessonFocus).name}`}
        </span>
        <button id="mb-start-lesson-btn" type="button" class="primary" style="padding:10px 18px;font-size:13.5px" ${!canTrain ? 'disabled' : ''}>
          ${esc(startLessonLabel)}
        </button>
      </div>

      <div class="section-label" style="margin-top:14px">Lịch sử buổi tập (${history.length} gần nhất)</div>
      <div class="history-list">${historyHtml}</div>

      ${renderShelfSection()}
    `;

    // Wire events
    rootEl.querySelector('#mb-rename-toggle')?.addEventListener('click', () => {
      renaming = !renaming;
      renameDraft = bot.name;
      renderMyBot();
      if (renaming) rootEl.querySelector('#mb-rename-input')?.focus();
    });

    const renameIn = rootEl.querySelector('#mb-rename-input');
    renameIn?.addEventListener('input', () => { renameDraft = renameIn.value; });
    rootEl.querySelector('#mb-rename-cancel')?.addEventListener('click', () => {
      renaming = false;
      renderMyBot();
    });
    rootEl.querySelector('#mb-rename-save')?.addEventListener('click', async () => {
      const next = renameDraft.trim();
      if (!next) { setStatus('Hãy nhập tên mới cho bot.', true); return; }
      pendingReq = true;
      renderMyBot();
      try {
        const { ok, data } = await apiJson('/api/arena/bot/rename', { name: next });
        pendingReq = false;
        if (!ok || !data?.ok) {
          setStatus(data?.error || 'Không đổi được tên bot.', true);
          renderMyBot();
          return;
        }
        renaming = false;
        setStatus('');
        applyBotSnapshot(data.bot);
        refreshBots();
        onToast?.(`✏️ Đã đổi tên bot thành "${data.bot.name}".`);
      } catch {
        pendingReq = false;
        setStatus('Lỗi mạng khi đổi tên.', true);
        renderMyBot();
      }
    });

    rootEl.querySelector('#mb-shelve-btn')?.addEventListener('click', async () => {
      if (pendingReq || bot.busy) return;
      pendingReq = true;
      setStatus('Đang cất bot vào tủ…');
      renderMyBot();
      try {
        const { ok, data } = await apiJson('/api/arena/bot/shelve', {});
        pendingReq = false;
        if (!ok || !data?.ok) {
          setStatus(data?.error || 'Không cất được bot vào tủ.', true);
          renderMyBot();
          return;
        }
        renaming = false;
        setStatus('');
        applyBotSnapshot(null, data.shelf);
        refreshBots();
        onToast?.(`📦 Đã cất bot "${bot.name}" vào tủ! Bạn có thể tạo bot mới hoặc lấy bot khác ra dùng.`);
      } catch {
        pendingReq = false;
        setStatus('Lỗi mạng khi cất bot vào tủ.', true);
        renderMyBot();
      }
    });

    for (const b of rootEl.querySelectorAll('[data-bot-w2]')) {
      b.addEventListener('click', async () => {
        if (pendingReq || bot.busy) return;
        const nextW2 = b.dataset.botW2 || null;
        if ((bot.weapon2 || null) === nextW2) return;
        pendingReq = true;
        setStatus('Đang đổi binh khí phụ cho bot…');
        renderMyBot();
        try {
          const { ok, data } = await apiJson('/api/arena/bot/weapon', { weapon2: nextW2 });
          pendingReq = false;
          if (!ok || !data?.ok) {
            setStatus(data?.error || 'Không đổi được binh khí phụ.', true);
            renderMyBot();
            return;
          }
          setStatus('');
          applyBotSnapshot(data.bot);
          refreshBots();
          onToast?.(nextW2
            ? `⚔️ Đã đổi binh khí phụ của bot sang ${styleIcon(nextW2)} ${styleName(nextW2)}!`
            : `✨ Đã đặt binh khí phụ của bot về mặc định.`);
        } catch {
          pendingReq = false;
          setStatus('Lỗi mạng khi đổi binh khí phụ.', true);
          renderMyBot();
        }
      });
    }

    for (const b of rootEl.querySelectorAll('[data-drill-count]')) {
      b.addEventListener('click', () => {
        const n = Number(b.dataset.drillCount) || 1;
        drillCount = n;
        renderMyBot();
      });
    }

    rootEl.querySelector('#mb-reset-btn')?.addEventListener('click', async () => {
      if (pendingReq || bot.busy) return;
      const okConfirm = confirm(
        `Bạn có chắc muốn xoá bot "${bot.name}" để làm lại từ đầu không?\n\nToàn bộ ${bot.lessonsUsed} buổi tập và thành tích của bot hiện tại sẽ bị xoá, và bạn sẽ nhận lại đủ ${bot.lessonLimit} lượt tập để tạo bot mới.`
      );
      if (!okConfirm) return;
      pendingReq = true;
      setStatus('Đang làm lại bot…');
      renderMyBot();
      try {
        const { ok, data } = await apiJson('/api/arena/bot/reset', {});
        pendingReq = false;
        if (!ok || !data?.ok) {
          setStatus(data?.error || 'Không xoá được bot.', true);
          renderMyBot();
          return;
        }
        renaming = false;
        setStatus('');
        applyBotSnapshot(null);
        refreshBots();
        onToast?.('🔄 Đã xoá bot cũ. Bạn có thể tạo bot mới với đủ 30 lượt tập!');
      } catch {
        pendingReq = false;
        setStatus('Lỗi mạng khi xoá bot.', true);
        renderMyBot();
      }
    });

    for (const b of rootEl.querySelectorAll('[data-lmode]')) {
      b.addEventListener('click', () => {
        lessonMode = b.dataset.lmode;
        if (lessonMode !== 'drill' && lessonMap === 'random') lessonMap = 'san-dinh';
        renderMyBot();
      });
    }
    for (const b of rootEl.querySelectorAll('[data-lfocus]')) {
      b.addEventListener('click', () => {
        lessonFocus = b.dataset.lfocus;
        renderMyBot();
      });
    }
    for (const b of rootEl.querySelectorAll('[data-lesson-foe]')) {
      b.addEventListener('click', () => {
        lessonFoeStyle = b.dataset.lessonFoe;
        renderMyBot();
      });
    }
    for (const b of rootEl.querySelectorAll('[data-lesson-mystyle]')) {
      b.addEventListener('click', () => {
        lessonMyStyle = b.dataset.lessonMystyle;
        renderMyBot();
      });
    }
    for (const b of rootEl.querySelectorAll('[data-lesson-map]')) {
      b.addEventListener('click', () => {
        lessonMap = b.dataset.lessonMap;
        renderMyBot();
      });
    }

    rootEl.querySelector('#mb-start-lesson-btn')?.addEventListener('click', async () => {
      if (!canTrain) return;
      setStatus('');
      if (lessonMode === 'drill') {
        pendingReq = true;
        renderMyBot();
        try {
          const { ok, data } = await apiJson('/api/arena/bot/drill', {
            foeStyle: lessonFoeStyle === 'random' ? null : lessonFoeStyle,
            map: lessonMap === 'random' ? null : lessonMap,
            focus: lessonFocus,
            count: effDrillCount,
          });
          pendingReq = false;
          if (!ok || !data?.ok) {
            setStatus(data?.error || 'Không bắt đầu được buổi tự luyện.', true);
            renderMyBot();
            return;
          }
          applyBotSnapshot(data.bot);
          const actualCount = data.count || effDrillCount;
          onToast?.(`⚙️ Đã cho "${bot.name}" bắt đầu Tự luyện ${actualCount} buổi (${actualCount * drillMatches} trận)!`);
        } catch {
          pendingReq = false;
          setStatus('Lỗi mạng khi bắt đầu tự luyện.', true);
          renderMyBot();
        }
        return;
      }

      // copy or spar → WebSocket match
      onStartLesson?.({
        mode: lessonMode,
        focus: lessonFocus,
        botStyle: lessonMode === 'copy' && lessonFoeStyle !== 'random' ? lessonFoeStyle : null,
        style: lessonMode === 'spar' ? lessonMyStyle : bot.style,
        map: ARENA_MAPS[lessonMap] ? lessonMap : 'san-dinh',
      });
    });

    wireShelfEvents();
  }

  refreshPbotsBtn?.addEventListener('click', async () => {
    refreshPbotsBtn.disabled = true;
    await refreshBots();
    refreshPbotsBtn.disabled = false;
  });

  return {
    async init({ user: u, info: i, profile: p } = {}) {
      user = u;
      info = i;
      if (p !== undefined) profile = p;
      await Promise.all([refreshBot(), refreshBots()]);
    },
    setProfile(p) {
      profile = p || null;
      renderMyBot();
    },
    refreshBot,
    refreshBots,
    applyBotSnapshot,
    setInMatch(active) {
      inMatch = Boolean(active);
      if (inMatch) {
        clearTimeout(pollTimer);
        pollTimer = null;
      } else {
        schedulePoll();
      }
    },
    getMyBot: () => myBot,
    getSelectedBotOwner: () => selectedBotOwner,
    setMyBotStatus: setStatus,
  };
}
