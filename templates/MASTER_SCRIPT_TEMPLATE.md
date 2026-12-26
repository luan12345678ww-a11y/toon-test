# KỊCH BẢN CHUẨN KHUNG HÌNH CHO MỌI CHỦ ĐỀ (30 FPS — TỰ ĐIỀU CHỈNH ĐƯỢC)

> Dùng chung cho **bất kỳ chủ đề nào** (khoa học, lịch sử, thám hiểm, đại dương, bí ẩn có thật...).
> **Đơn vị**: `30 khung hình = 1 giây`. Chỉnh độ dài mỗi cảnh bằng cách đổi trường `duration` trong file JSON đi kèm (`templates/episode_master_template.json`).

---

## 1. BẢNG THÔNG SỐ CÓ THỂ TỰ CHỈNH NHANH
| Tham số | Giá trị mặc định (Nháp 60s) | Giá trị YouTube dài (8–10 phút) | Ghi chú chỉnh sửa |
|---|---|---|---|
| `fps` | `30` | `30` | Cố định 30fps cho chuyển động mượt |
| `width × height` | `1280 × 720` | `1920 × 1080` | Bản Hook dọc dùng `1080 × 1920` |
| Giọng dẫn (`Narrator`) | `Fenrir` *(fallback `NamMinhNeural +14%`)* | `Fenrir` | Sôi nổi, dứt khoát |
| Giọng Nhân vật Trái | `Puck` *(fallback `NamMinhNeural +14%`)* | `Puck` | Trẻ trung, phản ứng mạnh |
| Giọng Nhân vật Phải | `Aoede` *(fallback `HoaiMyNeural +10%`)* | `Aoede` | Giọng nữ đối thoại |
| Phụ đề | **4–5 từ / nhịp** | **4–5 từ / nhịp** | Tự động chia nhịp, không dồn cục |

---

## 2. TIMELINE TỪNG KHUNG HÌNH — BẢN CHUẨN 60 GIÂY (1.800 KHUNG @ 30 FPS)

### PHẦN 1: HOOK 3 GIÂY (Khung `0 → 90` | `0.0s → 3.0s`)
*Không logo, không lời chào. Khung 0 phải có hình chính ngay lập tức.*

| Khung hình | Thời gian | Góc máy & Chuyển động | Nhân vật & Biểu cảm | Lời thoại / Chữ / Âm thanh |
|---|---|---|---|---|
| `0 – 30` | `0.0s – 1.0s` | **Cận mặt / Vật thể lao tới**, máy đẩy nhanh vào (`scale 1.0 → 1.35`), chớp sáng 4f đầu + rung máy 7f | Nhân vật chính mắt mở to, tay giơ lên, giọt mồ hôi | **Chữ tối đa 6 từ** giữa khung + **1 tiếng động mạnh** (`clock_tick` / `impact`) |
| `31 – 60` | `1.0s – 2.0s` | **Lùi máy nhanh** lộ toàn cảnh bối cảnh (`scale 1.35 → 1.05`) | Cả 2 nhân vật hiện ra, quay mặt nhìn về tâm điểm sự việc | **Câu hỏi nghịch lý** — giọng `Narrator` vào ngay lập tức |
| `61 – 90` | `2.0s – 3.0s` | **Cắt nhanh** hé hậu quả / con số gây tò mò | Nhân vật Trái bật thoại ngắn ngắt nhịp | **Nhạc nền dừng 6 khung** (`84–90`) trước khi vào câu trả lời |

---

### PHẦN 2: BỐI CẢNH & SỰ CỐ MỞ ĐẦU (Khung `91 → 450` | `3.0s → 15.0s`)
*Đặt người xem vào năm, địa điểm, con số cụ thể.*

| Khung hình | Thời gian | Góc máy & Chuyển động | Nhân vật & Hành động | Thoại & SFX |
|---|---|---|---|---|
| `91 – 210` | `3.0s – 7.0s` | **Wide Establishing** — lia chậm từ trái sang phải qua bối cảnh 3D | Nhân vật Trái đi bộ tới (chân không trượt, thân nhấp nhô) | `Narrator`: nêu năm, địa điểm, tình huống bất thường (phụ đề 4–5 từ/nhịp) |
| `211 – 330` | `7.0s – 11.0s` | **Cắt cận Nhân vật Trái** (`scale 1.38`, nghiêng `-1.2°`) | Lấy đà 6f → vung tay chỉ về sự việc 5f → nảy về 8f; miệng nhép theo tiếng | **Nhân vật Trái (`Puck`)**: câu thoại cảm thán + bong bóng thoại bật lên |
| `331 – 450` | `11.0s – 15.0s` | **Cắt cận Nhân vật Phải** (`scale 1.38`, nghiêng `+1.2°`) | Chớp mắt 3f, rướn người phản hồi | **Nhân vật Phải (`Aoede`)**: câu đáp đẩy tình huống lên cao hơn |

