# Style 4 (HeyBay) — POV: Tình Huống Đặt Vé Ai Cũng Gặp (sếp duyệt 01/12/2026)

- **Video demo**: `STYLE MẪU\4 - POV đặt vé.mp4` · **Storyboard**: `STORYBOARD_9x16.png` (~40 giây, dọc 9:16)
- **Cảm giác**: người xem "thấy mình trong đó" (kiểu POV đang nổi trên TikTok/Reels), rồi kể chuyện tương tự mình từng gặp ở phần bình luận.
- **Hợp khi**: có 3 tình huống đời thường khi đặt vé (vé rẻ bất ngờ, đổi giờ bay ban đêm, chưa chốt lịch…), mỗi tình huống có cách xử lý thật.
- **Giọng**: 1 giọng nữ `vi-VN-HoaiMyNeural` +10%, `theme: "pop"`; chữ phản ứng ("DỪNG LẠI!", "BÌNH TĨNH!", "KHỎI LO!") + `auto-scratch` nhẹ.

## Cấu trúc
| Cảnh | Nội dung |
|---|---|
| `hook-board` | Bảng "TÌNH HUỐNG / XỬ LÝ" 3 dòng + con dấu "BẠN GẶP CHƯA?" |
| 3 cảnh `point` | Nhãn "POV 1/3", tiêu đề tình huống (từ khoá màu nhấn), chữ phản ứng, thẻ minh chứng `proof` (nguồn + câu xử lý) |
| `cta` | câu hỏi mở "Bạn từng gặp chuyện giống vậy?" + nút "Kể cho HeyBay nghe" + viên Zalo (không xin comment số: Facebook giảm hiển thị) |

- Lời đọc nói "Tình huống một…" (không đọc chữ "POV" cho TTS), còn trên hình ghi "POV".
- Thẻ minh chứng: chỉ dùng nguồn chính thức (VD Công an tỉnh Quảng Ninh về OTP) hoặc dịch vụ trong `PRODUCTS.md`. Tình huống visa phải có nguồn chính phủ + ngày kiểm chứng.
- Hài nhẹ, không chế giễu khách, không chê đại lý khác.

## Làm video mới
Chép `NOI-DUNG.json` + `assets/` → đổi 3 tình huống (`title`, `body`, `react.at`, `panelAt` phải là chữ có trong lời đọc) → `validate` → `preview --video` → duyệt → `approve` → `deliver`.
