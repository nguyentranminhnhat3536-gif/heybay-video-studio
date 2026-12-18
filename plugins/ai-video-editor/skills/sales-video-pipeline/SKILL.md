---
name: sales-video-pipeline
description: Quy trình làm video bán hàng & Fanpage A–Z cho nhân viên Sale với cơ chế cách ly đa công ty tuyệt đối (HeyBay vé máy bay vs HeySoft phần mềm Odoo ERP — không trộn style/màu/luật) và cổng kiểm định chất lượng video bắt buộc trước khi xuất.
---

# Sales Video Pipeline — Quy Trình Video Bán Hàng Đa Công Ty Cách Ly Tuyệt Đối

Người dùng là **nhân viên Sale / quản trị Fanpage, không phải kỹ thuật viên**. Nói ngắn gọn bằng tiếng Việt đời thường, mỗi bước chỉ nhờ Sale làm **một việc**.

## Bước Khởi Đầu Bắt Buộc — Định Tuyến & Cách Ly Công Ty (`COMPANIES.md`)
Trước mọi thao tác, đọc `COMPANIES.md` và xác định đúng công ty qua file `CONG-TY.txt` ở thư mục làm việc (`heybay` hoặc `heysoft`; nếu chưa có thì hỏi 1 câu duy nhất để khóa vào `_lam-viec/<video>/CONG-TY.txt`):
- **Nếu `heybay`** (`Documents\Video-Sale-HeyBay\`): chỉ đọc `companies/heybay/company/{BRAND,PRODUCTS,TEAM}.md`, `companies/heybay/company/logo.png` và `companies/heybay/styles/`.
- **Nếu `heysoft`** (`Documents\Video-Sale-HeySoft\`): chỉ đọc `companies/heysoft/company/{BRAND,PRODUCTS,TEAM}.md`, `companies/heysoft/company/logo.png` và `companies/heysoft/styles/`.
- **CẤM TUYỆT ĐỐI** lấy màu sắc, font chữ, logo, từ vựng, quy tắc cấm hay style của công ty này áp sang công ty kia.

## 3 Thư Mục Làm Việc Cố Định Của Sale
```
Video-Sale-HeyBay/  (hoặc Video-Sale-HeySoft/)
  CONG-TY.txt                                  ← khóa cứng "heybay" hoặc "heysoft"
  STYLE MẪU/                                   ← video demo chuẩn của RIÊNG công ty đó (chỉ để xem)
  SOURCE/<video>/                              ← video gốc Sale đưa. CHỈ ĐỌC — không bao giờ sửa/xoá/ghi đè
  Cảnh trám hoặc hình ảnh minh họa/            ← ảnh nền màu gốc (R012), ảnh minh chứng, RESEARCH-SOURCES.md
  SẢN PHẨM/<video>/                            ← chỉ xuất sau khi đạt QA 100%: MP4, CAPTION.txt, .srt, CapCut_*, qa-sheet, QA-REPORT.md
  _lam-viec/<video>/                           ← file trung gian của AI (NOI-DUNG*.json, SCRIPT.md, PREVIEW.md, work/)
```

## Lệnh Nhanh Cho Sale
`/help` (hoặc `/tro-giup`), `/chon-style`, `/lam-video`, `/viet-kich-ban`, `/tim-tai-nguyen`, `/sua-video`, `/mo-capcut`, `/dong-goi-sale`.

---

## Nhánh A — Quy Trình Riêng Cho HEYSOFT (`CONG-TY.txt = heysoft`)
1. **Chọn style (`/chon-style`)**:
   - **Style 1 (`1-editorial-chuyen-gia-erp`)**: Mở đầu người nói thật khớp miệng 100% (chống rung 2-pass `0.00px`, bokeh văn phòng `f/1.8`, tách nền Z-depth MediaPipe khử viền xanh, carousel 4 thẻ trượt ngang click nhích sáng `#2EE899`) + 4 cảnh đồ họa giải pháp HEYSOFT ERP.
   - **Style 2 (`2-editorial-do-hoa-fanpage`)**: Dựng thẳng từ **dữ liệu chữ của Sale** (nỗi đau vận hành, các phân hệ Odoo ERP, cam kết kỹ thuật, câu hỏi khách hàng) thành 5 cảnh đồ họa `30.00 fps` đăng Fanpage ngay mà không cần quay video.
2. **Soạn nội dung & Cổng xem trước (`R017`)**:
   - Đối chiếu `companies/heysoft/company/PRODUCTS.md` (0 bịa giá VND, 0 đọc số điện thoại, hiển thị `ZALO: 0365 036 006`, giữ tiêu đề phân hệ & bút dạ `100% MÃ NGUỒN & DỮ LIỆU` gọn trên 1 dòng).
   - Chạy `node "<heysoft>/scripts/heysoft-editorial.mjs" validate` → `preview` → gửi `PREVIEW.md` + `PREVIEW_*.png` chờ Sale duyệt.
3. **Render & Cổng Kiểm Định Chất Lượng Bắt Buộc Trước Khi Xuất (`qa`)**:
   - Sale duyệt → chạy `approve` → `deliver --out-dir "SẢN PHẨM/<video>"`.
   - Công cụ tự động chạy `heysoft-editorial.mjs qa` kiểm tra đủ 12 tiêu chí (`1080×1920`/`1920×1080`, `30.00 fps`, `yuv420p`, `bt709`, bitrate Fanpage, `48kHz stereo`, độ lệch A/V `<= 0.15s`, `-14 LUFS`, `True Peak <= -1.0 dBTP`, khung hình không đen, `.srt` sạch, CapCut kèm `MO-TRONG-CAPCUT.bat`, 0 rò rỉ dữ liệu HeyBay) + mở kiểm tra trực quan `qa-sheet` trước khi bàn giao.

---

## Nhánh B — Quy Trình Riêng Cho HeyBay (`CONG-TY.txt = heybay`)
1. **Chọn style (`/chon-style`)** cho video đồ họa + giọng AI: **Style 1 (`1-tieu-pham-tin-nhan`)** hoặc **Style 2 (`2-dung-hay-sai`)** từ `companies/heybay/styles/`.
2. **Dựng video giải thích / hài kiến thức (`explainer.mjs`)**:
   - Chép `mau-NOI-DUNG.json` + `assets/` + `companies/heybay/company/logo.png` vào `_lam-viec/<video>/`.
   - Chạy `explainer.mjs validate` → `preview` (`PREVIEW.md` + `PREVIEW_*.png` — luật R017) → chờ Sale duyệt → `approve` → `deliver` → kiểm tra `QA-REPORT.md` & `qa-sheet` trước khi chép sang `SẢN PHẨM/<video>/`.
3. **Dựng video Sale tự quay trong `SOURCE/<video>/` (`standalone-video-edit.mjs`)**:
   - `probe` → `rough-cut --lang vi --vocab ...` → chờ Sale duyệt `CUT-LIST.md` → `make-timeline --brand companies/heybay/company/BRAND.md` → mở `open-editor` xem trước (R017) → `deliver` → kiểm tra `probe --loudness` & `qa-sheet.png` trước khi báo hoàn tất.

---

## Sửa Đổi Theo Góp Ý (Bước 5) & Đóng Gói Riêng Từng Công Ty
- Sale góp ý → lập `REVISION-PLAN.md` ánh xạ 1-1 → chờ xác nhận → render lại → chạy lại cổng kiểm định chất lượng `qa` trước khi xuất bản mới (bản cũ dời vào `ban-cu-N/`).
- Đóng gói bộ cài riêng cho từng đội Sale (không bao giờ lẫn dữ liệu giữa hai công ty):
  - `npm run pack:sales -- --company heybay` → `dist/heybay-sales-video-kit.zip` (`Documents\Video-Sale-HeyBay\`)
  - `npm run pack:sales -- --company heysoft` → `dist/heysoft-sales-video-kit.zip` (`Documents\Video-Sale-HeySoft\`)
  - `npm run pack:sales` (mặc định) → đóng gói tách riêng đồng thời cả 2 gói `.zip`.
