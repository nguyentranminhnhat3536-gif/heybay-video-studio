---
name: video-editor
description: Orchestrate the complete 6-step AI video editing workflow (Brief -> Quality Standards -> Draft Plan Approval Gate -> Reference Style & FFmpeg/HyperFrames Render -> Concrete Critique Revision Gate -> Learned Skill Evolution). Use whenever the user asks to edit raw footage, repurpose a long lecture/talk into short clips (Reels/Shorts/TikTok), or run an end-to-end AI video edit.
---

# Video Editor (Master 6-Step Orchestrator)

This skill executes a structured, model-agnostic video production pipeline built around **two strict human approval gates** and a **self-improving Step 6 learning loop**.

## Step 0 — Preflight (First Run or On Tool Error)

Run `npm run doctor -- --json` to verify available runtimes (Node.js, FFmpeg/FFprobe, HyperFrames CLI, Chrome, transcription providers, and system RAM).
- Never assume Python or Whisper is installed without checking `doctor`.
- If system RAM is `<= 8 GB` or available RAM `< 2 GB`, remember to pass `--workers 1` to HyperFrames renders.

## Step 1 — Brief & Source Audit (Ghi việc)

0. **No raw footage or missing B-roll / evidence images?** Load `skills/auto-asset-researcher/SKILL.md` first to automatically research verified facts, exact brand colors, official proof screenshots (for rounded glowing proof cards), and clean royalty-free Unsplash/Pexels/Pixabay B-roll, saving them inside `projects/<slug>/raw/` (and/or `Cảnh trám hoặc hình ảnh minh họa/`) with a `RESEARCH-SOURCES.md` manifest before drafting.
1. Initialize an isolated workspace without altering original footage:
   ```bash
   node scripts/video-kit.mjs init-project <slug> --source "<source-path>" [--ref "<ref-path>"]
   ```
2. Probe exact media specs:
   ```bash
   node scripts/video-kit.mjs probe "<source-path>" --json
   ```
3. Obtain an accurate transcript (never invent dialogue or timestamps):
   - If the user already supplied `.srt`, `.vtt`, or `.json`, normalize/import it.
   - Otherwise run:
     ```bash
     node scripts/video-kit.mjs transcribe "<source-path>" --provider auto --out-dir "projects/<slug>/work"
     ```
   - If no local ASR or API key is configured, inform the user clearly which zero-cost or API options are available (local Whisper / `GROQ_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ELEVENLABS_API_KEY` / user-provided `.srt`) before proceeding.

## Step 2 — Lock Quality Standards (Tiêu chuẩn)

1. Read `rules/quality-standards.md` and `rules/learned-rules.md`.
2. Fill in `projects/<slug>/BRIEF.md` with the user's explicit goals + defaults for anything unspecified:
   - Output aspect (`1080x1920` 9:16 for Reels/Shorts/TikTok, or `1920x1080` 16:9 for YouTube).
   - Target clip duration (e.g., 60–90s shorts from a long talk).
   - Pacing, hook standard (first 3 seconds), caption safe zone, BGM mood, ducking, 1.5s fade-out, and restrained SFX policy.

## Step 3 — Draft Plan & HARD APPROVAL GATE (Bản nháp — Duyệt trước khi cắt)

1. For talking-head silence trimming, run silence analysis first (plan only):
   ```bash
   node scripts/video-kit.mjs detect-silences "<source-path>" --out "projects/<slug>/work/silence-edl.json" --json
   ```
2. Read the transcript carefully and design the editorial cut:
   - **Long lecture -> Short clips**: Identify self-contained topics with a strong hook, clear value, and complete ending.
   - **Raw talking-head**: Remove dead air and false starts while preserving natural breaths and speaker energy.
3. Write `projects/<slug>/DRAFT-PLAN.md` (from `templates/DRAFT-PLAN.template.md`) and `projects/<slug>/edl.json` (`"status": "draft"`).
4. **HARD GATE — STOP HERE**: Present the draft plan (proposed clips, exact `start -> end` timestamps, hooks, visual plan, audio plan) and ask the user to approve or adjust **before running any cut or render**.
   - Only bypass this pause if the user explicitly wrote an autonomous instruction like *"auto-edit and render without pausing for draft approval"*.

