// Low-chrome playable UI & game loop for "Thung Lũng Rừng Ánh Sáng · Đa Vùng".
import {
  LEVEL_META,
  PLAY_RADIUS,
  SOUTH_SHORELINE_Z,
  ZONES,
  TRAILS,
  PICKUPS,
  ENCOUNTERS,
  GATES,
  LIGHT_INVENTORY,
  WORLD_LIGHTING,
  createGladeState,
  stepGlade,
  commandMoveTo,
  setTorch,
  setMood,
  setEmitterEnabled,
} from '../shared/forest-glade.mjs';
import { createForestWorld, CAMERA_PRESETS } from './forest-world.mjs';

const canvas = document.querySelector('#forest-canvas');
const loadingEl = document.querySelector('#loading');
const objTextEl = document.querySelector('#obj-text');
const msgTextEl = document.querySelector('#msg-text');
const camSelect = document.querySelector('#sel-cam');
const torchBtn = document.querySelector('#btn-torch');
const moodBtn = document.querySelector('#btn-mood');
const mapBtn = document.querySelector('#btn-map');
const refBtn = document.querySelector('#btn-ref');
const resetBtn = document.querySelector('#btn-reset');
const inspectorEl = document.querySelector('#inspector');
const minimapCanvas = document.querySelector('#minimap');
const lightListEl = document.querySelector('#light-list');
const perfTextEl = document.querySelector('#perf-text');
const refOverlayEl = document.querySelector('#ref-overlay');

let state = createGladeState();
const world = await createForestWorld(canvas);
loadingEl.hidden = true;

globalThis.__FOREST_DEBUG__ = {
  get state() { return state; },
  world,
  moveTo: (x, z) => {
    world.setCameraMode('follow');
    syncToolbar();
    return commandMoveTo(state, x, z);
  },
  setCameraMode: m => { world.setCameraMode(m); syncToolbar(); },
  setTorch: on => { setTorch(state, on); syncToolbar(); renderLightList(); },
  setMood: m => { setMood(state, m); syncToolbar(); },
  setEmitter: (id, on) => { setEmitterEnabled(state, id, on); renderLightList(); },
  reset: () => { state = createGladeState(); syncToolbar(); renderLightList(); },
};

const keys = new Set();
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keys.add(k);
    if (world.getCameraMode() !== 'follow') {
      world.setCameraMode('follow');
      syncToolbar();
    }
  } else if (k === 'f') {
    setTorch(state, !state.player.torchOn);
    syncToolbar();
    renderLightList();
  } else if (k === 'm') {
    toggleInspector();
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('resize', () => world.resize());

let down = null;
canvas.addEventListener('pointerdown', e => {
  down = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, dragged: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!down || down.id !== e.pointerId) return;
  const dx = e.clientX - down.lastX, dy = e.clientY - down.lastY;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.dragged = true;
  if (down.dragged) {
    world.orbit(dx * 0.007, dy * 0.006);
    syncToolbar();
  }
  down.lastX = e.clientX; down.lastY = e.clientY;
});
canvas.addEventListener('pointerup', e => {
  if (!down || down.id !== e.pointerId) return;
  if (!down.dragged) {
    const pt = world.pickGround(e.clientX, e.clientY);
    if (pt) {
      if (world.getCameraMode() !== 'follow') world.setCameraMode('follow');
      commandMoveTo(state, pt.x, pt.z);
      syncToolbar();
    }
  }
  down = null;
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  world.zoom(e.deltaY * 0.025);
  syncToolbar();
}, { passive: false });

function syncToolbar() {
  camSelect.value = world.getCameraMode();
  torchBtn.setAttribute('aria-pressed', String(state.player.torchOn));
  torchBtn.textContent = state.player.torchOn ? '🔥 Đuốc: Bật' : '🔥 Đuốc (F)';
  moodBtn.textContent = WORLD_LIGHTING[state.mood]?.label || '☀️ Nắng sớm';
}

function toggleInspector() {
  inspectorEl.hidden = !inspectorEl.hidden;
  mapBtn.setAttribute('aria-pressed', String(!inspectorEl.hidden));
  if (!inspectorEl.hidden) renderLightList();
}

