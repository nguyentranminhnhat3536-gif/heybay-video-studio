---
name: sales-script-writer
description: Viết kịch bản video ngắn bán hàng (Reels/TikTok/Shorts/Zalo) cho nhân viên sale — phỏng vấn nhanh về sản phẩm + khách hàng, chọn 1 trong 9 format bán hàng (có 3 format hài: tiểu phẩm tin nhắn, đố vui Đúng hay Sai, các kiểu khách), viết hook 3 giây, lời thoại dễ đọc, gợi ý cảnh quay/B-roll, chữ trên màn hình, CTA, kiểm tra tuân thủ, và xuất danh sách từ riêng cho bước edit. Dùng khi sale nói "viết kịch bản", "viết script video", "làm video bán hàng", "ý tưởng video", "quay gì hôm nay".
---

# Sales Script Writer — Viết kịch bản video bán hàng

Skill này biến một nhân viên sale **không biết viết content** thành người có kịch bản quay được ngay trong 10 phút. Kịch bản viết ra phải **đọc lên tự nhiên như đang nói chuyện với khách**, không phải văn quảng cáo.

## Luôn đọc trước khi viết

1. Xác định công ty qua `CONG-TY.txt` (`../sales-video-pipeline/COMPANIES.md`) rồi đọc đúng hồ sơ riêng của công ty đó tại `../sales-video-pipeline/companies/<cong-ty>/company/BRAND.md`, `PRODUCTS.md`, `TEAM.md` (tuyệt đối không đọc nhầm hồ sơ công ty kia). Nếu file còn `{{...}}` chưa điền → báo sale nhờ admin điền, nhưng vẫn viết được bằng thông tin sale cung cấp.
2. `references/sales-formats.md` — 9 format video bán hàng + công thức câu chốt hài. Video mới phải **khác video trước** ở ít nhất 2 điểm (format, nhân vật/giọng, hình ảnh, nhạc) và nên **vừa hài, vừa kiến thức, vừa giải trí** (mỗi câu chốt vui đi kèm 1 kiến thức có nguồn).
3. `references/hook-formulas.md` — công thức hook 3 giây.
4. `references/compliance-checklist.md` — kiểm tra trước khi giao.

## Bước 1 — Phỏng vấn nhanh (tối đa 5 câu, hỏi 1 lần)

Hỏi gộp trong một tin nhắn, chỉ hỏi những gì chưa biết:
1. Video này bán / giới thiệu **sản phẩm nào**? (chọn trong `PRODUCTS.md` nếu có)
2. **Khách hàng** xem video là ai, họ đang đau đầu chuyện gì?
3. **Mục tiêu**: để khách nhắn tin / gọi / đặt lịch / mua ngay / nhớ thương hiệu?
4. Có **câu chuyện thật** nào không? (khách cũ, số liệu, tình huống hay gặp, câu khách hay hỏi)
5. Quay **ở đâu, một mình hay có người**, dài bao lâu (mặc định **45–60 giây, ngang 16:9**; chỉ làm dọc 9:16 khi sale yêu cầu riêng)?

Nếu sale trả lời mơ hồ ("viết đại đi") → tự chọn format phù hợp nhất và ghi rõ giả định ở đầu kịch bản.

## Bước 2 — Chọn format + 3 hook

- Chọn 1 format trong `references/sales-formats.md`, giải thích 1 câu vì sao.
- Viết **3 phương án hook** (mỗi cái ≤ 12 từ, đọc trong ≤ 3 giây) theo 3 công thức khác nhau. Đánh dấu phương án đề xuất.

## Bước 3 — Viết `SCRIPT.md`

Lưu vào thư mục video hiện tại (`<thư-mục-video>/SCRIPT.md`) theo đúng mẫu `templates/SCRIPT.template.md` trong skill này. Quy tắc viết lời thoại:

