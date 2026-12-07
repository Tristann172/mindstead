# Mindstead · Sinh Tồn Đa Địa Hình & Reinforcement Learning

Trò chơi mô phỏng sinh tồn 3D trên nền WebGL2 (Three.js), nơi 9 dân làng (**An Kha**, **Phúc**, **Lành**, **Mộc**, **Hòa**, **Sen**, **Thảo**, **Khang**, **Bình**) cùng nhân vật của người chơi tự sinh tồn, khai thác tài nguyên, xây dựng trại và **tự học thích nghi qua biến cố bằng một mạng Deep Q-Network (DQN) riêng cho từng NPC**.

---

## Tính năng chính

- **Bản đồ mở 5 vùng địa hình** (bán kính 80, không còn đường mòn nối vùng): đi đâu cũng được, chỉ phải vòng qua hồ, vách đá và **16 lùm cây** rải giữa các vùng. Mỗi nhân vật tự tìm đường (A* trên lưới 2 m, có chút ngẫu nhiên riêng theo người và theo ngày) nên không còn đi theo khuôn mẫu.
  - **Bờ Hồ Trăng Sương** (Trung tâm): trại chính, bếp lửa với **7 chỗ ngồi**, lều vải, luống rau, hồ nước và **Bến câu Bờ Hồ** (nhỏ hơn đầm lầy: tối đa 5, hồi 1,5/ngày).
  - **Rừng Sâu Phía Bắc**: gỗ thông cổ thụ, nấm & thảo dược, vùng bụi gai độc.
  - **Bãi Đá & Khe Gió (Tây)**: đá & vỉa than, vùng nguy hiểm đá lở.
  - **Đầm Lầy Lau Sậy (Nam)**: đó cá & lau sậy, hồ nước thứ hai, bãi bùn lầy làm chậm tốc độ.
  - **Bãi Bồi Tàn Tích Cổ (Đông)**: hạt giống & cổ vật tăng năng suất, hành lang sương lạnh.
  - Giữa các vùng: **24 ô đất vuông** để xây nhà, thêm 6 bụi quả và 6 bãi gỗ (2 bụi quả ở Rừng Bắc và Đầm Lầy, 2 bãi gỗ ở Đầm Lầy và Bãi Đá mới thêm).
- **Tài nguyên có hạn và hồi chậm**: mỗi vườn quả, bãi gỗ, mỏ than, thảo dược, lau sậy, cổ vật có số lượng tối đa và mọc lại từ từ suốt ngày (bụi quả tối đa 12, hồi 3,75/ngày; vườn quả trại 15, hồi 4,5; bãi gỗ tối đa 15, hồi 5,25/ngày; rừng gỗ trại 15, hồi 4,5; gỗ thông cổ thụ 24, hồi 6; mỏ than 16, hồi 4; thảo dược 16, hồi 4 (giống mỏ than), trước khi nhân theo dân số). Hái hết thì tới đó không lấy được gì (−6 điểm) cho tới khi mọc lại; bụi quả và đống gỗ trên bản đồ vơi dần theo lượng còn lại.
- **Hai hồ nước có thể bị ô nhiễm**: mỗi sáng mỗi hồ sạch có **35%** bị ô nhiễm trong **1–2 ngày**, và **cả hai hồ có thể cùng bẩn** (khoảng 12% mỗi sáng khi cả hai đang sạch). Khi đó chỉ còn nước trong kho và ở chợ. Cả mặt hồ bẩn phủ một lớp rêu đục, có nhãn ☣ lớn trên hồ và biển "Nước bẩn" ở chỗ lấy nước; HUD báo tên hồ, hiện thông báo và bản đồ nhỏ tô hồ màu đục. Nhân vật chọn hồ còn sạch, ai lỡ tới hồ bẩn thì không lấy được nước (−8). (Ở tốc độ 1×, một ngày trong game là 24 phút thật.)
- **Sói hoang**: 4 con sói, mỗi con một hang ở Rừng Sâu, Bãi Đá, Tàn Tích và Đầm Lầy. Ban ngày sói ngủ trong hang; **ban đêm và khi có sương mù** sói đi lang thang quanh hang (tới 28 m) và đuổi theo nhân vật **đi một mình** trong tầm nhìn 12 m. Bị cắn mất 18 sức, 6 độ ấm và **rơi đồ đang mang** (−18 điểm); sói quay về hang, 70 giây sau mới săn tiếp. Sói bỏ cuộc sau 14 giây đuổi, và không bao giờ lại gần: trung tâm trại (26 m), lửa trạm, nhà đã xây, nhân vật **cầm đuốc**, hay nhân vật **đi cùng người khác** (trong 5 m).
  - **Đuốc**: khi sói đang đi săn mà nhân vật ra khỏi trại (xa trung tâm 24 m) và còn ≥ 3 gỗ, nó tự đốt đuốc (tốn 1 gỗ, cháy khoảng 3 giờ trong game). Đuốc hiện thành ngọn lửa trên tay nhân vật.
