---
name: hyperframes-studio
description: Build, validate, preview, and deterministically render agent-native HTML + CSS + GSAP video compositions to MP4 using HyperFrames (heygen-com/hyperframes). Use when creating motion graphics, kinetic typography, animated overlays, title cards, multi-scene explainers, or reference-matched styled shorts.
---

# HyperFrames Studio (HTML + CSS + GSAP -> Deterministic MP4)

HyperFrames turns standard web code (HTML, CSS, GSAP animations, and media) into frame-accurate MP4 videos via headless Chrome + FFmpeg. It works identically regardless of which AI model writes the HTML.

## Prerequisites & Resource Safety

1. Check environment before first render:
   ```bash
   npx hyperframes doctor
   ```
2. **Low-RAM Safety Rule**: On machines with `<= 8 GB` total RAM (or `< 2 GB` free RAM), ALWAYS pass `--workers 1` (or `--workers 2` max) to avoid headless Chrome out-of-memory crashes.

## Standard 5-Step Authoring Loop

1. **Scaffold**:
   ```bash
   npx hyperframes init projects/<slug>/work/hf --non-interactive
   ```
2. **Define Visual Identity First**:
   - Read `projects/<slug>/BRIEF.md` and `projects/<slug>/REFERENCE-STYLE.md` (if present).
   - Lock exact canvas dimensions (`1080x1920` for 9:16 vertical, `1920x1080` for 16:9 landscape), 3–5 hex colors, and 1–2 typography families before writing HTML.
3. **Layout Before Animation**:
   - Build each scene's **hero frame** (when the most elements are visible together) as clean static HTML+CSS first so nothing overlaps or clips out of phone safe zones (`x=90..930`, `y=200..1580` for 9:16).
   - Use full-bleed flex containers (`width: 100%; height: 100%; box-sizing: border-box; padding: ...`) instead of brittle absolute coordinates for text containers.
4. **Add Deterministic GSAP Motion**:
   - Follow the **Non-Negotiable Timeline Contract** below.
5. **Lint -> Preview -> Draft Render -> Final Render**:
   ```bash
   npx hyperframes lint projects/<slug>/work/hf
   npx hyperframes preview projects/<slug>/work/hf
   npx hyperframes render projects/<slug>/work/hf --quality draft --workers 1 --output projects/<slug>/output/draft.mp4
   # After user approval:
   npx hyperframes render projects/<slug>/work/hf --quality high --workers 1 --output projects/<slug>/output/final.mp4
   ```

## Non-Negotiable Timeline Contract

Every HyperFrames composition MUST obey these rules or frame capture will break:

1. **Root container** directly inside `<body>` (never inside `<template>` for standalone `index.html`) with:
   `data-composition-id="main" data-start="0" data-duration="<seconds>" data-width="1080" data-height="1920"`
2. **Paused & registered timeline**:
   ```js
   window.__timelines = window.__timelines || {};
   const tl = gsap.timeline({ paused: true });
   // synchronous tweens only...
   window.__timelines["main"] = tl;
   ```
3. **Strict determinism**:
   - No `Math.random()`, `Date.now()`, `setTimeout`, `requestAnimationFrame`, or `async/await` timeline setup.
   - No `repeat: -1` (infinite loops hang capture). Compute finite repeats from duration: `Math.ceil(duration / cycle) - 1`.
4. **Media tracks**:
   - Every `<video>` MUST have `muted playsinline` — never rely on `<video>` for sound.
   - Place sound in a separate `<audio>` element with `data-track-index`, `data-start`, `data-duration`, `data-volume`.
   - Never call `.play()`, `.pause()`, or `.currentTime = ...` in JS; HyperFrames owns media seeking.
   - Clips on the same `data-track-index` must never overlap in time.
5. **Typography & Contrast**:
   - Headlines `>= 60px`, body `>= 24px` (vertical) / `20px` (landscape).
   - Maintain WCAG AA contrast (`>= 4.5:1`). Fix any contrast warnings reported by `npx hyperframes lint`.
6. **Scene Polish**:
   - Avoid blinding white flashes between scenes.
   - Use smooth entrance animations (`gsap.from(...)`) with purposeful easing (`power3.out`, `expo.out`) and avoid abrupt empty frames before transitions.

## Verification

After every render:
```bash
node scripts/video-kit.mjs probe projects/<slug>/output/draft.mp4 --loudness --json
node scripts/video-kit.mjs contact-sheet projects/<slug>/output/draft.mp4 --tiles 3x2 --out projects/<slug>/work/qa-hf.png
```
Inspect `qa-hf.png` and verify `npx hyperframes lint` reports zero errors before delivering to the user.
