const designs = [
  {
    key: 'lake-fishing-stilt', id: '13-lake-fishing-stilt', name: 'Nhà sàn Bến Câu',
    style: 'fishing', width: 6.25, front: 2.06, floor: 0.76, doorX: -1.1, landing: 3.63,
    eaves: [3.36, 3.36], roof: [[-2.42, 3.36], [-0.23, 5.05], [2.32, 3.36]],
    palette: ['#3F737A', '#325963', '#56888D', '#83A9AA'],
    wall: '#BAC8B7', timber: '#817769', trim: '#434D48', door: '#48777A',
    annex: 'Sàn câu trên cọc', annexWork: ['sàn câu và bậc gỗ', 'lan can và giá phơi lưới'],
    finishWork: 'lưới, giỏ cá và phao',
  },
  {
    key: 'lake-lantern-house', id: '14-lake-lantern-house', name: 'Nhà đèn Bờ Hồ',
    style: 'lantern', width: 6.35, front: 2.13, floor: 0.39, doorX: -1.0, landing: 3.38,
    eaves: [3.02, 3.02], roof: [[-2.49, 3.02], [0, 4.66], [2.39, 3.02]],
    palette: ['#4B5978', '#373F5B', '#647597', '#8B9EB1'],
    wall: '#DED8C4', timber: '#9A8C74', trim: '#534B42', door: '#6A5769',
    annex: 'Hiên đón khách', annexWork: ['sàn hiên và thềm cửa', 'cột hiên và xà đỡ'],
    finishWork: 'biển hiệu và trang trí hiên', lastWork: 'lắp trọn tháp đèn trên mái',
  },
  {
    key: 'lake-boat-workshop', id: '15-lake-boat-workshop', name: 'Nhà xưởng Thuyền',
    style: 'workshop', width: 6.05, front: 2.29, floor: 0.36, doorX: -1.13, landing: 3.16,
    eaves: [3.40, 2.91], roof: [[-2.69, 3.80], [2.66, 2.84]],
    palette: ['#53796F', '#3F5855', '#719285', '#9EAD91'],
    wall: '#C5B393', timber: '#987B5A', trim: '#57473B', door: '#55716B',
    annex: 'Gian sửa thuyền', annexWork: ['sàn đặt thuyền và bậc gỗ', 'cột chống và xà gian mở'],
    finishWork: 'thuyền gỗ, mái chèo và giá dụng cụ',
  },
  {
    key: 'lake-twin-gable-teahouse', id: '16-lake-twin-gable-teahouse', name: 'Nhà trà Hai Mái',
    style: 'tea', width: 7.2, front: 2.20, floor: 0.35, doorX: -1.8, landing: 3.58,
    eaves: [2.87, 2.87], roof: [[-2.58, 2.87], [2.46, 2.87]],
    palette: ['#778777', '#5A6A62', '#98A58D', '#C0C2A3'],
    wall: '#E6DABD', timber: '#B09572', trim: '#665647', door: '#738477',
    annex: 'Sân trà hai gian', annexWork: ['sân gỗ và bậc lên sảnh', 'hàng cột và vách lam'],
    finishWork: 'bàn trà, ghế băng và chậu cây',
  },
  {
    key: 'lake-mist-glasshouse', id: '17-lake-mist-glasshouse', name: 'Nhà vườn Kính Sương',
    style: 'garden', width: 6.05, front: 2.26, floor: 0.40, doorX: -1.10, landing: 3.24,
    eaves: [3.08, 3.08], roof: [[-2.63, 3.08], [-0.08, 4.52], [2.59, 3.08]],
    palette: ['#647881', '#465961', '#819199', '#AFB8B2'],
    wall: '#D4DAD0', timber: '#708279', trim: '#45584E', door: '#597C68',
    annex: 'Nhà kính bên hông', annexWork: ['bệ nhà kính và bậc thềm', 'khung kính và ô thoáng'],
    finishWork: 'luống cây và chậu ươm',
  },
];

export function houseSpec(design, biome = 'lake_camp') {
  const { id, name, style, width, front, floor, doorX, landing, eaves, annex, annexWork, finishWork, lastWork } = design;
  const count = Math.ceil(floor / 0.19);
  const stairs = Array.from({ length: count + 1 }, (_, i) => [landing - front + (count - i) * 0.235, floor * i / count]);
  const sideWing = ['workshop', 'garden'].includes(style);
  return {
    id, name, biome, design,
    width: Math.ceil((width + (sideWing ? 2.05 : 0.42)) * 1.25),
    depth: 8, deck: Math.max(...eaves) * 1.25 - 0.19,
    footprint: {
      x: (width / 2 + 0.34) * 1.25,
      maxX: (width / 2 + (sideWing ? 2.1 : 0.34)) * 1.25,
      z: (front + 0.34) * 1.25, maxZ: (landing + 0.24) * 1.25,
    },
    door: { node: 4, hinge: true, cx: doorX, z: front, offset: 0.105, floor, head: floor + 2.13, half: 0.56, stairs },
    names: [biome === 'lake_camp' ? 'Móng ven hồ' : 'Móng nhà', 'Tầng 1', annex, 'Lợp mái', 'Hoàn thiện'],
    lastSection: lastWork ? [lastWork, [12]] : null,
    steps: [
      [[biome === 'reed_marsh' || (biome === 'lake_camp' && style === 'fishing') ? 'cọc chịu lực và đế đá' : 'móng đá chìm', [1]]],
      [['sàn, khung và vách tầng 1', [2, 3]], ['cửa chính và kính cửa sổ', [4, 5]]],
      [[annexWork[0], [6]], [annexWork[1], [7]]],
      [['xà mái và đầu hồi', [8]], ['mái chính và mái công trình phụ', [9, 10]]],
      [[finishWork, [11]]],
    ],
  };
}

export const LAKESIDE_HOUSES = Object.fromEntries(designs.map(design => [design.key, houseSpec(design)]));
