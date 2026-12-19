---
name: chon-style
description: Lệnh nhanh cho Sale HeyBay xem 2 style mẫu đã duyệt (1. Tiểu phẩm tin nhắn, 2. Đúng hay Sai — ưu tiên video ngang 16:9) rồi chọn style TRƯỚC khi viết kịch bản và dựng Storyboard.
---

# `/chon-style` — Chọn Kiểu Video Mẫu Của HeyBay

Nói tiếng Việt ngắn gọn, mỗi lần chỉ nhờ sale làm 1 việc. **Không tự chọn style thay sale.**

## Cách thực hiện

1. **Giới thiệu ngắn 2 style mẫu của HeyBay** (ưu tiên mặc định **video ngang 16:9**, có demo trong `workspace/STYLE MẪU/`):
   - **Style 1 — Tiểu phẩm tin nhắn (`1-tieu-pham-tin-nhan`)**: Khách nhắn tin hỏi tình huống thực tế, HeyBay trả lời duyên dáng, mỗi đoạn kèm 1 thẻ minh chứng có nguồn.
   - **Style 2 — Đố vui Đúng hay Sai (`2-dung-hay-sai`)**: Game show 3 câu đố, đếm ngược, lật đáp án kèm kiến thức hữu ích.
2. **Hỏi đúng 1 câu:** *"Anh/chị chọn **Style 1 (Tiểu phẩm tin nhắn)** hay **Style 2 (Đố vui Đúng hay Sai)**?"*
3. Ghi lựa chọn vào `_lam-viec/<video>/STYLE.txt` (mặc định `CONG-TY.txt = heybay`, tỷ lệ `16:9`).
4. Sau khi sale chọn xong, chuyển sang `/viet-kich-ban` (hoặc `/lam-video`):
   - Duyệt kịch bản chuẩn Facebook & TikTok → chạy `explainer.mjs preview --aspect 16:9` xuất **Storyboard (`PREVIEW_16x9.png`)** chờ sale duyệt → duyệt rồi mới chạy `approve` + `deliver` xuất MP4 16:9 + CapCut 5 track.
