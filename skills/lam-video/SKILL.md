---
name: lam-video
description: Lệnh nhanh cho Sale HeyBay làm video bán hàng ngang 16:9 từ A–Z (viết kịch bản chuẩn Facebook/TikTok -> dừng duyệt Storyboard trước khi render -> render MP4 16:9 Full HD + xuất dự án CapCut 5 track + đẩy Google Drive).
---

# `/lam-video` — Làm Video Bán Hàng HeyBay Từ A–Z (Cho Sale)

Nói tiếng Việt ngắn gọn, dễ hiểu, không dùng thuật ngữ kỹ thuật, mỗi bước chỉ nhờ Sale làm 1 việc.

## Cách thực hiện

1. **Khóa thương hiệu HeyBay & định dạng ngang 16:9**:
   - Đọc hồ sơ thương hiệu tại `skills/sales-video-pipeline/companies/heybay/company/` (`BRAND.md`, `PRODUCTS.md`, `TEAM.md`).
   - **Ưu tiên mặc định video ngang `16:9` (1920×1080)**; chỉ xuất dọc `9:16` khi Sale yêu cầu riêng.
   - **Tuân thủ nghiêm ngặt luật Facebook & TikTok**: không nói giá vé cố định (dùng *"nhắn để báo giá hôm nay"*), không từ cam kết tuyệt đối (*"100%"*, *"rẻ nhất"*, *"số 1"*), không từ khóa nhạy cảm (*"lừa đảo"*, *"chuyển khoản gấp"*), không đọc số điện thoại thành tiếng, tách 2 bản Caption/CTA riêng (Facebook vs TikTok).

2. **Chọn style & Viết kịch bản (Cổng duyệt 1)**:
   - Mời Sale chọn 1 trong 2 style của HeyBay:
     - **Style 1:** Tiểu phẩm tin nhắn (`1-tieu-pham-tin-nhan`)
     - **Style 2:** Đố vui Đúng hay Sai (`2-dung-hay-sai`)
   - Nếu chưa có kịch bản → chạy quy trình `/viet-kich-ban` (3 hook + lời thoại ngắn ≤ 15 từ/câu + 2 bản Caption FB/TikTok).
   - **DỪNG chờ Sale duyệt kịch bản** trước khi chuyển sang bước dựng hình.

3. **Dựng Storyboard xem trước (Cổng duyệt 2 — BẮT BUỘC)**:
   - Tạo `NOI-DUNG.json` (mặc định `"aspects": ["16:9"]`) kèm ảnh nền & `logo.png` của HeyBay.
   - Nếu máy ảo thiếu `ffmpeg` hoặc `edge-tts`, cài nhanh (`sudo apt-get install -y ffmpeg && pip install -q edge-tts`).
   - Chạy:
     ```bash
     node skills/standalone-video-editor/scripts/explainer.mjs validate NOI-DUNG.json
     node skills/standalone-video-editor/scripts/explainer.mjs preview NOI-DUNG.json --no-whisper --aspect 16:9
     ```
   - **DỪNG và gửi ngay ảnh Storyboard (`PREVIEW_16x9.png`) + tóm tắt `PREVIEW.md`** cho Sale kiểm tra từng cảnh. Tuyệt đối KHÔNG tự ý render khi Sale chưa duyệt Storyboard.

4. **Render MP4 16:9 + Xuất dự án CapCut PC (chỉ sau khi Sale gõ duyệt)**:
   - Chạy:
     ```bash
     node skills/standalone-video-editor/scripts/explainer.mjs approve NOI-DUNG.json --note "Sale approved storyboard"
     node skills/standalone-video-editor/scripts/explainer.mjs deliver NOI-DUNG.json --no-whisper --aspect 16:9 --workers 2
     ```
   - Kiểm tra trực tiếp ảnh lưới `qa-sheet_16x9.png` và âm lượng (`~ -14 LUFS`, đỉnh `<= -1 dBFS`).
   - Đóng gói thư mục `CapCut_*_16x9` (5 track chỉnh sửa riêng: *Video chính, Phụ đề, Nhạc nền, Giọng đọc, Tiếng động*) thành `.zip`.

5. **Bàn giao**:
   - Nếu có kết nối Google Drive, tải ngay `*_16x9.mp4`, `CapCut_*_16x9.zip`, `*.srt`, `CAPTION.txt` và `PREVIEW_16x9.png` lên Drive và gửi link cho Sale.
   - Gợi ý `/sua-video` nếu Sale muốn chỉnh lại cảnh nào.
