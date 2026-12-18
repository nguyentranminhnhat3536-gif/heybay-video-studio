# HeyBay AI Video Studio — Bộ Skill Edit Video Bán Hàng

Repo nội bộ dành riêng cho team sale **HeyBay** (vé máy bay B2C):
- **Chỉ cần 1 tài khoản AI duy nhất** (API Key hoặc tài khoản gói tháng CLI) đặt trên 1 máy chủ / PC văn phòng.
- **Cả 4 bạn sale chủ lực** chỉ cần mở trình duyệt web để tạo kịch bản, duyệt bản xem trước, render MP4 và xuất dự án CapCut — **không cần cài đặt gì trên máy từng bạn**.
- Tách riêng hoàn toàn cho **HeyBay** (`STYLE MẪU`: *1 - Tiểu phẩm tin nhắn*, *2 - Đúng hay Sai*).

---

## Cách 1: Chạy 1 máy chủ chung cho 4 bạn sale *(Khuyên dùng)*

### Bước 1: Chuẩn bị 1 máy chủ (VPS Ubuntu hoặc 1 PC văn phòng luôn bật)
Yêu cầu cài sẵn:
- **Node.js >= 20**
- **FFmpeg**

### Bước 2: Clone repo & cấu hình 1 tài khoản AI
```bash
git clone <URL-REPO-CUA-BAN>
cd heybay-video-studio
cp .env.example .env
```
Mở file `.env` và chỉnh:
- Đổi `STUDIO_ACCESS_TOKEN` / `HEYBAY_ACCESS_TOKEN` thành mật khẩu nội bộ của team.
- Điền **1 API Key duy nhất** (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, hoặc `OPENROUTER_API_KEY`), **hoặc** đăng nhập 1 lần qua CLI (`claude`, `gemini`, `codex`) ngay trên máy chủ đó.

### Bước 3: Khởi động HeyBay Video Studio
```bash
npm run vps:start
```

### Bước 4: Gửi link cho 4 bạn sale
- Trong mạng LAN văn phòng: `http://<IP-MAY-CHU>:3456/heybay`
- Qua Internet (VPS hoặc Cloudflare Tunnel): `https://<domain-cua-ban>/heybay`
- Các bạn sale nhập `HEYBAY_ACCESS_TOKEN` 1 lần trên trình duyệt là dùng được ngay.

---

## Cách 2: Cập nhật skill khi bạn nâng cấp

Mỗi khi bạn sửa skill / thêm style mẫu và push lên GitHub, trên máy chủ chỉ cần chạy:
```bash
git pull
npm run vps:start
```
Cả 4 bạn sale tự động có bản mới nhất ngay lập tức.

---

## Cách 3: Chạy trực tiếp trên máy cá nhân (Claude Code / Antigravity / Cursor)
- Windows: bấm đúp `CAI-DAT.bat`
- macOS: chạy `bash install-sales-kit.sh`
- Xem hướng dẫn chi tiết cho sale trong [`HUONG-DAN-SALE.md`](./HUONG-DAN-SALE.md) và [`DOC-TRUOC.txt`](./DOC-TRUOC.txt).

---

## Quy tắc thương hiệu HeyBay (tự động kiểm tra)
- Không báo giá vé cố định; dùng `"nhắn để báo giá hôm nay"`.
- Không dùng cụm `"cam kết 100%"`.
- Không đọc số điện thoại thành tiếng; hiển thị viên Zalo `0365 036 006`.
- Bắt buộc duyệt bản xem trước (`PREVIEW.md`) trước khi render MP4 & xuất dự án CapCut.
