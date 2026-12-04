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
  - Tự thích nghi trước 4 loại biến cố **xảy ra ngẫu nhiên** (không lặp lại liên tiếp, ~mỗi 0,35 ngày): **Đêm Bão Lớn**, **Sương Mù Dày**, **Hạn Hán**, **Đá Lở** (chặn đường nối Bắc–Tây).
  - Người chơi huấn luyện qua bảng **RL & Cài đặt**: **chọn một việc bất kỳ** trong 10 việc rồi khen 👍 hoặc nhắc ⚠️ việc đó trong tình huống hiện tại của nhân vật (±15 × trọng số 0,35 = ±5,3 vào Q, chờ 15 giây giữa hai lần). Quản trị viên còn chỉnh ưu tiên tài nguyên, kích hoạt biến cố, cắm biển cảnh báo, tua tốc độ `1× / 4× / 10× / 20×`.
- **Mỗi nhân vật có kho riêng**: nước, thức ăn, gỗ, than, lau sậy, thảo dược, cổ vật, nơi trú, vườn và bếp đá đều của riêng từng nhân vật. Nhân vật chỉ ăn uống, sưởi lửa trại (cần củi/than của mình) và xây bằng đồ trong kho của mình. HUD hiện kho của nhân vật đang xem. Một loại tài nguyên đạt **20** thì nhân vật thôi đi lấy loại đó cho tới khi dùng bớt.
- **Tiêu hao & độ ấm** (chỉnh trong `ECONOMY` ở `shared/sim.mjs`):
  - Mỗi ngày một nhân vật đói ~80 và khát ~105; mỗi bữa ăn +40, mỗi lần uống +45, nên một ngày cần khoảng 3 phần thức ăn và 3 phần nước.
  - **Độ ấm chỉ có được khi ngồi bên lửa** (việc "Ăn uống & sưởi ấm"); đi ngang qua lửa không được sưởi. Lửa trại đốt **gỗ/than của chính nhân vật** (50 độ ấm mỗi gỗ, 1 than = 3 gỗ, bếp đá đốt ít hơn 25% và sưởi nhanh hơn). Ngoài trời độ ấm giảm dần (ở trại giảm ít hơn, nơi trú chắn bớt gió; ban đêm, sương mù và bão lạnh hơn). Lạnh dưới 22 thì mất sức và bị trừ điểm.
  - Mỗi sáng: thức ăn vượt 12 phần bị hỏng 25% phần dư; nơi trú xuống cấp 8% (bão 16%) và cần gỗ/lau sửa lại; vườn cần 1 nước mới cho thu hoạch; cứ 2 ngày một cổ vật (dụng cụ) bị mòn; lửa đêm đốt 1 gỗ (bão 2) hoặc 1 than nếu có bếp đá.
  - Thảo dược: hồi sức khi mệt, pha trà +25 độ ấm khi bị lạnh.
- **Vùng nguy hiểm hiện trên bản đồ**: vòng màu + nhãn ⚠ tại bụi gai, vùng đá lở, bãi bùn, hành lang sương. Vùng **lan rộng** khi có biến cố phù hợp (tới ×2,4) và ban đêm (×1,3). Khi đá lở, vòng đỏ ⛔ đánh dấu chỗ chặn đường. Bấm vào nhãn biến cố ở góc trên để bay camera tới vùng đang nguy hiểm.

### Điểm thưởng / phạt (Q-Learning)

| Sự kiện | Điểm |
| --- | --- |
| Kiệt sức ngoài trời | −45 |
| Bị đá lở đè | −20 |
| Hết củi qua đêm | −14 |
| Hết giờ không xong việc | −10 |
| Kiệt quệ khi trời sáng | −10 |
| Mỏ tài nguyên đã cạn | −6 |
| Xây khi thiếu vật liệu | −5 |
| Nghỉ khi đang khỏe (ban ngày, kho còn thiếu) | −4 |
| Đi ăn uống / sưởi nhưng kho riêng không còn đồ ăn hoặc củi | −5 |
| Cất đồ khi kho đã đầy (≥ 20) / đã nhiều (≥ 14) | −6 / −2 |
| Cất đúng thứ đang thiếu nhất | +4 |
| Trú đêm, tránh sương, nghỉ khi kho đã đủ | 0 |
| Đứng trong vùng nguy hiểm | −2/giây (×1,6 ban đêm/bão/sương) |
| Đi vào vùng biển cảnh báo | −3/giây |
| Đói lả / khát khô | −1,5/giây |
| Bị lạnh (độ ấm < 22): bão / đêm / ngày | −1,2 / −0,7 / −0,4 mỗi giây |
| Khỏe mạnh khi trời sáng | +8 |
| Vượt qua biến cố (còn sức / yếu) | +12 / +2 |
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
| Khen / Nhắc **nhân vật của mình** (chọn việc) | ✅ (15 giây/lần) | ✅ (mọi nhân vật, không chờ) |
| Khen / Nhắc nhân vật khác, dân làng | ❌ | ✅ |
| Kích hoạt biến cố, cắm biển cảnh báo, đổi ưu tiên tài nguyên | ❌ | ✅ |
| Tua tốc độ, Ván mới, Reset RL | ❌ | ✅ |

Biến cố vẫn **tự xảy ra ngẫu nhiên**. Quản trị viên đăng nhập như người chơi rồi mở `http://<địa-chỉ>/?admin=<ADMIN_KEY>`; khóa được xoá khỏi thanh địa chỉ ngay sau khi tải (`?logout` để bỏ quyền admin ở tab đó). Ván mới giữ nguyên nhân vật của người chơi cùng trí nhớ RL; khi mọi nhân vật kiệt sức, sau 60 giây thế giới tự sang ván mới và mọi nhân vật giữ trí nhớ.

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
