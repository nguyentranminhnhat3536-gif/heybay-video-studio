#!/usr/bin/env node
/**
 * Standalone Universal AI Video Editor Runner (100% Zero External Dependencies).
 * Works in ANY folder on ANY Windows/macOS/Linux computer with Node.js >= 20 + FFmpeg —
 * ZERO connection to any Studio web app or external repo files required!
 *
 * Commands:
 *   doctor                                Check Node, FFmpeg, Whisper.cpp, Chrome, CapCut Desktop & RAM
 *   setup                                 Auto-download portable whisper.cpp + ggml-small-q5_1.bin (~190MB)
 *   probe <media> [--loudness]            Inspect resolution, fps, codecs, duration & EBU R128 LUFS
 *   sync-multicam <camA> <camB>           Sync 2 cameras via clap/audio cross-correlation (10ms precision)
 *   match-color <cam> --ref <ref> --out   Highlight-safe camera exposure & temperature matching
 *   rough-cut <video> --out-dir <dir>     Silencedetect + Whisper.cpp (--vocab, anti-hallucination) + 2s-pause retake filter -> CUT-LIST.md + edl.json
 *   capcut-draft --video <v> --out <dir>  Build multi-track CapCut Desktop v360000 project (checks CapCut closed + auto-backup!)
 *   storyboard --spec <json> --out-dir    Build STORYBOARD.md/html + zero-emoji Vietnamese HyperFrames composition (--transparent: no backdrop, for alpha MOV overlays)
 *   auto-edit <video> --out <final.mp4>   Standalone end-to-end FFmpeg cut + reframe + ASS captions + Lo-fi BGM + ducking + -14 LUFS + QA sheet
 *
 * Editable-project pipeline (ONE timeline.json -> MP4 + CapCut project that always match):
 *   make-timeline --edl <edl.json> [--srt --script --brand --team --sale ...] -> timeline.json
 *   render-mp4 --timeline <timeline.json> --out <final.mp4>   Cut + 9:16 fill + captions/hook/CTA/logo/graphics + BGM duck + -14 LUFS + QA sheet
 *   capcut-draft --timeline <timeline.json> --out <dir>       Multi-track CapCut project (clips / captions / texts / logo / graphics / BGM with duck keyframes)
 *   deliver --timeline <timeline.json> --out-dir <dir>        MP4 + CapCut project + timeline.json + EDIT-GUIDE.md + qa-sheet.png + CAPTION.txt
 *   edit-timeline <timeline.json> --op '{...}'                Small edits (set-caption, set-text, remove-clip, trim-clip, move-text, set-bgm, toggle-logo, remove-graphic) + re-deliver
 *   install-capcut <capcut-project-dir>                       Copy a finished CapCut project into CapCut (CapCut must be closed; auto-backup)
 *
 * Browser editor (CapCut-like, Vietnamese UI, localhost only, reads/writes the same timeline.json):
 *   open-editor <timeline.json> [--port 3457|0] [--no-open]   Multi-track editor in the browser (edit, save w/ backup, export whole video or one range)
 *   render-mp4 --timeline <t.json> --out <part.mp4> --from <sec> --to <sec>   Export just one range of the output timeline
 *   learn-style <URL|file.mp4> --out work/style.json          Measure a reference video's editing grammar (cuts, text zone, loudness) -> style.json + STYLE.md + style-sheet.png
 *   make-timeline ... --style work/style.json                  Apply a learned style (caption position/size, hook position)
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DRAFT_PLACEHOLDER = '##_draftpath_placeholder_0E685133-18CE-45ED-8CB8-2904A212EC80_##';
const HALLUCINATION_RE =
  /(hãy subscribe|đăng ký kênh|cảm ơn các bạn đã theo dõi|cảm ơn các bạn đã xem|la la school|ghiền mì gõ|subtitles by|amara\.org|thank you for watching)/i;

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}

function uuidUpper() {
  return crypto.randomUUID().toUpperCase();
}

function toUs(sec) {
  return Math.max(0, Math.round((Number(sec) || 0) * 1_000_000));
}

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq !== -1) flags[a.slice(2, eq)] = a.slice(eq + 1);
      else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) flags[a.slice(2)] = argv[++i];
      else flags[a.slice(2)] = true;
    } else {
      pos.push(a);
    }
  }
  return { pos, flags };
}

function findBin(name) {
  const cmd = process.platform === 'win32' ? 'where' : 'which';
  const r = spawnSync(cmd, [name], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0 || !r.stdout) return null;
  const line = r.stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
  if (!line) return null;
  if (process.platform === 'win32' && /WindowsApps\\python3?\.exe$/i.test(line)) return null;
  return line;
}

function runProc(command, args = [], opts = {}) {
  return new Promise((resolve, reject) => {
    const isCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(String(command));
    const child = spawn(command, args, {
      cwd: opts.cwd || process.cwd(),
      env: opts.env || process.env,
      windowsHide: true,
      shell: Boolean(opts.shell) || isCmd,
    });
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (d) => (stdout += d.toString()));
    child.stderr?.on('data', (d) => {
      const chunk = d.toString();
      stderr += chunk;
      if (opts.onStderr) opts.onStderr(chunk);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0 && !opts.allowNonZero) {
        reject(new Error(stderr.trim() || stdout.trim() || `${command} exited with ${code}`));
        return;
      }
      resolve({ code: code ?? 0, stdout, stderr });
    });
  });
}

function fmtTime(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const m = Math.floor(s / 60);
  const r = (s % 60).toFixed(2).padStart(5, '0');
  return `${String(m).padStart(2, '0')}:${r}`;
}

function fmtSrt(sec) {
  const ms = Math.max(0, Math.round((Number(sec) || 0) * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(rem).padStart(3, '0')}`;
}

function fmtAss(sec) {
  const cs = Math.max(0, Math.round((Number(sec) || 0) * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const c = cs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}

function escapeAssPath(p) {
  return path.resolve(p).replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function parseSrt(raw) {
  const blocks = String(raw || '').replace(/^\uFEFF/, '').trim().split(/\r?\n\r?\n+/);
  const out = [];
  const toS = (ts) => {
    const m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, '0').slice(0, 3)) / 1000 : 0;
  };
  for (const b of blocks) {
    const lines = b.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const ti = /^\d+$/.test(lines[0]) ? 1 : 0;
    if (!lines[ti]?.includes('-->')) continue;
    const [st, en] = lines[ti].split('-->');
    const text = lines.slice(ti + 1).join('\n').trim();
    if (text) out.push({ start: Number(toS(st).toFixed(3)), end: Number(toS(en).toFixed(3)), text });
  }
  return out;
}

function writeSrt(cues) {
  return cues.map((c, i) => `${i + 1}\n${fmtSrt(c.start)} --> ${fmtSrt(c.end)}\n${c.text}\n`).join('\n');
}

function detectWhisper() {
  const exe = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
  const root = path.join(os.homedir(), '.gemini', 'tools', 'whisper-cpp');
  const bins = [
    process.env.WHISPER_CPP_PATH,
    process.env.HYPERFRAMES_WHISPER_PATH,
    path.join(root, 'Release', exe),
    path.join(root, exe),
    findBin('whisper-cli'),
  ].filter(Boolean);
  const bin = bins.find((p) => fs.existsSync(p)) || null;
  const models = [
    process.env.WHISPER_CPP_MODEL,
    path.join(root, 'ggml-small-q5_1.bin'),
    path.join(root, 'ggml-small.bin'),
    path.join(root, 'ggml-base.bin'),
  ].filter(Boolean);
  const model = models.find((p) => fs.existsSync(p)) || null;
  return { bin, model, ready: Boolean(bin && model) };
}

function isCapCutOpen() {
  try {
    if (process.platform === 'win32') {
      const r = spawnSync('tasklist', ['/FI', 'IMAGENAME eq CapCut.exe', '/NH'], { encoding: 'utf8', windowsHide: true });
      return /CapCut\.exe/i.test(r.stdout || '');
    }
    if (process.platform === 'darwin') {
      return spawnSync('pgrep', ['-x', 'CapCut']).status === 0;
    }
  } catch {}
  return false;
}

function findCapCutDraftsRoot() {
  if (process.platform === 'win32') {
    const cands = [
      path.join(process.env.LOCALAPPDATA || '', 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft'),
      'D:\\CapCut\\User Data\\Projects\\com.lveditor.draft',
    ];
    return cands.find((c) => c && fs.existsSync(c)) || null;
  }
  if (process.platform === 'darwin') {
    const p = path.join(os.homedir(), 'Movies', 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft');
    return fs.existsSync(p) ? p : null;
  }
  return null;
}

/** Synthesize warm copyright-free stereo 48kHz Lo-fi BGM WAV with zero external assets! */
function synthesizeWarmLofiWav(filePath, durationSec = 30) {
  const sr = 48000;
  const dur = Math.max(8, Math.ceil(durationSec + 3));
  const N = sr * dur;
  const L = new Float32Array(N);
  const R = new Float32Array(N);
  const beat = 60 / 102;
  const chords = [
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 329.63],
  ];
  const totalBeats = Math.ceil(dur / beat);
  for (let b = 0; b < totalBeats; b++) {
    const t0 = b * beat;
    const ch = chords[Math.floor(b / 4) % chords.length];
    if (b % 2 === 0) {
      const i0 = Math.floor(t0 * sr);
      const i1 = Math.min(N, Math.floor((t0 + beat * 2.0) * sr));
      for (let i = i0; i < i1; i++) {
        const t = (i - i0) / sr;
        const env = Math.min(1, t / 0.025) * Math.exp(-t * 1.4);
        let sl = 0, srR = 0;
        for (let k = 0; k < ch.length; k++) {
          const w = Math.sin(2 * Math.PI * ch[k] * t) * 0.8 + Math.sin(4 * Math.PI * ch[k] * t) * 0.12 * Math.exp(-t * 3.5);
          const pan = (k / 3) * 0.4 - 0.2;
          sl += w * (0.5 - pan);
          srR += w * (0.5 + pan);
        }
        L[i] += sl * env * 0.14;
        R[i] += srR * env * 0.14;
      }
    }
  }
  const dataSize = N * 4;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < N; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, buf);
  return filePath;
}

async function probeMedia(filePath, { loudness = false } = {}) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) throw new Error(`File not found: ${abs}`);
  const { stdout } = await runProc('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', abs]);
  const raw = JSON.parse(stdout);
  const v = (raw.streams || []).find((s) => s.codec_type === 'video') || null;
  const a = (raw.streams || []).find((s) => s.codec_type === 'audio') || null;
  const dur = Number(raw.format?.duration || v?.duration || a?.duration || 0);
  const parseFps = (str) => {
    if (!str) return 30;
    const [n, d] = String(str).split('/').map(Number);
    return d ? Number((n / d).toFixed(3)) : Number(n) || 30;
  };
  let lufs = null;
  if (loudness && a) {
    const { stderr } = await runProc(
      'ffmpeg',
      ['-hide_banner', '-i', abs, '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'],
      { allowNonZero: true }
    );
    const m = [...stderr.matchAll(/\{[\s\S]*?"input_i"[\s\S]*?\}/g)];
    if (m.length) {
      try {
        const j = JSON.parse(m[m.length - 1][0]);
        lufs = { integratedLufs: Number(j.input_i), truePeakDbtp: Number(j.input_tp) };
      } catch {}
    }
  }
  return {
    path: abs,
    durationSec: Number(dur.toFixed(3)),
    video: v ? { width: Number(v.width), height: Number(v.height), fps: parseFps(v.avg_frame_rate), codec: v.codec_name } : null,
    audio: a ? { sampleRate: Number(a.sample_rate), channels: Number(a.channels), codec: a.codec_name } : null,
    loudness: lufs,
  };
}

async function detectSilences(absIn, { noise = '-32dB', minSilence = 0.55, pad = 0.16 } = {}) {
  const p = await probeMedia(absIn);
  const { stderr } = await runProc(
    'ffmpeg',
    ['-hide_banner', '-i', absIn, '-af', `silencedetect=noise=${noise}:d=${minSilence}`, '-f', 'null', '-'],
    { allowNonZero: true }
  );
  const silences = [];
  let st = null;
  for (const line of stderr.split(/\r?\n/)) {
    const sm = line.match(/silence_start:\s*([0-9.]+)/);
    if (sm) st = Number(sm[1]);
    const em = line.match(/silence_end:\s*([0-9.]+)/);
    if (em && st !== null) {
      silences.push({ start: st, end: Number(em[1]) });
      st = null;
    }
  }
  if (st !== null && st < p.durationSec) silences.push({ start: st, end: p.durationSec });

  const keep = [];
  let cur = 0;
  for (const s of silences) {
    const cs = Math.min(p.durationSec, s.start + pad);
    const ce = Math.max(cs, s.end - pad);
    if (ce - cs < 0.05) continue;
    if (cs - cur >= 0.1) keep.push({ id: `seg-${keep.length + 1}`, start: Number(cur.toFixed(3)), end: Number(cs.toFixed(3)), label: `Segment ${keep.length + 1}` });
    cur = ce;
  }
  if (p.durationSec - cur >= 0.1) {
    keep.push({ id: `seg-${keep.length + 1}`, start: Number(cur.toFixed(3)), end: Number(p.durationSec.toFixed(3)), label: `Segment ${keep.length + 1}` });
  }
  const keptDur = Number(keep.reduce((acc, k) => acc + (k.end - k.start), 0).toFixed(3));
  return {
    version: '1.0',
    source: absIn,
    status: 'draft',
    originalDurationSec: p.durationSec,
    keptDurationSec: keptDur,
    removedSec: Number(Math.max(0, p.durationSec - keptDur).toFixed(3)),
    silenceCount: silences.length,
    silences,
    keep,
  };
}

// --- COMMAND HANDLERS ---
async function cmdDoctor() {
  const ffmpeg = findBin('ffmpeg');
  const ffprobe = findBin('ffprobe');
  const whisper = detectWhisper();
  const drafts = findCapCutDraftsRoot();
  const capcutOpen = isCapCutOpen();
  const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  return {
    ok: Boolean(ffmpeg && ffprobe),
    standalone: true,
    node: process.version,
    ffmpeg,
    ffprobe,
    whisperCpp: whisper,
    capcutDesktop: { draftsRoot: drafts, running: capcutOpen },
    ytDlp: findBin('yt-dlp'),
    totalRamGb,
    recommendedHyperframesWorkers: totalRamGb <= 8.5 ? 1 : 2,
  };
}

