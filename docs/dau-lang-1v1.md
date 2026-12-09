# Đấu Làng: chế độ 1 đấu 1 (bản 1)

Trận riêng giữa 2 người (hoặc 1 người với máy), tách khỏi thế giới chung, không lưu. Tối đa 20 phút.

## Bản đồ "Thung Lũng Đôi"
- Hình tròn bán kính 50, **đối xứng tâm**: điểm (x, z) của bên Đông ứng với (−x, −z) của bên Tây.
- Suối chảy dọc giữa (|x| < 2,5), chỉ qua ở 3 cầu: Cầu Bắc (z = −24), Cầu Đền (z = 0), Cầu Nam (z = 24).
- Trại Đông Sương (−36, 0) và Trại Tây Nắng (36, 0), bán kính 7, lửa sưởi bán kính 9.
- Gần mỗi trại (an toàn): Mạch nước (vô hạn), Bụi quả, Bãi gỗ.
- Vùng giữa (tranh chấp): Rừng thông (gỗ ×2), Ao lau, Vườn hoang (quả ×2), mỗi bên một cái nhưng nằm sát suối.
- Giữa bản đồ: **Đền Cổ** (cổ vật, tối đa 4, mọc lại 1 cái mỗi 75 giây).
- 2 **tháp canh** đặt ngay đầu Cầu Bắc và Cầu Nam.
- 6 khối đá chắn đường, đối xứng.

## Luật
| Mục | Con số |
|---|---|
| Mỗi bên | 1 Thủ lĩnh (người chơi điều khiển trực tiếp) + 2 Phụ tá (tự làm theo lệnh) |
| Thời gian | 20 phút = 3 ngày × 6:40, đêm là 35% cuối mỗi ngày (≈ 2:20) |
| Thắng | Đạt **200 Uy tín** trước; hết giờ thì nhiều hơn thắng; Thủ lĩnh gục hết **3 mạng** thì thua ngay |
| Nhà | bậc 1: 8 gỗ → +10 · bậc 2: 12 gỗ + 4 lau → +15 · bậc 3: 14 gỗ + 8 lau + 1 cổ vật → +25. Mỗi bậc +1 sức mang cho cả đội |
| Cổ vật | mang về trại: +6 mỗi cái |
| Tháp canh | đứng gần không có đối thủ: chiếm trong 5 giây (2 người: 2,5 giây). Giữ tháp: +1 mỗi 10 giây (từ phút 1:30) |
| Lửa trại | ban đêm đốt 1 gỗ mỗi 25 giây; hết gỗ thì tắt. Giữ lửa cả đêm: +6 |
| Thủ lĩnh đối thủ gục | +10 |
| Nhu cầu | đói sau 5 phút, khát sau 4 phút; ăn/uống tự động ở trại (mỗi món +35). Ra ngoài lửa ban đêm thì lạnh dần. Cạn đói/khát/ấm thì mất Sức; Sức về 0 là gục, rơi đồ mang theo (ai cũng nhặt được trong 90 giây), sống lại ở trại sau 8 giây (Phụ tá 12 giây) |
| Lẻn trại | Thủ lĩnh đứng yên trong trại bên kia khi không có ai canh: lấy 1 món mỗi 2,5 giây (ưu tiên cổ vật, lau, gỗ…) |
| Gỡ hoà | bên bị dẫn ≥ 25 Uy tín thu nhanh hơn 20% |
| Thiên tai | 2 lần mỗi trận (khoảng 7:00 và 14:00, báo trước 30 giây): Bão tuyết (lạnh cả ban ngày, đi chậm 15%), Hạn hán (lấy nước chậm gấp đôi), Sương mù (tháp ngừng tính điểm) |
| Lệnh cho Phụ tá | Lấy nước · Hái quả · Đốn gỗ · Cắt lau · Tìm cổ vật · Giữ Tháp Bắc · Giữ Tháp Nam · Canh trại |

Điều khiển Thủ lĩnh: đi bằng phím, **đứng yên cạnh điểm tài nguyên là tự thu**, vào trại mình là tự cất đồ, đứng yên trong trại bên kia là lẻn lấy đồ. Nút: Xây nhà, lệnh cho 2 Phụ tá, Xin thua.

## Kết quả máy đấu máy (npm test)
| Trận | Kết quả | Thời lượng TB |
|---|---|---|
| Cân bằng vs Cân bằng (20 trận) | 12 – 7 – 1 hoà (không lệch bên) | 17:50, 4 trận hết giờ |
| Tấn công vs Cân bằng | Tấn công thắng 8/8 | 14:56 |
| Chỉ làm kinh tế vs Cân bằng | Cân bằng thắng 8/8 | 12:45 |

