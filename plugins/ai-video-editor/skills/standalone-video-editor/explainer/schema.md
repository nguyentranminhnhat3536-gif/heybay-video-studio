# NOI-DUNG.json - mô tả các trường

File này nằm trong thư mục dự án (`projects/<slug>/NOI-DUNG.json`) cùng thư mục `assets/` (ảnh nền, logo). Lệnh `explainer.mjs validate` kiểm tra lại mọi điều dưới đây và báo lỗi bằng tiếng Việt.

## Cấp cao nhất

| Trường | Ý nghĩa |
|---|---|
| `version` | luôn là `1` |
| `slug` | tên ngắn không dấu (chữ thường, số, gạch ngang), dùng đặt tên file ra |
| `aspects` | `["9:16", "16:9"]` hoặc một trong hai |
| `brand` | thương hiệu (bên dưới) |
| `voice` | `{ "engine": "edge-tts" \| "stub", "voice": "vi-VN-HoaiMyNeural", "rate": "+8%", "vocab": ["Heybay", "visa"] }`. `stub` là giọng giả (tiếng bíp) để thử không cần mạng. `vocab` là từ riêng đưa cho whisper. Tuỳ chọn `pitch` (VD `-12Hz`) cho giọng chung |
| `theme` | `"glass"` (mặc định, diện mạo cũ) hoặc `"pop"` (sáng, vui: phụ đề trắng đậm viền tối dày, từ khoá vàng ấm #FFD43B; chữ phản ứng và cảnh chat/quiz viền dày hơn) |
| `cast` | người nói, xem mục "Nhiều giọng, chat, quiz" bên dưới |
| `music` | `{ "file": "auto" \| "đường/dẫn.mp3", "volume": 0.55, "duck": true, "fadeOut": 1.5 }`. `auto` = nhạc tự tạo, nhỏ lại khi có giọng |
| `sfx` | `[{ "scene": "s01", "at": "stamp", "file": "auto-thump", "volume": 0.5, "offset": 0 }]`. `at` là tên điểm nhấn của cảnh (`stamp`, `line1`, `tick1`, `reveal`...) hoặc mốc theo từ như `showAt`. `file`: tên tiếng động tự tạo (bảng bên dưới) hoặc đường dẫn file âm thanh |
| `captions.highlight` | các từ khoá được tô màu nhấn trong phụ đề |
| `post.caption` | chữ caption đăng bài (ghi ra `output/CAPTION.txt`), chuỗi hoặc danh sách dòng |
| `cover.at` | (tuỳ chọn) giây lấy ảnh bìa; mặc định ngay sau khi con dấu đóng |
| `scenes` | danh sách cảnh |

### brand

`primary` (màu chính: nhấn, đường bay, thanh tiến độ), `button` (chip và nút), `bgDark` (nền tối), `primaryLight` (tuỳ chọn, chữ nhấn phụ đề; mặc định pha trắng 30% từ màu chính), `danger` (tuỳ chọn, màu con dấu, mặc định `#FF4D4F`), `fontHeading`, `fontBody` (font có dấu tiếng Việt, lấy từ Google Fonts), `logo` (ảnh đặt trên khung trắng), `hotline`, `source` (link website nơi lấy màu và logo), `bgOverlay` (lớp phủ ảnh nền: `neutral` mặc định = giữ màu ảnh gốc, chỉ tối nhẹ mép trên/dưới; `none` = không phủ; `brand` = phủ màu thương hiệu như bản cũ — luật R012), `bar` (thanh thương hiệu: `{ "enabled": true, "tagline": "...", "right": "web · hotline", "style": "zalo" }`; `style: "zalo"` = viên bên phải màu xanh Zalo #0068FF viền sáng, nhấp nháy trong cảnh `cta` — luật R016, không đọc số trong lời thoại).

## Cảnh (`scenes[]`)

Trường chung: `id` (VD `s01`, không trùng), `type` (10 kiểu bên dưới), `voice` (lời đọc; hoặc `lines` cho cảnh nhiều người nói), `bg` (ảnh nền), tuỳ chọn `hold`, `captionOverrides`, `caption`, `speaker`, `lines`, `react`, `noCaptions`.

- `bg`: `{ "file": "assets/bg-s01.jpg", "pos916": "50% 50%", "pos169": "50% 35%", "bw": false, "extra916": "", "extra169": "" }`. `pos*` là vị trí cắt ảnh. `bw` = đen trắng. `extra*` là CSS đơn giản như `width:170%;left:-4%`. Lớp phủ theo `brand.bgOverlay` (mặc định `neutral`: giữ màu ảnh gốc, chỉ tối nhẹ mép trên/dưới, R012), ảnh chuyển động chậm (Ken Burns); chọn ảnh miễn phí thương mại, không có chữ nước ngoài đọc được, không mặt người nhận ra, không thương hiệu khác (R010).
- `bg.glow: true`: nền tối phát sáng vẽ sẵn bằng CSS (gradient màu thương hiệu, 3 tia sáng từ trên, vòng chân trời phía dưới), không cần ảnh và bỏ qua `bg.file`. Hợp với cảnh `showcase` và video giới thiệu sản phẩm phần mềm/website.
- `hold`: số giây giữ cảnh sau khi hết lời đọc (mặc định 0,4 giây; cảnh cuối 2,2 giây).
- `captionOverrides`: `[{ "say": "bốn mươi tám", "show": "48" }]`. Dùng khi chữ hiện trên phụ đề khác chữ đọc. `say` phải có trong `voice`. `say` có thể gồm cả từ đứng trước (VD `"Hotline không ba sáu ..."` -> `"Hotline 0365 036 006"`) để chúng nằm chung một dòng phụ đề.
- `caption`: (tuỳ chọn) một chuỗi thay toàn bộ chữ phụ đề của cảnh; mốc từng chữ chia đều theo lời đọc.

### Mốc `showAt` (mọi trường có đuôi `At`)

| Cách ghi | Ý nghĩa |
|---|---|
| `"từ chối"` | hiện đúng lúc cụm từ này được đọc (từ lần đầu xuất hiện) |
| `"visa#2"` | lần xuất hiện thứ 2 |
| `"hộ chiếu +0.4"` | sau mốc đó 0,4 giây (số âm = trước) |
| `2.4` | 2,4 giây tính từ lúc bắt đầu đọc cảnh |
| `""` hoặc bỏ trống | dùng mặc định của kiểu cảnh |

Mốc từ lấy từ `align` (whisper.cpp), nên đổi lời đọc rồi `voice` + `align` là mọi thứ tự căn lại.

## 10 kiểu cảnh

| `type` | Trường riêng |
|---|---|
| `hook-board` | `kicker`, `board.head` (2 chữ), `board.rows` (các cặp chữ, ký tự `›` vẽ thành mũi tên), `stamp.text`, `stamp.showAt` |
| `myth-fact` | `title` (xuống dòng bằng `\n`), `myth.tag/text/strikeAt`, `fact.tag/text/showAt` (`**đậm**` được) |
| `route` | `title`, `labels.start/mid/end`, `chip.text/showAt`, `fly.startAt/endAt`; hình học đường bay: `route.points` (3 điểm trong khung 1000x300) và `route.control` (tuỳ chọn). Chấm và nhãn luôn tính từ chính đường cong (R011) |
| `card` | `kicker`, `name`, `watermark`, `counter` (`"1/3"`), `chip.text/showAt`, `line1`, `line2`, `linesAt`, `badge.text/showAt` (vòng tròn như `48H`, bỏ trống = không có) |
| `rule` | `title`, `tiles[0..1]` (`icon`, `text`, `showAt`), `or.text/showAt`, `result.text/sub/showAt`. Biểu tượng: `suitcase`, `swap`, `plane`, `clock`, `check`, `document`, `passport`, `shield` |
| `point` | `label`, `title` (`**...**` = màu nhấn, kéo qua nhiều dòng được), `accent` (màu nhấn riêng cảnh), `glow` (thẻ nảy + viền phát sáng, mặc định bật), `body`, `bodyAt`, `panel` (`none` | `compare` | `proof`), `panelAt`, `compare.title/rows[0..1].label/value/tone/note`, `proof.source/quote/note` |
| `cta` | `logo` (trống = logo thương hiệu), `sub`, `question`, `button.text/showAt`, `hotline.label/number/showAt` (số trống = hotline thương hiệu) |
| `chat` | `header`, `status`, `clock`, `dayLabel`, `lines[]` (bắt buộc, xem bên dưới). Khung điện thoại, bong bóng hiện đúng lúc từng dòng được đọc |
| `showcase` | `kicker`, `title` (ngắn, `**...**` = màu nhấn), `watermark` (chữ mờ cỡ lớn phía sau), `items[0..2]` (`file` ảnh chụp giao diện, `frame` = `browser` / `phone` / `card`, `url` chữ trên thanh địa chỉ, `pos` vùng ảnh như `"50% 0%"`, `scroll` tự cuộn ảnh dài tới % chiều cao, `at`), `chips` (tối đa 4 nhãn phát sáng, cách nhau bằng `|`, hợp nhất khi có 1 khung), `chipsAt`, `layout` (`auto` theo số khung | `fan` hình quạt đối xứng, khung giữa nổi lên trước), `logo`. Không có `items` = cảnh mở đầu bằng logo trên thẻ trắng + vòng sáng. Mốc SFX: `logo`, `item0..2`, `chips` |
| `quiz` | `round`, `question`, `options` (2–3, mặc định `["ĐÚNG","SAI"]`), `answer`, `pick`, `pickAt`, `countdown` (0–5), `countdownAt`, `revealAt`, `fact.text/source`; dùng `voice` hoặc `lines` |

## Nhiều giọng, chat, quiz (video vui + có kiến thức)

### `cast`: người nói

```json
"cast": {
  "khach":  { "name": "Anh Tuấn", "voice": "vi-VN-NamMinhNeural", "rate": "+6%", "pitch": "+0Hz", "side": "left",  "avatar": "AT" },
  "heybay": { "name": "HeyBay",   "voice": "vi-VN-HoaiMyNeural",  "rate": "+8%", "pitch": "+0Hz", "side": "right", "avatar": "logo" }
}
```

`voice`: tên giọng edge-tts. Tiếng Việt chỉ có **2 giọng**: `vi-VN-HoaiMyNeural` (nữ) và `vi-VN-NamMinhNeural` (nam); muốn thêm người thì đổi `pitch` (VD `-12Hz` trầm hơn, `+20Hz` cao hơn) và `rate`. `side`: `left`/`right` (bên bong bóng chat). `avatar`: 1–3 chữ cái, hoặc `"logo"` = logo thương hiệu trong vòng tròn trắng. Thiếu trường nào thì lấy mặc định (giọng/tốc độ chung, `+0Hz`, bên trái/phải luân phiên, chữ đầu của tên).

### Cảnh nhiều người nói

- `"speaker": "khach"`: lời `voice` của cảnh được đọc bằng giọng/tốc độ/cao độ của người đó thay vì giọng chung.
- `"lines": [{ "who": "khach", "say": "lời đọc", "text": "chữ hiện (tuỳ chọn)" }]`: cảnh nhiều người nói, **không có `voice`** (lời đọc của cảnh = các `say` nối nhau). Mỗi dòng được đọc riêng bằng giọng của `who`, lưu đệm theo (giọng + tốc độ + cao độ + lời) nên sửa một dòng chỉ đọc lại đúng dòng đó. Các dòng nối bằng 0,35 giây im lặng vào `work/vo/<id>.mp3`; mốc từng dòng ghi ở `work/vo/<id>.lines.json`. Phụ đề không bao giờ gộp 2 dòng thoại. Mốc `showAt` vẫn là từ trong lời đọc ghép (nếu một từ lặp ở nhiều dòng, dùng cụm nhiều từ hoặc `từ#2`).
- `"react": [{ "text": "ỦA?!", "at": "Ủa", "style": "shake" }]`: chữ phản ứng kiểu truyện tranh (tối đa 24 ký tự), nảy lên đúng lúc mốc `at` (trống = 0,3 giây sau khi cảnh bắt đầu đọc), nằm khoảng 1,2 giây rồi mờ. `style`: `pop` (chỉ nảy), `shake` (rung cả cảnh vài px ~0,4 giây), `zoom` (nhấn nhanh 1,06 lần). Dùng được ở mọi kiểu cảnh. Điểm nhấn cho SFX: `react1`, `react2`...
- `"noCaptions": true`: ẩn phụ đề chạy phía dưới trong cảnh (SRT và CapCut vẫn đủ phụ đề). Cảnh `chat` mặc định ẩn (đặt `false` để hiện), `quiz` mặc định hiện.

### Cảnh `chat`

```json
{ "id": "s02", "type": "chat", "header": "HeyBay · Vé máy bay", "status": "đang hoạt động", "clock": "23:58", "dayLabel": "28 Tết",
  "bg": { "file": "assets/bg.jpg" },
  "lines": [
    { "who": "khach",  "say": "Em ơi, còn vé về quê ngày ba mươi Tết không em?", "text": "Em ơi, còn vé về quê ngày 30 Tết không em?" },
    { "who": "heybay", "say": "Dạ, năm nay không có ngày ba mươi Tết ạ.", "text": "Dạ, năm nay không có ngày 30 Tết ạ.",
      "fact": { "text": "Tháng Chạp năm Bính Ngọ chỉ có 29 ngày.", "source": "Bộ Nội vụ, TB 11483/TB-BNV" } },
    { "who": "khach",  "say": "Ủa?", "react": { "text": "ỦA?!", "style": "shake" } }
  ] }
```

Khung điện thoại (giao diện chung, không giống Zalo/Messenger). Bong bóng trái màu xám nhạt, phải màu thương hiệu (tối vừa đủ để chữ trắng đọc rõ). Bong bóng i hiện đúng lúc dòng i bắt đầu được đọc, có dấu "..." soạn tin ~0,5 giây trước đó; danh sách tự cuộn để bong bóng mới nhất luôn thấy; dưới bong bóng bên phải hiện "Đã xem" khi người bên trái trả lời. 16:9: điện thoại ở bên trái, thẻ minh chứng bên phải; 9:16: thẻ minh chứng phía trên điện thoại. `fact` (thẻ minh chứng, hiện cùng dòng thoại và ở lại đến khi thẻ sau thay) và `react` (chữ phản ứng, nảy ở đầu dòng +0,15 giây, trên khung điện thoại) là tuỳ chọn của từng dòng. Avatar ở đầu khung: người có `avatar: "logo"`, nếu không thì người bên phải. Điểm nhấn: `line1`.., `fact1`.., `react1`..

### Cảnh `quiz` ("Đúng hay Sai?")

```json
{ "id": "s03", "type": "quiz", "round": "CÂU 1/3", "question": "Tết 2027 có ngày 30 Tết?",
  "options": ["ĐÚNG", "SAI"], "answer": "SAI", "pick": "ĐÚNG", "pickAt": "chắc chắn",
  "countdown": 3, "countdownAt": "Ba hai một", "revealAt": "Sai rồi",
  "fact": { "text": "Tháng Chạp năm Bính Ngọ chỉ có 29 ngày.", "source": "Bộ Nội vụ, TB 11483/TB-BNV" },
  "lines": [ { "who": "mc", "say": "Câu một. Tết hai không hai bảy có ngày ba mươi Tết không?" }, { "who": "thisinh", "say": "Có chứ, chắc chắn đúng!" }, { "who": "mc", "say": "Ba, hai, một. Sai rồi!" } ] }
```

Sân khấu (tối, 2 đèn rọi, ánh sàn), nhãn vòng, câu hỏi, 2–3 nút lựa chọn, vòng đếm ngược (mỗi giây một số, bắt đầu ở `countdownAt`; `countdown` 0 = không đếm), thí sinh chọn (`pick` lúc `pickAt`: nút có viền vàng + nhãn "CHỌN"), lật đáp án (`revealAt`): đáp án đúng đổ màu thương hiệu + dấu tick, chọn sai thì rung và đỏ + dấu x, con dấu chéo "ĐÚNG!"/"SAI!" (theo kết quả của người chọn; không có `pick` thì ghi đáp án), rồi thẻ minh chứng `fact` trượt lên. `answer` và `pick` phải trùng một mục của `options`. Điểm nhấn: `tick1`..`tickN`, `pick`, `reveal`, `fact`.

### Tiếng động tự tạo cho `sfx[].file`

Tất định, ngắn, nhẹ, đỉnh thấp hơn nhiều so với giọng đọc (đặt `volume` 0,4–0,5):

| Tên | Âm thanh | Hợp với |
|---|---|---|
| `auto-thump` | thịch trầm ~0,35 giây (như cũ) | con dấu đóng (`stamp`) |
| `auto-pop` | "póp" ~70 ms | bong bóng chat (`line1`..) |
| `auto-tick` | tích tắc ~40 ms | đếm ngược (`tick1`..) |
| `auto-ding` | chuông nhỏ ~0,6 giây | thẻ minh chứng (`fact`) |
| `auto-chime` | 2 nốt đi lên ~0,7 giây | trả lời đúng (`reveal`) |
| `auto-buzz` | "bzzt" trầm mềm ~0,35 giây | trả lời sai (`reveal`) |
| `auto-scratch` | "rẹt" kim đĩa nhẹ ~0,35 giây | chữ phản ứng hài (`react1`..) |

```json
"sfx": [ { "scene": "s02", "at": "line1", "file": "auto-pop", "volume": 0.5 }, { "scene": "s02", "at": "react1", "file": "auto-scratch" } ]
```

Không dùng emoji ở bất kỳ trường nào (luật R009); `validate` sẽ chặn.

## File sinh ra trong dự án

- `work/vo/<id>.mp3` giọng từng cảnh, `work/vo/cache.json` (mã băm nội dung lời: cảnh không đổi thì không đọc lại), `work/vo/<id>.words.json` (mốc từng từ), `work/vo/<id>.lines.json` + `work/vo/_lines/` (cảnh nhiều dòng thoại: mốc từng dòng và đoạn đọc riêng từng dòng).
- `work/timing.json`, `work/captions.srt`, `ALIGN-REPORT.md` (bảng lệch từng dòng phụ đề), `QA-REPORT.md`.
- `work/hf-9x16/`, `work/hf-16x9/` composition HyperFrames; `work/render/` (đồ họa, mix.wav, stem giọng/nhạc).
- `output/` bản giao (MP4 ×2, ảnh bìa, SRT, CAPTION.txt, ảnh lưới QA, dự án CapCut ×2). Bản giao cũ tự chuyển vào `output/vN/`.