async function cmdSetup() {
  const root = ensureDir(path.join(os.homedir(), '.gemini', 'tools', 'whisper-cpp'));
  if (process.platform === 'win32') {
    const zipPath = path.join(root, 'whisper-bin-x64.zip');
    if (!fs.existsSync(path.join(root, 'Release', 'whisper-cli.exe'))) {
      const r = await fetch('https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip');
      if (!r.ok) throw new Error(`Failed downloading whisper.cpp (${r.status})`);
      fs.writeFileSync(zipPath, Buffer.from(await r.arrayBuffer()));
      execFileSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${root.replace(/'/g, "''")}' -Force`]);
    }
  }
  const modelPath = path.join(root, 'ggml-small-q5_1.bin');
  if (!fs.existsSync(modelPath)) {
    const rm = await fetch('https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin');
    if (!rm.ok) throw new Error(`Failed downloading ggml-small-q5_1.bin (${rm.status})`);
    fs.writeFileSync(modelPath, Buffer.from(await rm.arrayBuffer()));
  }
  return cmdDoctor();
}

async function cmdSyncMulticam(pos, flags) {
  const [camA, camB] = pos;
  if (!camA || !camB) throw new Error('Usage: standalone-video-edit.mjs sync-multicam <camA.mp4> <camB.mp4>');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'standalone-sync-'));
  const getEnv = async (p, tag) => {
    const raw = path.join(tmp, `${tag}.s16le`);
    await runProc('ffmpeg', ['-y', '-t', String(flags.window || 35), '-i', path.resolve(p), '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', raw]);
    const buf = fs.readFileSync(raw);
    const step = 80;
    const bins = Math.floor((buf.length >> 1) / step);
    const env = new Float64Array(bins);
    for (let b = 0; b < bins; b++) {
      let sq = 0;
      for (let i = 0; i < step; i++) {
        const s = buf.readInt16LE((b * step + i) * 2) / 32768;
        sq += s * s;
      }
      const rms = Math.sqrt(sq / step);
      env[b] = b > 0 ? Math.max(0, rms - env[b - 1] * 0.5) : rms;
    }
    return env;
  };
  try {
    const [ea, eb] = await Promise.all([getEnv(camA, 'a'), getEnv(camB, 'b')]);
    let bestLag = 0, best = -1;
    for (let lag = -1500; lag <= 1500; lag++) {
      let dot = 0, na = 0, nb = 0;
      for (let i = 0; i < ea.length; i++) {
        const j = i + lag;
        if (j < 0 || j >= eb.length) continue;
        dot += ea[i] * eb[j];
        na += ea[i] * ea[i];
        nb += eb[j] * eb[j];
      }
      const c = na * nb > 1e-9 ? dot / Math.sqrt(na * nb) : 0;
      if (c > best) { best = c; bestLag = lag; }
    }
    return { ok: true, offsetSec: Number((bestLag * 0.01).toFixed(3)), confidence: Number(best.toFixed(4)) };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function cmdMatchColor(pos, flags) {
  const src = pos[0];
  if (!src || !flags.ref || !flags.out) throw new Error('Usage: match-color <cam.mp4> --ref <ref.mp4> --out <matched.mp4>');
  const stats = async (f) => {
    const { stderr } = await runProc('ffmpeg', ['-hide_banner', '-ss', '0.5', '-i', path.resolve(f), '-frames:v', '4', '-vf', 'signalstats,metadata=mode=print', '-f', 'null', '-'], { allowNonZero: true });
    const avg = (k) => {
      const m = [...stderr.matchAll(new RegExp(`${k}=([0-9.]+)`, 'g'))].map((x) => Number(x[1]));
      return m.length ? m.reduce((a, b) => a + b, 0) / m.length : 128;
    };
    return { y: avg('YAVG'), u: avg('UAVG'), v: avg('VAVG') };
  };
  const [s, r] = await Promise.all([stats(src), stats(flags.ref)]);
  const br = Number(Math.max(-0.08, Math.min(0.08, ((r.y - s.y) / 255) * 0.5)).toFixed(3));
  const rs = Number(Math.max(-0.12, Math.min(0.12, ((r.v - s.v) / 128) * 0.5)).toFixed(3));
  const bs = Number(Math.max(-0.12, Math.min(0.12, ((r.u - s.u) / 128) * 0.5)).toFixed(3));
  const vf = `eq=brightness=${br}:contrast=1.02,colorbalance=rs=${rs}:bs=${bs}`;
  ensureDir(path.dirname(path.resolve(flags.out)));
  await runProc('ffmpeg', ['-y', '-i', path.resolve(src), '-vf', vf, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'copy', path.resolve(flags.out)]);
  return { ok: true, output: path.resolve(flags.out), filter: vf };
}

function normWords(txt) {
  return String(txt || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 2);
}

async function cmdRoughCut(pos, flags) {
  const input = pos[0];
  if (!input) throw new Error('Usage: rough-cut <video> [--lang vi] [--vocab "Sang, Repio"] [--srt existing.srt] --out-dir <dir>');
  const absIn = path.resolve(input);
  const outDir = ensureDir(path.resolve(flags['out-dir'] || path.join(path.dirname(absIn), 'work')));
  // --style work/style.json (from learn-style): silence padding follows the reference's cutting pace
  const styleFile = flags.style ? readStyleFile(flags.style) : null;
  const stylePad = styleFile?.apply?.silencePadSec;
  const sil = await detectSilences(absIn, { noise: flags.noise || '-32dB', minSilence: Number(flags['min-silence'] ?? 0.55), ...(Number.isFinite(stylePad) ? { pad: stylePad } : {}) });

  let segments = [];
  const whisper = detectWhisper();
  if (flags.srt && fs.existsSync(path.resolve(flags.srt))) {
    segments = parseSrt(fs.readFileSync(path.resolve(flags.srt), 'utf8'));
  } else if (whisper.ready && !flags['skip-whisper']) {
    const wav = path.join(outDir, 'tmp-16k.wav');
    const prefix = path.join(outDir, 'tmp-wcpp');
    await runProc('ffmpeg', ['-y', '-i', absIn, '-vn', '-ac', '1', '-ar', '16000', wav]);
    try {
      const wArgs = ['-m', whisper.model, '-f', wav, '-t', '6', '-mc', '0', '-sns', '-nth', '0.55', '-l', String(flags.lang || 'vi'), '-ojf', '-of', prefix];
      if (flags.vocab) wArgs.push('--prompt', `Từ riêng chính xác: ${flags.vocab}.`, '--carry-initial-prompt');
      await runProc(whisper.bin, wArgs);
      const raw = JSON.parse(fs.readFileSync(`${prefix}.json`, 'utf8'));
      segments = (raw.transcription || [])
        .map((it) => ({
          start: Number(((it.offsets?.from ?? 0) / 1000).toFixed(3)),
          end: Number(((it.offsets?.to ?? 0) / 1000).toFixed(3)),
          text: String(it.text || '').trim(),
        }))
        .filter((seg) => {
          if (!seg.text || HALLUCINATION_RE.test(seg.text)) return false;
          const dur = Math.max(0.01, seg.end - seg.start);
          let ov = 0;
          for (const sl of sil.silences) ov += Math.max(0, Math.min(seg.end, sl.end) - Math.max(seg.start, sl.start));
          return ov / dur < 0.85;
        });
      if (fs.existsSync(`${prefix}.json`)) fs.unlinkSync(`${prefix}.json`);
    } finally {
      if (fs.existsSync(wav)) fs.unlinkSync(wav);
    }
  }

  // Source-time transcript (before retake/silence removal): feeds `make-timeline --srt-time source`
  const transcriptPath = path.join(outDir, 'transcript.srt');
  if (segments.length > 0) fs.writeFileSync(transcriptPath, writeSrt(segments), 'utf8');

  const droppedRetakes = [];
  const keep = [];
  if (segments.length > 0) {
    for (let i = 0; i < segments.length; i++) {
      const cur = segments[i];
      const nxt = segments[i + 1];
      if (nxt && nxt.start - cur.end >= 0.25 && nxt.start - cur.end <= 8.5) {
        const wa = normWords(cur.text), wb = normWords(nxt.text);
        const setA = new Set(wa), setB = new Set(wb);
        let inter = 0;
        for (const w of setA) if (setB.has(w)) inter++;
        const sim = setA.size && setB.size ? (2 * inter) / (setA.size + setB.size) : 0;
        if (sim >= 0.54) {
          droppedRetakes.push({ start: cur.start, end: cur.end, text: cur.text, replacedBy: nxt.text });
          continue;
        }
      }
      keep.push({
        id: `take-${keep.length + 1}`,
        start: Math.max(0, Number((cur.start - 0.08).toFixed(3))),
        end: Math.min(sil.originalDurationSec, Number((cur.end + 0.12).toFixed(3))),
        label: cur.text,
      });
    }
  } else {
    keep.push(...sil.keep);
  }

  const srtPath = path.join(outDir, 'captions.srt');
  let cursor = 0;
  const remappedSrt = keep.map((k) => {
    const d = k.end - k.start;
    const cue = { start: Number(cursor.toFixed(3)), end: Number((cursor + d).toFixed(3)), text: k.label };
    cursor += d;
    return cue;
  });
  fs.writeFileSync(srtPath, writeSrt(remappedSrt), 'utf8');

  const edl = {
    version: '1.0',
    source: absIn,
    status: flags.approve ? 'approved' : 'draft',
    originalDurationSec: sil.originalDurationSec,
    keptDurationSec: Number(cursor.toFixed(3)),
    removedSec: Number(Math.max(0, sil.originalDurationSec - cursor).toFixed(3)),
    silenceCount: sil.silenceCount,
    retakeDroppedCount: droppedRetakes.length,
    droppedRetakes,
    keep,
  };
  const edlPath = path.join(outDir, 'edl.json');
  fs.writeFileSync(edlPath, JSON.stringify(edl, null, 2) + '\n', 'utf8');

  const cutMdPath = path.join(outDir, 'CUT-LIST.md');
  fs.writeFileSync(
    cutMdPath,
    `# Danh Sách Cắt Thô (Duyệt Trước Khi Dựng)\n\n- Gốc: ${sil.originalDurationSec}s -> Còn lại: **${edl.keptDurationSec}s** (Bỏ ${droppedRetakes.length} câu vấp & ${sil.silenceCount} khoảng lặng)\n\n` +
      keep.map((k, i) => `${i + 1}. [${fmtTime(k.start)} -> ${fmtTime(k.end)}] ${k.label}`).join('\n') +
      '\n',
    'utf8'
  );
  return { ok: true, edlPath, srtPath, transcriptPath: segments.length ? transcriptPath : null, cutMdPath, keptDurationSec: edl.keptDurationSec, retakeDroppedCount: droppedRetakes.length };
}

function makeDraftMeta({ draftId, draftName, totalDurUs, fold, root }) {
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    draft_cover: 'draft_cover.jpg', draft_fold_path: String(fold).replace(/\\/g, '/'), draft_id: draftId,
    draft_name: draftName, draft_root_path: root, tm_draft_create: nowSec * 1000000, tm_draft_modified: nowSec * 1000000, tm_duration: totalDurUs,
    draft_materials: [{ type: 0, value: [] }],
  };
}

/** Copy a finished CapCut project folder into CapCut's drafts root. Rule R008: CapCut must be closed + auto-backup. */
function installCapCutProject(absOut, flags = {}) {
  if (!flags['allow-capcut-open'] && isCapCutOpen()) {
    throw new Error(`CapCut Desktop đang mở! Hãy tắt CapCut trước khi ghi dự án để tránh lỗi xung đột file. Bản dự án độc lập đã được lưu tại: ${absOut}`);
  }
  const root = findCapCutDraftsRoot();
  if (!root) throw new Error('Không tìm thấy thư mục CapCut Drafts trên máy.');
  const meta = JSON.parse(fs.readFileSync(path.join(absOut, 'draft_meta_info.json'), 'utf8'));
  const draftName = meta.draft_name || path.basename(absOut);
  const installedCapCutDir = path.join(root, draftName.replace(/[<>:"/\\|?*]+/g, '_'));
  let backupDir = null;
  if (fs.existsSync(path.join(installedCapCutDir, 'draft_content.json'))) {
    backupDir = ensureDir(path.join(installedCapCutDir, 'Backups', `backup-${Date.now()}`));
    for (const f of ['draft_content.json', 'draft_meta_info.json']) {
      if (fs.existsSync(path.join(installedCapCutDir, f))) fs.copyFileSync(path.join(installedCapCutDir, f), path.join(backupDir, f));
    }
  }
  fs.cpSync(absOut, installedCapCutDir, { recursive: true, force: true });
  fs.writeFileSync(
    path.join(installedCapCutDir, 'draft_meta_info.json'),
    JSON.stringify(makeDraftMeta({ draftId: meta.draft_id, draftName, totalDurUs: meta.tm_duration, fold: installedCapCutDir, root })),
    'utf8'
  );
  return { installedCapCutDir, backupDir };
}

async function cmdInstallCapCut(pos, flags) {
  const dir = pos[0] || flags.project;
  if (!dir || !fs.existsSync(path.join(path.resolve(dir), 'draft_content.json'))) throw new Error('Usage: install-capcut <capcut-project-dir>  (thư mục có draft_content.json; tắt CapCut trước!)');
  const r = installCapCutProject(path.resolve(dir), flags);
  return { ok: true, ...r };
}

function emptyMaterials() {
  return {
    videos: [], audios: [], texts: [], speeds: [], canvases: [], audio_fades: [],
    material_animations: [], placeholder_infos: [], sound_channel_mappings: [], vocal_separations: [],
    effects: [], stickers: [], transitions: [], audio_effects: [], beats: [], common_mask: [], chromas: [],
    text_templates: [], realtime_denoises: [], audio_pannings: [], audio_pitch_shifts: [], video_trackings: [],
    hsl: [], drafts: [], color_curves: [], hsl_curves: [], primary_color_wheels: [], log_color_wheels: [],
    video_effects: [], ai_text_effects: [], audio_balances: [], handwrites: [], manual_deformations: [],
    manual_beautys: [], plugin_effects: [], green_screens: [], shapes: [], material_colors: [],
    digital_humans: [], smart_crops: [], ai_translates: [], audio_track_indexes: [], loudnesses: [],
    vocal_beautifys: [], smart_relights: [], time_marks: [], multi_language_refs: [], video_shadows: [],
    video_strokes: [], video_radius: [], flowers: [], tail_leaders: [], images: [], placeholders: [],
  };
}

async function cmdCapCutDraft(pos, flags) {
  if (flags.timeline) return capcutDraftFromTimeline(pos, flags);
  const video = flags.video || pos[0];
  if (!video || !flags.out) throw new Error('Usage: capcut-draft --video <cam.mp4> [--edl edl.json] [--srt subs.srt] [--bgm auto-lofi|bgm.mp3] --out <dir> [--install-capcut]');
  const absOut = ensureDir(path.resolve(flags.out));
  const resDir = ensureDir(path.join(absOut, 'Resources'));
  const vp = await probeMedia(video);
  const w = vp.video.width, h = vp.video.height, fps = Math.round(vp.video.fps || 30);
  const isVert = h > w;

  let keep = [{ start: 0, end: vp.durationSec }];
  if (flags.edl && fs.existsSync(path.resolve(flags.edl))) {
    const edl = JSON.parse(fs.readFileSync(path.resolve(flags.edl), 'utf8'));
    if (Array.isArray(edl.keep) && edl.keep.length) keep = edl.keep;
  }
  const totalDurSec = keep.reduce((a, k) => a + (Number(k.end) - Number(k.start)), 0);
  const totalDurUs = toUs(totalDurSec);

  const vidName = `video${path.extname(video) || '.mp4'}`;
  fs.copyFileSync(path.resolve(video), path.join(resDir, vidName));

  const materials = emptyMaterials();

  const vidMatId = uuidUpper();
  materials.videos.push({
    id: vidMatId,
    type: 'video',
    duration: toUs(vp.durationSec),
    path: `${DRAFT_PLACEHOLDER}/Resources/${vidName}`,
    width: w,
    height: h,
    has_audio: Boolean(vp.audio),
    material_name: vidName,
    category_name: 'local',
    check_flag: 62978047,
    crop_ratio: 'free',
    crop_scale: 1,
  });

  let curUs = 0;
  const vSegs = keep.map((k) => {
    const durUs = Math.max(80_000, toUs(Number(k.end) - Number(k.start)));
    const s = {
      id: uuidUpper(),
      material_id: vidMatId,
      source_timerange: { start: toUs(k.start), duration: durUs },
      target_timerange: { start: curUs, duration: durUs },
      speed: 1,
      volume: flags.voice ? 0 : 1,
      visible: true,
      clip: { scale: { x: 1, y: 1 }, rotation: 0, transform: { x: 0, y: 0 }, flip: { vertical: false, horizontal: false }, alpha: 1 },
      uniform_scale: { on: true, value: 1 },
      extra_material_refs: [],
      render_index: 0,
      track_render_index: 0,
    };
    curUs += durUs;
    return s;
  });

  const tracks = [{ id: uuidUpper(), type: 'video', flag: 0, attribute: 0, name: 'Main Video', segments: vSegs }];

  // Optional 2nd camera track
  if (flags.cam2 && fs.existsSync(path.resolve(flags.cam2))) {
    const cp2 = await probeMedia(flags.cam2);
    const c2Name = `cam2${path.extname(flags.cam2) || '.mp4'}`;
    fs.copyFileSync(path.resolve(flags.cam2), path.join(resDir, c2Name));
    const c2Id = uuidUpper();
    materials.videos.push({
      id: c2Id, type: 'video', duration: toUs(cp2.durationSec), path: `${DRAFT_PLACEHOLDER}/Resources/${c2Name}`,
      width: cp2.video.width, height: cp2.video.height, has_audio: Boolean(cp2.audio), material_name: c2Name, category_name: 'local', check_flag: 62978047,
    });
    const off = Number(flags['cam2-offset'] || 0);
    let tUs = 0;
    const c2Segs = [];
    keep.forEach((k, idx) => {
      const dSec = Number(k.end) - Number(k.start);
      const st2 = Number(k.start) + off;
      const dUs = Math.max(80_000, toUs(dSec));
      if (st2 >= 0 && st2 + dSec <= cp2.durationSec + 0.15) {
        c2Segs.push({
          id: uuidUpper(), material_id: c2Id,
          source_timerange: { start: toUs(st2), duration: Math.min(dUs, toUs(cp2.durationSec - st2)) },
          target_timerange: { start: tUs, duration: dUs },
          speed: 1, volume: 0, visible: true,
          clip: { scale: { x: 1, y: 1 }, rotation: 0, transform: { x: 0, y: 0 }, flip: { vertical: false, horizontal: false }, alpha: idx % 2 === 1 ? 1 : 0 },
          uniform_scale: { on: true, value: 1 }, extra_material_refs: [], render_index: 1, track_render_index: 1,
        });
      }
      tUs += dUs;
    });
    if (c2Segs.length) tracks.push({ id: uuidUpper(), type: 'video', flag: 0, attribute: 0, name: 'Angle_2_Synced', segments: c2Segs });
  }

  // Subtitles track
  if (flags.srt && fs.existsSync(path.resolve(flags.srt))) {
    const cues = parseSrt(fs.readFileSync(path.resolve(flags.srt), 'utf8'));
    if (cues.length) {
      const tSegs = cues.map((c) => {
        const tid = uuidUpper();
        const content = JSON.stringify({ text: c.text, styles: [{ fill: { content: { render_type: 'solid', solid: { color: [1, 1, 1] } } }, size: isVert ? 8 : 7, bold: true, range: [0, c.text.length] }] });
        materials.texts.push({ id: tid, type: 'subtitle', recognize_text: c.text, content, base_content: content, font_size: isVert ? 8 : 7, text_color: '#FFFFFF', check_flag: 39, language: 'vi-VN' });
        return {
          id: uuidUpper(), material_id: tid, source_timerange: null,
          target_timerange: { start: toUs(c.start), duration: Math.max(200_000, toUs(c.end - c.start)) },
          volume: 1, visible: true,
          clip: { scale: { x: 1, y: 1 }, rotation: 0, transform: { x: 0, y: isVert ? -0.42 : -0.72 }, flip: { vertical: false, horizontal: false }, alpha: 1 },
          extra_material_refs: [], render_index: 14500, track_render_index: 2,
        };
      });
      tracks.push({ id: uuidUpper(), type: 'text', flag: 1, attribute: 0, name: 'Subtitles', segments: tSegs });
    }
  }

  // BGM track (supports `auto-lofi`!)
  let bgmSrc = null;
  if (flags.bgm === 'auto-lofi') {
    bgmSrc = synthesizeWarmLofiWav(path.join(resDir, 'bgm-auto-lofi.wav'), totalDurSec);
  } else if (flags.bgm && fs.existsSync(path.resolve(flags.bgm))) {
    const bName = `bgm${path.extname(flags.bgm) || '.mp3'}`;
    bgmSrc = path.join(resDir, bName);
    fs.copyFileSync(path.resolve(flags.bgm), bgmSrc);
  }
  if (bgmSrc) {
    const bp = await probeMedia(bgmSrc);
    const bid = uuidUpper();
    const fadeId = uuidUpper();
    materials.audio_fades.push({ id: fadeId, type: 'audio_fade', fade_in_duration: toUs(0.8), fade_out_duration: toUs(1.5), fade_type: 0 });
    materials.audios.push({ id: bid, type: 'music', name: path.basename(bgmSrc), duration: toUs(bp.durationSec), path: `${DRAFT_PLACEHOLDER}/Resources/${path.basename(bgmSrc)}`, category_name: 'local', check_flag: 1 });
    const bDur = Math.min(totalDurUs, toUs(bp.durationSec));
    tracks.push({
      id: uuidUpper(), type: 'audio', flag: 0, attribute: 0, name: 'BGM',
      segments: [{ id: uuidUpper(), material_id: bid, source_timerange: { start: 0, duration: bDur }, target_timerange: { start: 0, duration: bDur }, volume: 0.16, visible: true, extra_material_refs: [fadeId], render_index: 0, track_render_index: 3 }],
    });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const draftId = uuidUpper();
  const draftName = String(flags.name || path.basename(absOut));
  const draftContent = {
    id: draftId, version: 360000, new_version: '187.0.0', name: draftName, duration: totalDurUs,
    create_time: nowSec, update_time: nowSec, fps,
    canvas_config: { ratio: isVert ? '9:16' : '16:9', width: w, height: h, background: null },
    config: { maintrack_adsorb: true, subtitle_sync: true },
    tracks, materials, keyframes: { videos: [], audios: [], texts: [], stickers: [], filters: [], adjusts: [], handwrites: [], effects: [] },
  };
  await runProc('ffmpeg', ['-y', '-ss', '0.2', '-i', path.join(resDir, vidName), '-frames:v', '1', '-q:v', '3', path.join(absOut, 'draft_cover.jpg')]);
  fs.writeFileSync(path.join(absOut, 'draft_content.json'), JSON.stringify(draftContent), 'utf8');
  fs.writeFileSync(path.join(absOut, 'draft_meta_info.json'), JSON.stringify(makeDraftMeta({ draftId, draftName, totalDurUs, fold: absOut, root: path.dirname(absOut) })), 'utf8');

  let installedCapCutDir = null;
  let backupDir = null;
  if (flags['install-capcut']) ({ installedCapCutDir, backupDir } = installCapCutProject(absOut, flags));

  return { ok: true, draftName, projectDir: absOut, installedCapCutDir, backupDir, tracks: tracks.length, durationSec: Number(totalDurSec.toFixed(3)) };
}

async function cmdStoryboard(pos, flags) {
  const outDir = ensureDir(path.resolve(flags['out-dir'] || 'work/hyperframes-gfx'));
  const spec = flags.spec && fs.existsSync(path.resolve(flags.spec))
    ? JSON.parse(fs.readFileSync(path.resolve(flags.spec), 'utf8'))
    : {
        title: 'Motion Graphics Intro',
        accent: '#FF6B00',
        aspect: '16:9',
        scenes: [
          { type: 'lower-third', start: 0, duration: 4, lead: 'XIN CHÀO, MÌNH LÀ', keyword: 'SANG · SOFTWARE ENGINEER · REPIO' },
          { type: 'keyword-pop', start: 4, duration: 4, lead: 'QUY TRÌNH MỚI', keyword: 'CLAUDE + CAPCUT + HYPERFRAMES' },
          { type: 'negative-neon', start: 8, duration: 4, lead: 'SAI LẦM PHỔ BIẾN', keyword: 'PHẢI RENDER LẠI CẢ VIDEO KHI SAI 1 CHỮ' },
        ],
      };
  const accent = spec.accent || '#FF6B00';
  // --transparent: no backdrop, so `hyperframes render --format mov` (ProRes 4444 + alpha) gives an overlay for timeline.json tracks.graphics
  const transparent = Boolean(flags.transparent || spec.transparent);
  const isVert = spec.aspect === '9:16';
  const W = isVert ? 1080 : 1920;
  const H = isVert ? 1920 : 1080;
  const totalDur = Math.max(4, (spec.scenes || []).reduce((m, s) => Math.max(m, (s.start || 0) + (s.duration || 4)), 0));
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const md = [
    `# Storyboard Motion Graphics (Duyệt Trước Khi Render HyperFrames)`,
    `- Phong cách: Nền tối \`#0B0E14\`, màu nhấn \`${accent}\`, font đậm chuẩn dấu Tiếng Việt, **không dùng emoji**.`,
    `- Khung hình: \`${W}x${H}\` · Tổng thời lượng: \`${totalDur}s\``,
    ``,
    ...(spec.scenes || []).map((s, i) => `${i + 1}. **[${fmtTime(s.start)} -> ${fmtTime(s.start + s.duration)}] (${s.type})** — Dòng dẫn: *"${s.lead || ''}"* | Từ khóa lớn: **${s.keyword || ''}**`),
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'STORYBOARD.md'), md + '\n', 'utf8');

  const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"/><link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@600;800;900&display=swap" rel="stylesheet"/><style>*{box-sizing:border-box;margin:0;padding:0}html,body{width:${W}px;height:${H}px;background:${transparent ? 'transparent' : '#0B0E14'};font-family:"Be Vietnam Pro",sans-serif;color:#F8FAFC;overflow:hidden}[data-composition-id="main"]{position:relative;width:${W}px;height:${H}px;background:${transparent ? 'transparent' : 'radial-gradient(circle at 50% 25%,#161D2B 0%,#0B0E14 70%)'}}.gfx-sc{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;padding:${isVert ? '120px 84px' : '90px 140px'};opacity:0}.gfx-lt{justify-content:flex-end;padding-bottom:${isVert ? '380px' : '120px'}}.lt-bar{border-left:8px solid ${accent};background:rgba(15,20,30,0.92);padding:24px 36px;border-radius:0 16px 16px 0;max-width:920px}.lead{font-size:${isVert ? 28 : 26}px;font-weight:700;letter-spacing:0.12em;color:#94A3B8;text-transform:uppercase;margin-bottom:12px}.kw{font-size:${isVert ? 68 : 74}px;font-weight:900;line-height:1.12;color:#FFF}.kw-accent{color:${accent}}.neg{background:#050505;filter:contrast(1.15)}.neg .kw{color:#FF2E63;text-shadow:0 0 28px rgba(255,46,99,0.55)}</style></head><body><div data-composition-id="main" data-start="0" data-duration="${totalDur}" data-width="${W}" data-height="${H}">${(spec.scenes || []).map((s, i) => `<div id="g-${i}" class="gfx-sc ${s.type === 'lower-third' ? 'gfx-lt' : ''} ${s.type === 'negative-neon' ? 'neg' : ''}">${s.type === 'lower-third' ? `<div class="lt-bar"><div class="lead">${esc(s.lead)}</div><div class="kw" style="font-size:42px">${esc(s.keyword)}</div></div>` : `<div class="lead">${esc(s.lead)}</div><div class="kw ${s.type === 'keyword-pop' ? 'kw-accent' : ''}">${esc(s.keyword)}</div>`}</div>`).join('')}<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script><script>window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});const scs=${JSON.stringify(spec.scenes || [])};scs.forEach((s,i)=>{const el='#g-'+i;tl.fromTo(el,{opacity:0,y:26},{opacity:1,y:0,duration:0.32,ease:'power3.out'},Math.max(0.02,s.start));tl.to(el,{opacity:0,y:-18,duration:0.24,ease:'power2.in'},Math.max(s.start+0.5,s.start+s.duration-0.26));});window.__timelines['main']=tl;</script></div></body></html>`;
  fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
  fs.writeFileSync(path.join(outDir, 'hyperframes.json'), JSON.stringify({ name: 'standalone-gfx', entry: 'index.html', fps: 30 }, null, 2) + '\n', 'utf8');
  return { ok: true, storyboardMd: path.join(outDir, 'STORYBOARD.md'), hyperframesEntry: path.join(outDir, 'index.html') };
}

// =====================================================================================
// TIMELINE PIPELINE — one timeline.json drives BOTH the MP4 and the CapCut project
//   make-timeline -> render-mp4 / capcut-draft --timeline -> deliver -> edit-timeline
// =====================================================================================
const DEFAULT_ACCENT = '#FF6B00';
const DEFAULT_FONT = 'Be Vietnam Pro';
const CANVAS_BY_ASPECT = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350] };
// Vertical centre of each text "position", as a fraction of canvas height (TikTok/Reels safe zones for 9:16)
const POS_Y = {
  tall: { top: 0.15, upper: 0.27, center: 0.5, lower: 0.6, bottom: 0.74 },
  wide: { top: 0.12, upper: 0.25, center: 0.5, lower: 0.72, bottom: 0.86 },
};
const TEXT_ROLES = ['hook', 'lower-third', 'keyword', 'cta'];
const CC_TRACK = {
  main: 'Video chính',
  cam2: 'Video phụ (cam 2)',
  captions: 'Phụ đề',
  texts: 'Chữ — Hook / Tên / CTA / Từ khoá',
  logo: 'Logo',
  graphics: 'Đồ họa',
  bgm: 'Nhạc nền',
};

const r3 = (n) => Number(Number(n).toFixed(3));
const slash = (p) => String(p).replace(/\\/g, '/');
const stripEmoji = (s) => String(s || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/[ \t]{2,}/g, ' ').trim();
const isPlaceholder = (s) => /\{\{[^}]*\}\}/.test(String(s || ''));
const cleanCell = (s) => String(s || '').replace(/\*\*/g, '').replace(/`/g, '').trim();
const normKey = (s) => normWords(s).join(' ');
const hexOk = (h) => /^#[0-9a-f]{6}$/i.test(String(h || ''));
const posFrac = (canvas, position) => (canvas.height >= canvas.width ? POS_Y.tall : POS_Y.wide)[position] ?? 0.5;

function relFrom(dir, p) {
  const abs = path.resolve(p);
  const r = path.relative(dir, abs);
  return slash(path.isAbsolute(r) ? abs : r);
}

function mdField(md, labelRe) {
  const m = new RegExp(`^[-*]\\s*\\*\\*(?:${labelRe})[^*]*\\*\\*\\s*:\\s*(.+)$`, 'im').exec(md);
  if (!m) return null;
  const v = cleanCell(m[1]);
  return !v || isPlaceholder(v) ? null : v;
}

/** Markdown tables -> [{ header: [...], rows: [[...], ...] }] */
function parseMdTables(md) {
  const tables = [];
  let cur = null;
  for (const line of String(md || '').split(/\r?\n/)) {
    const t = line.trim();
    if (!t.startsWith('|')) {
      cur = null;
      continue;
    }
    const cells = t.replace(/^\||\|$/g, '').split('|').map(cleanCell);
    if (cells.every((c) => /^:?-{2,}:?$/.test(c) || c === '')) continue;
    if (!cur) {
      cur = { header: cells, rows: [] };
      tables.push(cur);
    } else cur.rows.push(cells);
  }
  return tables;
}

function parseBrandFile(file) {
  if (!file || !fs.existsSync(file)) return {};
  const md = fs.readFileSync(file, 'utf8');
  const dir = path.dirname(file);
  const out = {};
  const hx = (mdField(md, 'Màu nhấn') || '').match(/#[0-9a-f]{6}/i);
  if (hx) out.accent = hx[0].toUpperCase();
  const font = mdField(md, 'Font');
  if (font) out.font = font.replace(/\s*\(.*?\)\s*/g, '').trim() || undefined;
  const logo = mdField(md, 'Logo');
  if (logo) {
    const cands = [path.resolve(dir, '..', logo), path.resolve(dir, logo), path.resolve(dir, path.basename(logo))];
    out.logo = cands.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) || null;
  }
  const pos = normKey(mdField(md, 'Vị trí logo') || '');
  if (pos.includes('khong')) out.logoDisabled = true;
  else out.logoPosition = pos.includes('trai') ? 'top-left' : 'top-right';
  out.company = mdField(md, 'Tên công ty') || undefined;
  out.hotline = mdField(md, 'Hotline') || undefined;
  return out;
}

function parseTeamFile(file) {
  if (!file || !fs.existsSync(file)) return [];
  const members = [];
  for (const t of parseMdTables(fs.readFileSync(file, 'utf8'))) {
    for (const r of t.rows) {
      if (r.length < 3 || r.slice(0, 3).some((c) => !c || isPlaceholder(c))) continue;
      members.push({ full: r[0], short: r[1], title: r[2], area: r[3] || '' });
    }
  }
  return members;
}

function parseScriptFile(file) {
  const out = { hook: '', cta: '', caption: '' };
  if (!file || !fs.existsSync(file)) return out;
  const md = fs.readFileSync(file, 'utf8');
  const clean = (v) => {
    const s = stripEmoji(cleanCell(v));
    return !s || isPlaceholder(s) || /^[—–-]+$/.test(s) ? '' : s;
  };
  for (const t of parseMdTables(md)) {
    const col = t.header.findIndex((h) => normKey(h).includes('chu tren man hinh'));
    if (col < 0) continue;
    const vals = t.rows.map((r) => clean(r[col]));
    out.hook = vals[0] || '';
    out.cta = vals.length > 1 ? vals[vals.length - 1] : '';
    break;
  }
  const cap = md.match(/##\s*Caption đăng bài\s*\r?\n([\s\S]*?)(?=\r?\n##\s|$)/i);
  if (cap) {
    out.caption = cap[1]
      .split(/\r?\n/)
      .filter((l) => l.trim() && !isPlaceholder(l))
      .join('\n')
      .trim();
  }
  return out;
}

const TEXT_POSITIONS = ['top', 'upper', 'center', 'lower', 'bottom'];
const LOGO_POSITIONS = ['top-left', 'top-right'];

/** Fill the optional tracks with empty defaults (does not validate). */
function withTimelineDefaults(tl) {
  if (tl && typeof tl === 'object' && tl.tracks && typeof tl.tracks === 'object') {
    tl.tracks.captions ||= [];
    tl.tracks.texts ||= [];
    tl.tracks.graphics ||= [];
  }
  if (tl && typeof tl === 'object') tl.sources ||= {};
  return tl;
}

/**
 * Single validation used by load (render/deliver/edit-timeline) AND by the browser editor's PUT.
 * Returns a list of Vietnamese error strings (empty = valid).
 */
function validateTimeline(tl) {
  const errs = [];
  const num = (n) => typeof n === 'number' && Number.isFinite(n);
  if (!tl || typeof tl !== 'object' || Array.isArray(tl)) return ['timeline.json phải là một đối tượng JSON.'];
  if (tl.version !== 1) errs.push('version phải là 1.');
  const c = tl.canvas;
  if (!c || !num(c.width) || !num(c.height) || c.width < 16 || c.height < 16) errs.push('canvas thiếu width/height hợp lệ.');
  else if (c.fps !== undefined && !(num(c.fps) && c.fps >= 1 && c.fps <= 120)) errs.push('canvas.fps phải từ 1 đến 120.');
  if (!tl.tracks || typeof tl.tracks !== 'object') return [...errs, 'Thiếu tracks.'];
  if (!tl.sources || typeof tl.sources.main !== 'string' || !tl.sources.main) errs.push('Thiếu sources.main (file video gốc).');
  const accent = hexOk(tl.brand?.accent) ? tl.brand.accent.toUpperCase() : DEFAULT_ACCENT;
  if (tl.brand?.accent !== undefined && !hexOk(tl.brand.accent)) errs.push('brand.accent phải là mã màu dạng #RRGGBB.');
  if (tl.brand?.logoPosition !== undefined && !LOGO_POSITIONS.includes(tl.brand.logoPosition)) errs.push('brand.logoPosition chỉ nhận top-left hoặc top-right.');

  const list = (name, min = 0) => {
    const v = tl.tracks[name];
    if (!Array.isArray(v)) {
      errs.push(`tracks.${name} phải là danh sách.`);
      return [];
    }
    if (v.length < min) errs.push(`Cần ít nhất ${min} phần trong tracks.${name}.`);
    const seen = new Set();
    for (const it of v) {
      if (!it || typeof it.id !== 'string' || !it.id) errs.push(`Có phần trong tracks.${name} thiếu id.`);
      else if (seen.has(it.id)) errs.push(`id bị trùng trong tracks.${name}: ${it.id}`);
      else seen.add(it.id);
    }
    return v;
  };
  for (const k of list('clips', 1)) {
    if (!num(k.in) || !num(k.out) || k.in < 0 || k.out <= k.in) errs.push(`Clip ${k.id}: cần 0 <= in < out (giây).`);
  }
  const timed = (it, what) => {
    if (!num(it.start) || !num(it.end) || it.start < 0 || it.end <= it.start) errs.push(`${what} ${it.id}: cần 0 <= start < end (giây).`);
  };
  for (const it of list('captions')) {
    timed(it, 'Phụ đề');
    if (typeof it.text !== 'string' || !it.text.trim()) errs.push(`Phụ đề ${it.id}: chữ không được để trống.`);
  }
  for (const it of list('texts')) {
    timed(it, 'Chữ');
    if (typeof it.text !== 'string' || !it.text.trim()) errs.push(`Chữ ${it.id}: nội dung không được để trống.`);
    if (!TEXT_ROLES.includes(it.role)) errs.push(`Chữ ${it.id}: role phải là một trong ${TEXT_ROLES.join(', ')}.`);
    if (it.position !== undefined && !TEXT_POSITIONS.includes(it.position)) errs.push(`Chữ ${it.id}: position không hợp lệ.`);
    if (it.y !== undefined && !(num(it.y) && it.y >= 0 && it.y <= 1)) errs.push(`Chữ ${it.id}: y phải từ 0 đến 1.`);
    if (it.scale !== undefined && !(num(it.scale) && it.scale >= 0.4 && it.scale <= 3)) errs.push(`Chữ ${it.id}: scale phải từ 0.4 đến 3.`);
    if (it.color !== undefined && !(hexOk(it.color) && [accent, '#FFFFFF'].includes(it.color.toUpperCase()))) errs.push(`Chữ ${it.id}: màu chỉ được là màu thương hiệu (${accent}) hoặc trắng (#FFFFFF).`);
  }
  for (const it of list('graphics')) timed(it, 'Đồ họa');
  const b = tl.tracks.bgm;
  if (b !== undefined && b !== null) {
    if (typeof b !== 'object' || typeof b.file !== 'string') errs.push('bgm phải có file (auto-lofi hoặc đường dẫn).');
    else {
      for (const k of ['volume', 'duckVolume']) if (b[k] !== undefined && !(num(b[k]) && b[k] >= 0 && b[k] <= 1)) errs.push(`bgm.${k} phải từ 0 đến 1.`);
      for (const k of ['fadeInSec', 'fadeOutSec']) if (b[k] !== undefined && !(num(b[k]) && b[k] >= 0 && b[k] <= 30)) errs.push(`bgm.${k} phải từ 0 đến 30.`);
    }
  }
  const st = tl.style;
  if (st !== undefined && st !== null) {
    if (st.captionY !== undefined && !(num(st.captionY) && st.captionY >= 0 && st.captionY <= 1)) errs.push('style.captionY phải từ 0 đến 1.');
    if (st.captionScale !== undefined && !(num(st.captionScale) && st.captionScale >= 0.5 && st.captionScale <= 2)) errs.push('style.captionScale phải từ 0.5 đến 2.');
  }
  return errs;
}

function loadTimeline(p) {
  const abs = path.resolve(p || '');
  if (!p || !fs.existsSync(abs)) throw new Error(`Không thấy timeline: ${abs}`);
  const tl = withTimelineDefaults(JSON.parse(fs.readFileSync(abs, 'utf8')));
  if (!tl || tl.version !== 1 || !tl.canvas || !Array.isArray(tl.tracks?.clips) || !tl.tracks.clips.length) {
    throw new Error('timeline.json không hợp lệ (cần version 1, canvas và ít nhất 1 clip).');
  }
  const errs = validateTimeline(tl);
  if (errs.length) throw new Error(`timeline.json không hợp lệ: ${errs.slice(0, 6).join(' | ')}`);
  return { tl, abs, dir: path.dirname(abs) };
}

/** timeline.json.bak-<yyyymmdd-hhmmss-mmm> next to the file; keeps only the newest `keep` backups. */
function backupTimelineFile(abs, keep = 20) {
  const d = new Date();
  const p2 = (n, w = 2) => String(n).padStart(w, '0');
  const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}-${p2(d.getMilliseconds(), 3)}`;
  const backup = `${abs}.bak-${stamp}`;
  fs.copyFileSync(abs, backup);
  const prefix = `${path.basename(abs)}.bak-`;
  const all = fs.readdirSync(path.dirname(abs)).filter((f) => f.startsWith(prefix)).sort();
  for (const old of all.slice(0, Math.max(0, all.length - keep))) fs.rmSync(path.join(path.dirname(abs), old), { force: true });
  return backup;
}

function readStyleFile(p) {
  const abs = path.resolve(String(p));
  if (!fs.existsSync(abs)) throw new Error(`Không thấy file style: ${abs} (tạo bằng learn-style).`);
  const s = JSON.parse(fs.readFileSync(abs, 'utf8'));
  if (!s || typeof s !== 'object' || !s.apply) throw new Error('style.json không hợp lệ (thiếu mục "apply"): chạy lại learn-style.');
  return s;
}

/** Vertical centre (fraction of canvas height) of a text item: explicit y wins over the named position. */
const textY = (tl, t) => (typeof t.y === 'number' ? t.y : posFrac(tl.canvas, t.position || 'upper'));
const captionY = (tl) => (typeof tl.style?.captionY === 'number' ? tl.style.captionY : posFrac(tl.canvas, 'bottom'));

/** Frame-exact placement of every clip on the output timeline. */
function clipSpans(tl) {
  const fps = tl.canvas.fps || 30;
  let frameCursor = 0;
  return tl.tracks.clips.map((c) => {
    const frames = Math.max(1, Math.round((Number(c.out) - Number(c.in)) * fps));
    const sp = { id: c.id, in: Number(c.in), start: r3(frameCursor / fps), dur: r3(frames / fps), frames, startFrame: frameCursor };
    frameCursor += frames;
    return sp;
  });
}
const timelineFrames = (tl) => clipSpans(tl).reduce((a, s) => a + s.frames, 0);
const timelineTotal = (tl) => r3(timelineFrames(tl) / (tl.canvas.fps || 30));

function assertApproved(tl, flags = {}) {
  if (!flags.approve && tl.status !== 'approved') {
    throw new Error(`Approval Gate Blocked: timeline status là "${tl.status}". Cho sale xem bản nháp (CUT-LIST.md) và duyệt trước, rồi đặt status "approved" hoặc thêm --approve.`);
  }
}

const resolveIn = (dir, p) => (path.isAbsolute(p) ? p : path.resolve(dir, p));

function rebaseTimeline(tl, fromDir, toDir) {
  const copy = JSON.parse(JSON.stringify(tl));
  const re = (p) => (p && !['auto-lofi', 'none'].includes(p) ? relFrom(toDir, resolveIn(fromDir, p)) : p);
  if (copy.sources) {
    copy.sources.main = re(copy.sources.main);
    if (copy.sources.cam2) copy.sources.cam2 = re(copy.sources.cam2);
  }
  if (copy.brand?.logo) copy.brand.logo = re(copy.brand.logo);
  for (const g of copy.tracks.graphics || []) if (g.file) g.file = re(g.file);
  if (copy.tracks.bgm?.file) copy.tracks.bgm.file = re(copy.tracks.bgm.file);
  return copy;
}

/** Remap SRT cues (source time) onto the cut timeline; cues in removed ranges vanish, cues touching an edge are trimmed. */
function remapCuesToTimeline(cues, spans) {
  const pieces = [];
  for (const cue of cues) {
    let cur = null;
    for (const sp of spans) {
      const a = Math.max(cue.start, sp.in);
      const b = Math.min(cue.end, sp.in + sp.dur);
      if (b - a < 0.01) continue;
      const piece = { start: sp.start + (a - sp.in), end: sp.start + (b - sp.in), text: cue.text };
      if (cur && piece.start - cur.end < 0.05) cur.end = piece.end;
      else {
        if (cur) pieces.push(cur);
        cur = piece;
      }
    }
    if (cur) pieces.push(cur);
  }
  const out = pieces.filter((p) => p.end - p.start >= 0.2).sort((x, y) => x.start - y.start);
  for (let i = 0; i < out.length - 1; i++) out[i].end = Math.min(out[i].end, out[i + 1].start);
  return out.filter((p) => p.end - p.start >= 0.15).map((p) => ({ start: r3(p.start), end: r3(p.end), text: p.text }));
}

async function cmdMakeTimeline(pos, flags) {
  if (!flags.edl) {
    throw new Error(
      'Usage: make-timeline --edl <edl.json> [--video <raw.mp4>] [--srt subs.srt --srt-time source|output] [--script SCRIPT.md] [--brand company/BRAND.md] [--team company/TEAM.md] [--sale "<tên>"] [--aspect 9:16] [--fit fill|contain|blur] [--bgm auto-lofi|<file>|none] [--graphics gfx.json] [--cam2 <file> --cam2-offset <sec>] [--style work/style.json] [--approve] [--out timeline.json]'
    );
  }
  const edlAbs = path.resolve(flags.edl);
  const edl = JSON.parse(fs.readFileSync(edlAbs, 'utf8'));
  const outAbs = path.resolve(flags.out || path.join(path.dirname(edlAbs), 'timeline.json'));
  const tlDir = ensureDir(path.dirname(outAbs));
  const mainAbs = path.resolve(String(flags.video || pos[0] || edl.source || ''));
  if (!fs.existsSync(mainAbs)) throw new Error(`Không thấy video gốc: ${mainAbs} (truyền --video <file>)`);
  const probe = await probeMedia(mainAbs);
  const aspect = String(flags.aspect || '9:16');
  const [W, H] = CANVAS_BY_ASPECT[aspect] || CANVAS_BY_ASPECT['9:16'];
  const fps = Number(flags.fps || 30);
  const warnings = [];

  // Brand (placeholders {{...}} are ignored -> rule R009 defaults)
  const brandInfo = parseBrandFile(flags.brand ? path.resolve(flags.brand) : null);
  const accent = hexOk(flags.accent) ? String(flags.accent).toUpperCase() : brandInfo.accent || DEFAULT_ACCENT;
  const brand = { accent, font: brandInfo.font || DEFAULT_FONT, logo: null, logoPosition: brandInfo.logoPosition || 'top-right' };
  if (brandInfo.logo && !brandInfo.logoDisabled) brand.logo = relFrom(tlDir, brandInfo.logo);
  else if (flags.brand && !brandInfo.logoDisabled) warnings.push('BRAND.md chưa có file logo hợp lệ: bỏ qua logo.');

  // Clips (frame-snapped so MP4 and CapCut always have the exact same length)
  const keepSrc = Array.isArray(edl.keep) && edl.keep.length ? edl.keep : [{ start: 0, end: probe.durationSec }];
  const clips = keepSrc.map((k, i) => {
    const inn = r3(Math.max(0, Number(k.start)));
    let frames = Math.max(1, Math.round((Number(k.end) - Number(k.start)) * fps));
    if (inn + frames / fps > probe.durationSec + 0.05) frames = Math.max(1, Math.floor((probe.durationSec - inn) * fps));
    return { id: `c${String(i + 1).padStart(2, '0')}`, label: '', source: 'main', in: inn, out: r3(inn + frames / fps) };
  });

  const tl = {
    version: 1,
    status: flags.approve || edl.status === 'approved' ? 'approved' : 'draft',
    canvas: { width: W, height: H, fps, aspect, fit: String(flags.fit || 'fill') },
    brand,
    sources: {
      main: relFrom(tlDir, mainAbs),
      cam2: flags.cam2 ? relFrom(tlDir, path.resolve(String(flags.cam2))) : null,
      cam2OffsetSec: Number(flags['cam2-offset'] || 0),
    },
    tracks: { clips, captions: [], texts: [], logo: { enabled: Boolean(brand.logo), start: 0, end: null }, graphics: [], bgm: null, sfx: [] },
    meta: {},
  };
  const spans = clipSpans(tl);
  const total = timelineTotal(tl);

  // Captions
  let cues = [];
  if (flags.srt && fs.existsSync(path.resolve(String(flags.srt)))) {
    const raw = parseSrt(fs.readFileSync(path.resolve(String(flags.srt)), 'utf8'));
    const mode = String(flags['srt-time'] || 'source');
    if (mode === 'output') {
      cues = raw
        .map((c) => ({ start: r3(Math.max(0, c.start)), end: r3(Math.min(total, c.end)), text: c.text }))
        .filter((c) => c.end - c.start >= 0.15);
    } else cues = remapCuesToTimeline(raw, spans);
  }
  tl.tracks.captions = cues.map((c, i) => ({ id: `s${String(i + 1).padStart(2, '0')}`, start: c.start, end: c.end, text: stripEmoji(c.text).replace(/\s*\r?\n\s*/g, '\n') }));

  // Clip labels: "Câu N — <8 first words of the caption most overlapping the clip>"
  spans.forEach((sp, i) => {
    let best = null;
    let bestOv = 0;
    for (const c of tl.tracks.captions) {
      const ov = Math.min(c.end, sp.start + sp.dur) - Math.max(c.start, sp.start);
      if (ov > bestOv) {
        bestOv = ov;
        best = c;
      }
    }
    const words = best ? best.text.replace(/\s+/g, ' ').split(' ').slice(0, 8).join(' ') : '';
    clips[i].label = words ? `Câu ${i + 1} — ${words}` : `Câu ${i + 1}`;
  });

  // On-screen texts from SCRIPT.md / TEAM.md
  const script = parseScriptFile(flags.script ? path.resolve(String(flags.script)) : null);
  const texts = [];
  let hookEnd = 0;
  if (script.hook) {
    hookEnd = Math.min(3, total);
    texts.push({ id: 't-hook', role: 'hook', start: 0, end: r3(hookEnd), text: script.hook, position: 'top' });
  }
  const team = parseTeamFile(flags.team ? path.resolve(String(flags.team)) : null);
  const sale = flags.sale ? String(flags.sale).trim() : '';
  if (sale) {
    const key = normKey(sale);
    const member = team.find((m) => normKey(m.full) === key || normKey(m.short) === key) || team.find((m) => key && (normKey(m.full).includes(key) || normKey(m.short).includes(key)));
    const parts = member ? [member.short || member.full, member.title, brandInfo.company] : [sale, brandInfo.company];
    const start = Math.min(r3(hookEnd + 0.2), Math.max(0, total - 1));
    const end = r3(Math.min(total, start + 4));
    if (end - start >= 0.5) texts.push({ id: 't-name', role: 'lower-third', start, end, text: parts.filter(Boolean).join(' · '), position: 'lower' });
    if (!member && team.length) warnings.push(`Không thấy "${sale}" trong TEAM.md: lower-third chỉ có tên đã nhập.`);
  }
  if (script.cta) {
    const dur = Math.min(3, total);
    texts.push({ id: 't-cta', role: 'cta', start: r3(total - dur), end: total, text: script.cta, position: 'lower' });
    // CTA and lower-third share the lower area: never let them overlap on screen
    const lt = texts.find((t) => t.role === 'lower-third');
    if (lt && lt.end > total - dur - 0.1) {
      lt.end = r3(total - dur - 0.1);
      if (lt.end - lt.start < 1) texts.splice(texts.indexOf(lt), 1);
    }
  }
  tl.tracks.texts = texts;

  // Graphics (optional list: [{preset,start,end,file,...}])
  if (flags.graphics && fs.existsSync(path.resolve(String(flags.graphics)))) {
    const g = JSON.parse(fs.readFileSync(path.resolve(String(flags.graphics)), 'utf8'));
    tl.tracks.graphics = (Array.isArray(g) ? g : g.graphics || []).map((x, i) => ({ id: x.id || `g${String(i + 1).padStart(2, '0')}`, ...x, file: x.file ? relFrom(tlDir, path.resolve(path.dirname(path.resolve(String(flags.graphics))), x.file)) : null }));
  }

  // BGM
  const bgmFlag = flags.bgm === undefined ? 'auto-lofi' : String(flags.bgm);
  tl.tracks.bgm =
    bgmFlag === 'none'
      ? null
      : {
          file: bgmFlag === 'auto-lofi' ? 'auto-lofi' : relFrom(tlDir, path.resolve(bgmFlag)),
          volume: 0.16,
          duckUnderVoice: true,
          duckVolume: 0.05,
          fadeInSec: 0.6,
          fadeOutSec: 1.5,
        };
  if (bgmFlag !== 'auto-lofi' && bgmFlag !== 'none' && !fs.existsSync(path.resolve(bgmFlag))) throw new Error(`Không thấy file nhạc: ${bgmFlag}`);

  // --style (from learn-style): caption position/size and hook position follow the reference's text layout
  if (flags.style) {
    const a = readStyleFile(flags.style).apply;
    const st = { source: path.basename(String(flags.style)) };
    if (Number.isFinite(a.captionY)) st.captionY = r3(Math.max(0.05, Math.min(0.95, Number(a.captionY))));
    if (Number.isFinite(a.captionScale)) st.captionScale = r3(Math.max(0.5, Math.min(2, Number(a.captionScale))));
    if (TEXT_POSITIONS.includes(a.hookPosition)) for (const t of tl.tracks.texts) if (t.role === 'hook') t.position = a.hookPosition;
    tl.style = st;
  }
  tl.meta = { sale: sale || null, company: brandInfo.company || null, caption: script.caption || null, createdFrom: relFrom(tlDir, edlAbs) };
  fs.writeFileSync(outAbs, JSON.stringify(tl, null, 2) + '\n', 'utf8');
  return {
    ok: true,
    timeline: outAbs,
    status: tl.status,
    totalSec: total,
    clips: clips.length,
    captions: tl.tracks.captions.length,
    texts: texts.map((t) => t.role),
    logo: Boolean(brand.logo),
    style: tl.style || null,
    warnings,
  };
}

// ---------- shared audio-duck envelope (MP4 volume expression + CapCut volume keyframes) ----------
function duckEnvelope(spans, total, normal, duck, { ramp = 0.18, mergeGap = 0.5 } = {}) {
  const merged = [];
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1];
    if (last && s.start - last.end < mergeGap) last.end = Math.max(last.end, s.end);
    else merged.push({ start: s.start, end: s.end });
  }
  const pts = [];
  const push = (t, v) => {
    t = r3(Math.max(0, Math.min(total, t)));
    const last = pts[pts.length - 1];
    if (last && t <= last.t) last.v = v;
    else pts.push({ t, v });
  };
  push(0, normal);
  for (const m of merged) {
    push(m.start - ramp, normal);
    push(m.start, duck);
    push(m.end, duck);
    push(m.end + ramp, normal);
  }
  push(total, normal);
  return pts;
}

function envelopeExpr(pts) {
  let expr = String(Number(pts[pts.length - 1].v.toFixed(4)));
  for (let i = pts.length - 2; i >= 0; i--) {
    const a = pts[i];
    const b = pts[i + 1];
    const seg = a.v === b.v ? `${a.v}` : `${a.v}+(${Number((b.v - a.v).toFixed(4))})*(t-${a.t})/${r3(b.t - a.t)}`;
    expr = `if(lt(t,${b.t}),${seg},${expr})`;
  }
  return expr;
}

function bgmSpans(tl, total) {
  const caps = tl.tracks.captions.map((c) => ({ start: c.start, end: c.end }));
  return caps.length ? caps : [{ start: 0, end: total }];
}

function resolveBgmFile(tl, dir, workDir, total) {
  const b = tl.tracks.bgm;
  if (!b || !b.file || b.file === 'none') return null;
  if (b.file === 'auto-lofi') return synthesizeWarmLofiWav(path.join(workDir, 'auto-lofi.wav'), total);
  const abs = resolveIn(dir, b.file);
  if (!fs.existsSync(abs)) throw new Error(`Không thấy file nhạc nền: ${abs}`);
  return abs;
}

// ---------- text styling shared by ASS (MP4) and CapCut ----------
function roleStyle(tl, role) {
  const base = Math.min(tl.canvas.width, tl.canvas.height);
  const accent = hexOk(tl.brand?.accent) ? tl.brand.accent.toUpperCase() : DEFAULT_ACCENT;
  const dark = '#0B0E14';
  const table = {
    caption: { px: Math.round(base * 0.0574 * (Number(tl.style?.captionScale) || 1)), color: '#FFFFFF', box: null },
    hook: { px: Math.round(base * 0.085), color: accent, box: null },
    keyword: { px: Math.round(base * 0.08), color: accent, box: null },
    'lower-third': { px: Math.round(base * 0.05), color: '#FFFFFF', box: dark },
    cta: { px: Math.round(base * 0.058), color: '#FFFFFF', box: accent },
  };
  return table[role] || table.keyword;
}

const assColor = (hex, alpha = 0) => {
  const h = String(hex || '#FFFFFF').replace('#', '');
  const rr = h.slice(0, 2), gg = h.slice(2, 4), bb = h.slice(4, 6);
  return `&H${alpha.toString(16).toUpperCase().padStart(2, '0')}${bb}${gg}${rr}`.toUpperCase();
};
const assEscape = (t) => String(t).replace(/\r?\n/g, '\\N').replace(/\{/g, '(').replace(/\}/g, ')');

function buildAss(tl) {
  const { width: W, height: H } = tl.canvas;
  const font = tl.brand?.font || DEFAULT_FONT;
  const base = Math.min(W, H);
  const mk = (name, role, boxed) => {
    const st = roleStyle(tl, role);
    const outline = boxed ? Math.round(base * 0.014) : Math.max(3, Math.round(base * (role === 'caption' ? 0.0037 : 0.0055)));
    const outlineColour = boxed ? assColor(st.box, 0x10) : assColor('#101010');
    return `Style: ${name},${font},${st.px},${assColor(st.color)},${assColor('#FFD700')},${outlineColour},&H80000000,-1,0,0,0,100,100,0,0,${boxed ? 3 : 1},${outline},${boxed ? 0 : 2},5,${Math.round(W * 0.08)},${Math.round(W * 0.08)},0,1`;
  };
  const lines = [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    mk('Caption', 'caption', false), mk('Hook', 'hook', false), mk('Keyword', 'keyword', false), mk('Lower-third', 'lower-third', true), mk('Cta', 'cta', true), '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  const ev = [];
  const at = (frac, extra = '') => `{\\an5\\pos(${Math.round(W / 2)},${Math.round(frac * H)})${extra}}`;
  for (const c of tl.tracks.captions) ev.push({ s: c.start, line: `Dialogue: 0,${fmtAss(c.start)},${fmtAss(c.end)},Caption,,0,0,0,,${at(captionY(tl))}${assEscape(c.text)}` });
  for (const t of tl.tracks.texts) {
    const style = { hook: 'Hook', keyword: 'Keyword', 'lower-third': 'Lower-third', cta: 'Cta' }[t.role] || 'Keyword';
    const st = roleStyle(tl, t.role);
    // per-item overrides from the browser editor: size multiplier and colour (brand accent / white only)
    let extra = '';
    if (t.scale && Number(t.scale) !== 1) extra += `\\fs${Math.round(st.px * Number(t.scale))}`;
    if (t.color && hexOk(t.color) && t.color.toUpperCase() !== st.color.toUpperCase()) extra += `\\1c${assColor(t.color)}&`;
    ev.push({ s: t.start, line: `Dialogue: 1,${fmtAss(t.start)},${fmtAss(t.end)},${style},,0,0,0,,${at(textY(tl, t), extra)}${assEscape(t.text)}` });
  }
  ev.sort((a, b) => a.s - b.s);
  return [...lines, ...ev.map((e) => e.line)].join('\n') + '\n';
}

function logoPlacement(tl, imgW, imgH) {
  const { width: W, height: H } = tl.canvas;
  const wPx = Math.round(W * (tl.brand?.logoWidthPct || (W >= H ? 0.1 : 0.16)));
  const hPx = Math.round((wPx * imgH) / imgW);
  const margin = Math.round(W * 0.045);
  const top = H > W ? Math.round(H * 0.078) : margin; // stay below the TikTok/Reels top UI band
  const left = tl.brand?.logoPosition === 'top-left';
  return { wPx, hPx, x: left ? margin : W - margin - wPx, y: top };
}

/**
 * Copy of the timeline holding only [from, to] seconds of the OUTPUT timeline (frame-exact):
 * clips trimmed, captions/texts/graphics/logo re-timed to 0, BGM faded 0.3 s at both ends.
 */
function sliceTimeline(tl, from, to) {
  const fps = tl.canvas.fps || 30;
  const spans = clipSpans(tl);
  const totalF = spans.reduce((a, sp) => a + sp.frames, 0);
  const fromF = Math.max(0, Math.round(Number(from) * fps));
  const toF = Math.min(totalF, Math.round(Number(to) * fps));
  if (!(toF - fromF >= 1)) throw new Error(`Khoảng xuất không hợp lệ: từ ${from}s đến ${to}s (video dài ${r3(totalF / fps)}s).`);
  const clips = [];
  spans.forEach((sp, i) => {
    const a = Math.max(fromF, sp.startFrame);
    const b = Math.min(toF, sp.startFrame + sp.frames);
    if (b - a < 1) return;
    const inn = r3(sp.in + (a - sp.startFrame) / fps);
    clips.push({ ...tl.tracks.clips[i], in: inn, out: r3(inn + (b - a) / fps) });
  });
  const off = fromF / fps;
  const len = (toF - fromF) / fps;
  const shift = (list, minDur) =>
    list
      .map((it) => ({ ...it, start: r3(Math.max(0, it.start - off)), end: r3(Math.min(len, it.end - off)) }))
      .filter((it, i) => list[i].end - off > 0 && list[i].start - off < len && it.end - it.start >= minDur);
  const out = JSON.parse(JSON.stringify(tl));
  out.tracks.clips = clips;
  out.tracks.captions = shift(tl.tracks.captions, 0.15);
  out.tracks.texts = shift(tl.tracks.texts, 0.2);
  out.tracks.graphics = shift(tl.tracks.graphics, 0.2);
  if (out.tracks.logo) {
    out.tracks.logo = {
      ...out.tracks.logo,
      start: r3(Math.max(0, Number(out.tracks.logo.start || 0) - off)),
      end: out.tracks.logo.end == null ? null : r3(Math.max(0, Number(out.tracks.logo.end) - off)),
    };
  }
  if (out.tracks.bgm) out.tracks.bgm = { ...out.tracks.bgm, fadeInSec: 0.3, fadeOutSec: 0.3 };
  return out;
}

async function renderMp4(tlPath, opts = {}) {
  const { tl: tlFull, dir } = loadTimeline(tlPath);
  assertApproved(tlFull, opts);
  if (!opts.out) throw new Error('Usage: render-mp4 --timeline <timeline.json> --out <final.mp4> [--from <sec> --to <sec>] [--work-dir <dir>] [--qa <qa-sheet.png>] [--approve]');
  const tl = opts.range ? sliceTimeline(tlFull, opts.range.from, opts.range.to) : tlFull;
  const { width: W, height: H } = tl.canvas;
  const fps = tl.canvas.fps || 30;
  const fit = tl.canvas.fit || 'fill';
  const spans = clipSpans(tl);
  const total = timelineTotal(tl);
  const warnings = [];
  const mainAbs = resolveIn(dir, tl.sources.main);
  const mp = await probeMedia(mainAbs);
  const absOut = path.resolve(opts.out);
  ensureDir(path.dirname(absOut));
  const workDir = ensureDir(path.resolve(opts.workDir || path.join(dir, 'work', 'render')));

  fs.writeFileSync(path.join(workDir, 'captions.ass'), buildAss(tl), 'utf8');
  const bgmAbs = resolveBgmFile(tl, dir, workDir, total);

  const args = ['-y', '-i', mainAbs];
  let nextIdx = 1;
  let bgmIdx = null;
  if (bgmAbs) {
    args.push('-stream_loop', '-1', '-i', bgmAbs);
    bgmIdx = nextIdx++;
  }
  // Logo
  let logo = null;
  if (tl.tracks.logo?.enabled !== false && tl.brand?.logo) {
    const lp = resolveIn(dir, tl.brand.logo);
    if (fs.existsSync(lp)) {
      const li = await probeMedia(lp);
      logo = { idx: nextIdx++, ...logoPlacement(tl, li.video.width, li.video.height), start: Number(tl.tracks.logo?.start || 0), end: tl.tracks.logo?.end == null ? total : Number(tl.tracks.logo.end) };
      args.push('-loop', '1', '-framerate', String(fps), '-t', String(total), '-i', lp);
    } else warnings.push(`Logo không tồn tại: ${lp}`);
  }
  // Graphics
  const gfx = [];
  for (const g of tl.tracks.graphics) {
    const gp = g.file ? resolveIn(dir, g.file) : null;
    if (!gp || !fs.existsSync(gp)) {
      warnings.push(`Đồ họa ${g.id} chưa có file (${g.file || 'trống'}): bỏ qua khi xuất MP4.`);
      continue;
    }
    const isStill = /\.(png|jpe?g|webp)$/i.test(gp);
    if (isStill) args.push('-loop', '1', '-framerate', String(fps), '-t', String(r3(g.end - g.start)), '-i', gp);
    else args.push('-i', gp);
    gfx.push({ idx: nextIdx++, start: Number(g.start), end: Number(g.end) });
  }

  const f = [];
  const reframe = (i) => {
    const trim = `[0:v]trim=start=${spans[i].in.toFixed(3)}:duration=${spans[i].dur.toFixed(3)},setpts=PTS-STARTPTS,fps=${fps}`;
    if (fit === 'blur') {
      return [
        `${trim},split=2[sa${i}][sb${i}]`,
        `[sa${i}]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=24:4[bg${i}]`,
        `[sb${i}]scale=${W}:${H}:force_original_aspect_ratio=decrease[fg${i}]`,
        `[bg${i}][fg${i}]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v${i}]`,
      ];
    }
    const chain = fit === 'contain' ? `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0x0B0E14` : `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`;
    return [`${trim},${chain},setsar=1,format=yuv420p[v${i}]`];
  };
  const cin = [];
  spans.forEach((sp, i) => {
    f.push(...reframe(i));
    if (mp.audio) {
      f.push(`[0:a]atrim=start=${sp.in.toFixed(3)}:duration=${sp.dur.toFixed(3)},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo[a${i}]`);
      cin.push(`[v${i}][a${i}]`);
    } else cin.push(`[v${i}]`);
  });
  f.push(`${cin.join('')}concat=n=${spans.length}:v=1:a=${mp.audio ? 1 : 0}${mp.audio ? '[cv][ca]' : '[cv]'}`);

  let cur = 'cv';
  if (logo) {
    f.push(`[${logo.idx}:v]scale=${logo.wPx}:-1,format=rgba[lg]`);
    f.push(`[${cur}][lg]overlay=${logo.x}:${logo.y}:enable='between(t,${logo.start},${logo.end})'[o_logo]`);
    cur = 'o_logo';
  }
  gfx.forEach((g, k) => {
    f.push(`[${g.idx}:v]scale=${W}:${H},setpts=PTS-STARTPTS+${g.start}/TB,format=rgba[gx${k}]`);
    f.push(`[${cur}][gx${k}]overlay=0:0:eof_action=pass:enable='between(t,${g.start},${g.end})'[o_g${k}]`);
    cur = `o_g${k}`;
  });
  f.push(`[${cur}]ass=captions.ass[vout]`);

  // Audio: voice + BGM with duck envelope (same breakpoints as the CapCut volume keyframes) + fades, then -14 LUFS
  const bgm = tl.tracks.bgm;
  const hasVoice = Boolean(mp.audio);
  let aout = null;
  if (hasVoice) f.push('[ca]highpass=f=75[vm]');
  if (bgmIdx !== null && bgm) {
    const normal = Number(bgm.volume ?? 0.16);
    const volExpr = bgm.duckUnderVoice === false ? String(normal) : envelopeExpr(duckEnvelope(bgmSpans(tl, total), total, normal, Number(bgm.duckVolume ?? 0.05)));
    const fi = Math.min(Number(bgm.fadeInSec ?? 0.6), total);
    const fo = Math.min(Number(bgm.fadeOutSec ?? 1.5), total);
    f.push(`[${bgmIdx}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${total},asetpts=PTS-STARTPTS,volume='${volExpr}':eval=frame,afade=t=in:st=0:d=${fi},afade=t=out:st=${r3(Math.max(0, total - fo))}:d=${fo}[bgm]`);
    f.push(hasVoice ? '[vm][bgm]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=11[aout]' : '[bgm]loudnorm=I=-14:TP=-1.0:LRA=11[aout]');
    aout = '[aout]';
  } else if (hasVoice) {
    f.push('[vm]loudnorm=I=-14:TP=-1.0:LRA=11[aout]');
    aout = '[aout]';
  }

  args.push(
    '-filter_complex', f.join(';\n'), '-map', '[vout]', ...(aout ? ['-map', aout] : []),
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(fps),
    ...(aout ? ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] : []),
    '-movflags', '+faststart', '-t', String(total), absOut
  );
  await runProc('ffmpeg', args, {
    cwd: workDir, // cwd=workDir keeps the ASS path free of Windows drive/Unicode escaping
    onStderr: opts.onProgress
      ? (chunk) => {
          const m = [...chunk.matchAll(/time=(d+):(d+):(d+(?:.d+)?)/g)].pop();
          if (m) opts.onProgress(Math.min(0.99, (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) / Math.max(0.1, total)));
        }
      : undefined,
  });

  const finalProbe = await probeMedia(absOut, { loudness: Boolean(aout) });
  const qaSheet = path.resolve(opts.qa || `${absOut}.qa-sheet.png`);
  ensureDir(path.dirname(qaSheet));
  const fpsTile = Math.max(0.05, 6 / Math.max(0.3, finalProbe.durationSec));
  await runProc('ffmpeg', ['-y', '-i', absOut, '-frames:v', '1', '-vf', `fps=${fpsTile.toFixed(4)},scale=320:-2,tile=3x2:padding=6:margin=6`, qaSheet]);
  return { ok: true, output: absOut, qaSheet, expectedDurationSec: total, probe: finalProbe, workDir, warnings };
}

async function cmdRenderMp4(pos, flags) {
  const hasRange = flags.from !== undefined || flags.to !== undefined;
  let range = null;
  if (hasRange) {
    const from = Number(flags.from ?? 0);
    const to = Number(flags.to);
    if (!Number.isFinite(from) || !Number.isFinite(to) || !(to > from)) throw new Error('Xuất một đoạn cần cả --from <giây> và --to <giây> với to > from.');
    range = { from, to };
  }
  return renderMp4(flags.timeline || pos[0], { out: flags.out, qa: flags.qa, workDir: flags['work-dir'], approve: Boolean(flags.approve), range });
}

// ---------- CapCut project from timeline ----------
const hexToRgb01 = (hex) => {
  const c = String(hex || '#FFFFFF').replace('#', '');
  return c.length === 6 ? [0, 2, 4].map((i) => Number((parseInt(c.slice(i, i + 2), 16) / 255).toFixed(4))) : [1, 1, 1];
};
const ccPx2Units = (px) => Number((px / 7.75).toFixed(1)); // CapCut text "size" ~ 7.75 px at 1080-wide canvas (verify visually in CapCut)
const ccXY = (cx, cy, W, H) => ({ x: Number(((cx - W / 2) / (W / 2)).toFixed(6)), y: Number((-(cy - H / 2) / (H / 2)).toFixed(6)) });

function ccSegment({ materialId, srcStartUs = 0, srcDurUs = null, startUs, durUs, volume = 1, clip = null, uniform = null, renderIndex = 0, trackRenderIndex = 0, extraRefs = [], keyframes = [], visible = true, isMedia = true }) {
  const seg = {
    id: uuidUpper(),
    material_id: materialId,
    source_timerange: srcDurUs === null ? null : { start: srcStartUs, duration: srcDurUs },
    target_timerange: { start: startUs, duration: durUs },
    render_timerange: { start: 0, duration: 0 },
    speed: 1,
    volume,
    last_nonzero_volume: volume > 0 ? volume : 1,
    visible,
    reverse: false,
    clip: clip || { scale: { x: 1, y: 1 }, rotation: 0, transform: { x: 0, y: 0 }, flip: { vertical: false, horizontal: false }, alpha: 1 },
    uniform_scale: uniform || { on: true, value: 1 },
    extra_material_refs: extraRefs,
    render_index: renderIndex,
    track_render_index: trackRenderIndex,
    keyframe_refs: [],
    common_keyframes: keyframes,
    group_id: '',
    source: 'segmentsourcenormal',
  };
  if (!isMedia) delete seg.reverse;
  return seg;
}

function ccTextMaterial({ text, type, px, colorHex, boxHex = null, font }) {
  const size = ccPx2Units(px);
  const content = JSON.stringify({
    text,
    styles: [
      {
        fill: { content: { render_type: 'solid', solid: { color: hexToRgb01(colorHex) } } },
        font: { path: '', id: '' },
        size,
        bold: true,
        strokes: boxHex ? [] : [{ width: 0.08, content: { render_type: 'solid', solid: { color: [0.06, 0.06, 0.06] } } }],
        range: [0, text.length],
      },
    ],
  });
  return {
    id: uuidUpper(),
    type,
    content,
    base_content: content,
    recognize_text: text,
    text_color: colorHex,
    text_alpha: 1,
    font_size: size,
    font_name: font,
    font_title: 'none',
    font_path: '',
    font_id: '',
    bold_width: 0.008,
    alignment: 1,
    line_feed: 1,
    line_max_width: 0.82,
    line_spacing: 0.05,
    border_alpha: 1,
    border_color: '#101010',
    border_width: boxHex ? 0 : 0.08,
    has_shadow: false,
    background_color: boxHex || '',
    background_alpha: boxHex ? 0.9 : 0,
    background_style: boxHex ? 1 : 0,
    background_round_radius: 0.22,
    background_width: 0.16,
    background_height: 0.16,
    add_type: type === 'subtitle' ? 1 : 0,
    check_flag: type === 'subtitle' ? 39 : 7,
    language: 'vi-VN',
    layer_weight: 1,
    global_alpha: 1,
  };
}

function ccMediaMaterial({ rel, fileName, durationUs, width, height, hasAudio, photo }) {
  return {
    id: uuidUpper(),
    type: photo ? 'photo' : 'video',
    duration: photo ? 10800000000 : durationUs,
    path: `${DRAFT_PLACEHOLDER}/${rel}`,
    width,
    height,
    has_audio: hasAudio,
    material_name: fileName,
    category_name: 'local',
    check_flag: 62978047,
    crop_ratio: 'free',
    crop_scale: 1,
  };
}

/** Greedy lane packing: items on one CapCut track must not overlap. */
function packLanes(items) {
  const lanes = [];
  for (const it of [...items].sort((a, b) => a.start - b.start)) {
    const lane = lanes.find((l) => l[l.length - 1].end <= it.start + 1e-6);
    if (lane) lane.push(it);
    else lanes.push([it]);
  }
  return lanes;
}

async function capcutDraftFromTimeline(pos, flags) {
  if (!flags.out) throw new Error('Usage: capcut-draft --timeline <timeline.json> --out <dir> [--name <tên dự án>] [--install-capcut] [--approve]');
  const { tl, dir } = loadTimeline(String(flags.timeline));
  assertApproved(tl, flags);
  const { width: W, height: H } = tl.canvas;
  const fps = tl.canvas.fps || 30;
  const spans = clipSpans(tl);
  const total = timelineTotal(tl);
  const totalUs = toUs(total);
  const absOut = ensureDir(path.resolve(String(flags.out)));
  const resDir = ensureDir(path.join(absOut, 'Resources'));
  const workDir = ensureDir(path.resolve(String(flags['work-dir'] || path.join(dir, 'work', 'render'))));
  const materials = emptyMaterials();
  const tracks = [];
  const warnings = [];
  const counts = { clips: 0, captions: 0, texts: 0, logo: 0, graphics: 0, bgm: 0, cam2: 0 };
  const copyRes = (abs, name) => {
    fs.copyFileSync(abs, path.join(resDir, name));
    return `Resources/${name}`;
  };

  // --- Main video: one segment per clip; fill = cover scale (no blurred background)
  const mainAbs = resolveIn(dir, tl.sources.main);
  const mp = await probeMedia(mainAbs);
  const mainName = `video${path.extname(mainAbs) || '.mp4'}`;
  const mainMat = ccMediaMaterial({ rel: copyRes(mainAbs, mainName), fileName: mainName, durationUs: toUs(mp.durationSec), width: mp.video.width, height: mp.video.height, hasAudio: Boolean(mp.audio), photo: false });
  materials.videos.push(mainMat);
  const contain = Math.min(W / mp.video.width, H / mp.video.height);
  const cover = Math.max(W / mp.video.width, H / mp.video.height);
  const fillScale = (tl.canvas.fit || 'fill') === 'fill' ? Number((cover / contain).toFixed(6)) : 1;
  tracks.push({
    id: uuidUpper(), type: 'video', flag: 0, attribute: 0, name: CC_TRACK.main,
    segments: spans.map((sp) => {
      counts.clips++;
      return ccSegment({
        materialId: mainMat.id, srcStartUs: toUs(sp.in), srcDurUs: toUs(sp.dur), startUs: toUs(sp.start), durUs: toUs(sp.dur), volume: 1,
        clip: { scale: { x: fillScale, y: fillScale }, rotation: 0, transform: { x: 0, y: 0 }, flip: { vertical: false, horizontal: false }, alpha: 1 },
        uniform: { on: true, value: fillScale }, renderIndex: 0, trackRenderIndex: 0,
      });
    }),
  });

  // --- Optional 2nd camera (hidden by default so the sale can switch angles per segment)
  if (tl.sources.cam2) {
    const c2 = resolveIn(dir, tl.sources.cam2);
    if (fs.existsSync(c2)) {
      const cp = await probeMedia(c2);
      const c2Name = `cam2${path.extname(c2) || '.mp4'}`;
      const m2 = ccMediaMaterial({ rel: copyRes(c2, c2Name), fileName: c2Name, durationUs: toUs(cp.durationSec), width: cp.video.width, height: cp.video.height, hasAudio: Boolean(cp.audio), photo: false });
      materials.videos.push(m2);
      const s2 = (tl.canvas.fit || 'fill') === 'fill' ? Number((Math.max(W / cp.video.width, H / cp.video.height) / Math.min(W / cp.video.width, H / cp.video.height)).toFixed(6)) : 1;
      const segs = [];
      for (const sp of spans) {
        const st = sp.in + Number(tl.sources.cam2OffsetSec || 0);
        if (st < 0 || st + sp.dur > cp.durationSec + 0.15) continue;
        segs.push(ccSegment({
          materialId: m2.id, srcStartUs: toUs(st), srcDurUs: Math.min(toUs(sp.dur), toUs(cp.durationSec - st)), startUs: toUs(sp.start), durUs: toUs(sp.dur), volume: 0, visible: false,
          clip: { scale: { x: s2, y: s2 }, rotation: 0, transform: { x: 0, y: 0 }, flip: { vertical: false, horizontal: false }, alpha: 1 },
          uniform: { on: true, value: s2 }, renderIndex: 1, trackRenderIndex: 1,
        }));
      }
      if (segs.length) {
        tracks.push({ id: uuidUpper(), type: 'video', flag: 0, attribute: 0, name: CC_TRACK.cam2, segments: segs });
        counts.cam2 = segs.length;
      }
    }
  }

  // --- Graphics overlays (HyperFrames transparent MOV, or PNG fallback)
  const gItems = [];
  for (const g of tl.tracks.graphics) {
    const gp = g.file ? resolveIn(dir, g.file) : null;
    if (!gp || !fs.existsSync(gp)) {
      warnings.push(`Đồ họa ${g.id} chưa có file: không đưa vào CapCut.`);
      continue;
    }
    gItems.push({ g, gp });
  }
  const gLanes = packLanes(gItems.map((x) => ({ start: Number(x.g.start), end: Number(x.g.end), ...x })));
  gLanes.forEach((lane, li) => {
    const segs = [];
    for (const it of lane) {
      const gi = probeSync(it.gp);
      const photo = /\.(png|jpe?g|webp)$/i.test(it.gp);
      const name = `gfx-${it.g.id}${path.extname(it.gp)}`;
      const mat = ccMediaMaterial({ rel: copyRes(it.gp, name), fileName: name, durationUs: toUs(gi.durationSec), width: gi.video.width, height: gi.video.height, hasAudio: false, photo });
      materials.videos.push(mat);
      const s = Number((Math.max(W / gi.video.width, H / gi.video.height) / Math.min(W / gi.video.width, H / gi.video.height)).toFixed(6));
      const durUs = toUs(it.g.end - it.g.start);
      segs.push(ccSegment({
        materialId: mat.id, srcStartUs: 0, srcDurUs: photo ? durUs : Math.min(durUs, toUs(gi.durationSec)), startUs: toUs(it.g.start), durUs, volume: 0,
        clip: { scale: { x: s, y: s }, rotation: 0, transform: { x: 0, y: 0 }, flip: { vertical: false, horizontal: false }, alpha: 1 },
        uniform: { on: true, value: s }, renderIndex: 10000 + li, trackRenderIndex: 10000 + li,
      }));
      counts.graphics++;
    }
    tracks.push({ id: uuidUpper(), type: 'video', flag: 0, attribute: 0, name: lane === gLanes[0] ? CC_TRACK.graphics : `${CC_TRACK.graphics} ${li + 1}`, segments: segs });
  });

  // --- Logo
  if (tl.tracks.logo?.enabled !== false && tl.brand?.logo && fs.existsSync(resolveIn(dir, tl.brand.logo))) {
    const lp = resolveIn(dir, tl.brand.logo);
    const li = await probeMedia(lp);
    const name = `logo${path.extname(lp)}`;
    const mat = ccMediaMaterial({ rel: copyRes(lp, name), fileName: name, durationUs: 0, width: li.video.width, height: li.video.height, hasAudio: false, photo: true });
    materials.videos.push(mat);
    const place = logoPlacement(tl, li.video.width, li.video.height);
    const containL = Math.min(W / li.video.width, H / li.video.height);
    const s = Number((place.wPx / (li.video.width * containL)).toFixed(6));
    const lEnd = tl.tracks.logo?.end == null ? total : Number(tl.tracks.logo.end);
    const lStart = Number(tl.tracks.logo?.start || 0);
    const durUs = toUs(Math.min(total, lEnd) - lStart);
    tracks.push({
      id: uuidUpper(), type: 'video', flag: 0, attribute: 0, name: CC_TRACK.logo,
      segments: [ccSegment({
        materialId: mat.id, srcStartUs: 0, srcDurUs: durUs, startUs: toUs(lStart), durUs, volume: 0,
        clip: { scale: { x: s, y: s }, rotation: 0, transform: ccXY(place.x + place.wPx / 2, place.y + place.hPx / 2, W, H), flip: { vertical: false, horizontal: false }, alpha: 1 },
        uniform: { on: true, value: s }, renderIndex: 11000, trackRenderIndex: 11000,
      })],
    });
    counts.logo = 1;
  } else if (tl.brand?.logo) warnings.push('Logo bị tắt hoặc không tìm thấy file: không đưa vào CapCut.');

  // --- Captions: ONE editable subtitle segment per line
  const font = tl.brand?.font || DEFAULT_FONT;
  if (tl.tracks.captions.length) {
    const cst = roleStyle(tl, 'caption');
    const cy = captionY(tl) * H;
    tracks.push({
      id: uuidUpper(), type: 'text', flag: 0, attribute: 0, name: CC_TRACK.captions,
      segments: tl.tracks.captions.map((c) => {
        const m = ccTextMaterial({ text: c.text, type: 'subtitle', px: cst.px, colorHex: cst.color, font });
        materials.texts.push(m);
        counts.captions++;
        return ccSegment({
          materialId: m.id, startUs: toUs(c.start), durUs: Math.max(200_000, toUs(c.end - c.start)), isMedia: false,
          clip: { scale: { x: 1, y: 1 }, rotation: 0, transform: ccXY(W / 2, cy, W, H), flip: { vertical: false, horizontal: false }, alpha: 1 },
          renderIndex: 14500, trackRenderIndex: 14500,
        });
      }),
    });
  }

  // --- On-screen texts (hook / lower-third / keyword / cta), lanes so nothing overlaps on one track
  const tLanes = packLanes(tl.tracks.texts);
  tLanes.forEach((lane, li) => {
    tracks.push({
      id: uuidUpper(), type: 'text', flag: 0, attribute: 0, name: li === 0 ? CC_TRACK.texts : `${CC_TRACK.texts} ${li + 1}`,
      segments: lane.map((t) => {
        const st = roleStyle(tl, t.role);
        const m = ccTextMaterial({ text: t.text, type: 'text', px: Math.round(st.px * (Number(t.scale) || 1)), colorHex: t.color && hexOk(t.color) ? t.color.toUpperCase() : st.color, boxHex: st.box, font });
        materials.texts.push(m);
        counts.texts++;
        return ccSegment({
          materialId: m.id, startUs: toUs(t.start), durUs: Math.max(200_000, toUs(t.end - t.start)), isMedia: false,
          clip: { scale: { x: 1, y: 1 }, rotation: 0, transform: ccXY(W / 2, textY(tl, t) * H, W, H), flip: { vertical: false, horizontal: false }, alpha: 1 },
          renderIndex: 14000 + li, trackRenderIndex: 14000 + li,
        });
      }),
    });
  });

  // --- BGM with fade in/out + VOLUME KEYFRAMES that duck under captions (same envelope as the MP4)
  const bgmAbs = resolveBgmFile(tl, dir, workDir, total);
  let duckPoints = 0;
  if (bgmAbs) {
    const b = tl.tracks.bgm;
    const bp = await probeMedia(bgmAbs);
    const bName = `bgm${path.extname(bgmAbs) || '.wav'}`;
    const fadeId = uuidUpper();
    materials.audio_fades.push({ id: fadeId, type: 'audio_fade', fade_in_duration: toUs(b.fadeInSec ?? 0.6), fade_out_duration: toUs(b.fadeOutSec ?? 1.5), fade_type: 0 });
    const am = { id: uuidUpper(), type: 'music', name: bName, duration: toUs(bp.durationSec), path: `${DRAFT_PLACEHOLDER}/${copyRes(bgmAbs, bName)}`, category_name: 'local', check_flag: 1 };
    materials.audios.push(am);
    const bDur = Math.min(totalUs, toUs(bp.durationSec));
    if (bp.durationSec < total - 0.1) warnings.push(`File nhạc nền ngắn hơn video (${bp.durationSec}s < ${total}s): CapCut sẽ im lặng phần còn lại, hãy kéo dài/lặp nhạc trong CapCut.`);
    const normal = Number(b.volume ?? 0.16);
    const kfs = [];
    if (b.duckUnderVoice !== false) {
      const pts = duckEnvelope(bgmSpans(tl, total), total, normal, Number(b.duckVolume ?? 0.05)).filter((p) => toUs(p.t) <= bDur);
      duckPoints = pts.length;
      kfs.push({
        id: uuidUpper(), material_id: '', property_type: 'KFTypeVolume',
        keyframe_list: pts.map((p) => ({ id: uuidUpper(), curveType: 'Line', graphID: '', time_offset: toUs(p.t), values: [Number(p.v.toFixed(4))], left_control: { x: 0, y: 0 }, right_control: { x: 0, y: 0 } })),
      });
    }
    const seg = ccSegment({ materialId: am.id, srcStartUs: 0, srcDurUs: bDur, startUs: 0, durUs: bDur, volume: normal, extraRefs: [fadeId], keyframes: kfs, renderIndex: 0, trackRenderIndex: 3 });
    tracks.push({ id: uuidUpper(), type: 'audio', flag: 0, attribute: 0, name: CC_TRACK.bgm, segments: [seg] });
    counts.bgm = 1;
  }

  // --- Optional voice-over segments + sound effects (explainer template): tl.tracks.voice / tl.tracks.sfx = [{id, file, start, volume?}]
  for (const [key, trackName, mtype] of [['voice', 'Giọng đọc', 'extract_music'], ['sfx', 'Tiếng động', 'sound']]) {
    const items = Array.isArray(tl.tracks[key]) ? tl.tracks[key] : [];
    const segs = [];
    for (const it of items) {
      const abs = resolveIn(dir, it.file);
      if (!fs.existsSync(abs)) {
        warnings.push(`${trackName} ${it.id}: không thấy file ${it.file}.`);
        continue;
      }
      const ap = await probeMedia(abs);
      const nm = `${key}-${it.id}${path.extname(abs) || '.mp3'}`;
      const am2 = { id: uuidUpper(), type: mtype, name: nm, duration: toUs(ap.durationSec), path: `${DRAFT_PLACEHOLDER}/${copyRes(abs, nm)}`, category_name: 'local', check_flag: 1 };
      materials.audios.push(am2);
      const durUs = Math.min(toUs(ap.durationSec), Math.max(0, totalUs - toUs(it.start)));
      if (durUs <= 0) continue;
      segs.push(ccSegment({ materialId: am2.id, srcStartUs: 0, srcDurUs: durUs, startUs: toUs(it.start), durUs, volume: Number(it.volume ?? 1), renderIndex: 0, trackRenderIndex: 4 }));
    }
    if (segs.length) {
      tracks.push({ id: uuidUpper(), type: 'audio', flag: 0, attribute: 0, name: trackName, segments: segs });
      counts[key] = segs.length;
    }
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const draftId = uuidUpper();
  const draftName = String(flags.name || path.basename(absOut));
  const draftContent = {
    id: draftId, version: 360000, new_version: '187.0.0', name: draftName, duration: totalUs,
    create_time: nowSec, update_time: nowSec, fps,
    canvas_config: { ratio: tl.canvas.aspect || (H > W ? '9:16' : '16:9'), width: W, height: H, background: null },
    config: { maintrack_adsorb: true, subtitle_sync: true },
    tracks, materials, keyframes: { videos: [], audios: [], texts: [], stickers: [], filters: [], adjusts: [], handwrites: [], effects: [] },
  };
  const firstIn = spans[0].in;
  await runProc('ffmpeg', ['-y', '-ss', String(r3(firstIn + 0.2)), '-i', mainAbs, '-frames:v', '1', '-q:v', '3', '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`, path.join(absOut, 'draft_cover.jpg')]);
  fs.writeFileSync(path.join(absOut, 'draft_content.json'), JSON.stringify(draftContent), 'utf8');
  fs.writeFileSync(path.join(absOut, 'draft_meta_info.json'), JSON.stringify(makeDraftMeta({ draftId, draftName, totalDurUs: totalUs, fold: absOut, root: path.dirname(absOut) })), 'utf8');

  let installedCapCutDir = null;
  let backupDir = null;
  if (flags['install-capcut']) ({ installedCapCutDir, backupDir } = installCapCutProject(absOut, flags));
  return {
    ok: true, draftName, projectDir: absOut, installedCapCutDir, backupDir, durationSec: total,
    canvas: draftContent.canvas_config, trackNames: tracks.map((t) => t.name), counts, duckKeyframes: duckPoints, warnings,
  };
}

