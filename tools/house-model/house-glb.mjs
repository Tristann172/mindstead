import * as THREE from '../../client/vendor/three/three.module.js';
import { writer } from './glb-writer.mjs';

export function createHouseGlb(id) {
  const box = new THREE.BoxGeometry();
  const doc = {
    asset: { version: '2.0', generator: 'Mindstead' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: id, children: [] }],
    meshes: [], materials: [
      { name: 'Wood, plaster, stone and slate', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.87 } },
      { name: 'Lake glass', alphaMode: 'BLEND', doubleSided: true,
        pbrMetallicRoughness: { baseColorFactor: [0.3, 0.54, 0.67, 0.24], metallicFactor: 0, roughnessFactor: 0.16 } },
    ],
    buffers: [{}], bufferViews: [], accessors: [],
  };
  const glb = writer(doc);
  let solid;
  let glass;
  function batch() { return { positions: [], normals: [], colors: [], indices: [] }; }
  function geometry(geo, center, hex, { size = [1, 1, 1], pitch = 0, yaw = 0, material = 0, rotation } = {}) {
    const target = material ? glass : solid;
    const color = new THREE.Color(hex).toArray();
    const pos = geo.attributes.position;
    const normal = geo.attributes.normal;
    const scale = new THREE.Vector3(...size);
    const orientation = rotation ?? new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    const point = new THREE.Vector3();
    const origin = new THREE.Vector3(...center);
    const first = target.positions.length / 3;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).multiply(scale).applyQuaternion(orientation).add(origin);
      target.positions.push(...point.toArray());
      point.fromBufferAttribute(normal, i).divide(scale).applyQuaternion(orientation).normalize();
      target.normals.push(...point.toArray());
      if (!material) target.colors.push(...color);
    }
    if (geo.index) for (const index of geo.index.array) target.indices.push(first + index);
    else for (let i = 0; i < pos.count; i++) target.indices.push(first + i);
  }
  function block(center, size, color, pitch = 0) {
    geometry(box, center, color, { size, pitch });
  }
  function section(name, build, translation) {
    solid = batch();
    glass = batch();
    build();
    const primitives = [];
    for (const [material, data] of [solid, glass].entries()) {
      if (!data.indices.length) continue;
      const attributes = {
        POSITION: glb.accessor(Float32Array.from(data.positions), 'VEC3', true),
        NORMAL: glb.accessor(Float32Array.from(data.normals), 'VEC3'),
      };
      if (!material) attributes.COLOR_0 = glb.accessor(Float32Array.from(data.colors), 'VEC3');
      const Indices = data.positions.length / 3 > 65535 ? Uint32Array : Uint16Array;
      primitives.push({ attributes, indices: glb.accessor(Indices.from(data.indices), 'SCALAR'), material });
    }
    doc.nodes[0].children.push(doc.nodes.length);
    doc.nodes.push({ name, translation, mesh: doc.meshes.push({ primitives }) - 1 });
  }
  function polygon(points, Shape = THREE.Shape) {
    return new Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  }
  function extrude(shape, center, color, depth, yaw = 0) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 20 });
    geometry(geo, center, color, { yaw });
  }
  function rectangle(left, low, right, high, Shape) {
    return polygon([[left, low], [right, low], [right, high], [left, high]], Shape);
  }

  return { block, geometry, section, polygon, extrude, rectangle, save: glb.save };
}
