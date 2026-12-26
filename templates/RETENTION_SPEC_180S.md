# SPEC KỸ THUẬT & TÂM LÝ GIỮ CHÂN — VIDEO 16:9 (180 GIÂY / 10 CẢNH @ 30 FPS)

> Áp trực tiếp vào pipeline Remotion + Audio-First của `toon-test` (bản đồ động + nhân vật 2D + SFX 3 lớp).
> File JSON mẫu 10 cảnh chuẩn 180s: `templates/episode_10scenes_180s_template.json`.

---

## 1. Cấu trúc Timeline 180 giây — 10 Cảnh (`5.400 khung @ 30fps`)

| Cảnh | Mốc thời gian | Khung (30fps) | Nhịp tâm lý | Yêu cầu hình ảnh, tông màu & âm thanh |
|---|---|---|---|---|
| **01/10** | `0:00 – 0:15` | `0 – 450` | **Hook & Open Loop** | Đẩy thẳng cao trào/hậu quả nặng nhất, bản đồ báo động đỏ, số liệu nhảy + 1 câu hỏi lửng. **Tắt BGM 1.5–2s + Bass Drop** đúng chữ trọng tâm. |
| **02/10** | `0:15 – 0:33` | `450 – 990` | **Bối cảnh (Start)** | Tua ngược điểm khởi đầu. Cuối cảnh có câu dẫn mở (*Nested Loop*) móc sang Cảnh 03. |
| **03/10** | `0:33 – 0:51` | `990 – 1530` | **Leo thang 1** | Tăng mức độ nghiêm trọng, kẻ đường động `stroke-dashoffset` trên bản đồ. Cuối cảnh móc sang Cảnh 04. |
| **04/10** | `0:51 – 1:10` | `1530 – 2100` | **Leo thang 2** | Đẩy căng thẳng tới ngưỡng, pop-up số liệu thật + *Riser* 2–3s. Cuối cảnh móc sang cú bẻ lái Cảnh 05. |
| **05/10** | `1:10 – 1:27` | `2100 – 2610` | **Re-hook (Bẻ lái 1)** | Điểm dễ rớt view nhất → **đổi hẳn palette màu & nhịp nhạc** (*"Tưởng chừng mọi thứ đã dừng lại, nhưng..."*). |
| **06/10** | `1:27 – 1:45` | `2610 – 3150` | **Re-hook (Bẻ lái 2)** | Biến cố mới bất ngờ. **Tắt BGM 1.5–2s + Bass Drop / Thud** đúng câu chốt bước ngoặt. |
| **07/10** | `1:45 – 2:03` | `3150 – 3690` | **Đỉnh điểm 1** | Tung 20% thông tin mấu chốt đã giấu từ đầu, đối chiếu số liệu thật. |
| **08/10** | `2:03 – 2:21` | `3690 – 4230` | **Đỉnh điểm 2 (Map Zoom)** | Bản đồ vệ tinh zoom sát hiện trường + *Whoosh / Radar Ping* + thẻ số liệu `count-up`. |
| **09/10** | `2:21 – 2:40` | `4230 – 4800` | **Giải mã (Information Gap)** | Lật mở toàn bộ cơ chế/sự thật. **Tắt BGM 1.5–2s + Bass Drop** đúng sự thật gây sốc. |
| **10/10** | `2:40 – 3:00` | `4800 – 5400` | **Chốt & Cliffhanger** | Trả lời dứt điểm câu hỏi Cảnh 01, hiện rõ `NGUỒN`, kết bằng 1 câu mở gây suy ngẫm / dẫn sang tập sau. |

---

## 2. Luật Hình ảnh & Chuyển động (Remotion / 2D / Map)

