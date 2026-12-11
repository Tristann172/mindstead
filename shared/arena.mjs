// Đấu Trường Cổ Vật: đánh tay đôi 1v1 kiểu võ hiệp, nhịp nhanh (2–3 phút).
//
// Luật chính:
// - Trên sân có 7 cổ vật (RELIC_COUNT). Đi qua thì nhặt. Ai giữ ĐỦ 7 cổ vật liên tục `holdSeconds` giây (15 giây ở Sân Đình)
//   thì thắng ngay.
// - Bị trúng đòn mạnh (từ DROP_DMG sát thương) thì rơi 1 cổ vật; đòn Ôm quật của Vật làm rơi 2; bị Kết liễu rơi 2;
//   gục (hết máu) thì rơi hết. Gục xong 3 giây thì dậy lại ở góc của mình, đầy máu, được che chắn 1,5 giây.
// - Mang càng nhiều cổ vật thì đi càng chậm (mỗi cổ vật chậm 3%).
// - Gượng dậy: khi đối thủ đang giữ đủ 7 cổ vật, mình chạy nhanh hơn 15% (RALLY_SPEED) cho tới khi họ rơi bớt.
// - Hết giờ: ai giữ nhiều cổ vật hơn thắng; bằng nhau thì ai hạ đối thủ nhiều lần hơn; vẫn bằng thì ai còn nhiều máu (%) hơn;
//   vẫn bằng thì hoà.
//
// Hệ võ hiệp, bản ĐƠN GIẢN (11/12/2026, theo yêu cầu người chơi):
// - Cơ bản ai cũng có: đòn nhẹ (đánh liền thành chuỗi `chain`, cú cuối mạnh nhất), đòn mạnh, né, đỡ / gạt đòn.
// - Chiêu mở dần theo BẬC Đấu Trường (shared/arena-progress.mjs), lưu ở `unlocks` của từng đấu sĩ:
//     skill — VÕ HỌC của binh khí (act 'skill', hồi chiêu riêng cho từng binh khí);
//     swap  — mang binh khí phụ và đổi binh khí (act 'swap'; chỉ đổi lúc rảnh hoặc đang đỡ);
//     art   — KHÍ CÔNG chung (act 'art': Thái Cực Chưởng, không đỡ được).
//   Chưa mở thì nút đó không làm gì (canDo = false), não máy cũng không chọn được.
// - Đã BỎ: thanh Thế / vỡ thế / kết liễu, và "chuyển binh liên chiêu". Các trường poise / broken / swapBonus vẫn gửi cho
//   client (poise luôn đầy, broken luôn 0, swapBonus luôn false) để giao diện cũ không lỗi.
// - GẠT ĐÒN (mọi binh khí): giơ đỡ ngay trước khi đòn cận chiến tới (DEFLECT_WINDOW giây đầu của thế đỡ) thì không mất máu,
//   người đánh bị khựng. Kiếm gạt rộng hơn và làm choáng lâu hơn.
// - Đòn sáng ĐỎ (`glow: 'red'`): không đỡ, không gạt được, phải né. Đòn sáng VÀNG (`glow: 'gold'`): đòn nặng, gạt được.
//
// Lối đánh / binh khí (WEAPONS): Đấm bốc, Vật, Kiếm, Cung (chọn làm binh khí chính, STYLES) + Song đao, Thương, Côn,
// Thiết Phiến, Đại Chuỳ, Phi Tiêu, Nhuyễn Tiên, Ưng Trảo (chỉ làm binh khí phụ, SIDE_WEAPONS).
// Góc nhìn thứ nhất: client gửi thêm `aim` (góc nhìn, radian) trong tin input thì người chơi tự ngắm (hướng mặt = aim),
// ra đòn chỉ tự xoay về đối thủ khi họ nằm trong AIM_ASSIST độ quanh tâm ngắm. Không gửi aim thì tự khoá mục tiêu như cũ. Khắc chế: đỡ chặn đòn đánh (trừ đòn đỏ), đòn đỏ thắng người đứng đỡ, né (có lúc bất tử) thắng đòn chậm,
// đòn nhẹ nhanh cắt ngang đòn nặng đang vung, gạt đúng lúc thắng đòn vàng. Đỡ chỉ chặn được đòn từ phía trước.
//
// Thuần JS, không DOM, không mạng: máy chủ, công cụ luyện não và test dùng chung.
// Toạ độ: sân tròn tâm (0, 0) trên mặt phẳng x–z. Hướng mặt `face` là góc θ với vectơ hướng (sin θ, cos θ).
// Bản đồ đối xứng qua tâm: phía 1 là phía 0 lật (x, z) → (−x, −z).

export const TICK_SECONDS = 0.05;
export const RELIC_COUNT = 7;
export const FIGHTER_R = 0.6;
export const RELIC_PICK_R = 1.2;
export const DROP_DMG = 12;
export const RESPAWN_SECONDS = 3;
export const SPAWN_SHIELD = 1.5;
export const STAMINA_MAX = 100;
export const STAMINA_REGEN = 20; // mỗi giây khi đứng yên / đi lại
export const CARRY_SLOW = 0.03; // mỗi cổ vật
export const BACKPEDAL = 0.7; // đi lùi chỉ nhanh bằng chừng này lần đi tới
export const PRESS_BUFFER = 0.25; // bấm đòn khi đang bận thì đòn được giữ chờ trong chừng này giây
export const BLOCK_ARC = 75; // độ: đỡ được đòn tới trong góc ±75° trước mặt
export const RALLY_SPEED = 0.15; // đối thủ đang giữ đủ 7 cổ vật thì mình chạy nhanh hơn chừng này (để còn đuổi kịp)
export const POISE_MAX = 100; // không còn dùng (đã bỏ hệ Thế), giữ để client cũ vẽ thanh đầy
export const DEFLECT_WINDOW = 0.18; // gạt đòn: giây đầu của thế đỡ
export const DEFLECT_STUN = 0.45; // người bị gạt khựng chừng này giây (Kiếm gạt: lâu hơn)
export const SWAP_CD = 1.0;
export const COMBO_WINDOW = 1.2;
export const AIM_ASSIST = 30; // độ: góc nhìn thứ nhất, đối thủ lệch tâm ngắm ít hơn chừng này thì ra đòn tự xoay về họ
/** Chiêu mở theo bậc. Không truyền `unlocks` khi tạo trận (công cụ luyện, test cũ) thì mở hết. */
export const UNLOCK_KEYS = ['skill', 'swap', 'art'];
export const ALL_UNLOCKED = Object.freeze({ skill: true, swap: true, art: true });
export const cleanUnlocks = u => (u && typeof u === 'object' ? Object.fromEntries(UNLOCK_KEYS.map(k => [k, Boolean(u[k])])) : { ...ALL_UNLOCKED });
export const ACTS = ['light', 'heavy', 'dodge', 'skill', 'art', 'swap'];
const MAX_EVENTS = 60;

