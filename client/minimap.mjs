// Top-down map of the world drawn on a 2D canvas: a small corner map and a large map view.
// The ground (biomes, lakes, trees and rocks) is drawn once; everything that moves is drawn each update.
import {
  BIOMES, VALLEY_BIOMES, VALLEY_TUNING, WORLD_RADIUS, NODES, plotsAt, floodBounds, PLOT_SIZE, hazardsAt, firesAt, VALLEY_HAMLET_FIRES, centerFireAt, marketAt, noticeBoardAt, WOLF_DENS, VALLEY_BOUNDS, isValleyRiver,
  canWalk, lakeAt, getBiomeAt, isPolluted, rockslideSite, hazardRadius, houseLevel, house2Level, isDisasterActive, isWildfireNode, canRunClinic,
} from '../shared/sim.mjs';

let SPAN = WORLD_RADIUS + 4; // world units from the centre to the map edge
const BIOME_RGB = {
  lake_camp: [96, 128, 84], deep_forest: [52, 92, 58], rocky_gorge: [128, 118, 104],
  reed_marsh: [108, 136, 92], ancient_ruins: [150, 136, 98],
};
const KIND_COLORS = { water: '#8fe0ef', food: '#f0a166', wood: '#e8c77e', coal: '#aab4c2', reeds: '#a6e0a0', herbs: '#ee8f76', relic: '#f7d76e', garden: '#9be08f' };
const LAKE_NODE = Object.fromEntries(NODES.filter(n => n.kind === 'water').map(n => [n.id, n]));

/** World -> canvas (px) for a square map of `size` pixels; north (-z) is up, like the default camera. */
const toPx = (v, size) => ((v + SPAN) / (2 * SPAN)) * size;
const toWorld = (p, size) => (p / size) * 2 * SPAN - SPAN;

let ground = null;
let groundMapId = null;
const lakeMasks = {};
function buildGround(state, size = 320) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const masks = {};
  for (const id of Object.keys(LAKE_NODE)) {
    const m = document.createElement('canvas');
    m.width = m.height = size;
    masks[id] = { canvas: m, img: m.getContext('2d').createImageData(size, size) };
  }
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = toWorld(i + 0.5, size), z = toWorld(j + 0.5, size);
      const k = (j * size + i) * 4;
      if (state.mapId === "valley" ? x<=VALLEY_BOUNDS.minX || x>=VALLEY_BOUNDS.maxX || z<=VALLEY_BOUNDS.minZ || z>=VALLEY_BOUNDS.maxZ : x * x + z * z > WORLD_RADIUS * WORLD_RADIUS) { img.data[k + 3] = 0; continue; }
      const lake = lakeAt(x, z,state);
      let r, gg, b;
      if (lake || (state.mapId==="valley" && isValleyRiver(x,z))) {
        [r, gg, b] = [64, 132, 168];
        const mk = masks[lake];
        if (mk) { mk.img.data[k] = 120; mk.img.data[k + 1] = 116; mk.img.data[k + 2] = 40; mk.img.data[k + 3] = 235; }
      } else {
        [r, gg, b] = BIOME_RGB[getBiomeAt(x, z, state).id] || [96, 128, 84];
        const shade = 1 + 0.05 * Math.sin(x * 0.9 + z * 0.6) * Math.sin(z * 0.7 - x * 0.3);
        r *= shade; gg *= shade; b *= shade;
        if (!canWalk(x, z,{mapId:state.mapId})) { r *= 0.55; gg *= 0.62; b *= 0.55; } // trees, rocks, cliffs
      }
      img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = b; img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  for (const [id, mk] of Object.entries(masks)) { mk.canvas.getContext('2d').putImageData(mk.img, 0, 0); lakeMasks[id] = mk.canvas; }
  return c;
}

/**
 * Draws the map. `opts`: { me (own character id), watched (id the camera follows), view {x, z, yaw}, big (labels) }.
 */
