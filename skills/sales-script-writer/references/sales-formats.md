# 9 Format Video Bán Hàng Cho Sale

Mỗi format có khung thời gian cho video ~60 giây (format 7–9: 30–50 giây). Chọn 1 format cho 1 video.

**Không để video "y chang" nhau**: trước khi chọn, xem 2–3 video gần nhất của công ty/sale đó; video mới phải khác ở ít nhất 2 trong 4 điểm: format, nhân vật/giọng, hình ảnh (kiểu cảnh, ảnh nền, theme), nhạc/tiếng động. Ghi rõ "Khác video trước ở đâu" trong `SCRIPT.md`/`DRAFT-PLAN.md`.

**Vừa hài, vừa kiến thức, vừa giải trí** (yêu cầu của quản lý): ưu tiên format 7–9 cho video lên fanpage. Mỗi câu chốt vui phải đi kèm 1 kiến thức có nguồn; hài nhẹ, đời thường, không chế giễu khách, không chê đối thủ, không câu tục.

| # | Format | Dùng khi | Mục tiêu chính |
|---|---|---|---|
| 1 | Nỗi đau → Giải pháp | Sản phẩm giải quyết một vấn đề rõ ràng | Nhắn tin tư vấn |
| 2 | Khách hỏi — Sale trả lời | Có câu khách hỏi lặp đi lặp lại | Xây niềm tin, giảm thời gian tư vấn |
| 3 | Câu chuyện khách hàng | Có ca thực tế (được phép kể) | Bằng chứng xã hội |
| 4 | Sai lầm thường gặp | Khách hay chọn sai / dùng sai | Định vị chuyên gia |
| 5 | Một ngày đi làm của sale | Muốn tạo thiện cảm, thương hiệu cá nhân | Nhớ mặt, nhớ tên |
| 6 | Ưu đãi có hạn | Có chương trình khuyến mãi thật, có hạn chót | Chốt đơn nhanh |
| 7 | Tiểu phẩm tin nhắn | Có tình huống khách nhắn tin dở khóc dở cười | Vui + nhớ mẹo, chia sẻ nhiều |
| 8 | Đố vui "Đúng hay Sai?" | Có 3 hiểu lầm phổ biến | Tương tác (comment đáp án) |
| 9 | Các kiểu khách | Có 3 kiểu khách quen ai cũng gặp | Hài nhất, gần gũi, cần người diễn |

---

## 1. Nỗi đau → Giải pháp
- **0–3s Hook**: gọi đúng nỗi đau ("Anh chị có đang ... không?")
- **3–15s Khuếch đại**: hậu quả nếu cứ để vậy (1–2 câu, cụ thể)
- **15–40s Giải pháp**: sản phẩm làm gì khác — tối đa 3 lợi ích, mỗi lợi ích một câu + một cảnh minh hoạ
- **40–52s Bằng chứng**: số liệu / khách cũ / chứng nhận (chỉ dùng cái có thật)
- **52–60s CTA**: một hành động duy nhất

## 2. Khách hỏi — Sale trả lời
- **0–3s Hook**: đọc nguyên văn câu khách hỏi ("Có khách hỏi em: ...")
- **3–10s Trả lời ngắn**: câu trả lời thẳng, không vòng vo
- **10–45s Giải thích**: vì sao + ví dụ thực tế
- **45–60s CTA**: "Còn câu nào anh chị thắc mắc, comment em trả lời video sau"

## 3. Câu chuyện khách hàng
- **0–3s Hook**: kết quả trước ("Chị khách này từ ... giờ ...")
- **3–20s Trước đây**: khách gặp chuyện gì
- **20–40s Bước ngoặt**: tìm đến mình, mình làm gì
- **40–52s Bây giờ**: kết quả cụ thể (có sự đồng ý của khách)
- **52–60s CTA**

## 4. Sai lầm thường gặp
- **0–3s Hook**: "3 sai lầm khi chọn ... mà 90% người mắc" (chỉ ghi số % nếu có nguồn; không thì dùng "rất nhiều người")
- **3–48s**: mỗi sai lầm ~15s = sai lầm → hậu quả → nên làm gì. Đoạn sai lầm dùng preset `negative-neon` (đen trắng + chữ neon) khi edit.
- **48–60s CTA**: "Muốn em kiểm tra giúp, nhắn em"

