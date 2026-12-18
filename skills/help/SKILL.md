---
name: help
description: Hướng dẫn nhanh cho Sale về bộ làm video (tự nhận diện đúng công ty HeyBay hoặc HeySoft qua CONG-TY.txt) — liệt kê các lệnh (/chon-style, /lam-video, /viet-kich-ban, /tim-tai-nguyen, /sua-video, /mo-capcut, /dong-goi-sale, /tro-giup), quy trình làm một video, các thư mục, câu nói hay dùng và luật công ty.
---

# `/help` — Hướng Dẫn Nhanh Cho Sale (Tách Biệt HeyBay & HeySoft)

Trả lời bằng tiếng Việt, ngắn, dễ hiểu, không dùng thuật ngữ kỹ thuật, không emoji.
Đọc `CONG-TY.txt` ở thư mục hiện tại (nếu có) để hiển thị đúng ví dụ style và luật riêng của **HeyBay** hoặc **HeySoft** (không trộn lẫn hai công ty).

- Nếu sale gõ kèm câu hỏi (VD `/help capcut`, "làm sao đổi video ngang"): trả lời đúng câu đó dựa vào `HUONG-DAN-SALE.md` trong thư mục làm việc, rồi gợi ý lệnh phù hợp.
- Nếu chỉ gõ `/help` hoặc `/tro-giup`: in **Bảng hướng dẫn** dưới đây rồi hỏi đúng 1 câu: **"Anh/chị muốn làm gì tiếp?"**

## Bảng hướng dẫn

**Lệnh nhanh** (gõ dấu `/` rồi chọn):

| Lệnh | Dùng khi |
|---|---|
| `/chon-style` | Xem video demo trong `STYLE MẪU` của đúng công ty rồi chọn style trước khi dựng |
| `/lam-video` | Làm trọn một video từ dữ liệu Sale đưa hoặc video quay trong `SOURCE` (tự kiểm tra chất lượng trước khi xuất) |
| `/viet-kich-ban` | Viết kịch bản 30–60 giây đúng nhận diện thương hiệu (có 3 câu mở đầu để chọn) |
| `/tim-tai-nguyen` | Tìm số liệu có nguồn, ảnh nền màu gốc miễn phí bản quyền (hỏi trước khi tải) |
| `/sua-video` | Góp ý sửa video (lập bảng kế hoạch sửa trước khi render); đổi dọc 9:16 sang ngang 16:9 |
| `/mo-capcut` | Xuất và nạp dự án CapCut tách từng lớp (nhớ tắt CapCut trước) |
| `/dong-goi-sale` | Gom 3 thư mục của một video thành file `.zip` chuẩn tiếng Việt để gửi nhóm |
| `/help` hoặc `/tro-giup` | Xem lại bảng hướng dẫn này |

**Làm một video chuẩn** (khoảng 15–35 phút):
1. `/chon-style` → xem demo trong `STYLE MẪU` của công ty mình rồi chọn style.
2. `/lam-video` → đưa chủ đề / dữ liệu khách hàng (hoặc bỏ clip gốc vào `SOURCE`).
3. Duyệt kịch bản → xem **bản xem trước** (`PREVIEW.md` + ảnh phân cảnh). Muốn sửa câu nào nói thẳng theo số cảnh.
4. Ưng rồi gõ `Duyệt, render` → hệ thống tự kiểm định chất lượng hình ảnh & âm thanh (`QA-REPORT.md` đạt PASS) rồi mới xuất vào `SẢN PHẨM\<tên video>`.

**Thư mục cố định**:
- `STYLE MẪU` — video demo các style đã duyệt riêng cho công ty bạn (chỉ để xem).
- `SOURCE` — video gốc bạn đưa vào (AI chỉ đọc, không sửa/xoá).
- `Cảnh trám hoặc hình ảnh minh họa` — ảnh nền màu gốc, hình minh chứng, bảng nguồn.
- `SẢN PHẨM` — video đăng ngay đã kiểm định chất lượng, caption, phụ đề `.srt`, dự án CapCut kèm `MO-TRONG-CAPCUT.bat`.

**Luật bắt buộc**:
- Không tự bịa mức giá tiền cụ thể khi chưa có phê duyệt chính thức.
- Không đọc số điện thoại thành tiếng trong lời đọc; số hiển thị trên viên Zalo `0365 036 006`.
- Mọi video phải vượt qua bước kiểm tra chất lượng hình ảnh, khung hình `30fps`, chuẩn màu `bt709` và âm lượng `-14 LUFS` trước khi xuất giao.