- **Biến cố có báo trước**: khoảng 3,6 giờ trong game trước mỗi biến cố có **dấu hiệu**: mây đen và gió lạnh (bão), hơi nước dâng (sương mù), gió khô, nắng ngả vàng (hạn hán), đá lăn lách cách ở một con đường (đá lở, có vòng cam ⚠ và đá rơi tại chỗ). Trời tối dần / sương dày dần / nắng vàng dần khi biến cố tới gần; HUD có dòng ⚠ đếm ngược. Lúc biến cố tới, nhân vật đã chuẩn bị được +5, chưa chuẩn bị −5: bão cần ≥ 4 củi và đang ở nhà hoặc gần trung tâm; hạn hán cần ≥ 4 nước; sương mù cần đang ở vùng trại.
- **Đá lở ở nhiều chỗ**: mỗi lần đá lở chọn ngẫu nhiên một trong 8 con đường (Tây Bắc, lối vào Bãi Đá, đường lên Rừng Sâu, Đông Bắc, lối vào Tàn Tích, đường xuống Đầm Lầy, Tây Nam, Đông Nam), to nhỏ khác nhau (bán kính 4,5–6,5 m). Nhân vật đứng đó bị hất ra phía an toàn (−20).
- **Mua đất trước, rồi mới xây nhà**: mỗi ô đất có **giá 6–20 xu** tùy lộ trình. Giá tính theo tổng quãng đường từ ô đất tới nguồn gần nhất của từng loại tài nguyên cộng quãng đường ra chợ trung tâm: ô có lộ trình tốt nhất đắt nhất (không chỉ dựa vào xa hay gần trung tâm). Ô trống hiện nhãn "Ô N · 🪙 giá". Khi đủ xu, nhân vật chọn ô **đáng tiền nhất với chính mình**: lộ trình được tính theo những loại đồ nó hay đi lấy (`gatherCounts`), cộng quãng đường ra chợ, rồi trừ đi giá đất. Chết thì đất được bỏ trống.
- **Nhà 4 cấp**, mỗi cấp tốn vật liệu **và xu**:

  | Cấp | Tên | Vật liệu | Xu | Tác dụng thêm |
  | --- | --- | --- | --- | --- |
  | 1 | Mái che | 6 gỗ, 4 lau | 10 | Có lửa nhà để sưởi; trong nhà không bị lạnh thêm khi bão; được làm vườn, bếp đá |
  | 2 | Giường & bếp phụ | 8 gỗ, 4 lau, 3 than | 25 | Nghỉ hồi sức nhanh hơn; lửa nhà tốn ít củi hơn 20%; đêm bão chỉ đốt 1 gỗ |
  | 3 | Bàn chế tạo & kho | 10 gỗ, 4 than, 3 thảo dược, 1 cổ vật | 50 | Làm việc nhanh hơn (+0,25); mỗi chuyến mang thêm 1; **được mua thêm 1 nhà** |
  | 4 | Nhà hoàn chỉnh | 14 gỗ, 6 lau, 6 than, 2 cổ vật | 90 | Lửa nhà ấm gấp rưỡi |

  - **Nhà phụ**: có nhà cấp 3 trở lên thì được mua thêm một ô đất (cũng chọn theo lộ trình) và dựng nhà phụ (6 gỗ, 4 lau, 40 xu). Nhà phụ cho thêm 12 sức chứa, là chỗ cất đồ và nghỉ gần nơi làm việc (bếp đá và vườn chỉ có ở nhà chính). **Khi nhà chính đã cấp 4, nhà phụ nâng được lên cấp 2** (8 gỗ, 4 lau, 3 than, 30 xu, +8 sức chứa) **và cấp 3** (10 gỗ, 4 than, 3 thảo dược, 1 cổ vật, 50 xu, +8 sức chứa).
  - **Chuyển sinh**: xây xong tất cả (nhà chính cấp 4, nhà phụ cấp 3, bếp đá, vườn) thì việc *Xây* thành *Chuyển sinh*: nhân vật bỏ lại nhà, đất, đồ và xu, bắt đầu lại với **bộ đồ khởi đầu 6 nước, 6 thức ăn, 8 gỗ** (đủ dựng mái che mà vẫn còn củi đốt) và **được hỗ trợ như người vào sau** (1 ngày: xu đủ mua ô đất rẻ nhất, chợ mua ít nhất bằng giá gốc, không bị xếp hạng), **vẫn giữ trí nhớ RL và nghề**, được +40 điểm. Mỗi lần chuyển sinh tăng **chuỗi chuyển sinh** (🔁, hiện khi trỏ chuột, ở HUD và tab Chế tạo); chết thì chuỗi chạy lại từ 0, ván mới do admin bấm cũng về 0 (tự sang ván thì ai còn sống giữ chuỗi). **Kỷ lục chuỗi dài nhất 🏅 luôn được giữ** (qua chết, sống lại, ván mới). Bảng 🏆 Xếp hạng có thêm mục **🔁 Chuỗi chuyển sinh**: hiện ai từng chuyển sinh, **xếp theo số lần cao nhất từng đạt 🏅**; chuỗi đang chạy 🔁 chỉ hiện khi lớn hơn 0 (chết thì chuỗi về 0, kỷ lục vẫn giữ). Bảng tài sản cũng hiện 🔁 cạnh ai đang có chuỗi. Sau này chuỗi sẽ dùng cho phúc lợi hoặc mở khóa skin.
  - **Trả lại nhà / đất**: nếu chỗ ở không tốt, nhân vật được **trả lại ô đất trống, nhà chính (cùng đất) hoặc nhà phụ, lấy lại 80% giá trị** (tiền đất + xu và vật liệu theo giá gốc của từng cấp, cả bếp đá và vườn); trả cả hai thì trả nhà phụ trước. "Không tốt" do chính nhân vật đánh giá theo những gì nó hay đi lấy: có ô đất trống, mua được (tính cả tiền nhận lại), làm **quãng đường trung bình ngắn hơn ≥ 25% và ≥ 6 m**. Cần đã thu hoạch ≥ 20 lần, không phải người mới, mỗi 2 ngày trả tối đa 1 lần, và **không trả khi kho đang chứa nhiều hơn sức chứa còn lại sau khi trả** (phần dư sẽ mất). Việc này nằm trong hành động *Xây* (được +4); sau đó nhân vật mua ô đất tốt hơn như thường.
  - **Thuế nhà**: mỗi sáng nộp 1 xu cho mỗi cấp nhà, nhà phụ tính theo cấp của nó. Tiền thuế vào kho chung; không đủ xu thì bị trừ điểm. **Ai còn dưới 5 xu thì được miễn thuế hôm đó** (không bị trừ điểm), để người nghèo còn đường gom xu.

  - **Sức chứa kho** = 12 + 8 × cấp nhà (không nhà: 12, nhà cấp 4: 44). Đồ vượt sức chứa bị bỏ.
  - **Lửa nhà giữ ấm như lửa trung tâm**: ngồi nghỉ trong nhà đốt gỗ/than của chính mình; bếp đá làm lửa nhà ấm hơn 40% và đốt ít hơn 25%. Tường nhà chắn lạnh (mỗi cấp bớt 20% độ lạnh).
  - **Trung tâm có 7 ghế và phải thuê**: **ngày đầu miễn phí**, từ ngày 2 thuê 1 xu ban ngày, 2 xu ban đêm, trả khi ngồi xuống. Đi nghỉ thì về nhà gần nhất nếu có; chưa có nhà thì chỉ thuê ghế bằng phần xu dư ngoài số đang để dành mua đất / nâng nhà (trừ khi đang rất lạnh hoặc có bão); không thuê được thì sang lửa trạm gần đó, xa quá thì nhóm lửa nhỏ ở rìa trại. Nhãn "🔥 Trung tâm · n/7 chỗ" cho biết còn bao nhiêu ghế.
  - **Trung tâm mở 2 ngày, nghỉ 1 ngày** (đóng vào ngày 3, 6, 9…): ngày nghỉ không thuê được ghế, không mua bán được ở chợ, nhãn trung tâm hiện "🔒 đóng cửa · mở lại ngày X". Nhân vật phải tích đồ và củi trước ngày nghỉ.
