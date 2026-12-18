# Thư mục làm video bán hàng — HeyBay (`CONG-TY.txt = heybay`)

Đây là thư mục làm video riêng biệt của nhân viên Sale **HeyBay** (`https://heybay.vn` · Đại lý vé máy bay & tư vấn hành trình · `ZALO: 0365 036 006`).
**Tách biệt tuyệt đối**: Chỉ đọc hồ sơ và thư viện style trong `skills/sales-video-pipeline/companies/heybay/`. Tuyệt đối không dùng màu sắc, giọng văn, quy tắc hay style của HeySoft.
Người dùng **không phải dân kỹ thuật**: nói tiếng Việt ngắn gọn, dễ hiểu, mỗi lần chỉ nhờ họ làm một việc.

- Mọi yêu cầu về video, kịch bản, quay, edit, caption → dùng skill **`sales-video-pipeline`** (nó tự gọi `sales-script-writer` và `standalone-video-editor`).
- **3 thư mục cố định** (sale chỉ làm việc với 3 thư mục này):
  - `SOURCE/<video>/` — video quay gốc. **Chỉ đọc, không bao giờ sửa, xoá, ghi đè.**
  - `Cảnh trám hoặc hình ảnh minh họa/` — ảnh nền, ảnh minh họa, clip chèn (dùng chung, hoặc thư mục con `<video>/`).
  - `SẢN PHẨM/<video>/` — mọi file bàn giao: MP4, ảnh bìa, CAPTION.txt, phụ đề, dự án CapCut, ảnh kiểm tra.
- `STYLE MẪU/` — video demo các style sếp đã duyệt (1. Tiểu phẩm tin nhắn, 2. Đúng hay Sai). **Chỉ để xem.** Trước khi làm một video đồ hoạ + giọng AI, luôn mời sale xem demo và chọn style bằng skill `chon-style` (không tự chọn thay sale); thư viện style ở `skills/sales-video-pipeline/companies/heybay/styles/`.
- File trung gian của Claude (kịch bản, giọng đọc, timeline, NOI-DUNG.json, FEEDBACK.md) để trong `_lam-viec/<video>/`.
- `<video>` = `YYYY-MM-DD_<ten-khong-dau>`, cùng tên ở cả 4 nơi. Đường dẫn có dấu/khoảng trắng: luôn đặt trong dấu nháy kép.
- Luôn dừng chờ sale duyệt: (1) kịch bản, (2) danh sách cắt, (3) storyboard đồ họa nếu có, (4) kế hoạch sửa khi sale chê.
- Không đăng bài thay sale, không gửi video hay thông tin khách hàng ra ngoài khi chưa được đồng ý.

Câu lệnh nhanh sale hay dùng:
- "/help", "/tro-giup", "có những lệnh gì", "không biết bắt đầu từ đâu" → skill `help`: in hướng dẫn nhanh rồi hỏi sale muốn làm gì.
- "Làm video mới" → mời sale xem `STYLE MẪU` và chọn style (`/chon-style`), rồi mới viết kịch bản.
- "Làm video style 1" / "style 2" → làm theo style đó (vẫn có bản xem trước để duyệt).
- "Em quay xong rồi, video ở thư mục ..." → sang bước edit.
- "Sửa giúp em: ..." → lập kế hoạch sửa.
- "Kiểm tra máy" → chạy doctor của `standalone-video-editor`.
- "Mở trình sửa video" → `open-editor "SẢN PHẨM/<video>/timeline.json"` (trang sửa trên trình duyệt, tiếng Việt; chạy ở máy sale, chỉ nghe 127.0.0.1).
- "Học phong cách từ video này: <link>" → `learn-style` (chỉ học cách dựng, không chép nội dung).

---

# Default Video Editing Quality Standards (Step 2)

These defaults apply whenever the user does not specify custom brand or channel criteria in `projects/<slug>/BRIEF.md`. Explicit user instructions in the project brief always override these defaults.

