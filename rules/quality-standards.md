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
