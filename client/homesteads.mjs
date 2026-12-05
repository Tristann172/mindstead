// Things in the world that change with the game state and are not part of the baked 3D model:
// building plots and the houses on them (by level), the seats at the centre fire,
// the extra fruit bushes / wood piles (they shrink as they are picked) and polluted lakes.
import * as T from 'ben-three';
import { HOUSE_PLOTS, PLOT_SIZE, NODES, CENTER_SEATS, OUTPOST_FIRES, MARKET, isPolluted, houseLevel, house2Level, plotPrice, centerOpen, lakeAt } from '../shared/sim.mjs';

const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.92, ...extra });
const M = {
  wood: mat(0x8a5a35), darkWood: mat(0x5e3d24), thatch: mat(0xc9a45a), wall: mat(0xb8875a),
  stone: mat(0x8f8a80), blanket: mat(0xb5463a), leaf: mat(0x5f8a3a), soil: mat(0x6b4a2e),
  crop: mat(0x7fb24a), berry: mat(0xc0392b), log: mat(0x7a5232), cut: mat(0xd9b27c),
  fire: new T.MeshBasicMaterial({ color: 0xffa040 }), glow: new T.MeshBasicMaterial({ color: 0xffd27a }),
};
const BOX = new T.BoxGeometry(1, 1, 1);
const CYL = new T.CylinderGeometry(1, 1, 1, 10);
const BALL = new T.IcosahedronGeometry(1, 1);

function part(geo, material, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
  return m;
}

/** A house in 4 steps; level n shows the parts of levels 1..n. Door faces +z (towards the centre). */
function makeHouse() {
  const levels = [new T.Group(), new T.Group(), new T.Group(), new T.Group()];
  const [l1, l2, l3, l4] = levels;
  // 1 · Mái che: floor, 4 posts, a thatched A-roof.
  l1.add(part(BOX, M.darkWood, 0, 0.08, 0, 3.4, 0.16, 2.8));
  for (const [x, z] of [[-1.5, -1.2], [1.5, -1.2], [-1.5, 1.2], [1.5, 1.2]]) l1.add(part(CYL, M.wood, x, 1.15, z, 0.09, 2.2, 0.09));
  l1.add(part(BOX, M.thatch, 0, 2.55, -0.72, 3.9, 0.12, 1.75, 0, 0.62));
  l1.add(part(BOX, M.thatch, 0, 2.55, 0.72, 3.9, 0.12, 1.75, 0, -0.62));
  // 2 · Giường & bếp phụ: back and side walls, a bed, a small clay stove.
  l2.add(part(BOX, M.wall, 0, 0.95, -1.25, 3.1, 1.7, 0.12));
  l2.add(part(BOX, M.wall, -1.52, 0.95, 0, 0.12, 1.7, 2.4));
  l2.add(part(BOX, M.wall, 1.52, 0.95, 0, 0.12, 1.7, 2.4));
  l2.add(part(BOX, M.wood, -0.75, 0.32, -0.6, 1.2, 0.25, 0.95));
  l2.add(part(BOX, M.blanket, -0.75, 0.47, -0.5, 1.15, 0.08, 0.75));
  l2.add(part(CYL, M.stone, 0.95, 0.35, -0.7, 0.32, 0.55, 0.32));
  l2.add(part(BALL, M.fire, 0.95, 0.68, -0.7, 0.14, 0.12, 0.14));
  // 3 · Bàn chế tạo & kho: a workbench and crates outside.
  l3.add(part(BOX, M.wood, 2.35, 0.55, 0.3, 0.75, 0.08, 1.4));
  for (const [x, z] of [[2.05, -0.3], [2.65, -0.3], [2.05, 0.9], [2.65, 0.9]]) l3.add(part(BOX, M.darkWood, x, 0.27, z, 0.08, 0.54, 0.08));
  l3.add(part(BOX, M.darkWood, -2.3, 0.3, 0.6, 0.6, 0.6, 0.6, 0.3));
  l3.add(part(BOX, M.wood, -2.3, 0.3, -0.2, 0.55, 0.55, 0.55, -0.2));
  l3.add(part(BOX, M.wood, -2.25, 0.85, 0.25, 0.5, 0.5, 0.5, 0.5));
  // 4 · Nhà hoàn chỉnh: front wall with a door, chimney, lit window.
  l4.add(part(BOX, M.wall, -1.0, 0.95, 1.25, 1.05, 1.7, 0.12));
  l4.add(part(BOX, M.wall, 1.0, 0.95, 1.25, 1.05, 1.7, 0.12));
  l4.add(part(BOX, M.wall, 0, 1.65, 1.25, 1.0, 0.3, 0.12));
  l4.add(part(BOX, M.glow, -1.0, 1.15, 1.32, 0.45, 0.35, 0.03));
  l4.add(part(BOX, M.stone, 1.05, 2.8, -0.55, 0.42, 1.4, 0.42));
  const g = new T.Group();
  g.add(...levels);
  return { group: g, levels };
}