camSelect.addEventListener('change', () => {
  world.setCameraMode(camSelect.value);
  syncToolbar();
});
torchBtn.addEventListener('click', () => {
  setTorch(state, !state.player.torchOn);
  syncToolbar();
  renderLightList();
});
const MOOD_ORDER = ['day', 'dusk', 'night'];
moodBtn.addEventListener('click', () => {
  const next = MOOD_ORDER[(MOOD_ORDER.indexOf(state.mood) + 1) % MOOD_ORDER.length];
  setMood(state, next);
  syncToolbar();
});
mapBtn.addEventListener('click', toggleInspector);
refBtn.addEventListener('click', () => {
  refOverlayEl.hidden = !refOverlayEl.hidden;
  refBtn.setAttribute('aria-pressed', String(!refOverlayEl.hidden));
});
resetBtn.addEventListener('click', () => {
  state = createGladeState();
  world.setCameraMode('follow');
  syncToolbar();
  renderLightList();
});

function renderLightList() {
  if (inspectorEl.hidden) return;
  lightListEl.innerHTML = '';
  for (const spec of LIGHT_INVENTORY) {
    const on = Boolean(state.lights[spec.lightId]?.enabled);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'light-toggle';
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = `${on ? '💡' : '⚫'} ${spec.label}`;
    btn.addEventListener('click', () => {
      if (spec.lightId === 'light_player_torch') setTorch(state, !on);
      else setEmitterEnabled(state, spec.lightId, !on);
      syncToolbar();
      renderLightList();
    });
    lightListEl.appendChild(btn);
  }
}

const BIOME_FILL = {
  winter: 'rgba(220,242,250,0.45)',
  maple: 'rgba(230,138,46,0.42)',
  riverside: 'rgba(72,185,199,0.4)',
  coast: 'rgba(238,213,152,0.42)',
  desert: 'rgba(220,140,76,0.42)',
  ruins: 'rgba(142,167,142,0.42)',
  village: 'rgba(130,190,105,0.3)',
};