1. **Luật 3 giây (Pattern Interrupt)**: Không khung hình nào đứng im > 3 giây (`90 khung`). Luôn có tối thiểu 1 chuyển động:
   - Camera pan/zoom chậm (Ken Burns `scale 1.0 → 1.08`).
   - Vẽ đường line / mũi tên động (`stroke-dashoffset`) trên `SatelliteMap`.
   - Pop-up thẻ thông tin, ảnh tư liệu thật, hoặc số liệu nhảy (`count-up`) đè lên bản đồ.
   - Nhân vật 2D đổi tư thế/biểu cảm khớp trọng âm (tối thiểu 3 trạng thái: `explain` / `warn` / `shock`).
2. **HUD Tiến trình (Sunk Cost)**: Cố định góc màn hình nhãn `CẢNH XX/10 | [Mốc giờ / Địa điểm]`. Khi sang cảnh mới: HUD chớp sáng nhẹ (`6–8 khung`) + phát tiếng `tick`.
3. **Chuyển cảnh mượt**: Dùng `whip_pan`, `map_zoom`, hoặc `match_cut` (< 12 khung, 0 khung đen) thay vì cắt cứng kiểu PowerPoint.

---

## 3. Luật Âm thanh (Audio Pacing & SFX)

- **3 lớp Audio Ducking**:
  - `Voice` (TTS): `0 dB` (ưu tiên cao nhất).
  - `BGM`: `-18 dB → -22 dB`, tự động nhỏ xuống khi có giọng đọc.
  - `SFX`: `-10 dB → -12 dB`.
- **Cắt nhạc đột ngột (`bgm_drop`)**: Ở **Cảnh 01, Cảnh 06, Cảnh 09**, tắt hẳn BGM `1.5 – 2.0 giây` trước câu chốt, chỉ giữ giọng đọc + 1 tiếng `bass_drop` / `thud` đúng chữ trọng tâm.
- **SFX bắt buộc đi kèm hình ảnh**:
  - Hiện chữ / số liệu → `pop` / `click`.
  - Kẻ đường / zoom bản đồ → `whoosh` / `radar_ping`.
  - Cảnh báo / biến cố → `riser` (2–3 giây trước cú nổ).

---

## 4. Luật Kịch bản & Typography

- **Câu thoại ngắn**: Tối đa `12–15 chữ / câu` để nhịp đọc dồn dập.
- **Highlight từ khóa (Edutainment)**: Không đổ phụ đề nguyên câu che bản đồ; chỉ nổi bật **từ khóa / con số chính (2–4 chữ)** font đậm ở vị trí thoáng, khớp timestamp giọng đọc.

---

## 5. Ánh xạ vào Pipeline `toon-test` (Trạng thái hiện tại vs Phần B)

| Hạng mục trong Spec | Trạng thái trong `toon-test` | File phụ trách |
|---|---|---|
| Audio-First (đo `duration` từng cảnh bằng `ffprobe` → tính frame 30fps) | **Đã có sẵn (Phần A)** | `src/voice/mix_disaster_audio.py`, `src/writer/prepare_disaster_episode.py` |
| Nén Telegram H.264 CRF 24–26 luôn `< 50 MB` (auto-nén `≤ 45 MB`) | **Đã có sẵn (Phần A)** | `.github/workflows/render_disaster.yml` |
| Phụ đề ngắn theo nhịp timestamp (không dồn cục) | **Đã có sẵn (Phần A)** | `src/video/src/disaster/DisasterDoc.tsx` |
| Bản đồ vệ tinh ESRI zoom + đường nối + tọa độ | **Đã có sẵn (Phần A)** | `src/video/src/disaster/SatelliteMap.tsx` |
| HUD `CẢNH XX/10` chớp sáng + SFX `tick`, `bgm_drop` 1.5–2s + `bass_drop`/`riser`/`pop`/`whoosh` | **Gắn vào Phần B** | `DisasterDoc.tsx`, `mix_disaster_audio.py` |
| Keyword Highlight (2–4 từ), Pop-up số liệu `count-up`, Whip Pan / Match Cut / Paper Flip, Nhân vật 2D tách lớp | **Gắn vào Phần B** | `src/video/src/papercut/*`, `SatelliteMap.tsx` |
