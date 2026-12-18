---
name: lam-video
description: Lệnh nhanh cho Sale bắt đầu làm video bán hàng / Fanpage từ A–Z theo đúng công ty đang làm (HeyBay hoặc HeySoft — tách biệt tuyệt đối, không trộn style). Luôn giữ đúng 3 thư mục cố định, dừng duyệt bản xem trước và kiểm định chất lượng QA đạt 100% trước khi xuất.
---

# `/lam-video` — Làm Video Bán Hàng & Fanpage Từ A–Z (Cho Sale)

Nói tiếng Việt ngắn gọn, dễ hiểu, không dùng thuật ngữ kỹ thuật, mỗi bước chỉ nhờ Sale làm 1 việc.

## Cách thực hiện

1. **Bước 0 — Khóa cứng đúng công ty (Tuyệt đối không trộn lẫn HeyBay & HeySoft)**:
   - Đọc `skills/sales-video-pipeline/COMPANIES.md` và kiểm tra file `CONG-TY.txt` ở thư mục hiện tại (`heybay` hoặc `heysoft`).
   - Nếu chưa xác định được công ty → hỏi ngay 1 câu: *"Anh/chị đang làm video cho **HeyBay** (vé máy bay) hay **HeySoft** (phần mềm quản trị & Odoo ERP)?"* rồi ghi vào `_lam-viec/<video>/CONG-TY.txt`.
   - Chỉ đọc hồ sơ trong `skills/sales-video-pipeline/companies/<cong-ty>/company/` (`BRAND.md`, `PRODUCTS.md`, `TEAM.md`) và thư viện style trong `skills/sales-video-pipeline/companies/<cong-ty>/styles/`.

2. **Chọn style trước khi dựng (`/chon-style`)**:
   - Nếu chưa có `_lam-viec/<video>/STYLE.txt`, chạy `skills/chon-style/SKILL.md` để mời Sale xem demo trong `STYLE MẪU/` của đúng công ty đó rồi chọn style (không tự chọn thay Sale).

3. **Thực hiện theo đúng công ty đã khóa**:
   - **Nếu là `heysoft` (Fanpage & Kênh B2B HEYSOFT · `ZALO: 0365 036 006`)**:
     - **Style 2 (`2-editorial-do-hoa-fanpage` — Khi Sale chỉ đưa dữ liệu chữ / chủ đề Fanpage)**:
       1. Đối chiếu dữ liệu Sale đưa với `companies/heysoft/company/PRODUCTS.md` (0 bịa giá VND, 0 đọc số điện thoại, giữ tiêu đề thẻ trên 1 dòng).
       2. **Biên đạo cảnh thiên biến vạn hóa theo từng kịch bản riêng (`version: 2`, mảng `scenes[]` linh hoạt 2–12 cảnh — luật R021)**: tuyệt đối không đóng khung cứng 5 cảnh cố định hay dùng lại 2 ảnh nền văn phòng cũ; chọn ảnh/clip nền đúng ngành khách hàng (xưởng sản xuất, kho vận, bán lẻ, dịch vụ…) và kết hợp tự do 9 loại cảnh (`story-incident`, `hook-stat`, `flow-pipeline`, `hook-carousel`, `compare`, `modules-carousel`, `proof-showcase`, `checklist-cards`, `cta`) cùng cảnh **`custom` (HTML/CSS/JS độc bản theo ẩn dụ riêng của kịch bản)**.
       3. Chạy `heysoft-editorial.mjs validate` → `heysoft-editorial.mjs preview` (`PREVIEW.md` + `PREVIEW_9x16.png` hiển thị đủ ảnh nền thật — luật R017) → **DỪNG chờ Sale duyệt**.
       4. Sale OK → chạy `heysoft-editorial.mjs approve` → `heysoft-editorial.mjs deliver --out-dir "SẢN PHẨM/<video>"`.
     - **Style 1 (`1-editorial-chuyen-gia-erp` — Khi có clip người nói trong `SOURCE/<video>/`)**:
       1. Đo `video-kit.mjs probe` + chép lời `transcribe --vocab ...` file trong `SOURCE/<video>/` (chỉ đọc, không sửa file gốc), lập `DRAFT-PLAN.md` chờ Sale duyệt mốc cắt.
       2. Chống rung 2-pass `vidstab` + tách nền MediaPipe trên phông văn phòng bokeh `f/1.8` khử viền xanh + ghép các cảnh đồ họa HEYSOFT ERP biên đạo riêng cho chủ đề người nói.
   - **Nếu là `heybay` (Đại lý vé máy bay · `https://heybay.vn`)**:
     - Nếu chưa có tài nguyên → gọi `skills/auto-asset-researcher/SKILL.md`.
     - Nếu làm video đồ họa (`1-tieu-pham-tin-nhan` hoặc `2-dung-hay-sai`) → chép `mau-NOI-DUNG.json` + `assets/` + `companies/heybay/company/logo.png` vào `_lam-viec/<video>/`, chạy `explainer.mjs preview` (R017) → chờ Sale duyệt → `approve` → `deliver`.
     - Nếu Sale tự quay video trong `SOURCE/<video>/` → chạy `standalone-video-edit.mjs` (`probe` → `rough-cut` → duyệt `CUT-LIST.md` → `make-timeline` → `open-editor` xem trước → `deliver`).

4. **Cổng Kiểm Tra Chất Lượng Video Bắt Buộc Trước Khi Xuất Sang `SẢN PHẨM/`**:
   - **KHÔNG BAO GIỜ** giao file MP4 cho Sale khi chưa kiểm định xong cả thông số kỹ thuật lẫn hình ảnh thực tế:
     - Với `heysoft`: bắt buộc chạy `heysoft-editorial.mjs qa "SẢN PHẨM/<video>"` đạt **`PASS 100%`** (`1080×1920` / `1920×1080`, đúng `30.00 fps`, `yuv420p`, chuẩn màu `bt709`, `-14 LUFS`, `True Peak <= -1.0 dBTP`, 0 đọc số, 0 bịa giá, 0 lẫn nội dung HeyBay, đủ CapCut + `MO-TRONG-CAPCUT.bat`).
     - Với `heybay`: bắt buộc chạy `explainer.mjs qa` hoặc `video-kit.mjs probe --loudness` + `contact-sheet`.
     - Mở xem trực tiếp ảnh lưới `qa-sheet` để chắc chắn không rớt dòng xấu, không che mặt, phụ đề nằm gọn trong vùng an toàn.

5. **Bàn giao gọn gàng**:
   - Báo rõ đường dẫn trong `SẢN PHẨM/<video>/`, nêu minh bạch những mục đã kiểm tra (`QA-REPORT.md`, `qa-sheet`) và gợi ý `/sua-video`, `/mo-capcut` hoặc `/dong-goi-sale`.
