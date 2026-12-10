import * as THREE from './vendor/three/three.module.js';
import { loadYardBuilder, loadYardPorchHouse } from './yard-porch-house.mjs';
import { createPorchStations } from './porch-stations.mjs';
import { loadYardVariant } from './yard-variant-house.mjs';
import { YARD_HOUSES, YARD_HOUSE_SCALE, replayVariantHouse, variantBlueprint, variantPhases } from '../shared/yard-house-variants.mjs';
import { YARD_BIOMES } from '../shared/biome-house-designs.mjs';
import {
  CHEST_CAPACITY, PORCH_PHASES, PORCH_ROOT, createPorchSupplies, exteriorWaypoints, porchBlueprint, replayPorchHouse,
  transferPorchChest, usePorchUtility,
} from '../shared/porch-house.mjs';
import {
  MAP_SIZE, PLOT_SIZE, SIDES, createYard, inspectYard, makeBlueprint, replayBuild,
} from '../shared/build-yard.mjs';

const elements = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
const label = { wall: 'tường', door: 'khung cửa', roof: 'mái' };
const sample = new URLSearchParams(location.search).get('sample');
const variant = Object.hasOwn(YARD_HOUSES, sample) ? YARD_HOUSES[sample] : null;
const porchSample = sample === 'red-roof-porch-house' || sample === 'pine-cottage' || Boolean(variant);
const phases = variant ? variantPhases(variant) : PORCH_PHASES;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let frames = [];
let index = 0;
let timer = null;
let cameraIndex = 0;
let roofHidden = false;
let floorView = 0;
let zoomed = false;
let previousFrame;
let world;
let house;
let crossing = false;
let indoors = false;
let supplies = createPorchSupplies();
let utilityPending = false;
let shownPhase = -1;
let activeChest = '';
let firstPerson = false;
let milestones = [];

try {
  world = createWorld(elements.yard);
} catch (error) {
  elements['scene-note'].textContent = 'Không mở được cảnh 3D. Bạn vẫn có thể theo dõi từng bước bên dưới.';
  elements.camera.disabled = true;
  elements.roof.disabled = true;
  elements['floor-view'].disabled = true;
  elements.zoom.disabled = true;
  elements.yard.tabIndex = -1;
  console.warn(error);
}

const blueprint = () => {
  if (variant) return variantBlueprint(variant);
  if (porchSample) return porchBlueprint();
  const lesson = Number(elements.lesson.value);
  const side = Number(elements.side.value);
  return makeBlueprint(lesson, side);
};
const showCheck = (name, met, description) => {
  elements[name].dataset.met = String(met);
  elements[name].textContent = `${met ? '✓' : '○'} ${description}`;
};

function eventText(frame) {
  const { state, action, reward } = frame;
  if (!action) {
    return `Nền trống · Cửa ngoài ở cạnh ${SIDES[state.plan.side]}.`;
  }
  const change = ` (${reward > 0 ? '+' : ''}${reward} điểm)`;
  if (frame.milestone) {
    const phase = phases[frame.phase - 1];
    const handover = frame.phase === phases.length ? 'Nhà hoàn thành' : phase.name;
    return `${handover} · Đã mở ${phase.utility.toLowerCase()}.`;
  }
  if (state.outcome === 'timeout') return 'Hết lượt xây. Căn nhà vẫn còn điều kiện chưa đạt.';
  if (frame.section) {
    return `An Kha lắp ${frame.section.label}.`;
  }
  if (action.type === 'finish') return state.outcome === 'complete'
    ? `Nhà hoàn thành. Có đường đi từ ngoài vào ${state.plan.rooms === 2 ? 'cả hai phòng' : 'trong nhà'}.`
    : `NPC kiểm tra nhà. Công trình còn điều kiện chưa đạt.${change}`;
  if (action.type === 'foundation') return `NPC làm móng theo dấu khu xây.${change}`;
  if (action.type === 'roof-frame') return `NPC lên giàn giáo để lắp khung mái.${change}`;
  if (action.type === 'scaffold') return `NPC dựng giàn giáo ở cạnh ${SIDES[action.side]}.${change}`;
  if (action.type === 'roof') return `NPC đứng trên giàn giáo lợp mái phía ${SIDES[action.side]}.${change}`;
  if (action.type === 'dismantle') return `NPC tháo giàn giáo ở cạnh ${SIDES[action.side]} và thu hồi bộ giàn.${change}`;
  if (action.type === 'wall' && action.cell.door) return `Tường vừa đặt chặn vị trí cửa.${change}`;
  if (action.type === 'remove') return action.cell.door
    ? `NPC tháo khối ở vị trí cửa để mở lại lối vào.${change}`
    : `NPC tháo khối ở ô (${action.cell.x}, ${action.cell.z}).${change}`;
  return `NPC đặt ${label[action.type]} ở ô (${action.cell.x}, ${action.cell.z}).${change}`;
}

function showFrame(frame, animate = false) {
  const { state, action } = frame;
  const { supports, walls, doors, access, roof } = inspectYard(state);
  let duration = 0;
  if (frame !== previousFrame) {
    crossing = false;
    indoors = false;
    utilityPending = false;
    activeChest = '';
    if (floorView && floorView + 1 > (frame.phase ?? 0)) showFloor(0);
    if (!index) supplies = createPorchSupplies();
    else if (supplies.sheltered) supplies = { ...supplies, sheltered: false };
    if (house) {
      const progress = `${frame.revealed?.length ?? 0}/${house.count} cụm`;
      elements['scene-note'].textContent = state.outcome === 'complete'
        ? `Nhà hoàn thành · ${progress}` : `${variant?.name ?? 'Nhà mái đỏ có hiên'} · ${progress}`;
    }
    elements['piece-speed'].hidden = !house;
    duration = world?.update(frame, animate && !reducedMotion, house, supplies, stepDelay() / 650) ?? 0;
    previousFrame = frame;
  }
  updateHouseControls();
  updatePhaseControls(frame.phase ?? 0);
  elements['walls-left'].textContent = state.stock.wall;
  elements['doors-left'].textContent = state.stock.door;
  elements['roof-left'].textContent = state.stock.roof;
  elements['scaffold-display'].textContent = state.scaffold === null ? '1' : '0';
  elements['scaffold-display'].title = state.scaffold === null ? 'Một bộ giàn giáo trong kho' : `Đang dựng ở cạnh ${SIDES[state.scaffold]}`;
  elements.score.textContent = state.score;
  showCheck('foundation', state.foundation, 'Đã làm móng');
  showCheck('supports', supports === 4, `Điểm tựa ${supports}/4`);
  showCheck('cover', roof, `Lợp mái ${state.roofSides.length}/2 mặt`);
  showCheck('scaffold-clear', roof && state.scaffold === null, 'Đã thu dọn giàn giáo');
  showCheck('enclosure', walls && doors, 'Đủ tường và cửa');
  showCheck('route', access, state.plan.rooms === 2 ? 'Đi được tới cả hai phòng' : 'Đi được vào trong nhà');
  elements.event.textContent = eventText(frame);
  elements.timeline.max = Math.max(0, frames.length - 1);
  elements.timeline.value = index;
  elements.timeline.disabled = frames.length === 0;
  elements.previous.disabled = index === 0;
  elements.next.disabled = index >= frames.length - 1;
  elements.play.disabled = frames.length === 0;
  elements.play.textContent = timer ? 'Tạm dừng' : frames.length && index === frames.length - 1 ? 'Phát lại' : 'Phát';
  elements.steps.textContent = `${index} / ${Math.max(0, frames.length - 1)}`;
  return duration;
}

