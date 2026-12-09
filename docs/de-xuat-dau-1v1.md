# Đề xuất làm lại chế độ đấu 1v1

Người dùng (#146) thấy Đấu Làng 1v1 hiện tại chán. Tài liệu này nêu lý do có thể khiến nó chán và 6 phương án lấy cảm hứng từ các trò đấu đang có nhiều người chơi. Chỉ mượn **cơ chế** (thể loại), không chép tên, nhân vật hay hình ảnh của trò nào.

> Lưu ý: lượt này máy chưa cho phép tìm kiếm hay đọc web, nên phần "trò tham khảo" dựa trên hiểu biết sẵn có (tới giữa 2026), chưa có số liệu người chơi mới nhất.

## Vì sao bản hiện tại chán (đoán từ luật)
1. **Quá dài**: 20 phút. Các trò đấu đông người chơi thường 2–8 phút một trận.
2. **Thu thập thụ động**: đứng yên cạnh điểm tài nguyên để tự thu, người chơi ít phải quyết định.
3. **Ít đụng độ trực tiếp**: hai bên chủ yếu làm kinh tế riêng, chạm nhau qua tháp/cổ vật/lẻn trại, không có đánh nhau rõ ràng.
4. **Điểm Uy tín khó cảm nhận**: cộng từ quá nhiều nguồn nhỏ (+1 mỗi 10 giây, +6, +10…), không có khoảnh khắc "lật kèo" rõ.
5. **Ít lựa chọn trước trận**: ai cũng như ai, không có lối chơi riêng.

## Điều các trò đấu đông người có chung
- Trận ngắn, vào trận nhanh, thua thì muốn chơi lại ngay.
- Mỗi vài giây có một quyết định có ý nghĩa.
- Có khoảnh khắc cao trào (đếm ngược, vòng bo co lại, đòn quyết định).
- Chọn bộ bài / nhân vật / kỹ năng trước trận → mỗi người một lối chơi.
- Thua mà vẫn thấy mình tiến bộ (cấp, mở khoá, nhiệm vụ).

## Các phương án

### A. "Tai hoạ gửi sang" — đua sống sót gương soi (5–7 phút)
- **Tham khảo**: kiểu "xếp hình đấu" (xoá hàng thì gửi rác sang đối thủ), thủ thành đấu (gửi quái sang bên kia).
- **Cách chơi**: mỗi người một làng giống hệt nhau, nhìn thấy làng đối thủ ở góc. Làm việc tốt (xây nhà, giữ lửa, hoàn thành chuỗi thu hoạch) thì tích **điểm tai hoạ**, đổi lấy: thả sói, mưa đá, hạn hán, sương mù, chuột ăn kho… **sang làng đối thủ**. Làng nào sụp (hết người hoặc hết lửa đêm) trước thì thua.
- **Vì sao vui**: liên tục tấn công/phòng thủ dù không gặp nhau; lật kèo bằng một đợt tai hoạ lớn.
- **Dùng lại**: gần như toàn bộ luật làng, sói, thiên tai, AI dân làng có sẵn. Đấu máy dễ.
- **Công sức**: vừa.

### B. "Đấu trường cổ vật" — đấu trực tiếp nhanh (2–3 phút)
- **Tham khảo**: các trò đấu trường bắn/đánh góc nhìn trên xuống, chế độ "giữ 10 viên ngọc đủ 15 giây là thắng".
- **Cách chơi**: bản đồ nhỏ, Thủ lĩnh điều khiển trực tiếp có **1 đòn đánh + 1 kỹ năng + 1 tuyệt chiêu** (ném đuốc, đặt bẫy, gọi sói…). Cổ vật mọc giữa bản đồ, giữ đủ 7 cái trong 15 giây là thắng; bị hạ thì rơi hết.
- **Vì sao vui**: đụng độ liên tục, kỹ năng tay quyết định, đếm ngược cực căng.
- **Dùng lại**: bản đồ, cổ vật, góc nhìn thứ nhất/trên xuống. Phải làm mới phần đánh nhau.
- **Công sức**: lớn (cần đánh nhau, va chạm, cân bằng kỹ năng; đồ hoạ nhiều hiệu ứng).

### C. "Hội làng" — tự đánh kiểu cờ (mỗi trận ~8 phút, nhiều vòng)
- **Tham khảo**: thể loại "cờ tự đánh" (mua quân ở cửa hàng, xếp trên bàn, quân tự đánh).
- **Cách chơi**: mỗi vòng nhận vàng, mua dân làng (Tiều phu, Thợ săn, Thầy thuốc, Người giữ lửa…), ghép 3 con giống nhau thành con mạnh hơn, xếp vị trí. Sau đó hai làng tự đấu nhau (hoặc cùng chống một đêm sói, làng nào trụ tốt hơn thắng vòng). Hết máu thì thua.
- **Vì sao vui**: nhiều lựa chọn chiến thuật, mỗi trận một đội hình khác; không cần tay nhanh.
- **Đặc biệt**: đấu được với **"bóng ma" đội hình của người khác** đã lưu → không cần hai người online cùng lúc; AI DQN của dự án hợp để làm quân tự đánh.
- **Công sức**: lớn về luật, vừa về đồ hoạ.

### D. "Đêm cuối" — bo co lại (5–8 phút)
- **Tham khảo**: thể loại sinh tồn một-người-đứng-cuối (vòng an toàn co dần).
- **Cách chơi**: giữ gần luật hiện tại nhưng **sương mù độc co dần về Đền Cổ**; ngoài sương mất Sức nhanh. Đầu trận thu gom, giữa trận tranh đồ, cuối trận hai Thủ lĩnh buộc phải chạm mặt nhau trong vòng nhỏ.
- **Vì sao vui**: cao trào tự nhiên, không thể ngồi nhà mãi.
- **Dùng lại**: gần như hết luật hiện tại, chỉ thêm vòng co và rút gọn thời gian.
- **Công sức**: nhỏ, cách cứu bản hiện tại nhanh nhất.

### E. "Vào rừng, ra kịp" — lục đồ rồi rút (6–10 phút)
- **Tham khảo**: thể loại "vào lục đồ rồi rút ra" (mang được đồ ra mới tính, chết là mất).
- **Cách chơi**: hai người vào cùng một khu rừng lạ (sinh ngẫu nhiên), lục rương, săn, tìm cổ vật. Muốn giữ đồ phải chạy tới cổng rút trước khi trời tối. Có thể phục kích đối thủ để cướp túi. Đồ mang ra dùng để nâng cấp làng chính.
- **Vì sao vui**: căng thẳng "liều thêm hay rút ngay", phần thưởng mang về thế giới chung.
- **Công sức**: lớn (bản đồ ngẫu nhiên, nối với làng chính).

### F. "Bài làng" — đấu thẻ theo đường (3 phút)
- **Tham khảo**: thể loại đấu thẻ thời gian thực (năng lượng tăng dần, thả quân vào đường, phá tháp đối thủ).
- **Cách chơi**: 8 thẻ trong bộ (dân làng, sói thuần, bẫy, lửa trại, mưa…). Năng lượng hồi đều, thả thẻ xuống 2 đường, quân tự đi và đánh. Phá đống lửa chính của đối thủ là thắng, hết giờ thì so số tháp phá được.
- **Vì sao vui**: trận rất ngắn, xây bộ bài, mở thẻ mới theo cấp → nối với Skin / Battle pass sau này.
- **Công sức**: lớn.

## Đề xuất
- **Làm ngay**: **A (Tai hoạ gửi sang)**. Dùng lại nhiều thứ đã có, trận ngắn, đấu với máy vẫn vui, khác hẳn bản hiện tại.
- **Song song, rẻ**: **D** để cứu bản hiện tại (rút xuống ~8 phút + vòng sương co lại) trong lúc làm A.
- **Lâu dài**: **C (Hội làng)** vì đấu được với đội hình lưu sẵn của người khác, hợp với số người chơi còn ít.