- **Dueling Double DQN + Prioritized Replay cho từng NPC** (`shared/dqn.mjs`, JavaScript thuần, chạy cả trên server lẫn bản offline):
  - Mỗi nhân vật có một mạng nơ-ron riêng **77 → 96 → 64 → Dueling(V + 13A)**: đầu vào gồm 77 con số (tình trạng cơ thể, thời gian, nhiệt độ, 4 biến cố nhỏ & dự báo, **5 thiên tai lớn Bước 3 & dự báo, trạng thái dịch bệnh & Trạm xá, bậc nghề, túi hành trang & lương khô còn mang theo**, kho riêng, nhà, vị trí, địa hình, sói & đuốc, ưu tiên, bảng ủy thác); đầu ra tách giá trị trạng thái `V(s)` và lợi thế từng hành động `A(s, a)` cho **13 việc** (tách riêng **Hái thảo dược** và **Tìm cổ vật**).
  - Học bằng **Prioritized Experience Replay** (6000 trải nghiệm gần nhất, ưu tiên ôn lại sai lầm lớn / kiệt sức / thiên tai hiếm), Double DQN (`nStep = 1`) với mạng mục tiêu cập nhật mềm Polyak (`τ = 0,01`), Huber loss, cắt chuẩn gradient (`gradClip = 5`), Adam (`lr = 0,001`), `γ = 0,92`, 2 minibatch × 32 cho mỗi quyết định. `ε` giảm từ 0,38 xuống 0,05; khi mạng chưa học gì thì chọn ngẫu nhiên.
  - **Sao lưu 15% trọng số tốt nhất theo nghề của từng người chơi** (`data/player-models.json`): chỉ lưu cho nghề mà chính người chơi đó đã chơi thử (≥ 10 bước học); trước khi vào thế giới hoặc khi sống lại, người chơi có thể chọn nghề và chọn kế thừa 15% trọng số cũ của riêng mình hoặc tạo não mới hoàn toàn.
  - Khen/nhắc của người chơi đẩy Q của việc đã chọn ±5,3 trong đúng tình huống hiện tại (vài bước gradient tập trung); mạng có thể dần "quên" nếu trải nghiệm thực tế nói ngược lại.
  - Chỉ trọng số mạng được lưu (base64, ~43 KB mỗi nhân vật); bản lưu cũ dùng Q-table sẽ được nạp với mạng mới tinh.
  - So sánh trên cùng luật (24 ngày mô phỏng): DQN đạt điểm trung bình mỗi quyết định cao hơn bảng Q khoảng 25% về lâu dài, nhưng 2–3 ngày đầu vụng hơn vì phải học từ đầu.
  - Mỗi nhân vật vẫn có lịch sử điểm thưởng và danh sách **bài học rút ra từ biến cố** riêng.
  - Tự thích nghi trước 4 loại biến cố **xảy ra ngẫu nhiên** (không lặp lại liên tiếp, ~mỗi 0,35 ngày, luôn có dấu hiệu báo trước): **Đêm Bão Lớn**, **Sương Mù Dày** (sói cũng ra săn), **Hạn Hán**, **Đá Lở** (chặn một trong 8 con đường).
  - Người chơi huấn luyện qua bảng **RL & Cài đặt**: **chọn một việc bất kỳ** trong 10 việc rồi khen 👍 hoặc nhắc ⚠️ việc đó trong tình huống hiện tại của nhân vật (±15 × trọng số 0,35 = ±5,3 vào Q, chờ 15 giây giữa hai lần). Quản trị viên còn chỉnh ưu tiên tài nguyên, kích hoạt biến cố, cắm biển cảnh báo, tua tốc độ `1× / 4× / 10× / 20×`.
- **Việc đáng tiền thì lâu hơn**: mỗi lần khai thác mất 3 giây × √(giá gốc ÷ 3): nước 3 giây, thức ăn / gỗ 3,9, lau 4,2, than / thảo dược 4,9, cổ vật 7,7 giây (dụng cụ vẫn làm nhanh hơn); bù lại được thưởng nhiều hơn (xem bảng điểm).
- **Giữ đồ vừa phải** (`SPOIL_REWARD`): mỗi sáng tính giá trị đồ *dự kiến* hỏng (số đang có × tỉ lệ hỏng × giá gốc) so với **mức cho phép = giá trị hỏng của chính lượng đồ nhân vật được phép giữ** (nửa sức chứa nước / thức ăn / gỗ, vật liệu cho cấp nhà kế tiếp, vài món dự phòng). Nhà to giữ được nhiều hơn mà không bị phạt; chỉ phần ôm **vượt** mức giữ mới bị trừ 0,5 điểm mỗi xu (tối đa −10), giữ ít hơn được cộng 0,5 mỗi xu (tối đa +4). Kho đang thiếu đồ cơ bản (dưới 3 nước, 3 thức ăn hoặc 3 củi) thì không được cộng.
- **Mỗi nhân vật có kho riêng**: nước, thức ăn, gỗ, than, lau sậy, thảo dược, cổ vật, nhà, vườn và bếp đá đều của riêng từng nhân vật. Nhân vật chỉ ăn uống, sưởi lửa (cần củi/than của mình) và xây bằng đồ trong kho của mình. HUD hiện kho, cấp nhà và sức chứa của nhân vật đang xem. Một loại đồ đầy sức chứa thì nhân vật thôi đi lấy loại đó.
- **Tiêu hao & nhiệt độ** (chỉnh trong `ECONOMY` ở `shared/sim.mjs`):
  - Mỗi ngày một nhân vật đói ~130 và khát ~170 ở mức đi bộ (`×1,0`), **nghỉ ngơi chỉ tiêu `×0,65`** (nằm nhà trú đông tiết kiệm cơm nước), còn **đang thu hoạch / xây dựng / mang đồ nặng tiêu `×1,45`**. Mỗi bữa ở nhà hồi +32 đói / +36 khát.
  - **Lương khô đi đường & 🎒 Túi hành trang**: khi đang ngoài đường mà đói hoặc khát tụt dưới 25, nhân vật tự ăn/uống lương khô lấy từ kho (hồi +24, mặc định tối đa **1 nước + 1 thức ăn** mỗi chuyến, về nghỉ hoặc cất đồ là nạp lại). Khi có nhà cấp 1+, có thể đan **Túi hành trang** (4 lau + 2 gỗ) để mang tối đa **3 nước + 3 thức ăn** đi đường và **giảm 15% mệt đường xa**.
  - **Nhiệt độ theo giờ**: ấm nhất khoảng 13–14 giờ (~24°C), lạnh nhất sau nửa đêm (~0°C); vùng xa lạnh hơn (Rừng −2, Đầm −1, Tàn tích −3, Bãi đá −4°C), bão −6, sương −3, hạn +3. HUD hiện nhiệt độ cạnh đồng hồ.
  - Trên 18°C nắng làm ấm dần (tối đa 85); dưới 18°C độ ấm tụt theo mức lạnh (ở trung tâm tụt 60%, trong nhà bớt theo cấp nhà, bão ngoài trời lạnh thêm). Muốn ấm hơn thì phải **ngồi bên lửa**: ghế trung tâm hoặc lửa nhà đốt **gỗ/than của chính nhân vật** (50 độ ấm mỗi gỗ, 1 than = 3 gỗ), lửa trạm ở các vùng xa miễn phí nhưng **rất yếu** (15% chỉ số gốc: Rừng 1,8, Bãi Đá 2,1, Đầm 1,05, Tàn Tích 1,2 độ ấm/giây, ghế trung tâm 5), chỉ đủ chống rét đêm chứ không sưởi ấm nhanh được. Lạnh dưới 22 thì mất sức và bị trừ điểm.
  - **Bão phải trú dưới mái**: khi có bão chỉ **nhà của mình** (đã xây) hoặc **ghế ở trung tâm** mới là chỗ trú. Lửa ngoài trời (lửa trạm, lửa nhỏ ở rìa trại) bị mưa dập, không sưởi được. Ở ngoài trời khi bão bị trừ **0,8 điểm/giây**, ngồi chịu bão ngoài trời thay vì về nhà / trung tâm bị **−10** khi nghỉ xong (trú đúng chỗ vẫn được +12).
  - **Giữ củi để xây nhà**: lửa của chính nhân vật (ghế trung tâm, lửa nhà, lửa rìa trại) chỉ đốt phần gỗ / than **dư ra ngoài số cấp nhà kế tiếp cần** (vd. chưa có nhà thì giữ 6 gỗ), trừ khi độ ấm tụt dưới 30 (đang rét cóng): khi đó được đốt cả củi để dành cho tới khi ấm lại **60**, rồi mới quay lại giữ củi (trước đây chỉ đốt vừa đủ để nhích qua 30, nên nhân vật run suốt đêm quanh mức 30). Lửa chỉ sưởi tới **80** độ ấm rồi thôi đốt tiếp. Đuốc đi đêm và lửa giữ qua đêm vẫn được dùng củi như trước.
  - **Đi càng xa càng mệt**: mỗi bước tốn thêm sức theo quãng đường đã đi từ lúc rời nhà/chỗ nghỉ (đi gần gần như không tốn thêm; sau 60 bước tốn gấp đôi, tối đa gấp 3). Về nhà cất đồ hoặc ngồi nghỉ thì tính lại từ đầu.
  - Chưa có nhà và trung tâm hết ghế: nhóm **lửa nhỏ ở rìa trại** (ấm 60% so với lửa trung tâm, tốn củi hơn 30%). Đống lửa nhỏ (vòng đá + ngọn lửa) hiện cạnh nhân vật khi nó đang đốt củi/than **của chính nó**; hết củi thì không có lửa.
  - **Đói / khát tới 0**: mất sức dần (0,06/giây) và nghỉ chỉ hồi **nửa** sức, nên không thể nhịn đói mãi.
  - **Đồ trong kho hỏng dần**: mỗi sáng mất nước 10%, thức ăn 15%, gỗ 5%, lau 10%, thảo dược 10% số đang có (than không hỏng; cổ vật mòn riêng). Phần lẻ tính theo xác suất, nên trung bình mất đúng tỉ lệ đó. Tab **🛠 Chế tạo** hiện dòng "Hỏng sau 1 ngày" với tỉ lệ và số món dự kiến mất sáng mai (đỏ khi mất ít nhất 1 món); di chuột lên dòng kho ở HUD cũng thấy tỉ lệ.
  - Mỗi sáng: vườn cần 1 nước mới cho thu hoạch, và **chỉ thu tới mức nhân vật giữ cho mình (nửa sức chứa)**, đã đủ thì không tưới cũng không hái (trước đây vườn đổ đầy kho thức ăn, làm ai cũng bị phạt giữ quá nhiều đồ); cứ 2 ngày một cổ vật (dụng cụ) bị mòn; lửa đêm đốt 1 gỗ (bão 2, trừ khi có bếp đá hoặc nhà cấp 2) hoặc 1 than nếu có bếp đá. Nhà không còn bị xuống cấp.
  - Thảo dược (bãi hồi 4 mỗi ngày trước khi nhân theo dân số): vật liệu xây nhà cấp 3 và **thuốc chữa Dịch Bệnh** (không còn dùng hồi sức, pha trà sưởi ấm, không bị trừ khi cứu người, và hái thảo dược không còn tặng kèm thức ăn).
