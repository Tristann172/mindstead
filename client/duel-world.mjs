// Cảnh 3D cho chế độ Đấu Làng 1v1 trên bản đồ "Thung Lũng Đôi".
// Chỉ đọc state từ server/duel-room.mjs và gọi moveUnit từ shared/duel.mjs để đoán trước bước đi ở góc nhìn thứ nhất.
import * as T from 'ben-three';
import { DUEL_MAP, DUEL_NODES, moveUnit } from '../shared/duel.mjs';
import { ease, easeAngle } from './motion.mjs';

const TEAM_HEX = [0x2ec4a6, 0xe86a42];
const TEAM_CSS = ['#46e2c2', '#ff8b62'];
const NEUTRAL_HEX = 0xd8d2be;

const RES_COLORS = {
  water: 0x54c6eb,
  food: 0xe86b52,
  wood: 0x9b6b3e,
  reeds: 0x8db854,
  relic: 0xffd252,
};

const ORDER_ICONS = {
  water: '💧',
  food: '🍎',
  wood: '🪵',
  reeds: '🌾',
  relic: '✨',
  tower_n: '🗼',
  tower_s: '🗼',
  guard: '🛡',
  trap: '🪤',
  auto: '🧠',
};

function makeLabelSprite(text, borderColor = '#f4ce90', scaleW = 7.2) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(13,22,18,0.82)';
  g.beginPath();
  g.roundRect(6, 10, 500, 76, 22);
  g.fill();
  g.strokeStyle = borderColor;
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = '#fff5dc';
  g.font = '700 36px "Segoe UI", system-ui, sans-serif';
  const w = g.measureText(text).width;
  if (w > 460) g.font = `700 ${Math.max(20, Math.floor((36 * 460) / w))}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 49);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  const sprite = new T.Sprite(mat);
  sprite.scale.set(scaleW, scaleW * (96 / 512), 1);
  sprite.userData._labelText = text;
  sprite.userData._borderColor = borderColor;
  return sprite;
}

function updateLabelSprite(sprite, text, borderColor = sprite.userData._borderColor) {
  if (sprite.userData._labelText === text && sprite.userData._borderColor === borderColor) return;
  const fresh = makeLabelSprite(text, borderColor, sprite.scale.x);
  sprite.material.map?.dispose();
  sprite.material.map = fresh.material.map;
  sprite.material.needsUpdate = true;
  fresh.material.dispose();
  sprite.userData._labelText = text;
  sprite.userData._borderColor = borderColor;
}

function makeUnitBadgeSprite(text, borderColor = '#f4ce90', hpFrac = 1, scaleW = 4.6) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(11,20,16,0.84)';
  g.beginPath();
  g.roundRect(8, 8, 496, 110, 24);
  g.fill();
  g.strokeStyle = borderColor;
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = '#fff6df';
  g.font = '700 34px "Segoe UI", system-ui, sans-serif';
  const w = g.measureText(text).width;
  if (w > 456) g.font = `700 ${Math.max(20, Math.floor((34 * 456) / w))}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 48);

  // Integrated health bar
  const barX = 48, barY = 82, barW = 416, barH = 18;
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath();
  g.roundRect(barX, barY, barW, barH, 9);
  g.fill();
  const clamped = Math.max(0, Math.min(1, hpFrac));
  g.fillStyle = clamped > 0.55 ? '#58e096' : clamped > 0.28 ? '#f6bd4c' : '#ff4c3b';
  if (clamped > 0.01) {
    g.beginPath();
    g.roundRect(barX, barY, Math.max(14, barW * clamped), barH, 9);
    g.fill();
  }

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  const sprite = new T.Sprite(mat);
  sprite.scale.set(scaleW, scaleW * (128 / 512), 1);
  sprite.userData._labelText = text;
  sprite.userData._borderColor = borderColor;
  sprite.userData._hpBucket = Math.round(clamped * 20);
  return sprite;
}

function updateUnitBadgeSprite(sprite, text, borderColor, hpFrac) {
  const bucket = Math.round(Math.max(0, Math.min(1, hpFrac)) * 20);
  if (
    sprite.userData._labelText === text &&
    sprite.userData._borderColor === borderColor &&
    sprite.userData._hpBucket === bucket
  ) return;
  const fresh = makeUnitBadgeSprite(text, borderColor, bucket / 20, sprite.scale.x);
  sprite.material.map?.dispose();
  sprite.material.map = fresh.material.map;
  sprite.material.needsUpdate = true;
  fresh.material.dispose();
  sprite.userData._labelText = text;
  sprite.userData._borderColor = borderColor;
  sprite.userData._hpBucket = bucket;
}