## 5. Một ngày đi làm của sale
- **0–3s Hook**: hình ảnh/khoảnh khắc lạ, câu tò mò
- **3–50s**: 4–6 cảnh ngắn (đến văn phòng, gặp khách, kiểm hàng, tư vấn...) có lời kể ngắn
- **50–60s CTA mềm**: "Follow em để xem ..."

## 6. Ưu đãi có hạn
- **0–3s Hook**: ưu đãi + hạn chót
- **3–25s**: ưu đãi gồm gì (lấy chính xác từ `PRODUCTS.md`)
- **25–45s**: vì sao đáng mua lúc này
- **45–60s CTA**: cách nhận ưu đãi + nhắc lại hạn chót
- **Bắt buộc**: có điều kiện áp dụng ở caption; không tạo khan hiếm giả.

## 7. Tiểu phẩm tin nhắn (AI làm trọn, cảnh `chat`)
- **Nhân vật**: khách (giọng nam NamMinh) và HeyBay (giọng nữ HoaiMy) — khai báo trong `cast`, lời thoại trong `lines`.
- **0–3s Hook**: tin nhắn đầu tiên là một câu hỏi "ngây ngô" có thật, kèm giờ/ngày gây tò mò (VD 23:58, ngày 28 Tết).
- **3–40s**: 3 lượt "hỏi ngô nghê → HeyBay trả lời → khách phản ứng" (chữ phản ứng `react` + 1 tiếng động vui). Mỗi lượt có 1 thẻ kiến thức `fact` có nguồn.
- **40–50s Twist + CTA**: câu kết bất ngờ gọi lại câu mở đầu, rồi cảnh `cta`.
- Mỗi bong bóng ≤ 2 dòng; tổng 8–12 tin nhắn.

## 8. Đố vui "Đúng hay Sai?" (AI làm trọn, cảnh `quiz`)
- **Nhân vật**: MC sôi nổi + thí sinh tự tin (2 giọng).
- **0–4s Hook**: tên game + "thí sinh" khoe rành.
- **4–40s**: 3 câu, mỗi câu ~11s = MC hỏi → thí sinh trả lời (đồng hồ đếm 3 giây) → lật đáp án + 1 dòng kiến thức có nguồn. Nhịp hài: sai, sai, rồi cuối cùng cũng đúng.
- **40–50s CTA**: "Anh chị đúng mấy câu? Comment đáp án", rồi nhắn HeyBay.
- Câu hỏi là hiểu lầm có thật của khách; đáp án luôn có nguồn.

## 9. Các kiểu khách (sale tự quay, Claude dựng)
- **Nhân vật**: 1 sale đóng 3 kiểu khách (đổi mũ/áo/giọng), 1 sale đóng nhân viên HeyBay.
- **0–3s Hook**: "3 kiểu khách đặt vé Tết, bạn là kiểu nào?"
- **3–45s**: mỗi kiểu ~12s = cảnh diễn (phóng đại vừa phải) → chữ phản ứng → 1 mẹo có nguồn.
- **45–55s CTA**: "Tag người bạn là kiểu số 2", rồi nhắn HeyBay.
- Gửi kèm danh sách cảnh quay + lời thoại teleprompter; diễn viên không đọc số điện thoại.

## Công thức câu chốt hài (dùng cho format 7–9)
- **Phóng đại đời thường**: "Ngủ một giấc là tới quê" (chuyến 2 giờ sáng).
- **Kỳ vọng – thực tế**: khách nghĩ A, sự thật B (B là kiến thức có nguồn).
- **Gọi lại câu đầu**: câu cuối nhắc lại tình huống mở đầu theo hướng ngược lại.
- **Phản ứng một chữ**: "Ủa?!", "Khoan!", "Lại sai!" — chữ to trên màn hình, không emoji.
- Kiểm tra: đọc to — có chỗ nào cười được mỗi 8–12 giây không? Có câu nào chế giễu khách không (bỏ)?