- **5 Thiên tai lớn (tăng dần theo độ giàu của làng, tối đa dày gấp 1,25×)**:
  - **❄️ Mùa Đông Khắc Nghiệt** (11–14 ngày, báo trước 1 ngày, kéo dài 1,5 ngày): lạnh thêm −5°C, lửa trạm ngoài còn 70%.
  - **🥀 Mất Mùa** (7–10 ngày, báo trước 0,5 ngày, kéo dài 2 ngày): bụi quả & vườn giảm 50% sản lượng; vườn nhà của **🍎 Hái lượm (Thợ cả)** giữ 75%.
  - **🤒 Dịch Bệnh** (10–14 ngày, báo trước 0,5 ngày): 1–3 người mắc (đói/lạnh dễ mắc gấp 2,5×). Thể lực tối đa 70, đi chậm 15%, sau 2 ngày không chữa mất 1 mạng. Tự chữa bằng 3 thảo dược (khỏi sau 0,5 ngày), hoặc gửi yêu cầu tới **🏥 Trạm xá của 🌿 Thầy thuốc (Thợ cả, có nhà)**: Thầy thuốc nhận hoặc từ chối, giá 2 thảo dược + 7 xu (hoặc trả toàn bộ bằng xu nếu Thầy thuốc bỏ thuốc), chữa 30 giây, Thầy thuốc được +20 điểm nghề.
  - **🔥 Cháy Rừng** (10–14 ngày, tốc độ ×2 khi hạn hán, báo trước 0,25 ngày): một khu rừng hết gỗ 1,5 ngày rồi mọc lại nhanh ×1,5 trong 2 ngày. **🪵 Tiều phu (Thợ cả)** vẫn chặt được gỗ trong rừng cháy.
  - **🌊 Lũ Lụt** (40% xảy ra sau Đêm Bão Lớn, kéo dài 1 ngày): **Xóm Bến Nước** ngập lụt, mất 20% nước/thức ăn/gỗ trong kho; đầm lầy nhiều cá hơn (×1,8), **🎣 Ngư dân** vẫn câu bình thường.
- **Xu & chợ trung tâm** (`MARKET` ở `shared/sim.mjs`): nhân vật mang đồ thừa ra **Chợ trung tâm** đổi lấy xu (nước, thức ăn, gỗ: phần quá nửa sức chứa; than, lau, thảo dược, cổ vật: phần ngoài số cần cho cấp nhà kế tiếp và vài món dự phòng, dư 1 món là đem bán); đồ bán vào thành **kho chung**. Có xu thì mua lại đồ trong kho chung khi thiếu nước / thức ăn / củi, hoặc khi chỉ còn thiếu vài món để nâng nhà, nhưng **giá mua luôn đắt hơn giá bán**.
  - Chợ nhớ món nào trong kho chung do ai bán vào (món cũ nhất được mua / hỏng trước). **Ai chết thì phần đồ họ đã bán mà chưa ai mua bị bỏ khỏi kho chung**, để kho không đầy đồ của người đã mất; nhật ký ghi rõ bỏ bao nhiêu. Đồ có sẵn từ đầu ván không thuộc về ai.
  - Giá trị gốc (xu/món) theo độ khó kiếm: nước 3, thức ăn 5, gỗ 5, lau 6, than 8, thảo dược 8, cổ vật 20.
  - **Giữ xu lẻ**: bán ra được số lẻ (vd. 2,5 xu) thì phần lẻ được giữ lại và cộng dồn, đủ 1 xu thì vào túi; HUD hiện cả phần lẻ (🪙10,5). Xu dùng để mua / trả vẫn là xu chẵn.
  - Chống lạm phát: **sức chứa kho chung** (`MARKET_CAP`): thức ăn / gỗ 60, lau / than 35, thảo dược 18, cổ vật 10. Chợ trả 1,3 × giá gốc khi kho trống, giảm đều còn 0,5 × khi kệ của loại đó đầy (`MARKET_PRICE`), nên giá không tụt quá sâu (cổ vật đầy kệ vẫn trả 10, bán ra 12). **Nước** có kệ 90 và giá theo bậc (`WATER_PRICE_STEPS`): tới 30 món trả đủ giá gốc, trên 30 giảm 20%, trên 50 giảm 30%, trên 70 giảm 50%, trên 80 giảm 70%, đủ 90 thì chợ không mua nữa; **giá mua = 1,2 × giá bán ngay lúc đó** (rồi −20% cho nửa trên / +10% cho nửa dưới), làm tròn lên và luôn cao hơn giá bán ít nhất tới đồng xu kế tiếp, nên mua rồi bán lại không có lời. Xu bị rút khỏi thế giới qua chênh lệch mua/bán, thuế nửa dưới và phần lẻ khi làm tròn; đồ trong kho chung cũng hỏng dần mỗi sáng (nước 25%, thức ăn 8%, gỗ 5%). Mô phỏng 10 ngày với 8 nhân vật: tổng xu chỉ khoảng 50, giá giữ ổn định.
  - Mỗi nhân vật bắt đầu với 10 xu. Cứu người cũng được 20% số xu của người được cứu, và **làng thưởng** (xem *Cứu người*).
  - **Đồ hiếm được dùng tới**: nếu nguồn than / lau / thảo dược / cổ vật / gỗ / thức ăn còn hàng gần nhất cách nhà hơn 35 bước mà nhân vật đang thiếu, nó mua tối đa 3 món ở chợ bằng xu dư (không đụng tới tiền để dành mua đất / nâng nhà).
  - Kho chung tự hao mỗi sáng: nước 10%, thức ăn 8%, gỗ 5%.
  - **Thần dược** (bán ở chợ, 80 xu): hồi 1 mạng. Nhân vật đã mất mạng và có đủ xu sẽ mua thần dược trước mọi thứ khác.