---

### PHẦN 3: LEO THANG & BẢN ĐỒ / DỮ LIỆU THẬT (Khung `451 → 900` | `15.0s → 30.0s`)
*Chuyển cảnh lật/bật giấy < 12 khung (không khung đen). Đưa bản đồ vệ tinh thật hoặc sơ đồ cơ chế.*

| Khung hình | Thời gian | Góc máy & Chuyển động | Hình ảnh & Hành động | Thoại & SFX |
|---|---|---|---|---|
| `451 – 462` | `15.0s – 15.4s` | **Chuyển cảnh lật/bật giấy** (10 khung, 0 khung đen) | Lật sang bản đồ vệ tinh ESRI thật | SFX chuyển cảnh nhẹ |
| `463 – 690` | `15.4s – 23.0s` | **Zoom mượt bản đồ** (`1.0 → 1.35`) theo đường nối Điểm A → Điểm B | Ghim tọa độ thật nảy lên + số liệu km/thời gian chạy | `Narrator`: mô tả quy mô thật sự của sự kiện (`sonar_ping`) |
| `691 – 900` | `23.0s – 30.0s` | **Đẩy vào điểm cao trào** trên bản đồ + hiện HUD cảnh báo đỏ | Nhấp nháy đường nối + mốc thời gian nhảy số | `Narrator`: *"Nhưng chuyện điên rồ nhất mới chỉ bắt đầu..."* |

---

### PHẦN 4: CAO TRÀO & GIẢI THÍCH CƠ CHẾ (Khung `901 → 1350` | `30.0s → 45.0s`)
*Dùng ẩn dụ đời thường để giải thích "Vì sao chuyện đó xảy ra?".*

| Khung hình | Thời gian | Góc máy & Chuyển động | Nhân vật & Hiệu ứng | Thoại & SFX |
|---|---|---|---|---|
| `901 – 1050` | `30.0s – 35.0s` | **Cắt nhanh 2–3s/cú**, Speed Lines + hạt lửa/bụi bay | Nhân vật chính phản ứng toàn thân (giận/sốc/hào hứng) | **Nhân vật Trái (`Puck`)**: phát hiện ra cơ chế / bước ngoặt |
| `1051 – 1200` | `35.0s – 40.0s` | **Cắt sang Nhân vật Phải** + rung máy nhẹ khi chốt số liệu | Tay vung diễn cảm, đầu nghiêng theo nhịp nói | **Nhân vật Phải (`Aoede`)**: đưa ra con số hoặc ví dụ so sánh đời thường |
| `1201 – 1350` | `40.0s – 45.0s` | **Wide Push-in** gom cả 2 nhân vật + hậu cảnh | Nhân vật đứng nghe vẫn thở, chớp mắt, đảo mắt (không đơ > 2s) | `Narrator`: giải thích gọn cơ chế khoa học/lịch sử (`heartbeat`) |

---

### PHẦN 5: CÁI KẾT BẤT NGỜ (TWIST) & GHI NGUỒN (Khung `1351 → 1800` | `45.0s → 60.0s`)

| Khung hình | Thời gian | Góc máy & Chuyển động | Hình ảnh & Nhân vật | Thoại, Nhạc & Nguồn |
|---|---|---|---|---|
| `1351 – 1560` | `45.0s – 52.0s` | **Lùi máy chậm rãi** mở rộng bầu trời / bối cảnh kết | Ánh sáng dịu lại, cảm xúc lắng xuống (`somber`) | `Narrator`: dẫn tới kết quả bất ngờ / cú twist cuối |
| `1561 – 1740` | `52.0s – 58.0s` | **Cận cảnh cuối** + hiện nhãn nguồn góc trên phải | Nhân vật nhìn thẳng hoặc nhìn lên trời | `Narrator` hoặc Nhân vật chốt 1 câu đọng lại / câu hỏi mở bình luận |
| `1741 – 1800` | `58.0s – 60.0s` | **Giữ nhịp thở 2 giây cuối** (vẫn creep zoom nhẹ `1.12 → 1.15`) | Hiện rõ `NGUỒN: [Tên tổ chức / Năm]` trên HUD | Nhạc nền fade-out êm, kết thúc đúng chữ cuối |

---

## 3. MỞ RỘNG LÊN VIDEO DÀI 8–10 PHÚT (14.400 – 18.000 KHUNG @ 30 FPS)
Chỉ cần lặp khối **Phần 3 (Bản đồ/Tư liệu) + Phần 4 (Đối thoại & Cao trào)** thành **5 Chương × 4 Cảnh = 20 Cảnh** (mỗi cảnh `24–30 giây = 720–900 khung`), giữ nguyên **Phần 1 (Hook 3s)** ở đầu Chương 1 và **Phần 5 (Twist & Nguồn)** ở cuối Chương 5.
