import * as T from 'ben-three';
import {
  BIOMES, VALLEY_BIOMES, NODES, VALLEY_NODES, centerFireAt, OUTPOST_FIRES, VALLEY_CAMP_FIRE, VALLEY_HAMLET_FIRES, VALLEY_MINES, valleyGround, DAY_SECONDS, daylightAt, hazardsAt, ROCKSLIDE_BLOCK, hazardRadius, rockslideSite,
  FORECAST_LEAD, forecastIn, WOLF_DENS, LOOK_COUNT, FIRST_PLAYER_NPC_ID, isDisasterActive, WILDFIRE_ZONES,
} from '../shared/sim.mjs';
import { ease, easeAngle, cameraYawForHeading } from './motion.mjs';
import { createHomesteads } from './homesteads.mjs';

const LIGHT_POOL_SIZE = 2;
const RIG_JOINTS = new Set([
  'Chest',
  'Head',
  'Arm Near',
  'Arm Far',
  'Elbow Near',
  'Elbow Far',
  'Leg Near',
  'Leg Far',
  'Knee Near',
  'Knee Far',
  'Letter pouch',
  'Water bucket',
]);

async function loadGlbBuffer(valley = false) {
  const packedModel = valley ? globalThis.__VALLEY_GLB_B64__ : globalThis.__LAKE_GLB_B64__;
  if (typeof packedModel === 'string') {
    const packed = Uint8Array.from(atob(packedModel), c => c.charCodeAt(0));
    return await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const res = await fetch(valley?'./model/thung-lung-mindstead.glb':'./model/bo-ho-trang-suong.glb');
  if (!res.ok) throw new Error(`Không tải được mô hình 3D (${res.status})`);
  return await res.arrayBuffer();
}

async function addValley(scene){
  const data=await loadGlbBuffer(true);
  const jsonLength=new DataView(data).getUint32(12,true);
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,jsonLength)));
  function readAttribute(id){
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
    const type={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    const dimensions={SCALAR:1,VEC3:3,VEC4:4}[a.type];
    return new T.BufferAttribute(new type(data,28+jsonLength+v.byteOffset,a.count*dimensions),dimensions,a.normalized===true);
  }
  const materials=doc.materials.map(mat=>new T.MeshStandardMaterial({
    vertexColors:true,
    roughness:mat.pbrMetallicRoughness.roughnessFactor,
    emissive:mat.emissiveFactor?new T.Color().fromArray(mat.emissiveFactor):0,
    side:mat.doubleSided?T.DoubleSide:T.FrontSide,
    transparent:mat.alphaMode==='BLEND',
    depthWrite:mat.alphaMode!=='BLEND',
    flatShading:mat.alphaMode!=='BLEND',
  }));
  const shapes=doc.meshes.map(mesh=>mesh.primitives.map(primitive=>{
    const geo=new T.BufferGeometry();
    for(const [semantic,name] of [['POSITION','position'],['NORMAL','normal'],['COLOR_0','color']]){
      geo.setAttribute(name,readAttribute(primitive.attributes[semantic]));
    }
    geo.setIndex(readAttribute(primitive.indices));
    return [geo,materials[primitive.material]];
  }));
  const v=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),matrix=new T.Matrix4();
  function readNode(index){
    const n=doc.nodes[index];
    const group=new T.Group();
    group.name=n.name;
    if(n.translation)group.position.fromArray(n.translation);
    if(n.rotation)group.quaternion.fromArray(n.rotation);
    if(n.scale)group.scale.fromArray(n.scale);
    if(n.mesh!==undefined)for(const [geometry,material] of shapes[n.mesh]){
      const mesh=new T.Mesh(geometry,material);
      mesh.castShadow=!material.transparent;
      mesh.receiveShadow=true;
      if(material.transparent)mesh.renderOrder=3;
      group.add(mesh);
    }
    if(n.extras?.treeInstancing){
      const batches=new Map();
      for(const childId of n.children){
        const child=doc.nodes[childId];
        if(child.translation && VALLEY_HAMLET_FIRES.some(f => Math.hypot(child.translation[0] - f.x, child.translation[2] - f.z) < 3.6)) continue;
        if(!batches.has(child.mesh))batches.set(child.mesh,[]);
        batches.get(child.mesh).push(child);
      }
      for(const [mesh,children] of batches)for(const [geometry,material] of shapes[mesh]){
        const batch=new T.InstancedMesh(geometry,material,children.length);
        children.forEach((entry,i)=>{
          v.fromArray(entry.translation);q.fromArray(entry.rotation);s.fromArray(entry.scale);
          batch.setMatrixAt(i,matrix.compose(v,q,s));
        });
        batch.castShadow=batch.receiveShadow=true;
        group.add(batch);
      }
    }else for(const child of n.children??[]){
      if(!doc.nodes[child].extras?.previewOnly) group.add(readNode(child));
    }
    return group;
  }
  const map=readNode(doc.scenes[doc.scene].nodes[0]);
  scene.add(map);

}

function bakeActorRig(root, jointMat) {
  const _tmpV = new T.Vector3();
  const _tmpN = new T.Vector3();
  const _tmpNM = new T.Matrix3();
  const _invM = new T.Matrix4();
  const _relM = new T.Matrix4();

  function collect(node, out) {
    for (const ch of node.children) {
      if (RIG_JOINTS.has(ch.name)) continue;
      if (ch.isMesh) out.push(ch);
      if (ch.children.length) collect(ch, out);
    }
  }

  root.updateMatrixWorld(true);
  const joints = [];
  root.traverse(n => {
    if (RIG_JOINTS.has(n.name)) joints.push(n);
  });
  for (const j of joints) {
    if (j.parent && j.parent.isMesh) {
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
    _invM.copy(j.matrixWorld).invert();
    let total = 0;
    for (const m of meshes) total += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
    const pos = new Float32Array(total * 3);
    const norm = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    let off = 0;
    for (const m of meshes) {
      const g = m.geometry;
      _relM.multiplyMatrices(_invM, m.matrixWorld);
      _tmpNM.getNormalMatrix(_relM);
      const pa = g.attributes.position;
      const na = g.attributes.normal;
      const ia = g.index;
      const cnt = ia ? ia.count : pa.count;
      const mc = m.material?.color;
      const cr = mc ? mc.r : 1;
      const cg = mc ? mc.g : 1;
      const cb = mc ? mc.b : 1;
      for (let k = 0; k < cnt; k++) {
        const vi = ia ? ia.getX(k) : k;
        _tmpV.fromBufferAttribute(pa, vi).applyMatrix4(_relM);
        const pOff = (off + k) * 3;
        pos[pOff] = _tmpV.x;
        pos[pOff + 1] = _tmpV.y;
        pos[pOff + 2] = _tmpV.z;
        if (na) {
          _tmpN.fromBufferAttribute(na, vi).applyMatrix3(_tmpNM).normalize();
          norm[pOff] = _tmpN.x;
          norm[pOff + 1] = _tmpN.y;
          norm[pOff + 2] = _tmpN.z;
        } else {
          norm[pOff + 1] = 1;
        }
        col[pOff] = cr;
        col[pOff + 1] = cg;
        col[pOff + 2] = cb;
      }
      off += cnt;
    }
    const bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.BufferAttribute(pos, 3));
    bg.setAttribute('normal', new T.BufferAttribute(norm, 3));
    bg.setAttribute('color', new T.BufferAttribute(col, 3));
    bg.computeBoundingBox();
    bg.computeBoundingSphere();
    const bm = new T.Mesh(bg, jointMat);
    bm.castShadow = true;
    j.add(bm);
    for (const m of meshes) m.removeFromParent();
  }
}

export const LIGHT_INVENTORY = [];