## 1. Editorial & Structure Standards
- **Source integrity**: Never modify, overwrite, or delete original footage in `raw/`. All edits write to `work/` or `output/`.
- **First 3 seconds (Hook)**: Start immediately on the strongest statement, visual payoff, or core tension. Trim lead-in dead air, throat-clearing, and generic greetings.
- **Short-form pacing (Reels / Shorts / TikTok)**:
  - Target length: 45–120 seconds (unless requested otherwise).
  - Remove dead air pauses `>= 0.55s`, leaving natural breathing room (`0.14s–0.22s`) so speech never sounds robotic.
  - Every cut or visual beat must earn its place (new idea, emphasis, example, or reveal).
- **Long-to-Short repurposing (Lectures / Podcasts / Talks)**:
  - Segment transcript into self-contained topics before cutting.
  - Each short clip must have a clear hook, coherent body, and clean resolution — never cut mid-sentence.

## 2. Visual & Safe-Zone Standards
- **9:16 Vertical (1080x1920, 30fps)**:
  - Safe zone for captions & graphics: `x = 90..930`, `y = 200..1580` (avoid top status UI, right-side action buttons, and bottom caption/description overlay).
  - Keep speaker's eyes in the upper-middle third; never place subtitles over the speaker's mouth or chin.
- **16:9 Horizontal (1920x1080, 30fps)**:
  - Keep lower-third titles and captions inside 85% title-safe bounds (`margin >= 72px`).
- **Typography & Contrast**:
  - Max 2 lines per subtitle cue, concise chunks (3–6 words for high-energy vertical shorts).
  - Minimum contrast ratio `>= 4.5:1` (use subtle outline or semi-opaque pill backing on bright/busy backgrounds).
- **No cheap visual clutter**:
  - Avoid blinding white flashes between cuts.
  - Avoid repeating the exact same transition on every cut.

## 3. Audio Engineering Standards
- **Voice dominance**: Narration/speech is always the primary layer. Clean and normalize speech before mixing music.
- **Target loudness**: `-14 LUFS` (YouTube / Reels / TikTok) to `-16 LUFS` (conversational/podcast), True Peak `<= -1.0 dBTP`.
- **Background Music (BGM)**:
  - Match mood to content (educational/how-to talks -> light upbeat lofi/acoustic/indie; never dark/ominous drone unless the script is dramatic/investigative).
  - Prefer verified royalty-free sources (Pixabay Music, YouTube Audio Library, Free Music Archive).
  - Sit BGM `14–20 dB` below voice (`~0.10–0.16` gain before ducking) and duck smoothly under active speech.
  - Always apply a clean `1.5s` fade-out on BGM at the end (no abrupt cutoff).
- **Sound Effects (SFX)**:
  - Restraint over noise: use 2–4 tactile, real-world foley sounds (paper rustle, subtle click, soft pop, room transition) aligned precisely to visual landings rather than loud synthetic risers/whooshes on every cut.

## 4. Verification Standards (Before Claiming Done)
- Probe every final render with `video-kit.mjs probe` (verify exact resolution, fps, duration, codecs, audio presence).
- Generate a visual QA sheet (`video-kit.mjs contact-sheet`) and inspect framing, caption safe zones, legibility, and absence of black frames.
- Report exact measured values and note any unverified modality (e.g., if the AI model cannot directly listen to audio, state that explicitly and report measured loudness/peak stats instead).

---

# Learned Editing Rules (Step 6 — Living Feedback Memory)

> Every concrete user critique from Step 5 is distilled here into an enforceable rule so **every AI model** (Claude, Gemini, Codex, Cursor, Windsurf, Copilot, Cline, local LLMs) avoids repeating the same mistake.
> Add new rules with: `npm run learn -- --id <slug> --critique "..." --rule "..." --check "..."`
> Run `npm run sync` after manual edits so all AI adapters receive the update.

## Active Rules