function drawMinimap() {
  if (inspectorEl.hidden) return;
  const ctx = minimapCanvas.getContext('2d');
  const w = minimapCanvas.width, h = minimapCanvas.height;
  const cx = w / 2, cz = h / 2, sc = (w * 0.45) / PLAY_RADIUS;
  const toX = x => cx + x * sc;
  const toZ = z => cz + z * sc;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#183024';
  ctx.beginPath();
  ctx.arc(cx, cz, PLAY_RADIUS * sc, 0, Math.PI * 2);
  ctx.fill();

  // Southern sea strip
  ctx.fillStyle = 'rgba(56,175,196,0.65)';
  ctx.fillRect(0, toZ(SOUTH_SHORELINE_Z), w, h - toZ(SOUTH_SHORELINE_Z));

  // Biome ecosystem discs
  for (const z of ZONES) {
    if (!BIOME_FILL[z.biome]) continue;
    ctx.fillStyle = BIOME_FILL[z.biome];
    ctx.beginPath();
    ctx.arc(toX(z.x), toZ(z.z), z.radius * sc, 0, Math.PI * 2);
    ctx.fill();
  }

  // Trails
  ctx.strokeStyle = '#c5a26d';
  ctx.lineCap = 'round';
  for (const tr of TRAILS) {
    ctx.lineWidth = Math.max(1.5, tr.width * sc * 0.7);
    ctx.beginPath();
    tr.points.forEach(([x, z], i) => (i ? ctx.lineTo(toX(x), toZ(z)) : ctx.moveTo(toX(x), toZ(z))));
    ctx.stroke();
  }

  // Zone short labels
  ctx.font = '9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(244,248,242,0.85)';
  for (const z of ZONES) {
    if (z.biome === 'sunlit_glade' || z.biome === 'archway') continue;
    const short = z.name.split('&')[0].trim();
    ctx.fillText(short, toX(z.x), toZ(z.z) - z.radius * sc * 0.55);
  }

  // Encounter ring & Wolf
  const enc = ENCOUNTERS[0];
  ctx.strokeStyle = 'rgba(125,211,252,0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(toX(enc.x), toZ(enc.z), enc.telegraphRadius * sc, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f87171';
  ctx.beginPath();
  ctx.arc(toX(state.wolf.x), toZ(state.wolf.z), 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Gate
  const g = GATES[0];
  ctx.fillStyle = state.gatesOpen[g.id] ? '#4ade80' : '#38bdf8';
  ctx.fillRect(toX(g.x) - 8, toZ(g.z) - 2, 16, 4);

  // Pickups
  const pkColor = {
    pickup_maple_amber: '#f59e0b',
    pickup_sun_cactus: '#f43f5e',
    pickup_river_pearl: '#2dd4bf',
    pickup_sea_shell: '#38bdf8',
    pickup_moon_fern: '#c084fc',
    pickup_frost_crystal: '#e0f2fe',
  };
  for (const pk of PICKUPS) {
    if (state.collected[pk.id]) continue;
    ctx.fillStyle = pkColor[pk.id] || '#fff';
    ctx.beginPath();
    ctx.arc(toX(pk.x), toZ(pk.z), 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player
  ctx.fillStyle = '#86efac';
  ctx.beginPath();
  ctx.arc(toX(state.player.x), toZ(state.player.z), 4.6, 0, Math.PI * 2);
  ctx.fill();
}

minimapCanvas.addEventListener('click', e => {
  const r = minimapCanvas.getBoundingClientRect();
  const sc = (minimapCanvas.width * 0.45) / PLAY_RADIUS;
  const wx = (((e.clientX - r.left) / r.width) * minimapCanvas.width - minimapCanvas.width / 2) / sc;
  const wz = (((e.clientY - r.top) / r.height) * minimapCanvas.height - minimapCanvas.height / 2) / sc;
  world.setCameraMode('follow');
  commandMoveTo(state, wx, wz);
  syncToolbar();
});

// Populate camera region selector
for (const [k, v] of Object.entries(CAMERA_PRESETS)) {
  const opt = document.createElement('option');
  opt.value = k;
  opt.textContent = v.label;
  camSelect.appendChild(opt);
}
const followOpt = document.createElement('option');
followOpt.value = 'follow';
followOpt.textContent = '🚶 Theo An Kha';
camSelect.insertBefore(followOpt, camSelect.children[1]);

syncToolbar();

let last = performance.now();
let uiTick = 0;
let lastLightMask = '';
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  let mx = 0, mz = 0;
  if (keys.has('w') || keys.has('arrowup')) mz -= 1;
  if (keys.has('s') || keys.has('arrowdown')) mz += 1;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;

  stepGlade(state, dt, { moveX: mx, moveZ: mz });
  world.render(state, dt);

  uiTick += dt;
  if (uiTick >= 0.15) {
    uiTick = 0;
    const totalFound = PICKUPS.filter(pk => state.collected[pk.id]).length;
    const gateReady = (state.collected.pickup_maple_amber ? 1 : 0) + (state.collected.pickup_sun_cactus ? 1 : 0);
    const status = state.completed
      ? `🏆 Chinh phục ${totalFound}/${PICKUPS.length} hệ sinh thái!`
      : state.gatesOpen.gate_stone_arch
        ? `✨ Cổng Vòm Đá đã mở — lên Đỉnh Tuyết (${totalFound}/${PICKUPS.length})`
        : `Cổng Đá: ${gateReady}/2 (Nhựa Phong & Xương Rồng) · Kho báu: ${totalFound}/${PICKUPS.length}`;
    objTextEl.textContent = `${LEVEL_META.name} · ${status}`;
    msgTextEl.textContent = state.message;
    drawMinimap();
    if (!inspectorEl.hidden) {
      const mask = LIGHT_INVENTORY.map(l => (state.lights[l.lightId]?.enabled ? '1' : '0')).join('');
      if (mask !== lastLightMask) {
        lastLightMask = mask;
        renderLightList();
      }
      const stats = world.getRenderStats();
      const activeEmitters = stats.lightBindings.filter(l => l.active).length;
      perfTextEl.textContent = `Draw calls: ${stats.calls} · Tam giác: ${stats.triangles} · Pool PointLight: ${stats.poolActive}/4 (${activeEmitters}/${LIGHT_INVENTORY.length} đèn bật) · Y=${state.player.y.toFixed(2)}`;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