- **Bảng xếp hạng tài sản** (nút 🏆 ở góc trên): xếp nhân vật còn sống theo **tài sản = xu + giá trị nhà** (đang có lúc này). Giá trị nhà gồm tiền đất, xu và vật liệu (theo giá gốc) đã bỏ vào từng cấp nhà, kể cả nhà phụ. Nhà bỏ lại khi chuyển sinh không tính vào bảng, chỉ được ghi lại (`rebirthWorth`) cho báo cáo mô phỏng. Đầu bảng ghi kỷ lục chuyển sinh và chuỗi dài nhất đang chạy; cạnh tên là huy hiệu bậc nghề; có thêm mục **🎖 Giỏi nhất từng nghề**. Mỗi sáng **top 3** được thưởng 6 / 4 / 2 xu và **người tiến bộ nhất** (tài sản tăng nhiều nhất từ sáng hôm trước) được 4 xu, trả từ **Quỹ làng** (bắt đầu 150 xu; nhận thuế nhà, thuế nửa dưới, phí bảng ủy thác và tiền **thương lái** (mỗi sáng mua 20% phần vượt nửa kệ của mỗi món trừ nước ở chợ, trả 50% giá gốc); trả giải và thưởng cứu người; hết tiền thì không trả). Người mới được miễn xếp hạng 3 ngày đầu. Bảng chia đôi; mỗi sáng (luật cũ bên dưới đã đổi: nửa trên chỉ còn mua rẻ 10%, không còn khẩu phần; nửa dưới nộp 5% vào Quỹ làng, không bị mua đắt):
  - **Nửa trên** (làm tròn lên): nhận 1 thức ăn + 1 nước từ kho chung, mua ở chợ rẻ hơn 20%, +6 điểm thưởng.
  - **Nửa dưới**: nộp **10% số xu** làm thuế (xu bị hủy), mua ở chợ đắt hơn 10%, −6 điểm.
  - Bảng cũng hiện kho chung và giá bán/mua hiện tại của từng loại đồ.
- **📋 Bảng ủy thác (P2P)** (cạnh bếp lửa trung tâm, nút 📋 Ủy thác): nhân vật thiếu đồ (nước / thức ăn / củi sắp hết, vài món cuối để xây, đồ hiếm ở xa) dán **đơn mua** — **chỉ khi chợ không bán được món đó** (trung tâm đóng cửa hôm đó, hoặc kho chung còn ít hơn số cần, ví dụ hạn hán hết nước): cần X, trả bằng xu (thiếu xu thì bù bằng đồ dư); chợ còn hàng thì ra sạp mua. **Giá cao hơn giá chợ 10–25% tùy mức cần thiết** (giá chợ = giá chính người đó phải trả ở sạp lúc dán): hết hẳn nước / thức ăn / củi +25%, sắp hết +20,5%, thiếu 1–2 món cuối để xây +17,5%, còn thiếu nhiều món để xây +14,5%, than cho bếp đá +13–16%, đồ làm vườn +11,5%, đồ ở xa muốn trữ thêm +10%. Thiếu xu thì **bù phần còn lại bằng đồ dư** (phần trên mức tự giữ, không bao giờ là chính món đang cần), mỗi món tính theo giá chợ đang thu mua, nên người nhận đơn bán lại vẫn được ít nhất bằng giá đơn. **Xu và đồ cộng lại không đủ thì chưa dán**, đợi tới khi đủ. Phí ngân hàng luôn là 1 xu. Xu, đồ trả và **1 xu phí ngân hàng** bị **giữ cọc ngay** khi dán. Người khác đọc bảng, nhận đơn có lời nhất mà mình làm được (đúng nghề được ưu tiên), đi kiếm rồi quay lại giao: **đồ sang kho người mua, người nhận đơn được số xu và đồ đó**. **Giao xong thì người mua và người bán mỗi người nộp 1 xu cho ngân hàng** (người bán bị trừ 1 xu từ tiền nhận, hoặc từ xu của mình nếu đơn trả toàn bằng đồ; ngân hàng chỉ giữ, hiện ở bảng ủy thác). Hết hạn không ai giao thì hoàn cả cọc lẫn phí.
  - **Dán và giao đơn chỉ trong 7h–12h sáng**; nhận đơn lúc nào cũng được. Ngoài giờ đó việc *Ủy thác* chỉ xuất hiện khi có đơn để nhận (hoặc đã lâu chưa đọc bảng), nên ban đêm nhân vật nghỉ thay vì đi bảng.
  - Mỗi người **dán tối đa 2 đơn mỗi ngày** (và treo tối đa 2 đơn cùng lúc). Đơn **tồn tại 24 giờ** kể từ lúc dán; hết hạn thì hoàn cọc, và nếu **không ai nhận** thì người dán bị **−4**. Nhận mà sau ~4,8 giờ **trong khung bảng mở (7h–12h)** chưa giao thì đơn mở lại cho người khác (nhận chiều/tối sẽ không bị huỷ oan qua đêm). Vì giao chỉ được buổi sáng và đơn sống 24 giờ, đơn dán sáng nay có thể giao ngay trong sáng nay hoặc trước khi hết hạn vào sáng mai.
  - Điểm: **đọc bảng không được điểm**; dán +2, nhận +2; tới bảng mà không làm gì −4; người dán nhận được đồ +6. **Giao đơn = điểm tốc độ + một phần giá trị**: tối đa +8 nếu giao ngay, giảm dần về 0 sau 5 giờ kể từ lúc nhận, cộng 0,1 × giá trị đồ (theo giá gốc), tổng trong khoảng +2 đến +14 (trước đây +10 đến +18).
- **Tài nguyên theo dân số**: các điểm khai thác (trừ hồ nước) được tính cho khoảng 6 nhân vật. Khi số nhân vật còn sống vượt 6, mọi điểm **mọc lại nhanh hơn và chứa nhiều hơn** theo tỉ lệ `số người / 6` (tối đa ×4), để mỗi người vẫn kiếm được chừng ấy (`POP_BASELINE` ở `shared/sim.mjs`). Riêng **mỏ than, thảo dược, lau sậy và cổ vật** tính theo `số người / 4` (`POP_BASELINE_BY_KIND`), nên với 12 người sống chúng được ×3 thay vì ×2; muốn đổi tỉ lệ loại nào thì sửa số chia trong bảng đó. Mô phỏng 5 ngày với 9 dân làng + 2 người chơi: thời gian bị đói giảm từ ~8.000 giây xuống vài trăm giây.
- **Người mới 🌱** (dân làng sống lại, người chơi sống lại, người vào thế giới sau ngày 1, dân làng mới thêm vào bản lưu cũ) được hỗ trợ **1 ngày**:
  - nhận đủ xu để mua **ô đất rẻ nhất còn trống** (ít nhất 10 xu);
  - **không bị xếp hạng**: không nộp thuế nửa dưới, không bị mua đắt 10%;
  - chợ mua đồ của họ **ít nhất bằng giá gốc**, kể cả khi kho chung đã đầy (người cũ bán nước chỉ còn 0,75 xu, người mới vẫn được 3 xu).
  - Trỏ chuột vào nhân vật sẽ thấy nhãn "🌱 người mới".
