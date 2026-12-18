# Mẫu Prompt Edit Video Bằng AI Từ A–Z (Claude Code / Antigravity / Codex / Gemini CLI)

> Tài liệu tham chiếu chuẩn hóa từ quy trình thực chiến **Claude Code + CapCut Desktop + HyperFrames + Whisper.cpp** (`aislop.vn/prompt/edit-video-bang-claude`). Hoạt động độc lập 100% trên mọi thư mục mà **không cần bật phần mềm web Studio**.

---

## Mẹo Quay Giúp AI Cắt Chính Xác 100%
1. **Khi nói vấp / nói sai**: Dừng im lặng khoảng **2 giây**, sau đó đọc lại trọn vẹn cả câu. AI (`rough-cut`) sẽ so sánh bản chép lời hai câu liên tiếp và tự động cắt bỏ câu vấp phía trước, chỉ giữ take mượt nhất sau cùng.
2. **Khi quay 2 điện thoại cùng lúc (Chính diện + Góc nghiêng)**: **Vỗ tay to 1 cái** trước khi bắt đầu nói để AI (`sync-multicam`) đồng bộ âm thanh và hình ảnh giữa 2 máy chính xác tới từng mili-giây.

---

## 4 Bước Prompt Thực Chiến Cho Người Dùng

### Bước 1 — Kiểm tra & cài công cụ
```text
Kiểm tra máy mình đã có Node.js, ffmpeg, whisper.cpp và HyperFrames chưa (chạy doctor trong skill standalone-video-editor, thiếu cái nào cài giúp mình rồi kiểm tra từng công cụ chạy được và báo lại).
```

### Bước 2 — Cắt thô & tạo Project CapCut Desktop
```text
Video trong [thư mục]: [file máy chính diện] (và [file máy nghiêng] nếu có).
Kịch bản gốc (nếu có): [dán kịch bản].
Đồng bộ 2 máy theo tiếng vỗ tay/âm thanh, chép lời tiếng Việt bằng whisper.cpp (từ riêng cần viết đúng: [tên bạn], [tên công ty/kênh], [thuật ngữ]), lọc bỏ ảo giác ở đoạn im lặng, mỗi câu chọn take mượt nhất và bỏ câu nói vấp + khoảng lặng.
Đưa mình danh sách cắt (CUT-LIST.md) để mình duyệt trước.
Sau khi mình duyệt, ghi vào project CapCut tên [tên project]: giữ màu gốc, zoom cố định (scale=1), backup trước khi ghi, và kiểm tra chắc chắn CapCut Desktop đã tắt trước khi ghi.
```

### Bước 3 — Thêm Motion Graphics bằng HyperFrames
```text
Dùng video đã cắt làm nền. Style: nền tối (#0B0E14), 1 màu nhấn ([VD: cam #FF6B00 hoặc xanh #00B884]), font chữ đứng đậm có đủ dấu tiếng Việt (Be Vietnam Pro / Montserrat), tuyệt đối không dùng emoji.
- Lower third mở đầu: [Tên bạn] · [Chức danh] · [Công ty/Kênh].
- Các ý chính: dòng dẫn nhỏ + từ khóa lớn hiện đúng thời điểm được nói, 3–4 cảnh đồ họa minh họa ý quan trọng, đoạn nêu sai lầm/tiêu cực chuyển đen trắng + chữ neon.
- Graphics vào đúng lúc cắt cảnh + hiệu ứng âm thanh nhẹ.
Hãy tạo Storyboard (STORYBOARD.md / STORYBOARD.html) cho mình duyệt trước khi render HyperFrames.
```

### Bước 4 — Góp ý & tinh chỉnh như làm việc với Editor
```text
Sửa giúp mình các điểm sau: [mô tả cụ thể chỗ chưa ổn, VD: chữ ở 01:20 hơi nhanh, màu máy nghiêng hơi lạnh hơn máy chính, thêm 0.5s nghỉ trước cảnh kết].
Lập kế hoạch sửa ngắn gọn, kiểm tra kỹ dấu tiếng Việt và các điểm chuyển cảnh trên ảnh lưới QA trước khi render lại.
```
