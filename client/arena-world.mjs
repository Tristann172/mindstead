// Cảnh 3D cho Đấu Trường Cổ Vật (Sân Đình & Lôi Đài Gió).
// Chỉ đọc state từ máy chủ để dựng sân, 7 cổ vật, 2 đấu sĩ theo 4 lối đánh, mũi tên và hiệu ứng chiến đấu.
import * as T from 'ben-three';
import { ease, easeAngle } from './motion.mjs';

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
  sprite.scale.set(3.4, 3.4 * (148 / 512), 1);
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
  const sparkGeo = new T.OctahedronGeometry(0.11, 0);
  const ringGeoUnit = new T.RingGeometry(0.75, 1.0, 28);
  ringGeoUnit.rotateX(-Math.PI / 2);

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
  const projMeshes = new Map(); // id → { group, x, z, vx, vz, heavy }

  // VFX pools
  const particles = []; // { mesh, vx, vy, vz, life, maxLife, gravity, shrink }
  const rings = []; // { mesh, life, maxLife, startScale, endScale, startOp }
  const slashes = []; // { mesh, life, maxLife, rotSpeed }
  const ghosts = []; // { group, mats, life, maxLife }
  const stuckArrows = []; // { mesh, life, maxLife }
  const floatPops = []; // { el, x, y, z, vy, life, maxLife }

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

    if (isBoxer) {
      // Glossy Boxing Gloves on both hands!
      const gloveMat = new T.MeshStandardMaterial({
        color: isMe ? 0x1ee0b5 : 0xff4532,
        roughness: 0.32,
        metalness: 0.15,
      });
      flashMats.push(gloveMat);
      const gloveGeo = new T.SphereGeometry(0.16, 9, 8);
      const cuffGeo = new T.CylinderGeometry(0.095, 0.09, 0.1, 8);
      const gL = new T.Mesh(gloveGeo, gloveMat);
      gL.position.set(0, -0.49, 0.04);
      gL.scale.set(1.05, 1.1, 1.25);
      const cL = new T.Mesh(cuffGeo, goldMat);
      cL.position.set(0, -0.36, 0);
      armLPivot.add(gL, cL);

      const gR = gL.clone();
      const cR = cL.clone();
      armRPivot.add(gR, cR);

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
      swordGroup.add(hilt, pommel, guard, blade, tip);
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
      const wrapGeo = new T.CylinderGeometry(0.11, 0.1, 0.22, 7);
      const wL = new T.Mesh(wrapGeo, goldMat);
      wL.position.set(0, -0.38, 0);
      const wR = wL.clone();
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

    // Frontal Block Shield Arc (±75° = 150° arc facing +Z!)
    const shieldMat = new T.MeshBasicMaterial({
      color: isSword ? 0x9ef4ff : 0x56d8ff,
      transparent: true,
      opacity: 0.45,
      side: T.DoubleSide,
      depthWrite: false,
    });
    const shieldArc = new T.Mesh(
      new T.CylinderGeometry(0.95, 0.95, 1.35, 16, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      shieldMat
    );
    shieldArc.position.y = 0.95;
    shieldArc.visible = false;
    root.add(shieldArc);

    // Armored / Unblockable Warning Aura (Wrestler Ôm quật windup)
    const armorAura = new T.Mesh(
      new T.CylinderGeometry(0.82, 0.95, 1.7, 14, 1, true),
      new T.MeshBasicMaterial({ color: 0xffaa24, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })
    );
    armorAura.position.y = 0.9;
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

    // Stun Stars orbiting overhead
    const stunGroup = new T.Group();
    stunGroup.position.y = 2.08;
    const starMat = new T.MeshBasicMaterial({ color: 0xffe45c });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const st = new T.Mesh(new T.OctahedronGeometry(0.1, 0), starMat);
      st.position.set(Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36);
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
    label.position.y = 2.75;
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
      flashMats,
      shieldArc,
      shieldMat,
      armorAura,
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
      lastState: f,
      aiText: '',
    };
  }

  // ---------- VFX Helpers ----------

  function spawnFloatingText(x, y, z, text, color = '#ffe588', big = false) {
    if (!fxLayer) return;
    const el = document.createElement('div');
    el.className = big ? 'float-pop big' : 'float-pop';
    el.textContent = text;
    el.style.color = color;
    fxLayer.appendChild(el);
    floatPops.push({ el, x, y, z, vy: big ? 2.1 : 1.65, life: big ? 1.15 : 0.85, maxLife: big ? 1.15 : 0.85 });
  }

  function spawnParticles(x, y, z, count, colorHex, { speed = 5.5, up = 3.2, gravity = 11, life = 0.45, scale = 1 } = {}) {
    const mat = new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(sparkGeo, mat.clone());
      m.position.set(x, y, z);
      m.scale.setScalar((0.7 + Math.random() * 0.7) * scale);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85);
      vfxGroup.add(m);
      particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: up * (0.5 + Math.random() * 0.9),
        vz: Math.sin(a) * spd,
        life: life * (0.7 + Math.random() * 0.5),
        maxLife: life,
        gravity,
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

  function spawnSlashArc(x, z, face, { radius = 2.6, arc = Math.PI * 0.65, color = 0xa8f4ff, life = 0.2, y = 1.05, thrust = false } = {}) {
    let mesh;
    if (thrust) {
      const mat = new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      });
      mesh = new T.Mesh(new T.ConeGeometry(0.28, radius, 6), mat);
      mesh.rotation.x = Math.PI / 2;
      const wrap = new T.Group();
      mesh.position.z = radius * 0.55;
      wrap.add(mesh);
      wrap.position.set(x, y, z);
      wrap.rotation.y = face;
      vfxGroup.add(wrap);
      slashes.push({ mesh: wrap, mat, life, maxLife: life, rotSpeed: 0 });
      return;
    }
    const geo = new T.RingGeometry(radius * 0.45, radius, 16, 1, -arc / 2, arc);
    geo.rotateX(-Math.PI / 2);
    // Align ring's 0-angle (+X) to +Z
    geo.rotateY(-Math.PI / 2);
    const mat = new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = face;
    vfxGroup.add(mesh);
    slashes.push({ mesh, mat, life, maxLife: life, rotSpeed: 5.5 });
  }

  function spawnDodgeGhost(rig) {
    const g = new T.Group();
    g.position.set(rig.x, 0, rig.z);
    g.rotation.y = rig.face;
    const gMat = new T.MeshBasicMaterial({
      color: rig.isMe ? 0x62f6dc : 0xff9d78,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: T.AdditiveBlending,
    });
    const torso = new T.Mesh(new T.BoxGeometry(0.46, 0.72, 0.3), gMat);
    torso.position.y = 0.9;
    const head = new T.Mesh(new T.SphereGeometry(0.22, 8, 6), gMat);
    head.position.y = 1.48;
    g.add(torso, head);
    vfxGroup.add(g);
    ghosts.push({ group: g, mat: gMat, life: 0.24, maxLife: 0.24 });
  }

  function spawnStuckArrow(x, z) {
    const m = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 0.75, 5), woodMat);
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
    const scale = p.heavy ? 1.38 : 1.0;
    const shaft = new T.Mesh(
      new T.CylinderGeometry(0.025 * scale, 0.025 * scale, 1.05 * scale, 5),
      woodMat
    );
    shaft.rotation.x = Math.PI / 2;

    const tip = new T.Mesh(
      new T.ConeGeometry(0.075 * scale, 0.24 * scale, 5),
      new T.MeshBasicMaterial({ color: p.heavy ? 0xffb336 : 0xf4f8ff })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 0.58 * scale;

    const trail = new T.Mesh(
      new T.ConeGeometry(0.09 * scale, p.heavy ? 1.7 : 0.95, 6),
      new T.MeshBasicMaterial({
        color: p.heavy ? 0xff7b24 : 0xfff0a8,
        transparent: true,
        opacity: p.heavy ? 0.72 : 0.45,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    );
    trail.rotation.x = -Math.PI / 2;
    trail.position.z = -(p.heavy ? 0.85 : 0.45);

    group.add(shaft, tip, trail);
    group.position.set(p.x, 1.05, p.z);
    group.rotation.y = Math.atan2(p.vx, p.vz);
    projGroup.add(group);
    return { group, x: p.x, z: p.z, vx: p.vx, vz: p.vz, heavy: p.heavy };
  }

  // ---------- Event Effects Processor ----------

  function triggerEventVfx(ev, state) {
    const whoRig = typeof ev.who === 'number' ? fighters[ev.who] : null;
    const byRig = typeof ev.by === 'number' ? fighters[ev.by] : null;
    const ex = ev.x ?? whoRig?.x ?? 0;
    const ez = ev.z ?? whoRig?.z ?? 0;

    switch (ev.type) {
      case 'windup': {
        if (!whoRig) break;
        if (ev.move === 'heavy') {
          spawnShockRing(whoRig.x, whoRig.z, whoRig.style === 'wrestler' ? 0xff6224 : 0xffd252, {
            startScale: 0.4, endScale: 1.7, life: 0.25, opacity: 0.65,
          });
        }
        break;
      }
      case 'hit': {
        if (whoRig) whoRig.hitFlashT = 0.16;
        if (byRig) {
          byRig.jabAlt *= -1;
          if (byRig.style === 'sword') {
            spawnSlashArc(byRig.x, byRig.z, byRig.face, {
              radius: ev.heavy ? 3.5 : 2.8,
              arc: ev.heavy ? 0.5 : Math.PI * 0.65,
              color: ev.heavy ? 0xffe47a : 0x9ef4ff,
              thrust: ev.heavy,
              life: 0.2,
            });
          } else if (ev.move === 'kick') {
            spawnSlashArc(byRig.x, byRig.z, byRig.face, { radius: 2.0, arc: Math.PI * 0.55, color: 0xe8fff8, life: 0.18 });
          } else if (byRig.style === 'boxer') {
            spawnSlashArc(byRig.x, byRig.z, byRig.face, {
              radius: 2.0,
              arc: Math.PI * 0.45,
              color: ev.combo ? 0xffe066 : ev.heavy ? 0xff8a42 : 0xfff5d4,
              life: 0.16,
            });
          }
        }
        const dmgTxt = ev.combo ? `⚡ COMBO -${Math.round(ev.dmg)}!` : `-${Math.round(ev.dmg)}`;
        spawnFloatingText(ex, 2.1, ez, dmgTxt, ev.combo ? '#ffe45c' : ev.heavy ? '#ff7d52' : '#ffffff', ev.heavy || ev.combo);
        spawnParticles(ex, 1.1, ez, ev.heavy || ev.combo ? 14 : 8, ev.combo ? 0xffe066 : ev.heavy ? 0xff6e3a : 0xfff0b2, {
          speed: ev.heavy ? 7.5 : 5, up: 3.4, life: 0.38,
        });
        if (ev.heavy || ev.combo) {
          spawnShockRing(ex, ez, ev.combo ? 0xffe066 : 0xff7b48, { startScale: 0.3, endScale: 2.2, life: 0.24 });
          addShake(0.36);
        } else {
          addShake(0.14);
        }
        break;
      }
      case 'throw': {
        if (whoRig) whoRig.hitFlashT = 0.24;
        spawnFloatingText(ex, 2.3, ez, `💥 ÔM QUẬT -${Math.round(ev.dmg)}!`, '#ff9c42', true);
        spawnShockRing(ex, ez, 0xffaa38, { startScale: 0.5, endScale: 4.2, life: 0.4, opacity: 0.9 });
        spawnParticles(ex, 0.5, ez, 18, 0xd8c298, { speed: 7.5, up: 4.5, gravity: 13, life: 0.52, scale: 1.3 });
        addShake(0.58);
        break;
      }
      case 'block': {
        spawnFloatingText(ex, 2.05, ez, '🛡 Đỡ', '#7de8ff', false);
        spawnParticles(ex, 1.15, ez, 9, 0x74e8ff, { speed: 6, up: 2.6, life: 0.3 });
        spawnShockRing(ex, ez, 0x6ce8ff, { startScale: 0.4, endScale: 1.6, life: 0.2, opacity: 0.6 });
        addShake(0.1);
        break;
      }
      case 'parry': {
        spawnFloatingText(ex, 2.35, ez, '✨ GẠT ĐÒN!', '#fff07a', true);
        spawnShockRing(ex, ez, 0xfff288, { startScale: 0.3, endScale: 3.6, life: 0.34, opacity: 0.95 });
        spawnParticles(ex, 1.2, ez, 20, 0xfff49a, { speed: 8.5, up: 4.2, life: 0.45, scale: 1.15 });
        addShake(0.45);
        break;
      }
      case 'guardbreak': {
        if (whoRig) whoRig.hitFlashT = 0.22;
        spawnFloatingText(ex, 2.3, ez, '💔 PHÁ THẾ!', '#ff6a6a', true);
        spawnShockRing(ex, ez, 0xff5a4a, { startScale: 0.4, endScale: 3.4, life: 0.35, opacity: 0.9 });
        spawnParticles(ex, 1.1, ez, 18, 0x72e8ff, { speed: 8, up: 4.6, life: 0.5, scale: 1.2 });
        addShake(0.5);
        break;
      }
      case 'evade': {
        spawnFloatingText(ex, 2.1, ez, '💨 NÉ!', '#9cfcf0', false);
        spawnParticles(ex, 1.0, ez, 8, 0x9cfcf0, { speed: 4.5, up: 2.4, life: 0.3 });
        break;
      }
      case 'dodge': {
        spawnParticles(ex, 0.3, ez, 7, 0xd4ece4, { speed: 3.8, up: 1.5, gravity: 6, life: 0.28, scale: 1.1 });
        break;
      }
      case 'whiff': {
        if (!whoRig) break;
        if (whoRig.style === 'sword') {
          spawnSlashArc(whoRig.x, whoRig.z, whoRig.face, {
            radius: ev.move === 'heavy' ? 3.3 : 2.6,
            arc: ev.move === 'heavy' ? 0.45 : Math.PI * 0.6,
            color: 0xd0e8f0,
            thrust: ev.move === 'heavy',
            life: 0.16,
          });
        } else if (ev.move === 'kick') {
          spawnSlashArc(whoRig.x, whoRig.z, whoRig.face, { radius: 1.8, arc: Math.PI * 0.5, color: 0xe6f8f4, life: 0.15 });
        }
        break;
      }
      case 'shot': {
        spawnParticles(ex, 1.15, ez, ev.heavy ? 10 : 5, ev.heavy ? 0xffb336 : 0xfff0b2, { speed: 4, up: 1.5, life: 0.25 });
        break;
      }
      case 'thud': {
        spawnStuckArrow(ex, ez);
        spawnParticles(ex, 1.15, ez, 8, 0xc7bea6, { speed: 4.5, up: 2.5, life: 0.35 });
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
        spawnFloatingText(ex, 2.5, ez, '☠ HẠ GỤC!', '#ff5c4a', true);
        spawnShockRing(ex, ez, 0xff5a42, { startScale: 0.4, endScale: 4.8, life: 0.48, opacity: 0.95 });
        spawnParticles(ex, 1.0, ez, 24, 0xff9d52, { speed: 8.5, up: 5.2, gravity: 11, life: 0.62, scale: 1.25 });
        addShake(0.72);
        break;
      }
      case 'respawn': {
        spawnFloatingText(ex, 2.3, ez, '⚡ TRỞ LẠI!', '#7ef7dc', false);
        spawnShockRing(ex, ez, 0x56f0d0, { startScale: 0.3, endScale: 3.0, life: 0.4, opacity: 0.85 });
        spawnParticles(ex, 0.6, ez, 14, 0x7ef7dc, { speed: 4.5, up: 5.5, gravity: 7, life: 0.5 });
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
    clearGroup(vfxGroup);
    relicMeshes.clear();
    projMeshes.clear();
    particles.length = 0;
    rings.length = 0;
    slashes.length = 0;
    ghosts.length = 0;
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

      // Track block start time for sword parry glint
      if (f.act?.kind === 'block') {
        if (rig.lastState?.act?.kind !== 'block') rig.blockAge = 0;
      } else {
        rig.blockAge = 0;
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
    rig.shieldArc.visible = false;
    rig.armorAura.visible = false;
    rig.stunGroup.visible = false;
    if (rig.bowArrowMesh) rig.bowArrowMesh.visible = false;
    if (rig.weaponGlowMat && rig.style === 'sword') {
      rig.weaponGlowMat.emissive.setHex(0x2a3b48);
      rig.weaponGlowMat.emissiveIntensity = 0.22;
    }

    if (f.ko) {
      // Toppled on ground
      bodyRoll = Math.PI * 0.48;
      bodyY = -0.28;
      armLX = -0.4; armRX = -0.4;
    } else if (act) {
      if (act.kind === 'block') {
        rig.blockAge += dt;
        rig.shieldArc.visible = true;
        const isParryFlash = rig.style === 'sword' && rig.blockAge < 0.25;
        rig.shieldMat.color.setHex(isParryFlash ? 0xfff088 : 0x56d8ff);
        rig.shieldMat.opacity = isParryFlash ? 0.72 : 0.4;
        bodyPitch = -0.08;
        armLX = -1.45; armLZ = -0.35;
        armRX = -1.45; armRZ = 0.35;
        if (rig.style === 'sword' && rig.weaponGlowMat && isParryFlash) {
          rig.weaponGlowMat.emissive.setHex(0xffe878);
          rig.weaponGlowMat.emissiveIntensity = 1.1;
        }
      } else if (act.kind === 'dodge') {
        bodyPitch = 0.42;
        bodyY = -0.14;
        armLX = 0.6; armRX = 0.6;
        if (act.phase === 'dash') {
          rig.ghostTimer -= dt;
          if (rig.ghostTimer <= 0) {
            spawnDodgeGhost(rig);
            rig.ghostTimer = 0.055;
          }
        }
      } else if (act.kind === 'stun') {
        rig.stunGroup.visible = true;
        rig.stunGroup.rotation.y += dt * 5.2;
        bodyPitch = -0.24;
        bodyRoll = Math.sin(elapsed * 22) * 0.16;
        armLX = -0.3; armLZ = 0.5;
        armRX = -0.3; armRZ = -0.5;
      } else if (act.kind === 'light' || act.kind === 'heavy') {
        const isWindup = act.phase === 'windup';
        const isHeavy = act.kind === 'heavy';
        if (act.move === 'kick') {
          // Archer close-range push kick!
          if (isWindup) { legRX = 0.45; bodyPitch = -0.18; }
          else { legRX = -1.55; bodyPitch = -0.28; }
        } else if (rig.style === 'boxer') {
          if (isHeavy) {
            if (isWindup) { bodyYaw = -0.65; armRX = -0.9; armRZ = -0.85; }
            else { bodyYaw = 0.75; bodyPitch = 0.22; armRX = -1.85; armRZ = 0.35; }
          } else {
            const useR = rig.jabAlt > 0;
            if (isWindup) { bodyYaw = useR ? -0.25 : 0.25; }
            else {
              bodyYaw = useR ? 0.4 : -0.4;
              if (useR) armRX = -1.75; else armLX = -1.75;
            }
          }
        } else if (rig.style === 'wrestler') {
          if (isHeavy) {
            // Ôm quật (Unblockable + Armored windup!)
            if (isWindup) {
              rig.armorAura.visible = true;
              rig.armorAura.rotation.y += dt * 6;
              bodyPitch = 0.28;
              armLX = -1.1; armLZ = 0.95;
              armRX = -1.1; armRZ = -0.95;
            } else {
              bodyPitch = 0.42;
              armLX = -1.6; armLZ = -0.4;
              armRX = -1.6; armRZ = 0.4;
            }
          } else {
            if (isWindup) { bodyPitch = -0.15; armLX = -0.9; armRX = -0.9; }
            else { bodyPitch = 0.28; armLX = -1.75; armRX = -1.75; }
          }
        } else if (rig.style === 'sword') {
          if (isHeavy) {
            // Đâm thẳng
            if (isWindup) {
              bodyYaw = -0.65; armRX = -0.5; armRZ = -0.55;
              if (rig.weaponGlowMat) { rig.weaponGlowMat.emissive.setHex(0xffd252); rig.weaponGlowMat.emissiveIntensity = 0.95; }
            } else {
              bodyYaw = 0.45; bodyPitch = 0.32; armRX = -1.68; armRZ = 0.05;
            }
          } else {
            // Chém ngang
            if (isWindup) { bodyYaw = -0.8; armRX = -1.35; armRZ = -0.8; }
            else { bodyYaw = 0.85; armRX = -1.45; armRZ = 0.75; }
          }
        } else if (rig.style === 'archer') {
          if (isWindup) {
            bodyYaw = -0.55;
            armLX = -1.52; armLZ = 0.1;
            armRX = -1.42; armRZ = -0.35;
            if (rig.bowArrowMesh) {
              rig.bowArrowMesh.visible = true;
              rig.bowArrowMesh.position.z = isHeavy ? -0.18 : -0.06;
            }
            if (rig.weaponGlowMat) {
              rig.weaponGlowMat.emissiveIntensity = isHeavy ? 1.4 + Math.sin(elapsed * 20) * 0.4 : 0.5;
            }
          } else {
            bodyYaw = -0.35;
            armLX = -1.48;
            armRX = -0.8; armRZ = -0.55;
          }
        }
      }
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

    // Extrapolate fast arrows smoothly between 10Hz ticks
    for (const pm of projMeshes.values()) {
      pm.group.position.x += pm.vx * dt;
      pm.group.position.z += pm.vz * dt;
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
      p.mesh.scale.setScalar(Math.max(0.01, u));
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

    // Update slash arcs
    for (let i = slashes.length - 1; i >= 0; i--) {
      const s = slashes[i];
      s.life -= dt;
      if (s.life <= 0) {
        vfxGroup.remove(s.mesh);
        s.mat.dispose();
        slashes.splice(i, 1);
        continue;
      }
      if (s.rotSpeed) s.mesh.rotation.y += s.rotSpeed * dt;
      s.mat.opacity = (s.life / s.maxLife) * 0.9;
    }

    // Update dodge ghost afterimages
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i];
      g.life -= dt;
      if (g.life <= 0) {
        vfxGroup.remove(g.group);
        g.mat.dispose();
        ghosts.splice(i, 1);
        continue;
      }
      g.mat.opacity = (g.life / g.maxLife) * 0.35;
    }

    // Update stuck arrows on pillars
    for (let i = stuckArrows.length - 1; i >= 0; i--) {
      const a = stuckArrows[i];
      a.life -= dt;
      if (a.life <= 0) {
        vfxGroup.remove(a.mesh);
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
