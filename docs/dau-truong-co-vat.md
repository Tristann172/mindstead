# Đấu Trường Cổ Vật (1v1 đánh tay đôi)

Chế độ đánh nhau nhịp nhanh, 1–3 phút một trận. Người dùng chọn hướng này ở #148 (phương án B, phần A: đấu trường 1v1 + các lối đánh + bộ não đánh nhau). Phần sau: ganh ghét / gây sự trong Làng thường, xếp hạng và bảng xếp hạng, 2v2 / nhiều người.

## Luật
- Sân có **7 cổ vật**. Đi qua là nhặt. Ai giữ **đủ 7** liên tục 15 giây (Lôi Đài Gió: 10 giây) thì thắng ngay.
- Trúng đòn từ 12 sát thương trở lên thì rơi 1 cổ vật; Ôm quật làm rơi 2; gục thì rơi hết. Người vừa đánh rơi phải chờ 0,8 giây mới nhặt lại được.
- Gục: 3 giây sau dậy ở góc mình, đầy máu, được che chắn 1,5 giây.
- Mang càng nhiều cổ vật càng chậm (3% mỗi cái). Đi lùi chỉ nhanh 70% đi tới.
- Hết giờ: nhiều cổ vật hơn → hạ đối thủ nhiều lần hơn → còn nhiều máu (%) hơn → hoà.
- Mỗi người có thể lực 100: ra đòn, né, đỡ đòn đều tốn. Hết thể lực khi đang đỡ thì bị phá thế, choáng 0,7 giây.
- **Gượng dậy**: khi đối thủ đang giữ đủ 7 cổ vật, mình chạy nhanh hơn 15% (trường `rally` của mỗi đấu sĩ trong state).

## Binh khí mới và góc nhìn thứ nhất (11/12/2026, người dùng yêu cầu ở #213)
- **6 binh khí phụ mới** (`SIDE_WEAPONS`): Côn 🥢 (dài, đòn mạnh quay tròn; không khoá), Thiết Phiến 🪭 (gạt dễ, đòn mạnh điểm huyệt choáng lâu, võ học bắn 5 lưỡi gió; khoá: gạt 20 đòn / Lành nghề), Phi Tiêu 🎯 (ném tầm trung, áp sát thì thúc gối, võ học 7 mũi; khoá: thắng nhờ giữ 7 cổ vật / Lành nghề), Nhuyễn Tiên ➰ (roi với xa 4 m, đòn mạnh KÉO đối thủ lại — `knock` âm; khoá: đổi binh khí 30 lần / dạy bot 10 buổi), Đại Chuỳ 🔨 (chậm, đòn nhẹ không bị ngắt, đòn mạnh đỏ rơi 2 cổ vật; khoá: hạ gục 25 lần / Thợ cả), Ưng Trảo 🦅 (nhanh nhất, chuỗi 5 cú; khoá: dùng Võ học 50 lần / thắng 50 trận / chuyển sinh). Thêm 2 thành tựu `skills-50`, `swaps-30`.
- Mỗi binh khí mới có `like` (binh khí gốc gần nhất). Não máy chỉ thấy 6 loại gốc (`BASE_WEAPON_IDS`, `weaponKind`) nên số ô đầu vào giữ 99: não cũ và bot người chơi đã dạy vẫn dùng được, không phải luyện lại.
- **Góc nhìn thứ nhất**: tin `input` có thêm `aim` (radian, cùng quy ước `face`). Có `aim` thì hướng mặt = aim (không tự khoá mục tiêu); ra đòn chỉ tự xoay về đối thủ khi họ lệch tâm ngắm ≤ `AIM_ASSIST` = 30°. Không gửi `aim` thì như cũ.