Nghĩa là: chỉ ngồi nhà làm kinh tế thì thua, phải ra giữa tranh tháp và cổ vật. Người chơi thật chậm hơn máy nên trận thật có lẽ dài 18–20 phút.

## Góc nhìn thứ nhất: khả thi
- Thủ lĩnh do người chơi điều khiển trực tiếp nên góc nhìn thứ nhất hợp lý: camera ở đầu nhân vật (cao ~1,6), khoá chuột để nhìn, WASD đi theo hướng nhìn.
- Máy chủ chỉ nhận hướng đi `{ mx, mz }` trong toạ độ bản đồ, nên client tự đổi từ hướng nhìn sang hướng đi.
- Để không bị giật do mạng (máy chủ gửi 10 lần/giây), client tự đi trước bằng `moveUnit` / `canWalkDuel` trong `shared/duel.mjs` (cùng luật với máy chủ), rồi kéo nhẹ về vị trí máy chủ khi lệch.
- Cần thêm: mô hình gần (tay / dụng cụ), la bàn hoặc bản đồ nhỏ vì góc nhìn hẹp, nút chuyển nhanh sang góc nhìn từ trên (để ra lệnh Phụ tá).

## Dữ liệu cho client (WebSocket `/duel`)
Xem đầu `server/duel-room.mjs`. Các trường của `state` (do `duelPublicState`):
- `time`, `timeLeft` (giây), `day` (1–3), `night` (bool), `dayProgress` (0–1), `finished`, `winner` (0 | 1 | 'draw'), `reason`.
- `teams[2]`: `name`, `bot`, `score`, `stock {water, food, wood, reeds, relic}`, `house` (0–3), `fireLit`, `stats`.
- `units[6]`: `id`, `team`, `slot` (0 = Thủ lĩnh), `role` ('hero' | 'helper'), `name`, `x`, `z`, `heading`, `moving`, `action` ('idle' | 'walk' | 'gather' | 'raid' | 'guard' | 'down'), `food`, `water`, `warmth`, `health`, `carry {kind, n}`, `lives`, `down` (giây chờ sống lại), `order`.
- `nodes[13]`: `{ id, amount }` theo đúng thứ tự `DUEL_NODES` (vị trí, loại, tên gửi một lần trong tin `start`).
- `towers[2]`: `id`, `name`, `x`, `z`, `radius`, `progress` (−100 = đội 0 … 100 = đội 1), `owner`.
- `loot[]`: `{ id, kind, n, x, z, ttl }` đồ rơi.
- `event` `{ type, name, remaining }` / `forecast` `{ type, name, in }`, `log[]` (mới nhất đầu), `canBuild[2]`.

- `chestForecast` `{ x, z, in }`: Rương báu sắp rơi (trong 20 giây). Rương đã rơi nằm trong `loot` với `kind: 'chest'`; Thủ lĩnh đang mang rương có `carry.kind === 'chest'`, đang mở rương có `action: 'open'`.
- `awards` (chỉ khi hết trận): `[[{ id, name, desc }], [...]]` danh hiệu của đội 0 và đội 1.
- Tin `finished`: thêm `progress[team]` `{ xpGained, xp, level, rank, leveledUp, levelXp, nextLevelXp, streak, bestStreak, awards }` (null với máy) và `awards`.
- API `GET /api/duel/brain`: tình trạng bộ não Phụ tá (`helper.inUse`, `trainedMatches`, `eval`, `history`, `summary`) và `howItLearns[]` (giải thích bằng lời thường).

## Rương báu (bản 1.1)
- Rơi lúc 2:30, 7:30, 12:30, 17:30, giữa một cây cầu (luôn cách đều hai trại), báo trước 20 giây.
- Chỉ Thủ lĩnh tay không mở được: đứng yên cạnh rương 2,5 giây. Mang rương thì đi chậm 15% và không mang gì khác.
- Mang về trại: +12 Uy tín và một phần quà ngẫu nhiên (6 gỗ / 4 lau + 2 gỗ / 5 thức ăn + 5 nước / 1 cổ vật).
- Thủ lĩnh gục khi đang mang thì rương rơi tại chỗ (giữ 150 giây), ai nhặt trước thì được. Rương ở cầu Bắc / Nam nằm sát tháp canh nên hay thành chỗ giao tranh.