export function drawMap(canvas, state, opts = {}) {
  if (!ground || groundMapId !== state.mapId) {
    SPAN = state.mapId === "valley" ? 106 : WORLD_RADIUS+4;
    ground = buildGround(state);
    groundMapId = state.mapId;
  }
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const css = canvas.clientWidth || canvas.width;
  if (canvas.width !== Math.round(css * dpr)) { canvas.width = canvas.height = Math.round(css * dpr); }
  const size = canvas.width;
  const g = canvas.getContext('2d');
  const px = v => toPx(v, size);
  const unit = size / (2 * SPAN); // pixels per world unit
  const big = Boolean(opts.big);
  g.clearRect(0, 0, size, size);
  g.imageSmoothingEnabled = true;
  g.drawImage(ground, 0, 0, size, size);
  // Polluted lakes turn murky.
  for (const id of Object.keys(LAKE_NODE)) if (isPolluted(state, id) && lakeMasks[id]) g.drawImage(lakeMasks[id], 0, 0, size, size);
  // World edge.
  g.strokeStyle = 'rgba(240,215,160,0.5)'; g.lineWidth = Math.max(1, size / 220);
  g.beginPath(); if(state.mapId==="valley") g.rect(px(VALLEY_BOUNDS.minX),px(VALLEY_BOUNDS.minZ),184*unit,184*unit); else g.arc(px(0), px(0), WORLD_RADIUS * unit, 0, Math.PI * 2); g.stroke();

  // Valley sheltered zones (within shelterRadius around central hearth and market).
  if (state.mapId === 'valley' && VALLEY_TUNING.biomes) {
    const sr = VALLEY_TUNING.shelterRadius * unit;
    g.save();
    g.strokeStyle = 'rgba(255, 224, 160, 0.38)';
    g.lineWidth = Math.max(1, size / 260);
    g.setLineDash([Math.max(3, size / 75), Math.max(3, size / 95)]);
    for (const p of [centerFireAt(state), marketAt(state)]) {
      g.beginPath(); g.arc(px(p.x), px(p.z), sr, 0, Math.PI * 2); g.stroke();
    }
    g.restore();
  }

  // Danger zones.
  for (const h of hazardsAt(state)) {
    g.fillStyle = 'rgba(214,92,52,0.28)'; g.strokeStyle = 'rgba(255,140,90,0.85)';
    g.beginPath(); g.arc(px(h.x), px(h.z), hazardRadius(state, h) * unit, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  // Fires.
  for (const f of firesAt(state)) {
    g.fillStyle = '#ffb347';
    g.beginPath(); g.arc(px(f.x), px(f.z), Math.max(2.2, unit * 1.4), 0, Math.PI * 2); g.fill();
  }
  // Plots: free (faint), owned (orange), yours (green).
  const owners = new Map();
  for (const n of state.npcs) {
    if (n.dead) continue;
    if (n.plotId != null) owners.set(n.plotId, { n, level: houseLevel(n) });
    if (n.plot2Id != null) owners.set(n.plot2Id, { n, level: house2Level(n) });
  }
  for (const p of plotsAt(state)) {
    const own = owners.get(p.id);
    const half = (PLOT_SIZE / 2) * unit;
    g.lineWidth = Math.max(1, size / 260);
    if (!own) { g.strokeStyle = 'rgba(230,230,210,0.45)'; g.strokeRect(px(p.x) - half, px(p.z) - half, half * 2, half * 2); continue; }
    const mine = own.n.id === opts.me;
    g.fillStyle = mine ? 'rgba(130,220,140,0.85)' : own.level ? 'rgba(232,168,90,0.85)' : 'rgba(232,168,90,0.35)';
    g.fillRect(px(p.x) - half, px(p.z) - half, half * 2, half * 2);
    if (!own.second && canRunClinic(state, own.n)) {
      const cx = px(p.x), cz = px(p.z), arm = Math.max(2.5, half * 0.85);
      g.strokeStyle = '#5ef2bf';
      g.lineWidth = Math.max(1.8, size / 130);
      g.beginPath();
      g.moveTo(cx - arm, cz); g.lineTo(cx + arm, cz);
      g.moveTo(cx, cz - arm); g.lineTo(cx, cz + arm);
      g.stroke();
    }
  }
  // Flooded lowlands (Xóm Bến Nước).
  if (isDisasterActive(state, 'flood')) {
    g.fillStyle = 'rgba(42, 130, 195, 0.36)';
    const [left,top,right,bottom]=floodBounds(state);
    g.fillRect(px(left),px(top),(right-left)*unit,(bottom-top)*unit);
  }
  // Resources: filled when something is left, hollow when picked clean; wildfire spots glow orange.
  for (const node of state.nodes) {
    if (node.kind === 'garden') continue;
    const isRiverWater = node.id === 'river_water';
    const r = Math.max(isRiverWater ? 2.6 : 2, unit * (isRiverWater ? 1.55 : 1.3));
    const burning = isWildfireNode(state, node.id);
    const empty = node.kind === 'water' ? isPolluted(state, node.id) : node.amount < 1;
    g.fillStyle = burning ? '#ff5b2e' : (KIND_COLORS[node.kind] || '#fff');
    g.strokeStyle = burning ? '#ff5b2e' : (KIND_COLORS[node.kind] || '#fff');
    g.beginPath(); g.arc(px(node.x), px(node.z), burning ? r * 1.4 : r, 0, Math.PI * 2);
    if (empty && !burning) {
      g.lineWidth = Math.max(1, size / 300); g.stroke();
    } else {
      g.fill();
      if (node.kind === 'water' && !burning) {
        g.strokeStyle = 'rgba(10, 28, 38, 0.85)';
        g.lineWidth = Math.max(1, size / 260);
        g.stroke();
      }
    }
  }
  // Centre market & notice board.
  g.fillStyle = '#ffd36b';
  const market=marketAt(state);
  g.fillRect(px(market.x) - unit, px(market.z) - unit, unit * 2, unit * 2);
  g.fillStyle = '#7be3d4';
  const board=noticeBoardAt(state);
  g.fillRect(px(board.x) - unit * 0.9, px(board.z) - unit * 0.9, unit * 1.8, unit * 1.8);

  // Rockslide: blocked road (red) or the warning before it (dashed orange).
  const rs = rockslideSite(state);
  const warn = state.forecast?.type === 'rockslide' ? state.forecast.site : null;
  for (const [site, color, dashed] of [[rs, '#ff4a35', false], [warn, '#ffa22a', true]]) {
    if (!site) continue;
    g.save();
    g.strokeStyle = color; g.lineWidth = Math.max(1.5, size / 150);
    if (dashed) g.setLineDash([size / 80, size / 120]);
    g.beginPath(); g.arc(px(site.x), px(site.z), site.radius * unit, 0, Math.PI * 2); g.stroke();
    const k = site.radius * unit * 0.6;
    g.beginPath(); g.moveTo(px(site.x) - k, px(site.z) - k); g.lineTo(px(site.x) + k, px(site.z) + k);
    g.moveTo(px(site.x) + k, px(site.z) - k); g.lineTo(px(site.x) - k, px(site.z) + k); g.stroke();
    g.restore();
  }

  // Wolves (only while they are out of their dens).
  for (const w of state.wolves || []) {
    const den = WOLF_DENS[w.den] || WOLF_DENS[0];
    if (w.mode === 'den' && Math.hypot(w.x - den.x, w.z - den.z) <= 1.5) continue;
    const r = Math.max(2.5, unit * 1.5);
    g.fillStyle = w.mode === 'chase' ? '#ff3b2a' : '#d9534a';
    g.beginPath();
    g.moveTo(px(w.x) + Math.cos(w.heading) * r * 1.6, px(w.z) + Math.sin(w.heading) * r * 1.6);
    g.lineTo(px(w.x) + Math.cos(w.heading + 2.4) * r, px(w.z) + Math.sin(w.heading + 2.4) * r);
    g.lineTo(px(w.x) + Math.cos(w.heading - 2.4) * r, px(w.z) + Math.sin(w.heading - 2.4) * r);
    g.closePath(); g.fill();
  }

  // Characters: villagers yellow, players blue, yours green (larger), the one being watched ringed.
  const dots = [...state.npcs].filter(n => !n.dead).sort((a, b) => (a.id === opts.me) - (b.id === opts.me));
  for (const n of dots) {
    const mine = n.id === opts.me;
    const r = Math.max(2.2, unit * (mine ? 1.9 : 1.35));
    g.fillStyle = mine ? '#8ff09c' : n.ownerId != null ? '#7fb6ff' : '#ffe27a';
    g.strokeStyle = 'rgba(10,16,12,0.85)'; g.lineWidth = Math.max(1, size / 260);
    g.beginPath(); g.arc(px(n.x), px(n.z), r, 0, Math.PI * 2); g.fill(); g.stroke();
    if (n.torch > 0) { g.fillStyle = '#ffa53a'; g.beginPath(); g.arc(px(n.x) + r, px(n.z) - r, r * 0.5, 0, Math.PI * 2); g.fill(); }
    if (n.id === opts.watched) {
      g.strokeStyle = '#f4cf8e'; g.lineWidth = Math.max(1.5, size / 180);
      g.beginPath(); g.arc(px(n.x), px(n.z), r + Math.max(2, size / 110), 0, Math.PI * 2); g.stroke();
    }
    if (big && (mine || n.ownerId == null || opts.names)) {
      g.font = `600 ${Math.round(size / 52)}px system-ui, sans-serif`;
      g.fillStyle = '#fff4dc'; g.strokeStyle = 'rgba(10,16,12,0.9)'; g.lineWidth = Math.max(2, size / 220);
      g.textAlign = 'center';
      g.strokeText(n.name, px(n.x), px(n.z) - r - 4); g.fillText(n.name, px(n.x), px(n.z) - r - 4);
    }
  }

  // Where the camera is looking: a small wedge in the view direction.
  if (opts.view) {
    const cx = px(opts.view.x), cz = px(opts.view.z);
    const ahead = Math.atan2(-Math.cos(opts.view.yaw), -Math.sin(opts.view.yaw)); // camera looks along -(sin yaw, cos yaw)
    const len = Math.max(10, size / 9);
    g.save();
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = Math.max(1, size / 260);
    g.beginPath(); g.moveTo(cx, cz);
    g.arc(cx, cz, len, ahead - 0.5, ahead + 0.5); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }

  if (big) {
    g.font = `700 ${Math.round(size / 40)}px Cambria, 'Times New Roman', serif`;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,240,205,0.92)'; g.strokeStyle = 'rgba(10,16,12,0.85)'; g.lineWidth = Math.max(2, size / 200);
    if (state.mapId === 'valley' && VALLEY_TUNING.biomes) {
      for (const b of VALLEY_BIOMES) {
        const labelZ = b.z > 60 ? b.z - b.radius - 3 : b.z + (b.z < 0 ? -b.radius - 2 : b.radius + 5);
        const y = px(Math.max(VALLEY_BOUNDS.minZ + 7, Math.min(VALLEY_BOUNDS.maxZ - 5, labelZ)));
        g.strokeText(b.shortName, px(b.x), y); g.fillText(b.shortName, px(b.x), y);
      }
      g.strokeText('Thung Lũng', px(-3), px(-22)); g.fillText('Thung Lũng', px(-3), px(-22));
      const rw = state.nodes.find(n => n.id === 'river_water');
      if (rw) {
        g.font = `600 ${Math.round(size / 54)}px system-ui, sans-serif`;
        g.fillStyle = '#c8f6ff';
        g.strokeText('💧 Bến suối', px(rw.x), px(rw.z) - Math.max(6, unit * 2.4));
        g.fillText('💧 Bến suối', px(rw.x), px(rw.z) - Math.max(6, unit * 2.4));
      }
      g.font = `600 ${Math.round(size / 54)}px system-ui, sans-serif`;
      g.fillStyle = '#ffd27a';
      for (const hf of VALLEY_HAMLET_FIRES) {
        const label = `🔥 ${hf.name}`;
        const ly = px(hf.z) - Math.max(6, unit * 2.4);
        g.strokeText(label, px(hf.x), ly);
        g.fillText(label, px(hf.x), ly);
      }
    } else {
      for (const b of BIOMES) {
        const y = b.id === 'lake_camp' ? px(b.z - 22) : px(b.z + (b.z < 0 ? -b.radius + 4 : b.radius - 2));
        g.strokeText(b.shortName, px(b.x), y); g.fillText(b.shortName, px(b.x), y);
      }
    }
  }
}

/** Canvas pixel (client coordinates) -> world x / z. */
export function mapToWorld(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: toWorld(((clientX - rect.left) / rect.width) * 1000, 1000),
    z: toWorld(((clientY - rect.top) / rect.height) * 1000, 1000),
  };
}

export const MAP_LEGEND = [
  ['#8ff09c', 'Nhân vật của bạn'], ['#7fb6ff', 'Người chơi khác'], ['#ffe27a', 'Dân làng'], ['#d9534a', 'Sói hoang'],
  ['#ffb347', 'Lửa trạm'], ['#ffd36b', 'Chợ trung tâm'], ['#7be3d4', 'Bảng ủy thác'], ['rgba(214,92,52,0.8)', 'Vùng nguy hiểm'], ['#ff4a35', 'Đá lở (cam: sắp lở)'],
  ['rgba(130,220,140,0.85)', 'Đất của bạn'], ['rgba(232,168,90,0.85)', 'Nhà người khác'],
  ['#8fe0ef', 'Nước'], ['#f0a166', 'Thức ăn'], ['#e8c77e', 'Gỗ'], ['#aab4c2', 'Than'], ['#a6e0a0', 'Lau'], ['#ee8f76', 'Thảo dược'], ['#f7d76e', 'Cổ vật'],
];
