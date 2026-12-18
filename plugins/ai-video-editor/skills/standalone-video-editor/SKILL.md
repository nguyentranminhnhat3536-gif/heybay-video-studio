---
name: standalone-video-editor
description: Edit videos from A-Z with ANY AI (Claude Code, Antigravity, Gemini CLI, Codex, Cursor, Windsurf, or Web LLMs) WITHOUT connecting to any Studio web app. Implements the complete Claude + CapCut Desktop + HyperFrames + Whisper.cpp + FFmpeg workflow (multi-cam clap sync, 2s-pause retake selection, anti-hallucination Vietnamese Whisper with proper nouns, safe CapCut draft generation with backup & process lock check, HyperFrames storyboard + dark/accent motion graphics, and -14 LUFS broadcast audio).
---

# Standalone Universal AI Video Editor (Zero Software Connection Required)

This skill empowers **any AI coding agent or chat model** to edit raw phone/camera videos or produce motion-graphics shorts **100% standalone in any folder on any computer** — with **zero connection to any Studio web server (`localhost:3456` is NOT needed)**.

It combines:
1. **The Claude Code + CapCut Desktop + HyperFrames + Whisper.cpp Workflow** (*"Edit Video Bằng Claude Từ A–Z"*: multi-camera clap sync, 2-second-pause stumble/retake removal, proper-noun Vietnamese transcription without silence hallucinations, non-destructive CapCut project creation while CapCut is closed, and HyperFrames motion graphics overlays).
2. **Broadcast Audio & Visual QA Standards**: `-14 LUFS` loudness normalization, sidechain BGM ducking under speech, `1.5s` smooth audio fade-out, phone-safe 9:16 / 16:9 typography, Vietnamese diacritic verification, and visual contact-sheet inspection.

---

## Bundled Zero-Dependency Portable Runner

This skill ships with a **single-file, zero-npm-dependency Node.js CLI** inside its own folder:
- Path: `<this-skill-dir>/scripts/standalone-video-edit.mjs`
- Requirements: `Node.js >= 20` + `FFmpeg` (`ffprobe`). Zero `npm install` or external repo imports!
- If the `.mjs` script is unavailable (e.g., pure Web Chat LLM), use the pure FFmpeg + CapCut JSON recipes in `references/ffmpeg-capcut-recipes.md`.

Let `TOOL="<this-skill-dir>/scripts/standalone-video-edit.mjs"`.

---

## Non-Negotiable Hard Gates

1. **Preserve Originals**: Never overwrite raw camera files (`chinh-dien.mp4`, `nghieng.mp4`). Write outputs into `work/` and `output/`.
2. **Step 1 Preflight (`doctor` / `setup`)**: Always verify `ffmpeg`, `ffprobe`, `whisper.cpp`, `HyperFrames`, and `CapCut Desktop` status before editing.
3. **Anti-Hallucination & Proper Nouns in Whisper**:
   - **Never transcribe silent gaps blindly** (Whisper invents fake YouTube subscribe ads during silence!). Always run `silencedetect` first and filter out segments inside silent spans.
   - **Always pass proper nouns** (`--vocab "Tên người, Tên công ty, Thuật ngữ"`) via `--prompt` + `--carry-initial-prompt` so names like `Sang`, `Repio`, `Heybay`, `Software Engineer` are never misheard.
4. **Cut-List Approval Gate (Before Writing CapCut / Cutting MP4)**:
   - Generate `CUT-LIST.md` + `edl.json` showing dropped retakes/silences vs kept takes -> **STOP and wait for user approval** before cutting or writing to CapCut (unless the user explicitly requested one-shot execution).
5. **CapCut Desktop Safety Rule (*"Chỉ ghi khi CapCut đã tắt + Backup trước khi ghi"*)**:
   - Check if `CapCut` is running before writing into CapCut's `com.lveditor.draft` folder. If CapCut is open, ask the user to close CapCut first so CapCut does not overwrite or corrupt `draft_content.json`.
   - Always back up existing `draft_content.json` & `draft_meta_info.json` to `Backups/backup-<timestamp>/` before updating a CapCut project.