- **Mạng sống**: mỗi nhân vật có **3 mạng** (❤). Mỗi lần kiệt sức mất 1 mạng (−45 điểm; còn 1 mạng thì −75). Hết mạng là **chết hẳn** (−120), để lại bia mộ:
  - Dân làng chết sẽ nằm đó khoảng 2,4 giờ trong game (~2,4 phút thật ở tốc độ 1×), rồi **sống lại như người mới**: cùng tên và nghề, nhưng trí nhớ RL, kho, xu, nhà đều mất.
  - Nhân vật của người chơi **cũng tự sống lại như dân làng** sau ~2,4 giờ trong game, **kể cả khi chủ không đăng nhập**: cùng nghề cũ, bắt đầu lại từ đầu (kho, xu, công trình, trí nhớ đều mất). Trong lúc chờ, chủ có thể thấy bảng "☠ Nhân vật đã mất" (ngày, nơi và nguyên nhân cuối), chọn **nghề mới** rồi bấm *Sống lại* để về sớm hơn. Bấm *Để sau* thì vẫn xem thế giới được, mở lại bảng bằng nút "☠ Sống lại?" ở góc trên.
  - Sống 3 ngày liền không kiệt sức thì hồi lại 1 mạng (tối đa 3). Mọi người đều chết thì ván kết thúc.
- **Cứu người** (việc "Hỗ trợ đồng đội"): người cứu chỉ nhận **20% số xu** của người được cứu, **đồ trong kho người được cứu không bị lấy** (+30 sức, +22 ấm cho người được cứu); cứu người không còn tốn thảo dược (người thường chỉ tốn 1 thức ăn nếu có, riêng nghề Cứu hộ không tốn đồ). Một người đã được cứu thì phải 1/4 ngày sau mới được cứu tiếp. **Làng thưởng người cứu** (từ Quỹ làng): 2 xu (nghề Cứu hộ 4 xu, Thợ cả 6 xu), tối đa 2 lần mỗi ngày (Cứu hộ 3 lần); hết lượt thì chỉ cứu người **không có xu nào** mới còn được 1 xu (Cứu hộ 2 xu). Khi Quỹ làng cạn, riêng nghề **Cứu hộ** vẫn được đảm bảo tối thiểu 3 xu/ca (2 xu nếu hết lượt cứu người nghèo); **Bậc thầy Cứu hộ** nhận thêm phụ cấp 5 xu mỗi sáng (tối thiểu 3 xu khi quỹ cạn) và mua đồ ở chợ rẻ thêm 10%. Xu thưởng đổi ra điểm RL cùng tỉ lệ với hái đồ (0,6 điểm / xu).
- **Vùng nguy hiểm hiện trên bản đồ**: vòng màu + nhãn ⚠ tại bụi gai, vùng đá lở, bãi bùn, hành lang sương. Vùng **lan rộng** khi có biến cố phù hợp (tới ×2,4) và ban đêm (×1,3). Khi đá lở, vòng đỏ ⛔ và nhãn tên con đường đánh dấu chỗ chặn. Bấm vào nhãn biến cố (hoặc dòng ⚠ dấu hiệu đá lở) ở góc trên để bay camera tới đó.
- **Bản đồ nhỏ & chế tạo** (bảng góc dưới bên trái):
  - Tab **🗺 Bản đồ**: bản đồ nhìn từ trên xuống với vùng địa hình, hồ (tô đục khi ô nhiễm), ô đất (của bạn màu xanh), tài nguyên (rỗng khi hái hết), lửa trạm, chợ, vùng nguy hiểm, đá lở / sắp lở, sói đang đi săn, các nhân vật (bạn: xanh lá, người chơi khác: xanh dương, dân làng: vàng) và hướng camera. Bấm vào để mở **bản đồ lớn**; bấm một chỗ trên bản đồ lớn để đưa camera tới đó.
  - Tab **🛠 Chế tạo**: mọi thứ làm được (bậc nghề và tiến độ, chế tạo của nghề, ô đất, nhà cấp 1–4, nhà phụ cấp 1–3, bếp đá, vườn rau, chuyển sinh, đuốc, thần dược), mỗi món ghi cần gì, nhân vật đang có bao nhiêu (xanh: đủ, đỏ: thiếu), đã có / còn khóa vì sao, và tác dụng.
- **Thông báo**: dòng ⚠ dấu hiệu biến cố và 🐺 sói đang đi săn trên HUD; thông báo ngắn khi có dấu hiệu, biến cố bắt đầu, hồ bị ô nhiễm, sói ra săn, hoặc nhân vật của bạn bị sói cắn.

### Điểm thưởng / phạt

| Sự kiện | Điểm |
| --- | --- |
| Mất mạng (kiệt sức khi chỉ còn 1 mạng) | −120 |
| Kiệt sức, còn 1 mạng | −75 |
| Kiệt sức ngoài trời | −45 |
| Bị đá lở đè | −20 |
| Bị sói cắn khi đi một mình | −18 |
| Ngồi chịu bão ngoài trời (không về nhà / trung tâm) | −10 |
| Biến cố đã báo trước tới: đã chuẩn bị / chưa chuẩn bị | +5 / −5 |
| Hết củi qua đêm | −14 |
| Hết giờ không xong việc | −10 |
| Kiệt quệ khi trời sáng | −10 |
| Lấy nước ở hồ đang ô nhiễm | −8 |
| Tới chỗ tài nguyên đã bị hái hết | −6 |
| Xây khi thiếu vật liệu hoặc xu | −5 |
| Nghỉ khi đang khỏe (ban ngày, kho còn thiếu) | −4 |
| Đi ăn uống / sưởi nhưng kho riêng không còn đồ ăn hoặc củi | −5 |
| Cất đồ khi kho đã đầy / đã trên 70% sức chứa | −6 / −2 |
| Mua ô đất / dựng nhà phụ / nâng nhà phụ cấp 2, 3 | +6 / +14 / +14, +18 |
| Trả lại nhà / đất ở chỗ không tốt (lấy lại 80%) | +4 |
| Chuyển sinh (xây xong tất cả) | +40 |
| Nâng nhà lên cấp 1 / 2 / 3 / 4 | +16 / +18 / +20 / +26 |
| Mua thần dược (hồi 1 mạng) | +10 |
| Mua đồ hiếm khi nguồn ở quá xa | +3 mỗi món |
| Không đủ xu nộp thuế nhà | −4 |
| Bán đồ ở chợ | +0,5 × số xu nhận (tối đa +12); món bán dưới nửa giá gốc (chợ đã thừa) không được điểm |
| Mua được thứ đang thiếu / mảnh cuối để nâng nhà | +8 mỗi nhu cầu (tối đa +12) / +4 |
| Ra chợ mà không có gì để đổi | −5 |
| Mỗi sáng ở nửa trên / nửa dưới bảng tài sản | +6 / −6 |
| Cất đúng thứ đang thiếu nhất | +4 |
| Trú đêm, tránh sương, nghỉ khi kho đã đủ | 0 |
| Đứng trong vùng nguy hiểm | −2/giây (×1,6 ban đêm/bão/sương) |
| Đi vào vùng biển cảnh báo | −3/giây |
| Đói lả / khát khô | −1,5/giây |
| Bị lạnh (độ ấm < 22): bão / đêm / ngày | −1,2 / −0,7 / −0,4 mỗi giây |
| Ở ngoài trời khi bão (không trong nhà / ghế trung tâm) | −0,8 mỗi giây |
| Cứu đồng đội | +18 (+4 nếu nhận được xu) |
| Giữ đồ vừa phải mỗi sáng (đồ dự kiến hỏng so với mức hỏng của lượng được phép giữ) | +0,5 / −0,5 mỗi xu chênh (tối đa +4 / −10) |
| Thu được tài nguyên | +0,6 × giá gốc (nước +1,8, thức ăn / gỗ +3, lau +3,6, than / thảo dược +4,8, cổ vật +12), thêm +6 nếu kho đang có dưới 6 món loại đó |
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