// Mỗi binh khí: máu / tốc độ / giáp / tỉ lệ đỡ chặn, đòn nhẹ (chuỗi `chain`), đòn mạnh, né, chiêu võ học `skill`.
// Trường của đòn: range, arc (độ), windup, recover, cd, dmg, stamina, hitstun, knock; tuỳ chọn: ranged/speed (bắn),
// shots/spread (bắn nhiều mũi), dash (lao tới khi vung), hits/interval (đánh nhiều nhát), unblockable (đỏ), armored
// (đang vung không bị đòn nhẹ cắt), drops (rơi cổ vật), poise (không còn dùng).
export const STYLES = {
  boxer: {
    id: 'boxer', icon: '🥊', name: 'Đấm bốc',
    blurb: 'Đấm nhanh, lách né giỏi. Chuỗi 3 cú đấm nhẹ, cú thứ ba mạnh gấp rưỡi. Võ học: Liên Hoàn Quyền lao tới đấm 3 cú.',
    hp: 100, speed: 6.4, armor: 0, block: 0.75, lockRange: 10,
    light: { name: 'Đấm thẳng', range: 1.9, arc: 70, windup: 0.08, recover: 0.14, cd: 0.28, dmg: 6, stamina: 5, hitstun: 0.2, knock: 0.4 },
    heavy: { name: 'Đấm móc', range: 2.0, arc: 80, windup: 0.3, recover: 0.3, cd: 0.9, dmg: 15, stamina: 18, hitstun: 0.45, knock: 1.5 },
    dodge: { name: 'Lách người', dist: 3.2, time: 0.18, iframes: 0.22, recover: 0.08, cd: 1.0, stamina: 14 },
    skill: { name: 'Liên Hoàn Quyền', range: 2.0, arc: 90, windup: 0.22, dash: 3, hits: 3, interval: 0.12, recover: 0.3, cd: 7, dmg: 6, stamina: 18, hitstun: 0.3, knock: 0.4, poise: 14 },
    chain: [1, 1, 1.5],
    second: 'dao',
  },
  wrestler: {
    id: 'wrestler', icon: '🤼', name: 'Vật',
    blurb: 'Trâu, khó gục. Ôm quật (đỏ) xuyên thế đỡ, quật văng xa, rơi 2 cổ vật. Võ học: Thiết Sơn Kháo húc vai phá thế.',
    hp: 130, speed: 5.9, armor: 0.15, block: 0.6, lockRange: 10,
    light: { name: 'Xô đẩy', range: 1.8, arc: 80, windup: 0.14, recover: 0.2, cd: 0.45, dmg: 6, stamina: 6, hitstun: 0.35, knock: 1.0 },
    heavy: { name: 'Ôm quật', range: 2.0, arc: 80, windup: 0.3, recover: 0.45, cd: 1.2, dmg: 18, stamina: 22, hitstun: 1.0, knock: 4.5, unblockable: true, armored: true, drops: 2 },
    dodge: { name: 'Lùi thấp', dist: 2.4, time: 0.2, iframes: 0.2, recover: 0.12, cd: 1.2, stamina: 14 },
    skill: { name: 'Thiết Sơn Kháo', range: 1.9, arc: 90, windup: 0.35, dash: 4.5, recover: 0.45, cd: 8, dmg: 14, stamina: 20, hitstun: 0.6, knock: 3.5, armored: true, poise: 50 },
    chain: [1, 1.3],
    second: 'spear',
  },
  sword: {
    id: 'sword', icon: '🗡️', name: 'Kiếm',
    blurb: 'Đòn xa hơn tay không, gạt đòn giỏi nhất (choáng lâu). Võ học: Kiếm Khí chém ra luồng khí bay xa.',
    hp: 95, speed: 5.9, armor: 0, block: 0.6, lockRange: 10,
    light: { name: 'Chém ngang', range: 2.8, arc: 110, windup: 0.16, recover: 0.22, cd: 0.45, dmg: 9, stamina: 9, hitstun: 0.25, knock: 0.8 },
    heavy: { name: 'Đâm thẳng', range: 3.5, arc: 36, windup: 0.42, recover: 0.35, cd: 1.2, dmg: 20, stamina: 20, hitstun: 0.5, knock: 1.8 },
    dodge: { name: 'Lướt bước', dist: 3.0, time: 0.2, iframes: 0.2, recover: 0.1, cd: 1.1, stamina: 14 },
    skill: { name: 'Kiếm Khí', ranged: true, range: 11, speed: 22, windup: 0.3, recover: 0.3, cd: 7, dmg: 12, stamina: 16, hitstun: 0.3, knock: 1.0, poise: 25 },
    parry: { window: 0.25, stun: 0.7 },
    chain: [1, 1.1, 1.4],
    second: 'spear',
  },
  archer: {
    id: 'archer', icon: '🏹', name: 'Cung',
    blurb: 'Bắn từ xa, yếu khi bị áp sát (đòn nhẹ thành cú đá đẩy). Kéo căng dây để bắn phát mạnh. Võ học: Tam Liên Tiễn bắn 3 mũi.',
    hp: 80, speed: 6.1, armor: 0, block: 0.4, lockRange: 24,
    light: { name: 'Bắn nhanh', ranged: true, range: 22, speed: 30, windup: 0.24, recover: 0.18, cd: 0.55, dmg: 7, stamina: 7, hitstun: 0.08, knock: 0.2 },
    heavy: { name: 'Kéo căng', ranged: true, range: 26, speed: 40, windup: 0.75, recover: 0.25, cd: 1.4, dmg: 20, stamina: 18, hitstun: 0.4, knock: 1.4 },
    kick: { name: 'Đá đẩy', range: 1.8, arc: 90, windup: 0.12, recover: 0.25, cd: 1.5, dmg: 4, stamina: 10, hitstun: 0.3, knock: 2.5 },
    kickWithin: 2.3, // đòn nhẹ thành cú đá khi đối thủ ở gần hơn chừng này
    dodge: { name: 'Lăn lùi', dist: 4.0, time: 0.22, iframes: 0.25, recover: 0.15, cd: 1.5, stamina: 18 },
    skill: { name: 'Tam Liên Tiễn', ranged: true, range: 20, speed: 32, shots: 3, spread: 14, windup: 0.35, recover: 0.25, cd: 8, dmg: 7, stamina: 16, hitstun: 0.15, knock: 0.4, poise: 10 },
    second: 'dao',
  },
};
export const STYLE_IDS = Object.keys(STYLES);

