// Cảnh 3D cho Đấu Trường Cổ Vật (Sân Đình & Lôi Đài Gió).
// Chỉ đọc state từ máy chủ để dựng sân, 7 cổ vật, 2 đấu sĩ theo 4 lối đánh, mũi tên và hiệu ứng chiến đấu.
import * as T from 'ben-three';
import { ease, easeAngle } from './motion.mjs';
import { STYLES } from '../shared/arena.mjs';

const STYLE_ICONS = { boxer: '🥊', wrestler: '🤼', sword: '🗡️', archer: '🏹' };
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

  // Cached procedural floor textures
  const sanDinhTex = makeSanDinhFloorTexture();
  const loiDaiTex = makeLoiDaiGioFloorTexture();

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
    const arcRad = (arcDeg * Math.PI) / 180;
    const segs = Math.max(12, Math.round(arcDeg / 5));

    const fillGeo = new T.CircleGeometry(range, segs, -arcRad / 2, arcRad);
    fillGeo.rotateX(-Math.PI / 2);
    fillGeo.rotateY(-Math.PI / 2);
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
    const rimGeo = new T.RingGeometry(Math.max(0.2, range - (unblockable ? 0.24 : 0.16)), range + 0.05, segs, 1, -arcRad / 2, arcRad);
    rimGeo.rotateX(-Math.PI / 2);
    rimGeo.rotateY(-Math.PI / 2);
    const rimMat = new T.MeshBasicMaterial({
      color: rimColor,
      transparent: true,
      opacity: unblockable ? 0.96 : 0.88,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const rimMesh = new T.Mesh(rimGeo, rimMat);
    rimMesh.position.y = 0.018;

    // Two radial side boundary rays so the cone edges are razor clear
    const edgeMat = new T.MeshBasicMaterial({
      color: rimColor,
      transparent: true,
      opacity: unblockable ? 0.9 : 0.72,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const edgeGeo = new T.PlaneGeometry(unblockable ? 0.12 : 0.09, range);
    edgeGeo.rotateX(-Math.PI / 2);
    edgeGeo.translate(0, 0.014, range * 0.5);
    const edgeL = new T.Mesh(edgeGeo, edgeMat);
    edgeL.rotation.y = -arcRad / 2;
    const edgeR = new T.Mesh(edgeGeo, edgeMat);
    edgeR.rotation.y = arcRad / 2;

    group.add(fillMesh, sweepMesh, rimMesh, edgeL, edgeR);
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

    group.add(airBeam, airCore, groundBeam, chargeGroup);
    group.visible = false;
    return { group, airBeam, airCore, groundBeam, chargeGroup, chargeRing, chargeOrb, beamMat, coreMat, groundMat, chargeRingMat, chargeOrbMat };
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

    // Style-specific weapons & headgear!
    let weaponGlowMat = null;
    let bowArrowMesh = null;
    let scarfPivot = null;
    let gloveMats = [];
    let fistGlowL = null;
    let fistGlowR = null;
    let gauntletGlowMat = null;
    let swordTipGlint = null;

    if (isBoxer) {
      // Glossy Boxing Gloves on both hands!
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
      armLPivot.add(gL, cL, fistGlowL);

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
      armRPivot.add(gR, cR, fistGlowR);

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
      // Longsword in Right Hand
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

      // Martial scarf & straw/steel headband
      scarfPivot = new T.Group();
      scarfPivot.position.set(0, 1.24, -0.18);
      const scarf = new T.Mesh(new T.BoxGeometry(0.36, 0.68, 0.05), trimMat);
      scarf.position.set(0, -0.32, -0.04);
      scarfPivot.add(scarf);
      const topknot = new T.Mesh(new T.SphereGeometry(0.09, 7, 6), darkClothMat);
      topknot.position.set(0, 1.75, -0.04);
      bodyGroup.add(scarfPivot, topknot);
    } else if (isArcher) {
      // Recurve Bow in Left Hand
      const bowGroup = new T.Group();
      bowGroup.position.set(0, -0.42, 0.18);
      const bowArc = new T.Mesh(new T.TorusGeometry(0.56, 0.036, 6, 16, Math.PI * 1.15), woodMat);
      bowArc.rotation.y = Math.PI / 2;
      bowArc.rotation.z = -Math.PI * 0.575;
      const bowString = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1.06, 4), new T.MeshBasicMaterial({ color: 0xf4ecd4 }));
      bowString.position.z = -0.14;
      bowGroup.add(bowArc, bowString);

      // Notched arrow (lights up during windup!)
      weaponGlowMat = new T.MeshStandardMaterial({ color: 0xffe07a, emissive: 0xff9a24, emissiveIntensity: 0.4 });
      bowArrowMesh = new T.Group();
      const aShaft = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.86, 5), woodMat);
      aShaft.rotation.x = Math.PI / 2;
      aShaft.position.z = 0.25;
      const aTip = new T.Mesh(new T.ConeGeometry(0.055, 0.16, 5), weaponGlowMat);
      aTip.rotation.x = Math.PI / 2;
      aTip.position.z = 0.7;
      bowArrowMesh.add(aShaft, aTip);
      bowArrowMesh.visible = false;
      bowGroup.add(bowArrowMesh);
      armLPivot.add(bowGroup);

      // Quiver on back + Ranger hood/cap
      const quiver = new T.Mesh(new T.CylinderGeometry(0.11, 0.08, 0.58, 7), woodMat);
      quiver.position.set(-0.1, 1.0, -0.24);
      quiver.rotation.z = -0.32;
      const featherMat = new T.MeshBasicMaterial({ color: 0xfff0b2 });
      for (let k = -1; k <= 1; k++) {
        const fTip = new T.Mesh(new T.BoxGeometry(0.04, 0.12, 0.02), featherMat);
        fTip.position.set(-0.18 + k * 0.045, 1.32, -0.24);
        bodyGroup.add(fTip);
      }
      const hood = new T.Mesh(new T.ConeGeometry(0.29, 0.36, 7), trimMat);
      hood.position.set(0, 1.72, -0.02);
      bodyGroup.add(quiver, hood);
    } else if (isWrestler) {
      // Heavy taped gauntlets + horned/braided headband
      gauntletGlowMat = goldMat.clone();
      const wrapGeo = new T.CylinderGeometry(0.115, 0.105, 0.24, 7);
      const wL = new T.Mesh(wrapGeo, gauntletGlowMat);
      wL.position.set(0, -0.38, 0);
      const wR = new T.Mesh(wrapGeo, gauntletGlowMat);
      wR.position.set(0, -0.38, 0);
      armLPivot.add(wL);
      armRPivot.add(wR);
      const band = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 0.09, 9), goldMat);
      band.position.y = 1.62;
      bodyGroup.add(band);
    }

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

    // Per-move ground attack telegraphs (exact range & arc from shared/arena.mjs)
    const styleDef = STYLES[f.style] || STYLES.boxer;
    const telegraphs = {};
    for (const key of ['light', 'heavy', 'kick']) {
      const m = styleDef[key];
      if (!m || m.ranged || !m.arc) continue;
      const isHeavy = key === 'heavy';
      const unblock = Boolean(m.unblockable);
      const tel = makeSectorTelegraph(m.range, m.arc, {
        fillColor: unblock ? 0xc81c10 : isHeavy ? 0xc84a06 : (isMe ? 0x0c8ea8 : 0xc43214),
        rimColor: unblock ? 0xff3b14 : isHeavy ? 0xff700a : (isMe ? 0x20e4ff : 0xff5a32),
        unblockable: unblock,
      });
      root.add(tel.group);
      telegraphs[key] = tel;
    }
    const aimRig = isArcher ? makeArcherAimRig() : null;
    if (aimRig) root.add(aimRig.group);

    // Frontal Block Shield Arc (±75° = 150° arc facing +Z) with crisp glowing top/bottom rims!
    const shieldGroup = new T.Group();
    const shieldMat = new T.MeshBasicMaterial({
      color: isSword ? 0x38d2f5 : 0x26b8e8,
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
    const parryGlint = isSword ? makeStarGlint(0xffc824, 1.25) : null;
    if (parryGlint) {
      parryGlint.group.position.set(0, 1.18, 1.08);
      shieldGroup.add(parryGlint.group);
    }
    shieldGroup.add(shieldArc, shieldRimTop, shieldRimBot);
    shieldGroup.visible = false;
    root.add(shieldGroup);

    // Armored / Unblockable Warning Aura (Wrestler Ôm quật windup)
    const armorAura = new T.Group();
    const armorCol = new T.Mesh(
      new T.CylinderGeometry(0.84, 1.02, 1.85, 14, 1, true),
      new T.MeshBasicMaterial({ color: 0xe84214, transparent: true, opacity: 0.36, side: T.DoubleSide, depthWrite: false })
    );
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

    // Overhead label (Name + optional AI pill)
    const label = makeFighterLabelSprite(f.name, f.style, accentCss, '');
    label.position.y = 2.58;
    root.add(label);

    actorsGroup.add(root);

    return {
      side: f.side,
      style: f.style,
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
      weaponGlowMat,
      bowArrowMesh,
      gloveMats,
      fistGlowL,
      fistGlowR,
      gauntletGlowMat,
      swordTipGlint,
      parryGlint,
      telegraphs,
      aimRig,
      flashMats,
      shieldGroup,
      shieldArc,
      shieldMat,
      shieldRimMat,
      armorAura,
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
      ghostTimer: 0,
      blockAge: 0,
      windupElapsed: 0,
      windupKey: '',
      chargeSparkTimer: 0,
      lastWindupMove: null,
      lastWindupT: -10,
      lastState: f,
      aiText: '',
    };
  }

  // ---------- VFX Helpers ----------

  function pushFx(obj, maxLife, update) {
    vfxGroup.add(obj);
    activeFx.push({ obj, life: maxLife, maxLife, update });
  }

  function spawnFloatingText(x, y, z, text, color = '#ffe588', big = false, life = null) {
    if (!fxLayer) return;
    const el = document.createElement('div');
    el.className = big ? 'float-pop big' : 'float-pop';
    el.textContent = text;
    el.style.color = color;
    fxLayer.appendChild(el);
    const dur = life ?? (big ? 1.15 : 0.85);
    const liftY = Math.max(3.65, y + 1.45);
    const jitterX = (Math.random() - 0.5) * 0.6;
    const jitterZ = (Math.random() - 0.5) * 0.4;
    floatPops.push({ el, x: x + jitterX, y: liftY, z: z + jitterZ, vy: big ? 2.1 : 1.65, life: dur, maxLife: dur });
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
    const mat = new T.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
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
      mat.opacity = opacity * (1 - u) * (1 - u * 0.3);
    });
  }

  function spawnImpactBurst(x, y, z, colorHex, { scale = 1.0, life = 0.16, coreColor = 0xffffff } = {}) {
    const group = new T.Group();
    group.position.set(x, y, z);
    group.rotation.y = Math.random() * Math.PI;
    const outerMat = new T.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const coreMat = new T.MeshBasicMaterial({
      color: coreColor,
      transparent: true,
      opacity: 1,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const f1 = new T.Mesh(flareDiamondGeo, outerMat);
    f1.scale.set(1.65 * scale, 1.35 * scale, 1);
    const f2 = new T.Mesh(flareDiamondGeo, outerMat);
    f2.scale.set(1.65 * scale, 1.35 * scale, 1);
    f2.rotation.z = Math.PI / 2;
    const f3 = new T.Mesh(flareDiamondGeo, outerMat);
    f3.scale.set(1.55 * scale, 1.25 * scale, 1);
    f3.rotation.x = Math.PI / 2;
    const f4 = new T.Mesh(flareDiamondGeo, outerMat);
    f4.scale.set(1.55 * scale, 1.25 * scale, 1);
    f4.rotation.x = Math.PI / 2;
    f4.rotation.z = Math.PI / 2;
    const core = new T.Mesh(sphereUnitGeo, coreMat);
    core.scale.setScalar(0.55 * scale);
    group.add(f1, f2, f3, f4, core);

    pushFx(group, life, u => {
      const pop = u < 0.25 ? 0.65 + (u / 0.25) * 0.6 : 1.25 - ((u - 0.25) / 0.75) * 0.45;
      group.scale.setScalar(pop);
      group.rotation.y += 0.08;
      outerMat.opacity = 0.95 * (1 - u);
      coreMat.opacity = Math.max(0, 1 - u * 1.35);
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

  function spawnSwordThrust(x, z, face) {
    const len = 3.75;
    const wrap = new T.Group();
    wrap.position.set(x, 1.06, z);
    wrap.rotation.y = face;

    const outerMat = new T.MeshBasicMaterial({
      color: 0xffa61a,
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
      color: 0xffd85e,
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
    spawnVerticalRing(x + dx * 1.25, 1.06, z + dz * 1.25, face, 0xffe87a, {
      startScale: 0.28, endScale: 1.55, life: 0.24, opacity: 0.92, forwardSpeed: 2.5,
    });
    spawnVerticalRing(x + dx * 2.55, 1.06, z + dz * 2.55, face, 0xffffff, {
      startScale: 0.22, endScale: 1.15, life: 0.22, opacity: 0.85, forwardSpeed: 3.5,
    });
    spawnParticles(x + dx * 1.8, 1.06, z + dz * 1.8, 10, 0xffe46b, {
      speed: 2.4, up: 1.8, gravity: 5, life: 0.32, scale: 1.05,
      dirX: dx, dirZ: dz, dirBoost: 7.2,
    });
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

  function spawnParryCrossFlash(x, z) {
    const group = new T.Group();
    group.position.set(x, 1.18, z);
    const mat = new T.MeshBasicMaterial({
      color: 0xfff27a,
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
      b1.scale.set(3.8, 1.5, 1);
      b1.rotation.z = ang;
      const b2 = new T.Mesh(flareDiamondGeo, mat);
      b2.scale.set(3.8, 1.5, 1);
      b2.rotation.y = Math.PI / 2;
      b2.rotation.z = ang;
      group.add(b1, b2);
    }
    const core = new T.Mesh(sphereUnitGeo, coreMat);
    core.scale.setScalar(0.95);
    group.add(core);

    pushFx(group, 0.32, u => {
      const s = u < 0.2 ? 0.55 + (u / 0.2) * 0.75 : 1.3 - ((u - 0.2) / 0.8) * 0.35;
      group.scale.setScalar(s);
      group.rotation.y += 0.06;
      mat.opacity = 1 - u;
      coreMat.opacity = Math.max(0, 1 - u * 1.5);
    });
    spawnVerticalPillar(x, z, 0xffe86b, { radius: 1.15, height: 5.4, life: 0.36, opacity: 0.65 });
  }

  function spawnShotBurst(x, z, face, heavy) {
    const dx = Math.sin(face), dz = Math.cos(face);
    const bx = x + dx * 0.85;
    const bz = z + dz * 0.85;
    const color = heavy ? 0xff9824 : 0x9ef4ff;
    const coreColor = heavy ? 0xfff4a8 : 0xffffff;

    // Muzzle ring perpendicular to shot
    spawnVerticalRing(bx, 1.06, bz, face, color, {
      startScale: 0.22, endScale: heavy ? 1.75 : 0.95, life: heavy ? 0.26 : 0.17, opacity: 0.92, forwardSpeed: heavy ? 4.5 : 2.5,
    });
    if (heavy) {
      spawnVerticalRing(bx + dx * 0.7, 1.06, bz + dz * 0.7, face, 0xffe46b, {
        startScale: 0.25, endScale: 1.25, life: 0.22, opacity: 0.88, forwardSpeed: 7.5,
      });
    }

    // Instant high-visibility tracer streak so even point-blank fast arrows are always seen!
    const len = heavy ? 11.5 : 5.8;
    const wrap = new T.Group();
    wrap.position.set(bx, 1.05, bz);
    wrap.rotation.y = face;
    const tMat = new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: heavy ? 0.88 : 0.72,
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
    tracer.scale.set(heavy ? 2.6 : 1.35, heavy ? 2.6 : 1.35, len);
    tracer.position.z = len * 0.5;
    const tracerCore = new T.Mesh(streakUnitGeo, cMat);
    tracerCore.scale.set(heavy ? 1.1 : 0.6, heavy ? 1.1 : 0.6, len * 0.95);
    tracerCore.position.z = len * 0.5;
    wrap.add(tracer, tracerCore);

    pushFx(wrap, heavy ? 0.26 : 0.17, u => {
      const shrink = Math.max(0.1, 1 - u * 0.85);
      tracer.scale.x = (heavy ? 2.6 : 1.35) * shrink;
      tracer.scale.y = (heavy ? 2.6 : 1.35) * shrink;
      tracerCore.scale.x = (heavy ? 1.1 : 0.6) * shrink;
      tracerCore.scale.y = (heavy ? 1.1 : 0.6) * shrink;
      tMat.opacity = (heavy ? 0.88 : 0.72) * (1 - u);
      cMat.opacity = Math.max(0, 0.95 * (1 - u * 1.3));
    });

    spawnParticles(bx, 1.08, bz, heavy ? 14 : 6, heavy ? 0xffb336 : 0xd8f8ff, {
      speed: heavy ? 4.8 : 3.2, up: 1.8, gravity: 6, life: heavy ? 0.32 : 0.22, scale: heavy ? 1.15 : 0.85,
      dirX: dx, dirZ: dz, dirBoost: heavy ? 7.5 : 4.2,
    });
  }

  function spawnMoveReleaseVfx(rig, moveKind, { combo = false, isThrow = false } = {}) {
    if (!rig) return;
    const face = rig.tface ?? rig.face;
    const x = rig.x;
    const z = rig.z;
    const mk = moveKind || 'light';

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

    if (rig.style === 'sword') {
      if (mk === 'heavy') {
        spawnSwordThrust(x, z, face);
      } else {
        spawnLayeredArc(x, z, face, {
          radius: 2.95, arc: (116 * Math.PI) / 180,
          outerColor: rig.isMe ? 0x52e8ff : 0xff8456, coreColor: 0xf4ffff,
          life: 0.24, y: 1.08, tiltX: 0.12, tiltZ: -0.14, sweep: 5.2, startYaw: -0.42, sparkCount: 8,
        });
      }
      return;
    }

    if (rig.style === 'boxer') {
      if (mk === 'heavy') {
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

    if (rig.style === 'wrestler') {
      if (mk === 'heavy') {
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
    const scale = p.heavy ? 1.48 : 1.12;
    const shaft = new T.Mesh(
      new T.CylinderGeometry(0.03 * scale, 0.03 * scale, 1.15 * scale, 6),
      woodMat
    );
    shaft.rotation.x = Math.PI / 2;

    const tip = new T.Mesh(
      new T.ConeGeometry(0.095 * scale, 0.3 * scale, 6),
      new T.MeshBasicMaterial({ color: p.heavy ? 0xffc83c : 0xe4fcff })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.64 * scale;

    // Outer blazing comet cone + bright white inner core
    const trailLen = p.heavy ? 2.8 : 1.6;
    const trail = new T.Mesh(
      new T.ConeGeometry(0.14 * scale, trailLen, 7),
      new T.MeshBasicMaterial({
        color: p.heavy ? 0xff6e1a : 0x7ef2ff,
        transparent: true,
        opacity: p.heavy ? 0.82 : 0.62,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    trail.rotation.x = -Math.PI / 2;
    trail.position.z = -(trailLen * 0.44);

    const trailCore = new T.Mesh(
      new T.ConeGeometry(0.065 * scale, trailLen * 0.85, 6),
      new T.MeshBasicMaterial({
        color: p.heavy ? 0xfff6b8 : 0xffffff,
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
      new T.PlaneGeometry(p.heavy ? 0.34 : 0.2, trailLen * 1.1),
      new T.MeshBasicMaterial({
        color: p.heavy ? 0xff9a2e : 0x8ef6ff,
        transparent: true,
        opacity: p.heavy ? 0.55 : 0.34,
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
    return { group, x: p.x, z: p.z, vx: p.vx, vz: p.vz, heavy: p.heavy, trailTimer: 0 };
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

    // Helper: spawn attacker's melee swing visual if this interaction came from melee (not an archer arrow)
    const triggerMeleeSwingIfRelevant = (rig, moveOverride = null, opts = {}) => {
      if (!rig) return;
      const mk = moveOverride || rig.lastWindupMove || rig.lastState?.act?.move || 'light';
      if (rig.style === 'archer' && mk !== 'kick') return; // ranged arrow already showed shot burst + comet
      spawnMoveReleaseVfx(rig, mk, opts);
    };

    switch (ev.type) {
      case 'windup': {
        if (!whoRig) break;
        whoRig.lastWindupMove = ev.move || 'light';
        whoRig.lastWindupT = elapsed;
        if (ev.move === 'heavy') {
          const isUnblock = whoRig.style === 'wrestler';
          spawnShockRing(whoRig.x, whoRig.z, isUnblock ? 0xff4c24 : 0xffd252, {
            startScale: 0.35, endScale: isUnblock ? 2.4 : 1.9, life: 0.28, opacity: 0.85,
          });
          if (isUnblock) {
            spawnFloatingText(whoRig.x, 2.35, whoRig.z, '⚠️ KHÔNG ĐỠ ĐƯỢC!', '#ff8442', false, 0.62);
            spawnParticles(whoRig.x, 0.95, whoRig.z, 8, 0xff7b28, { speed: 3.4, up: 3.2, gravity: 5, life: 0.32, scale: 0.95 });
          } else {
            spawnParticles(whoRig.x, 1.05, whoRig.z, 6, 0xffe46b, { speed: 2.8, up: 2.5, gravity: 4, life: 0.28, scale: 0.85 });
          }
        }
        break;
      }
      case 'hit': {
        if (whoRig) whoRig.hitFlashT = ev.heavy || ev.combo ? 0.22 : 0.15;
        triggerMeleeSwingIfRelevant(byRig, ev.move, { combo: Boolean(ev.combo) });

        const isBig = Boolean(ev.heavy || ev.combo);
        const burstColor = ev.combo ? 0xffe052 : ev.heavy ? 0xff6e32 : 0xfff2ba;
        spawnImpactBurst(ex, 1.12, ez, burstColor, { scale: ev.combo ? 1.55 : ev.heavy ? 1.35 : 0.92, life: isBig ? 0.2 : 0.14 });

        const dmgTxt = ev.combo ? `⚡ COMBO -${Math.round(ev.dmg)}!` : `-${Math.round(ev.dmg)}`;
        spawnFloatingText(ex, 2.15, ez, dmgTxt, ev.combo ? '#ffe45c' : ev.heavy ? '#ff7d52' : '#ffffff', isBig);
        spawnParticles(ex, 1.1, ez, isBig ? 16 : 9, burstColor, {
          speed: isBig ? 6.5 : 4.2, up: 3.4, life: isBig ? 0.42 : 0.34, scale: isBig ? 1.2 : 0.95,
          dirX: hitDirX, dirZ: hitDirZ, dirBoost: isBig ? 5.2 : 3.2,
        });
        if (isBig) {
          spawnShockRing(ex, ez, ev.combo ? 0xffe066 : 0xff7b48, { startScale: 0.3, endScale: 2.7, life: 0.28, opacity: 0.9 });
          addShake(ev.combo ? 0.44 : 0.38);
        } else {
          spawnShockRing(ex, ez, 0xfff0b2, { startScale: 0.25, endScale: 1.35, life: 0.18, opacity: 0.62 });
          addShake(0.15);
        }
        break;
      }
      case 'throw': {
        if (whoRig) whoRig.hitFlashT = 0.28;
        if (byRig) spawnMoveReleaseVfx(byRig, 'heavy', { isThrow: true });
        spawnImpactBurst(ex, 1.05, ez, 0xff7426, { scale: 1.85, life: 0.26 });
        spawnVerticalPillar(ex, ez, 0xff8c34, { radius: 1.35, height: 5.0, life: 0.42, opacity: 0.68 });
        spawnFloatingText(ex, 2.38, ez, `💥 ÔM QUẬT -${Math.round(ev.dmg)}!`, '#ff9c42', true);
        spawnShockRing(ex, ez, 0xffaa38, { startScale: 0.5, endScale: 4.8, life: 0.44, opacity: 0.95 });
        spawnShockRing(ex, ez, 0xff5a24, { startScale: 0.35, endScale: 2.9, life: 0.32, opacity: 0.9, y: 0.2 });
        spawnParticles(ex, 0.5, ez, 24, 0xe8c488, { speed: 8.2, up: 5.2, gravity: 13, life: 0.56, scale: 1.35 });
        spawnParticles(ex, 0.9, ez, 12, 0xff7828, { speed: 6.5, up: 4.5, gravity: 9, life: 0.45, scale: 1.1 });
        addShake(0.66);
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
        spawnParryCrossFlash(ex, ez);
        spawnFloatingText(ex, 2.42, ez, '✨ GẠT ĐÒN!', '#fff07a', true);
        spawnShockRing(ex, ez, 0xfff288, { startScale: 0.3, endScale: 4.0, life: 0.36, opacity: 0.98 });
        spawnShockRing(ex, ez, 0xffffff, { startScale: 0.2, endScale: 2.3, life: 0.24, opacity: 0.92, y: 0.2 });
        spawnParticles(ex, 1.2, ez, 24, 0xfff49a, { speed: 9.0, up: 4.6, life: 0.48, scale: 1.22 });
        addShake(0.5);
        break;
      }
      case 'guardbreak': {
        if (whoRig) whoRig.hitFlashT = 0.26;
        triggerMeleeSwingIfRelevant(byRig);
        spawnImpactBurst(ex, 1.15, ez, 0xff5a4a, { scale: 1.6, life: 0.24 });
        spawnVerticalPillar(ex, ez, 0xff5242, { radius: 1.1, height: 4.4, life: 0.36, opacity: 0.62 });
        spawnFloatingText(ex, 2.35, ez, '💔 PHÁ THẾ!', '#ff6a6a', true);
        spawnShockRing(ex, ez, 0xff5a4a, { startScale: 0.4, endScale: 3.7, life: 0.36, opacity: 0.92 });
        spawnParticles(ex, 1.1, ez, 20, 0x72e8ff, { speed: 8.5, up: 4.8, life: 0.52, scale: 1.3, geo: shardGeo });
        addShake(0.54);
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
        spawnMoveReleaseVfx(whoRig, ev.move);
        break;
      }
      case 'shot': {
        if (whoRig) {
          spawnShotBurst(whoRig.x, whoRig.z, whoRig.tface ?? whoRig.face, Boolean(ev.heavy));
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
      }
      rig.tx = f.x;
      rig.tz = f.z;
      rig.tface = f.face;

      // Track block start time for sword parry glint & windup move kind
      if (f.act?.kind === 'block') {
        if (rig.lastState?.act?.kind !== 'block') rig.blockAge = 0;
      } else {
        rig.blockAge = 0;
      }
      if (f.act?.phase === 'windup' && f.act.move) {
        rig.lastWindupMove = f.act.move;
      }

      // Update AI pill label
      const aiActionId = state.ai?.[i] || null;
      const nextAiText = aiActionId ? (actionLabels[aiActionId] || aiActionId) : '';
      if (nextAiText !== rig.aiText || f.name !== rig.lastState?.name) {
        rig.aiText = nextAiText;
        updateFighterLabel(rig.label, f.name, f.style, rig.accentCss, nextAiText);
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

    // Style idle guard baseline
    if (rig.style === 'boxer') {
      armLX = -1.15; armLZ = 0.18;
      armRX = -1.25; armRZ = -0.18;
      bodyY = Math.abs(Math.sin(elapsed * 6.5)) * 0.05;
    } else if (rig.style === 'wrestler') {
      bodyPitch = 0.12;
      armLX = -0.65; armLZ = 0.26;
      armRX = -0.65; armRZ = -0.26;
    } else if (rig.style === 'sword') {
      armRX = -0.75; armRZ = -0.1;
      armLX = -0.25; armLZ = 0.2;
    } else if (rig.style === 'archer') {
      armLX = -1.1; armLZ = 0.12;
      armRX = -0.55; armRZ = -0.1;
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

    // Action overrides!
    const act = f.act;
    rig.shieldGroup.visible = false;
    if (rig.parryGlint) rig.parryGlint.group.visible = false;
    rig.armorAura.visible = false;
    rig.stunGroup.visible = false;
    for (const tel of Object.values(rig.telegraphs)) tel.group.visible = false;
    if (rig.aimRig) rig.aimRig.group.visible = false;
    if (rig.fistGlowL) rig.fistGlowL.visible = false;
    if (rig.fistGlowR) rig.fistGlowR.visible = false;
    if (rig.swordTipGlint) rig.swordTipGlint.group.visible = false;
    if (rig.bowArrowMesh) rig.bowArrowMesh.visible = false;
    if (rig.weaponGlowMat && rig.style === 'sword') {
      rig.weaponGlowMat.emissive.setHex(0x2a3b48);
      rig.weaponGlowMat.emissiveIntensity = 0.22;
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
        const isParryFlash = rig.style === 'sword' && rig.blockAge < 0.24;
        rig.shieldMat.color.setHex(isParryFlash ? 0xe08200 : 0x0e8ec8);
        rig.shieldMat.opacity = isParryFlash ? 0.46 : 0.34 + Math.sin(elapsed * 10) * 0.04;
        rig.shieldRimMat.color.setHex(isParryFlash ? 0xffb800 : 0x2ce4ff);
        rig.shieldRimMat.opacity = isParryFlash ? 1.0 : 0.9;
        if (rig.parryGlint && isParryFlash) {
          rig.parryGlint.group.visible = true;
          const u = rig.blockAge / 0.24;
          const sc = 0.75 + Math.sin(u * Math.PI) * 0.55;
          rig.parryGlint.group.scale.setScalar(sc);
          rig.parryGlint.group.rotation.z = elapsed * 10;
          rig.parryGlint.mat.opacity = 1 - u * 0.35;
        }
        bodyPitch = -0.08;
        armLX = -1.45; armLZ = -0.35;
        armRX = -1.45; armRZ = 0.35;
        if (rig.style === 'sword' && rig.weaponGlowMat && isParryFlash) {
          rig.weaponGlowMat.emissive.setHex(0xffe878);
          rig.weaponGlowMat.emissiveIntensity = 1.35;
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
        armLX = -0.3; armLZ = 0.5;
        armRX = -0.3; armRZ = -0.5;
      } else if (act.kind === 'light' || act.kind === 'heavy') {
        const isWindup = act.phase === 'windup';
        const isHeavy = act.kind === 'heavy';
        const moveKey = act.move || act.kind;
        const moveDef = STYLES[rig.style]?.[moveKey] || STYLES[rig.style]?.[act.kind];

        // Smooth 60fps windup progress for telegraphs & charge animations!
        let windupProg = 0;
        if (isWindup) {
          const wDur = moveDef?.windup || 0.25;
          const nextKey = `${moveKey}`;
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
          const tel = rig.telegraphs[moveKey];
          if (tel) {
            tel.group.visible = true;
            const sweepScale = 0.14 + windupProg * 0.86;
            tel.sweepMesh.scale.set(sweepScale, 1, sweepScale);
            const pulse = 0.78 + Math.sin(elapsed * (tel.unblockable ? 28 : 18)) * 0.22;
            tel.rimMat.opacity = (tel.unblockable ? 0.95 : isHeavy ? 0.86 : 0.65) * pulse;
            tel.sweepMat.opacity = (tel.unblockable ? 0.44 : isHeavy ? 0.34 : 0.24) * (0.65 + windupProg * 0.35);
          }
        } else {
          rig.windupKey = '';
          rig.windupElapsed = 0;
        }

        if (act.move === 'kick') {
          // Archer close-range push kick!
          if (isWindup) { legRX = 0.45; bodyPitch = -0.18; }
          else { legRX = -1.55; bodyPitch = -0.28; }
        } else if (rig.style === 'boxer') {
          if (isHeavy) {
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
        } else if (rig.style === 'wrestler') {
          if (isHeavy) {
            // Ôm quật (Unblockable + Armored windup!)
            if (isWindup) {
              rig.armorAura.visible = true;
              rig.armorAura.rotation.y += dt * 7.5;
              if (rig.armorRings.length >= 2) {
                rig.armorRings[0].rotation.z += dt * 9;
                rig.armorRings[1].rotation.z -= dt * 11;
                const sc = 0.94 + Math.sin(elapsed * 24) * 0.08;
                rig.armorAura.scale.set(sc, 1, sc);
              }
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
        } else if (rig.style === 'sword') {
          if (isHeavy) {
            // Đâm thẳng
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
            // Chém ngang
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
        } else if (rig.style === 'archer') {
          if (isWindup) {
            bodyYaw = -0.55;
            armLX = -1.52; armLZ = 0.1;
            armRX = -1.42; armRZ = -0.35;
            if (rig.bowArrowMesh) {
              rig.bowArrowMesh.visible = true;
              rig.bowArrowMesh.position.z = isHeavy ? -0.04 - windupProg * 0.18 : -0.06;
            }
            if (rig.weaponGlowMat) {
              rig.weaponGlowMat.emissiveIntensity = isHeavy ? 1.1 + windupProg * 1.4 + Math.sin(elapsed * 24) * 0.35 : 0.75;
            }
            // Aim sightline beam & bow charge convergence ring!
            if (rig.aimRig) {
              rig.aimRig.group.visible = true;
              const len = isHeavy ? 19.5 : 12.5;
              const width = isHeavy ? Math.max(0.32, 1.35 - windupProg * 0.9) : 0.65;
              rig.aimRig.airBeam.scale.set(width, 1, len);
              rig.aimRig.airCore.scale.set(width * 0.38, 1, len);
              rig.aimRig.groundBeam.scale.set(width * 1.15, 1, len);
              rig.aimRig.beamMat.color.setHex(isHeavy ? (windupProg > 0.72 ? 0xff7b24 : 0xffd252) : 0x8ef4ff);
              rig.aimRig.beamMat.opacity = isHeavy ? 0.32 + windupProg * 0.48 : 0.34;
              rig.aimRig.coreMat.opacity = isHeavy ? 0.45 + windupProg * 0.52 : 0.55;
              rig.aimRig.groundMat.color.setHex(isHeavy ? 0xff9a2e : 0x7ef2ff);
              rig.aimRig.groundMat.opacity = isHeavy ? 0.24 + windupProg * 0.34 : 0.22;

              rig.aimRig.chargeGroup.visible = true;
              const ringSc = isHeavy ? Math.max(0.28, 1.25 - windupProg * 0.92) : 0.48;
              rig.aimRig.chargeRing.scale.setScalar(ringSc);
              rig.aimRig.chargeRing.rotation.z = elapsed * (isHeavy ? 9 : 5);
              rig.aimRig.chargeRingMat.color.setHex(isHeavy ? 0xffb834 : 0x9ef6ff);
              rig.aimRig.chargeOrb.scale.setScalar(isHeavy ? 0.22 + windupProg * 0.42 : 0.22);
              rig.aimRig.chargeOrbMat.color.setHex(isHeavy ? 0xfff29a : 0xe8ffff);

              if (isHeavy) {
                rig.chargeSparkTimer -= dt;
                if (rig.chargeSparkTimer <= 0) {
                  rig.chargeSparkTimer = 0.065;
                  const bx = rig.x + Math.sin(rig.face) * 0.92;
                  const bz = rig.z + Math.cos(rig.face) * 0.92;
                  spawnParticles(bx + (Math.random() - 0.5) * 0.55, 1.08 + (Math.random() - 0.5) * 0.35, bz + (Math.random() - 0.5) * 0.55, 1, 0xffd24c, {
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
        }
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

    // Extrapolate fast arrows smoothly between 10Hz ticks + emit glowing flight sparks
    for (const pm of projMeshes.values()) {
      pm.group.position.x += pm.vx * dt;
      pm.group.position.z += pm.vz * dt;
      pm.trailTimer -= dt;
      if (pm.trailTimer <= 0) {
        pm.trailTimer = pm.heavy ? 0.022 : 0.042;
        spawnParticles(pm.group.position.x, 1.05, pm.group.position.z, 1, pm.heavy ? 0xffb336 : 0xa8f6ff, {
          speed: 1.2, up: 0.9, gravity: 2.5, life: pm.heavy ? 0.24 : 0.16, scale: pm.heavy ? 0.95 : 0.65,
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
      const R = currentMapDef?.radius || 20;
      const a = elapsed * 0.16;
      const dist = R * 1.45;
      camera.position.set(Math.cos(a) * dist, R * 0.72, Math.sin(a) * dist);
      camera.lookAt(0, 0.8, 0);
    } else {
      const me = fighters[mySide];
      const foe = fighters[1 - mySide];
      if (me && foe) {
        // Focus point biased 62% toward player, 38% toward opponent so both are always framed cleanly!
        const targetX = me.x * 0.62 + foe.x * 0.38;
        const targetZ = me.z * 0.62 + foe.z * 0.38;
        camLookX = ease(camLookX, targetX, 7.5, dt);
        camLookZ = ease(camLookZ, targetZ, 7.5, dt);

        const sep = Math.hypot(me.x - foe.x, me.z - foe.z);
        const R = currentMapDef?.radius || 20;
        const baseDist = Math.max(14.5, Math.min(R * 1.35 + 6, 13.5 + sep * 0.55)) + camDistOffset;
        const baseHeight = Math.max(10.5, baseDist * 0.72);
        // Side 0 spawns at -Z looking toward +Z → camera at angle PI (-Z). Side 1 spawns at +Z → camera at angle 0 (+Z).
        const camAngle = (mySide === 0 ? Math.PI : 0) + camYawOffset;

        const wantX = camLookX + Math.sin(camAngle) * baseDist;
        const wantZ = camLookZ + Math.cos(camAngle) * baseDist;
        camPos.x = ease(camPos.x, wantX, 7.5, dt);
        camPos.y = ease(camPos.y, baseHeight, 7.5, dt);
        camPos.z = ease(camPos.z, wantZ, 7.5, dt);

        let sx = 0, sy = 0, sz = 0;
        if (shakeAmp > 0.005) {
          sx = (Math.random() - 0.5) * shakeAmp;
          sy = (Math.random() - 0.5) * shakeAmp * 0.7;
          sz = (Math.random() - 0.5) * shakeAmp;
          shakeAmp *= Math.exp(-11 * dt);
        } else {
          shakeAmp = 0;
        }
        camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z + sz);
        camera.lookAt(camLookX, 0.9, camLookZ);
      }
    }

    renderer.render(scene, camera);

    // Project 3D floating damage/callout popups into DOM overlay
    if (floatPops.length && fxLayer) {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const v = new T.Vector3();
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
        v.set(fp.x, fp.y, fp.z).project(camera);
        if (v.z > 1) {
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
    const dir = new T.Vector3();
    camera.getWorldDirection(dir);
    const len = Math.hypot(dir.x, dir.z) || 1;
    const fwdX = dir.x / len;
    const fwdZ = dir.z / len;
    // Right = Forward × Up(0,1,0) = (-fwdZ, 0, fwdX)
    return { fwdX, fwdZ, rightX: -fwdZ, rightZ: fwdX };
  }

  resize();

  return {
    setPreviewMap,
    loadMatch,
    applyState,
    render,
    resize,
    getCameraVectors,
    adjustYaw(delta) { camYawOffset += delta; },
    adjustZoom(delta) { camDistOffset = Math.max(-5, Math.min(10, camDistOffset + delta)); },
    resetCamera() { camYawOffset = 0; camDistOffset = 0; },
  };
}