### [R001] Mandatory Draft Approval Before Cutting
- **Critique / Snag**: AI jumps straight into cutting or rendering video from raw footage, wasting compute and producing wrong clip selections.
- **Rule / Fix**: Always inspect source + transcript first, output `DRAFT-PLAN.md` + `edl.json` with exact timestamps and clip topics, and **STOP for explicit user approval** before running any cut or render command.
- **Check / Impact**: Never run `video-kit.mjs cut`, `export`, or `hyperframes render` until the user approves `DRAFT-PLAN.md` (unless the user explicitly grants autonomous batch permission upfront).

### [R002] Propose Revision Plan Before Fixing Critiques
- **Critique / Snag**: After user feedback on a draft, AI immediately re-renders blindly without aligning on exact replacement assets, timestamps, or mix levels.
- **Rule / Fix**: After receiving critique (Step 5), write `REVISION-PLAN.md` mapping each critique point to exact changes (track mood, ducking level, timestamps, SFX replacements) and wait for user approval before re-rendering.
- **Check / Impact**: Every critique item maps 1-to-1 to a concrete parameter change confirmed by the user.

### [R003] Match BGM Mood & Apply Smooth Ducking + 1.5s Fade-Out
- **Critique / Snag**: Default/dark ambient drone music feels heavy and mismatched on educational or creator talking-head videos, competes with speech, and cuts off abruptly at the end.
- **Rule / Fix**: Use light, upbeat royalty-free BGM (e.g., Pixabay lofi/acoustic) for educational/creator content, mix 14–20 dB below narration with sidechain ducking under speech, and apply a `1.5s` fade-out at the end.
- **Check / Impact**: `mix-audio` runs with `--duck --fade-out 1.5 --lufs -14` and voice remains effortlessly intelligible throughout.

### [R004] Replace Harsh Synthetic SFX & White Flashes with Subtle Real Foley [SUPERSEDED by R019]
- **Critique / Snag**: Loud software-generated SFX whooshes and white flash transitions on every cut feel jarring and cheap.
- **Rule / Fix**: Ban white-flash cut fillers and harsh synthetic SFX; use at most 2–4 subtle real-world foley cues placed only on meaningful visual transitions or reveals.
- **Check / Impact**: Every SFX cue has a documented visual anchor timestamp; zero white-flash frames in contact-sheet inspection.

### [R005] Reference Videos Teach Editing Grammar, Never Content Copying
- **Critique / Snag**: When given a reference video, AI either ignores its pacing/structure or copies its literal text/branding.
- **Rule / Fix**: Run `video-kit.mjs analyze-ref` to measure scene count, pacing, shot rhythm, layout, and typography grammar in `REFERENCE-STYLE.md`, then apply those mechanics to the user's own original footage and script.
- **Check / Impact**: `REFERENCE-STYLE.md` exists with measured scene metrics; zero borrowed text or third-party branding appears in output.

### [R006] Respect Local RAM Limits During HyperFrames Renders
- **Critique / Snag**: Spawning default parallel Chrome workers on 8 GB RAM machines causes OOM failures during HyperFrames frame capture.
- **Rule / Fix**: Run `npm run doctor` first; if available memory is tight (`<= 8 GB` total or `< 2 GB` free), pass `--workers 1` (or `--workers 2`) and iterate with `--quality draft` before final `--quality high`.
- **Check / Impact**: Zero OOM crashes during HyperFrames renders; final quality passes `hyperframes lint` and `ffprobe` checks.

### [R007] Prevent Whisper Silence Hallucinations & Supply Proper Nouns Upfront
- **Critique / Snag**: During silent pauses, Whisper invents fake subscribe/channel promo lines, and mishears creator/company proper nouns (e.g., `Repio` -> `Raybell`, `Heybay`, `Software Engineer`).
- **Rule / Fix**: Pre-scan silences (`silencedetect`), pass `-mc 0 -sns -nth 0.55` plus `--prompt "Từ riêng chính xác: <vocab>." --carry-initial-prompt` (`--vocab`), and strip segments overlapping `>= 85%` with silent intervals.
- **Check / Impact**: Zero hallucinated sentences during dead air; 100% exact spelling of brand, speaker, and technical proper nouns in `.srt` and CapCut subtitles.