/** Binh khí chỉ dùng làm binh khí phụ. */
export const SIDE_WEAPONS = {
  dao: {
    id: 'dao', icon: '⚔️', name: 'Song đao',
    blurb: 'Hai thanh đao ngắn, chém dồn dập 4 nhát. Đòn mạnh xoáy tròn quanh người. Võ học: Loạn Hoa Trảm lao tới chém 4 nhát.',
    hp: 95, speed: 6.3, armor: 0, block: 0.55, lockRange: 10,
    light: { name: 'Liên trảm', range: 2.1, arc: 100, windup: 0.1, recover: 0.14, cd: 0.3, dmg: 5, stamina: 5, hitstun: 0.2, knock: 0.3 },
    heavy: { name: 'Xoáy đao', range: 2.3, arc: 360, windup: 0.32, recover: 0.3, cd: 1.0, dmg: 13, stamina: 18, hitstun: 0.4, knock: 1.6 },
    dodge: { name: 'Ảnh bộ', dist: 3.4, time: 0.18, iframes: 0.22, recover: 0.08, cd: 1.0, stamina: 13 },
    skill: { name: 'Loạn Hoa Trảm', range: 2.1, arc: 110, windup: 0.18, dash: 4, hits: 4, interval: 0.1, recover: 0.3, cd: 7, dmg: 5, stamina: 18, hitstun: 0.25, knock: 0.3, poise: 10 },
    chain: [1, 1, 1.2, 1.8],
  },
  spear: {
    id: 'spear', icon: '🔱', name: 'Thương',
    blurb: 'Dài nhất trong các binh khí cận chiến. Đòn mạnh quét nửa vòng. Võ học: Hồi Mã Thương quét tròn hất văng.',
    hp: 105, speed: 6.0, armor: 0, block: 0.65, lockRange: 10,
    light: { name: 'Đâm thương', range: 3.4, arc: 40, windup: 0.18, recover: 0.22, cd: 0.5, dmg: 8, stamina: 8, hitstun: 0.25, knock: 0.9 },
    heavy: { name: 'Quét thương', range: 3.2, arc: 200, windup: 0.4, recover: 0.35, cd: 1.2, dmg: 16, stamina: 20, hitstun: 0.45, knock: 2.0 },
    dodge: { name: 'Chống thương lùi', dist: 3.0, time: 0.2, iframes: 0.2, recover: 0.12, cd: 1.2, stamina: 14 },
    skill: { name: 'Hồi Mã Thương', range: 3.5, arc: 360, windup: 0.4, recover: 0.4, cd: 9, dmg: 15, stamina: 20, hitstun: 0.6, knock: 3.5, poise: 35 },
    chain: [1, 1.15, 1.5],
  },
  // --- Binh khí mới (11/12/2026). `like`: binh khí gốc gần giống nhất, để não máy (đầu vào cố định) hiểu được
  //     mà không phải luyện lại / bỏ não bot người chơi đã dạy. knock âm = kéo đối thủ lại gần.
  con: {
    id: 'con', icon: '🥢', name: 'Côn', like: 'spear',
    blurb: 'Gậy dài, đánh đều tay. Đòn mạnh quay côn trúng mọi phía. Võ học: Phong Ma Côn quay tròn đánh 3 vòng.',
    hp: 100, speed: 6.1, armor: 0, block: 0.65, lockRange: 10,
    light: { name: 'Điểm côn', range: 3.2, arc: 70, windup: 0.14, recover: 0.2, cd: 0.4, dmg: 8, stamina: 7, hitstun: 0.25, knock: 0.8 },
    heavy: { name: 'Phong hoả luân', range: 3.0, arc: 360, windup: 0.34, recover: 0.32, cd: 1.1, dmg: 15, stamina: 20, hitstun: 0.45, knock: 2.2 },
    dodge: { name: 'Chống côn nhảy', dist: 3.4, time: 0.2, iframes: 0.22, recover: 0.1, cd: 1.1, stamina: 14 },
    skill: { name: 'Phong Ma Côn', range: 2.9, arc: 360, windup: 0.3, hits: 3, interval: 0.15, recover: 0.4, cd: 8, dmg: 6, stamina: 20, hitstun: 0.3, knock: 0.8 },
    chain: [1, 1.1, 1.3],
  },
  quat: {
    id: 'quat', icon: '🪭', name: 'Thiết Phiến', like: 'sword',
    blurb: 'Quạt sắt: gạt đòn dễ, đòn mạnh điểm huyệt làm đối thủ đứng hình lâu. Võ học: Phiến Phong quạt ra 5 lưỡi gió.',
    hp: 90, speed: 6.4, armor: 0, block: 0.6, lockRange: 10,
    light: { name: 'Phiến chém', range: 2.2, arc: 100, windup: 0.1, recover: 0.16, cd: 0.32, dmg: 5, stamina: 5, hitstun: 0.2, knock: 0.4 },
    heavy: { name: 'Điểm huyệt', range: 2.4, arc: 40, windup: 0.3, recover: 0.3, cd: 1.0, dmg: 11, stamina: 16, hitstun: 0.7, knock: 0.4 },
    dodge: { name: 'Phiêu bộ', dist: 3.2, time: 0.18, iframes: 0.22, recover: 0.08, cd: 1.0, stamina: 13 },
    skill: { name: 'Phiến Phong', ranged: true, range: 9, speed: 20, shots: 5, spread: 12, windup: 0.3, recover: 0.3, cd: 8, dmg: 4, stamina: 16, hitstun: 0.15, knock: 0.6 },
    parry: { window: 0.26, stun: 0.55 },
    chain: [1, 1, 1.4],
  },
  chuy: {
    id: 'chuy', icon: '🔨', name: 'Đại Chuỳ', like: 'wrestler',
    blurb: 'Nặng và chậm nhưng mỗi cú đều đau. Đòn mạnh (đỏ) nện xuyên thế đỡ, rơi 2 cổ vật. Võ học: Thiên Cân Trụy dậm đất chấn tròn.',
    hp: 120, speed: 5.8, armor: 0, block: 0.7, lockRange: 10,
    light: { name: 'Nện chuỳ', range: 2.4, arc: 90, windup: 0.2, recover: 0.24, cd: 0.55, dmg: 12, armored: true, stamina: 10, hitstun: 0.45, knock: 1.0 },
    heavy: { name: 'Thái Sơn Áp Đỉnh', range: 2.6, arc: 100, windup: 0.45, recover: 0.45, cd: 1.6, dmg: 22, stamina: 26, hitstun: 0.7, knock: 2.5, unblockable: true, armored: true, drops: 2 },
    dodge: { name: 'Lăn nặng', dist: 2.8, time: 0.2, iframes: 0.22, recover: 0.12, cd: 1.1, stamina: 14 },
    skill: { name: 'Thiên Cân Trụy', range: 3.2, arc: 360, windup: 0.5, dash: 2, recover: 0.5, cd: 10, dmg: 16, stamina: 24, hitstun: 0.8, knock: 3.5, armored: true },
    chain: [1, 1.5],
  },
  tieu: {
    id: 'tieu', icon: '🎯', name: 'Phi Tiêu', like: 'archer',
    blurb: 'Ném tiêu nhanh ở tầm trung, bị áp sát thì thúc gối đẩy ra. Võ học: Mãn Thiên Hoa Vũ ném 7 mũi xoè quạt.',
    hp: 85, speed: 6.4, armor: 0, block: 0.45, lockRange: 18,
    light: { name: 'Phóng tiêu', ranged: true, range: 14, speed: 34, windup: 0.16, recover: 0.16, cd: 0.45, dmg: 4, stamina: 6, hitstun: 0.1, knock: 0.2 },
    heavy: { name: 'Song tiêu', ranged: true, range: 16, speed: 36, shots: 2, spread: 6, windup: 0.4, recover: 0.2, cd: 1.1, dmg: 9, stamina: 14, hitstun: 0.25, knock: 0.6 },
    kick: { name: 'Thúc gối', range: 1.8, arc: 90, windup: 0.1, recover: 0.22, cd: 1.4, dmg: 5, stamina: 8, hitstun: 0.3, knock: 2.0 },
    kickWithin: 2.2,
    dodge: { name: 'Yến phi', dist: 4.2, time: 0.22, iframes: 0.25, recover: 0.12, cd: 1.4, stamina: 16 },
    skill: { name: 'Mãn Thiên Hoa Vũ', ranged: true, range: 12, speed: 28, shots: 7, spread: 10, windup: 0.4, recover: 0.3, cd: 10, dmg: 3, stamina: 20, hitstun: 0.15, knock: 0.3 },
  },
  roi: {
    id: 'roi', icon: '➰', name: 'Nhuyễn Tiên', like: 'spear',
    blurb: 'Roi mềm, với xa nhất trong các binh khí cận chiến. Đòn mạnh quấn kéo đối thủ lại sát mình. Võ học: Cuồng Xà Loạn Vũ quất 3 roi.',
    hp: 95, speed: 6.1, armor: 0, block: 0.5, lockRange: 10,
    light: { name: 'Quất roi', range: 4.0, arc: 36, windup: 0.19, recover: 0.25, cd: 0.55, dmg: 7, stamina: 8, hitstun: 0.2, knock: 0.3 },
    heavy: { name: 'Linh Xà Triền', range: 4.2, arc: 50, windup: 0.45, recover: 0.35, cd: 1.3, dmg: 12, stamina: 18, hitstun: 0.8, knock: -2.5 },
    dodge: { name: 'Xà hành', dist: 3.2, time: 0.2, iframes: 0.2, recover: 0.1, cd: 1.1, stamina: 14 },
    skill: { name: 'Cuồng Xà Loạn Vũ', range: 4.2, arc: 140, windup: 0.3, hits: 3, interval: 0.14, recover: 0.4, cd: 8, dmg: 6, stamina: 18, hitstun: 0.3, knock: 0.4 },
    chain: [1, 1.2, 1.5],
  },
  trao: {
    id: 'trao', icon: '🦅', name: 'Ưng Trảo', like: 'boxer',
    blurb: 'Móng sắt, nhanh nhất: chuỗi 5 cú cào, cú cuối gấp đôi. Đòn mạnh lao tới vồ. Võ học: Ưng Trảo Toái Cốt lao tới cào 5 nhát.',
    hp: 95, speed: 6.6, armor: 0, block: 0.5, lockRange: 10,
    light: { name: 'Cào', range: 1.7, arc: 90, windup: 0.07, recover: 0.12, cd: 0.24, dmg: 4, stamina: 4, hitstun: 0.18, knock: 0.2 },
    heavy: { name: 'Ưng kích', range: 1.9, arc: 70, windup: 0.3, dash: 2.5, recover: 0.3, cd: 1.0, dmg: 13, stamina: 16, hitstun: 0.4, knock: 1.0 },
    dodge: { name: 'Ưng tường', dist: 3.6, time: 0.17, iframes: 0.22, recover: 0.07, cd: 0.9, stamina: 12 },
    skill: { name: 'Ưng Trảo Toái Cốt', range: 1.9, arc: 90, windup: 0.25, dash: 3.5, hits: 5, interval: 0.08, recover: 0.35, cd: 8, dmg: 4, stamina: 20, hitstun: 0.2, knock: 0.2 },
    chain: [1, 1, 1, 1, 2],
  },
};
export const WEAPONS = { ...STYLES, ...SIDE_WEAPONS };
export const WEAPON_IDS = Object.keys(WEAPONS);
/** 6 binh khí gốc: não máy chỉ "thấy" chừng này loại (binh khí mới quy về loại `like`). Không đổi danh sách này. */
export const BASE_WEAPON_IDS = ['boxer', 'wrestler', 'sword', 'archer', 'dao', 'spear'];
export const weaponKind = id => (WEAPONS[id]?.like || id);

