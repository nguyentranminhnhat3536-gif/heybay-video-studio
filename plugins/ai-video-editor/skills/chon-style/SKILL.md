---
name: chon-style
description: Lệnh nhanh cho Sale xem video demo các style đã được sếp duyệt theo đúng công ty đang làm (HeyBay: 1. Tiểu phẩm tin nhắn, 2. Đúng hay Sai | HeySoft: 1. Editorial Chuyên Gia ERP, 2. Editorial Đồ Họa Fanpage) rồi chọn style TRƯỚC khi viết kịch bản/edit. Dùng khi sale gõ /chon-style, hỏi "có những style nào", "cho xem mẫu", và luôn chạy trước khi /lam-video dựng video đồ hoạ + giọng AI.
---

# `/chon-style` — Xem Demo Theo Đúng Công Ty Rồi Chọn Style

Nói tiếng Việt ngắn gọn, mỗi lần chỉ nhờ sale làm 1 việc. **Không tự chọn style thay sale, và tuyệt đối không trộn style giữa HeyBay và HeySoft.**

## Cách thực hiện

1. **Xác định công ty trước tiên (Tách biệt tuyệt đối — đọc `skills/sales-video-pipeline/COMPANIES.md`)**:
   - Đọc file `CONG-TY.txt` ở thư mục làm việc hiện tại (`heybay` hoặc `heysoft`).
   - Nếu chưa có `CONG-TY.txt` và tên thư mục / câu nói chưa chỉ rõ công ty → hỏi đúng 1 câu: *"Anh/chị đang làm video cho **HeyBay** (vé máy bay) hay **HeySoft** (phần mềm quản trị & Odoo ERP)?"*
2. **Đọc đúng thư viện style của công ty đó (`skills/sales-video-pipeline/companies/<cong-ty>/styles/README.md`)**:
   - **Nếu là `heybay`** (`Documents\Video-Sale-HeyBay\STYLE MẪU\`):
     - `1 - Tiểu phẩm tin nhắn.mp4`: khách nhắn tin hỏi ngây ngô, HeyBay trả lời, mỗi câu đùa kèm 1 mẹo có nguồn.
     - `2 - Đúng hay Sai.mp4`: game show 3 câu đố, đếm ngược, lật đáp án kèm kiến thức.
     - Hỏi: **"Anh/chị chọn style 1 (Tiểu phẩm tin nhắn) hay style 2 (Đúng hay Sai)?"**
   - **Nếu là `heysoft`** (`Documents\Video-Sale-HeySoft\STYLE MẪU\`):
     - `1 - Editorial Chuyên Gia ERP (9x16).mp4` (kèm bản `16x9`): mở đầu người nói thật khớp miệng trên nền văn phòng bokeh `f/1.8` + carousel 4 thẻ lướt ngang phát sáng `#2EE899` + 4 cảnh hệ sinh thái HEYSOFT ERP.
     - `2 - Editorial Đồ Họa Fanpage (9x16).mp4`: dựng thẳng từ **dữ liệu chữ của Sale** (không cần video quay mặt) thành 5 cảnh đồ họa `30fps` chuẩn Fanpage HEYSOFT.
     - Hỏi: **"Anh/chị chọn style 1 (Có clip người nói + Đồ họa ERP) hay style 2 (Đồ họa Fanpage dựng thẳng từ dữ liệu chữ của Sale)?"**
3. Có thể mở thư mục `STYLE MẪU` giúp sale xem trước (Windows: `explorer "STYLE MẪU"`).
4. Ghi lựa chọn vào `_lam-viec/<video>/CONG-TY.txt` và `_lam-viec/<video>/STYLE.txt`.
5. Chuyển sang dựng theo đúng công cụ riêng của công ty đã chọn:
   - **`heybay`**: chép `companies/heybay/styles/<style>/mau-NOI-DUNG.json` + `assets/` + `companies/heybay/company/logo.png` -> chạy `explainer.mjs preview` (R017) -> duyệt -> `approve` -> `deliver` -> kiểm tra `qa` trước khi chép vào `SẢN PHẨM/<video>/`.
   - **`heysoft`**: chép `companies/heysoft/styles/<style>/mau-NOI-DUNG-HEYSOFT.json` + `assets/` -> chạy `companies/heysoft/scripts/heysoft-editorial.mjs validate` -> `preview` (R017) -> duyệt -> `approve` -> `deliver` (tự động chạy cổng kiểm định chất lượng `qa` đạt PASS 100% trước khi xuất vào `SẢN PHẨM/<video>/`).
