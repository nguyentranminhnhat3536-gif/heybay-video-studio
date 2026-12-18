# Thư viện style video (sếp đã duyệt 26/11/2026)

Trước khi làm một video đồ hoạ + giọng AI, **sale xem video demo rồi chọn 1 style**. Không tự chọn thay sale. Lệnh `/chon-style` làm việc này.

Video demo nằm trong thư mục làm việc của sale: `Documents\Video-Sale\STYLE MẪU\`.

| Số | Style | Video demo | Cảm giác | Hợp khi | Format kịch bản |
|---|---|---|---|---|---|
| 1 | **Tiểu phẩm tin nhắn** | `STYLE MẪU\1 - Tiểu phẩm tin nhắn.mp4` | Đời thường, "ủa alo", vừa cười vừa nhớ mẹo | Có tình huống khách nhắn tin hỏi ngây ngô quanh một chủ đề (vé Tết, hành lý, đổi vé…) | Format 7 trong `sales-script-writer` |
| 2 | **Đúng hay Sai?** | `STYLE MẪU\2 - Đúng hay Sai.mp4` | Hồi hộp như game show, kích thích comment đáp án | Có 3 hiểu lầm phổ biến để đố | Format 8 trong `sales-script-writer` |

Cả hai style: khung dọc 9:16, dài 45–60 giây, `theme: "pop"`, 2 giọng AI (HoaiMy + NamMinh). Mỗi câu chốt vui phải đi kèm 1 kiến thức có nguồn thật (R014). Không đọc số điện thoại (R016). Có bản xem trước để sale duyệt rồi mới render (R017).

Mỗi thư mục style có:
- `STYLE.md` — cấu trúc, nhân vật, nhịp, tiếng động, cách làm video mới theo style.
- `mau-NOI-DUNG.json` — file nội dung mẫu (chính là video demo, chủ đề vé Tết 2027) để chép rồi sửa.
- `assets/` — ảnh nền mặc định (Pexels, giữ màu gốc). Logo lấy từ `../company/logo.png`.

Video do sale tự quay (có file trong `SOURCE/`) không dùng thư viện này: đi theo quy trình cắt ghép video quay trong `sales-video-pipeline`.