- Lần đầu vào, người chơi **tạo tài khoản** (tên 3–20 ký tự, mật khẩu ≥ 6 ký tự) và **chọn nghề**. Mỗi tài khoản được sinh ra **một nhân vật (agent) riêng** mang tên người chơi, dùng một trong 4 kiểu ngoại hình.
- **Nghề** là thiên hướng nhẹ cho mạng DQN, không bắt buộc:

  | Nghề | Thưởng thêm khi |
  | --- | --- |
  | 💧 Gánh nước | mang nước về kho (+3) |
  | 🍎 Hái lượm | mang thức ăn về kho (+3) |
  | 🪵 Tiều phu | mang gỗ về kho (+3) |
  | 🎣 Ngư dân | mang cá & lau về kho (+3) |
  | 🌿 Thầy thuốc | mang thảo dược về kho (+3) |
  | 🏺 Thợ tìm cổ vật | mang cổ vật về kho (+3) |
  | 🤝 Cứu hộ | cứu đồng đội kiệt sức (+6) |

  Thưởng món chỉ tính khi kho còn dưới 14 món đó. Nghề chỉ đổi được khi nhân vật chết và sống lại. Nghề Thợ mỏ đã bỏ (than vẫn ai cũng đào được, và Tiều phu đốt than từ gỗ); nhân vật đang là Thợ mỏ thành Tiều phu.
- **Độ thành thạo nghề**: mang về đúng món nghề mình thì được điểm theo loại: nước / gỗ 3, thức ăn / cá & lau 8, thảo dược 10, cổ vật 30; Cứu hộ được 25 mỗi lần cứu; Thầy thuốc chữa khỏi 1 ca bệnh ở Trạm xá được +20 điểm. Hái lượm từ bậc đầu có thức ăn trong kho hỏng chậm một nửa (7,5% thay vì 15%).

  | Bậc | Điểm | Thêm 1 món mỗi lần hái | Làm nhanh hơn |
  | --- | --- | --- | --- |
  | 🔰 Tập sự | 0 | – | – |
  | 🥉 Thạo việc | 30 | 5% | 10% |
  | 🥈 Lành nghề | 120 | 15% | 20% |
  | 🥇 Thợ cả | 400 | 35% | 30% |
  | 👑 Bậc thầy | 1000 | 70% | 40% |

  Ngư dân ngay từ bậc đầu: đi trong đầm không bị chậm hay mệt thêm (bãi bùn vẫn chậm), mỗi lần câu được 2 cá; Thợ tìm cổ vật cũng quen địa hình Tàn Tích (không bị chậm hay mệt thêm, chỉ hành lang sương lạnh vẫn có tác dụng). Từ **Thợ cả** mỗi nghề có đặc quyền riêng: 💧 *giếng nhà* (30 nước, hồi 10 mỗi ngày, chỉ chủ lấy); 🍎 *vườn cây nhà* (20 thức ăn, hồi 6 mỗi ngày); 🪵 *chế tạo*: đốt 2 gỗ thành 1 than (tự làm khi nghỉ nếu dư gỗ và thiếu than; chủ bấm trong tab Chế tạo để làm ngay); 🎣 *ăn được cá* khi hết thức ăn (no 24), cá hỏng chậm một nửa; 🏺 *tìm cổ vật nhanh gấp đôi*; 🤝 *chạy đi cứu người chỉ mệt một nửa*; 🌿 chữa bệnh cho người khác (sẽ có cùng dịch bệnh). **Bậc thầy** bán món nghề mình cho chợ với giá cao hơn trong hai giá: giá gốc, hoặc giá chợ lúc đó + 20%. Chết hay chuyển sinh thì điểm tính lại từ đầu (chuyển sinh thì nhân vật tạm thử nghiệm thêm một chút để học lại); tổng điểm cả đời vẫn được ghi cho báo cáo mô phỏng. Quản trị viên có nút **Nghề: Bật / Tắt** trong *RL & Cài đặt* để tắt mọi thưởng theo nghề (thử so sánh có / không có nghề); khi tắt, nhãn nghề hiện "(đang tắt)".
- Lần sau **đăng nhập** là camera tự khóa vào nhân vật của mình (có vòng xanh dưới chân, dấu ★ trên thanh dưới). Đăng nhập được giữ 30 ngày.
- Nhân vật **vẫn sống và tự học khi chủ offline**.
- 9 dân làng AI không thuộc về ai. Mỗi người có một nghề: An Kha (cứu hộ), Phúc (gánh nước), Lành (hái lượm), Mộc (tiều phu), Hòa (tiều phu), Sen (ngư dân), Thảo (thầy thuốc), Khang (thợ tìm cổ vật), Bình (hái lượm). Mô hình 3D có 4 kiểu dáng, nên 5 người sau dùng lại dáng cũ nhưng có màu và chiều cao khác; trỏ chuột vào để xem tên. Tên dân làng không dùng được làm tên tài khoản.
- Thế giới đã lưu từ bản trước vẫn nạp được: 5 dân làng mới xuất hiện ở trại với trí nhớ RL trắng.
- Người chơi **chỉ theo dõi được nhân vật của mình** (thanh dưới chỉ có nhân vật đó). Muốn biết ai là ai thì **trỏ chuột** vào nhân vật: hiện tên, vai trò (dân làng / người chơi), nghề, số mạng và vùng đang đứng. Trỏ vào sói cũng hiện cảnh báo.
- Bảo mật: mật khẩu băm bằng scrypt; phiên đăng nhập là cookie `HttpOnly; SameSite=Strict` (thêm `Secure` khi chạy HTTPS); file `data/accounts.json` chỉ lưu hash của mật khẩu và token. Đăng nhập sai bị giới hạn 8 lần/tài khoản và 40 lần/IP mỗi 15 phút.

### Phân quyền

