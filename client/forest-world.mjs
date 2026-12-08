// Three.js render adapter for "Thung Lũng Rừng Ánh Sáng · Đa Vùng" (expanded 6-ecosystem forest hub).
// Pure view layer over `shared/forest-glade.mjs` state (`three-webgl-game` & `author-game-levels`).
import * as T from 'ben-three';
import {
  GAMEPLAY_PLANE_Y,
  PICKUPS,
  ENCOUNTERS,
  WORLD_LIGHTING,
  LIGHT_INVENTORY,
} from '../shared/forest-glade.mjs';

const LIGHT_POOL_SIZE = 4;

const RIG_JOINTS = new Set([
  'Chest', 'Head',
  'Arm Near', 'Arm Far', 'Elbow Near', 'Elbow Far',
  'Leg Near', 'Leg Far', 'Knee Near', 'Knee Far',
  'Letter pouch', 'Water bucket', 'Foraging basket',
]);

// Curated camera presets framing the reference angle + central village + all 6 surrounding ecosystems
export const CAMERA_PRESETS = {
  ref: { label: '📷 Góc mẫu', pos: [0.2, 2.35, 16.2], look: [0, 2.8, -26.0] },
  village: { label: '🏘 Làng Trung Tâm', pos: [0, 22, 54], look: [0, 1.5, 24] },
  winter: { label: '❄️ Đỉnh Tuyết (Bắc)', pos: [14, 18, -36], look: [-2, 1.5, -63] },
  maple: { label: '🍁 Rừng Phong (ĐB)', pos: [34, 18, -10], look: [56, 1.5, -34] },
  watermill: { label: '🎡 Cối Xay Nước (ĐN)', pos: [36, 16, 48], look: [62, 1.8, 30] },
  coast: { label: '🏖 Bến Biển (Nam)', pos: [-16, 16, 44], look: [2, 1.2, 68] },
  desert: { label: '🏜 Sa Mạc (TN)', pos: [-34, 18, 12], look: [-58, 1.5, 31] },
  ruins: { label: '🏛 Thánh Tích (TB)', pos: [-34, 18, -10], look: [-55, 1.5, -32] },
};

async function loadForestGlb() {
  if (typeof globalThis.__FOREST_GLB_B64__ === 'string') {
    const packed = Uint8Array.from(atob(globalThis.__FOREST_GLB_B64__), c => c.charCodeAt(0));
    return await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const res = await fetch('./model/rung-anh-sang.glb');
  if (!res.ok) throw new Error(`Không tải được rung-anh-sang.glb (${res.status})`);
  return await res.arrayBuffer();
}

function bakeActorRig(root, jointMat) {
  const tmpV = new T.Vector3(), tmpN = new T.Vector3(), tmpNM = new T.Matrix3();
  const invM = new T.Matrix4(), relM = new T.Matrix4();

  function collect(node, out) {
    for (const ch of node.children) {
      if (RIG_JOINTS.has(ch.name)) continue;
      if (ch.isMesh) out.push(ch);
      if (ch.children.length) collect(ch, out);
    }
  }

  root.updateMatrixWorld(true);
  const joints = [];
  root.traverse(n => { if (RIG_JOINTS.has(n.name)) joints.push(n); });
  for (const j of joints) {
    if (j.parent?.isMesh) {
      let a = j.parent.parent;
      while (a && !RIG_JOINTS.has(a.name)) a = a.parent;
      if (a) a.attach(j);
    }
  }
  root.updateMatrixWorld(true);

  for (const j of joints) {
    const meshes = [];
    collect(j, meshes);
    if (!meshes.length) continue;
    invM.copy(j.matrixWorld).invert();
    let total = 0;
    for (const m of meshes) total += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
    const pos = new Float32Array(total * 3);
    const norm = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    let off = 0;
    for (const m of meshes) {
      const g = m.geometry;
      relM.multiplyMatrices(invM, m.matrixWorld);
      tmpNM.getNormalMatrix(relM);
      const pa = g.attributes.position, na = g.attributes.normal, ia = g.index;
      const cnt = ia ? ia.count : pa.count;
      const mc = m.material?.color;
      const cr = mc ? mc.r : 1, cg = mc ? mc.g : 1, cb = mc ? mc.b : 1;
      for (let k = 0; k < cnt; k++) {
        const vi = ia ? ia.getX(k) : k;
        tmpV.fromBufferAttribute(pa, vi).applyMatrix4(relM);
        const pOff = (off + k) * 3;
        pos[pOff] = tmpV.x; pos[pOff + 1] = tmpV.y; pos[pOff + 2] = tmpV.z;
        if (na) {
          tmpN.fromBufferAttribute(na, vi).applyMatrix3(tmpNM).normalize();
          norm[pOff] = tmpN.x; norm[pOff + 1] = tmpN.y; norm[pOff + 2] = tmpN.z;
        } else {
          norm[pOff + 1] = 1;
        }
        col[pOff] = cr; col[pOff + 1] = cg; col[pOff + 2] = cb;
      }
      off += cnt;
    }
    const bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.BufferAttribute(pos, 3));
    bg.setAttribute('normal', new T.BufferAttribute(norm, 3));
    bg.setAttribute('color', new T.BufferAttribute(col, 3));
    bg.computeBoundingSphere();
    const bm = new T.Mesh(bg, jointMat);
    bm.castShadow = true;
    j.add(bm);
    for (const m of meshes) m.removeFromParent();
  }
}

