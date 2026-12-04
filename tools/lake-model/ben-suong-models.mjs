import * as T from 'ben-three';
import {makeCourier} from './character.mjs';

export const material = color => new T.MeshStandardMaterial({ color, roughness: .93, flatShading: true });
const wood = material(0x98704b), iron = material(0x403e38), wicker = material(0xb59460);
const rope = material(0xb09b77), cutWood = material(0xd8ad73);
const webbing = material(0xa88b61);
webbing.side = T.DoubleSide;

function part(parent, geometry, surface, x, y, z) {
  const mesh = new T.Mesh(geometry, surface);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function box(parent, surface, x, y, z, width, height, depth) {
  return part(parent, new T.BoxGeometry(width, height, depth), surface, x, y, z);
}

export function barrel(parent, surface, x, y, z, top, base, height, sides = 8) {
  return part(parent, new T.CylinderGeometry(top, base, height, sides), surface, x, y, z);
}

function group(parent, x, y, z) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function strap(parent, route, width) {
  const positions = [], indices = [];
  for (const [i, [x, y, z]] of route.entries()) {
    positions.push(x, y, z - width/2, x, y, z + width/2);
    if (i > 0) indices.push(2*i-2, 2*i-1, 2*i, 2*i, 2*i-1, 2*i+1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return part(parent, geometry, webbing, 0, 0, 0);
}

function apronPanel(parent, surface, points, x, angle = 0) {
  const shape = new T.Shape();
  shape.moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  const panel = part(parent, new T.ExtrudeGeometry(shape, {depth:.7, bevelEnabled:false}), surface, x, 0, 0);
  panel.rotation.set(0, Math.PI/2, angle);
  return panel;
}

function villager({coat, seam, legs, skin, width, height}) {
  const {root, head} = makeCourier(true);
  const chest = root.getObjectByName('Chest');
  for (const name of ['Shoulder mantle','Wool collar','Wool cape','Cape border','Neck clasp','Blue cap','Cap band','Cap brim']) {
    root.getObjectByName(name).removeFromParent();
  }
  const surfaces = new Map(Object.entries({
    'Linen coat': material(coat), 'Linen seams': material(seam), 'Trousers': material(legs), 'Skin': material(skin),
  }));
  root.traverse(object => {
    const surface = surfaces.get(object.material?.name);
    if (surface) object.material = surface;
  });
  root.scale.set(1, height, width);
  return {root, head, chest};
}

export function makePhuc() {
  const {root, head, chest} = villager({coat:0x925043,seam:0x644239,legs:0x57534a,skin:0xc18a65,width:1.13,height:1});
  const rust = material(0xad5543), collar = material(0x64392f), gray = material(0x4f4740);
  const wool = barrel(head, gray, .15, 11.7, 0, 5.9, 7.3, 4.1);
  wool.scale.x = 1.06;
  barrel(head, collar, .15, 9.36, 0, 7.37, 7.35, 1.3).scale.x = 1.06;
  box(head, gray, 5.8, 2.2, 0, 1.5, 2.3, 5.4);
  for (const side of [-1, 1]) {
    box(chest, rust, 6.3, 28.7, side * 4.3, 2.4, 12, 6);
    for (const y of [25, 29, 33]) box(chest, collar, 7.55, y, side * 4.3, .4, .35, 5.7);
  }
  const arm = chest.getObjectByName('Arm Near');
  const elbow = arm.getObjectByName('Elbow Near');
  arm.rotation.set(-.35, 0, .12);
  elbow.rotation.z = .13;
  const hand = elbow.getObjectByName('Hand');
  const bucket = group(hand, 0, -8.45, 0);
  bucket.name = 'Water bucket';
  // Keep the bucket level while its handle follows the posed hand.
  bucket.quaternion.copy(arm.quaternion).multiply(elbow.quaternion).invert();
  bucket.position.applyQuaternion(bucket.quaternion);
  barrel(bucket, wood, 0, 0, 0, 5.1, 4.1, 8);
  barrel(bucket, iron, 0, -2.4, 0, 4.55, 4.45, .82);
  barrel(bucket, iron, 0, 2.5, 0, 5.03, 4.92, .83);
  barrel(bucket, material(0x658083), 0, 4.04, 0, 4.65, 4.65, .13);
  part(bucket, new T.TorusGeometry(4.76, .34, 4, 8), wood, 0, 4.18, 0).rotation.x = Math.PI/2;
  const handle = part(bucket, new T.TorusGeometry(4.68, .34, 4, 12, Math.PI), iron, 0, 3.77, 0);
  handle.name = 'Bucket handle';
  handle.rotation.y = Math.PI/2;
  return root;
}

export function makeLanh() {
  const {root, head, chest} = villager({coat:0x66764f,seam:0x4d6042,legs:0x49473d,skin:0xd39b76,width:.88,height:.93});
  const linen = material(0xd2bf97), linenShadow = material(0x9c8b72), apron = material(0x8d9b70);
  barrel(head, linen, .12, 11.7, 0, 5.5, 7.35, 4.6).scale.x = 1.06;
  barrel(head, linenShadow, .12, 9.12, 0, 7.38, 7.36, 1).scale.x = 1.06;
  box(head, linen, -5.15, 5.4, 0, 3.4, 8.8, 11.4);
  const knot = part(head, new T.DodecahedronGeometry(2.2, 0), linenShadow, -6.4, 4.1, 3.6);
  knot.scale.set(.75, 1.2, .85);
  apronPanel(chest, apron, [[-5.2,21],[5.2,21],[8.2,11],[-7.3,11]], 7);
  strap(chest, [
    [-7.2,24.3,11], [-6.3,28.9,2.7], [-6.7,32,-4], [-5.49,34.8,-5.2],
    [-4.5,35.18,-5.35], [4.5,35.18,-5.35], [5.49,34.8,-5.3], [6.68,32,-4.1],
    [6.32,29.2,-1.05], [5.95,26.4,2.5], [5.7,24.15,5.4], [4.2,22.8,8.4],
    [0,22.9,9.5], [-4.8,24.3,11.2],
  ], 1.35);
  const basket = group(chest, -6.1, 19.5, 10.8);
  basket.name = 'Foraging basket';
  barrel(basket, wicker, 0, 0, 0, 6.3, 4.8, 10.5);
  for (const [y, radius] of [[-3.1,5.18],[0,5.61],[3.1,6.04]]) {
    barrel(basket, rope, 0, y, 0, radius, radius, .45);
  }
  barrel(basket, rope, 0, 5.4, 0, 6.5, 6.5, 1.1);
  barrel(basket, material(0x586a41), 0, 5.75, 0, 5.7, 5.7, .25);
  for (const [x, y, z] of [[-2,6.2,1],[1,6.5,2.8],[3,6.1,-1],[-1,6.6,-2.8]]) {
    part(basket, new T.DodecahedronGeometry(1.12, 0), material(0xb25242), x, y, z);
  }
  return root;
}

export function makeMoc() {
  const {root, head, chest} = villager({coat:0x9e753e,seam:0xbd8f51,legs:0x56473f,skin:0xaf7856,width:1.02,height:1.07});
  const hair = material(0x46352b), leather = material(0x84512f), ochre = material(0xbd873d);
  barrel(head, hair, -.08, 11.25, 0, 5.85, 7, 3.4).scale.x = 1.06;
  barrel(head, ochre, .06, 9.3, 0, 7.16, 7.16, 1.25).scale.x = 1.06;
  apronPanel(chest, leather, [[-4.4,31],[4.4,31],[6,23],[8,8],[-8,8],[-6,23]], 7.1);
  box(chest, ochre, 7.92, 23.8, 2.7, .5, 4.3, 4.2);
  for (const side of ['Near','Far']) {
    const elbow = chest.getObjectByName('Elbow '+side);
    elbow.getObjectByName('Forearm').material = material(0xaf7856);
    elbow.getObjectByName('Cuff').removeFromParent();
    box(elbow, ochre, 0, -.6, 0, 4.9, 2.5, 5.4);
  }
  for (const side of [-1, 1]) {
    strap(chest, [
      [-8.2,25.8,side*4.3], [-6.69,32,side*4.4], [-5.49,34.8,side*4.5],
      [-4.5,35.18,side*4.55], [4.5,35.18,side*4.55], [5.49,34.8,side*4.45],
      [6.37,32.8,side*4.05], [7.84,30.4,side*3.85],
    ], 1.25);
  }
  const logs = group(chest, -8.75, 21.9, 0);
  logs.name = 'Firewood bundle';
  for (const [x,z,h] of [[.35,-3.3,18],[-1.25,0,21],[.35,3.3,19]]) {
    barrel(logs, wood, x, 0, z, 2.4, 2.6, h, 6);
    barrel(logs, cutWood, x, h/2+.08, z, 2.28, 2.28, .16, 6);
  }
  for (const y of [-4.2,4.2]) {
    const tie = part(logs, new T.TorusGeometry(5.75, .42, 4, 12), rope, -.5, y, 0);
    tie.rotation.x = Math.PI/2;
    tie.scale.x = .61;
  }
  return root;
}