function makePopupTexture(text, color = '#ffe588') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const g = c.getContext('2d');
  g.font = '800 44px "Segoe UI", system-ui, sans-serif';
  const w = g.measureText(text).width;
  if (w > 460) g.font = `800 ${Math.max(24, Math.floor((44 * 460) / w))}px "Segoe UI", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(10,16,13,0.92)';
  g.strokeText(text, 256, 56);
  g.fillStyle = color;
  g.fillText(text, 256, 56);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  // Subtle symmetrical split: East Mist (cool meadow on -X) vs West Sun (warm meadow on +X)
  const grad = g.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0.0, '#466c58');
  grad.addColorStop(0.42, '#507257');
  grad.addColorStop(0.5, '#686e54');
  grad.addColorStop(0.58, '#66754d');
  grad.addColorStop(1.0, '#6e6a46');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  // Subtle organic speckles for low-poly painterly grass texture
  for (let i = 0; i < 2200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * 512;
    const py = Math.abs(y) * 512;
    g.fillStyle = i % 3 === 0 ? 'rgba(255,244,205,0.06)' : 'rgba(18,32,22,0.08)';
    g.fillRect(px, py, 3 + (i % 4), 3 + (i % 3));
  }
  // Riverbank pebbles strip down the center
  g.fillStyle = 'rgba(116,108,88,0.65)';
  g.fillRect(240, 0, 32, 512);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function createDuelWorld(canvas, { myTeam = 0, spectator = false, map = DUEL_MAP, nodeDefs = DUEL_NODES, onFirstPersonChange = null } = {}) {
  const isSpectator = Boolean(spectator) || myTeam === null || myTeam === undefined;
  const safeTeam = isSpectator ? 0 : myTeam;
  const scene = new T.Scene();
  scene.background = new T.Color(0x9cb4c2);
  scene.fog = new T.Fog(0x9cb4c2, 46, 132);

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let currentDpr = Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(currentDpr);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const camera = new T.PerspectiveCamera(42, 1, 0.15, 280);
  scene.add(camera);

  // Lights: hemisphere + shadow sun + 2-slot dynamic PointLight pool (campfires / held torch)
  const sky = new T.HemisphereLight(0xf6f0df, 0x455a4a, 0.92);
  const sun = new T.DirectionalLight(0xffe4b8, 2.45);
  sun.position.set(25, 42, 18);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -56, right: 56, top: 56, bottom: -56, near: 2, far: 140 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.05;
  sun.shadow.bias = -0.0005;
  scene.add(sky, sun, sun.target);

  const lightPool = [
    new T.PointLight(0xff9838, 16, 20, 1.7),
    new T.PointLight(0xff9838, 16, 20, 1.7),
  ];
  scene.add(lightPool[0], lightPool[1]);

  // ---- First-person held torch (attached to camera, rises at dusk/night or storm) ----
  const fpvTorch = new T.Group();
  const fpvHandle = new T.Mesh(
    new T.CylinderGeometry(0.022, 0.028, 0.44, 7),
    new T.MeshStandardMaterial({ color: 0x5c3c20, roughness: 0.95 })
  );
  fpvHandle.position.y = -0.14;
  const fpvCollar = new T.Mesh(
    new T.CylinderGeometry(0.032, 0.03, 0.055, 7),
    new T.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.65, metalness: 0.3 })
  );
  fpvCollar.position.y = 0.075;
  const fpvHead = new T.Mesh(
    new T.CylinderGeometry(0.045, 0.032, 0.085, 7),
    new T.MeshStandardMaterial({ color: 0x3d2315, emissive: 0x7c2908, emissiveIntensity: 0.9, roughness: 0.95 })
  );
  fpvHead.position.y = 0.135;
  const fpvFlameOuter = new T.Mesh(
    new T.ConeGeometry(0.056, 0.17, 7),
    new T.MeshBasicMaterial({ color: 0xff8a22, transparent: true, opacity: 0.9, fog: false })
  );
  fpvFlameOuter.position.y = 0.245;
  fpvFlameOuter.renderOrder = 2;
  const fpvFlameInner = new T.Mesh(
    new T.ConeGeometry(0.028, 0.105, 6),
    new T.MeshBasicMaterial({ color: 0xfff3a8, fog: false })
  );
  fpvFlameInner.position.y = 0.22;
  fpvFlameInner.renderOrder = 3;
  const fpvHalo = new T.Mesh(
    new T.SphereGeometry(0.11, 8, 6),
    new T.MeshBasicMaterial({ color: 0xffa438, transparent: true, opacity: 0.24, blending: T.AdditiveBlending, depthWrite: false, fog: false })
  );
  fpvHalo.position.y = 0.25;
  fpvHalo.renderOrder = 1;
  fpvTorch.add(fpvHandle, fpvCollar, fpvHead, fpvFlameOuter, fpvFlameInner, fpvHalo);
  fpvTorch.position.set(0.34, -0.34, -0.56);
  fpvTorch.rotation.set(0.16, 0.1, 0.18);
  fpvTorch.visible = false;
  camera.add(fpvTorch);

  // First-person held cargo bundle (left side when hero is carrying resources)
  const fpvCargo = new T.Group();
  const fpvCargoMat = new T.MeshStandardMaterial({ color: 0xffd252, roughness: 0.65, flatShading: true });
  const fpvCargoBox = new T.Mesh(new T.BoxGeometry(0.18, 0.16, 0.18), fpvCargoMat);
  const fpvCargoStrap = new T.Mesh(
    new T.BoxGeometry(0.195, 0.03, 0.195),
    new T.MeshStandardMaterial({ color: 0x5c3c20, roughness: 0.95 })
  );
  fpvCargo.add(fpvCargoBox, fpvCargoStrap);
  fpvCargo.position.set(-0.34, -0.33, -0.52);
  fpvCargo.rotation.set(0.15, 0.35, -0.1);
  fpvCargo.visible = false;
  camera.add(fpvCargo);

  // ---- Shared Materials & Geometries ----
  const woodMat = new T.MeshStandardMaterial({ color: 0x7c5534, roughness: 0.95, flatShading: true });
  const darkWoodMat = new T.MeshStandardMaterial({ color: 0x523722, roughness: 0.95, flatShading: true });
  const stoneMat = new T.MeshStandardMaterial({ color: 0x7e837e, roughness: 0.94, flatShading: true });
  const stoneLightMat = new T.MeshStandardMaterial({ color: 0xa4a69b, roughness: 0.92, flatShading: true });
  const roofMats = TEAM_HEX.map(c => new T.MeshStandardMaterial({ color: c, roughness: 0.82, flatShading: true }));
  const teamGlowMats = TEAM_HEX.map(c => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false }));
  const pineMat = new T.MeshStandardMaterial({ color: 0x355c3c, roughness: 0.92, flatShading: true });
  const pineDarkMat = new T.MeshStandardMaterial({ color: 0x294a31, roughness: 0.95, flatShading: true });
  const bushMat = new T.MeshStandardMaterial({ color: 0x4d7a3c, roughness: 0.92, flatShading: true });
  const berryMat = new T.MeshStandardMaterial({ color: 0xe64c42, roughness: 0.7 });
  const reedMat = new T.MeshStandardMaterial({ color: 0x8ea94c, roughness: 0.95 });
  const waterMat = new T.MeshStandardMaterial({ color: 0x358fb3, roughness: 0.28, metalness: 0.1, transparent: true, opacity: 0.9 });
  const goldMat = new T.MeshStandardMaterial({ color: 0xf7c948, emissive: 0x6b4b08, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.4 });
  const flameOuterMat = new T.MeshBasicMaterial({ color: 0xff8b24, transparent: true, opacity: 0.92 });
  const flameInnerMat = new T.MeshBasicMaterial({ color: 0xfff099 });

  // ---- Valley Ground, Rim Mountains, River & 3 Bridges ----
  const groundTex = makeGroundTexture();
  const ground = new T.Mesh(
    new T.CircleGeometry(map.radius + 1.5, 64),
    new T.MeshStandardMaterial({ map: groundTex, roughness: 0.96 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Subtle playable boundary ring (r = 50)
  const borderRing = new T.Mesh(
    new T.RingGeometry(map.radius - 0.35, map.radius + 0.35, 72),
    new T.MeshBasicMaterial({ color: 0xd9cfa8, transparent: true, opacity: 0.32, side: T.DoubleSide, depthWrite: false })
  );
  borderRing.rotation.x = -Math.PI / 2;
  borderRing.position.y = 0.04;
  scene.add(borderRing);

  // Outer skirt & surrounding low-poly mountain peaks + decorative border pines
  const skirt = new T.Mesh(
    new T.RingGeometry(map.radius + 0.5, map.radius + 46, 48),
    new T.MeshStandardMaterial({ color: 0x374c3e, roughness: 1, flatShading: true })
  );
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = -0.15;
  scene.add(skirt);

  const rimGeo = new T.ConeGeometry(1, 1, 6);
  const rimMat = new T.MeshStandardMaterial({ color: 0x48584e, roughness: 0.96, flatShading: true });
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    const distR = map.radius + 10 + (i % 3) * 5;
    const h = 9 + ((i * 7) % 11);
    const rad = 7 + ((i * 5) % 6);
    const m = new T.Mesh(rimGeo, rimMat);
    m.position.set(Math.cos(a) * distR, h * 0.45, Math.sin(a) * distR);
    m.scale.set(rad, h, rad);
    m.rotation.y = i * 1.1;
    scene.add(m);
  }

  // Decorative outer pine ring, riverbank pebbles & meadow wildflower tufts (purely cosmetic, deterministic)
  const decoGroup = new T.Group();
  const decoTrunkGeo = new T.CylinderGeometry(0.16, 0.24, 1.8, 5);
  const decoCrownGeo = new T.ConeGeometry(1.15, 2.9, 6);
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + 0.08;
    const rr = map.radius + 2.6 + (i % 4) * 1.8;
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    if (Math.abs(x) < 4.5) continue;
    const s = 0.85 + ((i * 13) % 7) * 0.1;
    const tr = new T.Mesh(decoTrunkGeo, darkWoodMat);
    tr.position.set(x, 0.9 * s, z);
    tr.scale.setScalar(s);
    const cr = new T.Mesh(decoCrownGeo, i % 2 ? pineMat : pineDarkMat);
    cr.position.set(x, 2.65 * s, z);
    cr.scale.setScalar(s);
    decoGroup.add(tr, cr);
  }
  const pebbleGeo = new T.DodecahedronGeometry(0.28, 0);
  for (let i = 0; i < 36; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -map.radius + 3 + (i / 36) * (map.radius * 2 - 6);
    if (map.bridges.some(b => Math.abs(z - b.z) < b.halfLength + 1.8)) continue;
    const x = side * (map.river.halfWidth + 0.55 + ((i * 7) % 5) * 0.22);
    const pb = new T.Mesh(pebbleGeo, i % 3 === 0 ? stoneLightMat : stoneMat);
    pb.position.set(x, 0.1, z);
    pb.scale.set(1.1 + (i % 3) * 0.35, 0.55, 0.9 + (i % 2) * 0.3);
    pb.rotation.y = i * 0.9;
    decoGroup.add(pb);
  }
  const grassBladeGeo = new T.ConeGeometry(0.14, 0.52, 4);
  const eastFlowerMat = new T.MeshBasicMaterial({ color: 0x9cf7e4 });
  const westFlowerMat = new T.MeshBasicMaterial({ color: 0xffd27a });
  const whiteFlowerMat = new T.MeshBasicMaterial({ color: 0xfff8e2 });
  const flowerGeo = new T.OctahedronGeometry(0.11, 0);
  for (let i = 0; i < 72; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const rr = 11 + ((i * 19) % 36);
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    if (Math.abs(x) < map.river.halfWidth + 2.4) continue;
    if (map.bases.some(b => Math.hypot(x - b.x, z - b.z) < b.radius + 2.2)) continue;
    if (map.rocks.some(r => Math.hypot(x - r.x, z - r.z) < r.r + 1.5)) continue;
    if (nodeDefs.some(n => Math.hypot(x - n.x, z - n.z) < 3.4)) continue;
    const tuft = new T.Mesh(grassBladeGeo, i % 2 ? bushMat : pineMat);
    tuft.position.set(x, 0.22, z);
    tuft.rotation.y = i * 0.7;
    decoGroup.add(tuft);
    if (i % 3 === 0) {
      const fl = new T.Mesh(flowerGeo, i % 6 === 0 ? whiteFlowerMat : (x < 0 ? eastFlowerMat : westFlowerMat));
      fl.position.set(x + 0.16, 0.36, z - 0.12);
      decoGroup.add(fl);
    }
  }
  scene.add(decoGroup);

  // Night Starfield Dome & Atmospheric Fireflies
  const STAR_COUNT = 220;
  const starPos = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const phi = 0.18 + ((i * 37) % 100) / 100 * 1.15;
    const R = 155;
    starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * R;
    starPos[i * 3 + 1] = Math.sin(phi) * R + 12;
    starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * R;
  }
  const starGeo = new T.BufferGeometry();
  starGeo.setAttribute('position', new T.BufferAttribute(starPos, 3));
  const starMat = new T.PointsMaterial({ color: 0xf4f8ff, size: 1.35, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const starPoints = new T.Points(starGeo, starMat);
  scene.add(starPoints);

  const FIREFLY_COUNT = 46;
  const ffPos = new Float32Array(FIREFLY_COUNT * 3);
  const ffBase = new Float32Array(FIREFLY_COUNT * 3);
  const ffSeed = new Float32Array(FIREFLY_COUNT);
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    const a = (i / FIREFLY_COUNT) * Math.PI * 2;
    const rr = 6 + ((i * 17) % 38);
    ffBase[i * 3] = Math.cos(a) * rr;
    ffBase[i * 3 + 1] = 1.1 + (i % 4) * 0.65;
    ffBase[i * 3 + 2] = Math.sin(a) * rr;
    ffPos[i * 3] = ffBase[i * 3];
    ffPos[i * 3 + 1] = ffBase[i * 3 + 1];
    ffPos[i * 3 + 2] = ffBase[i * 3 + 2];
    ffSeed[i] = i * 1.7;
  }
  const ffGeo = new T.BufferGeometry();
  ffGeo.setAttribute('position', new T.BufferAttribute(ffPos, 3));
  const ffMat = new T.PointsMaterial({ color: 0xffe87a, size: 0.42, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const fireflyPoints = new T.Points(ffGeo, ffMat);
  fireflyPoints.visible = false;
  scene.add(fireflyPoints);

  // Central Stream (|x| < 2.5)
  const riverWidth = map.river.halfWidth * 2;
  const riverBed = new T.Mesh(
    new T.BoxGeometry(riverWidth + 0.8, 0.2, map.radius * 2 + 12),
    new T.MeshStandardMaterial({ color: 0x2c4b59, roughness: 0.95 })
  );
  riverBed.position.set(0, -0.08, 0);
  scene.add(riverBed);

  const riverMesh = new T.Mesh(
    new T.PlaneGeometry(riverWidth, map.radius * 2 + 10, 2, 16),
    waterMat
  );
  riverMesh.rotation.x = -Math.PI / 2;
  riverMesh.position.set(0, 0.05, 0);
  riverMesh.receiveShadow = true;
  scene.add(riverMesh);

  // Gentle flowing water highlight ripples along the stream
  const rippleMat = new T.MeshBasicMaterial({ color: 0xbcecff, transparent: true, opacity: 0.28, depthWrite: false });
  const rippleGeo = new T.PlaneGeometry(0.38, 3.6);
  rippleGeo.rotateX(-Math.PI / 2);
  const waterRipples = Array.from({ length: 14 }, (_, k) => {
    const m = new T.Mesh(rippleGeo, rippleMat);
    m.userData.lane = ((k % 3) - 1) * 1.15;
    m.userData.offset = (k / 14) * (map.radius * 2);
    m.position.set(m.userData.lane, 0.075, -map.radius + m.userData.offset);
    scene.add(m);
    return m;
  });

  // 3 Bridges (Cầu Bắc, Cầu Đền, Cầu Nam) + Barricade visual slots
  const bridgeLanterns = [];
  const barricadeVisuals = new Map();
  for (const b of map.bridges) {
    const g = new T.Group();
    g.position.set(0, 0, b.z);
    const span = riverWidth + 2.4;
    const len = b.halfLength * 2;
    const deck = new T.Mesh(new T.BoxGeometry(span, 0.28, len), woodMat);
    deck.position.y = 0.18;
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);
    // Plank stripes
    for (let x = -span / 2 + 0.45; x < span / 2; x += 0.72) {
      const plank = new T.Mesh(new T.BoxGeometry(0.12, 0.04, len - 0.15), darkWoodMat);
      plank.position.set(x, 0.33, 0);
      g.add(plank);
    }
    // Railings & stone abutments
    for (const side of [-1, 1]) {
      const rail = new T.Mesh(new T.BoxGeometry(span, 0.14, 0.16), darkWoodMat);
      rail.position.set(0, 0.85, side * (b.halfLength - 0.15));
      g.add(rail);
      for (const px of [-span / 2 + 0.3, 0, span / 2 - 0.3]) {
        const post = new T.Mesh(new T.BoxGeometry(0.22, 0.95, 0.22), darkWoodMat);
        post.position.set(px, 0.55, side * (b.halfLength - 0.15));
        post.castShadow = true;
        g.add(post);
      }
      // Bridge lantern on the corners + warm halo
      const lamp = new T.Mesh(new T.OctahedronGeometry(0.18, 0), new T.MeshBasicMaterial({ color: 0xffd27a }));
      lamp.position.set(side * (span / 2 - 0.3), 1.15, b.halfLength - 0.15);
      const lampHalo = new T.Mesh(
        new T.SphereGeometry(0.42, 8, 6),
        new T.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false })
      );
      lampHalo.position.copy(lamp.position);
      g.add(lamp, lampHalo);
      bridgeLanterns.push({ lamp, halo: lampHalo });
    }
    // Barricade stakes spanning across bridge (shown when active in state.barricades)
    const barGroup = new T.Group();
    barGroup.visible = false;
    const barBannerMat = new T.MeshStandardMaterial({ color: TEAM_HEX[0], roughness: 0.75 });
    for (let z = -b.halfLength + 0.8; z <= b.halfLength - 0.8; z += 1.25) {
      const stakeA = new T.Mesh(new T.CylinderGeometry(0.08, 0.12, 1.9, 5), darkWoodMat);
      stakeA.position.set(0, 0.95, z);
      stakeA.rotation.z = 0.45;
      const stakeB = new T.Mesh(new T.CylinderGeometry(0.08, 0.12, 1.9, 5), darkWoodMat);
      stakeB.position.set(0, 0.95, z);
      stakeB.rotation.z = -0.45;
      barGroup.add(stakeA, stakeB);
    }
    const barBeam = new T.Mesh(new T.BoxGeometry(0.32, 0.26, len - 0.6), barBannerMat);
    barBeam.position.set(0, 1.15, 0);
    const barTag = makeLabelSprite('🚧 Rào cầu', '#ffcf70', 4.8);
    barTag.position.set(0, 2.55, 0);
    barGroup.add(barBeam, barTag);
    g.add(barGroup);
    barricadeVisuals.set(b.id, { group: barGroup, bannerMat: barBannerMat, tag: barTag });
    scene.add(g);
  }

  // 2 Wolf Dens at North (0, -45) & South (0, 45) edge
  const denDarkMat = new T.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.98, flatShading: true });
  for (const dz of [-45, 45]) {
    const den = new T.Group();
    den.position.set(0, 0, dz);
    const arch = new T.Mesh(new T.DodecahedronGeometry(2.3, 0), stoneMat);
    arch.scale.set(1.2, 0.85, 0.95);
    arch.position.y = 1.1;
    const cave = new T.Mesh(new T.CircleGeometry(1.1, 10), denDarkMat);
    cave.position.set(0, 0.85, dz < 0 ? 1.55 : -1.55);
    if (dz > 0) cave.rotation.y = Math.PI;
    den.add(arch, cave);
    scene.add(den);
  }

  // 6 Symmetric Blocking Rocks (DUEL_MAP.rocks)
  const rockGeo = new T.DodecahedronGeometry(1, 0);
  for (let i = 0; i < map.rocks.length; i++) {
    const r = map.rocks[i];
    const g = new T.Group();
    g.position.set(r.x, 0, r.z);
    const main = new T.Mesh(rockGeo, stoneMat);
    main.scale.set(r.r * 0.96, r.r * 0.72, r.r * 0.9);
    main.position.y = r.r * 0.34;
    main.rotation.set(0.2 * i, i * 1.1, 0.12);
    main.castShadow = true;
    main.receiveShadow = true;
    const sub = new T.Mesh(rockGeo, stoneLightMat);
    sub.scale.set(r.r * 0.55, r.r * 0.48, r.r * 0.52);
    sub.position.set(r.r * 0.38, r.r * 0.22, -r.r * 0.25);
    sub.rotation.set(0.5, i * 2.1, 0.3);
    sub.castShadow = true;
    g.add(main, sub);
    scene.add(g);
  }

  // ---- 2 Team Bases (camp pad, campfire, smoke wisps, banner, 3-tier house) ----
  const baseVisuals = map.bases.map((b, idx) => {
    const g = new T.Group();
    g.position.set(b.x, 0, b.z);
    const dirToCenter = Math.sign(-b.x) || 1;

    // Paved base circle
    const pad = new T.Mesh(
      new T.CylinderGeometry(b.radius, b.radius + 0.3, 0.12, 32),
      new T.MeshStandardMaterial({ color: idx === 0 ? 0x4f645c : 0x6b5b49, roughness: 0.95 })
    );
    pad.position.y = 0.04;
    pad.receiveShadow = true;
    g.add(pad);

    // Outer base ring + raid alert ring
    const ringMat = new T.MeshBasicMaterial({ color: TEAM_HEX[idx], transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false });
    const ring = new T.Mesh(new T.RingGeometry(b.radius - 0.22, b.radius + 0.08, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.13;
    g.add(ring);

    // Fire warmth halo ring (radius 9, shown at night)
    const fireRingMat = new T.MeshBasicMaterial({ color: 0xffa63a, transparent: true, opacity: 0.18, side: T.DoubleSide, depthWrite: false });
    const fireRing = new T.Mesh(new T.RingGeometry(b.fireRadius - 0.18, b.fireRadius, 48), fireRingMat);
    fireRing.rotation.x = -Math.PI / 2;
    fireRing.position.y = 0.09;
    g.add(fireRing);

    // Campfire in center of base
    const fireGroup = new T.Group();
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2;
      const st = new T.Mesh(rockGeo, stoneMat);
      st.scale.set(0.28, 0.22, 0.28);
      st.position.set(Math.cos(a) * 1.05, 0.14, Math.sin(a) * 1.05);
      fireGroup.add(st);
    }
    for (const rot of [0.55, -0.55, 1.55]) {
      const log = new T.Mesh(new T.CylinderGeometry(0.12, 0.14, 1.5, 6), darkWoodMat);
      log.rotation.set(Math.PI / 2, 0, rot);
      log.position.y = 0.2;
      fireGroup.add(log);
    }
    const flameOuter = new T.Mesh(new T.ConeGeometry(0.62, 1.55, 7), flameOuterMat);
    flameOuter.position.y = 0.95;
    const flameInner = new T.Mesh(new T.ConeGeometry(0.32, 0.98, 6), flameInnerMat);
    flameInner.position.y = 0.72;
    fireGroup.add(flameOuter, flameInner);
    g.add(fireGroup);

    // Rising smoke puffs & fiery embers (distant clue for 3A — visible even from across the valley!)
    const smokeGeo = new T.DodecahedronGeometry(0.45, 0);
    const smokeMat = new T.MeshBasicMaterial({ color: 0xd8dfd9, transparent: true, opacity: 0.32, depthWrite: false });
    const smokes = Array.from({ length: 5 }, (_, k) => {
      const p = new T.Mesh(smokeGeo, smokeMat);
      p.userData.seed = k * 0.2;
      g.add(p);
      return p;
    });
    const emberGeo = new T.OctahedronGeometry(0.09, 0);
    const emberMat = new T.MeshBasicMaterial({ color: 0xffb848, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false });
    const embers = Array.from({ length: 7 }, (_, k) => {
      const e = new T.Mesh(emberGeo, emberMat);
      e.userData.seed = k / 7;
      g.add(e);
      return e;
    });

    // Team Banner Flag (waves in the breeze)
    const pole = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 4.8, 6), darkWoodMat);
    pole.position.set(dirToCenter * 4.4, 2.4, -3.2);
    pole.castShadow = true;
    const poleFinial = new T.Mesh(new T.OctahedronGeometry(0.18, 0), goldMat);
    poleFinial.position.set(dirToCenter * 4.4, 4.9, -3.2);
    const flagPivot = new T.Group();
    flagPivot.position.set(dirToCenter * 4.4, 4.15, -3.2);
    const flag = new T.Mesh(new T.BoxGeometry(1.65, 0.95, 0.08), roofMats[idx]);
    flag.position.set(0.82, 0, 0);
    flagPivot.add(flag);
    g.add(pole, poleFinial, flagPivot);

    // 3-Tier Upgradeable House behind campfire (detailed doors, steps, porch, warm windows)
    const houseX = -dirToCenter * 3.4;
    const houseGroup = new T.Group();
    houseGroup.position.set(houseX, 0.1, 0);
    g.add(houseGroup);
    const winMat = new T.MeshBasicMaterial({ color: 0xffda80 });

    // Tier 0: stake plot + wooden supply crate
    const t0 = new T.Group();
    for (const [sx, sz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) {
      const st = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.85, 5), woodMat);
      st.position.set(sx, 0.42, sz);
      t0.add(st);
    }
    const t0Crate = new T.Mesh(new T.BoxGeometry(0.85, 0.55, 0.85), woodMat);
    t0Crate.position.set(0, 0.28, 0);
    t0.add(t0Crate);
    houseGroup.add(t0);

    // Tier 1: timber cabin with doorway, step & warm window
    const t1 = new T.Group();
    const t1Body = new T.Mesh(new T.BoxGeometry(3.2, 2.0, 3.0), woodMat);
    t1Body.position.y = 1.0;
    t1Body.castShadow = true;
    t1Body.receiveShadow = true;
    const t1Door = new T.Mesh(new T.BoxGeometry(0.14, 1.15, 0.72), darkWoodMat);
    t1Door.position.set(dirToCenter * 1.61, 0.58, 0);
    const t1Step = new T.Mesh(new T.BoxGeometry(0.55, 0.16, 1.1), stoneMat);
    t1Step.position.set(dirToCenter * 1.85, 0.08, 0);
    const t1Win = new T.Mesh(new T.BoxGeometry(0.12, 0.45, 0.5), winMat);
    t1Win.position.set(dirToCenter * 1.61, 1.25, 0.92);
    const t1Roof = new T.Mesh(new T.ConeGeometry(2.85, 1.55, 4), roofMats[idx]);
    t1Roof.position.y = 2.72;
    t1Roof.rotation.y = Math.PI / 4;
    t1Roof.castShadow = true;
    t1.add(t1Body, t1Door, t1Step, t1Win, t1Roof);
    t1.visible = false;
    houseGroup.add(t1);

    // Tier 2: sturdy framed lodge + chimney + porch posts + glowing windows
    const t2 = new T.Group();
    const t2Body = new T.Mesh(new T.BoxGeometry(4.0, 2.5, 3.8), new T.MeshStandardMaterial({ color: 0xb7a58a, roughness: 0.9, flatShading: true }));
    t2Body.position.y = 1.25;
    t2Body.castShadow = true;
    const t2Door = new T.Mesh(new T.BoxGeometry(0.16, 1.32, 0.86), darkWoodMat);
    t2Door.position.set(dirToCenter * 2.02, 0.66, 0);
    const t2Porch = new T.Mesh(new T.BoxGeometry(0.95, 0.18, 2.4), woodMat);
    t2Porch.position.set(dirToCenter * 2.45, 0.09, 0);
    for (const pz of [-1.0, 1.0]) {
      const post = new T.Mesh(new T.CylinderGeometry(0.08, 0.09, 1.85, 6), darkWoodMat);
      post.position.set(dirToCenter * 2.8, 0.95, pz);
      t2.add(post);
    }
    const t2Roof = new T.Mesh(new T.ConeGeometry(3.5, 1.9, 4), roofMats[idx]);
    t2Roof.position.y = 3.42;
    t2Roof.rotation.y = Math.PI / 4;
    t2Roof.castShadow = true;
    const chim = new T.Mesh(new T.BoxGeometry(0.6, 1.65, 0.6), stoneMat);
    chim.position.set(-0.9, 3.45, 0.8);
    const winA = new T.Mesh(new T.BoxGeometry(0.12, 0.62, 0.72), winMat);
    winA.position.set(dirToCenter * 2.02, 1.48, -1.05);
    const winB = winA.clone();
    winB.position.z = 1.05;
    t2.add(t2Body, t2Door, t2Porch, t2Roof, chim, winA, winB);
    t2.visible = false;
    houseGroup.add(t2);

    // Tier 3: grand manor hall with stone foundation, twin lanterns, spire & golden crest
    const t3 = new T.Group();
    const t3Plinth = new T.Mesh(new T.BoxGeometry(5.3, 0.36, 4.9), stoneMat);
    t3Plinth.position.y = 0.18;
    const t3Base = new T.Mesh(new T.BoxGeometry(4.8, 3.1, 4.4), new T.MeshStandardMaterial({ color: 0xd2c4a8, roughness: 0.85, flatShading: true }));
    t3Base.position.y = 1.78;
    t3Base.castShadow = true;
    const t3Door = new T.Mesh(new T.BoxGeometry(0.18, 1.55, 1.05), darkWoodMat);
    t3Door.position.set(dirToCenter * 2.42, 1.08, 0);
    const t3Roof = new T.Mesh(new T.ConeGeometry(4.2, 2.25, 4), roofMats[idx]);
    t3Roof.position.y = 4.38;
    t3Roof.rotation.y = Math.PI / 4;
    t3Roof.castShadow = true;
    const t3Crown = new T.Mesh(new T.OctahedronGeometry(0.58, 0), goldMat);
    t3Crown.position.y = 5.9;
    const t3Win1 = new T.Mesh(new T.BoxGeometry(0.14, 0.85, 1.05), winMat);
    t3Win1.position.set(dirToCenter * 2.42, 1.9, -1.25);
    const t3Win2 = t3Win1.clone();
    t3Win2.position.z = 1.25;
    t3.add(t3Plinth, t3Base, t3Door, t3Roof, t3Crown, t3Win1, t3Win2);
    t3.visible = false;
    houseGroup.add(t3);

    const tag = makeLabelSprite(b.name, TEAM_CSS[idx], 7.4);
    tag.position.set(0, 6.6, 0);
    g.add(tag);

    scene.add(g);
    return { b, g, ring, ringMat, fireRing, fireRingMat, flameOuter, flameInner, smokes, embers, flag: flagPivot, tiers: [t0, t1, t2, t3], tag, crown: t3Crown, winMat };
  });

  // ---- 2 Watchtowers (Tháp Bắc, Tháp Nam) ----
  const towerVisuals = map.towers.map(tw => {
    const g = new T.Group();
    g.position.set(tw.x, 0, tw.z);

    // Offset tower structure slightly to the side of bridge deck so players walk across cleanly
    const struct = new T.Group();
    struct.position.set(0, 0, tw.z < 0 ? -4.8 : 4.8);
    const base = new T.Mesh(new T.CylinderGeometry(1.1, 1.45, 1.2, 6), stoneMat);
    base.position.y = 0.6;
    base.castShadow = true;
    const body = new T.Mesh(new T.CylinderGeometry(0.75, 1.0, 4.2, 6), woodMat);
    body.position.y = 3.2;
    body.castShadow = true;
    const plat = new T.Mesh(new T.CylinderGeometry(1.4, 1.15, 0.45, 6), darkWoodMat);
    plat.position.y = 5.4;
    const roofMat = new T.MeshStandardMaterial({ color: NEUTRAL_HEX, roughness: 0.75, flatShading: true });
    const roof = new T.Mesh(new T.ConeGeometry(1.65, 1.5, 6), roofMat);
    roof.position.y = 6.35;
    roof.castShadow = true;
    const crystalMat = new T.MeshBasicMaterial({ color: NEUTRAL_HEX });
    const crystal = new T.Mesh(new T.OctahedronGeometry(0.55, 0), crystalMat);
    crystal.position.y = 7.75;
    // Tall subtle light beam visible across the valley (clue for 3A!)
    const beamMat = new T.MeshBasicMaterial({ color: NEUTRAL_HEX, transparent: true, opacity: 0.14, side: T.DoubleSide, depthWrite: false });
    const beam = new T.Mesh(new T.CylinderGeometry(0.28, 0.75, 16, 10, 1, true), beamMat);
    beam.position.y = 14.5;
    struct.add(base, body, plat, roof, crystal, beam);
    g.add(struct);

    // Capture zone outer ring & progress fill disc
    const zoneRingMat = new T.MeshBasicMaterial({ color: NEUTRAL_HEX, transparent: true, opacity: 0.72, side: T.DoubleSide, depthWrite: false });
    const zoneRing = new T.Mesh(new T.RingGeometry(tw.radius - 0.25, tw.radius, 40), zoneRingMat);
    zoneRing.rotation.x = -Math.PI / 2;
    zoneRing.position.y = 0.36;
    const progDiscMat = new T.MeshBasicMaterial({ color: NEUTRAL_HEX, transparent: true, opacity: 0.24, side: T.DoubleSide, depthWrite: false });
    const progDisc = new T.Mesh(new T.CircleGeometry(tw.radius - 0.3, 36), progDiscMat);
    progDisc.rotation.x = -Math.PI / 2;
    progDisc.position.y = 0.35;
    progDisc.scale.setScalar(0.01);
    g.add(zoneRing, progDisc);

    const tag = makeLabelSprite(tw.name, '#e8dfc4', 6.4);
    tag.position.set(0, 9.4, tw.z < 0 ? -4.8 : 4.8);
    g.add(tag);

    scene.add(g);
    return { tw, g, roofMat, crystal, crystalMat, beam, beamMat, zoneRingMat, progDisc, progDiscMat, tag };
  });

  // ---- Central Ancient Shrine (Đền Cổ, 0, 0) & 13 Resource Nodes (by INDEX!) ----
  let shrineVisual = null;
  const nodeVisuals = nodeDefs.map((n, idx) => {
    const g = new T.Group();
    g.position.set(n.x, 0, n.z);

    if (n.kind === 'relic') {
      // Stepped stone altar at center bridge (offset slightly above deck)
      const altar = new T.Mesh(new T.CylinderGeometry(2.1, 2.55, 0.45, 8), stoneLightMat);
      altar.position.y = 0.42;
      altar.receiveShadow = true;
      g.add(altar);
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2 + Math.PI / 4;
        const pil = new T.Mesh(new T.CylinderGeometry(0.18, 0.24, 3.0, 6), stoneLightMat);
        pil.position.set(Math.cos(a) * 1.85, 1.9, Math.sin(a) * 1.85);
        pil.castShadow = true;
        g.add(pil);
      }
      const runeRing = new T.Mesh(
        new T.RingGeometry(2.4, 2.75, 32),
        new T.MeshBasicMaterial({ color: 0xffd252, transparent: true, opacity: 0.65, side: T.DoubleSide, depthWrite: false })
      );
      runeRing.rotation.x = -Math.PI / 2;
      runeRing.position.y = 0.36;
      g.add(runeRing);

      const crystals = Array.from({ length: 4 }, (_, k) => {
        const cr = new T.Mesh(new T.OctahedronGeometry(0.38, 0), goldMat);
        const a = (k / 4) * Math.PI * 2;
        cr.position.set(Math.cos(a) * 0.85, 2.0, Math.sin(a) * 0.85);
        g.add(cr);
        return cr;
      });
      const beamMat = new T.MeshBasicMaterial({ color: 0xffda66, transparent: true, opacity: 0.16, side: T.DoubleSide, depthWrite: false });
      const beam = new T.Mesh(new T.CylinderGeometry(0.45, 1.35, 18, 12, 1, true), beamMat);
      beam.position.y = 9.5;
      g.add(beam);

      const tag = makeLabelSprite('✨ Đền Cổ', '#ffd252', 6.2);
      tag.position.y = 5.4;
      g.add(tag);
      scene.add(g);
      shrineVisual = { g, runeRing, crystals, beam, beamMat, tag };
      return { kind: 'relic', def: n, g, scalable: null, crystals, beam, beamMat, tag };
    }

    const scalable = new T.Group();
    g.add(scalable);

    if (n.kind === 'water') {
      const rim = new T.Mesh(new T.TorusGeometry(1.75, 0.34, 6, 16), stoneMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.18;
      const pool = new T.Mesh(new T.CircleGeometry(1.68, 20), waterMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.15;
      const spout = new T.Mesh(new T.CylinderGeometry(0.14, 0.18, 1.4, 6), stoneLightMat);
      spout.position.set(0, 0.7, -1.2);
      g.add(rim, pool, spout);
    } else if (n.kind === 'food') {
      const rich = (n.yield || 1) > 1;
      const count = rich ? 6 : 4;
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2;
        const rad = rich ? 1.15 : 0.8;
        const bMesh = new T.Mesh(new T.DodecahedronGeometry(rich ? 0.78 : 0.65, 0), bushMat);
        bMesh.position.set(Math.cos(a) * rad, 0.55, Math.sin(a) * rad);
        bMesh.castShadow = true;
        scalable.add(bMesh);
        for (let j = 0; j < 3; j++) {
          const ba = a + j * 2.1;
          const ber = new T.Mesh(new T.SphereGeometry(0.14, 6, 5), berryMat);
          ber.position.set(Math.cos(a) * rad + Math.cos(ba) * 0.45, 0.78 + (j % 2) * 0.22, Math.sin(a) * rad + Math.sin(ba) * 0.45);
          scalable.add(ber);
        }
      }
    } else if (n.kind === 'wood') {
      const rich = (n.yield || 1) > 1;
      const trees = rich ? 5 : 3;
      for (let k = 0; k < trees; k++) {
        const a = (k / trees) * Math.PI * 2 + idx * 0.4;
        const rad = rich ? 1.55 : 1.05;
        const trunk = new T.Mesh(new T.CylinderGeometry(0.18, 0.26, rich ? 2.4 : 1.8, 6), darkWoodMat);
        trunk.position.set(Math.cos(a) * rad, rich ? 1.2 : 0.9, Math.sin(a) * rad);
        trunk.castShadow = true;
        const crown1 = new T.Mesh(new T.ConeGeometry(rich ? 1.35 : 1.05, rich ? 3.2 : 2.3, 6), k % 2 ? pineMat : pineDarkMat);
        crown1.position.set(Math.cos(a) * rad, rich ? 3.3 : 2.4, Math.sin(a) * rad);
        crown1.castShadow = true;
        scalable.add(trunk, crown1);
      }
    } else if (n.kind === 'reeds') {
      const pond = new T.Mesh(new T.CircleGeometry(2.0, 18), new T.MeshStandardMaterial({ color: 0x3b6c73, roughness: 0.4 }));
      pond.rotation.x = -Math.PI / 2;
      pond.position.y = 0.06;
      g.add(pond);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const rad = 0.55 + (k % 3) * 0.48;
        const stalk = new T.Mesh(new T.CylinderGeometry(0.04, 0.06, 1.85 + (k % 3) * 0.35, 5), reedMat);
        stalk.position.set(Math.cos(a) * rad, 0.95, Math.sin(a) * rad);
        stalk.rotation.z = (k % 2 ? 1 : -1) * 0.12;
        scalable.add(stalk);
      }
    }

    const icon = { water: '💧', food: '🍎', wood: '🪵', reeds: '🌾' }[n.kind] || '';
    const tag = makeLabelSprite(`${icon} ${n.name}`, n.yield > 1 ? '#ffd87a' : '#b7ccb8', 5.4);
    tag.position.y = n.kind === 'wood' ? 5.2 : 3.0;
    g.add(tag);

    scene.add(g);
    return { kind: n.kind, def: n, g, scalable, tag };
  });

  // ---- Pooled Loot Piles (state.loot[], excluding chests) ----
  const lootPool = [];
  const lootGeo = new T.BoxGeometry(0.55, 0.42, 0.55);
  const lootRingGeo = new T.RingGeometry(0.45, 0.65, 16);
  lootRingGeo.rotateX(-Math.PI / 2);
  function getLootMesh(i) {
    if (lootPool[i]) return lootPool[i];
    const g = new T.Group();
    const mat = new T.MeshStandardMaterial({ color: 0xffd252, roughness: 0.6, flatShading: true });
    const box = new T.Mesh(lootGeo, mat);
    box.position.y = 0.35;
    box.castShadow = true;
    const ring = new T.Mesh(lootRingGeo, new T.MeshBasicMaterial({ color: 0xffe484, transparent: true, opacity: 0.75, side: T.DoubleSide, depthWrite: false }));
    ring.position.y = 0.09;
    g.add(box, ring);
    g.visible = false;
    scene.add(g);
    const entry = { g, box, mat, ring };
    lootPool.push(entry);
    return entry;
  }

  // ---- Dedicated 3D Treasure Chests (state.loot where kind === 'chest') & Forecast Drop Beacon ----
  const chestWoodMat = new T.MeshStandardMaterial({ color: 0x6e3f1c, roughness: 0.78, flatShading: true });
  function makeChestProp(scale = 1) {
    const cg = new T.Group();
    const base = new T.Mesh(new T.BoxGeometry(0.95, 0.52, 0.68), chestWoodMat);
    base.position.y = 0.28;
    base.castShadow = true;
    const lid = new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 0.96, 8, 1, false, 0, Math.PI), chestWoodMat);
    lid.rotation.z = Math.PI / 2;
    lid.position.y = 0.54;
    lid.castShadow = true;
    const bandL = new T.Mesh(new T.BoxGeometry(0.11, 0.68, 0.72), goldMat);
    bandL.position.set(-0.28, 0.44, 0);
    const bandR = bandL.clone();
    bandR.position.x = 0.28;
    const clasp = new T.Mesh(new T.BoxGeometry(0.2, 0.24, 0.12), goldMat);
    clasp.position.set(0, 0.48, 0.36);
    cg.add(base, lid, bandL, bandR, clasp);
    cg.scale.setScalar(scale);
    return cg;
  }

  const chestPool = [];
  function getChestMesh(i) {
    if (chestPool[i]) return chestPool[i];
    const g = new T.Group();
    const prop = makeChestProp(1.25);
    prop.position.y = 0.25;
    const ringMat = new T.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false });
    const ring = new T.Mesh(new T.RingGeometry(1.1, 1.48, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.36;
    const beamMat = new T.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false });
    const beam = new T.Mesh(new T.CylinderGeometry(0.38, 1.25, 19, 12, 1, true), beamMat);
    beam.position.y = 9.8;
    const tag = makeLabelSprite('🎁 Rương báu', '#ffe066', 5.6);
    tag.position.y = 3.1;
    g.add(prop, ring, beam, tag);
    g.visible = false;
    scene.add(g);
    const entry = { g, prop, ring, ringMat, beam, beamMat, tag };
    chestPool.push(entry);
    return entry;
  }

  // Forecast countdown beacon (state.chestForecast = { x, z, in })
  const chestForecastGroup = new T.Group();
  const cfOuterMat = new T.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.82, side: T.DoubleSide, depthWrite: false });
  const cfOuter = new T.Mesh(new T.RingGeometry(2.3, 2.7, 36), cfOuterMat);
  cfOuter.rotation.x = -Math.PI / 2;
  cfOuter.position.y = 0.36;
  const cfInnerMat = new T.MeshBasicMaterial({ color: 0xffe98a, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false });
  const cfInner = new T.Mesh(new T.CircleGeometry(2.3, 32), cfInnerMat);
  cfInner.rotation.x = -Math.PI / 2;
  cfInner.position.y = 0.35;
  const cfBeamMat = new T.MeshBasicMaterial({ color: 0xffdc66, transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false });
  const cfBeam = new T.Mesh(new T.CylinderGeometry(0.55, 1.9, 22, 14, 1, true), cfBeamMat);
  cfBeam.position.y = 11.2;
  const cfTag = makeLabelSprite('🎁 Rương sắp rơi!', '#ffe066', 6.4);
  cfTag.position.y = 4.6;
  chestForecastGroup.add(cfOuter, cfInner, cfBeam, cfTag);
  chestForecastGroup.visible = false;
  scene.add(chestForecastGroup);

  // ---- Pooled Traps (state.traps[], only own team visible) ----
  const trapPool = [];
  const trapRingGeo = new T.RingGeometry(0.75, 1.05, 18);
  trapRingGeo.rotateX(-Math.PI / 2);
  function getTrapMesh(i) {
    if (trapPool[i]) return trapPool[i];
    const g = new T.Group();
    const ringMat = new T.MeshBasicMaterial({ color: TEAM_HEX[safeTeam], transparent: true, opacity: 0.52, side: T.DoubleSide, depthWrite: false });
    const ring = new T.Mesh(trapRingGeo, ringMat);
    ring.position.y = 0.08;
    g.add(ring);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const sp = new T.Mesh(new T.ConeGeometry(0.1, 0.36, 4), darkWoodMat);
      sp.position.set(Math.cos(a) * 0.48, 0.18, Math.sin(a) * 0.48);
      sp.rotation.z = Math.cos(a) * 0.25;
      g.add(sp);
    }
    g.visible = false;
    scene.add(g);
    const entry = { g, ring, ringMat };
    trapPool.push(entry);
    return entry;
  }

  // ---- Pooled Night Wolves (state.wolves[]) ----
  const wolfPool = [];
  const wolfFurMat = new T.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.92, flatShading: true });
  const wolfEyeMat = new T.MeshBasicMaterial({ color: 0xff4632 });
  function getWolfMesh(i) {
    if (wolfPool[i]) return wolfPool[i];
    const g = new T.Group();
    const body = new T.Mesh(new T.BoxGeometry(0.5, 0.46, 1.15), wolfFurMat);
    body.position.y = 0.56;
    body.castShadow = true;
    const head = new T.Mesh(new T.BoxGeometry(0.38, 0.34, 0.48), wolfFurMat);
    head.position.set(0, 0.72, 0.72);
    const eyeL = new T.Mesh(new T.SphereGeometry(0.055, 6, 5), wolfEyeMat);
    eyeL.position.set(-0.11, 0.78, 0.95);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    const tail = new T.Mesh(new T.ConeGeometry(0.12, 0.55, 5), wolfFurMat);
    tail.position.set(0, 0.64, -0.75);
    tail.rotation.x = -0.9;
    const legGeoW = new T.BoxGeometry(0.12, 0.42, 0.12);
    const legs = [
      [-0.18, 0.22, 0.38], [0.18, 0.22, 0.38],
      [-0.18, 0.22, -0.38], [0.18, 0.22, -0.38],
    ].map(([lx, ly, lz]) => {
      const m = new T.Mesh(legGeoW, wolfFurMat);
      m.position.set(lx, ly, lz);
      g.add(m);
      return m;
    });
    g.add(body, head, eyeL, eyeR, tail);
    g.visible = false;
    scene.add(g);
    const entry = { g, legs, x: 0, z: 0, heading: 0, init: false };
    wolfPool.push(entry);
    return entry;
  }

  // ---- 6 Character Visuals (2 Heroes + 4 Helpers) ----
  const unitVisuals = new Map();
  const skinMat = new T.MeshStandardMaterial({ color: 0xf1c7a4, roughness: 0.85 });
  const trousersMat = new T.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.95 });
  const unitRingGeo = new T.RingGeometry(0.65, 0.92, 24);
  unitRingGeo.rotateX(-Math.PI / 2);
  const visionRingGeo = new T.RingGeometry(13.8, 14.1, 48);
  visionRingGeo.rotateX(-Math.PI / 2);

  function buildUnitVisual(u) {
    const root = new T.Group();
    const isHero = u.role === 'hero';
    const scale = isHero ? 1.2 : 0.94;
    const bodyGroup = new T.Group();
    bodyGroup.scale.setScalar(scale);
    root.add(bodyGroup);

    const tunicMat = new T.MeshStandardMaterial({ color: TEAM_HEX[u.team], roughness: 0.78, flatShading: true });
    const cloakMat = new T.MeshStandardMaterial({ color: u.team === 0 ? 0x197f6d : 0xa33f22, roughness: 0.85, flatShading: true });
    const eyeMat = new T.MeshBasicMaterial({ color: 0x18201d });
    const beltMat = new T.MeshStandardMaterial({ color: 0x45301f, roughness: 0.9 });

    // Legs with boots
    const legGeo = new T.BoxGeometry(0.17, 0.56, 0.17);
    const legL = new T.Mesh(legGeo, trousersMat);
    legL.position.set(-0.12, 0.28, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.12;
    bodyGroup.add(legL, legR);

    // Torso & Belt
    const torso = new T.Mesh(new T.BoxGeometry(0.5, 0.66, 0.32), tunicMat);
    torso.position.y = 0.88;
    torso.castShadow = true;
    const belt = new T.Mesh(new T.BoxGeometry(0.53, 0.1, 0.35), beltMat);
    belt.position.y = 0.64;
    bodyGroup.add(torso, belt);

    let capePivot = null;
    if (isHero) {
      // Hero flowing cloak & shoulder pauldrons
      capePivot = new T.Group();
      capePivot.position.set(0, 1.16, -0.17);
      const cloak = new T.Mesh(new T.BoxGeometry(0.56, 0.78, 0.08), cloakMat);
      cloak.position.set(0, -0.38, -0.04);
      capePivot.add(cloak);
      const pauldronGeo = new T.BoxGeometry(0.22, 0.16, 0.32);
      const pL = new T.Mesh(pauldronGeo, goldMat);
      pL.position.set(-0.32, 1.18, 0);
      const pR = pL.clone();
      pR.position.x = 0.32;
      bodyGroup.add(capePivot, pL, pR);
    } else {
      // Helper backpack
      const pack = new T.Mesh(new T.BoxGeometry(0.32, 0.42, 0.22), woodMat);
      pack.position.set(0, 0.92, -0.24);
      bodyGroup.add(pack);
    }

    // Arms (pivoted near shoulders) + Gathering Tool on Right Hand
    const armGeo = new T.BoxGeometry(0.14, 0.52, 0.14);
    const armLPivot = new T.Group();
    armLPivot.position.set(-0.33, 1.15, 0);
    const armL = new T.Mesh(armGeo, tunicMat);
    armL.position.y = -0.22;
    armLPivot.add(armL);
    const armRPivot = new T.Group();
    armRPivot.position.set(0.33, 1.15, 0);
    const armR = new T.Mesh(armGeo, tunicMat);
    armR.position.y = -0.22;
    armRPivot.add(armR);

    const toolGroup = new T.Group();
    const toolHandle = new T.Mesh(new T.CylinderGeometry(0.03, 0.035, 0.58, 5), darkWoodMat);
    toolHandle.position.set(0, -0.42, 0.22);
    toolHandle.rotation.x = Math.PI / 2.2;
    const toolBlade = new T.Mesh(new T.BoxGeometry(0.06, 0.22, 0.22), stoneLightMat);
    toolBlade.position.set(0, -0.48, 0.46);
    toolGroup.add(toolHandle, toolBlade);
    toolGroup.visible = false;
    armRPivot.add(toolGroup);
    bodyGroup.add(armLPivot, armRPivot);

    // Head, Eyes (facing +Z) & Hat/Crown
    const head = new T.Mesh(new T.SphereGeometry(0.24, 10, 8), skinMat);
    head.position.y = 1.44;
    head.castShadow = true;
    const eyeGeo = new T.SphereGeometry(0.032, 6, 5);
    const eyeL = new T.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.08, 1.47, 0.21);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.08;
    bodyGroup.add(head, eyeL, eyeR);

    if (isHero) {
      const crown = new T.Mesh(new T.ConeGeometry(0.22, 0.3, 5), goldMat);
      crown.position.y = 1.74;
      bodyGroup.add(crown);
    } else {
      const cap = new T.Mesh(new T.CylinderGeometry(0.24, 0.27, 0.14, 8), cloakMat);
      cap.position.y = 1.65;
      bodyGroup.add(cap);
    }

    // Carried cargo mesh held in front + dedicated carried Treasure Chest & glowing carrier aura
    const carryMat = new T.MeshStandardMaterial({ color: 0xffd252, roughness: 0.65 });
    const carryMesh = new T.Mesh(new T.BoxGeometry(0.34, 0.34, 0.34), carryMat);
    carryMesh.position.set(0, 0.95, 0.38);
    carryMesh.visible = false;
    const carryChest = makeChestProp(0.62);
    carryChest.position.set(0, 0.72, 0.42);
    carryChest.visible = false;
    const chestAuraBeam = new T.Mesh(
      new T.CylinderGeometry(0.24, 0.9, 9.5, 10, 1, true),
      new T.MeshBasicMaterial({ color: TEAM_HEX[u.team], transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false })
    );
    chestAuraBeam.position.y = 4.9;
    chestAuraBeam.visible = false;
    const chestAuraRing = new T.Mesh(
      new T.RingGeometry(1.05, 1.45, 28),
      new T.MeshBasicMaterial({ color: TEAM_HEX[u.team], transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false })
    );
    chestAuraRing.rotation.x = -Math.PI / 2;
    chestAuraRing.position.y = 0.14;
    chestAuraRing.visible = false;
    bodyGroup.add(carryMesh, carryChest);
    root.add(chestAuraBeam, chestAuraRing);

    // Team ground ring, gather spin ring & raid/alert pulse ring
    const ringMat = new T.MeshBasicMaterial({ color: TEAM_HEX[u.team], transparent: true, opacity: isHero ? 0.85 : 0.45, side: T.DoubleSide, depthWrite: false });
    const ring = new T.Mesh(unitRingGeo, ringMat);
    ring.position.y = 0.09;
    ring.scale.setScalar(isHero ? 1.18 : 0.88);
    root.add(ring);

    const workRingMat = new T.MeshBasicMaterial({ color: 0xffe478, transparent: true, opacity: 0.78, side: T.DoubleSide, depthWrite: false });
    const workRing = new T.Mesh(new T.RingGeometry(0.95, 1.2, 16, 1, 0, Math.PI * 1.4), workRingMat);
    workRing.rotation.x = -Math.PI / 2;
    workRing.position.y = 0.11;
    workRing.visible = false;
    root.add(workRing);

    const raidMat = new T.MeshBasicMaterial({ color: 0xff4433, transparent: true, opacity: 0.78, side: T.DoubleSide, depthWrite: false });
    const raidRing = new T.Mesh(unitRingGeo, raidMat);
    raidRing.position.y = 0.12;
    raidRing.visible = false;
    root.add(raidRing);

    const label = makeUnitBadgeSprite(isHero ? `★ ${u.name}` : u.name, TEAM_CSS[u.team], 1, isHero ? 4.9 : 3.9);
    label.position.y = isHero ? 2.95 : 2.4;
    root.add(label);

    scene.add(root);
    return {
      root, bodyGroup, legL, legR, armLPivot, armRPivot, capePivot, toolGroup, carryMesh, carryMat, carryChest, chestAuraBeam, chestAuraRing,
      ring, ringMat, workRing, raidRing, label,
      x: u.x, z: u.z, heading: u.heading, phase: u.id * 1.1,
      lastDustAt: 0, lastGatherBurstAt: 0,
    };
  }

  // ---- Weather Particles (Storm Snowfall) ----
  const SNOW_COUNT = 340;
  const SNOW_SPAN = 110;
  const SNOW_TOP = 24;
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  const snowSeed = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * SNOW_SPAN;
    snowPos[i * 3 + 1] = Math.random() * SNOW_TOP;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * SNOW_SPAN;
    snowSeed[i] = Math.random() * Math.PI * 2;
  }
  const snowGeo = new T.BufferGeometry();
  snowGeo.setAttribute('position', new T.BufferAttribute(snowPos, 3));
  const snowMat = new T.PointsMaterial({ color: 0xf0f8ff, size: 0.36, transparent: true, opacity: 0.85, depthWrite: false });
  const snowPoints = new T.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  scene.add(snowPoints);

  // Fog-of-war subtle vision halo around own Hero during fog event
  const visionRing = new T.Mesh(
    visionRingGeo,
    new T.MeshBasicMaterial({ color: TEAM_HEX[safeTeam], transparent: true, opacity: 0.25, side: T.DoubleSide, depthWrite: false })
  );
  visionRing.position.y = 0.08;
  visionRing.visible = false;
  scene.add(visionRing);

  // ---- Juicy 3D VFX Pools (Particles, Shockwave Rings, Floating Popups, Objective Arrow) ----
  const fxParticles = [];
  const fxParticleGeo = new T.OctahedronGeometry(0.16, 0);
  const fxWaves = [];
  const fxWaveGeo = new T.RingGeometry(0.76, 1.0, 32);
  fxWaveGeo.rotateX(-Math.PI / 2);
  const fxPopups = [];

  function spawnBurst(x, y, z, colorHex = 0xffe478, count = 10, speed = 4.2, life = 0.75) {
    if (reduceMotion) return;
    const cap = Math.min(count, 24);
    for (let i = 0; i < cap; i++) {
      if (fxParticles.length >= 140) {
        const old = fxParticles.shift();
        scene.remove(old.mesh);
        old.mesh.material.dispose();
      }
      const mat = new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95, depthWrite: false });
      const mesh = new T.Mesh(fxParticleGeo, mat);
      mesh.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      scene.add(mesh);
      fxParticles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 2.2 + Math.random() * speed * 0.9,
        vz: Math.sin(ang) * spd,
        age: 0,
        life: life * (0.7 + Math.random() * 0.5),
      });
    }
  }

  function spawnWave(x, z, colorHex = 0xffe478, maxRadius = 6.5, life = 0.75) {
    if (reduceMotion) return;
    if (fxWaves.length >= 16) {
      const old = fxWaves.shift();
      scene.remove(old.mesh);
      old.mesh.material.dispose();
    }
    const mat = new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85, side: T.DoubleSide, depthWrite: false });
    const mesh = new T.Mesh(fxWaveGeo, mat);
    mesh.position.set(x, 0.16, z);
    mesh.scale.setScalar(0.5);
    scene.add(mesh);
    fxWaves.push({ mesh, maxRadius, age: 0, life });
  }

  function spawnPopup(x, y, z, text, color = '#ffe588') {
    if (!text) return;
    if (fxPopups.length >= 16) {
      const old = fxPopups.shift();
      scene.remove(old.sprite);
      old.sprite.material.map?.dispose();
      old.sprite.material.dispose();
    }
    const tex = makePopupTexture(text, color);
    const mat = new T.SpriteMaterial({ map: tex, transparent: true, opacity: 1, depthWrite: false, fog: false });
    const sprite = new T.Sprite(mat);
    sprite.scale.set(5.4, 1.18, 1);
    sprite.position.set(x, y, z);
    scene.add(sprite);
    fxPopups.push({ sprite, age: 0, life: 1.55, startY: y });
  }

  // Objective Guide Arrow around own hero
  const guideGroup = new T.Group();
  const guideMat = new T.MeshBasicMaterial({ color: 0xffde6a, transparent: true, opacity: 0.88, side: T.DoubleSide, depthWrite: false });
  const guideCone = new T.Mesh(new T.ConeGeometry(0.36, 0.88, 3), guideMat);
  guideCone.rotation.x = Math.PI / 2;
  guideCone.position.set(0, 0.24, 2.05);
  guideGroup.add(guideCone);
  guideGroup.visible = false;
  scene.add(guideGroup);
  let objectiveTarget = null;
  let camShake = 0;

  function addShake(amount) {
    if (reduceMotion) return;
    camShake = Math.min(0.9, camShake + amount);
  }

  function triggerEffect(kind, x, z, opts = {}) {
    if (kind === 'gather') {
      const col = RES_COLORS[opts.res] || 0xffe478;
      spawnBurst(x, 1.1, z, col, 8, 3.2, 0.6);
      if (opts.text) spawnPopup(x, 2.6, z, opts.text, opts.color || '#fff3c0');
    } else if (kind === 'deposit') {
      const col = opts.isRelic ? 0xffd252 : 0x57f0cf;
      spawnBurst(x, 1.5, z, col, opts.isRelic ? 18 : 10, opts.isRelic ? 5.2 : 3.6, 0.85);
      spawnWave(x, z, col, opts.isRelic ? 7.5 : 4.2, 0.7);
      if (opts.text) spawnPopup(x, 3.1, z, opts.text, opts.isRelic ? '#ffe169' : '#8efae2');
      if (opts.isRelic) addShake(0.24);
    } else if (kind === 'build') {
      spawnBurst(x, 2.0, z, 0xffd252, 22, 6.2, 1.0);
      spawnWave(x, z, 0xffe478, 9.5, 0.9);
      spawnPopup(x, 4.4, z, opts.text || '🏠 NÂNG CẤP NHÀ!', '#ffe47a');
      addShake(0.35);
    } else if (kind === 'tower') {
      const col = opts.colorHex ?? 0x46e2c2;
      spawnBurst(x, 3.6, z, col, 18, 5.4, 0.9);
      spawnWave(x, z, col, 8.5, 0.85);
      if (opts.text) spawnPopup(x, 5.2, z, opts.text, opts.color || '#a6ffea');
      addShake(0.25);
    } else if (kind === 'hit') {
      spawnBurst(x, 1.2, z, 0xff4632, 14, 4.6, 0.65);
      spawnWave(x, z, 0xff4632, 4.5, 0.55);
      if (opts.text) spawnPopup(x, 2.8, z, opts.text, '#ff9888');
      addShake(0.45);
    } else if (kind === 'raid') {
      spawnWave(x, z, 0xff4433, 8.2, 0.8);
      if (opts.text) spawnPopup(x, 3.5, z, opts.text, '#ff8d7a');
      addShake(0.22);
    } else if (kind === 'popup') {
      spawnPopup(x, opts.y ?? 3.1, z, opts.text || '', opts.color || '#b8ffef');
      if (opts.burstColor) spawnBurst(x, 1.5, z, opts.burstColor, 8, 3.0, 0.55);
    }
  }

  // ---- Camera & Client Prediction State ----
  // Team 0 starts at x=-36 facing +X; Team 1 starts at x=+36 facing -X.
  // In overhead camera, yaw = 0 looks toward -Z (North); +X is right, -X is left.
  let yaw = 0;
  let pitch = isSpectator ? 0.72 : 0.62;
  let dist = isSpectator ? 58 : 34;
  let camDist = dist;
  let followTeam = isSpectator ? null : safeTeam;
  const panTarget = new T.Vector3(0, 1.1, 0);
  const focus = new T.Vector3(isSpectator ? 0 : map.bases[safeTeam].x, 1.1, 0);

  let firstPerson = false;
  // fpYaw uses world map heading convention where forward = (sin(fpYaw), cos(fpYaw)) matching moveUnit's heading = atan2(dx, dz)!
  let fpYaw = safeTeam === 0 ? Math.PI / 2 : -Math.PI / 2;
  let fpPitch = -0.06;
  let fpFov = 42;
  let fpTorchLift = 0;
  const fpLookTarget = new T.Vector3();
  const fpTorchWorld = new T.Vector3();
  const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Predicted local Hero state (for zero-stutter FPV & overhead movement)
  const predHero = {
    initialized: false,
    team: safeTeam,
    role: 'hero',
    x: map.bases[safeTeam].x,
    z: 0,
    heading: fpYaw,
    moving: false,
    speedMult: 1,
    snared: 0,
    bitten: 0,
  };
  let moveInput = { mx: 0, mz: 0 };

  let dragging = null;
  let elapsed = 0;
  let needsResize = true;
  let lastW = 0;
  let lastH = 0;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (!needsResize && w === lastW && h === lastH) return;
    lastW = w;
    lastH = h;
    needsResize = false;
    renderer.setPixelRatio(currentDpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // ---- Pointer / Pointer-Lock Controls ----
  const onPointerDown = event => {
    if (event.button !== 0) return;
    if (firstPerson && document.pointerLockElement !== canvas) {
      // Request pointer lock on click in FPV; drag-look still works if pointer lock is unavailable/declined.
      canvas.requestPointerLock?.();
    }
    dragging = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  };

  const onPointerMove = event => {
    if (firstPerson && document.pointerLockElement === canvas) {
      fpYaw -= event.movementX * 0.0026;
      fpPitch = Math.max(-0.7, Math.min(0.58, fpPitch - event.movementY * 0.0022));
      return;
    }
    if (dragging?.id === event.pointerId && (event.buttons & 1)) {
      const dx = event.clientX - dragging.x;
      const dy = event.clientY - dragging.y;
      if (firstPerson) {
        fpYaw += dx * 0.0055;
        fpPitch = Math.max(-0.7, Math.min(0.58, fpPitch + dy * 0.0045));
      } else {
        yaw -= dx * 0.006;
        pitch = Math.max(0.24, Math.min(1.38, pitch + dy * 0.0045));
      }
      dragging.x = event.clientX;
      dragging.y = event.clientY;
    }
  };
  const onPointerEnd = () => { dragging = null; };
  const onWheel = event => {
    event.preventDefault();
    if (!firstPerson) dist = Math.max(14, Math.min(82, dist * Math.exp(Math.sign(event.deltaY) * 0.12)));
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(ev, onPointerEnd);
  }
  canvas.addEventListener('wheel', onWheel, { passive: false });

  function setFirstPerson(enabled) {
    if (isSpectator) return false;
    const next = Boolean(enabled);
    if (next === firstPerson) return firstPerson;
    firstPerson = next;
    if (firstPerson) {
      fpYaw = predHero.heading;
      fpPitch = -0.06;
    } else if (document.pointerLockElement === canvas) {
      document.exitPointerLock?.();
    }
    onFirstPersonChange?.(firstPerson);
    return firstPerson;
  }

  function setFollowTeam(team) {
    if (!isSpectator) return;
    followTeam = team === 0 || team === 1 ? team : null;
    if (followTeam === null) {
      panTarget.set(0, 1.1, 0);
      dist = 58;
    } else {
      dist = 32;
    }
  }

  function panSpectator(mx, mz, dt) {
    if (!isSpectator || followTeam !== null || (!mx && !mz)) return;
    const speed = 32 * dt;
    panTarget.x = Math.max(-map.radius, Math.min(map.radius, panTarget.x + mx * speed));
    panTarget.z = Math.max(-map.radius, Math.min(map.radius, panTarget.z + mz * speed));
  }

  function setMoveInput(mx, mz) {
    moveInput = { mx, mz };
  }

  /** Converts screen-relative WASD (fwd: +1 W / -1 S, right: +1 D / -1 A) into world map { mx, mz }. */
  function controlsToWorldInput(fwd, right) {
    if (!fwd && !right) return { mx: 0, mz: 0 };
    let fx, fz, rx, rz;
    if (firstPerson) {
      // Forward = (sin(fpYaw), cos(fpYaw)), Right = (-cos(fpYaw), sin(fpYaw))
      fx = Math.sin(fpYaw);
      fz = Math.cos(fpYaw);
      rx = -fz;
      rz = fx;
    } else {
      // Overhead camera looks along (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw))
      fx = -Math.sin(yaw);
      fz = -Math.cos(yaw);
      rx = Math.cos(yaw);
      rz = -Math.sin(yaw);
    }
    const mx = fx * fwd + rx * right;
    const mz = fz * fwd + rz * right;
    const len = Math.hypot(mx, mz) || 1;
    return { mx: mx / len, mz: mz / len };
  }

  /** Returns true if an enemy unit is visible under 3A light fog-of-war rules. */
  function isEnemyVisible(state, unit) {
    if (isSpectator) return true;
    if (unit.team === myTeam) return true;
    // Always reveal a hero carrying a Treasure Chest so both teams see the chase!
    if (unit.carry?.kind === 'chest' && unit.carry.n > 0) return true;
    const range = state.event?.type === 'fog' ? 14 : 23;
    // Always reveal enemy if raiding our own base!
    const myBase = map.bases[myTeam];
    if (Math.hypot(unit.x - myBase.x, unit.z - myBase.z) <= myBase.radius + 1.5) return true;
    for (const f of state.units) {
      if (f.team !== myTeam || f.down > 0) continue;
      if (Math.hypot(unit.x - f.x, unit.z - f.z) <= range) return true;
    }
    return false;
  }

  function render(state, dt) {
    if (needsResize) resize();
    if (!state) return;
    elapsed += dt;

    // Gentle river shimmer & flowing ripples
    const spanZ = map.radius * 2;
    for (const rp of waterRipples) {
      rp.position.z = -map.radius + ((rp.userData.offset + elapsed * 3.4) % spanZ);
    }
    waterMat.opacity = 0.84 + 0.07 * Math.sin(elapsed * 2.2);

    // Day/night atmosphere & weather
    const dp = state.dayProgress ?? 0;
    const isNight = Boolean(state.night);
    // Smooth daylight curve: rises 0..0.1, bright 0.1..0.55, sunset 0.55..0.68, night 0.68..1
    let daylight = 1;
    if (dp < 0.08) daylight = 0.35 + (dp / 0.08) * 0.65;
    else if (dp > 0.55 && dp < 0.70) daylight = 1 - ((dp - 0.55) / 0.15) * 0.85;
    else if (dp >= 0.70) daylight = 0.15;

    const ev = state.event?.type || null;
    const isStorm = ev === 'storm';
    const isFog = ev === 'fog';
    const isDrought = ev === 'drought';

    const sunAngle = dp * Math.PI * 2;
    sun.position.set(42 * Math.cos(sunAngle), 44 * Math.max(0.24, Math.sin(sunAngle)), 16);
    sun.intensity = (0.42 + 2.15 * daylight) * (isStorm ? 0.52 : isFog ? 0.72 : 1);
    sky.intensity = (0.36 + 0.68 * daylight) * (isStorm ? 0.65 : isFog ? 0.82 : 1);
    if (isStorm) sun.color.setRGB(0.78, 0.88, 1.0);
    else if (isDrought) sun.color.setRGB(1.0, 0.76, 0.42);
    else if (isNight) sun.color.setRGB(0.62, 0.74, 0.96);
    else if (dp > 0.52 && dp < 0.70) sun.color.setRGB(1.0, 0.68, 0.44); // Golden-peach sunset
    else if (dp < 0.1) sun.color.setRGB(1.0, 0.82, 0.62); // Warm dawn
    else sun.color.setRGB(1.0, 0.91, 0.76);

    // Night starfield, fireflies & glowing bridge lantern halos
    const nightVis = Math.max(0, Math.min(1, (0.55 - daylight) / 0.4));
    starMat.opacity = isStorm ? 0 : nightVis * 0.88;
    fireflyPoints.visible = !isStorm && nightVis > 0.15;
    if (fireflyPoints.visible) {
      ffMat.opacity = nightVis * (0.65 + 0.3 * Math.sin(elapsed * 3.5));
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const ix = i * 3;
        const sd = ffSeed[i];
        ffPos[ix] = ffBase[ix] + Math.sin(elapsed * 0.9 + sd) * 1.4;
        ffPos[ix + 1] = ffBase[ix + 1] + Math.sin(elapsed * 1.7 + sd * 1.3) * 0.45;
        ffPos[ix + 2] = ffBase[ix + 2] + Math.cos(elapsed * 0.8 + sd) * 1.4;
      }
      ffGeo.attributes.position.needsUpdate = true;
    }
    for (const bl of bridgeLanterns) {
      bl.halo.visible = nightVis > 0.1 || isStorm || isFog;
      if (bl.halo.visible) {
        bl.halo.material.opacity = (0.2 + 0.35 * nightVis) * (0.85 + 0.15 * Math.sin(elapsed * 6));
      }
    }

    // Fog color & distance
    scene.fog.near = isFog ? 12 : isStorm ? 22 : isNight ? 28 : 48;
    scene.fog.far = isFog ? 44 : isStorm ? 72 : isNight ? 92 : 142;
    let fr = 0.10 + 0.52 * daylight;
    let fg = 0.14 + 0.54 * daylight;
    let fb = 0.20 + 0.52 * daylight;
    if (isStorm) { fr = fr * 0.85 + 0.14; fg = fg * 0.9 + 0.16; fb = Math.min(1, fb * 1.1 + 0.22); }
    else if (isFog) { fr = fr * 0.85 + 0.18; fg = fg * 0.9 + 0.2; fb = fb * 0.92 + 0.2; }
    else if (isDrought) { fr = Math.min(1, fr * 1.18 + 0.08); fg *= 0.96; fb *= 0.72; }
    scene.fog.color.setRGB(fr, fg, fb);
    scene.background.copy(scene.fog.color);

    const flicker = 1 + 0.14 * Math.sin(elapsed * 10) + 0.08 * Math.sin(elapsed * 17);

    // Update bases (fire, smoke, 3-tier house, raid flash)
    const raidedTeam = [false, false];
    for (const u of state.units) {
      if (u.action === 'raid' && !u.down) raidedTeam[1 - u.team] = true;
    }
    baseVisuals.forEach((bv, idx) => {
      const team = state.teams[idx];
      const lit = Boolean(team?.fireLit);
      bv.flameOuter.visible = lit;
      bv.flameInner.visible = lit;
      bv.fireRing.visible = lit && (isNight || isStorm);
      if (lit) {
        bv.flameOuter.scale.set(1, 0.86 + 0.24 * Math.sin(elapsed * 11 + idx), 1);
        bv.flameInner.scale.set(1, 0.88 + 0.2 * Math.cos(elapsed * 15 + idx), 1);
      }
      for (const sm of bv.smokes) {
        sm.visible = lit;
        if (!lit) continue;
        const t = (elapsed * 0.24 + sm.userData.seed) % 1;
        sm.position.set(Math.sin(t * 5 + idx) * (0.4 + t * 1.1), 1.6 + t * 10.5, Math.cos(t * 4 + idx) * (0.4 + t * 0.8));
        sm.scale.setScalar(0.55 + t * 1.45);
      }
      for (const em of bv.embers) {
        em.visible = lit;
        if (!lit) continue;
        const t = (elapsed * 0.65 + em.userData.seed) % 1;
        const a = t * 6.5 + em.userData.seed * 12;
        em.position.set(Math.cos(a) * (0.25 + t * 0.65), 0.7 + t * 3.8, Math.sin(a) * (0.25 + t * 0.65));
        em.scale.setScalar(Math.max(0.2, 1.1 - t));
      }
      bv.flag.rotation.y = Math.sin(elapsed * 3.2 + idx) * 0.22;
      if (bv.winMat) bv.winMat.color.setHex(isNight || isStorm ? 0xffe488 : 0xdcb970);
      const lvl = Math.max(0, Math.min(3, team?.house || 0));
      bv.tiers.forEach((m, i) => { m.visible = i === lvl; });
      if (lvl === 3) bv.crown.rotation.y = elapsed * 1.4;
      if (raidedTeam[idx]) {
        bv.ringMat.color.setHex(0xff382b);
        bv.ringMat.opacity = 0.55 + 0.4 * Math.abs(Math.sin(elapsed * 9));
      } else {
        bv.ringMat.color.setHex(TEAM_HEX[idx]);
        bv.ringMat.opacity = 0.55;
      }
      const fireTag = lit ? '' : ' · ❄ Lửa tắt!';
      updateLabelSprite(bv.tag, `${team?.name || bv.b.name} · Nhà ${lvl}/3${fireTag}`, raidedTeam[idx] ? '#ff5544' : TEAM_CSS[idx]);
    });

    // Update Watchtowers
    towerVisuals.forEach((tv, idx) => {
      const tw = state.towers[idx];
      if (!tw) return;
      const owner = tw.owner;
      const col = owner === 0 ? TEAM_HEX[0] : owner === 1 ? TEAM_HEX[1] : NEUTRAL_HEX;
      tv.roofMat.color.setHex(col);
      tv.crystalMat.color.setHex(col);
      tv.crystal.rotation.y = elapsed * 1.8 + idx;
      tv.crystal.position.y = 7.75 + Math.sin(elapsed * 2.5 + idx) * 0.18;
      tv.beamMat.color.setHex(col);
      tv.beam.visible = owner !== null || Math.abs(tw.progress) > 5;
      tv.beamMat.opacity = owner !== null ? 0.16 + 0.05 * Math.sin(elapsed * 3) : 0.09;

      const prog = tw.progress || 0;
      const progCol = prog < 0 ? TEAM_HEX[0] : prog > 0 ? TEAM_HEX[1] : NEUTRAL_HEX;
      tv.zoneRingMat.color.setHex(progCol);
      tv.progDiscMat.color.setHex(progCol);
      tv.progDisc.scale.setScalar(Math.max(0.02, Math.abs(prog) / 100));
      const pct = Math.round(Math.abs(prog));
      const statusTxt = owner !== null
        ? `${tw.name} · ${state.teams[owner].name}`
        : pct > 0 ? `${tw.name} (${pct}%)` : tw.name;
      updateLabelSprite(tv.tag, statusTxt, owner !== null ? TEAM_CSS[owner] : '#e8dfc4');
    });

    // Update 13 Resource Nodes strictly by INDEX
    for (let i = 0; i < nodeVisuals.length; i++) {
      const nv = nodeVisuals[i];
      const stNode = state.nodes[i];
      if (!stNode) continue;
      if (nv.kind === 'relic') {
        const avail = Math.floor(stNode.amount);
        nv.crystals.forEach((cr, k) => {
          cr.visible = k < avail;
          if (cr.visible) {
            cr.rotation.y = elapsed * 2 + k;
            cr.position.y = 1.9 + 0.18 * Math.sin(elapsed * 3 + k * 1.5);
          }
        });
        nv.beam.visible = avail > 0;
        nv.beamMat.opacity = avail > 0 ? 0.13 + 0.05 * Math.sin(elapsed * 2.8) : 0;
        if (shrineVisual) shrineVisual.runeRing.rotation.z = elapsed * 0.5;
        updateLabelSprite(nv.tag, `✨ Đền Cổ (${avail}/${nv.def.maximum})`, avail > 0 ? '#ffd252' : '#9ca89e');
      } else if (nv.scalable) {
        const frac = Math.max(0, Math.min(1, stNode.amount / (nv.def.maximum || 1)));
        nv.scalable.visible = stNode.amount >= 1;
        if (nv.scalable.visible) {
          const sc = 0.45 + 0.55 * frac;
          nv.scalable.scale.set(sc, sc, sc);
        }
      }
    }

    // Update Treasure Chest Forecast Beacon (state.chestForecast = { x, z, in })
    const cf = state.chestForecast || null;
    chestForecastGroup.visible = Boolean(cf);
    if (cf) {
      chestForecastGroup.position.set(cf.x, 0, cf.z);
      const frac = Math.max(0.05, Math.min(1, 1 - (cf.in || 0) / 20));
      cfInner.scale.setScalar(frac);
      cfOuter.scale.setScalar(0.94 + 0.1 * Math.sin(elapsed * 7));
      cfBeamMat.opacity = 0.14 + 0.14 * Math.abs(Math.sin(elapsed * 5));
      updateLabelSprite(cfTag, `🎁 Rương sắp rơi (${Math.ceil(cf.in)}s)`, '#ffe066');
    }

    // Update Dropped Loot (regular piles vs dedicated 3D Treasure Chests)
    const lootList = state.loot || [];
    let regularIdx = 0;
    let chestIdx = 0;
    for (let i = 0; i < lootList.length; i++) {
      const p = lootList[i];
      if (p.kind === 'chest') {
        const cm = getChestMesh(chestIdx++);
        cm.g.visible = true;
        cm.g.position.set(p.x, 0, p.z);
        cm.prop.position.y = 0.25 + 0.1 * Math.sin(elapsed * 3.2 + p.id);
        cm.prop.rotation.y = elapsed * 0.85 + p.id;
        cm.ring.scale.setScalar(0.95 + 0.12 * Math.sin(elapsed * 5));
        cm.beamMat.opacity = 0.16 + 0.08 * Math.sin(elapsed * 3.5);
        const ttlTxt = p.ttl ? ` (${Math.ceil(p.ttl)}s)` : '';
        updateLabelSprite(cm.tag, `🎁 Rương báu${ttlTxt}`, '#ffe066');
      } else {
        const lm = getLootMesh(regularIdx++);
        lm.g.visible = true;
        lm.g.position.set(p.x, 0, p.z);
        lm.box.position.y = 0.34 + 0.08 * Math.sin(elapsed * 4 + p.id);
        lm.box.rotation.y = elapsed * 1.6 + p.id;
        lm.mat.color.setHex(RES_COLORS[p.kind] || 0xffd252);
      }
    }
    for (let i = regularIdx; i < lootPool.length; i++) lootPool[i].g.visible = false;
    for (let i = chestIdx; i < chestPool.length; i++) chestPool[i].g.visible = false;

    // Update Visible Traps (own team during live play; both teams when finished/spectator)
    const visibleTraps = isSpectator
      ? (state.traps || [])
      : (state.traps || []).filter(tr => tr.team === myTeam || state.finished);
    for (let i = 0; i < visibleTraps.length; i++) {
      const tr = visibleTraps[i];
      const tm = getTrapMesh(i);
      tm.g.visible = true;
      tm.g.position.set(tr.x, 0, tr.z);
      tm.ringMat.color.setHex(TEAM_HEX[tr.team] ?? 0xffd244);
      tm.ring.scale.setScalar(0.95 + 0.08 * Math.sin(elapsed * 4 + tr.id));
    }
    for (let i = visibleTraps.length; i < trapPool.length; i++) trapPool[i].g.visible = false;

    // Update Bridge Barricades
    const activeBars = new Map((state.barricades || []).map(b => [b.bridge, b]));
    for (const [bridgeId, bv] of barricadeVisuals) {
      const bar = activeBars.get(bridgeId);
      bv.group.visible = Boolean(bar);
      if (bar) {
        bv.bannerMat.color.setHex(TEAM_HEX[bar.team] ?? NEUTRAL_HEX);
        updateLabelSprite(bv.tag, `🚧 Rào cầu (${Math.ceil(bar.remaining)}s)`, TEAM_CSS[bar.team] || '#ffcf70');
      }
    }

    // Update Night Wolves
    const wolfList = state.wolves || [];
    for (let i = 0; i < wolfList.length; i++) {
      const wv = wolfList[i];
      const wm = getWolfMesh(i);
      wm.g.visible = true;
      if (!wm.init) { wm.x = wv.x; wm.z = wv.z; wm.heading = wv.heading || 0; wm.init = true; }
      else {
        wm.x = ease(wm.x, wv.x, 14, dt);
        wm.z = ease(wm.z, wv.z, 14, dt);
        wm.heading = easeAngle(wm.heading, wv.heading || 0, 12, dt);
      }
      wm.g.position.set(wm.x, 0, wm.z);
      wm.g.rotation.y = wm.heading;
      const run = Math.sin(elapsed * 14 + wv.id);
      wm.legs[0].rotation.x = run * 0.7;
      wm.legs[3].rotation.x = run * 0.7;
      wm.legs[1].rotation.x = -run * 0.7;
      wm.legs[2].rotation.x = -run * 0.7;
    }
    for (let i = wolfList.length; i < wolfPool.length; i++) {
      wolfPool[i].g.visible = false;
      wolfPool[i].init = false;
    }

    // Predict local Hero movement using shared moveUnit for butter-smooth FPV & overhead control
    const myHero = isSpectator ? null : state.units.find(u => u.team === myTeam && u.role === 'hero');
    if (myHero) {
      predHero.team = myHero.team;
      predHero.speedMult = myHero.speedMult || 1;
      predHero.snared = myHero.snared || 0;
      predHero.bitten = myHero.bitten || 0;
      if (!predHero.initialized || myHero.down > 0) {
        predHero.x = myHero.x;
        predHero.z = myHero.z;
        predHero.heading = myHero.heading;
        predHero.moving = false;
        predHero.initialized = true;
      } else {
        const spdMult = isStorm ? 0.85 : 1;
        const manualMoving = Math.hypot(moveInput.mx, moveInput.mz) > 0.05;
        if (manualMoving) {
          moveUnit(predHero, moveInput.mx, moveInput.mz, dt, spdMult, state);
        } else {
          predHero.moving = Boolean(myHero.aiAuto && myHero.moving);
          if (myHero.aiAuto && Number.isFinite(myHero.heading)) {
            predHero.heading = easeAngle(predHero.heading, myHero.heading, 10, dt);
          }
        }
        // Smooth server reconciliation (stronger pull if AI autopilot or drift > 1.5m)
        const err = Math.hypot(myHero.x - predHero.x, myHero.z - predHero.z);
        if (err > 6) {
          predHero.x = myHero.x;
          predHero.z = myHero.z;
        } else {
          const rate = myHero.aiAuto && !manualMoving ? 12 : err > 1.5 ? 10 : 3.5;
          predHero.x = ease(predHero.x, myHero.x, rate, dt);
          predHero.z = ease(predHero.z, myHero.z, rate, dt);
        }
      }
    }

    // Update 6 Units
    for (const u of state.units) {
      let v = unitVisuals.get(u.id);
      if (!v) { v = buildUnitVisual(u); unitVisuals.set(u.id, v); }
      const isMyHero = !isSpectator && u.team === myTeam && u.role === 'hero';
      const visibleByFog = isEnemyVisible(state, u);

      const targetX = isMyHero ? predHero.x : u.x;
      const targetZ = isMyHero ? predHero.z : u.z;
      if (isMyHero) {
        v.x = targetX;
        v.z = targetZ;
      } else {
        v.x = ease(v.x, targetX, 14, dt);
        v.z = ease(v.z, targetZ, 14, dt);
      }
      v.heading = easeAngle(v.heading, isMyHero && predHero.moving ? predHero.heading : u.heading, 12, dt);

      const hideSelfInFpv = isMyHero && firstPerson && !(u.down > 0);
      v.root.visible = visibleByFog && !hideSelfInFpv;
      v.root.position.set(v.x, 0, v.z);
      // In shared/duel.mjs: heading = atan2(dx, dz), so Three.js rotation.y = heading aligns +Z face to (sin(h), cos(h))!
      v.root.rotation.y = v.heading;

      if (u.down > 0) {
        v.bodyGroup.rotation.x = Math.PI / 2;
        v.bodyGroup.position.y = 0.25;
        v.carryMesh.visible = false;
        v.carryChest.visible = false;
        v.chestAuraBeam.visible = false;
        v.chestAuraRing.visible = false;
        v.workRing.visible = false;
        v.toolGroup.visible = false;
        v.raidRing.visible = false;
        updateUnitBadgeSprite(v.label, `☠ ${u.name} (${Math.ceil(u.down)}s)`, '#ff8070', 0);
        continue;
      }
      v.bodyGroup.rotation.x = 0;
      const walking = isMyHero ? (predHero.moving || u.moving) : u.moving;
      const gathering = u.action === 'gather';
      const opening = u.action === 'open';
      const raiding = u.action === 'raid';
      v.phase += dt * (walking ? 10 : gathering || opening || raiding ? 9 : 2.2);
      const sw = Math.sin(v.phase);

      v.bodyGroup.position.y = walking ? Math.abs(sw) * 0.1 : 0;
      v.legL.rotation.x = walking ? sw * 0.65 : 0;
      v.legR.rotation.x = walking ? -sw * 0.65 : 0;
      if (v.capePivot) {
        v.capePivot.rotation.x = walking ? 0.34 + Math.abs(sw) * 0.22 : 0.12 + Math.sin(elapsed * 2.5 + u.id) * 0.05;
      }
      v.toolGroup.visible = gathering;
      v.workRing.visible = gathering || opening || raiding;
      if (v.workRing.visible) {
        v.workRing.rotation.z = elapsed * (opening ? 7.5 : raiding ? 5.5 : 3.6);
        v.workRing.material.color.setHex(opening ? 0xffd84d : raiding ? 0xff5a42 : 0xffe478);
      }
      if (opening) {
        v.bodyGroup.rotation.x = 0.28;
        v.armLPivot.rotation.x = -1.0 + Math.sin(v.phase * 1.8) * 0.25;
        v.armRPivot.rotation.x = -1.0 - Math.sin(v.phase * 1.8) * 0.25;
        if (visibleByFog && elapsed - v.lastGatherBurstAt > 0.32) {
          v.lastGatherBurstAt = elapsed;
          spawnBurst(v.x, 1.0, v.z, 0xffd84d, 5, 3.0, 0.55);
        }
      } else if (gathering) {
        v.armLPivot.rotation.x = -0.75 + Math.sin(v.phase * 1.4) * 0.35;
        v.armRPivot.rotation.x = -1.05 - Math.sin(v.phase * 1.6) * 0.65;
        if (visibleByFog && elapsed - v.lastGatherBurstAt > 0.55) {
          v.lastGatherBurstAt = elapsed;
          spawnBurst(v.x, 0.9, v.z, 0xffe478, 3, 2.2, 0.42);
        }
      } else if (raiding) {
        v.bodyGroup.rotation.x = 0.22;
        v.armLPivot.rotation.x = -0.7;
        v.armRPivot.rotation.x = -0.7;
      } else {
        v.armLPivot.rotation.x = walking ? -sw * 0.55 : 0;
        v.armRPivot.rotation.x = walking ? sw * 0.55 : 0;
      }
      if (walking && visibleByFog && !hideSelfInFpv && elapsed - v.lastDustAt > 0.28) {
        v.lastDustAt = elapsed;
        spawnBurst(v.x, 0.14, v.z, 0xc4bca0, 2, 1.1, 0.32);
      }

      const alerted = raiding || u.snared > 0 || u.bitten > 0;
      v.raidRing.visible = alerted;
      if (alerted) {
        v.raidRing.material.color.setHex(u.snared > 0 ? 0xffd244 : 0xff4433);
        v.raidRing.scale.setScalar(1.0 + 0.25 * Math.sin(elapsed * 8));
      }

      const hasCargo = u.carry && u.carry.n > 0;
      const carryingChest = Boolean(hasCargo && u.carry.kind === 'chest');
      v.carryMesh.visible = Boolean(hasCargo && !carryingChest);
      v.carryChest.visible = carryingChest;
      v.chestAuraBeam.visible = carryingChest;
      v.chestAuraRing.visible = carryingChest;
      if (carryingChest) {
        v.chestAuraRing.scale.setScalar(1.0 + 0.14 * Math.sin(elapsed * 7));
        v.armLPivot.rotation.x = -0.85;
        v.armRPivot.rotation.x = -0.85;
      } else if (hasCargo) {
        v.carryMat.color.setHex(RES_COLORS[u.carry.kind] || 0xffd252);
      }

      let statusSuffix = '';
      if (opening) statusSuffix = ' · 🔓 Mở rương…';
      else if (carryingChest) statusSuffix = ' · 🎁 Vác Rương!';
      else if (u.snared > 0) statusSuffix = ' · ⛓ Bẫy';
      else if (u.bitten > 0) statusSuffix = ' · 🐺 Cắn';
      else if (u.warmth !== undefined && u.warmth < 25) statusSuffix = ' · ❄ Lạnh';
      else if (u.food !== undefined && u.food < 22) statusSuffix = ' · 🍖 Đói';
      else if (u.water !== undefined && u.water < 22) statusSuffix = ' · 💧 Khát';

      const hpFrac = (u.health ?? 100) / 100;
      const border = carryingChest || opening ? '#ffe066' : statusSuffix ? '#ff8b68' : TEAM_CSS[u.team];
      if (u.role === 'helper') {
        const ic = u.order === 'auto' && u.task && u.task !== 'auto'
          ? `🧠${ORDER_ICONS[u.task] || ''}`
          : (ORDER_ICONS[u.order] || '');
        updateUnitBadgeSprite(v.label, `${ic} ${u.name}${statusSuffix}`, border, hpFrac);
      } else {
        const aiTag = u.aiAuto ? '🤖 ' : '★ ';
        updateUnitBadgeSprite(v.label, `${aiTag}${u.name}${statusSuffix}`, border, hpFrac);
      }
    }

    // Update 3D VFX Particles, Shockwave Rings, Floating Popups & Objective Guide Arrow
    for (let i = fxParticles.length - 1; i >= 0; i--) {
      const p = fxParticles[i];
      p.age += dt;
      if (p.age >= p.life) {
        scene.remove(p.mesh);
        p.mesh.material.dispose();
        fxParticles.splice(i, 1);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 5;
      p.mesh.rotation.y += dt * 4;
      const k = 1 - p.age / p.life;
      p.mesh.scale.setScalar(0.35 + k * 0.85);
      p.mesh.material.opacity = k;
    }
    for (let i = fxWaves.length - 1; i >= 0; i--) {
      const w = fxWaves[i];
      w.age += dt;
      if (w.age >= w.life) {
        scene.remove(w.mesh);
        w.mesh.material.dispose();
        fxWaves.splice(i, 1);
        continue;
      }
      const t = w.age / w.life;
      w.mesh.scale.setScalar(0.5 + t * w.maxRadius);
      w.mesh.material.opacity = (1 - t) * 0.85;
    }
    for (let i = fxPopups.length - 1; i >= 0; i--) {
      const pop = fxPopups[i];
      pop.age += dt;
      if (pop.age >= pop.life) {
        scene.remove(pop.sprite);
        pop.sprite.material.map?.dispose();
        pop.sprite.material.dispose();
        fxPopups.splice(i, 1);
        continue;
      }
      const t = pop.age / pop.life;
      pop.sprite.position.y = pop.startY + t * 2.2;
      pop.sprite.material.opacity = t < 0.7 ? 1 : (1 - t) / 0.3;
    }

    if (objectiveTarget && myHero && !(myHero.down > 0) && !isSpectator && !firstPerson) {
      const dx = objectiveTarget.x - predHero.x;
      const dz = objectiveTarget.z - predHero.z;
      const d = Math.hypot(dx, dz);
      guideGroup.visible = d > 6.5;
      if (guideGroup.visible) {
        guideGroup.position.set(predHero.x, 0.15 + Math.sin(elapsed * 5) * 0.08, predHero.z);
        guideGroup.rotation.y = Math.atan2(dx, dz);
        guideMat.color.setHex(objectiveTarget.colorHex ?? 0xffde6a);
      }
    } else {
      guideGroup.visible = false;
    }

    // Fog-of-war vision ring around own hero during Fog event
    visionRing.visible = isFog && Boolean(myHero) && !(myHero.down > 0) && !firstPerson;
    if (visionRing.visible) visionRing.position.set(predHero.x, 0.08, predHero.z);

    // Storm snowfall wrapped around focus
    snowPoints.visible = isStorm || state.forecast?.type === 'storm';
    if (snowPoints.visible) {
      snowMat.opacity = isStorm ? 0.85 : 0.35;
      const half = SNOW_SPAN / 2;
      const fall = isStorm ? 6.2 : 3.0;
      for (let i = 0; i < SNOW_COUNT; i++) {
        const ix = i * 3;
        snowPos[ix] += Math.sin(elapsed * 1.2 + snowSeed[i]) * dt * (isStorm ? 2.5 : 1.0);
        snowPos[ix + 1] -= fall * dt;
        snowPos[ix + 2] += Math.cos(elapsed * 0.9 + snowSeed[i]) * dt * 1.3;
        if (snowPos[ix + 1] < 0) snowPos[ix + 1] += SNOW_TOP;
        const dx = snowPos[ix] - focus.x;
        const dz = snowPos[ix + 2] - focus.z;
        if (dx > half) snowPos[ix] -= SNOW_SPAN; else if (dx < -half) snowPos[ix] += SNOW_SPAN;
        if (dz > half) snowPos[ix + 2] -= SNOW_SPAN; else if (dz < -half) snowPos[ix + 2] += SNOW_SPAN;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }

    // Camera positioning (First-Person vs Overhead)
    const activeFpv = firstPerson && Boolean(myHero) && !(myHero.down > 0);
    const desiredFov = activeFpv ? 72 : 42;
    fpFov = ease(fpFov, desiredFov, 10, dt);
    if (Math.abs(camera.fov - fpFov) > 0.05) {
      camera.fov = Math.abs(fpFov - desiredFov) < 0.08 ? desiredFov : fpFov;
      camera.updateProjectionMatrix();
    }

    if (myHero) {
      focus.x = activeFpv ? predHero.x : ease(focus.x, predHero.x, 9, dt);
      focus.z = activeFpv ? predHero.z : ease(focus.z, predHero.z, 9, dt);
      focus.y = 1.1;
    } else if (isSpectator) {
      const followHero = followTeam !== null
        ? state.units.find(u => u.team === followTeam && u.role === 'hero')
        : null;
      const tx = followHero ? followHero.x : panTarget.x;
      const tz = followHero ? followHero.z : panTarget.z;
      focus.x = ease(focus.x, tx, 7, dt);
      focus.z = ease(focus.z, tz, 7, dt);
      focus.y = 1.1;
    }

    let fpTorchLightActive = false;
    if (activeFpv) {
      const heroVis = unitVisuals.get(myHero.id);
      const stepPhase = heroVis ? heroVis.phase : elapsed * 8;
      const walking = predHero.moving || myHero.moving;
      const bobY = reduceMotion ? 0 : (walking ? Math.abs(Math.sin(stepPhase)) * 0.068 : Math.sin(elapsed * 2) * 0.012);
      const bobSide = reduceMotion ? 0 : (walking ? Math.cos(stepPhase) * 0.028 : 0);
      const fx = Math.sin(fpYaw);
      const fz = Math.cos(fpYaw);
      const rx = -fz;
      const rz = fx;
      camera.position.set(predHero.x + rx * bobSide, 1.65 + bobY, predHero.z + rz * bobSide);
      const cosP = Math.cos(fpPitch);
      const sinP = Math.sin(fpPitch);
      fpLookTarget.set(
        camera.position.x + fx * cosP * 10,
        camera.position.y + sinP * 10,
        camera.position.z + fz * cosP * 10
      );
      camera.lookAt(fpLookTarget);

      // Held torch raises automatically at night or storm
      const wantTorch = isNight || isStorm || daylight < 0.52;
      fpTorchLift = ease(fpTorchLift, wantTorch ? 1 : 0, 7, dt);
      fpvTorch.visible = fpTorchLift > 0.02;
      if (fpvTorch.visible) {
        const swayX = reduceMotion ? 0 : (walking ? Math.cos(stepPhase) * 0.02 : Math.sin(elapsed * 1.7) * 0.004);
        const swayY = reduceMotion ? 0 : (walking ? Math.abs(Math.sin(stepPhase)) * 0.025 : Math.cos(elapsed * 2) * 0.005);
        const drop = (1 - fpTorchLift) * 0.42;
        fpvTorch.position.set(0.34 + swayX, -0.34 - drop + swayY, -0.56);
        fpvTorch.rotation.set(0.16 + drop * 0.8, 0.1, 0.18 + swayX * 1.4);
        const fl = reduceMotion ? 1 : (0.9 + 0.22 * Math.sin(elapsed * 14) + 0.1 * Math.cos(elapsed * 23));
        fpvFlameOuter.scale.set(0.95 + 0.08 * Math.sin(elapsed * 17), fl, 0.95 + 0.08 * Math.cos(elapsed * 15));
        fpvFlameInner.scale.set(1, 0.9 + 0.18 * Math.cos(elapsed * 19), 1);
        fpvHalo.scale.setScalar(0.92 + 0.14 * fl);
        camera.updateMatrixWorld(true);
        fpvFlameOuter.getWorldPosition(fpTorchWorld);
        fpTorchLightActive = fpTorchLift > 0.25;
      }

      // Held cargo bundle on left side in FPV (golden chest shimmer when carrying Treasure Chest)
      const carrying = Boolean(myHero.carry && myHero.carry.n > 0);
      fpvCargo.visible = carrying;
      if (carrying) {
        const isChest = myHero.carry.kind === 'chest';
        fpvCargoMat.color.setHex(isChest ? 0x8b4f20 : (RES_COLORS[myHero.carry.kind] || 0xffd252));
        fpvCargo.scale.setScalar(isChest ? 1.32 : 1.0);
        const cSwayY = reduceMotion ? 0 : (walking ? Math.abs(Math.sin(stepPhase + 0.7)) * 0.024 : Math.sin(elapsed * 2.1) * 0.005);
        fpvCargo.position.set(-0.34, -0.33 + cSwayY, -0.52);
      }
    } else {
      fpvTorch.visible = false;
      fpvCargo.visible = false;
      fpTorchLift = 0;
      camDist = ease(camDist, dist, 8, dt);
      const r = camDist * Math.max(1, 1.48 / camera.aspect);
      camera.position.set(
        focus.x + r * Math.cos(pitch) * Math.sin(yaw),
        focus.y + r * Math.sin(pitch),
        focus.z + r * Math.cos(pitch) * Math.cos(yaw)
      );
      camera.lookAt(focus);
    }

    // 2-slot dynamic PointLight pool: campfires (and held torch in FPV)
    const b0 = map.bases[0];
    const b1 = map.bases[1];
    const d0 = Math.hypot(b0.x - focus.x, b0.z - focus.z);
    const d1 = Math.hypot(b1.x - focus.x, b1.z - focus.z);
    const nearBase = d0 <= d1 ? 0 : 1;
    const farBase = 1 - nearBase;
    const baseIntensity = (0.55 + 1.15 * (1 - daylight)) * 22 * flicker;

    lightPool[0].position.set(map.bases[nearBase].x, 1.8, map.bases[nearBase].z);
    lightPool[0].intensity = state.teams[nearBase]?.fireLit ? baseIntensity : 0;
    lightPool[0].distance = 22;

    if (fpTorchLightActive) {
      lightPool[1].position.copy(fpTorchWorld);
      lightPool[1].intensity = 14 * fpTorchLift * flicker;
      lightPool[1].distance = 16;
    } else {
      lightPool[1].position.set(map.bases[farBase].x, 1.8, map.bases[farBase].z);
      lightPool[1].intensity = state.teams[farBase]?.fireLit ? baseIntensity : 0;
      lightPool[1].distance = 22;
    }

    if (camShake > 0.005) {
      camShake = Math.max(0, camShake - dt * 1.9);
      camera.position.x += (Math.random() - 0.5) * camShake * 0.7;
      camera.position.y += (Math.random() - 0.5) * camShake * 0.45;
    }

    renderer.render(scene, camera);
  }

  const ro = new ResizeObserver(() => { needsResize = true; resize(); });
  ro.observe(canvas);
  resize();

  return {
    render,
    setFirstPerson,
    isFirstPerson: () => firstPerson,
    setFollowTeam,
    panSpectator,
    turnCamera: (dir, dt) => {
      if (!dir || !dt) return;
      if (firstPerson) fpYaw -= dir * 2.1 * dt;
      else yaw -= dir * 1.9 * dt;
    },
    setMoveInput,
    controlsToWorldInput,
    isEnemyVisible,
    triggerEffect,
    setObjectiveGuide: target => { objectiveTarget = target || null; },
    getHeroView: () => ({
      x: predHero.x,
      z: predHero.z,
      firstPerson,
      // Unified map-angle heading where 0 = +X, PI/2 = +Z, -PI/2 = -Z (matches compass & minimap!)
      lookAngle: firstPerson
        ? Math.atan2(Math.cos(fpYaw), Math.sin(fpYaw))
        : Math.atan2(-Math.cos(yaw), -Math.sin(yaw)),
    }),
    dispose() {
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        canvas.removeEventListener(ev, onPointerEnd);
      }
      canvas.removeEventListener('wheel', onWheel);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      for (const p of fxParticles) { scene.remove(p.mesh); p.mesh.material.dispose(); }
      fxParticles.length = 0;
      for (const w of fxWaves) { scene.remove(w.mesh); w.mesh.material.dispose(); }
      fxWaves.length = 0;
      for (const pop of fxPopups) { scene.remove(pop.sprite); pop.sprite.material.map?.dispose(); pop.sprite.material.dispose(); }
      fxPopups.length = 0;
      renderer.dispose();
    },
  };
}
