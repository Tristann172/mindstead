# Mindstead · Sinh Tồn Đa Địa Hình & Reinforcement Learning

Trò chơi mô phỏng sinh tồn 3D trên nền WebGL2 (Three.js), nơi 4 nhân vật (**An Kha**, **Phúc**, **Lành**, **Mộc**) tự sinh tồn, khai thác tài nguyên, xây dựng trại và **tự học thích nghi qua biến cố bằng mô hình Q-Learning (Reinforcement Learning) riêng cho từng NPC**.

---

## Tính năng chính

- **Bản đồ 5 vùng địa hình liên thông**:
  - **Bờ Hồ Trăng Sương** (Trung tâm): trại chính, bếp lửa, lều vải, luống rau, mạch nước và kho đồ.
  - **Rừng Sâu Phía Bắc**: gỗ thông cổ thụ, nấm & thảo dược, vùng bụi gai độc.
  - **Bãi Đá & Khe Gió (Tây)**: đá & vỉa than, vùng nguy hiểm đá lở.
  - **Đầm Lầy Lau Sậy (Nam)**: đó cá & lau sậy, bãi bùn lầy làm chậm tốc độ.
  - **Bãi Bồi Tàn Tích Cổ (Đông)**: hạt giống & cổ vật tăng năng suất, hành lang sương lạnh.
- **Reinforcement Learning (Q-Learning) cho từng NPC**:
  - Mỗi nhân vật có bộ nhớ Q-table, hệ số khám phá `ε`, lịch sử điểm thưởng và danh sách **bài học rút ra từ biến cố** riêng.
  - Tự thích nghi trước 4 loại biến cố: **Đêm Bão Lớn**, **Sương Mù Dày**, **Hạn Hán**, **Đá Lở** (chặn đường nối Bắc–Tây).
  - Người chơi có thể tương tác huấn luyện trực tiếp qua bảng **RL & Cài đặt**: khen (`+15`), nhắc nhở (`-15`), chỉnh ưu tiên tài nguyên, kích hoạt biến cố, cắm biển cảnh báo để NPC tránh vùng nguy hiểm, hoặc tua tốc độ `1× / 4× / 10× / 20×`.
- **Chuyển động & Điều hướng tự nhiên**:
  - Tìm đường theo đồ thị waypoint có tính chi phí vùng nguy hiểm/biển cảnh báo và chặn đường khi đá lở.
  - Nhân vật xoay đúng hướng nhìn trước khi bước (`turn-before-walk`), né nhau khi di chuyển và tự giãn vị trí quanh lửa trại/mỏ tài nguyên để không đứng chụm.
- **Giao diện tối giản tập trung vào đồ họa 3D**:
  - Canvas toàn màn hình (`100vw × 100dvh`) với HUD kính mờ gọn nhẹ ở các góc và ngăn kéo **RL & Cài đặt** ẩn mặc định.
  - Hỗ trợ camera tự do (`WASD` / phím mũi tên) và bấm trực tiếp vào nhân vật trong cảnh 3D để khóa camera theo dõi.
- **Tối ưu hiệu năng WebGL2**:
  - Gộp tĩnh `InstancedMesh` theo hình học/chất liệu, gộp khớp xương nhân vật (`bakeActorRig`), pool 2 `PointLight` động theo tâm camera, shadow map `1024×1024` và DPR thích ứng.

---

## Chơi chung một thế giới (front-end + back-end)

- **Back-end** (`server/`, Node.js): giữ **một thế giới duy nhất**, chạy mô phỏng 20 lần/giây, gửi vị trí NPC 10 lần/giây và dữ liệu HUD/RL 2 lần/giây qua WebSocket, tự lưu vào `data/world.json` mỗi 15 giây.
- **Front-end** (`client/`): chỉ hiển thị 3D và gửi **lệnh** lên server; không tự chạy mô phỏng.
- **Dùng chung** (`shared/`): luật game `sim.mjs` và xử lý lệnh `commands.mjs`, cả server lẫn bản offline đều dùng.

### Tài khoản & nhân vật

- Lần đầu vào, người chơi **tạo tài khoản** (tên 3–20 ký tự, mật khẩu ≥ 6 ký tự). Mỗi tài khoản được sinh ra **một nhân vật (agent) riêng** mang tên người chơi, dùng một trong 4 kiểu ngoại hình.
- Lần sau **đăng nhập** là camera tự khóa vào nhân vật của mình (có vòng xanh dưới chân, dấu ★ trên thanh dưới). Đăng nhập được giữ 30 ngày.
- Nhân vật **vẫn sống và tự học khi chủ offline**.
- 4 NPC gốc (An Kha, Phúc, Lành, Mộc) là dân làng AI, không thuộc về ai.
- Bảo mật: mật khẩu băm bằng scrypt; phiên đăng nhập là cookie `HttpOnly; SameSite=Strict` (thêm `Secure` khi chạy HTTPS); file `data/accounts.json` chỉ lưu hash của mật khẩu và token. Đăng nhập sai bị giới hạn 8 lần/tài khoản và 40 lần/IP mỗi 15 phút.

### Phân quyền

| Chức năng | Người chơi | Quản trị viên |
| --- | --- | --- |
| Khen / Nhắc **nhân vật của mình** | ✅ (4 giây/lần) | ✅ (mọi nhân vật) |
| Khen / Nhắc nhân vật khác, dân làng | ❌ | ✅ |
| Kích hoạt biến cố, cắm biển cảnh báo, đổi ưu tiên tài nguyên | ❌ | ✅ |
| Tua tốc độ, Ván mới, Reset RL | ❌ | ✅ |

