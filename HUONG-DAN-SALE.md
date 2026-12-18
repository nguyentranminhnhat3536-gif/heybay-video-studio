# Hướng dẫn làm video bán hàng & Fanpage — dành cho Sale / Marketing

> Không cần biết dựng phim chuyên sâu. Bạn chỉ cần: **mở đúng thư mục công ty → chọn style hoặc dán dữ liệu Sale → xem bản nháp → bấm duyệt.** Hệ thống tự động kiểm định chất lượng hình ảnh & âm thanh trước khi xuất file đăng ngay.

---

## Cài đặt tách biệt theo từng công ty (chỉ làm 1 lần)

Hai công ty **HeyBay** và **HEYSOFT** được đóng gói thành **2 bộ hoàn toàn độc lập** để màu thương hiệu, logo, từ vựng và quy tắc pháp lý **không bao giờ ảnh hưởng lẫn nhau**:

| Công ty | File cài đặt | Thư mục làm việc riêng (mở trong Antigravity / Claude Code) | Định danh khoá cứng |
|---|---|---|---|
| **HeyBay** *(Đại lý vé máy bay — B2C)* | `heybay-sales-video-kit.zip` | `Documents\Video-Sale-HeyBay` | `CONG-TY.txt` = `heybay` |
| **HEYSOFT** *(Phần mềm quản trị & Odoo ERP may đo — B2B / Fanpage)* | `heysoft-sales-video-kit.zip` | `Documents\Video-Sale-HeySoft` | `CONG-TY.txt` = `heysoft` |

### Các bước cài:
1. Giải nén đúng file `.zip` của công ty bạn phụ trách → bấm đúp **`CAI-DAT.bat`** (Windows) hoặc chạy `./install-sales-kit.sh` (macOS) → trả lời `Y`.
2. Mở **Antigravity** (hoặc **Claude Desktop** → tab **Code**) → mở đúng thư mục `Documents\Video-Sale-HeyBay` hoặc `Documents\Video-Sale-HeySoft`.
3. Gõ: `Kiểm tra máy` → hệ thống báo mọi thứ OK là sẵn sàng.

*(Muốn tự chỉnh thêm trong CapCut PC: cài sẵn CapCut Desktop.)*

---

## 3 thư mục cố định bạn dùng hằng ngày

Trong thư mục làm việc của mỗi công ty luôn có sẵn 3 thư mục chính + thư mục `STYLE MẪU`:

| Thư mục | Bạn làm gì |
|---|---|
| **SOURCE** | Bỏ video quay gốc hoặc dữ liệu đầu vào của Sale (mỗi video 1 thư mục con, VD `SOURCE\2026-11-28_erp-kho-san-xuat`). AI chỉ đọc, không bao giờ ghi đè. |
| **Cảnh trám hoặc hình ảnh minh họa** | Bỏ ảnh nền, ảnh giao diện phần mềm, ảnh minh chứng muốn chèn (hoặc để AI tự tìm ảnh miễn phí bản quyền). |
| **SẢN PHẨM** | Nhận video MP4 đã qua kiểm định chất lượng (`QA-REPORT.md`), phụ đề `.srt`, `CAPTION.txt` và dự án `_CapCut` kèm `MO-TRONG-CAPCUT.bat`. |

Thư mục `_lam-viec` là nơi xử lý nháp của AI, bạn không cần mở.

---

## Chọn Style chuẩn của từng công ty (`/chon-style`)

Mở thư mục **`STYLE MẪU`** để xem video demo đã duyệt của đúng công ty bạn đang làm, rồi gõ `/chon-style`:

### A. Bộ Style của HEYSOFT (`Documents\Video-Sale-HeySoft\STYLE MẪU`)
Chuyên trị nội dung **Fanpage / Reels / YouTube B2B** tông tối `#0D1117` + xanh ngọc `#05C074`, hiệu ứng kính mờ và chữ chuyển động 30fps:

| Style HEYSOFT | Video mẫu trong `STYLE MẪU` | Khi nào dùng |
|---|---|---|
| **Style 1 — Editorial Chuyên Gia ERP** *(Người nói thật + Đồ họa)* | `1 - Editorial Chuyên Gia ERP (9x16).mp4` & `(16x9).mp4` | Khi có clip sếp/chuyên gia nói câu mở đầu 5–10 giây (giữ giọng thật khớp miệng 100%), sau đó chuyển sang 4 cảnh đồ họa phân hệ ERP + cam kết bàn giao 100% mã nguồn. |
| **Style 2 — Editorial Đồ Họa Fanpage** *(100% từ dữ liệu chữ Sale)* | `2 - Editorial Đồ Họa Fanpage (9x16).mp4` | **Dành riêng cho biên tập Fanpage nhanh:** Sale chỉ cần đưa dữ liệu dạng chữ (ngành khách, nỗi đau Excel/giấy tờ, phân hệ ERP giải quyết) — **không cần quay video người nói**, hệ thống tự dựng trọn gói 5 cảnh đồ họa 30fps + giọng đọc AI chuẩn phát sóng. |

