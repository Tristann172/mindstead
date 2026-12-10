import * as THREE from './vendor/three/three.module.js';

export function createPorchStations(scene, box, layout) {
  const materials = Object.fromEntries(Object.entries({
    oak: '#8d5839', edge: '#563d2b', timber: '#bf8b56', steel: '#778281',
    green: '#506b55', linen: '#e2d6b6', blue: '#486b74', slate: '#666960',
    crimson: '#8e2e2c', rose: '#b9473e', wine: '#54282e', gold: '#ce9c55', clay: '#aa573e',
  }).map(([name, color]) => [name, new THREE.MeshStandardMaterial({ color, roughness: 0.91 })]));
  function station(name, x, y, z, target = [x, y, z]) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(x, y, z);
    group.visible = false;
    scene.add(group);
    return { group, target: new THREE.Vector3(...target) };
  }
  function block(site, color, size, position) {
    return box(site.group, materials[color], ...size, ...position);
  }
  const storage = station('Kho vật liệu', -4.75, 0, 3.7, [-4.75, 0, 4.65]);
  for (const x of [-0.5, 0.5]) block(storage, 'edge', [0.12, 0.14, 0.9], [x, 0.07, 0]);
  for (const z of [-0.36, -0.12, 0.12, 0.36]) block(storage, 'oak', [1.25, 0.085, 0.16], [0, 0.18, z]);
  const bundles = Array.from({ length: 6 }, (_, i) =>
    block(storage, 'timber', [1.19, 0.115, 0.2], [0, 0.27 + Math.floor(i / 3) * 0.13, (i % 3 - 1) * 0.23]));

  const work = station('Bàn gia công', -2.52, 0, 4.66, [-2.52, 0, 5.48]);
  for (const x of [-0.57, 0.57]) for (const z of [-0.25, 0.25]) block(work, 'edge', [0.13, 0.88, 0.13], [x, 0.44, z]);
  block(work, 'oak', [1.47, 0.13, 0.72], [0, 0.92, 0]);
  block(work, 'timber', [0.97, 0.085, 0.21], [-0.03, 1.02, 0.12]);
  block(work, 'steel', [0.56, 0.08, 0.1], [0.13, 1.035, -0.14]);
  block(work, 'edge', [0.17, 0.13, 0.13], [-0.29, 1.035, -0.14]);

  const shelter = station('Chỗ trú mưa', 1.26, 0.637, 1.17, [0.92, 0.637, 1.57]);

  const delivery = station('Điểm giao nhận', 5.42, 0, 4.05, [5.42, 0, 4.86]);
  block(delivery, 'oak', [1, 0.64, 0.7], [0, 0.32, 0]);
  for (const x of [-0.42, 0.42]) block(delivery, 'edge', [0.095, 0.67, 0.73], [x, 0.33, 0]);
  block(delivery, 'timber', [0.61, 0.035, 0.38], [0, 0.66, 0]);

  const bed = station('Giường nghỉ', -1.92, 0.637, -1.22, [-1.92, 0.637, 0.47]);
  const ground = station('Nội thất tầng 1', 0, 0.637, 0);
  const upper = station('Nội thất tầng 2', 0, 3.462, 0);
  const outside = station('Trang trí ngoài nhà', 0, 0, 0);

  function item(site, name, x, y, z, turn = 0) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(x, y, z);
    group.rotation.y = turn;
    site.group.add(group);
    return { group };
  }
  function makeBed(site, cover) {
    for (const x of [-0.48, 0.48]) for (const z of [-1.14, 1.14]) block(site, 'edge', [0.13, 0.37, 0.13], [x, 0.19, z]);
    block(site, 'oak', [1.25, 0.18, 2.55], [0, 0.39, 0]);
    block(site, 'oak', [1.25, 0.72, 0.10], [0, 0.36, -1.22]);
    block(site, 'linen', [1.16, 0.21, 2.40], [0, 0.55, 0]).name = 'Nệm dài 2,40 m';
    block(site, 'linen', [0.77, 0.15, 0.44], [0, 0.68, -0.91]);
    block(site, cover, [1.18, 0.075, 1.56], [0, 0.69, 0.38]);
    for (const z of [0.49, 0.58, 0.91]) block(site, 'gold', [1.14, 0.012, 0.052], [0, 0.734, z]);
  }
  function chest(site) {
    block(site, 'oak', [0.99, 0.12, 0.56], [0, 0.06, 0]);
    for (const x of [-0.455, 0.455]) block(site, 'oak', [0.08, 0.40, 0.56], [x, 0.31, 0]);
    for (const z of [-0.24, 0.24]) block(site, 'oak', [0.89, 0.40, 0.08], [0, 0.31, z]);
    const lid = item(site, 'Bản lề rương', 0, 0.51, -0.285);
    block(lid, 'timber', [1.04, 0.11, 0.61], [0, 0.055, 0.285]);
    for (const x of [-0.34, 0.34]) {
      block(lid, 'edge', [0.082, 0.085, 0.62], [x, 0.096, 0.285]);
      block(site, 'edge', [0.082, 0.52, 0.028], [x, 0.27, 0.285]);
    }
    block(site, 'gold', [0.105, 0.12, 0.024], [0, 0.43, 0.31]);
    block(site, 'edge', [0.032, 0.031, 0.012], [0, 0.43, 0.326]);
    return lid.group;
  }
  function rug(site, width, length) {
    block(site, 'wine', [width, 0.027, length], [0, 0.014, 0]);
    block(site, 'crimson', [width - 0.12, 0.017, length - 0.12], [0, 0.025, 0]);
    for (const sign of [-1, 1]) {
      block(site, 'gold', [0.031, 0.013, length - 0.24], [sign * (width / 2 - 0.13), 0.034, 0]);
      block(site, 'gold', [width - 0.24, 0.013, 0.032], [0, 0.034, sign * (length / 2 - 0.13)]);
      for (let i = -4; i <= 4; i++) block(site, 'linen', [0.028, 0.014, 0.10], [i * width / 12, 0.021, sign * (length / 2 + 0.025)]);
    }
    for (const z of [-length * 0.23, 0, length * 0.23]) {
      const diamond = item(site, 'Họa tiết dệt', 0, 0, z, Math.PI / 4);
      block(diamond, 'gold', [0.27, 0.012, 0.27], [0, 0.037, 0]);
      block(diamond, 'rose', [0.21, 0.011, 0.21], [0, 0.043, 0]);
    }
  }
  function plant(site) {
    block(site, 'clay', [0.34, 0.33, 0.34], [0, 0.166, 0]);
    block(site, 'clay', [0.4, 0.07, 0.4], [0, 0.34, 0]);
    block(site, 'edge', [0.29, 0.03, 0.29], [0, 0.382, 0]);
    for (const [i, [x, z]] of [[0, 0], [-0.13, 0.08], [0.12, -0.08], [0.11, 0.105]].entries()) {
      block(site, 'green', [0.11, 0.17 + i * 0.058, 0.11], [x, 0.47 + i * 0.026, z]);
      block(site, 'rose', [0.085, 0.057, 0.085], [x, 0.56 + i * 0.054, z]);
    }
  }
  function bench(site) {
    block(site, 'oak', [1.27, 0.11, 0.45], [0, 0.52, 0]);
    block(site, 'oak', [1.27, 0.32, 0.09], [0, 0.78, -0.19]);
    for (const x of [-0.46, 0.46]) block(site, 'edge', [0.13, 0.52, 0.35], [x, 0.26, 0]);
  }

  makeBed(bed, 'green');
  makeBed(item(upper, 'Giường tầng 2', -1.38, 0, -0.89), 'wine');
  const chestBank = item(ground, 'Kho chung hai rương', 1.74, 0, -2.16);
  block(chestBank, 'edge', [2.17, 0.09, 0.71], [0, 0.045, 0]);
  const chests = {
    left: { lid: chest(item(chestBank, 'Rương trái', -0.535, 0.09, 0)), target: new THREE.Vector3(1.205, 0.637, -1.18) },
    right: { lid: chest(item(chestBank, 'Rương phải', 0.535, 0.09, 0)), target: new THREE.Vector3(2.275, 0.637, -1.18) },
  };
  block(chestBank, 'gold', [0.23, 0.038, 0.04], [0, 0.065, 0.36]);
  chest(item(upper, 'Rương đầu giường', -0.93, 0, 0.8));
  chest(item(upper, 'Rương cạnh cửa sổ', 1.9, 0, -1.63));
  rug(item(ground, 'Thảm đỏ phòng dưới', 0.37, 0, 0.2), 1.41, 2.21);
  rug(item(upper, 'Thảm đỏ phòng ngủ', 0.64, 0, 0.77), 1.58, 2.42);
  bench(item(ground, 'Ghế dài cạnh cửa', 1.86, 0, 1.37, -Math.PI / 2));
  const table = item(ground, 'Bàn làm việc cạnh giường', -0.56, 0, -2.02);
  block(table, 'oak', [1.08, 0.10, 0.77], [0, 0.83, 0]);
  for (const x of [-0.39, 0.39]) for (const z of [-0.26, 0.26]) block(table, 'edge', [0.10, 0.83, 0.10], [x, 0.415, z]);
  plant(item(table, 'Bình hoa trong nhà', 0.27, 0.88, -0.12));
  const chair = item(ground, 'Ghế bàn làm việc', -0.56, 0, -1.26, Math.PI);
  block(chair, 'oak', [0.51, 0.09, 0.51], [0, 0.48, 0]);
  block(chair, 'oak', [0.51, 0.26, 0.075], [0, 0.85, -0.22]);
  for (const x of [-0.19, 0.19]) {
    for (const z of [-0.19, 0.19]) block(chair, 'edge', [0.075, 0.47, 0.075], [x, 0.235, z]);
    block(chair, 'edge', [0.065, 0.42, 0.065], [x, 0.688, -0.22]);
  }
  const shelf = item(upper, 'Kệ sách gỗ', 2.21, 0, 0.52, -Math.PI / 2);
  for (const x of [-0.45, 0.45]) block(shelf, 'edge', [0.08, 1.08, 0.29], [x, 0.54, 0]);
  for (const y of [0.08, 0.52, 1.04]) block(shelf, 'oak', [0.94, 0.065, 0.31], [0, y, 0]);
  for (const [i, color] of ['wine', 'blue', 'green', 'clay', 'gold'].entries()) {
    block(shelf, color, [0.095, 0.27 + (i % 2) * 0.1, 0.19], [-0.31 + i * 0.13, 0.69 + (i % 2) * 0.05, 0]);
  }
  plant(item(upper, 'Chậu hoa cạnh giường', -2.15, 0, -1.94));
  plant(item(outside, 'Chậu hoa bên cửa', 1.46, 0, 3.55));
  if (!layout?.builtInPorch) {
    plant(item(outside, 'Chậu hoa góc hiên', 5.02, 0.613, 1.52));
    bench(item(outside, 'Ghế dài trên hiên', 4.69, 0.613, -1.36, Math.PI / 2));
  }

  const stations = [storage, work, delivery, shelter, bed];
  const furniture = { ground, upper, outside };
  const indoorDesk = { group: table.group, target: new THREE.Vector3(-0.56, 0.637, -0.69) };
  if (layout) {
    for (const site of [storage, work, delivery]) {
      site.group.position.z += layout.outsideShift;
      site.target.z += layout.outsideShift;
    }
    ground.group.position.set(0, layout.floor, layout.roomZ);
    ground.group.scale.z = layout.compact;
    bed.group.position.set(-1.74, layout.floor, layout.roomZ - layout.bedInset);
    bed.target.set(-1.74, layout.floor, bed.group.position.z + 1.69);
    shelter.group.position.set(layout.doorX + 0.9, layout.floor, layout.roomZ + 0.4);
    shelter.target.copy(shelter.group.position);
    indoorDesk.target.set(-0.56, layout.floor, layout.roomZ - 0.69 * layout.compact);
    for (const chest of Object.values(chests)) {
      chest.target.y = layout.floor;
      chest.target.z = layout.roomZ - 1.18 * layout.compact;
    }
    outside.group.position.z += layout.outsideShift;
  }
  return {
    stations,
    chests,
    indoorDesk,
    show(phase, supplies, decor = [], view = 0) {
      for (const [i, station] of stations.entries()) station.group.visible = i < Math.min(phase, 3) && view !== 2;
      bed.group.visible = decor.includes('ground') && view !== 2;
      ground.group.visible = bed.group.visible;
      upper.group.visible = decor.includes('upper') && view !== 1;
      outside.group.visible = decor.includes('outside') && view !== 2;
      bundles.forEach((bundle, i) => { bundle.visible = i < Math.ceil(supplies.timber / 4); });
    },
    furniture,
  };
}
