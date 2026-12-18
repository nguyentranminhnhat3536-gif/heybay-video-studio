---
name: sua-video
description: Lệnh nhanh cho Sale góp ý sửa video theo đúng công ty (HeyBay hoặc HeySoft) — đổi nhạc, chỉnh phụ đề, thay dữ liệu thẻ/phân hệ, đổi số Zalo, xuất dọc 9:16 hoặc ngang 16:9. Luôn lập REVISION-PLAN.md chờ duyệt và chạy cổng kiểm định chất lượng QA trước khi xuất bản mới.
---

# `/sua-video` — Sửa Video Theo Góp Ý Cụ Thể & Kiểm Định Lại Trước Khi Xuất

Lệnh rút gọn cho Sale thực hiện **Bước 5 (Chê cụ thể → Lập `REVISION-PLAN.md` → Chờ duyệt → Render lại → Kiểm định chất lượng QA)** và **Bước 6 (Lưu kinh nghiệm)**.

## Cách thực hiện

1. Xác định công ty qua `CONG-TY.txt` (`heybay` hoặc `heysoft`) và ghi nhận chính xác mọi điểm Sale muốn sửa.
2. **KHÔNG render lại ngay lập tức.** Lập bảng `REVISION-PLAN.md` ngắn gọn, dễ hiểu bằng tiếng Việt: mỗi điểm góp ý ánh xạ 1-1 sang thay đổi cụ thể (`R002`).
3. Chờ Sale xác nhận ("OK sửa đi"), sau đó mới thực hiện sửa:
   - **Nếu là dự án HEYSOFT (`NOI-DUNG-HEYSOFT.json`)**: sửa đúng trường tương ứng, chạy `heysoft-editorial.mjs validate` → `preview` (nếu đổi bố cục/lời thoại) → `approve` → `deliver`. Bản cũ dời vào `ban-cu-N/`.
   - **Nếu là dự án HeyBay (`NOI-DUNG.json` hoặc `timeline.json`)**: sửa trong `NOI-DUNG.json` (`explainer.mjs preview` → `approve` → `deliver`) hoặc `edit-timeline` / `open-editor`.
4. **Cổng Kiểm Định Chất Lượng Bắt Buộc Trước Khi Giao Bản Mới**:
   - Chạy `heysoft-editorial.mjs qa` (với HEYSOFT) hoặc `video-kit.mjs probe --loudness` + `contact-sheet` (với HeyBay), xác nhận `30.00 fps`, `yuv420p`, `bt709`, `-14 LUFS`, `True Peak <= -1.0 dBTP` và mở xem trực tiếp bảng ảnh `qa-sheet` trước khi gửi cho Sale.
5. Khi Sale hài lòng, hỏi xem có muốn lưu kinh nghiệm vào bộ nhớ chung (`npm run learn`) hay không.
