# Mindstead · Sinh Tồn Đa Địa Hình & Reinforcement Learning

Trò chơi mô phỏng sinh tồn 3D trên nền WebGL2 (Three.js), nơi 4 nhân vật (**An Kha**, **Phúc**, **Lành**, **Mộc**) tự sinh tồn, khai thác tài nguyên, xây dựng trại và **tự học thích nghi qua biến cố bằng một mạng Deep Q-Network (DQN) riêng cho từng NPC**.

---

## Tính năng chính

- **Bản đồ mở 5 vùng địa hình** (bán kính 80, không còn đường mòn nối vùng): đi đâu cũng được, chỉ phải vòng qua hồ, vách đá và **16 lùm cây** rải giữa các vùng. Mỗi nhân vật tự tìm đường (A* trên lưới 2 m, có chút ngẫu nhiên riêng theo người và theo ngày) nên không còn đi theo khuôn mẫu.
  - **Bờ Hồ Trăng Sương** (Trung tâm): trại chính, bếp lửa với **chỉ 3 chỗ ngồi**, lều vải, luống rau, hồ nước.
  - **Rừng Sâu Phía Bắc**: gỗ thông cổ thụ, nấm & thảo dược, vùng bụi gai độc.
  - **Bãi Đá & Khe Gió (Tây)**: đá & vỉa than, vùng nguy hiểm đá lở.
  - **Đầm Lầy Lau Sậy (Nam)**: đó cá & lau sậy, hồ nước thứ hai, bãi bùn lầy làm chậm tốc độ.
  - **Bãi Bồi Tàn Tích Cổ (Đông)**: hạt giống & cổ vật tăng năng suất, hành lang sương lạnh.
  - Giữa các vùng: **24 ô đất vuông** để xây nhà, thêm 4 bụi quả và 4 bãi gỗ.
- **Tài nguyên có hạn và hồi chậm**: mỗi vườn quả, bãi gỗ, mỏ than, thảo dược, lau sậy, cổ vật có số lượng tối đa và mọc lại từ từ suốt ngày (vd. bụi quả tối đa 8, hồi 2,5/ngày; bãi gỗ tối đa 10, hồi 3,5/ngày). Hái hết thì tới đó không lấy được gì (−6 điểm) cho tới khi mọc lại; bụi quả và đống gỗ trên bản đồ vơi dần theo lượng còn lại.
- **Hai hồ nước có thể bị ô nhiễm**: mỗi sáng mỗi hồ sạch có 22% bị ô nhiễm trong **1–2 ngày** (không bao giờ cả hai hồ cùng lúc). Hồ bẩn hiện lớp nước đục + nhãn ☣, HUD báo tên hồ; nhân vật chọn hồ còn sạch, ai lỡ tới hồ bẩn thì không lấy được nước (−8).
- **Mua đất trước, rồi mới xây nhà**: mỗi ô đất có **giá 6–20 xu** tùy lộ trình. Giá tính theo tổng quãng đường từ ô đất tới nguồn gần nhất của từng loại tài nguyên cộng quãng đường ra chợ trung tâm: ô có lộ trình tốt nhất đắt nhất (không chỉ dựa vào xa hay gần trung tâm). Ô trống hiện nhãn "Ô N · 🪙 giá". Khi đủ xu, nhân vật chọn ô **đáng tiền nhất với chính mình**: lộ trình được tính theo những loại đồ nó hay đi lấy (`gatherCounts`), cộng quãng đường ra chợ, rồi trừ đi giá đất. Chết thì đất được bỏ trống.
- **Nhà 4 cấp**, mỗi cấp tốn vật liệu **và xu**:

  | Cấp | Tên | Vật liệu | Xu | Tác dụng thêm |
  | --- | --- | --- | --- | --- |
  | 1 | Mái che | 6 gỗ, 4 lau | 10 | Có lửa nhà để sưởi; trong nhà không bị lạnh thêm khi bão; được làm vườn, bếp đá |
  | 2 | Giường & bếp phụ | 8 gỗ, 4 lau, 3 than | 25 | Nghỉ hồi sức nhanh hơn; lửa nhà tốn ít củi hơn 20%; đêm bão chỉ đốt 1 gỗ |
  | 3 | Bàn chế tạo & kho | 10 gỗ, 4 than, 3 thảo dược, 1 cổ vật | 50 | Làm việc nhanh hơn (+0,25); mỗi chuyến mang thêm 1; **được mua thêm 1 nhà** |
  | 4 | Nhà hoàn chỉnh | 14 gỗ, 6 lau, 6 than, 2 cổ vật | 90 | Lửa nhà ấm gấp rưỡi |

  - **Nhà phụ**: có nhà cấp 3 trở lên thì được mua thêm một ô đất (cũng chọn theo lộ trình) và dựng nhà phụ (6 gỗ, 4 lau, 40 xu). Nhà phụ cho thêm 12 sức chứa, là chỗ cất đồ và nghỉ gần nơi làm việc (lửa nhà chỉ có ở nhà chính).
  - **Thuế nhà**: mỗi sáng nộp 1 xu cho mỗi cấp nhà, nhà phụ tính thêm 1. Tiền thuế vào kho chung; không đủ xu thì bị trừ điểm.

  - **Sức chứa kho** = 12 + 8 × cấp nhà (không nhà: 12, nhà cấp 4: 44). Đồ vượt sức chứa bị bỏ.
  - **Lửa nhà giữ ấm như lửa trung tâm**: ngồi nghỉ trong nhà đốt gỗ/than của chính mình; bếp đá làm lửa nhà ấm hơn 40% và đốt ít hơn 25%. Tường nhà chắn lạnh (mỗi cấp bớt 20% độ lạnh).
  - **Trung tâm chỉ 3 ghế và phải thuê**: 1 xu ban ngày, 2 xu ban đêm, trả khi ngồi xuống. Đi nghỉ thì về nhà gần nhất nếu có; chưa có nhà thì chỉ thuê ghế bằng phần xu dư ngoài số đang để dành mua đất / nâng nhà (trừ khi đang rất lạnh hoặc có bão); không thuê được thì sang lửa trạm gần đó, xa quá thì nhóm lửa nhỏ ở rìa trại. Nhãn "🔥 Trung tâm · n/3 chỗ" cho biết còn bao nhiêu ghế.
  - **Trung tâm mở 2 ngày, nghỉ 1 ngày** (đóng vào ngày 3, 6, 9…): ngày nghỉ không thuê được ghế, không mua bán được ở chợ, nhãn trung tâm hiện "🔒 đóng cửa · mở lại ngày X". Nhân vật phải tích đồ và củi trước ngày nghỉ.