| Chức năng | Người chơi | Quản trị viên |
| --- | --- | --- |
| Khen / Nhắc **nhân vật của mình** (chọn việc) | ✅ (15 giây/lần) | ✅ (mọi nhân vật, không chờ) |
| Khen / Nhắc nhân vật khác, dân làng | ❌ | ✅ |
| Theo dõi (khóa camera) nhân vật khác, dân làng | ❌ (chỉ trỏ chuột xem tên) | ✅ |
| Kích hoạt biến cố, cắm biển cảnh báo, đổi ưu tiên tài nguyên | ❌ | ✅ |
| Tua tốc độ, Ván mới, Reset RL | ❌ | ✅ |

Biến cố vẫn **tự xảy ra ngẫu nhiên**.

**Tài khoản quản trị**: server tự tạo tài khoản `admin` (đổi tên bằng `ADMIN_USER`), mật khẩu là `ADMIN_PASSWORD`, mặc định bằng `ADMIN_KEY`. Đổi biến môi trường rồi khởi động lại thì mật khẩu cũng đổi theo. Không ai đăng ký được tên này. Tài khoản admin **không có nhân vật**: nó chỉ quan sát. Thanh dưới liệt kê **mọi nhân vật** (người chơi online trước, rồi offline, rồi dân làng); bấm vào bất kỳ ai để theo dõi, xem kho, bảng chế tạo và tâm trí RL của họ. Trỏ chuột còn hiện việc nhân vật đang làm.

Cách cũ vẫn dùng được: đăng nhập bằng tài khoản thường rồi mở `http://<địa-chỉ>/?admin=<ADMIN_KEY>`; khóa được xoá khỏi thanh địa chỉ ngay sau khi tải (`?logout` để bỏ quyền admin ở tab đó). Nhân vật của người chơi theo đúng luật như dân làng, kể cả tự sống lại (không cần đăng nhập): chết là mất hết trí nhớ RL, kho, xu, nhà; chủ có thể cho sống lại sớm và chọn nghề khác. Bấm *Ván mới* thì mọi nhân vật (cả của người chơi) bắt đầu lại với trí nhớ trắng; khi mọi nhân vật kiệt sức, sau 60 giây thế giới tự sang ván mới, ai còn sống giữ trí nhớ, ai đã chết bắt đầu lại từ đầu.

---

## Điều khiển

| Thao tác | Chức năng |
| --- | --- |
| `W` `A` `S` `D` / Phím mũi tên | Di chuyển camera tự do trên bản đồ (tự mở khóa nếu đang khóa theo nhân vật) |
| Kéo chuột trái | Xoay góc nhìn quanh tâm camera |
| Cuộn chuột / Nút `+` `−` | Phóng to / thu nhỏ |
| Trỏ chuột vào nhân vật / sói | Hiện tên, vai trò, số mạng (sói: cảnh báo) |
| Bấm vào nhân vật của bạn (admin: bất kỳ ai) hoặc chip tên ở thanh dưới | Khóa camera đi theo nhân vật đó |
| Bấm bản đồ nhỏ → bấm một chỗ trên bản đồ lớn | Đưa camera tới chỗ đó |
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
| `ADMIN_USER` | `admin` | Tên tài khoản quản trị (không có nhân vật, quan sát mọi người) |
| `ADMIN_PASSWORD` | bằng `ADMIN_KEY` | Mật khẩu tài khoản quản trị |
| `SAVE_FILE` | `data/world.json` | Nơi lưu thế giới |
| `ACCOUNTS_FILE` | `data/accounts.json` | Nơi lưu tài khoản & phiên đăng nhập |
| `TRUST_PROXY` | tắt | Đặt `1` khi chạy sau reverse proxy (Render, Railway, nginx…) để lấy đúng IP và nhận HTTPS |
| `ALLOWED_ORIGINS` | cùng host với trang | Danh sách origin được mở WebSocket, ngăn cách bằng dấu phẩy |
| `MAX_PLAYERS` | `200` | Giới hạn số kết nối |

`npm run dev` tự khởi động lại server khi sửa `server/` hoặc `shared/`. Thêm `?offline` vào URL để chơi đơn không cần server.

### Deploy public

Cần nơi chạy được tiến trình Node liên tục và hỗ trợ WebSocket (Render, Railway, Fly.io, VPS…). Lệnh chạy: `npm start`. Đặt `ADMIN_KEY` và giữ thư mục `data/` trên ổ đĩa bền (persistent volume) để thế giới không mất khi deploy lại. Chạy sau HTTPS thì client tự dùng `wss://`. Endpoint kiểm tra sức khỏe: `/healthz`.

### Mô phỏng xuyên đêm (GitHub Actions)

`tools/overnight-sim.mjs` chạy thế giới không cần server hay trình duyệt, nhanh hơn thời gian thật nhiều lần (~20–30 giây một ngày game), rồi ghi báo cáo xem cư dân có sống được không: chết và kiệt sức theo ngày (và vì sao), thời gian bị lạnh / đói, nhà cửa, xu, chuyển sinh, trả nhà, bảng ủy thác, thưởng RL, và một bảng **theo nghề** (chết, kiệt sức, lạnh / đói, thu hoạch, đúng nghề %, điểm thành thạo kiếm được, số Thợ cả trở lên, xu, nhà, tài sản). Cuối báo cáo có kết luận (✅ sống ổn / 🟡 tạm được / 🔴 chưa ổn, theo số người chết mỗi người-ngày ở 1/4 cuối) và xu hướng so với 1/4 đầu.

- Trên máy: `node tools/overnight-sim.mjs --days 60 --out reports/run` (thêm `--from data/world.json` để chạy tiếp từ thế giới đang có, `--players 3` hoặc `--people 12` = tổng số người kể cả 9 dân làng, `--minutes 330`). Kết quả: `report.md`, `days.csv`, `summary.json`, `world.json` (bản lưu server đọc được).
- Trên GitHub (`.github/workflows/overnight-sim.yml`): chạy **A/B**: **bản cũ** (ô *base* khi bấm Run workflow, mặc định commit 4033fbb, trước độ thành thạo nghề) và **bản mới** (commit đang chạy), mỗi bản **12 người và 20 người, mỗi loại 3 thế giới** (12 job song song), mỗi thế giới tối đa 200 ngày hoặc ~5,5 giờ; xong thì bước *compare* (`tools/compare-sims.mjs --by version`) gộp lại thành bảng **bản cũ → bản mới** cho từng số người, toàn làng và từng nghề. Chạy tay trên máy: `node tools/compare-sims.mjs reports` (theo số người) hoặc `--by version` (thư mục có chữ `cu` / `moi`). Kích hoạt bằng cách **push lên `collab` với chữ `[sim]` trong commit message**, hoặc bấm *Run workflow* ở tab Actions (nút này chỉ hiện khi file workflow đã có trên nhánh mặc định `main`). Báo cáo hiện ngay ở trang của lần chạy; file tải ở mục *Artifacts* (giữ 14 ngày).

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
│   ├── world.mjs               # Dựng cảnh Three.js từ GLB, sói, đuốc, đá lở di động, raycast chọn / trỏ NPC
│   ├── homesteads.mjs          # Ô đất, nhà theo cấp, 7 ghế trung tâm, chợ trung tâm, bụi quả/đống gỗ vơi dần, hồ ô nhiễm
│   ├── minimap.mjs             # Bản đồ nhỏ / bản đồ lớn vẽ 2D (vùng, hồ, ô đất, tài nguyên, nhân vật, sói, đá lở)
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
