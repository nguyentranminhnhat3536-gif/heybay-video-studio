---
name: viet-kich-ban
description: Lệnh nhanh cho Sale viết kịch bản video ngắn bán hàng 30–60 giây (TikTok, Reels, Shorts, Zalo) với hook 3 giây đầu, lời thoại dễ đọc, gợi ý cảnh quay/B-roll và CTA chốt khách.
---

# `/viet-kich-ban` — Viết Kịch Bản Video Bán Hàng Nhanh

Lệnh rút gọn cho Sale gọi trực tiếp quy trình viết kịch bản bán hàng.

## Cách thực hiện

1. Xác định công ty qua `CONG-TY.txt` (mặc định `heybay`), đọc ngay `skills/sales-script-writer/SKILL.md` và hồ sơ thương hiệu tại `skills/sales-video-pipeline/companies/heybay/company/` (`BRAND.md`, `PRODUCTS.md`).
2. Nếu video là đồ hoạ + giọng AI: kiểm tra đã chọn style chưa (`_lam-viec/<video>/STYLE.txt`); chưa thì chạy `/chon-style` trước (HeyBay dùng style 1 chat / style 2 quiz, **ưu tiên mặc định video ngang 16:9**).
3. Nếu Sale mới chỉ nêu ngắn gọn chủ đề, hỏi nhanh tối đa **2–3 câu ngắn** (sản phẩm/chặng bay, nỗi đau khách hay gặp, muốn quay mặt hay dùng giọng đọc + B-roll) — hoặc nếu đã đủ ý thì viết luôn 2–3 phương án hook để Sale chọn.
4. Xuất kịch bản gọn gàng, tuân thủ nghiêm ngặt luật Facebook & TikTok:
   - **Hook 3 giây đầu** (đánh thẳng nỗi đau/bí mật, không giật tít vi phạm)
   - **Thân bài** chia từng câu ngắn ≤ 15 từ dễ đọc (có ghi chú cảnh quay / hình minh chứng cần chèn)
   - **2 bản CTA & Caption riêng:** bản **Facebook** (có Zalo/Hotline theo `BRAND.md`) và bản **TikTok** (chỉ kêu gọi nhắn tin/comment, **không** nhắc chữ "Zalo", "Facebook", "chuyển khoản" hay SĐT)
   - **Danh sách từ riêng** (tên thương hiệu, hãng bay, mã vé) để bước edit chép lời không sai chính tả
5. Kết thúc bằng bước duyệt kịch bản & nhắc cổng **xem Storyboard trước khi render**:
   - *"Anh/chị duyệt kịch bản này chưa? Duyệt rồi mình sẽ dựng **Storyboard xem trước (`PREVIEW_16x9.png` + `PREVIEW.md`)** để anh/chị kiểm tra từng khung hình trước khi render MP4 + xuất CapCut nhé!"*