function seek(position, animate = false) {
  index = Math.max(0, Math.min(frames.length - 1, position));
  return showFrame(frames[index], animate);
}

function stop() {
  clearTimeout(timer);
  timer = null;
}

function play() {
  if (timer) {
    stop();
    seek(index);
    return;
  }
  const position = index === frames.length - 1 ? 0 : index;
  function advance() {
    const last = index + 1 === frames.length - 1;
    if (last) stop();
    const duration = seek(index + 1, true);
    if (!last) timer = setTimeout(advance, Math.max(duration, stepDelay()));
  }
  timer = setTimeout(advance, stepDelay());
  seek(position);
}

function stepDelay() {
  return porchSample ? Number(elements['piece-speed'].value) : 475;
}

function preview() {
  stop();
  frames = [];
  index = 0;
  showFrame({ state: createYard(blueprint()), action: null });
}

function startBuild() {
  stop();
  frames = variant ? replayVariantHouse(variant, blueprint()) :
    porchSample ? replayPorchHouse(blueprint()) : replayBuild(blueprint(), { repair: elements.repair.checked });
  milestones = frames.flatMap((frame, i) => frame.milestone ? [i] : []);
  index = 0;
  play();
}

elements.start.addEventListener('click', () => {
  startBuild();
  if (matchMedia('(max-width: 740px)').matches) {
    elements.yard.closest('.stage').scrollIntoView({ block: 'start', behavior: 'instant' });
  }
});
elements.lesson.addEventListener('change', preview);
elements.side.addEventListener('change', preview);
elements.play.addEventListener('click', play);
elements['piece-speed'].addEventListener('change', () => {
  if (!timer) return;
  stop();
  play();
});
elements.timeline.addEventListener('input', () => { stop(); seek(Number(elements.timeline.value)); });
elements.previous.addEventListener('click', () => { stop(); seek(index - 1); });
elements.next.addEventListener('click', () => { stop(); seek(index + 1, true); });
elements.camera.addEventListener('click', () => world.setCamera(++cameraIndex % 3));
function showRoof(visible) {
  roofHidden = !visible;
  elements.roof.textContent = roofHidden ? 'Hiện mái' : 'Ẩn mái';
  elements.roof.setAttribute('aria-pressed', String(roofHidden));
  world?.setRoofVisible(visible);
}
elements.roof.addEventListener('click', () => showRoof(roofHidden));
function showFloor(view) {
  if (view && firstPerson) showFirstPerson(false);
  floorView = view;
  elements['floor-view'].value = String(view);
  world?.setFloorView(view);
  updateChests();
}
elements['floor-view'].addEventListener('change', event => showFloor(Number(event.target.value)));
function showFirstPerson(active) {
  firstPerson = active;
  if (active) showFloor(0);
  elements['npc-view'].ariaPressed = String(active);
  elements['npc-view'].textContent = active ? 'Thoát góc An Kha' : 'Góc nhìn An Kha';
  elements.camera.hidden = active;
  elements.zoom.hidden = active;
  world?.setFirstPerson(active);
  updateChests();
}
elements['npc-view'].addEventListener('click', () => showFirstPerson(!firstPerson));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && firstPerson) showFirstPerson(false);
});
function showZoom(active) {
  zoomed = active;
  elements.zoom.textContent = zoomed ? 'Toàn sân' : 'Xem gần';
  elements.zoom.setAttribute('aria-pressed', String(zoomed));
}
elements.zoom.addEventListener('click', () => {
  showZoom(!zoomed);
  world.setZoom(zoomed);
});

function updateHouseControls() {
  if (!house) return;
  for (const [kind, name] of Object.entries({ front: 'cửa chính', porch: 'cửa hiên' })) {
    const button = elements[`${kind}-door`];
    const door = house.doors[kind];
    button.hidden = !door;
    if (!door) continue;
    const open = door.target !== 0;
    const needsPorch = variant?.biome && (previousFrame?.phase ?? 0) < 3;
    button.disabled = !door.frame.visible || needsPorch || crossing || utilityPending || Boolean(timer);
    button.ariaPressed = String(open);
    button.textContent = `${open ? 'Đóng' : 'Mở'} ${name}`;
  }
  elements['builder-cross'].disabled = previousFrame?.state.outcome !== 'complete' || crossing || utilityPending || Boolean(world?.isWalking());
  elements['builder-cross'].textContent = crossing ? 'An Kha đang qua cửa…' : indoors ? 'Cho An Kha ra ngoài' : 'Cho An Kha vào nhà';
  elements['builder-rise'].hidden = !world.isLying();
  elements['builder-rise'].disabled = crossing || utilityPending;
}
function endInteraction() {
  utilityPending = false;
  updateHouseControls();
  updatePhaseControls(shownPhase);
}
elements['builder-rise'].addEventListener('click', () => {
  utilityPending = true;
  world.getUp(endInteraction);
  updateHouseControls();
  updatePhaseControls(shownPhase);
});