- **Deep Q-Network (DQN) cho từng NPC** (`shared/dqn.mjs`, JavaScript thuần, chạy cả trên server lẫn bản offline):
  - Mỗi nhân vật có một mạng nơ-ron riêng **56 → 64 → 64 → 11**: đầu vào là 56 con số về tình huống (sức, đói, khát, ấm, số mạng, giờ trong ngày, nhiệt độ, biến cố, từng loại đồ trong kho so với sức chứa, nhiên liệu, cấp nhà, vị trí, vùng địa hình, vùng nguy hiểm, lượng còn lại của từng loại tài nguyên, hồ nào đang ô nhiễm, số ghế trống ở trung tâm, số xu và thứ hạng trên bảng xu, quãng đường đã đi trong chuyến, ưu tiên của admin); đầu ra là giá trị Q của 11 việc (thêm việc **Đổi đồ lấy xu / mua ở chợ**). Đổi số đầu vào nên mạng đã lưu từ bản trước được làm mới.
  - Học bằng experience replay (3000 trải nghiệm gần nhất), Double DQN với mạng mục tiêu (đồng bộ mỗi 150 bước), Huber loss, Adam (lr 0,001), γ = 0,9, 2 minibatch × 32 cho mỗi quyết định. `ε` giảm từ 0,38 xuống 0,05; khi mạng chưa học gì thì chọn ngẫu nhiên.
  - Khen/nhắc của người chơi đẩy Q của việc đã chọn ±5,3 trong đúng tình huống hiện tại (vài bước gradient tập trung); mạng có thể dần "quên" nếu trải nghiệm thực tế nói ngược lại.
  - Chỉ trọng số mạng được lưu (base64, ~43 KB mỗi nhân vật); bản lưu cũ dùng Q-table sẽ được nạp với mạng mới tinh.
  - So sánh trên cùng luật (24 ngày mô phỏng): DQN đạt điểm trung bình mỗi quyết định cao hơn bảng Q khoảng 25% về lâu dài, nhưng 2–3 ngày đầu vụng hơn vì phải học từ đầu.
  - Mỗi nhân vật vẫn có lịch sử điểm thưởng và danh sách **bài học rút ra từ biến cố** riêng.
  - Tự thích nghi trước 4 loại biến cố **xảy ra ngẫu nhiên** (không lặp lại liên tiếp, ~mỗi 0,35 ngày): **Đêm Bão Lớn**, **Sương Mù Dày**, **Hạn Hán**, **Đá Lở** (chặn lối giữa Rừng Sâu và Bãi Đá).
  - Người chơi huấn luyện qua bảng **RL & Cài đặt**: **chọn một việc bất kỳ** trong 10 việc rồi khen 👍 hoặc nhắc ⚠️ việc đó trong tình huống hiện tại của nhân vật (±15 × trọng số 0,35 = ±5,3 vào Q, chờ 15 giây giữa hai lần). Quản trị viên còn chỉnh ưu tiên tài nguyên, kích hoạt biến cố, cắm biển cảnh báo, tua tốc độ `1× / 4× / 10× / 20×`.
