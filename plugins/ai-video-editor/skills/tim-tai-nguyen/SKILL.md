---
name: tim-tai-nguyen
description: Lệnh nhanh cho Sale tự động tìm số liệu thật, màu thương hiệu theo đúng công ty (HeyBay hoặc HeySoft), chụp ảnh minh chứng (làm thẻ bo góc Glow) và tải ảnh/clip B-roll màu gốc miễn phí bản quyền vào thư mục Cảnh trám hoặc hình ảnh minh họa/.
---

# `/tim-tai-nguyen` — Tự Động Tìm B-Roll & Hình Ảnh Minh Chứng (Tách Biệt Công Ty)

Lệnh rút gọn cho Sale khi **chưa có ảnh nền, cảnh trám hoặc hình ảnh minh chứng** để làm video.

## Cách thực hiện

1. Xác định công ty qua `CONG-TY.txt` (`skills/sales-video-pipeline/COMPANIES.md`), rồi đọc `skills/auto-asset-researcher/SKILL.md`.
2. Tự động thu thập theo chủ đề Sale yêu cầu:
   - **Màu thương hiệu & USP thật** từ `skills/sales-video-pipeline/companies/<cong-ty>/company/BRAND.md` và `PRODUCTS.md` (tuyệt đối không lấy nhầm hồ sơ công ty kia).
   - **Số liệu & quy định chính thống** (tuyệt đối không bịa số liệu hay mức giá VND).
   - **Hình ảnh minh chứng sạch quảng cáo** để làm thẻ bo góc phát sáng (Glow PNG).
   - **Ảnh/clip B-roll màu gốc tự nhiên** miễn phí thương mại (Unsplash / Pexels / Pixabay, không watermark, không logo đối thủ — luật R012).
3. Lưu toàn bộ tài nguyên vào `Cảnh trám hoặc hình ảnh minh họa/<video>/` kèm `RESEARCH-SOURCES.md` ghi rõ link nguồn & bản quyền.
4. **Dừng trình Sale xem trước** (tạo contact sheet xem nhanh tất cả ảnh tìm được) trước khi đưa vào dựng video (`/lam-video`).
