---
name: tro-giup
description: Trợ giúp cho Sale (tên tiếng Việt của /help) — liệt kê các lệnh làm video HeyBay, quy trình, thư mục, câu nói hay dùng và luật công ty. Dùng khi sale gõ /tro-giup, "trợ giúp", "hướng dẫn", "có những lệnh gì".
---

# `/tro-giup` — Trợ giúp (giống `/help`)

Đọc `${CLAUDE_SKILL_DIR}/../help/SKILL.md` (skill `help`) và làm đúng như hướng dẫn trong đó. Nếu không mở được file đó, dùng `HUONG-DAN-SALE.md` trong thư mục làm việc: in danh sách 7 lệnh nhanh (`/chon-style`, `/lam-video`, `/viet-kich-ban`, `/tim-tai-nguyen`, `/sua-video`, `/mo-capcut`, `/dong-goi-sale`), 6 bước làm một video, các thư mục và luật công ty, rồi hỏi "Anh/chị muốn làm gì tiếp?".

Lệnh này có cùng nội dung với `/help`. Nó tồn tại vì trong Claude Code chạy ở terminal, tên `/help` là lệnh có sẵn của Claude.