function makeHearth() {
  const g = new T.Group();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add(part(BALL, M.stone, Math.cos(a) * 0.5, 0.1, Math.sin(a) * 0.5, 0.17, 0.13, 0.17)); }
  g.add(part(BALL, M.fire, 0, 0.22, 0, 0.22, 0.3, 0.22));
  return g;
}

function makeGarden() {
  const g = new T.Group();
  g.add(part(BOX, M.soil, 0, 0.05, 0, 1.6, 0.1, 1.9));
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) g.add(part(BALL, M.crop, -0.5 + r * 0.5, 0.18, -0.7 + c * 0.47, 0.15, 0.13, 0.15));
  return g;
}

/** A square outline on the ground (PLOT_SIZE wide). */
function plotOutline() {
  const h = PLOT_SIZE / 2, w = 0.14;
  const shape = new T.Shape([new T.Vector2(-h, -h), new T.Vector2(h, -h), new T.Vector2(h, h), new T.Vector2(-h, h)]);
  shape.holes.push(new T.Path([new T.Vector2(-h + w, -h + w), new T.Vector2(-h + w, h - w), new T.Vector2(h - w, h - w), new T.Vector2(h - w, -h + w)]));
  const geo = new T.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export function createHomesteads(scene, makeLabel) {
  const root = new T.Group();
  root.name = 'homesteads';
  scene.add(root);

  // ---- plots & houses ----
  const outlineGeo = plotOutline();
  const fillGeo = new T.PlaneGeometry(PLOT_SIZE, PLOT_SIZE);
  fillGeo.rotateX(-Math.PI / 2);
  const freeLine = new T.MeshBasicMaterial({ color: 0xf3e2b0, transparent: true, opacity: 0.55, depthWrite: false });
  const takenLine = new T.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9, depthWrite: false });
  const fillMat = new T.MeshBasicMaterial({ color: 0x8a6a42, transparent: true, opacity: 0.22, depthWrite: false });
  const plots = HOUSE_PLOTS.map(p => {
    const g = new T.Group();
    g.position.set(p.x, 0, p.z);
    // The door faces the centre of the world.
    g.rotation.y = Math.atan2(-p.x, -p.z);
    const line = new T.Mesh(outlineGeo, freeLine);
    line.position.y = 0.1;
    const fill = new T.Mesh(fillGeo, fillMat);
    fill.position.y = 0.08;
    // Everything stays inside the square: a slightly smaller house at the back, garden and hearth in front.
    const house = makeHouse();
    house.group.scale.setScalar(0.8);
    house.group.position.z = -0.55;
    const hearth = makeHearth(); hearth.position.set(1.25, 0, 1.6);
    const garden = makeGarden(); garden.position.set(-1.25, 0, 1.5); garden.scale.set(0.95, 1, 0.6);
    g.add(line, fill, house.group, hearth, garden);
    root.add(g);
    return { p, g, line, house, hearth, garden, tag: null, tagText: '' };
  });

  // ---- the market stall: goods sold for coins pile up here (the centre store) ----
  const stall = new T.Group();
  stall.position.set(MARKET.x, 0, MARKET.z);
  stall.rotation.y = Math.atan2(-MARKET.x, -MARKET.z) + Math.PI;
  stall.add(part(BOX, M.darkWood, 0, 0.55, 0, 2.2, 1.1, 0.8));
  stall.add(part(BOX, M.wood, 0, 1.12, 0, 2.4, 0.08, 1.0));
  for (const x of [-1.1, 1.1]) stall.add(part(CYL, M.wood, x, 1.2, -0.45, 0.07, 2.4, 0.07));
  stall.add(part(BOX, mat(0xc0563a), 0, 2.45, -0.15, 2.6, 0.08, 1.3, 0, -0.35));
  const pileMats = [M.berry, M.log, M.stone, M.crop];
  const piles = pileMats.map((m, i) => { const b = part(BALL, m, -0.8 + i * 0.53, 1.25, 0.05, 0.2, 0.14, 0.2); stall.add(b); return b; });
  root.add(stall);
  const marketTag = makeLabel('🪙 Chợ trung tâm', '#f0cf6a');
  marketTag.position.set(MARKET.x, 4.4, MARKET.z);
  marketTag.scale.set(6.2, 1.2, 1);
  root.add(marketTag);

  // ---- the seats at the centre fire ----
  const centre = OUTPOST_FIRES.find(f => f.id === 'camp_hearth');
  const seatFree = mat(0x8a6a48), seatUsed = mat(0xe0a24a, { emissive: 0x5a3000 });
  const seats = CENTER_SEATS.map(s => { const m = part(CYL, seatFree, s.x, 0.22, s.z, 0.38, 0.44, 0.38); root.add(m); return m; });
  const centreTag = makeLabel(`🔥 Trung tâm · ${CENTER_SEATS.length} chỗ`, '#ffb347');
  centreTag.position.set(centre.x, 5.6, centre.z);
  centreTag.scale.set(7, 1.3, 1);
  root.add(centreTag);
  let centreText = '';

  // ---- fruit bushes & wood piles that were not in the baked model ----
  const baked = new Set(['camp_water', 'camp_food', 'camp_wood', 'deep_wood', 'camp_garden', 'forest_herbs', 'gorge_coal', 'marsh_catch', 'ruins_relics', 'marsh_water']);
  const spots = NODES.filter(n => !baked.has(n.id) && (n.kind === 'food' || n.kind === 'wood')).map(n => {
    const g = new T.Group();
    g.position.set(n.x, 0, n.z);
    const items = [];
    if (n.kind === 'food') {
      for (let i = 0; i < 4; i++) { const a = i * 1.7; g.add(part(BALL, M.leaf, Math.cos(a) * 0.9, 0.55, Math.sin(a) * 0.9, 0.85, 0.65, 0.85, a)); }
      for (let i = 0; i < n.maximum; i++) {
        const a = i * 2.39996, r = 0.6 + (i % 3) * 0.35;
        const b = part(BALL, M.berry, Math.cos(a) * r, 0.75 + (i % 2) * 0.35, Math.sin(a) * r, 0.16, 0.16, 0.16);
        g.add(b); items.push(b);
      }
    } else {
      g.add(part(CYL, M.cut, 1.4, 0.3, -0.9, 0.45, 0.6, 0.45)); // a chopping stump
      for (let i = 0; i < n.maximum; i++) {
        const row = Math.floor(i / 4), k = i % 4;
        const log = part(CYL, M.log, -0.75 + k * 0.5 + (row % 2) * 0.25, 0.22 + row * 0.38, 0, 0.21, 1.9, 0.21, 0, 0, Math.PI / 2);
        g.add(log); items.push(log);
      }
    }
    root.add(g);
    return { n, items };
  });

  // ---- polluted lakes: a murky layer over the lake's whole surface (shape taken from the simulation) ----
  const LAKE_AREAS = {
    camp_water: { x0: 7, x1: 33, z0: -21, z1: 20, y: 0.2, tagX: 20, tagZ: 0 },
    marsh_water: { x0: -7, x1: 23, z0: 50, z1: 76, y: 0.18, tagX: 12, tagZ: 63 },
  };
  function scumTexture(id, a) {
    const W = 192, H = Math.round(W * (a.z1 - a.z0) / (a.x1 - a.x0));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const x = a.x0 + ((i + 0.5) / W) * (a.x1 - a.x0), z = a.z0 + ((j + 0.5) / H) * (a.z1 - a.z0);
        if (lakeAt(x, z) !== id) continue;
        const n = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) + 0.35 * Math.sin(x * 3.7 + z * 2.9);
        const k = (j * W + i) * 4;
        img.data[k] = 92 + 30 * n; img.data[k + 1] = 96 + 22 * n; img.data[k + 2] = 34 + 8 * n;
        img.data[k + 3] = n > 0.95 ? 245 : 205;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  const dirty = NODES.filter(n => n.kind === 'water' && LAKE_AREAS[n.id]).map(n => {
    const a = LAKE_AREAS[n.id];
    const g = new T.Group();
    const disc = new T.Mesh(new T.PlaneGeometry(a.x1 - a.x0, a.z1 - a.z0), new T.MeshBasicMaterial({ map: scumTexture(n.id, a), transparent: true, opacity: 0.85, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set((a.x0 + a.x1) / 2, a.y, (a.z0 + a.z1) / 2);
    const tag = makeLabel(`☣ ${n.name} bị ô nhiễm`, '#c6d23a');
    tag.position.set(a.tagX, 6.5, a.tagZ);
    tag.scale.set(13, 2.4, 1);
    // A warning post at the drawing spot, where characters come for water.
    const post = makeLabel('☣ Nước bẩn · không lấy được', '#c6d23a');
    post.position.set(n.x, 3.2, n.z);
    post.scale.set(7, 1.3, 1);
    g.add(disc, tag, post);
    g.visible = false;
    root.add(g);
    return { n, g, disc };
  });

  function update(state, elapsed = 0) {
    const st = state.market?.stock || {};
    const kinds = [st.food || 0, st.wood || 0, (st.coal || 0) + (st.relics || 0), (st.herbs || 0) + (st.reeds || 0)];
    piles.forEach((b, i) => { const k = Math.min(1, kinds[i] / 30); b.visible = kinds[i] > 0; b.scale.set(0.12 + 0.2 * k, 0.08 + 0.22 * k, 0.12 + 0.2 * k); });
    // Main houses (any level) and second houses (level 1-3, no hearth / garden).
    const owners = new Map();
    for (const npc of state.npcs) {
      if (npc.dead) continue;
      if (npc.plotId != null) owners.set(npc.plotId, { npc, second: false });
      if (npc.plot2Id != null) owners.set(npc.plot2Id, { npc, second: true });
    }
    for (const pl of plots) {
      const own = owners.get(pl.p.id);
      const owner = own?.npc;
      const level = owner ? (own.second ? house2Level(owner) : houseLevel(owner)) : 0;
      pl.line.material = owner ? takenLine : freeLine;
      pl.house.levels.forEach((g, i) => { g.visible = level > i; });
      pl.hearth.visible = Boolean(owner?.hasHearth) && !own.second && level >= 1;
      pl.garden.visible = Boolean(owner?.hasGarden) && !own.second && level >= 1;
      // Owned: owner and level; free: its price (better routes cost more).
      const text = owner ? (own.second ? `${owner.name} · nhà phụ cấp ${level}` : level ? `${owner.name} · nhà cấp ${level}` : `${owner.name} · đất đã mua`)
        : `Ô ${pl.p.id + 1} · 🪙 ${plotPrice(pl.p.id)}`;
      if (text !== pl.tagText) {
        if (pl.tag) { pl.g.remove(pl.tag); pl.tag.material.map.dispose(); pl.tag.material.dispose(); pl.tag = null; }
        if (text) {
          pl.tag = makeLabel(text, owner ? '#ffb347' : '#cfd8c4');
          pl.tag.position.y = owner ? 4.4 : 1.6;
          pl.tag.scale.set(owner ? 6.4 : 4.2, owner ? 1.2 : 0.8, 1);
          pl.g.add(pl.tag);
        }
        pl.tagText = text;
      }
    }
    let used = 0;
    seats.forEach((m, i) => {
      const taken = state.npcs.some(n => !n.dead && n.seat === i);
      if (taken) used++;
      m.material = taken ? seatUsed : seatFree;
    });
    const text = centerOpen(state) ? `🔥 Trung tâm · ${used}/${CENTER_SEATS.length} chỗ` : `🔒 Trung tâm đóng cửa · mở lại ngày ${state.day + 1}`;
    if (text !== centreText) {
      const fresh = makeLabel(text, !centerOpen(state) || used >= CENTER_SEATS.length ? '#ff6a4a' : '#ffb347');
      centreTag.material.map.dispose();
      centreTag.material.map = fresh.material.map;
      centreTag.material.needsUpdate = true;
      centreText = text;
    }
    for (const s of spots) {
      const live = state.nodes.find(n => n.id === s.n.id);
      const left = Math.floor(live?.amount ?? 0);
      s.items.forEach((m, i) => { m.visible = i < left; });
    }
    for (const d of dirty) {
      d.g.visible = isPolluted(state, d.n.id);
      if (d.g.visible) d.disc.material.opacity = 0.75 + 0.12 * Math.sin(elapsed * 1.6);
    }
  }

  return { update };
}