const _probeCache = new Map();
function probeSync(p) {
  // Synchronous ffprobe (small image/overlay files only) so lane loops stay simple.
  if (_probeCache.has(p)) return _probeCache.get(p);
  const r = spawnSync('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', p], { encoding: 'utf8', windowsHide: true });
  const raw = JSON.parse(r.stdout || '{}');
  const v = (raw.streams || []).find((s) => s.codec_type === 'video');
  const out = { durationSec: Number(raw.format?.duration || 0), video: { width: Number(v?.width || 1), height: Number(v?.height || 1) } };
  _probeCache.set(p, out);
  return out;
}

// ---------- deliver ----------
function buildEditGuide(tl, ctx) {
  const spans = clipSpans(tl);
  const total = timelineTotal(tl);
  const t = (s) => fmtTime(s);
  const esc = (s) => String(s).replace(/\|/g, '/').replace(/\r?\n/g, ' / ');
  const rows = [];
  spans.forEach((sp, i) => rows.push(`| Video chính | ${t(sp.start)} – ${t(sp.start + sp.dur)} | ${esc(tl.tracks.clips[i].label || tl.tracks.clips[i].id)} | Track "${CC_TRACK.main}", đoạn thứ ${i + 1} (kéo mép để cắt ngắn/dài) |`));
  tl.tracks.captions.forEach((c) => rows.push(`| Phụ đề ${c.id} | ${t(c.start)} – ${t(c.end)} | ${esc(c.text)} | Track "${CC_TRACK.captions}": bấm đúp vào dòng để sửa chữ |`));
  tl.tracks.texts.forEach((x) => rows.push(`| Chữ (${x.role}) ${x.id} | ${t(x.start)} – ${t(x.end)} | ${esc(x.text)} | Track "${CC_TRACK.texts}": bấm đúp để sửa chữ, kéo để đổi vị trí |`));
  if (ctx.logo) rows.push(`| Logo | cả video | ${path.basename(tl.brand.logo)} | Track "${CC_TRACK.logo}" |`);
  tl.tracks.graphics.forEach((g) => rows.push(`| Đồ họa ${g.id} (${g.preset || 'tuỳ chọn'}) | ${t(g.start)} – ${t(g.end)} | ${g.file ? path.basename(g.file) : '(chưa có file)'} | Track "${CC_TRACK.graphics}" |`));
  if (tl.tracks.bgm) {
    const b = tl.tracks.bgm;
    rows.push(`| Nhạc nền | cả video | ${b.file === 'auto-lofi' ? 'Lo-fi tự tạo' : path.basename(b.file)} (âm lượng ${b.volume}, hạ còn ${b.duckVolume} khi có người nói) | Track "${CC_TRACK.bgm}": chấm vàng (keyframe) là chỗ nhạc hạ/tăng |`);
  }
  return [
    `# Hướng dẫn sửa video: ${ctx.slug}`,
    '',
    `- Video đăng ngay: \`${ctx.slug}.mp4\` (${tl.canvas.width}x${tl.canvas.height}, ${total}s)`,
    `- Dự án CapCut: thư mục \`${ctx.slug}_CapCut/\` ${ctx.installed ? '(đã cài vào CapCut: mở CapCut là thấy)' : '(chưa cài vào CapCut — xem mục "Cài vào CapCut" bên dưới)'}`,
    '- Xem nhanh toàn bộ: `qa-sheet.png`. Caption đăng bài: `CAPTION.txt`.',
    '',
    '## Từng phần nằm ở đâu',
    '',
    '| Phần | Thời điểm | Nội dung | Sửa ở đâu trong CapCut |',
    '|---|---|---|---|',
    ...rows,
    '',
    '## Sửa nhanh không cần mở CapCut',
    'Nói với Claude, ví dụ: "câu 3 viết sai chữ trả góp", "đổi hook thành ...", "bỏ câu 5". Claude sẽ cho bạn xem thay đổi trước, bạn đồng ý thì làm lại cả video lẫn dự án CapCut (có file sao lưu `timeline.json.bak-...`).',
    '',
    '## Cài vào CapCut',
    ctx.installed
      ? 'Đã cài. Nếu muốn cài lại: tắt CapCut rồi nói với Claude "cài dự án vào CapCut".'
      : '**Tắt hẳn CapCut Desktop** rồi nói với Claude: "cài dự án vào CapCut" (Claude tự sao lưu bản cũ trước khi ghi). Hoặc mở thủ công thư mục `' + ctx.slug + '_CapCut/`.',
    '',
    '## Lưu ý',
    `- Font: dự án dùng "${tl.brand?.font || DEFAULT_FONT}". CapCut chỉ hiển thị font đã cài trên máy; nếu chưa cài thì CapCut tự thay font khác (chữ có thể khác bản MP4 một chút).`,
    '- Nhạc nền hạ nhỏ khi có người nói bằng keyframe âm lượng: nếu nghe nhạc không hạ trong CapCut, kiểm tra track Nhạc nền (xem mục dưới).',
    '- Bản MP4 là bản chuẩn để đăng; CapCut dùng để chỉnh chi tiết rồi xuất lại.',
    ...(ctx.warnings.length ? ['', '## Cảnh báo khi xuất', ...ctx.warnings.map((w) => `- ${w}`)] : []),
    '',
  ].join('\n');
}

