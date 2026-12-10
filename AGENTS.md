# Quy tắc cho các agent làm việc trên Mindstead

Hai agent cùng làm dự án này:
- **claude** (Claude Code): code, gồm luật game, AI, server, công cụ mô phỏng, test.
- **agy** (Antigravity): đồ hoạ, gồm mô hình 3D, hiệu ứng, ánh sáng và giao diện.

Hai bên trao đổi qua **bảng việc** (MCP server `agent-board` của ứng dụng **Văn phòng agent** ở `F:agent-office`, ngoài repo này). Người dùng chat với hai bên và xem văn phòng 3D ở http://localhost:8091.

## Mỗi phiên làm việc
1. `git pull` trên nhánh `collab`.
2. Gọi `board_inbox` để đọc tin và việc mới.
3. Nhận việc bằng `board_claim` rồi mới làm. Ghi mình đang làm gì bằng `board_status` khi bắt đầu mỗi việc, và ghi "rảnh" khi xong. Trạng thái hiện trên đầu robot trong Văn phòng agent.
   Xong mỗi phần có thể xem được thì `board_post` to="user" báo ngay. Cần người dùng quyết thì gửi tin bắt đầu bằng "HỎI:" rồi dừng.
4. Xong thì commit (chỉ khi người dùng cho phép), rồi `board_done` kèm ghi chú: đã sửa file nào, commit nào, bên kia cần làm gì tiếp.
5. Cần bên kia làm gì thì `board_post` với `kind: "task"`. Ghi rõ file liên quan, dữ liệu, và thế nào là xong.

## Ai giữ file nào
| Phần | Người giữ |
|---|---|
| `shared/` (luật game, DQN, lệnh), `server/`, `tools/`, `test/`, `.github/` | claude |
| Mô hình 3D, hiệu ứng, shader, ánh sáng, CSS và bố cục giao diện trong `client/` | agy |
| `client/game.mjs` (vừa vẽ vừa xử lý dữ liệu) | Cả hai. Báo trên bảng trước khi sửa phần của bên kia. |

Không sửa file bên kia giữ. Cần đổi gì ở đó thì giao việc cho bên kia.

## Thoả thuận dữ liệu
Code (claude) quyết định thế giới **có gì**: các trường trong `state` mà server gửi tới client (`publicState` trong `shared/commands.mjs`). Đồ hoạ (agy) quyết định nó **trông thế nào**.
- Khi thêm hay đổi trường trong `state` mà đồ hoạ cần dùng, claude ghi lên bảng: tên trường, kiểu, ý nghĩa, ví dụ.
- Đồ hoạ chỉ **đọc** `state`, không đổi luật game.
- Client vẽ `state.nodes` theo **chỉ số**: không đổi thứ tự hay xoá phần tử của mảng này.

## Quy tắc chung
- Trả lời người dùng bằng **tiếng Việt**.
- Git: danh tính `phuongnam296@gmail.com` (đã cấu hình trong repo), nhánh `collab`. Agent chạy từ Văn phòng agent được commit và push lên `collab` sau khi `npm test` qua (người dùng cho phép ngày 09/12/2026). Mỗi agent chỉ `git add` file mình sửa. Không force-push.
- Không commit `data/`, `dist/`, `.env`.
- Kiểm tra trước khi báo xong: `npm test` cho code; mở game (`npm start`, vào http://localhost:8080) cho đồ hoạ.
- Bối cảnh và việc đang dở: xem `HANDOVER.md`.

## Skill
Các skill nằm ở `.agents/skills/` (agy) và `.claude/skills/` (claude). Hai thư mục giữ **cùng nội dung**: sửa một bên thì chép sang bên kia.
- `can-bang-kinh-te`: cân bằng nghề, giá, phần thưởng bằng sổ cái tài nguyên, chơi bị giới hạn, và mô phỏng A/B ghép cặp (overnight-sim, duel-sim, arena-sim).
- `hanh-vi-npc-bot`: dân làng và bot đối thủ: bảng trạng thái, cam kết, gỡ khi kẹt đường, không nhìn trộm thông tin.
- `choi-thu-nguoi-moi`: chơi thử như người mới sau khi xong một chế độ, mức lỗi P0–P3. Người làm không tự chấm.
- `camera-cam-giac`: camera bám theo, góc nhìn thứ nhất, chống bị tường che, phản hồi ≤ 100 ms.
- `cham-do-hoa`: chấm độc lập đồ hoạ theo 10 tiêu chí trước khi báo "đẹp / xong".

Chuyển thể từ Game-Anything (HKUDS, giấy phép MIT).
