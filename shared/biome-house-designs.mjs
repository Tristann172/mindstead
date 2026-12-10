import { houseSpec } from './lakeside-house-designs.mjs';

export const YARD_BIOMES = {
  lake_camp: { name: 'Bờ Hồ Trăng Sương', background: '#afc5ca' },
  deep_forest: { name: 'Rừng Sâu Phía Bắc', background: '#a5b49d', ground: ['#687951', '#78835b', '#76885d', '#6e8057'], plot: ['#9b8d70', '#a08e72', '#a39579'] },
  rocky_gorge: { name: 'Bãi Đá & Khe Gió', background: '#b5bac2', ground: ['#83817d', '#94918c', '#8e8983', '#9b9992'], plot: ['#a29889', '#aca192', '#a59b8c'] },
  reed_marsh: { name: 'Đầm Lầy Lau Sậy', background: '#a9b7aa', ground: ['#77866a', '#7a8767', '#899272', '#74826b'], plot: ['#958e6e', '#9d9772', '#a19a76'] },
  ancient_ruins: { name: 'Bãi Bồi Tàn Tích Cổ', background: '#c9c2a9', ground: ['#aaa07b', '#b5a784', '#a29b7b', '#aba582'], plot: ['#c1ab8b', '#c8af8d', '#bfa586'] },
};

const collections = {
  deep_forest: {
    prefix: 'forest', wall: '#BA9869', timber: '#856241', trim: '#514536', door: '#5B7551',
    palette: ['#566444', '#414C36', '#6E7C52', '#879363'],
    heights: [0.44, 0.43, 0.34, 0.36, 0.35], pitch: 1.30,
    houses: [
      ['split-cedar-house', 'Nhà Gác Rêu', 'fishing', 'Gác hong củi', 'giá gỗ và bó củi'],
      ['watch-lamp-house', 'Nhà Đèn Tán Thông', 'lantern', 'Hiên ra rừng', 'biển gỗ và bó củi'],
      ['woodwright-house', 'Nhà Xưởng Gỗ Thông', 'workshop', 'Gian xẻ gỗ', 'bàn xẻ và gỗ tròn'],
      ['twin-pine-house', 'Nhà Hai Đầu Hồi', 'tea', 'Hiên đôi dưới tán', 'ghế băng và chậu dương xỉ'],
      ['fern-nursery-house', 'Nhà Ươm Dương Xỉ', 'garden', 'Gian ươm cây rừng', 'khay ươm và chậu dương xỉ'],
    ],
  },
  rocky_gorge: {
    prefix: 'gorge', wall: '#AFABA2', timber: '#898077', trim: '#504D4E', door: '#9B7345',
    palette: ['#555468', '#414254', '#6B6D83', '#8B8998'],
    heights: [0.46, 0.37, 0.32, 0.33, 0.36], pitch: 0.82,
    houses: [
      ['windbreak-house', 'Nhà Đá Né Gió', 'fishing', 'Sân chắn gió', 'băng ghế và hộc đá'],
      ['ridge-beacon-house', 'Nhà Trạm Đèn Khe', 'lantern', 'Thềm né gió', 'biển đồng và phiến đá'],
      ['stonecutters-house', 'Nhà Xưởng Đẽo Đá', 'workshop', 'Gian đẽo đá', 'bàn đục và khối đá'],
      ['twin-slate-house', 'Nhà Song Mái Phiến', 'tea', 'Hiên đá hai gian', 'ghế dài và chậu đá'],
      ['mineral-house', 'Nhà Kho Đá Mẫu', 'garden', 'Gian trưng bày đá', 'kệ và đá mẫu'],
    ],
  },
  reed_marsh: {
    prefix: 'marsh', wall: '#B7A981', timber: '#8B7452', trim: '#50483A', door: '#6D8170',
    palette: ['#BCA16A', '#9D8455', '#CCB47C', '#D7C797'],
    heights: [0.96, 0.71, 0.67, 0.76, 0.67], pitch: 1.05,
    houses: [
      ['reed-stilt-house', 'Nhà Sàn Mái Sậy', 'fishing', 'Sàn cọc ven đầm', 'bó sậy và giỏ đan'],
      ['reed-lantern-house', 'Nhà Đèn Bến Lau', 'lantern', 'Hiên bến lau', 'biển gỗ và giỏ đan'],
      ['reed-weavers-house', 'Nhà Xưởng Đan Sậy', 'workshop', 'Gian đan và hong sậy', 'khung đan và bó sậy'],
      ['twin-reed-house', 'Nhà Hai Mái Lau', 'tea', 'Hiên hóng gió', 'ghế đan và chậu lau'],
      ['marsh-herbal-house', 'Nhà Ươm Cỏ Nước', 'garden', 'Gian ươm cây ngập nước', 'khay ươm và chậu cỏ nước'],
    ],
  },
  ancient_ruins: {
    prefix: 'ruins', wall: '#CBB181', timber: '#998168', trim: '#645746', door: '#5B7184',
    palette: ['#3D557C', '#34435F', '#556F96', '#7E95AD'],
    heights: [0.43, 0.40, 0.32, 0.35, 0.34], pitch: 0.95,
    houses: [
      ['indigo-court-house', 'Nhà Sân Gạch Lam', 'tea', 'Sân gạch có vòm', 'băng đá và chậu gốm'],
      ['old-gate-lamp-house', 'Nhà Đèn Cổng Cũ', 'lantern', 'Hiên cổng đá', 'biển gốm và đá khắc'],
      ['potters-house', 'Nhà Xưởng Gốm Men', 'workshop', 'Gian làm gốm', 'bàn xoay và chum gốm'],
      ['mosaic-terrace-house', 'Nhà Hiên Khảm Đá', 'fishing', 'Sân khảm đá', 'chum và phiến khảm'],
      ['relic-gallery-house', 'Nhà Kho Di Vật', 'garden', 'Gian trưng bày', 'kệ và đồ gốm phục chế'],
    ],
  },
};

