import {
  BIOMES,
  ACTION_LABELS,
  createGame,
  hydrateGame,
  stepGame,
  setPriority,
  setSpeed,
  triggerIncident,
  toggleBeacon,
  giveFeedback,
  resetRL,
  gameClock,
  describeState,
  rollingAverageReward,
} from './lake-model/sim.mjs';
import { createWorld } from './world.mjs';

const $ = selector => document.querySelector(selector);
const keys = new Set();
const touches = new Set();
const saveKey = 'ben-suong-survival-v6';
const DEFAULT_HINT = 'WASD di chuyển camera tự do · Bấm vào nhân vật để khóa góc nhìn · Kéo chuột xoay · Lăn chuột zoom';

function loadGame() {
  try {
    const data = JSON.parse(localStorage.getItem(saveKey));
    if (data?.version === 6 && data.state) {
      const hydrated = hydrateGame(data.state, false);
      if (hydrated) {
        hydrated.controlled = false;
        return hydrated;
      }
    }
  } catch {
    /* A fresh game still works when browser storage is unavailable. */
  }
  return createGame(false);
}

let state = loadGame();
let selectedNpcIdx = 0;
let lockedNpcIdx = null;
let last = 0;
let uiTime = 0;
let saveTime = 0;
let messageTime = 0;
let fpsFrames = 0;
let fpsElapsed = 0;
let currentFps = 0;
let avgFrameMs = 0;
const speedSteps = [1, 4, 10, 20];
const biomeNameById = Object.fromEntries(BIOMES.map(b => [b.id, b.shortName]));

const uiCache = {
  day: '',
  stock: '',
  shelter: '',
  garden: '',
  hearth: '',
  incText: '',
  incActive: null,
  goal: '',
  logKey: '',
  inspTitle: '',
  inspStats: '',
  inspState: '',
  inspQKey: '',
  inspLessonsKey: '',
};

const dayLabelEl = $('#day-label');
const fpsBadgeEl = $('#fps-badge');
const stockEl = $('#stock');
const shelterEl = $('#shelter');
const gardenEl = $('#garden');
const hearthEl = $('#hearth');
const incPillEl = $('#incident-pill');
const camPillEl = $('#cam-pill');
const viewLabelEl = $('#view-label');
const unlockCamBtn = $('#unlock-cam');
const drawerToggleEl = $('#drawer-toggle');
const drawerEl = $('#drawer');
const hintEl = $('#hint');
const goalEl = $('#goal');
const eventsEl = $('#events');
const inspTitleEl = $('#insp-title');
const inspStatsEl = $('#insp-stats');
const inspStateEl = $('#insp-state');
const inspQEl = $('#insp-q');
const inspLessonsEl = $('#insp-lessons');
const coopBadgeEl = $('#coop-badge');
const coopServerEl = $('#coop-server');
const coopRoomEl = $('#coop-room');
const coopNameEl = $('#coop-name');
const coopConnectEl = $('#coop-connect');
const coopStatusEl = $('#coop-status');

let coopSocket = null;
let coopConnected = false;
let coopPlayers = 0;
let coopRoomId = 'default';
let coopDb = false;
let serverTarget = null;

function normalizeWsUrl(raw) {
  let base = (raw || '').trim();
  if (!base && (location.protocol === 'http:' || location.protocol === 'https:')) {
    base = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
  }
  if (!base) return '';
  if (base.startsWith('http://')) base = 'ws://' + base.slice(7);
  else if (base.startsWith('https://')) base = 'wss://' + base.slice(8);
  else if (!base.startsWith('ws://') && !base.startsWith('wss://')) base = 'wss://' + base;
  return base.replace(/\/+$/, '');
}