### [R008] Verify CapCut Desktop Is Closed & Backup Before Writing Drafts
- **Critique / Snag**: Writing `draft_content.json` while CapCut Desktop is open causes file lock/overwrite conflicts, and blind overwrites risk losing manual timeline tweaks.
- **Rule / Fix**: Always check whether `CapCut` is running before `--install-capcut` (ask user to close CapCut first), and automatically snapshot existing `draft_content.json` & `draft_meta_info.json` into `Backups/backup-<timestamp>/`.
- **Check / Impact**: Zero corrupted CapCut drafts; every existing CapCut project has a recoverable JSON backup before AI updates.

### [R009] Clean Dark + Single-Accent HyperFrames Graphics (No Emoji) & Highlight-Safe Camera Match
- **Critique / Snag**: Default AI motion graphics look tacky when stuffed with emojis and rainbow colors, and naive 2-camera color matching blows out skin highlights.
- **Rule / Fix**: Default HyperFrames motion graphics to dark background (`#0B0E14`), 1 crisp accent color, bold Vietnamese-diacritic-verified font (`Be Vietnam Pro`/`Montserrat`), and **zero emojis**; clamp 2-camera `match-color` brightness (`[-0.08, +0.08]`) and contrast (`<= 1.05`) to protect highlights.
- **Check / Impact**: Broadcast-clean Vietnamese typography with zero broken diacritics or emojis; matched multi-cam skin tones retain full highlight detail.

