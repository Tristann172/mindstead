---
name: camera-cam-giac
description: Chỉnh khung hình, camera bám theo, camera góc nhìn thứ nhất, chống bị tường che và phản hồi khi hành động trong các cảnh 3D (Three.js) của Mindstead. Dùng khi nhân vật / mục tiêu ra khỏi màn hình, camera giật, camera chui vào tường, hoặc một cú đánh / hành động không có cảm giác "trúng". Không dùng để đổi phong cách đồ hoạ, vật lý di chuyển hay sơ đồ phím.
---

# Camera và cảm giác chơi

Chuyển thể từ `ga-camera-feel` của Game-Anything (HKUDS, MIT).

Bắt đầu từ **động tác chính**, ở đúng kích thước chơi thật. Ví dụ, ở Đấu Làng camera phải giữ được cả mình, đối thủ và khoảng cách giữa hai người. Ở làng, camera phải giữ được nhân vật, chỗ đang làm việc và kết quả.

## 1. Khung hình cho quyết định

- Vẽ một **hình chữ nhật an toàn** (pixel CSS) cho mỗi tỉ lệ màn hình: 1280×800 và 390×844 (điện thoại). Trừ chỗ cho HUD, chữ và nút cảm ứng.
- Liệt kê những gì phải cùng nằm trong khung ở bốn lúc: mở đầu, lúc quyết định đông đúc nhất, lúc va chạm, và lúc kết quả.
- Thứ buộc phải ra khỏi khung thì có tín hiệu ở mép màn hình, đứng yên, không nhấp nháy.
- Mọi thông tin hữu ích vừa một khung thì thử camera cố định trước.

**Camera bám theo (góc thứ ba):**
- Có vùng chết ở giữa (bắt đầu với 20% màn hình), có nhìn trước theo hướng đi (tối đa 10% chiều rộng), có giới hạn ở mép bản đồ (tính theo độ phủ ở mức zoom hiện tại), và **cắt cảnh hẳn** khi hồi sinh / dịch chuyển.
- Làm mượt theo **giây thật** (`dt`), không theo số khung hình. Thử cùng một đoạn đi 2 giây ở 30, 60 và 120 fps, so vị trí nhân vật trên màn hình ở 0,5 / 1 / 2 giây.
- **Chống bị che:** bắn tia từ mục tiêu tới mắt camera qua các vật cản đặc. Có khoảng cách tối thiểu và mặt phẳng gần an toàn. Bị che thì kéo camera vào ngay, hết che thì nhả ra từ từ. Thử chạy vào tường, xoay trong góc, đi qua cửa hai lần. Sau đó vẫn phải ngắm / bấm được vật cần thiết.

**Góc nhìn thứ nhất:**
- Mắt ở độ cao cố định, mặt phẳng gần đủ nhỏ để không xuyên vũ khí / tay.
- Giới hạn góc ngẩng / cúi (±85°).
- Đối thủ và cổ vật ngoài tầm nhìn cần **chỉ báo ở mép màn hình**: góc nhìn thứ nhất mất cảm nhận không gian phía sau.
- Rung đầu khi đi phải nhỏ và tắt được. Thêm tuỳ chọn FOV (70–90°).
- So sánh công bằng với góc thứ ba: người góc thứ ba thấy phía sau lưng nên có lợi thế, cần ghi điều này trong thiết kế.

Bảng tên, bong bóng và vùng bấm phải chiếu từ **camera và tư thế vừa vẽ**. Đổi góc nhìn có thể dịch toạ độ trên màn hình, nhưng lệnh gửi lên server vẫn là hành động theo toạ độ thế giới, ổn định.

## 2. Mỗi động tác có câu trả lời nhìn thấy được

Gắn phản hồi vào sự kiện **lệnh được nhận** và **kết quả đã chốt**. Từ lúc bấm tới phản hồi nhìn thấy đầu tiên: mục tiêu **≤ 100 ms**. Kiểm lại ở khung va chạm và khung ổn định; nguyên nhân và vật bị đổi phải luôn nhìn thấy.

| Lúc | Gợi ý lượt đầu (Đấu Làng) |
| --- | --- |
| Lệnh được nhận | Khung hình kế tiếp: vũ khí / tay bắt đầu vung |
| Trúng thường | Một dấu nhỏ tại chỗ trúng, thanh máu cập nhật |
| Trúng quyết định | Giữ tư thế va chạm thật ngắn (hit-stop 60–100 ms, chỉ ở phần hình), một âm riêng |
| Hụt | Thấy đòn trượt qua, có khoảng hở, đánh tiếp được ngay |

- Bắt đầu với hai kênh (hình và tiếng). Tìm tín hiệu **nhỏ nhất** mà vẫn nói rõ kết quả.
- Hit-stop chỉ dừng phần hình. Mô phỏng và việc nhận phím vẫn chạy.
- Rung màn hình chỉ dành cho sự kiện lớn. HUD đứng yên.
- Thử hai cú trúng liền nhau: phím vẫn được nhận, hiệu ứng tắt hết, camera về đúng vị trí nghỉ.
- Chế độ giảm chuyển động: thay rung bằng dấu va chạm đứng yên; thông tin và kết quả vẫn y như cũ.

## Kiểm tra

- Ghi lại thời gian từ lúc bấm tới phản hồi, chế độ camera, khung nhìn, chỗ bị che / xuyên, kèm ảnh hoặc clip.
- Chụp 4 ảnh cho người chấm đồ hoạ (skill `cham-do-hoa`): mở đầu (máy tính + điện thoại), khung quyết định giữa trận, và khung kết quả. Chuyển động thì quay clip ở tốc độ thường.
- Chơi một lần với chế độ giảm chuyển động và tắt tiếng.