async function cmdDeliver(pos, flags) {
  const tlSrc = flags.timeline || pos[0];
  if (!tlSrc || !flags['out-dir']) throw new Error('Usage: deliver --timeline <timeline.json> --out-dir <output/slug> [--name <slug>] [--install-capcut] [--approve]');
  const { tl, abs: tlAbs, dir: tlDir } = loadTimeline(tlSrc);
  assertApproved(tl, flags);
  const outDir = ensureDir(path.resolve(String(flags['out-dir'])));
  const slug = String(flags.name || tl.meta?.slug || path.basename(outDir)).replace(/[<>:"/\\|?*]+/g, '_');
  const mp4 = path.join(outDir, `${slug}.mp4`);
  const ccDir = path.join(outDir, `${slug}_CapCut`);
  // transient files (ASS, synthesized BGM) live in a temp dir: nothing needed by CapCut stays behind in the sale's folders
  const workDir = path.join(os.tmpdir(), 'standalone-video-edit', crypto.createHash('sha1').update(outDir).digest('hex').slice(0, 10));
  ensureDir(workDir);

  const r = await renderMp4(tlAbs, { out: mp4, qa: path.join(outDir, 'qa-sheet.png'), workDir, approve: true, onProgress: flags.onProgress ? (f) => flags.onProgress(f * 0.85) : undefined });
  flags.onProgress?.(0.86);
  fs.rmSync(ccDir, { recursive: true, force: true }); // regenerate the standalone folder (the installed CapCut copy is backed up on install)
  const cc = await capcutDraftFromTimeline([], { timeline: tlAbs, out: ccDir, name: slug, 'work-dir': workDir, approve: true });
  flags.onProgress?.(0.96);

  // CapCut safety (R008): never write into CapCut while it is running
  let installed = null;
  let installNote = null;
  if (flags['install-capcut']) {
    if (isCapCutOpen() && !flags['allow-capcut-open']) {
      installNote = 'CapCut Desktop đang mở nên CHƯA cài vào CapCut. Tắt CapCut rồi nói: "cài dự án vào CapCut".';
    } else installed = installCapCutProject(ccDir, flags);
  }

  // timeline.json copy (paths rebased to the output folder) = the file edit-timeline works on
  const tlOut = path.join(outDir, 'timeline.json');
  const copy = rebaseTimeline(tl, tlDir, outDir);
  copy.meta = { ...(tl.meta || {}), slug, delivered: true };
  if (path.resolve(tlAbs) === path.resolve(tlOut)) {
    // re-read: the browser editor may have saved edits while the render ran; only meta is ours to update
    const latest = JSON.parse(fs.readFileSync(tlOut, 'utf8'));
    fs.writeFileSync(tlOut, JSON.stringify({ ...latest, meta: { ...(latest.meta || {}), ...copy.meta } }, null, 2) + '\n', 'utf8');
  } else {
    fs.writeFileSync(tlOut, JSON.stringify(copy, null, 2) + '\n', 'utf8');
  }

  fs.rmSync(workDir, { recursive: true, force: true });
  const warnings = [...r.warnings, ...cc.warnings, ...(installNote ? [installNote] : [])];
  const logoOn = cc.counts.logo > 0;
  fs.writeFileSync(path.join(outDir, 'EDIT-GUIDE.md'), buildEditGuide(tl, { slug, installed: Boolean(installed), logo: logoOn, warnings }), 'utf8');
  if (tl.meta?.caption) fs.writeFileSync(path.join(outDir, 'CAPTION.txt'), tl.meta.caption + '\n', 'utf8');

  return {
    ok: true,
    outDir,
    mp4,
    qaSheet: r.qaSheet,
    capcutProject: ccDir,
    installedCapCutDir: installed?.installedCapCutDir || null,
    capcutBackupDir: installed?.backupDir || null,
    installSkipped: installNote,
    timeline: tlOut,
    editGuide: path.join(outDir, 'EDIT-GUIDE.md'),
    caption: tl.meta?.caption ? path.join(outDir, 'CAPTION.txt') : null,
    mp4DurationSec: r.probe.durationSec,
    capcutDurationSec: cc.durationSec,
    canvas: { width: r.probe.video.width, height: r.probe.video.height },
    capcutTracks: cc.trackNames,
    warnings,
  };
}

// ---------- edit-timeline ----------
function applyTimelineOp(tl, op, notes) {
  const fps = tl.canvas.fps || 30;
  const find = (list, id, what) => {
    const it = list.find((x) => x.id === id);
    if (!it) throw new Error(`Không thấy ${what} "${id}" trong timeline.`);
    return it;
  };
  switch (op.type) {
    case 'set-caption': {
      const c = find(tl.tracks.captions, op.id, 'dòng phụ đề');
      notes.push(`Phụ đề ${op.id}: "${c.text}" -> "${op.text}"`);
      c.text = String(op.text);
      return false;
    }
    case 'set-text': {
      const c = find(tl.tracks.texts, op.id, 'chữ trên màn hình');
      notes.push(`Chữ ${op.id}: "${c.text}" -> "${op.text}"`);
      c.text = String(op.text);
      return false;
    }
    case 'move-text': {
      const c = [...tl.tracks.texts, ...tl.tracks.captions, ...tl.tracks.graphics].find((x) => x.id === op.id);
      if (!c) throw new Error(`Không thấy mục "${op.id}" để dời.`);
      const s = op.start === undefined ? c.start : Number(op.start);
      const e = op.end === undefined ? c.end : Number(op.end);
      if (!(e > s)) throw new Error('move-text: end phải lớn hơn start.');
      notes.push(`Dời ${op.id}: ${c.start}-${c.end} -> ${s}-${e}`);
      c.start = r3(s);
      c.end = r3(e);
      return false;
    }
    case 'remove-clip': {
      const i = tl.tracks.clips.findIndex((x) => x.id === op.id);
      if (i < 0) throw new Error(`Không thấy clip "${op.id}".`);
      if (tl.tracks.clips.length === 1) throw new Error('Không thể bỏ clip cuối cùng.');
      notes.push(`Bỏ clip ${op.id} (${tl.tracks.clips[i].label})`);
      tl.tracks.clips.splice(i, 1);
      return true;
    }
    case 'trim-clip': {
      const c = find(tl.tracks.clips, op.id, 'clip');
      const inn = op.in === undefined ? c.in : Number(op.in);
      const outv = op.out === undefined ? c.out : Number(op.out);
      if (!(outv > inn)) throw new Error('trim-clip: out phải lớn hơn in.');
      const frames = Math.max(1, Math.round((outv - inn) * fps));
      notes.push(`Cắt clip ${op.id}: ${c.in}-${c.out} -> ${r3(inn)}-${r3(inn + frames / fps)}`);
      c.in = r3(inn);
      c.out = r3(inn + frames / fps);
      return true;
    }
    case 'move-clip': {
      const from = tl.tracks.clips.findIndex((x) => x.id === op.id);
      if (from < 0) throw new Error(`Không thấy clip "${op.id}".`);
      const to = Math.max(0, Math.min(tl.tracks.clips.length - 1, Math.round(Number(op.to))));
      if (!Number.isFinite(to)) throw new Error('move-clip: thiếu vị trí "to" (số thứ tự bắt đầu từ 0).');
      const [it] = tl.tracks.clips.splice(from, 1);
      tl.tracks.clips.splice(to, 0, it);
      notes.push(`Dời clip ${op.id} (${it.label || ''}) từ vị trí ${from + 1} sang ${to + 1}`);
      return true;
    }
    case 'set-bgm': {
      if (!tl.tracks.bgm) tl.tracks.bgm = { file: 'auto-lofi', volume: 0.16, duckUnderVoice: true, duckVolume: 0.05, fadeInSec: 0.6, fadeOutSec: 1.5 };
      for (const k of ['file', 'volume', 'duckVolume', 'duckUnderVoice', 'fadeInSec', 'fadeOutSec']) if (op[k] !== undefined) tl.tracks.bgm[k] = op[k];
      if (op.file === 'none') tl.tracks.bgm = null;
      notes.push(`Nhạc nền -> ${JSON.stringify(tl.tracks.bgm)}`);
      return false;
    }
    case 'toggle-logo': {
      tl.tracks.logo ||= { enabled: false, start: 0, end: null };
      tl.tracks.logo.enabled = op.enabled === undefined ? !tl.tracks.logo.enabled : Boolean(op.enabled);
      notes.push(`Logo: ${tl.tracks.logo.enabled ? 'bật' : 'tắt'}`);
      return false;
    }
    case 'remove-graphic': {
      const i = tl.tracks.graphics.findIndex((x) => x.id === op.id);
      if (i < 0) throw new Error(`Không thấy đồ họa "${op.id}".`);
      tl.tracks.graphics.splice(i, 1);
      notes.push(`Bỏ đồ họa ${op.id}`);
      return false;
    }
    default:
      throw new Error(`Thao tác không hỗ trợ: "${op.type}". Hỗ trợ: set-caption, set-text, remove-clip, trim-clip, move-clip, move-text, set-bgm, toggle-logo, remove-graphic.`);
  }
}

/** After clips changed, re-anchor captions/texts/graphics so every line stays attached to its spoken clip. */
function remapAfterClipEdit(tl, oldSpans, newSpans, { pinHook = false } = {}) {
  const byId = Object.fromEntries(newSpans.map((s) => [s.id, s]));
  const newTotal = timelineTotal(tl);
  const mapT = (t, isEnd) => {
    let idx = oldSpans.findIndex((sp) => (isEnd ? t > sp.start + 1e-9 && t <= sp.start + sp.dur + 1e-9 : t >= sp.start - 1e-9 && t < sp.start + sp.dur - 1e-9));
    if (idx < 0) idx = t <= 0 ? 0 : oldSpans.length - 1;
    const o = oldSpans[idx];
    const n = byId[o.id];
    if (!n) {
      for (let j = idx + 1; j < oldSpans.length; j++) if (byId[oldSpans[j].id]) return byId[oldSpans[j].id].start;
      return newTotal;
    }
    const within = t - o.start - (n.in - o.in);
    return n.start + Math.max(0, Math.min(n.dur, within));
  };
  const keep = (list, minDur) =>
    list
      .map((it) => {
        if (it.role === 'cta') {
          const dur = it.end - it.start;
          return { ...it, end: newTotal, start: r3(Math.max(0, newTotal - dur)) };
        }
        if (pinHook && it.role === 'hook') return { ...it, start: 0, end: r3(Math.min(newTotal, it.end - it.start)) };
        return { ...it, start: r3(mapT(it.start, false)), end: r3(mapT(it.end, true)) };
      })
      .filter((it) => it.end - it.start >= minDur);
  tl.tracks.captions = keep(tl.tracks.captions, 0.15);
  tl.tracks.texts = keep(tl.tracks.texts, 0.3);
  tl.tracks.graphics = keep(tl.tracks.graphics, 0.3);
}

/** Apply ops to an in-memory timeline (shared by edit-timeline and the browser editor): clip edits re-anchor captions/texts/graphics. */
function applyOps(tl, ops) {
  const oldSpans = clipSpans(tl);
  const notes = [];
  let clipsChanged = false;
  for (const op of ops) clipsChanged = applyTimelineOp(tl, op, notes) || clipsChanged;
  if (clipsChanged) remapAfterClipEdit(tl, oldSpans, clipSpans(tl), { pinHook: ops.some((o) => o.type === 'move-clip') });
  return { notes, clipsChanged };
}

async function cmdEditTimeline(pos, flags) {
  const tlPath = pos[0] || flags.timeline;
  if (!tlPath) throw new Error(`Usage: edit-timeline <timeline.json> --op '{"type":"set-caption","id":"s03","text":"..."}' [--ops-file ops.json] [--dry-run] [--no-render] [--out-dir <dir>] [--install-capcut]`);
  const { tl, abs, dir } = loadTimeline(tlPath);
  let ops = [];
  if (flags['ops-file']) ops = JSON.parse(fs.readFileSync(path.resolve(String(flags['ops-file'])), 'utf8'));
  else if (typeof flags.op === 'string') ops = JSON.parse(flags.op);
  ops = Array.isArray(ops) ? ops : [ops];
  if (!ops.length) throw new Error('Không có thao tác nào (--op hoặc --ops-file).');

  const { notes } = applyOps(tl, ops);
  const stray = validateTimeline(tl);
  if (stray.length) throw new Error(`Sau khi sửa timeline không hợp lệ: ${stray.slice(0, 4).join(' | ')}`);
  if (flags['dry-run']) return { ok: true, dryRun: true, changes: notes, newTotalSec: timelineTotal(tl) };

  const backup = backupTimelineFile(abs);
  fs.writeFileSync(abs, JSON.stringify(tl, null, 2) + '\n', 'utf8');

  const res = { ok: true, timeline: abs, backup, changes: notes, newTotalSec: timelineTotal(tl), rerendered: null };
  const outDir = flags['out-dir'] ? path.resolve(String(flags['out-dir'])) : tl.meta?.delivered ? dir : null;
  if (!flags['no-render'] && outDir) {
    res.rerendered = await cmdDeliver([], { timeline: abs, 'out-dir': outDir, approve: true, 'install-capcut': flags['install-capcut'], 'allow-capcut-open': flags['allow-capcut-open'] });
  } else if (!flags['no-render']) {
    res.note = 'Chưa biết thư mục xuất: chạy deliver --timeline <file> --out-dir <thư mục> để làm lại MP4 + CapCut (hoặc truyền --out-dir).';
  }
  return res;
}

async function cmdAutoEdit(pos, flags) {
  const input = pos[0];
  if (!input || !flags.out) throw new Error('Usage: auto-edit <video> --out <final.mp4> [--edl edl.json] [--srt subs.srt] [--bgm auto-lofi|bgm.mp3] [--aspect 9:16|16:9] [--approve]');
  const absIn = path.resolve(input);
  const absOut = path.resolve(flags.out);
  const workDir = ensureDir(path.join(path.dirname(absOut), '.standalone-work'));
  try {
    let edl;
    if (flags.edl && fs.existsSync(path.resolve(flags.edl))) {
      edl = JSON.parse(fs.readFileSync(path.resolve(flags.edl), 'utf8'));
    } else {
      edl = await detectSilences(absIn);
      fs.writeFileSync(path.join(workDir, 'edl.json'), JSON.stringify(edl, null, 2), 'utf8');
    }
    if (!flags.approve && edl.status !== 'approved') {
      throw new Error(`Approval Gate Blocked: EDL status is "${edl.status}". Review edl.json first, then pass --approve.`);
    }
    // auto-edit = make-timeline + render-mp4 (legacy blur-pad reframe + output-time SRT kept for compatibility)
    const p = await probeMedia(absIn);
    const aspect = String(flags.aspect || (p.video.height >= p.video.width ? '9:16' : '16:9'));
    const edlFile = path.join(workDir, 'edl.input.json');
    fs.writeFileSync(edlFile, JSON.stringify({ ...edl, status: 'approved' }), 'utf8');
    const tlFile = path.join(workDir, 'timeline.json');
    await cmdMakeTimeline([], {
      edl: edlFile, video: absIn, out: tlFile, aspect, fit: 'blur', approve: true,
      srt: flags.srt && fs.existsSync(path.resolve(flags.srt)) ? path.resolve(flags.srt) : undefined, 'srt-time': 'output',
      bgm: flags.bgm && flags.bgm !== 'auto-lofi' && fs.existsSync(path.resolve(flags.bgm)) ? path.resolve(flags.bgm) : 'auto-lofi',
    });
    const r = await renderMp4(tlFile, { out: absOut, workDir, approve: true });
    return { ok: true, output: absOut, qaSheet: r.qaSheet, probe: r.probe };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

// =====================================================================================
// LEARN-STYLE — measure a reference video's editing GRAMMAR (never its content: rule R005)
// =====================================================================================
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

async function detectSceneCuts(abs, seconds) {
  const { stderr } = await runProc(
    'ffmpeg',
    ['-hide_banner', '-t', String(seconds), '-i', abs, '-an', '-vf', "scale=320:-2,select='gt(scene,0.3)',showinfo", '-f', 'null', '-'],
    { allowNonZero: true }
  );
  const cuts = [];
  for (const m of stderr.matchAll(/pts_time:([0-9.]+)/g)) {
    const t = Number(m[1]);
    if (t > 0.2 && (!cuts.length || t - cuts[cuts.length - 1] >= 0.25)) cuts.push(r3(t));
  }
  return cuts;
}

/** Small grayscale frames (w x h) sampled evenly, as one raw buffer. */
function sampleGrayFrames(abs, seconds, count, w = 120, h = 240) {
  const r = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-loglevel', 'error', '-t', String(seconds), '-i', abs, '-an', '-vf', `fps=${(count / Math.max(1, seconds)).toFixed(4)},scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
    { maxBuffer: 1 << 28, windowsHide: true }
  );
  if (r.status !== 0 || !r.stdout) return { buf: Buffer.alloc(0), frames: 0, w, h };
  return { buf: r.stdout, frames: Math.floor(r.stdout.length / (w * h)), w, h };
}

/**
 * Rough text-zone guess: caption/title strokes create dense horizontal edges in a band that stays put,
 * so look for the horizontal band with the highest average edge energy across the sampled frames.
 * Returns null when nothing stands out. This is an estimate, not OCR.
 */
function estimateTextZone({ buf, frames, w, h }) {
  if (!frames) return null;
  const bandH = 10;
  const nb = Math.floor(h / bandH);
  const E = new Array(nb).fill(0);
  for (let f = 0; f < frames; f++) {
    for (let y = 0; y < nb * bandH; y++) {
      const o = f * w * h + y * w;
      let e = 0;
      for (let x = 0; x < w - 1; x++) e += Math.abs(buf[o + x + 1] - buf[o + x]);
      E[Math.floor(y / bandH)] += e / (w - 1) / bandH / frames;
    }
  }
  const inner = E.slice(1, nb - 1);
  const sorted = [...inner].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const max = sorted[sorted.length - 1];
  if (!(max > 3 && max > median * 1.5)) return null;
  const thr = median + 0.6 * (max - median);
  const peak = E.indexOf(max, 1);
  let a = peak;
  let b = peak;
  while (a - 1 >= 1 && E[a - 1] >= thr) a--;
  while (b + 1 <= nb - 2 && E[b + 1] >= thr) b++;
  const yStart = r3((a * bandH) / h);
  const yEnd = r3(((b + 1) * bandH) / h);
  const ratio = r3(max / Math.max(0.01, median));
  return { yStart, yEnd, centerY: r3((yStart + yEnd) / 2), heightFrac: r3(yEnd - yStart), contrastRatio: ratio, confidence: ratio >= 2.2 ? 'trung bình' : 'thấp' };
}

async function learnStyle(input, { outJson, keepDownload = false, maxSeconds = 180, onStage = null } = {}) {
  if (!input) throw new Error('Usage: learn-style <URL hoặc file.mp4> --out work/style.json [--keep-download]');
  const stage = (s) => onStage && onStage(s);
  const outAbs = path.resolve(outJson || 'work/style.json');
  const outDir = ensureDir(path.dirname(outAbs));
  const isUrl = /^https?:\/\//i.test(String(input));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-style-'));
  let mediaAbs;
  let keptDownload = null;
  try {
    if (isUrl) {
      const yt = findBin('yt-dlp');
      if (!yt) {
        throw new Error('Máy chưa có yt-dlp nên không tải được video từ link. Cách 1: tự tải video mẫu về máy (file .mp4) rồi chạy lại với đường dẫn file. Cách 2: cài yt-dlp (Windows: winget install yt-dlp.yt-dlp) rồi thử lại.');
      }
      stage('Đang tải video mẫu (chất lượng thấp, tối đa 720p)');
      // lowest sensible quality (<= 720p) into a temp folder; deleted after the analysis unless --keep-download
      await runProc(yt, ['--no-playlist', '--no-warnings', '-f', 'bv*[height<=720]+ba/b[height<=720]/b', '--merge-output-format', 'mp4', '-o', path.join(tmp, 'ref.%(ext)s'), '--', String(input)]);
      const got = fs.readdirSync(tmp).find((f) => f.startsWith('ref.'));
      if (!got) throw new Error('yt-dlp chạy xong nhưng không thấy file tải về.');
      mediaAbs = path.join(tmp, got);
    } else {
      mediaAbs = path.resolve(String(input));
      if (!fs.existsSync(mediaAbs)) throw new Error(`Không thấy file video mẫu: ${mediaAbs}`);
    }
    const pr = await probeMedia(mediaAbs);
    if (!pr.video) throw new Error('File này không có hình (không phải video).');
    const analysed = Math.min(pr.durationSec, maxSeconds);

    // 1. shots
    stage('Đang đo nhịp cắt cảnh');
    const cuts = await detectSceneCuts(mediaAbs, analysed);
    const edges = [0, ...cuts, analysed];
    const lens = edges.slice(1).map((e, i) => e - edges[i]).filter((l) => l > 0.05);
    const avg = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length);
    const pacingLabel = avg < 1.8 ? 'nhanh' : avg < 3.5 ? 'vừa' : 'chậm';
    const scenes = {
      count: lens.length,
      avgSec: r3(avg),
      minSec: r3(Math.min(...lens)),
      maxSec: r3(Math.max(...lens)),
      cutsPer10s: r3((cuts.length / analysed) * 10),
      boundaries: cuts,
    };

    // 2. text zone (rough)
    stage('Đang ước lượng vị trí vùng chữ');
    const textZone = estimateTextZone(sampleGrayFrames(mediaAbs, analysed, 12));

    // 3. loudness + background music guess
    stage('Đang đo âm thanh');
    const audio = { present: Boolean(pr.audio), integratedLufs: null, truePeakDbtp: null, backgroundMusic: 'không rõ', confidence: 'thấp' };
    if (pr.audio) {
      const lp = await probeMedia(mediaAbs, { loudness: true });
      audio.integratedLufs = lp.loudness?.integratedLufs ?? null;
      audio.truePeakDbtp = lp.loudness?.truePeakDbtp ?? null;
      const { stderr } = await runProc('ffmpeg', ['-hide_banner', '-t', String(analysed), '-i', mediaAbs, '-vn', '-af', 'silencedetect=noise=-42dB:d=0.25', '-f', 'null', '-'], { allowNonZero: true });
      let silent = 0;
      for (const m of stderr.matchAll(/silence_duration:\s*([0-9.]+)/g)) silent += Number(m[1]);
      const frac = silent / Math.max(1, analysed);
      audio.silentFraction = r3(frac);
      // continuous sound floor under the speech = likely music/noise bed; many near-silent gaps = likely none
      audio.backgroundMusic = frac < 0.03 ? 'có thể có' : 'ít khả năng';
    }

    // 4. contact sheet
    stage('Đang tạo ảnh các cảnh tiêu biểu');
    const sheet = path.join(outDir, 'style-sheet.png');
    await runProc('ffmpeg', ['-y', '-t', String(analysed), '-i', mediaAbs, '-frames:v', '1', '-vf', `fps=${Math.max(0.05, 6 / Math.max(0.5, analysed)).toFixed(4)},scale=320:-2,tile=3x2:padding=6:margin=6`, sheet]);

    // 5. what make-timeline / rough-cut can apply
    const tall = pr.video.height >= pr.video.width;
    const apply = { silencePadSec: pacingLabel === 'nhanh' ? 0.08 : pacingLabel === 'vừa' ? 0.12 : 0.16 };
    if (textZone && textZone.confidence === 'trung bình') {
      if (textZone.centerY >= 0.5) {
        apply.captionY = r3(clampN(textZone.centerY, 0.55, tall ? POS_Y.tall.bottom : POS_Y.wide.bottom));
        apply.captionScale = r3(clampN(textZone.heightFrac / 0.1, 0.85, 1.25));
      } else apply.hookPosition = textZone.centerY < 0.2 ? 'top' : 'upper';
    }
    const style = {
      version: 1,
      createdAt: new Date().toISOString(),
      source: { kind: isUrl ? 'url' : 'file', ref: isUrl ? String(input) : path.basename(mediaAbs) },
      video: { durationSec: pr.durationSec, analysedSec: r3(analysed), width: pr.video.width, height: pr.video.height, fps: pr.video.fps, aspect: tall ? '9:16' : pr.video.width === pr.video.height ? '1:1' : '16:9' },
      scenes,
      pacing: { label: pacingLabel, silencePadSec: apply.silencePadSec },
      textZone,
      audio,
      apply,
      notes: [
        'Chỉ đo cách dựng (nhịp cắt, vị trí chữ, âm lượng), KHÔNG lấy nội dung hay thương hiệu của video mẫu.',
        'Vị trí vùng chữ là ước lượng thô từ cạnh ảnh, không phải đọc chữ; chỉ áp dụng khi độ tin cậy là "trung bình".',
        'Nhạc nền chỉ là phỏng đoán từ mức nền âm thanh.',
        ...(pr.durationSec > maxSeconds ? [`Video dài ${pr.durationSec}s: chỉ phân tích ${maxSeconds}s đầu.`] : []),
      ],
    };
    fs.writeFileSync(outAbs, JSON.stringify(style, null, 2) + '\n', 'utf8');
    const md = [
      '# Phong cách học từ video mẫu',
      '',
      `- Nguồn: ${style.source.ref} (chỉ đo cách dựng, không chép nội dung)`,
      `- Khung hình: ${style.video.width}x${style.video.height} (${style.video.aspect}), dài ${style.video.durationSec}s${pr.durationSec > maxSeconds ? ` (phân tích ${maxSeconds}s đầu)` : ''}`,
      '',
      '## Nhịp dựng',
      `- Số cảnh: **${scenes.count}** · độ dài trung bình ${scenes.avgSec}s (ngắn nhất ${scenes.minSec}s, dài nhất ${scenes.maxSec}s)`,
      `- Khoảng **${scenes.cutsPer10s} lần cắt mỗi 10 giây** -> nhịp **${pacingLabel}**`,
      `- Khoảng đệm khi cắt khoảng lặng nên dùng: ${apply.silencePadSec}s`,
      '',
      '## Vùng chữ (ước lượng thô)',
      textZone
        ? `- Chữ nằm quanh ${Math.round(textZone.centerY * 100)}% chiều cao khung (từ ${Math.round(textZone.yStart * 100)}% đến ${Math.round(textZone.yEnd * 100)}%). Độ tin cậy: **${textZone.confidence}**.`
        : '- Không phát hiện vùng chữ nổi bật (hoặc video mẫu không có chữ).',
      '',
      '## Âm thanh',
      audio.present
        ? `- Độ to trung bình: ${audio.integratedLufs ?? 'không đo được'} LUFS (chuẩn đăng mạng xã hội thường quanh -14 LUFS)\n- Nhạc nền: ${audio.backgroundMusic} (độ tin cậy thấp)`
        : '- Video mẫu không có âm thanh.',
      '',
      '## Áp dụng vào video của bạn',
      `- \`make-timeline ... --style ${path.basename(outAbs)}\` đặt vị trí/cỡ phụ đề và vị trí hook theo mẫu (chỉ khi độ tin cậy vùng chữ là "trung bình").`,
      `- \`rough-cut ... --style ${path.basename(outAbs)}\` chọn khoảng đệm khi cắt khoảng lặng theo nhịp mẫu.`,
      '- Trong trình sửa trên trình duyệt: nút "Học phong cách từ link" rồi "Áp vào video này" (có thể hoàn tác).',
      '',
      '## Giới hạn',
      ...style.notes.map((n) => `- ${n}`),
      '',
      'Ảnh các cảnh tiêu biểu: `style-sheet.png`',
      '',
    ].join('\n');
    const mdPath = path.join(outDir, 'STYLE.md');
    fs.writeFileSync(mdPath, md, 'utf8');
    if (isUrl && keepDownload) {
      keptDownload = path.join(outDir, `reference${path.extname(mediaAbs)}`);
      fs.copyFileSync(mediaAbs, keptDownload);
    }
    return { ok: true, styleJson: outAbs, styleMd: mdPath, styleSheet: sheet, keptDownload, style };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true }); // the downloaded reference never stays on disk unless --keep-download
  }
}

