// Menu chính (hiện sau khi đăng nhập): chọn chế độ chơi, chọn bản đồ, Hướng dẫn, Skin, Nhiệm vụ / Battle pass.
// Chỉ là dữ liệu + hàm thuần, không đụng DOM. Client (agy) vẽ menu từ các danh sách dưới đây,
// rồi gọi launchUrl(...) để biết cần mở trang nào, và parseLaunch(location.search) để biết đang vào chế độ nào.
//
// Vì sao có tham số trên địa chỉ: tải lại trang (F5) hay bấm "Đổi bản đồ" vẫn vào lại đúng chế độ;
// bỏ tham số (về "/") thì hiện lại menu.

/** Các bản đồ của Làng thường (và của Hướng dẫn: hướng dẫn dựng làng tập sự riêng trên bản đồ này). */
export const MENU_MAPS = [
  {
    id: 'lake',
    name: 'Bờ Hồ Trăng Sương',
    preview: './map-previews/lake.jpg',
    blurb: 'Làng tròn quanh hồ, đường đi ngắn. Dễ cho người mới.',
  },
  {
    id: 'valley',
    name: 'Thung lũng ven suối',
    preview: './map-previews/valley.jpg',
    blurb: 'Thung lũng dài có suối, 5 vùng tài nguyên. Đi xa hơn, nhiều lựa chọn hơn.',
  },
];
export const MAP_IDS = MENU_MAPS.map(m => m.id);
export const DEFAULT_MAP = 'lake';

/**
 * Các chế độ chơi.
 *   page       : trang sẽ mở ('/' = trang làng; trang khác thì chuyển hẳn sang đó)
 *   maps       : chọn được bản đồ nào (rỗng = chế độ có bản đồ riêng, không cần chọn)
 *   needsServer: cần máy chủ (bản chơi đơn mở thẳng file thì làm mờ / ẩn)
 *   shared     : thế giới chung với người khác (true) hay riêng mình (false)
 */
export const MENU_MODES = [
  {
    id: 'village',
    icon: '🏡',
    name: 'Làng thường',
    blurb: 'Thế giới chung với mọi người. Nhân vật của bạn tự sống, bạn dạy họ khôn lên từng ngày.',
    page: '/',
    maps: ['lake', 'valley'],
    needsServer: false,
    shared: true,
  },
  {
    id: 'duel',
    icon: '⚔️',
    name: 'Đấu Làng 1v1',
    blurb: 'Hai làng thi đấu 20 phút trên bản đồ Thung Lũng Đôi. Có xếp hạng.',
    page: '/duel.html',
    maps: [],
    needsServer: true,
    shared: true,
  },
  {
    id: 'arena',
    icon: '🥊',
    name: 'Đấu Trường Cổ Vật',
    blurb: 'Đánh tay đôi 2–3 phút bằng Đấm bốc, Vật, Kiếm hoặc Cung. Giữ đủ 7 cổ vật đủ lâu là thắng.',
    page: '/arena.html',
    maps: [],
    needsServer: true,
    shared: true,
  },
  {
    id: 'forest',
    icon: '🌲',
    name: 'Rừng Ánh Sáng',
    blurb: 'Khu rừng riêng để dạo chơi và khám phá.',
    page: './forest.html',
    maps: [],
    needsServer: false,
    shared: false,
  },
];

/** Chế độ Hướng dẫn: không nằm trong danh sách chế độ chơi, có mục riêng ở menu. */
export const TUTORIAL_MODE = {
  id: 'tutorial',
  icon: '❓',
  name: 'Hướng dẫn',
  blurb: 'Làng tập sự riêng của bạn, trời yên, không sói: học cách chơi từng bước rồi mới vào làng thật.',
  page: '/',
  maps: ['lake', 'valley'],
  needsServer: false,
  shared: false,
};

/**
 * Các mục (tab) của menu chính, theo thứ tự hiện.
 *   soon: chưa làm, hiện nhãn "Sắp có" và mô tả để người chơi biết sắp có gì.
 */
export const MENU_TABS = [
  { id: 'play', icon: '▶️', name: 'Chơi', soon: false, blurb: 'Chọn chế độ và bản đồ.' },
  { id: 'tutorial', icon: '❓', name: 'Hướng dẫn', soon: false, blurb: TUTORIAL_MODE.blurb },
  { id: 'skins', icon: '🎨', name: 'Skin', soon: true, blurb: 'Trang phục và màu sắc cho nhân vật của bạn.' },
  { id: 'pass', icon: '🎟️', name: 'Nhiệm vụ & Battle pass', soon: true, blurb: 'Nhiệm vụ hằng ngày, hằng tuần và phần thưởng theo mùa.' },
];

const MODE_BY_ID = new Map([...MENU_MODES, TUTORIAL_MODE].map(m => [m.id, m]));

export const menuMode = id => MODE_BY_ID.get(id) || null;

/** Những chế độ chơi được ở cách chạy này (online = có máy chủ). */
export function availableModes(online = true) {
  return MENU_MODES.map(m => ({ ...m, disabled: m.needsServer && !online }));
}

/**
 * Địa chỉ trang cần mở cho lựa chọn ở menu. Trả về null nếu lựa chọn không hợp lệ.
 * Ví dụ: launchUrl({ mode: 'village', map: 'valley' }) → '/?play=village&map=valley'
 *        launchUrl({ mode: 'duel' })                    → '/duel.html'
 * keep: tham số đang có cần giữ (vd 'offline', 'server') khi chuyển trong cùng trang làng.
 */
export function launchUrl({ mode, map } = {}, keep = '') {
  const m = menuMode(mode);
  if (!m) return null;
  if (m.page !== '/') return m.page;
  const params = new URLSearchParams(keep);
  for (const k of [...params.keys()]) if (!KEEP_PARAMS.includes(k)) params.delete(k);
  params.set('play', m.id);
  params.set('map', m.maps.includes(map) ? map : m.maps[0] || DEFAULT_MAP);
  return `?${params.toString()}`;
}

/** Tham số giữ lại khi đổi chế độ (cách kết nối máy chủ / chơi đơn). */
const KEEP_PARAMS = ['offline', 'server'];

/**
 * Đọc chế độ từ địa chỉ trang làng. Trả về { mode, map } hoặc null (= hiện menu).
 * Chỉ nhận chế độ mở ở trang làng ('village', 'tutorial').
 */
export function parseLaunch(search = '') {
  const params = new URLSearchParams(search);
  const m = menuMode(params.get('play'));
  if (!m || m.page !== '/') return null;
  const map = params.get('map');
  return { mode: m.id, map: m.maps.includes(map) ? map : m.maps[0] || DEFAULT_MAP };
}

/** Địa chỉ quay về menu chính (giữ cách kết nối). */
export function menuUrl(search = '') {
  const params = new URLSearchParams(search);
  for (const k of [...params.keys()]) if (!KEEP_PARAMS.includes(k)) params.delete(k);
  const q = params.toString();
  return q ? `?${q}` : './';
}
