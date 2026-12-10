---
name: can-bang-kinh-te
description: Cân bằng giá, tài nguyên, phần thưởng, nghề và độ khó của Mindstead bằng sổ cái tài nguyên, chính sách bị giới hạn và mô phỏng A/B ghép cặp. Dùng khi một nghề / hành động luôn thắng, một tài nguyên hết ý nghĩa, người dẫn trước không thể bị bắt kịp, hoặc trước khi đổi một con số cân bằng. Không dùng để sửa luật cố định hay ngưỡng kiểm tra.
---

# Cân bằng kinh tế và độ khó

Chuyển thể từ `ga-economy-balance` và `balance-and-economy.md` của Game-Anything (HKUDS, MIT), gắn với công cụ của Mindstead.

Bắt đầu từ **một lựa chọn** của người chơi. Ghi rõ ba điều: hôm nay họ bỏ ra gì, bao giờ thì được đền, và tình huống nào thì lựa chọn kia tốt hơn. Không nói được tình huống nào làm lựa chọn kia tốt hơn nghĩa là chỉ có một lựa chọn thật.

## 1. Sổ cái từ chuyển động thật

Với mỗi tài nguyên khan hiếm (xu, hàng hoá, quỹ làng, thời gian trong ngày, máu, cổ vật…), ghi:
- đơn vị, số lượng lúc đầu;
- mọi **nguồn** (sinh ra), **đích tiêu** (mất hẳn), **bộ chuyển** (đổi thứ này lấy thứ kia), **giao dịch** (chuyển giữa hai người), cùng thời điểm và trần của từng cái.

Một giao dịch phải trừ bên này và cộng bên kia đúng bằng nhau, trừ khi luật có phí (ví dụ phí 1 xu mỗi bên của bảng đơn hàng).

| Lúc | Tài nguyên | Đầu | Vào | Ra | Mất vì trần | Cuối | Lựa chọn bị giới hạn |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Sáng ngày 3 | Gỗ | 12 | 8 | 9 | 1 | 10 | Xây nhà bây giờ hay giữ gỗ sửa thuyền |

Mỗi lượt phải khớp: `cuối = đầu + vào − ra − mất vì trần`. Ghi min / trung vị / max ở đầu, giữa, cuối game.
- Đếm số lần một lựa chọn không đủ tiền, số lần chạm trần, và việc người chơi có gỡ lại được sau một lỗi bình thường không.
- Thử các biên: 0, đúng giá, thiếu 1, vượt trần 1.
- Lần theo vòng sản xuất → bán cho tới khi khép lại. Vòng nào **ra thừa mà không tốn gì** thì phải có luật rõ ràng hoặc là lỗi.

Đánh dấu vòng phản hồi:
- **Dương** (càng nhiều càng thêm): lăn cầu tuyết, quyết định trận sớm. Cần phanh: trần, giá tăng dần, lợi suất giảm dần.
- **Âm** (càng nhiều càng bớt): giúp bắt kịp. Quá tay thì chơi giỏi không còn ý nghĩa.

Tài nguyên chỉ tăng thì tới giữa game hết là ràng buộc. Tài nguyên chỉ giảm thì cuối game thành cuộc hành quân chết.

## 2. Tìm chỗ lựa chọn biến mất

| Triệu chứng | Phép thử | Núm xem trước |
| --- | --- | --- |
| Một hành động / nghề luôn được chọn | Chính sách "luôn chọn X khi được phép" | Chi phí cơ hội bị bỏ sót, tần suất cơ hội |
| Người dẫn trước thắng chắc từ giữa trận | Từ cùng trạng thái đầu, bỏ một khoản đầu tư rồi chạy lại | Khoảng cách từ lúc đầu tư tới lúc được đền |
| Không gỡ được sau một lỗi | Cùng đường chơi, thêm một lỗi bình thường sớm | Cơ hội gỡ lại (vẫn tốn thời gian / tài nguyên) |
| Một nâng cấp / nghề không ai chọn | So ngày hoàn vốn với thời gian còn lại của game | Lúc mở khoá, giá, thời điểm đền |

**Chơi bị giới hạn** (Jaffe và cộng sự, AIIDE 2012):
- **Chỉ một kiểu:** luôn dùng X khi được phép. Tỉ lệ thắng phải dưới 50%, tốt nhất dưới 25%. Nếu cao hơn thì X quá mạnh.
- **Cấm X:** bot giỏi không được dùng X. Nếu tỉ lệ thắng giảm chưa tới 10 điểm thì X là thừa.
- **Thang kỹ năng:** ngẫu nhiên < tham lam < có suy tính. Nếu tham lam ngang có suy tính thì phần thưởng trễ không có giá trị.
- **Quyết định lúc nào:** kết quả đoán được từ sớm thì giai đoạn cuối là "vịt què".

Với lối đánh khắc nhau (oẳn tù tì, 4 lối đánh ở Đấu Trường): lập bảng lối đánh × tình huống. Mỗi lối phải là lựa chọn tốt nhất trước ít nhất một thứ mà game thật sự đưa ra.

## 3. Một lượt chỉnh ghép cặp

1. Ghi lại phiên bản trước. Chọn **một** núm. Viết trước dự đoán: kết quả đo được là gì, cái giá có thể là gì.
2. Chạy trước và sau với **cùng** seed, cùng số người, cùng bản đồ, cùng chính sách. Giữ cả các lượt thua.
   - Làng: `node tools/overnight-sim.mjs --days 60 --people 12 --map valley --out reports/<tên>`, rồi `node tools/compare-sims.mjs reports --by version` (thư mục có `cu` / `moi` trong tên).
   - Đấu Làng 1v1: `node tools/duel-sim.mjs --matches 40 --a balanced --b greedy --seed 1`. Đổi bên A/B cho nhau để thấy lợi thế đi trước.
   - Đấu Trường: `node tools/arena-sim.mjs --matches 40 --map all --seed 1`; bot riêng: `node tools/arena-diag.mjs`.
   - Chạy dài (tới vài giờ): push lên `collab` có `[sim]` trong lời commit để GitHub Actions chạy A/B.
3. Đọc lượt chạy ở chỗ trước và sau bắt đầu khác nhau. Ghi kết quả, đường đi của tài nguyên, số ngày tới lúc được đền, tần suất chọn, và lúc thua không gỡ được nữa.
4. Báo **chênh lệch ghép cặp kèm số lượt chạy và độ dao động**. Đừng tuyên bố thắng từ 3 thế giới. Seed dùng để chỉnh khác với seed dùng để kiểm lại.
5. Trò chơi đối kháng: đổi chỗ người chơi, xem cả lợi thế khai cuộc lẫn tỉ lệ thắng chung.
6. Một sự đánh đổi đúng về số nhưng **người chơi không thấy lúc quyết định** thì vẫn hỏng: phải có tín hiệu trên màn hình.

## Báo người dùng

Người dùng muốn tự chọn mức cân bằng. Đưa ra 2–3 phương án, mỗi phương án có con số dự kiến (ví dụ "Ngư dân: thu nhập/ngày 14 → 11 xu, tỉ lệ nghề 38% → 27%"), và đề xuất một phương án. Không tự đổi số khi chưa được chọn, trừ khi đang sửa lỗi rõ ràng (vòng ra thừa không tốn gì, tiền sinh ra từ hư không).
