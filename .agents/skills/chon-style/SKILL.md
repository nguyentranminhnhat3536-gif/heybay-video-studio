---
name: chon-style
description: Lệnh nhanh cho Sale HeyBay chọn 1 trong 5 style chủ đạo (ưu tiên ngang 16:9 + chèn Meme phản ứng duyên dáng) TRƯỚC khi viết kịch bản và dựng Storyboard.
---

# `/chon-style` — Chọn 1 Trong 5 Style Chủ Đạo Của HeyBay (+ Chèn Meme)

Nói tiếng Việt ngắn gọn, mỗi lần chỉ nhờ sale làm 1 việc. **Không tự chọn style thay sale.**

## 5 Style Chủ Đạo Của HeyBay (Ưu tiên mặc định ngang 16:9)

1. **Style 1 — Tiểu phẩm tin nhắn (`chat` + Meme):** Khách nhắn tin hỏi tình huống thực tế, HeyBay đáp duyên dáng + chữ meme giật/rung + thẻ minh chứng có nguồn. *(Có sẵn video mẫu: `1 - Tiểu phẩm tin nhắn.mp4`)*.
2. **Style 2 — Đố vui "Đúng hay Sai?" (`quiz` + Meme):** Game show 3 câu đố, đếm ngược, lật đáp án + phản ứng meme + mẹo bay có nguồn. *(Có sẵn video mẫu: `2 - Đúng hay Sai.mp4`)*.
3. **Style 3 — 3 Sai lầm / Sự thật bất ngờ (`myth-fact` + Meme):** Bóc 3 hiểu lầm khách hay dính (hành lý, đổi vé, săn vé sát ngày) kèm hiệu ứng đối lập + chữ meme phản ứng.
4. **Style 4 — Bản đồ đường bay & Mẹo chặng (`route` + `rule` + `point`):** Giới thiệu chặng bay hot, giờ bay đẹp, quy định hành lý/visa trực quan trên bản đồ đường bay.
5. **Style 5 — Sale tự quay + Chèn Meme & Đồ họa (`SOURCE/`):** Sale tự quay clip nói chuyện, AI tự cắt khoảng lặng, chèn chữ meme phản ứng, SFX vui, thẻ minh chứng và phụ đề nổi bật.

## Gói Chèn Meme Phản Ứng (áp dụng cho cả 5 style)
- Dùng chữ meme phản ứng (`ỦA?!`, `KHOAN ĐÃ!`, `HÚ HỒN!`, `LẠI SAI!`, `CHUẨN LUÔN!`, `GÌ VẬY TRỜI?!`) kèm 3 hiệu ứng động (`pop` nảy, `shake` rung cảnh, `zoom` giật màn hình) + SFX vui (`auto-scratch`, `auto-ding`, `auto-pop`) mỗi 8–12 giây.
- **An toàn bản quyền & luật Facebook/TikTok:** Không dùng ảnh/clip meme dính bản quyền hoặc chế giễu khách; không chèn emoji lên đồ họa. Nếu sale có ảnh/clip meme riêng không bản quyền → bỏ vào `Cảnh trám hoặc hình ảnh minh họa/`.

## Cách thực hiện
1. Hiển thị gọn bảng **5 Style chủ đạo** ở trên và hỏi đúng 1 câu:
   *"Anh/chị chọn **Style số mấy (1–5)** và muốn chèn **Meme mức nào** (Vừa phải / Hài mạnh / Ít meme)?"*
2. Ghi lựa chọn vào `_lam-viec/<video>/STYLE.txt` (mặc định `CONG-TY.txt = heybay`, tỷ lệ `16:9`).
3. Sau khi sale chọn xong, chuyển sang `/viet-kich-ban` hoặc `/lam-video`:
   - Duyệt kịch bản chuẩn Facebook & TikTok → chạy `explainer.mjs preview --aspect 16:9` xuất **Storyboard (`PREVIEW_16x9.png`)** chờ sale duyệt → duyệt rồi mới chạy `approve` + `deliver` xuất MP4 16:9 + CapCut 5 track.
