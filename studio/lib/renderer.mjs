/**
 * Studio Render & Layered CapCut Compiler Engine.
 * Compiles any Studio `project.json` (with exact user drag/resize offsets, custom colors,
 * uploaded media, and voice/BGM/SFX settings) into:
 *   1. Voiceover WAV + synced captions.srt (via TTS or uploaded human voice)
 *   2. Upbeat warm lofi BGM + tactile foley SFX (or uploaded tracks)
 *   3. Full 9:16 / 16:9 HyperFrames MP4 + broadcast audio mix (-14 LUFS, ducking, 1.5s fade-out)
 *   4. Multi-layer portable CapCut Desktop project (transparent PNG elements + editable native CapCut titles/subtitles!)
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ensureDir,
  findExecutable,
  formatSrtTime,
  probeMedia,
  REPO_ROOT,
  runProcess,
} from '../../scripts/lib/media.mjs';
import { runDoctor } from '../../scripts/doctor.mjs';
import { cmdContactSheet, cmdMixAudio } from '../../scripts/video-kit.mjs';
import { exportCapCutProject } from '../../scripts/capcut-export.mjs';
import { loadStudioConfig } from './ai-providers.mjs';
import { resolveProjectDir, saveProject } from './project-store.mjs';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function writeStereoWav(filePath, sampleRate, left, right) {
  const numSamples = left.length;
  const dataSize = numSamples * 4;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
  }
  fs.writeFileSync(filePath, buf);
}

export function ensureDefaultAudioStems(projectDir, totalDurationSec) {
  const rawDir = ensureDir(path.join(projectDir, 'raw'));
  const bgmPath = path.join(rawDir, 'bgm-upbeat-lofi.wav');
  const sfxPath = path.join(rawDir, 'sfx-tactile-click.wav');
  const sr = 48000;

  if (!fs.existsSync(bgmPath)) {
    const bgmDur = Math.max(15, Math.ceil(totalDurationSec + 6));
    const N = sr * bgmDur;
    const L = new Float32Array(N);
    const R = new Float32Array(N);
    const beatSec = 60 / 104;
    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 329.63],
    ];
    const melody = [
      523.25, 659.25, 587.33, 493.88, 440.0, 523.25, 659.25, 523.25,
      349.23, 440.0, 523.25, 659.25, 392.0, 493.88, 587.33, 523.25,
    ];
    const totalBeats = Math.ceil(bgmDur / beatSec);
    for (let b = 0; b < totalBeats; b++) {
      const tStart = b * beatSec;
      const chord = chords[Math.floor(b / 4) % chords.length];
      const beatInBar = b % 4;
      if (beatInBar === 0 || beatInBar === 2) {
        const i0 = Math.floor(tStart * sr);
        const i1 = Math.min(N, Math.floor((tStart + beatSec * 2.1) * sr));
        for (let i = i0; i < i1; i++) {
          const t = (i - i0) / sr;
          const env = Math.min(1, t / 0.025) * Math.exp(-t * 1.45);
          let sL = 0, sR = 0;
          for (let k = 0; k < chord.length; k++) {
            const f = chord[k];
            const wave = Math.sin(2 * Math.PI * f * t) * 0.78 + Math.sin(2 * Math.PI * f * 2 * t) * 0.14 * Math.exp(-t * 3.5);
            const pan = (k / (chord.length - 1)) * 0.5 - 0.25;
            sL += wave * (0.5 - pan);
            sR += wave * (0.5 + pan);
          }
          L[i] += sL * env * 0.14;
          R[i] += sR * env * 0.14;
        }
      }
      const mFreq = melody[b % melody.length];
      const m0 = Math.floor(tStart * sr);
      const m1 = Math.min(N, Math.floor((tStart + beatSec * 0.65) * sr));
      for (let i = m0; i < m1; i++) {
        const t = (i - m0) / sr;
        const env = Math.min(1, t / 0.006) * Math.exp(-t * 7.5);
        const wave = Math.sin(2 * Math.PI * mFreq * t) + 0.18 * Math.sin(2 * Math.PI * mFreq * 3 * t) * Math.exp(-t * 18);
        const pan = b % 2 === 0 ? -0.18 : 0.18;
        L[i] += wave * env * 0.09 * (0.5 - pan);
        R[i] += wave * env * 0.09 * (0.5 + pan);
      }
      if (beatInBar === 0) {
        const bassFreq = chord[0] / 2;
        const b0 = Math.floor(tStart * sr);
        const b1 = Math.min(N, Math.floor((tStart + beatSec * 3.2) * sr));
        for (let i = b0; i < b1; i++) {
          const t = (i - b0) / sr;
          const env = Math.min(1, t / 0.03) * Math.exp(-t * 1.1);
          const wave = Math.sin(2 * Math.PI * bassFreq * t) * 0.16 * env;
          L[i] += wave;
          R[i] += wave;
        }
      }
    }
    writeStereoWav(bgmPath, sr, L, R);
  }

  if (!fs.existsSync(sfxPath)) {
    const sfxN = Math.floor(sr * 0.08);
    const sL = new Float32Array(sfxN);
    const sR = new Float32Array(sfxN);
    for (let i = 0; i < sfxN; i++) {
      const t = i / sr;
      const env = Math.min(1, t / 0.002) * Math.exp(-t * 70);
      const sig =
        (Math.sin(2 * Math.PI * 820 * t) * 0.5 +
          Math.sin(2 * Math.PI * 1420 * t) * 0.35 +
          Math.sin(2 * Math.PI * 420 * t) * 0.25) *
        env *
        0.55;
      sL[i] = sig;
      sR[i] = sig;
    }
    writeStereoWav(sfxPath, sr, sL, sR);
  }

  return { bgmPath, sfxPath };
}

async function ensurePiperModel(voiceKey) {
  const piperDir = ensureDir(path.join(REPO_ROOT, '.cache', 'piper'));
  const isWarm = voiceKey === 'piper-vi-male';
  const modelSub = isWarm
    ? 'vi/vi_VN/25hours_single/low/vi_VN-25hours_single-low'
    : 'vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium';
  const modelName = path.basename(modelSub);
  const onnxPath = path.join(piperDir, `${modelName}.onnx`);
  const jsonPath = path.join(piperDir, `${modelName}.onnx.json`);

  if (!fs.existsSync(onnxPath) || !fs.existsSync(jsonPath)) {
    const base = `https://huggingface.co/rhasspy/piper-voices/resolve/main/${modelSub}`;
    for (const [url, dest] of [
      [`${base}.onnx`, onnxPath],
      [`${base}.onnx.json`, jsonPath],
    ]) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Không tải được model giọng đọc Neural (${res.status})`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(dest, buf);
    }
  }
  return onnxPath;
}

async function synthesizeSegmentAudio({ text, lang, engine, speed, txtPath, rawPath, cleanWav, uvxBin }) {
  fs.writeFileSync(txtPath, text, 'utf8');
  let pitchFilter = '';

  if (engine === 'openai-nova' || engine === 'openai-onyx') {
    const cfg = loadStudioConfig();
    const apiKey = process.env.OPENAI_API_KEY || cfg.providers?.openai?.apiKey;
    if (apiKey) {
      const base = (cfg.providers?.openai?.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
      const res = await fetch(`${base}/audio/speech`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'tts-1',
          voice: engine === 'openai-onyx' ? 'onyx' : 'nova',
          input: text,
          speed: Math.min(1.4, Math.max(0.8, speed)),
        }),
      });
      if (res.ok) {
        fs.writeFileSync(rawPath, Buffer.from(await res.arrayBuffer()));
        await runProcess('ffmpeg', [
          '-y', '-i', rawPath,
          '-af', 'highpass=f=80,silenceremove=start_periods=1:start_silence=0.03:start_threshold=-45dB,aformat=sample_rates=48000:channel_layouts=stereo',
          cleanWav,
        ]);
        return;
      }
    }
  }

  if (engine === 'elevenlabs' && process.env.ELEVENLABS_API_KEY) {
    const voiceId = process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2' }),
    });
    if (res.ok) {
      fs.writeFileSync(rawPath, Buffer.from(await res.arrayBuffer()));
      await runProcess('ffmpeg', [
        '-y', '-i', rawPath,
        '-af', `atempo=${speed.toFixed(2)},aformat=sample_rates=48000:channel_layouts=stereo`,
        cleanWav,
      ]);
      return;
    }
  }

  if ((engine === 'piper-vi-female' || engine === 'piper-vi-male') && lang === 'vi' && uvxBin) {
    try {
      const onnxPath = await ensurePiperModel(engine);
      const rawWav = rawPath.replace(/\.mp3$/i, '.piper.wav');
      const lenScale = (1 / Math.max(0.85, speed)).toFixed(2);
      await runProcess(uvxBin, ['--from', 'piper-tts', 'piper', '-m', onnxPath, '-i', txtPath, '-f', rawWav, '--length-scale', lenScale]);
      const maleChain = engine === 'piper-vi-male' ? 'asetrate=22050*0.88,aresample=48000,atempo=1.10,' : '';
      await runProcess('ffmpeg', [
        '-y', '-i', rawWav,
        '-af', `${maleChain}highpass=f=80,equalizer=f=3400:t=q:w=1.2:g=2.0,silenceremove=start_periods=1:start_silence=0.03:start_threshold=-46dB,areverse,silenceremove=start_periods=1:start_silence=0.04:start_threshold=-46dB,areverse,aformat=sample_rates=48000:channel_layouts=stereo`,
        cleanWav,
      ]);
      return;
    } catch (err) {
      console.warn('Piper TTS fallback to gTTS:', err.message);
    }
  }

  if (!uvxBin) {
    throw new Error('Không tìm thấy `uvx` để chạy TTS miễn phí. Hãy cài `uv` hoặc tải lên file ghi âm giọng người thật.');
  }
  await runProcess(uvxBin, ['--from', 'gTTS', 'gtts-cli', '-l', lang, '-f', txtPath, '-o', rawPath]);
  if (engine === 'gtts-male') {
    pitchFilter = `asetrate=24000*0.84,aresample=48000,atempo=${(speed * 1.16).toFixed(2)},`;
  } else if (engine === 'gtts-warm') {
    pitchFilter = `asetrate=24000*0.95,aresample=48000,atempo=${(speed * 1.05).toFixed(2)},`;
  } else {
    pitchFilter = `atempo=${speed.toFixed(2)},`;
  }
  await runProcess('ffmpeg', [
    '-y', '-i', rawPath,
    '-af', `${pitchFilter}highpass=f=85,equalizer=f=3200:t=q:w=1.2:g=2.2,silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,aformat=sample_rates=48000:channel_layouts=stereo`,
    cleanWav,
  ]);
}

export async function generateVoiceoverForProject(project, onProgress = () => {}, { onlySceneIdx = null } = {}) {
  const { dir } = resolveProjectDir(project.slug);
  const workDir = ensureDir(path.join(dir, 'work'));
  const partsDir = ensureDir(path.join(workDir, 'studio-tts'));
  const lang = project.language === 'en' ? 'en' : 'vi';
  const engine = project.audio?.voiceEngine || 'piper-vi-female';
  const speed = Math.min(1.4, Math.max(0.85, Number(project.audio?.voiceSpeed || 1.12)));

  const localUvx = path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'uvx.exe' : 'uvx');
  const uvxBin = findExecutable('uvx') || (fs.existsSync(localUvx) ? localUvx : null);

  let cursor = 0.22;
  const trimmedParts = [];
  const updatedScenes = [];

  for (let i = 0; i < project.scenes.length; i++) {
    const sc = { ...project.scenes[i] };
    const text = (sc.narration || sc.headline || `Scene ${i + 1}`).trim();
    const safeId = sc.id.replace(/[^a-zA-Z0-9_-]/g, '') || `sc-${i + 1}`;
    const txtPath = path.join(partsDir, `${safeId}.txt`);
    const rawMp3 = path.join(partsDir, `${safeId}.raw.mp3`);
    const cleanWav = path.join(partsDir, `${safeId}.wav`);

    const needSynth = onlySceneIdx === null || onlySceneIdx === i || !fs.existsSync(cleanWav);
    if (needSynth) {
      onProgress({
        pct: Math.round(((i + 0.3) / project.scenes.length) * 80),
        message: `Đang tạo giọng đọc (${engine}) Cảnh ${i + 1}/${project.scenes.length}...`,
      });
      await synthesizeSegmentAudio({ text, lang, engine, speed, txtPath, rawPath: rawMp3, cleanWav, uvxBin });
    }

    const probe = await probeMedia(cleanWav);
    const speechDur = Math.max(1.5, probe.durationSec);
    const gapAfter = i < project.scenes.length - 1 ? 0.28 : 0.8;
    const startSec = Number((i === 0 ? 0 : cursor - 0.12).toFixed(3));
    const endSec = Number((cursor + speechDur + gapAfter).toFixed(3));

    sc.startSec = startSec;
    sc.endSec = endSec;
    sc.durationSec = Number((endSec - startSec).toFixed(3));
    sc.voicePartFile = `work/studio-tts/${safeId}.wav`;
    sc._speechStart = Number(cursor.toFixed(3));
    sc._speechEnd = Number((cursor + speechDur).toFixed(3));

    trimmedParts.push({ wav: cleanWav, gapAfter });
    cursor = endSec;
    updatedScenes.push(sc);
  }

  onProgress({ pct: 88, message: 'Đang ghép master voiceover.wav & phụ đề captions.srt...' });
  const inputs = ['-y', '-f', 'lavfi', '-t', '0.22', '-i', 'anullsrc=r=48000:cl=stereo'];
  const chains = ['[0:a]'];
  let idx = 1;
  for (const part of trimmedParts) {
    inputs.push('-i', part.wav);
    chains.push(`[${idx}:a]`);
    idx++;
    inputs.push('-f', 'lavfi', '-t', String(part.gapAfter), '-i', 'anullsrc=r=48000:cl=stereo');
    chains.push(`[${idx}:a]`);
    idx++;
  }
  const voiceMaster = path.join(workDir, 'voiceover.wav');
  await runProcess('ffmpeg', [
    ...inputs,
    '-filter_complex', `${chains.join('')}concat=n=${idx}:v=0:a=1[a]`,
    '-map', '[a]', '-ar', '48000', '-ac', '2', voiceMaster,
  ]);

  // Write SRT synced cleanly to scenes
  const srtLines = updatedScenes
    .map((sc, i) => `${i + 1}\n${formatSrtTime(sc._speechStart ?? sc.startSec)} --> ${formatSrtTime(sc._speechEnd ?? sc.endSec)}\n${sc.caption || sc.narration}\n`)
    .join('\n');
  fs.writeFileSync(path.join(workDir, 'captions.srt'), srtLines, 'utf8');

  const cleanedScenes = updatedScenes.map(({ _speechStart, _speechEnd, ...rest }) => rest);
  const saved = saveProject({
    ...project,
    audio: { ...project.audio, voiceMode: 'tts', voiceFile: 'work/voiceover.wav' },
    scenes: cleanedScenes,
  });

  onProgress({ pct: 100, message: `Xong giọng đọc (${saved.totalDurationSec}s)!` });
  return { project: saved, voiceMaster };
}

function buildHeroIconSvg(sc) {
  const hay = `${sc.badge || ''} ${sc.headline || ''} ${sc.subtext || ''} ${sc.narration || ''}`.toLowerCase();
  if (/pin|sạc dự phòng|power\s*bank|battery|mah/.test(hay)) {
    return `
        <svg width="260" height="225" viewBox="0 0 310 270" fill="none">
          <rect x="65" y="42" width="150" height="205" rx="26" fill="#0F2948" stroke="#60A5FA" stroke-width="4" />
          <rect x="112" y="24" width="56" height="20" rx="6" fill="#334155" stroke="#94A3B8" stroke-width="2" />
          <path d="M148 92L116 146H142L132 194L168 136H142L148 92Z" fill="#FBBF24" />
          <circle cx="110" cy="218" r="6" fill="#34D399" />
          <circle cx="130" cy="218" r="6" fill="#34D399" />
          <circle cx="150" cy="218" r="6" fill="#34D399" />
          <circle cx="170" cy="218" r="6" fill="#475569" />
          <circle cx="222" cy="84" r="54" fill="rgba(220,38,38,0.95)" stroke="#FECACA" stroke-width="5" />
          <line x1="194" y1="56" x2="250" y2="112" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" />
          <line x1="250" y1="56" x2="194" y2="112" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" />
        </svg>`;
  }
  if (/vneid|sinh trắc|khuôn mặt|face|cccd|sân bay|boarding|máy bay|bay/.test(hay)) {
    return `
        <svg width="260" height="225" viewBox="0 0 310 270" fill="none">
          <rect x="48" y="34" width="176" height="206" rx="26" fill="#0D223C" stroke="#34D399" stroke-width="4" />
          <path d="M84 94V74C84 66 90 60 98 60H118" stroke="#6EE7B7" stroke-width="6" stroke-linecap="round" />
          <path d="M188 94V74C188 66 182 60 174 60H154" stroke="#6EE7B7" stroke-width="6" stroke-linecap="round" />
          <path d="M84 156V176C84 184 90 190 98 190H118" stroke="#6EE7B7" stroke-width="6" stroke-linecap="round" />
          <path d="M188 156V176C188 184 182 190 174 190H154" stroke="#6EE7B7" stroke-width="6" stroke-linecap="round" />
          <circle cx="136" cy="112" r="24" stroke="#93C5FD" stroke-width="5" />
          <path d="M104 166C108 148 122 140 136 140C150 140 164 148 168 166" stroke="#93C5FD" stroke-width="5" stroke-linecap="round" />
          <line x1="78" y1="126" x2="194" y2="126" stroke="#00B884" stroke-width="4" stroke-dasharray="8 6" />
          <circle cx="222" cy="86" r="50" fill="#059669" stroke="#A7F3D0" stroke-width="5" />
          <path d="M198 86L215 103L248 70" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
        </svg>`;
  }
  const ring = sc.badgeTone === 'red' ? '#EF4444' : sc.badgeTone === 'amber' ? '#F59E0B' : '#00B884';
  return `
        <svg width="260" height="225" viewBox="0 0 310 270" fill="none">
          <circle cx="155" cy="135" r="88" fill="#0D223C" stroke="${ring}" stroke-width="6" />
          <circle cx="155" cy="135" r="62" stroke="#93C5FD" stroke-width="3" stroke-dasharray="8 8" />
          <path d="M155 82L170 118H206L176 140L188 176L155 154L122 176L134 140L104 118H140L155 82Z" fill="${ring}" />
        </svg>`;
}

function buildSceneCardHtml(sc) {
  const cards = sc.cards || [];
  if (sc.type === 'hero-alert') {
    return `
      <div class="hero-icon-wrap">
        ${buildHeroIconSvg(sc)}
      </div>
      ${sc.subtext ? `<div class="source-strip">${escapeHtml(sc.subtext)}</div>` : ''}`;
  }

  if (sc.type === 'compare') {
    return cards
      .map(
        (c, i) => `
      <div class="glass-card card-${c.tone || (i === 0 ? 'red' : 'green')} sc-anim-card">
        <div class="compare-title">${escapeHtml(c.title)}</div>
        ${c.tag ? `<div class="compare-tag tag-${c.tone || 'green'}">${escapeHtml(c.tag)}</div>` : ''}
        ${c.desc ? `<div class="compare-desc">${escapeHtml(c.desc)}</div>` : ''}
      </div>`
      )
      .join('');
  }

  if (sc.type === 'meters') {
    const limitBanner = sc.limitLabel
      ? `<div class="limit-banner sc-anim-card"><span class="limit-label">${escapeHtml(sc.limitLabel)}</span><span class="limit-val">${escapeHtml(sc.limitValue)}</span></div>`
      : '';
    const rows = cards
      .map(
        (c) => `
      <div class="meter-card sc-anim-card">
        <div class="meter-top">
          <span class="meter-range">${escapeHtml(c.title)}</span>
          <span class="meter-status st-${c.tone || 'green'}">${escapeHtml(c.tag || '')}</span>
        </div>
        <div class="bar-track"><div class="bar-fill fill-${c.tone || 'green'}" style="width:${Math.min(100, Math.max(12, Number(c.barPct || 65)))}%"></div></div>
      </div>`
      )
      .join('');
    const formula = sc.formula ? `<div class="formula-box sc-anim-card">${escapeHtml(sc.formula)}</div>` : '';
    return `${limitBanner}<div class="meter-list">${rows}</div>${formula}`;
  }

  if (sc.type === 'cta') {
    const services = cards.map((c) => `<div>✓ ${escapeHtml(c.title)}</div>`).join('');
    return `
      <div class="cta-card sc-anim-card">
        <div class="cta-logo">${escapeHtml(sc.headline || 'HEYBAY TRAVEL')}</div>
        ${sc.subtext ? `<div class="cta-tagline">${escapeHtml(sc.subtext)}</div>` : ''}
        ${services ? `<div class="cta-services">${services}</div>` : ''}
        <div class="cta-hotline">HOTLINE: ${escapeHtml(sc._brandHotline || '036 503 6006')}</div>
        <div class="cta-web">${escapeHtml(sc._brandWebsite || 'heybay.vn')}</div>
      </div>`;
  }

  // Default: checklist
  return cards
    .map(
      (c, i) => `
    <div class="glass-card card-${c.tone || 'green'} check-item sc-anim-card">
      <div class="check-num num-${c.tone || 'green'}">${escapeHtml(c.icon || String(i + 1))}</div>
      <div>
        <div class="check-title">${escapeHtml(c.title)}</div>
        ${c.desc ? `<div class="check-desc">${escapeHtml(c.desc)}</div>` : ''}
      </div>
    </div>`
    )
    .join('');
}

function buildOverlayHtml(ov, dir, hfDir) {
  let imgSrc = '';
  if (ov.kind === 'image' && ov.src) {
    const abs = path.resolve(dir, ov.src);
    if (fs.existsSync(abs)) {
      if (hfDir) {
        const asset = `ov-${ov.id}${path.extname(abs) || '.png'}`;
        fs.copyFileSync(abs, path.join(hfDir, asset));
        imgSrc = asset;
      } else {
        imgSrc = pathToFileURL(abs).href;
      }
    }
  }
  const style = `position:absolute; left:${ov.x || 620}px; top:${ov.y || 320}px; transform:translate(-50%,-50%) rotate(${ov.rotate || 0}deg) scale(${ov.scale || 1}); opacity:${ov.opacity ?? 1}; z-index:25;`;
  if (ov.kind === 'image' && imgSrc) {
    return `<div id="ov-${escapeHtml(ov.id)}" class="free-ov" style="${style}"><img src="${imgSrc}" style="max-width:340px; max-height:420px; border-radius:18px; border:3px solid rgba(0,229,204,0.8); box-shadow:0 16px 36px rgba(0,0,0,0.6);" /></div>`;
  }
  if (ov.kind === 'arrow') {
    return `<div id="ov-${escapeHtml(ov.id)}" class="free-ov" style="${style}"><svg width="150" height="90" viewBox="0 0 150 90" fill="none"><path d="M10 68 C50 65, 85 45, 132 18" stroke="#F43F5E" stroke-width="10" stroke-linecap="round"/><path d="M108 14 L136 16 L124 42" stroke="#F43F5E" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>${ov.text ? `<div style="background:#F43F5E;color:#fff;font-weight:900;font-size:22px;padding:6px 14px;border-radius:10px;text-align:center">${escapeHtml(ov.text)}</div>` : ''}</div>`;
  }
  const bgMap = { red: '#DC2626', amber: '#D97706', green: '#059669', cyan: '#00B8A9' };
  const bg = bgMap[ov.tone] || '#00B8A9';
  return `<div id="ov-${escapeHtml(ov.id)}" class="free-ov" style="${style}"><div style="background:${bg}; color:#FFF; font-weight:900; font-size:26px; padding:12px 24px; border-radius:16px; border:2.5px solid #FFF; box-shadow:0 12px 28px rgba(0,0,0,0.45); white-space:nowrap;">${escapeHtml(ov.text || '★ LƯU Ý')}</div></div>`;
}

export function buildColorFilterCss(adj = {}) {
  const parts = [];
  const f = adj.filter || 'none';
  if (f === 'clear') parts.push('contrast(1.08) saturate(1.14) brightness(1.03)');
  else if (f === 'cinema') parts.push('contrast(1.15) saturate(0.92) sepia(0.14) hue-rotate(-8deg)');
  else if (f === 'warm') parts.push('sepia(0.22) saturate(1.18) brightness(1.03)');
  else if (f === 'vivid') parts.push('saturate(1.38) contrast(1.08)');
  else if (f === 'mono') parts.push('grayscale(1) contrast(1.15)');

  const br = Number(adj.brightness || 0);
  const ct = Number(adj.contrast || 0);
  const sat = Number(adj.saturation || 0);
  const tmp = Number(adj.temp || 0);
  if (br !== 0) parts.push(`brightness(${(1 + br / 100).toFixed(2)})`);
  if (ct !== 0) parts.push(`contrast(${(1 + ct / 100).toFixed(2)})`);
  if (sat !== 0) parts.push(`saturate(${Math.max(0, 1 + sat / 100).toFixed(2)})`);
  if (tmp !== 0) parts.push(`hue-rotate(${(tmp * 0.35).toFixed(1)}deg)`);
  return parts.length ? parts.join(' ') : 'none';
}

export function compileHyperFramesHtml(project, hfDir, { includeCaptions = true, scaleDown = 1 } = {}) {
  const isVertical = project.aspect !== '16:9';
  const W = Math.round((isVertical ? 1080 : 1920) * scaleDown);
  const H = Math.round((isVertical ? 1920 : 1080) * scaleDown);
  const baseW = isVertical ? 1080 : 1920;
  const baseH = isVertical ? 1920 : 1080;
  const dur = Math.max(2, Number(project.totalDurationSec || 10));
  const primary = project.brand?.primaryColor || '#00B884';
  const bgBase = project.brand?.bgColor || '#081526';
  const fontFamily = project.brand?.fontFamily || 'Be Vietnam Pro';
  const captionStyle = project.audio?.captionStyle || 'karaoke';
  const filterCss = buildColorFilterCss(project.adjustments || {});
  const vignetteAlpha = Math.max(0, Math.min(0.85, (Number(project.adjustments?.vignette || 0) / 100) * 0.78));

  const { dir } = resolveProjectDir(project.slug);
  let bgAssetName = '';
  if (project.backdrop?.image) {
    const absBg = path.resolve(dir, project.backdrop.image);
    if (fs.existsSync(absBg)) {
      bgAssetName = `backdrop${path.extname(absBg) || '.png'}`;
      fs.copyFileSync(absBg, path.join(hfDir, bgAssetName));
    }
  }
  let bgVideoAsset = '';
  if (project.backdrop?.video) {
    const absVid = path.resolve(dir, project.backdrop.video);
    if (fs.existsSync(absVid)) {
      bgVideoAsset = `backdrop-vid${path.extname(absVid) || '.mp4'}`;
      fs.copyFileSync(absVid, path.join(hfDir, bgVideoAsset));
    }
  }

  let voiceAssetName = '';
  if (project.audio?.voiceFile) {
    const absVoice = path.resolve(dir, project.audio.voiceFile);
    if (fs.existsSync(absVoice)) {
      voiceAssetName = `voice${path.extname(absVoice) || '.wav'}`;
      fs.copyFileSync(absVoice, path.join(hfDir, voiceAssetName));
    }
  }

  const sceneBgMap = {};
  const sceneVidMap = {};
  project.scenes.forEach((sc, idx) => {
    if (sc.bgImage) {
      const absScBg = path.resolve(dir, sc.bgImage);
      if (fs.existsSync(absScBg)) {
        const asset = `scene-bg-${idx}${path.extname(absScBg) || '.png'}`;
        fs.copyFileSync(absScBg, path.join(hfDir, asset));
        sceneBgMap[idx] = asset;
      }
    }
    if (sc.bgVideo) {
      const absScVid = path.resolve(dir, sc.bgVideo);
      if (fs.existsSync(absScVid)) {
        const asset = `scene-vid-${idx}${path.extname(absScVid) || '.mp4'}`;
        fs.copyFileSync(absScVid, path.join(hfDir, asset));
        sceneVidMap[idx] = asset;
      }
    }
  });

  const scenesHtml = project.scenes
    .map((sc, idx) => {
      const scWithBrand = {
        ...sc,
        _brandHotline: project.brand?.hotline,
        _brandWebsite: project.brand?.website,
      };
      const badgeLay = sc.layout?.badge || { dx: 0, dy: 0, scale: 1, rotate: 0, opacity: 1, visible: true };
      const headLay = sc.layout?.headline || { dx: 0, dy: 0, scale: 1, rotate: 0, opacity: 1, visible: true };
      const cardsLay = sc.layout?.cards || { dx: 0, dy: 0, scale: 1, rotate: 0, opacity: 1, visible: true };

      const badgeStyle = `transform: translate(${badgeLay.dx || 0}px, ${badgeLay.dy || 0}px) rotate(${badgeLay.rotate || 0}deg) scale(${badgeLay.scale || 1}); opacity: ${badgeLay.opacity ?? 1};${badgeLay.color ? ` color: ${escapeHtml(badgeLay.color)};` : ''}`;
      const headStyle = `transform: translate(${headLay.dx || 0}px, ${headLay.dy || 0}px) rotate(${headLay.rotate || 0}deg) scale(${headLay.scale || 1}); opacity: ${headLay.opacity ?? 1};${headLay.color ? ` color: ${escapeHtml(headLay.color)};` : ''}`;
      const cardsStyle = `transform: translate(${cardsLay.dx || 0}px, ${cardsLay.dy || 0}px) rotate(${cardsLay.rotate || 0}deg) scale(${cardsLay.scale || 1}); opacity: ${cardsLay.opacity ?? 1};`;

      return `
      <div id="scene-${idx}" class="scene">
        ${
          badgeLay.visible !== false
            ? `<div id="s${idx}-badge" class="badge badge-${sc.badgeTone || 'green'} ${sc.type === 'hero-alert' || sc.type === 'cta' ? 'badge-center' : ''}" style="${badgeStyle}">${escapeHtml(sc.badge)}</div>`
            : ''
        }
        ${
          sc.type !== 'cta' && headLay.visible !== false
            ? `<div id="s${idx}-title" class="headline ${sc.type === 'hero-alert' ? 'headline-center' : ''}" style="${headStyle}">${escapeHtml(sc.headline).replace(/\n/g, '<br/>')}</div>`
            : ''
        }
        ${
          cardsLay.visible !== false
            ? `<div id="s${idx}-cards" class="cards-wrap" style="${cardsStyle}">${buildSceneCardHtml(scWithBrand)}</div>`
            : ''
        }
      </div>`;
    })
    .join('\n');

  const overlaysLayersHtml = project.scenes
    .map((sc, idx) => {
      const items = (sc.overlays || []).map((ov) => buildOverlayHtml(ov, dir, hfDir)).join('\n');
      if (!items) return '';
      return `<div id="ov-layer-${idx}" class="ov-scene-layer" style="position:absolute;inset:0;z-index:25;pointer-events:none;opacity:0">${items}</div>`;
    })
    .join('\n');

  const captionsHtml = includeCaptions
    ? project.scenes
        .map((sc, idx) => {
          const capLay = sc.layout?.caption || { dx: 0, dy: 0, scale: 1, rotate: 0, opacity: 1, visible: true };
          if (capLay.visible === false) return '';
          const capStyle = `transform: translate(${capLay.dx || 0}px, ${capLay.dy || 0}px) rotate(${capLay.rotate || 0}deg) scale(${capLay.scale || 1});${capLay.color ? ` color: ${escapeHtml(capLay.color)};` : ''}`;
          const rawCap = String(sc.caption || sc.narration || '');
          const innerHtml =
            captionStyle === 'karaoke'
              ? rawCap
                  .split(/(\s+)/)
                  .map((tok) => (/^\s+$/.test(tok) ? tok : `<span class="kw">${escapeHtml(tok)}</span>`))
                  .join('')
              : escapeHtml(rawCap);
          return `<div id="cap-${idx}" class="cap-line cap-style-${captionStyle}" style="${capStyle}">${innerHtml}</div>`;
        })
        .join('\n')
    : '';

  const sceneTimelineData = project.scenes.map((sc, idx) => {
    const capStart = Number((sc.startSec + (sc.capOffsetSec || 0.12)).toFixed(3));
    const capDur = sc.capDurationSec > 0 ? sc.capDurationSec : Math.max(0.5, sc.durationSec - (sc.capOffsetSec || 0.12) - 0.1);
    const capEnd = Number(Math.min(sc.endSec - 0.05, capStart + capDur).toFixed(3));
    return {
      idx,
      start: sc.startSec,
      end: sc.endSec,
      capStart,
      capEnd,
      anim: sc.animation || 'slide-up',
      transition: sc.transition || 'dissolve',
      transitionDur: Number(sc.transitionDur || 0.35),
      capOpacity: sc.layout?.caption?.opacity ?? 1,
      isLast: idx === project.scenes.length - 1,
    };
  });

  const html = `<!DOCTYPE html>
<html lang="${project.language || 'vi'}">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(project.title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Be+Vietnam+Pro:wght@500;700;800;900&family=Inter:wght@500;700;800;900&family=Montserrat:wght@600;700;800;900&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${bgBase}; font-family: "${escapeHtml(fontFamily)}", "Be Vietnam Pro", "Inter", sans-serif; color: #F8FAFC; }
  [data-composition-id="main"] {
    position: relative; width: ${W}px; height: ${H}px; overflow: hidden;
    background: radial-gradient(circle at 50% 18%, #143258 0%, ${bgBase} 58%, #050C17 100%);
  }
  .design-scaler {
    position: absolute; top: 0; left: 0; width: ${baseW}px; height: ${baseH}px;
    transform-origin: top left; transform: scale(${scaleDown});
    ${filterCss !== 'none' ? `filter: ${filterCss};` : ''}
  }
  .vignette-layer {
    position: absolute; inset: 0; z-index: 28; pointer-events: none;
    background: radial-gradient(circle at 50% 50%, transparent 50%, rgba(0,0,0,${vignetteAlpha.toFixed(3)}) 100%);
  }
  .bg-photo { position: absolute; inset: -36px; width: ${baseW + 72}px; height: ${baseH + 72}px; object-fit: cover; opacity: ${project.backdrop?.opacity ?? 0.46}; z-index: 0; }
  .bg-video { position: absolute; inset: 0; width: ${baseW}px; height: ${baseH}px; object-fit: cover; opacity: ${project.backdrop?.opacity ?? 0.46}; z-index: 0; }
  .bg-scrim {
    position: absolute; inset: 0; z-index: 1;
    background: radial-gradient(circle at 50% 28%, rgba(0, 184, 132, 0.14) 0%, transparent 56%),
      linear-gradient(180deg, rgba(6,16,30,0.78) 0%, rgba(6,16,30,0.56) 45%, rgba(6,16,30,0.92) 84%, rgba(5,12,24,0.98) 100%);
  }
  .safe-frame {
    position: relative; z-index: 10; width: 100%; height: 100%;
    padding: ${isVertical ? '148px 86px 360px 86px' : '56px 120px 64px 120px'};
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .top-bar {
    display: flex; align-items: center; justify-content: space-between;
    height: 74px; padding: 0 22px; border-radius: 20px;
    background: rgba(11, 27, 50, 0.86); border: 1.5px solid rgba(52, 211, 153, 0.34);
  }
  .brand-name { font-size: 25px; font-weight: 800; color: #FFF; letter-spacing: 0.04em; }
  .brand-sub { font-size: 15px; color: #94A3B8; margin-top: 2px; }
  .top-pill { padding: 9px 18px; border-radius: 999px; background: rgba(0,184,132,0.18); border: 1px solid ${primary}; font-size: 17px; font-weight: 700; color: #6EE7B7; }
  .stage { position: relative; width: 100%; flex: 1; margin: 18px 0; }
  .scene { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: center; gap: 20px; opacity: 0; }
  .cards-wrap { display: flex; flex-direction: column; gap: 16px; width: 100%; }
  .badge { display: inline-flex; align-self: flex-start; padding: 11px 22px; border-radius: 999px; font-size: 21px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; }
  .badge-center { align-self: center; }
  .badge-red { background: rgba(239,68,68,0.22); border: 1.5px solid #F87171; color: #FECACA; }
  .badge-green { background: rgba(0,184,132,0.22); border: 1.5px solid #34D399; color: #A7F3D0; }
  .badge-amber { background: rgba(245,158,11,0.22); border: 1.5px solid #FBBF24; color: #FDE68A; }
  .headline { font-size: ${isVertical ? 58 : 50}px; font-weight: 900; line-height: 1.15; color: #FFF; }
  .headline-center { text-align: center; }
  .hero-icon-wrap { display: flex; justify-content: center; align-items: center; }
  .source-strip { text-align: center; padding: 16px 24px; border-radius: 18px; background: rgba(15,36,64,0.9); border: 1.5px solid rgba(148,163,184,0.28); font-size: 23px; font-weight: 700; color: #E2E8F0; }
  .glass-card { padding: 26px 30px; border-radius: 24px; background: rgba(11,26,48,0.9); border: 1.5px solid rgba(148,163,184,0.25); }
  .card-red { background: rgba(56,16,26,0.9); border: 2px solid rgba(248,113,113,0.7); }
  .card-green { background: rgba(7,44,38,0.9); border: 2px solid rgba(52,211,153,0.7); }
  .card-amber { background: rgba(54,34,10,0.9); border: 2px solid rgba(251,191,36,0.7); }
  .compare-title { font-size: 34px; font-weight: 900; color: #FFF; }
  .compare-tag { display: inline-block; margin-top: 8px; padding: 5px 14px; border-radius: 9px; font-size: 20px; font-weight: 800; color: #FFF; }
  .tag-red { background: #DC2626; } .tag-green { background: #059669; } .tag-amber { background: #D97706; }
  .compare-desc { font-size: 22px; color: #CBD5E1; margin-top: 8px; line-height: 1.38; }
  .limit-banner { display: flex; justify-content: space-between; align-items: center; padding: 20px 26px; border-radius: 20px; background: rgba(15,36,64,0.92); border: 1.5px solid rgba(52,211,153,0.5); }
  .limit-label { font-size: 24px; font-weight: 700; color: #CBD5E1; }
  .limit-val { font-size: 34px; font-weight: 900; color: #34D399; }
  .meter-list { display: flex; flex-direction: column; gap: 14px; }
  .meter-card { padding: 20px 24px; border-radius: 20px; background: rgba(11,26,48,0.92); border: 1.5px solid rgba(148,163,184,0.24); }
  .meter-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  .meter-range { font-size: 30px; font-weight: 900; }
  .meter-status { font-size: 21px; font-weight: 800; padding: 5px 14px; border-radius: 999px; }
  .st-green { background: rgba(16,185,129,0.25); color: #6EE7B7; } .st-amber { background: rgba(245,158,11,0.25); color: #FDE68A; } .st-red { background: rgba(239,68,68,0.25); color: #FECACA; }
  .bar-track { width: 100%; height: 14px; border-radius: 999px; background: rgba(148,163,184,0.2); overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 999px; }
  .fill-green { background: linear-gradient(90deg,#059669,#34D399); } .fill-amber { background: linear-gradient(90deg,#D97706,#FBBF24); } .fill-red { background: linear-gradient(90deg,#DC2626,#F87171); }
  .formula-box { padding: 18px 22px; border-radius: 18px; background: rgba(7,44,38,0.94); border: 1.5px solid #34D399; text-align: center; font-size: 22px; font-weight: 800; color: #A7F3D0; }
  .check-item { display: flex; align-items: flex-start; gap: 20px; }
  .check-num { width: 62px; height: 62px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 900; color: #FFF; flex-shrink: 0; }
  .num-red { background: #DC2626; } .num-amber { background: #D97706; } .num-green { background: #059669; }
  .check-title { font-size: 30px; font-weight: 900; color: #FFF; line-height: 1.24; }
  .check-desc { font-size: 22px; color: #E2E8F0; margin-top: 6px; line-height: 1.38; }
  .cta-card { padding: 38px 32px; border-radius: 30px; background: rgba(9,25,45,0.95); border: 2px solid ${primary}; display: flex; flex-direction: column; align-items: center; gap: 18px; text-align: center; }
  .cta-logo { font-size: 50px; font-weight: 900; color: #FFF; }
  .cta-tagline { font-size: 24px; color: #CBD5E1; font-weight: 600; }
  .cta-services { width: 100%; padding: 18px 22px; border-radius: 18px; background: rgba(255,255,255,0.06); display: flex; flex-direction: column; gap: 10px; text-align: left; font-size: 24px; font-weight: 700; }
  .cta-hotline { width: 100%; padding: 20px; border-radius: 18px; background: linear-gradient(90deg, #059669, ${primary}); font-size: 36px; font-weight: 900; color: #FFF; }
  .cta-web { font-size: 23px; font-weight: 700; color: #6EE7B7; }
  .caption-zone { position: relative; height: ${includeCaptions ? 156 : 0}px; width: 100%; display: ${includeCaptions ? 'flex' : 'none'}; align-items: center; justify-content: center; }
  .cap-line { position: absolute; width: 100%; text-align: center; padding: 16px 24px; border-radius: 20px; background: rgba(6,15,28,0.90); border: 1.5px solid rgba(255,255,255,0.16); font-size: 33px; font-weight: 800; line-height: 1.36; color: #FFF; white-space: pre-line; opacity: 0; }
  .cap-line.cap-style-clean-yellow { background: transparent; border: none; color: #FACC15; font-size: 37px; font-weight: 900; text-shadow: 0 3px 0 #000, 0 -2px 0 #000, 3px 0 0 #000, -3px 0 0 #000, 0 8px 20px rgba(0,0,0,0.85); }
  .cap-line .kw { display: inline-block; padding: 1px 5px; border-radius: 8px; transition: none; }
  .bottom-safe-bar { display: flex; flex-direction: column; gap: 8px; }
  .footer-meta { display: flex; justify-content: space-between; font-size: 21px; font-weight: 700; color: #CBD5E1; }
  .footer-hotline { color: #34D399; font-weight: 800; }
  .progress-track { width: 100%; height: 7px; border-radius: 999px; background: rgba(148,163,184,0.24); overflow: hidden; }
  .progress-fill { width: 100%; height: 100%; background: linear-gradient(90deg, #059669, #34D399); transform-origin: left center; transform: scaleX(0); }
</style>
</head>
<body>
  <div data-composition-id="main" data-start="0" data-duration="${dur}" data-width="${W}" data-height="${H}">
    ${voiceAssetName ? `<audio id="voice-track" data-start="0" data-duration="${dur}" data-track-index="1" src="${voiceAssetName}" data-volume="1"></audio>` : ''}
    <div class="design-scaler">
    ${bgAssetName ? `<img id="bg-photo" class="bg-photo" src="${bgAssetName}" alt="" />` : ''}
    ${bgVideoAsset ? `<video id="bg-video" class="bg-video" data-start="0" data-duration="${dur}" muted loop playsinline src="${bgVideoAsset}"></video>` : ''}
    ${Object.entries(sceneBgMap).map(([idx, src]) => {
      const sc = project.scenes[Number(idx)];
      return `<img id="sc-bg-${idx}" class="bg-photo" style="opacity:0;${sc?.mirror ? 'transform:scaleX(-1);' : ''}" src="${src}" alt="" />`;
    }).join('')}
    ${Object.entries(sceneVidMap).map(([idx, src]) => {
      const sc = project.scenes[Number(idx)];
      return `<video id="sc-vid-${idx}" class="bg-video" style="opacity:0;${sc?.mirror ? 'transform:scaleX(-1);' : ''}" data-start="${sc.startSec}" data-duration="${sc.durationSec}" muted loop playsinline src="${src}"></video>`;
    }).join('')}
    <div class="bg-scrim"></div>
    <div class="safe-frame">
      ${
        project.brand?.showHeader !== false
          ? `<div id="top-bar" class="top-bar"><div><div class="brand-name">${escapeHtml(project.brand?.name)}</div><div class="brand-sub">${escapeHtml(project.brand?.subtitle)}</div></div><div class="top-pill">AI STUDIO</div></div>`
          : '<div></div>'
      }
      <div class="stage">${scenesHtml}</div>
      <div class="caption-zone">${captionsHtml}</div>
      ${
        project.brand?.showFooter !== false
          ? `<div class="bottom-safe-bar"><div class="footer-meta"><span>${escapeHtml(project.brand?.name)} • ${escapeHtml(project.brand?.website)}</span><span class="footer-hotline">Hotline: ${escapeHtml(project.brand?.hotline)}</span></div><div class="progress-track"><div id="progress-fill" class="progress-fill"></div></div></div>`
          : '<div></div>'
      }
    </div>
    ${overlaysLayersHtml}
    ${vignetteAlpha > 0 ? '<div class="vignette-layer"></div>' : ''}
    <div id="trans-flash-overlay" style="position:absolute;inset:0;z-index:29;pointer-events:none;opacity:0;background:#000"></div>
    </div>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      const totalDur = ${dur};
      const bg = document.getElementById('bg-photo');
      if (bg) tl.fromTo(bg, { scale: 1.0, y: 0 }, { scale: 1.1, y: -20, duration: totalDur, ease: 'none' }, 0);
      const pf = document.getElementById('progress-fill');
      if (pf) tl.to(pf, { scaleX: 1, duration: totalDur, ease: 'none' }, 0);
      const transOverlay = document.getElementById('trans-flash-overlay');
      const scenes = ${JSON.stringify(sceneTimelineData)};
      for (const s of scenes) {
        const sel = '#scene-' + s.idx;
        const ovSel = '#ov-layer-' + s.idx;
        const ovLayer = document.getElementById('ov-layer-' + s.idx);
        const trDur = Math.max(0.15, Number(s.transitionDur || 0.35));
        for (const bgPrefix of ['sc-bg-', 'sc-vid-']) {
          const scMedia = document.getElementById(bgPrefix + s.idx);
          if (scMedia) {
            tl.to(scMedia, { opacity: ${project.backdrop?.opacity ?? 0.46}, duration: trDur }, Math.max(0.02, s.start));
            if (!s.isLast) tl.to(scMedia, { opacity: 0, duration: 0.25 }, Math.max(s.start + 0.5, s.end - 0.22));
          }
        }
        const tStart = Math.max(0.02, s.start);
        if (s.idx > 0 && s.transition === 'slide') {
          tl.fromTo(sel, { opacity: 0, x: 140 }, { opacity: 1, x: 0, duration: trDur, ease: 'power3.out' }, tStart);
        } else if (s.idx > 0 && s.transition === 'zoom') {
          tl.fromTo(sel, { opacity: 0, scale: 1.18 }, { opacity: 1, scale: 1, duration: trDur, ease: 'power2.out' }, tStart);
        } else if (s.idx > 0 && (s.transition === 'black' || s.transition === 'flash') && transOverlay) {
          const col = s.transition === 'flash' ? 'rgba(0,193,205,0.45)' : '#000000';
          tl.set(transOverlay, { backgroundColor: col }, Math.max(0, tStart - trDur * 0.5));
          tl.to(transOverlay, { opacity: 0.92, duration: trDur * 0.45 }, Math.max(0, tStart - trDur * 0.45));
          tl.to(sel, { opacity: 1, duration: 0.12 }, tStart);
          tl.to(transOverlay, { opacity: 0, duration: trDur * 0.55 }, tStart);
        } else {
          tl.to(sel, { opacity: 1, duration: s.transition === 'none' ? 0.04 : trDur, ease: 'power2.out' }, tStart);
        }
        if (ovLayer) tl.to(ovLayer, { opacity: 1, duration: 0.25, ease: 'power2.out' }, Math.max(0.02, s.start));
        const cards = document.querySelectorAll(sel + ' .sc-anim-card, ' + sel + ' .hero-icon-wrap, ' + ovSel + ' .free-ov');
        if (cards.length && s.anim !== 'none') {
          const fromVars = s.anim === 'pop'
            ? { scale: 0.82, opacity: 0, duration: 0.42, stagger: 0.18, ease: 'back.out(1.6)' }
            : s.anim === 'zoom-in'
              ? { scale: 1.14, opacity: 0, duration: 0.45, stagger: 0.18, ease: 'power2.out' }
              : s.anim === 'slide-left'
                ? { x: 48, opacity: 0, duration: 0.42, stagger: 0.2, ease: 'power3.out' }
                : s.anim === 'fade'
                  ? { opacity: 0, duration: 0.45, stagger: 0.18, ease: 'power1.out' }
                  : { y: 28, opacity: 0, duration: 0.45, stagger: 0.22, ease: 'power3.out' };
          tl.from(cards, fromVars, s.start + 0.16);
        }
        if (!s.isLast) {
          tl.to(sel, { opacity: 0, y: -18, duration: 0.28, ease: 'power2.in' }, Math.max(s.start + 0.5, s.end - 0.22));
          if (ovLayer) tl.to(ovLayer, { opacity: 0, duration: 0.24, ease: 'power2.in' }, Math.max(s.start + 0.5, s.end - 0.22));
        }
        const cap = document.getElementById('cap-' + s.idx);
        if (cap) {
          tl.fromTo(cap, { opacity: 0 }, { opacity: s.capOpacity ?? 1, duration: 0.18, ease: 'power2.out' }, s.capStart);
          const words = cap.querySelectorAll('.kw');
          if (words.length > 0) {
            const spanDur = Math.max(0.4, (s.capEnd - s.capStart) * 0.92);
            const step = spanDur / words.length;
            words.forEach((w, wi) => {
              const wt = s.capStart + wi * step;
              tl.to(w, { color: '#00E5CC', backgroundColor: 'rgba(0,229,204,0.22)', scale: 1.07, duration: Math.min(0.12, step * 0.6) }, wt);
              tl.to(w, { color: '#FFFFFF', backgroundColor: 'rgba(0,0,0,0)', scale: 1.0, duration: 0.1 }, wt + step);
            });
          }
          tl.to(cap, { opacity: 0, duration: 0.16, ease: 'power2.in' }, s.capEnd);
        }
      }
      window.__timelines['main'] = tl;
    </script>
  </div>
</body>
</html>`;

  fs.writeFileSync(path.join(hfDir, 'index.html'), html, 'utf8');
  return path.join(hfDir, 'index.html');
}

export async function renderStudioMp4(
  project,
  { quality = 'standard', resolution = null, fps: reqFps = null, sceneIndex = null, onProgress = () => {} } = {}
) {
  const { dir } = resolveProjectDir(project.slug);
  const workDir = ensureDir(path.join(dir, 'work'));
  const outputDir = ensureDir(path.join(dir, 'output'));
  const isSingleScene = sceneIndex !== null && sceneIndex !== undefined && project.scenes[sceneIndex];
  const hfDir = ensureDir(path.join(workDir, isSingleScene ? `studio-hf-sc-${sceneIndex}` : 'studio-hf'));

  onProgress({ pct: 8, message: 'Chuẩn bị âm thanh & kiểm tra tài nguyên máy...' });
  const doc = await runDoctor();
  const workers = doc.recommendedHyperframesWorkers || 1;

  let workingProject = project;
  const voiceAbs = project.audio?.voiceFile ? path.resolve(dir, project.audio.voiceFile) : '';
  if (!voiceAbs || !fs.existsSync(voiceAbs)) {
    onProgress({ pct: 12, message: 'Chưa có file giọng đọc — đang tự tạo giọng đọc...' });
    const res = await generateVoiceoverForProject(project, (p) =>
      onProgress({ pct: 12 + Math.round(p.pct * 0.2), message: p.message })
    );
    workingProject = res.project;
  }

  let renderProj = workingProject;
  if (isSingleScene) {
    const targetSc = { ...workingProject.scenes[sceneIndex] };
    const scDur = Math.max(2, Number(targetSc.durationSec || 6));
    let slicedVoiceRel = '';
    const masterVoice = workingProject.audio?.voiceFile ? path.resolve(dir, workingProject.audio.voiceFile) : '';
    if (targetSc.voicePartFile && fs.existsSync(path.resolve(dir, targetSc.voicePartFile))) {
      slicedVoiceRel = targetSc.voicePartFile;
    } else if (masterVoice && fs.existsSync(masterVoice)) {
      const sliceWav = path.join(workDir, `preview-voice-sc-${sceneIndex}.wav`);
      await runProcess('ffmpeg', [
        '-y', '-ss', String(targetSc.startSec || 0), '-t', String(scDur),
        '-i', masterVoice, '-ar', '48000', '-ac', '2', sliceWav,
      ]);
      slicedVoiceRel = `work/preview-voice-sc-${sceneIndex}.wav`;
    }
    targetSc.startSec = 0;
    targetSc.endSec = scDur;
    renderProj = {
      ...workingProject,
      totalDurationSec: scDur,
      audio: { ...workingProject.audio, voiceFile: slicedVoiceRel },
      scenes: [targetSc],
    };
  }

  const { bgmPath: defaultBgm, sfxPath } = ensureDefaultAudioStems(dir, renderProj.totalDurationSec);
  const isDraft = quality === 'draft' || resolution === '720p' || isSingleScene;
  const scaleDown = resolution === '720p' ? 2 / 3 : resolution === '1080p' ? 1 : isDraft ? 2 / 3 : 1;
  const fps = String(reqFps && [24, 25, 30, 60].includes(Number(reqFps)) ? Number(reqFps) : isDraft ? 24 : 30);

  onProgress({ pct: 35, message: isSingleScene ? `Biên dịch nhanh Cảnh ${sceneIndex + 1}...` : `Biên dịch đồ họa (${isDraft ? '720p Nháp' : '1080p Chuẩn'})...` });
  compileHyperFramesHtml(renderProj, hfDir, { includeCaptions: true, scaleDown });

  const rawMp4 = path.join(workDir, isSingleScene ? `studio-hf-sc-${sceneIndex}.mp4` : 'studio-hf-raw.mp4');
  const npxCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js');
  const useNodeNpx = fs.existsSync(npxCli);
  const hfArgs = [
    '--yes', 'hyperframes', 'render', hfDir,
    '--quality', isDraft ? 'draft' : quality,
    '--fps', fps,
    '--workers', String(workers),
    '--output', rawMp4,
  ];
  onProgress({ pct: 42, message: `Đang render HyperFrames (${fps}fps, quality=${isDraft ? 'draft' : quality})...` });
  if (useNodeNpx) {
    await runProcess(process.execPath, [npxCli, ...hfArgs]);
  } else {
    const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    await runProcess(npxCmd, hfArgs, { shell: process.platform === 'win32' });
  }

  const outFileName = isSingleScene
    ? `${workingProject.slug}-scene-${sceneIndex + 1}-preview.mp4`
    : `${workingProject.slug}-${workingProject.aspect.replace(':', 'x')}.mp4`;
  const finalMp4 = path.join(outputDir, outFileName);
  const bgmFile = workingProject.audio?.bgmFile ? path.resolve(dir, workingProject.audio.bgmFile) : defaultBgm;

  const sfxCues = !isSingleScene && workingProject.audio?.sfxEnabled
    ? workingProject.scenes.slice(1, 4).map((sc) => ({
        file: sfxPath,
        at: Number((sc.startSec + 0.12).toFixed(3)),
        volume: 0.28,
        label: sc.badge || sc.id,
      }))
    : [];
  const sfxJsonPath = path.join(workDir, 'studio-sfx.json');
  fs.writeFileSync(sfxJsonPath, JSON.stringify(sfxCues, null, 2) + '\n', 'utf8');

  onProgress({ pct: 86, message: 'Đang mix âm thanh (-14 LUFS + ducking)...' });
  const mixRes = await cmdMixAudio([rawMp4], {
    out: finalMp4,
    bgm: workingProject.audio?.bgmEnabled && fs.existsSync(bgmFile) ? bgmFile : undefined,
    'bgm-volume': workingProject.audio?.bgmVolume ?? 0.16,
    duck: workingProject.audio?.duck !== false,
    'fade-in': isSingleScene ? 0.2 : 0.8,
    'fade-out': isSingleScene ? 0.5 : (workingProject.audio?.fadeOut ?? 1.5),
    lufs: workingProject.audio?.lufs ?? -14,
    sfx: sfxCues.length ? sfxJsonPath : undefined,
  });

  if (isSingleScene) {
    onProgress({ pct: 100, message: `Xong xem thử Cảnh ${sceneIndex + 1}!` });
    return { ok: true, isScenePreview: true, previewFile: outFileName, output: finalMp4, probe: mixRes.probe, project: workingProject };
  }

  onProgress({ pct: 95, message: 'Đang xuất ảnh lưới QA contact-sheet...' });
  const qaSheet = path.join(workDir, 'studio-qa.png');
  await cmdContactSheet([finalMp4], { tiles: '3x2', width: 320, out: qaSheet });

  const saved = saveProject({
    ...workingProject,
    artifacts: {
      ...(workingProject.artifacts || {}),
      mp4: finalMp4,
      qaSheet,
      lastRenderedAt: new Date().toISOString(),
    },
  });

  onProgress({ pct: 100, message: 'Hoàn tất render MP4!' });
  return { ok: true, output: finalMp4, qaSheet, probe: mixRes.probe, project: saved };
}

function findChromeBin() {
  for (const envVar of ['CHROME_PATH', 'PUPPETEER_EXECUTABLE_PATH', 'CHROME_BIN']) {
    const p = process.env[envVar];
    if (p && fs.existsSync(p)) return p;
  }
  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
        : ['/usr/local/bin/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', 'google-chrome', 'chromium', 'chromium-browser'];
  for (const c of candidates) {
    if (c.includes(path.sep) || c.includes('/')) {
      if (fs.existsSync(c)) return c;
    } else {
      const found = findExecutable(c);
      if (found) return found;
    }
  }
  if (process.platform === 'linux') {
    const pwRoot = path.join(os.homedir(), '.cache', 'ms-playwright');
    if (fs.existsSync(pwRoot)) {
      try {
        const dirs = fs.readdirSync(pwRoot).filter((d) => d.startsWith('chromium-')).sort().reverse();
        for (const d of dirs) {
          const bin = path.join(pwRoot, d, 'chrome-linux', 'chrome');
          if (fs.existsSync(bin)) return bin;
        }
      } catch {}
    }
  }
  return null;
}

export async function exportStudioCapCutLayered(project, { installCapCut = false, onProgress = () => {} } = {}) {
  const { dir } = resolveProjectDir(project.slug);
  const workDir = ensureDir(path.join(dir, 'work'));
  const outputDir = ensureDir(path.join(dir, 'output'));
  const layersDir = ensureDir(path.join(workDir, 'studio-capcut-layers'));

  onProgress({ pct: 10, message: 'Chuẩn bị tài nguyên âm thanh & phụ đề...' });
  const { bgmPath: defaultBgm, sfxPath } = ensureDefaultAudioStems(dir, project.totalDurationSec);

  const srtPath = path.join(workDir, 'captions.srt');
  const srtLines = project.scenes
    .map((sc, i) => `${i + 1}\n${formatSrtTime(sc.startSec + 0.15)} --> ${formatSrtTime(Math.max(sc.startSec + 0.5, sc.endSec - 0.12))}\n${sc.caption || sc.narration}\n`)
    .join('\n');
  fs.writeFileSync(srtPath, srtLines, 'utf8');

  const isVertical = project.aspect !== '16:9';
  const W = isVertical ? 1080 : 1920;
  const H = isVertical ? 1920 : 1080;
  const cardWidth = isVertical ? 904 : 1480;
  const primary = project.brand?.primaryColor || '#00B884';
  const bgBase = project.brand?.bgColor || '#081526';
  const absBg = project.backdrop?.image ? path.resolve(dir, project.backdrop.image) : '';
  const bgUrl = absBg && fs.existsSync(absBg) ? pathToFileURL(absBg).href : '';

function buildIndividualSceneSubElements(sc) {
  const cards = sc.cards || [];
  if (sc.type === 'hero-alert') {
    const out = [`<div class="hero-icon-wrap">${buildHeroIconSvg(sc)}</div>`];
    if (sc.subtext) out.push(`<div class="source-strip">${escapeHtml(sc.subtext)}</div>`);
    return out;
  }
  if (sc.type === 'compare') {
    return cards.map(
      (c, i) => `<div class="glass-card card-${c.tone || (i === 0 ? 'red' : 'green')}"><div class="compare-title">${escapeHtml(c.title)}</div>${c.tag ? `<div class="compare-tag tag-${c.tone || 'green'}">${escapeHtml(c.tag)}</div>` : ''}${c.desc ? `<div class="compare-desc">${escapeHtml(c.desc)}</div>` : ''}</div>`
    );
  }
  if (sc.type === 'meters') {
    const out = [];
    if (sc.limitLabel) out.push(`<div class="limit-banner"><span class="limit-label">${escapeHtml(sc.limitLabel)}</span><span class="limit-val">${escapeHtml(sc.limitValue)}</span></div>`);
    for (const c of cards) {
      out.push(`<div class="meter-card"><div class="meter-top"><span class="meter-range">${escapeHtml(c.title)}</span><span class="meter-status st-${c.tone || 'green'}">${escapeHtml(c.tag || '')}</span></div><div class="bar-track"><div class="bar-fill fill-${c.tone || 'green'}" style="width:${Math.min(100, Math.max(12, Number(c.barPct || 65)))}%"></div></div></div>`);
    }
    if (sc.formula) out.push(`<div class="formula-box">${escapeHtml(sc.formula)}</div>`);
    return out;
  }
  if (sc.type === 'cta') {
    return [buildSceneCardHtml(sc)];
  }
  return cards.map(
    (c, i) => `<div class="glass-card card-${c.tone || 'green'} check-item"><div class="check-num num-${c.tone || 'green'}">${escapeHtml(c.icon || String(i + 1))}</div><div><div class="check-title">${escapeHtml(c.title)}</div>${c.desc ? `<div class="check-desc">${escapeHtml(c.desc)}</div>` : ''}</div></div>`
  );
}
  const fontFamily = project.brand?.fontFamily || 'Be Vietnam Pro';
  const sliceIds = ['el-backdrop', 'el-top-bar', 'el-bottom-bar'];
  const sceneElementPlan = [];
  const sceneSlicesHtml = project.scenes
    .map((sc, idx) => {
      const scWithBrand = { ...sc, _brandHotline: project.brand?.hotline, _brandWebsite: project.brand?.website };
      const subHtmls = buildIndividualSceneSubElements(scWithBrand);
      const cardIds = subHtmls.map((htmlFrag, cIdx) => {
        const id = `el-s${idx}-c${cIdx}`;
        sliceIds.push(id);
        return { id, htmlFrag };
      });
      const ovIds = (sc.overlays || []).map((ov, oIdx) => {
        const id = `el-s${idx}-ov${oIdx}`;
        sliceIds.push(id);
        const rawOv = buildOverlayHtml(ov, dir, null).replace(/style="[^"]*"/, 'style="position:relative;display:inline-block"');
        return { id, ov, htmlFrag: rawOv };
      });
      sceneElementPlan.push({ idx, cardIds: cardIds.map((x) => x.id), ovEntries: ovIds.map((x) => ({ id: x.id, ov: x.ov })) });
      return [
        ...cardIds.map((x) => `<div id="${x.id}" class="slice-cards">${x.htmlFrag}</div>`),
        ...ovIds.map((x) => `<div id="${x.id}" style="display:inline-block">${x.htmlFrag}</div>`),
      ].join('\n');
    })
    .join('\n');

  const sheetHtml = `<!DOCTYPE html>
<html lang="${project.language || 'vi'}"><head><meta charset="UTF-8" />
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Be+Vietnam+Pro:wght@500;700;800;900&family=Inter:wght@500;700;800;900&family=Montserrat:wght@600;700;800;900&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${W + 80}px; background: transparent !important; font-family: "${escapeHtml(fontFamily)}", "Be Vietnam Pro", "Inter", sans-serif; color: #F8FAFC; }
  .wrap { padding: 20px; display: flex; flex-direction: column; gap: 24px; align-items: flex-start; }
  #el-backdrop { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: radial-gradient(circle at 50% 18%, #143258 0%, ${bgBase} 58%, #050C17 100%); }
  #el-backdrop img { position: absolute; inset: 0; width: ${W}px; height: ${H}px; object-fit: cover; opacity: ${project.backdrop?.opacity ?? 0.46}; }
  #el-backdrop .scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(6,16,30,0.78) 0%, rgba(6,16,30,0.54) 45%, rgba(6,16,30,0.92) 86%, rgba(5,12,24,0.98) 100%); }
  #el-top-bar { width: ${cardWidth}px; height: 76px; padding: 0 22px; border-radius: 20px; background: rgba(11,27,50,0.9); border: 1.5px solid rgba(52,211,153,0.34); display: flex; align-items: center; justify-content: space-between; }
  .brand-name { font-size: 25px; font-weight: 800; color: #FFF; }
  .brand-sub { font-size: 15px; color: #94A3B8; }
  .top-pill { padding: 9px 18px; border-radius: 999px; background: rgba(0,184,132,0.2); border: 1px solid ${primary}; font-size: 17px; font-weight: 700; color: #6EE7B7; }
  #el-bottom-bar { width: ${cardWidth}px; padding: 14px 20px; border-radius: 16px; background: rgba(8,21,38,0.82); border: 1px solid rgba(52,211,153,0.26); display: flex; justify-content: space-between; font-size: 21px; font-weight: 700; color: #CBD5E1; }
  .footer-hotline { color: #34D399; font-weight: 800; }
  .slice-cards { width: ${cardWidth}px; display: flex; flex-direction: column; gap: 16px; }
  .hero-icon-wrap { display: flex; justify-content: center; }
  .source-strip { text-align: center; padding: 16px 24px; border-radius: 18px; background: rgba(15,36,64,0.92); border: 1.5px solid rgba(148,163,184,0.3); font-size: 23px; font-weight: 700; }
  .glass-card { padding: 26px 30px; border-radius: 24px; background: rgba(11,26,48,0.92); border: 1.5px solid rgba(148,163,184,0.28); }
  .card-red { background: rgba(56,16,26,0.92); border: 2px solid rgba(248,113,113,0.72); }
  .card-green { background: rgba(7,44,38,0.92); border: 2px solid rgba(52,211,153,0.72); }
  .card-amber { background: rgba(54,34,10,0.92); border: 2px solid rgba(251,191,36,0.72); }
  .compare-title { font-size: 34px; font-weight: 900; color: #FFF; }
  .compare-tag { display: inline-block; margin-top: 8px; padding: 5px 14px; border-radius: 9px; font-size: 20px; font-weight: 800; color: #FFF; }
  .tag-red { background: #DC2626; } .tag-green { background: #059669; } .tag-amber { background: #D97706; }
  .compare-desc { font-size: 22px; color: #CBD5E1; margin-top: 8px; line-height: 1.38; }
  .limit-banner { display: flex; justify-content: space-between; align-items: center; padding: 20px 26px; border-radius: 20px; background: rgba(15,36,64,0.94); border: 1.5px solid rgba(52,211,153,0.55); }
  .limit-label { font-size: 24px; font-weight: 700; color: #CBD5E1; } .limit-val { font-size: 34px; font-weight: 900; color: #34D399; }
  .meter-list { display: flex; flex-direction: column; gap: 14px; }
  .meter-card { padding: 20px 24px; border-radius: 20px; background: rgba(11,26,48,0.94); border: 1.5px solid rgba(148,163,184,0.28); }
  .meter-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  .meter-range { font-size: 30px; font-weight: 900; }
  .meter-status { font-size: 21px; font-weight: 800; padding: 5px 14px; border-radius: 999px; }
  .st-green { background: rgba(16,185,129,0.25); color: #6EE7B7; } .st-amber { background: rgba(245,158,11,0.25); color: #FDE68A; } .st-red { background: rgba(239,68,68,0.25); color: #FECACA; }
  .bar-track { width: 100%; height: 14px; border-radius: 999px; background: rgba(148,163,184,0.22); overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 999px; }
  .fill-green { background: linear-gradient(90deg,#059669,#34D399); } .fill-amber { background: linear-gradient(90deg,#D97706,#FBBF24); } .fill-red { background: linear-gradient(90deg,#DC2626,#F87171); }
  .formula-box { padding: 18px 22px; border-radius: 18px; background: rgba(7,44,38,0.94); border: 1.5px solid #34D399; text-align: center; font-size: 22px; font-weight: 800; color: #A7F3D0; }
  .check-item { display: flex; align-items: flex-start; gap: 20px; }
  .check-num { width: 62px; height: 62px; border-radius: 16px; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 900; color: #FFF; flex-shrink: 0; }
  .num-red { background: #DC2626; } .num-amber { background: #D97706; } .num-green { background: #059669; }
  .check-title { font-size: 30px; font-weight: 900; color: #FFF; }
  .check-desc { font-size: 22px; color: #E2E8F0; margin-top: 6px; line-height: 1.38; }
  .cta-card { padding: 38px 32px; border-radius: 30px; background: rgba(9,25,45,0.95); border: 2px solid ${primary}; display: flex; flex-direction: column; align-items: center; gap: 18px; text-align: center; }
  .cta-logo { font-size: 50px; font-weight: 900; }
  .cta-tagline { font-size: 24px; color: #CBD5E1; font-weight: 600; }
  .cta-services { width: 100%; padding: 18px 22px; border-radius: 18px; background: rgba(255,255,255,0.06); display: flex; flex-direction: column; gap: 10px; text-align: left; font-size: 24px; font-weight: 700; }
  .cta-hotline { width: 100%; padding: 20px; border-radius: 18px; background: linear-gradient(90deg,#059669,${primary}); font-size: 36px; font-weight: 900; }
  .cta-web { font-size: 23px; font-weight: 700; color: #6EE7B7; }
</style></head><body>
  <div id="el-backdrop">${bgUrl ? `<img src="${bgUrl}" alt="" />` : ''}<div class="scrim"></div></div>
  <div class="wrap">
    <div id="el-top-bar"><div><div class="brand-name">${escapeHtml(project.brand?.name)}</div><div class="brand-sub">${escapeHtml(project.brand?.subtitle)}</div></div><div class="top-pill">AI STUDIO</div></div>
    <div id="el-bottom-bar"><span>${escapeHtml(project.brand?.name)} • ${escapeHtml(project.brand?.website)}</span><span class="footer-hotline">Hotline: ${escapeHtml(project.brand?.hotline)}</span></div>
    ${sceneSlicesHtml}
  </div>
</body></html>`;

  const sheetPath = path.join(layersDir, 'slice-sheet.html');
  fs.writeFileSync(sheetPath, sheetHtml, 'utf8');

  onProgress({ pct: 32, message: 'Đang tách từng họa tiết PNG nền trong suốt bằng Chrome CDP...' });
  const chromeBin = findChromeBin();
  if (!chromeBin) throw new Error('Chrome/Edge not found for slicing transparent CapCut layers.');
  const port = 9500 + Math.floor(Math.random() * 350);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-cc-'));
  const chrome = spawn(
    chromeBin,
    ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`, `--window-size=${W + 120},9000`, 'about:blank'],
    { stdio: 'ignore', windowsHide: true }
  );

  const sliced = {};
  try {
    let wsUrl = null;
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        const pages = await res.json();
        const page = pages.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!wsUrl) throw new Error('Could not connect to Chrome CDP for layer slicing.');

    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    let mid = 1;
    const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data.toString());
      if (m.id && pending.has(m.id)) {
        const { resolve, reject } = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) reject(new Error(m.error.message));
        else resolve(m.result);
      }
    });
    const cdp = (method, params = {}) => new Promise((resolve, reject) => {
      const id = mid++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

    await cdp('Page.enable');
    await cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    await cdp('Emulation.setDeviceMetricsOverride', { width: W + 120, height: 9000, deviceScaleFactor: 1, mobile: false });
    await cdp('Page.navigate', { url: pathToFileURL(sheetPath).href });
    await new Promise((r) => setTimeout(r, 900));
    await cdp('Runtime.evaluate', { expression: 'document.fonts.ready', awaitPromise: true });
    await new Promise((r) => setTimeout(r, 200));

    for (const id of sliceIds) {
      const ev = await cdp('Runtime.evaluate', {
        expression: `(() => { const el = document.getElementById(${JSON.stringify(id)}); if(!el) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, width: Math.ceil(r.width), height: Math.ceil(r.height) }; })()`,
        returnByValue: true,
      });
      const box = ev.result.value;
      if (!box || box.width <= 0 || box.height <= 0) continue;
      const shot = await cdp('Page.captureScreenshot', {
        format: 'png',
        clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 },
        fromSurface: true,
        captureBeyondViewport: true,
      });
      const outPng = path.join(layersDir, `${id}.png`);
      fs.writeFileSync(outPng, Buffer.from(shot.data, 'base64'));
      sliced[id] = { file: `${id}.png`, width: box.width, height: box.height };
    }
    ws.close();
  } finally {
    chrome.kill();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  onProgress({ pct: 72, message: 'Đang ráp dự án CapCut PC đa track (họa tiết + tiêu đề + phụ đề + audio)...' });
  const dur = Math.max(3, Number(project.totalDurationSec || 10));
  const absBgVid = project.backdrop?.video ? path.resolve(dir, project.backdrop.video) : '';
  const hasBgVid = Boolean(absBgVid && fs.existsSync(absBgVid));
  if (hasBgVid) {
    fs.copyFileSync(absBgVid, path.join(layersDir, path.basename(absBgVid)));
  }
  const visualTracks = [
    {
      name: '01_Backdrop',
      items: [
        hasBgVid
          ? { id: 'bg-vid', label: 'Video Nen', file: path.basename(absBgVid), start: 0, end: dur, cx: W / 2, cy: H / 2, width: W, height: H }
          : { id: 'bg', label: 'Nen', file: sliced['el-backdrop'].file, start: 0, end: dur, cx: W / 2, cy: H / 2, width: W, height: H },
      ],
    },
  ];
  if (project.brand?.showHeader !== false && sliced['el-top-bar']) {
    visualTracks.push({
      name: '02_Header',
      items: [{ id: 'header', label: 'Header Brand', file: sliced['el-top-bar'].file, start: 0, end: dur, cx: W / 2, cy: isVertical ? 186 : 92, width: sliced['el-top-bar'].width, height: sliced['el-top-bar'].height }],
    });
  }
  if (project.brand?.showFooter !== false && sliced['el-bottom-bar']) {
    visualTracks.push({
      name: '03_Footer_Hotline',
      items: [{ id: 'footer', label: 'Hotline Bar', file: sliced['el-bottom-bar'].file, start: 0, end: dur, cx: W / 2, cy: isVertical ? 1522 : H - 72, width: sliced['el-bottom-bar'].width, height: sliced['el-bottom-bar'].height }],
    });
  }

  const slotBuckets = [];
  const overlayItems = [];
  const badgeItems = [];
  const headlineItems = [];

  project.scenes.forEach((sc, idx) => {
    const plan = sceneElementPlan[idx] || { cardIds: [], ovEntries: [] };
    const badgeLay = sc.layout?.badge || {};
    const headLay = sc.layout?.headline || {};
    const cardsLay = sc.layout?.cards || {};

    if (cardsLay.visible !== false && plan.cardIds.length) {
      const cardInfos = plan.cardIds.map((id) => sliced[id]).filter(Boolean);
      const totalStackH = cardInfos.reduce((acc, ci) => acc + ci.height, 0) + Math.max(0, cardInfos.length - 1) * 18;
      const centerStackY = (isVertical ? 855 : 590) + (cardsLay.dy || 0);
      let cursorTop = centerStackY - totalStackH / 2;

      cardInfos.forEach((cInfo, cIdx) => {
        if (!slotBuckets[cIdx]) slotBuckets[cIdx] = [];
        const staggerStart = Number(Math.min(sc.endSec - 0.4, sc.startSec + cIdx * 0.32).toFixed(3));
        const itemCy = Math.round(cursorTop + cInfo.height / 2);
        cursorTop += cInfo.height + 18;
        slotBuckets[cIdx].push({
          id: `sc-${idx}-card-${cIdx + 1}`,
          label: `Canh ${idx + 1} - The ${cIdx + 1}`,
          file: cInfo.file,
          start: staggerStart,
          end: sc.endSec,
          cx: W / 2 + (cardsLay.dx || 0),
          cy: itemCy,
          width: Math.round(cInfo.width * (cardsLay.scale || 1)),
          height: Math.round(cInfo.height * (cardsLay.scale || 1)),
        });
      });
    }

    plan.ovEntries.forEach(({ id, ov }, oIdx) => {
      const oInfo = sliced[id];
      if (!oInfo) return;
      overlayItems.push({
        id: `sc-${idx}-ov-${oIdx + 1}`,
        label: `Sticker ${oIdx + 1}`,
        file: oInfo.file,
        start: Number(Math.min(sc.endSec - 0.3, sc.startSec + 0.25).toFixed(3)),
        end: sc.endSec,
        cx: Math.round(ov.x || W / 2),
        cy: Math.round(ov.y || H / 2),
        width: Math.round(oInfo.width * (ov.scale || 1)),
        height: Math.round(oInfo.height * (ov.scale || 1)),
      });
    });

    if (sc.badge && badgeLay.visible !== false) {
      const bgMap = { red: '#7F1D1D', green: '#064E3B', amber: '#78350F' };
      const fgMap = { red: '#FECACA', green: '#A7F3D0', amber: '#FDE68A' };
      badgeItems.push({
        text: sc.badge,
        start: sc.startSec,
        end: sc.endSec,
        cx: W / 2 + (badgeLay.dx || 0),
        cy: (isVertical ? 320 : 190) + (badgeLay.dy || 0),
        fontSize: 6,
        color: badgeLay.color || fgMap[sc.badgeTone] || '#A7F3D0',
        bgColor: bgMap[sc.badgeTone] || '#064E3B',
        bgAlpha: 0.9,
      });
    }
    if (sc.headline && sc.type !== 'cta' && headLay.visible !== false) {
      headlineItems.push({
        text: sc.headline,
        start: sc.startSec,
        end: sc.endSec,
        cx: W / 2 + (headLay.dx || 0),
        cy: (isVertical ? 430 : 285) + (headLay.dy || 0),
        fontSize: isVertical ? 12 : 11,
        color: headLay.color || '#FFFFFF',
      });
    }
  });

  slotBuckets.forEach((items, slotIdx) => {
    if (items.length) visualTracks.push({ name: `0${4 + slotIdx}_Card_Layer_${slotIdx + 1}`, items });
  });
  if (overlayItems.length) {
    visualTracks.push({ name: '09_Stickers_Overlays', items: overlayItems });
  }

  const layersJsonPath = path.join(layersDir, 'layers.json');
  fs.writeFileSync(
    layersJsonPath,
    JSON.stringify(
      {
        name: `${project.slug}_CapCut`,
        durationSec: dur,
        canvas: { width: W, height: H, fps: 30 },
        visualTracks,
        textTracks: [
          { name: 'Badges', items: badgeItems },
          { name: 'Headlines', items: headlineItems },
        ],
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  const sfxCues = project.audio?.sfxEnabled
    ? project.scenes.slice(1, 4).map((sc) => ({ file: sfxPath, at: Number((sc.startSec + 0.12).toFixed(3)), volume: 0.28, label: sc.badge }))
    : [];
  const sfxJsonPath = path.join(workDir, 'studio-sfx.json');
  fs.writeFileSync(sfxJsonPath, JSON.stringify(sfxCues, null, 2) + '\n', 'utf8');

  const voiceFile = project.audio?.voiceFile ? path.resolve(dir, project.audio.voiceFile) : undefined;
  const bgmFile = project.audio?.bgmFile ? path.resolve(dir, project.audio.bgmFile) : defaultBgm;
  const capcutOutDir = path.join(outputDir, `${project.slug}_CapCut_Layered`);

  const ccRes = await exportCapCutProject({
    name: `${project.slug}_AI_Studio`,
    layers: layersJsonPath,
    voice: voiceFile && fs.existsSync(voiceFile) ? voiceFile : undefined,
    bgm: project.audio?.bgmEnabled && fs.existsSync(bgmFile) ? bgmFile : undefined,
    bgmVolume: project.audio?.bgmVolume ?? 0.16,
    fadeIn: 0.8,
    fadeOut: project.audio?.fadeOut ?? 1.5,
    sfx: sfxCues.length ? sfxJsonPath : undefined,
    srt: srtPath,
    outDir: capcutOutDir,
    installCapCut: process.platform === 'linux' ? false : installCapCut,
  });

  const saved = saveProject({
    ...project,
    artifacts: {
      ...(project.artifacts || {}),
      capcutDir: ccRes.projectDir,
      installedCapCutDir: ccRes.installedCapCutDir,
    },
  });

  onProgress({ pct: 100, message: 'Xuất dự án CapCut tách lớp thành công!' });
  return { ...ccRes, project: saved };
}
