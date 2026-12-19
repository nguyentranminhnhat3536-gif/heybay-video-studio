# Style 3 (HeyBay) — 3 Mẹo Săn Vé (sếp duyệt 01/12/2026)

- **Video demo**: `STYLE MẪU\3 - 3 mẹo săn vé.mp4` · **Storyboard**: `STORYBOARD_9x16.png` (~35 giây, dọc 9:16)
- **Cảm giác**: "lưu lại dùng dần", nhanh, gọn, có ích. Video kiểu này được lưu (save) và chia sẻ nhiều.
- **Hợp khi**: có 3 mẹo cụ thể, mỗi mẹo gắn với một dịch vụ thật của HeyBay hoặc một thông tin có nguồn.
- **Giọng**: 1 giọng nữ `vi-VN-HoaiMyNeural` +10%, `theme: "pop"`.

## Cấu trúc
| Cảnh | Nội dung |
|---|---|
| `hook-board` | Bảng "MẸO / KẾT QUẢ" 3 dòng dấu "?" + con dấu "3 MẸO SĂN VÉ" |
| 3 cảnh `card` | Mỗi mẹo 1 thẻ: tên mẹo cỡ lớn, chữ mờ (24H, 50+, TẾT), chip, 2 dòng giải thích, bộ đếm 1/3–3/3 |
| `cta` | "Áp dụng ngay cả 3 mẹo?" + nút + viên Zalo |

- Mẹo chỉ lấy từ `PRODUCTS.md` (giữ chỗ 24 giờ, hơn 50 hãng, hỗ trợ 0h–24h, đổi vé…) hoặc có nguồn ghi ngay trên thẻ (VD cao điểm Tết: Vietnam Airlines).
- **Không** nói giá vé, không "rẻ nhất". Không dùng logo hãng bay.
- Khác "Đúng hay Sai": không có MC/thí sinh, không đếm ngược; khác "Tiểu phẩm tin nhắn": không khung điện thoại.

## Làm video mới
Chép `NOI-DUNG.json` + `assets/` → sửa 3 mẹo (`voice`, `chip.showAt`/`linesAt` phải là chữ có trong lời đọc) → `explainer.mjs validate` → `preview --video` → Sale duyệt → `approve` → `deliver`.
