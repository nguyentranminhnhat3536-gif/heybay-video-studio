# Bộ Định Tuyến Đa Công Ty (Multi-Company Isolation Router)

> **NGUYÊN TẮC BẮT BUỘC — TÁCH BIỆT TUYỆT ĐỐI (`ZERO CROSS-CONTAMINATION`)**:
> Bộ công cụ phục vụ **2 công ty hoàn toàn độc lập** với ngành hàng, màu thương hiệu, giọng điệu, quy tắc pháp lý và thư viện style riêng biệt:
> 1. **`heybay`** — **HeyBay** (Đại lý vé máy bay B2C · `https://heybay.vn`)
> 2. **`heysoft`** — **HEYSOFT** (Giải pháp phần mềm doanh nghiệp & Odoo ERP may đo B2B · `https://heysoft.vn`)
>
> **TUYỆT ĐỐI KHÔNG** dùng lẫn màu sắc, font chữ, logo, từ vựng, quy tắc cấm hay style của công ty này sang công ty kia.

---

## Cách Xác Định Công Ty Đang Làm Việc (Kiểm Tra Ngay Ở Đầu Mọi Lệnh)

1. **Bước 1 — Đọc file `CONG-TY.txt` trong thư mục làm việc hiện tại**:
   - Nếu `CONG-TY.txt` ghi `heybay` → khóa cứng vào **`companies/heybay/`**.
   - Nếu `CONG-TY.txt` ghi `heysoft` → khóa cứng vào **`companies/heysoft/`**.
2. **Bước 2 — Nếu chưa có `CONG-TY.txt`, kiểm tra tên thư mục hoặc câu lệnh của người dùng**:
   - Thư mục `Video-Sale-HeyBay` hoặc nhắc tới *HeyBay, vé máy bay, đặt vé, hãng bay, hành lý, visa quá cảnh* → `heybay`.
   - Thư mục `Video-Sale-HeySoft` hoặc nhắc tới *HeySoft, HEYSOFT, ERP, Odoo, phần mềm quản trị, kho, kế toán, CRM, MRP, POS, fanpage HeySoft* → `heysoft`.
3. **Bước 3 — Nếu vẫn chưa rõ**:
   - Dừng lại hỏi đúng **1 câu duy nhất**:
     *"Anh/chị đang làm video cho **HeyBay** (vé máy bay) hay **HeySoft** (phần mềm quản trị & Odoo ERP)?"*
   - Khi người dùng trả lời, ghi `heybay` hoặc `heysoft` vào `_lam-viec/<video>/CONG-TY.txt` để giữ cố định suốt dự án.

---

## Đường Dẫn Hồ Sơ & Thư Viện Style Theo Từng Công Ty

| Thành phần | Công ty `heybay` (Vé máy bay B2C) | Công ty `heysoft` (Phần mềm & Odoo ERP B2B) |
| :--- | :--- | :--- |
| **Hồ sơ thương hiệu** | `companies/heybay/company/BRAND.md` | `companies/heysoft/company/BRAND.md` |
| **Sản phẩm & USP chuẩn** | `companies/heybay/company/PRODUCTS.md` | `companies/heysoft/company/PRODUCTS.md` |
| **Đội ngũ & Từ riêng Whisper** | `companies/heybay/company/TEAM.md` | `companies/heysoft/company/TEAM.md` |
| **Logo chính hãng (thẻ trắng)** | `companies/heybay/company/logo.png` | `companies/heysoft/company/logo.png` |
| **Danh mục Style độc lập** | `companies/heybay/styles/README.md` (`1-tieu-pham-tin-nhan`, `2-dung-hay-sai`) | `companies/heysoft/styles/README.md` (`1-editorial-chuyen-gia-erp`, `2-editorial-do-hoa-fanpage`) |
| **Thư mục làm việc của Sale** | `Documents\Video-Sale-HeyBay\` | `Documents\Video-Sale-HeySoft\` |
| **Gói cài đặt phát cho Sale** | `dist/heybay-sales-video-kit.zip` (`npm run pack:sales -- --company heybay`) | `dist/heysoft-sales-video-kit.zip` (`npm run pack:sales -- --company heysoft`) |