- **Mỗi nhân vật có kho riêng**: nước, thức ăn, gỗ, than, lau sậy, thảo dược, cổ vật, nhà, vườn và bếp đá đều của riêng từng nhân vật. Nhân vật chỉ ăn uống, sưởi lửa (cần củi/than của mình) và xây bằng đồ trong kho của mình. HUD hiện kho, cấp nhà và sức chứa của nhân vật đang xem. Một loại đồ đầy sức chứa thì nhân vật thôi đi lấy loại đó.
- **Tiêu hao & nhiệt độ** (chỉnh trong `ECONOMY` ở `shared/sim.mjs`):
  - Mỗi ngày một nhân vật đói ~130 và khát ~170; mỗi bữa ăn +32, mỗi lần uống +36, nên một ngày cần khoảng 4 phần thức ăn và 5 phần nước.
  - **Nhiệt độ theo giờ**: ấm nhất khoảng 13–14 giờ (~24°C), lạnh nhất sau nửa đêm (~0°C); vùng xa lạnh hơn (Rừng −2, Đầm −1, Tàn tích −3, Bãi đá −4°C), bão −6, sương −3, hạn +3. HUD hiện nhiệt độ cạnh đồng hồ.
  - Trên 18°C nắng làm ấm dần (tối đa 85); dưới 18°C độ ấm tụt theo mức lạnh (ở trung tâm tụt 60%, trong nhà bớt theo cấp nhà, bão ngoài trời lạnh thêm). Muốn ấm hơn thì phải **ngồi bên lửa**: ghế trung tâm hoặc lửa nhà đốt **gỗ/than của chính nhân vật** (50 độ ấm mỗi gỗ, 1 than = 3 gỗ), lửa trạm ở các vùng xa miễn phí nhưng yếu. Lạnh dưới 22 thì mất sức và bị trừ điểm.
  - **Đi càng xa càng mệt**: mỗi bước tốn thêm sức theo quãng đường đã đi từ lúc rời nhà/chỗ nghỉ (đi gần gần như không tốn thêm; sau 60 bước tốn gấp đôi, tối đa gấp 3). Về nhà cất đồ hoặc ngồi nghỉ thì tính lại từ đầu.
  - Chưa có nhà và trung tâm hết ghế: nhóm **lửa nhỏ ở rìa trại** (ấm 60% so với lửa trung tâm, tốn củi hơn 30%).
  - Mỗi sáng: thức ăn vượt 75% sức chứa bị hỏng 25% phần dư; vườn cần 1 nước mới cho thu hoạch; cứ 2 ngày một cổ vật (dụng cụ) bị mòn; lửa đêm đốt 1 gỗ (bão 2, trừ khi có bếp đá hoặc nhà cấp 2) hoặc 1 than nếu có bếp đá. Nhà không còn bị xuống cấp.
  - Thảo dược: hồi sức khi mệt, pha trà +25 độ ấm khi bị lạnh.
