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

## Cách chạy trò chơi

### Cách 1: Chạy trực tiếp trên Windows (`.exe`)
Mở trực tiếp file [`Mindstead.exe`](Mindstead.exe). Trình khởi chạy sẽ tự mở máy chủ cục bộ nội bộ và hiển thị trò chơi ở cửa sổ ứng dụng (dùng Microsoft Edge / Chrome hoặc trình duyệt mặc định), tự động tắt máy chủ khi bạn đóng cửa sổ.

### Cách 2: Chạy qua trình duyệt (Dev / Web)
Vì game sử dụng ES Modules và tải mô hình `.glb`, hãy chạy qua một máy chủ tĩnh cục bộ tại thư mục gốc dự án:

```bash
python -m http.server 8000
```

Sau đó mở trình duyệt vào:
- `http://localhost:8000/index.html` (bản phát triển tải trực tiếp các module `.mjs` và `.glb`), hoặc
- `http://localhost:8000/play.html` (bản HTML đơn file đã đóng gói sẵn).

---

## Chơi cùng bạn (Co-op Server + Cloud PostgreSQL)

Dự án đã tích hợp sẵn máy chủ WebSocket đồng bộ trạng thái (`server/index.mjs`) và lưu trữ lâu dài trên **PostgreSQL** (`server/db.mjs`, bảng `rooms` lưu toàn bộ trạng thái trại & Q-table RL của 4 NPC dưới dạng `JSONB`, cùng bảng `incident_events` ghi lịch sử biến cố/phản hồi).

### 1. Chạy Server trên máy để test với PostgreSQL
1. Tạo database PostgreSQL miễn phí trên **Neon** (`neon.tech`) hoặc **Supabase** (`supabase.com`) và lấy chuỗi kết nối `DATABASE_URL`.
2. Cài dependencies và cấu hình biến môi trường:
   ```bash
   npm install
   cp .env.example .env
   # Sửa DATABASE_URL trong .env bằng chuỗi PostgreSQL của bạn
   ```
3. Khởi động server:
   ```bash
   npm start
   ```
4. Mở `http://localhost:3000` trên nhiều tab/máy — trò chơi tự động kết nối vào phòng Co-op (có thể đổi **Phòng** và **Tên bạn** trong ngăn kéo **RL & Cài đặt**). Nếu chưa đặt `DATABASE_URL`, server vẫn chạy bình thường ở chế độ bộ nhớ tạm (RAM) để test nhanh.

### 2. Đưa lên Cloud (Render / Railway / Docker)
- **Render**: Đẩy repo lên GitHub → chọn **New Blueprint** hoặc **Web Service** (đã có sẵn `render.yaml` và `Dockerfile`), thêm biến môi trường `DATABASE_URL`, sau đó deploy.
- **Railway / Fly.io**: Deploy trực tiếp từ repo (tự nhận `Dockerfile` hoặc `package.json`), gắn biến môi trường `DATABASE_URL` và mở cổng `3000` (hoặc biến `PORT`).
- **Kết nối từ `Mindstead.exe` / `play.html`**: Mở ngăn kéo **RL & Cài đặt** → nhập địa chỉ server Cloud (ví dụ `wss://mindstead-coop.onrender.com`) vào ô Server → bấm **Kết nối**.

---

## Đóng gói lại từ mã nguồn

Yêu cầu **Node.js** (để build mô hình `.glb` và `play.html`), và **.NET Framework 4.x `csc.exe`** (có sẵn trên Windows) nếu đóng gói lại file `.exe`:

```powershell
# 1. Build mô hình 3D GLB và trình xem trong lake-model/
node lake-model/build.mjs

# 2. Đóng gói bản HTML đơn file play.html
node build.mjs

# 3. Đóng gói Mindstead.exe từ play.html và scripts/launcher.cs
node build-exe.mjs
```

---

## Cấu trúc thư mục chính

```text
mindstead/
├── index.html                  # Giao diện chính toàn màn hình (WebGL2 + HUD + Drawer RL)
├── game.mjs                    # Vòng lặp game, điều khiển camera WASD, sự kiện UI & lưu localStorage
├── world.mjs                   # Dựng cảnh Three.js từ GLB, batch InstancedMesh, raycast chọn NPC
├── motion.mjs                  # Hàm nội suy mượt (ease)
├── play.html                   # Bản HTML tự chứa (inline toàn bộ JS + GLB nén gzip)
├── Mindstead.exe               # File chạy Windows đóng gói từ play.html
├── build.mjs                   # Script đóng gói index.html + modules + GLB -> play.html
├── build-exe.mjs               # Script biên dịch BenSuongSurvival.exe bằng csc.exe
├── scripts/
│   └── launcher.cs             # Launcher C# (.NET WinExe) mở HttpListener + cửa sổ ứng dụng
├── lake-model/
│   ├── sim.mjs                 # Luật sinh tồn 5 vùng, tìm đường, biến cố & Q-Learning cho 4 NPC
│   ├── scene.mjs               # Dựng scene 3D 5 vùng địa hình & 4 nhân vật
│   ├── build.mjs               # Xuất bo-ho-trang-suong.glb & xem-mo-hinh.html
│   ├── viewer-template.html    # Giao diện trình xem mô hình lake-model
│   └── bo-ho-trang-suong.glb   # Tài nguyên cảnh 3D đã đóng gói
├── assets/                     # Texture địa hình, mặt nước, phông nền & ảnh tham chiếu
└── vendor/                     # Three.js và bộ khung hình học nhân vật
```
