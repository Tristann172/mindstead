---
name: hanh-vi-npc-bot
description: Thiết kế và sửa hành vi dân làng, đối thủ máy ở Đấu Làng / Đấu Trường và bot riêng của người chơi trong Mindstead. Dùng khi bot đứng im, kẹt đường, đổi ý liên tục, "nhìn trộm" thông tin người chơi không có, khó đoán ý định, hoặc khi thêm một vai NPC mới. Không dùng để viết thoại hay để huấn luyện mạng DQN (đó là việc của tools/*-train.mjs).
---

# Hành vi NPC và bot

Chuyển thể từ `ga-npc-behavior` của Game-Anything (HKUDS, MIT).

Chọn một nhân vật có thể làm thay đổi **một** quyết định của người chơi. Ví dụ: một dân làng nhận đơn trên bảng, đi tới bến câu, câu cá. Người chơi thấy họ nhận đơn và có thể nhận đơn khác, tranh chỗ câu theo cùng luật, hoặc giúp. Mỗi nhân vật cần ba thứ: mục đích nhìn thấy được, sự cam kết, và cách gỡ khi bị chặn.

## 1. Bảng trạng thái

Ghi rõ nhân vật **thấy** gì, **nhớ** gì, **làm** được gì và **báo hiệu** gì.
- Đối thủ cùng vai với người chơi chỉ được dùng đúng thông tin và nước đi người chơi có. Mọi chỗ bất cân xứng có chủ ý thì ghi vào thiết kế và cho người chơi một tín hiệu.
- Trí nhớ có hạn (tính bằng tick / ngày). Khi mất dấu mục tiêu, nhớ vị trí cuối cùng.

| Trạng thái | Vào khi | Tín hiệu nhìn thấy | Ra / dự phòng |
| --- | --- | --- | --- |
| Tìm việc | Rảnh | Nhìn quanh, nhìn bảng đơn | Thấy việc → Nhận |
| Nhận | Còn chỗ, việc còn giá trị | Cầm phiếu, bong bóng ý định | Luật chấp nhận → Đi; không → Tìm việc |
| Đi | Đã giữ chỗ | Đi về phía chỗ làm | Tới nơi → Làm; bị chặn 2 lần → nhả chỗ, tìm lại |
| Làm | Ở chỗ làm, còn giữ chỗ | Hoạt cảnh làm việc | Luật tính xong → Tìm việc |

Bắt đầu với 3–5 trạng thái và **một** kiểu bị ngắt. Mỗi trạng thái phải có lối ra, kể cả khi mất mục tiêu, hết đường, hoặc hành động không còn hợp lệ.
- Một ý định luôn thắng: dùng danh sách ưu tiên.
- Nhiều lựa chọn đánh đổi nhau: chấm điểm, ghi điểm thành phần, hoà thì phá bằng ID cố định.
- Điểm nhảy qua lại giữa các tick: giữ cam kết tối thiểu 2 quyết định với mục tiêu không gấp. Khi đổi ý, cho người chơi thấy.
- Chỗ hẹp: thử hai nhân vật tới cùng một tick. Định nghĩa ai nhường, ai giữ chỗ, chỗ giữ hết hạn khi nào.

**Tìm đường:**
- Đi theo đúng các lối đi hợp lệ, với cùng độ rộng và cùng điều kiện như lúc di chuyển (`shared/map-solids.mjs`).
- Bước đều giá thì dùng BFS; địa hình hoặc chen chúc làm đổi giá thì dùng tìm đường có chi phí.
- Huỷ đường khi lối bị đóng, đích dời đi, hoặc kẹt quá lâu. Đi vòng ngắn thì giữ ý định; đích không tới được nữa thì nhả.
- Test hồi quy phải có ca **lối bị đóng nhưng nằm gần đích về khoảng cách**.

## 2. Đặt hành vi đúng nhịp đồng hồ

- Ý định, trí nhớ, cam kết và bộ đếm có ảnh hưởng tới luật thì nằm trong **trạng thái chung** (`shared/`), không nằm ở client.
- Mỗi tick: dựng đầu vào của nhân vật, chọn trong các ứng viên hợp lệ, rồi giải quyết bằng luật chung.
- Nhiều nhân vật cùng quyết: tất cả đọc cùng một trạng thái trước bước, áp một luật giải quyết cố định, duyệt theo thứ tự ổn định.
- Ngẫu nhiên chỉ dùng RNG của luật, với thứ tự rút cố định.
- Tư thế, âm thanh, chữ chạy theo **sự kiện của luật**, nên phát lại vẫn khớp.

**Thang độ khó:** chỉnh nhịp phản ứng, trí nhớ "không hoàn hảo nhưng hợp lý", độ sâu suy tính, hoặc pha trộn lối đánh.
- Ở 30 tick/giây, thử thời gian ra dấu trước đòn 12, 9, 6 tick (400, 300, 200 ms) trước cùng một kiểu tiếp cận.
- Kiểm xem người vẫn đọc được tín hiệu ở mức khó nhất không. Mọi đòn có hậu quả lớn phải có cách đỡ hoặc cơ hội tính trước.

## Kiểm tra

- Lưu 3 vết: hành động bình thường, ý định bị phá ngang, và đường bị chặn. Mỗi vết ghi tick, đầu vào nhìn thấy, ý định trước / sau, hành động chọn, kết quả.
- **Kiểm "nhìn trộm":** đổi các thông tin bị ẩn (bài trên tay đối thủ, đơn chưa lật, vị trí ngoài tầm nhìn), giữ nguyên đầu vào và RNG của NPC. Nước đi tiếp của nó phải y như cũ.
- Lưu ngay trước một cam kết, nạp lại, so nước đi và trạng thái tiếp theo.
- Cùng seed thì phải ra cùng kết quả: `node tools/duel-sim.mjs --seed 1` hai lần, so đầu ra.
- Viết test trong `test/` cho các ca kẹt đường và tranh chỗ.
- Chơi ở tốc độ thường, hỏi một người xem lần đầu: "nó sắp làm gì?". Nếu họ không đoán được, cần thêm tín hiệu chứ không phải thêm trí khôn.
