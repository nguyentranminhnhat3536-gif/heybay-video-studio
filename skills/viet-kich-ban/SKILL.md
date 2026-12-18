---
name: viet-kich-ban
description: Lệnh nhanh cho Sale viết kịch bản video ngắn bán hàng 30–60 giây (TikTok, Reels, Shorts, Zalo) với hook 3 giây đầu, lời thoại dễ đọc, gợi ý cảnh quay/B-roll và CTA chốt khách.
---

# `/viet-kich-ban` — Viết Kịch Bản Video Bán Hàng Nhanh

Lệnh rút gọn cho Sale gọi trực tiếp quy trình viết kịch bản bán hàng.

## Cách thực hiện

1. Xác định công ty qua `CONG-TY.txt` (`skills/sales-video-pipeline/COMPANIES.md`), đọc ngay `skills/sales-script-writer/SKILL.md` và hồ sơ thương hiệu riêng tại `skills/sales-video-pipeline/companies/<cong-ty>/company/` (`BRAND.md`, `PRODUCTS.md`).
2. Nếu video là đồ hoạ + giọng AI: kiểm tra đã chọn style chưa (`_lam-viec/<video>/STYLE.txt`); chưa thì chạy `/chon-style` trước (HeyBay dùng style 1 chat / style 2 quiz; HeySoft dùng style 1 chuyên gia + ERP / style 2 đồ họa Fanpage).
3. Nếu Sale mới chỉ nêu ngắn gọn chủ đề, hỏi nhanh tối đa **2–3 câu ngắn** (sản phẩm/dịch vụ, nỗi đau khách hay gặp, muốn quay mặt hay dùng giọng đọc + B-roll) — hoặc nếu đã đủ ý thì viết luôn 2 phương án hook để Sale chọn.
4. Xuất kịch bản gọn gàng, dễ đọc trên điện thoại:
   - **Hook 3 giây đầu** (đánh thẳng nỗi đau/bí mật)
   - **Thân bài** chia từng câu ngắn dễ đọc (có ghi chú cảnh quay / hình minh chứng cần chèn)
   - **CTA** rõ hotline/Zalo/website theo đúng `BRAND.md`
   - **Danh sách từ riêng** (tên thương hiệu, hãng bay, mã vé) để bước edit chép lời không sai chính tả
5. Kết thúc bằng gợi ý bước tiếp:
   - *"Anh/chị duyệt kịch bản này chưa? Duyệt rồi nếu chưa có ảnh/clip minh họa thì gõ `/tim-tai-nguyen`, hoặc muốn dựng luôn thành video thì gõ `/lam-video` nhé!"*