function buildLowPolyWolf() {
  const grp = new T.Group();
  grp.name = 'MistGuardianWolf';
  const fur = new T.MeshStandardMaterial({ color: 0x5c6d78, roughness: 0.9, flatShading: true });
  const dark = new T.MeshStandardMaterial({ color: 0x36424a, roughness: 0.9, flatShading: true });
  const eye = new T.MeshBasicMaterial({ color: 0xffd166 });
  const box = (mat, x, y, z, w, h, d) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    grp.add(m);
    return m;
  };
  box(fur, 0, 0.52, 0, 0.46, 0.42, 1.08);
  box(dark, 0, 0.58, 0.28, 0.52, 0.46, 0.46);
  box(fur, 0, 0.72, 0.68, 0.38, 0.36, 0.42);
  box(dark, 0, 0.66, 0.95, 0.22, 0.18, 0.26);
  for (const s of [-1, 1]) {
    box(dark, s * 0.13, 0.95, 0.62, 0.1, 0.18, 0.1);
    box(eye, s * 0.14, 0.76, 0.88, 0.06, 0.05, 0.05);
    box(dark, s * 0.15, 0.22, 0.38, 0.13, 0.44, 0.14);
    box(dark, s * 0.15, 0.22, -0.38, 0.13, 0.44, 0.14);
  }
  const tail = box(dark, 0, 0.54, -0.68, 0.14, 0.14, 0.48);
  tail.rotation.x = -0.35;
  return grp;
}

