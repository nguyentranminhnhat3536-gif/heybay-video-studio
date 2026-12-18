# Style 2 — Đúng hay Sai?

- **Demo**: `Documents\Video-Sale\STYLE MẪU\2 - Đúng hay Sai.mp4` (khoảng 1 phút, dọc 9:16).
- **Cảm giác**: hồi hộp như game show; người xem tự trả lời theo và comment đáp án.
- **Hợp khi**: chủ đề có 3 hiểu lầm phổ biến (VD "Tết có ngày 30?", "cao điểm chỉ vài ngày?", "vé rẻ cứ chuyển khoản?").

## Cấu trúc (format 8 trong `sales-script-writer/references/sales-formats.md`)

| Cảnh | Nội dung |
|---|---|
| `hook-board` mở đầu | Bảng điểm "VÒNG ĐỐ / ĐÁP ÁN" liệt kê 3 câu với dấu "?", con dấu "ĐÚNG HAY SAI?"; MC giới thiệu, thí sinh khoe "rành lắm" (`react`) |
| 3 cảnh `quiz` | `round` "CÂU 1/3"…, `question` ngắn, `options` ĐÚNG/SAI, đồng hồ đếm 3 giây (`countdown: 3`, `countdownAt` = lúc thí sinh bắt đầu trả lời), `pick` + `pickAt`, `revealAt`, `fact` có nguồn |
| `cta` | Giọng MC (`speaker: "mc"`), "Anh chị đúng mấy câu?", nút "Nhắn HeyBay đặt vé…", viên Zalo |

- **Nhân vật** (`cast`): `mc` giọng nữ `vi-VN-HoaiMyNeural` +12% (sôi nổi); `thisinh` giọng nam `vi-VN-NamMinhNeural` +4% (tự tin).
- **Nhịp hài**: sai → sai (`react` "LẠI SAI!") → cuối cùng cũng đúng (`react` "CUỐI CÙNG CŨNG ĐÚNG!"). Mỗi câu khoảng 11 giây: MC hỏi → thí sinh trả lời trong lúc đồng hồ chạy → MC lật đáp án + 1 câu kiến thức.
- **Tiếng động** (tối đa khoảng 6): `auto-tick` 0,3 ở `tick1..3` câu 1; `auto-buzz` 0,35 khi sai; `auto-chime` 0,4 khi đúng.
- **Hình**: `theme: "pop"`, `aspects: ["9:16"]`, nền tối (đêm/sân khấu) để đèn chiếu và nút nổi bật.

## Làm video mới theo style này

1. Tạo `_lam-viec/<video>/`. Chép `mau-NOI-DUNG.json` thành `NOI-DUNG.json`, chép thư mục `assets/` sang, chép `skills/sales-video-pipeline/companies/heybay/company/logo.png` thành `assets/logo.png`.
2. Sửa `slug`, `title`, các dòng của bảng điểm, 3 câu hỏi (`question`, `answer`, `pick`, các mốc `…At` phải là chữ có trong lời thoại) và `lines` (viết theo format 8; mọi `fact` có nguồn thật, ghi vào `RESEARCH-SOURCES.md`).
3. `explainer.mjs validate` → `explainer.mjs preview --video` → gửi sale bản xem trước → sửa theo góp ý → sale OK mới `approve` → `deliver` (R017) → chép kết quả vào `SẢN PHẨM/<video>/`.
