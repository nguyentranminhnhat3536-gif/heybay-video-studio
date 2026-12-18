---
name: dong-goi-sale
description: Lệnh nhanh cho Sale đóng gói toàn bộ dự án video thành đúng 3 thư mục cố định (SOURCE, Cảnh trám hoặc hình ảnh minh họa, SẢN PHẨM) kèm tệp .zip chuẩn UTF-8 và hướng dẫn/caption đăng bài để gửi nhóm hoặc chuyển máy khác.
---

# `/dong-goi-sale` — Đóng Gói 3 Thư Mục & File `.zip` Bàn Giao Sale

Lệnh rút gọn để đóng gói 1 dự án video hoàn chỉnh (hoặc đóng gói cả bộ Plugin chuyển sang máy mới) chỉ bằng 1 câu nói.

## Cách thực hiện

1. **Đóng gói bàn giao 1 dự án video cho team Sale (mặc định)**:
   - Chạy:
     ```bash
     node scripts/video-kit.mjs package-handoff <slug> --out "dist/BanGiao_Sale_<TenDuAn>" --name "BanGiao_Sale_<TenDuAn>" --zip --json
     ```
   - Tự động gom gọn vào đúng **3 thư mục chuẩn**:
     - `SOURCE/` — chỉ **đầu vào gốc**: video sale quay (không sửa), kịch bản đã duyệt.
     - `Cảnh trám hoặc hình ảnh minh họa/` — ảnh/clip B-roll màu gốc, ảnh nền, thẻ minh chứng bo góc Glow PNG, `RESEARCH-SOURCES.md` (nguồn + bản quyền).
     - `SẢN PHẨM/` — **mọi thứ bàn giao**: video MP4 hoàn chỉnh (`9:16` / `16:9`), ảnh bìa, `CAPTION_DANG_BAI_VA_HUONG_DAN_SALE.md`, phụ đề `.srt`, ảnh QA, dự án CapCut tách lớp kèm `MO-TRONG-CAPCUT.bat`.
   - (Luật `[R015]`.)
   - Nén thành `.zip` chuẩn **UTF-8** để tên thư mục tiếng Việt không bao giờ bị lỗi font trên Windows/macOS.
2. **Nếu muốn đóng gói bộ Plugin + Skills chuyển sang máy tính của Sale (tách riêng từng công ty)**:
   - Chạy `npm run pack:sales -- --company heysoft` (ra `dist/heysoft-sales-video-kit.zip`) hoặc `npm run pack:sales -- --company heybay` (ra `dist/heybay-sales-video-kit.zip`), hoặc `npm run pack:sales` để xuất đồng thời cả 2 bộ riêng biệt kèm `CAI-DAT.bat` (Windows) & `install-sales-kit.sh` (macOS).
3. Trả link mở trực tiếp tới tệp `.zip` và báo dung lượng + số lượng file trong từng thư mục.
