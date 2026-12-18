---
name: mo-capcut
description: Lệnh nhanh cho Sale xuất dự án CapCut tách từng lớp (video, ảnh minh chứng, tiêu đề, phụ đề, giọng đọc, nhạc nền) kèm file 1-click MO-TRONG-CAPCUT.bat và nạp thẳng lên CapCut Desktop an toàn trên bất kỳ máy nào.
---

# `/mo-capcut` — Đưa Video Lên CapCut PC Chỉnh Sửa (An Toàn Đa Máy)

Lệnh rút gọn cho Sale xuất & nạp dự án video tách từng track lên CapCut Desktop mà **không bị lỗi cache cũ hay mất font khi chuyển máy**.

## Cách thực hiện

1. **Nhắc Sale tắt hẳn CapCut Desktop trước** và kiểm tra tự động tiến trình `CapCut` đang tắt (quy tắc `[R008]` — tuyệt đối không ghi đè khi CapCut đang mở).
2. **Nếu chưa xuất thư mục dự án CapCut**:
   - Chạy `node scripts/video-kit.mjs export-capcut ... --out <thu-muc-xuat> --install-capcut` (tự sinh sẵn `MO-TRONG-CAPCUT.bat` & `install-to-capcut.ps1` bên trong).
3. **Nếu đã có sẵn thư mục dự án CapCut** (ví dụ nhận từ máy khác hoặc trong `SẢN PHẨM/<video>/`):
   - Chạy:
     ```bash
     node scripts/video-kit.mjs install-capcut "<duong-dan-thu-muc-capcut>"
     ```
     *(Trên máy khác đã cài kit: dùng `node ~/.heybay-video-kit/scripts/video-kit.mjs install-capcut "<duong-dan>"` hoặc bảo Sale double-click `MO-TRONG-CAPCUT.bat`.)*
4. **Kiểm tra sau khi nạp** (quy tắc `[R013]`):
   - Đã backup bản cũ (nếu trùng tên) vào `Backups/`.
   - Đã xóa sạch cache `Timelines/` & `{GUID}/` cũ của CapCut v9+.
   - Đã chuẩn hóa `font_path` sang font tiếng Việt trên máy hiện tại.
   - Đã đăng ký tên dự án lên đầu danh sách `root_meta_info.json` (`streaming_edit_draft_ready: true`).
5. Báo gọn cho Sale: *"Đã nạp xong dự án lên CapCut PC! Anh/chị mở lại CapCut Desktop — dự án nằm ngay ô đầu tiên, tách sẵn từng lớp video, ảnh minh chứng, chữ, phụ đề và giọng đọc ạ."*