- **Xu & chợ trung tâm** (`MARKET` ở `shared/sim.mjs`): nhân vật mang đồ thừa ra **Chợ trung tâm** đổi lấy xu (nước, thức ăn, gỗ: phần quá nửa sức chứa; than, lau, thảo dược, cổ vật: phần ngoài số cần cho cấp nhà kế tiếp và vài món dự phòng, dư 1 món là đem bán); đồ bán vào thành **kho chung**. Có xu thì mua lại đồ trong kho chung khi thiếu nước / thức ăn / củi, hoặc khi chỉ còn thiếu vài món để nâng nhà, nhưng **giá mua luôn đắt hơn giá bán**.
  - Giá trị gốc (xu/món) theo độ khó kiếm: nước 2, thức ăn 4, gỗ 4, lau 6, than 8, thảo dược 8, cổ vật 20.
  - Chống lạm phát: chợ trả 1,5 × giá gốc khi kho chung trống, giảm dần còn 0,25 × khi kho chung có từ 38 món trở lên (tối đa nhận 90 món mỗi loại); giá mua = 2 × giá gốc × (0,8–1,6 tùy kho nhiều hay ít), làm tròn lên. Xu bị rút khỏi thế giới qua chênh lệch mua/bán, thuế nửa dưới và phần lẻ khi làm tròn; thức ăn trong kho chung cũng hỏng dần. Mô phỏng 10 ngày với 8 nhân vật: tổng xu chỉ khoảng 50, giá giữ ổn định.
  - Mỗi nhân vật bắt đầu với 10 xu. Cứu người cũng được 20% số xu của người được cứu.
  - **Đồ hiếm được dùng tới**: nếu nguồn than / lau / thảo dược / cổ vật / gỗ / thức ăn còn hàng gần nhất cách nhà hơn 35 bước mà nhân vật đang thiếu, nó mua tối đa 3 món ở chợ bằng xu dư (không đụng tới tiền để dành mua đất / nâng nhà).
  - Kho chung tự hao mỗi sáng: nước 10%, thức ăn 8%, gỗ 5%.
  - **Thần dược** (bán ở chợ, 80 xu): hồi 1 mạng. Nhân vật đã mất mạng và có đủ xu sẽ mua thần dược trước mọi thứ khác.
- **Bảng xếp hạng tài sản** (nút 🏆 ở góc trên): xếp nhân vật còn sống theo **tài sản = xu + giá trị nhà**. Giá trị nhà gồm tiền đất, xu và vật liệu (theo giá gốc) đã bỏ vào từng cấp nhà, kể cả nhà phụ. Bảng chia đôi; mỗi sáng:
  - **Nửa trên** (làm tròn lên): nhận 1 thức ăn + 1 nước từ kho chung, mua ở chợ rẻ hơn 20%, +6 điểm thưởng.
  - **Nửa dưới**: nộp **10% số xu** làm thuế (xu bị hủy), mua ở chợ đắt hơn 20%, −6 điểm.
  - Bảng cũng hiện kho chung và giá bán/mua hiện tại của từng loại đồ.
- **Mạng sống**: mỗi nhân vật có **3 mạng** (❤). Mỗi lần kiệt sức mất 1 mạng (−45 điểm; còn 1 mạng thì −75). Hết mạng là **chết hẳn** (−120), để lại bia mộ:
  - Dân làng chết sẽ nằm đó tới ván sau, rồi sống lại với trí nhớ RL trắng.
  - Nhân vật của người chơi chết thì sau 60 giây người chơi được cấp **nhân vật mới bắt đầu lại từ đầu** (kho, công trình, trí nhớ đều mất).
  - Sống 3 ngày liền không kiệt sức thì hồi lại 1 mạng (tối đa 3). Mọi người đều chết thì ván kết thúc.
- **Cứu người** (việc "Hỗ trợ đồng đội"): người cứu được **20% mỗi loại tài nguyên** trong kho của người được cứu (+30 sức, +22 ấm cho người được cứu). Một người đã được cứu thì phải 1/4 ngày sau mới được cứu tiếp.
- **Vùng nguy hiểm hiện trên bản đồ**: vòng màu + nhãn ⚠ tại bụi gai, vùng đá lở, bãi bùn, hành lang sương. Vùng **lan rộng** khi có biến cố phù hợp (tới ×2,4) và ban đêm (×1,3). Khi đá lở, vòng đỏ ⛔ đánh dấu chỗ chặn đường. Bấm vào nhãn biến cố ở góc trên để bay camera tới vùng đang nguy hiểm.

