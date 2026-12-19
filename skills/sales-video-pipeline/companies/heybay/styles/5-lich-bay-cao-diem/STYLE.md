# Style 5 (HeyBay) — Lịch Bay Mùa Cao Điểm (sếp duyệt 01/12/2026)

> Đổi tên từ "Mùa này đi đâu" cho sát nội dung: mỗi mùa (Tết, 30/4, hè, 2/9, Noel) làm 1 video lịch bay + 1 sự thật có nguồn + mẹo đặt vé. Gợi ý điểm đến chỉ thêm khi có nguồn (VD thông báo của sở du lịch) và ảnh thật miễn phí bản quyền.

- **Video demo**: `STYLE MẪU\5 - Lịch bay mùa cao điểm.mp4` · **Storyboard**: `STORYBOARD_9x16.png` (mẫu Tết 2027, ~40 giây)
- **Cảm giác**: "lịch cần lưu", rõ ngày tháng, đáng tin.
- **Giọng**: 1 giọng nữ `vi-VN-HoaiMyNeural` +10%, `theme: "pop"`.

## Cấu trúc
| Cảnh | Nội dung |
|---|---|
| `hook-board` | Bảng "MỐC / NGÀY" (bắt đầu cao điểm, ngày lễ, kết thúc) + con dấu "LƯU LẠI NGAY" |
| `route` | Đường bay vẽ dần qua 3 mốc ngày + chip "CAO ĐIỂM CẢ THÁNG" |
| `myth-fact` | 1 hiểu lầm về ngày lễ bị gạch, sự thật có nguồn hiện lên |
| `rule` | Mẹo: chốt lịch nghỉ + giữ chỗ 24 giờ = không trễ vé |
| `cta` | "Tết này bay ngày nào?" + nút + viên Zalo |

- Ngày tháng bắt buộc có nguồn (Bộ Nội vụ / thông báo của hãng) ghi trong `RESEARCH-SOURCES.md`. Mẫu Tết 2027 dùng: cao điểm 22/01–20/02/2027 (Vietnam Airlines, 20/08/2026), giao thừa 05/02/2027 (lịch nghỉ Tết 2027, Bộ Nội vụ) — giống dữ liệu video mẫu "Đúng hay Sai".
- Không nói giá vé; không dự báo "vé sẽ tăng X%".

## Làm video mới
Chép `NOI-DUNG.json` + `assets/` → đổi mùa/mốc ngày/hiểu lầm/mẹo → `validate` → `preview --video` → duyệt → `approve` → `deliver`.
