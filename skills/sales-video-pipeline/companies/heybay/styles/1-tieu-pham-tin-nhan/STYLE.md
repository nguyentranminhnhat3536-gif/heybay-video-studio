# Style 1 — Tiểu phẩm tin nhắn

- **Demo**: `Documents\Video-Sale\STYLE MẪU\1 - Tiểu phẩm tin nhắn.mp4` (khoảng 1 phút, dọc 9:16).
- **Cảm giác**: đời thường, "ủa alo"; người xem vừa cười vừa nhớ mẹo.
- **Hợp khi**: chủ đề có vài tình huống khách hay hỏi ngây ngô (vé Tết, hành lý ký gửi, đổi ngày bay, giấy tờ cho trẻ em…).

## Cấu trúc (format 7 trong `sales-script-writer/references/sales-formats.md`)

| Phần | Nội dung |
|---|---|
| Cảnh `chat` (8–12 tin nhắn) | Màn hình điện thoại. `header` "HeyBay · Vé máy bay", `status` "đang hoạt động", `clock` + `dayLabel` gây tò mò (VD 23:58, 28 Tết) |
| Mở đầu (0–3 giây) | Tin nhắn đầu tiên của khách là câu hỏi ngây ngô có thật |
| 3 lượt chính | Khách hỏi ngô nghê → HeyBay trả lời → khách phản ứng. Mỗi lượt có 1 `react` (ỦA?!, KHOAN!…) và 1 `fact` có nguồn |
| Cú chốt | Câu cuối gọi lại câu đầu theo hướng ngược lại |
| Cảnh `cta` | Giọng HeyBay (`speaker: "heybay"`), câu hỏi "Đừng đợi … mới nhắn!", nút "Nhắn HeyBay giữ chỗ", viên Zalo |

- **Nhân vật** (`cast` — đúng góc nhìn UX chat thật, luật R023): vì thanh tiêu đề (`header`) hiện tên & logo **HeyBay** (góc nhìn điện thoại của khách đang nhắn cho HeyBay), **`khach`** giọng nam `vi-VN-NamMinhNeural` +6% nằm **bên phải** (`side: "right"`, bong bóng xanh, tự hiện "Đã xem" khi HeyBay trả lời), avatar 2 chữ cái tên; **`heybay`** giọng nữ `vi-VN-HoaiMyNeural` +8% nằm **bên trái** (`side: "left"`, bong bóng xám sáng), `avatar: "logo"`.
- **Tin nhắn**: mỗi bong bóng tối đa khoảng 2 dòng; số đọc bằng chữ trong `say`, hiện bằng số trong `text` (VD say "ba mươi Tết", text "30 Tết").
- **Chữ phản ứng**: tối đa 3; `shake` cho cú bất ngờ, `zoom` cho câu hét, `pop` cho câu ngắt.
- **Tiếng động** (tối đa khoảng 6): `auto-pop` âm lượng 0,2 cho vài tin; `auto-scratch` 0,4 cho cú "ỦA"; `auto-ding` 0,35 cho cú bất ngờ.
- **Hình**: `theme: "pop"`, `aspects: ["9:16"]`, ảnh nền mờ màu gốc phía sau điện thoại (không dùng ảnh có chữ nước ngoài/bùa có chữ Hán — R012).

## Làm video mới theo style này

1. Tạo `_lam-viec/<video>/`. Chép `mau-NOI-DUNG.json` thành `NOI-DUNG.json`, chép thư mục `assets/` sang, chép `skills/sales-video-pipeline/companies/heybay/company/logo.png` thành `assets/logo.png`.
2. Sửa `slug`, `title`, `clock`, `dayLabel`, toàn bộ `lines` theo chủ đề mới (viết theo format 7; mọi `fact` có nguồn thật, ghi vào `RESEARCH-SOURCES.md`). Đổi ảnh nền nếu cần (Pexels, giữ màu gốc).
3. `explainer.mjs validate` → `explainer.mjs preview --video` → gửi sale bản xem trước → sửa theo góp ý → sale OK mới `approve` → `deliver` (R017) → chép kết quả vào `SẢN PHẨM/<video>/`.