### B. Bộ Style của HeyBay (`Documents\Video-Sale-HeyBay\STYLE MẪU`)
Chuyên trị video ngắn vui nhộn, dễ hiểu cho khách lẻ đặt vé máy bay / kiểm tra visa quá cảnh:

| Style HeyBay | Video mẫu trong `STYLE MẪU` | Khi nào dùng |
|---|---|---|
| **Style 1 — Tiểu phẩm tin nhắn** | `1 - Tiểu phẩm tin nhắn.mp4` | Tình huống khách nhắn hỏi ngây ngô (vé Tết, hành lý, đổi vé, transit…). |
| **Style 2 — Đúng hay Sai?** | `2 - Đúng hay Sai.mp4` | Đố vui 3 giây giải thích hiểu lầm phổ biến khi bay nội địa / quốc tế. |

---

## Cách dùng nhanh nhất cho Fanpage HEYSOFT (chỉ cần đưa dữ liệu Sale)

Nếu bạn làm Fanpage cho **HEYSOFT** và chỉ có thông tin thô từ đội Sale, gõ ngay:
```text
/lam-video Style 2 cho Fanpage HEYSOFT:
- Khách hàng mục tiêu: Doanh nghiệp sản xuất & phân phối 30–100 nhân sự
- Nỗi đau thực tế: Kho lệch số liệu với kế toán, báo giá chậm, cuối tháng mới chốt được công nợ
- Giải pháp HEYSOFT nhấn mạnh: Quản lý Kho, Kế toán, Sản xuất MRP, Bán hàng & CRM trên 1 cơ sở dữ liệu Odoo may đo
- Mục tiêu: Khách nhắn Zalo đặt lịch xem Demo ERP thực tế
```
Quy trình tự động diễn ra qua 3 bước an toàn:
1. **Duyệt kịch bản & JSON nội dung**: AI lên kịch bản 5 cảnh bám sát dữ liệu thật của HEYSOFT (không bịa giá VND, không lẫn từ khoá công ty khác).
2. **Xem trước bảng phân cảnh (`PREVIEW.md` + ảnh chụp 5 cảnh)**: Bạn kiểm tra câu chữ trên từng thẻ đồ họa. Muốn đổi chữ cảnh nào cứ nhắn theo số cảnh; ưng ý gõ `Duyệt, render`.
3. **Kiểm định chất lượng tự động (`QA-REPORT.md`) rồi mới xuất**: Trước khi chép vào `SẢN PHẨM\<tên-video>`, hệ thống tự động đo kiểm độ phân giải, tốc độ khung hình chuẩn `30.00fps`, không gian màu `bt709 / yuv420p` (đăng Facebook Reels không bị bệt màu tối), âm lượng `-14 LUFS`, đỉnh âm `<= -1.0 dBTP` và tạo bảng ảnh `qa-sheet` để kiểm tra vùng an toàn chữ.

---

## Quy trình 5 bước khi Sale tự quay video người nói

```
1. Kịch bản  →  2. Quay  →  3. Duyệt cắt & Xem trước  →  4. Kiểm định QA & Xuất  →  5. Góp ý
   (duyệt)                     (duyệt)                      (tự động kiểm tra)         (AI học)
```

### Bước 1 — Viết kịch bản (`/viet-kich-ban`)
Gõ vào AI:
```text
Làm video mới. Em muốn giới thiệu [sản phẩm / giải pháp] cho [nhóm khách hàng], họ đang gặp [nỗi đau gì].
Mục tiêu: khách nhắn Zalo tư vấn. Thời lượng khoảng 45–60 giây.
```
Ưng kịch bản thì gõ: `OK kịch bản`.

### Bước 2 — Quay (nếu quay người thật hoặc dùng HeySoft Style 1)
- Quay rõ nét, ánh sáng hướng vào mặt, nơi yên tĩnh.
- **Nói vấp? Im lặng 2 giây rồi đọc lại cả câu** — AI tự cắt bỏ câu vấp.
- Bỏ video gốc vào **`SOURCE\<tên-video>`**.