## Step 4 — Reference Style & Rendering (Video mẫu + FFmpeg / HyperFrames)

1. If a reference video was supplied, load `skills/reference-analyzer/SKILL.md` and run:
   ```bash
   node scripts/video-kit.mjs analyze-ref "<ref-path>" --out-dir "projects/<slug>/work/ref" --json
   ```
   Extract pacing, scene count, framing, typography, and transitions into `projects/<slug>/REFERENCE-STYLE.md`. Learn editing mechanics only — never copy content or branding.
2. Mark `edl.json` as `"status": "approved"` and run a `--dry-run` check first:
   ```bash
   node scripts/video-kit.mjs cut "<source-path>" --edl "projects/<slug>/edl.json" --out "projects/<slug>/work/cut.mp4" --dry-run
   ```
3. Choose the rendering path based on visual complexity:
   - **Fast Editorial Cut + Audio + Captions (FFmpeg Engine)**:
     - `cut` -> `mix-audio` (load `skills/audio-polish/SKILL.md`) -> `caption` -> `export --preset reels|youtube`.
   - **Motion Graphics / Kinetic Type / Reference-Matched Animations (HyperFrames Engine)**:
     - Load `skills/hyperframes-studio/SKILL.md`, scaffold with `npx hyperframes init`, author HTML+CSS+GSAP over the clean cut, run `npx hyperframes lint`, and render `--quality draft` first.
4. Run visual & technical QA before sharing the draft:
   ```bash
   node scripts/video-kit.mjs probe "projects/<slug>/output/draft.mp4" --loudness --json
   node scripts/video-kit.mjs contact-sheet "projects/<slug>/output/draft.mp4" --tiles 3x2 --out "projects/<slug>/work/qa-draft.png"
   ```
   Inspect `qa-draft.png` (if your model has vision) for face framing, subtitle safe zones, contrast, and black frames.

## Step 5 — Concrete Critique & Revision Gate (Chê cụ thể — Chưa sửa vội)

When the user reviews the draft and gives specific critiques:
1. **DO NOT immediately re-render.**
2. Write `projects/<slug>/REVISION-PLAN.md` (from `templates/REVISION-PLAN.template.md`) mapping each critique point to exact fixes (e.g., swap dark BGM for bright upbeat royalty-free lofi/acoustic track, adjust ducking & 1.5s fade-out, remove white flashes/harsh synth SFX and place 3 real foley cues at exact timestamps).
3. **HARD GATE — WAIT FOR APPROVAL** on `REVISION-PLAN.md` before executing the revision render and re-verifying with `probe` + `contact-sheet`.

## Step 6 — Package Confirmed Critiques into Skill (Đóng gói thành Skill)

Once the revised edit satisfies the user, load `skills/skill-evolver/SKILL.md` and ask if they want to save the confirmed critiques as permanent rules:
```bash
npm run learn -- --id "<rule-slug>" --critique "<exact user critique>" --rule "<concrete rule>" --check "<how to verify>"
```
This automatically updates `rules/learned-rules.md` and runs `npm run sync` so **every AI model** (Claude, Gemini, Codex, Cursor, Windsurf, Copilot, Cline, local LLMs) enforces the new rule on every future video.

## Delivery Checklist
Always report:
- Final MP4 path + measured specs (`duration`, `resolution`, `fps`, `codecs`, `LUFS`)
- Editable CapCut Desktop project folder (exported via `video-kit.mjs export-capcut ...`, which bundles 1-click `MO-TRONG-CAPCUT.bat`, and safely installed via `video-kit.mjs install-capcut <dir>` — cleaning stale CapCut v9+ caches and updating `root_meta_info.json`)
- When handing off to Sales / another PC: run `node scripts/video-kit.mjs package-handoff <slug> --zip` to deliver the 3 canonical folders (`SOURCE`, `Cảnh trám hoặc hình ảnh minh họa`, `SẢN PHẨM`) as a UTF-8 `.zip`, or `npm run pack:sales` to package the portable plugin kit
- QA contact sheet path + visual findings (or explicit note if running in a text-only model without vision)
- Explicit note if audio was verified by loudness meters only vs human/audio listening
- Any newly saved Step 6 rules