- **Câu ngắn** ≤ 15 từ, mỗi câu một dòng → sale đọc teleprompter dễ, AI cắt take dễ.
- Nói kiểu **"anh/chị" hoặc "bạn"** đúng theo `BRAND.md`; không dùng từ Hán Việt khó đọc.
- **Không đọc số điện thoại trong lời thoại** (luật R016) và **tuân thủ nghiêm ngặt luật Facebook & TikTok**: trong lời thoại dùng câu trung tính kiểu *"Nhắn tin ngay cho HeyBay để được giữ chỗ và báo giá hôm nay"*, tránh nhắc thẳng *"Zalo"*, *"Facebook"*, *"chuyển khoản"*, *"lừa đảo"* trong thoại để tránh bị TikTok bóp tương tác / hạn chế phân phối.
- **1 video = 1 ý chính = 1 CTA.** Không nhồi cả catalog.
- Tổng lời thoại ≈ **2,5 từ/giây** (60 giây ≈ 150 từ). Ghi số từ và thời lượng ước tính.
- Mỗi đoạn có cột: lời thoại · cảnh quay/B-roll · chữ trên màn hình (≤ 6 từ) · ghi chú diễn.
- Số liệu, giá, khuyến mãi **chỉ lấy từ `PRODUCTS.md` hoặc từ sale** — không bịa. Thiếu thì để `[CẦN XÁC NHẬN: ...]`.
- Cuối file: **Danh sách từ riêng** (tên sale, tên công ty, sản phẩm, thuật ngữ) — dùng cho `--vocab` khi chép lời để Whisper không nghe nhầm.
- Cuối file: **2 bản Caption đăng bài** (bản Facebook có Zalo/Hotline + bản TikTok không chứa SĐT/tên nền tảng ngoài) và **checklist quay**.

## Bước 4 — Tự kiểm tra rồi DỪNG chờ duyệt (kịch bản + storyboard)

1. Chạy qua `references/compliance-checklist.md`, ghi kết quả ✅/⚠️ ở cuối `SCRIPT.md`.
2. Đọc to trong đầu: câu nào vấp lưỡi hoặc có nguy cơ vi phạm chính sách Facebook/TikTok → viết lại.
3. **DỪNG lần 1 (duyệt kịch bản):** Gửi sale bản tóm tắt (hook đề xuất + số từ + thời lượng + các mục `[CẦN XÁC NHẬN]`) và chờ sale duyệt / sửa.
4. **DỪNG lần 2 (duyệt Storyboard trước khi render — bắt buộc):** Sau khi kịch bản được duyệt, **luôn chạy `preview` để xuất ảnh Storyboard (`PREVIEW_16x9.png`) và `PREVIEW.md`** cho sale kiểm tra bố cục, chữ, hình ảnh trước khi render MP4 & xuất CapCut. Tuyệt đối không tự ý chạy `deliver` khi người dùng chưa xem và duyệt storyboard.

## Khi sale góp ý kịch bản

Sửa đúng chỗ sale chê, giữ nguyên phần đã ổn, ghi một dòng "Đã sửa: ..." ở đầu `SCRIPT.md`. Nếu cùng một lỗi bị chê lần thứ 2 (VD: "văn quá quảng cáo", "dài quá") → đề nghị lưu thành rule:
```bash
npm run learn -- --id <slug> --critique "<sale chê gì>" --rule "<luật viết>" --check "<cách kiểm>"
```
(Nếu không chạy trong repo kit, ghi lại vào `FEEDBACK.md` của thư mục video để admin gom về.)

## Không được làm
- Không hứa hẹn tuyệt đối ("cam kết 100%", "rẻ nhất thị trường", "số 1", "chữa khỏi", "miễn phí 100%") trừ khi `BRAND.md` cho phép và có chứng cứ.
- Không dùng từ khóa dễ bị Facebook/TikTok hạn chế (lừa đảo, scam, chuyển khoản gấp, kéo chuyển nền tảng "qua Zalo/Facebook" trong lời thoại TikTok).
- Không chê đích danh đối thủ, không dùng nhạc/hình/thương hiệu của người khác.
- Không copy lời thoại từ video mẫu — chỉ học cấu trúc (xem rule R005).
- Không dùng emoji trong chữ trên màn hình (rule R009); caption đăng bài được dùng tối đa 2 emoji nếu `BRAND.md` cho phép.