6. **HyperFrames Storyboard & Style Gate**:
   - Build `STORYBOARD.html` / `STORYBOARD.md` for user approval **before** heavy HyperFrames rendering.
   - Default professional motion-graphics style: **dark background (`#0B0E14`), 1 crisp accent color (e.g. `#FF6B00` or brand color), bold sans-serif font with full Vietnamese diacritics (`Be Vietnam Pro` / `Montserrat`), ZERO emojis**, graphics timed strictly to cut points, and `--workers 1` on `<= 8 GB` RAM machines.

---

## End-to-End 4-Stage Workflow

### Stage 1 — Check & Install Tools (`Cài công cụ`)
Run environment check (and auto-install portable `whisper.cpp` + quantized multilingual `ggml-small-q5_1.bin` if missing):

```bash
node "$TOOL" doctor
# If whisper.cpp is missing on this machine, auto-install it (~190MB, zero Python/PyTorch needed):
node "$TOOL" setup
```

### Stage 2 — Multi-Cam Sync, Retake Removal & Rough Cut into CapCut (`Cắt thô vào CapCut`)

1. **Probe raw camera file(s)** (never guess resolution, fps, or duration):
   ```bash
   node "$TOOL" probe chinh-dien.mp4 --loudness
   ```
2. **(If 2 cameras were recorded with a clap at the start) Sync cameras & optionally match color**:
   ```bash
   node "$TOOL" sync-multicam chinh-dien.mp4 nghieng.mp4
   # Optional highlight-safe color match (prevents overexposed skin highlights):
   node "$TOOL" match-color nghieng.mp4 --ref chinh-dien.mp4 --out work/nghieng-matched.mp4
   ```
3. **Transcribe with proper nouns + remove silences & "2-second pause" stumbled retakes**:
   *(Tip for creators: when stumbling on a sentence, pause ~2 seconds and repeat the full sentence — `rough-cut` compares adjacent takes and automatically drops the stumbled attempt!)*
   ```bash
   node "$TOOL" rough-cut chinh-dien.mp4 --lang vi --vocab "Sang, Repio, CapCut, HyperFrames" --out-dir work
   ```
   - Inspect `work/CUT-LIST.md` and `work/edl.json`.
   - **STOP & show `CUT-LIST.md` to the user for approval.**
4. **(Recommended) Build ONE `timeline.json` and deliver BOTH the MP4 and an editable CapCut project** — see "Editable-Project Pipeline" below. The legacy `capcut-draft --video ...` form that follows still works.

   **Legacy: Write Non-Destructive Multi-Track Project into CapCut Desktop**:
   *(Ensure CapCut Desktop is CLOSED! Keeps original video file, original color, fixed zoom `scale=1`, editable native subtitles, and optional synced Camera 2 on Track V2.)*
   ```bash
   node "$TOOL" capcut-draft \
     --video chinh-dien.mp4 \
     --edl work/edl.json \
     --cam2 work/nghieng-matched.mp4 \
     --cam2-offset 1.42 \
     --srt work/captions.srt \
     --bgm auto-lofi \
     --name "Video_Dau_Tien" \
     --out output/Video_Dau_Tien_CapCut \
     --install-capcut
   ```

### Stage 3 — Motion Graphics with HyperFrames (`Motion graphics bằng HyperFrames`)

1. **Create a Motion-Graphics Spec (`work/graphics.json`) & Generate Visual Storyboard FIRST**:
   Supported clean, zero-emoji presets:
   - `lower-third`: Speaker name · role · company (`"Sang · Software Engineer · Repio"`)
   - `keyword-pop`: Small lead-in line + giant bold accent keyword synced to exact spoken timestamp
   - `explainer-cards`: 3–4 dark glass cards summarizing key points
   - `negative-neon`: Desaturated B&W contrast mood + neon warning callout for pain-point/mistake moments
   ```bash
   node "$TOOL" storyboard --spec work/graphics.json --out-dir work/hyperframes-gfx
   ```
   - **STOP & present `work/hyperframes-gfx/STORYBOARD.md` (and `STORYBOARD.html`) for user approval** before rendering!
