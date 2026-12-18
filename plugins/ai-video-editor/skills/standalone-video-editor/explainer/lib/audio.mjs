// Trộn âm thanh: giọng đặt theo mốc từng cảnh + nhạc nền (tự tạo hoặc file) có duck dưới giọng, fade-out,
// tiếng động nhẹ, chuẩn -14 LUFS. Ra work/render/mix.wav + stem-voice.wav + stem-bgm.wav (cho dự án CapCut).
import fs from 'node:fs';
import path from 'node:path';
import { composeHtml } from './compose.mjs';
import { makeResolver } from './align.mjs';
import { voiceFile } from './voice.mjs';
import { ensureDir, r3, run } from './util.mjs';
import { SFX_PRESETS, SR, synthThump, writeWav } from './sfxsynth.mjs';

export { synthThump };

/** Đường dẫn file tiếng động: tên "auto-..." tự tạo vào work/render/, còn lại là file người dùng (tính từ thư mục dự án). */
export function sfxFile(proj, file) {
  if (!file || file === 'auto-thump') return path.join(proj.render, 'thump.wav');
  if (SFX_PRESETS[file]) return path.join(proj.render, `${file.replace(/^auto-/, '')}.wav`);
  return path.resolve(proj.dir, file);
}
/** Tạo các tiếng động tự tạo mà content.sfx dùng (tất định, ghi lại mỗi lần để chắc chắn đúng bản). */
export function ensureSfxFiles(proj, sfx) {
  ensureDir(proj.render);
  for (const name of new Set(sfx.map((x) => (!x.file ? 'auto-thump' : x.file)))) if (SFX_PRESETS[name]) SFX_PRESETS[name](sfxFile(proj, name));
}

/** Nhạc nền tự tạo: 100 BPM, C-G-Am-F, piano điện + bass + kick/hat nhẹ (tất định, không ngẫu nhiên). */
export function synthBgm(file, dur) {
  const N = Math.ceil((dur + 1) * SR);
  const L = new Float32Array(N), Rc = new Float32Array(N);
  const beat = 60 / 100;
  const prog = [
    { root: 130.81, notes: [261.63, 329.63, 392.0, 493.88] },
    { root: 98.0, notes: [246.94, 293.66, 392.0, 440.0] },
    { root: 110.0, notes: [261.63, 329.63, 440.0, 493.88] },
    { root: 87.31, notes: [261.63, 349.23, 440.0, 523.25] },
  ];
  let seed = 12345;
  const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  const add = (i, l, r) => {
    if (i >= 0 && i < N) {
      L[i] += l;
      Rc[i] += r;
    }
  };
  const beats = Math.ceil(dur / beat) + 1;
  for (let b = 0; b < beats; b++) {
    const t0 = b * beat;
    const ch = prog[Math.floor(b / 4) % 4];
    const i0 = Math.floor(t0 * SR);
    const stabs = b % 4 === 0 ? [0] : b % 4 === 2 ? [0.5] : [];
    for (const off of stabs) {
      const s0 = i0 + Math.floor(off * beat * SR);
      const len = Math.floor(beat * 1.8 * SR);
      for (let i = 0; i < len; i++) {
        const t = i / SR;
        const env = Math.min(1, t / 0.008) * Math.exp(-t * 2.2);
        let l = 0, r = 0;
        ch.notes.forEach((f, k) => {
          const w = Math.sin(2 * Math.PI * f * t + 0.6 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 6));
          const pan = (k - 1.5) * 0.15;
          l += w * (0.5 - pan);
          r += w * (0.5 + pan);
        });
        add(s0 + i, l * env * 0.055, r * env * 0.055);
      }
    }
    if (b % 2 === 0) {
      const len = Math.floor(beat * 0.9 * SR);
      for (let i = 0; i < len; i++) {
        const t = i / SR;
        const env = Math.min(1, t / 0.01) * Math.exp(-t * 3);
        const w = Math.sin(2 * Math.PI * ch.root * t) + 0.25 * Math.sin(4 * Math.PI * ch.root * t);
        add(i0 + i, w * env * 0.11, w * env * 0.11);
      }
      for (let i = 0; i < 0.25 * SR; i++) {
        const t = i / SR;
        const f = 50 + 70 * Math.exp(-t * 30);
        const w = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 14);
        add(i0 + i, w * 0.16, w * 0.16);
      }
    }
    for (const h of [0, 0.5]) {
      const s0 = i0 + Math.floor(h * beat * SR);
      let lp = 0;
      for (let i = 0; i < 0.05 * SR; i++) {
        const t = i / SR;
        const n = noise();
        const hp = n - lp;
        lp = n * 0.6 + lp * 0.4;
        const w = hp * Math.exp(-t * 80) * (h ? 0.018 : 0.026);
        add(s0 + i, w * 0.8, w * 1.0);
      }
    }
  }
  writeWav(file, L, Rc);
}

export function measureLufs(file) {
  const r = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { allowFail: true });
  const txt = String(r.stderr || '');
  const sum = txt.slice(txt.lastIndexOf('Summary:'));
  const i = sum.match(/I:\s*(-?[\d.]+)\s*LUFS/);
  const tp = sum.match(/Peak:\s*(-?[\d.]+)\s*dBFS/);
  return { lufs: i ? Number(i[1]) : null, truePeak: tp ? Number(tp[1]) : null };
}

