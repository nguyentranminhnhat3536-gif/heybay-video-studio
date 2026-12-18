# Pure FFmpeg & CapCut Desktop v360000 Recipes (Zero-Script Fallback)

Use these exact commands and JSON schemas when editing video in an environment where **only `ffmpeg` / `ffprobe` or a pure Web Chat LLM** is available (no Node helper script needed).

---

## 1. Probe Resolution, FPS, Duration & Loudness
```bash
ffprobe -v quiet -print_format json -show_format -show_streams input.mp4
ffmpeg -hide_banner -i input.mp4 -af loudnorm=I=-14:TP=-1:LRA=11:print_format=json -f null -
```

## 2. Detect Silences (Never Cut Blindly)
```bash
ffmpeg -hide_banner -i input.mp4 -af silencedetect=noise=-32dB:d=0.55 -f null -
```

## 3. Whisper.cpp Vietnamese Transcription (Proper Nouns + Anti-Hallucination)
```bash
ffmpeg -y -i input.mp4 -vn -ac 1 -ar 16000 work/audio16k.wav
whisper-cli -m ggml-small-q5_1.bin -f work/audio16k.wav -l vi -mc 0 -sns -nth 0.55 \
  --prompt "Từ riêng chính xác: Sang, Repio, Heybay." --carry-initial-prompt \
  -ojf -osrt -of work/transcript
```
- `-mc 0 -sns -nth 0.55` prevents Whisper repeating/hallucinating fake YouTube subscribe ads during silent pauses.
- Discard any segment whose `[from, to]` overlaps `>= 85%` with a `silencedetect` interval.

## 4. Frame-Accurate Multi-Segment Concat Cut
```bash
ffmpeg -y -i input.mp4 -filter_complex "\
[0:v]trim=start=0.200:end=4.850,setpts=PTS-STARTPTS[v0];\
[0:a]atrim=start=0.200:end=4.850,asetpts=PTS-STARTPTS[a0];\
[0:v]trim=start=6.400:end=12.100,setpts=PTS-STARTPTS[v1];\
[0:a]atrim=start=6.400:end=12.100,asetpts=PTS-STARTPTS[a1];\
[v0][a0][v1][a1]concat=n=2:v=1:a=1[outv][outa]" \
-map "[outv]" -map "[outa]" -c:v libx264 -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k work/cut.mp4
```

## 5. Broadcast Audio Mix (`-14 LUFS` + Sidechain Ducking + `1.5s` Fade-Out)
For a clip of duration `D` seconds (`FADE_START = D - 1.5`):
```bash
ffmpeg -y -i work/cut.mp4 -stream_loop -1 -i bgm.mp3 -filter_complex "\
[0:a]aformat=sample_rates=48000:channel_layouts=stereo,highpass=f=75,asplit=2[vm][vsc];\
[1:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:D,asetpts=PTS-STARTPTS,volume=0.15,afade=t=in:st=0:d=0.6,afade=t=out:st=FADE_START:d=1.5[bgm];\
[bgm][vsc]sidechaincompress=threshold=0.03:ratio=5:attack=25:release=350[bgmd];\
[vm][bgmd]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=11[aout]" \
-map 0:v -c:v copy -map "[aout]" -c:a aac -b:a 192k -ar 48000 -movflags +faststart output/mixed.mp4
```

## 6. Windows-Safe UTF-8 ASS Subtitle Burn-In
On Windows, **escape the drive colon** (`D:/path/subs.ass` -> `ass='D\:/path/subs.ass'`):
```bash
ffmpeg -y -i output/mixed.mp4 -vf "ass='D\:/project/work/subs.ass'" -c:v libx264 -crf 18 -c:a copy output/final.mp4
```

## 7. CapCut Desktop Project Structure (`draft_content.json` v360000)
- Windows Drafts Root: `%LOCALAPPDATA%\CapCut\User Data\Projects\com.lveditor.draft\<ProjectName>\`
- macOS Drafts Root: `~/Movies/CapCut/User Data/Projects/com.lveditor.draft/<ProjectName>/`
- **Mandatory Rules**:
  1. Ensure `CapCut` Desktop is **closed** before writing files.
  2. Back up any existing `draft_content.json` before overwriting.
  3. All timestamps (`duration`, `start`) are integer **microseconds** (`seconds * 1_000_000`).
  4. Portable asset paths inside `draft_content.json` use:
     `##_draftpath_placeholder_0E685133-18CE-45ED-8CB8-2904A212EC80_##/Resources/<filename>`
  5. Place non-destructive cuts in `tracks[0].segments[]` using `source_timerange: { start, duration }` (raw camera timestamp) and sequential `target_timerange: { start, duration }` (timeline position), keeping `clip.scale: { x: 1, y: 1 }`.
