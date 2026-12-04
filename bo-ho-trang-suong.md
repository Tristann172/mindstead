# Phương án map: Bờ Hồ Trăng Sương

![Phác thảo khu sinh tồn Bờ Hồ Trăng Sương](./assets/bo-ho-trang-suong-concept.png)

[Xem bộ 8 góc 360°](./bo-ho-trang-suong-360.html)

[Xoay mô hình 3D](./lake-model/xem-mo-hinh.html) · [Tải mô hình GLB](./lake-model/bo-ho-trang-suong.glb)

## Bố cục chơi

Khu vực đi lại là một đồng cỏ phẳng rộng khoảng 220 × 220 đơn vị. Hồ hình lưỡi liềm ôm mép đông; mặt nước và dãy núi xa chỉ làm cảnh, không tạo đường đi hay độ cao cần leo. Trại đặt bên bờ trong, tại (-18, 0). Hai nhánh đường đất rộng ít nhất 9 đơn vị tạo thành vòng quanh trại, để NPC không phải cùng chen qua một lối.

| Khu | Tọa độ gợi ý (x, z) | Công việc | Dấu hiệu nhìn thấy |
| --- | --- | --- | --- |
| Trại | (-18, 0) | Kho, lửa, chỗ nghỉ, dựng nơi trú | Lều vải và đèn vàng |
| Mạch nước | (68, -48) | Phúc lấy nước | Dòng suối đổ vào hồ, máng gỗ |
| Rừng gỗ rơi | (-76, -58) | Mộc nhặt gỗ | Thông cao, thân cây đổ và gốc chặt |
| Vườn quả | (-77, 48) | Lành hái quả | Tán cây tròn, bụi quả đỏ |
| Vườn trồng | (-13, 72) | Trồng và thu hoạch | Luống đất thẳng, cọc cây |

## Tuyến di chuyển và ánh sáng

- Tuyến vòng ngoài nối rừng gỗ → mạch nước → vườn trồng → vườn quả → rừng gỗ. Mỗi khu có nhánh ngắn về trại.
- Bờ hồ có đá và lau sậy để nhận biết ranh giới; lối lấy nước nằm trên đất khô, không cần bơi hay qua cầu.
- Ban ngày màu xanh dịu, bóng thông rõ. Ban đêm lửa trại, đèn treo ở lều và đèn tại mạch nước chỉ sáng quanh nguồn phát nhìn thấy được.
- Camera bám An Kha vẫn thấy các đường chính ở tầm trung; khi zoom gần, đạo cụ thấp ở lối đi để không che nhân vật.

Đây là bản thiết kế cho khu vực thay thế. Ảnh phác thảo thể hiện ý đồ bố cục, còn tọa độ và tuyến đường là dữ liệu để dựng thành map 3D tương tác ở bước triển khai.