/** Khí công: chiêu chung của mọi người. Không đỡ / gạt được (đỏ), choáng lâu và hất văng. */
export const ART = { name: 'Thái Cực Chưởng', icon: '☯️', range: 2.6, arc: 100, windup: 0.4, recover: 0.4, cd: 14, dmg: 12, stamina: 20, hitstun: 0.9, knock: 3.5, unblockable: true };

/** Binh khí phụ hợp lệ cho lối `style` (khác binh khí chính), không hợp lệ thì lấy mặc định của lối. */
export const secondWeaponFor = (style, w) => (WEAPONS[w] && w !== style ? w : STYLES[style].second);

const ring = (n, r, offsetDeg) => Array.from({ length: n }, (_, i) => {
  const a = ((offsetDeg + (360 / n) * i) * Math.PI) / 180;
  return { x: Math.round(Math.sin(a) * r * 100) / 100, z: Math.round(Math.cos(a) * r * 100) / 100 };
});

/**
 * Bản đồ đấu trường. Đều đối xứng qua tâm.
 *   radius: bán kính sân; pillars: cột chắn (chặn người và mũi tên); relicSpots: chỗ đặt 7 cổ vật lúc đầu;
 *   spawns: góc xuất phát của phía 0 và 1; speedMult / cdMult / staminaMult: chỉnh nhịp trận.
 */
export const ARENA_MAPS = {
  'san-dinh': {
    id: 'san-dinh', name: 'Sân Đình', icon: '🏯',
    blurb: 'Sân tròn rộng có 4 cột đá để núp tên. Trận 2 phút 30, giữ đủ 7 cổ vật 15 giây là thắng.',
    radius: 20, pillarR: 1.3, pillars: ring(4, 9, 45),
    relicSpots: [{ x: 0, z: 0 }, ...ring(6, 13, 30)],
    spawns: [{ x: 0, z: -16 }, { x: 0, z: 16 }],
    matchSeconds: 150, holdSeconds: 15, speedMult: 1, cdMult: 1, staminaMult: 1,
  },
  'loi-dai-gio': {
    id: 'loi-dai-gio', name: 'Lôi Đài Gió', icon: '🌪️',
    blurb: 'Lôi đài nhỏ, không chỗ núp. Chạy nhanh hơn, ra đòn dồn dập hơn. Trận 1 phút 30, giữ đủ 7 cổ vật 10 giây là thắng.',
    radius: 13, pillarR: 0, pillars: [],
    relicSpots: [{ x: 0, z: 0 }, ...ring(6, 8, 30)],
    spawns: [{ x: 0, z: -10 }, { x: 0, z: 10 }],
    matchSeconds: 90, holdSeconds: 10, speedMult: 1.25, cdMult: 0.8, staminaMult: 1.3,
  },
};
export const ARENA_MAP_IDS = Object.keys(ARENA_MAPS);
export const DEFAULT_ARENA_MAP = 'san-dinh';

export const mapOf = state => ARENA_MAPS[state.map];
export const foeOf = (state, f) => state.fighters[1 - f.side];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Binh khí đang cầm của f. */
export const weaponOf = f => WEAPONS[f.weapon] || STYLES[f.style];
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const angleDiff = (a, b) => {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
};
const DEG = Math.PI / 180;