function updateCoopUi() {
  coopBadgeEl.hidden = !coopConnected;
  if (coopConnected) {
    coopBadgeEl.textContent = `🟢 ${coopPlayers} người · ${coopRoomId}`;
    coopStatusEl.textContent = `Đã kết nối (${coopPlayers} người · ${coopDb ? 'PostgreSQL' : 'RAM'})`;
    coopConnectEl.textContent = 'Ngắt kết nối';
  } else {
    coopStatusEl.textContent = 'Chế độ ngoại tuyến (lưu trên trình duyệt)';
    coopConnectEl.textContent = 'Kết nối';
  }
}

function applyServerSnapshot(snap) {
  if (!snap || !Array.isArray(snap.npcs)) return;
  const firstSnap = !serverTarget;
  serverTarget = snap;
  for (const key of ['time', 'day', 'priority', 'speed', 'finished', 'outcome', 'milestone7', 'exhaustions', 'shelter', 'gardenReady', 'stoneHearth', 'toolBonus']) {
    if (snap[key] !== undefined) state[key] = snap[key];
  }
  state.stock = snap.stock;
  state.incident = snap.incident;
  state.beacons = snap.beacons;
  state.nodes = snap.nodes;
  state.log = snap.log;
  $('#priority').value = state.priority;
  $('#speed').textContent = `${state.speed}×`;
  $('#speed').setAttribute('aria-pressed', String(state.speed > 1));

  for (let i = 0; i < state.npcs.length; i++) {
    const dst = state.npcs[i];
    const src = snap.npcs[i];
    if (!src) continue;
    const prevX = dst.x, prevZ = dst.z, prevH = dst.heading;
    Object.assign(dst, src);
    if (!firstSnap && Math.hypot(src.x - prevX, src.z - prevZ) < 8) {
      dst.x = prevX;
      dst.z = prevZ;
      dst.heading = prevH;
    }
  }
}

function disconnectCoop() {
  if (coopSocket) {
    try { coopSocket.close(); } catch {}
    coopSocket = null;
  }
  coopConnected = false;
  serverTarget = null;
  updateCoopUi();
}

function connectCoop(rawServer, roomId, actorName) {
  const wsBase = normalizeWsUrl(rawServer);
  if (!wsBase) {
    coopStatusEl.textContent = 'Nhập địa chỉ server (vd: wss://... hoặc http://localhost:3000)';
    return;
  }
  disconnectCoop();
  coopRoomId = (roomId || 'default').trim() || 'default';
  const name = (actorName || 'Người chơi').trim() || 'Người chơi';
  coopStatusEl.textContent = 'Đang kết nối...';
  try {
    localStorage.setItem('mindstead-coop', JSON.stringify({ server: rawServer || '', room: coopRoomId, name }));
  } catch {}

  const wsUrl = `${wsBase}/?room=${encodeURIComponent(coopRoomId)}&name=${encodeURIComponent(name)}`;
  const ws = new WebSocket(wsUrl);
  coopSocket = ws;

  ws.addEventListener('open', () => {
    coopConnected = true;
    updateCoopUi();
    setMessage(`Đã vào phòng Co-op "${coopRoomId}"`);
  });

  ws.addEventListener('message', event => {
    try {
      const msg = JSON.parse(String(event.data));
      if (msg.type === 'state') {
        coopPlayers = msg.players || 1;
        coopRoomId = msg.roomId || coopRoomId;
        coopDb = Boolean(msg.db);
        applyServerSnapshot(msg.state);
        updateCoopUi();
      } else if (msg.type === 'notice' && msg.text) {
        setMessage(msg.text);
      }
    } catch {}
  });

  ws.addEventListener('close', () => {
    if (coopSocket === ws) {
      coopSocket = null;
      coopConnected = false;
      serverTarget = null;
      updateCoopUi();
    }
  });

  ws.addEventListener('error', () => {
    coopStatusEl.textContent = 'Không kết nối được tới server Co-op.';
  });
}