Biến cố vẫn **tự xảy ra theo chu kỳ**. Quản trị viên đăng nhập như người chơi rồi mở `http://<địa-chỉ>/?admin=<ADMIN_KEY>`; khóa được xoá khỏi thanh địa chỉ ngay sau khi tải (`?logout` để bỏ quyền admin ở tab đó). Ván mới giữ nguyên nhân vật của người chơi cùng trí nhớ RL; khi mọi nhân vật kiệt sức, sau 60 giây thế giới tự sang ván mới và mọi nhân vật giữ trí nhớ.

---

## Điều khiển

| Thao tác | Chức năng |
| --- | --- |
| `W` `A` `S` `D` / Phím mũi tên | Di chuyển camera tự do trên bản đồ (tự mở khóa nếu đang khóa theo nhân vật) |
| Kéo chuột trái | Xoay góc nhìn quanh tâm camera |
| Cuộn chuột / Nút `+` `−` | Phóng to / thu nhỏ |
| Bấm vào nhân vật trên màn hình 3D hoặc chip tên ở thanh dưới | Khóa camera đi theo nhân vật đó |
| `Esc` / Nút `×` / Bấm lại chip đang khóa | Mở khóa về camera tự do |
| Nút **RL & Cài đặt** | Mở bảng điều phối, xem Q-values, bài học RL và nhật ký trại |

---

## Cách chạy

Yêu cầu **Node.js 20.11+**.

```bash
npm install
npm start                      # http://localhost:8080
```

Lần chạy đầu nếu chưa đặt `ADMIN_KEY`, server in ra một khóa quản trị tạm thời trong console.

Biến môi trường:

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `PORT` | `8080` | Cổng HTTP/WebSocket |
| `ADMIN_KEY` | ngẫu nhiên mỗi lần chạy | Khóa mở chức năng quản trị — **bắt buộc đặt khi chạy public** |
| `SAVE_FILE` | `data/world.json` | Nơi lưu thế giới |
| `ACCOUNTS_FILE` | `data/accounts.json` | Nơi lưu tài khoản & phiên đăng nhập |
| `TRUST_PROXY` | tắt | Đặt `1` khi chạy sau reverse proxy (Render, Railway, nginx…) để lấy đúng IP và nhận HTTPS |
| `ALLOWED_ORIGINS` | cùng host với trang | Danh sách origin được mở WebSocket, ngăn cách bằng dấu phẩy |
| `MAX_PLAYERS` | `200` | Giới hạn số kết nối |

`npm run dev` tự khởi động lại server khi sửa `server/` hoặc `shared/`. Thêm `?offline` vào URL để chơi đơn không cần server.

### Deploy public

Cần nơi chạy được tiến trình Node liên tục và hỗ trợ WebSocket (Render, Railway, Fly.io, VPS…). Lệnh chạy: `npm start`. Đặt `ADMIN_KEY` và giữ thư mục `data/` trên ổ đĩa bền (persistent volume) để thế giới không mất khi deploy lại. Chạy sau HTTPS thì client tự dùng `wss://`. Endpoint kiểm tra sức khỏe: `/healthz`.

### Bản chơi đơn offline

```bash
npm run build:model   # (khi sửa tools/lake-model/scene.mjs) -> client/model/*.glb + dist/xem-mo-hinh.html
npm run build:play    # -> dist/play.html (một file, tự chạy mô phỏng, không cần server)
npm run build:exe     # -> dist/Mindstead.exe (cần .NET Framework 4.x csc.exe trên Windows)
```

`dist/` không được commit; hãy phát hành `play.html` / `Mindstead.exe` qua GitHub Releases.

---

## Cấu trúc thư mục

```text
mindstead/
├── client/                     # FRONT-END (server phục vụ tĩnh)
│   ├── index.html              # Giao diện toàn màn hình (WebGL2 + HUD + Drawer RL)
│   ├── game.mjs                # Vòng lặp hiển thị, camera, sự kiện UI → gửi lệnh
│   ├── session.mjs             # Kết nối WebSocket + nội suy vị trí NPC / chế độ offline
│   ├── auth.mjs                # Màn hình đăng nhập / tạo tài khoản
│   ├── world.mjs               # Dựng cảnh Three.js từ GLB, raycast chọn NPC
│   ├── motion.mjs              # Hàm nội suy mượt (ease)
│   ├── model/bo-ho-trang-suong.glb
│   └── vendor/three/           # Three.js
├── server/                     # BACK-END (Node.js)
│   ├── index.mjs               # HTTP tĩnh + API đăng nhập + WebSocket, chặn origin lạ
│   ├── accounts.mjs            # Tài khoản, băm mật khẩu, phiên đăng nhập, chống dò mật khẩu
│   ├── room.mjs                # Thế giới chung: tick mô phỏng, phân quyền, cooldown, broadcast
│   └── storage.mjs             # Lưu / nạp data/world.json
├── shared/                     # Dùng chung cho server và client
│   ├── sim.mjs                 # Luật sinh tồn 5 vùng, tìm đường, biến cố & Q-Learning
│   └── commands.mjs            # Kiểm tra & áp dụng lệnh người chơi
├── tools/                      # Script build (không chạy lúc chơi)
│   ├── lake-model/             # Dựng scene 3D → GLB, trình xem mô hình
│   ├── build-play.mjs          # → dist/play.html
│   ├── build-exe.mjs           # → dist/Mindstead.exe
│   └── launcher.cs             # Launcher C# cho .exe
├── assets/                     # Texture & ảnh tham chiếu gốc
├── data/                       # (tự tạo, không commit) thế giới đã lưu
└── dist/                       # (tự tạo, không commit) bản build offline
```
