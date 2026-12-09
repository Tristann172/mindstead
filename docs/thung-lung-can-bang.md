# Thung Lũng Mindstead: đánh giá và chỉnh thông số

Bản đồ Thung Lũng (`mapId: 'valley'`) so với bản đồ Hồ cũ. Đo bằng hai cách:

- **Đo tĩnh** (`node tools/map-check.mjs`): đi bộ thật theo đường tìm được (không phải đường chim bay) từ nền nhà / chợ / bếp lửa giữa tới từng loại tài nguyên; số chỗ, lượng mọc lại mỗi ngày; đống lửa có tới được không. Bài `test/map-balance.test.mjs` chạy lại phần kiểm tra đi tới được mỗi lần `npm test`.
- **Cho làng tự sống**: 12 người (dân làng + người chơi giả lập), 4 ngày game, 2–3 thế giới mỗi phương án. Lâu hơn thì dùng `node tools/overnight-sim.mjs --map valley --people 12 --days 30`.

## Các trường hợp đã xét

| # | Trường hợp | Hồ | Thung Lũng (trước khi chỉnh) | Kết luận |
|---|---|---|---|---|
| 1 | Mọi chỗ tài nguyên, chợ, bảng ủy thác đi bộ tới được | có | có | ổn |
| 2 | Đống lửa ngoài đi tới được vòng ấm | có | có | ổn |
| 3 | Đi từ nhà tới nước (TB) | 33 m | 67 m | **lệch**: nước chỉ ở 2 hồ góc bản đồ |
| 4 | Đi từ nhà tới bếp lửa giữa (TB) | 42 m | 74 m (xóm phía đông 93–111 m) | lệch, do bố cục |
| 5 | Đi từ nhà tới chợ (TB) | 41 m | 67 m (xa nhất 111 m) | lệch, do bố cục |
| 6 | Một vòng việc (tổng tới chỗ gần nhất của mỗi loại) | 338 m | 314 m | ổn: tài nguyên rải đều hơn |
| 7 | Than / thảo dược / cổ vật / lau sậy | 1 / 1 / 1 / 2 chỗ | 2 / 2 / 2 / 4 chỗ | thung lũng giàu hơn gấp đôi, chấp nhận (bù đường xa) |
| 8 | Vùng khí hậu (lạnh hơn, mệt hơn) | 5 vùng theo bản đồ Hồ | **dùng nguyên 5 vòng của Hồ** → các xóm phía tây rơi vào "Bãi Đá" (−4°C, tốn sức ×1,35), phía đông vào "Tàn Tích" (−3°C) | **lỗi**: không khớp địa hình mới |
| 9 | Giá đất | theo đường chim bay | theo đường chim bay, trong khi suối và hồ bắt đi vòng | lệch |
| 10 | Mệt vì đi xa (tăng dần theo quãng đường) | mốc 60 m | cùng mốc 60 m, dù bản đồ to hơn ~1,6 lần khi đi bộ | lệch |

Kết quả cho làng tự sống (trước khi chỉnh): Thung Lũng kiệt sức **1,44** lần / người / ngày (Hồ 0,56–0,86), chết 26 người / 4 ngày (Hồ 5–14), bị lạnh 23–27% thời gian (93% là lúc đang đi đường xa ban đêm), khát 6–15%, gần như chưa ai xây được nhà.

## Đã chỉnh (chỉ Thung Lũng, bản đồ Hồ giữ nguyên)

1. **Vùng khí hậu riêng** (`VALLEY_BIOMES`, `VALLEY_TUNING.biomes`): cả thung lũng là đồng cỏ ôn hoà; chỉ lạnh / tốn sức ở đúng chỗ có chủ đề: Rừng Bắc, hai hầm mỏ, bãi lau phía nam, hai chỗ cổ vật. Mái che giữa làng (lạnh còn 60%) là quanh bếp lửa giữa và chợ, bán kính 30 m (`shelteredAt`).
2. **Mệt vì đi xa**: mốc quãng đường ×1,6 (`VALLEY_TUNING.tripFatigueScale`).
3. **Giá đất theo đường đi bộ thật** (tính một lần khi cần, `plotEconomy` + `walkLength`).
4. **Bến suối giữa làng** (`river_water`): một chỗ lấy nước ở bờ tây con suối (x≈1,9, z=10), giữa bếp lửa và chợ; nước chảy nên không bị ô nhiễm. Thêm vào **cuối** danh sách để không đổi chỉ số.

| Phương án | Kiệt sức / người-ngày | Chết (4 ngày) | Lạnh % | Khát % |
|---|---|---|---|---|
| Trước khi chỉnh | 1,43–1,45 | 26 | 23–25 | 9–13 |
| + vùng khí hậu riêng | 1,18–1,36 | 23–25 | 15–19 | 11–13 |
| + mốc đi xa ×1,6 | 1,14–1,16 | 17 | 15–17 | 20–22 |
| + bến suối | 0,92 | 15 | 15 | 10–15 |
| **Bản chốt** (cả 4 chỉnh, 3 thế giới) | 1,07–1,15 | 16–21 | 17–22 | 5–10 |
| Hồ (để so) | 0,56–0,86 | 5–14 | 14–23 | 0–4 |

Số liệu 4 ngày dao động khá nhiều giữa các thế giới (cùng một bản, 0,92 ở lượt này và 1,07–1,15 ở lượt khác). Tóm lại: kiệt sức giảm khoảng 25–35%, chết giảm khoảng 25–40%, khát về gần mức cũ, nhưng Thung Lũng vẫn khó hơn Hồ.

## Còn lệch (cần quyết về bố cục)

- Bếp lửa giữa ở tây nam (−28, 24), chợ ở đông bắc (17, −10), cách nhau ~55 m; các xóm phía đông cách bếp lửa 93–111 m. Dân vẫn đi bộ ~88% thời gian (Hồ ~72%).
- **Đã chọn phương án B** (thêm lửa, không đổi bố cục): 2 đống lửa nhỏ miễn phí `VALLEY_HAMLET_FIRES` ở sân xóm, sức ấm như lửa trại bãi lau (12, bán kính 4,5): **Lửa xóm Đông** (56, 21) giữa Xóm Bến Nước và Xóm Đồng Liễu, **Lửa xóm Tây** (−57, −21) giữa Xóm Đồi Tây và Xóm Rìa Thông. Mọi nền của 4 xóm này cách một đống lửa dưới 20 m (bài kiểm tra trong `test/map-balance.test.mjs`). Chưa đo lại bằng cho làng tự sống: chạy `npm run sim:world -- --map valley --people 12 --days 4` để so với bảng trên.
- Các đống lửa ngoài của Thung Lũng vẫn đặt theo toạ độ của bản đồ Hồ.