function sendCoopCmd(cmd, extra = {}) {
  if (!coopConnected || !coopSocket || coopSocket.readyState !== WebSocket.OPEN) return false;
  coopSocket.send(JSON.stringify({ type: 'cmd', cmd, ...extra }));
  return true;
}

const world = await createWorld($('#scene'), {
  onSelectNpc: idx => {
    if (idx >= 0 && idx < state.npcs.length) {
      lockCameraOnNpc(idx);
    }
  },
});

const loadingEl = $('#loading');
if (loadingEl) loadingEl.hidden = true;

// Compact NPC chips in bottom dock (click to lock/unlock camera on that NPC)
const chipRefs = state.npcs.map((npc, idx) => {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'chip';
  chip.setAttribute('aria-pressed', 'false');
  const label = document.createElement('strong');
  label.textContent = npc.name;
  const biomeTag = document.createElement('span');
  biomeTag.className = 'biome-tag';
  chip.append(label, biomeTag);
  chip.addEventListener('click', () => {
    if (lockedNpcIdx === idx) unlockCamera();
    else lockCameraOnNpc(idx);
  });
  return { chip, biomeTag, lastBiome: '', lastPressed: '' };
});
$('#people').replaceChildren(...chipRefs.map(c => c.chip));

// Detailed NPC cards inside collapsible RL drawer
const detailRefs = state.npcs.map((npc, idx) => {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'npc-detail';
  card.setAttribute('aria-pressed', String(idx === selectedNpcIdx));
  const head = document.createElement('div');
  head.className = 'npc-head';
  const name = document.createElement('strong');
  name.textContent = npc.name;
  const biomeTag = document.createElement('span');
  head.append(name, biomeTag);
  const needs = document.createElement('p');
  const task = document.createElement('p');
  card.append(head, needs, task);
  card.addEventListener('click', () => lockCameraOnNpc(idx));
  return { card, biomeTag, needs, task, lastBiome: '', lastNeeds: '', lastTask: '', lastPressed: '' };
});
$('#people-details').replaceChildren(...detailRefs.map(c => c.card));

function clearBiomePressed() {
  for (const btn of document.querySelectorAll('[data-cam]')) {
    btn.setAttribute('aria-pressed', 'false');
  }
}

function updateCamHeader(label) {
  const isLocked = lockedNpcIdx !== null;
  camPillEl.classList.toggle('locked', isLocked);
  unlockCamBtn.hidden = !isLocked;
  viewLabelEl.textContent = isLocked ? `Khóa: ${state.npcs[lockedNpcIdx]?.name || 'NPC'}` : label || 'Camera tự do';
}

function lockCameraOnNpc(idx) {
  const npc = state.npcs[idx];
  if (!npc) return;
  selectedNpcIdx = idx;
  lockedNpcIdx = idx;
  clearBiomePressed();
  world.setCameraTarget({ mode: 'npc', id: idx });
  updateCamHeader();
  setMessage(`Đang khóa camera theo ${npc.name} · Nhấn WASD hoặc × để tự do`);
  renderUi();
}

function unlockCamera(syncWorld = true) {
  if (lockedNpcIdx === null && !syncWorld) return;
  lockedNpcIdx = null;
  clearBiomePressed();
  if (syncWorld) world.setCameraTarget({ mode: 'free' });
  updateCamHeader('Camera tự do');
  renderUi();
}

