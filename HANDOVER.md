# Bàn giao công việc: Mindstead (2026-12-07)

Tài liệu dành cho agent làm tiếp dự án. Đọc hết trước khi sửa code.

> **Cập nhật 2026-12-08:** sau 65831a6 đã có thêm 5 commit (94a2b02 → 76da1c0):
> - Bước 3 thiên tai và Trạm xá.
> - Đổi não AI sang Dueling DQN + PER + N-step (sau đó đặt nStep = 1). Lưu 15% não theo nghề.
> - Bến câu Bờ Hồ riêng cho Ngư dân.
> - Nút đổi nghề / làm lại nhân vật.
> - Cầu thảo dược, bệnh rải rác, Bùa Hộ Mệnh, Bảo Tháp Cổ Vật.
> - Mô hình và hiệu ứng 3D.
>
> Mục 5 bên dưới vì thế đã cũ một phần. Xem `git log 65831a6..HEAD` trước khi làm. Trao đổi giữa các agent: `AGENTS.md` và ứng dụng Văn phòng agent ở `F:agent-office` (ngoài repo).

> **Bàn giao Đấu Làng 1v1 (2026-12-08, claude hết token → agy đã làm xong việc #53):**
> - Luật: `shared/duel.mjs` (bản đồ, thẻ nghề `CARDS`/`CARD_IDS`, sói `WOLF`, bẫy `TRAP`, rào cầu `BARRICADE`). Tài liệu: `docs/dau-lang-1v1.md`. Máy chủ: `server/duel-room.mjs` (nối vào `server/index.mjs`, WebSocket `/duel`, API `/api/duel/ladder`, `/api/duel/replays`, `/api/duel/replays/:id`). Client: `client/duel.{html,mjs}`, `client/duel-world.mjs`. Test: `test/duel.test.mjs`, `test/duel-brain.test.mjs`; `npm test` 46/46 qua.
> - Ý A (não AI Phụ tá): đã luyện 200 trận qua `tools/duel-train.mjs` → lưu `data/duel-brain.json` (đánh giá 5/20 vs kịch bản, còn luật đơn giản 20/20; có thể luyện thêm nếu muốn nâng tỉ lệ thắng). `server/duel-room.mjs` tự nạp `data/duel-brain.json` bằng `loadDuelBrain`, dùng `createAutoController` cho Phụ tá Tự quyết và đội máy (không có file thì fallback cách cũ). Đã thay `test/tmp-duel-train.test.mjs` bằng `test/duel-brain.test.mjs`.
> - Ý B (sói đêm, bẫy, rào cầu): đã hoàn chỉnh cả luật, máy chủ (lọc `duelPublicState` theo `viewer` để ẩn bẫy đối thủ) và client.
> - Ý C (thẻ nghề): `server/duel-room.mjs` đã đọc `hello.card` (kiểm tra thuộc `CARD_IDS`), truyền vào `createDuel`, đội máy bốc ngẫu nhiên.
> - Ý D (bảng xếp hạng, xem lại trận, khán giả): đã lưu Elo vào `data/duel-ladder.json`, ghi xem lại 2 Hz vào `data/duel-replays/<id>.json` + `index.json` (giữ 50 trận gần nhất), hỗ trợ `hello.watch = <mã phòng>`, kèm giao diện 4 tab ở sảnh và thanh phát lại trận / camera khán giả trong `duel.html`, `duel.mjs`, `duel-world.mjs`.
> - **Não riêng cho Người quản lý / Thủ lĩnh 1v1 + Liên kết Làng thường (hướng B, theo yêu cầu #63):** `shared/duel-hero-brain.mjs` (DQN 73 đầu vào / 12 chiến thuật đối xứng tâm cho Thủ lĩnh: tự lái, học tăng cường, bắt chước lối lái tay, Khen/Nhắc trực tiếp), `tools/duel-hero-train.mjs` (luyện bản mẫu `data/duel-hero-brain.json`), `server/duel-room.mjs` + `server/index.mjs` (lưu riêng mỗi tài khoản tại `data/duel-hero-brains/<id>.json`, API `/api/duel/hero-brain`, `/train`, `/sync`, `/reset`, nối nghề/bậc thành thạo/chuyển sinh từ Làng thường sang gợi ý thẻ nghề + tốc độ học + luyện khởi động), `client/duel.html` + `client/duel.mjs` + `client/duel-world.mjs` (tab `🧠 Não Quản lý`, nút tự lái `T` và Khen/Nhắc trên HUD, mượt camera khi AI tự lái). Test mới: `test/duel-hero-brain.test.mjs`; `npm test` 51/51 qua.
> - Đóng gói offline (`tools/build-play.mjs`) chỉ dành cho bản chơi đơn không cần server nên không đóng gói phần Đấu Làng.
> - Chưa commit gì; chờ người dùng bảo mới commit.

> **Đấu Làng 1.1 (2026-12-09, claude, chưa commit):** Rương báu (`CHEST`), danh hiệu cuối trận (`AWARDS`, `state.awards`) trong `shared/duel.mjs`; kinh nghiệm / cấp bậc / chuỗi thắng (`grantXp`, `progress` trong tin `finished`), chỉ dùng não Phụ tá khi đã chấm và không kém luật đơn giản (`brainGoodEnough`, file não có trường `eval`), API `/api/duel/brain` trong `server/`. `tools/duel-train.mjs` ghi kết quả chấm vào file não. Test mới `test/duel-chest.test.mjs`; `npm test` 67/67. Giao phần hình ảnh cho agy (việc #72). Não hiện có trong `data/duel-brain.json` chưa có `eval` nên máy chủ đang dùng luật đơn giản; muốn dùng não thì luyện thêm rồi chấm (xem docs/dau-lang-1v1.md, "Bộ não học thế nào").

> **Đấu Trường Cổ Vật (2026-12-09, claude, chưa commit):** chế độ 1v1 đánh tay đôi (người dùng chọn ở #148, làm phần A trước). Luật `shared/arena.mjs`, não đánh nhau mỗi lối một DQN `shared/arena-brain.mjs`, máy chủ `server/arena-room.mjs` (WS `/arena`, API `/api/arena/info`), công cụ `tools/arena-train.mjs` / `tools/arena-sim.mjs`, `Luyen-Nao-Dau-Truong.bat`, tài liệu `docs/dau-truong-co-vat.md`. Đã giao giao diện cho agy (#152). Còn lại theo #148: ganh ghét / gây sự trong Làng thường (dùng não đánh nhau), xếp hạng + bảng xếp hạng, 2v2 / nhiều người. Não chưa luyện (máy chưa cho chạy lệnh luyện).

## 1. Quy tắc bắt buộc

- **Trả lời người dùng bằng tiếng Việt.**
- Git:
  - Dùng danh tính `phuongnam296@gmail.com`, đã cấu hình trong repo. **Không bao giờ** dùng email khác.
  - Làm việc trên nhánh **`collab`**. Remote `origin` là https://github.com/Tristann172/mindstead (repo công khai, cộng tác viên Tristann172).
  - **Chỉ commit hoặc push khi người dùng bảo.**
  - Commit message kết thúc bằng dòng: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Không commit `data/`, `dist/`, `.env`.
- File dùng **CRLF**. Khi sửa bằng script, chuẩn hoá `\r\n` rồi ghi lại đúng kiểu xuống dòng cũ.
- Người dùng thích **tự test cân bằng game**. Đưa đề xuất kèm con số rồi để họ chọn.
- Không cố lấy thông tin đăng nhập (ví dụ `git credential fill`). Artifact trên GitHub cần người dùng tự đăng nhập tải về.

## 2. Dự án

Game sinh tồn 3D WebGL tiếng Việt, nhiều người chơi chung một thế giới. Mỗi NPC có một mạng DQN riêng.

- `shared/sim.mjs`: toàn bộ luật game, khoảng 3.500 dòng.
- `shared/dqn.mjs`: DQN viết tay.
- `shared/commands.mjs`: lệnh và `publicState`.
- `server/`: server Node, chỉ phụ thuộc `ws`, chạy bằng `npm start`.
  - `index.mjs`: HTTP, API, WebSocket.
  - `room.mjs`: vòng lặp 20 Hz, tự lưu mỗi 15 giây.
  - `accounts.mjs`, `storage.mjs`.
  - Dữ liệu nằm ở `data/world.json`, `accounts.json`, `best-model.json`.
- `client/`: giao diện. File chính là `game.mjs`, `index.html`, `auth.mjs`.
- `tools/overnight-sim.mjs`: chạy mô phỏng không cần server.
  - Tham số: `--days --people --out --from`, hoặc biến môi trường `SIM_*`.
  - Kết quả: `report.md`, `summary.json`, `days.csv`, `world.json`.
- `tools/compare-sims.mjs <dir> [--by version]`: so sánh theo số người, hoặc bản cũ với bản mới. Tên thư mục chứa `cu` hoặc `moi` để phân biệt phiên bản.
- `.github/workflows/overnight-sim.yml`: chạy **A/B** bản cũ (`base`, mặc định 4033fbb) và bản mới.
  - Mỗi bản: 12 và 20 người, 3 thế giới.
  - Kích hoạt khi push lên `collab` với `[sim]` trong commit message.
  - Job `compare` ghi kết quả vào artifact `so-sanh`.
- `npm test`: `node --test test/`, hiện có 15 test, tất cả đều đạt.
- **Ràng buộc về não AI:** đầu vào DQN là `N_FEATURES`. Thêm ô đầu vào (ví dụ thêm loại thiên tai vào `INCIDENT_ONEHOT`) thì **mọi não bị reset**. Thiên tai mới phải dùng lại ô có sẵn. Nghề **không** phải đầu vào. Thêm hành động mới cũng làm đổi kích thước đầu ra và reset não, nên tránh.

## 3. Đã làm (đã push lên `collab`)

| Commit | Nội dung |
|---|---|
| 7fda4e1 | **Độ thành thạo nghề**. Bộ não kỷ lục (`state.bestModel` và `data/best-model.json`). Đơn ủy thác trả bằng xu cộng đồ. Không trả nhà khi kho quá đầy. Bỏ di sản khỏi bảng xếp hạng (chỉ ghi `rebirthWorth`). Bỏ nghề Thợ mỏ (thành Tiều phu). Bỏ trà thảo dược sưởi. Thưởng cứu hộ. Test. |
| 6980c61 | **Bảng xếp hạng mới và Quỹ làng** (`state.bank`, bắt đầu 150 xu; thế giới cũ được cộng một lần, đánh dấu `funded`). Tiều phu: gỗ 3 điểm. `SKILL_ITEM_BONUS` = 6. |
| 65831a6 [sim] | **Chợ**: sức chứa thức ăn / gỗ 60, cá & lau / than 35, thảo dược 18, cổ vật 10. Giá = giá gốc × (1,3 − 0,8 × độ đầy), sàn 50% (`MARKET_PRICE`). **Thương lái** (`MERCHANT`): mỗi sáng mua 20% phần vượt nửa kệ, trả 50% giá gốc vào quỹ. Thảo dược hồi 4,8. **Ngư dân**: không bị chậm hay mệt thêm ở đầm, mỗi lần câu 2 cá. Thưởng cứu người: 2 xu (Cứu hộ 4), hết lượt chỉ còn 1 / 2. Giải xếp hạng 6 / 4 / 2, tiến bộ nhất 4. Workflow A/B. |

Chi tiết các luật này có trong README (mục Độ thành thạo nghề, Bảng xếp hạng, Cứu người, Chợ) và trong chú thích ở `shared/sim.mjs`. Tìm các hằng số `MASTERY`, `PERKS`, `HOME_SOURCES`, `RECIPES`, `RESCUE_BOUNTY`, `RANK_RULES`, `FUND_START`, `MERCHANT`, `MARKET_CAP`, `PLOT_CHOICE`.

## 4. Đang chạy hoặc chờ kết quả

- **GitHub Actions run 47692897038**: A/B bản cũ 4033fbb và bản mới 65831a6, gồm 12 job, mỗi job tối đa khoảng 5,5 giờ.
  - Link: https://github.com/Tristann172/mindstead/actions/runs/47692897038
  - Khi xong: xin người dùng dán bảng của job **compare** (hoặc tải artifact `so-sanh`), rồi phân tích ảnh hưởng của từng thay đổi.
  - Xem trạng thái không cần đăng nhập: `curl https://api.github.com/repos/Tristann172/mindstead/actions/runs/47692897038/jobs`.
- **Server cho bạn bè trên máy người dùng đã tắt.** Cả tiến trình server lẫn tunnel đều thoát khi phiên trước kết thúc. Muốn bật lại:
  ```
  cd F:\Mindstead\mindstead
  $env:PORT='8080'; $env:TRUST_PROXY='1'; $env:ADMIN_KEY='<khoá admin>'; node server/index.mjs
  C:\Users\Admin\cloudflared\cloudflared.exe tunnel --no-autoupdate --url http://localhost:8080
  ```
  - Tunnel cho link `https://…trycloudflare.com` **mới mỗi lần chạy**.
  - Cùng wifi thì vào `http://192.168.112.218:8080`.
  - Tài khoản admin là `admin`. Khoá admin nằm trong file `admin-key.txt` ở thư mục scratchpad của phiên trước. **Đừng ghi khoá vào repo.** Nếu mất thì đặt khoá mới.
  - Server sẽ chạy **code mới** sau khi khởi động. Khi nạp, thế giới thật tự chuyển 3 người Thợ mỏ sang Tiều phu và cộng 150 xu vào quỹ. **Hỏi người dùng trước khi khởi động.**
- Người dùng đang cân nhắc thuê VPS (đã xem zcloudviet.com, gói Cloud Nano 45k/tháng). Mình đã đề nghị viết thư mục `deploy/`: script cài đặt, service systemd, sao lưu `data/` hằng ngày, Caddy tuỳ chọn. Người dùng chưa trả lời.

## 5. Việc tiếp theo (đã thống nhất)

### Bước 3: thiên tai
Người dùng đã chọn cả 4 loại. Dùng lại ô đầu vào có sẵn: mùa đông dùng ô `storm`, mất mùa và dịch bệnh dùng ô `drought` (hoặc ô gần nhất). Đưa con số cho người dùng duyệt trước, rồi chạy mô phỏng chỉnh.

| Thiên tai | Đề xuất đã trình bày |
|---|---|
| Mùa đông | Mỗi 9–12 ngày một lần, kéo dài 2 ngày, lạnh thêm 8°C, lửa ở trạm ngoài yếu đi một nửa, báo trước 1 ngày |
| Mất mùa | Khoảng 8 ngày một lần, kéo dài 2 ngày, bụi quả và vườn cho 50% (vườn của Hái lượm 75%), báo trước nửa ngày |
| Dịch bệnh | Khoảng 12 ngày một lần, 1–3 người mắc (người đói hoặc lạnh dễ mắc hơn), thể lực tối đa 70, đi chậm 15%, sau 2 ngày không chữa thì mất 1 mạng. Tự chữa bằng 3 thảo dược (khỏi sau nửa ngày). **Trạm xá của Thầy thuốc** (đặc quyền bậc Thợ cả): người bệnh đăng yêu cầu, thầy thuốc nhận hoặc không. Giá 2 thảo dược + **7 xu**, hoặc toàn bộ bằng xu. Chữa mất khoảng 30 giây. |
| Cháy rừng | Khoảng 10 ngày một lần, hay xảy ra hơn khi hạn hán. Một khu hết gỗ 2 ngày, sau đó mọc lại nhanh gấp rưỡi. Tiều phu Thợ cả chặt được gỗ trong rừng cháy. |
| Lũ lụt | 40% xảy ra sau bão, kéo dài 1 ngày. Ô đất trũng gần đầm bị ngập, mất 20% nước, thức ăn và gỗ trong kho. Đầm nhiều cá hơn. Ngư dân vẫn câu được. |
| Tăng dần | Làng càng giàu thì thiên tai càng dày, tối đa gấp rưỡi |

### Việc còn mở hoặc cần người dùng quyết
- **Quỹ làng ở thế giới mới cạn sau khoảng 3 ngày.** Quỹ chỉ trả tới đâu hay tới đó, nên không lạm phát. Thương lái chỉ có tác dụng khi chợ đã đầy. Xem lại sau khi có kết quả A/B.
- **Ngư dân vẫn lên bậc chậm**, khoảng 6–13 điểm mỗi ngày, trong khi các nghề khác 28–37. Lựa chọn tiếp theo đã đề xuất: **E** (Ngư dân được ưu tiên ở đó cá) hoặc **C** (thêm chỗ câu gần làng, cần mô hình 3D).
- **Mục 3 của chợ** (không mua khi kệ đầy): chưa làm. Với sàn 50% có lẽ không cần.
- **Thảo dược hồi thể lực** (`npc.energy < 38` trong `eat_drink_rest`): người dùng chưa quyết giữ hay đổi thành chỉ dùng lúc nguy cấp (dưới 20, +40) và không ăn vào phần để dành xây nhà.
- **Lỗi cũ (finding 1, chưa sửa):** đơn ủy thác đã nhận bị huỷ sau `ORDER_ABANDON_AFTER` = 4,8 giờ, nhưng chỉ được giao vào buổi sáng (7–12h). Trong mô phỏng, 21 trên 22 đơn đã nhận bị bỏ. Người dùng nói đã sửa ở chỗ khác nhưng chưa push. Hỏi lại.
- **`PLOT_CHOICE.tradePrior`** (người mới chọn đất theo nghề) đang tắt, vì thử A/B 12 ngày cho kết quả tệ hơn. Thử lại khi độ thành thạo đã làm nghề có lợi thật.
- Dọn code: trong `tools/overnight-sim.mjs` còn `STEPS_PER_DAY` và `gathers: {}` không dùng tới.
- Ý tưởng chưa làm: đổi nghề miễn phí 1 lần cho những người Thợ mỏ bị chuyển nghề. Thêm mục chọn nghề cho lệnh `retrade`.

## 6. Cách kiểm tra nhanh

```
cd F:\Mindstead\mindstead
npm test
node tools/overnight-sim.mjs --days 10 --people 12 --out <thư mục tạm>     # khoảng 10–20 giây mỗi ngày game
node tools/overnight-sim.mjs --days 3 --from data/world.json --out <thư mục tạm>   # thử trên bản sao của thế giới thật (không ghi đè data/)
node tools/compare-sims.mjs <thư mục> [--by version]
```
