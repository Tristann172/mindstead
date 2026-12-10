---
name: choi-thu-nguoi-moi
description: Chơi thử Mindstead (hoặc một chế độ mới như Đấu Làng, Đấu Trường) như người chơi lần đầu chưa từng xem thiết kế hay code, rồi ghi lại những gì thật sự xảy ra, mức độ P0–P3. Dùng sau khi làm xong một chế độ / màn hình mới, trước khi báo người dùng "xong", hoặc khi người dùng nói người chơi bị lạc. Khác với game-playtest (kiểm thử kỹ thuật): skill này đo người mới có hiểu không.
---

# Chơi thử như người mới

Chuyển thể từ `ga-blind-playtest` và `ga-playtest-research` của Game-Anything (HKUDS, MIT).

## Điều kiện "mù"

- Mở trình duyệt mới, không có dữ liệu cũ (cửa sổ ẩn danh hoặc tài khoản mới), tốc độ thường, giữ nguyên hướng dẫn mở đầu.
- **Không** mở code, tài liệu thiết kế, ghi chú chiến thuật hay lượt chạy trước. Chỉ được hỏi cách mở game.
- Nếu đã lỡ xem màn mở đầu, nhận gợi ý, hoặc xem người khác chơi, ghi rõ đã thấy gì và lúc nào.
- Agent đã viết chính phần này thì **không** được tự chấm. Hãy nhờ agent kia, hoặc mở một phiên mới không có ngữ cảnh.

## Ba mốc

1. **Khoảng 5 giây:** tự nói bằng lời mình: ở đây để làm gì, mục tiêu là gì, sẽ bấm / đi tới đâu đầu tiên. Chưa chắc thì nói chưa chắc.
2. **Tới 60 giây:** thử cái gì đầu tiên, mong đợi gì, màn hình đổi gì. Mục tiêu tiếp theo là gì, đã đạt mục tiêu đầu chưa. Ghi lại cả các lần dừng lại.
3. **Kết quả và chơi lại:** nếu tới được kết thúc (thua cũng là kết thúc), chuyện gì đã xảy ra và vì sao mình nghĩ thế. Có muốn chơi lại không. Nếu chơi lại: bấm gì, cái gì được làm mới, mình đổi cách chơi ra sao. Bỏ dở thì ghi lý do, trạng thái cuối nhìn thấy, và các bước bị bỏ.

Chụp ảnh thật của game vào `qa/playtest/<ngày>/`: ảnh mở đầu và ảnh kết quả là hai ảnh khác nhau. Thêm ảnh hành động đầu tiên / khung hình cuối nếu giúp tái hiện lỗi.

## Ghi lại (`qa/playtest/<ngày>/playtest.json`)

```json
{
  "player": "agy | claude | tên người",
  "source": "agent | human",
  "mode": "Đấu Làng 1v1",
  "build": "<commit>",
  "reachedEnding": true,
  "firstPlay": { "goal": "…", "firstAction": "…", "result": "…", "startShot": "shots/start.png", "resultShot": "shots/result.png" },
  "issues": [ { "severity": "P1", "repro": "…", "consequence": "…", "evidence": "shots/…" } ],
  "observations": "…",
  "pending": ["điện thoại", "tiếng Anh"]
}
```

Mức độ:
- **P0:** không chơi được.
- **P1:** rối nặng, hoặc hành động chính bị hỏng.
- **P2:** vướng nhưng tự gỡ được.
- **P3:** lỗi nhỏ.

Ghi y như đã xảy ra: bấm hụt, mục tiêu mơ hồ, thiếu kết quả. Không sửa lại cho đẹp.

## Người thật (tuỳ chọn, 5 phút)

Nhờ một người chưa chơi bao giờ. Bảo họ nói to suy nghĩ trong 5 phút, **không** hướng dẫn. Chỉ ghi lại:
- chỗ họ dừng lâu hơn 5 giây;
- chỗ họ hỏi;
- lần cuối họ thấy điều gì mới;
- lúc họ muốn bỏ.

## Báo người dùng

Tối đa 2 câu: người mới hiểu được gì, và vướng nhất ở đâu. Chi tiết P0–P2 thì giao việc sửa cho đúng agent qua bảng việc.
