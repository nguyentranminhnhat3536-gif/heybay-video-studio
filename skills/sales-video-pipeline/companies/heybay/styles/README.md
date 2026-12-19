# Thư viện 5 Style Chủ Đạo — HeyBay (Ưu tiên ngang 16:9 + Chèn Meme)

Trước khi làm video, **sale chọn 1 trong 5 style chủ đạo** qua lệnh `/chon-style`. Không tự chọn thay sale.

| Số | Style chủ đạo | Loại cảnh / Engine | Cảm giác | Hợp khi |
|---|---|---|---|---|
| 1 | **Tiểu phẩm tin nhắn** | `chat` + `react` (Có video mẫu `1 - Tiểu phẩm tin nhắn.mp4`) | Đời thường, "ủa alo", vừa cười vừa nhớ mẹo | Tình huống khách nhắn tin hỏi ngây ngô (vé Tết, hành lý, đổi vé…) |
| 2 | **Đố vui "Đúng hay Sai?"** | `quiz` + `react` (Có video mẫu `2 - Đúng hay Sai.mp4`) | Hồi hộp như game show, kéo comment | Có 3 hiểu lầm phổ biến để đố |
| 3 | **3 Sai lầm / Sự thật bất ngờ** | `myth-fact` + `hook-board` + `react` | Trực diện, định vị chuyên gia, bắt mắt | Bóc 3 sai lầm khách hay mắc khi đặt vé / đi sân bay |
| 4 | **Bản đồ đường bay & Mẹo chặng** | `route` + `rule` + `point` + `card` | Chuyên nghiệp, trực quan, dễ lưu lại | Giới thiệu chặng bay hot, lịch bay, quy định hành lý/visa |
| 5 | **Sale tự quay + Chèn Meme & Đồ họa** | Clip trong `SOURCE/` + `standalone-video-edit.mjs` | Gần gũi, xây thương hiệu cá nhân sale | Sale tự quay mặt nói chuyện, AI cắt gọt + chèn meme + phụ đề |

## Quy chuẩn chung cho cả 5 style
- **Định dạng ưu tiên:** Ngang **16:9 (1920×1080)**; chỉ xuất dọc `9:16` khi sale yêu cầu riêng.
- **Chèn Meme phản ứng:** Chữ meme động (`pop` / `shake` / `zoom`) + tiếng động vui (`auto-scratch`, `auto-ding`, `auto-pop`) mỗi 8–12 giây; không dùng meme dính bản quyền, không chế giễu khách, không emoji trên đồ họa.
- **Luật Facebook & TikTok:** Không nói giá cố định, không nói "100%" / "rẻ nhất" / "số 1", không đọc số điện thoại thành tiếng (R016), tách 2 bản Caption riêng (Facebook & TikTok).
- **Cổng duyệt Storyboard bắt buộc (R017):** Luôn xuất ảnh Storyboard (`PREVIEW_16x9.png`) cho sale duyệt trước khi render MP4 + xuất CapCut 5 track.
