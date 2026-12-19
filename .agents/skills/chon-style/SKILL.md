---
name: chon-style
description: Lệnh nhanh cho Sale HeyBay chọn 1 trong 5 style chủ đạo chính thức (1. Tiểu phẩm tin nhắn, 2. Đúng hay Sai, 3. 3 mẹo săn vé, 4. POV đặt vé, 5. Lịch bay mùa cao điểm — ưu tiên ngang 16:9 + nền film B-roll + chèn Meme phản ứng) TRƯỚC khi viết kịch bản và dựng Storyboard.
---

# `/chon-style` — Chọn 1 Trong 5 Style Chủ Đạo Chính Thức Của HeyBay

Nói tiếng Việt ngắn gọn, mỗi lần chỉ nhờ sale làm 1 việc. **Không tự chọn style thay sale.**

## 5 Style Chủ Đạo Chính Thức Của HeyBay (Có đủ 5 video demo trong `workspace/STYLE MẪU/`, mặc định ngang 16:9 + nền `look: "film"` + Meme)

1. **Style 1 — Tiểu phẩm tin nhắn (`1-tieu-pham-tin-nhan`):** `1 - Tiểu phẩm tin nhắn.mp4` — 2 giọng AI (HoaiMy + NamMinh), khách nhắn tin hỏi tình huống thực tế, HeyBay đáp duyên dáng + chữ meme phản ứng + thẻ minh chứng có nguồn.
2. **Style 2 — Đố vui "Đúng hay Sai?" (`2-dung-hay-sai`):** `2 - Đúng hay Sai.mp4` — 2 giọng AI, game show 3 câu đố, đếm ngược, lật đáp án + chữ meme + mẹo bay.
3. **Style 3 — 3 mẹo săn vé (`3-meo-san-ve`):** `3 - 3 mẹo săn vé.mp4` — Nhanh gọn, dễ lưu lại dùng dần; 3 mẹo thật gắn dịch vụ/nguồn uy tín.
4. **Style 4 — POV đặt vé (`4-pov-dat-ve`):** `4 - POV đặt vé.mp4` — Kể chuyện đời thường "thấy mình trong đó", 3 tình huống đặt vé + cách xử lý thật, kéo bình luận cực tốt.
5. **Style 5 — Lịch bay mùa cao điểm (`5-lich-bay-cao-diem`):** `5 - Lịch bay mùa cao điểm.mp4` — Rõ mốc ngày tháng mùa cao điểm (Tết, 30/4, hè, 2/9) kèm nguồn chính thức để khách lưu lại.

## Gói Chèn Meme Phản Ứng & Kho B-roll Quay Thật
- **Chèn Meme phản ứng:** Chữ meme động (`ỦA?!`, `KHOAN ĐÃ!`, `HÚ HỒN!`, `LẠI SAI!`, `CHUẨN LUÔN!`) với 3 hiệu ứng (`pop` / `shake` / `zoom`) + tiếng động vui (`auto-scratch`, `auto-ding`, `auto-pop`) mỗi 8–12 giây. An toàn bản quyền & luật Facebook/TikTok (không emoji trên đồ họa, không chế giễu khách).
- **Kho 11 clip B-roll quay thật (`look: "film"`):** Có sẵn tại `skills/sales-video-pipeline/companies/heybay/broll/` (sân bay, cửa sổ máy bay, mây, ống lồng, hoàng hôn, phố cổ, đèn lồng Tết...).

## Cách thực hiện
1. Hiển thị gọn **5 Style chủ đạo** ở trên và hỏi đúng 1 câu:
   *"Anh/chị chọn **Style số mấy (1–5)** và muốn chèn **Meme mức nào** (Vừa phải / Hài mạnh / Ít meme)?"*
2. Ghi lựa chọn vào `_lam-viec/<video>/STYLE.txt` (mặc định `CONG-TY.txt = heybay`, tỷ lệ `16:9`).
3. Sau khi sale chọn xong, chuyển sang `/viet-kich-ban` hoặc `/lam-video`:
   - Duyệt kịch bản chuẩn Facebook & TikTok → chạy `explainer.mjs preview --aspect 16:9` xuất **Storyboard (`PREVIEW_16x9.png`)** chờ sale duyệt → duyệt rồi mới chạy `approve` + `deliver` xuất MP4 16:9 (giọng phòng thu 48kHz/192k) + CapCut 5 track.
