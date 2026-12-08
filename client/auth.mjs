// Login / sign-up screen for the online world.
// The session token lives in an HttpOnly cookie set by the server, so this file never sees it.
import { SKILL_INFO } from '../shared/sim.mjs';

/** Trades a player can pick (gathering trades first, rescue last). */
export const PLAYER_SKILLS = ['water', 'food', 'wood', 'reeds', 'herbs', 'relic', 'support'];

function skillDensityMeta(key, counts) {
  if (!counts || typeof counts[key] !== 'number') return null;
  const n = counts[key];
  const min = Math.min(...PLAYER_SKILLS.map(k => (typeof counts[k] === 'number' ? counts[k] : Infinity)));
  if (n <= 1 && n === min) return { count: n, cls: 'scarce', short: `${n} · thiếu`, long: `${n} người · đang thiếu` };
  if (n >= 3) return { count: n, cls: 'crowded', short: `${n} · đông`, long: `${n} người · đang đông` };
  return { count: n, cls: '', short: `${n} người`, long: `${n} người` };
}

/**
 * Fills `grid` with one radio button per trade and shows the chosen one's effect in `hintEl`.
 * Returns { value } (the chosen trade key), select(key), and refreshBadges(models, counts).
 */
export function buildSkillPicker(grid, hintEl, initial = 'water', { onChange = null, savedModels = null, skillCounts = null } = {}) {
  const picker = { value: PLAYER_SKILLS.includes(initial) ? initial : PLAYER_SKILLS[0] };
  let currentCounts = skillCounts || null;
  const renderBtn = (b, key, models, counts) => {
    const info = SKILL_INFO[key];
    const icon = document.createElement('span');
    icon.textContent = info.icon;
    const star = models?.[key] ? ' ★' : '';
    const nodes = [icon, `${info.name}${star}`];
    const meta = skillDensityMeta(key, counts);
    if (meta) {
      const tag = document.createElement('small');
      tag.className = `skill-count${meta.cls ? ` ${meta.cls}` : ''}`;
      tag.textContent = meta.short;
      nodes.push(tag);
    }
    b.replaceChildren(...nodes);
  };
  const updateHint = key => {
    const info = SKILL_INFO[key];
    const meta = skillDensityMeta(key, currentCounts);
    hintEl.textContent = `${info.icon} ${info.name}${meta ? ` (${meta.long})` : ''}: ${info.hint}`;
  };
  const buttons = PLAYER_SKILLS.map(key => {
    const info = SKILL_INFO[key];
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.dataset.skill = key;
    b.title = info.hint;
    renderBtn(b, key, savedModels, currentCounts);
    b.addEventListener('click', () => picker.select(key));
    return b;
  });
  grid.replaceChildren(...buttons);
  picker.refreshBadges = (models, counts = currentCounts) => {
    currentCounts = counts || null;
    for (const b of buttons) renderBtn(b, b.dataset.skill, models, currentCounts);
    updateHint(picker.value);
  };
  picker.select = key => {
    picker.value = key;
    for (const b of buttons) {
      const on = b.dataset.skill === key;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    updateHint(key);
    onChange?.(key);
  };
  // Arrow keys move between trades, as in any radio group.
  grid.addEventListener('keydown', event => {
    const step = { ArrowRight: 1, ArrowDown: 4, ArrowLeft: -1, ArrowUp: -4 }[event.key];
    if (!step) return;
    event.preventDefault();
    const i = (PLAYER_SKILLS.indexOf(picker.value) + step + PLAYER_SKILLS.length) % PLAYER_SKILLS.length;
    picker.select(PLAYER_SKILLS[i]);
    buttons[i].focus();
  });
  picker.select(picker.value);
  return picker;
}

let selectedMap = "lake";
export function setAuthMap(mapId) { selectedMap = mapId; }
async function api(path, body) {
  path += "?map="+selectedMap;
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* empty or non-JSON body */
  }
  return { ok: res.ok, status: res.status, data };
}

/** Returns live village trade counts (public, used on register screen too). */
export async function fetchSkillCounts() {
  try {
    const { ok, data } = await api('/api/skills');
    return ok ? data.skillCounts : null;
  } catch {
    return null;
  }
}