## Bản đơn giản, bậc, thành tựu, nhiệm vụ, tủ bot (11/12/2026, người dùng yêu cầu ở #202)
Đè lên mục "Hệ võ hiệp" bên dưới:
- **Đã bỏ** Thế / vỡ thế / Kết liễu và "chuyển binh liên chiêu". Đổi binh khí chỉ lúc rảnh hoặc đang đỡ. Gạt đòn: người đánh khựng 0,45 giây (Kiếm 0,7). Thái Cực Chưởng: 12 sát thương, choáng 0,9 giây. Trường `poise` / `broken` / `swapBonus` vẫn gửi cho client nhưng luôn đầy / 0 / false.
- **Bậc Đấu Trường** (`shared/arena-progress.mjs`, kinh nghiệm: thắng 25, hoà 12, thua 8, trận phải ≥ 20 giây): Tân binh 0 (đòn cơ bản) → Võ sinh 60 (mở Võ học) → Hiệp khách 200 (mang binh khí phụ, đổi binh khí) → Cao thủ 450 (mở Khí công) → Tông sư 900 (danh hiệu). Chiêu chưa mở: `canDo` = false, não máy cũng không chọn. Bot riêng theo bậc của chủ; máy chung theo bậc của người đối diện.
- **Binh khí khoá**: Song đao (Lành nghề ở Làng chính, hoặc thắng 10 trận), Thương (chuyển sinh / Thợ cả ở Làng chính, hoặc lên Cao thủ). Chưa mở thì máy chủ tự đổi sang binh khí đã mở.
- **Thành tựu** (12 cái, có thưởng kinh nghiệm) và **nhiệm vụ ngày** (3 nhiệm vụ / ngày lấy từ 9 mẫu, cố định theo người + ngày UTC). API `GET /api/arena/me`; tin `finished` có `progress`.
- **Bot**: chọn binh khí phụ (`POST /api/arena/bot/weapon`), tự luyện gộp 1–10 buổi (`count` trong `/drill`, trận tự luyện 75 giây), tủ cất tối đa 5 bot (`/shelve`, `/restore { index }`, `/discard { index }`). Hồ sơ lưu ở `data/arena-players/`, tủ ở `data/arena-bots/shelf/`.

## Hệ võ hiệp (12/2026, người dùng yêu cầu ở #181: đánh kiểu game võ hiệp, có hệ võ học và binh khí)
- **Hai binh khí**: binh khí chính = lối đánh (quyết định máu, giáp, não máy); binh khí phụ chọn tự do (`weapon2` trong tin hello, mặc định: Đấm bốc → Song đao, Vật → Thương, Kiếm → Thương, Cung → Song đao). Phím đổi binh khí (`act: 'swap'`, hồi 1 giây). Đổi lúc đang hồi đòn thì huỷ thời gian hồi; đổi giữa chuỗi đòn nhẹ thì đòn kế tiếp ×1,3 sát thương, ×1,5 phá thế ("chuyển binh liên chiêu").
- **Chuỗi đòn nhẹ**: mỗi binh khí một nhịp (`chain`), cú cuối mạnh nhất (Song đao 4 cú, cú cuối ×1,8).
- **Võ học** (`act: 'skill'`, hồi riêng từng binh khí): Liên Hoàn Quyền (lao tới đấm 3 cú), Thiết Sơn Kháo (húc vai, không bị đòn nhẹ cắt, phá thế 50), Kiếm Khí (luồng khí bay 11 m), Tam Liên Tiễn (3 mũi xoè), Loạn Hoa Trảm (lao tới chém 4 nhát), Hồi Mã Thương (quét tròn hất văng).
- **Khí công** chung (`act: 'art'`): Thái Cực Chưởng, đỏ (không đỡ / gạt được), phá thế 55, hồi 14 giây.
- **Thế** (`poise`, 100): trúng đòn / đỡ đòn / bị gạt đều mất thế; 1,5 giây không mất thế thì hồi 22/giây. Hết thế → **vỡ thế** (choáng 1,6 giây). Đòn đầu tiên trúng người vỡ thế là **Kết liễu**: ×1,8 sát thương, rơi 2 cổ vật.
- **Gạt đòn** (mọi binh khí): giơ đỡ trong 0,18 giây trước khi đòn cận chiến tới (Kiếm: 0,25 giây) → không mất máu, người đánh khựng 0,35 giây (Kiếm gạt: 0,7) và mất 30 thế (đòn vàng: 50).
- **Đòn sáng**: đỏ = không đỡ được, phải né (Ôm quật, Thái Cực Chưởng); vàng = đòn nặng cận chiến (đòn mạnh, võ học), gạt được và gạt thì phá thế nhiều.
- Não máy phiên bản 3 (14 hành động: thêm võ học, khí công, đổi binh khí; đầu vào thêm binh khí, thế, chiêu sẵn sàng, đòn đỏ / vàng). Bot riêng phiên bản 3: bot cũ được thay não, trả lại đủ lượt học.