async function cmdLearnStyle(pos, flags) {
  return learnStyle(pos[0] || flags.url || flags.video, { outJson: flags.out || path.join('work', 'style.json'), keepDownload: Boolean(flags['keep-download']) });
}

// =====================================================================================
// BROWSER EDITOR (open-editor): localhost-only HTTP server around timeline.json
//   UI lives in ../editor/ (plain HTML/CSS/JS, no build step) next to this scripts/ folder
// =====================================================================================
const EDITOR_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'editor');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.flac': 'audio/flac',
};
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;

/** True when `target` really lives inside `dir` (symlinks resolved). */
function realInside(dir, target) {
  try {
    const rel = path.relative(fs.realpathSync(dir), fs.realpathSync(target));
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  } catch {
    return false;
  }
}

function scanAudioFiles(dir, depth = 3, out = []) {
  if (depth < 0 || out.length >= 200) return out;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'Resources') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) scanAudioFiles(p, depth - 1, out);
    else if (AUDIO_EXT.test(e.name)) out.push(p);
  }
  return out;
}

function openInOs(target) {
  try {
    if (process.platform === 'win32') {
      // `cmd /c start "" <url>` (verbatim so the empty title survives); folders open in Explorer
      if (/^https?:\/\//i.test(target)) spawn('cmd', ['/c', 'start', '""', target], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref();
      else spawn('explorer.exe', [target], { detached: true, stdio: 'ignore' }).unref();
    } else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [target], { detached: true, stdio: 'ignore' }).unref();
  } catch {}
}