### Bước 3 — Duyệt nháp & Xem trước
Gõ:
```text
Em bỏ tư liệu ở SOURCE\<tên-video> rồi, dựng giúp em.
```
AI gửi **danh sách cắt (`DRAFT-PLAN.md`)** và **bản xem trước (`PREVIEW.md`)**. Bạn gõ `Duyệt, render` thì AI mới bắt đầu kết xuất.

### Bước 4 — Kiểm định chất lượng & Nhận sản phẩm
Trong **`SẢN PHẨM\<tên-video>`** bạn nhận trọn bộ:
- `<tên-video>.mp4` (bản dọc `9:16` đăng Reels/TikTok/Fanpage và/hoặc bản ngang `16:9` đăng YouTube/Website).
- `QA-REPORT.md` + `qa-sheet-9x16.png`: biên bản kiểm định thông số kỹ thuật & bảng ảnh soi từng cảnh.
- `<tên-video>_CapCut` kèm **`MO-TRONG-CAPCUT.bat`**: muốn chỉnh tay trên CapCut PC, chỉ cần **tắt CapCut Desktop** rồi bấm đúp `MO-TRONG-CAPCUT.bat` là dự án hiện ngay đầu danh sách CapCut.
- `CAPTION.txt` + `.srt`: nội dung bài đăng Fanpage, hashtag và phụ đề rời.

### Bước 5 — Góp ý sửa nhanh (`/sua-video`)
Góp ý cụ thể theo giây hoặc theo cảnh:
```text
/sua-video Cảnh 2 đổi chữ "EXCEL THỦ CÔNG" thành "SỔ SÁCH RỜI RẠC"; nhạc nền nhỏ xuống một chút; xuất thêm bản ngang 16:9.
```
AI lập `REVISION-PLAN.md` để bạn xác nhận rồi mới render lại và kiểm định QA lại từ đầu.

---

## Bảng lệnh nhanh `/`

| Lệnh | Tác dụng |
|---|---|
| `/help` hoặc `/tro-giup` | Xem nhanh danh sách lệnh, thư mục và quy tắc riêng của công ty đang mở |
| `/chon-style` | Xem các video mẫu trong `STYLE MẪU` của đúng công ty (`HeyBay` hoặc `HEYSOFT`) và chọn style |
| `/lam-video` | Làm trọn gói 1 video mới (từ clip quay trong `SOURCE` hoặc từ dữ liệu chữ Sale đưa) |
| `/viet-kich-ban` | Viết kịch bản 30–60 giây kèm 3 phương án câu mở đầu (Hook 3s) |
| `/tim-tai-nguyen` | Tìm số liệu xác thực, chụp thẻ minh chứng và tải ảnh nền thương mại miễn phí bản quyền |
| `/sua-video` | Lập kế hoạch sửa theo góp ý cụ thể hoặc chuyển đổi tỉ lệ `9:16` ↔ `16:9` |
| `/mo-capcut` | Xuất và nạp dự án tách lớp vào CapCut PC an toàn qua `MO-TRONG-CAPCUT.bat` |
| `/dong-goi-sale` | Đóng gói chuẩn 3 thư mục (`SOURCE`, `Cảnh trám hoặc hình ảnh minh họa`, `SẢN PHẨM`) thành `.zip` UTF-8 |

---

## Luật bắt buộc theo từng công ty
- **Cách ly tuyệt đối**: Không bao giờ trộn logo, màu sắc, sản phẩm hay câu chữ của HeyBay sang HEYSOFT và ngược lại.
- **Số điện thoại / Zalo**: Tuyệt đối **không đọc dãy số điện thoại thành tiếng** trong giọng đọc AI; luôn hiển thị viên **`ZALO: 0365 036 006`** sắc nét trên màn hình.
- **Giá bán**:
  - *HeyBay*: Không báo giá vé máy bay cố định trong video (giá đổi theo giờ); hướng khách nhắn Zalo báo giá thực tế.
  - *HEYSOFT*: Không tự bịa bảng giá tiền đồng (VND) khi chưa có báo giá duyệt; dùng thông điệp khảo sát quy trình & báo giá linh hoạt theo phân hệ/quy mô doanh nghiệp.
- **Kiểm tra chất lượng trước khi xuất**: Không giao file MP4 nếu chưa vượt qua kiểm định thông số (`30fps`, `bt709 / yuv420p`, `-14 LUFS`) và kiểm tra bảng ảnh `qa-sheet`.