export async function createForestWorld(canvas) {
  const bin = await loadForestGlb();
  const head = new DataView(bin);
  const jsonLen = head.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 20, jsonLen)));
  const base = 28 + jsonLen;

  const scene = new T.Scene();
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  let contextLost = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); contextLost = true; });
  canvas.addEventListener('webglcontextrestored', () => { contextLost = false; });

  const camera = new T.PerspectiveCamera(44, 1, 0.2, 420);

  // Global world lighting (documented separately from local motivated emitters)
  const sky = new T.HemisphereLight(0xfff9e6, 0x4d8a4b, 1.18);
  const sun = new T.DirectionalLight(0xfff0c2, 2.75);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 160 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.04;
  sun.shadow.bias = -0.0004;
  scene.add(sky, sun, sun.target);

  // Unpack GLB textures, materials, geometries & hierarchy
  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const textures = await Promise.all(
    (doc.images || []).map(async im => {
      const v = doc.bufferViews[im.bufferView];
      const bmp = await createImageBitmap(new Blob([new Uint8Array(bin, base + v.byteOffset, v.byteLength)], { type: im.mimeType }));
      const tex = new T.Texture(bmp);
      tex.flipY = false;
      tex.colorSpace = T.SRGBColorSpace;
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
      return tex;
    })
  );

  let windowGlowMat = null;
  const materials = doc.materials.map(m => {
    const p = m.pbrMetallicRoughness;
    const side = m.doubleSided ? T.DoubleSide : T.FrontSide;
    const map = p.baseColorTexture ? textures[doc.textures[p.baseColorTexture.index].source] : null;
    if (m.extensions?.KHR_materials_unlit) {
      return new T.MeshBasicMaterial({
        name: m.name,
        color: new T.Color().fromArray(p.baseColorFactor),
        side,
        map,
      });
    }
    const isVertexFlat = m.name === 'ForestVertexFlat' || m.name === 'HouseGlowWindows';
    const mat = new T.MeshStandardMaterial({
      name: m.name,
      color: new T.Color().fromArray(p.baseColorFactor),
      roughness: p.roughnessFactor ?? 0.91,
      metalness: 0,
      side,
      map,
      vertexColors: isVertexFlat,
      flatShading: isVertexFlat || !map,
      emissive: new T.Color().fromArray(m.emissiveFactor || [0, 0, 0]),
    });
    if (m.name === 'HouseGlowWindows') windowGlowMat = mat;
    return mat;
  });

  const attrs = doc.accessors.map(a => {
    const v = doc.bufferViews[a.bufferView];
    const Arr = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    const itemSize = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    return new T.BufferAttribute(new Arr(bin, base + v.byteOffset, a.count * itemSize), itemSize);
  });

  const builtMeshes = doc.meshes.map(m => {
    const prim = m.primitives[0];
    const g = new T.BufferGeometry();
    g.setAttribute('position', attrs[prim.attributes.POSITION]);
    if (prim.attributes.NORMAL !== undefined) g.setAttribute('normal', attrs[prim.attributes.NORMAL]);
    if (prim.attributes.COLOR_0 !== undefined) g.setAttribute('color', attrs[prim.attributes.COLOR_0]);
    if (prim.attributes.TEXCOORD_0 !== undefined) g.setAttribute('uv', attrs[prim.attributes.TEXCOORD_0]);
    if (prim.indices !== undefined) g.setIndex(attrs[prim.indices]);
    g.computeBoundingSphere();
    return { geo: g, mat: materials[prim.material] };
  });

  function buildNode(idx) {
    const n = doc.nodes[idx];
    let obj;
    if (n.mesh !== undefined) {
      const { geo, mat } = builtMeshes[n.mesh];
      obj = new T.Mesh(geo, mat);
      const nm = n.name || '';
      obj.receiveShadow = nm.includes('Ground') || nm.includes('trail_') || nm.includes('Patch') || nm.includes('Batch') || nm.includes('Biome_Ground');
      obj.castShadow = nm.includes('Trees_Batch') || nm.includes('Buildings_Batch') || nm.includes('Arch_Rocks');
    } else {
      obj = new T.Group();
    }
    obj.name = n.name || '';
    if (n.translation) obj.position.fromArray(n.translation);
    if (n.rotation) obj.quaternion.fromArray(n.rotation);
    if (n.scale) obj.scale.fromArray(n.scale);
    for (const c of n.children || []) obj.add(buildNode(c));
    return obj;
  }

  const glbRoot = new T.Group();
  for (const rootIdx of doc.scenes[0].nodes) glbRoot.add(buildNode(rootIdx));
  scene.add(glbRoot);

  // Bake rigged actors
  const jointMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.91, flatShading: true });
  const actors = new Map();
  const actorsRoot = glbRoot.getObjectByName('Rigged_Actors');
  if (actorsRoot) {
    for (const ch of [...actorsRoot.children]) {
      bakeActorRig(ch, jointMat);
      const joints = {
        chest: ch.getObjectByName('Chest'),
        head: ch.getObjectByName('Head'),
        armNear: ch.getObjectByName('Arm Near'),
        armFar: ch.getObjectByName('Arm Far'),
        legNear: ch.getObjectByName('Leg Near'),
        legFar: ch.getObjectByName('Leg Far'),
      };
      actors.set(ch.name, { root: ch, joints, prevX: ch.position.x, prevZ: ch.position.z, walkPhase: 0 });
    }
  }

  // Dynamic handheld torch emitter (`emitter_player_torch`)
  const playerTorchGroup = new T.Group();
  playerTorchGroup.name = 'emitter_player_torch';
  const stick = new T.Mesh(
    new T.CylinderGeometry(0.035, 0.045, 0.52, 6),
    new T.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92, flatShading: true })
  );
  const torchFlame = new T.Mesh(new T.ConeGeometry(0.11, 0.32, 6), new T.MeshBasicMaterial({ color: 0xffb338 }));
  torchFlame.name = 'emitter_player_torch_flame';
  torchFlame.position.y = 0.34;
  playerTorchGroup.add(stick, torchFlame);
  playerTorchGroup.visible = false;
  scene.add(playerTorchGroup);

  // Fixed 4-light PointLight pool (`LIGHT_POOL_SIZE`) keeping WebGL shader compilation fast across 11 emitters
  const lightPool = Array.from({ length: LIGHT_POOL_SIZE }, () => {
    const pl = new T.PointLight(0xff993d, 0, 15, 1.7);
    pl.visible = false;
    scene.add(pl);
    return pl;
  });

  const emitterBindings = new Map();
  for (const spec of LIGHT_INVENTORY) {
    const emitterObj = spec.emitterId === 'emitter_player_torch'
      ? playerTorchGroup
      : glbRoot.getObjectByName(spec.emitterId);
    const flameObj = glbRoot.getObjectByName(`${spec.emitterId}_flame`) || (spec.emitterId === 'emitter_player_torch' ? torchFlame : null);
    emitterBindings.set(spec.lightId, { spec, emitterObj, flameObj, pooled: false });
  }

  const watermillWheel = glbRoot.getObjectByName('watermill_wheel');
  const sealMesh = glbRoot.getObjectByName('gate_stone_arch_seal');

  // Collectible Pickups on y = 0
  const pickupMeshes = new Map();
  const pickupColors = {
    pickup_maple_amber: 0xf59e0b,
    pickup_sun_cactus: 0xf43f5e,
    pickup_river_pearl: 0x2dd4bf,
    pickup_sea_shell: 0x38bdf8,
    pickup_moon_fern: 0xa855f7,
    pickup_frost_crystal: 0xbae6fd,
  };
  for (const pk of PICKUPS) {
    const g = new T.Group();
    g.position.set(pk.x, GAMEPLAY_PLANE_Y, pk.z);
    const col = pickupColors[pk.id] || 0x5ce1e6;
    const gem = new T.Mesh(
      new T.OctahedronGeometry(0.45, 0),
      new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.35, flatShading: true })
    );
    gem.position.y = 0.8;
    const ring = new T.Mesh(
      new T.RingGeometry(0.62, 0.82, 24),
      new T.MeshBasicMaterial({ color: col, side: T.DoubleSide, transparent: true, opacity: 0.78 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(gem, ring);
    scene.add(g);
    pickupMeshes.set(pk.id, { group: g, gem });
  }

  // Ancient Ruins encounter arena telegraph ring + Wolf mesh
  const enc = ENCOUNTERS[0];
  const arenaRing = new T.Mesh(
    new T.RingGeometry(enc.telegraphRadius - 0.18, enc.telegraphRadius, 48),
    new T.MeshBasicMaterial({ color: 0x7dd3fc, side: T.DoubleSide, transparent: true, opacity: 0.48 })
  );
  arenaRing.rotation.x = -Math.PI / 2;
  arenaRing.position.set(enc.x, 0.038, enc.z);
  scene.add(arenaRing);

  const wolfMesh = buildLowPolyWolf();
  scene.add(wolfMesh);

  const moveRing = new T.Mesh(
    new T.RingGeometry(0.32, 0.48, 20),
    new T.MeshBasicMaterial({ color: 0xfef08a, side: T.DoubleSide })
  );
  moveRing.rotation.x = -Math.PI / 2;
  moveRing.position.y = 0.045;
  moveRing.visible = false;
  scene.add(moveRing);

  let cameraMode = 'ref'; // 'ref' | 'follow' | 'village' | 'winter' | 'maple' | 'watermill' | 'coast' | 'desert' | 'ruins'
  let orbitYaw = 0;
  let orbitPitch = 0.56;
  let orbitDist = 24;
  let currentMood = '';
  const focusPos = new T.Vector3(0, 0, 0);

  function applyWorldMood(moodKey) {
    if (currentMood === moodKey) return;
    currentMood = moodKey;
    const m = WORLD_LIGHTING[moodKey] || WORLD_LIGHTING.day;
    scene.background = new T.Color(m.background);
    scene.fog = new T.Fog(m.fogColor, m.fogNear, m.fogFar);
    sky.color.setHex(m.hemiSky);
    sky.groundColor.setHex(m.hemiGround);
    sky.intensity = m.hemiIntensity;
    sun.color.setHex(m.sunColor);
    sun.intensity = m.sunIntensity;
    if (windowGlowMat) {
      windowGlowMat.emissive.setHex(0xffc966);
      windowGlowMat.emissiveIntensity = m.windowEmissive;
    }
  }
  applyWorldMood('day');

  function poseActor(actor, x, z, facing, dt, time) {
    if (!actor) return;
    const moved = Math.hypot(x - actor.prevX, z - actor.prevZ);
    actor.prevX = x; actor.prevZ = z;
    actor.root.position.set(x, 0.04, z);
    actor.root.rotation.y = facing - Math.PI / 2;
    const walking = moved > 0.002;
    actor.walkPhase += walking ? dt * 9.5 : dt * 2.0;
    const s = Math.sin(actor.walkPhase);
    const { chest, armNear, armFar, legNear, legFar } = actor.joints;
    if (chest) chest.position.y = walking ? Math.abs(s) * 0.65 : Math.sin(time * 2) * 0.18;
    if (armNear) armNear.rotation.z = walking ? -0.45 * s : 0.04;
    if (armFar) armFar.rotation.z = walking ? 0.45 * s : -0.04;
    if (legNear) legNear.rotation.z = walking ? 0.52 * s : -0.03;
    if (legFar) legFar.rotation.z = walking ? -0.52 * s : 0.03;
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  resize();

  const raycaster = new T.Raycaster();
  const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), -GAMEPLAY_PLANE_Y);
  const hitVec = new T.Vector3();

  function pickGround(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new T.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.ray.intersectPlane(groundPlane, hitVec)) {
      return { x: hitVec.x, y: GAMEPLAY_PLANE_Y, z: hitVec.z };
    }
    return null;
  }

  function render(state, dt) {
    if (contextLost) return;
    applyWorldMood(state.mood);

    // Animate watermill wheel continuously
    if (watermillWheel) watermillWheel.rotation.x += dt * 1.15;

    // Sync actors
    poseActor(actors.get('An Kha'), state.player.x, state.player.z, state.player.facing, dt, state.time);
    for (const comp of state.companions) poseActor(actors.get(comp.name), comp.x, comp.z, comp.facing, dt, state.time);

    // Sync pickups
    for (const pk of PICKUPS) {
      const entry = pickupMeshes.get(pk.id);
      if (!entry) continue;
      const taken = Boolean(state.collected[pk.id]);
      entry.group.visible = !taken;
      if (!taken) {
        entry.gem.rotation.y = state.time * 1.8;
        entry.gem.position.y = 0.8 + Math.sin(state.time * 2.6 + pk.x) * 0.14;
      }
    }

    if (sealMesh) sealMesh.visible = !state.gatesOpen.gate_stone_arch;

    wolfMesh.position.set(state.wolf.x, GAMEPLAY_PLANE_Y, state.wolf.z);
    wolfMesh.rotation.y = state.wolf.facing;

    if (state.player.target) {
      moveRing.visible = true;
      moveRing.position.set(state.player.target.x, 0.045, state.player.target.z);
    } else {
      moveRing.visible = false;
    }

    // Camera framing & focus target
    const preset = CAMERA_PRESETS[cameraMode];
    if (preset) {
      camera.position.set(...preset.pos);
      camera.lookAt(...preset.look);
      focusPos.set(preset.look[0], 0, preset.look[2]);
    } else {
      const px = state.player.x, pz = state.player.z;
      const horiz = Math.cos(orbitPitch) * orbitDist;
      camera.position.set(
        px + Math.sin(orbitYaw) * horiz,
        Math.sin(orbitPitch) * orbitDist,
        pz + Math.cos(orbitYaw) * horiz
      );
      camera.lookAt(px, 1.2, pz);
      focusPos.set(px, 0, pz);
    }

    // Keep shadow frustum centered near the active camera focus across the 192m world
    const m = WORLD_LIGHTING[state.mood] || WORLD_LIGHTING.day;
    sun.position.set(focusPos.x + m.sunOffset[0], m.sunOffset[1], focusPos.z + m.sunOffset[2]);
    sun.target.position.copy(focusPos);
    sun.target.updateMatrixWorld();

    // Update visible emitter flames & assign the 4-light PointLight pool dynamically
    const activeCandidates = [];
    for (const [lightId, bind] of emitterBindings) {
      bind.pooled = false;
      const st = state.lights[lightId];
      const on = Boolean(st?.enabled);
      if (bind.spec.movable && bind.emitterObj && st) {
        bind.emitterObj.visible = on;
        bind.emitterObj.position.set(st.x, st.y - 0.25, st.z);
      }
      if (bind.flameObj) {
        bind.flameObj.visible = on;
        if (on && st) {
          const flicker = 1 + 0.14 * Math.sin(state.time * 11 + st.x * 3);
          bind.flameObj.scale.y = (bind.spec.movable ? 0.32 : 0.78) * flicker;
        }
      }
      if (on && st) {
        const dist = Math.hypot(st.x - focusPos.x, st.z - focusPos.z);
        activeCandidates.push({
          lightId,
          bind,
          st,
          priority: bind.spec.movable ? -1000 : dist, // always prioritize player's active handheld torch
        });
      }
    }

    activeCandidates.sort((a, b) => a.priority - b.priority);
    const moodBoost = state.mood === 'night' ? 1.55 : state.mood === 'dusk' ? 1.25 : 1.0;
    for (let i = 0; i < LIGHT_POOL_SIZE; i++) {
      const pl = lightPool[i];
      const cand = activeCandidates[i];
      if (!cand) {
        pl.visible = false;
        pl.intensity = 0;
        continue;
      }
      cand.bind.pooled = true;
      pl.visible = true;
      pl.color.setHex(cand.bind.spec.color);
      pl.distance = cand.bind.spec.range;
      pl.position.set(cand.st.x, cand.st.y, cand.st.z);
      pl.intensity = cand.bind.spec.intensity * moodBoost * (0.94 + 0.08 * Math.sin(state.time * 9 + cand.st.z));
    }

    renderer.render(scene, camera);
  }

  return {
    render,
    resize,
    pickGround,
    getCameraMode: () => cameraMode,
    setCameraMode(mode) { cameraMode = mode in CAMERA_PRESETS ? mode : 'follow'; },
    orbit(dYaw, dPitch) {
      cameraMode = 'follow';
      orbitYaw -= dYaw;
      orbitPitch = Math.max(0.24, Math.min(1.28, orbitPitch + dPitch));
    },
    zoom(delta) {
      cameraMode = 'follow';
      orbitDist = Math.max(9, Math.min(58, orbitDist + delta));
    },
    getRenderStats: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      poolActive: lightPool.filter(l => l.visible && l.intensity > 0).length,
      lightBindings: [...emitterBindings.entries()].map(([id, b]) => ({
        lightId: id,
        emitterId: b.spec.emitterId,
        active: Boolean(b.flameObj?.visible),
        pooled: b.pooled,
      })),
    }),
  };
}