/** Returns the logged-in user, or null. */
export async function currentUser() {
  try {
    const { ok, data } = await api('/api/me');
    return ok ? data.user : null;
  } catch {
    return null;
  }
}

export async function logout() {
  try {
    await api('/api/logout', {});
  } catch {
    /* the reload below shows the login screen either way */
  }
  location.reload();
}

/**
 * Shows the login form until the player is logged in. Resolves with the user.
 * `onShow` is called once when the form actually has to be shown.
 */
export async function ensureLoggedIn({ onShow } = {}) {
  const existing = await currentUser();
  if (existing) return existing;
  onShow?.();

  const overlay = document.querySelector('#auth');
  const form = document.querySelector('#auth-form');
  const nameEl = document.querySelector('#auth-name');
  const passEl = document.querySelector('#auth-pass');
  const pass2Row = document.querySelector('#auth-pass2-row');
  const pass2El = document.querySelector('#auth-pass2');
  const errorEl = document.querySelector('#auth-error');
  const submitEl = document.querySelector('#auth-submit');
  const modeButtons = [...document.querySelectorAll('[data-auth-mode]')];
  const skillRow = document.querySelector('#auth-skill-row');
  const skills = buildSkillPicker(document.querySelector('#auth-skills'), document.querySelector('#auth-skill-hint'));
  fetchSkillCounts().then(counts => { if (counts) skills.refreshBadges(null, counts); });

  let mode = 'login';
  const setMode = next => {
    mode = next;
    for (const b of modeButtons) b.setAttribute('aria-pressed', String(b.dataset.authMode === mode));
    pass2Row.hidden = mode !== 'register';
    skillRow.hidden = mode !== 'register';
    pass2El.required = mode === 'register';
    passEl.autocomplete = mode === 'register' ? 'new-password' : 'current-password';
    submitEl.textContent = mode === 'register' ? 'Tạo tài khoản & vào thế giới' : 'Đăng nhập';
    errorEl.textContent = '';
  };
  for (const b of modeButtons) b.addEventListener('click', () => setMode(b.dataset.authMode));
  setMode('login');

  overlay.hidden = false;
  nameEl.focus();

  return new Promise(resolve => {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      errorEl.textContent = '';
      if (mode === 'register' && passEl.value !== pass2El.value) {
        errorEl.textContent = 'Hai mật khẩu không khớp.';
        pass2El.focus();
        return;
      }
      submitEl.disabled = true;
      try {
        const { ok, data } = await api(mode === 'register' ? '/api/register' : '/api/login', {
          username: nameEl.value,
          password: passEl.value,
          ...(mode === 'register' ? { skill: skills.value } : {}),
        });
        if (!ok) {
          errorEl.textContent = data.error || 'Không thành công, thử lại.';
          return;
        }
        passEl.value = '';
        pass2El.value = '';
        overlay.hidden = true;
        resolve(data.user);
      } catch {
        errorEl.textContent = 'Không kết nối được máy chủ.';
      } finally {
        submitEl.disabled = false;
      }
    });
  });
}

/**
 * Shown right before entering the world (or when the player opens the character menu in-game):
 * lets them continue, or pick a trade + 15% snapshot vs fresh brain to switch trades / reset.
 */