2. **Validate & Render HyperFrames Composition**:
   ```bash
   npx hyperframes lint work/hyperframes-gfx
   # Always pass --workers 1 on <= 8 GB RAM machines!
   npx hyperframes render work/hyperframes-gfx --quality draft --workers 1 --output output/graphics-preview.mp4
   ```
   - To put rendered motion graphics into BOTH outputs, list them in `tracks.graphics` of `timeline.json` (`{ "id": "g01", "preset": "keyword-pop", "start": 12.0, "end": 15.0, "file": "work/gfx/g01.mov" }`, times on the cut timeline). Build a backdrop-free composition with `storyboard --spec work/graphics.json --out-dir work/gfx --transparent`, then render with alpha: `npx hyperframes render work/gfx --format mov --quality draft --workers 1 -o work/gfx/g01.mov` (ProRes 4444 + alpha, verified; PNG stills also work). `render-mp4` overlays them; the CapCut project gets a "Đồ họa" track. (The old `--overlays` flag was never implemented and is no longer documented.)

### Stage 4 — Direct Standalone MP4 Render & Iterative Polish (`Xuất trực tiếp hoặc Sửa sau khi xem`)

- **Need a finished MP4 directly without opening CapCut at all?** Run `auto-edit` (executes approved EDL cuts, 9:16/16:9 reframing, UTF-8 Vietnamese ASS captions, warm Lo-fi BGM, sidechain ducking, `1.5s` fade-out, `-14 LUFS` normalization, and `qa-sheet.png` in one command):
  ```bash
  node "$TOOL" auto-edit chinh-dien.mp4 \
    --edl work/edl.json \
    --srt work/captions.srt \
    --bgm auto-lofi \
    --aspect 9:16 \
    --approve \
    --out output/final-short.mp4
  ```
- **When the user gives editor feedback** (e.g., *"chữ ở 01:20 che mặt, chuyển cảnh hơi gấp, đổi nhạc nhẹ hơn"*):
  1. Write `REVISION-PLAN.md` mapping each critique 1-to-1 to exact timestamps/parameters -> confirm with user.
  2. Double-check **Vietnamese diacritics** (`ă, â, đ, ê, ô, ơ, ư` + 5 tone marks) and cut transitions on `qa-sheet.png` before delivering!

---

## Editable-Project Pipeline (one timeline -> MP4 + CapCut that always match)

```
edl.json + captions.srt + SCRIPT.md + BRAND.md + TEAM.md --make-timeline--> timeline.json --deliver--> <slug>.mp4 + <slug>_CapCut/ + EDIT-GUIDE.md ...
                                                             \--edit-timeline (small fixes by chat; re-delivers both)
```

`timeline.json` (version 1) is the single source of truth: `canvas` (1080x1920, `fit`: `fill` = cover-crop, `contain`, `blur`), `brand` (accent / font / logo), `sources`, and `tracks`: `clips` (in/out on the source file), `captions`, `texts` (role hook | lower-third | keyword | cta), `logo`, `graphics`, `bgm` (volume, duck under voice, fades). Times in captions/texts/graphics are on the CUT timeline; clip lengths are frame-snapped so MP4 and CapCut have the same duration.

