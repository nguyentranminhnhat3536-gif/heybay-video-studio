# HeyBay AI Video Studio — Hướng Dẫn Dành Cho Mọi AI Agent & Model

Repo này là bộ công cụ viết kịch bản, dựng storyboard, render video bán hàng và xuất dự án CapCut **dành riêng cho thương hiệu HeyBay** (`heybay.vn` — Đại lý vé máy bay cấp 1 B2C).

Mọi AI model/agent (Google Antigravity, Gemini CLI, Claude Code, OpenAI Codex, Cursor, Windsurf, GitHub Copilot, Cline, ChatGPT, DeepSeek...) khi làm việc trong repo này **BẮT BUỘC** tuân thủ đúng quy trình và quy tắc bên dưới.

---

## 1. Quy tắc bắt buộc của HeyBay & Tuân thủ Facebook / TikTok

1. **Chỉ làm cho HeyBay:** Đọc hồ sơ thương hiệu tại `skills/sales-video-pipeline/companies/heybay/company/BRAND.md`, `PRODUCTS.md`, `TEAM.md`.
2. **Ưu tiên mặc định video ngang `16:9` (1920×1080):** Cả 2 style mẫu (`1-tieu-pham-tin-nhan`, `2-dung-hay-sai`) đều mặc định `aspects: ["16:9"]`. Chỉ xuất dọc `9:16` khi sale yêu cầu riêng.
3. **Tuân thủ nghiêm ngặt luật Facebook & TikTok (tuyệt đối không vi phạm):**
   - **Cấm** nói giá vé cố định (thay bằng *"nhắn để báo giá hôm nay"*).
   - **Cấm** từ khẳng định tuyệt đối: `"100%"`, `"cam kết 100%"`, `"rẻ nhất"`, `"số 1"`, `"duy nhất"`, `"miễn phí 100%"`.
   - **Cấm** từ khóa nhạy cảm / kích động sợ hãi: `"lừa đảo"`, `"scam"`, `"chuyển khoản gấp"`, `"cảnh báo khẩn"`.
   - **Cấm** chê hoặc nêu tên đại lý đối thủ; không dùng logo hãng bay làm hình chính.
   - **Cấm** đọc số điện thoại thành tiếng trong lời thoại (luật R016).
   - **Tách 2 bản CTA & Caption:**
     - **Bản Facebook:** Có thể ghi `Zalo/Hotline: 0365 036 006`.
     - **Bản TikTok:** Tuyệt đối **không** đọc SĐT và **không** nhắc tên nền tảng ngoài (`Zalo`, `Facebook`, `link bio`) trong lời thoại lẫn caption — chỉ dùng *"nhắn tin hoặc bình luận chặng bay để HeyBay giữ chỗ 24h và báo giá hôm nay"*.
4. **Đồ họa & âm thanh:**
   - Không dùng emoji trên chữ hiển thị trong video (R009); chữ hiển thị ngắn gọn, đủ dấu tiếng Việt.
   - Giữ màu gốc ảnh nền (`bgOverlay: "neutral"`, R012).
   - Âm lượng trộn chuẩn phát sóng (~`-14 LUFS`, đỉnh `-1 dBFS`).

---

## 2. Quy trình 4 bước & 2 Cổng Duyệt Bắt Buộc (KHÔNG ĐƯỢC BỎ QUA)

### Bước 1 — Viết kịch bản (`/viet-kich-ban` → `skills/sales-script-writer/SKILL.md`)
- Phỏng vấn nhanh sale 2–3 câu nếu chưa đủ ý (chặng bay/chủ đề, nỗi đau khách hàng, style muốn chọn).
- Đề xuất **3 phương án Hook** (≤ 12 từ, đọc trong 3 giây đầu).
- Viết kịch bản ngắn gọn (≤ 15 từ/câu, tự nhiên như tư vấn thật), chạy qua `skills/sales-script-writer/references/compliance-checklist.md`.
- **CỔNG DUYỆT 1 (DỪNG):** Gửi kịch bản + 2 bản Caption (Facebook / TikTok) cho người dùng duyệt trước khi dựng hình.