### [R010] On-Brand Colors From Company Website + Real Licensed Backgrounds [SUPERSEDED by R012]
- **Critique / Snag**: Explainer graphics used a self-picked accent (#00B884) on a plain dark background, so the video did not look like the company's brand and felt generic; the user asked to search for suitable backgrounds and respect the company's main color.
- **Rule / Fix**: Before designing graphics, pull brand colors, fonts and logo from the company website (e.g. firecrawl branding scrape) or company/BRAND.md and use them exactly (primary for accents, button color for CTA/chips). Use real free-for-commercial-use photos (Pexels/Unsplash/Pixabay) as scene backgrounds under a brand-tinted dark gradient (65-90%) with slow Ken Burns; avoid photos with readable foreign-language text, other countries' passports, identifiable faces or third-party brands; keep the original logo on a white card instead of cutting out its background.
- **Check / Impact**: DRAFT-PLAN or REVISION-PLAN lists brand hex codes with their source URL and every background image with source page + license; contact sheet shows brand colors, the real logo and photo backgrounds with text contrast readable in every scene.

### [R011] Anchor Path Markers To Path Geometry & Trail Reveals Behind Moving Objects
- **Critique / Snag**: On the animated flight-route scene, the green dots sat off the drawn path (up to ~54 px), the plane flew past the destination dot, and the green line reveal ran ahead of the plane; user: lỗi ở đường của máy bay với vài chấm xanh.
- **Rule / Fix**: When markers, dots or labels sit on an animated path (SVG/motion path), compute their positions from the path geometry itself (start/end/on-curve points or getPointAtLength, accounting for viewBox scaling) instead of fixed percentages; center label boxes by exactly half their width; stop moving objects just before the end marker; make stroke reveals trail the moving object (pathLength-normalized dash tweens synced to the motion progress, finishing to the marker after the object stops).
- **Check / Impact**: Capture frames at 3+ timestamps of every motion-path scene in each aspect ratio before rendering; every marker center lies on the stroke, the moving object never overshoots the end marker, and the revealed stroke never leads the object.

### [R012] On-Brand Colors From Company Website + Real Photo Backgrounds Kept In Original Color
- **Critique / Snag**: R010 tinted every photo background with a brand-colored gradient; the user wants the original background photos without the green overlay (lấy background gốc làm nền, không cần lớp phủ xanh), while keeping brand colors for graphics and text legible.
- **Rule / Fix**: Pull brand colors, fonts and logo from the company website or company/BRAND.md and use them exactly for graphics (accents, CTA buttons/chips, borders, glow). Use real free-for-commercial-use photos (Pexels/Unsplash/Pixabay) as scene backgrounds in their ORIGINAL colors (explainer brand.bgOverlay neutral by default: no color tint, only a light black gradient at top/bottom edges; none = no overlay at all; brand = old tinted look only if the user asks). Keep text readable with a dark glass plate behind titles plus text shadow. Avoid photos with readable foreign-language text, other countries' passports, identifiable faces or third-party brands; keep the original logo on a white card instead of cutting out its background — whenever `skills/sales-video-pipeline/company/logo.png` exists, show it on a rounded white card (#FFFFFF, radius 14–16px, soft shadow) top-left throughout and as a larger hero card in the CTA scene, never plain-text brand names (merged from Antigravity R014). Present real evidence as rounded glowing proof cards that pop in (back.out), and center GSAP-animated elements with flexbox/grid — never CSS `transform: translateY(-50%)` on an element GSAP animates (merged from Antigravity R010).
- **Check / Impact**: DRAFT-PLAN or REVISION-PLAN lists brand hex codes with source URL and every background image with source page + license; contact sheet shows photos in original color (no brand tint unless requested), the real logo, and every title/caption legible on bright backgrounds.
- **Supersedes**: `R010` (also merges Antigravity-branch R010 + R014)

### [R013] Clean CapCut v9+ Cache & Cross-Machine Safe Draft Transfer
- **Critique / Snag**: (Antigravity branch R011) Copying CapCut drafts across machines or updating an existing draft reloads stale timelines from the CapCut v9+ Timelines cache, misses root_meta_info.json registration, or breaks hardcoded OS font paths.
- **Rule / Fix**: Always export CapCut drafts with bundled MO-TRONG-CAPCUT.bat + install-to-capcut.ps1 and install via video-kit.mjs install-capcut (CapCut closed, R008), which backs up existing drafts, purges stale CapCut v9+ caches (Timelines/, {GUID}/, template.json, timeline_layout.json), remaps font_path to a Vietnamese font present on the target machine, and registers the draft at the top of root_meta_info.json.
- **Check / Impact**: Every exported CapCut folder includes MO-TRONG-CAPCUT.bat; target draft folder has zero stale Timelines/ after install; root_meta_info.json lists the project with streaming_edit_draft_ready=true.

### [R014] Auto-Research Verified Assets When The Salesperson Supplies None
- **Critique / Snag**: (Antigravity branch R012) When the user asks for a video topic without raw footage, B-roll or evidence images, AI stalls or fabricates claims and generic placeholders.
- **Rule / Fix**: Activate skills/auto-asset-researcher (/tim-tai-nguyen) whenever SOURCE/<video>/ and the cảnh trám folder have nothing usable: research brand palette from the company site, verify every fact on official sources, capture real proof screenshots as glowing cards, shortlist commercial-free natural-color B-roll (Unsplash/Pexels/Pixabay), show the shortlist for approval BEFORE downloading, save into 'Cảnh trám hoặc hình ảnh minh họa/<video>/' with RESEARCH-SOURCES.md, and stop at the Step 3 draft gate.
- **Check / Impact**: RESEARCH-SOURCES.md lists the verified URL and license for every fact, image and proof card; zero fabricated stats, prices or watermarked stock.

### [R015] 3-Folder Sales Delivery & Cross-Machine Portable Kit
- **Critique / Snag**: (Antigravity branch R013) Sales handoffs and moving the setup to another PC fail when files are scattered, Vietnamese folder names corrupt in ZIPs, or skills are tied to one machine.
- **Rule / Fix**: Keep and deliver every sales video in the 3 canonical folders: SOURCE/<video>/ = salesperson's original input only (read-only), 'Cảnh trám hoặc hình ảnh minh họa/<video>/' = B-roll, backgrounds, proof cards, RESEARCH-SOURCES.md, 'SẢN PHẨM/<video>/' = every deliverable (MP4s, cover, caption, .srt, QA sheet, CapCut project with MO-TRONG-CAPCUT.bat). Zip with UTF-8 file names (.NET ZipFile + Encoding.UTF8 on Windows, never bsdtar) via video-kit.mjs package-handoff --zip; ship the toolkit via npm run pack:sales with CAI-DAT.bat (Windows) and install-sales-kit.sh (macOS).
- **Check / Impact**: Windows Expand-Archive extracts the zip with exact Vietnamese folder names; deliverables only in SẢN PHẨM; nothing written into SOURCE.

### [R016] Never Read Phone Numbers Aloud — Show A Glowing Zalo/Hotline Pill
- **Critique / Snag**: (Antigravity branch R015) TTS reading 10-digit phone numbers digit by digit sounds robotic and drags the CTA.
- **Rule / Fix**: Never speak phone numbers in voiceover; use a natural cue (e.g. 'Nhắn Zalo trên màn hình để HeyBay báo giá và giữ chỗ cho anh chị') and show the number on screen as a glowing Zalo/hotline pill (ZALO: 0365 036 006, #0068FF with a bright #93C5FD border) in a safe corner throughout, highlighted/pulsing during the CTA.
- **Check / Impact**: CTA voice line and captions contain no spoken digits; contact sheet shows the Zalo/hotline pill readable in a safe corner and highlighted in the CTA.

### [R017] Show A Preview Before Rendering And Apply Requested Changes First
- **Critique / Snag**: User wanted a preview step before the full video render so they can watch it and ask for changes, instead of waiting minutes for a render and only then critiquing (cho thêm phần render trước khi render video để user xem và có yêu cầu chỉnh sửa không).
- **Rule / Fix**: Before any full render, produce a preview and STOP: explainer videos run explainer.mjs preview (voice + align + build + mix, one frame per scene, storyboard PREVIEW_<tag>.png and PREVIEW.md with time, voice line, on-screen text and background per scene; --video adds a low-quality draft MP4 with sound) and offer the browser editor for live playback; timeline videos open the browser editor after make-timeline. Apply every requested change and preview again; only after the user explicitly OKs the current version run explainer.mjs approve, then deliver/render. Use --skip-preview only when the user authorized rendering straight through.
- **Check / Impact**: render/deliver refuse until work/PREVIEW-APPROVED.json matches the current NOI-DUNG.json + assets signature (explainer.mjs status shows approved, not stale); the user saw PREVIEW.md or the editor playback before approval.

### [R018] Funny, Informative And Entertaining Videos In An Approved Style The Salesperson Picks First
- **Critique / Snag**: Manager (sếp) on 26/11/2026: two AI demo videos looked identical ('Sao c thấy video y chang… không khác gì nhau') because they reused one explainer template (same dark glass cards, same single HoaiMy narrator, same music and pacing), and asked for videos that are 'vừa hài vừa bổ sung kiến thức vừa giải trí'. After seeing drafts she approved two styles: 1. Tiểu phẩm tin nhắn (chat skit) and 2. Đúng hay Sai (quiz).
- **Rule / Fix**: For AI-made (graphics + AI voice) sales videos, never default to the plain narrated explainer: show the salesperson the approved style demos (STYLE MẪU/) and let them pick via /chon-style before writing the script (never pick for them). Build from skills/sales-video-pipeline/styles/<style>/ (STYLE.md + mau-NOI-DUNG.json): style 1 = chat scene with 2 cast voices (khach/heybay), style 2 = quiz scenes (mc/thisinh) with countdown + reveal. Write with sales-script-writer format 7/8 so every joke (react burst, punchline every 8-12 s) carries one sourced fact (R014); keep humour light and everyday, never mock the customer or competitors. Each new video must differ from the salesperson's previous one in at least 2 of: format, characters/voices, visuals, music/SFX (state it in SCRIPT.md/DRAFT-PLAN).
- **Check / Impact**: _lam-viec/<video>/STYLE.txt records the salesperson's choice before SCRIPT.md exists; NOI-DUNG.json uses the chosen style's scene type (chat or quiz) with cast + theme pop; every fact card has a source in RESEARCH-SOURCES.md; SCRIPT.md/DRAFT-PLAN says how the video differs from the previous one.

### [R019] Soft Purposeful SFX, Comedic Cues Only In Approved Funny Styles, Still No White Flashes
- **Critique / Snag**: R004 capped SFX at 2-4 subtle real foley cues after harsh synthetic whooshes and white flashes felt cheap; the manager then approved comedic styles (chat skit, quiz) that need small UI/game sounds (bubble pops, countdown ticks, right/wrong chimes, a record scratch on the punchline).
- **Rule / Fix**: Ban white-flash cut fillers and harsh whooshes in every video. Default (explainers, talking-head): at most 2-4 subtle cues on meaningful reveals. In the approved funny styles (chat / quiz): up to about 6 soft cues using the explainer generated presets (auto-pop, auto-tick, auto-ding, auto-chime, auto-buzz, auto-scratch) at volume 0.4 or lower (bubble pops about 0.2), each anchored to a mark (lineN, reactN, tickN, reveal) - never on every cut, never louder than the voice.
- **Check / Impact**: Every SFX entry in NOI-DUNG.json targets a mark or anchor; at most 4 cues outside funny styles and about 6 in chat/quiz videos; the mix stays at -14 LUFS with the voice clearly intelligible; zero white-flash frames on the contact sheet.
- **Supersedes**: `R004`

### [R020] Strict Multi-Company Isolation (HeyBay vs HeySoft) & Mandatory Pre-Export Fanpage QA Gate
- **Critique / Snag**: Running two distinct businesses (HeyBay B2C travel agency vs HeySoft B2B Odoo ERP software) on one shared company folder risks leaking brand colors, tone, legal rules (e.g. HeyBay bans '100%' while HeySoft's core verified USP is '100% mã nguồn & dữ liệu'), or styles across companies; exporting dark-themed Fanpage MP4s without bt709/yuv420p/loudness QA causes crushed blacks (`yuvj420p`) or color shifts on Facebook Reels.
- **Rule / Fix**: Isolate each company under `skills/sales-video-pipeline/companies/<id>/` (`heybay` vs `heysoft`) with separate workspaces (`Video-Sale-HeyBay` vs `Video-Sale-HeySoft`, locked via `CONG-TY.txt`) and separate kit zips (`npm run pack:sales -- --company heybay|heysoft`). Never mix styles, colors, logos, vocabularies, or compliance rules across companies. Keep module titles and brush highlights on a single crisp line (`white-space: nowrap`, zero orphan word wraps). Before exporting ANY video into `SẢN PHẨM/<video>/` or `STYLE MẪU/`, run the automated QA gate (`heysoft-editorial.mjs qa` / `probe --loudness` + `contact-sheet`) verifying exact `30.00 fps`, `yuv420p` TV-range, `bt709` color tags, `-14.0 ± 1.2 LUFS`, `True Peak <= -1.0 dBTP`, non-blank frames, zero cross-company leaks, and visual contact-sheet inspection.
- **Check / Impact**: `CONG-TY.txt` locks every workspace; `heysoft-editorial.mjs validate` and `qa` block cross-company terms, `yuvj420p`, missing `bt709`, and clipped peaks; `QA-REPORT.md` records 100% PASS before deliverables enter `SẢN PHẨM/`.

### [R021] Separate Brand Style From Rigid Scene Templates (Thiên Biến Vạn Hóa Theo Từng Kịch Bản)
- **Critique / Snag**: User saw the Style 2 preview reusing the exact same 5 hardcoded scene slots (`s01..s05`) and the same 2 stock office photos as the demo and critiqued: "mấy này k thể thay đổi theo kịch bản à. Ông setup cố định luôn à — kiểu tôi muốn nso thiên biến vạn hóa theo từng kịch bản riêng".
- **Rule / Fix**: Keep only the **Brand Visual Language** consistent (palette `#0D1117/#05C074/#2EE899`, fonts `Anton/Playfair Italic/Be Vietnam Pro`, kinetic 30fps physics, white-card logo + `ZALO: 0365 036 006`, and mandatory `qa` gate), while keeping the **scene count, scene order, visual metaphors, and backgrounds 100% script-driven** via `version: 2` dynamic `scenes: [...]` (2–12 scenes) combining modular presets (`story-incident`, `hook-stat`, `flow-pipeline`, `hook-carousel`, `compare`, `modules-carousel`, `proof-showcase`, `checklist-cards`, `cta`) and bespoke **`type: "custom"` HTML/CSS/JS scenes** tailored to each story's exact visual metaphor, paired with industry-matched natural-color photos/B-roll (`bg: { type: "photo"|"video"|"radial" }`).
- **Check / Impact**: Every new HEYSOFT Fanpage video uses `version: 2` `scenes[]` with a script-specific storyboard (at least 1 bespoke `custom` or domain-matched visual metaphor + industry-matched background assets, never copy-pasting the same 5 fixed slots across videos); `PREVIEW_*.png` renders inline real backgrounds for pre-render review.

### [R022] Real Commercial-Free BGM & Voice-Beat-Locked Card Spotlighting
- **Critique / Snag**: Synthetic auto-generated BGM sounds flat on commercial Ads, and multi-card scenes (e.g. 4 AI features) drift out of sync with voiceover or highlight 2 cards at once when animated with linear time formulas.
- **Rule / Fix**: Use real commercial-free instrumental BGM (e.g. Mixkit Stock Music Free License bundled in assets/bgm/ via music.file) ducked smoothly under voice at -14 LUFS with 1.5s fade-out; for multi-card numbered scenes, match spoken beat count 1-to-1 with card count and lock exclusive single-card spotlight lifts + soft pop SFX directly to measured audio sentence timestamps (SCENE_BEATS / atBeat).
- **Check / Impact**: timing-locked.json records exact sceneBeats matching spoken items; 4-frame beat-sync proof sheet confirms only 1 active card glows per spoken beat; final MP4 uses real BGM at -14.0 +/- 1.2 LUFS and True Peak <= -1.0 dBTP.

### [R023] Match Chat Bubble Sides To Real Phone Perspective (Header Party On Left, Phone Owner On Right)
- **Critique / Snag**: In chat skit videos (Style 1), the phone header showed HeyBay logo and name (meaning the screen is the customer's phone chatting with HeyBay), yet HeyBay bubbles appeared on the right and customer bubbles on the left — backwards compared to real Zalo/Messenger UX.
- **Rule / Fix**: In every chat scene (Style 1 / scenes/chat.js), align bubble sides strictly with real phone chat UX: the account shown in the phone header (HeyBay with avatar logo) MUST sit on the LEFT (side: 'left', incoming gray bubble), while the phone owner sending messages to them (khach) MUST sit on the RIGHT (side: 'right', outgoing brand-colored bubble with 'Đã xem' when the left party replies). Likewise, headMember() falls back to side: 'left' when no logo avatar is set.
- **Check / Impact**: Every Style 1 chat NOI-DUNG.json sets cast.khach.side='right' and cast.heybay.side='left' whenever header displays HeyBay; preview contact sheet confirms customer bubbles on right with 'Đã xem' and HeyBay replies on left.
