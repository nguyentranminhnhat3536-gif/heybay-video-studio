# Thư viện style video (sếp đã duyệt 26/11/2026)

Trước khi làm một video đồ hoạ + giọng AI, **sale xem video demo rồi chọn 1 style**. Không tự chọn thay sale. Lệnh `/chon-style` làm việc này.

Video demo nằm trong thư mục làm việc của sale: `Documents\Video-Sale\STYLE MẪU\`.

| Số | Style | Video demo | Cảm giác | Hợp khi | Format kịch bản |
|---|---|---|---|---|---|
| 1 | **Tiểu phẩm tin nhắn** | `STYLE MẪU\1 - Tiểu phẩm tin nhắn.mp4` | Đời thường, "ủa alo", vừa cười vừa nhớ mẹo | Có tình huống khách nhắn tin hỏi ngây ngô quanh một chủ đề (vé Tết, hành lý, đổi vé…) | Format 7 trong `sales-script-writer` |
| 2 | **Đúng hay Sai?** | `STYLE MẪU\2 - Đúng hay Sai.mp4` | Hồi hộp như game show, người xem tự trả lời theo | Có 3 hiểu lầm phổ biến để đố | Format 8 trong `sales-script-writer` |
| 3 | **3 mẹo săn vé** *(duyệt 01/12/2026)* | `STYLE MẪU\3 - 3 mẹo săn vé.mp4` | "Lưu lại dùng dần", nhanh gọn, có ích | Có 3 mẹo gắn với dịch vụ thật / thông tin có nguồn | Format 4 (mẹo / sai lầm) |
| 4 | **POV đặt vé** *(duyệt 01/12/2026)* | `STYLE MẪU\4 - POV đặt vé.mp4` | "Thấy mình trong đó", kể chuyện tương tự ở phần bình luận | Có 3 tình huống đời thường khi đặt vé + cách xử lý thật | Format 1 (nỗi đau → giải pháp) dạng POV |
| 5 | **Lịch bay mùa cao điểm** *(duyệt 01/12/2026)* | `STYLE MẪU\5 - Lịch bay mùa cao điểm.mp4` | "Lịch cần lưu", rõ ngày tháng | Mùa cao điểm (Tết, 30/4, hè, 2/9) có mốc ngày từ nguồn chính thức | Format 4 + myth-fact |

Style 1–2: 2 giọng AI (HoaiMy + NamMinh). Style 3–5: 1 giọng HoaiMy + chữ phản ứng. Tất cả: khung dọc 9:16, dài 35–60 giây, `theme: "pop"`. Mỗi câu chốt vui phải đi kèm 1 kiến thức có nguồn thật (R014). Không đọc số điện thoại (R016). Có bản xem trước để sale duyệt rồi mới render (R017).

Mỗi thư mục style có:
- `STYLE.md` — cấu trúc, nhân vật, nhịp, tiếng động, cách làm video mới theo style.
- `mau-NOI-DUNG.json` — file nội dung mẫu (chính là video demo, chủ đề vé Tết 2027) để chép rồi sửa.
- `assets/` — ảnh nền mặc định (Pexels, giữ màu gốc). Logo lấy từ `../company/logo.png`.

Video do sale tự quay (có file trong `SOURCE/`) không dùng thư viện này: đi theo quy trình cắt ghép video quay trong `sales-video-pipeline`.

## Giao diện "film" — clip quay thật làm nền (sếp duyệt 01/12/2026)

- Mọi `mau-NOI-DUNG*.json` đã chuyển sang `look: "film"`: nền mỗi cảnh là clip B-roll thật (Pexels, giấy phép trong `Cảnh trám hoặc hình ảnh minh họa\_b-roll-chung\RESEARCH-SOURCES.md`), bỏ hào quang/kính mờ, lớp phủ chỉ tối nhẹ mép trên/dưới.
- Clip đã chuẩn hoá (1080×1920, 30fps, 6–10 giây) nằm trong `_b-roll-chung\san-sang\` của thư mục làm việc và trong `assets/` từng style.
- Gắn clip cho cảnh: `bg: { "file": "assets/<clip>.jpg", "video": "assets/<clip>.mp4" }` (ảnh poster cùng tên dùng cho storyboard).
- Ưu tiên clip công ty tự quay (bỏ vào `Cảnh trám hoặc hình ảnh minh họa\`), thiếu mới dùng clip Pexels. Không dùng clip lộ rõ mặt người, chữ nước ngoài đọc được hoặc nhãn hiệu khác.
- `tao-mau.mjs` của style 3–5 vẫn sinh nền cũ: sau khi chạy, gắn lại `look` + `bg` video như file mẫu.