### Bước 2 — Tạo Storyboard xem trước (`preview`)
- Tạo file `NOI-DUNG.json` theo mẫu trong `skills/sales-video-pipeline/companies/heybay/styles/` (mặc định `"aspects": ["16:9"]`).
- Chạy kiểm tra & dựng Storyboard:
  ```bash
  node skills/standalone-video-editor/scripts/explainer.mjs validate NOI-DUNG.json
  node skills/standalone-video-editor/scripts/explainer.mjs preview NOI-DUNG.json --no-whisper --aspect 16:9
  ```
- **CỔNG DUYỆT 2 (BẮT BUỘC — R017):** Gửi ảnh bảng phân cảnh **`PREVIEW_16x9.png`** và nội dung **`PREVIEW.md`** cho người dùng kiểm tra bố cục, chữ, hình ảnh. **Tuyệt đối KHÔNG chạy `approve` hoặc `deliver` khi người dùng chưa xem và xác nhận duyệt Storyboard.**

### Bước 3 — Render MP4 16:9 & Xuất dự án CapCut PC (`approve` + `deliver`)
Chỉ chạy sau khi người dùng nói duyệt Storyboard:
```bash
node skills/standalone-video-editor/scripts/explainer.mjs approve NOI-DUNG.json --note "User approved storyboard"
node skills/standalone-video-editor/scripts/explainer.mjs deliver NOI-DUNG.json --no-whisper --aspect 16:9 --workers 2
```
Thành phẩm bắt buộc gồm:
- Video **MP4 16:9 Full HD** (`*_16x9.mp4`) + ảnh bìa (`cover_16x9.jpg`) + ảnh kiểm định (`qa-sheet_16x9.png`).
- **Thư mục dự án CapCut PC chỉnh sửa từng lớp** (`CapCut_*_16x9/`, tách 5 track: *Video chính, Phụ đề, Nhạc nền, Giọng đọc, Tiếng động*) + nén `.zip` nếu gửi online.
- Phụ đề `.srt` và file `CAPTION.txt` (2 bản Facebook & TikTok).

### Bước 4 — Giao hàng
- Nếu đang chạy trên Cloud VM có kết nối Google Drive (`gdrive`), tải MP4 + CapCut `.zip` + Storyboard lên thư mục Google Drive của team HeyBay để sale mở xem và tải về trực tiếp.

---

## 3. Ghi chú kỹ thuật cho môi trường Cloud / Local
- Chạy `npm run doctor` để kiểm tra môi trường (`node >= 20`, `ffmpeg`, `google-chrome`, `edge-tts`).
- Trên máy ảo Linux (VD: Antigravity Cloud VM) nếu thiếu `ffmpeg` hoặc `edge-tts`:
  ```bash
  sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg
  pip install -q edge-tts
  ```
- Danh sách skill chính nằm ở `skills/` (và đã được đồng bộ sang `.agents/skills/`, `.claude/skills/`, `plugins/ai-video-editor/skills/`):
  - `/viet-kich-ban` — Viết kịch bản bán hàng nhanh chuẩn HeyBay & FB/TikTok
  - `/chon-style` — Chọn style mẫu HeyBay (Style 1 Tiểu phẩm tin nhắn / Style 2 Đúng hay Sai)
  - `/lam-video` — Chạy trọn quy trình từ ý tưởng → Storyboard → MP4 16:9 + CapCut
  - `/sua-video` — Sửa từng cảnh theo góp ý hoặc đổi tỷ lệ
  - `/mo-capcut` — Xuất & mở dự án CapCut PC
  - `/tim-tai-nguyen` — Tìm ảnh nền & số liệu có nguồn kiểm chứng
