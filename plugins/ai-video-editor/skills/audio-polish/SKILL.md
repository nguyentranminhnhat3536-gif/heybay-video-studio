---
name: audio-polish
description: Engineer clean broadcast-ready audio mixes for edited videos — voice normalization (-14 to -16 LUFS), mood-matched royalty-free BGM (Pixabay/YouTube Audio Library), automatic sidechain ducking under narration, clean 1.5s fade-out, and subtle real foley SFX. Use in Step 4 and Step 5 audio revisions.
---

# Audio Polish (Voice, BGM Ducking, Fade-Out & Restrained SFX)

Good audio makes an AI-edited video feel studio-produced. Bad audio (dark drone music on a cheerful tutorial, music drowning out speech, abrupt cutoffs, or harsh synthetic whooshes) immediately ruins viewer trust.

## Core Audio Rules

1. **Voice First**:
   - Voice clarity is non-negotiable. Target `-14 LUFS` (Reels/Shorts/TikTok/YouTube) or `-16 LUFS` (longer talks), True Peak `<= -1.0 dBTP`.
   - Preserve natural speech dynamics; avoid over-compressing into harsh clipping.

2. **BGM Mood & Royalty-Free Sourcing**:
   - **Educational / Tutorial / Creator Talking-Head**: Light, bright, rhythmic lofi, acoustic guitar, soft marimba, or warm indie instrumental. Avoid dark ambient drones or tense cinema trailers unless the script is investigative/dramatic.
   - **Recommended safe royalty-free sources**:
     - Pixabay Music (`https://pixabay.com/music/`)
     - YouTube Audio Library
     - Free Music Archive (verify CC license)
   - Never download copyrighted commercial tracks. If no local BGM file is present, suggest 2–3 concrete search keywords (e.g., *"upbeat acoustic lofi"*, *"light tech corporate minimal"*) so the user drops a track into `projects/<slug>/raw/bgm.mp3`.

3. **Mixing, Ducking & 1.5s Fade-Out**:
   - Place BGM `14–20 dB` below voice (`--bgm-volume 0.12` to `0.16` starting point).
   - Enable sidechain ducking (`--duck`) so BGM dips smoothly whenever the speaker talks and gently rises during short pauses.
   - Always apply a `1.5s` (or `1.5–2.5s`) smooth fade-out at the end (`--fade-out 1.5`) so music never chops off abruptly.

4. **Restrained Real-World SFX**:
   - Remove harsh software-generated synth risers, piercing glitches, and repetitive whooshes on every cut.
   - Use **2–4 subtle real foley cues** per 60-second short (e.g., soft paper slide, clean mechanical click, subtle warm pop) placed only on key visual landings.
   - Provide an SFX cue sheet JSON (`sfx.json`) with exact timestamps and low gain (`0.20–0.35`):
     ```json
     [
       { "file": "raw/sfx/click.wav", "at": 0.35, "volume": 0.25, "label": "Hook card lands" },
       { "file": "raw/sfx/paper.wav", "at": 18.2, "volume": 0.22, "label": "Step 2 card reveal" }
     ]
     ```

## CLI Execution

Run with `--dry-run` first during Step 5 revision planning, then execute once approved:

```bash
node scripts/video-kit.mjs mix-audio projects/<slug>/work/cut.mp4 \
  --bgm projects/<slug>/raw/bgm.mp3 \
  --bgm-volume 0.14 \
  --duck \
  --fade-in 0.8 \
  --fade-out 1.5 \
  --lufs -14 \
  --out projects/<slug>/work/mixed.mp4
```

With optional SFX cue sheet:
```bash
node scripts/video-kit.mjs mix-audio projects/<slug>/work/cut.mp4 \
  --bgm projects/<slug>/raw/bgm.mp3 \
  --sfx projects/<slug>/work/sfx.json \
  --bgm-volume 0.13 \
  --duck \
  --fade-out 1.5 \
  --lufs -14 \
  --out projects/<slug>/work/mixed.mp4
```

## Verification

Always measure output loudness after mixing:
```bash
node scripts/video-kit.mjs probe projects/<slug>/work/mixed.mp4 --loudness --json
```
Verify:
- Integrated loudness is within `±1.5 LU` of target (`-14` or `-16 LUFS`).
- True Peak is `<= -1.0 dBTP` (zero digital clipping).
- Explicitly tell the user if you verified via loudness metrics only and ask them to do a quick ear-check on music-to-voice balance.
