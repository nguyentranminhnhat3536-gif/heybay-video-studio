---
name: reference-analyzer
description: Reverse-engineer a reference video's editing style (scene count, shot pacing, visual layout, typography, framing, transitions, and audio loudness profile) into REFERENCE-STYLE.md without copying its content or branding. Use in Step 4 whenever the user supplies a sample/reference video.
---

# Reference Video Analyzer (Step 4 — Video mẫu)

Extract **how** a reference video is edited so we can apply its rhythm and visual craft to the user's original footage — never copy its script, logos, or copyrighted assets.

## Workflow

1. **Run automated technical + visual extraction**:
   ```bash
   node scripts/video-kit.mjs analyze-ref "<ref-video>" --out-dir "projects/<slug>/work/ref" --threshold 0.35 --tiles 4x4 --json
   ```
   This produces:
   - `reference-metrics.json` (duration, resolution, aspect ratio, fps, detected scene count, cut timestamps, average shot length, min/max shot duration, audio integrated loudness & peak)
   - `contact-sheet.png` (chronological visual grid of frames across the reference video)
   - `keyframes/` (individual frames around detected scene cuts)
   - Starter `REFERENCE-STYLE.md`

2. **Inspect the visual grammar**:
   - **If you have image/vision capabilities**: Inspect `contact-sheet.png` and representative keyframes in `keyframes/`. Document:
     - **Hook structure (0–3s)**: How does frame 1 immediately signal the topic or create curiosity?
     - **Scene rhythm**: Compare detected scene count & average shot length (e.g., "31 scenes in 62s -> ~2.0s avg shot, alternating tight speaker cuts with motion graphics beats").
     - **Layout taxonomy**: Full talking-head vs split-screen vs graphic card vs B-roll cutaway.
     - **Typography & color system**: Primary canvas color, accent color, font weight/style, caption placement relative to phone safe zones.
     - **Transition discipline**: Hard cuts vs motion wipes vs zooms (note whether flashes are absent).
   - **If you are a text-only model**: Rely strictly on `reference-metrics.json` (scene count, pacing, resolution, loudness) and ask the user for 2–3 visual observations (color palette, caption look, BGM vibe) instead of fabricating visual claims.

3. **Record honest audio limits**:
   - Loudness statistics measure volume and dynamics — they do **NOT** tell you musical genre or melody. Never claim to have heard the reference audio unless you actually processed audio directly or the user described it.

4. **Recommend the rendering engine**:
   - Mostly clean cuts + captions + audio mix -> **FFmpeg Engine** (`video-kit.mjs`).
   - Animated typography, motion cards, data visuals, layered transitions, or styled overlays -> **HyperFrames Engine** (`skills/hyperframes-studio/SKILL.md`), optionally layered on top of an FFmpeg-trimmed base video.