function focusBiome(biomeId) {
  lockedNpcIdx = null;
  world.setCameraTarget({ mode: 'biome', id: biomeId });
  for (const btn of document.querySelectorAll('[data-cam]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.cam === `biome:${biomeId}`));
  }
  updateCamHeader(`Camera tự do · ${biomeNameById[biomeId] || biomeId}`);
  renderUi();
}

function setTextIfChanged(el, key, value) {
  if (uiCache[key] !== value) {
    uiCache[key] = value;
    el.textContent = value;
  }
}

function setMessage(text) {
  hintEl.textContent = text;
  messageTime = performance.now() + 3400;
}

function setDrawerOpen(open) {
  drawerEl.hidden = !open;
  drawerToggleEl.setAttribute('aria-expanded', String(open));
  drawerToggleEl.setAttribute('aria-pressed', String(open));
  if (open) renderUi();
}

function renderInspector() {
  const npc = state.npcs[selectedNpcIdx] || state.npcs[0];
  const rl = npc.rl;
  const avg = rollingAverageReward(rl);
  const titleText = `Tâm trí RL · ${npc.name} (${biomeNameById[npc.currentBiome] || 'Trại'})`;
  const statsText = `ε=${rl.epsilon.toFixed(2)} · Cập nhật: ${rl.updates} · TB: ${avg.toFixed(1)} · Tổng: ${Math.round(rl.totalReward)}`;
  setTextIfChanged(inspTitleEl, 'inspTitle', titleText);
  setTextIfChanged(inspStatsEl, 'inspStats', statsText);
  setTextIfChanged(inspStateEl, 'inspState', describeState(npc.lastStateKey));

  const qKey = npc.topChoices?.length
    ? `${npc.id}:${npc.topChoices.map(c => `${c.action}=${c.q.toFixed(1)}`).join(',')}`
    : `empty:${npc.id}`;

  if (uiCache.inspQKey !== qKey) {
    uiCache.inspQKey = qKey;
    if (npc.topChoices?.length) {
      const maxAbs = Math.max(10, ...npc.topChoices.map(c => Math.abs(c.q)));
      inspQEl.replaceChildren(
        ...npc.topChoices.map((choice, idx) => {
          const card = document.createElement('div');
          card.className = 'q-item';
          const row = document.createElement('div');
          row.className = 'q-row';
          const label = document.createElement('span');
          label.textContent = `${idx === 0 ? '★ ' : ''}${choice.label}`;
          const val = document.createElement('strong');
          val.textContent = `Q=${choice.q.toFixed(1)}`;
          row.append(label, val);
          const bar = document.createElement('div');
          bar.className = 'q-bar';
          const fill = document.createElement('div');
          fill.className = 'q-fill';
          const pct = Math.max(6, Math.min(100, ((choice.q + maxAbs) / (2 * maxAbs)) * 100));
          fill.style.width = `${pct}%`;
          bar.append(fill);
          card.append(row, bar);
          return card;
        })
      );
    } else {
      const empty = document.createElement('div');
      empty.className = 'q-item';
      empty.textContent = 'Đang tích lũy trải nghiệm đầu tiên...';
      inspQEl.replaceChildren(empty);
    }
  }

  const lessonsKey = rl.lessons?.length ? rl.lessons.join('\n') : 'empty';
  if (uiCache.inspLessonsKey !== lessonsKey) {
    uiCache.inspLessonsKey = lessonsKey;
    if (rl.lessons?.length) {
      inspLessonsEl.replaceChildren(
        ...rl.lessons.map(line => {
          const li = document.createElement('li');
          li.textContent = line;
          return li;
        })
      );
    } else {
      const li = document.createElement('li');
      li.textContent = 'Chưa có bài học nổi bật — thử tua nhanh 10× hoặc kích hoạt biến cố.';
      inspLessonsEl.replaceChildren(li);
    }
  }
}

function renderUi() {
  const s = state.stock;
  setTextIfChanged(dayLabelEl, 'day', `Ngày ${state.day} · ${gameClock(state.time)}`);
  setTextIfChanged(stockEl, 'stock', `💧${s.water} 🍎${s.food} 🪵${s.wood} 🪨${s.coal} 🌾${s.reeds} 🌿${s.herbs} ✨${s.relics}`);
  setTextIfChanged(shelterEl, 'shelter', `${state.shelter}%`);
  setTextIfChanged(gardenEl, 'garden', state.gardenReady ? 'Có' : 'Chưa');
  setTextIfChanged(hearthEl, 'hearth', state.stoneHearth ? 'Có' : 'Chưa');

  const incName = state.incident?.name || 'Trời yên';
  const incActive = Boolean(state.incident?.type && state.incident.type !== 'none');
  setTextIfChanged(incPillEl, 'incText', incName);
  if (uiCache.incActive !== incActive) {
    uiCache.incActive = incActive;
    incPillEl.classList.toggle('active', incActive);
  }

  for (let idx = 0; idx < state.npcs.length; idx++) {
    const npc = state.npcs[idx];
    const biomeStr = biomeNameById[npc.currentBiome] || 'Trại';
    const chipRef = chipRefs[idx];
    const isLocked = lockedNpcIdx === idx;
    const lockStr = String(isLocked);
    if (chipRef.lastPressed !== lockStr) {
      chipRef.lastPressed = lockStr;
      chipRef.chip.setAttribute('aria-pressed', lockStr);
    }
    if (chipRef.lastBiome !== biomeStr) {
      chipRef.lastBiome = biomeStr;
      chipRef.biomeTag.textContent = biomeStr;
    }

    if (!drawerEl.hidden) {
      const ref = detailRefs[idx];
      const selStr = String(idx === selectedNpcIdx);
      if (ref.lastPressed !== selStr) {
        ref.lastPressed = selStr;
        ref.card.setAttribute('aria-pressed', selStr);
      }
      if (ref.lastBiome !== biomeStr) {
        ref.lastBiome = biomeStr;
        ref.biomeTag.textContent = biomeStr;
      }
      const needsStr = `Ăn ${Math.round(npc.hunger)} · Uống ${Math.round(npc.thirst)} · Sức ${Math.round(npc.energy)} · Ấm ${Math.round(npc.warmth)}`;
      if (ref.lastNeeds !== needsStr) {
        ref.lastNeeds = needsStr;
        ref.needs.textContent = needsStr;
      }
      const taskStr = `${npc.activity} · ε=${npc.rl.epsilon.toFixed(2)}`;
      if (ref.lastTask !== taskStr) {
        ref.lastTask = taskStr;
        ref.task.textContent = taskStr;
      }
    }
  }

  if (drawerEl.hidden) return;

  const goalText = state.finished
    ? state.outcome
    : state.milestone7
      ? state.outcome
      : 'Sống qua 7 ngày, xây nơi trú và huấn luyện NPC thích nghi biến cố.';
  setTextIfChanged(goalEl, 'goal', goalText);

  const logKey = state.log.join('\n');
  if (uiCache.logKey !== logKey) {
    uiCache.logKey = logKey;
    eventsEl.replaceChildren(
      ...state.log.map(line => {
        const item = document.createElement('li');
        item.textContent = line;
        return item;
      })
    );
  }

  renderInspector();
}

function scheduleSave() {
  const persist = () => {
    try {
      const slimState = {
        ...state,
        npcs: state.npcs.map(({ path, topChoices, ...rest }) => rest),
      };
      localStorage.setItem(saveKey, JSON.stringify({ version: 6, state: slimState }));
    } catch {
      /* Storage can be disabled in private browsing. */
    }
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(persist, { timeout: 1000 });
  else setTimeout(persist, 0);
}

function loop(now) {
  const rawDt = last ? (now - last) / 1000 : 0;
  const dt = last ? Math.min(rawDt, 0.08) : 0;
  last = now;
  if (rawDt > 0 && rawDt < 0.5) {
    fpsFrames++;
    fpsElapsed += rawDt;
    if (fpsElapsed >= 0.5) {
      currentFps = Math.round(fpsFrames / fpsElapsed);
      avgFrameMs = (fpsElapsed / fpsFrames) * 1000;
      const stats = world.getStats();
      fpsBadgeEl.textContent = `${currentFps} FPS · ${stats.calls} draws`;
      fpsFrames = 0;
      fpsElapsed = 0;
    }
  }
  if (!document.hidden) {
    const fwd =
      Number(keys.has('KeyW') || keys.has('ArrowUp') || touches.has('up')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown') || touches.has('down'));
    const right =
      Number(keys.has('KeyD') || keys.has('ArrowRight') || touches.has('right')) -
      Number(keys.has('KeyA') || keys.has('ArrowLeft') || touches.has('left'));
    if (fwd || right) {
      if (lockedNpcIdx !== null) unlockCamera(false);
      else clearBiomePressed();
      if (viewLabelEl.textContent !== 'Camera tự do') updateCamHeader('Camera tự do');
      world.panCamera(fwd, right, dt || 0.016);
    }

    if (coopConnected && serverTarget) {
      const lerp = 1 - Math.exp(-15 * (dt || 0.016));
      for (let i = 0; i < state.npcs.length; i++) {
        const dst = state.npcs[i];
        const tgt = serverTarget.npcs[i];
        if (!tgt) continue;
        dst.x += (tgt.x - dst.x) * lerp;
        dst.z += (tgt.z - dst.z) * lerp;
        const turn = Math.atan2(Math.sin(tgt.heading - dst.heading), Math.cos(tgt.heading - dst.heading));
        dst.heading += turn * lerp;
      }
    } else if (!state.finished) {
      for (let i = 0; i < state.speed; i++) stepGame(state, dt);
    }
  }

  world.render(state, dt);
  uiTime += dt;
  if (uiTime > 0.25) {
    renderUi();
    uiTime = 0;
  }
  saveTime += dt;
  if (saveTime > 8) {
    if (!coopConnected) scheduleSave();
    saveTime = 0;
  }
  if (messageTime && now > messageTime) {
    messageTime = 0;
    hintEl.textContent = DEFAULT_HINT;
  }
  requestAnimationFrame(loop);
}

addEventListener('keydown', event => {
  if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
    event.preventDefault();
  }
  if (event.code === 'Escape' && !event.repeat) {
    if (lockedNpcIdx !== null) unlockCamera();
    else if (!drawerEl.hidden) setDrawerOpen(false);
  }
  keys.add(event.code);
});
addEventListener('keyup', event => keys.delete(event.code));
addEventListener('blur', () => {
  keys.clear();
  touches.clear();
});

for (const button of document.querySelectorAll('[data-hold]')) {
  button.addEventListener('pointerdown', event => {
    button.setPointerCapture(event.pointerId);
    touches.add(button.dataset.hold);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(name, () => touches.delete(button.dataset.hold));
  }
}

for (const btn of document.querySelectorAll('[data-cam]')) {
  btn.addEventListener('click', () => {
    const [, id] = btn.dataset.cam.split(':');
    if (id) focusBiome(id);
  });
}

unlockCamBtn.addEventListener('click', () => unlockCamera());
drawerToggleEl.addEventListener('click', () => setDrawerOpen(drawerEl.hidden));
$('#drawer-close').addEventListener('click', () => setDrawerOpen(false));
$('#map-in').addEventListener('click', () => world.changeZoom(0.8));
$('#map-out').addEventListener('click', () => world.changeZoom(1.25));

$('#speed').addEventListener('click', () => {
  const next = speedSteps[(speedSteps.indexOf(state.speed) + 1) % speedSteps.length];
  if (sendCoopCmd('speed', { value: next })) return;
  setSpeed(state, next);
  $('#speed').textContent = `${state.speed}×`;
  $('#speed').setAttribute('aria-pressed', String(state.speed > 1));
});

$('#priority').addEventListener('change', event => {
  if (sendCoopCmd('priority', { value: event.target.value })) return;
  setPriority(state, event.target.value);
});
$('#priority').value = state.priority;

$('#trigger-incident').addEventListener('click', () => {
  const inc = $('#incident-select').value;
  if (sendCoopCmd('incident', { value: inc })) return;
  triggerIncident(state, inc);
  setMessage(`Đã kích hoạt: ${state.incident.name}`);
  renderUi();
});

$('#beacon-btn').addEventListener('click', () => {
  const targetPos = lockedNpcIdx !== null && state.npcs[lockedNpcIdx] ? state.npcs[lockedNpcIdx] : world.getFocus();
  if (sendCoopCmd('beacon', { x: targetPos.x, z: targetPos.z })) return;
  const added = toggleBeacon(state, targetPos.x, targetPos.z);
  setMessage(added ? 'Đã cắm biển cảnh báo tại tâm camera (RL sẽ tránh vùng này).' : 'Đã gỡ biển cảnh báo.');
  renderUi();
});

$('#feedback-good').addEventListener('click', () => {
  if (sendCoopCmd('feedback', { npcIdx: selectedNpcIdx, reward: 15 })) return;
  const ok = giveFeedback(state, selectedNpcIdx, 15);
  setMessage(ok ? `Đã khen ${state.npcs[selectedNpcIdx].name} (+15)` : 'NPC chưa có hành động RL gần nhất để khen.');
  renderUi();
});

$('#feedback-bad').addEventListener('click', () => {
  if (sendCoopCmd('feedback', { npcIdx: selectedNpcIdx, reward: -15 })) return;
  const ok = giveFeedback(state, selectedNpcIdx, -15);
  setMessage(ok ? `Đã nhắc nhở ${state.npcs[selectedNpcIdx].name} (-15)` : 'NPC chưa có hành động RL gần nhất để nhắc.');
  renderUi();
});

$('#restart').addEventListener('click', () => {
  if (sendCoopCmd('restart')) {
    unlockCamera();
    focusBiome('lake_camp');
    return;
  }
  state = createGame(false);
  try {
    localStorage.removeItem(saveKey);
  } catch {}
  $('#priority').value = 'balanced';
  $('#speed').textContent = '1×';
  $('#speed').setAttribute('aria-pressed', 'false');
  unlockCamera();
  focusBiome('lake_camp');
  setMessage('Ván mới bắt đầu.');
  renderUi();
});

$('#reset-rl').addEventListener('click', () => {
  if (sendCoopCmd('resetRL')) return;
  resetRL(state);
  setMessage('Đã đặt lại trí nhớ RL của cả 4 NPC.');
  renderUi();
});

coopConnectEl.addEventListener('click', () => {
  if (coopConnected) disconnectCoop();
  else connectCoop(coopServerEl.value, coopRoomEl.value, coopNameEl.value);
});

async function initCoop() {
  const params = new URLSearchParams(location.search);
  let savedCfg = {};
  try {
    savedCfg = JSON.parse(localStorage.getItem('mindstead-coop') || '{}') || {};
  } catch {}
  coopServerEl.value = params.get('server') || savedCfg.server || '';
  coopRoomEl.value = params.get('room') || savedCfg.room || 'default';
  coopNameEl.value = params.get('name') || savedCfg.name || 'Người chơi';
  updateCoopUi();

  if (params.get('server')) {
    connectCoop(params.get('server'), coopRoomEl.value, coopNameEl.value);
    return;
  }
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1200);
      const res = await fetch('/health', { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) {
        const info = await res.json();
        if (info?.ok) connectCoop('', coopRoomEl.value, coopNameEl.value);
      }
    } catch {}
  }
}

window.__GAME__ = {
  getState: () => state,
  world,
  ACTION_LABELS,
  getPerf: () => ({ fps: currentFps, avgFrameMs: Number(avgFrameMs.toFixed(2)), ...world.getStats() }),
  lockCameraOnNpc,
  unlockCamera,
  setDrawerOpen,
  connectCoop,
  disconnectCoop,
  isCoopConnected: () => coopConnected,
};

updateCamHeader('Camera tự do');
renderUi();
initCoop();
requestAnimationFrame(loop);
