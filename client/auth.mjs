// Login / sign-up screen for the online world.
// The session token lives in an HttpOnly cookie set by the server, so this file never sees it.
import { SKILL_INFO } from '../shared/sim.mjs';

/** Trades a player can pick (gathering trades first, rescue last). */
export const PLAYER_SKILLS = ['water', 'food', 'wood', 'coal', 'reeds', 'herbs', 'relic', 'support'];

/**
 * Fills `grid` with one radio button per trade and shows the chosen one's effect in `hintEl`.
 * Returns { value } (the chosen trade key) and select(key).
 */
export function buildSkillPicker(grid, hintEl, initial = 'water') {
  const picker = { value: PLAYER_SKILLS.includes(initial) ? initial : PLAYER_SKILLS[0] };
  const buttons = PLAYER_SKILLS.map(key => {
    const info = SKILL_INFO[key];
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.dataset.skill = key;
    b.title = info.hint;
    const icon = document.createElement('span');
    icon.textContent = info.icon;
    b.append(icon, info.name);
    b.addEventListener('click', () => picker.select(key));
    return b;
  });
  grid.replaceChildren(...buttons);
  picker.select = key => {
    picker.value = key;
    for (const b of buttons) {
      const on = b.dataset.skill === key;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    hintEl.textContent = `${SKILL_INFO[key].icon} ${SKILL_INFO[key].name}: ${SKILL_INFO[key].hint}`;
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

async function api(path, body) {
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