function updatePhaseControls(phase) {
  if (!porchSample) return;
  const choice = elements['utility-choice'];
  const floors = elements['floor-view'].options;
  floors[1].disabled = phase < 2;
  floors[2].hidden = Boolean(variant);
  floors[2].disabled = Boolean(variant) || phase < 3;
  for (const [i, button] of [...elements['phase-nav'].children].entries()) {
    button.disabled = milestones.length === 0;
    if (i + 1 === phase) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  if (phase !== shownPhase) {
    shownPhase = phase;
    choice.replaceChildren(new Option('Chưa có tiện ích', '', false, phase === 0));
    for (const [i, definition] of phases.slice(0, phase).entries()) {
      choice.add(new Option(definition.action, String(i + 1), false, i + 1 === phase));
    }
    choice.options[0].hidden = phase > 0;
    elements['utility-feedback'].textContent = phases[phase - 1]?.description ?? 'Hoàn thành móng để mở kho vật liệu.';
  }
  choice.disabled = !phase || utilityPending || crossing;
  elements['utility-use'].disabled = !house || !phase || Boolean(timer) || utilityPending || crossing ||
    Boolean(world?.isWalking()) || previousFrame?.state.scaffold !== null;
  elements['utility-stats'].textContent = `Gỗ ${supplies.timber}/24 · Ván ${supplies.boards} · Thể lực ${supplies.energy}/100${supplies.sheltered ? ' · Đang trú' : ''}`;
  updateChests();
}
function updateChests() {
  const available = (floorView === 1 || firstPerson) && Boolean(previousFrame?.decor?.includes('ground'));
  elements['shared-chests'].hidden = !available;
  elements['chest-actions'].hidden = !available || !activeChest;
  for (const side of ['left', 'right']) {
    const button = elements[`chest-${side}`];
    button.ariaPressed = String(activeChest === side);
    button.disabled = utilityPending || crossing || Boolean(timer);
  }
  const { chest } = supplies;
  const total = chest.timber + chest.boards;
  const item = elements['chest-item'].value;
  elements['chest-stock'].textContent = `Kho chung ${total}/${CHEST_CAPACITY} · Gỗ ${chest.timber} · Ván ${chest.boards}`;
  elements['chest-store'].disabled = !activeChest || utilityPending || total >= CHEST_CAPACITY || supplies[item] <= 0;
  elements['chest-take'].disabled = !activeChest || utilityPending || chest[item] <= 0 || (item === 'timber' && supplies.timber >= 24);
}
for (const side of ['left', 'right']) {
  elements[`chest-${side}`].addEventListener('click', () => {
    const open = activeChest !== side;
    utilityPending = true;
    world.interactChest(side, open, () => {
      activeChest = open ? side : '';
      if (open) {
        indoors = true;
        supplies = { ...supplies, sheltered: true };
      }
      endInteraction();
    });
    updateHouseControls();
    updatePhaseControls(shownPhase);
  });
}
elements['chest-item'].addEventListener('change', updateChests);
for (const direction of ['store', 'take']) {
  elements[`chest-${direction}`].addEventListener('click', () => {
    supplies = transferPorchChest(supplies, elements['chest-item'].value, direction);
    world.setSupplies(supplies);
    updatePhaseControls(shownPhase);
  });
}
elements['utility-choice'].addEventListener('change', () => {
  const phase = phases[Number(elements['utility-choice'].value) - 1];
  if (phase) elements['utility-feedback'].textContent = phase.description;
});
elements['utility-use'].addEventListener('click', () => {
  stop();
  seek(index);
  const utility = Number(elements['utility-choice'].value);
  const indoorDesk = utility === 2 && Boolean(previousFrame?.decor?.includes('ground'));
  const result = usePorchUtility(supplies, shownPhase, utility);
  if (result.supplies === supplies) {
    elements['utility-feedback'].textContent = result.message;
    return;
  }
  utilityPending = true;
  if (!firstPerson && (utility === 4 || utility === 5 || indoorDesk)) showFloor(1);
  else if (floorView === 2) showFloor(0);
  elements['utility-feedback'].textContent = `An Kha đang tới ${phases[utility - 1].utility.toLowerCase()}…`;
  world.useUtility(utility, () => {
    supplies = indoorDesk ? { ...result.supplies, sheltered: true } : result.supplies;
    indoors = supplies.sheltered;
    utilityPending = false;
    world.setSupplies(supplies);
    updateHouseControls();
    updatePhaseControls(shownPhase);
    elements['utility-feedback'].textContent = result.message;
  });
  updateHouseControls();
  updatePhaseControls(shownPhase);
});
for (const kind of ['front', 'porch']) {
  elements[`${kind}-door`].addEventListener('click', () => {
    utilityPending = true;
    world.interactDoor(kind, !house.doors[kind].target, endInteraction);
    updateHouseControls();
    updatePhaseControls(shownPhase);
  });
}
elements['builder-cross'].addEventListener('click', () => {
  stop();
  crossing = true;
  world.crossDoor(!indoors, () => {
    indoors = !indoors;
    crossing = false;
    supplies = { ...supplies, sheltered: indoors };
    updateHouseControls();
    updatePhaseControls(shownPhase);
  });
  updateHouseControls();
  updatePhaseControls(shownPhase);
});
if (sample === 'wooden-house') {
  elements.lesson.value = '1';
}
if (sample === 'wooden-house') {
  elements.side.value = '2';
  cameraIndex = 1;
  world?.setCamera(cameraIndex);
}
if (porchSample) {
  elements['house-choice-label'].hidden = false;
  const groups = new Map(Object.entries(YARD_BIOMES).map(([id, biome]) => {
    const group = document.createElement('optgroup');
    group.label = biome.name;
    return [id, group];
  }));
  const other = document.createElement('optgroup');
  other.label = 'Các mẫu nhà khác';
  other.append(new Option('Nhà mái đỏ có hiên', 'red-roof-porch-house'));
  for (const [id, model] of Object.entries(YARD_HOUSES)) {
    (groups.get(model.biome) ?? other).append(new Option(model.name.replace(' · Bờ Hồ Trăng Sương', ''), id));
  }
  elements['house-choice'].append(...groups.values(), other);
  elements['house-choice'].value = sample === 'pine-cottage' ? 'red-roof-porch-house' : sample;
  elements['house-choice'].addEventListener('change', event => {
    location.href = `./build-yard.html?sample=${encodeURIComponent(event.target.value)}`;
  });
  elements['lesson-choice'].hidden = true;
  elements['side-choice'].hidden = true;
  elements['repair-choice'].hidden = true;
  elements['house-controls'].hidden = false;
  elements['phase-nav'].hidden = false;
  elements['utility-panel'].hidden = false;
  elements.roof.hidden = true;
  elements['floor-view'].hidden = false;
  elements['npc-view'].hidden = false;
  for (const [i, phase] of phases.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = true;
    button.append(`${i + 1}. ${phase.name}`);
    const benefit = document.createElement('span');
    benefit.textContent = phase.utility;
    button.append(benefit);
    button.addEventListener('click', () => { stop(); showFloor(0); seek(milestones[i]); });
    elements['phase-nav'].append(button);
  }
}
preview();
async function initBuild() {
  const status = elements['build-status'];
  if (porchSample && world) {
    status.textContent = `Đang tải ${variant?.id ?? PORCH_ROOT}.glb…`;
    try {
      const [loadedHouse, builder] = await Promise.all([variant ? loadYardVariant(variant) : loadYardPorchHouse(), loadYardBuilder()]);
      house = loadedHouse;
      world.setBuilder(builder);
      elements['npc-view'].disabled = false;
      const number = value => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
      elements['door-fit'].textContent =
        `An Kha cao ${number(builder.bounds.y)} m · Lối cửa chính ${number(house.doorway.front.height)} m.`;
      preview();
    } catch (error) {
      status.textContent = 'Không tải được mô hình nhà hoặc nhân vật An Kha.';
      console.warn(error);
      return;
    }
  }
  status.textContent = variant ? 'Chọn một mốc dưới khung 3D. Mỗi mốc mở thêm tiện ích cho An Kha.'
    : porchSample ? 'Chọn giai đoạn dưới khung 3D. Chọn tầng 1 hoặc tầng 2 để xem đồ đạc bên trong.'
    : 'Móng → tường và cửa → giàn giáo và mái → bàn giao.';
  elements.start.disabled = false;
  if (sample === 'wooden-house' || porchSample) startBuild();
}
void initBuild();

function createWorld(canvas) {
  const lakeside = variant?.biome === 'lake_camp';
  const biome = YARD_BIOMES[variant?.biome];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(biome?.background ?? '#b1c4a9');
  const camera = new THREE.OrthographicCamera(-11, 11, 9, -9, 0.1, 100);
  const npcCamera = new THREE.PerspectiveCamera(69, 1, 0.04, 65);
  npcCamera.name = 'Góc nhìn An Kha';
  scene.add(npcCamera);
  const views = [biome ? [8, 5.1, 18] : [10, 16, 15], [-13, 15, -14], [0, 21, 0.01]];
  const materials = Object.fromEntries(Object.entries({
    base: '#4d6050', tiles: '#ffffff', wall: '#c68b57', trim: '#704d36',
    door: '#36766b', roof: '#a64d38', ridge: '#71382d', foundation: '#aca498',
    scaffold: '#3b727a', deck: '#d8ab55', clothes: '#244953', skin: '#bf8b61',
  }).map(([name, color]) => [name, new THREE.MeshStandardMaterial({ color, roughness: 0.92 })]));
  scene.add(new THREE.HemisphereLight('#ffecd1', '#859982', 2.25));
  const sun = new THREE.DirectionalLight('#ffebc5', 2.5);
  sun.position.set(-9, 17, 8);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 40 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.025;
  scene.add(sun);

  const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
  function box(parent, material, width, height, depth, x, y, z, angle = 0) {
    const mesh = new THREE.Mesh(boxGeometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.rotation.z = angle;
    mesh.receiveShadow = true;
    mesh.castShadow = material !== materials.base;
    parent.add(mesh);
    return mesh;
  }
  const mapEdge = (MAP_SIZE - 1) / 2;
  const plotEdge = (PLOT_SIZE - 1) / 2;
  box(scene, materials.base, MAP_SIZE + 0.14, 0.4, MAP_SIZE + 0.14, 0, -0.23, 0);
  const ground = new THREE.InstancedMesh(boxGeometry, materials.tiles, MAP_SIZE ** 2);
  ground.receiveShadow = true;
  const transform = new THREE.Object3D();
  const grass = biome?.ground ?? ['#819070', '#879475', '#8a9778', '#8d9b7b', '#829274'];
  const sand = biome?.plot ?? ['#ac9e7e', '#b4a787', '#b2a483'];
  for (let z = -mapEdge, i = 0; z <= mapEdge; z++) {
    for (let x = -mapEdge; x <= mapEdge; x++, i++) {
      const plot = Math.abs(x) <= plotEdge && Math.abs(z) <= plotEdge;
      const palette = plot ? sand : grass;
      transform.position.set(x, -0.055, z);
      transform.scale.set(0.974, 0.11, 0.974);
      transform.updateMatrix();
      ground.setMatrixAt(i, transform.matrix);
      ground.setColorAt(i, new THREE.Color(palette[(i * i + 3 * i + z + mapEdge) % palette.length]));
    }
  }
  scene.add(ground);
  if (lakeside || variant?.biome === 'reed_marsh') {
    const marsh = !lakeside;
    const water = new THREE.MeshStandardMaterial({ color: marsh ? '#657F74' : '#568595', roughness: 0.36 });
    const ripples = new THREE.MeshBasicMaterial({ color: '#a7c7cd', transparent: true, opacity: 0.45 });
    box(scene, water, MAP_SIZE + 0.14, 0.21, 2.55, 0, -0.21, mapEdge + 1.65).castShadow = false;
    for (let i = 0; i < 22; i++) {
      const x = ((i * 17) % 43 - 21) * 0.32;
      const z = mapEdge + 0.59 + ((i * 11) % 23) * 0.096;
      box(scene, ripples, 0.18 + (i % 5) * 0.14, 0.006, 0.019, x, -0.10, z).castShadow = false;
    }
    if (marsh) {
      const reed = new THREE.MeshStandardMaterial({ color: '#8a9162' });
      const seed = new THREE.MeshStandardMaterial({ color: '#816544' });
      for (const x of [-6.8, -5.6, 4.75, 6.2, 7.1]) for (let i = 0; i < 4; i++) {
        const height = 0.42 + i * 0.095;
        const z = 7.57 + (i % 2) * 0.13;
        box(scene, reed, 0.038, height, 0.041, x + i * 0.12, height / 2 - 0.105, z, 0.08 - i * 0.05);
        box(scene, seed, 0.055, 0.14, 0.06, x + i * 0.12, height - 0.12, z);
      }
    }
  }
  if (variant?.biome === 'deep_forest') {
    const needles = new THREE.MeshStandardMaterial({ color: '#4b674b' });
    for (const [x, z, h] of [[-6.4, -6.4, 2.9], [-4.9, -6.6, 2.1], [5.6, -6.5, 2.7], [6.7, -5.9, 2.3]]) {
      box(scene, materials.trim, 0.16, 0.75, 0.16, x, 0.375, z);
      for (let tier = 0; tier < 3; tier++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(h * (0.29 - tier * 0.065), h * 0.52, 7), needles);
        cone.position.set(x, h * (0.40 + tier * 0.16), z);
        cone.castShadow = true;
        scene.add(cone);
      }
    }
  }
  if (variant?.biome === 'rocky_gorge' || variant?.biome === 'ancient_ruins') {
    const ruins = variant.biome === 'ancient_ruins';
    const stone = new THREE.MeshStandardMaterial({ color: ruins ? '#a18e71' : '#777984', roughness: 0.96 });
    for (const [i, [x, z]] of [[-6.55, -6.35], [-5.25, -6.68], [5.56, -6.57], [6.68, -6.19]].entries()) {
      if (ruins) {
        for (let level = 0; level < i % 3 + 2; level++) {
          box(scene, stone, 0.63 - level * 0.035, 0.32, 0.67, x + level * 0.023, level * 0.32 + 0.16, z, level * 0.035);
        }
      } else {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75), stone);
        rock.position.set(x, 0.32, z);
        rock.scale.set(1.09, 0.68 + i * 0.14, 0.70);
        rock.rotation.y = i * 0.73;
        rock.castShadow = true;
        scene.add(rock);
      }
    }
  }
  const gridLines = [];
  const gridEdge = PLOT_SIZE / 2;
  const gridRight = porchSample ? 6.5 : gridEdge;
  for (let i = 1; i < (gridEdge + gridRight) * 4; i++) {
    if (i % 4 === 0) continue;
    const line = -gridEdge + i / 4;
    gridLines.push(line, 0.006, -gridEdge, line, 0.006, gridEdge);
    if (line < gridEdge) gridLines.push(-gridEdge, 0.006, line, gridRight, 0.006, line);
  }
  const gridGeometry = new THREE.BufferGeometry();
  gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(gridLines, 3));
  scene.add(new THREE.LineSegments(gridGeometry,
    new THREE.LineBasicMaterial({ color: '#524b36', transparent: true, opacity: 0.24, depthWrite: false })));

  const buildings = new THREE.Group();
  const guides = new THREE.Group();
  const roof = new THREE.Group();
  scene.add(buildings, guides, roof);
  const builder = new THREE.Group();
  box(builder, materials.clothes, 0.34, 0.35, 0.23, 0, 0.41, 0);
  box(builder, materials.skin, 0.22, 0.21, 0.21, 0, 0.68, 0);
  box(builder, materials.deck, 0.32, 0.08, 0.28, 0, 0.79, 0);
  for (const x of [-0.09, 0.09]) box(builder, materials.trim, 0.12, 0.27, 0.15, x, 0.135, 0);
  scene.add(builder);
  const plotMaterial = new THREE.MeshBasicMaterial({ color: '#f2d386' });
  const entryMaterial = new THREE.MeshBasicMaterial({ color: '#286359' });
  const markerMaterial = new THREE.MeshBasicMaterial({ color: '#fff0ae' });
  const marker = new THREE.Group();
  for (const offset of [-0.44, 0.44]) {
    for (const mesh of [
      box(marker, markerMaterial, 0.9, 0.025, 0.045, 0, 0, offset),
      box(marker, markerMaterial, 0.045, 0.025, 0.9, offset, 0, 0),
    ]) mesh.castShadow = false;
  }
  scene.add(marker);
  const S = YARD_HOUSE_SCALE;
  const localDoor = variant?.door;
  const exteriorZ = variant ? (variant.depth >= 7 ? 6.05 : 5.05) : 4.43;
  const footprint = variant?.footprint ?? (variant ? { x: variant.width / 2 + 0.36, z: lakeside ? 4.96 : variant.depth / 2 + 0.25 } : null);
  const stationModels = porchSample ? createPorchStations(scene, box, variant ? {
    floor: localDoor.floor * S,
    doorX: localDoor.cx * S,
    roomZ: variant.id.startsWith('04') ? -1.93 * S : 0,
    compact: variant.id.startsWith('04') ? 0.62 : variant.id.startsWith('02') ? 0.82 : 1,
    bedInset: variant.id.startsWith('04') ? 0 : variant.id.startsWith('02') ? 0.66 : 1.22,
    outsideShift: exteriorZ - 4.43,
    builtInPorch: Boolean(biome),
  } : null) : null;
  let animation;
  let raf = null;
  let houseView = null;
  let realBuilder = null;
  let furnishing = null;
  let workUntil = 0;
  let walk = null;
  let stationTask = null;
  let bodyTween = null;
  let lying = false;
  let povYaw = 0;
  let povPitch = 0;
  const lidTweens = new Map();
  let rigToRemove = null;
  let occupantZone = 'out';
  const orbit = new THREE.Spherical();
  let drag = null;

  const entrancePath = (variant ? [
    [localDoor.cx * S, 0, exteriorZ],
    ...localDoor.stairs.map(([offset, y]) => [localDoor.cx * S, y * S, (localDoor.z + offset) * S]),
    [localDoor.cx * S, localDoor.floor * S, (localDoor.z + 0.08) * S],
    [localDoor.cx * S, localDoor.floor * S, (localDoor.z - 0.62) * S],
  ] : [
    [-1.08, 0, 4.43], [0, 0, 4.43], [0, 0.204, 3.94], [0, 0.409, 3.55],
    [0, 0.613, 3.21], [0, 0.637, 2.94], [0, 0.637, 2.1],
  ]).map(point => new THREE.Vector3(...point));
  const latchIndex = variant ? entrancePath.length - (biome ? 2 : 4) : 3;
  const porchPath = [[6.74, 0, -0.37], [6.23, 0.204, -0.37], [5.90, 0.409, -0.37],
    [5.55, 0.613, -0.37], [4.10, 0.613, 0]].map(point => new THREE.Vector3(...point));

  function face(point) {
    builder.rotation.y = Math.atan2(builder.position.z - point.z, point.x - builder.position.x);
  }
  function perform(motion, ms, done) {
    if (reducedMotion) { done(); return; }
    stationTask = { motion, until: performance.now() + ms, done };
    scheduleDraw();
  }
  function easeStep(t) { return t * t * (3 - 2 * t); }

  function lieOnBed(down, done) {
    const bed = stationModels.stations[4];
    const to = down ? new THREE.Vector3(bed.group.position.x, bed.target.y + 1.153, bed.group.position.z + 1.08) : bed.target;
    builder.rotation.y = -Math.PI / 2;
    if (reducedMotion) {
      builder.position.copy(to);
      realBuilder.actor.rotation.z = down ? Math.PI / 2 : 0;
      lying = down;
      done();
      scheduleDraw();
      return;
    }
    bodyTween = { from: builder.position.clone(), to, start: performance.now(), down, done };
    scheduleDraw();
  }
  function standFirst(done) {
    if (lying) lieOnBed(false, done);
    else done();
  }
  function animateInteractions(time) {
    for (const [key, tween] of lidTweens) {
      const t = THREE.MathUtils.clamp((time - tween.start) / 460, 0, 1);
      tween.lid.rotation.x = THREE.MathUtils.lerp(tween.from, tween.to, easeStep(t));
      if (t === 1) {
        lidTweens.delete(key);
        tween.done();
      }
    }
    if (!bodyTween) return;
    const { start, from, to, down, done } = bodyTween;
    const t = THREE.MathUtils.clamp((time - start) / 850, 0, 1);
    const eased = easeStep(t);
    builder.position.lerpVectors(from, to, eased);
    builder.position.y += Math.sin(t * Math.PI) * 0.14;
    realBuilder.actor.rotation.z = (down ? eased : 1 - eased) * Math.PI / 2;
    if (t === 1) {
      lying = down;
      bodyTween = null;
      done();
    }
  }
  function aimNpcCamera() {
    const recline = Math.abs(realBuilder.actor.rotation.z) / (Math.PI / 2);
    const bodyAngle = builder.rotation.y + Math.PI * easeStep(recline);
    const yaw = bodyAngle + povYaw;
    const downward = stationTask?.motion === 'reach' ? -0.40 : stationTask?.motion === 'work' ? -0.31 : -0.08;
    const pitch = THREE.MathUtils.clamp(povPitch + THREE.MathUtils.lerp(downward, 1.02, recline), -1.3, 1.45);
    npcCamera.position.copy(builder.position);
    npcCamera.position.x += Math.cos(builder.rotation.y) * 0.13 * (1 - recline);
    npcCamera.position.z -= Math.sin(builder.rotation.y) * 0.13 * (1 - recline) + recline * 1.85;
    npcCamera.position.y += THREE.MathUtils.lerp(1.92, 0.18, recline);
    npcCamera.lookAt(npcCamera.position.x + Math.cos(yaw) * Math.cos(pitch),
      npcCamera.position.y + Math.sin(pitch), npcCamera.position.z - Math.sin(yaw) * Math.cos(pitch));
  }

  function routeOutside(from, to) {
    return exteriorWaypoints([from.x, from.z], [to.x, to.z], houseView?.phase >= 4, footprint)
      .map(([x, z]) => new THREE.Vector3(x, 0, z));
  }
  function aroundStations(zone, target) {
    const from = builder.position.clone();
    const into = zone === 'in' ? entrancePath : zone === 'porch' ? porchPath : [target];
    if (zone === occupantZone && zone !== 'out') return [from, target];
    if (occupantZone === 'out' && zone === 'in') {
      const next = entrancePath.findIndex((point, i) => i <= latchIndex && from.distanceTo(point) < 0.12);
      if (next >= 0) return [from, ...entrancePath.slice(next), target];
    }
    const out = occupantZone === 'in' ? [...entrancePath].reverse() : occupantZone === 'porch' ? [...porchPath].reverse() : [];
    const ground = out.at(-1) ?? from;
    return [from, ...out, ...routeOutside(ground, into[0]), ...into.slice(1), target];
  }
  function travel(points, done) {
    moveAlong(points, performance.now(), Math.min(3600, pathLength(points) * 340), done);
  }
  function hinge(kind, open, done) {
    const door = houseView.model.doors[kind];
    face(door.frame.localToWorld(door.handle?.clone() ?? new THREE.Vector3(0.24, 1.48, 0.30)));
    perform('reach', 140, () => {
      houseView.model.setDoor(kind, open, performance.now(), reducedMotion);
      perform('reach', 515, done);
    });
  }
  function goTo(zone, target, done) {
    standFirst(() => {
      const path = aroundStations(zone, target);
      const throughDoor = (zone === 'in') !== (occupantZone === 'in');
      const complete = () => { occupantZone = zone; done(); };
      if (!throughDoor || houseView.model.doors.front.pivot.rotation.y > 1.64) {
        travel(path, complete);
        return;
      }
      const approach = occupantZone === 'in' ? entrancePath.at(-1) : entrancePath[latchIndex];
      const at = path.indexOf(approach);
      travel(path.slice(0, at + 1), () => hinge('front', true, () => travel(path.slice(at), complete)));
    });
  }
  function swingChest(side, open, done = () => {}) {
    const { lid } = stationModels.chests[side];
    const to = open ? -1.58 : 0;
    if (reducedMotion || lid.rotation.x === to) {
      lid.rotation.x = to;
      done();
      return;
    }
    lidTweens.set(side, { lid, from: lid.rotation.x, to, start: performance.now(), done });
    scheduleDraw();
  }
  function constructionPath(target) {
    const origin = builder.position.clone();
    const fromDeck = origin.y > 4;
    const toDeck = target.y > 4;
    if (fromDeck && toDeck && Math.sign(origin.x) === Math.sign(target.x)) return [origin, target];
    const ladder = point => new THREE.Vector3(point.x, point.y, Math.sign(point.x) * (variant ? variant.depth / 2 + 0.67 : 3.17));
    const start = fromDeck ? ladder(origin) : origin.clone();
    const end = toDeck ? ladder(target) : target.clone();
    return [origin, start, ...routeOutside(start, end), end, target];
  }
  function moveAlong(points, start, duration, done = () => {}) {
    const path = points.filter((point, i) => i === 0 || point.distanceToSquared(points[i - 1]) > 0.00001);
    if (reducedMotion || !duration || path.length < 2) {
      builder.position.copy(points.at(-1));
      done();
      return;
    }
    let total = 0;
    const distances = path.map((point, i) => {
      if (i) total += point.distanceTo(path[i - 1]);
      return total;
    });
    walk = { path, start, duration, total, distances, done };
    scheduleDraw();
  }
  const pathLength = points => points.reduce((total, point, i) => total + (i ? point.distanceTo(points[i - 1]) : 0), 0);

  function walkBuilder(time) {
    if (!walk || time < walk.start) return null;
    const progress = easeStep(Math.min((time - walk.start) / walk.duration, 1)) * walk.total;
    const next = walk.distances.findIndex(distance => distance > progress);
    const segment = (next === -1 ? walk.path.length - 1 : next) - 1;
    const from = walk.path[segment];
    const to = walk.path[segment + 1];
    const length = walk.distances[segment + 1] - walk.distances[segment];
    builder.position.lerpVectors(from, to, (progress - walk.distances[segment]) / length);
    const climbing = Math.abs(from.y - to.y) > 1 && Math.hypot(from.x - to.x, from.z - to.z) < 0.01;
    const angle = climbing ? (from.x > 0 ? Math.PI : 0) : Math.atan2(from.z - to.z, to.x - from.x);
    const turn = angle - builder.rotation.y;
    builder.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.3;
    if (progress < walk.total) return climbing ? 'climb' : 'walk';
    const done = walk.done;
    walk = null;
    done();
    return null;
  }

  function draw(time) {
    raf = null;
    if (animation) {
      const progress = Math.min(1, (time - animation.start) / 255);
      animation.part.scale.y = animation.height * (0.07 + 0.93 * (1 - (1 - progress) ** 3));
      if (progress >= 1) animation = null;
    }
    const doorsMoving = houseView?.model.animateDoors(time);
    const assembling = houseView?.model.animateAssembly(time);
    if (furnishing && time >= furnishing.start) {
      const { site, from, start, duration } = furnishing;
      const t = Math.min((time - start) / duration, 1);
      site.visible = true;
      site.position.y = from + 0.22 * (1 - t) ** 3;
      if (t >= 1) furnishing = null;
    }
    const walking = walkBuilder(time);
    animateInteractions(time);
    const working = time < workUntil;
    if (stationTask && time >= stationTask.until) {
      const done = stationTask.done;
      stationTask = null;
      done();
    }
    if (rigToRemove && !walk) {
      rigToRemove.removeFromParent();
      rigToRemove = null;
    }
    realBuilder?.pose(time, walking ?? stationTask?.motion ?? (working ? 'work' : 'idle'));
    if (firstPerson && realBuilder) aimNpcCamera();
    renderer.render(scene, firstPerson && realBuilder ? npcCamera : camera);
    if (animation || doorsMoving || assembling || furnishing || walk || working || stationTask || bodyTween || lidTweens.size) scheduleDraw();
  }
  function scheduleDraw() {
    if (raf === null) raf = requestAnimationFrame(draw);
  }
  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    npcCamera.aspect = aspect;
    npcCamera.updateProjectionMatrix();
    const span = Math.max(16.3, 22 / aspect) * 0.5;
    Object.assign(camera, { left: -span * aspect, right: span * aspect, top: span, bottom: -span });
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    scheduleDraw();
  }
  function updateCamera() {
    const focusHeight = porchSample ? (floorView === 2 ? 3.45 : floorView === 1 ? 1.0 : 1.8) +
      Math.max(0, camera.zoom - 1) * (floorView ? 1.4 : 5) : (camera.zoom > 1 ? 2 : 0);
    camera.position.setFromSpherical(orbit);
    camera.position.y += focusHeight;
    camera.lookAt(0, focusHeight, 0);
    scheduleDraw();
  }
  function setCamera(number) {
    orbit.setFromVector3(new THREE.Vector3(...views[number]));
    updateCamera();
  }
  function rotate(horizontal, vertical) {
    if (firstPerson) {
      povYaw -= horizontal;
      povPitch = THREE.MathUtils.clamp(povPitch - vertical, -1.25, 1.25);
      scheduleDraw();
      return;
    }
    orbit.theta -= horizontal;
    if (vertical) orbit.phi = THREE.MathUtils.clamp(orbit.phi - vertical, 0.01, Math.PI / 2 - 0.1);
    updateCamera();
  }

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(drag.id);
    canvas.setAttribute('data-dragging', '');
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.pointerType === 'touch' ? 0 : event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (dx || dy) rotate(dx * 0.008, dy * 0.008);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (event.pointerId !== drag?.id) return;
      drag = null;
      canvas.removeAttribute('data-dragging');
    });
  }
  const arrowAngles = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] };
  canvas.addEventListener('keydown', event => {
    const angles = arrowAngles[event.key];
    if (!angles) return;
    event.preventDefault();
    rotate(...angles);
  });
  canvas.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1);
    if (firstPerson) {
      npcCamera.fov = THREE.MathUtils.clamp(npcCamera.fov + pixels * 0.025, 45, 88);
      npcCamera.updateProjectionMatrix();
      scheduleDraw();
      return;
    }
    applyZoom(camera.zoom * Math.exp(-pixels * 0.0015));
    showZoom(camera.zoom > 1.01);
  }, { passive: false });
  function applyZoom(value) {
    camera.zoom = THREE.MathUtils.clamp(value, 0.67, 1.85);
    camera.updateProjectionMatrix();
    updateCamera();
  }

  new ResizeObserver(resize).observe(canvas);
  setCamera(0);
  resize();

  return {
    setCamera,
    isWalking() { return Boolean(walk); },
    isLying() { return lying; },
    setFirstPerson(active) {
      povYaw = 0;
      povPitch = 0;
      realBuilder?.setFirstPerson(active);
      builder.visible = floorView !== 2;
      scheduleDraw();
    },
    setBuilder(character) {
      realBuilder = character;
      builder.clear();
      builder.add(character.actor);
      scheduleDraw();
    },
    interactDoor(kind, open, done) {
      const toggle = () => hinge(kind, open, done);
      if (kind === 'porch') {
        if (occupantZone === 'in') goTo('in', new THREE.Vector3(2.20, 0.637, 0), toggle);
        else goTo('porch', porchPath.at(-1), toggle);
      } else if (occupantZone === 'in') {
        goTo('in', entrancePath.at(-1), toggle);
      } else if (occupantZone === 'out' && Math.abs(builder.position.x) < 0.45 &&
        builder.position.z >= 3.5 && builder.position.z <= 4.44) {
        travel([builder.position.clone(), entrancePath[3]], toggle);
      } else {
        goTo('out', entrancePath[0], () => travel(entrancePath.slice(0, latchIndex + 1), toggle));
      }
    },
    interactChest(side, open, done) {
      const target = stationModels.chests[side].target;
      if (open) swingChest(side === 'left' ? 'right' : 'left', false);
      goTo('in', target, () => {
        face(stationModels.chests[side].lid.getWorldPosition(new THREE.Vector3()));
        perform('reach', 110, () => {
          swingChest(side, open);
          perform('reach', 475, done);
        });
      });
    },
    getUp(done) {
      standFirst(done);
    },
    crossDoor(enter, done) {
      const zone = enter ? 'in' : 'out';
      const target = enter ? entrancePath.at(-1) : entrancePath[0];
      goTo(zone, target, done);
    },
    useUtility(id, done) {
      const indoorDesk = id === 2 && houseView.decor.includes('ground');
      const zone = id >= 4 || indoorDesk ? 'in' : 'out';
      const station = indoorDesk ? stationModels.indoorDesk : stationModels.stations[id - 1];
      if (id === 5 && lying) { done(); return; }
      goTo(zone, station.target, () => {
        face(station.group.getWorldPosition(new THREE.Vector3()));
        if (id === 5) lieOnBed(true, () => perform('rest', 550, done));
        else if (id === 4) done();
        else perform('work', indoorDesk ? 950 : 500, done);
      });
      scheduleDraw();
    },
    setSupplies(supplies) {
      if (houseView) {
        houseView.supplies = supplies;
        stationModels.show(houseView.phase, supplies, houseView.decor, floorView);
      }
      scheduleDraw();
    },
    setRoofVisible(visible) {
      roof.visible = visible;
      scheduleDraw();
    },
    setFloorView(view) {
      if (furnishing) {
        furnishing.site.position.y = furnishing.from;
        furnishing = null;
      }
      if (houseView) {
        houseView.model.finishAssembly();
        houseView.model.show(houseView.revealed, houseView.complete, view);
        stationModels.show(houseView.phase, houseView.supplies, houseView.decor, view);
      }
      if (realBuilder) builder.visible = view !== 2;
      updateCamera();
    },
    setZoom(near) {
      applyZoom(near ? (porchSample ? 1.24 : 1.55) : 1);
    },
    update(frame, animate, houseModel, supplies, speed) {
      const { state, action, revealed = [], decor = [], section, phase = 0 } = frame;
      const decorating = section?.area;
      const before = builder.position.clone();
      houseView?.model.finishAssembly();
      if (furnishing) {
        furnishing.site.position.y = furnishing.from;
        furnishing = null;
      }
      buildings.clear();
      roof.clear();
      guides.clear();
      animation = null;
      houseView = null;
      walk = null;
      stationTask = null;
      bodyTween = null;
      lying = false;
      lidTweens.clear();
      if (stationModels) for (const chest of Object.values(stationModels.chests)) chest.lid.rotation.x = 0;
      if (realBuilder) realBuilder.actor.rotation.z = 0;
      workUntil = 0;
      rigToRemove = null;
      occupantZone = 'out';
      stationModels?.show(phase, supplies, decor, floorView);
      if (realBuilder) builder.visible = floorView !== 2;
      const w = state.plan.width;
      const d = state.plan.depth;
      const edgeX = w / 2;
      const edgeZ = d / 2;
      const { outside } = inspectYard(state);
      const deckHeight = variant?.deck ?? (houseModel ? 5.15 : 0.94);
      if (houseModel) {
        houseView = { model: houseModel, revealed, decor, phase, supplies, complete: state.outcome === 'complete' };
        houseModel.show(revealed, houseView.complete, floorView);
        buildings.add(houseModel.root);
      } else if (state.foundation) {
        box(buildings, materials.foundation, w - 0.04, 0.115, d - 0.04, 0, 0.038, 0);
      }
      for (const sign of [-1, 1]) {
        box(guides, plotMaterial, w, 0.014, 0.035, 0, 0.012, sign * edgeZ).castShadow = false;
        box(guides, plotMaterial, 0.035, 0.014, d, sign * edgeX, 0.012, 0).castShadow = false;
      }
      box(guides, entryMaterial, 0.56, 0.02, 0.56, outside[0], 0.02, outside[1]).castShadow = false;
      marker.visible = Boolean(action?.cell);
      if (action?.cell) {
        markerMaterial.color.set(action.type === 'wall' && action.cell.door ? '#f25836' : '#fff0ae');
        marker.position.set(action.cell.x, 0.034, action.cell.z);
      }

      for (const cell of houseModel ? [] : state.plan.cells) {
        const type = state.blocks[cell.id];
        if (!type) continue;
        const group = new THREE.Group();
        group.position.set(cell.x, 0, cell.z);
        group.rotation.y = cell.axis === 'x' ? 0 : Math.PI / 2;
        buildings.add(group);
        if (type === 'wall') {
          const depth = cell.corner ? 0.91 : 0.24;
          box(group, materials.wall, 0.98, 1.28, depth, 0, 0.64, 0);
          for (const y of [0.08, 0.34, 0.6, 0.86, 1.12]) {
            box(group, materials.trim, 0.99, 0.025, depth + 0.016, 0, y, 0);
          }
        } else {
          for (const x of [-0.41, 0.41]) box(group, materials.door, 0.16, 1.28, 0.28, x, 0.64, 0);
          box(group, materials.door, 0.99, 0.17, 0.29, 0, 1.19, 0);
        }
        if (animate && action.cell?.id === cell.id && action.type === type) {
          group.scale.y = 0.07;
          animation = { part: group, height: 1, start: performance.now() };
        }
      }

      const outward = [[0, 1], [1, 0], [0, -1], [-1, 0]];
      const eave = (side, extra = 0) => {
        const distance = (side % 2 ? edgeX : edgeZ) + (houseModel ? 1.25 : 0.65) + extra;
        return outward[side].map(component => component * distance);
      };
      const displayedRig = state.scaffold ?? (houseModel && animate && action?.type === 'dismantle' && before.y > 4 ? action.side : null);
      if (displayedRig !== null) {
        const side = displayedRig;
        const rig = new THREE.Group();
        const [x, z] = eave(side);
        rig.position.set(x, 0, z);
        rig.rotation.y = (side - 1) * Math.PI / 2;
        buildings.add(rig);
        if (state.scaffold === null) rigToRemove = rig;
        const edge = (side % 2 ? edgeZ : edgeX) + (houseModel ? 0.55 : 0);
        const length = edge * 2 + 0.2;
        const height = deckHeight + 0.66;
        box(rig, materials.deck, 0.88, 0.08, length, 0, deckHeight, 0);
        for (const x of [-0.41, 0.41]) {
          for (const z of [-edge, 0, edge]) {
            box(rig, materials.scaffold, 0.08, height, 0.08, x, height / 2, z);
          }
        }
        for (const y of [deckHeight * 0.55, deckHeight + 0.38, height]) {
          if (y < 0.7 && side === state.plan.side) continue;
          box(rig, materials.scaffold, 0.06, 0.06, length, 0.42, y, 0);
        }
        for (const z of [-edge, edge]) {
          box(rig, materials.scaffold, 0.86, 0.06, 0.06, 0, height, z);
        }
        for (const x of [-0.18, 0.18]) {
          box(rig, materials.scaffold, 0.055, deckHeight + 0.18, 0.065, x, deckHeight / 2 + 0.09, edge + 0.12);
        }
        for (let y = 0.18; y < deckHeight; y += 0.23) {
          box(rig, materials.deck, 0.36, 0.045, 0.07, 0, y, edge + 0.12);
        }
      }

      if (state.roofFrame && !houseModel) {
        const slopeRun = edgeX + 0.14;
        const pitch = 0.25;
        const length = d + 0.28;
        const ridgeHeight = 1.38 + Math.tan(pitch) * slopeRun;
        for (const side of [-1, 1]) {
          const width = slopeRun / Math.cos(pitch);
          const x = side * slopeRun / 2;
          const y = 1.35 + Math.tan(pitch) * slopeRun / 2;
          for (const z of [-edgeZ + 0.12, 0, edgeZ - 0.12]) {
            box(roof, materials.trim, width, 0.1, 0.12, x, y - 0.04, z, -side * pitch);
          }
          if (state.roofSides.includes(side === 1 ? 1 : 3)) {
            box(roof, materials.roof, width, 0.13, length, x, y + 0.04, 0, -side * pitch);
          }
        }
        box(roof, materials.ridge, 0.16, 0.12, length, 0, ridgeHeight, 0);
      }
      if (action?.side !== undefined) {
        const workingAbove = Boolean(section) || action.type === 'roof' || action.type === 'roof-frame';
        const [x, z] = eave(action.side, workingAbove ? 0 : 0.65);
        builder.position.set(x + (action.side % 2 ? 0 : 0.42), workingAbove ? deckHeight + 0.04 : 0,
          z + (action.side % 2 ? 0.42 : 0));
      } else if (action?.cell) {
        const { x, z, axis } = action.cell;
        builder.position.set(x + (axis === 'z' ? 0.66 * (Math.sign(x) || -1) : 0), 0.1,
          z + (axis === 'x' ? 0.66 * Math.sign(z) : 0));
      } else if (decorating && variant) {
        builder.position.copy(entrancePath[0]);
      } else if (decorating) {
        if (decorating === 'upper') builder.position.set(2.68, 0, 4.43);
        else if (decorating === 'outside') builder.position.set(6.76, 0, 1.6);
        else builder.position.copy(entrancePath[0]);
      } else if (section) {
        const { x, z } = houseModel.location(section);
        if (variant) {
          if (Math.abs(x) > Math.abs(z) && Math.abs(x) > 1.4) {
            builder.position.set(Math.sign(x) * (edgeX + 0.65), 0, THREE.MathUtils.clamp(z, -edgeZ, edgeZ));
          } else builder.position.copy(entrancePath[0]);
        } else if (Math.hypot(x, z) < 1.4) {
          builder.position.copy(entrancePath[0]);
        } else if (Math.abs(x) >= Math.abs(z)) {
          const clearPorch = x > 3.6 ? 6.76 : 3.7;
          builder.position.set(Math.sign(x) * Math.max(clearPorch, Math.abs(x) + 0.92), 0, z);
        } else {
          builder.position.set(x, 0, Math.sign(z) * Math.max(3.65, Math.abs(z) + 0.92));
        }
      } else {
        if (houseModel) builder.position.copy(entrancePath[0]);
        else builder.position.set(outside[0], 0.02, outside[1]);
      }
      const facing = section && !decorating ? houseModel.location(section) : new THREE.Vector3(0, 0, 0);
      const faceWork = () => { builder.rotation.y = Math.atan2(builder.position.z - facing.z, facing.x - builder.position.x); };
      let duration = 0;
      if (realBuilder && houseModel && animate) {
        const target = builder.position.clone();
        builder.position.copy(before);
        const path = constructionPath(target);
        const travel = Math.min(2300, pathLength(path) * 170) * speed;
        const install = section ? 400 * speed : 0;
        const now = performance.now();
        duration = travel + install + 70;
        moveAlong(path, now, travel, () => {
          faceWork();
          updateHouseControls();
          updatePhaseControls(phase);
        });
        if (decorating) {
          const site = stationModels.furniture[decorating].group;
          if (site.visible) {
            furnishing = { site, from: site.position.y, start: now + travel, duration: install };
            site.visible = false;
          }
          workUntil = now + travel + install;
        } else if (section) {
          houseModel.beginAssembly(section, now + travel, install);
          workUntil = now + travel + install;
        }
      } else if (realBuilder) {
        faceWork();
      }
      scheduleDraw();
      return duration;
    },
  };
}