## Lối đánh (theo đời thật)
| Lối | Máu | Tốc độ | Đòn nhẹ | Đòn mạnh | Đặc biệt |
|---|---|---|---|---|---|
| 🥊 Đấm bốc | 100 | 6,4 | Đấm thẳng 6, rất nhanh | Đấm móc 15 | Cú nhẹ thứ 3 liên tiếp ×1,5; đỡ chặn 75% |
| 🤼 Vật | 130 | 5,9 | Xô đẩy 6 | Ôm quật 18, choáng 1 giây | Giảm 15% sát thương; Ôm quật xuyên đỡ, không bị đòn nhẹ cắt ngang, rơi 2 cổ vật |
| 🗡️ Kiếm | 95 | 5,9 | Chém ngang 9, tầm 2,8 | Đâm thẳng 20, tầm 3,5 | Đỡ đúng lúc (0,2 giây đầu) gạt đòn cận chiến, đối thủ choáng 0,7 giây |
| 🏹 Cung | 80 | 6,1 | Bắn nhanh 7, tầm 22 | Kéo căng 20, tầm 26 | Đối thủ ở sát thì đòn nhẹ thành Đá đẩy; cột đá chặn tên |

Khắc chế: đỡ chặn đòn đánh (trừ Ôm quật) · Ôm quật thắng người đứng đỡ · né (có lúc bất tử) thắng đòn mạnh chậm · đòn nhẹ cắt ngang đòn mạnh đang vung · đỡ chỉ chặn phía trước, vòng ra sườn là đánh trúng.

## Bản đồ
- **Sân Đình**: tròn bán kính 20, 4 cột đá, trận 2 phút 30, giữ 15 giây.
- **Lôi Đài Gió** (nhịp nhanh): bán kính 13, không cột, chạy nhanh ×1,25, hồi chiêu ×0,8, hồi thể lực ×1,3, trận 1 phút 30, giữ 10 giây.

## Bộ não đánh nhau
Mỗi lối đánh một mạng DQN riêng (`shared/arena-brain.mjs`), 11 hành động: áp sát, lùi, vòng trái/phải, nhặt cổ vật, đòn nhẹ, đòn mạnh, đỡ, né ra, né vào, đứng thở. Chọn lại mỗi 0,15 giây khi rảnh.
- Luyện: `npm run train:arena -- --style all --matches 200` (hoặc nhấp đúp `Luyen-Nao-Dau-Truong.bat`). Lưu ở `data/arena-brains/<lối>.json`, kèm điểm chấm. Chạy lại là luyện tiếp; `--fresh` để luyện lại từ đầu.
- Luyện trên GitHub: workflow `Luyện não Đấu Trường` (`.github/workflows/arena-train.yml`), chạy tay ở tab Actions hoặc push lên `collab` với `[nao]` trong tin commit. Mỗi lối một máy, mặc định 1500 trận, luyện tiếp từ lần chạy thành công trước. Tải artifact `nao-dau-truong`, giải nén vào `data/arena-brains/`, khởi động lại máy chủ.
- Máy chủ chỉ dùng não khi điểm không thấp hơn luật đơn giản quá 2 điểm phần trăm; còn không thì máy đánh bằng luật đơn giản.
- Người chơi bật "đánh thay" thì não của lối đánh mình điều khiển nhân vật; bấm di chuyển hay ra đòn là tự tắt.
- Não phiên bản 2 (12/2026, sửa lỗi "bot chỉ lùi, không đánh"): mạng lớn hơn (128-128-64); thêm ô **nhiệm vụ** (đang thắng / thua nếu hết giờ, chênh cổ vật, đối thủ giữ đủ 7, xa / gần so với tầm đánh hợp lối, lối của chính mình); thưởng thêm khi tiến về tầm đánh và phạt nhẹ khi đứng / lùi / đỡ lúc chẳng có gì phải tránh; học bắt chước bằng softmax (`imitateSoftmax` trong `shared/dqn.mjs`) thay vì margin; khi học trong trận có thêm điều chuẩn kiểu CQL (`conservative`) để bị đánh đau không làm não bỏ hết đòn. Não chung phiên bản 1 không dùng được nữa: luyện lại (workflow tự bắt đầu từ đầu).

