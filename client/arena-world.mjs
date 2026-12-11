// Cảnh 3D cho Đấu Trường Cổ Vật (Sân Đình & Lôi Đài Gió) — hệ chiến đấu võ hiệp 2 binh khí.
// Chỉ đọc state từ máy chủ để dựng sân, 7 cổ vật, 2 đấu sĩ với binh khí cầm tay + đeo lưng, đòn sáng đỏ/vàng, võ học, khí công và kết liễu.
import * as T from 'ben-three';
import { ease, easeAngle } from './motion.mjs';
import { STYLES, WEAPONS, ART } from '../shared/arena.mjs';

const WEAPON_ICONS = {
  boxer: '🥊', wrestler: '🤼', sword: '🗡️', archer: '🏹', dao: '⚔️', spear: '🔱',
  con: '🥢', quat: '🪭', tieu: '🎯', roi: '➰', chuy: '🔨', trao: '🦅',
};
const STYLE_ICONS = WEAPON_ICONS;
const ME_HEX = 0x2ec4a6;
const FOE_HEX = 0xe85d3c;
const ME_CSS = '#4ef2cc';
const FOE_CSS = '#ff7b59';

// ---------- Procedural Textures ----------

function makeSanDinhFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  const cx = 512, cy = 512;

  // Base warm stone radial gradient
  const grad = g.createRadialGradient(cx, cy, 40, cx, cy, 512);
  grad.addColorStop(0, '#c8b896');
  grad.addColorStop(0.32, '#b4a585');
  grad.addColorStop(0.75, '#9b9178');
  grad.addColorStop(1, '#7c7662');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 1024);

  // Subtle weathered speckles & moss near edges
  for (let i = 0; i < 4200; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const rr = Math.sqrt((i % 1000) / 1000) * 505;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    const nearEdge = rr > 410;
    g.fillStyle = nearEdge && i % 4 === 0
      ? 'rgba(72, 102, 66, 0.14)'
      : i % 3 === 0 ? 'rgba(255, 245, 220, 0.08)' : 'rgba(42, 36, 28, 0.08)';
    g.fillRect(x, y, 4 + (i % 5), 4 + (i % 4));
  }

  // Concentric courtyard stone rings
  g.strokeStyle = 'rgba(62, 54, 42, 0.42)';
  g.lineWidth = 4;
  for (const r of [96, 178, 260, 345, 430, 488]) {
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }

  // Radial paving seams
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r0 = i % 2 === 0 ? 96 : 178;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    g.lineTo(cx + Math.cos(a) * 488, cy + Math.sin(a) * 488);
    g.stroke();
  }

  // Center golden-terracotta lotus medallion
  g.fillStyle = 'rgba(182, 134, 68, 0.34)';
  g.beginPath();
  g.arc(cx, cy, 94, 0, Math.PI * 2);
  g.fill();

  g.strokeStyle = 'rgba(244, 206, 118, 0.65)';
  g.lineWidth = 5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.ellipse(cx + Math.cos(a) * 48, cy + Math.sin(a) * 48, 30, 13, a, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.arc(cx, cy, 22, 0, Math.PI * 2);
  g.fillStyle = 'rgba(244, 206, 118, 0.5)';
  g.fill();

  // Outer carved terracotta border band
  g.strokeStyle = 'rgba(164, 88, 52, 0.45)';
  g.lineWidth = 18;
  g.beginPath();
  g.arc(cx, cy, 466, 0, Math.PI * 2);
  g.stroke();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeLoiDaiGioFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  const cx = 512, cy = 512;

  const grad = g.createRadialGradient(cx, cy, 30, cx, cy, 512);
  grad.addColorStop(0, '#789894');
  grad.addColorStop(0.45, '#597474');
  grad.addColorStop(0.85, '#42585b');
  grad.addColorStop(1, '#2f4246');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 1024);

  // Crisp slate stone grain
  for (let i = 0; i < 3200; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const rr = Math.sqrt((i % 1000) / 1000) * 500;
    g.fillStyle = i % 2 === 0 ? 'rgba(215, 255, 246, 0.05)' : 'rgba(14, 24, 28, 0.09)';
    g.fillRect(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 5, 3);
  }

  // Wind-spiral carved runes
  g.strokeStyle = 'rgba(126, 246, 222, 0.28)';
  g.lineWidth = 6;
  for (let s = 0; s < 4; s++) {
    const baseA = (s / 4) * Math.PI * 2;
    g.beginPath();
    for (let k = 0; k <= 48; k++) {
      const t = k / 48;
      const a = baseA + t * Math.PI * 1.45;
      const r = 46 + t * 390;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }

  // Concentric jade-gold rings
  g.strokeStyle = 'rgba(255, 224, 134, 0.42)';
  g.lineWidth = 5;
  for (const r of [110, 295, 468]) {
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }

  // Center compass emblem
  g.fillStyle = 'rgba(116, 244, 218, 0.2)';
  g.beginPath();
  g.arc(cx, cy, 74, 0, Math.PI * 2);
  g.fill();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeFighterLabelSprite(name, style, borderColor, aiText = '') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 148;
  const g = c.getContext('2d');

  // Optional AI action pill on top
  if (aiText) {
    g.fillStyle = 'rgba(14, 46, 40, 0.9)';
    g.beginPath();
    g.roundRect(108, 4, 296, 46, 16);
    g.fill();
    g.strokeStyle = '#62f2d2';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#d6fff5';
    g.font = '800 25px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`🤖 ${aiText}`, 256, 28);
  }

  // Main name badge
  g.fillStyle = 'rgba(11, 18, 15, 0.84)';
  g.beginPath();
  g.roundRect(42, 60, 428, 76, 22);
  g.fill();
  g.strokeStyle = borderColor;
  g.lineWidth = 5;
  g.stroke();

  const text = `${STYLE_ICONS[style] || '🥊'} ${name}`;
  g.fillStyle = '#fff6df';
  g.font = '800 34px "Segoe UI", system-ui, sans-serif';
  const w = g.measureText(text).width;
  if (w > 392) g.font = `800 ${Math.max(20, Math.floor((34 * 392) / w))}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 99);

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  const sprite = new T.Sprite(mat);
  sprite.scale.set(2.9, 2.9 * (148 / 512), 1);
  sprite.userData._key = `${name}|${style}|${borderColor}|${aiText}`;
  return sprite;
}

function updateFighterLabel(sprite, name, style, borderColor, aiText = '') {
  const key = `${name}|${style}|${borderColor}|${aiText}`;
  if (sprite.userData._key === key) return;
  const fresh = makeFighterLabelSprite(name, style, borderColor, aiText);
  sprite.material.map?.dispose();
  sprite.material.map = fresh.material.map;
  sprite.material.needsUpdate = true;
  fresh.material.dispose();
  sprite.userData._key = key;
}

function makeHoldRingTexture(progress, isMe) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const cx = 128, cy = 128;
  g.strokeStyle = 'rgba(255, 240, 190, 0.22)';
  g.lineWidth = 18;
  g.beginPath();
  g.arc(cx, cy, 102, 0, Math.PI * 2);
  g.stroke();

  const clamped = Math.max(0.01, Math.min(1, progress));
  g.strokeStyle = isMe ? '#ffe478' : '#ff6a4d';
  g.lineWidth = 22;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(cx, cy, 102, -Math.PI / 2, -Math.PI / 2 + clamped * Math.PI * 2);
  g.stroke();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeTaijiSigilTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const cx = 128, cy = 128, r = 98;

  // Outer crimson warning ring
  g.strokeStyle = 'rgba(255, 68, 42, 0.95)';
  g.lineWidth = 12;
  g.beginPath();
  g.arc(cx, cy, r + 14, 0, Math.PI * 2);
  g.stroke();

  // Inner golden rim
  g.strokeStyle = 'rgba(255, 224, 132, 0.9)';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.stroke();

  // Yin (ink black) & Yang (bright ivory) halves
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = 'rgba(18, 22, 26, 0.88)';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(255, 248, 224, 0.92)';
  g.beginPath();
  g.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2);
  g.arc(cx, cy + r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true);
  g.arc(cx, cy - r / 2, r / 2, Math.PI / 2, -Math.PI / 2, false);
  g.closePath();
  g.fill();

  // Two inner eyes
  g.fillStyle = 'rgba(18, 22, 26, 0.92)';
  g.beginPath();
  g.arc(cx, cy - r / 2, r * 0.16, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255, 248, 224, 0.95)';
  g.beginPath();
  g.arc(cx, cy + r / 2, r * 0.16, 0, Math.PI * 2);
  g.fill();
  g.restore();

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// ---------- Main World Factory ----------

export function createArenaWorld(canvas, { fxLayer = null } = {}) {
  const scene = new T.Scene();
  scene.background = new T.Color(0xb6ccd4);
  scene.fog = new T.Fog(0xb6ccd4, 34, 96);

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const camera = new T.PerspectiveCamera(44, 1, 0.2, 220);
  scene.add(camera);

  // Lights
  const hemiLight = new T.HemisphereLight(0xfdf5e2, 0x45584b, 1.05);
  const sunLight = new T.DirectionalLight(0xffe6bd, 2.55);
  sunLight.position.set(18, 34, 16);
  sunLight.castShadow = true;
  Object.assign(sunLight.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 4, far: 95 });
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.normalBias = 0.04;
  sunLight.shadow.bias = -0.0004;
  const rimLight = new T.DirectionalLight(0x74d4ff, 0.65);
  rimLight.position.set(-20, 14, -18);
  scene.add(hemiLight, sunLight, sunLight.target, rimLight);

  // Containers
  const envGroup = new T.Group();
  const actorsGroup = new T.Group();
  const relicsGroup = new T.Group();
  const projGroup = new T.Group();
  const vfxGroup = new T.Group();
  scene.add(envGroup, actorsGroup, relicsGroup, projGroup, vfxGroup);

  // Cached procedural floor & sigil textures
  const sanDinhTex = makeSanDinhFloorTexture();
  const loiDaiTex = makeLoiDaiGioFloorTexture();
  const taijiSigilTex = makeTaijiSigilTexture();

  // Shared materials & geos
  const skinMat = new T.MeshStandardMaterial({ color: 0xf0c7a0, roughness: 0.78, flatShading: true });
  const darkClothMat = new T.MeshStandardMaterial({ color: 0x262e32, roughness: 0.88, flatShading: true });
  const goldMat = new T.MeshStandardMaterial({ color: 0xf7c948, emissive: 0x704c08, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.55 });
  const steelMat = new T.MeshStandardMaterial({ color: 0xdbe6ee, emissive: 0x2a3b48, emissiveIntensity: 0.22, roughness: 0.22, metalness: 0.8 });
  const woodMat = new T.MeshStandardMaterial({ color: 0x7d502d, roughness: 0.88, flatShading: true });
  const eyeMat = new T.MeshBasicMaterial({ color: 0x161c1a });

  const relicGeo = new T.OctahedronGeometry(0.42, 0);
  const relicRingGeo = new T.TorusGeometry(0.58, 0.045, 6, 18);
  const sparkGeo = new T.OctahedronGeometry(0.12, 0);
  const shardGeo = new T.OctahedronGeometry(0.16, 0);
  shardGeo.scale(1.3, 0.35, 0.85);
  const ringGeoUnit = new T.RingGeometry(0.72, 1.0, 28);
  ringGeoUnit.rotateX(-Math.PI / 2);
  const vertRingGeoUnit = new T.RingGeometry(0.74, 1.0, 24);
  const flareDiamondGeo = new T.PlaneGeometry(1, 0.24);
  const sphereUnitGeo = new T.SphereGeometry(0.5, 10, 8);
  const pillarUnitGeo = new T.CylinderGeometry(0.35, 0.72, 1, 12, 1, true);
  const streakUnitGeo = new T.BoxGeometry(0.08, 0.08, 1);
  const coneFwdUnitGeo = new T.ConeGeometry(0.5, 1, 10, 1, true);
  coneFwdUnitGeo.rotateX(Math.PI / 2);

  const sharedGeos = new Set([
    relicGeo, relicRingGeo, sparkGeo, shardGeo, ringGeoUnit,
    vertRingGeoUnit, flareDiamondGeo, sphereUnitGeo, pillarUnitGeo,
    streakUnitGeo, coneFwdUnitGeo,
  ]);
  const sharedMats = new Set([skinMat, darkClothMat, goldMat, steelMat, woodMat, eyeMat]);

  function disposeFxObject(obj) {
    vfxGroup.remove(obj);
    obj.traverse(ch => {
      if (ch.geometry && !sharedGeos.has(ch.geometry)) ch.geometry.dispose();
      if (ch.material) {
        const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
        for (const m of mats) {
          if (m && !sharedMats.has(m)) m.dispose();
        }
      }
    });
  }

  // VFX pools
  const particles = []; // { mesh, vx, vy, vz, life, maxLife, gravity, baseScale }
  const rings = []; // { mesh, life, maxLife, startScale, endScale, startOp }
  const activeFx = []; // { obj, life, maxLife, update(u, dt) }
  const stuckArrows = []; // { mesh, life, maxLife }
  const floatPops = []; // { el, x, y, z, vy, life, maxLife }

  // World runtime state
  let currentMapId = null;
  let currentMapDef = null;
  let mySide = 0;
  let previewMode = true;
  let actionLabels = {};
  let elapsed = 0;

  // Dynamic env props animated per frame
  let pillarFlames = [];
  let windBanners = [];
  let windStreakPoints = null;
  let windStreakData = null;

  // Entities
  const fighters = [null, null]; // FighterRig[]
  const relicMeshes = new Map(); // id → { group, crystal, ring, halo, x, z, popT, fromX, fromZ }
  const projMeshes = new Map(); // id → { group, x, z, vx, vz, heavy, trailTimer }

  // Camera
  let camYawOffset = 0;
  let camDistOffset = 0;
  let camLookX = 0, camLookZ = 0;
  let camPos = new T.Vector3(0, 18, -24);
  let shakeAmp = 0;
  let lastHoldRingBucket = [-1, -1];
  let lastDropOrigin = [null, null]; // { x, z, t } for relic drop arc

  // First-person camera & viewmodel state
  let cameraMode = 'third'; // 'third' | 'first'
  let fpYaw = 0;
  let fpPitch = -0.04;
  let fpFov = 78;
  let fpActiveNow = false;
  let fpLocalSwingT = 0;
  let fpLocalSwingKind = 'light';
  let fpSwapAnimT = 0;
  let fpCurrentWeapon = null;
  let fpRig = null;
  const reducedMotionQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  const prefersReducedMotion = () => Boolean(reducedMotionQuery?.matches);

  // ---------- Environment Builder ----------

  function clearGroup(grp) {
    while (grp.children.length) {
      const ch = grp.children[0];
      grp.remove(ch);
    }
  }

  function buildEnvironment(mapDef) {
    clearGroup(envGroup);
    pillarFlames = [];
    windBanners = [];
    windStreakPoints = null;
    windStreakData = null;

    currentMapDef = mapDef;
    currentMapId = mapDef.id;
    const R = mapDef.radius || 20;
    const isWind = mapDef.id === 'loi-dai-gio';

    // Sky & lighting mood per map
    if (isWind) {
      scene.background.set(0x8ec3da);
      scene.fog.color.set(0x9ecde0);
      scene.fog.near = 26;
      scene.fog.far = 88;
      hemiLight.color.set(0xe9f8ff);
      hemiLight.groundColor.set(0x3a5259);
      hemiLight.intensity = 1.12;
      sunLight.color.set(0xfff4d6);
      sunLight.intensity = 2.65;
      sunLight.position.set(16, 36, 12);
    } else {
      scene.background.set(0xc9d7d4);
      scene.fog.color.set(0xcfd7c8);
      scene.fog.near = 32;
      scene.fog.far = 96;
      hemiLight.color.set(0xfff1d2);
      hemiLight.groundColor.set(0x4e5d48);
      hemiLight.intensity = 1.05;
      sunLight.color.set(0xffdfa8);
      sunLight.intensity = 2.55;
      sunLight.position.set(20, 32, 16);
    }

    // Main circular arena platform
    const floorMat = new T.MeshStandardMaterial({
      map: isWind ? loiDaiTex : sanDinhTex,
      roughness: isWind ? 0.78 : 0.9,
      metalness: isWind ? 0.08 : 0.02,
    });
    const floor = new T.Mesh(new T.CylinderGeometry(R, R + 0.55, 1.4, 64), floorMat);
    floor.position.y = -0.7;
    floor.receiveShadow = true;
    envGroup.add(floor);

    // Subtle glowing inner boundary ring right at R
    const rimRing = new T.Mesh(
      new T.RingGeometry(R - 0.24, R + 0.08, 64),
      new T.MeshBasicMaterial({
        color: isWind ? 0x62f2d2 : 0xffe096,
        transparent: true,
        opacity: isWind ? 0.78 : 0.45,
        side: T.DoubleSide,
        depthWrite: false,
      })
    );
    rimRing.rotation.x = -Math.PI / 2;
    rimRing.position.y = 0.03;
    envGroup.add(rimRing);

    // Outer stone curb
    const curbMat = new T.MeshStandardMaterial({
      color: isWind ? 0x3b5359 : 0x7d7668,
      roughness: 0.9,
      flatShading: true,
    });
    const curb = new T.Mesh(new T.TorusGeometry(R + 0.25, 0.36, 8, 64), curbMat);
    curb.rotation.x = Math.PI / 2;
    curb.position.y = 0.05;
    curb.receiveShadow = true;
    envGroup.add(curb);

    // Spawn markers (subtle medallions at side 0 and side 1)
    if (mapDef.spawns) {
      mapDef.spawns.forEach((sp, idx) => {
        const spRing = new T.Mesh(
          new T.RingGeometry(0.9, 1.25, 24),
          new T.MeshBasicMaterial({
            color: idx === 0 ? 0x4ef2cc : 0xff8b62,
            transparent: true,
            opacity: 0.3,
            side: T.DoubleSide,
            depthWrite: false,
          })
        );
        spRing.rotation.x = -Math.PI / 2;
        spRing.position.set(sp.x, 0.025, sp.z);
        envGroup.add(spRing);
      });
    }

    if (isWind) {
      // LÔI ĐÀI GIÓ: Suspended cloud-peak arena
      const underBase = new T.Mesh(
        new T.ConeGeometry(R + 0.4, 9.5, 16),
        new T.MeshStandardMaterial({ color: 0x34464b, roughness: 0.96, flatShading: true })
      );
      underBase.rotation.x = Math.PI;
      underBase.position.y = -6.1;
      envGroup.add(underBase);

      // Cloud bank below
      const cloudMat = new T.MeshStandardMaterial({ color: 0xeaf6fb, roughness: 1, transparent: true, opacity: 0.85, flatShading: true });
      const cloudGeo = new T.DodecahedronGeometry(1, 0);
      for (let i = 0; i < 38; i++) {
        const a = (i / 38) * Math.PI * 2 + (i % 3) * 0.2;
        const rr = R + 6 + (i % 5) * 6.5;
        const cl = new T.Mesh(cloudGeo, cloudMat);
        cl.position.set(Math.cos(a) * rr, -4.5 - (i % 4) * 1.4, Math.sin(a) * rr);
        cl.scale.set(4.5 + (i % 4) * 2.2, 1.4 + (i % 3) * 0.6, 3.8 + (i % 3) * 1.8);
        envGroup.add(cl);
      }

      // Distant dramatic peaks piercing clouds
      const peakMat = new T.MeshStandardMaterial({ color: 0x4c6874, roughness: 0.96, flatShading: true });
      const peakGeo = new T.ConeGeometry(1, 1, 5);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.15;
        const rr = R + 24 + (i % 3) * 8;
        const h = 16 + ((i * 7) % 16);
        const w = 7 + ((i * 5) % 6);
        const pk = new T.Mesh(peakGeo, peakMat);
        pk.position.set(Math.cos(a) * rr, h * 0.32 - 8, Math.sin(a) * rr);
        pk.scale.set(w, h, w);
        pk.rotation.y = i;
        envGroup.add(pk);
      }

      // 8 outer fluttering wind banners mounted around platform edge
      const poleGeo = new T.CylinderGeometry(0.07, 0.09, 4.2, 6);
      const clothGeo = new T.PlaneGeometry(0.75, 2.2, 1, 5);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const gx = Math.cos(a) * (R + 0.75);
        const gz = Math.sin(a) * (R + 0.75);
        const post = new T.Group();
        post.position.set(gx, 0, gz);
        post.rotation.y = -a;

        const pole = new T.Mesh(poleGeo, woodMat);
        pole.position.y = 2.0;
        pole.rotation.z = -0.14;
        post.add(pole);

        const bannerMat = new T.MeshStandardMaterial({
          color: i % 2 === 0 ? 0x2ec4a6 : 0xe8643c,
          roughness: 0.75,
          side: T.DoubleSide,
        });
        const cloth = new T.Mesh(clothGeo, bannerMat);
        cloth.position.set(0.52, 2.7, 0);
        cloth.rotation.y = Math.PI / 2;
        post.add(cloth);
        envGroup.add(post);
        windBanners.push({ mesh: cloth, phase: i * 0.9 });
      }

      // Swirling wind particles across Lôi Đài Gió
      const WCOUNT = 95;
      const wPos = new Float32Array(WCOUNT * 3);
      const wData = [];
      for (let i = 0; i < WCOUNT; i++) {
        const angle = (i / WCOUNT) * Math.PI * 2;
        const radius = 2 + (i % 13) * 1.15;
        const y = 0.4 + (i % 7) * 0.65;
        wData.push({ angle, radius, y, speed: 1.1 + (i % 5) * 0.38 });
        wPos[i * 3] = Math.cos(angle) * radius;
        wPos[i * 3 + 1] = y;
        wPos[i * 3 + 2] = Math.sin(angle) * radius;
      }
      const wGeo = new T.BufferGeometry();
      wGeo.setAttribute('position', new T.BufferAttribute(wPos, 3));
      const wMat = new T.PointsMaterial({
        color: 0xdffef6,
        size: 0.24,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      windStreakPoints = new T.Points(wGeo, wMat);
      windStreakData = wData;
      envGroup.add(windStreakPoints);
    } else {
      // SÂN ĐÌNH: Courtyard surrounded by temple walls, lanterns, pines & hills
      const outerGround = new T.Mesh(
        new T.RingGeometry(R + 0.3, R + 55, 48),
        new T.MeshStandardMaterial({ color: 0x4b6349, roughness: 0.98, flatShading: true })
      );
      outerGround.rotation.x = -Math.PI / 2;
      outerGround.position.y = -0.35;
      outerGround.receiveShadow = true;
      envGroup.add(outerGround);

      // 12 perimeter courtyard lantern posts
      const stonePostMat = new T.MeshStandardMaterial({ color: 0x8a8475, roughness: 0.92, flatShading: true });
      const lanternGlowMat = new T.MeshBasicMaterial({ color: 0xffd278 });
      const roofTileMat = new T.MeshStandardMaterial({ color: 0x8f432c, roughness: 0.84, flatShading: true });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
        const x = Math.cos(a) * (R + 0.72);
        const z = Math.sin(a) * (R + 0.72);
        const post = new T.Group();
        post.position.set(x, 0, z);
        const col = new T.Mesh(new T.BoxGeometry(0.42, 1.55, 0.42), stonePostMat);
        col.position.y = 0.78;
        col.castShadow = true;
        const box = new T.Mesh(new T.BoxGeometry(0.34, 0.38, 0.34), lanternGlowMat);
        box.position.y = 1.72;
        const cap = new T.Mesh(new T.ConeGeometry(0.48, 0.34, 4), roofTileMat);
        cap.position.y = 2.08;
        cap.rotation.y = Math.PI / 4;
        post.add(col, box, cap);
        envGroup.add(post);
      }

      // Decorative courtyard pavilions & cypress silhouettes around the outer ring
      const pineMat = new T.MeshStandardMaterial({ color: 0x355c3c, roughness: 0.94, flatShading: true });
      const hillMat = new T.MeshStandardMaterial({ color: 0x566b5b, roughness: 0.96, flatShading: true });
      const trunkGeo = new T.CylinderGeometry(0.22, 0.32, 2.2, 6);
      const crownGeo = new T.ConeGeometry(1.5, 4.2, 6);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const rr = R + 5.5 + (i % 3) * 3.2;
        const x = Math.cos(a) * rr;
        const z = Math.sin(a) * rr;
        const s = 0.9 + (i % 4) * 0.2;
        const tr = new T.Mesh(trunkGeo, woodMat);
        tr.position.set(x, 1.0 * s - 0.3, z);
        tr.scale.setScalar(s);
        const cr = new T.Mesh(crownGeo, pineMat);
        cr.position.set(x, 3.6 * s - 0.3, z);
        cr.scale.setScalar(s);
        envGroup.add(tr, cr);
      }
      // 2 Distant pagoda roof gatehouses along +/-X
      for (const sideX of [-1, 1]) {
        const gate = new T.Group();
        gate.position.set(sideX * (R + 6.5), -0.2, 0);
        gate.rotation.y = sideX > 0 ? -Math.PI / 2 : Math.PI / 2;
        const baseWall = new T.Mesh(new T.BoxGeometry(7.2, 3.4, 2.4), stonePostMat);
        baseWall.position.y = 1.7;
        const eave1 = new T.Mesh(new T.ConeGeometry(5.6, 1.9, 4), roofTileMat);
        eave1.position.y = 4.2;
        eave1.rotation.y = Math.PI / 4;
        eave1.scale.set(1.2, 1, 0.65);
        const eave2 = new T.Mesh(new T.ConeGeometry(3.8, 1.5, 4), roofTileMat);
        eave2.position.y = 5.6;
        eave2.rotation.y = Math.PI / 4;
        eave2.scale.set(1.2, 1, 0.65);
        gate.add(baseWall, eave1, eave2);
        envGroup.add(gate);
      }
      // Distant soft hills
      const hillGeo = new T.ConeGeometry(1, 1, 7);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2 + 0.1;
        const rr = R + 24 + (i % 3) * 7;
        const h = 10 + ((i * 7) % 11);
        const w = 10 + ((i * 5) % 8);
        const hl = new T.Mesh(hillGeo, hillMat);
        hl.position.set(Math.cos(a) * rr, h * 0.42 - 1, Math.sin(a) * rr);
        hl.scale.set(w, h, w);
        envGroup.add(hl);
      }
    }

    // Stone Pillars (exact collision radius mapDef.pillarR!)
    if (mapDef.pillars?.length && mapDef.pillarR > 0) {
      const pR = mapDef.pillarR;
      const pStoneMat = new T.MeshStandardMaterial({ color: 0x8f8a7d, roughness: 0.9, flatShading: true });
      const pTrimMat = new T.MeshStandardMaterial({ color: 0x6f6a5e, roughness: 0.94, flatShading: true });
      const flameMat = new T.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.92 });
      const flameCoreMat = new T.MeshBasicMaterial({ color: 0xfff09a });

      for (const p of mapDef.pillars) {
        const g = new T.Group();
        g.position.set(p.x, 0, p.z);

        // Ground collision footprint indicator ring
        const footRing = new T.Mesh(
          new T.RingGeometry(pR - 0.08, pR + 0.06, 28),
          new T.MeshBasicMaterial({ color: 0xffe09a, transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false })
        );
        footRing.rotation.x = -Math.PI / 2;
        footRing.position.y = 0.03;

        // Octagonal plinth base (matches pillarR = 1.3)
        const base = new T.Mesh(new T.CylinderGeometry(pR * 0.96, pR * 1.02, 0.55, 8), pTrimMat);
        base.position.y = 0.275;
        base.castShadow = true;
        base.receiveShadow = true;

        // Fluted stone column
        const shaft = new T.Mesh(new T.CylinderGeometry(pR * 0.78, pR * 0.86, 3.6, 10), pStoneMat);
        shaft.position.y = 2.3;
        shaft.castShadow = true;
        shaft.receiveShadow = true;

        // Ornate capital + bronze brazier
        const cap = new T.Mesh(new T.CylinderGeometry(pR * 0.96, pR * 0.8, 0.45, 8), pTrimMat);
        cap.position.y = 4.25;
        cap.castShadow = true;

        const bowl = new T.Mesh(new T.CylinderGeometry(0.68, 0.42, 0.36, 8), goldMat);
        bowl.position.y = 4.62;

        const flameOut = new T.Mesh(new T.ConeGeometry(0.42, 0.95, 7), flameMat);
        flameOut.position.y = 5.18;
        const flameIn = new T.Mesh(new T.ConeGeometry(0.22, 0.55, 6), flameCoreMat);
        flameIn.position.y = 5.05;
        pillarFlames.push({ out: flameOut, inner: flameIn, seed: p.x * 0.7 + p.z * 1.1 });

        g.add(footRing, base, shaft, cap, bowl, flameOut, flameIn);
        envGroup.add(g);
      }
    }
  }

  // ---------- Fighter Rig Builder (4 Distinct Styles) ----------

  function makeSectorTelegraph(range, arcDeg, { fillColor, rimColor, unblockable = false } = {}) {
    const group = new T.Group();
    group.position.y = 0.085;
    const isFullCircle = arcDeg >= 355;
    const arcRad = isFullCircle ? Math.PI * 2 : (arcDeg * Math.PI) / 180;
    const segs = isFullCircle ? 36 : Math.max(12, Math.round(arcDeg / 5));

    const fillGeo = isFullCircle
      ? new T.CircleGeometry(range, segs)
      : new T.CircleGeometry(range, segs, -arcRad / 2, arcRad);
    fillGeo.rotateX(-Math.PI / 2);
    if (!isFullCircle) fillGeo.rotateY(-Math.PI / 2);
    const fillMat = new T.MeshBasicMaterial({
      color: fillColor,
      transparent: true,
      opacity: unblockable ? 0.34 : 0.24,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const fillMesh = new T.Mesh(fillGeo, fillMat);

    // Expanding inner charge wave that fills 0 -> range over windup!
    const sweepGeo = fillGeo.clone();
    const sweepMat = new T.MeshBasicMaterial({
      color: rimColor,
      transparent: true,
      opacity: unblockable ? 0.52 : 0.4,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const sweepMesh = new T.Mesh(sweepGeo, sweepMat);
    sweepMesh.position.y = 0.01;

    // Crisp outer border arc at exact hit range (NormalBlending so hue never blows out to white on bright stone!)
    const rimGeo = isFullCircle
      ? new T.RingGeometry(Math.max(0.2, range - (unblockable ? 0.24 : 0.18)), range + 0.06, segs)
      : new T.RingGeometry(Math.max(0.2, range - (unblockable ? 0.24 : 0.16)), range + 0.05, segs, 1, -arcRad / 2, arcRad);
    rimGeo.rotateX(-Math.PI / 2);
    if (!isFullCircle) rimGeo.rotateY(-Math.PI / 2);
    const rimMat = new T.MeshBasicMaterial({
      color: rimColor,
      transparent: true,
      opacity: unblockable ? 0.96 : 0.88,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const rimMesh = new T.Mesh(rimGeo, rimMat);
    rimMesh.position.y = 0.018;

    const edgeMat = new T.MeshBasicMaterial({
      color: rimColor,
      transparent: true,
      opacity: unblockable ? 0.9 : 0.72,
      side: T.DoubleSide,
      depthWrite: false,
    });
    group.add(fillMesh, sweepMesh, rimMesh);
    if (!isFullCircle) {
      const edgeGeo = new T.PlaneGeometry(unblockable ? 0.12 : 0.09, range);
      edgeGeo.rotateX(-Math.PI / 2);
      edgeGeo.translate(0, 0.014, range * 0.5);
      const edgeL = new T.Mesh(edgeGeo, edgeMat);
      edgeL.rotation.y = -arcRad / 2;
      const edgeR = new T.Mesh(edgeGeo, edgeMat);
      edgeR.rotation.y = arcRad / 2;
      group.add(edgeL, edgeR);
    }

    group.visible = false;
    return { group, fillMesh, sweepMesh, rimMesh, fillMat, sweepMat, rimMat, edgeMat, unblockable };
  }

  function makeArcherAimRig() {
    const group = new T.Group();
    const beamMat = new T.MeshBasicMaterial({
      color: 0xffd666,
      transparent: true,
      opacity: 0.48,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const coreMat = new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const groundMat = new T.MeshBasicMaterial({
      color: 0xffa838,
      transparent: true,
      opacity: 0.34,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });

    const beamGeo = new T.PlaneGeometry(0.24, 1);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.translate(0, 0, 0.5);
    const airBeam = new T.Mesh(beamGeo, beamMat);
    airBeam.position.set(0, 1.06, 0.75);
    const airCore = new T.Mesh(beamGeo, coreMat);
    airCore.position.set(0, 1.07, 0.75);
    const groundBeam = new T.Mesh(beamGeo, groundMat);
    groundBeam.position.set(0, 0.09, 0.75);

    // Side fan beams for Tam Liên Tiễn (spread ±14°)
    const spreadRad = (14 * Math.PI) / 180;
    const fanBeamL = new T.Mesh(beamGeo, beamMat);
    fanBeamL.position.set(0, 1.06, 0.75);
    fanBeamL.rotation.y = -spreadRad;
    fanBeamL.visible = false;
    const fanBeamR = new T.Mesh(beamGeo, beamMat);
    fanBeamR.position.set(0, 1.06, 0.75);
    fanBeamR.rotation.y = spreadRad;
    fanBeamR.visible = false;

    // Converging charge ring + energy orb right in front of the bow
    const chargeGroup = new T.Group();
    chargeGroup.position.set(0, 1.08, 0.92);
    const chargeRingMat = new T.MeshBasicMaterial({
      color: 0xffc84a,
      transparent: true,
      opacity: 0.85,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const chargeRing = new T.Mesh(vertRingGeoUnit, chargeRingMat);
    const chargeOrbMat = new T.MeshBasicMaterial({
      color: 0xfff4b0,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const chargeOrb = new T.Mesh(sphereUnitGeo, chargeOrbMat);
    chargeOrb.scale.setScalar(0.32);
    chargeGroup.add(chargeRing, chargeOrb);

    group.add(airBeam, airCore, groundBeam, fanBeamL, fanBeamR, chargeGroup);
    group.visible = false;
    return {
      group, airBeam, airCore, groundBeam, fanBeamL, fanBeamR,
      chargeGroup, chargeRing, chargeOrb, beamMat, coreMat, groundMat, chargeRingMat, chargeOrbMat,
    };
  }

  function makeStarGlint(colorHex, size = 0.52) {
    const g = new T.Group();
    const mat = new T.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const p1 = new T.Mesh(flareDiamondGeo, mat);
    p1.scale.set(size, size * 0.95, 1);
    const p2 = new T.Mesh(flareDiamondGeo, mat);
    p2.scale.set(size, size * 0.95, 1);
    p2.rotation.z = Math.PI / 2;
    const p3 = new T.Mesh(flareDiamondGeo, mat);
    p3.scale.set(size * 0.85, size * 0.85, 1);
    p3.rotation.y = Math.PI / 2;
    const core = new T.Mesh(sphereUnitGeo, mat);
    core.scale.setScalar(size * 0.28);
    g.add(p1, p2, p3, core);
    g.visible = false;
    return { group: g, mat };
  }

  function buildFighterRig(f, isMe) {
    const root = new T.Group();
    const bodyGroup = new T.Group();
    root.add(bodyGroup);

    const accentHex = isMe ? ME_HEX : FOE_HEX;
    const accentCss = isMe ? ME_CSS : FOE_CSS;
    const isWrestler = f.style === 'wrestler';
    const isArcher = f.style === 'archer';
    const isSword = f.style === 'sword';
    const isBoxer = f.style === 'boxer';

    const tunicMat = new T.MeshStandardMaterial({ color: accentHex, roughness: 0.72, flatShading: true });
    const trimMat = new T.MeshStandardMaterial({ color: isMe ? 0x176e5d : 0x99321b, roughness: 0.82, flatShading: true });
    const flashMats = [tunicMat, trimMat];

    const bodyScale = isWrestler ? 1.14 : isArcher ? 0.95 : 1.02;
    bodyGroup.scale.set(isWrestler ? 1.2 : bodyScale, bodyScale, isWrestler ? 1.16 : bodyScale);

    // Legs (pivoted at hips for walk & Archer kick!)
    const legGeo = new T.BoxGeometry(0.18, 0.58, 0.18);
    const legLPivot = new T.Group();
    legLPivot.position.set(-0.14, 0.58, 0);
    const legL = new T.Mesh(legGeo, darkClothMat);
    legL.position.y = -0.29;
    legL.castShadow = true;
    legLPivot.add(legL);

    const legRPivot = new T.Group();
    legRPivot.position.set(0.14, 0.58, 0);
    const legR = new T.Mesh(legGeo, darkClothMat);
    legR.position.y = -0.29;
    legR.castShadow = true;
    legRPivot.add(legR);
    bodyGroup.add(legLPivot, legRPivot);

    // Torso
    const torsoW = isWrestler ? 0.58 : isBoxer ? 0.5 : 0.48;
    const torso = new T.Mesh(new T.BoxGeometry(torsoW, 0.66, 0.34), tunicMat);
    torso.position.y = 0.9;
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Belt / Wrestling Championship Sash
    const belt = new T.Mesh(new T.BoxGeometry(torsoW + 0.04, isWrestler ? 0.16 : 0.1, 0.38), isWrestler ? goldMat : darkClothMat);
    belt.position.y = 0.64;
    bodyGroup.add(belt);

    if (isWrestler) {
      // Championship buckle & shoulder straps
      const buckle = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 0.06, 8), goldMat);
      buckle.rotation.x = Math.PI / 2;
      buckle.position.set(0, 0.64, 0.2);
      const apron = new T.Mesh(new T.BoxGeometry(0.32, 0.32, 0.05), trimMat);
      apron.position.set(0, 0.44, 0.19);
      const strapL = new T.Mesh(new T.BoxGeometry(0.12, 0.68, 0.37), trimMat);
      strapL.position.set(-0.18, 0.92, 0);
      const strapR = strapL.clone();
      strapR.position.x = 0.18;
      bodyGroup.add(buckle, apron, strapL, strapR);
    }

    // Arms (pivoted at shoulders)
    const armGeo = new T.BoxGeometry(isWrestler ? 0.18 : 0.14, 0.52, isWrestler ? 0.18 : 0.14);
    const armLPivot = new T.Group();
    armLPivot.position.set(-(torsoW * 0.5 + 0.1), 1.18, 0);
    const armL = new T.Mesh(armGeo, isBoxer || isWrestler ? skinMat : tunicMat);
    armL.position.y = -0.22;
    armL.castShadow = true;
    armLPivot.add(armL);

    const armRPivot = new T.Group();
    armRPivot.position.set(torsoW * 0.5 + 0.1, 1.18, 0);
    const armR = new T.Mesh(armGeo, isBoxer || isWrestler ? skinMat : tunicMat);
    armR.position.y = -0.22;
    armR.castShadow = true;
    armRPivot.add(armR);
    bodyGroup.add(armLPivot, armRPivot);

    // Head & Eyes (facing +Z)
    const head = new T.Mesh(new T.SphereGeometry(0.24, 10, 8), skinMat);
    head.position.y = 1.48;
    head.castShadow = true;
    const eyeGeo = new T.SphereGeometry(0.032, 6, 5);
    const eyeL = new T.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.08, 1.5, 0.21);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.08;
    bodyGroup.add(head, eyeL, eyeR);

    // Style-specific headgear & silhouette (primary identity)
    let scarfPivot = null;
    if (isBoxer) {
      // Headband with fluttering tails
      const band = new T.Mesh(new T.TorusGeometry(0.23, 0.035, 6, 16), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 1.58;
      scarfPivot = new T.Group();
      scarfPivot.position.set(0, 1.56, -0.23);
      const tail1 = new T.Mesh(new T.BoxGeometry(0.07, 0.34, 0.03), trimMat);
      tail1.position.set(-0.05, -0.14, -0.05);
      tail1.rotation.set(0.3, 0, -0.18);
      const tail2 = new T.Mesh(new T.BoxGeometry(0.07, 0.28, 0.03), trimMat);
      tail2.position.set(0.06, -0.11, -0.05);
      tail2.rotation.set(0.25, 0, 0.2);
      scarfPivot.add(tail1, tail2);
      bodyGroup.add(band, scarfPivot);
    } else if (isSword) {
      // Martial scarf & topknot
      scarfPivot = new T.Group();
      scarfPivot.position.set(0, 1.24, -0.18);
      const scarf = new T.Mesh(new T.BoxGeometry(0.36, 0.68, 0.05), trimMat);
      scarf.position.set(0, -0.32, -0.04);
      scarfPivot.add(scarf);
      const topknot = new T.Mesh(new T.SphereGeometry(0.09, 7, 6), darkClothMat);
      topknot.position.set(0, 1.75, -0.04);
      bodyGroup.add(scarfPivot, topknot);
    } else if (isArcher) {
      // Ranger hood/cap
      const hood = new T.Mesh(new T.ConeGeometry(0.29, 0.36, 7), trimMat);
      hood.position.set(0, 1.72, -0.02);
      bodyGroup.add(hood);
    } else if (isWrestler) {
      const band = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 0.09, 9), goldMat);
      band.position.y = 1.62;
      bodyGroup.add(band);
    }

    // ---- Modular 6-Weapon Mounts (Held in Hands + Stowed on Back!) ----
    const weaponIds = Array.isArray(f.weapons) && f.weapons.length ? [...new Set(f.weapons)] : [f.style];
    if (f.weapon && !weaponIds.includes(f.weapon)) weaponIds.push(f.weapon);

    const backHolsterGroup = new T.Group();
    backHolsterGroup.position.set(0, 0.96, -0.22);
    bodyGroup.add(backHolsterGroup);

    const crimsonTasselMat = new T.MeshStandardMaterial({
      color: 0xd92626,
      emissive: 0x4a0808,
      emissiveIntensity: 0.28,
      roughness: 0.65,
      flatShading: true,
    });
    const darkLacquerMat = new T.MeshStandardMaterial({ color: 0x3b1f16, roughness: 0.55, flatShading: true });
    const scabbardMat = new T.MeshStandardMaterial({ color: 0x20272c, roughness: 0.68, metalness: 0.22, flatShading: true });

    const heldWeapons = {};   // weaponId → { parts: Object3D[], ... }
    const stowedWeapons = {}; // weaponId → Group (mounted on backHolsterGroup)

    // References to active-weapon animated parts
    let weaponGlowMat = null; // sword blade
    let bowArrowMesh = null;
    let bowGlowMat = null;
    let gloveMats = [];
    let fistGlowL = null;
    let fistGlowR = null;
    let gauntletGlowMat = null;
    let swordTipGlint = null;
    let daoGlowMat = null;
    let daoGlintL = null;
    let daoGlintR = null;
    let spearGlowMat = null;
    let spearTipGlint = null;
    let spearTassel = null;
    const wRefs = {
      con: null,
      quat: null,
      tieu: null,
      roi: null,
      chuy: null,
      trao: null,
    };

    function buildCurvedDaoMesh(bladeMat, mirror = 1) {
      const g = new T.Group();
      const grip = new T.Mesh(new T.CylinderGeometry(0.025, 0.028, 0.22, 6), darkClothMat);
      const pomRing = new T.Mesh(new T.TorusGeometry(0.042, 0.012, 5, 10), goldMat);
      pomRing.position.y = -0.14;
      const tassel = new T.Mesh(new T.ConeGeometry(0.036, 0.16, 5), crimsonTasselMat);
      tassel.position.set(0, -0.24, 0);
      tassel.rotation.x = Math.PI;
      const discGuard = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.028, 8), goldMat);
      discGuard.position.y = 0.11;
      // Curved broad willow-leaf saber blade (2 segments angled slightly for a clean curved silhouette)
      const bladeLower = new T.Mesh(new T.BoxGeometry(0.072, 0.44, 0.024), bladeMat);
      bladeLower.position.set(0.01 * mirror, 0.34, 0);
      bladeLower.castShadow = true;
      const bladeUpper = new T.Mesh(new T.BoxGeometry(0.095, 0.4, 0.022), bladeMat);
      bladeUpper.position.set(0.055 * mirror, 0.72, 0);
      bladeUpper.rotation.z = -0.22 * mirror;
      bladeUpper.castShadow = true;
      const bladeTip = new T.Mesh(new T.ConeGeometry(0.068, 0.22, 4), bladeMat);
      bladeTip.position.set(0.115 * mirror, 0.99, 0);
      bladeTip.rotation.z = -0.34 * mirror;
      bladeTip.rotation.y = Math.PI / 4;
      const glint = makeStarGlint(0xffe066, 0.62);
      glint.group.position.set(0.12 * mirror, 1.0, 0);
      g.add(grip, pomRing, tassel, discGuard, bladeLower, bladeUpper, bladeTip, glint.group);
      return { group: g, glint };
    }

    function ensureWeaponVisual(wId) {
      if (heldWeapons[wId]) return;
      const parts = [];
      const stow = new T.Group();

      if (wId === 'boxer') {
        const gloveMatL = new T.MeshStandardMaterial({
          color: isMe ? 0x1ee0b5 : 0xff4532,
          roughness: 0.32,
          metalness: 0.15,
        });
        const gloveMatR = gloveMatL.clone();
        gloveMats = [gloveMatL, gloveMatR];
        flashMats.push(gloveMatL, gloveMatR);
        const gloveGeo = new T.SphereGeometry(0.16, 9, 8);
        const cuffGeo = new T.CylinderGeometry(0.095, 0.09, 0.1, 8);

        const wrapL = new T.Group();
        const gL = new T.Mesh(gloveGeo, gloveMatL);
        gL.position.set(0, -0.49, 0.04);
        gL.scale.set(1.05, 1.1, 1.25);
        const cL = new T.Mesh(cuffGeo, goldMat);
        cL.position.set(0, -0.36, 0);
        fistGlowL = new T.Mesh(
          sphereUnitGeo,
          new T.MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: 0.72, depthWrite: false, blending: T.AdditiveBlending })
        );
        fistGlowL.position.set(0, -0.5, 0.06);
        fistGlowL.scale.setScalar(0.54);
        fistGlowL.visible = false;
        wrapL.add(gL, cL, fistGlowL);
        armLPivot.add(wrapL);
        parts.push(wrapL);

        const wrapR = new T.Group();
        const gR = new T.Mesh(gloveGeo, gloveMatR);
        gR.position.set(0, -0.49, 0.04);
        gR.scale.set(1.05, 1.1, 1.25);
        const cR = cL.clone();
        fistGlowR = new T.Mesh(
          sphereUnitGeo,
          new T.MeshBasicMaterial({ color: 0xffa038, transparent: true, opacity: 0.78, depthWrite: false, blending: T.AdditiveBlending })
        );
        fistGlowR.position.set(0, -0.5, 0.06);
        fistGlowR.scale.setScalar(0.62);
        fistGlowR.visible = false;
        wrapR.add(gR, cR, fistGlowR);
        armRPivot.add(wrapR);
        parts.push(wrapR);

        // Stowed: pair of gloves hung at lower back waist
        const sL = new T.Mesh(gloveGeo, gloveMatL);
        sL.scale.setScalar(0.75);
        sL.position.set(-0.15, -0.32, -0.02);
        const sR = new T.Mesh(gloveGeo, gloveMatR);
        sR.scale.setScalar(0.75);
        sR.position.set(0.15, -0.32, -0.02);
        stow.add(sL, sR);
      } else if (wId === 'wrestler') {
        gauntletGlowMat = goldMat.clone();
        const wrapGeo = new T.CylinderGeometry(0.118, 0.106, 0.26, 7);
        const wL = new T.Mesh(wrapGeo, gauntletGlowMat);
        wL.position.set(0, -0.38, 0);
        const wR = new T.Mesh(wrapGeo, gauntletGlowMat);
        wR.position.set(0, -0.38, 0);
        armLPivot.add(wL);
        armRPivot.add(wR);
        parts.push(wL, wR);

        // Stowed: bronze iron rings on waist
        const rL = new T.Mesh(new T.TorusGeometry(0.11, 0.032, 6, 12), goldMat);
        rL.position.set(-0.18, -0.3, -0.02);
        const rR = rL.clone();
        rR.position.x = 0.18;
        stow.add(rL, rR);
      } else if (wId === 'sword') {
        const swordGroup = new T.Group();
        swordGroup.position.set(0, -0.46, 0.06);
        swordGroup.rotation.x = Math.PI * 0.44;
        const hilt = new T.Mesh(new T.CylinderGeometry(0.03, 0.032, 0.26, 6), darkClothMat);
        const pommel = new T.Mesh(new T.SphereGeometry(0.048, 6, 5), goldMat);
        pommel.position.y = -0.15;
        const guard = new T.Mesh(new T.BoxGeometry(0.28, 0.05, 0.07), goldMat);
        guard.position.y = 0.13;
        weaponGlowMat = steelMat.clone();
        const blade = new T.Mesh(new T.BoxGeometry(0.065, 1.32, 0.025), weaponGlowMat);
        blade.position.y = 0.81;
        blade.castShadow = true;
        const tip = new T.Mesh(new T.ConeGeometry(0.048, 0.2, 4), weaponGlowMat);
        tip.position.y = 1.56;
        tip.rotation.y = Math.PI / 4;
        swordTipGlint = makeStarGlint(0xffe67a, 0.72);
        swordTipGlint.group.position.set(0, 1.55, 0);
        swordGroup.add(hilt, pommel, guard, blade, tip, swordTipGlint.group);
        armRPivot.add(swordGroup);
        parts.push(swordGroup);

        // Stowed: sheathed longsword slung diagonally on back
        const sheath = new T.Group();
        sheath.rotation.z = -0.58;
        const scab = new T.Mesh(new T.BoxGeometry(0.085, 1.38, 0.05), scabbardMat);
        scab.position.y = -0.08;
        const sGuard = new T.Mesh(new T.BoxGeometry(0.26, 0.05, 0.07), goldMat);
        sGuard.position.y = 0.62;
        const sHilt = new T.Mesh(new T.CylinderGeometry(0.03, 0.032, 0.26, 6), darkClothMat);
        sHilt.position.y = 0.76;
        const sPom = new T.Mesh(new T.SphereGeometry(0.048, 6, 5), goldMat);
        sPom.position.y = 0.9;
        sheath.add(scab, sGuard, sHilt, sPom);
        stow.add(sheath);
      } else if (wId === 'archer') {
        const bowGroup = new T.Group();
        bowGroup.position.set(0, -0.42, 0.18);
        const bowArc = new T.Mesh(new T.TorusGeometry(0.56, 0.036, 6, 16, Math.PI * 1.15), woodMat);
        bowArc.rotation.y = Math.PI / 2;
        bowArc.rotation.z = -Math.PI * 0.575;
        const bowString = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1.06, 4), new T.MeshBasicMaterial({ color: 0xf4ecd4 }));
        bowString.position.z = -0.14;
        bowGroup.add(bowArc, bowString);

        bowGlowMat = new T.MeshStandardMaterial({ color: 0xffe07a, emissive: 0xff9a24, emissiveIntensity: 0.4 });
        bowArrowMesh = new T.Group();
        const aShaft = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.86, 5), woodMat);
        aShaft.rotation.x = Math.PI / 2;
        aShaft.position.z = 0.25;
        const aTip = new T.Mesh(new T.ConeGeometry(0.055, 0.16, 5), bowGlowMat);
        aTip.rotation.x = Math.PI / 2;
        aTip.position.z = 0.7;
        bowArrowMesh.add(aShaft, aTip);
        bowArrowMesh.visible = false;
        bowGroup.add(bowArrowMesh);
        armLPivot.add(bowGroup);
        parts.push(bowGroup);

        // Stowed: recurve bow + quiver on back
        const sBow = new T.Mesh(new T.TorusGeometry(0.52, 0.034, 6, 14, Math.PI * 1.12), woodMat);
        sBow.rotation.z = -Math.PI * 0.25;
        sBow.position.set(0.06, 0.05, -0.05);
        const quiver = new T.Mesh(new T.CylinderGeometry(0.1, 0.075, 0.56, 7), woodMat);
        quiver.position.set(-0.12, 0.04, -0.03);
        quiver.rotation.z = -0.32;
        const featherMat = new T.MeshBasicMaterial({ color: 0xfff0b2 });
        for (let k = -1; k <= 1; k++) {
          const fTip = new T.Mesh(new T.BoxGeometry(0.04, 0.12, 0.02), featherMat);
          fTip.position.set(-0.19 + k * 0.045, 0.35, -0.03);
          stow.add(fTip);
        }
        stow.add(sBow, quiver);
      } else if (wId === 'dao') {
        // SONG ĐAO: twin curved Chinese sabers (left & right hands!)
        daoGlowMat = steelMat.clone();
        const rightDao = buildCurvedDaoMesh(daoGlowMat, 1);
        rightDao.group.position.set(0, -0.45, 0.06);
        rightDao.group.rotation.x = Math.PI * 0.42;
        daoGlintR = rightDao.glint;
        armRPivot.add(rightDao.group);
        parts.push(rightDao.group);

        const leftDao = buildCurvedDaoMesh(daoGlowMat, -1);
        leftDao.group.position.set(0, -0.45, 0.06);
        leftDao.group.rotation.x = Math.PI * 0.42;
        daoGlintL = leftDao.glint;
        armLPivot.add(leftDao.group);
        parts.push(leftDao.group);

        // Stowed: twin curved dao crossed in an X across the back!
        for (const sign of [-1, 1]) {
          const sd = new T.Group();
          sd.rotation.z = sign * 0.64;
          sd.position.set(sign * 0.05, 0.02, -0.03 * (sign > 0 ? 1 : 2));
          const sc = new T.Mesh(new T.BoxGeometry(0.088, 0.92, 0.038), scabbardMat);
          const gd = new T.Mesh(new T.CylinderGeometry(0.078, 0.078, 0.026, 8), goldMat);
          gd.position.y = 0.46;
          const hd = new T.Mesh(new T.CylinderGeometry(0.024, 0.026, 0.2, 6), darkClothMat);
          hd.position.y = 0.58;
          const ts = new T.Mesh(new T.ConeGeometry(0.032, 0.14, 5), crimsonTasselMat);
          ts.position.y = 0.74;
          sd.add(sc, gd, hd, ts);
          stow.add(sd);
        }
      } else if (wId === 'spear') {
        // THƯƠNG: long wuxia spear with crimson silk tassel & gleaming leaf spearhead!
        spearGlowMat = steelMat.clone();
        const spearGroup = new T.Group();
        spearGroup.position.set(0, -0.44, 0.08);
        spearGroup.rotation.x = Math.PI * 0.46;

        const shaft = new T.Mesh(new T.CylinderGeometry(0.028, 0.032, 2.15, 7), darkLacquerMat);
        shaft.position.y = 0.55;
        shaft.castShadow = true;
        const buttCap = new T.Mesh(new T.ConeGeometry(0.038, 0.16, 6), goldMat);
        buttCap.rotation.x = Math.PI;
        buttCap.position.y = -0.58;
        const midBand = new T.Mesh(new T.CylinderGeometry(0.036, 0.036, 0.08, 7), goldMat);
        midBand.position.y = 0.2;
        const neckCollar = new T.Mesh(new T.CylinderGeometry(0.048, 0.036, 0.12, 8), goldMat);
        neckCollar.position.y = 1.62;

        // Vivid red silk tassel right under the spearhead!
        spearTassel = new T.Group();
        spearTassel.position.set(0, 1.56, 0);
        const tuftMain = new T.Mesh(new T.ConeGeometry(0.11, 0.34, 7), crimsonTasselMat);
        tuftMain.position.y = -0.16;
        const tuftRing = new T.Mesh(new T.TorusGeometry(0.06, 0.025, 5, 10), crimsonTasselMat);
        tuftRing.rotation.x = Math.PI / 2;
        spearTassel.add(tuftMain, tuftRing);

        // Long gleaming leaf-shaped spearhead
        const headLower = new T.Mesh(new T.BoxGeometry(0.11, 0.22, 0.032), spearGlowMat);
        headLower.position.y = 1.78;
        headLower.castShadow = true;
        const headTip = new T.Mesh(new T.ConeGeometry(0.088, 0.44, 4), spearGlowMat);
        headTip.position.y = 2.08;
        headTip.rotation.y = Math.PI / 4;
        headTip.scale.set(1.0, 1.0, 0.48);
        headTip.castShadow = true;

        spearTipGlint = makeStarGlint(0xffe67a, 0.82);
        spearTipGlint.group.position.set(0, 2.26, 0);
        spearGroup.add(shaft, buttCap, midBand, neckCollar, spearTassel, headLower, headTip, spearTipGlint.group);
        armRPivot.add(spearGroup);
        parts.push(spearGroup);

        // Stowed: long spear slung diagonally across the back with red tassel peeking over shoulder!
        const spStow = new T.Group();
        spStow.rotation.z = -0.52;
        spStow.position.set(0.02, 0.06, -0.05);
        const sShaft = new T.Mesh(new T.CylinderGeometry(0.026, 0.03, 1.95, 7), darkLacquerMat);
        const sCollar = new T.Mesh(new T.CylinderGeometry(0.044, 0.034, 0.1, 7), goldMat);
        sCollar.position.y = 0.95;
        const sTassel = new T.Mesh(new T.ConeGeometry(0.095, 0.28, 7), crimsonTasselMat);
        sTassel.position.y = 0.8;
        const sHead = new T.Mesh(new T.ConeGeometry(0.078, 0.36, 4), steelMat);
        sHead.position.y = 1.18;
        sHead.rotation.y = Math.PI / 4;
        sHead.scale.set(1, 1, 0.48);
        spStow.add(sShaft, sCollar, sTassel, sHead);
        stow.add(spStow);
      } else if (wId === 'con') {
        // CÔN: gậy dài ~2,2m cầm hai tay với đầu bịt đồng vàng & vân trúc sơn mài
        const conGlowMat = goldMat.clone();
        const conGroup = new T.Group();
        conGroup.position.set(0, -0.44, 0.12);
        conGroup.rotation.set(Math.PI * 0.44, 0, 0.36);

        const staffMat = new T.MeshStandardMaterial({ color: 0x8b4a22, roughness: 0.52, flatShading: true });
        const shaft = new T.Mesh(new T.CylinderGeometry(0.036, 0.036, 2.2, 8), staffMat);
        shaft.position.y = 0.25;
        shaft.castShadow = true;
        const capTop = new T.Mesh(new T.CylinderGeometry(0.044, 0.04, 0.18, 8), conGlowMat);
        capTop.position.y = 1.32;
        const capBot = new T.Mesh(new T.CylinderGeometry(0.04, 0.044, 0.18, 8), conGlowMat);
        capBot.position.y = -0.82;
        const band1 = new T.Mesh(new T.CylinderGeometry(0.043, 0.043, 0.07, 8), conGlowMat);
        band1.position.y = 0.72;
        const band2 = new T.Mesh(new T.CylinderGeometry(0.043, 0.043, 0.07, 8), conGlowMat);
        band2.position.y = -0.22;
        const gripWrap = new T.Mesh(new T.CylinderGeometry(0.041, 0.041, 0.32, 8), darkClothMat);
        gripWrap.position.y = 0.18;
        const glintA = makeStarGlint(0xffb834, 0.72);
        glintA.group.position.set(0, 1.4, 0);
        const glintB = makeStarGlint(0xffb834, 0.72);
        glintB.group.position.set(0, -0.9, 0);
        conGroup.add(shaft, capTop, capBot, band1, band2, gripWrap, glintA.group, glintB.group);
        armRPivot.add(conGroup);
        parts.push(conGroup);
        wRefs.con = { glowMat: conGlowMat, glintA, glintB, group: conGroup };

        // Đeo lưng: gậy côn vắt chéo sau lưng
        const cStow = new T.Group();
        cStow.rotation.z = -0.58;
        cStow.position.set(0, 0.05, -0.04);
        const sStaff = new T.Mesh(new T.CylinderGeometry(0.032, 0.032, 2.05, 7), staffMat);
        const sCap1 = new T.Mesh(new T.CylinderGeometry(0.04, 0.038, 0.15, 7), goldMat);
        sCap1.position.y = 1.02;
        const sCap2 = sCap1.clone();
        sCap2.position.y = -1.02;
        cStow.add(sStaff, sCap1, sCap2);
        stow.add(cStow);
      } else if (wId === 'quat') {
        // THIẾT PHIẾN: quạt sắt 7 nan xếp xoè cánh lụa đen viền vàng & tua ngọc
        const quatGlowMat = steelMat.clone();
        const fanClothMat = new T.MeshStandardMaterial({
          color: isMe ? 0x163834 : 0x3b1816,
          emissive: isMe ? 0x0b2a24 : 0x260c08,
          emissiveIntensity: 0.35,
          roughness: 0.62,
          side: T.DoubleSide,
          flatShading: true,
        });
        const quatGroup = new T.Group();
        quatGroup.position.set(0, -0.46, 0.1);
        quatGroup.rotation.set(Math.PI * 0.42, 0, -0.18);

        const pivotPin = new T.Mesh(new T.SphereGeometry(0.045, 7, 6), goldMat);
        const tassel = new T.Mesh(new T.ConeGeometry(0.04, 0.22, 6), crimsonTasselMat);
        tassel.position.set(0, -0.15, 0);
        tassel.rotation.x = Math.PI;
        quatGroup.add(pivotPin, tassel);

        const fanLeaf = new T.Mesh(
          new T.RingGeometry(0.18, 0.68, 14, 1, Math.PI * 0.14, Math.PI * 0.72),
          fanClothMat
        );
        const fanRim = new T.Mesh(
          new T.RingGeometry(0.64, 0.71, 14, 1, Math.PI * 0.14, Math.PI * 0.72),
          quatGlowMat
        );
        fanRim.position.z = 0.004;
        const ribsPivot = new T.Group();
        ribsPivot.add(fanLeaf, fanRim);
        const ribGeo = new T.BoxGeometry(0.022, 0.7, 0.016);
        for (let i = 0; i < 7; i++) {
          const ang = -0.72 + (i / 6) * 1.44;
          const rib = new T.Mesh(ribGeo, i === 0 || i === 6 ? goldMat : quatGlowMat);
          rib.position.set(Math.sin(ang) * 0.35, Math.cos(ang) * 0.35, i === 0 || i === 6 ? 0.01 : 0.002);
          rib.rotation.z = -ang;
          ribsPivot.add(rib);
        }
        const glint = makeStarGlint(0x7efce0, 0.68);
        glint.group.position.set(0, 0.72, 0.02);
        ribsPivot.add(glint.group);
        quatGroup.add(ribsPivot);
        armRPivot.add(quatGroup);
        parts.push(quatGroup);
        wRefs.quat = { glowMat: quatGlowMat, glint, group: quatGroup, ribsPivot };

        // Đeo lưng: quạt gập cài ngang thắt lưng sau
        const qStow = new T.Group();
        qStow.position.set(0.06, -0.26, -0.02);
        qStow.rotation.z = 1.25;
        const qClosed = new T.Mesh(new T.BoxGeometry(0.07, 0.64, 0.045), darkClothMat);
        const qGuard = new T.Mesh(new T.BoxGeometry(0.085, 0.66, 0.02), goldMat);
        const qTas = new T.Mesh(new T.ConeGeometry(0.036, 0.18, 5), crimsonTasselMat);
        qTas.position.y = -0.4;
        qTas.rotation.x = Math.PI;
        qStow.add(qClosed, qGuard, qTas);
        stow.add(qStow);
      } else if (wId === 'tieu') {
        // PHI TIÊU: 3 mũi tiêu kim loại kẹp xoè trên tay phải + bao đựng tiêu tay trái
        const tieuGlowMat = steelMat.clone();
        const tieuGroup = new T.Group();
        tieuGroup.position.set(0, -0.48, 0.08);
        tieuGroup.rotation.x = Math.PI * 0.45;
        for (let k = -1; k <= 1; k++) {
          const dart = new T.Group();
          dart.rotation.z = k * 0.28;
          dart.position.x = k * 0.05;
          const body = new T.Mesh(new T.ConeGeometry(0.032, 0.34, 4), tieuGlowMat);
          body.position.y = 0.2;
          const tail = new T.Mesh(new T.ConeGeometry(0.028, 0.14, 5), crimsonTasselMat);
          tail.position.y = -0.04;
          tail.rotation.x = Math.PI;
          const ring = new T.Mesh(new T.TorusGeometry(0.026, 0.008, 4, 8), goldMat);
          ring.position.y = 0.03;
          dart.add(body, tail, ring);
          tieuGroup.add(dart);
        }
        armRPivot.add(tieuGroup);
        parts.push(tieuGroup);

        const pouchL = new T.Mesh(new T.BoxGeometry(0.14, 0.22, 0.12), darkLacquerMat);
        pouchL.position.set(0, -0.36, 0.02);
        const pouchTrim = new T.Mesh(new T.BoxGeometry(0.15, 0.05, 0.13), goldMat);
        pouchTrim.position.set(0, -0.28, 0.02);
        const pouchWrap = new T.Group();
        pouchWrap.add(pouchL, pouchTrim);
        armLPivot.add(pouchWrap);
        parts.push(pouchWrap);
        wRefs.tieu = { glowMat: tieuGlowMat, group: tieuGroup };

        // Đeo lưng: bao da chứa hàng phi tiêu đuôi đỏ
        const tStow = new T.Group();
        tStow.position.set(-0.08, -0.14, -0.03);
        tStow.rotation.z = -0.35;
        const bag = new T.Mesh(new T.BoxGeometry(0.32, 0.24, 0.09), darkLacquerMat);
        tStow.add(bag);
        for (let k = -1; k <= 1; k++) {
          const dTip = new T.Mesh(new T.ConeGeometry(0.026, 0.16, 4), crimsonTasselMat);
          dTip.position.set(k * 0.09, 0.18, 0);
          tStow.add(dTip);
        }
        stow.add(tStow);
      } else if (wId === 'roi') {
        // NHUYỄN TIÊN: roi mềm 5 đốt nối uốn lượn + mũi móc đồng sáng
        const roiGlowMat = new T.MeshStandardMaterial({
          color: 0xc292f8,
          emissive: 0x4e2088,
          emissiveIntensity: 0.35,
          roughness: 0.3,
          metalness: 0.65,
        });
        const whipMat = new T.MeshStandardMaterial({ color: 0x3e264a, roughness: 0.55, metalness: 0.35, flatShading: true });
        const roiGroup = new T.Group();
        roiGroup.position.set(0, -0.46, 0.08);
        roiGroup.rotation.x = Math.PI * 0.36;

        const handle = new T.Mesh(new T.CylinderGeometry(0.032, 0.036, 0.28, 7), darkClothMat);
        const hGuard = new T.Mesh(new T.TorusGeometry(0.055, 0.015, 5, 10), goldMat);
        hGuard.position.y = 0.14;
        roiGroup.add(handle, hGuard);

        const segs = [];
        let parentNode = roiGroup;
        for (let i = 0; i < 5; i++) {
          const segPivot = new T.Group();
          segPivot.position.y = i === 0 ? 0.16 : 0.34;
          const rTop = 0.026 - i * 0.003;
          const segMesh = new T.Mesh(new T.CylinderGeometry(rTop, rTop + 0.004, 0.34, 6), i % 2 === 0 ? whipMat : goldMat);
          segMesh.position.y = 0.17;
          segPivot.add(segMesh);
          if (i === 4) {
            const dartHead = new T.Mesh(new T.ConeGeometry(0.048, 0.22, 4), roiGlowMat);
            dartHead.position.y = 0.42;
            const glint = makeStarGlint(0xdca0ff, 0.72);
            glint.group.position.y = 0.48;
            segPivot.add(dartHead, glint.group);
            wRefs.roi = { glowMat: roiGlowMat, glint, group: roiGroup, segs };
          }
          parentNode.add(segPivot);
          segs.push(segPivot);
          parentNode = segPivot;
        }
        armRPivot.add(roiGroup);
        parts.push(roiGroup);

        // Đeo lưng: cuộn roi 3 vòng treo hông sau
        const rStow = new T.Group();
        rStow.position.set(0.16, -0.26, -0.03);
        for (let k = 0; k < 3; k++) {
          const coil = new T.Mesh(new T.TorusGeometry(0.17 - k * 0.022, 0.022, 5, 14), k === 1 ? goldMat : whipMat);
          coil.position.z = -k * 0.018;
          rStow.add(coil);
        }
        stow.add(rStow);
      } else if (wId === 'chuy') {
        // ĐẠI CHUỲ: búa / chuỳ bát giác khổng lồ bọc sắt đen & nạm đinh đồng vàng
        const chuyGlowMat = new T.MeshStandardMaterial({
          color: 0x3b444e,
          emissive: 0x26180c,
          emissiveIntensity: 0.25,
          roughness: 0.38,
          metalness: 0.72,
          flatShading: true,
        });
        const chuyGroup = new T.Group();
        chuyGroup.position.set(0, -0.45, 0.08);
        chuyGroup.rotation.x = Math.PI * 0.42;

        const shaft = new T.Mesh(new T.CylinderGeometry(0.04, 0.044, 1.38, 7), darkLacquerMat);
        shaft.position.y = 0.42;
        shaft.castShadow = true;
        const pom = new T.Mesh(new T.SphereGeometry(0.068, 7, 6), goldMat);
        pom.position.y = -0.28;
        const collar = new T.Mesh(new T.CylinderGeometry(0.075, 0.055, 0.14, 7), goldMat);
        collar.position.y = 0.98;
        // Đầu chuỳ nặng to bát giác
        const head = new T.Mesh(new T.OctahedronGeometry(0.32, 1), chuyGlowMat);
        head.position.y = 1.24;
        head.scale.set(1.06, 0.96, 1.06);
        head.castShadow = true;
        const headBand = new T.Mesh(new T.TorusGeometry(0.31, 0.035, 6, 12), goldMat);
        headBand.position.y = 1.24;
        const headBand2 = headBand.clone();
        headBand2.rotation.y = Math.PI / 2;
        const spikeGeo = new T.ConeGeometry(0.055, 0.14, 5);
        for (const [sx, sy, sz, rx, rz] of [
          [0, 1.56, 0, 0, 0],
          [0.32, 1.24, 0, 0, -Math.PI / 2],
          [-0.32, 1.24, 0, 0, Math.PI / 2],
          [0, 1.24, 0.32, Math.PI / 2, 0],
          [0, 1.24, -0.32, -Math.PI / 2, 0],
        ]) {
          const sp = new T.Mesh(spikeGeo, goldMat);
          sp.position.set(sx, sy, sz);
          sp.rotation.set(rx, 0, rz);
          chuyGroup.add(sp);
        }
        const glint = makeStarGlint(0xff5224, 0.85);
        glint.group.position.set(0, 1.46, 0);
        chuyGroup.add(shaft, pom, collar, head, headBand, headBand2, glint.group);
        armRPivot.add(chuyGroup);
        parts.push(chuyGroup);
        wRefs.chuy = { glowMat: chuyGlowMat, glint, group: chuyGroup };

        // Đeo lưng: đại chuỳ nặng vắt chéo lưng
        const mStow = new T.Group();
        mStow.rotation.z = -0.55;
        mStow.position.set(0.06, 0.08, -0.07);
        const mShaft = new T.Mesh(new T.CylinderGeometry(0.036, 0.04, 1.28, 7), darkLacquerMat);
        const mHead = new T.Mesh(new T.OctahedronGeometry(0.26, 1), chuyGlowMat);
        mHead.position.y = 0.66;
        const mRing = new T.Mesh(new T.TorusGeometry(0.25, 0.028, 5, 10), goldMat);
        mRing.position.y = 0.66;
        mStow.add(mShaft, mHead, mRing);
        stow.add(mStow);
      } else if (wId === 'trao') {
        // ƯNG TRẢO: đôi móng sắt 3 vuốt cong sắc bén đeo hai tay
        const traoGlowMat = steelMat.clone();
        const buildClawGauntlet = mirror => {
          const g = new T.Group();
          g.position.set(0, -0.42, 0.04);
          const cuff = new T.Mesh(new T.CylinderGeometry(0.115, 0.105, 0.24, 7), darkClothMat);
          const plate = new T.Mesh(new T.BoxGeometry(0.19, 0.14, 0.16), goldMat);
          plate.position.set(0, -0.1, 0.03);
          g.add(cuff, plate);
          for (let k = -1; k <= 1; k++) {
            const claw = new T.Mesh(new T.ConeGeometry(0.032, 0.42, 4), traoGlowMat);
            claw.position.set(k * 0.065, -0.32, 0.11);
            claw.rotation.x = Math.PI + 0.34;
            claw.rotation.z = -k * 0.12 * mirror;
            claw.castShadow = true;
            g.add(claw);
          }
          const glint = makeStarGlint(0x7efce0, 0.62);
          glint.group.position.set(0, -0.44, 0.18);
          g.add(glint.group);
          return { group: g, glint };
        };
        const clawR = buildClawGauntlet(1);
        const clawL = buildClawGauntlet(-1);
        armRPivot.add(clawR.group);
        armLPivot.add(clawL.group);
        parts.push(clawR.group, clawL.group);
        wRefs.trao = { glowMat: traoGlowMat, glintL: clawL.glint, glintR: clawR.glint, groupL: clawL.group, groupR: clawR.group };

        // Đeo lưng: đôi vuốt sắt treo 2 bên hông sau
        for (const sign of [-1, 1]) {
          const cs = new T.Group();
          cs.position.set(sign * 0.18, -0.28, -0.02);
          const p = new T.Mesh(new T.BoxGeometry(0.14, 0.12, 0.1), goldMat);
          cs.add(p);
          for (let k = -1; k <= 1; k++) {
            const c = new T.Mesh(new T.ConeGeometry(0.022, 0.24, 4), steelMat);
            c.position.set(k * 0.04, -0.16, 0.02);
            c.rotation.x = Math.PI;
            cs.add(c);
          }
          stow.add(cs);
        }
      }

      backHolsterGroup.add(stow);
      heldWeapons[wId] = parts;
      stowedWeapons[wId] = stow;
    }

    for (const wId of weaponIds) ensureWeaponVisual(wId);

    // Ground ring + Forward Facing Arrow Chevron (crucial for block arc & aim readability!)
    const ringMat = new T.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.82, side: T.DoubleSide, depthWrite: false });
    const groundRing = new T.Mesh(new T.RingGeometry(0.62, 0.76, 28), ringMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.06;
    const faceChevron = new T.Mesh(
      new T.ConeGeometry(0.22, 0.36, 3),
      new T.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.92, depthWrite: false })
    );
    faceChevron.rotation.x = Math.PI / 2;
    faceChevron.position.set(0, 0.08, 0.96);
    root.add(groundRing, faceChevron);

    // Per-weapon ground attack telegraphs (exact range & arc from shared/arena.mjs) + shared Thái Cực Chưởng!
    const telegraphs = {};
    function ensureTelegraphsFor(wId) {
      const wDef = WEAPONS[wId];
      if (!wDef) return;
      for (const key of ['light', 'heavy', 'kick', 'skill']) {
        const m = wDef[key];
        const tKey = `${wId}:${key}`;
        if (!m || m.ranged || !m.arc || telegraphs[tKey]) continue;
        const isHeavyOrSkill = key === 'heavy' || key === 'skill';
        const unblock = Boolean(m.unblockable);
        const tel = makeSectorTelegraph(m.range, m.arc, {
          fillColor: unblock ? 0xc81c10 : isHeavyOrSkill ? 0xd08a08 : (isMe ? 0x0c8ea8 : 0xc43214),
          rimColor: unblock ? 0xff2c14 : isHeavyOrSkill ? 0xffd224 : (isMe ? 0x20e4ff : 0xff5a32),
          unblockable: unblock,
        });
        root.add(tel.group);
        telegraphs[tKey] = tel;
      }
    }
    for (const wId of weaponIds) ensureTelegraphsFor(wId);

    // Shared Khí công (Thái Cực Chưởng) telegraph + spinning Yin-Yang sigil disc!
    const artTel = makeSectorTelegraph(ART.range, ART.arc, {
      fillColor: 0xb81414,
      rimColor: 0xff321c,
      unblockable: true,
    });
    root.add(artTel.group);
    telegraphs.art = artTel;

    const taijiDiscMat = new T.MeshBasicMaterial({
      map: taijiSigilTex,
      transparent: true,
      opacity: 0.92,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const taijiDisc = new T.Mesh(new T.PlaneGeometry(2.6, 2.6), taijiDiscMat);
    taijiDisc.rotation.x = -Math.PI / 2;
    taijiDisc.position.y = 0.11;
    taijiDisc.visible = false;
    root.add(taijiDisc);

    // Universal aim sightline rig (for Archer arrows / Tam Liên Tiễn & Sword Kiếm Khí!)
    const aimRig = makeArcherAimRig();
    root.add(aimRig.group);

    // Wuxia Red (Unblockable) & Gold (Deflectable Heavy/Skill) Windup Glint Stars!
    const redGlint = makeStarGlint(0xff2818, 1.55);
    redGlint.group.position.set(0, 1.38, 0.45);
    root.add(redGlint.group);

    const goldGlint = makeStarGlint(0xffd834, 1.38);
    goldGlint.group.position.set(0, 1.35, 0.45);
    root.add(goldGlint.group);

    // Frontal Block Shield Arc (±75° = 150° arc facing +Z) with crisp glowing top/bottom rims + universal parry glint!
    const shieldGroup = new T.Group();
    const shieldMat = new T.MeshBasicMaterial({
      color: 0x26b8e8,
      transparent: true,
      opacity: 0.34,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const shieldRimMat = new T.MeshBasicMaterial({
      color: 0x9ef6ff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const shieldArc = new T.Mesh(
      new T.CylinderGeometry(0.98, 0.98, 1.38, 18, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      shieldMat
    );
    shieldArc.position.y = 0.96;
    const shieldRimGeo = new T.TorusGeometry(0.98, 0.042, 6, 20, Math.PI * 0.84);
    shieldRimGeo.rotateZ(-Math.PI * 0.42);
    shieldRimGeo.rotateX(-Math.PI / 2);
    shieldRimGeo.rotateY(-Math.PI / 2);
    const shieldRimTop = new T.Mesh(shieldRimGeo, shieldRimMat);
    shieldRimTop.position.y = 1.65;
    const shieldRimBot = new T.Mesh(shieldRimGeo, shieldRimMat);
    shieldRimBot.position.y = 0.27;
    const parryGlint = makeStarGlint(0xffc824, 1.25);
    parryGlint.group.position.set(0, 1.18, 1.08);
    shieldGroup.add(parryGlint.group, shieldArc, shieldRimTop, shieldRimBot);
    shieldGroup.visible = false;
    root.add(shieldGroup);

    // Armored / Unblockable Warning Aura (Ôm quật, Thiết Sơn Kháo, Thái Cực Chưởng)
    const armorAura = new T.Group();
    const armorColMat = new T.MeshBasicMaterial({ color: 0xe84214, transparent: true, opacity: 0.36, side: T.DoubleSide, depthWrite: false });
    const armorCol = new T.Mesh(new T.CylinderGeometry(0.84, 1.02, 1.85, 14, 1, true), armorColMat);
    armorCol.position.y = 0.96;
    const armorRings = [];
    const armorRingMat = new T.MeshBasicMaterial({ color: 0xff6218, transparent: true, opacity: 0.92, depthWrite: false });
    for (let k = 0; k < 2; k++) {
      const ar = new T.Mesh(new T.TorusGeometry(0.94 + k * 0.14, 0.065, 6, 22), armorRingMat);
      ar.rotation.x = Math.PI / 2 + (k === 0 ? 0.24 : -0.24);
      ar.position.y = 0.65 + k * 0.65;
      armorAura.add(ar);
      armorRings.push(ar);
    }
    armorAura.add(armorCol);
    armorAura.visible = false;
    root.add(armorAura);

    // Invulnerability / Spawn Shield Sphere
    const invulnDome = new T.Mesh(
      new T.SphereGeometry(1.08, 14, 10),
      new T.MeshBasicMaterial({ color: 0x8ef7ff, transparent: true, opacity: 0.22, wireframe: true, depthWrite: false })
    );
    invulnDome.position.y = 0.95;
    invulnDome.visible = false;
    root.add(invulnDome);

    // Stun Stars + glowing dizzy halo orbiting overhead
    const stunGroup = new T.Group();
    stunGroup.position.y = 2.1;
    const starMat = new T.MeshBasicMaterial({ color: 0xffe45c });
    const dizzyRing = new T.Mesh(
      new T.TorusGeometry(0.42, 0.025, 5, 20),
      new T.MeshBasicMaterial({ color: 0xfff08a, transparent: true, opacity: 0.68, depthWrite: false, blending: T.AdditiveBlending })
    );
    dizzyRing.rotation.x = Math.PI / 2;
    stunGroup.add(dizzyRing);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const st = new T.Mesh(new T.OctahedronGeometry(0.12, 0), starMat);
      st.position.set(Math.cos(a) * 0.42, 0.04, Math.sin(a) * 0.42);
      stunGroup.add(st);
    }
    stunGroup.visible = false;
    root.add(stunGroup);

    // Carried Relic Orbiters (up to 7 golden gems around waist!)
    const orbitGroup = new T.Group();
    orbitGroup.position.y = 1.05;
    const orbitGems = [];
    const miniRelicGeo = new T.OctahedronGeometry(0.14, 0);
    for (let i = 0; i < 7; i++) {
      const gem = new T.Mesh(miniRelicGeo, goldMat);
      gem.visible = false;
      orbitGroup.add(gem);
      orbitGems.push(gem);
    }
    root.add(orbitGroup);

    // 7-Relic Victory Hold Ring + Towering Beacon
    const holdRingMat = new T.MeshBasicMaterial({
      map: makeHoldRingTexture(0.01, isMe),
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const holdRing = new T.Mesh(new T.PlaneGeometry(3.4, 3.4), holdRingMat);
    holdRing.rotation.x = -Math.PI / 2;
    holdRing.position.y = 0.08;
    holdRing.visible = false;

    const holdBeacon = new T.Mesh(
      new T.CylinderGeometry(0.32, 1.15, 12, 12, 1, true),
      new T.MeshBasicMaterial({
        color: isMe ? 0xffe066 : 0xff6b4a,
        transparent: true,
        opacity: 0.24,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    holdBeacon.position.y = 6.0;
    holdBeacon.visible = false;
    root.add(holdRing, holdBeacon);

    // Rally Speed-Boost Wind Aura (when opponent holds all 7 relics → +15% speed)
    const rallyGroup = new T.Group();
    const rallyMat = new T.MeshBasicMaterial({
      color: 0x70f8ff,
      transparent: true,
      opacity: 0.68,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const rallyGoldMat = new T.MeshBasicMaterial({
      color: 0xffe87a,
      transparent: true,
      opacity: 0.58,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const rallyFootRing = new T.Mesh(new T.RingGeometry(0.78, 1.05, 28), rallyMat);
    rallyFootRing.rotation.x = -Math.PI / 2;
    rallyFootRing.position.y = 0.09;
    rallyGroup.add(rallyFootRing);

    const rallyCone = new T.Mesh(
      new T.CylinderGeometry(1.05, 0.66, 0.62, 16, 1, true),
      new T.MeshBasicMaterial({
        color: 0x62f4ff,
        transparent: true,
        opacity: 0.22,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    rallyCone.position.y = 0.34;
    rallyGroup.add(rallyCone);

    const windArcGeo = new T.TorusGeometry(0.84, 0.042, 5, 16, Math.PI * 0.72);
    for (let i = 0; i < 3; i++) {
      const arc = new T.Mesh(windArcGeo, i === 1 ? rallyGoldMat : rallyMat);
      arc.rotation.x = Math.PI / 2 + 0.24;
      arc.rotation.z = (i / 3) * Math.PI * 2;
      arc.position.y = 0.22 + i * 0.22;
      rallyGroup.add(arc);
    }
    rallyGroup.visible = false;
    root.add(rallyGroup);

    // Overhead label (Name + current weapon icon + optional AI pill)
    const initWeapon = f.weapon || f.style;
    const label = makeFighterLabelSprite(f.name, initWeapon, accentCss, '');
    label.position.y = 2.58;
    root.add(label);

    actorsGroup.add(root);

    const initCanSwap = f.unlocks ? Boolean(f.unlocks.swap) : true;
    const rig = {
      side: f.side,
      style: f.style,
      weapon: initWeapon,
      weapons: weaponIds,
      canSwap: initCanSwap,
      isMe,
      accentHex,
      accentCss,
      root,
      bodyGroup,
      legLPivot,
      legRPivot,
      armLPivot,
      armRPivot,
      scarfPivot,
      heldWeapons,
      stowedWeapons,
      ensureWeaponVisual,
      ensureTelegraphsFor,
      weaponGlowMat,
      bowArrowMesh,
      bowGlowMat,
      gloveMats,
      fistGlowL,
      fistGlowR,
      gauntletGlowMat,
      swordTipGlint,
      daoGlowMat,
      daoGlintL,
      daoGlintR,
      spearGlowMat,
      spearTipGlint,
      spearTassel,
      wRefs,
      groundRing,
      faceChevron,
      parryGlint,
      redGlint,
      goldGlint,
      taijiDisc,
      taijiDiscMat,
      telegraphs,
      aimRig,
      flashMats,
      shieldGroup,
      shieldArc,
      shieldMat,
      shieldRimMat,
      armorAura,
      armorColMat,
      armorRingMat,
      armorRings,
      invulnDome,
      stunGroup,
      orbitGroup,
      orbitGems,
      holdRing,
      holdRingMat,
      holdBeacon,
      rallyGroup,
      rallyMat,
      rallyParticleTimer: 0,
      wasRally: false,
      label,
      x: f.x,
      z: f.z,
      tx: f.x,
      tz: f.z,
      face: f.face,
      tface: f.face,
      walkPhase: 0,
      jabAlt: 1,
      hitFlashT: 0,
      swapSpinT: 0,
      ghostTimer: 0,
      blockAge: 0,
      windupElapsed: 0,
      windupKey: '',
      chargeSparkTimer: 0,
      lastWindupMove: null,
      lastWindupWeapon: initWeapon,
      lastWindupT: -10,
      lastState: f,
      aiText: '',
    };

    syncRigWeaponVisibility(rig, initWeapon, initCanSwap);
    return rig;
  }

  function syncRigWeaponVisibility(rig, activeWeapon, canSwap = rig?.canSwap ?? true) {
    if (!rig || !activeWeapon) return;
    rig.ensureWeaponVisual(activeWeapon);
    rig.ensureTelegraphsFor(activeWeapon);
    const prev = rig.weapon;
    rig.weapon = activeWeapon;
    rig.canSwap = Boolean(canSwap);
    const allIds = new Set([...(rig.weapons || []), activeWeapon, ...Object.keys(rig.heldWeapons)]);
    const otherId = (rig.weapons || []).find(w => w !== activeWeapon) || null;
    for (const id of allIds) {
      const held = rig.heldWeapons[id] || [];
      const showHeld = id === activeWeapon;
      for (const obj of held) obj.visible = showHeld;
      const stowed = rig.stowedWeapons[id];
      if (stowed) stowed.visible = rig.canSwap && id === otherId && id !== activeWeapon;
    }
    if (prev && prev !== activeWeapon) {
      rig.swapSpinT = 0.2;
    }
  }

  // ---------- VFX Helpers ----------

  function pushFx(obj, maxLife, update) {
    vfxGroup.add(obj);
    activeFx.push({ obj, life: maxLife, maxLife, update });
  }

  function spawnFloatingText(x, y, z, text, color = '#ffe588', big = false, life = null) {
    if (!fxLayer) return;
    // Cap concurrent floating pops and stagger vertical height so overlapping combat text stays readable
    while (floatPops.length >= 8) {
      const oldest = floatPops.shift();
      oldest?.el?.remove();
    }
    let overlapCount = 0;
    for (const fp of floatPops) {
      if (Math.hypot(fp.x - x, fp.z - z) < 2.2 && fp.life > fp.maxLife * 0.35) {
        overlapCount += 1;
      }
    }
    const el = document.createElement('div');
    el.className = big ? 'float-pop big' : 'float-pop';
    el.textContent = text;
    el.style.color = color;
    fxLayer.appendChild(el);
    const dur = life ?? (big ? 1.1 : 0.82);
    const liftY = Math.max(3.45, y + 1.35) + overlapCount * 0.52;
    const jitterX = (Math.random() - 0.5) * 0.45 + (overlapCount % 2 === 0 ? 0.18 : -0.18) * Math.min(2, overlapCount);
    const jitterZ = (Math.random() - 0.5) * 0.35;
    floatPops.push({ el, x: x + jitterX, y: liftY, z: z + jitterZ, vy: big ? 2.0 : 1.55, life: dur, maxLife: dur });
  }

  function spawnParticles(x, y, z, count, colorHex, {
    speed = 5.5, up = 3.2, gravity = 11, life = 0.45, scale = 1,
    dirX = 0, dirZ = 0, dirBoost = 0, geo = sparkGeo,
  } = {}) {
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 }));
      m.position.set(x, y, z);
      const baseScale = (0.72 + Math.random() * 0.68) * scale;
      m.scale.setScalar(baseScale);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const boost = dirBoost * (0.65 + Math.random() * 0.7);
      vfxGroup.add(m);
      particles.push({
        mesh: m,
        vx: Math.cos(a) * spd + dirX * boost,
        vy: up * (0.45 + Math.random() * 0.9),
        vz: Math.sin(a) * spd + dirZ * boost,
        life: life * (0.72 + Math.random() * 0.46),
        maxLife: life,
        gravity,
        baseScale,
      });
    }
  }

  function spawnShockRing(x, z, colorHex, { startScale = 0.4, endScale = 3.2, life = 0.35, opacity = 0.85, y = 0.14 } = {}) {
    const mat = new T.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const mesh = new T.Mesh(ringGeoUnit, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(startScale);
    vfxGroup.add(mesh);
    rings.push({ mesh, life, maxLife: life, startScale, endScale, startOp: opacity });
  }

  function spawnVerticalRing(x, y, z, face, colorHex, {
    startScale = 0.35, endScale = 1.7, life = 0.24, opacity = 0.9, forwardSpeed = 0,
  } = {}) {
    const mat = new T.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const mesh = new T.Mesh(vertRingGeoUnit, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = face;
    mesh.scale.setScalar(startScale);
    const dx = Math.sin(face);
    const dz = Math.cos(face);
    pushFx(mesh, life, (u, dt) => {
      const easeOut = 1 - (1 - u) * (1 - u);
      mesh.scale.setScalar(startScale + (endScale - startScale) * easeOut);
      if (forwardSpeed) {
        mesh.position.x += dx * forwardSpeed * dt;
        mesh.position.z += dz * forwardSpeed * dt;
      }
      mat.opacity = opacity * (1 - u);
    });
  }

  function spawnVerticalPillar(x, z, colorHex, { radius = 1.0, height = 4.5, life = 0.36, opacity = 0.7 } = {}) {
    const camDist = Math.hypot(x - camera.position.x, z - camera.position.z);
    const fpDamp = fpActiveNow ? (camDist < 3.6 ? 0.32 : 0.58) : 1.0;
    const op = opacity * fpDamp;
    const mat = new T.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: op,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const mesh = new T.Mesh(pillarUnitGeo, mat);
    mesh.position.set(x, height * 0.5, z);
    mesh.scale.set(radius, height, radius);
    pushFx(mesh, life, u => {
      const e = 1 - (1 - u) * (1 - u);
      const rScale = radius * (0.65 + e * 0.75);
      const hScale = height * (0.7 + e * 0.45);
      mesh.scale.set(rScale, hScale, rScale);
      mesh.position.y = hScale * 0.5;
      mat.opacity = op * (1 - u) * (1 - u * 0.3);
    });
  }

  function spawnImpactBurst(x, y, z, colorHex, { scale = 1.0, life = 0.16, coreColor = 0xffffff } = {}) {
    const camDist = Math.hypot(x - camera.position.x, z - camera.position.z);
    const fpDamp = fpActiveNow ? (camDist < 3.2 ? 0.34 : 0.62) : 1.0;
    const sc = scale * (fpActiveNow && camDist < 3.2 ? 0.65 : 1.0);
    const group = new T.Group();
    group.position.set(x, y, z);
    group.rotation.y = Math.random() * Math.PI;
    const outerMat = new T.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95 * fpDamp,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const coreMat = new T.MeshBasicMaterial({
      color: coreColor,
      transparent: true,
      opacity: fpDamp,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const f1 = new T.Mesh(flareDiamondGeo, outerMat);
    f1.scale.set(1.65 * sc, 1.35 * sc, 1);
    const f2 = new T.Mesh(flareDiamondGeo, outerMat);
    f2.scale.set(1.65 * sc, 1.35 * sc, 1);
    f2.rotation.z = Math.PI / 2;
    const f3 = new T.Mesh(flareDiamondGeo, outerMat);
    f3.scale.set(1.55 * sc, 1.25 * sc, 1);
    f3.rotation.x = Math.PI / 2;
    const f4 = new T.Mesh(flareDiamondGeo, outerMat);
    f4.scale.set(1.55 * sc, 1.25 * sc, 1);
    f4.rotation.x = Math.PI / 2;
    f4.rotation.z = Math.PI / 2;
    const core = new T.Mesh(sphereUnitGeo, coreMat);
    core.scale.setScalar(0.55 * sc);
    group.add(f1, f2, f3, f4, core);

    pushFx(group, life, u => {
      const pop = u < 0.25 ? 0.65 + (u / 0.25) * 0.6 : 1.25 - ((u - 0.25) / 0.75) * 0.45;
      group.scale.setScalar(pop);
      group.rotation.y += 0.08;
      outerMat.opacity = 0.95 * fpDamp * (1 - u);
      coreMat.opacity = Math.max(0, fpDamp * (1 - u * 1.35));
    });
  }

  function spawnLayeredArc(x, z, face, {
    radius = 2.6, arc = Math.PI * 0.65, outerColor = 0x56eeff, coreColor = 0xffffff,
    life = 0.24, y = 1.06, tiltX = 0.14, tiltZ = 0, sweep = 3.8, startYaw = -0.35, sparkCount = 6,
  } = {}) {
    const wrap = new T.Group();
    wrap.position.set(x, y, z);
    wrap.rotation.y = face;

    const tiltGroup = new T.Group();
    tiltGroup.rotation.set(tiltX, startYaw, tiltZ);
    wrap.add(tiltGroup);

    const outerGeo = new T.RingGeometry(radius * 0.38, radius * 1.06, 22, 1, -arc / 2, arc);
    outerGeo.rotateX(-Math.PI / 2);
    outerGeo.rotateY(-Math.PI / 2);
    const outerMat = new T.MeshBasicMaterial({
      color: outerColor,
      transparent: true,
      opacity: 0.88,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const outerMesh = new T.Mesh(outerGeo, outerMat);

    const coreGeo = new T.RingGeometry(radius * 0.78, radius * 1.1, 22, 1, -arc * 0.44, arc * 0.88);
    coreGeo.rotateX(-Math.PI / 2);
    coreGeo.rotateY(-Math.PI / 2);
    const coreMat = new T.MeshBasicMaterial({
      color: coreColor,
      transparent: true,
      opacity: 0.98,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const coreMesh = new T.Mesh(coreGeo, coreMat);
    coreMesh.position.y = 0.03;

    tiltGroup.add(outerMesh, coreMesh);

    if (sparkCount > 0) {
      for (let i = 0; i < sparkCount; i++) {
        const a = face + (-arc * 0.46 + (i / Math.max(1, sparkCount - 1)) * arc * 0.92);
        const rr = radius * (0.72 + Math.random() * 0.3);
        const sx = x + Math.sin(a) * rr;
        const sz = z + Math.cos(a) * rr;
        spawnParticles(sx, y + (Math.random() - 0.5) * 0.25, sz, 1, i % 2 === 0 ? outerColor : coreColor, {
          speed: 2.2, up: 1.6, gravity: 5, life: 0.26, scale: 0.95,
          dirX: Math.sin(a), dirZ: Math.cos(a), dirBoost: 2.4,
        });
      }
    }

    pushFx(wrap, life, (u, dt) => {
      tiltGroup.rotation.y += sweep * dt;
      const sc = 0.84 + (1 - (1 - u) * (1 - u)) * 0.26;
      tiltGroup.scale.set(sc, 1, sc);
      outerMat.opacity = 0.9 * (1 - u);
      coreMat.opacity = Math.max(0, 0.98 * (1 - u * 1.25));
    });
  }

  function spawnBoxerJab(x, z, face, sideSign, { combo = false, isMe = true } = {}) {
    const len = combo ? 2.55 : 2.05;
    const outerColor = combo ? 0xffd238 : (isMe ? 0x56f5d6 : 0xff9466);
    const coreColor = combo ? 0xfffff0 : 0xffffff;
    const latOffset = sideSign * 0.26;
    const rx = Math.cos(face) * latOffset;
    const rz = -Math.sin(face) * latOffset;
    const ox = x + rx;
    const oz = z + rz;

    const wrap = new T.Group();
    wrap.position.set(ox, 1.05, oz);
    wrap.rotation.y = face;

    const outerMat = new T.MeshBasicMaterial({
      color: outerColor,
      transparent: true,
      opacity: combo ? 0.92 : 0.78,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const coreMat = new T.MeshBasicMaterial({
      color: coreColor,
      transparent: true,
      opacity: 0.98,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });

    const outerCone = new T.Mesh(coneFwdUnitGeo, outerMat);
    outerCone.scale.set(combo ? 0.95 : 0.58, combo ? 0.95 : 0.58, len);
    outerCone.position.z = len * 0.56;

    const coreCone = new T.Mesh(coneFwdUnitGeo, coreMat);
    coreCone.scale.set(combo ? 0.45 : 0.26, combo ? 0.45 : 0.26, len * 0.92);
    coreCone.position.z = len * 0.58;

    const s1 = new T.Mesh(streakUnitGeo, coreMat);
    s1.scale.set(combo ? 1.4 : 0.85, combo ? 1.4 : 0.85, len * 0.85);
    s1.position.set(-0.22, 0.12, len * 0.48);
    const s2 = new T.Mesh(streakUnitGeo, coreMat);
    s2.scale.set(combo ? 1.4 : 0.85, combo ? 1.4 : 0.85, len * 0.78);
    s2.position.set(0.22, -0.1, len * 0.44);

    wrap.add(outerCone, coreCone, s1, s2);
    const dur = combo ? 0.26 : 0.16;
    pushFx(wrap, dur, u => {
      const e = 1 - (1 - u) * (1 - u);
      wrap.scale.set(1 + e * 0.25, 1 + e * 0.25, 0.75 + e * 0.45);
      outerMat.opacity = (combo ? 0.95 : 0.82) * (1 - u);
      coreMat.opacity = Math.max(0, 0.98 * (1 - u * 1.25));
    });

    const tipX = ox + Math.sin(face) * (len * 0.78);
    const tipZ = oz + Math.cos(face) * (len * 0.78);
    if (combo) {
      spawnVerticalRing(ox + Math.sin(face) * 1.1, 1.05, oz + Math.cos(face) * 1.1, face, 0xffe45c, {
        startScale: 0.3, endScale: 2.0, life: 0.26, opacity: 0.95, forwardSpeed: 4.5,
      });
      spawnImpactBurst(tipX, 1.08, tipZ, 0xffd238, { scale: 1.55, life: 0.22 });
    } else {
      spawnVerticalRing(ox + Math.sin(face) * 0.95, 1.05, oz + Math.cos(face) * 0.95, face, outerColor, {
        startScale: 0.22, endScale: 0.95, life: 0.15, opacity: 0.65, forwardSpeed: 3.0,
      });
    }
  }

  function spawnSwordThrust(x, z, face, { length = 3.75, outerColor = 0xffa61a, ringColor = 0xffe87a } = {}) {
    const len = length;
    const wrap = new T.Group();
    wrap.position.set(x, 1.06, z);
    wrap.rotation.y = face;

    const outerMat = new T.MeshBasicMaterial({
      color: outerColor,
      transparent: true,
      opacity: 0.9,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const coreMat = new T.MeshBasicMaterial({
      color: 0xfffff2,
      transparent: true,
      opacity: 1,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });

    const outerBeam = new T.Mesh(coneFwdUnitGeo, outerMat);
    outerBeam.scale.set(0.95, 0.95, len);
    outerBeam.position.z = len * 0.54;

    const coreBeam = new T.Mesh(coneFwdUnitGeo, coreMat);
    coreBeam.scale.set(0.38, 0.38, len * 1.04);
    coreBeam.position.z = len * 0.56;

    // Ground flash line under the thrust
    const gMat = new T.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.65,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const gPlane = new T.Mesh(new T.PlaneGeometry(0.55, len), gMat);
    gPlane.rotation.x = -Math.PI / 2;
    gPlane.position.set(0, -0.96, len * 0.52);

    wrap.add(outerBeam, coreBeam, gPlane);
    pushFx(wrap, 0.28, u => {
      const e = 1 - (1 - u) * (1 - u);
      const shrinkW = Math.max(0.15, 1.12 - u * 0.85);
      outerBeam.scale.set(0.95 * shrinkW, 0.95 * shrinkW, len * (0.75 + e * 0.35));
      coreBeam.scale.set(0.38 * shrinkW, 0.38 * shrinkW, len * (0.78 + e * 0.35));
      outerMat.opacity = 0.95 * (1 - u);
      coreMat.opacity = Math.max(0, 1 - u * 1.2);
      gMat.opacity = 0.65 * (1 - u);
    });

    // Twin sonic boom rings along the piercing axis!
    const dx = Math.sin(face), dz = Math.cos(face);
    spawnVerticalRing(x + dx * 1.25, 1.06, z + dz * 1.25, face, ringColor, {
      startScale: 0.28, endScale: 1.55, life: 0.24, opacity: 0.92, forwardSpeed: 2.5,
    });
    spawnVerticalRing(x + dx * 2.55, 1.06, z + dz * 2.55, face, 0xffffff, {
      startScale: 0.22, endScale: 1.15, life: 0.22, opacity: 0.85, forwardSpeed: 3.5,
    });
    spawnParticles(x + dx * 1.8, 1.06, z + dz * 1.8, 10, ringColor, {
      speed: 2.4, up: 1.8, gravity: 5, life: 0.32, scale: 1.05,
      dirX: dx, dirZ: dz, dirBoost: 7.2,
    });
  }

  function spawnTaijiPalmWave(x, z, face) {
    // Thái Cực Chưởng: spinning Yin-Yang ground sigil + opposing ink-black & bright-ivory arcs + crimson unblockable shockwave!
    const discMat = new T.MeshBasicMaterial({
      map: taijiSigilTex,
      transparent: true,
      opacity: 0.96,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const dx = Math.sin(face), dz = Math.cos(face);
    const cx = x + dx * 1.25, cz = z + dz * 1.25;
    const disc = new T.Mesh(new T.PlaneGeometry(3.6, 3.6), discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(cx, 0.14, cz);
    pushFx(disc, 0.56, (u, dt) => {
      disc.rotation.z -= dt * 7.5;
      const sc = 0.72 + (1 - (1 - u) * (1 - u)) * 0.78;
      disc.scale.setScalar(sc);
      discMat.opacity = 0.96 * (1 - u);
    });

    // Twin Yin-Yang sweeping crescents (ink black & radiant ivory-gold)
    spawnLayeredArc(x, z, face, {
      radius: 2.75, arc: (110 * Math.PI) / 180,
      outerColor: 0x161c22, coreColor: 0xfff8dc,
      life: 0.36, y: 1.12, tiltX: 0.12, tiltZ: 0.16, sweep: 4.2, startYaw: -0.32, sparkCount: 10,
    });
    spawnLayeredArc(x, z, face, {
      radius: 2.45, arc: (106 * Math.PI) / 180,
      outerColor: 0xff3b22, coreColor: 0xffe478,
      life: 0.32, y: 0.92, tiltX: -0.14, tiltZ: -0.18, sweep: -4.2, startYaw: 0.32, sparkCount: 8,
    });
    spawnVerticalRing(cx, 1.08, cz, face, 0xfff4d0, {
      startScale: 0.45, endScale: 2.4, life: 0.34, opacity: 0.95, forwardSpeed: 5.5,
    });
    spawnShockRing(cx, cz, 0xff3622, { startScale: 0.5, endScale: 3.8, life: 0.38, opacity: 0.92 });
    spawnParticles(cx, 1.05, cz, 16, 0xfff6dc, {
      speed: 5.6, up: 3.4, gravity: 5, life: 0.45, scale: 1.15, dirX: dx, dirZ: dz, dirBoost: 6.2,
    });
    spawnParticles(cx, 1.0, cz, 12, 0x1a2228, {
      speed: 5.2, up: 3.0, gravity: 5, life: 0.42, scale: 1.1, dirX: dx, dirZ: dz, dirBoost: 5.2,
    });
    addShake(0.42);
  }

  function spawnSwapRing(x, z) {
    spawnShockRing(x, z, 0x56f5d8, {
      startScale: 0.35, endScale: 2.1, life: 0.24, opacity: 0.92,
    });
    spawnParticles(x, 0.95, z, 8, 0x8efcf0, { speed: 4.2, up: 2.8, gravity: 6, life: 0.28, scale: 0.85 });
  }

  function spawnWrestlerPushWave(x, z, face) {
    spawnLayeredArc(x, z, face, {
      radius: 2.05, arc: (86 * Math.PI) / 180,
      outerColor: 0xffc65c, coreColor: 0xfff6d4,
      life: 0.22, y: 1.0, tiltX: 0.08, sweep: 0.8, startYaw: -0.06, sparkCount: 5,
    });
    const dx = Math.sin(face), dz = Math.cos(face);
    spawnVerticalRing(x + dx * 0.85, 1.0, z + dz * 0.85, face, 0xffd67a, {
      startScale: 0.4, endScale: 1.5, life: 0.22, opacity: 0.82, forwardSpeed: 5.2,
    });
    spawnParticles(x + dx * 0.9, 0.25, z + dz * 0.9, 6, 0xdfc89c, {
      speed: 3.0, up: 1.4, gravity: 7, life: 0.3, scale: 1.0,
      dirX: dx, dirZ: dz, dirBoost: 4.5,
    });
  }

  function spawnWrestlerGrabClaws(x, z, face) {
    // Twin fiery orange-gold crescent arms clapping inward!
    for (const dir of [-1, 1]) {
      spawnLayeredArc(x, z, face + dir * 0.52, {
        radius: 2.2, arc: Math.PI * 0.42,
        outerColor: 0xff5a22, coreColor: 0xffe066,
        life: 0.26, y: 1.02, tiltX: dir * 0.16, tiltZ: dir * 0.22,
        sweep: -dir * 3.6, startYaw: 0, sparkCount: 4,
      });
    }
    const dx = Math.sin(face), dz = Math.cos(face);
    spawnShockRing(x + dx * 1.0, z + dz * 1.0, 0xff6e28, { startScale: 0.35, endScale: 2.2, life: 0.26, opacity: 0.8 });
  }

  function spawnParryCrossFlash(x, z, gold = false) {
    const group = new T.Group();
    group.position.set(x, 1.18, z);
    const flareScale = gold ? 1.38 : 1.0;
    const mat = new T.MeshBasicMaterial({
      color: gold ? 0xffd028 : 0xfff27a,
      transparent: true,
      opacity: 1,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const coreMat = new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    for (const ang of [Math.PI / 4, -Math.PI / 4]) {
      const b1 = new T.Mesh(flareDiamondGeo, mat);
      b1.scale.set(3.8 * flareScale, 1.5 * flareScale, 1);
      b1.rotation.z = ang;
      const b2 = new T.Mesh(flareDiamondGeo, mat);
      b2.scale.set(3.8 * flareScale, 1.5 * flareScale, 1);
      b2.rotation.y = Math.PI / 2;
      b2.rotation.z = ang;
      group.add(b1, b2);
    }
    const core = new T.Mesh(sphereUnitGeo, coreMat);
    core.scale.setScalar(0.95 * flareScale);
    group.add(core);

    pushFx(group, gold ? 0.42 : 0.32, u => {
      const s = u < 0.2 ? 0.55 + (u / 0.2) * 0.75 : 1.3 - ((u - 0.2) / 0.8) * 0.35;
      group.scale.setScalar(s);
      group.rotation.y += 0.06;
      mat.opacity = 1 - u;
      coreMat.opacity = Math.max(0, 1 - u * 1.5);
    });
    spawnVerticalPillar(x, z, gold ? 0xffc824 : 0xffe86b, {
      radius: gold ? 1.45 : 1.15, height: gold ? 6.4 : 5.4, life: gold ? 0.44 : 0.36, opacity: gold ? 0.78 : 0.65,
    });
  }

  function spawnWhipLash(x, z, face, { length = 4.2, outerColor = 0xc978ff, coreColor = 0xfff4ff, life = 0.24 } = {}) {
    const group = new T.Group();
    group.position.set(x, 1.06, z);
    group.rotation.y = face;
    const matOut = new T.MeshBasicMaterial({
      color: outerColor, transparent: true, opacity: 0.92, depthWrite: false, blending: T.AdditiveBlending,
    });
    const matCore = new T.MeshBasicMaterial({
      color: coreColor, transparent: true, opacity: 0.98, depthWrite: false, blending: T.AdditiveBlending,
    });
    const segs = [];
    const count = 8;
    const step = length / count;
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(streakUnitGeo, i % 2 === 0 ? matOut : matCore);
      m.scale.set(1.35, 1.15, step * 1.18);
      m.position.set(Math.sin(i * 0.95) * 0.22, Math.cos(i * 0.7) * 0.08, (i + 0.5) * step);
      group.add(m);
      segs.push(m);
    }
    const tipFlash = new T.Mesh(sphereUnitGeo, matCore);
    tipFlash.scale.setScalar(0.55);
    tipFlash.position.z = length;
    group.add(tipFlash);
    pushFx(group, life, u => {
      for (let i = 0; i < segs.length; i++) {
        const wave = Math.sin(i * 1.1 - u * 16) * (0.28 * (1 - u * 0.7));
        segs[i].position.x = wave;
        segs[i].scale.x = 1.35 * (1 - u * 0.55);
      }
      tipFlash.scale.setScalar(0.55 + u * 0.65);
      matOut.opacity = 0.92 * (1 - u);
      matCore.opacity = Math.max(0, 0.98 * (1 - u * 1.25));
    });
    const dx = Math.sin(face), dz = Math.cos(face);
    spawnParticles(x + dx * length * 0.85, 1.06, z + dz * length * 0.85, 8, outerColor, {
      speed: 4.2, up: 2.2, gravity: 5, life: 0.28, scale: 0.95,
    });
  }

  function spawnWhipPull(fromX, fromZ, toX, toZ) {
    // Dây roi vàng quấn quanh đối thủ và giật ngược về phía người ra đòn!
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const len = Math.max(0.6, Math.hypot(dx, dz));
    const ang = Math.atan2(dx, dz);
    const wrap = new T.Group();
    wrap.position.set(fromX, 1.02, fromZ);
    wrap.rotation.y = ang;
    const ropeMat = new T.MeshBasicMaterial({
      color: 0xffd244, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending,
    });
    const coilMat = new T.MeshBasicMaterial({
      color: 0xd078ff, transparent: true, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending,
    });
    const beam = new T.Mesh(streakUnitGeo, ropeMat);
    beam.scale.set(1.5, 1.5, len);
    beam.position.z = len * 0.5;
    const coilA = new T.Mesh(new T.TorusGeometry(0.62, 0.055, 6, 18), coilMat);
    coilA.rotation.x = Math.PI / 2 + 0.25;
    coilA.position.z = len;
    const coilB = new T.Mesh(new T.TorusGeometry(0.56, 0.05, 6, 18), ropeMat);
    coilB.rotation.x = Math.PI / 2 - 0.28;
    coilB.position.set(0, 0.22, len);
    wrap.add(beam, coilA, coilB);
    pushFx(wrap, 0.36, u => {
      const pullFrac = Math.max(0.18, 1 - u * 0.72);
      beam.scale.z = len * pullFrac;
      beam.position.z = len * pullFrac * 0.5;
      coilA.position.z = len * pullFrac;
      coilB.position.z = len * pullFrac;
      coilA.rotation.z = u * 10;
      coilB.rotation.z = -u * 12;
      ropeMat.opacity = 0.95 * (1 - u);
      coilMat.opacity = 0.9 * (1 - u);
    });
    spawnShockRing(toX, toZ, 0xd884ff, { startScale: 1.5, endScale: 0.25, life: 0.3, opacity: 0.92 });
    spawnParticles(toX, 0.4, toZ, 12, 0xffe066, {
      speed: 3.4, up: 1.8, gravity: 7, life: 0.34, scale: 1.0,
      dirX: -dx / len, dirZ: -dz / len, dirBoost: 5.2,
    });
  }

  function spawnClawSlash(x, z, face, dir = 1, { outerColor = 0x52f8dc, coreColor = 0xffffff, radius = 2.05, life = 0.2 } = {}) {
    // 3 vệt cào móng vuốt song song cực sắc bén!
    for (const offsetY of [-0.22, 0, 0.22]) {
      spawnLayeredArc(x, z, face, {
        radius: radius + (offsetY === 0 ? 0.12 : 0),
        arc: (96 * Math.PI) / 180,
        outerColor,
        coreColor,
        life,
        y: 1.06 + offsetY,
        tiltX: dir * 0.36,
        tiltZ: dir * 0.42,
        sweep: dir * 7.6,
        startYaw: -dir * 0.52,
        sparkCount: offsetY === 0 ? 6 : 2,
      });
    }
  }

  function spawnHammerSlam(x, z, face, { radius = 3.2, isRed = false } = {}) {
    // Sóng chấn đất tròn nhiều lớp của Đại Chuỳ (Thái Sơn Áp Đỉnh / Thiên Cân Trụy)
    const dx = Math.sin(face), dz = Math.cos(face);
    const cx = isRed ? x + dx * 1.15 : x;
    const cz = isRed ? z + dz * 1.15 : z;
    const mainCol = isRed ? 0xff3b1f : 0xffb224;
    const subCol = isRed ? 0xff9830 : 0xffe87a;
    spawnShockRing(cx, cz, mainCol, { startScale: 0.4, endScale: radius * 1.15, life: 0.44, opacity: 0.98, y: 0.14 });
    spawnShockRing(cx, cz, subCol, { startScale: 0.3, endScale: radius * 0.85, life: 0.36, opacity: 0.92, y: 0.24 });
    spawnShockRing(cx, cz, 0xffffff, { startScale: 0.25, endScale: radius * 0.55, life: 0.24, opacity: 0.9, y: 0.3 });
    spawnVerticalPillar(cx, cz, mainCol, { radius: isRed ? 1.1 : 1.35, height: isRed ? 5.6 : 4.6, life: 0.4, opacity: 0.65 });
    spawnParticles(cx, 0.35, cz, 22, 0xd8be8c, { speed: 7.2, up: 5.5, gravity: 14, life: 0.54, scale: 1.35 });
    spawnParticles(cx, 0.5, cz, 14, subCol, { speed: 6.2, up: 4.6, gravity: 10, life: 0.44, scale: 1.15 });
    addShake(isRed ? 0.68 : 0.58);
  }

  function spawnShotBurst(x, z, face, heavy, { skill = false, weapon = 'archer', n = 1 } = {}) {
    if (weapon === 'sword' && skill) {
      // Kiếm Khí release slash burst!
      spawnLayeredArc(x, z, face, {
        radius: 3.1, arc: (118 * Math.PI) / 180,
        outerColor: 0x38f2cf, coreColor: 0xfff6b8,
        life: 0.3, y: 1.08, tiltX: 0.08, tiltZ: -0.1, sweep: 5.5, startYaw: -0.45, sparkCount: 12,
      });
      const dx = Math.sin(face), dz = Math.cos(face);
      spawnVerticalRing(x + dx * 1.1, 1.08, z + dz * 1.1, face, 0x62f8dc, {
        startScale: 0.38, endScale: 2.1, life: 0.28, opacity: 0.92, forwardSpeed: 6.0,
      });
      spawnParticles(x + dx * 1.1, 1.05, z + dz * 1.1, 12, 0xffe87a, {
        speed: 4.5, up: 2.2, gravity: 4, life: 0.34, scale: 1.05, dirX: dx, dirZ: dz, dirBoost: 8.0,
      });
      return;
    }

    if (weapon === 'quat') {
      // THIẾT PHIẾN — Phiến Phong: quạt phẩy rộng bung 5 lưỡi gió ngọc lục bảo!
      spawnLayeredArc(x, z, face, {
        radius: 2.75, arc: (132 * Math.PI) / 180,
        outerColor: 0x4ef5c8, coreColor: 0xeafff8,
        life: 0.28, y: 1.06, tiltX: 0.06, tiltZ: -0.08, sweep: 6.2, startYaw: -0.5, sparkCount: 12,
      });
      const dx = Math.sin(face), dz = Math.cos(face);
      spawnVerticalRing(x + dx * 0.95, 1.05, z + dz * 0.95, face, 0x7efce0, {
        startScale: 0.35, endScale: 2.05, life: 0.26, opacity: 0.9, forwardSpeed: 5.8,
      });
      spawnParticles(x + dx * 0.95, 1.05, z + dz * 0.95, 14, 0x9efcf0, {
        speed: 4.8, up: 2.0, gravity: 3.5, life: 0.32, scale: 1.0, dirX: dx, dirZ: dz, dirBoost: 7.2,
      });
      return;
    }

    if (weapon === 'tieu') {
      // PHI TIÊU: chớp sáng sắc gọn theo 1 / 2 / 7 mũi xoè!
      const shots = Math.max(1, n || (skill ? 7 : heavy ? 2 : 1));
      const spreadDeg = skill ? 10 : heavy ? 6 : 0;
      const spreadRad = (spreadDeg * Math.PI) / 180;
      const col = skill ? 0xff78c8 : heavy ? 0xffb834 : 0xc2a8ff;
      const dx0 = Math.sin(face), dz0 = Math.cos(face);
      spawnVerticalRing(x + dx0 * 0.8, 1.08, z + dz0 * 0.8, face, col, {
        startScale: 0.2, endScale: skill ? 1.8 : heavy ? 1.3 : 0.9, life: 0.22, opacity: 0.9, forwardSpeed: 4.2,
      });
      for (let i = 0; i < shots; i++) {
        const ang = face + (shots > 1 ? (i - (shots - 1) / 2) * spreadRad : 0);
        const dx = Math.sin(ang), dz = Math.cos(ang);
        const len = skill ? 5.2 : heavy ? 6.5 : 4.5;
        const wrap = new T.Group();
        wrap.position.set(x + dx * 0.75, 1.08, z + dz * 0.75);
        wrap.rotation.y = ang;
        const tMat = new T.MeshBasicMaterial({
          color: col, transparent: true, opacity: 0.82, depthWrite: false, blending: T.AdditiveBlending,
        });
        const tr = new T.Mesh(streakUnitGeo, tMat);
        tr.scale.set(skill ? 1.0 : 1.25, skill ? 1.0 : 1.25, len);
        tr.position.z = len * 0.5;
        wrap.add(tr);
        pushFx(wrap, 0.16, u => {
          tMat.opacity = 0.82 * (1 - u);
          tr.scale.x = (skill ? 1.0 : 1.25) * (1 - u * 0.75);
        });
      }
      spawnParticles(x + dx0 * 0.85, 1.08, z + dz0 * 0.85, skill ? 14 : heavy ? 9 : 5, col, {
        speed: 4.2, up: 1.8, gravity: 5, life: 0.24, scale: 0.85, dirX: dx0, dirZ: dz0, dirBoost: 5.5,
      });
      return;
    }

    const shots = skill && n > 1 ? n : 1;
    const spreadRad = (14 * Math.PI) / 180;
    for (let i = 0; i < shots; i++) {
      const ang = face + (shots > 1 ? (i - (shots - 1) / 2) * spreadRad : 0);
      const dx = Math.sin(ang), dz = Math.cos(ang);
      const bx = x + dx * 0.85;
      const bz = z + dz * 0.85;
      const color = heavy ? 0xff9824 : skill ? 0x52f8d4 : 0x9ef4ff;
      const coreColor = heavy || skill ? 0xfff4a8 : 0xffffff;

      if (i === Math.floor(shots / 2)) {
        spawnVerticalRing(bx, 1.06, bz, ang, color, {
          startScale: 0.22, endScale: heavy ? 1.75 : skill ? 1.45 : 0.95, life: heavy ? 0.26 : 0.19, opacity: 0.92, forwardSpeed: heavy ? 4.5 : 3.2,
        });
        if (heavy) {
          spawnVerticalRing(bx + dx * 0.7, 1.06, bz + dz * 0.7, ang, 0xffe46b, {
            startScale: 0.25, endScale: 1.25, life: 0.22, opacity: 0.88, forwardSpeed: 7.5,
          });
        }
      }

      const len = heavy ? 11.5 : skill ? 8.2 : 5.8;
      const wrap = new T.Group();
      wrap.position.set(bx, 1.05, bz);
      wrap.rotation.y = ang;
      const tMat = new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: heavy ? 0.88 : skill ? 0.8 : 0.72,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      });
      const cMat = new T.MeshBasicMaterial({
        color: coreColor,
        transparent: true,
        opacity: 0.95,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      });
      const tracer = new T.Mesh(streakUnitGeo, tMat);
      tracer.scale.set(heavy ? 2.6 : skill ? 1.8 : 1.35, heavy ? 2.6 : skill ? 1.8 : 1.35, len);
      tracer.position.z = len * 0.5;
      const tracerCore = new T.Mesh(streakUnitGeo, cMat);
      tracerCore.scale.set(heavy ? 1.1 : 0.75, heavy ? 1.1 : 0.75, len * 0.95);
      tracerCore.position.z = len * 0.5;
      wrap.add(tracer, tracerCore);

      pushFx(wrap, heavy ? 0.26 : skill ? 0.22 : 0.17, u => {
        const shrink = Math.max(0.1, 1 - u * 0.85);
        tracer.scale.x = (heavy ? 2.6 : skill ? 1.8 : 1.35) * shrink;
        tracer.scale.y = (heavy ? 2.6 : skill ? 1.8 : 1.35) * shrink;
        tracerCore.scale.x = (heavy ? 1.1 : 0.75) * shrink;
        tracerCore.scale.y = (heavy ? 1.1 : 0.75) * shrink;
        tMat.opacity = (heavy ? 0.88 : 0.75) * (1 - u);
        cMat.opacity = Math.max(0, 0.95 * (1 - u * 1.3));
      });

      if (i === Math.floor(shots / 2)) {
        spawnParticles(bx, 1.08, bz, heavy ? 14 : skill ? 12 : 6, heavy ? 0xffb336 : skill ? 0x7efce0 : 0xd8f8ff, {
          speed: heavy ? 4.8 : 3.6, up: 1.8, gravity: 6, life: heavy ? 0.32 : 0.24, scale: heavy ? 1.15 : 0.9,
          dirX: dx, dirZ: dz, dirBoost: heavy ? 7.5 : 4.8,
        });
      }
    }
  }

  function spawnMoveReleaseVfx(rig, moveKind, { combo = false, isThrow = false, weapon = null } = {}) {
    if (!rig) return;
    const face = rig.tface ?? rig.face;
    const x = rig.x;
    const z = rig.z;
    const mk = moveKind || 'light';
    const wId = weapon || rig.weapon || rig.style;

    if (mk === 'art') {
      spawnTaijiPalmWave(x, z, face);
      return;
    }

    if (mk === 'kick') {
      // Archer close-range Đá đẩy!
      spawnLayeredArc(x, z, face, {
        radius: 2.15, arc: (96 * Math.PI) / 180,
        outerColor: 0x56f5d8, coreColor: 0xffffff,
        life: 0.22, y: 0.78, tiltX: -0.22, tiltZ: 0.18, sweep: 4.5, startYaw: -0.35, sparkCount: 6,
      });
      const dx = Math.sin(face), dz = Math.cos(face);
      spawnVerticalRing(x + dx * 0.9, 0.85, z + dz * 0.9, face, 0x9efcf0, {
        startScale: 0.35, endScale: 1.55, life: 0.22, opacity: 0.85, forwardSpeed: 6.5,
      });
      spawnParticles(x + dx * 0.8, 0.22, z + dz * 0.8, 7, 0xd8ece4, {
        speed: 3.2, up: 1.8, gravity: 7, life: 0.3, scale: 1.0, dirX: dx, dirZ: dz, dirBoost: 4.5,
      });
      return;
    }

    if (wId === 'dao') {
      // SONG ĐAO: rapid twin curved-blade slashes, 360° Xoáy đao, and 4-hit Loạn Hoa Trảm!
      if (mk === 'skill') {
        rig.jabAlt *= -1;
        const dir = rig.jabAlt;
        spawnLayeredArc(x, z, face, {
          radius: 2.35, arc: (124 * Math.PI) / 180,
          outerColor: dir > 0 ? 0xff3b52 : 0x202a32, coreColor: 0xffe478,
          life: 0.26, y: 1.08, tiltX: dir * 0.28, tiltZ: dir * 0.34,
          sweep: dir * 6.8, startYaw: -dir * 0.5, sparkCount: 9,
        });
        spawnLayeredArc(x, z, face, {
          radius: 2.15, arc: (110 * Math.PI) / 180,
          outerColor: 0xff9238, coreColor: 0xffffff,
          life: 0.22, y: 0.96, tiltX: -dir * 0.22, tiltZ: -dir * 0.28,
          sweep: -dir * 6.0, startYaw: dir * 0.4, sparkCount: 6,
        });
      } else if (mk === 'heavy') {
        // Xoáy đao (360° full spin!)
        spawnLayeredArc(x, z, face, {
          radius: 2.55, arc: Math.PI * 1.96,
          outerColor: 0xffa624, coreColor: 0xfff8cc,
          life: 0.32, y: 1.05, tiltX: 0.08, tiltZ: 0.08, sweep: 9.2, startYaw: 0, sparkCount: 14,
        });
        spawnLayeredArc(x, z, face, {
          radius: 2.15, arc: Math.PI * 1.85,
          outerColor: 0x1a262c, coreColor: 0xff6e38,
          life: 0.26, y: 0.88, tiltX: -0.08, tiltZ: -0.08, sweep: -8.5, startYaw: 1.2, sparkCount: 8,
        });
        spawnShockRing(x, z, 0xffb834, { startScale: 0.45, endScale: 2.7, life: 0.28, opacity: 0.85 });
      } else {
        rig.jabAlt *= -1;
        const dir = rig.jabAlt;
        spawnLayeredArc(x, z, face, {
          radius: combo ? 2.5 : 2.2, arc: (combo ? 128 : 108) * (Math.PI / 180),
          outerColor: combo ? 0xffc828 : (rig.isMe ? 0x3ef0d8 : 0xff7a52), coreColor: 0xffffff,
          life: combo ? 0.26 : 0.19, y: 1.05, tiltX: dir * 0.22, tiltZ: dir * 0.26,
          sweep: dir * 6.4, startYaw: -dir * 0.46, sparkCount: combo ? 10 : 6,
        });
        if (combo) {
          spawnLayeredArc(x, z, face, {
            radius: 2.4, arc: (120 * Math.PI) / 180,
            outerColor: 0xff5a28, coreColor: 0xfff4a8,
            life: 0.24, y: 1.05, tiltX: -dir * 0.24, tiltZ: -dir * 0.26,
            sweep: -dir * 6.4, startYaw: dir * 0.46, sparkCount: 8,
          });
        }
      }
      return;
    }

    if (wId === 'spear') {
      // THƯƠNG: 3.4m Đâm thương, 200° Quét thương, 360° Hồi Mã Thương!
      if (mk === 'skill') {
        spawnLayeredArc(x, z, face, {
          radius: 3.65, arc: Math.PI * 1.98,
          outerColor: 0xff3b28, coreColor: 0xffe87a,
          life: 0.4, y: 1.06, tiltX: 0.06, tiltZ: 0.06, sweep: 10.2, startYaw: 0, sparkCount: 18,
        });
        spawnLayeredArc(x, z, face, {
          radius: 3.15, arc: Math.PI * 1.9,
          outerColor: 0x161d24, coreColor: 0xffffff,
          life: 0.34, y: 0.92, tiltX: -0.06, tiltZ: 0.08, sweep: -9.0, startYaw: 1.0, sparkCount: 10,
        });
        spawnShockRing(x, z, 0xffd23c, { startScale: 0.5, endScale: 4.1, life: 0.38, opacity: 0.94 });
        spawnShockRing(x, z, 0xff4228, { startScale: 0.4, endScale: 3.4, life: 0.3, opacity: 0.88, y: 0.22 });
        addShake(0.35);
      } else if (mk === 'heavy') {
        spawnLayeredArc(x, z, face, {
          radius: 3.35, arc: (206 * Math.PI) / 180,
          outerColor: 0xff9824, coreColor: 0xfff6c8,
          life: 0.3, y: 1.06, tiltX: 0.08, tiltZ: -0.1, sweep: 6.4, startYaw: -0.65, sparkCount: 12,
        });
        spawnShockRing(x, z, 0xffae34, { startScale: 0.4, endScale: 3.3, life: 0.28, opacity: 0.72 });
      } else {
        spawnSwordThrust(x, z, face, {
          length: 3.55,
          outerColor: combo ? 0xffc830 : (rig.isMe ? 0x4ef2d8 : 0xff7048),
          ringColor: combo ? 0xffe87a : 0xffd288,
        });
      }
      return;
    }

    if (wId === 'sword') {
      if (mk === 'heavy') {
        spawnSwordThrust(x, z, face);
      } else if (mk !== 'skill') {
        spawnLayeredArc(x, z, face, {
          radius: combo ? 3.15 : 2.95, arc: (116 * Math.PI) / 180,
          outerColor: combo ? 0xffd23c : (rig.isMe ? 0x52e8ff : 0xff8456), coreColor: 0xf4ffff,
          life: 0.24, y: 1.08, tiltX: 0.12, tiltZ: -0.14, sweep: 5.2, startYaw: -0.42, sparkCount: 8,
        });
      }
      return;
    }

    if (wId === 'boxer') {
      if (mk === 'skill') {
        // Liên Hoàn Quyền: rapid fiery golden rush punch cones!
        rig.jabAlt *= -1;
        spawnBoxerJab(x, z, face, rig.jabAlt, { combo: true, isMe: rig.isMe });
        spawnShockRing(x, z, 0xffb830, { startScale: 0.3, endScale: 2.0, life: 0.22, opacity: 0.72 });
      } else if (mk === 'heavy') {
        spawnLayeredArc(x, z, face, {
          radius: 2.55, arc: (98 * Math.PI) / 180,
          outerColor: 0xff5a16, coreColor: 0xfff08a,
          life: 0.28, y: 1.18, tiltX: -0.32, tiltZ: 0.24, sweep: 5.5, startYaw: -0.45, sparkCount: 10,
        });
        spawnShockRing(x, z, 0xff7b24, { startScale: 0.45, endScale: 2.35, life: 0.24, opacity: 0.78 });
      } else {
        rig.jabAlt *= -1;
        spawnBoxerJab(x, z, face, rig.jabAlt, { combo, isMe: rig.isMe });
      }
      return;
    }

    if (wId === 'con') {
      // CÔN: Điểm côn, Phong hoả luân (360°), Phong Ma Côn (3 vòng 360°)
      if (mk === 'skill') {
        spawnLayeredArc(x, z, face, {
          radius: 3.1, arc: Math.PI * 1.98,
          outerColor: 0xff6a1a, coreColor: 0xfff4a8,
          life: 0.3, y: 1.08, tiltX: 0.1, tiltZ: -0.08, sweep: 11.5, startYaw: elapsed * 4, sparkCount: 14,
        });
        spawnLayeredArc(x, z, face, {
          radius: 2.55, arc: Math.PI * 1.9,
          outerColor: 0xffc824, coreColor: 0xffffff,
          life: 0.24, y: 0.92, tiltX: -0.1, tiltZ: 0.1, sweep: -10.0, startYaw: elapsed * 4 + 1.4, sparkCount: 8,
        });
        spawnShockRing(x, z, 0xff8c24, { startScale: 0.4, endScale: 3.3, life: 0.28, opacity: 0.88 });
        addShake(0.26);
      } else if (mk === 'heavy') {
        spawnLayeredArc(x, z, face, {
          radius: 3.2, arc: Math.PI * 1.98,
          outerColor: 0xff9a24, coreColor: 0xfff6c8,
          life: 0.34, y: 1.06, tiltX: 0.08, tiltZ: 0.06, sweep: 9.8, startYaw: 0, sparkCount: 15,
        });
        spawnShockRing(x, z, 0xffb834, { startScale: 0.45, endScale: 3.4, life: 0.32, opacity: 0.88 });
        addShake(0.28);
      } else {
        spawnSwordThrust(x, z, face, {
          length: 3.35,
          outerColor: combo ? 0xffb830 : (rig.isMe ? 0x52e8c8 : 0xff7848),
          ringColor: 0xffe484,
        });
        spawnLayeredArc(x, z, face, {
          radius: 2.95, arc: (78 * Math.PI) / 180,
          outerColor: combo ? 0xffc830 : 0xffaa44, coreColor: 0xfff6dc,
          life: 0.2, y: 1.06, tiltX: 0.1, sweep: 4.8, startYaw: -0.35, sparkCount: 6,
        });
      }
      return;
    }

    if (wId === 'quat') {
      // THIẾT PHIẾN: Phiến chém, Điểm huyệt (hẹp choáng lâu), (skill là đòn bắn)
      if (mk === 'heavy') {
        spawnSwordThrust(x, z, face, {
          length: 2.75,
          outerColor: 0xffd23c,
          ringColor: 0x7efce0,
        });
        const dx = Math.sin(face), dz = Math.cos(face);
        spawnVerticalRing(x + dx * 1.5, 1.08, z + dz * 1.5, face, 0xffe878, {
          startScale: 0.3, endScale: 1.65, life: 0.28, opacity: 0.95, forwardSpeed: 3.5,
        });
      } else if (mk !== 'skill') {
        rig.jabAlt *= -1;
        const dir = rig.jabAlt;
        spawnLayeredArc(x, z, face, {
          radius: combo ? 2.55 : 2.3, arc: (108 * Math.PI) / 180,
          outerColor: combo ? 0x52f8d4 : (rig.isMe ? 0x62f2e8 : 0xff8868), coreColor: 0xffffff,
          life: 0.22, y: 1.08, tiltX: dir * 0.16, tiltZ: -dir * 0.22,
          sweep: dir * 6.0, startYaw: -dir * 0.45, sparkCount: combo ? 9 : 5,
        });
      }
      return;
    }

    if (wId === 'roi') {
      // NHUYỄN TIÊN: Quất roi (4m), Linh Xà Triền (kéo lại), Cuồng Xà Loạn Vũ (3 roi 140°)
      if (mk === 'skill') {
        rig.jabAlt *= -1;
        const dir = rig.jabAlt;
        spawnLayeredArc(x, z, face, {
          radius: 4.25, arc: (146 * Math.PI) / 180,
          outerColor: dir > 0 ? 0xc864ff : 0xffc834, coreColor: 0xfff8ff,
          life: 0.28, y: 1.08, tiltX: dir * 0.16, tiltZ: dir * 0.22,
          sweep: dir * 7.8, startYaw: -dir * 0.65, sparkCount: 12,
        });
        spawnWhipLash(x, z, face + dir * 0.35, { length: 4.2, outerColor: 0xd47aff, life: 0.22 });
      } else if (mk === 'heavy') {
        spawnWhipLash(x, z, face, { length: 4.35, outerColor: 0xffd244, coreColor: 0xfff6d4, life: 0.3 });
      } else {
        spawnWhipLash(x, z, face, {
          length: 4.05,
          outerColor: combo ? 0xffc844 : (rig.isMe ? 0xc27aff : 0xff7090),
          coreColor: 0xffffff,
          life: 0.22,
        });
      }
      return;
    }

    if (wId === 'chuy') {
      // ĐẠI CHUỲ: Nện chuỳ, Thái Sơn Áp Đỉnh (đòn đỏ), Thiên Cân Trụy (chấn tròn 3,2m)
      if (mk === 'skill') {
        spawnHammerSlam(x, z, face, { radius: 3.35, isRed: false });
      } else if (mk === 'heavy') {
        spawnHammerSlam(x, z, face, { radius: 3.0, isRed: true });
      } else {
        spawnLayeredArc(x, z, face, {
          radius: 2.6, arc: (98 * Math.PI) / 180,
          outerColor: combo ? 0xff7824 : 0xffb238, coreColor: 0xfff4c8,
          life: 0.26, y: 1.02, tiltX: 0.24, tiltZ: -0.18, sweep: 5.0, startYaw: -0.45, sparkCount: 10,
        });
        const dx = Math.sin(face), dz = Math.cos(face);
        spawnShockRing(x + dx * 1.1, z + dz * 1.1, 0xffaa38, { startScale: 0.35, endScale: 2.2, life: 0.24, opacity: 0.78 });
      }
      return;
    }

    if (wId === 'trao') {
      // ƯNG TRẢO: chuỗi 5 cú cào, Ưng kích (vồ), Ưng Trảo Toái Cốt (5 nhát cào)
      if (mk === 'skill') {
        rig.jabAlt *= -1;
        spawnClawSlash(x, z, face, rig.jabAlt, {
          outerColor: rig.jabAlt > 0 ? 0xff5238 : 0xffd23c, coreColor: 0xffffff, radius: 2.15, life: 0.18,
        });
      } else if (mk === 'heavy') {
        spawnClawSlash(x, z, face, 1, { outerColor: 0xff9a24, coreColor: 0xfff6c0, radius: 2.25, life: 0.26 });
        spawnClawSlash(x, z, face, -1, { outerColor: 0xffd23c, coreColor: 0xffffff, radius: 2.15, life: 0.24 });
        spawnShockRing(x, z, 0xffb834, { startScale: 0.35, endScale: 2.4, life: 0.24, opacity: 0.85 });
      } else {
        rig.jabAlt *= -1;
        spawnClawSlash(x, z, face, rig.jabAlt, {
          outerColor: combo ? 0xff5a28 : (rig.isMe ? 0x4ef5d2 : 0xff7852),
          coreColor: combo ? 0xffe87a : 0xffffff,
          radius: combo ? 2.2 : 1.9,
          life: combo ? 0.24 : 0.17,
        });
      }
      return;
    }

    if (wId === 'wrestler') {
      if (mk === 'skill') {
        // Thiết Sơn Kháo: armored shoulder ram shockwave!
        const dx = Math.sin(face), dz = Math.cos(face);
        spawnLayeredArc(x, z, face, {
          radius: 2.45, arc: (102 * Math.PI) / 180,
          outerColor: 0xffb224, coreColor: 0xfff6cc,
          life: 0.3, y: 1.05, tiltX: 0.1, sweep: 2.0, startYaw: -0.12, sparkCount: 12,
        });
        spawnVerticalRing(x + dx * 1.1, 1.05, z + dz * 1.1, face, 0xffd244, {
          startScale: 0.45, endScale: 2.25, life: 0.3, opacity: 0.94, forwardSpeed: 6.5,
        });
        spawnShockRing(x + dx * 0.9, z + dz * 0.9, 0xff9a28, { startScale: 0.45, endScale: 3.1, life: 0.34, opacity: 0.88 });
        spawnParticles(x + dx * 1.0, 0.35, z + dz * 1.0, 14, 0xe8c488, {
          speed: 5.2, up: 3.4, gravity: 10, life: 0.44, scale: 1.25, dirX: dx, dirZ: dz, dirBoost: 6.0,
        });
      } else if (mk === 'heavy') {
        spawnWrestlerGrabClaws(x, z, face);
      } else {
        spawnWrestlerPushWave(x, z, face);
      }
      return;
    }
  }

  function spawnDodgeGhost(rig) {
    const g = new T.Group();
    g.position.set(rig.x, 0, rig.z);
    g.rotation.y = rig.face;
    const gMat = new T.MeshBasicMaterial({
      color: rig.isMe ? 0x5af8dc : 0xff9470,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const torso = new T.Mesh(new T.BoxGeometry(0.48, 0.72, 0.32), gMat);
    torso.position.y = 0.9;
    const head = new T.Mesh(new T.SphereGeometry(0.23, 8, 6), gMat);
    head.position.y = 1.48;
    const armGeo = new T.BoxGeometry(0.14, 0.5, 0.14);
    const aL = new T.Mesh(armGeo, gMat);
    aL.position.set(-0.34, 0.95, -0.1);
    const aR = new T.Mesh(armGeo, gMat);
    aR.position.set(0.34, 0.95, -0.1);
    const legGeo = new T.BoxGeometry(0.16, 0.56, 0.16);
    const lL = new T.Mesh(legGeo, gMat);
    lL.position.set(-0.14, 0.3, 0.06);
    const lR = new T.Mesh(legGeo, gMat);
    lR.position.set(0.14, 0.3, -0.06);
    g.add(torso, head, aL, aR, lL, lR);
    pushFx(g, 0.28, u => {
      gMat.opacity = 0.44 * (1 - u);
    });
  }

  function spawnDodgeBurst(x, z, face, isMe) {
    const color = isMe ? 0x72f8e0 : 0xffaa84;
    spawnShockRing(x, z, color, { startScale: 0.35, endScale: 2.0, life: 0.24, opacity: 0.75 });
    spawnVerticalRing(x, 0.9, z, face, color, { startScale: 0.35, endScale: 1.45, life: 0.22, opacity: 0.75 });
    // Twin horizontal dash speed streaks
    const wrap = new T.Group();
    wrap.position.set(x, 0.85, z);
    wrap.rotation.y = face;
    const mat = new T.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: 0.78, depthWrite: false, blending: T.AdditiveBlending });
    for (const sx of [-0.45, 0.45]) {
      const st = new T.Mesh(streakUnitGeo, mat);
      st.scale.set(0.75, 0.75, 2.2);
      st.position.set(sx, sx > 0 ? 0.15 : -0.15, 0);
      wrap.add(st);
    }
    pushFx(wrap, 0.2, u => {
      mat.opacity = 0.78 * (1 - u);
      wrap.scale.z = 1 + u * 0.7;
    });
  }

  function spawnStuckArrow(x, z) {
    const m = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.82, 5), woodMat);
    m.position.set(x, 1.15, z);
    m.rotation.set(Math.PI / 2 + (Math.random() - 0.5) * 0.3, Math.random() * Math.PI * 2, 0);
    vfxGroup.add(m);
    stuckArrows.push({ mesh: m, life: 1.6, maxLife: 1.6 });
  }

  function addShake(amount) {
    shakeAmp = Math.min(0.95, Math.max(shakeAmp, amount));
  }

  // ---------- Relics & Projectiles Sync ----------

  function createRelicVisual(r) {
    const group = new T.Group();
    const crystal = new T.Mesh(relicGeo, goldMat);
    crystal.position.y = 0.92;
    crystal.castShadow = true;

    const ring = new T.Mesh(relicRingGeo, new T.MeshBasicMaterial({ color: 0xffe994, transparent: true, opacity: 0.82 }));
    ring.position.y = 0.92;

    const halo = new T.Mesh(
      new T.RingGeometry(0.42, 0.82, 20),
      new T.MeshBasicMaterial({ color: 0xffda66, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.06;

    const beam = new T.Mesh(
      new T.CylinderGeometry(0.08, 0.35, 2.2, 8, 1, true),
      new T.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })
    );
    beam.position.y = 1.15;

    group.add(crystal, ring, halo, beam);
    group.position.set(r.x, 0, r.z);
    relicsGroup.add(group);
    return { group, crystal, ring, halo, x: r.x, z: r.z, popT: 0, fromX: r.x, fromZ: r.z };
  }

  function createArrowVisual(p) {
    const group = new T.Group();
    const isSwordQi = p.weapon === 'sword' && Boolean(p.skill);

    if (isSwordQi) {
      // KIẾM KHÍ: wide flying jade-gold crescent energy wave (NOT an arrow!)
      const inkArcGeo = new T.RingGeometry(0.62, 1.38, 22, 1, -Math.PI * 0.42, Math.PI * 0.84);
      inkArcGeo.rotateX(-Math.PI / 2);
      inkArcGeo.rotateY(-Math.PI / 2);
      const inkWave = new T.Mesh(
        inkArcGeo,
        new T.MeshBasicMaterial({ color: 0x102a30, transparent: true, opacity: 0.72, side: T.DoubleSide, depthWrite: false })
      );
      inkWave.position.z = -0.32;

      const qiArcGeo = new T.RingGeometry(0.84, 1.48, 22, 1, -Math.PI * 0.4, Math.PI * 0.8);
      qiArcGeo.rotateX(-Math.PI / 2);
      qiArcGeo.rotateY(-Math.PI / 2);
      const qiWave = new T.Mesh(
        qiArcGeo,
        new T.MeshBasicMaterial({
          color: 0x4ef5d2,
          transparent: true,
          opacity: 0.9,
          side: T.DoubleSide,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
      );
      qiWave.position.z = -0.18;

      const edgeGeo = new T.RingGeometry(1.22, 1.54, 22, 1, -Math.PI * 0.36, Math.PI * 0.72);
      edgeGeo.rotateX(-Math.PI / 2);
      edgeGeo.rotateY(-Math.PI / 2);
      const edgeWave = new T.Mesh(
        edgeGeo,
        new T.MeshBasicMaterial({
          color: 0xfff8cc,
          transparent: true,
          opacity: 0.98,
          side: T.DoubleSide,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
      );
      edgeWave.position.y = 0.04;
      edgeWave.position.z = -0.12;

      // Ground light wash under the flying Sword Qi
      const groundWash = new T.Mesh(
        new T.PlaneGeometry(1.9, 1.6),
        new T.MeshBasicMaterial({
          color: 0x52f8d4,
          transparent: true,
          opacity: 0.42,
          side: T.DoubleSide,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
      );
      groundWash.rotation.x = -Math.PI / 2;
      groundWash.position.set(0, -0.94, 0.15);

      const wavePivot = new T.Group();
      wavePivot.rotation.z = 0.22; // sleek wuxia diagonal slash tilt!
      wavePivot.add(inkWave, qiWave, edgeWave);
      group.add(wavePivot, groundWash);
      group.position.set(p.x, 1.08, p.z);
      group.rotation.y = Math.atan2(p.vx, p.vz);
      projGroup.add(group);
      return { group, x: p.x, z: p.z, vx: p.vx, vz: p.vz, heavy: false, skill: true, weapon: 'sword', trailTimer: 0 };
    }

    if (p.weapon === 'quat') {
      // THIẾT PHIẾN — Phiến Phong: lưỡi gió cánh quạt ngọc lục bảo sắc bén bay xoay nhẹ!
      const bladePivot = new T.Group();
      const outerGeo = new T.RingGeometry(0.28, 0.78, 16, 1, -Math.PI * 0.36, Math.PI * 0.72);
      outerGeo.rotateX(-Math.PI / 2);
      outerGeo.rotateY(-Math.PI / 2);
      const outerMesh = new T.Mesh(
        outerGeo,
        new T.MeshBasicMaterial({
          color: 0x4ef5c8, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
        })
      );
      const innerGeo = new T.RingGeometry(0.56, 0.82, 16, 1, -Math.PI * 0.32, Math.PI * 0.64);
      innerGeo.rotateX(-Math.PI / 2);
      innerGeo.rotateY(-Math.PI / 2);
      const innerMesh = new T.Mesh(
        innerGeo,
        new T.MeshBasicMaterial({
          color: 0xf4fffc, transparent: true, opacity: 0.98, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
        })
      );
      innerMesh.position.y = 0.02;
      bladePivot.add(outerMesh, innerMesh);
      bladePivot.rotation.z = 0.16;

      const groundGlow = new T.Mesh(
        new T.PlaneGeometry(0.95, 0.95),
        new T.MeshBasicMaterial({
          color: 0x52f8d4, transparent: true, opacity: 0.38, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
        })
      );
      groundGlow.rotation.x = -Math.PI / 2;
      groundGlow.position.y = -0.94;

      group.add(bladePivot, groundGlow);
      group.position.set(p.x, 1.06, p.z);
      group.rotation.y = Math.atan2(p.vx, p.vz);
      projGroup.add(group);
      return { group, spinMesh: bladePivot, spinSpeed: 4.5, x: p.x, z: p.z, vx: p.vx, vz: p.vz, heavy: false, skill: true, weapon: 'quat', trailTimer: 0 };
    }

    if (p.weapon === 'tieu') {
      // PHI TIÊU: tiêu kim loại tối sắc viền sáng nổi bật trên sàn đá sáng, xoay tít khi bay!
      const isSkill = Boolean(p.skill);
      const isHeavy = Boolean(p.heavy);
      const sc = isHeavy ? 1.48 : isSkill ? 1.18 : 1.28;
      const col = isSkill ? 0xe02898 : isHeavy ? 0xff7e18 : 0x7a42f5;
      const glowCol = isSkill ? 0xff7ad4 : isHeavy ? 0xffd24c : 0xc29eff;

      const spinMesh = new T.Group();
      const darkBladeMat = new T.MeshBasicMaterial({ color: 0x1b1428 });
      const edgeMat = new T.MeshBasicMaterial({ color: glowCol });
      const b1 = new T.Mesh(new T.BoxGeometry(0.62 * sc, 0.045 * sc, 0.14 * sc), darkBladeMat);
      const b2 = new T.Mesh(new T.BoxGeometry(0.14 * sc, 0.045 * sc, 0.62 * sc), darkBladeMat);
      const e1 = new T.Mesh(new T.BoxGeometry(0.68 * sc, 0.02 * sc, 0.06 * sc), edgeMat);
      const e2 = new T.Mesh(new T.BoxGeometry(0.06 * sc, 0.02 * sc, 0.68 * sc), edgeMat);
      const hub = new T.Mesh(new T.CylinderGeometry(0.085 * sc, 0.085 * sc, 0.065 * sc, 8), goldMat);
      const ring = new T.Mesh(
        new T.RingGeometry(0.24 * sc, 0.36 * sc, 16),
        new T.MeshBasicMaterial({
          color: col, transparent: true, opacity: 0.88, side: T.DoubleSide, depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      spinMesh.add(b1, b2, e1, e2, hub, ring);

      const trailLen = isHeavy ? 2.4 : isSkill ? 1.9 : 1.75;
      const trailDark = new T.Mesh(
        new T.ConeGeometry(0.14 * sc, trailLen, 6),
        new T.MeshBasicMaterial({
          color: col, transparent: true, opacity: 0.72, depthWrite: false,
        })
      );
      trailDark.rotation.x = -Math.PI / 2;
      trailDark.position.z = -(trailLen * 0.46);

      const trailCore = new T.Mesh(
        new T.ConeGeometry(0.07 * sc, trailLen * 0.85, 6),
        new T.MeshBasicMaterial({
          color: glowCol, transparent: true, opacity: 0.92, depthWrite: false, blending: T.AdditiveBlending,
        })
      );
      trailCore.rotation.x = -Math.PI / 2;
      trailCore.position.z = -(trailLen * 0.4);

      const groundDot = new T.Mesh(
        new T.PlaneGeometry(0.42 * sc, trailLen * 0.95),
        new T.MeshBasicMaterial({
          color: col, transparent: true, opacity: 0.46, side: T.DoubleSide, depthWrite: false,
        })
      );
      groundDot.rotation.x = -Math.PI / 2;
      groundDot.position.set(0, -0.94, -(trailLen * 0.22));

      group.add(spinMesh, trailDark, trailCore, groundDot);
      group.position.set(p.x, 1.06, p.z);
      group.rotation.y = Math.atan2(p.vx, p.vz);
      projGroup.add(group);
      return { group, spinMesh, spinSpeed: 28, x: p.x, z: p.z, vx: p.vx, vz: p.vz, heavy: isHeavy, skill: isSkill, weapon: 'tieu', trailTimer: 0 };
    }

    const isTriple = Boolean(p.skill);
    const scale = p.heavy ? 1.48 : isTriple ? 1.24 : 1.12;
    const shaft = new T.Mesh(
      new T.CylinderGeometry(0.03 * scale, 0.03 * scale, 1.15 * scale, 6),
      woodMat
    );
    shaft.rotation.x = Math.PI / 2;

    const tip = new T.Mesh(
      new T.ConeGeometry(0.095 * scale, 0.3 * scale, 6),
      new T.MeshBasicMaterial({ color: p.heavy ? 0xffc83c : isTriple ? 0x7efce0 : 0xe4fcff })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.64 * scale;

    // Outer blazing comet cone + bright white inner core
    const trailLen = p.heavy ? 2.8 : isTriple ? 2.15 : 1.6;
    const trail = new T.Mesh(
      new T.ConeGeometry(0.14 * scale, trailLen, 7),
      new T.MeshBasicMaterial({
        color: p.heavy ? 0xff6e1a : isTriple ? 0x3ef0cc : 0x7ef2ff,
        transparent: true,
        opacity: p.heavy ? 0.82 : isTriple ? 0.76 : 0.62,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    trail.rotation.x = -Math.PI / 2;
    trail.position.z = -(trailLen * 0.44);

    const trailCore = new T.Mesh(
      new T.ConeGeometry(0.065 * scale, trailLen * 0.85, 6),
      new T.MeshBasicMaterial({
        color: p.heavy || isTriple ? 0xfff6b8 : 0xffffff,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    trailCore.rotation.x = -Math.PI / 2;
    trailCore.position.z = -(trailLen * 0.36);

    // Ground projection glow streak so arrow path reads unmistakably from top-down camera!
    const groundStreak = new T.Mesh(
      new T.PlaneGeometry(p.heavy ? 0.34 : isTriple ? 0.26 : 0.2, trailLen * 1.1),
      new T.MeshBasicMaterial({
        color: p.heavy ? 0xff9a2e : isTriple ? 0x52f8d4 : 0x8ef6ff,
        transparent: true,
        opacity: p.heavy ? 0.55 : isTriple ? 0.45 : 0.34,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    groundStreak.rotation.x = -Math.PI / 2;
    groundStreak.position.set(0, -0.96, -(trailLen * 0.2));

    group.add(shaft, tip, trail, trailCore, groundStreak);
    group.position.set(p.x, 1.05, p.z);
    group.rotation.y = Math.atan2(p.vx, p.vz);
    projGroup.add(group);
    return { group, x: p.x, z: p.z, vx: p.vx, vz: p.vz, heavy: p.heavy, skill: isTriple, weapon: p.weapon || 'archer', trailTimer: 0 };
  }

  // ---------- Event Effects Processor ----------

  function triggerEventVfx(ev, state) {
    const whoRig = typeof ev.who === 'number' ? fighters[ev.who] : null;
    const byRig = typeof ev.by === 'number' ? fighters[ev.by] : null;
    const ex = ev.x ?? whoRig?.x ?? 0;
    const ez = ev.z ?? whoRig?.z ?? 0;

    // Normalized knockback direction from attacker to target
    let hitDirX = 0, hitDirZ = 0;
    if (byRig) {
      const dx = ex - byRig.x, dz = ez - byRig.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) { hitDirX = dx / d; hitDirZ = dz / d; }
      else { hitDirX = Math.sin(byRig.face); hitDirZ = Math.cos(byRig.face); }
    }

    // Helper: spawn attacker's melee swing visual if this interaction came from melee (not a projectile)
    const triggerMeleeSwingIfRelevant = (rig, moveOverride = null, opts = {}) => {
      if (!rig) return;
      const mk = moveOverride || rig.lastWindupMove || rig.lastState?.act?.move || 'light';
      const wId = opts.weapon || rig.lastWindupWeapon || rig.weapon || rig.style;
      if (mk !== 'art') {
        if ((wId === 'archer' || wId === 'tieu') && mk !== 'kick') return;
        if ((wId === 'sword' || wId === 'quat') && mk === 'skill') return; // Ranged skill already showed shot burst
      }
      spawnMoveReleaseVfx(rig, mk, { ...opts, weapon: wId });
    };

    switch (ev.type) {
      case 'windup': {
        if (!whoRig) break;
        whoRig.lastWindupMove = ev.move || 'light';
        whoRig.lastWindupWeapon = ev.weapon || whoRig.weapon || whoRig.style;
        whoRig.lastWindupT = elapsed;
        if (ev.glow === 'red') {
          spawnShockRing(whoRig.x, whoRig.z, 0xff2c1a, {
            startScale: 0.35, endScale: 2.6, life: 0.3, opacity: 0.92,
          });
          spawnFloatingText(whoRig.x, 2.38, whoRig.z, '🔴 KHÔNG ĐỠ ĐƯỢC!', '#ff6248', false, 0.65);
          spawnParticles(whoRig.x, 1.0, whoRig.z, 10, 0xff4224, { speed: 3.8, up: 3.4, gravity: 5, life: 0.34, scale: 1.0 });
        } else if (ev.glow === 'gold') {
          spawnShockRing(whoRig.x, whoRig.z, 0xffd638, {
            startScale: 0.35, endScale: 2.15, life: 0.28, opacity: 0.88,
          });
          spawnParticles(whoRig.x, 1.1, whoRig.z, 8, 0xffe46b, { speed: 3.2, up: 2.8, gravity: 4, life: 0.3, scale: 0.92 });
        } else if (ev.move === 'heavy' || ev.move === 'skill') {
          spawnShockRing(whoRig.x, whoRig.z, 0x62f6dc, { startScale: 0.3, endScale: 1.85, life: 0.24, opacity: 0.78 });
          spawnParticles(whoRig.x, 1.05, whoRig.z, 6, 0x9efcf0, { speed: 2.6, up: 2.2, gravity: 4, life: 0.26, scale: 0.82 });
        }
        break;
      }
      case 'skill': {
        if (!whoRig) break;
        const icon = WEAPON_ICONS[ev.weapon || whoRig.weapon] || '✨';
        spawnFloatingText(whoRig.x, 2.68, whoRig.z, `${icon} ${(ev.name || 'VÕ HỌC').toUpperCase()}!`, '#ffe57a', true, 1.05);
        spawnShockRing(whoRig.x, whoRig.z, 0xffd244, { startScale: 0.4, endScale: 2.9, life: 0.34, opacity: 0.9 });
        spawnParticles(whoRig.x, 1.0, whoRig.z, 10, 0xffe878, { speed: 4.5, up: 3.2, gravity: 5, life: 0.34, scale: 0.95 });
        break;
      }
      case 'art': {
        if (!whoRig) break;
        spawnFloatingText(whoRig.x, 2.75, whoRig.z, `☯️ ${(ev.name || 'THÁI CỰC CHƯỞNG').toUpperCase()}!`, '#ff745c', true, 1.15);
        spawnShockRing(whoRig.x, whoRig.z, 0xff3622, { startScale: 0.45, endScale: 3.2, life: 0.38, opacity: 0.94 });
        spawnParticles(whoRig.x, 1.0, whoRig.z, 10, 0xfff6dc, { speed: 4.4, up: 3.6, gravity: 4, life: 0.36, scale: 1.0 });
        break;
      }
      case 'swap': {
        if (whoRig && ev.weapon) syncRigWeaponVisibility(whoRig, ev.weapon, whoRig.canSwap);
        spawnSwapRing(ex, ez);
        const wObj = WEAPONS[ev.weapon];
        if (wObj) {
          spawnFloatingText(ex, 2.15, ez, `⇄ ${wObj.icon} ${wObj.name}`, '#8efcf0', false, 0.72);
        }
        break;
      }
      case 'hit': {
        if (whoRig) whoRig.hitFlashT = (ev.heavy || ev.combo || ev.skill || ev.art) ? 0.22 : 0.15;
        const moveK = ev.art ? 'art' : ev.skill ? 'skill' : ev.move;
        triggerMeleeSwingIfRelevant(byRig, moveK, { combo: Boolean(ev.combo) });

        const isBig = Boolean(ev.heavy || ev.combo || ev.skill || ev.art);
        const burstColor = ev.art ? 0xff4c2e : ev.combo ? 0xffe052 : (ev.heavy || ev.skill) ? 0xff6e32 : 0xfff2ba;
        spawnImpactBurst(ex, 1.12, ez, burstColor, { scale: isBig ? 1.45 : 0.92, life: isBig ? 0.22 : 0.14 });

        let dmgTxt = `-${Math.round(ev.dmg)}`;
        let dmgCol = '#ffffff';
        if (ev.art) { dmgTxt = `☯️ -${Math.round(ev.dmg)}!`; dmgCol = '#ff9866'; }
        else if (ev.combo) { dmgTxt = `⚡ COMBO -${Math.round(ev.dmg)}!`; dmgCol = '#ffe45c'; }
        else if (ev.skill) { dmgTxt = `✨ -${Math.round(ev.dmg)}!`; dmgCol = '#ffd254'; }
        else if (ev.heavy) { dmgCol = '#ff7d52'; }

        spawnFloatingText(ex, 2.18, ez, dmgTxt, dmgCol, isBig);
        spawnParticles(ex, 1.1, ez, isBig ? 16 : 9, burstColor, {
          speed: isBig ? 6.5 : 4.2, up: 3.4, life: isBig ? 0.42 : 0.34, scale: isBig ? 1.2 : 0.95,
          dirX: hitDirX, dirZ: hitDirZ, dirBoost: isBig ? 5.2 : 3.2,
        });
        if (isBig) {
          spawnShockRing(ex, ez, burstColor, { startScale: 0.3, endScale: 2.7, life: 0.28, opacity: 0.9 });
          addShake(ev.combo || ev.art ? 0.46 : 0.38);
        } else {
          spawnShockRing(ex, ez, 0xfff0b2, { startScale: 0.25, endScale: 1.35, life: 0.18, opacity: 0.62 });
          addShake(0.15);
        }
        // Nhuyễn Tiên — Linh Xà Triền (heavy): hiệu ứng dây roi quấn & kéo đối thủ lại!
        if (ev.heavy && byRig && (byRig.lastWindupWeapon === 'roi' || byRig.weapon === 'roi')) {
          spawnWhipPull(byRig.x, byRig.z, ex, ez);
          spawnFloatingText(ex, 2.55, ez, '➰ KÉO LẠI!', '#e09cff', false, 0.8);
        }
        break;
      }
      case 'throw': {
        if (whoRig) whoRig.hitFlashT = 0.28;
        const throwWeapon = byRig ? (byRig.lastWindupWeapon || byRig.weapon || 'wrestler') : 'wrestler';
        const isChuySlam = throwWeapon === 'chuy' || String(ev.name || '').includes('Thái Sơn');
        if (byRig) spawnMoveReleaseVfx(byRig, 'heavy', { isThrow: true, weapon: isChuySlam ? 'chuy' : 'wrestler' });
        spawnImpactBurst(ex, 1.05, ez, isChuySlam ? 0xff481f : 0xff7426, { scale: 1.9, life: 0.28 });
        spawnVerticalPillar(ex, ez, isChuySlam ? 0xff5224 : 0xff8c34, { radius: 1.4, height: 5.2, life: 0.44, opacity: 0.7 });
        const slamTitle = isChuySlam ? `🔨 THÁI SƠN ÁP ĐỈNH -${Math.round(ev.dmg)}!` : `💥 ÔM QUẬT -${Math.round(ev.dmg)}!`;
        spawnFloatingText(ex, 2.38, ez, slamTitle, '#ff9c42', true);
        spawnShockRing(ex, ez, 0xffaa38, { startScale: 0.5, endScale: 4.8, life: 0.44, opacity: 0.95 });
        spawnShockRing(ex, ez, 0xff5a24, { startScale: 0.35, endScale: 2.9, life: 0.32, opacity: 0.9, y: 0.2 });
        spawnParticles(ex, 0.5, ez, 24, 0xe8c488, { speed: 8.2, up: 5.2, gravity: 13, life: 0.56, scale: 1.35 });
        spawnParticles(ex, 0.9, ez, 12, 0xff7828, { speed: 6.5, up: 4.5, gravity: 9, life: 0.45, scale: 1.1 });
        addShake(0.68);
        break;
      }
      case 'block': {
        triggerMeleeSwingIfRelevant(byRig);
        spawnImpactBurst(ex, 1.15, ez, 0x62e8ff, { scale: 0.95, life: 0.15 });
        if (whoRig) {
          spawnVerticalRing(ex + Math.sin(whoRig.face) * 0.6, 1.05, ez + Math.cos(whoRig.face) * 0.6, whoRig.face, 0x8ef4ff, {
            startScale: 0.4, endScale: 1.45, life: 0.2, opacity: 0.85,
          });
        }
        spawnFloatingText(ex, 2.08, ez, '🛡 Đỡ', '#7de8ff', false);
        spawnParticles(ex, 1.15, ez, 11, 0x74e8ff, { speed: 5.8, up: 2.8, life: 0.32, scale: 1.0, dirX: -hitDirX, dirZ: -hitDirZ, dirBoost: 2.2 });
        spawnShockRing(ex, ez, 0x6ce8ff, { startScale: 0.4, endScale: 1.85, life: 0.22, opacity: 0.72 });
        addShake(0.12);
        break;
      }
      case 'parry': {
        triggerMeleeSwingIfRelevant(byRig);
        const isGoldParry = Boolean(ev.gold);
        spawnParryCrossFlash(ex, ez, isGoldParry);
        spawnFloatingText(ex, 2.48, ez, isGoldParry ? '✨ GẠT ĐÒN VÀNG!' : '✨ GẠT ĐÒN!', isGoldParry ? '#ffd438' : '#fff07a', true);
        spawnShockRing(ex, ez, isGoldParry ? 0xffcc24 : 0xfff288, { startScale: 0.3, endScale: isGoldParry ? 4.8 : 4.0, life: 0.38, opacity: 0.98 });
        spawnShockRing(ex, ez, 0xffffff, { startScale: 0.2, endScale: isGoldParry ? 2.8 : 2.3, life: 0.26, opacity: 0.92, y: 0.2 });
        spawnParticles(ex, 1.2, ez, isGoldParry ? 32 : 24, isGoldParry ? 0xffd842 : 0xfff49a, { speed: isGoldParry ? 10.5 : 9.0, up: 5.0, life: 0.52, scale: isGoldParry ? 1.35 : 1.22 });
        addShake(isGoldParry ? 0.62 : 0.5);
        break;
      }
      case 'evade': {
        triggerMeleeSwingIfRelevant(byRig);
        spawnImpactBurst(ex, 1.05, ez, 0x8efcf0, { scale: 1.15, life: 0.18 });
        spawnShockRing(ex, ez, 0x8efcf0, { startScale: 0.3, endScale: 2.3, life: 0.26, opacity: 0.85 });
        spawnFloatingText(ex, 2.15, ez, '💨 NÉ!', '#9cfcf0', false);
        spawnParticles(ex, 1.0, ez, 12, 0x9cfcf0, { speed: 5.2, up: 2.8, life: 0.34, scale: 1.05 });
        break;
      }
      case 'dodge': {
        if (whoRig) spawnDodgeBurst(whoRig.x, whoRig.z, whoRig.tface ?? whoRig.face, whoRig.isMe);
        spawnParticles(ex, 0.3, ez, 9, 0xd4f4ec, { speed: 4.2, up: 1.8, gravity: 6, life: 0.3, scale: 1.1 });
        break;
      }
      case 'whiff': {
        if (!whoRig) break;
        spawnMoveReleaseVfx(whoRig, ev.move, { weapon: whoRig.lastWindupWeapon || whoRig.weapon });
        break;
      }
      case 'shot': {
        if (whoRig) {
          spawnShotBurst(whoRig.x, whoRig.z, whoRig.tface ?? whoRig.face, Boolean(ev.heavy), {
            skill: Boolean(ev.skill),
            weapon: ev.weapon || whoRig.weapon,
            n: ev.n || 1,
          });
        } else {
          spawnParticles(ex, 1.15, ez, ev.heavy ? 12 : 6, ev.heavy ? 0xffb336 : 0xfff0b2, { speed: 4.5, up: 1.6, life: 0.28 });
        }
        break;
      }
      case 'thud': {
        spawnStuckArrow(ex, ez);
        spawnImpactBurst(ex, 1.12, ez, 0xffe49c, { scale: 0.72, life: 0.14 });
        spawnParticles(ex, 1.15, ez, 10, 0xd4cab2, { speed: 5.0, up: 2.8, life: 0.36, scale: 1.05 });
        break;
      }
      case 'pickup': {
        spawnFloatingText(ex, 2.0, ez, ev.n >= 7 ? '✨ ĐỦ 7 CỔ VẬT!' : `+1 ✨ (${ev.n}/7)`, '#ffe878', ev.n >= 7);
        spawnShockRing(ex, ez, 0xffe066, { startScale: 0.2, endScale: ev.n >= 7 ? 3.8 : 1.9, life: 0.32 });
        spawnParticles(ex, 0.9, ez, ev.n >= 7 ? 20 : 10, 0xffe478, { speed: 5, up: 4.5, gravity: 8, life: 0.48 });
        break;
      }
      case 'drop': {
        if (typeof ev.who === 'number') {
          lastDropOrigin[ev.who] = { x: ex, z: ez, t: elapsed };
        }
        spawnFloatingText(ex, 2.25, ez, `−${ev.n} ✨ Rơi cổ vật`, '#ffb95e', ev.n >= 2);
        spawnParticles(ex, 1.1, ez, 12, 0xffd252, { speed: 6, up: 4.8, gravity: 10, life: 0.48 });
        break;
      }
      case 'ko': {
        spawnImpactBurst(ex, 1.2, ez, 0xff5a42, { scale: 2.1, life: 0.3 });
        spawnVerticalPillar(ex, ez, 0xff5a42, { radius: 1.5, height: 6.2, life: 0.48, opacity: 0.72 });
        spawnFloatingText(ex, 2.5, ez, '☠ HẠ GỤC!', '#ff5c4a', true);
        spawnShockRing(ex, ez, 0xff5a42, { startScale: 0.4, endScale: 5.2, life: 0.5, opacity: 0.95 });
        spawnParticles(ex, 1.0, ez, 28, 0xff9d52, { speed: 9.0, up: 5.5, gravity: 11, life: 0.65, scale: 1.3 });
        addShake(0.75);
        break;
      }
      case 'respawn': {
        spawnVerticalPillar(ex, ez, 0x56f0d0, { radius: 1.0, height: 5.2, life: 0.42, opacity: 0.58 });
        spawnFloatingText(ex, 2.3, ez, '⚡ TRỞ LẠI!', '#7ef7dc', false);
        spawnShockRing(ex, ez, 0x56f0d0, { startScale: 0.3, endScale: 3.0, life: 0.4, opacity: 0.85 });
        spawnParticles(ex, 0.6, ez, 16, 0x7ef7dc, { speed: 4.8, up: 5.6, gravity: 7, life: 0.52 });
        break;
      }
      default:
        break;
    }
  }

  // ---------- Public API ----------

  function setPreviewMap(mapDef) {
    previewMode = true;
    clearGroup(actorsGroup);
    clearGroup(relicsGroup);
    clearGroup(projGroup);
    while (activeFx.length) disposeFxObject(activeFx.pop().obj);
    clearGroup(vfxGroup);
    particles.length = 0;
    rings.length = 0;
    stuckArrows.length = 0;
    while (floatPops.length) floatPops.pop().el.remove();
    fighters[0] = null;
    fighters[1] = null;
    relicMeshes.clear();
    projMeshes.clear();
    buildEnvironment(mapDef);
    // Add 7 preview relics so lobby background sparkles!
    const R = mapDef.radius === 13 ? 8 : 13;
    const spots = [{ x: 0, z: 0 }];
    for (let i = 0; i < 6; i++) {
      const a = ((30 + 60 * i) * Math.PI) / 180;
      spots.push({ x: Math.sin(a) * R, z: Math.cos(a) * R });
    }
    spots.forEach((p, i) => {
      relicMeshes.set(i, createRelicVisual({ id: i, x: p.x, z: p.z }));
    });
  }

  function loadMatch({ mapDef, side, state, labels = {} }) {
    previewMode = false;
    mySide = side;
    actionLabels = labels || {};
    camYawOffset = 0;
    camDistOffset = 0;
    shakeAmp = 0;
    lastHoldRingBucket = [-1, -1];
    lastDropOrigin = [null, null];

    clearGroup(actorsGroup);
    clearGroup(relicsGroup);
    clearGroup(projGroup);
    while (activeFx.length) disposeFxObject(activeFx.pop().obj);
    clearGroup(vfxGroup);
    relicMeshes.clear();
    projMeshes.clear();
    particles.length = 0;
    rings.length = 0;
    stuckArrows.length = 0;
    while (floatPops.length) floatPops.pop().el.remove();

    buildEnvironment(mapDef);

    for (let i = 0; i < 2; i++) {
      const f = state.fighters[i];
      fighters[i] = buildFighterRig(f, i === mySide);
    }

    // Snap camera immediately behind player's side
    const me = state.fighters[mySide];
    camLookX = me.x * 0.45;
    camLookZ = me.z * 0.45;
    const baseAngle = mySide === 0 ? Math.PI : 0; // side 0 is at -Z looking toward +Z, so camera stands at -Z (sin=0, cos=-1)
    const dist = (mapDef.radius || 20) * 0.92 + 7;
    camPos.set(camLookX + Math.sin(baseAngle) * dist, 15.5, camLookZ + Math.cos(baseAngle) * dist);

    fpYaw = me.face ?? 0;
    fpPitch = -0.05;
    fpLocalSwingT = 0;
    fpSwapAnimT = 0;
    fpCurrentWeapon = me.weapon || me.style;
    ensureFpRig();
    syncFpWeapon(fpCurrentWeapon);

    applyState(state, true);
  }

  function applyState(state, initial = false) {
    if (!state || previewMode) return;

    // 1. Update fighters
    for (let i = 0; i < 2; i++) {
      const f = state.fighters[i];
      const rig = fighters[i];
      if (!rig || !f) continue;

      const prevKo = rig.lastState?.ko;
      // Snap on respawn or initial load so fighter doesn't slide across entire arena
      if (initial || (prevKo && !f.ko)) {
        rig.x = f.x;
        rig.z = f.z;
        rig.face = f.face;
        if (i === mySide) {
          fpYaw = f.face ?? 0;
          fpPitch = -0.05;
        }
      }
      rig.tx = f.x;
      rig.tz = f.z;
      rig.tface = f.face;

      // Sync currently equipped weapon (held in hands vs stowed on back)
      const curWeapon = f.weapon || f.style;
      const canSwap = f.unlocks ? Boolean(f.unlocks.swap) : true;
      if (curWeapon !== rig.weapon || canSwap !== rig.canSwap) {
        syncRigWeaponVisibility(rig, curWeapon, canSwap);
      }

      // Track block start time for deflect glint & windup move kind
      if (f.act?.kind === 'block') {
        if (rig.lastState?.act?.kind !== 'block') rig.blockAge = 0;
      } else {
        rig.blockAge = 0;
      }
      if (f.act?.phase === 'windup' && f.act.move) {
        rig.lastWindupMove = f.act.move;
        rig.lastWindupWeapon = f.act.weapon || curWeapon;
      }

      // Update AI pill label & weapon icon
      const aiActionId = state.ai?.[i] || null;
      const nextAiText = aiActionId ? (actionLabels[aiActionId] || aiActionId) : '';
      if (nextAiText !== rig.aiText || f.name !== rig.lastState?.name || curWeapon !== rig.lastState?.weapon) {
        rig.aiText = nextAiText;
        updateFighterLabel(rig.label, f.name, curWeapon, rig.accentCss, nextAiText);
      }

      // Hold progress ring update (quantized to 2% steps)
      if (!f.ko && f.relics >= 7 && f.holdT > 0 && state.holdSeconds > 0) {
        const frac = Math.min(1, f.holdT / state.holdSeconds);
        const bucket = Math.round(frac * 50);
        if (bucket !== lastHoldRingBucket[i]) {
          lastHoldRingBucket[i] = bucket;
          rig.holdRingMat.map?.dispose();
          rig.holdRingMat.map = makeHoldRingTexture(frac, rig.isMe);
          rig.holdRingMat.needsUpdate = true;
        }
        rig.holdRing.visible = true;
        rig.holdBeacon.visible = true;
      } else {
        rig.holdRing.visible = false;
        rig.holdBeacon.visible = false;
        lastHoldRingBucket[i] = -1;
      }

      // Rally speed-boost activation pop & shockwave
      const isRally = Boolean(f.rally) && !f.ko;
      if (!initial && isRally && !rig.wasRally) {
        spawnFloatingText(rig.x, 2.45, rig.z, '💨 GƯỢNG DẬY! +15%', '#7efeff', true);
        spawnShockRing(rig.x, rig.z, 0x6ef6ff, { startScale: 0.45, endScale: 3.4, life: 0.38, opacity: 0.9 });
        spawnParticles(rig.x, 0.35, rig.z, 12, 0x8efeff, { speed: 6.2, up: 2.8, gravity: 5, life: 0.42, scale: 0.95 });
      }
      rig.wasRally = isRally;

      rig.lastState = f;
    }

    // 2. Process new combat events first (so drop origins are recorded before relic diff)
    if (!initial && Array.isArray(state.events)) {
      for (const ev of state.events) {
        triggerEventVfx(ev, state);
      }
    }

    // 3. Sync relics by id
    const activeRelicIds = new Set();
    for (const r of state.relics || []) {
      activeRelicIds.add(r.id);
      let rm = relicMeshes.get(r.id);
      if (!rm) {
        rm = createRelicVisual(r);
        if (!initial) {
          // Check if recently dropped from a fighter → animate parabolic hop!
          const recentDrop = lastDropOrigin.find(d => d && elapsed - d.t < 0.45 && Math.hypot(d.x - r.x, d.z - r.z) < 5.5);
          rm.popT = 0.36;
          rm.fromX = recentDrop ? recentDrop.x : r.x;
          rm.fromZ = recentDrop ? recentDrop.z : r.z;
        }
        relicMeshes.set(r.id, rm);
      } else {
        rm.x = r.x;
        rm.z = r.z;
      }
    }
    for (const [id, rm] of relicMeshes) {
      if (!activeRelicIds.has(id)) {
        relicsGroup.remove(rm.group);
        relicMeshes.delete(id);
      }
    }

    // 4. Sync projectiles by id
    const activeProjIds = new Set();
    for (const p of state.projectiles || []) {
      activeProjIds.add(p.id);
      let pm = projMeshes.get(p.id);
      if (!pm) {
        pm = createArrowVisual(p);
        projMeshes.set(p.id, pm);
      } else {
        pm.x = p.x;
        pm.z = p.z;
        pm.vx = p.vx;
        pm.vz = p.vz;
        pm.group.position.set(p.x, 1.05, p.z);
        pm.group.rotation.y = Math.atan2(p.vx, p.vz);
      }
    }
    for (const [id, pm] of projMeshes) {
      if (!activeProjIds.has(id)) {
        projGroup.remove(pm.group);
        pm.group.traverse(ch => {
          if (ch.geometry && !sharedGeos.has(ch.geometry)) ch.geometry.dispose();
          if (ch.material && !sharedMats.has(ch.material)) ch.material.dispose();
        });
        projMeshes.delete(id);
      }
    }
  }

  // ---------- Per-frame Animation & Render ----------

  function animateFighter(rig, dt) {
    const f = rig.lastState;
    if (!f) return;

    const prevX = rig.x, prevZ = rig.z;
    rig.x = ease(rig.x, rig.tx, 16, dt);
    rig.z = ease(rig.z, rig.tz, 16, dt);
    rig.face = easeAngle(rig.face, rig.tface, 18, dt);

    const speed = Math.hypot(rig.x - prevX, rig.z - prevZ) / Math.max(dt, 0.001);
    rig.root.position.set(rig.x, 0, rig.z);
    rig.root.rotation.y = rig.face;

    // Hit flash tint
    if (rig.hitFlashT > 0) {
      rig.hitFlashT = Math.max(0, rig.hitFlashT - dt);
      const em = rig.hitFlashT > 0 ? 0xffdddd : 0x000000;
      const ei = rig.hitFlashT > 0 ? 0.85 : 0;
      for (const m of rig.flashMats) { m.emissive.setHex(em); m.emissiveIntensity = ei; }
    }

    // Orbiting carried relics
    const relCount = f.relics || 0;
    rig.orbitGroup.rotation.y += dt * (1.8 + relCount * 0.25);
    for (let i = 0; i < 7; i++) {
      const gem = rig.orbitGems[i];
      if (i < relCount && !f.ko) {
        gem.visible = true;
        const a = (i / Math.max(1, relCount)) * Math.PI * 2;
        gem.position.set(Math.cos(a) * 0.82, Math.sin(elapsed * 4 + i) * 0.1, Math.sin(a) * 0.82);
        gem.rotation.y = elapsed * 3 + i;
      } else {
        gem.visible = false;
      }
    }

    // 7-relic beacon pulse
    if (rig.holdBeacon.visible) {
      rig.holdBeacon.material.opacity = 0.18 + Math.sin(elapsed * 8) * 0.08;
      rig.holdRing.rotation.z = -elapsed * 0.6;
    }

    // Spawn shield / invuln bubble
    rig.invulnDome.visible = Boolean(f.invuln) && !f.ko;
    if (rig.invulnDome.visible) {
      rig.invulnDome.rotation.y += dt * 2.2;
      rig.invulnDome.material.opacity = 0.16 + Math.sin(elapsed * 12) * 0.08;
    }

    // Rally wind aura + continuous speed-trail particles at feet
    const rallyOn = Boolean(f.rally) && !f.ko;
    rig.rallyGroup.visible = rallyOn;
    if (rallyOn) {
      rig.rallyGroup.rotation.y += dt * 9.5;
      const pulse = 1 + Math.sin(elapsed * 14) * 0.09;
      rig.rallyGroup.scale.set(pulse, 1, pulse);
      rig.rallyMat.opacity = 0.56 + Math.sin(elapsed * 16) * 0.16;
      rig.rallyParticleTimer -= dt;
      if (rig.rallyParticleTimer <= 0) {
        rig.rallyParticleTimer = speed > 1.5 ? 0.048 : 0.095;
        spawnParticles(
          rig.x + (Math.random() - 0.5) * 0.7,
          0.18,
          rig.z + (Math.random() - 0.5) * 0.7,
          1,
          Math.random() < 0.65 ? 0x7efeff : 0xffe87a,
          { speed: 1.8, up: 2.0, gravity: 2.4, life: 0.32, scale: 0.75 }
        );
      }
    }

    // Default pose reset
    let bodyY = 0;
    let bodyPitch = 0;
    let bodyRoll = 0;
    let bodyYaw = 0;
    let armLX = 0, armLZ = 0, armRX = 0, armRZ = 0;
    let legLX = 0, legRX = 0;

    // Weapon-specific idle guard baseline (reads from currently equipped weapon!)
    const curW = f.weapon || rig.weapon || rig.style;
    if (curW === 'boxer') {
      armLX = -1.15; armLZ = 0.18;
      armRX = -1.25; armRZ = -0.18;
      bodyY = Math.abs(Math.sin(elapsed * 6.5)) * 0.05;
    } else if (curW === 'wrestler') {
      bodyPitch = 0.12;
      armLX = -0.65; armLZ = 0.26;
      armRX = -0.65; armRZ = -0.26;
    } else if (curW === 'sword') {
      armRX = -0.75; armRZ = -0.1;
      armLX = -0.25; armLZ = 0.2;
    } else if (curW === 'archer') {
      armLX = -1.1; armLZ = 0.12;
      armRX = -0.55; armRZ = -0.1;
    } else if (curW === 'dao') {
      bodyPitch = 0.08;
      armLX = -0.95; armLZ = 0.34;
      armRX = -1.08; armRZ = -0.28;
      bodyY = Math.abs(Math.sin(elapsed * 5.8)) * 0.04;
    } else if (curW === 'spear') {
      bodyYaw = -0.22;
      armRX = -0.82; armRZ = -0.16;
      armLX = -1.12; armLZ = 0.32;
    } else if (curW === 'con') {
      bodyYaw = -0.18;
      armRX = -0.88; armRZ = -0.22;
      armLX = -1.18; armLZ = 0.38;
    } else if (curW === 'quat') {
      bodyYaw = 0.14;
      armRX = -1.05; armRZ = -0.24;
      armLX = 0.25; armLZ = 0.24;
    } else if (curW === 'tieu') {
      bodyPitch = 0.1;
      armRX = -1.12; armRZ = -0.2;
      armLX = -0.78; armLZ = 0.34;
    } else if (curW === 'roi') {
      bodyYaw = -0.16;
      armRX = -0.68; armRZ = -0.28;
      armLX = -0.45; armLZ = 0.26;
    } else if (curW === 'chuy') {
      bodyPitch = 0.1;
      bodyYaw = -0.2;
      armRX = -0.58; armRZ = -0.26;
      armLX = -0.85; armLZ = 0.34;
    } else if (curW === 'trao') {
      bodyPitch = 0.18;
      armLX = -1.24; armLZ = 0.32;
      armRX = -1.24; armRZ = -0.32;
      bodyY = Math.abs(Math.sin(elapsed * 7.5)) * 0.05;
    }

    // Brief weapon-draw flourish spin when swapping!
    if (rig.swapSpinT > 0) {
      rig.swapSpinT = Math.max(0, rig.swapSpinT - dt);
      bodyYaw += Math.sin((rig.swapSpinT / 0.2) * Math.PI) * 0.95;
    }

    // Spear silk tassel & soft whip gentle sway
    if (rig.spearTassel) {
      rig.spearTassel.rotation.z = Math.sin(elapsed * 9) * 0.16;
    }
    if (rig.wRefs?.roi?.segs?.length) {
      const segs = rig.wRefs.roi.segs;
      const whipping = curW === 'roi' && f.act && (f.act.kind === 'light' || f.act.kind === 'heavy' || f.act.kind === 'skill');
      for (let i = 0; i < segs.length; i++) {
        const amp = whipping ? (f.act.phase === 'windup' ? 0.32 : 0.08) : 0.22;
        const freq = whipping ? 18 : 5.5;
        segs[i].rotation.x = Math.sin(elapsed * freq - i * 0.85) * amp;
        segs[i].rotation.z = Math.cos(elapsed * (freq * 0.8) - i * 0.7) * (amp * 0.7);
      }
    }

    // Walk animation
    if (!f.ko && speed > 0.35) {
      rig.walkPhase += dt * Math.min(18, speed * 2.2);
      const sw = Math.sin(rig.walkPhase) * 0.62;
      legLX = sw;
      legRX = -sw;
      bodyY += Math.abs(Math.cos(rig.walkPhase)) * 0.07;
      bodyPitch += 0.08;
    }

    // Action overrides & per-frame VFX state reset!
    const act = f.act;
    rig.shieldGroup.visible = false;
    if (rig.parryGlint) rig.parryGlint.group.visible = false;
    if (rig.redGlint) rig.redGlint.group.visible = false;
    if (rig.goldGlint) rig.goldGlint.group.visible = false;
    if (rig.taijiDisc) rig.taijiDisc.visible = false;
    rig.armorAura.visible = false;
    rig.stunGroup.visible = false;
    for (const tel of Object.values(rig.telegraphs)) tel.group.visible = false;
    if (rig.aimRig) {
      rig.aimRig.group.visible = false;
      rig.aimRig.fanBeamL.visible = false;
      rig.aimRig.fanBeamR.visible = false;
    }
    if (rig.fistGlowL) rig.fistGlowL.visible = false;
    if (rig.fistGlowR) rig.fistGlowR.visible = false;
    if (rig.swordTipGlint) rig.swordTipGlint.group.visible = false;
    if (rig.daoGlintL) rig.daoGlintL.group.visible = false;
    if (rig.daoGlintR) rig.daoGlintR.group.visible = false;
    if (rig.spearTipGlint) rig.spearTipGlint.group.visible = false;
    if (rig.bowArrowMesh) rig.bowArrowMesh.visible = false;
    if (rig.wRefs?.con) {
      rig.wRefs.con.glintA.group.visible = false;
      rig.wRefs.con.glintB.group.visible = false;
      rig.wRefs.con.glowMat.emissive.setHex(0x704c08);
      rig.wRefs.con.glowMat.emissiveIntensity = 0.45;
      rig.wRefs.con.group.rotation.set(Math.PI * 0.44, 0, 0.36);
    }
    if (rig.wRefs?.quat) {
      rig.wRefs.quat.glint.group.visible = false;
      rig.wRefs.quat.glowMat.emissive.setHex(0x2a3b48);
      rig.wRefs.quat.glowMat.emissiveIntensity = 0.22;
      rig.wRefs.quat.ribsPivot.scale.set(1, 1, 1);
    }
    if (rig.wRefs?.tieu) {
      rig.wRefs.tieu.glowMat.emissive.setHex(0x2a3b48);
      rig.wRefs.tieu.glowMat.emissiveIntensity = 0.22;
    }
    if (rig.wRefs?.roi) {
      rig.wRefs.roi.glint.group.visible = false;
      rig.wRefs.roi.glowMat.emissive.setHex(0x4e2088);
      rig.wRefs.roi.glowMat.emissiveIntensity = 0.35;
    }
    if (rig.wRefs?.chuy) {
      rig.wRefs.chuy.glint.group.visible = false;
      rig.wRefs.chuy.glowMat.emissive.setHex(0x26180c);
      rig.wRefs.chuy.glowMat.emissiveIntensity = 0.25;
    }
    if (rig.wRefs?.trao) {
      rig.wRefs.trao.glintL.group.visible = false;
      rig.wRefs.trao.glintR.group.visible = false;
      rig.wRefs.trao.glowMat.emissive.setHex(0x2a3b48);
      rig.wRefs.trao.glowMat.emissiveIntensity = 0.22;
    }
    if (rig.weaponGlowMat) {
      rig.weaponGlowMat.emissive.setHex(0x2a3b48);
      rig.weaponGlowMat.emissiveIntensity = 0.22;
    }
    if (rig.daoGlowMat) {
      rig.daoGlowMat.emissive.setHex(0x2a3b48);
      rig.daoGlowMat.emissiveIntensity = 0.22;
    }
    if (rig.spearGlowMat) {
      rig.spearGlowMat.emissive.setHex(0x2a3b48);
      rig.spearGlowMat.emissiveIntensity = 0.22;
    }
    if (rig.gauntletGlowMat) {
      rig.gauntletGlowMat.emissive.setHex(0x704c08);
      rig.gauntletGlowMat.emissiveIntensity = 0.45;
    }
    if (rig.hitFlashT <= 0 && rig.gloveMats.length) {
      for (const gm of rig.gloveMats) { gm.emissive.setHex(0x000000); gm.emissiveIntensity = 0; }
    }

    if (f.ko) {
      // Toppled on ground
      rig.windupKey = '';
      rig.windupElapsed = 0;
      bodyRoll = Math.PI * 0.48;
      bodyY = -0.28;
      armLX = -0.4; armRX = -0.4;
    } else if (act) {
      if (act.kind === 'block') {
        rig.windupKey = '';
        rig.blockAge += dt;
        rig.shieldGroup.visible = true;
        // Universal deflect window: reads per-weapon parry window (Kiếm 0.25s, Thiết Phiến 0.26s, khác 0.18s)
        const deflectWin = WEAPONS[curW]?.parry?.window ?? 0.18;
        const isParryFlash = rig.blockAge < deflectWin;
        rig.shieldMat.color.setHex(isParryFlash ? 0xe08200 : 0x0e8ec8);
        rig.shieldMat.opacity = isParryFlash ? 0.46 : 0.34 + Math.sin(elapsed * 10) * 0.04;
        rig.shieldRimMat.color.setHex(isParryFlash ? 0xffb800 : 0x2ce4ff);
        rig.shieldRimMat.opacity = isParryFlash ? 1.0 : 0.9;
        if (rig.parryGlint && isParryFlash) {
          rig.parryGlint.group.visible = true;
          const u = rig.blockAge / deflectWin;
          const sc = 0.75 + Math.sin(u * Math.PI) * 0.55;
          rig.parryGlint.group.scale.setScalar(sc);
          rig.parryGlint.group.rotation.z = elapsed * 10;
          rig.parryGlint.mat.opacity = 1 - u * 0.35;
        }
        bodyPitch = -0.08;
        armLX = -1.45; armLZ = -0.35;
        armRX = -1.45; armRZ = 0.35;
        const activeBladeMat = curW === 'sword' ? rig.weaponGlowMat
          : curW === 'dao' ? rig.daoGlowMat
          : curW === 'spear' ? rig.spearGlowMat
          : curW === 'quat' ? rig.wRefs?.quat?.glowMat
          : curW === 'con' ? rig.wRefs?.con?.glowMat
          : curW === 'trao' ? rig.wRefs?.trao?.glowMat
          : null;
        if (activeBladeMat && isParryFlash) {
          activeBladeMat.emissive.setHex(0xffe878);
          activeBladeMat.emissiveIntensity = 1.35;
        }
      } else if (act.kind === 'dodge') {
        rig.windupKey = '';
        bodyPitch = 0.42;
        bodyY = -0.14;
        armLX = 0.6; armRX = 0.6;
        if (act.phase === 'dash') {
          rig.ghostTimer -= dt;
          if (rig.ghostTimer <= 0) {
            spawnDodgeGhost(rig);
            rig.ghostTimer = 0.045;
          }
        }
      } else if (act.kind === 'stun') {
        rig.windupKey = '';
        rig.stunGroup.visible = true;
        rig.stunGroup.rotation.y += dt * 5.8;
        bodyPitch = -0.24;
        bodyRoll = Math.sin(elapsed * 22) * 0.16;
        armLX = -0.3; armLZ = 0.55;
        armRX = -0.3; armRZ = -0.55;
      } else if (act.kind === 'light' || act.kind === 'heavy' || act.kind === 'skill' || act.kind === 'art') {
        const isWindup = act.phase === 'windup';
        const isActive = act.phase === 'active';
        const isHeavy = act.kind === 'heavy';
        const isSkill = act.kind === 'skill';
        const isArt = act.kind === 'art';
        const moveKey = act.move || act.kind;
        const actWeapon = act.weapon || curW;
        const moveDef = isArt ? ART : (WEAPONS[actWeapon]?.[moveKey] || WEAPONS[actWeapon]?.[act.kind]);

        // Smooth 60fps windup progress for telegraphs & charge animations!
        let windupProg = 0;
        if (isWindup) {
          const wDur = moveDef?.windup || 0.25;
          const nextKey = `${actWeapon}:${moveKey}`;
          if (rig.windupKey !== nextKey) {
            rig.windupKey = nextKey;
            rig.windupElapsed = Math.max(0, wDur - (act.t ?? wDur));
          } else {
            rig.windupElapsed += dt;
            const serverElapsed = Math.max(0, wDur - (act.t ?? 0));
            if (Math.abs(rig.windupElapsed - serverElapsed) > 0.14) rig.windupElapsed = serverElapsed;
          }
          windupProg = Math.min(1, Math.max(0.08, rig.windupElapsed / Math.max(0.05, wDur)));

          // Melee ground telegraph sector
          const telKey = isArt ? 'art' : `${actWeapon}:${moveKey}`;
          const tel = rig.telegraphs[telKey];
          if (tel) {
            tel.group.visible = true;
            const sweepScale = 0.14 + windupProg * 0.86;
            tel.sweepMesh.scale.set(sweepScale, 1, sweepScale);
            const pulse = 0.78 + Math.sin(elapsed * (tel.unblockable ? 28 : 18)) * 0.22;
            tel.rimMat.opacity = (tel.unblockable ? 0.95 : (isHeavy || isSkill) ? 0.88 : 0.65) * pulse;
            tel.sweepMat.opacity = (tel.unblockable ? 0.44 : (isHeavy || isSkill) ? 0.36 : 0.24) * (0.65 + windupProg * 0.35);
          }

          // Wuxia Red / Gold Glint Stars!
          if (act.glow === 'red' && rig.redGlint) {
            rig.redGlint.group.visible = true;
            rig.redGlint.group.rotation.z = elapsed * 14;
            rig.redGlint.group.scale.setScalar(0.7 + Math.sin(windupProg * Math.PI) * 0.75);
            rig.armorAura.visible = true;
            rig.armorColMat.color.setHex(0xe82414);
            rig.armorRingMat.color.setHex(0xff381c);
            rig.armorAura.rotation.y += dt * 8.5;
            if (rig.armorRings.length >= 2) {
              rig.armorRings[0].rotation.z += dt * 10;
              rig.armorRings[1].rotation.z -= dt * 12;
            }
          } else if (act.glow === 'gold' && rig.goldGlint) {
            rig.goldGlint.group.visible = true;
            rig.goldGlint.group.rotation.z = elapsed * 11;
            rig.goldGlint.group.scale.setScalar(0.6 + Math.sin(windupProg * Math.PI) * 0.65);
            if (moveDef?.armored) {
              rig.armorAura.visible = true;
              rig.armorColMat.color.setHex(0xe09a14);
              rig.armorRingMat.color.setHex(0xffd438);
              rig.armorAura.rotation.y += dt * 7.5;
            }
          }
        } else {
          rig.windupKey = '';
          rig.windupElapsed = 0;
        }

        if (isArt) {
          // THÁI CỰC CHƯỞNG (shared Yin-Yang palm strike!)
          if (isWindup) {
            if (rig.taijiDisc) {
              rig.taijiDisc.visible = true;
              rig.taijiDisc.rotation.z = -elapsed * 6.5;
              const ts = 0.55 + windupProg * 0.55;
              rig.taijiDisc.scale.setScalar(ts);
            }
            bodyPitch = -0.18;
            bodyYaw = -0.35 + Math.sin(elapsed * 18) * 0.08;
            armLX = -1.15; armLZ = 0.58;
            armRX = -1.15; armRZ = -0.58;
          } else {
            bodyPitch = 0.34;
            bodyYaw = 0;
            armLX = -1.78; armLZ = -0.12;
            armRX = -1.78; armRZ = 0.12;
          }
        } else if (act.move === 'kick') {
          if (isWindup) { legRX = 0.45; bodyPitch = -0.18; }
          else { legRX = -1.55; bodyPitch = -0.28; }
        } else if (actWeapon === 'dao') {
          if (isSkill) {
            // Loạn Hoa Trảm: rapid crisscrossing flurry!
            if (isWindup) {
              bodyPitch = 0.25;
              armLX = -1.45; armLZ = 0.85;
              armRX = -1.45; armRZ = -0.85;
              if (rig.daoGlowMat) { rig.daoGlowMat.emissive.setHex(0xff5238); rig.daoGlowMat.emissiveIntensity = 1.2 + windupProg * 0.8; }
              if (rig.daoGlintL) { rig.daoGlintL.group.visible = true; rig.daoGlintL.group.rotation.z = elapsed * 14; }
              if (rig.daoGlintR) { rig.daoGlintR.group.visible = true; rig.daoGlintR.group.rotation.z = -elapsed * 14; }
            } else {
              const flurry = Math.sin(elapsed * 42);
              bodyPitch = 0.22;
              bodyYaw = flurry * 0.95;
              armLX = -1.55; armLZ = flurry * 0.9;
              armRX = -1.55; armRZ = -flurry * 0.9;
              if (rig.daoGlowMat) { rig.daoGlowMat.emissive.setHex(0xffd24c); rig.daoGlowMat.emissiveIntensity = 1.3; }
            }
          } else if (isHeavy) {
            // Xoáy đao (360° whirl)
            if (isWindup) {
              bodyPitch = 0.18; bodyYaw = -0.95;
              armLX = -1.2; armLZ = 1.05; armRX = -1.2; armRZ = -1.05;
              if (rig.daoGlowMat) { rig.daoGlowMat.emissive.setHex(0xffcc30); rig.daoGlowMat.emissiveIntensity = 0.9 + windupProg; }
              if (rig.daoGlintR) { rig.daoGlintR.group.visible = true; rig.daoGlintR.group.rotation.z = elapsed * 12; }
            } else {
              bodyYaw = (elapsed * 24) % (Math.PI * 2);
              armLX = -1.5; armLZ = 1.1; armRX = -1.5; armRZ = -1.1;
              if (rig.daoGlowMat) { rig.daoGlowMat.emissive.setHex(0xffe478); rig.daoGlowMat.emissiveIntensity = 1.1; }
            }
          } else {
            const useR = rig.jabAlt > 0;
            if (isWindup) {
              bodyYaw = useR ? -0.65 : 0.65;
              if (useR) { armRX = -1.3; armRZ = -0.78; } else { armLX = -1.3; armLZ = 0.78; }
              if (rig.daoGlowMat) { rig.daoGlowMat.emissive.setHex(0x62f2ff); rig.daoGlowMat.emissiveIntensity = 0.85; }
            } else {
              bodyYaw = useR ? 0.78 : -0.78;
              if (useR) { armRX = -1.55; armRZ = 0.72; } else { armLX = -1.55; armLZ = -0.72; }
              if (rig.daoGlowMat) { rig.daoGlowMat.emissive.setHex(0x9efcf0); rig.daoGlowMat.emissiveIntensity = 0.75; }
            }
          }
        } else if (actWeapon === 'spear') {
          if (isSkill) {
            // Hồi Mã Thương (360° wide sweep)
            if (isWindup) {
              bodyPitch = 0.16; bodyYaw = -1.05;
              armRX = -1.35; armRZ = -0.95; armLX = -1.15; armLZ = 0.45;
              if (rig.spearGlowMat) { rig.spearGlowMat.emissive.setHex(0xffc824); rig.spearGlowMat.emissiveIntensity = 1.0 + windupProg * 1.1; }
              if (rig.spearTipGlint) { rig.spearTipGlint.group.visible = true; rig.spearTipGlint.group.rotation.z = elapsed * 14; rig.spearTipGlint.group.scale.setScalar(0.8 + windupProg * 0.8); }
            } else {
              bodyYaw = (elapsed * 20) % (Math.PI * 2);
              armRX = -1.52; armRZ = 0.55; armLX = -1.2; armLZ = -0.45;
              if (rig.spearGlowMat) { rig.spearGlowMat.emissive.setHex(0xff5228); rig.spearGlowMat.emissiveIntensity = 1.3; }
            }
          } else if (isHeavy) {
            // Quét thương (200° arc)
            if (isWindup) {
              bodyYaw = -0.92; armRX = -1.38; armRZ = -0.88; armLX = -1.05; armLZ = 0.4;
              if (rig.spearGlowMat) { rig.spearGlowMat.emissive.setHex(0xffd244); rig.spearGlowMat.emissiveIntensity = 0.85 + windupProg * 1.1; }
              if (rig.spearTipGlint) { rig.spearTipGlint.group.visible = true; rig.spearTipGlint.group.rotation.z = elapsed * 12; }
            } else {
              bodyYaw = 1.05; armRX = -1.48; armRZ = 0.88; armLX = -1.15; armLZ = -0.35;
              if (rig.spearGlowMat) { rig.spearGlowMat.emissive.setHex(0xffe87a); rig.spearGlowMat.emissiveIntensity = 1.0; }
            }
          } else {
            // Đâm thương (long thrust)
            if (isWindup) {
              bodyYaw = -0.48; armRX = -0.58; armRZ = -0.25; armLX = -1.2; armLZ = 0.35;
              if (rig.spearGlowMat) { rig.spearGlowMat.emissive.setHex(0x62f2ff); rig.spearGlowMat.emissiveIntensity = 0.9; }
              if (rig.spearTipGlint) { rig.spearTipGlint.group.visible = true; rig.spearTipGlint.mat.color.setHex(0x9efcf0); }
            } else {
              bodyYaw = 0.36; bodyPitch = 0.28; armRX = -1.72; armRZ = 0.08; armLX = -1.4; armLZ = 0.12;
              if (rig.spearGlowMat) { rig.spearGlowMat.emissive.setHex(0x9efcf0); rig.spearGlowMat.emissiveIntensity = 0.8; }
            }
          }
        } else if (actWeapon === 'boxer') {
          if (isSkill) {
            // Liên Hoàn Quyền: rapid 3-punch rush!
            if (isWindup) {
              bodyPitch = 0.26;
              armLX = -1.25; armRX = -1.25;
              if (rig.fistGlowL) { rig.fistGlowL.visible = true; rig.fistGlowL.material.color.setHex(0xffb830); rig.fistGlowL.scale.setScalar(0.65); }
              if (rig.fistGlowR) { rig.fistGlowR.visible = true; rig.fistGlowR.material.color.setHex(0xffb830); rig.fistGlowR.scale.setScalar(0.65); }
            } else {
              const flurry = Math.sin(elapsed * 38);
              bodyPitch = 0.24;
              bodyYaw = flurry * 0.55;
              armRX = flurry > 0 ? -1.85 : -0.9;
              armLX = flurry <= 0 ? -1.85 : -0.9;
              if (rig.fistGlowL) { rig.fistGlowL.visible = true; rig.fistGlowL.scale.setScalar(0.7); }
              if (rig.fistGlowR) { rig.fistGlowR.visible = true; rig.fistGlowR.scale.setScalar(0.7); }
            }
          } else if (isHeavy) {
            if (isWindup) {
              bodyYaw = -0.68; armRX = -0.9; armRZ = -0.88;
              if (rig.fistGlowR) {
                rig.fistGlowR.visible = true;
                rig.fistGlowR.material.color.setHex(0xff8e28);
                rig.fistGlowR.scale.setScalar(0.55 + windupProg * 0.45 + Math.sin(elapsed * 26) * 0.08);
              }
              if (rig.hitFlashT <= 0 && rig.gloveMats[1]) {
                rig.gloveMats[1].emissive.setHex(0xff8420);
                rig.gloveMats[1].emissiveIntensity = 0.7 + windupProg * 0.9;
              }
            } else {
              bodyYaw = 0.78; bodyPitch = 0.24; armRX = -1.85; armRZ = 0.35;
              if (rig.fistGlowR) { rig.fistGlowR.visible = true; rig.fistGlowR.scale.setScalar(0.75); }
            }
          } else {
            const useR = rig.jabAlt > 0;
            if (isWindup) {
              bodyYaw = useR ? -0.28 : 0.28;
              const fg = useR ? rig.fistGlowR : rig.fistGlowL;
              if (fg) { fg.visible = true; fg.material.color.setHex(0x8efcf0); fg.scale.setScalar(0.48); }
            } else {
              bodyYaw = useR ? 0.42 : -0.42;
              if (useR) armRX = -1.75; else armLX = -1.75;
              const fg = useR ? rig.fistGlowR : rig.fistGlowL;
              if (fg) { fg.visible = true; fg.material.color.setHex(0xffe87a); fg.scale.setScalar(0.58); }
            }
          }
        } else if (actWeapon === 'wrestler') {
          if (isSkill) {
            // Thiết Sơn Kháo: armored shoulder charge!
            if (isWindup) {
              bodyPitch = 0.32; bodyYaw = -0.82;
              armLX = -0.8; armLZ = 0.45; armRX = -1.2; armRZ = -0.25;
              if (rig.gauntletGlowMat) { rig.gauntletGlowMat.emissive.setHex(0xffb824); rig.gauntletGlowMat.emissiveIntensity = 1.1 + windupProg * 0.9; }
            } else {
              bodyPitch = 0.42; bodyYaw = 0.62;
              armLX = -1.35; armRX = -1.35;
            }
          } else if (isHeavy) {
            if (isWindup) {
              if (rig.gauntletGlowMat) {
                rig.gauntletGlowMat.emissive.setHex(0xff5a18);
                rig.gauntletGlowMat.emissiveIntensity = 1.1 + windupProg * 0.9;
              }
              bodyPitch = 0.28;
              armLX = -1.1; armLZ = 0.95;
              armRX = -1.1; armRZ = -0.95;
            } else {
              bodyPitch = 0.42;
              armLX = -1.6; armLZ = -0.4;
              armRX = -1.6; armRZ = 0.4;
            }
          } else {
            if (isWindup) {
              bodyPitch = -0.15; armLX = -0.9; armRX = -0.9;
              if (rig.gauntletGlowMat) {
                rig.gauntletGlowMat.emissive.setHex(0xffc642);
                rig.gauntletGlowMat.emissiveIntensity = 1.05;
              }
            } else {
              bodyPitch = 0.28; armLX = -1.75; armRX = -1.75;
            }
          }
        } else if (actWeapon === 'sword') {
          if (isSkill) {
            // Kiếm Khí: overhead/side qi-charge + Jade sightline beam!
            if (isWindup) {
              bodyYaw = -0.88; armRX = -1.65; armRZ = -0.55;
              if (rig.weaponGlowMat) { rig.weaponGlowMat.emissive.setHex(0x4ef5d2); rig.weaponGlowMat.emissiveIntensity = 1.1 + windupProg * 1.1; }
              if (rig.swordTipGlint) {
                rig.swordTipGlint.group.visible = true;
                rig.swordTipGlint.group.rotation.z = elapsed * 14;
                rig.swordTipGlint.group.scale.setScalar(0.75 + windupProg * 0.75);
                rig.swordTipGlint.mat.color.setHex(0x7efce0);
              }
              if (rig.aimRig) {
                rig.aimRig.group.visible = true;
                rig.aimRig.airBeam.scale.set(0.9, 1, 11);
                rig.aimRig.airCore.scale.set(0.32, 1, 11);
                rig.aimRig.groundBeam.scale.set(1.15, 1, 11);
                rig.aimRig.beamMat.color.setHex(0x4ef5d2);
                rig.aimRig.beamMat.opacity = 0.32 + windupProg * 0.42;
                rig.aimRig.coreMat.opacity = 0.55 + windupProg * 0.4;
                rig.aimRig.groundMat.color.setHex(0x52f8d4);
                rig.aimRig.groundMat.opacity = 0.24 + windupProg * 0.28;
                rig.aimRig.chargeGroup.visible = true;
                rig.aimRig.chargeRing.scale.setScalar(Math.max(0.3, 1.0 - windupProg * 0.65));
                rig.aimRig.chargeRingMat.color.setHex(0x7efce0);
                rig.aimRig.chargeOrb.scale.setScalar(0.24 + windupProg * 0.34);
                rig.aimRig.chargeOrbMat.color.setHex(0xfff6c0);
              }
            } else {
              bodyYaw = 0.95; armRX = -1.48; armRZ = 0.85;
              if (rig.weaponGlowMat) { rig.weaponGlowMat.emissive.setHex(0x7efce0); rig.weaponGlowMat.emissiveIntensity = 1.25; }
            }
          } else if (isHeavy) {
            if (isWindup) {
              bodyYaw = -0.68; armRX = -0.5; armRZ = -0.55;
              if (rig.weaponGlowMat) {
                rig.weaponGlowMat.emissive.setHex(0xffd252);
                rig.weaponGlowMat.emissiveIntensity = 0.85 + windupProg * 1.15;
              }
              if (rig.swordTipGlint) {
                rig.swordTipGlint.group.visible = true;
                rig.swordTipGlint.group.rotation.z = elapsed * 12;
                rig.swordTipGlint.group.scale.setScalar(0.65 + windupProg * 0.85);
                rig.swordTipGlint.mat.color.setHex(0xffe878);
              }
            } else {
              bodyYaw = 0.48; bodyPitch = 0.34; armRX = -1.68; armRZ = 0.05;
              if (rig.weaponGlowMat) { rig.weaponGlowMat.emissive.setHex(0xffe87a); rig.weaponGlowMat.emissiveIntensity = 1.1; }
            }
          } else {
            if (isWindup) {
              bodyYaw = -0.82; armRX = -1.35; armRZ = -0.82;
              if (rig.weaponGlowMat) { rig.weaponGlowMat.emissive.setHex(0x62f0ff); rig.weaponGlowMat.emissiveIntensity = 0.95; }
              if (rig.swordTipGlint) {
                rig.swordTipGlint.group.visible = true;
                rig.swordTipGlint.group.scale.setScalar(0.55);
                rig.swordTipGlint.mat.color.setHex(0x8ef8ff);
              }
            } else {
              bodyYaw = 0.88; armRX = -1.45; armRZ = 0.78;
              if (rig.weaponGlowMat) { rig.weaponGlowMat.emissive.setHex(0x9ef8ff); rig.weaponGlowMat.emissiveIntensity = 0.8; }
            }
          }
        } else if (actWeapon === 'archer') {
          if (isWindup) {
            bodyYaw = -0.55;
            armLX = -1.52; armLZ = 0.1;
            armRX = -1.42; armRZ = -0.35;
            if (rig.bowArrowMesh) {
              rig.bowArrowMesh.visible = true;
              rig.bowArrowMesh.position.z = isHeavy || isSkill ? -0.04 - windupProg * 0.18 : -0.06;
            }
            if (rig.bowGlowMat) {
              rig.bowGlowMat.emissiveIntensity = isHeavy || isSkill ? 1.1 + windupProg * 1.4 + Math.sin(elapsed * 24) * 0.35 : 0.75;
            }
            if (rig.aimRig) {
              rig.aimRig.group.visible = true;
              const len = isHeavy ? 19.5 : isSkill ? 17.0 : 12.5;
              const width = isHeavy ? Math.max(0.32, 1.35 - windupProg * 0.9) : isSkill ? 0.8 : 0.65;
              rig.aimRig.airBeam.scale.set(width, 1, len);
              rig.aimRig.airCore.scale.set(width * 0.38, 1, len);
              rig.aimRig.groundBeam.scale.set(width * 1.15, 1, len);
              if (isSkill) {
                rig.aimRig.fanBeamL.visible = true;
                rig.aimRig.fanBeamR.visible = true;
                rig.aimRig.fanBeamL.scale.set(width * 0.85, 1, len);
                rig.aimRig.fanBeamR.scale.set(width * 0.85, 1, len);
              }
              rig.aimRig.beamMat.color.setHex(isHeavy ? (windupProg > 0.72 ? 0xff7b24 : 0xffd252) : isSkill ? 0x52f8d4 : 0x8ef4ff);
              rig.aimRig.beamMat.opacity = isHeavy || isSkill ? 0.32 + windupProg * 0.48 : 0.34;
              rig.aimRig.coreMat.opacity = isHeavy || isSkill ? 0.45 + windupProg * 0.52 : 0.55;
              rig.aimRig.groundMat.color.setHex(isHeavy ? 0xff9a2e : isSkill ? 0x52f8d4 : 0x7ef2ff);
              rig.aimRig.groundMat.opacity = isHeavy || isSkill ? 0.24 + windupProg * 0.34 : 0.22;

              rig.aimRig.chargeGroup.visible = true;
              const ringSc = isHeavy || isSkill ? Math.max(0.28, 1.25 - windupProg * 0.92) : 0.48;
              rig.aimRig.chargeRing.scale.setScalar(ringSc);
              rig.aimRig.chargeRing.rotation.z = elapsed * (isHeavy || isSkill ? 9 : 5);
              rig.aimRig.chargeRingMat.color.setHex(isHeavy ? 0xffb834 : isSkill ? 0x62f8dc : 0x9ef6ff);
              rig.aimRig.chargeOrb.scale.setScalar(isHeavy || isSkill ? 0.22 + windupProg * 0.42 : 0.22);
              rig.aimRig.chargeOrbMat.color.setHex(isHeavy ? 0xfff29a : 0xe8ffff);

              if (isHeavy || isSkill) {
                rig.chargeSparkTimer -= dt;
                if (rig.chargeSparkTimer <= 0) {
                  rig.chargeSparkTimer = 0.065;
                  const bx = rig.x + Math.sin(rig.face) * 0.92;
                  const bz = rig.z + Math.cos(rig.face) * 0.92;
                  spawnParticles(bx + (Math.random() - 0.5) * 0.55, 1.08 + (Math.random() - 0.5) * 0.35, bz + (Math.random() - 0.5) * 0.55, 1, isHeavy ? 0xffd24c : 0x7efce0, {
                    speed: 1.4, up: 1.2, gravity: 2, life: 0.24, scale: 0.75,
                  });
                }
              }
            }
          } else {
            bodyYaw = -0.35;
            armLX = -1.48;
            armRX = -0.8; armRZ = -0.55;
          }
        } else if (actWeapon === 'con') {
          const cr = rig.wRefs?.con;
          if (isSkill || isHeavy) {
            if (isWindup) {
              bodyPitch = 0.15; bodyYaw = -0.95;
              armRX = -1.38; armRZ = -0.78; armLX = -1.25; armLZ = 0.42;
              if (cr) {
                cr.glowMat.emissive.setHex(isSkill ? 0xff6218 : 0xffc824);
                cr.glowMat.emissiveIntensity = 1.1 + windupProg * 1.1;
                cr.glintA.group.visible = true; cr.glintA.group.rotation.z = elapsed * 14;
                cr.glintB.group.visible = true; cr.glintB.group.rotation.z = -elapsed * 14;
              }
            } else {
              bodyYaw = (elapsed * (isSkill ? 30 : 22)) % (Math.PI * 2);
              armRX = -1.45; armRZ = 0.15; armLX = -1.45; armLZ = -0.15;
              if (cr) {
                cr.group.rotation.z = elapsed * (isSkill ? 22 : 14);
                cr.glowMat.emissive.setHex(0xff8c24);
                cr.glowMat.emissiveIntensity = 1.3;
              }
            }
          } else {
            if (isWindup) {
              bodyYaw = -0.5; armRX = -0.72; armRZ = -0.32; armLX = -1.15; armLZ = 0.35;
              if (cr) { cr.glowMat.emissive.setHex(0x62f2ff); cr.glowMat.emissiveIntensity = 0.85; }
            } else {
              bodyYaw = 0.48; bodyPitch = 0.24; armRX = -1.68; armRZ = 0.1; armLX = -1.38; armLZ = 0.18;
              if (cr) { cr.glowMat.emissive.setHex(0xffe478); cr.glowMat.emissiveIntensity = 0.9; }
            }
          }
        } else if (actWeapon === 'quat') {
          const qr = rig.wRefs?.quat;
          if (isSkill) {
            // Phiến Phong: mở rộng quạt + 3 tia ngắm gió ngọc
            if (isWindup) {
              bodyYaw = -0.82; armRX = -1.55; armRZ = -0.68;
              if (qr) {
                qr.ribsPivot.scale.set(1.22, 1.15, 1);
                qr.glowMat.emissive.setHex(0x4ef5c8);
                qr.glowMat.emissiveIntensity = 1.1 + windupProg;
                qr.glint.group.visible = true; qr.glint.group.rotation.z = elapsed * 14;
              }
              if (rig.aimRig) {
                rig.aimRig.group.visible = true;
                rig.aimRig.airBeam.scale.set(0.85, 1, 9);
                rig.aimRig.airCore.scale.set(0.3, 1, 9);
                rig.aimRig.groundBeam.scale.set(1.05, 1, 9);
                rig.aimRig.fanBeamL.visible = true;
                rig.aimRig.fanBeamR.visible = true;
                rig.aimRig.fanBeamL.scale.set(0.7, 1, 9);
                rig.aimRig.fanBeamR.scale.set(0.7, 1, 9);
                rig.aimRig.beamMat.color.setHex(0x4ef5c8);
                rig.aimRig.beamMat.opacity = 0.34 + windupProg * 0.4;
                rig.aimRig.coreMat.opacity = 0.5 + windupProg * 0.4;
                rig.aimRig.groundMat.color.setHex(0x52f8d4);
                rig.aimRig.groundMat.opacity = 0.24 + windupProg * 0.25;
                rig.aimRig.chargeGroup.visible = true;
                rig.aimRig.chargeRing.scale.setScalar(Math.max(0.3, 1.0 - windupProg * 0.65));
                rig.aimRig.chargeRingMat.color.setHex(0x7efce0);
                rig.aimRig.chargeOrb.scale.setScalar(0.22 + windupProg * 0.3);
              }
            } else {
              bodyYaw = 0.96; armRX = -1.42; armRZ = 0.85;
              if (qr) { qr.ribsPivot.scale.set(1.25, 1.18, 1); qr.glowMat.emissive.setHex(0x7efce0); qr.glowMat.emissiveIntensity = 1.2; }
            }
          } else if (isHeavy) {
            // Điểm huyệt: gập quạt đâm thẳng sắc bén
            if (isWindup) {
              bodyYaw = -0.58; armRX = -0.62; armRZ = -0.35;
              if (qr) {
                qr.ribsPivot.scale.set(0.28, 1.12, 1);
                qr.glowMat.emissive.setHex(0xffd23c);
                qr.glowMat.emissiveIntensity = 1.0 + windupProg;
                qr.glint.group.visible = true; qr.glint.group.rotation.z = elapsed * 14;
              }
            } else {
              bodyYaw = 0.44; bodyPitch = 0.28; armRX = -1.72; armRZ = 0.08;
              if (qr) { qr.ribsPivot.scale.set(0.3, 1.15, 1); qr.glowMat.emissive.setHex(0xffe87a); qr.glowMat.emissiveIntensity = 1.1; }
            }
          } else {
            if (isWindup) {
              bodyYaw = -0.68; armRX = -1.28; armRZ = -0.72;
              if (qr) { qr.glowMat.emissive.setHex(0x62f2e8); qr.glowMat.emissiveIntensity = 0.85; }
            } else {
              bodyYaw = 0.82; armRX = -1.45; armRZ = 0.72;
              if (qr) { qr.glowMat.emissive.setHex(0x9efcf0); qr.glowMat.emissiveIntensity = 0.8; }
            }
          }
        } else if (actWeapon === 'tieu') {
          const tr = rig.wRefs?.tieu;
          if (isWindup) {
            bodyYaw = isSkill ? -0.92 : -0.62;
            armRX = -1.46; armRZ = isSkill ? -0.82 : -0.45;
            armLX = isSkill ? -1.38 : -0.9; armLZ = isSkill ? 0.72 : 0.25;
            if (tr) {
              tr.glowMat.emissive.setHex(isSkill ? 0xff74c4 : isHeavy ? 0xffb834 : 0xc6a8ff);
              tr.glowMat.emissiveIntensity = 0.9 + windupProg * 1.1;
            }
            if (rig.aimRig) {
              rig.aimRig.group.visible = true;
              const len = isHeavy ? 15.5 : isSkill ? 12.0 : 11.0;
              rig.aimRig.airBeam.scale.set(0.62, 1, len);
              rig.aimRig.airCore.scale.set(0.24, 1, len);
              rig.aimRig.groundBeam.scale.set(0.78, 1, len);
              if (isSkill || isHeavy) {
                rig.aimRig.fanBeamL.visible = true;
                rig.aimRig.fanBeamR.visible = true;
                rig.aimRig.fanBeamL.scale.set(0.55, 1, len);
                rig.aimRig.fanBeamR.scale.set(0.55, 1, len);
              }
              const col = isSkill ? 0xff78c8 : isHeavy ? 0xffb834 : 0xc6a8ff;
              rig.aimRig.beamMat.color.setHex(col);
              rig.aimRig.beamMat.opacity = 0.28 + windupProg * 0.42;
              rig.aimRig.coreMat.opacity = 0.45 + windupProg * 0.45;
              rig.aimRig.groundMat.color.setHex(col);
              rig.aimRig.groundMat.opacity = 0.2 + windupProg * 0.28;
              rig.aimRig.chargeGroup.visible = true;
              rig.aimRig.chargeRing.scale.setScalar(Math.max(0.28, 1.0 - windupProg * 0.65));
              rig.aimRig.chargeRingMat.color.setHex(col);
              rig.aimRig.chargeOrb.scale.setScalar(0.2 + windupProg * 0.3);
            }
          } else {
            bodyYaw = 0.72; bodyPitch = 0.2;
            armRX = -1.68; armRZ = 0.52;
            armLX = isSkill ? -1.55 : -0.6; armLZ = isSkill ? -0.45 : 0.2;
          }
        } else if (actWeapon === 'roi') {
          const rr = rig.wRefs?.roi;
          if (isSkill) {
            if (isWindup) {
              bodyYaw = -0.95; armRX = -1.52; armRZ = -0.9;
              if (rr) { rr.glowMat.emissive.setHex(0xd47aff); rr.glowMat.emissiveIntensity = 1.2 + windupProg; rr.glint.group.visible = true; }
            } else {
              const fl = Math.sin(elapsed * 32);
              bodyYaw = fl * 0.95; armRX = -1.55; armRZ = fl * 0.95;
              if (rr) { rr.glowMat.emissive.setHex(0xffd244); rr.glowMat.emissiveIntensity = 1.3; }
            }
          } else if (isHeavy) {
            if (isWindup) {
              bodyYaw = -0.82; armRX = -1.65; armRZ = -0.7;
              if (rr) { rr.glowMat.emissive.setHex(0xffd244); rr.glowMat.emissiveIntensity = 1.1 + windupProg; rr.glint.group.visible = true; rr.glint.group.rotation.z = elapsed * 14; }
            } else {
              // Giật ngược roi kéo đối thủ về phía mình!
              bodyPitch = -0.22; bodyYaw = 0.68; armRX = -1.1; armRZ = -0.55;
              if (rr) { rr.glowMat.emissive.setHex(0xffe87a); rr.glowMat.emissiveIntensity = 1.2; }
            }
          } else {
            if (isWindup) {
              bodyYaw = -0.7; armRX = -1.45; armRZ = -0.78;
            } else {
              bodyYaw = 0.75; bodyPitch = 0.16; armRX = -1.65; armRZ = 0.62;
              if (rr) { rr.glowMat.emissive.setHex(0xd88cff); rr.glowMat.emissiveIntensity = 0.95; }
            }
          }
        } else if (actWeapon === 'chuy') {
          const hr = rig.wRefs?.chuy;
          if (isHeavy || isSkill) {
            // Giơ đại chuỳ cao quá đầu rồi bổ sầm xuống đất!
            if (isWindup) {
              bodyPitch = -0.26;
              bodyY += isSkill ? windupProg * 0.34 : windupProg * 0.14;
              armRX = -2.65; armRZ = -0.18;
              armLX = -2.45; armLZ = 0.25;
              if (hr) {
                hr.glowMat.emissive.setHex(isHeavy ? 0xff2c1a : 0xffb824);
                hr.glowMat.emissiveIntensity = 0.9 + windupProg * 1.4;
                hr.glint.group.visible = true;
                hr.glint.group.rotation.z = elapsed * 12;
                hr.glint.group.scale.setScalar(0.8 + windupProg * 0.85);
              }
            } else {
              bodyPitch = 0.46; bodyY = -0.12;
              armRX = -0.95; armRZ = 0.12;
              armLX = -1.05; armLZ = -0.12;
              if (hr) { hr.glowMat.emissive.setHex(isHeavy ? 0xff5224 : 0xffd23c); hr.glowMat.emissiveIntensity = 1.3; }
            }
          } else {
            if (isWindup) {
              bodyYaw = -0.88; armRX = -1.55; armRZ = -0.88;
              if (hr) { hr.glowMat.emissive.setHex(0xffb834); hr.glowMat.emissiveIntensity = 0.85; }
            } else {
              bodyYaw = 0.96; bodyPitch = 0.22; armRX = -1.48; armRZ = 0.82;
              if (hr) { hr.glowMat.emissive.setHex(0xffd24c); hr.glowMat.emissiveIntensity = 1.0; }
            }
          }
        } else if (actWeapon === 'trao') {
          const cr = rig.wRefs?.trao;
          if (isSkill) {
            if (isWindup) {
              bodyPitch = 0.34;
              armLX = -1.45; armLZ = 0.82;
              armRX = -1.45; armRZ = -0.82;
              if (cr) {
                cr.glowMat.emissive.setHex(0xff5a28); cr.glowMat.emissiveIntensity = 1.2 + windupProg;
                cr.glintL.group.visible = true; cr.glintR.group.visible = true;
              }
            } else {
              const fl = Math.sin(elapsed * 52);
              bodyPitch = 0.32; bodyYaw = fl * 0.95;
              armLX = -1.65; armLZ = fl * 0.95;
              armRX = -1.65; armRZ = -fl * 0.95;
              if (cr) { cr.glowMat.emissive.setHex(0xffd23c); cr.glowMat.emissiveIntensity = 1.4; }
            }
          } else if (isHeavy) {
            if (isWindup) {
              bodyPitch = 0.38; bodyY = -0.1;
              armLX = -1.35; armLZ = 0.92; armRX = -1.35; armRZ = -0.92;
              if (cr) {
                cr.glowMat.emissive.setHex(0xffb824); cr.glowMat.emissiveIntensity = 1.0 + windupProg;
                cr.glintL.group.visible = true; cr.glintR.group.visible = true;
              }
            } else {
              bodyPitch = 0.42;
              armLX = -1.85; armLZ = -0.32; armRX = -1.85; armRZ = 0.32;
              if (cr) { cr.glowMat.emissive.setHex(0xffe87a); cr.glowMat.emissiveIntensity = 1.25; }
            }
          } else {
            const useR = rig.jabAlt > 0;
            if (isWindup) {
              bodyYaw = useR ? -0.58 : 0.58;
              if (useR) { armRX = -1.35; armRZ = -0.78; } else { armLX = -1.35; armLZ = 0.78; }
              if (cr) { cr.glowMat.emissive.setHex(0x52f8dc); cr.glowMat.emissiveIntensity = 0.9; }
            } else {
              bodyYaw = useR ? 0.72 : -0.72; bodyPitch = 0.22;
              if (useR) { armRX = -1.72; armRZ = 0.68; } else { armLX = -1.72; armLZ = -0.68; }
              if (cr) { cr.glowMat.emissive.setHex(0x9efcf0); cr.glowMat.emissiveIntensity = 0.85; }
            }
          }
        }
        if (isActive) bodyPitch += 0.06;
      }
    } else {
      rig.windupKey = '';
      rig.windupElapsed = 0;
    }

    // Apply smoothed limb rotations
    const rRate = 22;
    rig.bodyGroup.position.y = ease(rig.bodyGroup.position.y, bodyY, rRate, dt);
    rig.bodyGroup.rotation.x = ease(rig.bodyGroup.rotation.x, bodyPitch, rRate, dt);
    rig.bodyGroup.rotation.z = ease(rig.bodyGroup.rotation.z, bodyRoll, rRate, dt);
    rig.bodyGroup.rotation.y = ease(rig.bodyGroup.rotation.y, bodyYaw, rRate, dt);
    rig.armLPivot.rotation.x = ease(rig.armLPivot.rotation.x, armLX, rRate, dt);
    rig.armLPivot.rotation.z = ease(rig.armLPivot.rotation.z, armLZ, rRate, dt);
    rig.armRPivot.rotation.x = ease(rig.armRPivot.rotation.x, armRX, rRate, dt);
    rig.armRPivot.rotation.z = ease(rig.armRPivot.rotation.z, armRZ, rRate, dt);
    rig.legLPivot.rotation.x = ease(rig.legLPivot.rotation.x, legLX, rRate, dt);
    rig.legRPivot.rotation.x = ease(rig.legRPivot.rotation.x, legRX, rRate, dt);

    if (rig.scarfPivot) {
      rig.scarfPivot.rotation.x = 0.18 + Math.min(0.7, speed * 0.09) + Math.sin(elapsed * 8) * 0.08;
    }
  }

  // ---------- First-Person Viewmodel (12 weapons) & Camera Helpers ----------

  function ensureFpRig() {
    if (fpRig) return fpRig;
    const root = new T.Group();
    root.visible = false;
    camera.add(root);

    const sleeveMat = new T.MeshStandardMaterial({ color: ME_HEX, roughness: 0.72, flatShading: true });
    const fpCrimsonMat = new T.MeshStandardMaterial({ color: 0xd92626, emissive: 0x420808, emissiveIntensity: 0.25, roughness: 0.6 });
    const fpLacquerMat = new T.MeshStandardMaterial({ color: 0x3b1f16, roughness: 0.55, flatShading: true });
    const fpWhipMat = new T.MeshStandardMaterial({ color: 0x4b2a5c, roughness: 0.52, metalness: 0.32 });
    const fpSteelMat = steelMat.clone();
    const fpGoldMat = goldMat.clone();

    const armL = new T.Group();
    const armR = new T.Group();
    const foreGeo = new T.BoxGeometry(0.1, 0.1, 0.44);
    const handGeo = new T.BoxGeometry(0.095, 0.095, 0.11);
    const aLM = new T.Mesh(foreGeo, sleeveMat);
    aLM.position.set(0, 0, 0.14);
    const hLM = new T.Mesh(handGeo, skinMat);
    hLM.position.set(0, 0, -0.1);
    armL.add(aLM, hLM);

    const aRM = new T.Mesh(foreGeo, sleeveMat);
    aRM.position.set(0, 0, 0.14);
    const hRM = new T.Mesh(handGeo, skinMat);
    hRM.position.set(0, 0, -0.1);
    armR.add(aRM, hRM);

    root.add(armL, armR);

    // Block / deflect luminous arc along lower-center screen edge when blocking in FP
    const shieldMat = new T.MeshBasicMaterial({
      color: 0x26c8f5, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending,
    });
    const shieldRimMat = new T.MeshBasicMaterial({
      color: 0x9ef6ff, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending,
    });
    const fpShield = new T.Group();
    fpShield.position.set(0, -0.1, -0.48);
    const shPlane = new T.Mesh(new T.RingGeometry(0.18, 0.34, 24, 1, 0, Math.PI), shieldMat);
    shPlane.position.y = -0.12;
    const shRim = new T.Mesh(new T.TorusGeometry(0.34, 0.012, 6, 24, Math.PI), shieldRimMat);
    shRim.position.y = -0.12;
    fpShield.add(shPlane, shRim);
    fpShield.visible = false;
    root.add(fpShield);

    const weapons = {};
    const addW = (id, list) => {
      for (const o of list) o.visible = false;
      weapons[id] = list;
    };

    // 1. Boxer: đôi găng đấm bốc
    {
      const gMat = new T.MeshStandardMaterial({ color: 0x1ee0b5, roughness: 0.32, metalness: 0.15 });
      const gL = new T.Mesh(new T.SphereGeometry(0.11, 10, 8), gMat);
      gL.scale.set(1.05, 1.0, 1.25);
      gL.position.set(0, 0.01, -0.16);
      const gR = gL.clone();
      armL.add(gL);
      armR.add(gR);
      addW('boxer', [gL, gR]);
    }
    // 2. Wrestler: vòng đồng quấn tay
    {
      const rL = new T.Mesh(new T.TorusGeometry(0.075, 0.024, 6, 12), fpGoldMat);
      rL.position.set(0, 0, -0.06);
      const rR = rL.clone();
      armL.add(rL);
      armR.add(rR);
      addW('wrestler', [rL, rR]);
    }
    // 3. Sword: kiếm thép dài
    {
      const g = new T.Group();
      g.position.set(0, 0.02, -0.12);
      g.rotation.set(-0.62, 0.18, 0.12);
      const hilt = new T.Mesh(new T.CylinderGeometry(0.018, 0.02, 0.18, 6), darkClothMat);
      const guard = new T.Mesh(new T.BoxGeometry(0.16, 0.028, 0.04), fpGoldMat);
      guard.position.y = 0.09;
      const blade = new T.Mesh(new T.BoxGeometry(0.04, 0.78, 0.016), fpSteelMat);
      blade.position.y = 0.49;
      const tip = new T.Mesh(new T.ConeGeometry(0.03, 0.14, 4), fpSteelMat);
      tip.position.y = 0.94;
      tip.rotation.y = Math.PI / 4;
      g.add(hilt, guard, blade, tip);
      armR.add(g);
      addW('sword', [g]);
    }
    // 4. Archer: cung gỗ + mũi tên trên tay trái
    {
      const g = new T.Group();
      g.position.set(0.04, 0.06, -0.18);
      g.rotation.set(0, 0.22, -0.18);
      const arc = new T.Mesh(new T.TorusGeometry(0.36, 0.022, 6, 16, Math.PI * 1.12), woodMat);
      arc.rotation.y = Math.PI / 2;
      arc.rotation.z = -Math.PI * 0.56;
      const str = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 0.68, 4), new T.MeshBasicMaterial({ color: 0xf4ecd4 }));
      str.position.z = 0.08;
      const arr = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 0.56, 5), woodMat);
      arr.rotation.x = Math.PI / 2;
      arr.position.set(0.02, 0, -0.14);
      const tip = new T.Mesh(new T.ConeGeometry(0.026, 0.09, 5), fpGoldMat);
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(0.02, 0, -0.44);
      g.add(arc, str, arr, tip);
      armL.add(g);
      addW('archer', [g]);
    }
    // 5. Song đao: hai thanh đao cong hai tay
    {
      const mkDao = s => {
        const g = new T.Group();
        g.position.set(0, 0.02, -0.12);
        g.rotation.set(-0.68, -0.15 * s, 0.18 * s);
        const hilt = new T.Mesh(new T.CylinderGeometry(0.016, 0.018, 0.15, 6), darkClothMat);
        const gd = new T.Mesh(new T.CylinderGeometry(0.052, 0.052, 0.018, 8), fpGoldMat);
        gd.position.y = 0.08;
        const b1 = new T.Mesh(new T.BoxGeometry(0.048, 0.34, 0.016), fpSteelMat);
        b1.position.set(0.01 * s, 0.25, 0);
        const b2 = new T.Mesh(new T.BoxGeometry(0.06, 0.28, 0.014), fpSteelMat);
        b2.position.set(0.042 * s, 0.52, 0);
        b2.rotation.z = -0.22 * s;
        g.add(hilt, gd, b1, b2);
        return g;
      };
      const dR = mkDao(1), dL = mkDao(-1);
      armR.add(dR);
      armL.add(dL);
      addW('dao', [dR, dL]);
    }
    // 6. Thương: cán dài chĩa thẳng về trước có tua đỏ
    {
      const g = new T.Group();
      g.position.set(-0.04, 0.02, -0.14);
      g.rotation.set(-1.18, 0.14, 0.08);
      const sh = new T.Mesh(new T.CylinderGeometry(0.018, 0.02, 1.05, 7), fpLacquerMat);
      sh.position.y = 0.35;
      const col = new T.Mesh(new T.CylinderGeometry(0.03, 0.024, 0.07, 7), fpGoldMat);
      col.position.y = 0.88;
      const tas = new T.Mesh(new T.ConeGeometry(0.068, 0.2, 7), fpCrimsonMat);
      tas.position.y = 0.78;
      const hd = new T.Mesh(new T.ConeGeometry(0.052, 0.28, 4), fpSteelMat);
      hd.position.y = 1.05;
      hd.rotation.y = Math.PI / 4;
      hd.scale.set(1, 1, 0.5);
      g.add(sh, col, tas, hd);
      armR.add(g);
      addW('spear', [g]);
    }
    // 7. Côn: gậy dài vắt chéo hai đầu bịt đồng
    {
      const g = new T.Group();
      g.position.set(-0.08, 0.04, -0.14);
      g.rotation.set(-0.85, 0.25, 0.42);
      const staffMat = new T.MeshStandardMaterial({ color: 0x8b4a22, roughness: 0.52, flatShading: true });
      const sh = new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 1.18, 8), staffMat);
      sh.position.y = 0.22;
      const c1 = new T.Mesh(new T.CylinderGeometry(0.029, 0.027, 0.12, 8), fpGoldMat);
      c1.position.y = 0.8;
      const c2 = c1.clone();
      c2.position.y = -0.36;
      g.add(sh, c1, c2);
      armR.add(g);
      addW('con', [g]);
    }
    // 8. Thiết Phiến: quạt sắt mở xoè sắc nét bên phải
    {
      const g = new T.Group();
      g.position.set(-0.02, 0.04, -0.14);
      g.rotation.set(-0.35, -0.45, 0.14);
      const clothMat = new T.MeshStandardMaterial({ color: 0x163834, roughness: 0.6, side: T.DoubleSide });
      const leaf = new T.Mesh(new T.RingGeometry(0.08, 0.36, 14, 1, Math.PI * 0.14, Math.PI * 0.72), clothMat);
      const rim = new T.Mesh(new T.RingGeometry(0.33, 0.375, 14, 1, Math.PI * 0.14, Math.PI * 0.72), fpSteelMat);
      rim.position.z = 0.003;
      g.add(leaf, rim);
      for (let i = 0; i < 7; i++) {
        const a = -0.7 + (i / 6) * 1.4;
        const rb = new T.Mesh(new T.BoxGeometry(0.012, 0.37, 0.008), i === 0 || i === 6 ? fpGoldMat : fpSteelMat);
        rb.position.set(Math.sin(a) * 0.18, Math.cos(a) * 0.18, 0.005);
        rb.rotation.z = -a;
        g.add(rb);
      }
      armR.add(g);
      addW('quat', [g]);
    }
    // 9. Phi Tiêu: 3 tiêu kim loại kẹp xoè trên tay phải
    {
      const g = new T.Group();
      g.position.set(-0.02, 0.04, -0.15);
      g.rotation.set(-0.92, 0.15, 0.1);
      for (let k = -1; k <= 1; k++) {
        const d = new T.Group();
        d.rotation.z = k * 0.25;
        d.position.x = k * 0.032;
        const body = new T.Mesh(new T.ConeGeometry(0.022, 0.24, 4), fpSteelMat);
        body.position.y = 0.14;
        const tail = new T.Mesh(new T.ConeGeometry(0.02, 0.1, 5), fpCrimsonMat);
        tail.position.y = -0.02;
        tail.rotation.x = Math.PI;
        d.add(body, tail);
        g.add(d);
      }
      armR.add(g);
      addW('tieu', [g]);
    }
    // 10. Nhuyễn Tiên: chuôi đồng + dây roi mềm uốn phía trước
    {
      const g = new T.Group();
      g.position.set(0, 0.02, -0.14);
      g.rotation.set(-0.85, 0.12, 0.08);
      const h = new T.Mesh(new T.CylinderGeometry(0.02, 0.022, 0.18, 7), darkClothMat);
      const gd = new T.Mesh(new T.TorusGeometry(0.036, 0.01, 5, 10), fpGoldMat);
      gd.position.y = 0.09;
      g.add(h, gd);
      let prev = g;
      for (let i = 0; i < 4; i++) {
        const seg = new T.Group();
        seg.position.y = i === 0 ? 0.1 : 0.17;
        seg.rotation.x = 0.24;
        seg.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
        const m = new T.Mesh(new T.CylinderGeometry(0.014 - i * 0.002, 0.016 - i * 0.002, 0.17, 6), i % 2 === 0 ? fpWhipMat : fpGoldMat);
        m.position.y = 0.085;
        seg.add(m);
        if (i === 3) {
          const tip = new T.Mesh(new T.ConeGeometry(0.028, 0.12, 4), fpSteelMat);
          tip.position.y = 0.2;
          seg.add(tip);
        }
        prev.add(seg);
        prev = seg;
      }
      armR.add(g);
      addW('roi', [g]);
    }
    // 11. Đại Chuỳ: búa bát giác lớn nặng tay
    {
      const g = new T.Group();
      g.position.set(-0.02, 0.02, -0.14);
      g.rotation.set(-0.72, 0.16, 0.16);
      const sh = new T.Mesh(new T.CylinderGeometry(0.024, 0.026, 0.68, 7), fpLacquerMat);
      sh.position.y = 0.24;
      const hdMat = new T.MeshStandardMaterial({ color: 0x3b444e, roughness: 0.38, metalness: 0.72, flatShading: true });
      const hd = new T.Mesh(new T.OctahedronGeometry(0.16, 1), hdMat);
      hd.position.y = 0.62;
      const band = new T.Mesh(new T.TorusGeometry(0.155, 0.02, 5, 10), fpGoldMat);
      band.position.y = 0.62;
      g.add(sh, hd, band);
      armR.add(g);
      addW('chuy', [g]);
    }
    // 12. Ưng Trảo: đôi móng vuốt sắt 3 ngón hai tay
    {
      const mkClaw = () => {
        const g = new T.Group();
        g.position.set(0, 0, -0.14);
        const plate = new T.Mesh(new T.BoxGeometry(0.12, 0.08, 0.1), fpGoldMat);
        g.add(plate);
        for (let k = -1; k <= 1; k++) {
          const c = new T.Mesh(new T.ConeGeometry(0.018, 0.26, 4), fpSteelMat);
          c.position.set(k * 0.04, 0.01, -0.16);
          c.rotation.x = -Math.PI / 2 - 0.16;
          g.add(c);
        }
        return g;
      };
      const cL = mkClaw(), cR = mkClaw();
      armL.add(cL);
      armR.add(cR);
      addW('trao', [cL, cR]);
    }

    fpRig = { root, armL, armR, weapons, fpShield, shieldMat, shieldRimMat };
    return fpRig;
  }

  function syncFpWeapon(wId) {
    if (!fpRig || !wId) return;
    if (fpCurrentWeapon && fpCurrentWeapon !== wId) {
      fpSwapAnimT = 0.24;
    }
    fpCurrentWeapon = wId;
    for (const [id, list] of Object.entries(fpRig.weapons)) {
      const show = id === wId;
      for (const obj of list) obj.visible = show;
    }
  }

  function setOwnRigVisibleForFp(me, hide) {
    if (!me) return;
    me.bodyGroup.visible = !hide;
    me.label.visible = !hide;
    me.orbitGroup.visible = !hide;
    if (me.groundRing) me.groundRing.visible = !hide;
    if (me.faceChevron) me.faceChevron.visible = !hide;
    if (hide) {
      me.shieldGroup.visible = false;
      me.invulnDome.visible = false;
      me.rallyGroup.visible = false;
      me.armorAura.visible = false;
      me.stunGroup.visible = false;
      if (me.redGlint) me.redGlint.group.visible = false;
      if (me.goldGlint) me.goldGlint.group.visible = false;
      if (me.parryGlint) me.parryGlint.group.visible = false;
    }
  }

  function updateFirstPersonViewmodel(me, dt) {
    ensureFpRig();
    const f = me?.lastState;
    if (!fpActiveNow || !f) {
      fpRig.root.visible = false;
      return;
    }
    fpRig.root.visible = true;
    const curW = f.weapon || me.weapon || me.style;
    if (curW !== fpCurrentWeapon) syncFpWeapon(curW);

    if (fpLocalSwingT > 0) fpLocalSwingT = Math.max(0, fpLocalSwingT - dt);
    if (fpSwapAnimT > 0) fpSwapAnimT = Math.max(0, fpSwapAnimT - dt);

    const noMotion = prefersReducedMotion();
    const walkBobY = noMotion ? 0 : Math.sin(me.walkPhase * 2) * 0.018;
    const walkBobX = noMotion ? 0 : Math.cos(me.walkPhase) * 0.016;
    const swapDip = fpSwapAnimT > 0 ? Math.sin((fpSwapAnimT / 0.24) * Math.PI) * 0.34 : 0;

    const sideX = camera.aspect < 0.85 ? 0.21 : 0.3;
    let lx = -sideX + walkBobX, ly = -0.19 + walkBobY - swapDip, lz = -0.46;
    let lrx = 0.08, lry = 0.14, lrz = -0.06;
    let rx = sideX + walkBobX, ry = -0.19 + walkBobY - swapDip, rz = -0.46;
    let rrx = 0.08, rry = -0.14, rrz = 0.06;

    const act = f.act;
    const blocking = act?.kind === 'block';
    fpRig.fpShield.visible = blocking;
    if (blocking) {
      const deflectWin = WEAPONS[curW]?.parry?.window ?? 0.18;
      const isParryFlash = me.blockAge < deflectWin;
      fpRig.shieldMat.color.setHex(isParryFlash ? 0xffa820 : 0x26c8f5);
      fpRig.shieldMat.opacity = isParryFlash ? 0.38 : 0.22;
      fpRig.shieldRimMat.color.setHex(isParryFlash ? 0xffe46b : 0x9ef6ff);
      lx = -0.18; ly = -0.22; lz = -0.38; lrz = -0.42;
      rx = 0.18; ry = -0.22; rz = -0.38; rrz = 0.42;
    } else if (act && (act.kind === 'light' || act.kind === 'heavy' || act.kind === 'skill' || act.kind === 'art')) {
      const isWindup = act.phase === 'windup';
      if (act.kind === 'art') {
        if (isWindup) {
          lx = -0.28; ly = -0.26; lz = -0.34;
          rx = 0.28; ry = -0.26; rz = -0.34;
        } else {
          lx = -0.14; ly = -0.18; lz = -0.68;
          rx = 0.14; ry = -0.18; rz = -0.68;
        }
      } else if (isWindup) {
        rx += 0.12; ry += 0.12; rz += 0.08;
        rrx = 0.45; rry = -0.38; rrz = -0.28;
        if (act.kind === 'heavy' || act.kind === 'skill') {
          ry += 0.08;
          lx -= 0.06; ly += 0.06;
        }
      } else {
        // Active / release punch or slash across view
        rx -= 0.18; ry -= 0.04; rz -= 0.26;
        rrx = -0.58; rry = 0.56; rrz = 0.42;
        if (curW === 'boxer' || curW === 'dao' || curW === 'trao' || curW === 'wrestler') {
          lx += 0.12; lz -= 0.18; lrx = -0.42; lry = -0.36;
        }
      }
    } else if (fpLocalSwingT > 0) {
      // Immediate local response (<16ms) right when player clicks/presses attack key!
      const u = 1 - fpLocalSwingT / 0.16;
      const punch = Math.sin(u * Math.PI);
      if (fpLocalSwingKind === 'heavy' || fpLocalSwingKind === 'skill' || fpLocalSwingKind === 'art') {
        rx += 0.08 - punch * 0.22;
        ry += 0.08 - punch * 0.1;
        rz -= punch * 0.22;
        rrx = -punch * 0.48;
        rry = punch * 0.42;
      } else {
        rx -= punch * 0.14;
        rz -= punch * 0.2;
        rrx = -punch * 0.36;
        rry = punch * 0.35;
      }
    } else if (act?.kind === 'stun') {
      ly -= 0.14; ry -= 0.14;
      lrz = -0.25; rrz = 0.25;
    }

    const r = 24;
    fpRig.armL.position.x = ease(fpRig.armL.position.x, lx, r, dt);
    fpRig.armL.position.y = ease(fpRig.armL.position.y, ly, r, dt);
    fpRig.armL.position.z = ease(fpRig.armL.position.z, lz, r, dt);
    fpRig.armL.rotation.x = ease(fpRig.armL.rotation.x, lrx, r, dt);
    fpRig.armL.rotation.y = ease(fpRig.armL.rotation.y, lry, r, dt);
    fpRig.armL.rotation.z = ease(fpRig.armL.rotation.z, lrz, r, dt);

    fpRig.armR.position.x = ease(fpRig.armR.position.x, rx, r, dt);
    fpRig.armR.position.y = ease(fpRig.armR.position.y, ry, r, dt);
    fpRig.armR.position.z = ease(fpRig.armR.position.z, rz, r, dt);
    fpRig.armR.rotation.x = ease(fpRig.armR.rotation.x, rrx, r, dt);
    fpRig.armR.rotation.y = ease(fpRig.armR.rotation.y, rry, r, dt);
    fpRig.armR.rotation.z = ease(fpRig.armR.rotation.z, rrz, r, dt);
  }

  function applyCameraLens(useFp) {
    const wantFov = useFp ? fpFov : 44;
    const wantNear = useFp ? 0.08 : 0.2;
    if (camera.fov !== wantFov || camera.near !== wantNear) {
      camera.fov = wantFov;
      camera.near = wantNear;
      camera.updateProjectionMatrix();
    }
    renderer.toneMappingExposure = useFp ? 0.96 : 1.1;
  }

  function computeEdgeIndicator(worldX, worldY, worldZ) {
    const p = new T.Vector3(worldX, worldY, worldZ);
    const local = p.clone().applyMatrix4(camera.matrixWorldInverse);
    const proj = p.clone().project(camera);
    const inFront = local.z < -0.1;
    const onScreen = inFront && Math.abs(proj.x) <= 0.92 && Math.abs(proj.y) <= 0.86;
    if (onScreen) return null;

    let dx = local.x;
    let dy = local.y;
    if (!inFront && Math.hypot(dx, dy) < 0.15) {
      dx = 0;
      dy = -1;
    }
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    // Place smoothly along a safe inset ellipse/rect inside HUD
    const rx = 0.43;
    const ry = 0.35;
    const k = Math.min(rx / Math.max(0.001, Math.abs(nx)), ry / Math.max(0.001, Math.abs(ny)));
    const sx = Math.max(-rx, Math.min(rx, nx * k));
    const sy = Math.max(-ry, Math.min(ry, ny * k));
    return {
      xPct: 50 + sx * 100,
      yPct: 50 - sy * 100,
      angleDeg: (Math.atan2(-ny, nx) * 180) / Math.PI,
      behind: !inFront,
    };
  }

  function getFirstPersonHudInfo(aimAssistDeg = 30) {
    const me = fighters[mySide];
    const foe = fighters[1 - mySide];
    if (!fpActiveNow || !me || !foe) {
      return { active: false, foeInSight: false, foeDist: 0, foeGlow: null, foeEdge: null, relicEdge: null };
    }
    const foeState = foe.lastState;
    const foeAlive = Boolean(foeState && !foeState.ko);
    const foeDist = Math.hypot(foe.x - me.x, foe.z - me.z);
    const foeGlow = foeAlive && foeState.act?.phase === 'windup' ? (foeState.act.glow || null) : null;

    let foeInSight = false;
    let foeEdge = null;
    if (foeAlive) {
      const angToFoe = Math.atan2(foe.x - me.x, foe.z - me.z);
      let diff = (angToFoe - fpYaw) % (Math.PI * 2);
      if (diff > Math.PI) diff -= Math.PI * 2;
      if (diff < -Math.PI) diff += Math.PI * 2;
      const assistRad = (aimAssistDeg * Math.PI) / 180;
      foeInSight = Math.abs(diff) <= assistRad;
      const edge = computeEdgeIndicator(foe.x, 1.25, foe.z);
      if (edge) {
        foeEdge = { ...edge, dist: foeDist, glow: foeGlow };
      }
    }

    // Nearest offscreen relic indicator so player never loses spatial awareness of relics in FP
    let relicEdge = null;
    let bestRelicDist = Infinity;
    for (const rm of relicMeshes.values()) {
      const d = Math.hypot(rm.x - me.x, rm.z - me.z);
      if (d < bestRelicDist) {
        const edge = computeEdgeIndicator(rm.x, 0.95, rm.z);
        if (edge) {
          bestRelicDist = d;
          relicEdge = { ...edge, dist: d };
        }
      }
    }

    return {
      active: true,
      foeInSight,
      foeDist,
      foeGlow,
      foeEdge,
      relicEdge,
    };
  }

  // Update Camera
    // (placed right before render)
  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function render(dtRaw) {
    const dt = Math.min(0.05, Math.max(0.001, dtRaw));
    elapsed += dt;

    // Animate flames (Sân Đình)
    for (const fl of pillarFlames) {
      const f1 = 1 + Math.sin(elapsed * 13 + fl.seed) * 0.14;
      const f2 = 1 + Math.cos(elapsed * 17 + fl.seed) * 0.12;
      fl.out.scale.set(f2, f1, f2);
      fl.inner.scale.set(f1, f2, f1);
    }

    // Animate wind banners & wind streaks (Lôi Đài Gió)
    for (const b of windBanners) {
      b.mesh.rotation.z = Math.sin(elapsed * 7.5 + b.phase) * 0.24 - 0.16;
      b.mesh.rotation.x = Math.cos(elapsed * 5.2 + b.phase) * 0.1;
    }
    if (windStreakPoints && windStreakData) {
      const arr = windStreakPoints.geometry.attributes.position.array;
      for (let i = 0; i < windStreakData.length; i++) {
        const w = windStreakData[i];
        w.angle += dt * w.speed;
        arr[i * 3] = Math.cos(w.angle) * w.radius;
        arr[i * 3 + 1] = w.y + Math.sin(elapsed * 3 + i) * 0.25;
        arr[i * 3 + 2] = Math.sin(w.angle) * w.radius;
      }
      windStreakPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Animate relics on ground
    for (const rm of relicMeshes.values()) {
      rm.crystal.rotation.y += dt * 2.2;
      rm.crystal.position.y = 0.9 + Math.sin(elapsed * 3.4 + rm.x) * 0.14;
      rm.ring.rotation.x = elapsed * 1.6;
      rm.ring.rotation.y = elapsed * 2.4;
      rm.halo.scale.setScalar(1 + Math.sin(elapsed * 4.2 + rm.z) * 0.08);
      if (rm.popT > 0) {
        rm.popT = Math.max(0, rm.popT - dt);
        const u = 1 - rm.popT / 0.36;
        const arcY = Math.sin(u * Math.PI) * 1.85;
        rm.group.position.set(
          rm.fromX + (rm.x - rm.fromX) * u,
          arcY,
          rm.fromZ + (rm.z - rm.fromZ) * u
        );
      } else {
        rm.group.position.set(rm.x, 0, rm.z);
      }
    }

    // Extrapolate fast arrows, Kiếm Khí, Phiến Phong & spinning Phi Tiêu smoothly between 10Hz ticks
    for (const pm of projMeshes.values()) {
      pm.group.position.x += pm.vx * dt;
      pm.group.position.z += pm.vz * dt;
      if (pm.spinMesh) {
        pm.spinMesh.rotation.y += dt * (pm.spinSpeed || 24);
      }
      pm.trailTimer -= dt;
      if (pm.trailTimer <= 0) {
        const isSwordQi = pm.weapon === 'sword' && pm.skill;
        const isFanWind = pm.weapon === 'quat';
        const isTieu = pm.weapon === 'tieu';
        pm.trailTimer = isSwordQi || isFanWind ? 0.024 : pm.heavy ? 0.024 : 0.042;
        const sparkCol = isSwordQi ? (Math.random() < 0.5 ? 0x52f8d4 : 0xffe87a)
          : isFanWind ? 0x7efce0
          : isTieu ? (pm.skill ? 0xff84d0 : pm.heavy ? 0xffc83c : 0xd0b8ff)
          : pm.heavy ? 0xffb336 : pm.skill ? 0x7efce0 : 0xa8f6ff;
        spawnParticles(pm.group.position.x, 1.05, pm.group.position.z, isSwordQi ? 2 : 1, sparkCol, {
          speed: isSwordQi || isFanWind ? 2.2 : 1.2, up: 1.0, gravity: 2.5, life: isSwordQi ? 0.28 : pm.heavy ? 0.24 : 0.16, scale: isSwordQi ? 1.05 : pm.heavy ? 0.95 : 0.65,
        });
      }
    }

    // Animate fighters
    for (const rig of fighters) {
      if (rig) animateFighter(rig, dt);
    }

    // Update VFX particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        vfxGroup.remove(p.mesh);
        p.mesh.material.dispose();
        particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 6;
      const u = p.life / p.maxLife;
      p.mesh.material.opacity = u;
      p.mesh.scale.setScalar(Math.max(0.01, u * (p.baseScale || 1)));
    }

    // Update shockwave rings
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        vfxGroup.remove(r.mesh);
        r.mesh.material.dispose();
        rings.splice(i, 1);
        continue;
      }
      const u = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(r.startScale + (r.endScale - r.startScale) * (1 - (1 - u) * (1 - u)));
      r.mesh.material.opacity = r.startOp * (1 - u);
    }

    // Update composite 3D VFX objects (slashes, thrusts, bursts, tracers, ghosts, pillars)
    for (let i = activeFx.length - 1; i >= 0; i--) {
      const fx = activeFx[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        disposeFxObject(fx.obj);
        activeFx.splice(i, 1);
        continue;
      }
      const u = 1 - fx.life / fx.maxLife;
      fx.update(u, dt);
    }

    // Update stuck arrows on pillars
    for (let i = stuckArrows.length - 1; i >= 0; i--) {
      const a = stuckArrows[i];
      a.life -= dt;
      if (a.life <= 0) {
        vfxGroup.remove(a.mesh);
        a.mesh.geometry.dispose();
        stuckArrows.splice(i, 1);
      }
    }

    // Update Camera
    if (previewMode) {
      fpActiveNow = false;
      applyCameraLens(false);
      if (fpRig) fpRig.root.visible = false;
      const R = currentMapDef?.radius || 20;
      const a = elapsed * 0.16;
      const dist = R * 1.45;
      camera.position.set(Math.cos(a) * dist, R * 0.72, Math.sin(a) * dist);
      camera.lookAt(0, 0.8, 0);
    } else {
      const me = fighters[mySide];
      const foe = fighters[1 - mySide];
      if (me && foe) {
        const meSt = me.lastState;
        const wantFp = cameraMode === 'first' && Boolean(meSt && !meSt.ko && !meSt.auto);
        if (wantFp && !fpActiveNow) {
          // Entering FP: align yaw with character facing
          fpYaw = me.face ?? 0;
        }
        fpActiveNow = wantFp;
        applyCameraLens(fpActiveNow);
        setOwnRigVisibleForFp(me, fpActiveNow);
        updateFirstPersonViewmodel(me, dt);

        let sx = 0, sy = 0, sz = 0;
        if (shakeAmp > 0.005) {
          const shakeScale = prefersReducedMotion() ? 0 : (fpActiveNow ? 0.22 : 1.0);
          sx = (Math.random() - 0.5) * shakeAmp * shakeScale;
          sy = (Math.random() - 0.5) * shakeAmp * 0.7 * shakeScale;
          sz = (Math.random() - 0.5) * shakeAmp * shakeScale;
          shakeAmp *= Math.exp(-11 * dt);
        } else {
          shakeAmp = 0;
        }

        if (fpActiveNow) {
          const headBob = prefersReducedMotion() ? 0 : Math.abs(Math.cos(me.walkPhase)) * 0.032;
          const eyeX = me.x + sx;
          const eyeY = 1.6 + headBob + sy;
          const eyeZ = me.z + sz;
          const cosP = Math.cos(fpPitch);
          const dirX = Math.sin(fpYaw) * cosP;
          const dirY = Math.sin(fpPitch);
          const dirZ = Math.cos(fpYaw) * cosP;
          camera.position.set(eyeX, eyeY, eyeZ);
          camera.lookAt(eyeX + dirX * 12, eyeY + dirY * 12, eyeZ + dirZ * 12);
          camera.updateMatrixWorld();
        } else {
          // Focus point biased 62% toward player, 38% toward opponent so both are always framed cleanly!
          const targetX = me.x * 0.62 + foe.x * 0.38;
          const targetZ = me.z * 0.62 + foe.z * 0.38;
          camLookX = ease(camLookX, targetX, 7.5, dt);
          camLookZ = ease(camLookZ, targetZ, 7.5, dt);

          const sep = Math.hypot(me.x - foe.x, me.z - foe.z);
          const R = currentMapDef?.radius || 20;
          const baseDist = Math.max(11.0, Math.min(R * 1.35 + 6, 13.5 + sep * 0.55) + camDistOffset);
          const baseHeight = Math.max(9.0, baseDist * 0.72);
          // Side 0 spawns at -Z looking toward +Z → camera at angle PI (-Z). Side 1 spawns at +Z → camera at angle 0 (+Z).
          const camAngle = (mySide === 0 ? Math.PI : 0) + camYawOffset;

          const wantX = camLookX + Math.sin(camAngle) * baseDist;
          const wantZ = camLookZ + Math.cos(camAngle) * baseDist;
          camPos.x = ease(camPos.x, wantX, 7.5, dt);
          camPos.y = ease(camPos.y, baseHeight, 7.5, dt);
          camPos.z = ease(camPos.z, wantZ, 7.5, dt);

          camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z + sz);
          camera.lookAt(camLookX, 0.9, camLookZ);
        }
      }
    }

    renderer.render(scene, camera);

    // Project 3D floating damage/callout popups into DOM overlay
    if (floatPops.length && fxLayer) {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const v = new T.Vector3();
      const localV = new T.Vector3();
      for (let i = floatPops.length - 1; i >= 0; i--) {
        const fp = floatPops[i];
        fp.life -= dt;
        if (fp.life <= 0) {
          fp.el.remove();
          floatPops.splice(i, 1);
          continue;
        }
        fp.y += fp.vy * dt;
        fp.vy *= Math.exp(-2.4 * dt);
        localV.set(fp.x, fp.y, fp.z).applyMatrix4(camera.matrixWorldInverse);
        if (localV.z >= -0.05) {
          fp.el.style.opacity = '0';
          continue;
        }
        v.set(fp.x, fp.y, fp.z).project(camera);
        if (v.z > 1 || v.z < -1) {
          fp.el.style.opacity = '0';
          continue;
        }
        const px = (v.x * 0.5 + 0.5) * w;
        const py = (-v.y * 0.5 + 0.5) * h;
        const u = fp.life / fp.maxLife;
        const scale = u > 0.82 ? 0.8 + ((1 - u) / 0.18) * 0.45 : 1.0;
        fp.el.style.left = `${px}px`;
        fp.el.style.top = `${py}px`;
        fp.el.style.opacity = String(Math.min(1, u * 1.6));
        fp.el.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(2)})`;
      }
    }
  }

  function getCameraVectors() {
    if (fpActiveNow) {
      const fwdX = Math.sin(fpYaw);
      const fwdZ = Math.cos(fpYaw);
      return { fwdX, fwdZ, rightX: -fwdZ, rightZ: fwdX };
    }
    const dir = new T.Vector3();
    camera.getWorldDirection(dir);
    const len = Math.hypot(dir.x, dir.z) || 1;
    const fwdX = dir.x / len;
    const fwdZ = dir.z / len;
    // Right = Forward × Up(0,1,0) = (-fwdZ, 0, fwdX)
    return { fwdX, fwdZ, rightX: -fwdZ, rightZ: fwdX };
  }

  function setCameraMode(mode) {
    const next = mode === 'first' ? 'first' : 'third';
    if (cameraMode === next) return cameraMode;
    cameraMode = next;
    const me = fighters[mySide];
    if (cameraMode === 'first' && me) {
      fpYaw = me.face ?? 0;
      fpPitch = -0.05;
      fpActiveNow = !previewMode && Boolean(me.lastState && !me.lastState.ko && !me.lastState.auto);
      applyCameraLens(fpActiveNow);
      setOwnRigVisibleForFp(me, fpActiveNow);
    }
    if (cameraMode === 'third') {
      fpActiveNow = false;
      applyCameraLens(false);
      if (fpRig) fpRig.root.visible = false;
      if (me) setOwnRigVisibleForFp(me, false);
    }
    return cameraMode;
  }

  function rotateFirstPerson(deltaYaw, deltaPitch = 0) {
    fpYaw = Math.atan2(Math.sin(fpYaw + deltaYaw), Math.cos(fpYaw + deltaYaw));
    fpPitch = Math.max(-1.42, Math.min(1.42, fpPitch + deltaPitch));
  }

  function setFpFov(next) {
    fpFov = Math.max(70, Math.min(90, Math.round(Number(next) || 78)));
    if (fpActiveNow) applyCameraLens(true);
    return fpFov;
  }

  function triggerLocalAction(act) {
    if (!fpActiveNow) return;
    if (act === 'light' || act === 'heavy' || act === 'skill' || act === 'art') {
      fpLocalSwingKind = act;
      fpLocalSwingT = 0.16;
    } else if (act === 'swap') {
      fpSwapAnimT = 0.24;
    }
  }

  resize();

  return {
    setPreviewMap,
    loadMatch,
    applyState,
    render,
    resize,
    getCameraVectors,
    setCameraMode,
    getCameraMode: () => cameraMode,
    isFirstPersonActive: () => fpActiveNow,
    getFirstPersonAim: () => (fpActiveNow ? fpYaw : null),
    rotateFirstPerson,
    setFpFov,
    getFpFov: () => fpFov,
    triggerLocalAction,
    getFirstPersonHudInfo,
    adjustYaw(delta) {
      if (fpActiveNow) rotateFirstPerson(-delta, 0);
      else camYawOffset += delta;
    },
    adjustZoom(delta) {
      if (fpActiveNow) setFpFov(fpFov + (delta > 0 ? 2 : -2));
      else camDistOffset = Math.max(-5, Math.min(10, camDistOffset + delta));
    },
    resetCamera() { camYawOffset = 0; camDistOffset = 0; fpPitch = -0.05; },
  };
}