```bash
# 1. timeline from an APPROVED EDL (source-time SRT is remapped onto the cut timeline; lines in cut ranges vanish)
node "$TOOL" make-timeline --edl work/edl.json --video raw/chinh-dien.mp4 --srt work/transcript.srt \
  --script SCRIPT.md --brand company/BRAND.md --team company/TEAM.md --sale "Anh A" --aspect 9:16 --out work/timeline.json
#    (--srt-time output when the SRT is already on the cut timeline, e.g. rough-cut's captions.srt; --fit contain|blur; --bgm none|<file>)

# 2a. MP4 only        node "$TOOL" render-mp4 --timeline work/timeline.json --out output/final.mp4
# 2b. CapCut only     node "$TOOL" capcut-draft --timeline work/timeline.json --out output/final_CapCut [--install-capcut]
# 2c. Everything      node "$TOOL" deliver --timeline work/timeline.json --out-dir output/<slug> [--install-capcut]
#     -> <slug>.mp4, <slug>_CapCut/, timeline.json (copy to edit), EDIT-GUIDE.md, qa-sheet.png, CAPTION.txt

# 3. small edit by chat (always --dry-run first and show the change to the user = Revision Gate R002)
node "$TOOL" edit-timeline output/<slug>/timeline.json --op '{"type":"set-caption","id":"s03","text":"..."}' --dry-run
node "$TOOL" edit-timeline output/<slug>/timeline.json --op '{"type":"set-caption","id":"s03","text":"..."}'
#    ops: set-caption · set-text · remove-clip · trim-clip (in/out) · move-clip (to) · move-text (start/end) · set-bgm (file/volume/duckVolume) · toggle-logo · remove-graphic
#    saves timeline.json.bak-<time> first, re-anchors captions after clip edits, re-delivers MP4 + CapCut. --no-render to skip; --ops-file for several ops.

# 4. after the user closes CapCut:  node "$TOOL" install-capcut output/<slug>/<slug>_CapCut
```

CapCut project tracks: **Video chính** (one segment per clip, 9:16 fill), **Video phụ (cam 2)** (hidden segments, only when `sources.cam2`), **Phụ đề** (one editable subtitle per line), **Chữ — Hook / Tên / CTA / Từ khoá**, **Logo**, **Đồ họa**, **Nhạc nền** (fade in/out + volume keyframes that duck under captions, identical envelope to the MP4). `deliver` never writes into CapCut while CapCut is running (R008): it still produces the MP4 + project folder and says so; `--install-capcut` backs up the existing draft first.

## Browser Editor (`open-editor`): CapCut-like multi-track editing in the browser

Preferred way for the sale to fine-tune a delivered video: no CapCut needed, nothing to install (still zero npm dependencies; the UI is plain HTML/CSS/JS in `<this-skill-dir>/editor/`, so keep the `editor/` folder next to `scripts/`).

```bash
node "$TOOL" open-editor output/<slug>/timeline.json            # opens the browser at http://127.0.0.1:3457/ (loopback only)
node "$TOOL" open-editor output/<slug>/timeline.json --port 0 --no-open   # random port, no browser; prints {"url","port","token",...} as one JSON line
```
- UI is Vietnamese: sentence list (left), 9:16 preview with captions/hook/CTA/logo drawn over the source video (centre), properties (right), multi-lane timeline (Chữ / Phụ đề / Video / Đồ họa / Nhạc). Space = play, arrows = 1 frame, Shift+arrows = 1 s, Delete, Ctrl+Z / Ctrl+Y, Ctrl+S.
- Edit: double-click a caption/text to retype; drag blocks to move, drag edges to resize; video clips: drag edges to trim (limited to the source file), drag to reorder, delete a sentence; drag text on the preview to move it vertically; add text/caption; BGM file, volume, ducking, fade-out; logo on/off + corner; undo/redo; autosave after 1.5 s of no edits (always writes `timeline.json.bak-<time>` first, keeps the newest 20).
- **Safe zones** (select TikTok / Reels / Shorts): shaded areas covered by each app's own UI, plus a red warning when text/captions enter them. The ratios are estimates (see the source note at the top of `editor/editor.js`): confirm by posting a test.
- **Xuất video** = `deliver` (MP4 + CapCut project + EDIT-GUIDE). **Xuất đoạn đã chọn**: drag on the time ruler to select a range, then export just that range (`render-mp4 --from --to`). **Cài vào CapCut** asks for confirmation and refuses while CapCut is running (R008).
- Security: the server binds 127.0.0.1 only, checks the Host header, requires the per-session token on every write, serves only the timeline's folder and files the timeline references (path traversal blocked), and supports HTTP Range (206) so the video can seek. `POST /api/shutdown` or Ctrl+C stops it.
- The editor edits the same `timeline.json` as `edit-timeline`: both validate with the same function, and clip operations (trim, delete, reorder) use the same engine (captions re-anchor to their sentence).