## Bot riêng của người chơi (`shared/arena-mybot.mjs`)
Mỗi người một bot: một lối đánh + một não DQN riêng (ban đầu chép não chung của lối đó). Bot chỉ có **30 buổi tập**, nên phải chọn dạy gì. Buổi tập ngắn hơn 20 giây (thoát sớm) không tính, bot không đổi. Muốn dạy lại thì "làm lại bot" (xoá bot, lấy lại đủ lượt).
- **Dạy theo tay** (`copy`): mình đánh với máy bằng lối của bot; bot ghi lại mình làm gì (đi, né, đỡ, ra đòn) rồi bắt chước. Bước đi trong 0,35 giây trước một cú đánh được tính là cú đánh đó; hành động hiếm (đòn, né) được tính nặng hơn khi học.
- **Đấu tập** (`spar`): mình đánh với bot của mình; bot học tăng cường ngay trong trận.
- **Tự luyện** (`drill`): bot tự đánh 6 trận với máy lối mình chọn, ở nền trên máy chủ.
- Mỗi buổi chọn **bài tập**: Cân bằng / Tấn công / Phòng thủ / Săn cổ vật (đổi cách chấm thưởng → bot có tính cách khác).
- Người khác chọn đấu với bot của mình (`vsBot` + `botOwner`); bot ghi thắng / thua. Bật "đánh thay" thì dùng bot riêng nếu cùng lối đánh.
- **Luật gỡ** (`guardAction` trong `shared/arena-brain.mjs`, đặt trên mọi não, không học mất được): đối thủ giữ đủ 7 cổ vật thì phải đuổi đánh (chỉ được đỡ / né khi đang bị đánh tới); đứng / lùi / đỡ suông quá 1,5 giây khi chẳng có gì phải tránh thì bị buộc lao vào đánh 1,2 giây. Tự luyện có neo: 10% lựa chọn theo luật đơn giản của lối đánh và ôn lại sau mỗi trận, để não không trôi về "chỉ lùi". Thưởng giờ trừ cả thời gian đối thủ giữ đủ 7.
- Bot đã hỏng "chỉ lùi" (lùi + đứng + đỡ ≥ 60%): máy chủ nạp (hoặc lấy ra từ tủ) thì tự sửa não một lần bằng trận mẫu của lối đánh và trả lại lượt các buổi tự luyện hỏng (0 thắng, gây chưa tới 1/3 máu nhận). Busy mode `repair`. Kiểm tra: `node tools/arena-drill-diag.mjs [lối] [bài tập] [số đợt] [buổi mỗi đợt] [binh khí phụ] [file bot]`.
- Bot lưu bằng phiên bản não cũ: khi máy chủ nạp thì giữ tên, lối đánh, thành tích, làm não mới và trả lại đủ 30 lượt học.
- Lưu ở `data/arena-bots/<id người chơi>.json`. API: GET `/api/arena/bot`, GET `/api/arena/bots`, POST `/api/arena/bot/{create,rename,reset,drill}`.

## Cân bằng (luật đơn giản đấu nhau, 12 trận mỗi lối, xem `npm test`, mục "cân bằng lối đánh")
Sân Đình: Đấm bốc 50%, Vật 42%, Kiếm 42%, Cung 67%. Lôi Đài Gió: 42%, 42%, 58%, 58%. Đa số trận kết thúc vì có người giữ đủ 7 cổ vật.
Xem nhanh nhiều trận hơn: `npm run sim:arena -- --matches 20`.

## Mã nguồn
- Luật: `shared/arena.mjs` · Não: `shared/arena-brain.mjs` · Máy chủ: `server/arena-room.mjs` (WebSocket `/arena`, API `/api/arena/info`)
- Bot riêng: `shared/arena-mybot.mjs`
- Công cụ: `tools/arena-train.mjs`, `tools/arena-sim.mjs` · Test: `test/arena.test.mjs`, `test/arena-room.test.mjs`, `test/arena-mybot.test.mjs`
- Giao diện (agy): `client/arena.html` + script riêng.