export async function chooseEntrySetup(user, { onShow, forceShow = false } = {}) {
  if (!user || user.admin) return { user, action: 'skip' };
  const savedModels = user.savedModels || {};
  const skillCounts = user.skillCounts || null;
  const hasAnySaved = Object.keys(savedModels).length > 0;
  // Brand-new account that already picked its starting trade on sign-up and has no saved snapshots skips straight in.
  if (!forceShow && user.hasAliveAgent && !hasAnySaved) return { user, action: 'skip' };
  onShow?.();

  const modal = document.querySelector('#entry-modal');
  const titleEl = document.querySelector('#entry-title');
  const continueRow = document.querySelector('#entry-continue-row');
  const continueBtn = document.querySelector('#entry-continue');
  const startBtn = document.querySelector('#entry-start');
  const useSavedEl = document.querySelector('#entry-use-saved');
  const useFreshEl = document.querySelector('#entry-use-fresh');
  const savedLabelEl = document.querySelector('#entry-saved-label');
  const warnEl = document.querySelector('#entry-warn');
  const errorEl = document.querySelector('#entry-error');

  titleEl.textContent = forceShow ? '🔄 Menu nhân vật & Đổi nghề' : '🧠 Chuẩn bị vào thế giới';
  continueRow.hidden = !user.hasAliveAgent;
  if (user.hasAliveAgent) {
    const cur = SKILL_INFO[user.agentSkill];
    continueBtn.textContent = forceShow
      ? `Quay lại nhân vật hiện tại${cur ? ` (${cur.icon} ${cur.name})` : ''}`
      : `Tiếp tục nhân vật đang sống${cur ? ` (${cur.icon} ${cur.name})` : ''}`;
    startBtn.textContent = 'Đổi nghề / Làm lại nhân vật';
    warnEl.textContent = 'Lưu ý: Bấm "Đổi nghề / Làm lại nhân vật" sẽ đặt lại nhân vật từ đầu (bỏ nhà, đất, kho và xu). Bản sao lưu 15% nghề hiện tại (nếu đã học ≥ 10 bước) được tự động giữ lại.';
    warnEl.hidden = false;
  } else {
    startBtn.textContent = 'Vào thế giới';
    warnEl.hidden = true;
  }

  const updateModelChoice = skill => {
    const snap = savedModels[skill];
    useSavedEl.disabled = !snap;
    if (snap) {
      savedLabelEl.textContent = `🧠 Dùng bản sao lưu 15% tốt nhất của bạn (${snap.updates} bước học, ${snap.rebirths} lần chuyển sinh, điểm nghề ${snap.masteryTotal})`;
      useSavedEl.checked = true;
    } else {
      savedLabelEl.textContent = 'Chưa có bản sao lưu 15% cho nghề này (cần chơi thử nghề này trước)';
      useFreshEl.checked = true;
    }
  };

  const initialSkill = PLAYER_SKILLS.includes(user.agentSkill) ? user.agentSkill : (Object.keys(savedModels)[0] || 'water');
  const picker = buildSkillPicker(document.querySelector('#entry-skills'), document.querySelector('#entry-skill-hint'), initialSkill, {
    onChange: updateModelChoice,
    savedModels,
    skillCounts,
  });
  updateModelChoice(picker.value);
  errorEl.textContent = '';
  modal.hidden = false;

  return new Promise(resolve => {
    const onKey = event => {
      if (forceShow && event.key === 'Escape') {
        event.preventDefault();
        finish({ mode: 'continue' });
      }
    };
    window.addEventListener('keydown', onKey);
    const closeAndResolve = val => {
      window.removeEventListener('keydown', onKey);
      modal.hidden = true;
      resolve(val);
    };
    const finish = async payload => {
      if (forceShow && payload.mode === 'continue') {
        closeAndResolve({ user, action: 'continue' });
        return;
      }
      continueBtn.disabled = true;
      startBtn.disabled = true;
      errorEl.textContent = '';
      try {
        const { ok, data } = await api('/api/enter', payload);
        if (!ok) {
          errorEl.textContent = data.error || 'Không vào được thế giới, thử lại.';
          return;
        }
        closeAndResolve({ user: data.user || user, action: payload.mode, skill: payload.skill });
      } catch {
        errorEl.textContent = 'Không kết nối được máy chủ.';
      } finally {
        continueBtn.disabled = false;
        startBtn.disabled = false;
      }
    };
    continueBtn.onclick = () => finish({ mode: 'continue' });
    startBtn.onclick = () => {
      if (user.hasAliveAgent && !confirm(`Làm lại nhân vật với nghề ${SKILL_INFO[picker.value]?.name || picker.value}? Nhà, đất, kho và xu hiện tại sẽ được đặt lại từ đầu.`)) return;
      finish({ mode: user.hasAliveAgent ? 'new' : 'create', skill: picker.value, useSaved: !useSavedEl.disabled && useSavedEl.checked });
    };
  });
}