## Danh hiệu, cấp bậc, chuỗi thắng (bản 1.1)
- Danh hiệu cuối trận (`AWARDS` trong `shared/duel.mjs`): Kiến trúc sư, Nhà sưu tầm, Người giữ tháp, Kẻ trộm lừng danh, Thợ bẫy, Kẻ dụ sói, Thợ săn rương, Bất khả xâm phạm, Lội ngược dòng, Giữ lửa.
- Kinh nghiệm mỗi trận: thắng 60, hoà 35, thua 20, +15 mỗi danh hiệu, +5 mỗi rương; thắng liên tiếp +10 mỗi trận trong chuỗi (tối đa +50); đấu với người ×1,5.
- 10 cấp bậc: Tân binh → Trưởng xóm → Trưởng thôn → Lý trưởng → Chánh tổng → Tri huyện → Tri phủ → Tuần phủ → Tổng đốc → Thượng thư (mốc 0 / 100 / 250 / 450 / 700 / 1000 / 1400 / 1900 / 2500 / 3200).

## Bộ não học thế nào
Có hai bộ não khác nhau:

**1. Não Phụ tá (dùng chung cho mọi người, khi Phụ tá để "Tự quyết" và cho đội máy)**
- Mạng nơ-ron nhỏ (DQN, 2 lớp ẩn 64 và 48). Cứ 4 giây nó nhìn tình hình (kho, nhà, tháp, Đền Cổ, sói, giờ, thời tiết, việc của Phụ tá kia, thẻ nghề) và chọn 1 trong 9 việc.
- Điểm thưởng sau mỗi lần chọn: chênh lệch Uy tín với đối thủ tăng bao nhiêu; mang về thứ kho đang thiếu được cộng thêm; Phụ tá gục −5; hết trận thắng +10, thua −10.
- Luyện bằng `npm run train:duel` (máy đấu máy, không cần người):
  1. 35% số trận đầu **học theo mẫu**: Phụ tá làm theo luật đơn giản, não bắt chước.
  2. Phần còn lại **tự chơi**: não tự chọn, thử việc lạ (25% giảm dần còn 5%), học từ điểm thưởng.
  3. **Chấm thi**: não và luật đơn giản cùng đấu 20 trận với Phụ tá theo kịch bản. Kết quả ghi vào file não.
- Máy chủ **chỉ dùng não khi nó thắng ít nhất ngang luật đơn giản**; chưa đạt thì Phụ tá Tự quyết dùng luật đơn giản. Bản não đang có (200 trận) mới thắng 5/20, luật đơn giản thắng 20/20, nên hiện đang dùng luật đơn giản.
- Luyện tiếp: `npm run train:duel -- --from data/duel-brain.json --matches 400`. Chỉ chấm lại: `--matches 0 --eval 40 --from data/duel-brain.json`. Xem tình trạng: `GET /api/duel/brain`.

**2. Não Người quản lý (riêng từng tài khoản)**
- Lái Thủ lĩnh khi bật tự lái (phím T) và chia việc cho Phụ tá. Mỗi trận bạn chơi, nó bắt chước cách bạn lái và bấm lệnh, học từ kết quả trận và từ nút Khen / Nhắc. Lưu riêng ở `data/duel-hero-brains/<id>.json`.

## Ý tưởng để làm tiếp (chờ người dùng chọn)
1. **Phụ tá học bằng não DQN** thay vì làm theo kịch bản; được mang bản 15% não đã lưu từ thế giới chung vào trận.
2. **Sói ban đêm** từ hang giữa bản đồ: đuổi người đi lẻ xa lửa, dụ sói về phía đối thủ.
3. **Bẫy và rào**: tốn gỗ, đặt ở cầu làm đối thủ đi chậm hoặc chặn một cây cầu 30 giây.
4. **Thẻ kỹ năng chọn trước trận** (chọn 1 trong 3): Ngư dân thu lau nhanh, Tiều phu gỗ ×2, Thầy thuốc hồi Sức nhanh…
5. **Bảng xếp hạng Elo + mùa giải**, phát lại trận đấu (vì luật chạy lại được y hệt khi cùng seed).
6. **Chế độ khán giả** cho bạn bè xem trận, và **2 đấu 2**.
7. **Sự kiện giữa trận**: thương lái ghé Đền Cổ đổi đồ lấy Uy tín; "Đêm trăng máu" Uy tín ×2.
8. **Nhiều bản đồ** xoay vòng: Đảo Đôi (đi bè qua hồ), Hẻm Núi (1 cây cầu duy nhất).