export async function createWorld(canvas, options = {}) {
  const bin = await loadGlbBuffer();
  const head = new DataView(bin);
  const jsonLen = head.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 20, jsonLen)));
  const base = 28 + jsonLen;

  const scene = new T.Scene();
  const valley = options.mapId==="valley";
  const floor = valley ? valleyGround : ()=>0;
  if(valley) await addValley(scene);
  scene.background = new T.Color(0xc3c2cf);
  scene.fog = new T.Fog(0xd0cdcb, 95, 245);

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let currentDpr = Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(currentDpr);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const camera = new T.PerspectiveCamera(38, 1, 0.2, 420);
  scene.add(camera);

  // ---- First-person held torch (attached to camera, rises at dusk/night or when character carries a torch) ----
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
  const fpvEmberGeo = new T.OctahedronGeometry(0.0085, 0);
  const fpvEmberMat = new T.MeshBasicMaterial({ color: 0xffcf64, fog: false });
  const fpvEmbers = Array.from({ length: 3 }, (_, i) => {
    const e = new T.Mesh(fpvEmberGeo, fpvEmberMat);
    e.userData.seed = i * 2.1;
    fpvTorch.add(e);
    return e;
  });
  fpvTorch.add(fpvHandle, fpvCollar, fpvHead, fpvFlameOuter, fpvFlameInner, fpvHalo);
  fpvTorch.position.set(0.32, -0.34, -0.56);
  fpvTorch.rotation.set(0.16, 0.1, 0.18);
  fpvTorch.visible = false;
  camera.add(fpvTorch);

  const sky = new T.HemisphereLight(0xfaf2e4, 0x5c6e58, 0.95);
  const sun = new T.DirectionalLight(0xffe5ba, 2.65);
  sun.position.set(27, 42, 13);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 120 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.04;
  sun.shadow.bias = -0.0004;
  scene.add(sky, sun, sun.target);

  // Fixed 2-light PointLight pool (every biome has <=2 local lights; avoids 6-light shader loops & recompiles)
  const lightPool = Array.from({ length: LIGHT_POOL_SIZE }, () => {
    const l = new T.PointLight(0xff993d, 0, 15, 1.8);
    scene.add(l);
    return l;
  });

  LIGHT_INVENTORY.length = 0;
  function addLocalLight(id, emitterId, x, y, z, color, baseIntensity, range, extra = null) {
    LIGHT_INVENTORY.push({
      id,
      emitterId,
      type: 'PointLight',
      x,
      y,
      z,
      color,
      baseIntensity,
      range,
      intensity: baseIntensity,
      light: null,
      enabled: true,
      extinguishInStorm: Boolean(extra?.extinguishInStorm),
    });
  }
  const hearth=centerFireAt(options);
  addLocalLight('camp_fire', 'Bếp lửa', hearth.x, 1.05, hearth.z, 0xff8d32, 26, 12);
  if(!valley) addLocalLight('camp_lantern', 'Trại vải, giường và đèn', -3.9, 2.18, 1.5, 0xffbd62, 7, 7);
  addLocalLight('forest_fire', 'Rừng sâu phía Bắc', 0, 1.2, -58, 0xff993d, 20, 14);
  addLocalLight('gorge_brazier', 'Bãi đá và khe gió phía Tây', -58, 1.3, 0, 0xffa347, 22, 15);
  addLocalLight('marsh_lantern', 'Đầm lầy lau sậy phía Nam', -2.38, 1.95, 56, 0xffbc58, 18, 14);
  addLocalLight('ruins_tripod', 'Bãi bồi tàn tích cổ phía Đông', 62, 1.15, 1, 0xffbc58, 18, 14);

  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const textures = await Promise.all(
    doc.images.map(async im => {
      const v = doc.bufferViews[im.bufferView];
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(bin, base + v.byteOffset, v.byteLength)], { type: im.mimeType }));
      const tex = new T.Texture(bitmap);
      tex.flipY = false;
      tex.colorSpace = T.SRGBColorSpace;
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
      return tex;
    })
  );

  let backdropMat = null;
  const materials = doc.materials.map(m => {
    const p = m.pbrMetallicRoughness;
    const side = m.doubleSided ? T.DoubleSide : T.FrontSide;
    const props = {
      color: new T.Color().fromArray(p.baseColorFactor),
      side,
      map: p.baseColorTexture ? textures[doc.textures[p.baseColorTexture.index].source] : null,
    };
    if (m.extensions?.KHR_materials_unlit) {
      const bm = new T.MeshBasicMaterial({ ...props, fog: false });
      if (m.name === 'mountain-backdrop.png') backdropMat = bm;
      return bm;
    }
    return new T.MeshStandardMaterial({
      ...props,
      roughness: p.roughnessFactor,
      metalness: 0,
      emissive: new T.Color().fromArray(m.emissiveFactor || [0, 0, 0]),
    });
  });

  const attrs = doc.accessors.map(a => {
    const v = doc.bufferViews[a.bufferView];
    const kind = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    return new T.BufferAttribute(new kind(bin, base + v.byteOffset, a.count * n), n);
  });

  const batches = doc.meshes.map(() => []);
  const identityMat = new T.Matrix4();
  function visit(i, parent) {
    const n = doc.nodes[i];
    const m = new T.Matrix4()
      .compose(
        new T.Vector3().fromArray(n.translation || [0, 0, 0]),
        new T.Quaternion().fromArray(n.rotation || [0, 0, 0, 1]),
        new T.Vector3().fromArray(n.scale || [1, 1, 1])
      )
      .premultiply(parent);
    if (n.mesh !== undefined) batches[n.mesh].push(m);
    for (const j of n.children || []) visit(j, m);
  }

  const residents = [];
  const parts = [];
  const rockslideParts = [];
  const population = doc.scenes[0].nodes.find(i => doc.nodes[i].name?.startsWith('An Kha,'));
  const rockslideNode = doc.scenes[0].nodes.find(i => doc.nodes[i].name === 'Đá lở chặn đường');

  function rig(i, bag = parts) {
    const n = doc.nodes[i];
    const o = new T.Group();
    o.name = n.name || '';
    o.position.fromArray(n.translation || [0, 0, 0]);
    o.scale.fromArray(n.scale || [1, 1, 1]);
    o.quaternion.fromArray(n.rotation || [0, 0, 0, 1]);
    if (n.mesh !== undefined) bag.push([o, n.mesh]);
    for (const child of n.children || []) o.add(rig(child, bag));
    return o;
  }

  // The rockslide model sits around ROCKSLIDE_BLOCK in the file; the holder moves / scales it to the live site.
  const rockslideHolder = new T.Group();
  rockslideHolder.visible = false;
  scene.add(rockslideHolder);
  const rockslideGroup = new T.Group();
  rockslideGroup.position.set(-ROCKSLIDE_BLOCK.x, 0, -ROCKSLIDE_BLOCK.z);
  rockslideHolder.add(rockslideGroup);
  for (const i of doc.scenes[0].nodes) {
    if (i === population) {
      for (const child of doc.nodes[i].children) {
        const o = rig(child, parts);
        scene.add(o);
        residents.push(o);
      }
      continue;
    }
    if (i === rockslideNode) {
      rockslideGroup.add(rig(i, rockslideParts));
      continue;
    }
    if(!valley) visit(i, identityMat);
  }

  const tick = { value: 0 };
  const foliage = new Set(['76983b', '8ca745', '647d31', 'a0aa42', '526f34', '677b41', '728146', '82904e', '596f42', '4c6840', '577347', '9da43e', '869945']);
  function animateMaterial(mat, kind) {
    mat.onBeforeCompile = shader => {
      shader.uniforms.lakeTime = tick;
      const local =
        kind === 'water'
          ? 'transformed.y+=.04*sin(position.x*1.7+lakeTime*1.9)+.024*cos(position.z*2.1-lakeTime*1.35);'
          : kind === 'fire'
            ? 'transformed.y*=1.+.19*sin(lakeTime*9.+origin.x*17.);transformed.x+=.17*(position.y+.5)*sin(lakeTime*6.+origin.z*14.);'
            : 'transformed.x+=.065*max(0.,position.y)*sin(origin.x*.75+origin.z*.45+lakeTime*2.);';
      shader.vertexShader =
        'uniform float lakeTime;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec3 origin=instanceMatrix[3].xyz;' + local);
      if (kind === 'water') {
        shader.fragmentShader =
          'uniform float lakeTime;\n' +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            '#include <map_fragment>\n diffuseColor.rgb*=1.+.09*sin(vMapUv.x*2400.+lakeTime*2.5+sin(vMapUv.y*900.));'
          );
      }
    };
    mat.customProgramCacheKey = () => kind;
  }

  const geoCache = new Map();
  function getMeshGeo(p) {
    const k = `${p.attributes.POSITION}:${p.attributes.NORMAL}:${p.attributes.COLOR_0 ?? ''}:${p.attributes.TEXCOORD_0 ?? ''}:${p.indices ?? ''}`;
    if (geoCache.has(k)) return { key: k, g: geoCache.get(k) };
    const g = new T.BufferGeometry();
    for (const [a, name] of Object.entries({ POSITION: 'position', NORMAL: 'normal', COLOR_0: 'color', TEXCOORD_0: 'uv' })) {
      if (p.attributes[a] !== undefined) g.setAttribute(name, attrs[p.attributes[a]]);
    }
    if (p.indices !== undefined) g.setIndex(attrs[p.indices]);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    geoCache.set(k, g);
    return { key: k, g };
  }

  // Batch static InstancedMeshes by (geometry, shaderKind, side) + instanceColor
  const instGroups = new Map();
  doc.meshes.forEach((m, i) => {
    const p = m.primitives[0];
    const { key: geoKey, g } = getMeshGeo(p);
    const mat = materials[p.material];
    const mMeta = doc.materials[p.material];
    const matName = mMeta.name;
    const kind =
      matName === 'bo-ho-trang-suong-concept.png'
        ? 'water'
        : ['ffa325', 'f07826', 'ffcd3a', 'ffe476'].includes(matName)
          ? 'fire'
          : foliage.has(matName)
            ? 'wind'
            : null;

    if (parts.some(([, mi]) => mi === i) || rockslideParts.some(([, mi]) => mi === i)) {
      let pMat = mat;
      if (g.attributes.color) {
        pMat = mat.clone();
        pMat.vertexColors = true;
      }
      for (const [parent, meshIndex] of parts) {
        if (meshIndex === i) {
          const part = new T.Mesh(g, pMat);
          part.castShadow = true;
          parent.add(part);
        }
      }
      for (const [parent, meshIndex] of rockslideParts) {
        if (meshIndex === i) {
          const part = new T.Mesh(g, pMat);
          part.castShadow = true;
          part.receiveShadow = true;
          parent.add(part);
        }
      }
    }

    if (!batches[i].length) return;
    const pbr = mMeta.pbrMetallicRoughness;
    const canInstanceColor =
      !pbr.baseColorTexture && !mMeta.emissiveFactor && !mMeta.extensions?.KHR_materials_unlit && !g.attributes.color;
    const groupKey = canInstanceColor ? `${geoKey}|${kind || 'none'}|${mMeta.doubleSided ? 2 : 0}` : `mesh_${i}`;

    let entry = instGroups.get(groupKey);
    if (!entry) {
      let batchMat = mat;
      if (canInstanceColor) {
        batchMat = new T.MeshStandardMaterial({
          color: 0xffffff,
          roughness: pbr.roughnessFactor,
          metalness: 0,
          side: mMeta.doubleSided ? T.DoubleSide : T.FrontSide,
        });
      } else if (g.attributes.color) {
        batchMat = mat.clone();
        batchMat.vertexColors = true;
      }
      if (kind) {
        batchMat = batchMat === mat ? mat.clone() : batchMat;
        animateMaterial(batchMat, kind);
      }
      entry = { g, mat: batchMat, matName, kind, canInstanceColor, items: [] };
      instGroups.set(groupKey, entry);
    }
    const color = canInstanceColor ? new T.Color().fromArray(pbr.baseColorFactor) : null;
    for (const matrix of batches[i]) entry.items.push({ matrix, color });
  });

  for (const entry of instGroups.values()) {
    const { g, mat, matName, kind, canInstanceColor, items } = entry;
    const obj = new T.InstancedMesh(g, mat, items.length);
    for (let j = 0; j < items.length; j++) {
      obj.setMatrixAt(j, items[j].matrix);
      if (canInstanceColor) obj.setColorAt(j, items[j].color);
    }
    if (canInstanceColor && obj.instanceColor) obj.instanceColor.needsUpdate = true;
    obj.instanceMatrix.needsUpdate = true;
    const bb = g.boundingBox;
    const spanX = bb.max.x - bb.min.x;
    const spanY = bb.max.y - bb.min.y;
    const spanZ = bb.max.z - bb.min.z;
    const isFlatPatch = spanY < 0.15 || spanX > 25 || spanZ > 25;
    const isSmallSprig = kind === 'wind' && spanY < 1.35 && spanX < 1.35;
    const isFlowerOrSlab = Boolean(g.attributes.color) && spanY < 0.9 && spanX < 2.5;
    obj.castShadow = !mat.isMeshBasicMaterial && kind !== 'water' && kind !== 'fire' && !isFlatPatch && !isSmallSprig && !isFlowerOrSlab;
    obj.receiveShadow = matName !== 'Vải bạt' && !mat.isMeshBasicMaterial && kind !== 'fire';
    scene.add(obj);
  }

  // Bake rigid character joints (197 meshes -> ~42 meshes)
  const actorJointMat = new T.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92, flatShading: true });
  for (const r of residents) bakeActorRig(r, actorJointMat);

  const hitGeo = new T.CylinderGeometry(0.95, 0.95, 2.5, 10);
  const hitMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const hitTargets = [];

  // The 4 baked characters are templates ("looks"). Every NPC in the state gets its own clone,
  // so player agents can join the world at any time.
  const templates = residents.map(root => {
    root.removeFromParent();
    root.rotation.set(0, 0, 0);
    return root;
  });
  const visuals = new Map(); // npc id -> visual
  const pickTargets = [];

  // Villagers beyond the 4 baked looks reuse a look with a soft colour tint and another height.
  const VILLAGER_TINTS = [[0xffdcbc, 1.04], [0xd2e3ff, 0.95], [0xe0f4cc, 1.02], [0xefd8f6, 0.97], [0xfff0bd, 1.06]];
  const tintedMats = new Map();
  function createVisual(npc) {
    const look = Number.isInteger(npc.look) ? npc.look % templates.length : npc.id % templates.length;
    const root = templates[look].clone(true);
    const variant = npc.id >= LOOK_COUNT && npc.id < FIRST_PLAYER_NPC_ID ? VILLAGER_TINTS[(npc.id - LOOK_COUNT) % VILLAGER_TINTS.length] : null;
    if (variant) {
      if (!tintedMats.has(variant[0])) {
        const m = actorJointMat.clone();
        m.color.setHex(variant[0]);
        tintedMats.set(variant[0], m);
      }
      const mat = tintedMats.get(variant[0]);
      root.traverse(obj => { if (obj.isMesh && obj.material === actorJointMat) obj.material = mat; });
      root.scale.multiplyScalar(variant[1]);
    }
    // ---- 3D character attachments: 🎒 Travel Bag, 🛡 Amulet halo, 🤒 Sickness orbs, 🤝 Assist aura ----
    const bag = makeBagMesh();
    bag.visible = false;
    const amulet = makeAmuletMesh();
    amulet.visible = false;
    const sickFx = makeSickMesh();
    sickFx.visible = false;
    const assistRing = makeAssistRingMesh();
    assistRing.visible = false;
    root.add(bag, amulet, sickFx, assistRing);

    const moodSprite = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false }));
    moodSprite.visible = false;
    moodSprite.renderOrder = 10;
    moodSprite.scale.set(0.86, 0.94, 1);
    scene.add(moodSprite);

    root.traverse(obj => {
      obj.userData.npcId = npc.id;
    });
    scene.add(root);
    const hitbox = new T.Mesh(hitGeo, hitMat);
    hitbox.userData.npcId = npc.id;
    scene.add(hitbox);

    const named = name => root.getObjectByName(name);
    const joints = Object.fromEntries(
      ['Chest', 'Head', 'Arm Near', 'Arm Far', 'Elbow Near', 'Elbow Far', 'Leg Near', 'Leg Far', 'Knee Near', 'Knee Far'].map(name => [
        name,
        named(name),
      ])
    );
    const rest = Object.fromEntries(Object.entries(joints).map(([name, joint]) => [name, joint ? joint.rotation.z : 0]));
    const visual = {
      id: npc.id,
      look,
      root,
      hitbox,
      joints,
      rest,
      pouch: look === 0 ? named('Letter pouch') : null,
      bucket: look === 1 ? named('Water bucket') : null,
      bag,
      amulet,
      sickFx,
      assistRing,
      lastRescuedUntil: npc.rescuedUntil || 0,
      wasSick: Boolean(npc.sick),
      hadAmulet: Boolean(npc.hasAmulet),
      moodSprite,
      moodKind: null,
      reactKind: null,
      reactTimer: 0,
      reactAnim: 0,
      phase: (npc.id % 9) * 0.7,
      cadence: 2,
      placed: false,
    };
    visuals.set(npc.id, visual);
    hitTargets.push(hitbox);
    pickTargets.push(hitbox, root);
    return visual;
  }

  function removeVisual(visual) {
    visual.root.removeFromParent();
    visual.hitbox.removeFromParent();
    visual.moodSprite?.removeFromParent();
    visual.moodSprite?.material?.dispose();
    visual.torch?.removeFromParent();
    visual.fire?.removeFromParent();
    visuals.delete(visual.id);
    for (const [list, obj] of [[hitTargets, visual.hitbox], [pickTargets, visual.hitbox], [pickTargets, visual.root]]) {
      const i = list.indexOf(obj);
      if (i >= 0) list.splice(i, 1);
    }
  }

  /** Adds visuals for new NPCs and removes those that left. */
  function syncVisuals(state) {
    for (const npc of state.npcs) if (!visuals.has(npc.id)) createVisual(npc);
    if (visuals.size !== state.npcs.length) {
      const alive = new Set(state.npcs.map(n => n.id));
      for (const visual of [...visuals.values()]) if (!alive.has(visual.id)) removeVisual(visual);
    }
  }

  // Marks the player's own agent with a soft green ring.
  let ownNpcId = null;
  const ownRing = new T.Mesh(
    new T.RingGeometry(0.62, 0.74, 28),
    new T.MeshBasicMaterial({ color: 0x9fe0a8, side: T.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
  );
  ownRing.rotation.x = -Math.PI / 2;
  ownRing.visible = false;
  scene.add(ownRing);

  const selectRing = new T.Mesh(
    new T.RingGeometry(0.76, 0.98, 28),
    new T.MeshBasicMaterial({ color: 0xf4cf8e, side: T.DoubleSide, transparent: true, opacity: 0.9 })
  );
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.visible = false;
  scene.add(selectRing);

  // Soft feathered radial-gradient mist clouds for Ancient Ruins west colonnade hazard
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = mistCanvas.height = 128;
  const mctx = mistCanvas.getContext('2d');
  const grad = mctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(202,226,232,0.44)');
  grad.addColorStop(0.55, 'rgba(190,218,226,0.22)');
  grad.addColorStop(1, 'rgba(184,214,222,0)');
  mctx.fillStyle = grad;
  mctx.fillRect(0, 0, 128, 128);
  const mistTex = new T.CanvasTexture(mistCanvas);
  mistTex.colorSpace = T.SRGBColorSpace;
  const mistMat = new T.MeshBasicMaterial({ map: mistTex, transparent: true, depthWrite: false, side: T.DoubleSide });
  const mistPlaneGeo = new T.PlaneGeometry(1, 1);
  for (const [mx, my, mz, sz] of [
    [51.2, 0.2, -3.6, 7.4],
    [50.4, 0.26, 0.4, 8.2],
    [52.6, 0.22, 3.8, 7.6],
    [51.8, 0.32, -1.6, 6.8],
    [49.8, 0.28, 2.1, 6.5],
  ]) {
    const d = new T.Mesh(mistPlaneGeo, mistMat);
    d.rotation.x = -Math.PI / 2;
    d.position.set(mx, my, mz);
    d.scale.set(sz, sz, 1);
    scene.add(d);
  }

  // Subtle node availability rings on ground
  const ringColors = {
    water: 0x86cdd2,
    food: 0xf0a166,
    wood: 0xf3d28b,
    coal: 0x7b8899,
    reeds: 0x9cd89f,
    herbs: 0xe6886f,
    relic: 0xf7d76e,
  };
  const nodeRingGeo = new T.RingGeometry(1.55, 1.82, 28);
  const markersById = new Map(
    (valley?VALLEY_NODES:NODES).filter(n => n.kind !== 'garden').map(node => {
      const ring = new T.Mesh(nodeRingGeo, new T.MeshBasicMaterial({ color: ringColors[node.kind] || 0xf3d28b, side: T.DoubleSide, transparent: true, opacity: 0.72 }));
      ring.rotation.x = -Math.PI / 2;
      if (valley && node.id === 'river_water') {
        // Rest cleanly on the flat wooden water-dock landing deck (y = 0.46) instead of clipping the bank slope
        ring.position.set(node.x + 0.35, 0.485, node.z - 0.28);
        ring.scale.setScalar(0.62);
      } else {
        ring.position.set(node.x, floor(node.x,node.z)+0.09, node.z);
      }
      scene.add(ring);
      return [node.id, ring];
    })
  );

  // Dynamic player warning beacons
  const beaconGroup = new T.Group();
  scene.add(beaconGroup);
  const beaconPool = [];
  const bPostGeo = new T.BoxGeometry(0.18, 1.7, 0.18);
  const bFlagGeo = new T.BoxGeometry(0.75, 0.45, 0.08);
  const bRingGeo = new T.RingGeometry(7.6, 8.0, 32);
  const bPostMat = new T.MeshStandardMaterial({ color: 0x5c422c });
  const bFlagMat = new T.MeshStandardMaterial({ color: 0xd84e3f });
  const bRingMat = new T.MeshBasicMaterial({ color: 0xd84e3f, side: T.DoubleSide });
  function getBeaconMesh(idx) {
    if (beaconPool[idx]) return beaconPool[idx];
    const g = new T.Group();
    const post = new T.Mesh(bPostGeo, bPostMat);
    post.position.y = 0.85;
    g.add(post);
    const flag = new T.Mesh(bFlagGeo, bFlagMat);
    flag.position.set(0.38, 1.45, 0);
    g.add(flag);
    const ring = new T.Mesh(bRingGeo, bRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(ring);
    beaconGroup.add(g);
    beaconPool.push(g);
    return g;
  }

  // Danger zones: a tinted disc + ring + floating label, sized to the live hazard radius
  // (zones grow during matching incidents and at night).
  function makeLabel(text, color) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(20,14,10,0.78)';
    g.beginPath(); g.roundRect(4, 8, 504, 80, 26); g.fill();
    g.strokeStyle = color; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#fff4dc';
    g.font = '600 40px "Segoe UI", sans-serif';
    // Long names shrink to fit the tag instead of being cut off.
    const wide = g.measureText(text).width;
    if (wide > 470) g.font = `600 ${Math.max(22, Math.floor(40 * 470 / wide))}px "Segoe UI", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 50);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    sprite.scale.set(9, 1.7, 1);
    return sprite;
  }
  const unitDisc = new T.CircleGeometry(1, 40);
  const unitRing = new T.RingGeometry(0.93, 1, 48);
  function makeZone(x, z, color, label) {
    const g = new T.Group();
    g.position.set(x, floor(x,z), z);
    const disc = new T.Mesh(unitDisc, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.11;
    const ring = new T.Mesh(unitRing, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.13;
    const tag = makeLabel(label, `#${color.toString(16).padStart(6, '0')}`);
    tag.position.y = 5.2;
    g.add(disc, ring, tag);
    scene.add(g);
    return { group: g, disc, ring, tag };
  }
  const hazardColors = { bramble_hazard: 0xc23b2f, rockslide_hazard: 0xd07a2a, mud_hazard: 0x9a6a3a, ruins_mist_hazard: 0x7fa6d6 };
  const hazardZones = hazardsAt(options).map(h => ({ h, ...makeZone(h.x, h.z, hazardColors[h.id] || 0xd84e3f, `⚠ ${h.name}`) }));
  const rockslideZone = makeZone(ROCKSLIDE_BLOCK.x, ROCKSLIDE_BLOCK.z, 0xff3b2a, '⛔ Đá lở chặn đường');
  rockslideZone.group.visible = false;
  // Forecast of a rockslide: an orange warning ring and pebbles rolling down.
  const rockWarnZone = makeZone(0, 0, 0xffa22a, '⚠ Sắp đá lở');
  rockWarnZone.group.visible = false;
  const pebbleGeo = new T.DodecahedronGeometry(0.22, 0);
  const pebbleMat = new T.MeshStandardMaterial({ color: 0x8a8178, roughness: 1, flatShading: true });
  const pebbles = Array.from({ length: 9 }, (_, i) => {
    const m = new T.Mesh(pebbleGeo, pebbleMat);
    m.userData.seed = i * 1.37;
    rockWarnZone.group.add(m);
    return m;
  });
  const zoneText = new Map();
  function relabel(zone, text, color) {
    if (zoneText.get(zone) === text) return;
    zoneText.set(zone, text);
    const fresh = makeLabel(text, color);
    zone.tag.material.map.dispose();
    zone.tag.material.map = fresh.material.map;
    zone.tag.material.needsUpdate = true;
    fresh.material.dispose();
  }

  // ---- wolves: low-poly, built from boxes; forward is +x like the characters ----
  const wolfFur = new T.MeshStandardMaterial({ color: 0x4d4945, roughness: 0.95, flatShading: true });
  const wolfPale = new T.MeshStandardMaterial({ color: 0x8c857a, roughness: 0.95, flatShading: true });
  const wolfEyeMat = new T.MeshBasicMaterial({ color: 0xffd24a, fog: false });
  const wolfGeo = {
    body: new T.BoxGeometry(1.1, 0.42, 0.42), chest: new T.BoxGeometry(0.44, 0.52, 0.48), skull: new T.BoxGeometry(0.36, 0.3, 0.32),
    snout: new T.BoxGeometry(0.28, 0.14, 0.17), ear: new T.ConeGeometry(0.07, 0.2, 4), eye: new T.BoxGeometry(0.05, 0.05, 0.05),
    tail: new T.BoxGeometry(0.55, 0.12, 0.12), leg: new T.BoxGeometry(0.11, 0.5, 0.11),
  };
  const wolfHits = [];
  const wolves = new Map();
  function makeWolf(id) {
    const root = new T.Group();
    const add = (geo, mat, x, y, z, parent = root) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    add(wolfGeo.body, wolfFur, -0.1, 0.66, 0);
    add(wolfGeo.chest, wolfPale, 0.4, 0.68, 0);
    const head = new T.Group();
    head.position.set(0.72, 0.9, 0);
    root.add(head);
    add(wolfGeo.skull, wolfFur, 0, 0, 0, head);
    add(wolfGeo.snout, wolfPale, 0.27, -0.06, 0, head);
    for (const side of [-1, 1]) {
      add(wolfGeo.ear, wolfFur, -0.05, 0.22, 0.09 * side, head);
      add(wolfGeo.eye, wolfEyeMat, 0.18, 0.05, 0.1 * side, head);
    }
    const tail = add(wolfGeo.tail, wolfFur, -0.85, 0.72, 0);
    tail.rotation.z = 0.55;
    const legs = [[0.36, 0.13], [0.36, -0.13], [-0.5, 0.13], [-0.5, -0.13]].map(([x, z], i) => {
      const pivot = new T.Group();
      pivot.position.set(x, 0.5, z);
      add(wolfGeo.leg, i % 3 === 0 ? wolfFur : wolfPale, 0, -0.25, 0, pivot);
      root.add(pivot);
      return pivot;
    });
    const hit = new T.Mesh(new T.BoxGeometry(1.9, 1.3, 0.9), hitMat);
    hit.position.y = 0.65;
    hit.userData.wolfId = id;
    root.add(hit);
    wolfHits.push(hit);
    root.visible = false;
    scene.add(root);
    return { root, head, tail, legs, phase: id * 1.7 };
  }

  // ---- character gear & status 3D builders (bag, amulet, sickness, rescue aura) ----
  const bagBodyGeo = new T.BoxGeometry(0.24, 0.44, 0.36);
  const bagFlapGeo = new T.BoxGeometry(0.26, 0.14, 0.38);
  const bagStrapGeo = new T.BoxGeometry(0.06, 0.42, 0.06);
  const bagGourdGeo = new T.SphereGeometry(0.09, 7, 6);
  const bagMat = new T.MeshStandardMaterial({ color: 0x9c723c, roughness: 0.9 });
  const bagLeatherMat = new T.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.85 });
  const bagGourdMat = new T.MeshStandardMaterial({ color: 0xd9a74a, roughness: 0.7 });
  function makeBagMesh() {
    const g = new T.Group();
    const body = new T.Mesh(bagBodyGeo, bagMat);
    const flap = new T.Mesh(bagFlapGeo, bagLeatherMat);
    flap.position.set(-0.01, 0.19, 0);
    const gourd = new T.Mesh(bagGourdGeo, bagGourdMat);
    gourd.position.set(0.02, -0.06, 0.22);
    g.add(body, flap, gourd);
    for (const sz of [-0.13, 0.13]) {
      const strap = new T.Mesh(bagStrapGeo, bagLeatherMat);
      strap.position.set(0.12, 0.03, sz);
      g.add(strap);
    }
    g.position.set(-0.26, 1.06, 0);
    return g;
  }

  const amuletHaloGeo = new T.TorusGeometry(0.5, 0.028, 6, 22);
  const amuletGemGeo = new T.OctahedronGeometry(0.11, 0);
  const amuletMat = new T.MeshBasicMaterial({ color: 0xffd86b, transparent: true, opacity: 0.85 });
  const amuletGemMat = new T.MeshBasicMaterial({ color: 0xfff0a8 });
  function makeAmuletMesh() {
    const g = new T.Group();
    const halo = new T.Mesh(amuletHaloGeo, amuletMat);
    halo.rotation.x = Math.PI / 2;
    const gem = new T.Mesh(amuletGemGeo, amuletGemMat);
    gem.position.set(0.5, 0.05, 0);
    g.add(halo, gem);
    g.position.y = 0.98;
    return g;
  }

  const sickRingGeo = new T.TorusGeometry(0.42, 0.045, 6, 18);
  const sickOrbGeo = new T.SphereGeometry(0.11, 7, 7);
  const sickGroundGeo = new T.RingGeometry(0.55, 1.05, 24);
  sickGroundGeo.rotateX(-Math.PI / 2);
  const sickMat = new T.MeshBasicMaterial({ color: 0x6ef542, transparent: true, opacity: 0.92 });
  const sickMistMat = new T.MeshBasicMaterial({ color: 0x4fd938, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false });
  function makeSickMesh() {
    const g = new T.Group();
    const headFx = new T.Group();
    const ring = new T.Mesh(sickRingGeo, sickMat);
    ring.rotation.x = Math.PI / 2;
    headFx.add(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const orb = new T.Mesh(sickOrbGeo, sickMat);
      orb.position.set(Math.cos(a) * 0.44, 0.16 * (i % 2 ? 1 : -0.5), Math.sin(a) * 0.44);
      headFx.add(orb);
    }
    headFx.position.y = 2.3;
    const groundRing = new T.Mesh(sickGroundGeo, sickMistMat);
    groundRing.position.y = 0.13;
    g.add(headFx, groundRing);
    g.userData.headFx = headFx;
    g.userData.groundRing = groundRing;
    return g;
  }

  const assistRingGeo = new T.RingGeometry(0.58, 0.82, 24);
  assistRingGeo.rotateX(-Math.PI / 2);
  const assistRingMat = new T.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.78, side: T.DoubleSide, depthWrite: false });
  function makeAssistRingMesh() {
    const m = new T.Mesh(assistRingGeo, assistRingMat);
    m.position.y = 0.14;
    return m;
  }

  // ---- torches carried by characters while wolves are out ----
  const torchStickGeo = new T.CylinderGeometry(0.04, 0.05, 0.75, 6);
  const torchStickMat = new T.MeshStandardMaterial({ color: 0x5c3d22, roughness: 1 });
  const torchFlameGeo = new T.ConeGeometry(0.13, 0.36, 7);
  const torchFlameMat = new T.MeshBasicMaterial({ color: 0xffa53a });
  function makeTorch() {
    const g = new T.Group();
    const stick = new T.Mesh(torchStickGeo, torchStickMat);
    const flame = new T.Mesh(torchFlameGeo, torchFlameMat);
    flame.position.y = 0.52;
    g.add(stick, flame);
    g.userData.flame = flame;
    scene.add(g);
    return g;
  }

  // Small fire of its own on the edge of the camp (no house, no seat): two crossed logs and a flame.
  // It burns the character's own wood, so it only shows while that fire is lit.
  const logGeo = new T.CylinderGeometry(0.07, 0.07, 0.75, 6);
  const campFlameGeo = new T.ConeGeometry(0.22, 0.55, 7);
  const fireStoneGeo = new T.DodecahedronGeometry(0.13, 0);
  const fireStoneMat = new T.MeshStandardMaterial({ color: 0x77736c, roughness: 0.95, flatShading: true });
  function makeSmallFire() {
    const g = new T.Group();
    for (const a of [0.6, -0.6]) {
      const log = new T.Mesh(logGeo, torchStickMat);
      log.rotation.set(Math.PI / 2, 0, a);
      log.position.y = 0.08;
      g.add(log);
    }
    const flame = new T.Mesh(campFlameGeo, torchFlameMat);
    flame.position.y = 0.36;
    g.add(flame);
    // A ring of stones so it reads as a fire pit from far away.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const stone = new T.Mesh(fireStoneGeo, fireStoneMat);
      stone.position.set(Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5);
      stone.rotation.y = a * 1.7;
      g.add(stone);
    }
    g.scale.setScalar(1.6);
    g.userData.flame = flame;
    scene.add(g);
    return g;
  }

  const valleyHamletFires = [];
  const valleyOutpostFires = [];
  if(valley){
    const valleyOutpostIds = new Set(['forest_fire', 'gorge_brazier', 'marsh_lantern', 'ruins_tripod']);
    for (const light of LIGHT_INVENTORY) if (valleyOutpostIds.has(light.id)) light.extinguishInStorm = true;
    for(const fire of OUTPOST_FIRES.slice(1)) {
      const f = makeSmallFire();
      f.position.set(fire.x,floor(fire.x,fire.z),fire.z);
      valleyOutpostFires.push({ flame: f.userData.flame, seed: fire.x * 0.13 + fire.z * 0.17 });
    }
    addLocalLight("valley_camp","Lửa trại",VALLEY_CAMP_FIRE.x,1.1,VALLEY_CAMP_FIRE.z,0xff993d,22,12,{ extinguishInStorm: true });
    // Warm radial halo texture for the 2 hamlet courtyard fires (reads warmly at night from afar and never clips sloped terrain).
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = haloCanvas.height = 64;
    const hctx = haloCanvas.getContext('2d');
    const hgrad = hctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    hgrad.addColorStop(0, 'rgba(255, 232, 156, 0.92)');
    hgrad.addColorStop(0.35, 'rgba(255, 152, 52, 0.45)');
    hgrad.addColorStop(1, 'rgba(255, 110, 24, 0)');
    hctx.fillStyle = hgrad;
    hctx.fillRect(0, 0, 64, 64);
    const hamletHaloTex = new T.CanvasTexture(haloCanvas);
    hamletHaloTex.colorSpace = T.SRGBColorSpace;
    const hamletCoreGeo = new T.ConeGeometry(0.12, 0.34, 6);
    const hamletCoreMat = new T.MeshBasicMaterial({ color: 0xffe47c });
    const hamletPlinthGeo = new T.CylinderGeometry(0.56, 0.65, 0.36, 10);
    const hamletPlinthMat = new T.MeshStandardMaterial({ color: 0x5c5750, roughness: 0.96, flatShading: true });
    const hamletAshGeo = new T.CylinderGeometry(0.35, 0.38, 0.05, 10);
    const hamletAshMat = new T.MeshStandardMaterial({ color: 0x2c2520, roughness: 1 });
    const hamletEmberGeo = new T.CircleGeometry(0.28, 12);
    hamletEmberGeo.rotateX(-Math.PI / 2);
    const hamletEmberMat = new T.MeshBasicMaterial({ color: 0xff6a1f });
    for (let i = 0; i < VALLEY_HAMLET_FIRES.length; i++) {
      const fire = VALLEY_HAMLET_FIRES[i];
      const g = makeSmallFire();
      g.position.set(fire.x, floor(fire.x, fire.z), fire.z);
      // Grounded stone-earth plinth so downhill stones stay anchored on sloped hamlet courtyards.
      const plinth = new T.Mesh(hamletPlinthGeo, hamletPlinthMat);
      plinth.position.y = -0.14;
      plinth.receiveShadow = true;
      const ash = new T.Mesh(hamletAshGeo, hamletAshMat);
      ash.position.y = 0.04;
      const embers = new T.Mesh(hamletEmberGeo, hamletEmberMat);
      embers.position.y = 0.072;
      const core = new T.Mesh(hamletCoreGeo, hamletCoreMat);
      core.position.y = 0.30;
      const haloMat = new T.SpriteMaterial({
        map: hamletHaloTex,
        transparent: true,
        opacity: 0.45,
        blending: T.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new T.Sprite(haloMat);
      halo.position.y = 0.46;
      halo.scale.set(2.4, 2.4, 1);
      const tag = makeLabel(`🔥 ${fire.name}`, '#ffb347');
      tag.position.set(0, 1.55, 0);
      tag.scale.set(2.15, 0.40, 1);
      g.add(plinth, ash, embers, core, halo, tag);
      valleyHamletFires.push({ group: g, flame: g.userData.flame, core, embers, halo, haloMat, seed: i * 2.3 + 0.7 });
      addLocalLight(fire.id, fire.name, fire.x, 1.15, fire.z, 0xff993d, 22, 14, { extinguishInStorm: true });
    }
    for(const mine of VALLEY_MINES) addLocalLight(mine.id,mine.name,mine.x,2.18,mine.z,0xffb552,7,6);
    const riverDockNode = VALLEY_NODES.find(n => n.id === 'river_water');
    if (riverDockNode) addLocalLight('river_water_lantern', 'Đèn bến suối', riverDockNode.x, 1.9, riverDockNode.z, 0xffbe64, 9, 8);
    for(const light of LIGHT_INVENTORY) light.y+=floor(light.x,light.z);
  }

  // Plots & houses, centre seats, extra fruit bushes / wood piles, polluted lakes.
  const homesteads = createHomesteads(scene, makeLabel, floor, valley);

  // Graves for characters that died (hidden body, small stone marker where they fell).
  const graveGeo = new T.BoxGeometry(0.7, 1.0, 0.22);
  const graveMat = new T.MeshStandardMaterial({ color: 0x8d8a83, roughness: 0.95 });
  const moundGeo = new T.CylinderGeometry(0.75, 0.95, 0.22, 14);
  const moundMat = new T.MeshStandardMaterial({ color: 0x5b4632, roughness: 1 });
  const gravePool = [];
  function getGrave(i) {
    if (gravePool[i]) return gravePool[i];
    const g = new T.Group();
    const stone = new T.Mesh(graveGeo, graveMat);
    stone.position.set(0, 0.6, -0.55);
    const mound = new T.Mesh(moundGeo, moundMat);
    mound.position.y = 0.1;
    g.add(stone, mound);
    scene.add(g);
    gravePool.push(g);
    return g;
  }

  // ---- ❄️ Winter 3D Snowfall (single draw-call THREE.Points around camera focus) ----
  const SNOW_COUNT = 420;
  const SNOW_SPAN = 130;
  const SNOW_TOP = 26;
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
  const snowMat = new T.PointsMaterial({ color: 0xf2f8ff, size: 0.38, transparent: true, opacity: 0.85, depthWrite: false });
  const snowPoints = new T.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  scene.add(snowPoints);

  // ---- 🤒 Plague 3D Toxic Miasma Spores (swirling luminous green spores across the village) ----
  const SPORE_COUNT = 280;
  const SPORE_SPAN = 115;
  const SPORE_TOP = 11;
  const sporePos = new Float32Array(SPORE_COUNT * 3);
  const sporeSeed = new Float32Array(SPORE_COUNT);
  for (let i = 0; i < SPORE_COUNT; i++) {
    sporePos[i * 3] = (Math.random() - 0.5) * SPORE_SPAN;
    sporePos[i * 3 + 1] = 0.3 + Math.random() * SPORE_TOP;
    sporePos[i * 3 + 2] = (Math.random() - 0.5) * SPORE_SPAN;
    sporeSeed[i] = Math.random() * Math.PI * 2;
  }
  const sporeGeo = new T.BufferGeometry();
  sporeGeo.setAttribute('position', new T.BufferAttribute(sporePos, 3));
  const sporeMat = new T.PointsMaterial({ color: 0x8af752, size: 0.52, transparent: true, opacity: 0.82, depthWrite: false });
  const sporePoints = new T.Points(sporeGeo, sporeMat);
  sporePoints.frustumCulled = false;
  sporePoints.visible = false;
  scene.add(sporePoints);

  // ---- 🌧 3D Rain streaks (shown during Storm & Flood for rich wet atmosphere) ----
  const RAIN_COUNT = 240;
  const RAIN_SPAN = 110;
  const RAIN_TOP = 26;
  const rainPos = new Float32Array(RAIN_COUNT * 6);
  const rainDrops = Array.from({ length: RAIN_COUNT }, () => ({
    x: (Math.random() - 0.5) * RAIN_SPAN,
    y: Math.random() * RAIN_TOP,
    z: (Math.random() - 0.5) * RAIN_SPAN,
    spd: 22 + Math.random() * 10,
  }));
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute('position', new T.BufferAttribute(rainPos, 3));
  const rainMat = new T.LineBasicMaterial({ color: 0xbfe2f5, transparent: true, opacity: 0.45 });
  const rainLines = new T.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  scene.add(rainLines);

  // ---- 🔥 Wildfire 3D Rising Glowing Sparks / Embers + Flickering Firelight ----
  const EMBER_COUNT = 320;
  const EMBER_SPAN = 90;
  const EMBER_TOP = 18;
  const emberPos = new Float32Array(EMBER_COUNT * 3);
  const emberSeed = new Float32Array(EMBER_COUNT);
  for (let i = 0; i < EMBER_COUNT; i++) {
    emberPos[i * 3] = (Math.random() - 0.5) * EMBER_SPAN;
    emberPos[i * 3 + 1] = 0.2 + Math.random() * EMBER_TOP;
    emberPos[i * 3 + 2] = (Math.random() - 0.5) * EMBER_SPAN;
    emberSeed[i] = Math.random() * Math.PI * 2;
  }
  const emberGeo = new T.BufferGeometry();
  emberGeo.setAttribute('position', new T.BufferAttribute(emberPos, 3));
  const emberMat = new T.PointsMaterial({ color: 0xffa838, size: 0.44, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false });
  const emberPoints = new T.Points(emberGeo, emberMat);
  emberPoints.frustumCulled = false;
  emberPoints.visible = false;
  scene.add(emberPoints);

  const wildfireLight = new T.PointLight(0xff6b20, 0, 62, 1.5);
  wildfireLight.position.set(0, 7, -48);
  scene.add(wildfireLight);
  const wfZoneCenters = Object.fromEntries(WILDFIRE_ZONES.map(z => {
    const pts = z.nodes.map(id => (valley?VALLEY_NODES:NODES).find(n => n.id === id)).filter(Boolean);
    const n = pts.length || 1;
    return [z.id, { x: pts.reduce((a, p) => a + p.x, 0) / n, z: pts.reduce((a, p) => a + p.z, 0) / n }];
  }));

  // ---- 🤝 Rescue & 🏥 Clinic 3D Active Link Beams + One-shot Healing/Amulet Shockwave Bursts ----
  const linkPool = [];
  const targetRingGeo = new T.RingGeometry(0.65, 0.95, 24);
  targetRingGeo.rotateX(-Math.PI / 2);
  const sparkleGeo = new T.OctahedronGeometry(0.11, 0);
  function getAssistLink(i) {
    if (linkPool[i]) return linkPool[i];
    const lineGeo = new T.BufferGeometry();
    lineGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(24), 3)); // 8 arc points
    const lineMat = new T.LineBasicMaterial({ color: 0xffd066, transparent: true, opacity: 0.85 });
    const line = new T.Line(lineGeo, lineMat);
    const ringMat = new T.MeshBasicMaterial({ color: 0xffd066, transparent: true, opacity: 0.78, side: T.DoubleSide, depthWrite: false });
    const ring = new T.Mesh(targetRingGeo, ringMat);
    const sparkMat = new T.MeshBasicMaterial({ color: 0xffe48a, transparent: true, opacity: 0.9 });
    const sparks = Array.from({ length: 4 }, () => {
      const sp = new T.Mesh(sparkleGeo, sparkMat);
      scene.add(sp);
      return sp;
    });
    scene.add(line, ring);
    const item = { line, lineGeo, lineMat, ring, ringMat, sparks, sparkMat };
    linkPool.push(item);
    return item;
  }

  const burstRingGeo = new T.RingGeometry(0.45, 0.78, 28);
  burstRingGeo.rotateX(-Math.PI / 2);
  const burstPillarGeo = new T.CylinderGeometry(0.55, 0.75, 2.8, 16, 1, true);
  const burstPool = Array.from({ length: 8 }, () => {
    const g = new T.Group();
    const ringMat = new T.MeshBasicMaterial({ color: 0x7df5a8, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false });
    const pillarMat = new T.MeshBasicMaterial({ color: 0xffe07d, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false });
    const ring = new T.Mesh(burstRingGeo, ringMat);
    ring.position.y = 0.16;
    const pillar = new T.Mesh(burstPillarGeo, pillarMat);
    pillar.position.y = 1.4;
    const orbs = Array.from({ length: 6 }, () => new T.Mesh(sparkleGeo, pillarMat));
    g.add(ring, pillar, ...orbs);
    g.visible = false;
    scene.add(g);
    return { g, ring, ringMat, pillar, pillarMat, orbs, age: 0, duration: 1.6, active: false };
  });
  let burstCursor = 0;
  function spawnBurst(x, z, kind = 'rescue') {
    const b = burstPool[burstCursor++ % burstPool.length];
    const colors = {
      rescue: [0x6ef29e, 0xffd866],
      cure: [0x3fe8b8, 0x8efae0],
      amulet: [0xffc94a, 0xfff3a8],
      praise: [0x82f5a6, 0xffe67a],
      warn: [0xf2b25c, 0xffd28a],
      rank: [0xffd966, 0xfff4b0],
      build: [0x9ee0e8, 0xffe49e],
    }[kind] || [0x6ef29e, 0xffd866];
    b.ringMat.color.setHex(colors[0]);
    b.pillarMat.color.setHex(colors[1]);
    b.g.position.set(x, floor(x,z), z);
    b.age = 0;
    b.duration = kind === 'amulet' || kind === 'rank' ? 1.85 : kind === 'warn' ? 1.05 : kind === 'praise' ? 1.25 : 1.55;
    b.active = true;
    b.g.visible = true;
  }

  // ---- 💬 Mood/Emotion Bubbles (cached shared textures, zero per-frame canvas work) ----
  const MOOD_DEFS = {
    praise: { icon: '😊', border: '#82f2a6', bg: 'rgba(18,46,28,0.92)' },
    warn: { icon: '💭', border: '#f5b55e', bg: 'rgba(48,30,14,0.92)' },
    sick: { icon: '🤒', border: '#9bf257', bg: 'rgba(26,40,18,0.92)' },
    hungry: { icon: '🍖', border: '#f27b5c', bg: 'rgba(50,22,18,0.92)' },
    thirsty: { icon: '💧', border: '#69c8ff', bg: 'rgba(18,34,48,0.92)' },
    cold: { icon: '🥶', border: '#9ad8ff', bg: 'rgba(20,34,48,0.92)' },
    tired: { icon: '💤', border: '#b8a6f7', bg: 'rgba(28,24,46,0.92)' },
    help: { icon: '🤝', border: '#ffd66b', bg: 'rgba(44,34,18,0.9)' },
    cozy: { icon: '🔥', border: '#ffab5c', bg: 'rgba(42,26,16,0.86)' },
  };
  const moodTextures = {};
  function getMoodTexture(kind) {
    if (moodTextures[kind]) return moodTextures[kind];
    const def = MOOD_DEFS[kind] || MOOD_DEFS.praise;
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 104;
    const g = c.getContext('2d');
    g.fillStyle = def.bg;
    g.strokeStyle = def.border;
    g.lineWidth = 4.5;
    // Rounded bubble + small pointer tail
    g.beginPath();
    g.roundRect(10, 8, 76, 72, 24);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(39, 78);
    g.lineTo(48, 94);
    g.lineTo(57, 78);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(40, 80);
    g.lineTo(48, 94);
    g.lineTo(56, 80);
    g.stroke();
    g.font = '42px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(def.icon, 48, 45);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    moodTextures[kind] = tex;
    return tex;
  }

  // ---- ✨ Pooled 3D Floating Text Popups (+xu, Khen/Nhắc, thăng bậc, xây nhà...) ----
  const POPUP_STYLES = {
    coin: { bg: 'rgba(38,28,10,0.9)', border: '#ffd966', text: '#fff2b2' },
    praise: { bg: 'rgba(18,48,28,0.92)', border: '#82f2a6', text: '#e6ffec' },
    warn: { bg: 'rgba(52,32,14,0.92)', border: '#f5b55e', text: '#ffecd1' },
    rank: { bg: 'rgba(48,34,8,0.94)', border: '#ffe066', text: '#fff8cc' },
    build: { bg: 'rgba(20,38,44,0.9)', border: '#9ee0e8', text: '#ebfcff' },
    cure: { bg: 'rgba(16,46,38,0.92)', border: '#66f0c8', text: '#dcfff4' },
    bad: { bg: 'rgba(54,20,22,0.92)', border: '#f0786c', text: '#ffe2df' },
    info: { bg: 'rgba(20,32,26,0.88)', border: '#c4d8c8', text: '#f4f0e4' },
  };
  const popupTexCache = new Map();
  function getPopupTexture(text, styleName = 'info') {
    const key = `${styleName}|${text}`;
    const hit = popupTexCache.get(key);
    if (hit) {
      // Refresh LRU order
      popupTexCache.delete(key);
      popupTexCache.set(key, hit);
      return hit;
    }
    const st = POPUP_STYLES[styleName] || POPUP_STYLES.info;
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    const font = '700 30px "Segoe UI", system-ui, sans-serif';
    g.font = font;
    const tw = Math.ceil(g.measureText(text).width);
    const w = Math.max(128, Math.min(460, tw + 44));
    const h = 62;
    c.width = w;
    c.height = h;
    g.font = font;
    g.fillStyle = st.bg;
    g.strokeStyle = st.border;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(4, 5, w - 8, h - 10, 24);
    g.fill();
    g.stroke();
    g.fillStyle = st.text;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const maxW = w - 30;
    if (tw > maxW) g.font = `700 ${Math.max(18, Math.floor(30 * maxW / tw))}px "Segoe UI", system-ui, sans-serif`;
    g.fillText(text, w / 2, h / 2 + 1);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const entry = { tex, w: (w / h) * 0.72, h: 0.72 };
    popupTexCache.set(key, entry);
    if (popupTexCache.size > 48) {
      const oldestKey = popupTexCache.keys().next().value;
      const oldest = popupTexCache.get(oldestKey);
      popupTexCache.delete(oldestKey);
      oldest?.tex?.dispose();
    }
    return entry;
  }

  const popupPool = Array.from({ length: 18 }, () => {
    const mat = new T.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0 });
    const sprite = new T.Sprite(mat);
    sprite.visible = false;
    sprite.renderOrder = 12;
    scene.add(sprite);
    return { sprite, mat, active: false, age: 0, duration: 1.85, npcId: null, x: 0, z: 0, baseY: 3.15, stackY: 0, baseW: 2, baseH: 0.72 };
  });

  function spawnPopup(target, text, style = 'info', duration = 1.85) {
    if (!text) return;
    let npcId = null;
    let x = 0;
    let z = 0;
    if (typeof target === 'number') {
      npcId = target;
      const v = visuals.get(npcId);
      if (!v) return;
      x = v.root.position.x;
      z = v.root.position.z;
    } else if (target && Number.isFinite(target.x) && Number.isFinite(target.z)) {
      x = target.x;
      z = target.z;
    } else {
      return;
    }
    // Avoid overlapping multiple recent popups on the same NPC
    let stack = 0;
    if (npcId != null) {
      for (const p of popupPool) {
        if (p.active && p.npcId === npcId && p.age < 0.9) stack++;
      }
    }
    let slot = popupPool.find(p => !p.active);
    if (!slot) {
      slot = popupPool.reduce((oldest, p) => (p.age > oldest.age ? p : oldest), popupPool[0]);
    }
    const texEntry = getPopupTexture(text, style);
    slot.mat.map = texEntry.tex;
    slot.mat.needsUpdate = true;
    slot.mat.opacity = 1;
    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.npcId = npcId;
    slot.x = x;
    slot.z = z;
    slot.baseY = 3.15;
    slot.stackY = Math.min(3, stack) * 0.56;
    slot.baseW = texEntry.w;
    slot.baseH = texEntry.h;
    slot.sprite.scale.set(slot.baseW * 0.6, slot.baseH * 0.6, 1);
    slot.sprite.position.set(x, floor(x, z) + slot.baseY + slot.stackY, z);
    slot.sprite.visible = true;
  }

  function triggerReaction(npcId, kind = 'praise', popupText = '', burstKind = null) {
    const v = visuals.get(npcId);
    if (!v) return;
    if (kind === 'praise' || kind === 'warn') {
      v.reactKind = kind;
      v.reactTimer = kind === 'praise' ? 3.5 : 3.2;
      v.reactAnim = kind === 'praise' ? 1.15 : 0.9;
    }
    const bKind = burstKind || (kind === 'praise' || kind === 'warn' || kind === 'rank' || kind === 'build' ? kind : null);
    if (bKind) spawnBurst(v.root.position.x, v.root.position.z, bKind);
    if (popupText) spawnPopup(npcId, popupText, kind === 'warn' ? 'warn' : kind === 'rank' ? 'rank' : kind === 'build' ? 'build' : 'praise', 2.05);
  }

  // Drifting leaves & solar orb
  const leafGeo = new T.SphereGeometry(1, 5, 2);
  const leafMatA = new T.MeshStandardMaterial({ color: 0xac9a43 });
  const leafMatB = new T.MeshStandardMaterial({ color: 0x9c7739 });
  const leaves = Array.from({ length: 14 }, (_, i) => {
    const o = new T.Mesh(leafGeo, i % 2 ? leafMatA : leafMatB);
    o.scale.set(0.09, 0.017, 0.15);
    scene.add(o);
    return o;
  });
  const orb = new T.Mesh(new T.SphereGeometry(2.5, 20, 14), new T.MeshBasicMaterial({ color: 0xffda88, fog: false }));
  scene.add(orb);

  const biomeById = new Map(
    valley
      ? [
          ['lake_camp', { id: 'lake_camp', x: 0, z: 8 }],
          ...['deep_forest', 'rocky_gorge', 'reed_marsh', 'ancient_ruins']
            .map(id => [id, VALLEY_BIOMES.find(b => b.id === id) || BIOMES.find(b => b.id === id)]),
        ]
      : BIOMES.map(b => [b.id, b])
  );
  let yaw = -0.105;
  let pitch = 0.44;
  let dist = 34;
  let camDist = 34;
  let dragging = null;
  let cameraTarget = { mode: 'free' };
  let biomeFlyGoal = null;
  let snapNextFrame = true;
  let firstPerson = false;
  let fpBaseHeading = 0;
  let fpLookYaw = 0;
  let fpLookPitch = -0.05;
  let fpDesiredPitch = -0.05;
  let fpAutoReturnDelay = 0;
  let fpUserLooked = false;
  let fpTargetFov = 68;
  let fpCurrentFov = 38;
  let fpEyeY = 1.68;
  let fpTorchLift = 0;
  let fpSnapHeading = true;
  const fpLookTarget = new T.Vector3();
  const fpTorchWorld = new T.Vector3();
  const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let needsResize = true;
  let lastW = 0;
  let lastH = 0;
  let slowStreak = 0;
  let elapsed = 0;
  const focus = new T.Vector3(0.4, 1.45, 4.2);

  canvas.addEventListener('webglcontextlost', e => e.preventDefault());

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

  function exitFirstPerson() {
    if (!firstPerson) return;
    firstPerson = false;
    options?.onFirstPersonChange?.(false);
  }

  function setCameraTarget(target) {
    if (!target || target.mode === 'free') {
      cameraTarget = { mode: 'free' };
      biomeFlyGoal = null;
      exitFirstPerson();
      return;
    }
    if (target.mode === 'point') {
      cameraTarget = { mode: 'free' };
      biomeFlyGoal = { x: Number(target.x) || 0, z: Number(target.z) || 0 };
      exitFirstPerson();
      dist = 30;
      return;
    }
    if (target.mode === 'biome') {
      const biome = biomeById.get(target.id) || BIOMES[0];
      cameraTarget = { mode: 'free' };
      biomeFlyGoal = { x: biome.x, z: biome.z };
      exitFirstPerson();
      yaw = -0.105;
      pitch = 0.44;
      dist = target.id === 'lake_camp' ? 42 : 34;
      return;
    }
    const nextId = Number(target.id) || 0;
    if (cameraTarget.mode !== 'npc' || cameraTarget.id !== nextId) {
      fpSnapHeading = true;
      fpLookYaw = 0;
      fpAutoReturnDelay = 0;
      fpUserLooked = false;
    }
    cameraTarget = { mode: 'npc', id: nextId };
    biomeFlyGoal = null;
    dist = Math.min(dist, 26);
  }

  function setFirstPerson(enabled) {
    const next = Boolean(enabled);
    if (next && cameraTarget.mode !== 'npc') return false;
    if (next && !firstPerson) {
      fpLookYaw = 0;
      fpLookPitch = -0.05;
      fpDesiredPitch = -0.05;
      fpAutoReturnDelay = 0;
      fpUserLooked = false;
      fpSnapHeading = true;
      snapNextFrame = true;
    }
    firstPerson = next;
    return firstPerson;
  }

  function turnFirstPerson(dyaw, dpitch, dt) {
    if (!firstPerson || !dt) return;
    fpLookYaw += dyaw * 2.1 * dt;
    fpLookPitch = Math.max(-0.68, Math.min(0.58, fpLookPitch + dpitch * 1.45 * dt));
    fpAutoReturnDelay = 1.5;
    fpUserLooked = true;
  }

  function recenterFirstPerson() {
    fpLookYaw = 0;
    fpLookPitch = fpDesiredPitch;
    fpAutoReturnDelay = 0;
    fpUserLooked = false;
  }

  function panCamera(forward, right, dt) {
    const mag = Math.hypot(forward, right);
    if (!mag || !dt) return;
    cameraTarget = { mode: 'free' };
    biomeFlyGoal = null;
    const nf = forward / mag;
    const nr = right / mag;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const panSpeed = Math.max(15, camDist * 0.72) * dt;
    focus.x = Math.max(valley?-96:-92, Math.min(valley?96:92, focus.x + (fwdX * nf + rightX * nr) * panSpeed));
    focus.z = Math.max(-88, Math.min(valley?95:88, focus.z + (fwdZ * nf + rightZ * nr) * panSpeed));
    focus.y = floor(focus.x,focus.z)+1.45;
  }

  function render(state, dt) {
    if (needsResize) resize();
    elapsed += dt;
    tick.value = elapsed;

    if (dt > 0.024 && currentDpr > 1.0) {
      slowStreak++;
      if (slowStreak >= 20) {
        currentDpr = 1.0;
        needsResize = true;
        slowStreak = 0;
      }
    } else if (slowStreak > 0 && dt < 0.018) {
      slowStreak = Math.max(0, slowStreak - 1);
    }

    const daylight = daylightAt(state.time);
    const angle = (state.time / DAY_SECONDS) * Math.PI * 2;
    const inc = state.incident?.type || 'none';
    const isStorm = inc === 'storm';
    const isFog = inc === 'fog';

    const rs = rockslideSite(state);
    rockslideHolder.visible = Boolean(rs);
    if (rs) {
      rockslideHolder.position.set(rs.x, floor(rs.x,rs.z), rs.z);
      rockslideHolder.scale.setScalar(rs.radius / ROCKSLIDE_BLOCK.radius);
      rockslideHolder.rotation.y = ((rs.x * 0.37 + rs.z * 0.11) % 6.283);
    }
    const pulse = 0.65 + 0.35 * Math.sin(elapsed * 3.2);
    for (const z of hazardZones) {
      const r = hazardRadius(state, z.h);
      const grown = r > z.h.radius * 1.05;
      z.disc.scale.setScalar(r);
      z.ring.scale.setScalar(r);
      z.disc.material.opacity = grown ? 0.26 : 0.14;
      z.ring.material.opacity = grown ? pulse : 0.7;
    }
    rockslideZone.group.visible = Boolean(rs);
    if (rs) {
      rockslideZone.group.position.set(rs.x, floor(rs.x,rs.z), rs.z);
      relabel(rockslideZone, `⛔ Đá lở · ${rs.name}`, '#ff3b2a');
      const r = rs.radius + 1;
      rockslideZone.disc.scale.setScalar(r);
      rockslideZone.ring.scale.setScalar(r * (1 + 0.06 * Math.sin(elapsed * 4)));
      rockslideZone.disc.material.opacity = 0.3;
      rockslideZone.ring.material.opacity = pulse;
    }

    // Signs before an incident: how close it is (0 = just noticed, 1 = about to start).
    const forecast = state.forecast || null;
    const pre = forecast ? 1 - Math.min(1, forecastIn(state) / FORECAST_LEAD) : 0;
    const warnSite = !valley && forecast?.type === 'rockslide' ? forecast.site : null;
    rockWarnZone.group.visible = Boolean(warnSite);
    if (warnSite) {
      rockWarnZone.group.position.set(warnSite.x, floor(warnSite.x,warnSite.z), warnSite.z);
      relabel(rockWarnZone, `⚠ Sắp đá lở · ${warnSite.name}`, '#ffa22a');
      const r = warnSite.radius + 1;
      rockWarnZone.disc.scale.setScalar(r);
      rockWarnZone.ring.scale.setScalar(r);
      rockWarnZone.disc.material.opacity = 0.12 + 0.12 * pre;
      rockWarnZone.ring.material.opacity = 0.45 + 0.4 * Math.abs(Math.sin(elapsed * (2 + 4 * pre)));
      for (const p of pebbles) {
        const k = p.userData.seed;
        const t = (elapsed * (0.5 + 0.6 * pre) + k) % 1;
        p.position.set(Math.cos(k * 4.1) * r * 0.7 * (1 - t * 0.3), 5.5 * (1 - t) * (1 - t) + 0.15, Math.sin(k * 4.1) * r * 0.7);
        p.rotation.set(t * 9 + k, t * 7, 0);
      }
    }

    for (let i = 0; i < state.nodes.length; i++) {
      const node = state.nodes[i];
      const marker = markersById.get(node.id);
      if (marker) marker.visible = node.amount >= 1;
    }
    homesteads.update(state, elapsed);

    for (let i = 0; i < beaconPool.length; i++) beaconPool[i].visible = false;
    for (let i = 0; i < (state.beacons?.length || 0); i++) {
      const m = getBeaconMesh(i);
      const b = state.beacons[i];
      m.visible = true;
      m.position.set(b.x, floor(b.x,b.z), b.z);
    }

    for (let i = 0; i < leaves.length; i++) {
      const o = leaves[i];
      const t = (elapsed * (isStorm ? 0.45 : 0.13) + i * 0.618) % 1;
      o.position.set(-19 + Math.sin(i * 4) * 2 + t * 1.6 + Math.sin(t * 9 + i) * 0.43, 3.4 * (1 - t) + 0.07, 5 + (i % 5) + Math.cos(t * 10 + i) * 0.47);
      o.rotation.set(t * 9 + i, t * 13 + i, t * 6);
    }

    // Update character rigs
    syncVisuals(state);
    let graves = 0;
    for (const npc of state.npcs) {
      if (!npc.dead) continue;
      const g = getGrave(graves++);
      g.visible = true;
      g.position.set(npc.x, floor(npc.x,npc.z), npc.z);
    }
    for (let i = graves; i < gravePool.length; i++) gravePool[i].visible = false;
    for (let i = 0; i < state.npcs.length; i++) {
      const npc = state.npcs[i];
      const visual = visuals.get(npc.id);
      if (!visual) continue;
      const { root, hitbox, joints, rest } = visual;
      root.visible = !npc.dead;
      if (visual.torch) visual.torch.visible = !npc.dead && npc.torch > 0;
      // Its own small fire on the edge of the camp, while it sits there and has wood / coal to burn.
      const restSpot = npc.rest;
      const smallFire = !npc.dead && npc.task === 'eat_drink_rest' && restSpot?.at === 'outside' && state.incident?.type !== 'storm' &&
        Math.hypot(npc.x - restSpot.x, npc.z - restSpot.z) < 2.5 && (npc.stock?.wood || 0) + (npc.stock?.coal || 0) > 0;
      if (smallFire && !visual.fire) visual.fire = makeSmallFire();
      if (visual.fire) {
        visual.fire.visible = smallFire;
        if (smallFire) {
          // Between the character's spot and the centre, so it does not move when the character turns.
          const dx = (valley ? hearth.x : 0) - restSpot.x, dz = (valley ? hearth.z : 3) - restSpot.z, d = Math.hypot(dx, dz) || 1;
          visual.fire.position.set(restSpot.x + (dx / d) * 1.1, floor(restSpot.x,restSpot.z), restSpot.z + (dz / d) * 1.1);
          visual.fire.userData.flame.scale.set(1, 0.8 + 0.3 * Math.sin(elapsed * 11 + npc.id * 1.7), 1);
        }
      }
      if (npc.dead) {
        visual.bag.visible = false;
        visual.amulet.visible = false;
        visual.sickFx.visible = false;
        visual.assistRing.visible = false;
        visual.moodSprite.visible = false;
        visual.reactTimer = 0;
        visual.reactAnim = 0;
        visual.wasSick = false;
        visual.hadAmulet = false;
        hitbox.position.y = -60;
        continue;
      }
      // One-shot 3D shockwave bursts on rescue, cure, or Amulet shatter!
      if ((npc.rescuedUntil || 0) > (visual.lastRescuedUntil || 0) + 1) {
        if (visual.placed) spawnBurst(npc.x, npc.z, 'rescue');
        visual.lastRescuedUntil = npc.rescuedUntil || 0;
      } else if ((npc.rescuedUntil || 0) < (visual.lastRescuedUntil || 0)) {
        visual.lastRescuedUntil = npc.rescuedUntil || 0;
      }
      if (visual.wasSick && !npc.sick && visual.placed) spawnBurst(npc.x, npc.z, 'cure');
      visual.wasSick = Boolean(npc.sick);
      if (visual.hadAmulet && !npc.hasAmulet && visual.placed) spawnBurst(npc.x, npc.z, 'amulet');
      visual.hadAmulet = Boolean(npc.hasAmulet);

      // Update attached 3D gear & status FX on the character.
      visual.bag.visible = Boolean(npc.hasBag);
      visual.amulet.visible = Boolean(npc.hasAmulet);
      if (visual.amulet.visible) {
        visual.amulet.rotation.y = elapsed * 2.2 + npc.id;
        visual.amulet.position.y = 0.98 + 0.05 * Math.sin(elapsed * 3.1 + npc.id);
      }
      visual.sickFx.visible = Boolean(npc.sick);
      if (visual.sickFx.visible) {
        const hf = visual.sickFx.userData.headFx;
        hf.rotation.y = elapsed * 3.0 + npc.id;
        hf.position.y = 2.3 + 0.09 * Math.sin(elapsed * 4.4 + npc.id);
        const gr = visual.sickFx.userData.groundRing;
        gr.scale.setScalar(0.9 + 0.18 * Math.sin(elapsed * 3.8 + npc.id));
      }
      const helping = Boolean(npc.task?.startsWith('assist:') || npc.task?.startsWith('clinic:'));
      visual.assistRing.visible = helping;
      if (helping) {
        const sc = 0.92 + 0.16 * Math.sin(elapsed * 6 + npc.id);
        visual.assistRing.scale.setScalar(sc);
      }
      if (npc.torch > 0) {
        if (!visual.torch) visual.torch = makeTorch();
        const h = npc.heading, t = visual.torch;
        t.visible = true;
        t.position.set(npc.x + Math.cos(h) * 0.25 - Math.sin(h) * 0.42, floor(npc.x,npc.z)+1.25, npc.z + Math.sin(h) * 0.25 + Math.cos(h) * 0.42);
        t.userData.flame.scale.set(1, 0.85 + 0.25 * Math.sin(elapsed * 13 + npc.id), 1);
      }
      const motion = state.finished ? 'idle' : npc.phase;
      const walking = motion === 'walk';
      const actuallyMoving = walking && (npc.moveSpeed === undefined || npc.moveSpeed > 0.35);
      const moveFactor = actuallyMoving ? Math.min(1, Math.max(0.35, (npc.moveSpeed ?? 3.6) / 3.4)) : 0;
      const working = motion === 'work';
      const resting = working && npc.task === 'eat_drink_rest';
      visual.cadence = ease(visual.cadence, actuallyMoving ? 6 + 3.2 * moveFactor : working ? 5 : 2, 7, dt);
      visual.phase += dt * visual.cadence;
      const cycle = Math.sin(visual.phase);
      const reach = Math.sin(visual.phase * 1.6);
      const limb = (name, offset) => {
        const joint = joints[name];
        if (joint) joint.rotation.z = ease(joint.rotation.z, rest[name] + offset, 11, dt);
      };

      if (visual.reactTimer > 0) {
        visual.reactTimer = Math.max(0, visual.reactTimer - dt);
        if (visual.reactTimer === 0) visual.reactKind = null;
      }
      if (visual.reactAnim > 0) visual.reactAnim = Math.max(0, visual.reactAnim - dt);
      const praiseHop = visual.reactKind === 'praise' && visual.reactAnim > 0
        ? Math.sin((1 - visual.reactAnim / 1.15) * Math.PI * 2) * 0.24 * (visual.reactAnim / 1.15)
        : 0;
      const praiseWave = visual.reactKind === 'praise' && visual.reactAnim > 0
        ? Math.sin((1 - visual.reactAnim / 1.15) * Math.PI) * 0.85
        : 0;
      const warnNod = visual.reactKind === 'warn' && visual.reactAnim > 0
        ? -Math.abs(Math.sin((1 - visual.reactAnim / 0.9) * Math.PI * 2)) * 0.26
        : 0;

      root.position.x = npc.x;
      root.position.z = npc.z;
      root.rotation.set(0, -npc.heading, 0);
      visual.placed = true;
      root.position.y = ease(root.position.y, floor(root.position.x,root.position.z)+0.08 + Math.max(0, praiseHop) + (actuallyMoving ? Math.abs(cycle) * 0.04 * moveFactor : working && !resting ? 0.008 * reach : 0), 12, dt);
      hitbox.position.set(root.position.x, root.position.y+1.25, root.position.z);
      if (joints.Chest) joints.Chest.position.y = ease(joints.Chest.position.y, actuallyMoving ? 0.13 * Math.abs(cycle) * moveFactor : 0.08 * cycle, 6, dt);
      limb('Chest', actuallyMoving ? -0.055 * moveFactor : working && !resting ? -0.085 : 0.012 * cycle);
      limb('Head', (actuallyMoving ? 0.025 * cycle * moveFactor : working ? -0.035 : 0.018 * cycle) + warnNod);
      limb('Leg Near', actuallyMoving ? 0.48 * cycle * moveFactor : working && !resting ? 0.055 * reach : 0);
      limb('Leg Far', actuallyMoving ? -0.48 * cycle * moveFactor : working && !resting ? -0.055 * reach : 0);
      limb('Knee Near', actuallyMoving ? -0.25 * Math.max(0, -cycle) * moveFactor : 0);
      limb('Knee Far', actuallyMoving ? -0.25 * Math.max(0, cycle) * moveFactor : 0);
      const workReach = working && !resting ? 0.48 + 0.13 * reach : 0;
      limb('Arm Far', (actuallyMoving ? 0.32 * cycle * moveFactor : workReach) + praiseWave);
      limb('Elbow Far', actuallyMoving ? 0.14 * Math.max(0, cycle) * moveFactor : working && !resting ? 0.2 : 0);
      if (visual.bucket && joints.Chest && joints['Arm Near'] && joints['Elbow Near']) {
        limb('Arm Near', 0);
        limb('Elbow Near', 0);
        visual.bucket.quaternion
          .copy(joints.Chest.quaternion)
          .multiply(joints['Arm Near'].quaternion)
          .multiply(joints['Elbow Near'].quaternion)
          .invert();
      } else {
        limb('Arm Near', (actuallyMoving ? -0.32 * cycle * moveFactor : working && !resting ? 0.24 - 0.1 * reach : 0) + praiseWave * 0.85);
        limb('Elbow Near', actuallyMoving ? 0.14 * Math.max(0, -cycle) * moveFactor : working && !resting ? 0.15 : 0);
      }
      if (visual.pouch) visual.pouch.rotation.z = ease(visual.pouch.rotation.z, actuallyMoving ? 0.07 * cycle * moveFactor : 0.015 * cycle, 7, dt);

      // Compact emotion / need bubble above head (only when reacting, urgent need, helping, or nearby cozy rest)
      const dCam = Math.hypot(npc.x - focus.x, npc.z - focus.z);
      const priorityNpc = npc.id === ownNpcId || (cameraTarget.mode === 'npc' && npc.id === cameraTarget.id);
      const maxMoodDist = priorityNpc ? 78 : 46;
      let mood = null;
      if (visual.reactTimer > 0 && visual.reactKind) mood = visual.reactKind;
      else if (npc.sick) mood = 'sick';
      else if ((npc.hunger ?? 100) < 26) mood = 'hungry';
      else if ((npc.thirst ?? 100) < 26) mood = 'thirsty';
      else if ((npc.warmth ?? 100) < 26) mood = 'cold';
      else if ((npc.energy ?? 100) < 22) mood = 'tired';
      else if (helping) mood = 'help';
      else if (resting && dCam < 30) mood = 'cozy';

      const hideInFpv = firstPerson && cameraTarget.mode === 'npc' && npc.id === cameraTarget.id;
      if (mood && !hideInFpv && dCam < maxMoodDist) {
        if (visual.moodKind !== mood) {
          visual.moodKind = mood;
          visual.moodSprite.material.map = getMoodTexture(mood);
          visual.moodSprite.material.needsUpdate = true;
        }
        visual.moodSprite.visible = true;
        const distFade = dCam > maxMoodDist - 12 ? Math.max(0, (maxMoodDist - dCam) / 12) : 1;
        const bob = Math.sin(elapsed * 3.4 + npc.id * 1.3) * 0.07;
        const reactBoost = visual.reactTimer > 0 ? 1.12 + 0.06 * Math.sin(elapsed * 7) : 1;
        visual.moodSprite.material.opacity = 0.94 * distFade;
        visual.moodSprite.scale.set(0.86 * reactBoost, 0.94 * reactBoost, 1);
        visual.moodSprite.position.set(root.position.x, root.position.y + 2.42 + bob, root.position.z);
      } else {
        visual.moodSprite.visible = false;
      }
    }

    // Active rescue & clinic healing links (glowing arc + target ring + rising sparkles)
    let usedLinks = 0;
    const npcById = new Map(state.npcs.map(n => [n.id, n]));
    for (const npc of state.npcs) {
      if (npc.dead || !npc.task) continue;
      let target = null;
      let isClinicLink = false;
      if (npc.task.startsWith('assist:')) {
        target = npcById.get(Number(npc.task.split(':')[1]));
      } else if (npc.task.startsWith('clinic:')) {
        const reqId = Number(npc.task.split(':')[1]);
        const req = (state.clinicRequests || []).find(r => r.id === reqId);
        if (req) target = npcById.get(req.patientId);
        isClinicLink = true;
      }
      if (!target || target.dead) continue;
      const link = getAssistLink(usedLinks++);
      const col = isClinicLink ? 0x3ef0b8 : 0xffcc55;
      link.lineMat.color.setHex(col);
      link.ringMat.color.setHex(col);
      link.sparkMat.color.setHex(isClinicLink ? 0x9cfce0 : 0xffe896);
      link.ring.visible = true;
      link.ring.position.set(target.x, floor(target.x,target.z)+.14, target.z);
      link.ring.scale.setScalar(0.9 + 0.18 * Math.sin(elapsed * 6.5));
      const d = Math.hypot(target.x - npc.x, target.z - npc.z);
      link.line.visible = d < 28;
      if (link.line.visible) {
        const arr = link.lineGeo.attributes.position.array;
        const arch = Math.min(3.2, 0.8 + d * 0.12);
        for (let k = 0; k < 8; k++) {
          const t = k / 7;
          arr[k * 3] = npc.x + (target.x - npc.x) * t;
          arr[k * 3 + 1] = 1.15 + Math.sin(t * Math.PI) * arch + floor(npc.x,npc.z)*(1-t)+floor(target.x,target.z)*t;
          arr[k * 3 + 2] = npc.z + (target.z - npc.z) * t;
        }
        link.lineGeo.attributes.position.needsUpdate = true;
      }
      const showSparks = isClinicLink ? d < 5 : d < 6;
      for (let k = 0; k < link.sparks.length; k++) {
        const sp = link.sparks[k];
        sp.visible = showSparks;
        if (!showSparks) continue;
        const t = (elapsed * 0.9 + k / link.sparks.length) % 1;
        const a = elapsed * 3.2 + k * (Math.PI / 2);
        sp.position.set(target.x + Math.cos(a) * 0.65, floor(target.x,target.z)+0.4+t*2.1, target.z + Math.sin(a) * 0.65);
        sp.rotation.y = elapsed * 5 + k;
        sp.scale.setScalar(1.1 - t * 0.6);
      }
    }
    for (let i = usedLinks; i < linkPool.length; i++) {
      linkPool[i].line.visible = false;
      linkPool[i].ring.visible = false;
      for (const sp of linkPool[i].sparks) sp.visible = false;
    }

    // One-shot shockwave bursts (rescue / cure / amulet shatter)
    for (const b of burstPool) {
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.duration) { b.active = false; b.g.visible = false; continue; }
      const t = b.age / b.duration;
      const fade = 1 - t;
      b.ring.scale.setScalar(0.8 + t * 3.8);
      b.ringMat.opacity = fade * 0.88;
      b.pillar.scale.set(0.8 + t * 0.7, 0.7 + t * 0.6, 0.8 + t * 0.7);
      b.pillarMat.opacity = fade * fade * 0.55;
      for (let k = 0; k < b.orbs.length; k++) {
        const a = (k / b.orbs.length) * Math.PI * 2 + t * 3.5;
        const r = 0.5 + t * 1.4;
        b.orbs[k].position.set(Math.cos(a) * r, 0.35 + t * 2.7, Math.sin(a) * r);
        b.orbs[k].scale.setScalar(1.2 * fade);
      }
    }

    // Pooled 3D floating text popups
    for (const p of popupPool) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.duration) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const hidePop = firstPerson && cameraTarget.mode === 'npc' && p.npcId != null && p.npcId === cameraTarget.id;
      p.sprite.visible = !hidePop;
      if (hidePop) continue;
      if (p.npcId != null) {
        const v = visuals.get(p.npcId);
        if (v && v.root.visible) {
          p.x = v.root.position.x;
          p.z = v.root.position.z;
        }
      }
      const t = p.age / p.duration;
      const easeOut = 1 - (1 - t) * (1 - t);
      const popIn = t < 0.12 ? 0.58 + (t / 0.12) * 0.5 : t < 0.22 ? 1.08 - ((t - 0.12) / 0.1) * 0.08 : 1;
      const fade = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
      p.mat.opacity = fade;
      p.sprite.scale.set(p.baseW * popIn, p.baseH * popIn, 1);
      p.sprite.position.set(p.x, floor(p.x, p.z) + p.baseY + p.stackY + easeOut * 1.55, p.z);
    }

    // ❄️ Winter snowfall, 🤒 Plague miasma spores, 🌧 Flood/Storm rain
    const isWinter = isDisasterActive(state, 'winter');
    const preWinter = !isWinter && Boolean(state.disasters?.forecast?.winter);
    const isWildfire = isDisasterActive(state, 'wildfire');
    const isPlague = isDisasterActive(state, 'plague');
    const prePlague = !isPlague && Boolean(state.disasters?.forecast?.plague);
    const isFlood = isDisasterActive(state, 'flood');
    snowPoints.visible = isWinter || preWinter;
    if (snowPoints.visible) {
      snowMat.opacity = isWinter ? 0.86 : 0.35;
      snowMat.size = isWinter ? 0.42 : 0.28;
      const fallSpeed = isWinter ? 5.6 : 2.8;
      const half = SNOW_SPAN / 2;
      for (let i = 0; i < SNOW_COUNT; i++) {
        const ix = i * 3;
        snowPos[ix] += Math.sin(elapsed * 0.9 + snowSeed[i]) * dt * (isWinter ? 2.4 : 1.0);
        snowPos[ix + 1] -= fallSpeed * dt;
        snowPos[ix + 2] += Math.cos(elapsed * 0.7 + snowSeed[i]) * dt * 1.2;
        if (snowPos[ix + 1] < 0) snowPos[ix + 1] += SNOW_TOP;
        // Wrap around camera focus so snow always surrounds wherever you look!
        const dx = snowPos[ix] - focus.x;
        const dz = snowPos[ix + 2] - focus.z;
        if (dx > half) snowPos[ix] -= SNOW_SPAN; else if (dx < -half) snowPos[ix] += SNOW_SPAN;
        if (dz > half) snowPos[ix + 2] -= SNOW_SPAN; else if (dz < -half) snowPos[ix + 2] += SNOW_SPAN;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }

    sporePoints.visible = isPlague || prePlague;
    if (sporePoints.visible) {
      sporeMat.opacity = isPlague ? 0.72 + 0.18 * Math.sin(elapsed * 2.4) : 0.32;
      sporeMat.size = isPlague ? 0.56 : 0.36;
      const half = SPORE_SPAN / 2;
      for (let i = 0; i < SPORE_COUNT; i++) {
        const ix = i * 3;
        sporePos[ix] += Math.sin(elapsed * 1.1 + sporeSeed[i]) * dt * 1.5;
        sporePos[ix + 1] += dt * (0.65 + 0.35 * Math.sin(sporeSeed[i]));
        sporePos[ix + 2] += Math.cos(elapsed * 0.9 + sporeSeed[i]) * dt * 1.5;
        if (sporePos[ix + 1] > SPORE_TOP) sporePos[ix + 1] = 0.3;
        const dx = sporePos[ix] - focus.x;
        const dz = sporePos[ix + 2] - focus.z;
        if (dx > half) sporePos[ix] -= SPORE_SPAN; else if (dx < -half) sporePos[ix] += SPORE_SPAN;
        if (dz > half) sporePos[ix + 2] -= SPORE_SPAN; else if (dz < -half) sporePos[ix + 2] += SPORE_SPAN;
      }
      sporeGeo.attributes.position.needsUpdate = true;
    }

    rainLines.visible = isStorm || isFlood;
    if (rainLines.visible) {
      rainMat.opacity = isStorm ? 0.52 : 0.38;
      const half = RAIN_SPAN / 2;
      const slantX = isStorm ? 0.55 : 0.25;
      for (let i = 0; i < RAIN_COUNT; i++) {
        const d = rainDrops[i];
        d.x += slantX * d.spd * dt * 0.25;
        d.y -= d.spd * dt;
        if (d.y < 0) d.y += RAIN_TOP;
        const dx = d.x - focus.x;
        const dz = d.z - focus.z;
        if (dx > half) d.x -= RAIN_SPAN; else if (dx < -half) d.x += RAIN_SPAN;
        if (dz > half) d.z -= RAIN_SPAN; else if (dz < -half) d.z += RAIN_SPAN;
        const k = i * 6;
        rainPos[k] = d.x; rainPos[k + 1] = d.y; rainPos[k + 2] = d.z;
        rainPos[k + 3] = d.x - slantX; rainPos[k + 4] = d.y + 1.35; rainPos[k + 5] = d.z;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    const preWildfire = !isWildfire && Boolean(state.disasters?.forecast?.wildfire);
    emberPoints.visible = isWildfire || preWildfire;
    if (emberPoints.visible) {
      const wfId = state.disasters?.active?.wildfire?.zone || state.disasters?.forecast?.wildfire?.zone;
      const center = wfZoneCenters[wfId] || { x: focus.x, z: focus.z };
      emberMat.opacity = isWildfire ? 0.8 + 0.18 * Math.sin(elapsed * 8) : 0.38;
      emberMat.size = isWildfire ? 0.48 : 0.3;
      const half = EMBER_SPAN / 2;
      const rise = isWildfire ? 3.4 : 1.4;
      for (let i = 0; i < EMBER_COUNT; i++) {
        const ix = i * 3;
        emberPos[ix] += (1.6 + Math.sin(elapsed * 2.1 + emberSeed[i]) * 1.8) * dt;
        emberPos[ix + 1] += (rise + Math.sin(emberSeed[i] * 3) * 1.1) * dt;
        emberPos[ix + 2] += (0.8 + Math.cos(elapsed * 1.7 + emberSeed[i]) * 1.4) * dt;
        if (emberPos[ix + 1] > EMBER_TOP) emberPos[ix + 1] = 0.25;
        const dx = emberPos[ix] - center.x;
        const dz = emberPos[ix + 2] - center.z;
        if (dx > half) emberPos[ix] -= EMBER_SPAN; else if (dx < -half) emberPos[ix] += EMBER_SPAN;
        if (dz > half) emberPos[ix + 2] -= EMBER_SPAN; else if (dz < -half) emberPos[ix + 2] += EMBER_SPAN;
      }
      emberGeo.attributes.position.needsUpdate = true;
      if (isWildfire) {
        wildfireLight.position.set(center.x, floor(center.x,center.z)+7.5+Math.sin(elapsed * 6) * 0.6, center.z);
        wildfireLight.intensity = 18 + 6 * Math.sin(elapsed * 11) + 3 * Math.cos(elapsed * 19);
      } else {
        wildfireLight.intensity = 0;
      }
    } else {
      wildfireLight.intensity = 0;
    }

    // Wolves
    for (const w of state.wolves || []) {
      let v = wolves.get(w.id);
      if (!v) { v = makeWolf(w.id); wolves.set(w.id, v); }
      const den = WOLF_DENS[w.den] || WOLF_DENS[0];
      v.root.visible = w.mode !== 'den' || Math.hypot(w.x - den.x, w.z - den.z) > 1.5;
      if (!v.root.visible) { v.root.position.y = -60; continue; }
      v.root.position.set(w.x, floor(w.x,w.z), w.z);
      v.root.rotation.set(0, -w.heading, 0);
      const speed = w.moveSpeed || 0;
      v.phase += dt * (speed > 0.1 ? 3 + speed * 2.2 : 1.2);
      const swing = speed > 0.1 ? Math.sin(v.phase) * Math.min(0.75, 0.25 + speed * 0.12) : 0;
      v.legs.forEach((leg, i) => { leg.rotation.z = (i === 0 || i === 3 ? 1 : -1) * swing; });
      v.head.position.y = 0.9 + (speed > 0.1 ? 0.03 * Math.sin(v.phase * 2) : 0.02 * Math.sin(elapsed * 1.5));
      v.tail.rotation.z = 0.55 + (speed > 3 ? -0.35 : 0.12 * Math.sin(elapsed * 3 + w.id));
    }

    // Camera follow / free-pan target & lock ring
    const lockedId = cameraTarget.mode === 'npc' ? cameraTarget.id : null;
    const lockedNpc = lockedId != null ? state.npcs.find(n => n.id === lockedId) || null : null;
    if (firstPerson && (!lockedNpc || lockedNpc.dead)) {
      firstPerson = false;
      options?.onFirstPersonChange?.(false);
    }
    const activeFpv = Boolean(firstPerson && lockedNpc && !lockedNpc.dead);

    const ownVisual = ownNpcId != null ? visuals.get(ownNpcId) : null;
    ownRing.visible = Boolean(ownVisual) && !(activeFpv && ownNpcId === lockedId);
    if (ownVisual && ownRing.visible) ownRing.position.set(ownVisual.root.position.x, ownVisual.root.position.y+.085, ownVisual.root.position.z);

    const lockedVisual = lockedId != null ? visuals.get(lockedId) : null;
    if (lockedNpc) {
      const follow = 1 - Math.exp(-(activeFpv ? 14 : 8) * Math.max(0, dt));
      if (snapNextFrame) {
        focus.set(lockedNpc.x, floor(lockedNpc.x, lockedNpc.z) + 1.45, lockedNpc.z);
        snapNextFrame = false;
      } else {
        focus.x += (lockedNpc.x - focus.x) * follow;
        focus.z += (lockedNpc.z - focus.z) * follow;
        focus.y += (floor(focus.x,focus.z)+1.45 - focus.y) * follow;
      }
      selectRing.visible = !activeFpv;
      if (selectRing.visible) {
        selectRing.position.set(lockedVisual ? lockedVisual.root.position.x : lockedNpc.x, floor(lockedNpc.x,lockedNpc.z)+0.09, lockedVisual ? lockedVisual.root.position.z : lockedNpc.z);
        selectRing.material.opacity = 0.7 + 0.25 * Math.sin(elapsed * 4.5);
      }
    } else {
      selectRing.visible = false;
      if (biomeFlyGoal) {
        const follow = 1 - Math.exp(-7 * Math.max(0, dt));
        focus.x += (biomeFlyGoal.x - focus.x) * follow;
        focus.z += (biomeFlyGoal.z - focus.z) * follow;
        focus.y += (floor(focus.x,focus.z)+1.45 - focus.y) * follow;
        if (Math.hypot(biomeFlyGoal.x - focus.x, biomeFlyGoal.z - focus.z) < 0.25) biomeFlyGoal = null;
      }
      snapNextFrame = false;
    }

    const desiredFov = activeFpv ? fpTargetFov : 38;
    const desiredNear = activeFpv ? 0.1 : 0.2;
    fpCurrentFov = ease(fpCurrentFov, desiredFov, 10, dt);
    if (Math.abs(camera.fov - fpCurrentFov) > 0.05 || camera.near !== desiredNear) {
      camera.fov = Math.abs(fpCurrentFov - desiredFov) < 0.08 ? desiredFov : fpCurrentFov;
      camera.near = desiredNear;
      camera.updateProjectionMatrix();
    }

    let fpTorchLightActive = false;
    if (activeFpv) {
      // Hide own character mesh / hitbox / world torch so the camera sees cleanly out from eye level.
      if (lockedVisual) {
        lockedVisual.root.visible = false;
        lockedVisual.hitbox.position.y = -60;
        if (lockedVisual.torch) lockedVisual.torch.visible = false;
      }
      const motion = state.finished ? 'idle' : lockedNpc.phase;
      const walking = motion === 'walk' && (lockedNpc.moveSpeed === undefined || lockedNpc.moveSpeed > 0.35);
      const moveFactor = walking ? Math.min(1, Math.max(0.35, (lockedNpc.moveSpeed ?? 3.6) / 3.4)) : 0;
      const resting = motion === 'work' && lockedNpc.task === 'eat_drink_rest';
      const npcFloor = floor(lockedNpc.x, lockedNpc.z);
      const targetEyeY = npcFloor + (resting ? 1.32 : 1.68);
      if (fpSnapHeading) {
        fpEyeY = targetEyeY;
      } else {
        fpEyeY = ease(fpEyeY, targetEyeY, 7, dt);
      }

      const hasLook = Number.isFinite(lockedNpc.lookX) && Number.isFinite(lockedNpc.lookZ);
      const lookDx = hasLook ? lockedNpc.lookX - lockedNpc.x : 0;
      const lookDz = hasLook ? lockedNpc.lookZ - lockedNpc.z : 0;
      const lookDist = hasLook ? Math.hypot(lookDx, lookDz) : 0;
      const useLookPoint = hasLook && lookDist > 0.6;
      const targetHeading = useLookPoint ? Math.atan2(lookDz, lookDx) : lockedNpc.heading;

      let desiredPitch = -0.05;
      if (motion === 'work' && useLookPoint) {
        const lookFloor = floor(lockedNpc.lookX, lockedNpc.lookZ);
        const maxWorkPitch = lookFloor > npcFloor + 0.25 ? 0.18 : -0.05;
        desiredPitch = Math.max(-0.45, Math.min(maxWorkPitch, Math.atan2((lookFloor + 0.6) - fpEyeY, lookDist)));
      } else if (valley && useLookPoint) {
        const lookFloor = floor(lockedNpc.lookX, lockedNpc.lookZ);
        desiredPitch = Math.max(-0.32, Math.min(0.22, Math.atan2((lookFloor + 1.45) - (npcFloor + 1.68), lookDist)));
      }
      fpDesiredPitch = desiredPitch;

      if (fpSnapHeading) {
        fpBaseHeading = targetHeading;
        fpLookPitch = desiredPitch;
        fpSnapHeading = false;
      } else {
        fpBaseHeading = easeAngle(fpBaseHeading, targetHeading, 6.5, dt);
      }

      if (dragging) {
        fpAutoReturnDelay = Math.max(fpAutoReturnDelay, 0.25);
      } else if (fpAutoReturnDelay > 0) {
        fpAutoReturnDelay = Math.max(0, fpAutoReturnDelay - dt);
      } else {
        if (Math.abs(fpLookYaw) > 0.0005) {
          fpLookYaw = Math.atan2(Math.sin(fpLookYaw), Math.cos(fpLookYaw));
          fpLookYaw = ease(fpLookYaw, 0, 2.5, dt);
          if (Math.abs(fpLookYaw) < 0.001) fpLookYaw = 0;
        } else {
          fpLookYaw = 0;
        }
        const pitchRate = fpUserLooked ? 2.5 : 4.2;
        fpLookPitch = ease(fpLookPitch, desiredPitch, pitchRate, dt);
        if (fpUserLooked && fpLookYaw === 0 && Math.abs(fpLookPitch - desiredPitch) < 0.008) {
          fpUserLooked = false;
        }
      }

      const lookHeading = fpBaseHeading + fpLookYaw;
      const fx = Math.cos(lookHeading);
      const fz = Math.sin(lookHeading);
      const rx = -fz;
      const rz = fx;
      const stepPhase = lockedVisual ? lockedVisual.phase : elapsed * 6;
      const bobY = reduceMotion ? 0 : (walking ? Math.abs(Math.sin(stepPhase)) * 0.062 * moveFactor : Math.sin(elapsed * 1.9) * 0.012);
      const bobSide = reduceMotion ? 0 : (walking ? Math.cos(stepPhase) * 0.026 * moveFactor : 0);

      camera.position.set(
        focus.x + Math.cos(fpBaseHeading) * 0.14 + rx * bobSide,
        fpEyeY + bobY,
        focus.z + Math.sin(fpBaseHeading) * 0.14 + rz * bobSide
      );
      const cosP = Math.cos(fpLookPitch);
      const sinP = Math.sin(fpLookPitch);
      fpLookTarget.set(
        camera.position.x + fx * cosP * 10,
        camera.position.y + sinP * 10,
        camera.position.z + fz * cosP * 10
      );
      camera.lookAt(fpLookTarget);

      // Held torch view-model: automatically raised at dusk/night or whenever the character carries a torch.
      const wantTorch = lockedNpc.torch > 0 || daylight < 0.48;
      fpTorchLift = ease(fpTorchLift, wantTorch ? 1 : 0, 7, dt);
      fpvTorch.visible = fpTorchLift > 0.02;
      if (fpvTorch.visible) {
        const swayX = reduceMotion ? 0 : (walking ? Math.cos(stepPhase) * 0.018 * moveFactor : Math.sin(elapsed * 1.6) * 0.004);
        const swayY = reduceMotion ? 0 : (walking ? Math.abs(Math.sin(stepPhase)) * 0.024 * moveFactor : Math.cos(elapsed * 1.9) * 0.005);
        const drop = (1 - fpTorchLift) * 0.42;
        fpvTorch.position.set(0.32 + swayX, -0.34 - drop + swayY, -0.56);
        fpvTorch.rotation.set(0.16 + drop * 0.8, 0.1, 0.18 + swayX * 1.4);
        const flamePulse = reduceMotion ? 1 : (0.9 + 0.22 * Math.sin(elapsed * 14) + 0.1 * Math.cos(elapsed * 23));
        fpvFlameOuter.scale.set(0.95 + 0.08 * Math.sin(elapsed * 17), flamePulse, 0.95 + 0.08 * Math.cos(elapsed * 15));
        fpvFlameInner.scale.set(1, 0.9 + 0.18 * Math.cos(elapsed * 19), 1);
        fpvHalo.scale.setScalar(0.92 + 0.14 * flamePulse);
        for (let k = 0; k < fpvEmbers.length; k++) {
          const em = fpvEmbers[k];
          const t = (elapsed * 1.25 + em.userData.seed) % 1;
          em.position.set(
            Math.sin(t * 7 + em.userData.seed) * 0.032,
            0.22 + t * 0.24,
            Math.cos(t * 6 + em.userData.seed) * 0.028
          );
          em.scale.setScalar((1 - t) * 1.1);
        }
        camera.updateMatrixWorld(true);
        fpvFlameOuter.getWorldPosition(fpTorchWorld);
        fpTorchLightActive = fpTorchLift > 0.25;
      }
    } else {
      fpvTorch.visible = false;
      fpTorchLift = 0;
      camDist = ease(camDist, dist, 8, dt);
      const r = camDist * Math.max(1, 1.54 / camera.aspect);
      camera.position.set(
        focus.x + r * Math.cos(pitch) * Math.sin(yaw),
        focus.y + r * Math.sin(pitch),
        focus.z + r * Math.cos(pitch) * Math.cos(yaw)
      );
      camera.lookAt(focus);
    }

    // Sun, atmosphere & 2-light local PointLight pool
    sun.position.set(focus.x + 42 * Math.cos(angle), 46 * Math.max(0.22, Math.sin(angle)), focus.z - 9);
    sun.target.position.set(focus.x, 0, focus.z);
    const preStorm = forecast?.type === 'storm' ? pre : 0;
    const preFog = forecast?.type === 'fog' ? pre : 0;
    const preDry = forecast?.type === 'drought' ? pre : 0;
    sun.intensity = (0.55 + 2.35 * daylight) * (isStorm ? 0.45 : isFog ? 0.75 : isFlood ? 0.72 : isPlague ? 0.78 : isWinter ? 0.82 : 1) * (1 - 0.35 * preStorm);
    sky.intensity = (0.38 + 0.75 * daylight) * (isStorm ? 0.55 : isFog ? 0.8 : isFlood ? 0.78 : isWinter ? 1.05 : 1) * (1 - 0.25 * preStorm);
    if (isWinter) sun.color.setRGB(0.84, 0.93, 1.0);
    else if (isWildfire) sun.color.setRGB(1.0, 0.78, 0.54);
    else if (isPlague) sun.color.setRGB(0.82, 0.98, 0.72);
    else if (isFlood) sun.color.setRGB(0.82, 0.9, 0.96);
    else sun.color.setRGB(1, 0.898 - 0.1 * preDry, 0.729 - 0.22 * preDry);
    orb.position.set(115 * Math.cos(angle), 110 * Math.sin(angle), -25);
    orb.visible = daylight > 0.05;

    for (const ofire of valleyOutpostFires) {
      ofire.flame.visible = !isStorm;
      if (!isStorm) ofire.flame.scale.set(1, 0.85 + 0.25 * Math.sin(elapsed * 11 + ofire.seed), 1);
    }
    for (const hf of valleyHamletFires) {
      const lit = !isStorm;
      hf.flame.visible = lit;
      hf.core.visible = lit;
      hf.embers.visible = lit;
      hf.halo.visible = lit;
      if (lit) {
        const s = hf.seed;
        const fy = 0.84 + 0.24 * Math.sin(elapsed * 11 + s) + 0.08 * Math.cos(elapsed * 17 + s);
        const fx = 0.94 + 0.08 * Math.sin(elapsed * 9 + s);
        hf.flame.scale.set(fx, fy, fx);
        hf.core.scale.set(0.92 + 0.1 * Math.cos(elapsed * 13 + s), 0.85 + 0.28 * Math.sin(elapsed * 14 + s + 1), 0.92 + 0.1 * Math.cos(elapsed * 13 + s));
        const nightBoost = 0.22 + 0.62 * (1 - daylight);
        hf.haloMat.opacity = nightBoost * (0.9 + 0.1 * Math.sin(elapsed * 8 + s));
        const hs = (2.1 + 1.15 * (1 - daylight)) * (0.96 + 0.05 * Math.sin(elapsed * 7 + s));
        hf.halo.scale.set(hs, hs, 1);
      }
    }

    const flicker = 1 + 0.15 * Math.sin(elapsed * 9) + 0.07 * Math.sin(elapsed * 15);
    let b0 = null,
      b0d = Infinity,
      b1 = null,
      b1d = Infinity;
    for (let i = 0; i < LIGHT_INVENTORY.length; i++) {
      const e = LIGHT_INVENTORY[i];
      e.intensity = (e.extinguishInStorm && isStorm)
        ? 0
        : e.id === 'camp_fire'
          ? e.baseIntensity * flicker
          : e.baseIntensity * (0.4 + 0.8 * (1 - daylight) + (isStorm ? 0.4 : 0)) * flicker;
      e.light = null;
      if (e.intensity <= 0) continue;
      const dx = e.x - focus.x;
      const dz = e.z - focus.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < b0d) {
        b1 = b0;
        b1d = b0d;
        b0 = e;
        b0d = d2;
      } else if (d2 < b1d) {
        b1 = e;
        b1d = d2;
      }
    }
    const chosen = [b0, b1];
    for (let k = 0; k < LIGHT_POOL_SIZE; k++) {
      const slot = lightPool[k];
      if (k === 1 && fpTorchLightActive) {
        slot.position.copy(fpTorchWorld);
        slot.color.setHex(0xff9c3b);
        slot.distance = 14;
        slot.intensity = (lockedNpc.torch > 0 ? 15 : 11) * fpTorchLift * flicker;
        continue;
      }
      const src = chosen[k];
      if (src) {
        slot.position.set(src.x, src.y, src.z);
        slot.color.setHex(src.color);
        slot.distance = src.range;
        slot.intensity = src.intensity;
        src.light = slot;
      } else {
        slot.intensity = 0;
      }
    }

    if (backdropMat) backdropMat.color.setScalar(0.28 + 0.72 * daylight);
    scene.fog.near = isFog ? 30 : isStorm ? 45 : isPlague ? 38 : isFlood ? 48 : isWinter ? 48 : 95 - 45 * preFog - 25 * preStorm;
    scene.fog.far = isFog ? 95 : isStorm ? 130 : isPlague ? 128 : isFlood ? 145 : isWinter ? 155 : 245 - 90 * preFog - 60 * preStorm;
    const gloom = isStorm ? 1 : 1 - 0.3 * preStorm;
    let fr = (0.12 + 0.55 * daylight) * (isStorm ? 0.55 : gloom) * (1 + 0.08 * preDry);
    let fg = (0.15 + 0.52 * daylight) * (isStorm ? 0.58 : gloom);
    let fb = (0.18 + 0.48 * daylight) * (isStorm ? 0.65 : gloom) * (1 - 0.12 * preDry);
    if (isWinter) { fr = fr * 0.88 + 0.14; fg = fg * 0.94 + 0.16; fb = Math.min(1, fb * 1.12 + 0.2); }
    else if (isWildfire) { fr = Math.min(1, fr * 1.15 + 0.06); fg *= 0.92; fb *= 0.82; }
    else if (isPlague) { fr = fr * 0.66 + 0.04; fg = Math.min(1, fg * 1.16 + 0.14); fb = fb * 0.68 + 0.04; }
    else if (isFlood) { fr *= 0.76; fg *= 0.84; fb = Math.min(1, fb * 0.98 + 0.06); }
    scene.fog.color.setRGB(fr, fg, fb);
    scene.background.copy(scene.fog.color);

    renderer.render(scene, camera);
  }

  const raycaster = new T.Raycaster();
  const pointerNdc = new T.Vector2();

  /** Returns the id (userData[key]) of what is under the pointer, or -1. */
  function pickNpcAt(clientX, clientY, targets = pickTargets, key = 'npcId') {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(targets, true);
    for (let i = 0; i < hits.length; i++) {
      let obj = hits[i].object;
      while (obj) {
        if (typeof obj.userData?.[key] === 'number') return obj.userData[key];
        obj = obj.parent;
      }
    }
    return -1;
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (dragging?.id === event.pointerId && (event.buttons & 1)) {
      const dx = event.clientX - dragging.x;
      const dy = event.clientY - dragging.y;
      if (firstPerson) {
        fpLookYaw -= dx * 0.0055;
        fpLookPitch = Math.max(-0.68, Math.min(0.58, fpLookPitch + dy * 0.0045));
        fpAutoReturnDelay = 1.5;
        fpUserLooked = true;
      } else {
        yaw -= dx * 0.006;
        pitch = Math.max(0.13, Math.min(1.43, pitch + dy * 0.004));
      }
      dragging.x = event.clientX;
      dragging.y = event.clientY;
      if (!dragging.notified && Math.hypot(event.clientX - dragging.startX, event.clientY - dragging.startY) >= 8) {
        dragging.notified = true;
        options?.onCameraInteract?.('rotate');
      }
      options?.onHover?.(null);
    } else if (!(event.buttons & 1)) {
      // Hover: characters show their name; wolves show a warning.
      const id = pickNpcAt(event.clientX, event.clientY, hitTargets);
      const wolfId = id < 0 ? pickNpcAt(event.clientX, event.clientY, wolfHits, 'wolfId') : -1;
      const info = id >= 0 ? { kind: 'npc', id } : wolfId >= 0 ? { kind: 'wolf', id: wolfId } : null;
      canvas.style.cursor = id >= 0 && (options?.canSelect?.(id) ?? true) ? 'pointer' : 'grab';
      options?.onHover?.(info, event.clientX, event.clientY);
    }
  });
  canvas.addEventListener('dblclick', () => {
    if (firstPerson) recenterFirstPerson();
  });
  canvas.addEventListener('pointerleave', () => options?.onHover?.(null));
  canvas.addEventListener('pointerup', event => {
    if (dragging?.id !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - dragging.startX, event.clientY - dragging.startY);
    dragging = null;
    if (moved < 6) {
      const id = pickNpcAt(event.clientX, event.clientY, pickTargets);
      if (id >= 0) options?.onSelectNpc?.(id);
    }
  });
  canvas.addEventListener('pointercancel', event => {
    if (dragging?.id === event.pointerId) dragging = null;
  });
  canvas.addEventListener('lostpointercapture', () => {
    dragging = null;
  });
  canvas.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      changeZoom(Math.exp(Math.sign(event.deltaY) * 0.13));
    },
    { passive: false }
  );

  function changeZoom(ratio) {
    options?.onCameraInteract?.('zoom');
    if (firstPerson) {
      fpTargetFov = Math.max(52, Math.min(82, fpTargetFov * ratio));
      return;
    }
    dist = Math.max(8, Math.min(145, dist * ratio));
  }

  function setYaw(newYaw) {
    yaw = newYaw;
  }

  function getStats() {
    return {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      programs: renderer.info.programs?.length || 0,
      dpr: currentDpr,
    };
  }

  new ResizeObserver(() => {
    needsResize = true;
    resize();
  }).observe(canvas);
  resize();
  return {
    render,
    changeZoom,
    setCameraTarget,
    setFirstPerson,
    isFirstPerson: () => firstPerson,
    turnFirstPerson,
    recenterFirstPerson,
    panCamera,
    getFocus: () => ({ x: focus.x, z: focus.z }),
    getView: () => {
      const heading = fpBaseHeading + fpLookYaw;
      return firstPerson
        ? { x: focus.x, z: focus.z, yaw: cameraYawForHeading(heading), heading, dist: 1, firstPerson: true }
        : { x: focus.x, z: focus.z, yaw, dist: camDist, firstPerson: false };
    },
    setOwnNpc: id => { ownNpcId = id; },
    spawnPopup,
    triggerReaction,
    getCameraTarget: () => ({ ...cameraTarget }),
    setYaw,
    getStats,
    /** Puts the camera at a given spot / distance / angle (used for map overview shots). */
    setView: v => {
      cameraTarget = { mode: 'free' }; biomeFlyGoal = null; exitFirstPerson();
      if (Number.isFinite(v.x)) focus.x = v.x;
      if (Number.isFinite(v.z)) focus.z = v.z;
      if (Number.isFinite(v.dist)) dist = camDist = v.dist;
      if (Number.isFinite(v.pitch)) pitch = v.pitch;
      if (Number.isFinite(v.yaw)) yaw = v.yaw;
      snapNextFrame = true;
    },
  };
}