function rand(state) {
  // mulberry32: trận chạy lại được y hệt với cùng seed và cùng lệnh.
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const freshCd = () => ({ light: 0, heavy: 0, dodge: 0, art: 0, swap: 0 });

function newFighter(side, p, map) {
  const style = STYLES[p.style] ? p.style : 'boxer';
  const S = STYLES[style];
  const sp = map.spawns[side];
  const weapons = [style, secondWeaponFor(style, p.weapon2)];
  return {
    id: side, side, name: String(p.name || `Đấu sĩ ${side + 1}`).slice(0, 24), style, bot: Boolean(p.bot),
    unlocks: cleanUnlocks(p.unlocks), rank: Number.isInteger(p.rank) ? p.rank : null,
    weapons, weapon: style, skillCd: { [weapons[0]]: 0, [weapons[1]]: 0 },
    x: sp.x, z: sp.z, face: angleTo(sp, { x: 0, z: 0 }),
    hp: S.hp, maxHp: S.hp, stamina: STAMINA_MAX, relics: 0, holdT: 0,
    poise: POISE_MAX, broken: 0, swapBonus: 0,
    act: null, cd: freshCd(), invuln: SPAWN_SHIELD,
    ko: false, respawn: 0, combo: 0, comboT: 0,
    input: { mx: 0, mz: 0, block: false }, want: null, auto: false,
    stats: { kos: 0, deaths: 0, dealt: 0, taken: 0, hits: 0, blocks: 0, parries: 0, picks: 0, skills: 0, arts: 0, swaps: 0, breaks: 0, finishers: 0 },
  };
}

/**
 * Tạo trận. opts.players: [{ name, style, weapon2?, bot, unlocks?: { skill, swap, art }, rank? }] × 2; opts.map: id bản đồ; opts.seed;
 * opts.matchSeconds / holdSeconds: đè thời lượng (dùng cho test / luyện nhanh).
 */
export function createArena(opts = {}) {
  const mapId = ARENA_MAPS[opts.map] ? opts.map : DEFAULT_ARENA_MAP;
  const map = ARENA_MAPS[mapId];
  const players = opts.players || [{}, {}];
  const state = {
    map: mapId,
    time: 0,
    matchSeconds: opts.matchSeconds ?? map.matchSeconds,
    holdSeconds: opts.holdSeconds ?? map.holdSeconds,
    rng: (opts.seed ?? 1) >>> 0,
    fighters: [0, 1].map(side => newFighter(side, players[side] || {}, map)),
    relics: map.relicSpots.map((p, i) => ({ id: i, x: p.x, z: p.z, lockId: -1, lockT: 0 })),
    nextRelicId: map.relicSpots.length,
    projectiles: [],
    nextProjId: 1,
    events: [],
    nextEventId: 1,
    finished: false,
    winner: null, // 0 | 1 | 'draw'
    reason: null, // 'hold' | 'time' | 'forfeit'
  };
  return state;
}

function emit(state, type, data) {
  state.events.push({ id: state.nextEventId++, type, t: Math.round(state.time * 100) / 100, ...data });
  if (state.events.length > MAX_EVENTS) state.events.splice(0, state.events.length - MAX_EVENTS);
}

export const isInvuln = f => f.invuln > 0 || (f.act?.kind === 'dodge' && f.act.age < f.act.iframes);
export const isBusy = f => f.ko || (f.act && f.act.kind !== 'block');
const ATTACKS = new Set(['light', 'heavy', 'skill', 'art']);
export const isAttacking = f => Boolean(f.act && ATTACKS.has(f.act.kind));
/** Đối thủ của f đang giữ đủ 7 cổ vật: f được chạy nhanh hơn (RALLY_SPEED). */
export const isRallying = (state, f) => {
  const foe = foeOf(state, f);
  return !f.ko && !foe.ko && foe.relics >= RELIC_COUNT;
};

/** Màu sáng báo hiệu của đòn: 'red' (không đỡ / gạt được, phải né), 'gold' (đòn nặng, gạt được), null. */
export const glowOf = (move, kind) => (move.unblockable ? 'red' : !move.ranged && (kind === 'heavy' || kind === 'skill') ? 'gold' : null);

/** Đòn mà nút `kind` ('light' | 'heavy' | 'skill' | 'art') sẽ ra lúc này (Cung ở sát đối thủ: đòn nhẹ thành cú đá). */
export function moveFor(state, f, kind) {
  if (kind === 'art') return { ...ART, kind };
  const W = weaponOf(f);
  if (kind === 'light' && W.kick) {
    const foe = foeOf(state, f);
    if (!foe.ko && dist(f, foe) < W.kickWithin) return { ...W.kick, kind: 'kick' };
  }
  return { ...W[kind], kind };
}

/** Đổi binh khí được không: đã mở, hết hồi, không gục, đang rảnh hoặc đang đỡ. */
export function canSwap(f) {
  if (f.ko || !f.unlocks.swap || f.cd.swap > 0) return false;
  const a = f.act;
  return !a || a.kind === 'block';
}

/** Ra được đòn / né / đổi binh khí lúc này không (đủ hồi chiêu và thể lực). */
export function canDo(state, f, act) {
  if (f.ko) return false;
  if (act === 'swap') return canSwap(f);
  if (act === 'dodge') return f.cd.dodge <= 0 && f.stamina >= weaponOf(f).dodge.stamina;
  if ((act === 'skill' || act === 'art') && !f.unlocks[act]) return false;
  const m = moveFor(state, f, act);
  const cd = act === 'skill' ? f.skillCd[f.weapon] || 0 : f.cd[act];
  return cd <= 0 && f.stamina >= m.stamina;
}

// ---------- lệnh ----------

/** Lọc tin input từ người chơi. Trả về { mx, mz, act, block } hoặc null. */
export function sanitizeArenaInput(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const num = v => (Number.isFinite(Number(v)) ? clamp(Number(v), -1, 1) : 0);
  const aim = msg.aim === null || msg.aim === undefined || msg.aim === '' ? NaN : Number(msg.aim);
  return {
    mx: num(msg.mx),
    mz: num(msg.mz),
    act: ACTS.includes(msg.act) ? msg.act : null,
    block: Boolean(msg.block),
    aim: Number.isFinite(aim) ? Math.atan2(Math.sin(aim), Math.cos(aim)) : null,
  };
}

/**
 * Đặt điều khiển cho một phía: hướng đi (mx, mz), giữ đỡ (block), bấm đòn (act, chờ tối đa PRESS_BUFFER giây).
 */
export function applyArenaInput(state, side, input) {
  const f = state.fighters[side];
  if (!f || state.finished) return;
  let { mx = 0, mz = 0 } = input;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const aim = Number.isFinite(input.aim) ? input.aim : null;
  f.input = { mx, mz, block: Boolean(input.block), aim };
  if (input.act && ACTS.includes(input.act)) f.want = { act: input.act, t: PRESS_BUFFER };
}

// ---------- vòng lặp ----------

function doSwap(state, f) {
  if (!canSwap(f)) return false;
  const next = f.weapons[f.weapons[0] === f.weapon ? 1 : 0];
  f.weapon = next;
  f.cd.swap = SWAP_CD;
  f.combo = 0;
  f.comboT = 0;
  f.stats.swaps += 1;
  emit(state, 'swap', { who: f.id, weapon: next, combo: false, x: r2(f.x), z: r2(f.z) });
  return true;
}

function startAct(state, f, kind) {
  if (kind === 'swap') return doSwap(state, f);
  const W = weaponOf(f);
  const map = mapOf(state);
  if (!canDo(state, f, kind)) return false;
  if (kind === 'dodge') {
    let dx = f.input.mx, dz = f.input.mz;
    let len = Math.hypot(dx, dz);
    if (len < 0.2) { dx = -Math.sin(f.face); dz = -Math.cos(f.face); len = 1; } // đứng yên thì né lùi
    const D = W.dodge;
    f.act = { kind: 'dodge', phase: 'dash', t: D.time, age: 0, dx: dx / len, dz: dz / len, iframes: D.iframes, speed: D.dist / D.time, recover: D.recover };
    f.cd.dodge = D.cd * map.cdMult;
    f.stamina -= D.stamina;
    emit(state, 'dodge', { who: f.id, x: r2(f.x), z: r2(f.z) });
    return true;
  }
  const move = moveFor(state, f, kind);
  const foe = foeOf(state, f);
  const aim = f.input.aim;
  const inLock = !foe.ko && dist(f, foe) <= W.lockRange + 2 + (move.dash || 0);
  if (aim === null || aim === undefined) { if (inLock) f.face = angleTo(f, foe); } else {
    // Góc nhìn thứ nhất: đánh theo tâm ngắm, chỉ hút về đối thủ khi họ gần tâm ngắm.
    f.face = inLock && angleDiff(angleTo(f, foe), aim) <= AIM_ASSIST * DEG ? angleTo(f, foe) : aim;
  }
  const glow = glowOf(move, kind);
  f.act = { kind, move, glow, phase: 'windup', t: move.windup, age: 0, left: move.hits || 1, weapon: f.weapon };
  if (kind === 'skill') { f.skillCd[f.weapon] = move.cd * map.cdMult; f.stats.skills += 1; } else { f.cd[kind] = move.cd * map.cdMult; }
  if (kind === 'art') f.stats.arts += 1;
  f.stamina -= move.stamina;
  emit(state, 'windup', { who: f.id, move: move.kind, name: move.name, glow, weapon: f.weapon });
  if (kind === 'skill' || kind === 'art') emit(state, kind, { who: f.id, name: move.name, weapon: f.weapon, x: r2(f.x), z: r2(f.z) });
  return true;
}

function resolveAttack(state, f, a) {
  const foe = foeOf(state, f);
  const { move } = a;
  if (move.ranged) {
    const n = move.shots || 1;
    for (let i = 0; i < n; i++) {
      const ang = f.face + (n > 1 ? (i - (n - 1) / 2) * (move.spread || 0) * DEG : 0);
      const sx = Math.sin(ang), sz = Math.cos(ang);
      state.projectiles.push({
        id: state.nextProjId++, owner: f.id, x: f.x + sx * 0.8, z: f.z + sz * 0.8,
        vx: sx * move.speed, vz: sz * move.speed, life: move.range / move.speed, move, kind: a.kind, weapon: a.weapon,
      });
    }
    emit(state, 'shot', { who: f.id, heavy: a.kind === 'heavy', skill: a.kind === 'skill', weapon: a.weapon, n, x: r2(f.x), z: r2(f.z) });
    return;
  }
  const inReach = !foe.ko && dist(f, foe) <= move.range + FIGHTER_R && angleDiff(angleTo(f, foe), f.face) <= (move.arc / 2) * DEG;
  if (!inReach) { emit(state, 'whiff', { who: f.id, move: move.kind, x: r2(f.x), z: r2(f.z) }); return; }
  applyHit(state, f, foe, move, a.kind, f);
}

function stun(f, t) {
  f.act = { kind: 'stun', t, age: 0 };
}

function pushAway(state, f, fromX, fromZ, amount) {
  if (!amount) return;
  let dx = f.x - fromX, dz = f.z - fromZ;
  const len = Math.hypot(dx, dz) || 1;
  f.x += (dx / len) * amount;
  f.z += (dz / len) * amount;
  keepInside(state, f);
}

function applyHit(state, att, def, move, kind, from) {
  if (def.ko || state.finished) return;
  if (isInvuln(def)) { emit(state, 'evade', { who: def.id, by: att.id, x: r2(def.x), z: r2(def.z) }); return; }
  const WD = weaponOf(def);
  const SD = STYLES[def.style];
  const WA = WEAPONS[kind === 'art' ? att.weapon : move.weapon || att.weapon] || weaponOf(att);
  let dmg = move.dmg;
  let combo = false;
  if (kind === 'light' && WA.chain) {
    att.combo = att.comboT > 0 ? att.combo + 1 : 1;
    att.comboT = COMBO_WINDOW;
    const mult = WA.chain[(att.combo - 1) % WA.chain.length];
    dmg *= mult;
    combo = mult >= 1.4;
  }
  const glow = glowOf(move, kind);
  const facing = angleDiff(def.face, angleTo(def, from)) <= BLOCK_ARC * DEG;
  if (def.act?.kind === 'block' && facing && !move.unblockable) {
    const window = WD.parry?.window ?? DEFLECT_WINDOW;
    if (!move.ranged && def.act.age <= window) {
      // Gạt đòn: không mất máu, người đánh khựng lại.
      def.stats.parries += 1;
      emit(state, 'parry', { who: def.id, by: att.id, gold: glow === 'gold', x: r2(def.x), z: r2(def.z) });
      stun(att, WD.parry?.stun ?? DEFLECT_STUN);
      return;
    }
    const chip = dmg * (1 - WD.block) * (1 - SD.armor);
    def.hp -= chip;
    def.stats.taken += chip;
    att.stats.dealt += chip;
    def.stats.blocks += 1;
    emit(state, 'block', { who: def.id, by: att.id, x: r2(def.x), z: r2(def.z) });
    pushAway(state, def, from.x, from.z, move.knock * 0.3);
    if (def.hp <= 0) knockOut(state, def, att);
    return;
  }
  dmg *= 1 - SD.armor;
  def.hp -= dmg;
  def.stats.taken += dmg;
  att.stats.dealt += dmg;
  att.stats.hits += 1;
  // Đòn có "giáp" (Ôm quật, Thiết Sơn Kháo): đang lao vào thì bị đòn nhẹ vẫn không bị ngắt.
  const armored = def.act?.phase === 'windup' && def.act.move?.armored && kind === 'light';
  if (!armored) {
    stun(def, move.hitstun);
    pushAway(state, def, from.x, from.z, move.knock);
  }
  emit(state, move.unblockable && kind === 'heavy' ? 'throw' : 'hit', {
    who: def.id, by: att.id, move: move.kind, name: move.name, dmg: Math.round(dmg * 10) / 10, combo, finisher: false, swap: false,
    heavy: kind === 'heavy', skill: kind === 'skill', art: kind === 'art', x: r2(def.x), z: r2(def.z),
  });
  if (def.hp <= 0) { knockOut(state, def, att); return; }
  const drops = move.drops || (dmg >= DROP_DMG ? 1 : 0);
  if (drops) dropRelics(state, def, drops);
}

function knockOut(state, f, by) {
  f.hp = 0;
  f.ko = true;
  f.respawn = RESPAWN_SECONDS;
  f.act = null;
  f.want = null;
  f.holdT = 0;
  f.stats.deaths += 1;
  by.stats.kos += 1;
  emit(state, 'ko', { who: f.id, by: by.id, x: r2(f.x), z: r2(f.z) });
  dropRelics(state, f, f.relics);
}

function freeSpot(state, x, z) {
  const map = mapOf(state);
  const r = Math.hypot(x, z);
  const maxR = map.radius - 1.2;
  if (r > maxR) { x *= maxR / r; z *= maxR / r; }
  for (const p of map.pillars) {
    const d = Math.hypot(x - p.x, z - p.z);
    const minD = map.pillarR + 0.8;
    if (d < minD) {
      const k = d > 0.01 ? minD / d : 1;
      x = p.x + (x - p.x) * k + (d > 0.01 ? 0 : minD);
      z = p.z + (z - p.z) * k;
    }
  }
  return { x: r2(x), z: r2(z) };
}

function dropRelics(state, f, n) {
  n = Math.min(n, f.relics);
  if (n <= 0) return;
  for (let i = 0; i < n; i++) {
    const a = rand(state) * Math.PI * 2;
    const d = 1.8 + rand(state) * 1.4;
    const p = freeSpot(state, f.x + Math.sin(a) * d, f.z + Math.cos(a) * d);
    state.relics.push({ id: state.nextRelicId++, x: p.x, z: p.z, lockId: f.id, lockT: 0.8 });
  }
  f.relics -= n;
  f.holdT = 0;
  emit(state, 'drop', { who: f.id, n, x: r2(f.x), z: r2(f.z) });
}

function keepInside(state, f) {
  const map = mapOf(state);
  const maxR = map.radius - FIGHTER_R;
  const r = Math.hypot(f.x, f.z);
  if (r > maxR) { f.x *= maxR / r; f.z *= maxR / r; }
  for (const p of map.pillars) {
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    const minD = map.pillarR + FIGHTER_R;
    if (d < minD) {
      if (d < 1e-4) { f.x = p.x + minD; continue; }
      f.x = p.x + ((f.x - p.x) / d) * minD;
      f.z = p.z + ((f.z - p.z) / d) * minD;
    }
  }
}

function respawn(state, f) {
  const sp = mapOf(state).spawns[f.side];
  const S = STYLES[f.style];
  Object.assign(f, {
    x: sp.x, z: sp.z, face: angleTo(sp, { x: 0, z: 0 }), hp: S.hp, stamina: STAMINA_MAX, ko: false, respawn: 0,
    act: null, want: null, invuln: SPAWN_SHIELD, combo: 0, comboT: 0, cd: freshCd(),
  });
  for (const w of f.weapons) f.skillCd[w] = 0;
  emit(state, 'respawn', { who: f.id, x: r2(f.x), z: r2(f.z) });
}

function tickFighter(state, f, dt) {
  for (const k of Object.keys(f.cd)) f.cd[k] = Math.max(0, f.cd[k] - dt);
  for (const k of Object.keys(f.skillCd)) f.skillCd[k] = Math.max(0, f.skillCd[k] - dt);
  f.invuln = Math.max(0, f.invuln - dt);
  f.comboT = Math.max(0, f.comboT - dt);
  if (f.want && (f.want.t -= dt) <= 0) f.want = null;
  if (f.ko) {
    f.respawn -= dt;
    if (f.respawn <= 0) respawn(state, f);
    return;
  }
  const map = mapOf(state);
  const regenMult = f.act?.kind === 'block' ? 0.3 : f.act ? 0.5 : 1;
  f.stamina = Math.min(STAMINA_MAX, f.stamina + STAMINA_REGEN * map.staminaMult * regenMult * dt);

  const a = f.act;
  if (a) {
    a.t -= dt;
    a.age += dt;
    if (a.kind === 'stun') {
      if (a.t <= 0) f.act = null;
    } else if (a.kind === 'block') {
      if (!f.input.block) f.act = null;
    } else if (a.kind === 'dodge') {
      if (a.phase === 'dash' && a.t <= 0) { a.phase = 'recover'; a.t = a.recover; } else if (a.phase === 'recover' && a.t <= 0) f.act = null;
    } else if ((a.phase === 'windup' || a.phase === 'active') && a.t <= 0) {
      a.left -= 1;
      if (a.left > 0) { a.phase = 'active'; a.t = a.move.interval || 0.1; } else { a.phase = 'recover'; a.t = a.move.recover; }
      resolveAttack(state, f, a);
    } else if (a.phase === 'recover' && a.t <= 0) {
      f.act = null;
    }
  }
  const cur = f.act;
  if (!cur || cur.kind === 'block') {
    if (f.want && startAct(state, f, f.want.act)) f.want = null;
    else if (!f.act && f.input.block) f.act = { kind: 'block', t: 0, age: 0 };
  }
}

function moveFighter(state, f, dt) {
  if (f.ko) return;
  const W = weaponOf(f);
  const map = mapOf(state);
  const a = f.act;
  const foe = foeOf(state, f);
  let vx = 0, vz = 0;
  if (a?.kind === 'dodge' && a.phase === 'dash') {
    vx = a.dx * a.speed; vz = a.dz * a.speed;
  } else if (a && a.phase === 'windup' && a.move?.dash) {
    // Chiêu lao tới (Liên Hoàn Quyền, Loạn Hoa Trảm, Thiết Sơn Kháo): lướt về phía trước, dừng khi đã tới tầm.
    const near = !foe.ko && dist(f, foe) <= a.move.range * 0.8 + FIGHTER_R;
    if (!near) {
      const sp = a.move.dash / a.move.windup;
      vx = Math.sin(f.face) * sp; vz = Math.cos(f.face) * sp;
    }
  } else if (a?.kind !== 'stun') {
    const sp = W.speed * map.speedMult * (1 - CARRY_SLOW * f.relics) * (isRallying(state, f) ? 1 + RALLY_SPEED : 1);
    let mult = !a ? 1 : a.kind === 'block' ? 0.45 : a.phase === 'windup' ? 0.2 : a.kind === 'dodge' ? 0.3 : 0.35;
    // Đi lùi (ngược hướng mặt) chậm hơn đi tới, như ngoài đời: người đuổi luôn bắt kịp người vừa lùi vừa nhìn mình.
    const fwd = f.input.mx * Math.sin(f.face) + f.input.mz * Math.cos(f.face);
    if (fwd < -0.3) mult *= BACKPEDAL;
    vx = f.input.mx * sp * mult; vz = f.input.mz * sp * mult;
  }
  f.x += vx * dt;
  f.z += vz * dt;
  keepInside(state, f);
  // Hướng mặt: tự nhìn đối thủ khi ở gần (khoá mục tiêu); đang vung đòn thì giữ hướng.
  if (!isAttacking(f)) {
    if (Number.isFinite(f.input.aim)) f.face = f.input.aim;
    else if (!foe.ko && dist(f, foe) <= W.lockRange) f.face = angleTo(f, foe);
    else if (Math.hypot(f.input.mx, f.input.mz) > 0.1) f.face = Math.atan2(f.input.mx, f.input.mz);
  }
}

function separate(state) {
  const [a, b] = state.fighters;
  if (a.ko || b.ko) return;
  const d = dist(a, b);
  const minD = FIGHTER_R * 2;
  if (d >= minD) return;
  const nx = d > 1e-4 ? (b.x - a.x) / d : 1, nz = d > 1e-4 ? (b.z - a.z) / d : 0;
  const push = (minD - d) / 2;
  a.x -= nx * push; a.z -= nz * push;
  b.x += nx * push; b.z += nz * push;
  keepInside(state, a);
  keepInside(state, b);
}

function stepProjectiles(state, dt) {
  const map = mapOf(state);
  const keep = [];
  for (const p of state.projectiles) {
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.life -= dt;
    let gone = p.life <= 0 || Math.hypot(p.x, p.z) > map.radius;
    if (!gone && map.pillars.some(c => Math.hypot(p.x - c.x, p.z - c.z) < map.pillarR)) {
      gone = true;
      emit(state, 'thud', { x: r2(p.x), z: r2(p.z) });
    }
    if (!gone) {
      const target = state.fighters[1 - p.owner];
      if (!target.ko && Math.hypot(p.x - target.x, p.z - target.z) < FIGHTER_R + 0.3) {
        const len = Math.hypot(p.vx, p.vz) || 1;
        applyHit(state, state.fighters[p.owner], target, { ...p.move, weapon: p.weapon }, p.kind, { x: target.x - (p.vx / len) * 5, z: target.z - (p.vz / len) * 5 });
        gone = true;
      }
    }
    if (!gone) keep.push(p);
  }
  state.projectiles = keep;
}

function stepRelics(state, dt) {
  for (const r of state.relics) if (r.lockT > 0) r.lockT = Math.max(0, r.lockT - dt);
  for (const f of state.fighters) {
    if (f.ko || f.act?.kind === 'stun') continue;
    for (let i = state.relics.length - 1; i >= 0; i--) {
      const r = state.relics[i];
      if (r.lockId === f.id && r.lockT > 0) continue;
      if (Math.hypot(r.x - f.x, r.z - f.z) > RELIC_PICK_R) continue;
      state.relics.splice(i, 1);
      f.relics += 1;
      f.stats.picks += 1;
      emit(state, 'pickup', { who: f.id, n: f.relics, x: r2(r.x), z: r2(r.z) });
    }
  }
}

function finish(state, winner, reason) {
  state.finished = true;
  state.winner = winner;
  state.reason = reason;
  emit(state, 'end', { winner, reason });
}

/** Ai thắng nếu trận dừng ngay bây giờ (dùng khi hết giờ). */
export function leaderOf(state) {
  const [a, b] = state.fighters;
  if (a.relics !== b.relics) return a.relics > b.relics ? 0 : 1;
  if (a.stats.kos !== b.stats.kos) return a.stats.kos > b.stats.kos ? 0 : 1;
  const ha = a.hp / a.maxHp, hb = b.hp / b.maxHp;
  if (Math.abs(ha - hb) > 1e-6) return ha > hb ? 0 : 1;
  return 'draw';
}

export function stepArena(state, dt = TICK_SECONDS) {
  if (state.finished) return state;
  state.time += dt;
  for (const f of state.fighters) tickFighter(state, f, dt);
  for (const f of state.fighters) moveFighter(state, f, dt);
  separate(state);
  stepProjectiles(state, dt);
  stepRelics(state, dt);
  if (state.finished) return state;
  for (const f of state.fighters) {
    if (!f.ko && f.relics >= RELIC_COUNT) {
      f.holdT += dt;
      if (f.holdT >= state.holdSeconds) { finish(state, f.side, 'hold'); return state; }
    } else {
      f.holdT = 0;
    }
  }
  if (state.time >= state.matchSeconds) finish(state, leaderOf(state), 'time');
  return state;
}

/** Một phía bỏ cuộc (thoát trận): phía kia thắng. */
export function forfeit(state, side) {
  if (state.finished) return;
  finish(state, 1 - side, 'forfeit');
}

// ---------- gửi cho client ----------

const r2 = v => Math.round(v * 100) / 100;

/**
 * Trạng thái gửi cho client (mỗi 0,1 giây). Đồ hoạ chỉ đọc.
 *   fighters[i]: { id, side, name, style (binh khí chính), weapon (binh khí đang cầm), weapons: [chính, phụ],
 *                  unlocks: { skill, swap, art } (chiêu đã mở theo bậc; chưa mở thì ẩn / làm mờ nút), rank (bậc, null = máy),
 *                  x, z, face, hp, maxHp, stamina, poise / poiseMax / broken / swapBonus (KHÔNG CÒN DÙNG: luôn đầy / 0 / false),
 *                  combo (số cú trong chuỗi đòn nhẹ),
 *                  relics, holdT, ko, respawn, invuln, auto, rally (đang được tăng tốc vì đối thủ giữ đủ 7 cổ vật),
 *                  act: null | { kind: 'light'|'heavy'|'skill'|'art'|'dodge'|'block'|'stun', move?: 'light'|'heavy'|'kick'|'skill'|'art',
 *                                phase?: 'windup'|'active'|'recover'|'dash', glow?: 'red'|'gold'|null, weapon?, t },
 *                  cd: { light, heavy, dodge, skill (của binh khí đang cầm), skillOther (của binh khí kia), art, swap }, stats }
 *   relics: [{ id, x, z }] cổ vật đang nằm trên sân
 *   projectiles: [{ id, owner, x, z, vx, vz, heavy, skill, weapon }] (Kiếm Khí: weapon 'sword', skill true)
 *   events: 60 sự kiện gần nhất (hit, block, parry, throw, ko, respawn, pickup, drop,
 *           shot, thud, whiff, dodge, evade, windup, skill, art, swap, end), mỗi cái có id tăng dần: client nhớ id đã vẽ.
 */
export function arenaPublicState(state) {
  return {
    map: state.map,
    time: r2(state.time),
    matchSeconds: state.matchSeconds,
    holdSeconds: state.holdSeconds,
    fighters: state.fighters.map(f => {
      const other = f.weapons[f.weapons[0] === f.weapon ? 1 : 0];
      return {
        id: f.id, side: f.side, name: f.name, style: f.style, weapon: f.weapon, weapons: f.weapons.slice(), bot: f.bot, auto: f.auto,
        unlocks: { ...f.unlocks }, rank: f.rank,
        x: r2(f.x), z: r2(f.z), face: r2(f.face),
        hp: Math.max(0, Math.round(f.hp)), maxHp: f.maxHp, stamina: Math.round(f.stamina),
        poise: POISE_MAX, poiseMax: POISE_MAX, broken: 0, swapBonus: false, combo: f.comboT > 0 ? f.combo : 0,
        relics: f.relics, holdT: r2(f.holdT), ko: f.ko, respawn: r2(Math.max(0, f.respawn)), invuln: isInvuln(f),
        rally: isRallying(state, f),
        act: f.act ? { kind: f.act.kind, move: f.act.move?.kind, phase: f.act.phase, glow: f.act.glow ?? null, weapon: f.act.weapon, t: r2(Math.max(0, f.act.t)) } : null,
        cd: {
          light: r2(f.cd.light), heavy: r2(f.cd.heavy), dodge: r2(f.cd.dodge), art: r2(f.cd.art), swap: r2(f.cd.swap),
          skill: r2(f.skillCd[f.weapon] || 0), skillOther: r2(f.skillCd[other] || 0),
        },
        stats: { ...f.stats, dealt: Math.round(f.stats.dealt), taken: Math.round(f.stats.taken) },
      };
    }),
    relics: state.relics.map(r => ({ id: r.id, x: r.x, z: r.z })),
    projectiles: state.projectiles.map(p => ({ id: p.id, owner: p.owner, x: r2(p.x), z: r2(p.z), vx: r2(p.vx), vz: r2(p.vz), heavy: p.kind === 'heavy', skill: p.kind === 'skill', weapon: p.weapon })),
    events: state.events.slice(),
    finished: state.finished,
    winner: state.winner,
    reason: state.reason,
  };
}

const weaponInfo = id => {
  const W = WEAPONS[id];
  return {
    id, icon: W.icon, name: W.name, blurb: W.blurb, speed: W.speed, like: W.like || null, side: Boolean(SIDE_WEAPONS[id]),
    ranged: Boolean(W.light.ranged), skillRanged: Boolean(W.skill.ranged),
    moves: { light: W.light.name, heavy: W.heavy.name, dodge: W.dodge.name, skill: W.skill.name, kick: W.kick?.name || null },
    skillCd: W.skill.cd, chain: W.chain?.length || 1,
  };
};

/** Thông tin tĩnh gửi một lần lúc vào trận / cho menu. */
export function arenaInfo() {
  return {
    relicCount: RELIC_COUNT,
    fighterRadius: FIGHTER_R,
    poiseMax: POISE_MAX,
    styles: STYLE_IDS.map(id => {
      const S = STYLES[id];
      return {
        id, icon: S.icon, name: S.name, blurb: S.blurb, hp: S.hp, speed: S.speed, second: S.second,
        moves: { light: S.light.name, heavy: S.heavy.name, dodge: S.dodge.name, skill: S.skill.name, kick: S.kick?.name || null },
      };
    }),
    weapons: WEAPON_IDS.map(weaponInfo),
    aimAssist: AIM_ASSIST,
    art: { name: ART.name, icon: ART.icon, cd: ART.cd },
    maps: ARENA_MAP_IDS.map(id => {
      const m = ARENA_MAPS[id];
      return { id, name: m.name, icon: m.icon, blurb: m.blurb, radius: m.radius, pillarR: m.pillarR, pillars: m.pillars, spawns: m.spawns, matchSeconds: m.matchSeconds, holdSeconds: m.holdSeconds };
    }),
  };
}
