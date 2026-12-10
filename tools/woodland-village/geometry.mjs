import * as T from '../../client/vendor/three/three.module.js';

export const C = {
  plaster: 0xe1c59b, pale: 0xebd3ae, oak: 0x513423, wood: 0x805234,
  edge: 0xa4754a, roof: 0xa7553d, darkRoof: 0x794431, green: 0x426252,
  stone: [0x777b77, 0x8c8c81, 0x969182, 0x666d6b, 0xa09a88],
  iron: 0x363a37, gold: 0xc09252, pane: 0x513e34, glow: 0xe4a758,
};
export const boxGeo = new T.BoxGeometry();
export const rockGeo = new T.DodecahedronGeometry(1);
export const cylinder = new T.CylinderGeometry(1, 1, 1, 10);
export const cone = new T.CylinderGeometry(0, 1, 1, 8);
const position = new T.Vector3(), normal = new T.Vector3(), color = new T.Color();

export function group(name, x = 0, y = 0, z = 0, yaw = 0) {
  const out = new T.Group();
  out.name = name;
  out.position.set(x, y, z);
  out.rotation.y = yaw;
  return out;
}

export function batch(name, glowing = false) {
  const vertices = [], normals = [], colors = [], indices = [];
  const matrix = new T.Matrix4(), normalMatrix = new T.Matrix3();
  const euler = new T.Euler(), q = new T.Quaternion(), p = new T.Vector3(), scale = new T.Vector3();
  function shape(geo, tint, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    matrix.compose(p.set(x, y, z), q.setFromEuler(euler.set(rx, ry, rz)), scale.set(sx, sy, sz));
    normalMatrix.getNormalMatrix(matrix);
    color.setHex(tint);
    const { position: pos, normal: norm } = geo.attributes, index = geo.index;
    const start = vertices.length / 3;
    for (let i = 0; i < pos.count; i++) {
      position.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      normal.fromBufferAttribute(norm, i).applyNormalMatrix(normalMatrix);
      vertices.push(position.x, position.y, position.z);
      normals.push(normal.x, normal.y, normal.z);
      colors.push(color.r, color.g, color.b);
    }
    for (let i = 0; i < (index?.count ?? pos.count); i++) indices.push(start + (index ? index.getX(i) : i));
  }
  function mesh() {
    if (!indices.length) return null;
    return coloredMesh(name, vertices, normals, colors, indices, glowing);
  }
  const box = (...args) => shape(boxGeo, ...args);
  function beam(tint, a, b, width, depth = width) {
    const delta = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a));
    const angles = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0), delta.clone().normalize(),
    ));
    box(tint, ...a.map((v, i) => (v + b[i]) / 2), width, delta.length(), depth, angles.x, angles.y, angles.z);
  }
  return { shape, box, beam, mesh };
}
const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.91 });
const warm = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.57, emissive: 0x96531b });
const water = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.39 });
export function coloredMesh(name, p, n, c, idx, glowing) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  geometry.setIndex(idx);
  const mesh = new T.Mesh(geometry, name === 'Water' ? water : glowing ? warm : matte);
  mesh.name = name;
  return mesh;
}
export function builder(root) {
  const batches = new Map();
  return {
    part(name) {
      if (!batches.has(name)) batches.set(name, batch(name, name === 'Lantern glass'));
      return batches.get(name);
    },
    flush() {
      for (const b of batches.values()) {
        const mesh = b.mesh();
        if (mesh) root.add(mesh);
      }
      return root;
    },
  };
}
export function extrude(points, depth, holes = []) {
  const vectors = list => list.map(([x, y]) => new T.Vector2(x, y));
  const outline = new T.Shape(vectors(points));
  outline.holes = holes.map(loop => new T.Path(vectors(loop).reverse()));
  return new T.ExtrudeGeometry(outline, { depth, bevelEnabled: false });
}
export function arch(r, straight, bottom = 0) {
  return [[-r, bottom], [r, bottom], ...Array.from({ length: 15 }, (_, i) => {
    const angle = Math.PI * i / 14;
    return [r * Math.cos(angle), straight + r * Math.sin(angle)];
  })];
}
export function roundedBox(width, height, depth, radius) {
  const x = width / 2 - radius, y = height / 2 - radius;
  const profile = new T.Shape();
  profile.moveTo(-x, -y); profile.lineTo(x, -y); profile.lineTo(x, y); profile.lineTo(-x, y); profile.closePath();
  return new T.ExtrudeGeometry(profile, { depth: depth - 2 * radius, bevelEnabled: true,
    bevelThickness: radius, bevelSize: radius, bevelSegments: 1, steps: 1 }).translate(0, 0, -depth / 2 + radius);
}
export function variant(list, index) {
  return list[(index % list.length + list.length) % list.length];
}