### Export one range
```bash
node "$TOOL" render-mp4 --timeline output/<slug>/timeline.json --out output/<slug>/part.mp4 --from 12.5 --to 30
```
Cuts exactly that span of the OUTPUT timeline (frame-exact, 1080x1920), keeps the captions/texts/BGM of that span, BGM fades 0.3 s at both ends.

### Learn the style of a reference video (`learn-style`)
```bash
node "$TOOL" learn-style <URL or reference.mp4> --out work/style.json [--keep-download]
node "$TOOL" make-timeline ... --style work/style.json      # applies caption position/size + hook position
node "$TOOL" rough-cut ... --style work/style.json          # silence padding that follows the reference's pace
```
- Measures editing GRAMMAR only (rule R005, never content/branding): number of shots and their length (FFmpeg scene detection), cuts per 10 s, aspect/duration, a rough estimate of the text zone (edge density per horizontal band across sampled frames, not OCR, confidence reported), loudness (LUFS) and a guess whether there is a background music bed. Writes `style.json`, `STYLE.md` (Vietnamese) and `style-sheet.png`.
- URLs are downloaded with **yt-dlp** (<= 720p, into a temp folder deleted after the analysis unless `--keep-download`). `doctor` reports `ytDlp`; if it is missing the command says so in Vietnamese and the sale downloads the file by hand and passes the path. Never install yt-dlp silently.
- Limits: the text zone and music guess are rough; it only analyses the first 180 s; `apply.captionY/captionScale/hookPosition` are written only when the text-zone confidence is "trung bình".

## Explainer Template (`explainer.mjs`): NOI-DUNG.json -> 2 MP4 + CapCut + captions, editable at the root

For motion-graphics explainer videos (script -> voice -> branded scenes), content lives in ONE readable file `projects/<slug>/NOI-DUNG.json` (texts, brand colours/fonts/logo, background photos, voice lines, anchors) and design lives in 9 reusable scene types. Edit the JSON (or the browser editor), re-run `deliver`: voice, captions and effects re-align to the real spoken words. Zero npm dependencies; the folder `explainer/` must stay next to `scripts/`. Field reference (Vietnamese): `explainer/schema.md`; full example: `explainer/example/NOI-DUNG.json`.

```bash
EX="<this-skill-dir>/scripts/explainer.mjs"
node "$EX" init projects/<slug>                       # copies a sample NOI-DUNG.json + assets/ (put photos + logo into assets/)
node "$EX" validate projects/<slug>/NOI-DUNG.json     # structure, colours, files, emoji ban, anchors (errors in Vietnamese)
node "$EX" voice   projects/<slug>/NOI-DUNG.json [--scene s03] [--force]   # edge-tts, cached by text: unchanged scenes are not re-read
node "$EX" align   projects/<slug>/NOI-DUNG.json      # whisper.cpp word times -> timing.json + captions.srt + ALIGN-REPORT.md
node "$EX" build   projects/<slug>/NOI-DUNG.json      # HyperFrames compositions 9:16 + 16:9
node "$EX" editor  projects/<slug>/NOI-DUNG.json [--port 3460] [--no-open]  # visual editor on 127.0.0.1 (prints {"url","token"})
node "$EX" preview projects/<slug>/NOI-DUNG.json [--video] [--aspect 16:9]   # PREVIEW BEFORE RENDER: voice+align+build+mix, 1 frame per scene, storyboard PREVIEW_<tag>.png + PREVIEW.md (time, voice line, on-screen text, background); --video adds a low-quality draft MP4 with sound. Then STOP for the user.
node "$EX" approve projects/<slug>/NOI-DUNG.json [--note "..."]   # only after the user said OK to the preview; records the approved content signature
node "$EX" status  projects/<slug>/NOI-DUNG.json      # previewed / approved / stale (content changed after approval)
node "$EX" render  projects/<slug>/NOI-DUNG.json [--aspect 9:16] [--quality draft]   # --workers auto = 1 on <= 8 GB RAM (R006); refuses until approved
node "$EX" mix     projects/<slug>/NOI-DUNG.json      # voice per scene + BGM duck + 1.5 s fade + SFX -> -14 LUFS, stems
node "$EX" deliver projects/<slug>/NOI-DUNG.json [--skip-qa-frames] [--no-whisper] [--install-capcut]
node "$EX" qa      projects/<slug>/NOI-DUNG.json      # screenshots at >= 3 times per scene, route geometry check (R011), contact sheets
```