function makeDesign(collection, entry, i, biome) {
  const { prefix, wall, timber, trim, door, palette, pitch } = collection;
  const [slug, name, style, annex, finishWork] = entry;
  const floor = collection.heights[i];
  const front = 2.14 + (i % 3) * 0.08;
  const width = (style === 'tea' ? 7.0 : 6.02) + (i % 3) * 0.14;
  const landing = front + (style === 'tea' || style === 'fishing' ? 1.19 : 0.85);
  const eave = floor + 2.54;
  const eaves = [eave + (style === 'workshop' ? 0.68 * pitch : 0), eave];
  const run = front + 0.34;
  const roof = style === 'workshop' ? [[-run, eaves[0] + 0.12], [run, eave - 0.04]]
    : [[-run, eave], [prefix === 'forest' ? -0.19 : 0.06, eave + (style === 'lantern' ? 1.47 : 1.56) * pitch], [run, eave]];
  const annexWork = style === 'workshop' ? ['sàn và thềm gian làm việc', 'cột và khung gian mở']
    : style === 'garden' ? ['bệ gian phụ và thềm cửa', 'khung gian phụ và ô thoáng']
      : ['sàn hiên và bậc lên', 'khung hiên và lan can'];
  return houseSpec({
    id: `${prefix}-${slug}`, name, style, width, front, floor,
    doorX: style === 'tea' ? -1.75 : -1.10, landing, eaves, roof, pitch,
    palette, wall, timber, trim, door, annex, annexWork, finishWork,
    lastWork: style === 'lantern' ? 'lắp trọn tháp đèn trên mái' : null,
  }, biome);
}

export const BIOME_HOUSES = Object.fromEntries(Object.entries(collections).flatMap(([biome, collection]) =>
  collection.houses.map((entry, i) => {
    const spec = makeDesign(collection, entry, i, biome);
    return [spec.id, spec];
  })));