### Điểm thưởng / phạt

| Sự kiện | Điểm |
| --- | --- |
| Mất mạng (kiệt sức khi chỉ còn 1 mạng) | −120 |
| Kiệt sức, còn 1 mạng | −75 |
| Kiệt sức ngoài trời | −45 |
| Bị đá lở đè | −20 |
| Hết củi qua đêm | −14 |
| Hết giờ không xong việc | −10 |
| Kiệt quệ khi trời sáng | −10 |
| Lấy nước ở hồ đang ô nhiễm | −8 |
| Tới chỗ tài nguyên đã bị hái hết | −6 |
| Xây khi thiếu vật liệu hoặc xu | −5 |
| Nghỉ khi đang khỏe (ban ngày, kho còn thiếu) | −4 |
| Đi ăn uống / sưởi nhưng kho riêng không còn đồ ăn hoặc củi | −5 |
| Cất đồ khi kho đã đầy / đã trên 70% sức chứa | −6 / −2 |
| Mua ô đất / dựng nhà phụ | +6 / +14 |
| Nâng nhà lên cấp 1 / 2 / 3 / 4 | +16 / +18 / +20 / +26 |
| Mua thần dược (hồi 1 mạng) | +10 |
| Mua đồ hiếm khi nguồn ở quá xa | +3 mỗi món |
| Không đủ xu nộp thuế nhà | −4 |
| Bán đồ ở chợ | +2 + 0,3 × số xu nhận (tối đa +12) |
| Mua được thứ đang thiếu / mảnh cuối để nâng nhà | +8 mỗi nhu cầu (tối đa +12) / +4 |
| Ra chợ mà không có gì để đổi | −5 |
| Mỗi sáng ở nửa trên / nửa dưới bảng tài sản | +6 / −6 |
| Cất đúng thứ đang thiếu nhất | +4 |
| Trú đêm, tránh sương, nghỉ khi kho đã đủ | 0 |
| Đứng trong vùng nguy hiểm | −2/giây (×1,6 ban đêm/bão/sương) |
| Đi vào vùng biển cảnh báo | −3/giây |
| Đói lả / khát khô | −1,5/giây |
| Bị lạnh (độ ấm < 22): bão / đêm / ngày | −1,2 / −0,7 / −0,4 mỗi giây |
| Cứu đồng đội | +18 (+2 mỗi loại đồ nhận được, tối đa +12) |
| Khỏe mạnh khi trời sáng | +8 |
| Vượt qua biến cố (còn sức / yếu) | +12 / +2 |
- **Chuyển động & Điều hướng tự nhiên**:
  - Tìm đường A* trên lưới 2 m có tính chi phí vùng nguy hiểm/biển cảnh báo, chặn lối khi đá lở, rồi kéo thẳng các đoạn đi được (không đi răng cưa).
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
| Nút **RL & Cài đặt** | Mở bảng điều phối, xem giá trị Q, bài học RL và nhật ký trại |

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
│   ├── homesteads.mjs          # Ô đất, nhà theo cấp, 3 ghế trung tâm, chợ trung tâm, bụi quả/đống gỗ vơi dần, hồ ô nhiễm
│   ├── motion.mjs              # Hàm nội suy mượt (ease)
│   ├── model/bo-ho-trang-suong.glb
│   └── vendor/three/           # Three.js
├── server/                     # BACK-END (Node.js)
│   ├── index.mjs               # HTTP tĩnh + API đăng nhập + WebSocket, chặn origin lạ
│   ├── accounts.mjs            # Tài khoản, băm mật khẩu, phiên đăng nhập, chống dò mật khẩu
│   ├── room.mjs                # Thế giới chung: tick mô phỏng, phân quyền, cooldown, broadcast
│   └── storage.mjs             # Lưu / nạp data/world.json
├── shared/                     # Dùng chung cho server và client
│   ├── sim.mjs                 # Luật sinh tồn 5 vùng, tìm đường, biến cố, đặc trưng đầu vào DQN
│   ├── dqn.mjs                 # Deep Q-Network: mạng nơ-ron, replay, Double DQN, Adam, lưu/nạp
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