function createEditorServer(tlArg, { token = crypto.randomBytes(16).toString('hex') } = {}) {
  const tlAbs = path.resolve(String(tlArg || ''));
  const tlDir = path.dirname(tlAbs);
  const jobs = new Map();
  let activeJob = null;
  let boundPort = 0;
  const probeCache = new Map();

  const readRaw = () => withTimelineDefaults(JSON.parse(fs.readFileSync(tlAbs, 'utf8')));
  const cachedProbe = async (abs) => {
    const st = fs.statSync(abs);
    const key = `${abs}|${st.size}|${st.mtimeMs}`;
    if (!probeCache.has(key)) probeCache.set(key, await probeMedia(abs));
    return probeCache.get(key);
  };
  const slugOf = (tl) => {
    let s = tl.meta?.slug;
    if (!s) s = path.basename(tlDir).toLowerCase() === 'work' ? path.basename(path.dirname(tlDir)) : path.basename(tlDir);
    return String(s).replace(/[<>:"/\\|?*]+/g, '_') || 'video';
  };
  const outDirOf = (tl) => {
    if (tl.meta?.delivered) return tlDir;
    const base = path.basename(tlDir).toLowerCase() === 'work' ? path.dirname(tlDir) : tlDir;
    return path.join(base, 'output', slugOf(tl));
  };
  const mediaTable = (tl) => {
    const t = {};
    if (tl.sources?.main) t.main = resolveIn(tlDir, tl.sources.main);
    if (tl.sources?.cam2) t.cam2 = resolveIn(tlDir, tl.sources.cam2);
    const bf = tl.tracks?.bgm?.file;
    if (bf && !['auto-lofi', 'none'].includes(bf)) t.bgm = resolveIn(tlDir, bf);
    if (tl.brand?.logo) t.logo = resolveIn(tlDir, tl.brand.logo);
    for (const g of tl.tracks?.graphics || []) if (g.file) t[`gfx/${g.id}`] = resolveIn(tlDir, g.file);
    return t;
  };

  // ---------- HTTP helpers ----------
  const sendJson = (res, code, obj) => {
    const b = Buffer.from(JSON.stringify(obj));
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store' });
    res.end(b);
  };
  const fail = (res, code, error, extra = {}) => sendJson(res, code, { ok: false, error, ...extra });
  const readBody = (req, limit = 8 * 1024 * 1024) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      let n = 0;
      req.on('data', (c) => {
        n += c.length;
        if (n > limit) {
          reject(Object.assign(new Error('Dữ liệu gửi lên quá lớn.'), { status: 413 }));
          req.destroy();
        } else chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  const readJson = async (req) => {
    const b = await readBody(req);
    if (!b.length) return {};
    try {
      return JSON.parse(b.toString('utf8'));
    } catch {
      throw Object.assign(new Error('Nội dung gửi lên không phải JSON hợp lệ.'), { status: 400 });
    }
  };

  /** File streaming with HTTP Range (206) so <video> can seek. */
  const serveFile = (req, res, abs) => {
    let st;
    try {
      st = fs.statSync(abs);
      if (!st.isFile()) throw new Error('not a file');
    } catch {
      return fail(res, 404, 'Không thấy file.');
    }
    const type = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
    const size = st.size;
    const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
    let start = 0;
    let end = size - 1;
    let code = 200;
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (!m || (m[1] === '' && m[2] === '')) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      if (m[1] === '') {
        start = Math.max(0, size - Number(m[2]));
      } else {
        start = Number(m[1]);
        if (m[2] !== '') end = Math.min(end, Number(m[2]));
      }
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      code = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    }
    headers['Content-Length'] = size === 0 ? 0 : end - start + 1;
    res.writeHead(code, headers);
    if (req.method === 'HEAD' || size === 0) return res.end();
    const stream = fs.createReadStream(abs, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  };

  // ---------- jobs ----------
  const startJob = (kind, fn) => {
    if (activeJob && activeJob.status === 'running') throw Object.assign(new Error('Đang có một việc khác chạy. Đợi xong rồi thử lại.'), { status: 409 });
    const job = { id: crypto.randomBytes(6).toString('hex'), kind, status: 'running', progress: 0, stage: 'Đang bắt đầu', result: null, error: null, startedAt: Date.now() };
    jobs.set(job.id, job);
    activeJob = job;
    (async () => {
      try {
        job.result = await fn(job);
        job.progress = 1;
        job.stage = 'Xong';
        job.status = 'done';
      } catch (e) {
        job.status = 'error';
        job.error = e.message || String(e);
      } finally {
        job.finishedAt = Date.now();
      }
    })();
    return job;
  };

  const needApproval = (tl, body) => tl.status !== 'approved' && !body.approve;

  // ---------- API ----------
  async function buildInfo() {
    const tl = readRaw();
    const table = mediaTable(tl);
    const media = {};
    for (const [key, abs] of Object.entries(table)) {
      if (!fs.existsSync(abs)) {
        media[key] = { missing: true, file: abs };
        continue;
      }
      let pr = null;
      try {
        pr = await cachedProbe(abs);
      } catch {}
      media[key] = {
        url: `/media/${key}`,
        file: abs,
        durationSec: pr?.durationSec ?? null,
        width: pr?.video?.width ?? null,
        height: pr?.video?.height ?? null,
        hasAudio: Boolean(pr?.audio),
        hasVideo: Boolean(pr?.video),
        kind: /\.(png|jpe?g|webp)$/i.test(abs) ? 'image' : pr?.video ? 'video' : AUDIO_EXT.test(abs) ? 'audio' : 'other',
      };
    }
    const roles = {};
    for (const r of ['caption', ...TEXT_ROLES]) roles[r] = roleStyle(tl, r);
    let logo = null;
    if (media.logo?.width) logo = logoPlacement(tl, media.logo.width, media.logo.height);
    const outDir = outDirOf(tl);
    const slug = slugOf(tl);
    const doctor = { capcutOpen: isCapCutOpen(), ytDlp: Boolean(findBin('yt-dlp')) };
    return {
      ok: true,
      slug,
      timelinePath: tlAbs,
      timelineDir: tlDir,
      outDir,
      delivered: fs.existsSync(path.join(outDir, `${slug}.mp4`)),
      capcutProject: fs.existsSync(path.join(outDir, `${slug}_CapCut`, 'draft_content.json')) ? path.join(outDir, `${slug}_CapCut`) : null,
      media,
      metrics: { posY: POS_Y, roles, logo, defaultAccent: DEFAULT_ACCENT, textRoles: TEXT_ROLES },
      audioFiles: scanAudioFiles(tlDir).map((p) => slash(path.relative(tlDir, p))),
      ...doctor,
    };
  }

  async function putTimeline(body) {
    withTimelineDefaults(body);
    const errs = validateTimeline(body);
    if (!errs.length) {
      // clips must stay inside the source file
      try {
        const mainAbs = resolveIn(tlDir, body.sources.main);
        if (fs.existsSync(mainAbs)) {
          const pr = await cachedProbe(mainAbs);
          for (const k of body.tracks.clips) if (k.out > pr.durationSec + 0.1) errs.push(`Clip ${k.id}: vượt quá độ dài file gốc (${pr.durationSec}s).`);
        }
      } catch {}
    }
    if (errs.length) return { code: 400, body: { ok: false, error: 'Timeline không hợp lệ, chưa lưu.', errors: errs } };
    const backup = fs.existsSync(tlAbs) ? backupTimelineFile(tlAbs) : null;
    const tmp = `${tlAbs}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(body, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, tlAbs);
    return { code: 200, body: { ok: true, backup, totalSec: timelineTotal(body), savedAt: Date.now() } };
  }

  function startRender(body) {
    const tl = readRaw();
    if (needApproval(tl, body)) {
      return { code: 409, body: { ok: false, needApproval: true, error: `Bản này đang ở trạng thái "${tl.status}", chưa được duyệt. Xác nhận để vẫn xuất.` } };
    }
    const outDir = outDirOf(tl);
    const slug = slugOf(tl);
    const work = path.join(os.tmpdir(), 'standalone-video-edit', `editor-${crypto.createHash('sha1').update(tlAbs).digest('hex').slice(0, 10)}`);
    let range = null;
    if (body.range) {
      const from = Number(body.range.start ?? body.range.from);
      const to = Number(body.range.end ?? body.range.to);
      const total = timelineTotal(tl);
      if (!Number.isFinite(from) || !Number.isFinite(to) || !(to > from) || from < 0 || to > total + 0.05) {
        return { code: 400, body: { ok: false, error: `Khoảng xuất không hợp lệ (video dài ${total}s).` } };
      }
      range = { from, to: Math.min(to, total) };
    }
    const job = startJob(range ? 'render-range' : 'render', async (j) => {
      ensureDir(work);
      try {
        if (range) {
          j.stage = 'Đang xuất đoạn đã chọn';
          const out = path.join(ensureDir(path.join(outDir, 'doan')), `${slug}_doan_${r3(range.from)}-${r3(range.to)}s.mp4`);
          const r = await renderMp4(tlAbs, { out, qa: path.join(work, 'qa-part.png'), workDir: work, approve: true, range, onProgress: (f) => (j.progress = f) });
          return { output: out, durationSec: r.probe.durationSec, width: r.probe.video?.width, height: r.probe.video?.height, folder: path.dirname(out), warnings: r.warnings };
        }
        j.stage = 'Đang xuất video + dự án CapCut';
        const d = await cmdDeliver([], { timeline: tlAbs, 'out-dir': outDir, approve: true, onProgress: (f) => (j.progress = f) });
        return { output: d.mp4, durationSec: d.mp4DurationSec, capcutProject: d.capcutProject, editGuide: d.editGuide, folder: d.outDir, warnings: d.warnings };
      } finally {
        fs.rmSync(work, { recursive: true, force: true });
      }
    });
    return { code: 202, body: { ok: true, jobId: job.id, outDir } };
  }

  function installCapCut(body) {
    const tl = readRaw();
    const cc = path.join(outDirOf(tl), `${slugOf(tl)}_CapCut`);
    if (!fs.existsSync(path.join(cc, 'draft_content.json'))) return { code: 400, body: { ok: false, error: 'Chưa có dự án CapCut. Bấm "Xuất video" trước, rồi mới cài vào CapCut.' } };
    if (body.confirm !== true) return { code: 400, body: { ok: false, error: 'Cần xác nhận (confirm: true) trước khi ghi vào CapCut.' } };
    if (isCapCutOpen()) return { code: 409, body: { ok: false, capcutOpen: true, error: 'CapCut đang mở. Hãy tắt hẳn CapCut rồi bấm lại (để không hỏng file dự án).' } };
    const r = installCapCutProject(cc, {});
    return { code: 200, body: { ok: true, ...r } };
  }

  function startLearnStyle(body) {
    const outJson = path.join(tlDir, 'style', 'style.json');
    let input = '';
    if (typeof body.url === 'string' && body.url.trim()) {
      input = body.url.trim();
      if (!/^https?:\/\/[^\s]+$/i.test(input)) return { code: 400, body: { ok: false, error: 'Link phải bắt đầu bằng http:// hoặc https://' } };
    } else if (typeof body.file === 'string' && body.file.trim()) {
      input = path.resolve(tlDir, body.file.trim());
      if (!realInside(tlDir, input)) return { code: 403, body: { ok: false, error: 'Chỉ đọc được file nằm trong thư mục của video này.' } };
    } else return { code: 400, body: { ok: false, error: 'Cần link (url) hoặc tên file video mẫu.' } };
    const job = startJob('learn-style', async (j) => {
      const r = await learnStyle(input, { outJson, onStage: (s) => ((j.stage = s), (j.progress = Math.min(0.9, j.progress + 0.15))) });
      return { style: r.style, styleJson: r.styleJson, styleMd: r.styleMd, styleSheet: r.styleSheet };
    });
    return { code: 202, body: { ok: true, jobId: job.id } };
  }

  // ---------- routing ----------
  const hostOk = (req) => {
    const h = String(req.headers.host || '').toLowerCase();
    return h === `127.0.0.1:${boundPort}` || h === `localhost:${boundPort}`;
  };
  const originOk = (req) => {
    const o = req.headers.origin;
    return !o || o === `http://127.0.0.1:${boundPort}` || o === `http://localhost:${boundPort}`;
  };

  async function route(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const rawPath = String(req.url || '/').split('?')[0].split('#')[0];
    const method = req.method || 'GET';
    if (!hostOk(req)) return fail(res, 403, 'Host không hợp lệ.');
    const readOnly = method === 'GET' || method === 'HEAD';
    if (!readOnly) {
      if (!originOk(req)) return fail(res, 403, 'Nguồn gửi yêu cầu không hợp lệ.');
      if (req.headers['x-editor-token'] !== token) return fail(res, 403, 'Thiếu hoặc sai mã phiên (x-editor-token). Mở lại trang trình sửa.');
    }

    // static editor files
    if (readOnly && (rawPath === '/' || rawPath === '/index.html')) {
      let html;
      try {
        html = fs.readFileSync(path.join(EDITOR_DIR, 'index.html'), 'utf8');
      } catch {
        return fail(res, 500, `Không thấy giao diện trình sửa tại ${EDITOR_DIR}. Cần chép cả thư mục "editor" cùng với "scripts" của skill.`);
      }
      const b = Buffer.from(html.replace('__EDITOR_TOKEN__', token), 'utf8');
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Content-Length': b.length, 'Cache-Control': 'no-store' });
      return res.end(method === 'HEAD' ? undefined : b);
    }
    if (readOnly && /^\/[A-Za-z0-9_.-]+\.(css|js|svg|png)$/.test(rawPath) && !rawPath.includes('..')) {
      const f = path.join(EDITOR_DIR, rawPath.slice(1));
      if (fs.existsSync(f)) return serveFile(req, res, f);
      return fail(res, 404, 'Không thấy file.');
    }

    // media
    if (readOnly && rawPath.startsWith('/media/')) {
      const segs = rawPath.slice('/media/'.length).split('/').map((s) => {
        try {
          return decodeURIComponent(s);
        } catch {
          return null;
        }
      });
      if (segs.some((s) => s === null || s === '' || s === '..' || s === '.' || /[\\/:\0]/.test(s) || /^[a-zA-Z]:/.test(s))) return fail(res, 403, 'Đường dẫn không được phép.');
      const tl = readRaw();
      if (segs[0] === 'file') {
        // any file inside the timeline's own folder (e.g. music candidates)
        const abs = path.resolve(tlDir, ...segs.slice(1));
        if (segs.length < 2 || !realInside(tlDir, abs)) return fail(res, segs.length < 2 ? 404 : 403, 'File nằm ngoài thư mục của video.');
        return serveFile(req, res, abs);
      }
      const key = segs.join('/');
      if (key === 'bgm' && tl.tracks.bgm?.file === 'auto-lofi') {
        const cache = path.join(os.tmpdir(), 'standalone-video-edit', 'editor-auto-lofi-30s.wav');
        if (!fs.existsSync(cache)) synthesizeWarmLofiWav(cache, 30);
        return serveFile(req, res, cache);
      }
      const abs = mediaTable(tl)[key];
      if (!abs) return fail(res, 404, 'Timeline không dùng file này.');
      return serveFile(req, res, abs);
    }

    // API
    if (rawPath === '/api/timeline' && method === 'GET') {
      try {
        return sendJson(res, 200, readRaw());
      } catch (e) {
        return fail(res, 500, `Không đọc được timeline.json: ${e.message}`);
      }
    }
    if (rawPath === '/api/timeline' && method === 'PUT') {
      const r = await putTimeline(await readJson(req));
      return sendJson(res, r.code, r.body);
    }
    if (rawPath === '/api/info' && method === 'GET') return sendJson(res, 200, await buildInfo());
    if (rawPath === '/api/ops' && method === 'POST') {
      // pure function: apply edit-timeline ops to the timeline sent (or the one on disk) and return the result; nothing is written
      const body = await readJson(req);
      const ops = Array.isArray(body.ops) ? body.ops : body.op ? [body.op] : [];
      if (!ops.length) return fail(res, 400, 'Không có thao tác nào.');
      const tl = withTimelineDefaults(JSON.parse(JSON.stringify(body.timeline || readRaw())));
      try {
        const { notes } = applyOps(tl, ops);
        const errs = validateTimeline(tl);
        if (errs.length) return fail(res, 400, `Sau khi sửa timeline không hợp lệ: ${errs.slice(0, 4).join(' | ')}`);
        return sendJson(res, 200, { ok: true, timeline: tl, notes, totalSec: timelineTotal(tl) });
      } catch (e) {
        return fail(res, 400, e.message);
      }
    }
    if (rawPath === '/api/render' && method === 'POST') {
      const r = startRender(await readJson(req));
      return sendJson(res, r.code, r.body);
    }
    if (rawPath.startsWith('/api/jobs/') && method === 'GET') {
      const job = jobs.get(rawPath.slice('/api/jobs/'.length));
      if (!job) return fail(res, 404, 'Không thấy việc này.');
      return sendJson(res, 200, { ok: true, ...job });
    }
    if (rawPath === '/api/install-capcut' && method === 'POST') {
      const r = installCapCut(await readJson(req));
      return sendJson(res, r.code, r.body);
    }
    if (rawPath === '/api/learn-style' && method === 'POST') {
      const r = startLearnStyle(await readJson(req));
      return sendJson(res, r.code, r.body);
    }
    if (rawPath === '/api/open-folder' && method === 'POST') {
      const body = await readJson(req);
      const tl = readRaw();
      const target = path.resolve(String(body.path || ''));
      if (!fs.existsSync(target) || !(realInside(tlDir, target) || realInside(outDirOf(tl), target))) return fail(res, 403, 'Chỉ mở được thư mục của video này.');
      openInOs(fs.statSync(target).isDirectory() ? target : path.dirname(target));
      return sendJson(res, 200, { ok: true });
    }
    if (rawPath === '/api/shutdown' && method === 'POST') {
      sendJson(res, 200, { ok: true });
      setTimeout(() => process.exit(0), 150);
      return;
    }
    return fail(res, 404, 'Không có đường dẫn này.');
  }

  const server = http.createServer((req, res) => {
    route(req, res).catch((e) => {
      if (!res.headersSent) fail(res, e.status || 500, e.message || String(e));
      else res.destroy();
    });
  });

  return {
    server,
    token,
    listen(port, { fallbackRandom = false } = {}) {
      return new Promise((resolve, reject) => {
        const tryListen = (p, canFallback) => {
          const onError = (err) => {
            server.removeListener('listening', onListen);
            if (err.code === 'EADDRINUSE' && canFallback) tryListen(0, false);
            else reject(err.code === 'EADDRINUSE' ? new Error(`Cổng ${p} đang bận. Thử --port 0 để tự chọn cổng khác.`) : err);
          };
          const onListen = () => {
            server.removeListener('error', onError);
            boundPort = server.address().port;
            resolve({ port: boundPort, url: `http://127.0.0.1:${boundPort}/` });
          };
          server.once('error', onError);
          server.once('listening', onListen);
          server.listen(p, '127.0.0.1'); // loopback only: never exposed to the network
        };
        tryListen(port, fallbackRandom);
      });
    },
  };
}

async function cmdOpenEditor(pos, flags) {
  if (typeof flags['no-open'] === 'string') {
    pos.unshift(flags['no-open']); // `--no-open <file>`: parseArgs took the file as the flag value
    flags['no-open'] = true;
  }
  const tlPath = pos[0] || flags.timeline;
  if (!tlPath) throw new Error('Usage: open-editor <timeline.json> [--port 3457|0] [--no-open]');
  const { abs } = loadTimeline(tlPath); // fail early (and clearly) when the timeline is invalid
  const explicit = flags.port !== undefined && flags.port !== true;
  const wanted = explicit ? Number(flags.port) : 3457;
  if (!Number.isInteger(wanted) || wanted < 0 || wanted > 65535) throw new Error('--port phải là số từ 0 đến 65535.');
  const ed = createEditorServer(abs);
  const { port, url } = await ed.listen(wanted, { fallbackRandom: !explicit });
  // one JSON line on stdout so scripts/tests can read the URL
  console.log(JSON.stringify({ ok: true, url, port, token: ed.token, timeline: abs, pid: process.pid, editorDir: EDITOR_DIR }));
  console.error(`Trình sửa video đang chạy: ${url}  (tắt bằng Ctrl+C, hoặc nút "Tắt trình sửa" trong trang)`);
  if (!flags['no-open']) openInOs(url);
  await new Promise(() => {}); // keep serving until the process is stopped
}

const CMDS = {
  doctor: cmdDoctor,
  setup: cmdSetup,
  probe: (pos, flags) => probeMedia(pos[0], { loudness: Boolean(flags.loudness) }),
  'sync-multicam': cmdSyncMulticam,
  'match-color': cmdMatchColor,
  'rough-cut': cmdRoughCut,
  'capcut-draft': cmdCapCutDraft,
  storyboard: cmdStoryboard,
  'auto-edit': cmdAutoEdit,
  'make-timeline': cmdMakeTimeline,
  'render-mp4': cmdRenderMp4,
  deliver: cmdDeliver,
  'edit-timeline': cmdEditTimeline,
  'install-capcut': cmdInstallCapCut,
  'learn-style': cmdLearnStyle,
  'open-editor': cmdOpenEditor,
};

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || !CMDS[cmd]) {
    console.log('Usage: node standalone-video-edit.mjs <doctor|setup|probe|sync-multicam|match-color|rough-cut|make-timeline|render-mp4|capcut-draft|deliver|edit-timeline|install-capcut|open-editor|learn-style|storyboard|auto-edit> [options]');
    process.exit(cmd ? 1 : 0);
  }
  const { pos, flags } = parseArgs(rest);
  const res = await CMDS[cmd](pos, flags);
  console.log(JSON.stringify(res, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error(JSON.stringify({ ok: false, error: err.message }, null, 2));
    process.exit(1);
  });
}