/** Thời điểm (giây, trên timeline video) của từng tiếng động trong content.sfx. */
export function sfxTimes(proj, content, timing) {
  const marks = composeHtml(proj, content, '9:16', timing).marks;
  const byId = new Map(timing.scenes.map((s) => [s.id, s]));
  return content.sfx.map((x) => {
    const st = byId.get(x.scene);
    let t;
    if (typeof x.at === 'string' && marks[x.scene]?.[x.at] !== undefined) t = marks[x.scene][x.at];
    else t = makeResolver(st)(x.at, st.voiceAt);
    return { ...x, time: r3(t + (x.offset || 0)) };
  });
}

/** Trộn toàn bộ. Trả về { mix, stems, total, lufs, sfx }. */
export function mixAudio(proj, content, timing, { log } = {}) {
  ensureDir(proj.render);
  const total = timing.total;
  const bgmFile = path.join(proj.render, 'bgm.wav');
  const customBgm = content.music.file && content.music.file !== 'auto' ? path.resolve(proj.dir, content.music.file) : null;
  if (!customBgm) synthBgm(bgmFile, total);
  synthThump(path.join(proj.render, 'thump.wav'));
  const sfx = sfxTimes(proj, content, timing);
  ensureSfxFiles(proj, sfx);

  const inputs = [];
  const parts = [];
  let idx = 0;
  const nV = timing.scenes.length;
  timing.scenes.forEach((s) => {
    const f = voiceFile(proj, { id: s.id });
    if (!fs.existsSync(f)) throw new Error(`Thiếu giọng đọc ${s.id}. Chạy: voice.`);
    inputs.push('-i', f);
    const ms = Math.round(s.voiceAt * 1000);
    parts.push(`[${idx}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[v${idx}]`);
    idx++;
  });
  const bI = idx++;
  if (customBgm) inputs.push('-stream_loop', '-1', '-i', customBgm);
  else inputs.push('-i', bgmFile);
  const sfxIdx = [];
  sfx.forEach((x) => {
    inputs.push('-i', sfxFile(proj, x.file));
    sfxIdx.push(idx++);
  });
  const fadeOut = Number(content.music.fadeOut ?? 1.5);
  const fadeSt = Math.max(0, total - fadeOut).toFixed(3);
  const vol = Number(content.music.volume ?? 0.55);
  const duck = content.music.duck !== false;
  parts.push(`${timing.scenes.map((_, i) => `[v${i}]`).join('')}amix=inputs=${nV}:normalize=0:duration=longest,highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120,apad=whole_dur=${total}[voice]`);
  parts.push('[voice]asplit=2[vmain][vkey]');
  const bgmChain = `[${bI}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${total},asetpts=PTS-STARTPTS,volume=${vol},afade=t=in:st=0:d=0.8${fadeOut > 0 ? `,afade=t=out:st=${fadeSt}:d=${fadeOut}` : ''}`;
  if (duck) {
    parts.push(`${bgmChain}[bgm]`);
    parts.push('[bgm][vkey]sidechaincompress=threshold=0.02:ratio=6:attack=30:release=400:makeup=1[bgmd]');
  } else {
    parts.push(`${bgmChain}[bgmd]`);
    parts.push('[vkey]anullsink');
  }
  const sfxLabels = [];
  sfx.forEach((x, k) => {
    const ms = Math.round(x.time * 1000);
    parts.push(`[${sfxIdx[k]}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms},volume=${x.volume ?? 0.5}[sfx${k}]`);
    sfxLabels.push(`[sfx${k}]`);
  });
  const voiceSet = `[vmain]${sfxLabels.join('')}`;
  const nVS = 1 + sfxLabels.length;
  const voiceFinal = `${voiceSet}amix=inputs=${nVS}:normalize=0:duration=first,atrim=0:${total},loudnorm=I=-14:TP=-1.0:LRA=9`;
  const base = parts.join(';');
  const mixOut = path.join(proj.render, 'mix.wav');
  const mainFilter = `${base};[vmain]${sfxLabels.join('')}[bgmd]amix=inputs=${nVS + 1}:normalize=0:duration=first,atrim=0:${total},loudnorm=I=-14:TP=-1.0:LRA=9[out]`;
  run('ffmpeg', ['-loglevel', 'error', '-y', ...inputs, '-filter_complex', mainFilter, '-map', '[out]', '-ar', '48000', '-c:a', 'pcm_s16le', mixOut]);
  // stems cho dự án CapCut: giọng + tiếng động (đã chuẩn), nhạc nền đã duck
  const stemFilter = `${base};${voiceFinal}[sv];[bgmd]apad=whole_dur=${total},atrim=0:${total},volume=1.6[sb]`;
  const stemVoice = path.join(proj.render, 'stem-voice.wav');
  const stemBgm = path.join(proj.render, 'stem-bgm.wav');
  run('ffmpeg', ['-loglevel', 'error', '-y', ...inputs, '-filter_complex', stemFilter, '-map', '[sv]', '-ar', '48000', '-c:a', 'pcm_s16le', stemVoice, '-map', '[sb]', '-ar', '48000', '-c:a', 'pcm_s16le', stemBgm]);
  const loud = measureLufs(mixOut);
  log?.(`Trộn xong: ${loud.lufs} LUFS, đỉnh ${loud.truePeak} dBFS, ${sfx.length} tiếng động`);
  return { mix: mixOut, stems: { voice: stemVoice, bgm: stemBgm }, total, ...loud, sfx };
}
