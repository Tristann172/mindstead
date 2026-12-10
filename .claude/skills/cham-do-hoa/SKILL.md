---
name: cham-do-hoa
description: Chấm độc lập phần đồ hoạ / hiệu ứng / giao diện của Mindstead theo 10 tiêu chí, bằng ảnh và clip thật của bản đang chạy. Dùng khi agent kia vừa xong một phần đồ hoạ, trước khi báo người dùng là đẹp / xong, hoặc khi người dùng chê "nhìn chưa ổn". Người chấm không phải người vẽ. Không dùng để tự vẽ hay để kiểm luật game.
---

# Chấm đồ hoạ độc lập

Chuyển thể từ `ga-art-review` của Game-Anything (HKUDS, MIT).

**Bạn không vẽ cái này. Bạn quyết định vòng chỉnh sửa đã được dừng chưa.** Người làm ra phần đồ hoạ (thường là agy) không tự chấm. Hãy nhờ claude, hoặc một phiên mới không có ngữ cảnh.

## Xem

1. Đọc lời của người dùng (yêu cầu gốc trên bảng việc), rồi xem ảnh tham chiếu nếu có. **Chưa** đọc nhật ký của người làm.
2. Chạy bản hiện tại (`npm start`, hoặc server đang mở). Chụp:
   - Màn mở đầu ở 1280×800 và 390×844.
   - Khung quyết định đông đúc nhất.
   - Kết quả: thắng và thua, ở lúc va chạm và lúc lắng xuống.
   - Một cảnh NPC tương tác, và khung trước / sau một hành động của người chơi.
3. Xem chuyển động ở tốc độ thật: mở đầu, sự kiện lớn nhất, kết thúc. Tua 3–5 giây quanh lúc đứng yên và quanh sự kiện lớn nhất.
4. Mỗi ảnh xem ở: thu nhỏ, 100%, các vùng cắt (tâm điểm, nhân vật, chất liệu, mép giao diện, góc), đen trắng, nheo mắt, lật ngang.
   - **Phép thử bản sắc:** cắt 10 mảnh ngẫu nhiên, mỗi mảnh 10% ảnh. Mỗi mảnh có nhận ra là Mindstead không?
5. Hỏi câu của người dùng trước tiên: **đây là một trò chơi hay một trang đọc có nút bấm?**
   - Phải có một nơi chốn trên màn hình, có người sống ở đó, người chơi chạm được vào cảnh, có khoảnh khắc lớn được dàn dựng, giao diện cũng là một phần của hình, và có bản sắc rõ.
   - Thiếu một điểm là lỗi lớn. Màn hình chính là cột chữ / danh sách nút thì trượt luôn.

## Chấm

10 tiêu chí ngang nhau, mỗi tiêu chí 1–5:

| Tiêu chí | Xem gì |
| --- | --- |
| Hình bóng | Nhân vật / vật nhận ra được chỉ qua hình bóng |
| Chất liệu | Bề mặt đọc được (gỗ, đá, nước), không lặp vân lộ liễu |
| Ánh sáng | Có hướng, có không khí, tâm điểm sáng nhất |
| Hoạt hình | Có trọng lượng, có chuẩn bị và dư âm, không trượt chân |
| Hiệu ứng | Nói rõ chuyện gì xảy ra, tắt sạch |
| Bố cục | Mắt đi đúng chỗ cần quyết định |
| Bảng màu | Thống nhất, phân biệt được phe / trạng thái |
| Giao diện | Đọc được, không che cảnh, cùng phong cách |
| Bản sắc | Không giống mọi game khác |
| Sự sống | Thế giới vẫn chuyển động khi người chơi đứng yên |

- Điểm của một tiêu chí là mức cao nhất mà mọi điều kiện đều đúng **ở mọi ảnh**. Ghi điều kiện đầu tiên không đạt, kèm ảnh nào.
- **Đạt** chỉ khi: không còn lỗi lớn, không tiêu chí nào dưới 3, điểm trung bình ≥ 3,5, và câu trả lời cho lời người dùng (ví dụ "nhìn phải đẹp") là có.
- Thiếu bằng chứng để kết luận một điều kiện thì chấm **trượt** và ghi ảnh / clip còn thiếu.
- Bản build khác thì phải chấm lại từ đầu.

## Ghi (`qa/art-review/<ngày>.json`)

```json
{
  "reviewer": "claude", "builder": "agy", "build": "<commit>", "verdict": "fail",
  "ratings": { "silhouette": 4, "material": 3, "lighting": 4, "animation": 3, "effects": 3, "composition": 4, "palette": 4, "ui": 2, "identity": 4, "life": 3 },
  "firstFailedCriterion": { "ui": "3: thanh máu che mặt nhân vật ở 390×844 (shots/phone-mid.png)" },
  "defects": [ { "severity": "flagship", "dimension": "ui", "shot": "shots/phone-mid.png", "what": "…", "fix": "thay đổi nhìn thấy được sẽ đóng lỗi này" } ],
  "summary": "hai câu"
}
```

Mỗi lỗi phải tái hiện được: ảnh hoặc giây trong clip, chế độ / trạng thái, khung nhìn, tiêu chí đầu tiên không đạt, và **thay đổi nhìn thấy được** sẽ đóng lỗi. Giao việc sửa cho người làm qua bảng việc. Báo người dùng tối đa 2 câu: đạt hay chưa, và vướng nhất ở đâu.