- **Preview gate (R017)**: `render` and `deliver` refuse to run until the CURRENT `NOI-DUNG.json` + `assets/` were previewed (`preview`) and approved (`approve`). Any later edit invalidates the approval -> preview again. Workflow: `preview` -> send the user `PREVIEW.md` + `PREVIEW_<tag>.png` (and offer the browser editor for live playback with sound) -> apply their requested changes and re-run `preview` -> only when they say OK: `approve` -> `deliver`. `--skip-preview` is ONLY for when the user explicitly authorized rendering straight through. In the editor, "Xuất video" asks for confirmation and counts as approval.
- Scene types: `hook-board`, `myth-fact`, `route`, `card`, `rule`, `point`, `cta`, `chat`, `quiz`. Brand colours come from `brand` (take them from the company website, R010); backgrounds are real licensed photos under a brand-tinted gradient; no emoji (R009).
- **Funny + informative videos (dialogue, chat, quiz)**: top-level `cast` defines speakers (each an edge-tts voice + rate + pitch, chat side, avatar); a scene can use one cast voice (`"speaker": "khach"`) or be a multi-speaker scene via `"lines": [{ "who", "say", "text" }]` (every line is synthesised with its own voice, cached per line, joined with 0.35 s gaps, line start/end in `work/vo/<id>.lines.json`). `chat` = phone UI whose bubbles pop exactly when each line is spoken (typing dots 0.5 s before, auto-scroll, optional `fact` proof card and `react` per line); `quiz` = game-show "Đúng hay Sai?" (countdown ring, contestant's pick, reveal + ĐÚNG!/SAI! stamp, proof card). Any scene accepts `react: [{ text, at, style: pop|shake|zoom }]` comic bursts and `noCaptions`. `"theme": "pop"` gives a brighter look (white captions with thick dark stroke, warm yellow highlights). SFX presets for `sfx[].file`: `auto-thump`, `auto-pop`, `auto-tick`, `auto-ding`, `auto-chime`, `auto-buzz`, `auto-scratch`; marks to target: `line1..`, `react1..`, `fact1..` (chat), `tick1..`, `pick`, `reveal`, `fact` (quiz). Runnable sample with the stub voice: `explainer/example-hai/` (copy it out of the skill folder before building).
- `showAt` anchors are words of the voice line (`"từ chối"`, `"hộ chiếu +0.4"`, `"visa#2"`) or seconds: effects appear when the word is spoken. Route markers are computed from the path geometry (R011).
- Caption timing: whisper.cpp word times blended with a per-syllable model and snapped to silences measured by ffmpeg; `ALIGN-REPORT.md` lists every caption start vs the spoken word (target <= 0.1 s). `voice.engine: "stub"` generates fake tone speech for offline tests.
- `deliver` moves the previous `output/` into `output/vN/`, writes MP4 x2, covers, SRT, CAPTION.txt, QA sheets and two CapCut projects (video layer without captions + real CapCut subtitle text + one voice segment per scene + BGM + SFX). It never writes into the real CapCut folder unless `--install-capcut` and CapCut is closed (R008, with backup).
- Editor: scene list (add/delete/duplicate/reorder/change type), live preview of the real composition with audio, form per scene, click a word to set `showAt`, brand/voice/music card, "Đọc lại giọng" re-reads and re-aligns one scene, save validates + backs up (`NOI-DUNG.json.bak-<time>`, newest 20), "Xuất video" = `deliver`. Loopback only, per-session token, path traversal blocked.
- Fonts and GSAP load from Google Fonts / jsDelivr at render time (internet needed for render, not for validate/align/build/mix).

## References Inside This Skill
- Ready-to-use Vietnamese prompt templates (`aislop.vn` workflow): `references/aislop-claude-prompts.md`
- Pure FFmpeg filtergraphs & CapCut `draft_content.json` v360000 schema (for zero-Node / Web LLM environments): `references/ffmpeg-capcut-recipes.md`
