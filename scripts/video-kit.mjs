#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportCapCutProject, installPortableCapCutProject, writePortableCapCutInstaller } from './capcut-export.mjs';
import { detectWhisperCpp } from './doctor.mjs';
import {
  ensureDir,
  escapeFfmpegFilterPath,
  findExecutable,
  formatAssTime,
  formatTime,
  loadDotEnv,
  parseCliArgs,
  parseSrt,
  probeMedia,
  REPO_ROOT,
  runProcess,
  writeSrt,
} from './lib/media.mjs';

loadDotEnv(REPO_ROOT);

function slugify(input) {
  return String(input || 'project')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'project';
}

function readTemplate(name, replacements = {}) {
  const tplPath = path.join(REPO_ROOT, 'templates', name);
  let text = fs.existsSync(tplPath) ? fs.readFileSync(tplPath, 'utf8') : '';
  for (const [key, value] of Object.entries(replacements)) {
    text = text.replaceAll(`{{${key}}}`, String(value ?? ''));
  }
  return text;
}

export async function cmdProbe(positionals, flags) {
  const input = positionals[0];
  if (!input) throw new Error('Usage: video-kit probe <media-file> [--loudness] [--json]');
  return probeMedia(input, { loudness: Boolean(flags.loudness) });
}

export async function cmdInitProject(positionals, flags) {
  const slug = slugify(positionals[0]);
  const projectDir = path.join(REPO_ROOT, 'projects', slug);
  const rawDir = ensureDir(path.join(projectDir, 'raw'));
  const workDir = ensureDir(path.join(projectDir, 'work'));
  const outputDir = ensureDir(path.join(projectDir, 'output'));

  let sourceDest = '(drop source video into raw/)';
  let refDest = '(optional)';

  if (flags.source) {
    const srcAbs = path.resolve(flags.source);
    if (!fs.existsSync(srcAbs)) throw new Error(`Source file not found: ${srcAbs}`);
    if (flags.link) {
      sourceDest = srcAbs;
    } else {
      const target = path.join(rawDir, path.basename(srcAbs));
      if (!fs.existsSync(target)) fs.copyFileSync(srcAbs, target);
      sourceDest = path.relative(projectDir, target).replace(/\\/g, '/');
    }
  }

  if (flags.ref) {
    const refAbs = path.resolve(flags.ref);
    if (!fs.existsSync(refAbs)) throw new Error(`Reference file not found: ${refAbs}`);
    if (flags.link) {
      refDest = refAbs;
    } else {
      const target = path.join(rawDir, `ref-${path.basename(refAbs)}`);
      if (!fs.existsSync(target)) fs.copyFileSync(refAbs, target);
      refDest = path.relative(projectDir, target).replace(/\\/g, '/');
    }
  }

  const briefPath = path.join(projectDir, 'BRIEF.md');
  if (!fs.existsSync(briefPath)) {
    fs.writeFileSync(
      briefPath,
      readTemplate('BRIEF.template.md', {
        SLUG: slug,
        SOURCE_PATH: sourceDest,
        REF_PATH: refDest,
      }),
      'utf8'
    );
  }

  const draftPlanPath = path.join(projectDir, 'DRAFT-PLAN.md');
  if (!fs.existsSync(draftPlanPath)) {
    fs.writeFileSync(draftPlanPath, readTemplate('DRAFT-PLAN.template.md'), 'utf8');
  }

  const edlPath = path.join(projectDir, 'edl.json');
  if (!fs.existsSync(edlPath)) {
    fs.writeFileSync(
      edlPath,
      JSON.stringify(
        {
          version: '1.0',
          project: slug,
          source: sourceDest,
          status: 'draft',
          keep: [],
        },
        null,
        2
      ) + '\n',
      'utf8'
    );
  }

  return {
    ok: true,
    slug,
    projectDir,
    rawDir,
    workDir,
    outputDir,
    files: { briefPath, draftPlanPath, edlPath },
    source: sourceDest,
    reference: refDest,
  };
}

export async function cmdExtractAudio(positionals, flags) {
  const input = positionals[0];
  if (!input) throw new Error('Usage: video-kit extract-audio <video> [--out <audio.wav>] [--format wav|mp3]');
  const absIn = path.resolve(input);
  if (!fs.existsSync(absIn)) throw new Error(`Input file not found: ${absIn}`);

  const fmt = String(flags.format || (flags.out && path.extname(flags.out).slice(1)) || 'wav').toLowerCase();
  const outPath = path.resolve(
    flags.out || path.join(path.dirname(absIn), `${path.parse(absIn).name}.audio.${fmt}`)
  );
  ensureDir(path.dirname(outPath));

  const args =
    fmt === 'mp3'
      ? ['-y', '-i', absIn, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', outPath]
      : ['-y', '-i', absIn, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', outPath];

  if (flags['dry-run']) {
    return { ok: true, dryRun: true, command: ['ffmpeg', ...args], output: outPath };
  }

  await runProcess('ffmpeg', args);
  const probe = await probeMedia(outPath);
  return { ok: true, output: outPath, probe };
}

async function transcribeViaOpenAiCompatible({ url, apiKey, model, audioPath, lang, providerName }) {
  const form = new FormData();
  const bytes = fs.readFileSync(audioPath);
  const mime = audioPath.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav';
  form.append('file', new Blob([bytes], { type: mime }), path.basename(audioPath));
  form.append('model', model);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'segment');
  form.append('timestamp_granularities[]', 'word');
  if (lang && lang !== 'auto') form.append('language', lang);

  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${providerName} transcription failed (${res.status}): ${errText}`);
  }
  const data = await res.json();
  const segments = (data.segments || []).map((s) => ({
    start: Number((s.start ?? 0).toFixed(3)),
    end: Number((s.end ?? 0).toFixed(3)),
    text: String(s.text || '').trim(),
  }));
  const words = (data.words || []).map((w) => ({
    word: String(w.word || w.text || '').trim(),
    start: Number((w.start ?? 0).toFixed(3)),
    end: Number((w.end ?? 0).toFixed(3)),
  }));
  return {
    provider: providerName,
    language: data.language || lang || 'unknown',
    durationSec: Number((data.duration ?? segments.at(-1)?.end ?? 0).toFixed(3)),
    text: String(data.text || segments.map((s) => s.text).join(' ')).trim(),
    segments,
    words,
  };
}

async function transcribeViaElevenLabs({ apiKey, audioPath, lang }) {
  const form = new FormData();
  const bytes = fs.readFileSync(audioPath);
  form.append('file', new Blob([bytes], { type: 'audio/mpeg' }), path.basename(audioPath));
  form.append('model_id', 'scribe_v1');
  if (lang && lang !== 'auto') form.append('language_code', lang);

  const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
    method: 'POST',
    headers: { 'xi-api-key': apiKey },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`ElevenLabs transcription failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const words = (data.words || [])
    .filter((w) => w.type === 'word' || !w.type)
    .map((w) => ({
      word: String(w.text || '').trim(),
      start: Number((w.start ?? 0).toFixed(3)),
      end: Number((w.end ?? 0).toFixed(3)),
    }))
    .filter((w) => w.word);

  // Group words into ~8-word caption segments
  const segments = [];
  for (let i = 0; i < words.length; i += 8) {
    const chunk = words.slice(i, i + 8);
    segments.push({
      start: chunk[0].start,
      end: chunk[chunk.length - 1].end,
      text: chunk.map((w) => w.word).join(' '),
    });
  }

  return {
    provider: 'elevenlabs',
    language: data.language_code || lang || 'unknown',
    durationSec: Number((words.at(-1)?.end ?? 0).toFixed(3)),
    text: String(data.text || '').trim(),
    segments,
    words,
  };
}

async function transcribeViaGemini({ apiKey, audioPath, lang }) {
  const bytes = fs.readFileSync(audioPath);
  if (bytes.length > 18 * 1024 * 1024) {
    throw new Error('Audio exceeds 18 MB for inline Gemini transcription; convert to compressed MP3 first or use Groq/OpenAI/Whisper.');
  }
  const model = process.env.GEMINI_TRANSCRIBE_MODEL || 'gemini-2.5-flash';
  const mime = audioPath.endsWith('.mp3') ? 'audio/mp3' : 'audio/wav';
  const prompt = `Transcribe this audio verbatim${lang && lang !== 'auto' ? ` in language "${lang}"` : ''}. Return ONLY valid JSON with shape {"language":"...","segments":[{"start":0.0,"end":2.5,"text":"..."}]}. Timestamps must be numeric seconds.`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mime, data: bytes.toString('base64') } },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    }
  );
  if (!res.ok) {
    throw new Error(`Gemini transcription failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const parsed = JSON.parse(rawText);
  const segments = (parsed.segments || []).map((s) => ({
    start: Number(Number(s.start || 0).toFixed(3)),
    end: Number(Number(s.end || 0).toFixed(3)),
    text: String(s.text || '').trim(),
  }));
  return {
    provider: 'gemini',
    language: parsed.language || lang || 'unknown',
    durationSec: Number((segments.at(-1)?.end ?? 0).toFixed(3)),
    text: segments.map((s) => s.text).join(' '),
    segments,
    words: [],
  };
}

const WHISPER_HALLUCINATION_RE =
  /(hãy subscribe|đăng ký kênh|cảm ơn các bạn đã theo dõi|cảm ơn các bạn đã xem|la la school|ghiền mì gõ|subtitles by|amara\.org|thank you for watching)/i;

function filterSilenceHallucinations(segments, silences = []) {
  return segments.filter((seg) => {
    const txt = String(seg.text || '').trim();
    if (!txt) return false;
    if (WHISPER_HALLUCINATION_RE.test(txt)) return false;
    const dur = Math.max(0.01, seg.end - seg.start);
    let silentOverlap = 0;
    for (const sil of silences) {
      const ov = Math.max(0, Math.min(seg.end, sil.end) - Math.max(seg.start, sil.start));
      silentOverlap += ov;
    }
    if (silentOverlap / dur >= 0.85) return false;
    return true;
  });
}

export async function cmdTranscribe(positionals, flags) {
  const input = positionals[0];
  if (!input) {
    throw new Error(
      'Usage: video-kit transcribe <media|file.srt> [--provider auto|whisper-cpp|srt|groq|openai|gemini|elevenlabs|whisper-local|hyperframes] [--lang auto|vi|en] [--vocab "Sang, Repio, Heybay"] [--out-dir <dir>]'
    );
  }
  const absIn = path.resolve(input);
  if (!fs.existsSync(absIn)) throw new Error(`Input file not found: ${absIn}`);

  const outDir = ensureDir(path.resolve(flags['out-dir'] || path.dirname(absIn)));
  const stem = path.parse(absIn).name;
  const lang = String(flags.lang || 'auto');
  const vocab = flags.vocab ? String(flags.vocab).trim() : '';
  let provider = String(flags.provider || 'auto').toLowerCase();

  if (/\.(srt|vtt)$/i.test(absIn)) {
    provider = 'srt';
  }

  const whisperCpp = detectWhisperCpp();
  if (provider === 'auto') {
    if (whisperCpp.ready) provider = 'whisper-cpp';
    else if (process.env.GROQ_API_KEY) provider = 'groq';
    else if (process.env.OPENAI_API_KEY) provider = 'openai';
    else if (process.env.ELEVENLABS_API_KEY) provider = 'elevenlabs';
    else if (process.env.GEMINI_API_KEY) provider = 'gemini';
    else if (findExecutable('whisper')) provider = 'whisper-local';
    else {
      throw new Error(
        'No transcription provider configured. Options:\n' +
          '  1. Local whisper.cpp (~/.gemini/tools/whisper-cpp/Release/whisper-cli.exe + ggml-*.bin)\n' +
          '  2. Add GROQ_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY, or ELEVENLABS_API_KEY to .env\n' +
          '  3. Pass an existing subtitle file: `node scripts/video-kit.mjs transcribe subs.srt --out-dir <dir>`'
      );
    }
  }

  let transcript;
  if (provider === 'srt') {
    const raw = fs.readFileSync(absIn, 'utf8').replace(/^WEBVTT[^\n]*\n+/, '');
    const segments = parseSrt(raw);
    transcript = {
      provider: 'srt-import',
      language: lang,
      durationSec: Number((segments.at(-1)?.end ?? 0).toFixed(3)),
      text: segments.map((s) => s.text).join(' '),
      segments,
      words: [],
    };
  } else if (provider === 'whisper-cpp') {
    if (!whisperCpp.ready) {
      throw new Error('whisper.cpp binary or GGML model not found. Run setup or check `npm run doctor`.');
    }
    // Pre-scan silences so we can strip Whisper silence hallucinations (07:11 video lesson!)
    const silRes = await cmdDetectSilences([absIn], { noise: '-34dB', 'min-silence': 0.8 });
    const tmpWav = path.join(outDir, `${stem}.whisper16k.wav`);
    const outPrefix = path.join(outDir, `${stem}.wcpp`);
    await runProcess('ffmpeg', ['-y', '-i', absIn, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', tmpWav]);
    try {
      const threads = String(Math.min(8, Math.max(2, Math.floor(os.cpus().length / 2))));
      const wArgs = [
        '-m', whisperCpp.model,
        '-f', tmpWav,
        '-t', threads,
        '-mc', '0',
        '-sns',
        '-nth', '0.55',
        '-ojf',
        '-of', outPrefix,
      ];
      if (lang !== 'auto') wArgs.push('-l', lang);
      else wArgs.push('-l', 'auto');
      if (vocab) {
        wArgs.push('--prompt', `Từ riêng chính xác: ${vocab}.`, '--carry-initial-prompt');
      }
      await runProcess(whisperCpp.bin, wArgs);
      const wJsonPath = `${outPrefix}.json`;
      const raw = JSON.parse(fs.readFileSync(wJsonPath, 'utf8'));
      const rawSegs = (raw.transcription || []).map((item) => ({
        start: Number(((item.offsets?.from ?? 0) / 1000).toFixed(3)),
        end: Number(((item.offsets?.to ?? 0) / 1000).toFixed(3)),
        text: String(item.text || '').trim(),
        tokens: item.tokens || [],
      }));
      const cleanSegs = filterSilenceHallucinations(rawSegs, silRes.keep ? [] : []);
      // Also check against actual silent spans between keep segments
      const silentSpans = [];
      let prevEnd = 0;
      for (const k of silRes.keep || []) {
        if (k.start - prevEnd >= 0.7) silentSpans.push({ start: prevEnd, end: k.start });
        prevEnd = k.end;
      }
      if (silRes.originalDurationSec - prevEnd >= 0.7) {
        silentSpans.push({ start: prevEnd, end: silRes.originalDurationSec });
      }
      const filtered = filterSilenceHallucinations(cleanSegs, silentSpans);
      const words = filtered.flatMap((seg) =>
        (seg.tokens || [])
          .filter((tk) => tk.text && !String(tk.text).startsWith('[_'))
          .map((tk) => ({
            word: String(tk.text).trim(),
            start: Number(((tk.offsets?.from ?? seg.start * 1000) / 1000).toFixed(3)),
            end: Number(((tk.offsets?.to ?? seg.end * 1000) / 1000).toFixed(3)),
          }))
          .filter((w) => w.word.length > 0)
      );
      const segments = filtered.map(({ tokens, ...rest }) => rest);
      transcript = {
        provider: 'whisper-cpp',
        model: path.basename(whisperCpp.model),
        language: raw.result?.language || lang,
        vocabUsed: vocab || null,
        durationSec: Number((segments.at(-1)?.end ?? silRes.originalDurationSec ?? 0).toFixed(3)),
        text: segments.map((s) => s.text).join(' '),
        segments,
        words,
      };
      if (fs.existsSync(wJsonPath)) fs.unlinkSync(wJsonPath);
    } finally {
      if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
    }
  } else if (provider === 'whisper-local') {
    const whisperBin = findExecutable('whisper');
    if (!whisperBin) throw new Error('Local `whisper` CLI not found on PATH.');
    const args = [absIn, '--output_dir', outDir, '--output_format', 'json', '--word_timestamps', 'True'];
    if (lang !== 'auto') args.push('--language', lang);
    await runProcess(whisperBin, args);
    const jsonFile = path.join(outDir, `${stem}.json`);
    const raw = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
    const segments = (raw.segments || []).map((s) => ({
      start: Number((s.start ?? 0).toFixed(3)),
      end: Number((s.end ?? 0).toFixed(3)),
      text: String(s.text || '').trim(),
    }));
    const words = (raw.segments || []).flatMap((s) =>
      (s.words || []).map((w) => ({
        word: String(w.word || '').trim(),
        start: Number((w.start ?? 0).toFixed(3)),
        end: Number((w.end ?? 0).toFixed(3)),
      }))
    );
    transcript = {
      provider: 'whisper-local',
      language: raw.language || lang,
      durationSec: Number((segments.at(-1)?.end ?? 0).toFixed(3)),
      text: String(raw.text || '').trim(),
      segments,
      words,
    };
  } else if (provider === 'hyperframes') {
    const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    const args = ['--yes', 'hyperframes', 'transcribe', absIn];
    if (lang !== 'auto') args.push('--language', lang);
    const { stdout } = await runProcess(npxCmd, args, { cwd: outDir });
    return { ok: true, provider: 'hyperframes', outDir, stdout: stdout.trim() };
  } else {
    // Extract compact MP3 for API providers (fast upload, under 25 MB limit)
    const tmpMp3 = path.join(outDir, `${stem}.transcribe-temp.mp3`);
    await runProcess('ffmpeg', ['-y', '-i', absIn, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '64k', tmpMp3]);
    try {
      if (provider === 'groq') {
        if (!process.env.GROQ_API_KEY) throw new Error('GROQ_API_KEY is not set in environment or .env');
        transcript = await transcribeViaOpenAiCompatible({
          url: 'https://api.groq.com/openai/v1/audio/transcriptions',
          apiKey: process.env.GROQ_API_KEY,
          model: 'whisper-large-v3-turbo',
          audioPath: tmpMp3,
          lang,
          providerName: 'groq',
        });
      } else if (provider === 'openai') {
        if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not set in environment or .env');
        transcript = await transcribeViaOpenAiCompatible({
          url: 'https://api.openai.com/v1/audio/transcriptions',
          apiKey: process.env.OPENAI_API_KEY,
          model: 'whisper-1',
          audioPath: tmpMp3,
          lang,
          providerName: 'openai',
        });
      } else if (provider === 'elevenlabs') {
        if (!process.env.ELEVENLABS_API_KEY) throw new Error('ELEVENLABS_API_KEY is not set in environment or .env');
        transcript = await transcribeViaElevenLabs({
          apiKey: process.env.ELEVENLABS_API_KEY,
          audioPath: tmpMp3,
          lang,
        });
      } else if (provider === 'gemini') {
        if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set in environment or .env');
        transcript = await transcribeViaGemini({
          apiKey: process.env.GEMINI_API_KEY,
          audioPath: tmpMp3,
          lang,
        });
      } else {
        throw new Error(`Unsupported transcription provider: ${provider}`);
      }
    } finally {
      if (fs.existsSync(tmpMp3)) fs.unlinkSync(tmpMp3);
    }
  }

  const jsonPath = path.join(outDir, `${stem}.transcript.json`);
  const srtPath = path.join(outDir, `${stem}.srt`);
  fs.writeFileSync(jsonPath, JSON.stringify(transcript, null, 2) + '\n', 'utf8');
  fs.writeFileSync(srtPath, writeSrt(transcript.segments), 'utf8');

  return {
    ok: true,
    provider: transcript.provider,
    language: transcript.language,
    segmentCount: transcript.segments.length,
    wordCount: transcript.words.length,
    durationSec: transcript.durationSec,
    files: { jsonPath, srtPath },
  };
}

export async function cmdDetectSilences(positionals, flags) {
  const input = positionals[0];
  if (!input) throw new Error('Usage: video-kit detect-silences <media> [--noise -32dB] [--min-silence 0.55] [--pad 0.16] [--out edl.json]');
  const absIn = path.resolve(input);
  const probe = await probeMedia(absIn);
  const noise = String(flags.noise || '-32dB');
  const minSilence = Number(flags['min-silence'] ?? 0.55);
  const pad = Number(flags.pad ?? 0.16);

  const { stderr } = await runProcess(
    'ffmpeg',
    ['-hide_banner', '-i', absIn, '-af', `silencedetect=noise=${noise}:d=${minSilence}`, '-f', 'null', '-'],
    { allowNonZero: true }
  );

  const silences = [];
  let currentStart = null;
  for (const line of stderr.split(/\r?\n/)) {
    const sMatch = line.match(/silence_start:\s*([0-9.]+)/);
    if (sMatch) {
      currentStart = Number(sMatch[1]);
      continue;
    }
    const eMatch = line.match(/silence_end:\s*([0-9.]+)/);
    if (eMatch && currentStart !== null) {
      silences.push({ start: currentStart, end: Number(eMatch[1]) });
      currentStart = null;
    }
  }
  if (currentStart !== null && currentStart < probe.durationSec) {
    silences.push({ start: currentStart, end: probe.durationSec });
  }

  // Build keep segments by leaving natural breath padding around each silence cut
  const keep = [];
  let cursor = 0;
  for (const sil of silences) {
    const cutStart = Math.min(probe.durationSec, sil.start + pad);
    const cutEnd = Math.max(cutStart, sil.end - pad);
    if (cutEnd - cutStart < 0.05) continue;
    if (cutStart - cursor >= 0.1) {
      keep.push({
        id: `seg-${String(keep.length + 1).padStart(2, '0')}`,
        start: Number(cursor.toFixed(3)),
        end: Number(cutStart.toFixed(3)),
        label: `Speech segment ${keep.length + 1}`,
      });
    }
    cursor = cutEnd;
  }
  if (probe.durationSec - cursor >= 0.1) {
    keep.push({
      id: `seg-${String(keep.length + 1).padStart(2, '0')}`,
      start: Number(cursor.toFixed(3)),
      end: Number(probe.durationSec.toFixed(3)),
      label: `Speech segment ${keep.length + 1}`,
    });
  }

  const keptDurationSec = Number(keep.reduce((acc, s) => acc + (s.end - s.start), 0).toFixed(3));
  const removedSec = Number(Math.max(0, probe.durationSec - keptDurationSec).toFixed(3));
  const removedPct = probe.durationSec > 0 ? Number(((removedSec / probe.durationSec) * 100).toFixed(1)) : 0;

  const edl = {
    version: '1.0',
    source: absIn,
    status: 'draft',
    params: { noise, minSilence, pad },
    originalDurationSec: probe.durationSec,
    keptDurationSec,
    removedSec,
    removedPct,
    silenceCount: silences.length,
    keep,
  };

  if (flags.out) {
    const outPath = path.resolve(flags.out);
    ensureDir(path.dirname(outPath));
    fs.writeFileSync(outPath, JSON.stringify(edl, null, 2) + '\n', 'utf8');
    edl.edlPath = outPath;
  }

  return edl;
}

export async function cmdContactSheet(positionals, flags) {
  const input = positionals[0];
  if (!input) throw new Error('Usage: video-kit contact-sheet <video> [--tiles 3x2] [--width 360] --out sheet.png');
  const absIn = path.resolve(input);
  const probe = await probeMedia(absIn);
  if (!probe.video) throw new Error(`No video stream found in ${absIn}`);

  const tilesRaw = String(flags.tiles || '3x2');
  const m = tilesRaw.match(/^(\d+)x(\d+)$/i);
  if (!m) throw new Error(`Invalid --tiles format "${tilesRaw}". Use e.g. 3x2 or 4x4.`);
  const cols = Number(m[1]);
  const rows = Number(m[2]);
  const totalFrames = cols * rows;
  const tileWidth = Number(flags.width || 360);
  const outPath = path.resolve(flags.out || path.join(path.dirname(absIn), `${path.parse(absIn).name}.contact-sheet.png`));
  ensureDir(path.dirname(outPath));

  const duration = Math.max(0.2, probe.durationSec);
  const sampleFps = Math.max(0.01, totalFrames / duration);
  const vf = `fps=${sampleFps.toFixed(5)},scale=${tileWidth}:-2:flags=lanczos,tile=${cols}x${rows}:padding=6:margin=6:color=0x111111`;

  const args = ['-y', '-i', absIn, '-frames:v', '1', '-vf', vf, outPath];
  if (flags['dry-run']) {
    return { ok: true, dryRun: true, command: ['ffmpeg', ...args], output: outPath };
  }

  await runProcess('ffmpeg', args);
  return {
    ok: true,
    output: outPath,
    tiles: `${cols}x${rows}`,
    durationSec: probe.durationSec,
    sizeBytes: fs.statSync(outPath).size,
  };
}

export async function cmdAnalyzeRef(positionals, flags) {
  const input = positionals[0];
  if (!input) throw new Error('Usage: video-kit analyze-ref <ref-video> [--out-dir <dir>] [--threshold 0.35] [--tiles 4x4]');
  const absIn = path.resolve(input);
  const outDir = ensureDir(path.resolve(flags['out-dir'] || path.join(path.dirname(absIn), `${path.parse(absIn).name}-ref-analysis`)));
  const keyframesDir = ensureDir(path.join(outDir, 'keyframes'));
  const threshold = Number(flags.threshold ?? 0.35);
  const tiles = String(flags.tiles || '4x4');

  const probe = await probeMedia(absIn, { loudness: true });
  if (!probe.video) throw new Error(`No video stream in reference file: ${absIn}`);

  // Detect scene cuts
  const { stderr } = await runProcess(
    'ffmpeg',
    ['-hide_banner', '-i', absIn, '-vf', `select='gt(scene,${threshold})',showinfo`, '-f', 'null', '-'],
    { allowNonZero: true }
  );

  const cutTimes = [];
  for (const line of stderr.split(/\r?\n/)) {
    const m = line.match(/pts_time:([0-9.]+)/);
    if (m) {
      const t = Number(Number(m[1]).toFixed(3));
      if (t > 0.1 && (cutTimes.length === 0 || t - cutTimes[cutTimes.length - 1] >= 0.25)) {
        cutTimes.push(t);
      }
    }
  }

  const boundaries = [0, ...cutTimes, probe.durationSec];
  const shotLengths = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const len = Number((boundaries[i + 1] - boundaries[i]).toFixed(3));
    if (len > 0) shotLengths.push(len);
  }
  const sceneCount = Math.max(1, shotLengths.length);
  const avgShotSec = Number((shotLengths.reduce((a, b) => a + b, 0) / sceneCount).toFixed(2));
  const minShotSec = shotLengths.length ? Number(Math.min(...shotLengths).toFixed(2)) : probe.durationSec;
  const maxShotSec = shotLengths.length ? Number(Math.max(...shotLengths).toFixed(2)) : probe.durationSec;

  const sheetPath = path.join(outDir, 'contact-sheet.png');
  await cmdContactSheet([absIn], { tiles, width: 320, out: sheetPath });

  // Extract up to 6 representative full-size keyframes (opening + evenly spaced / cuts)
  const samplePoints = [0.2];
  if (cutTimes.length > 0) {
    const step = Math.max(1, Math.floor(cutTimes.length / 5));
    for (let i = 0; i < cutTimes.length && samplePoints.length < 6; i += step) {
      samplePoints.push(Math.min(Math.max(0, probe.durationSec - 0.1), cutTimes[i] + 0.15));
    }
  } else {
    for (let i = 1; i <= 4; i++) {
      samplePoints.push(Number(((probe.durationSec * i) / 5).toFixed(2)));
    }
  }

  const keyframes = [];
  for (let i = 0; i < samplePoints.length; i++) {
    const t = Math.min(Math.max(0, samplePoints[i]), Math.max(0, probe.durationSec - 0.05));
    const kfPath = path.join(keyframesDir, `frame-${String(i + 1).padStart(2, '0')}-${t.toFixed(1)}s.png`);
    await runProcess('ffmpeg', ['-y', '-ss', String(t), '-i', absIn, '-frames:v', '1', kfPath]);
    keyframes.push({ timeSec: Number(t.toFixed(2)), path: kfPath });
  }

  const metrics = {
    ok: true,
    source: absIn,
    probe,
    sceneThreshold: threshold,
    sceneCount,
    cutTimestamps: cutTimes,
    avgShotSec,
    minShotSec,
    maxShotSec,
    pacingLabel: avgShotSec <= 2.2 ? 'fast-cut' : avgShotSec <= 4.5 ? 'medium-dynamic' : 'long-hold',
    contactSheet: sheetPath,
    keyframes,
  };

  const metricsPath = path.join(outDir, 'reference-metrics.json');
  fs.writeFileSync(metricsPath, JSON.stringify(metrics, null, 2) + '\n', 'utf8');

  const styleDocPath = path.join(outDir, 'REFERENCE-STYLE.md');
  const styleMd = readTemplate('REFERENCE-STYLE.template.md', {
    REF_FILE: path.basename(absIn),
    DURATION: `${probe.durationSec}s (${probe.durationFormatted})`,
    RESOLUTION: `${probe.video.width}x${probe.video.height}`,
    ASPECT: probe.video.aspectRatio || 'unknown',
    FPS: probe.video.fps || 'unknown',
    SCENE_COUNT: `${sceneCount} (${cutTimes.length} detected cuts @ threshold ${threshold})`,
    AVG_SHOT_LEN: `${avgShotSec}s (min ${minShotSec}s / max ${maxShotSec}s — ${metrics.pacingLabel})`,
    LOUDNESS: probe.loudness
      ? `${probe.loudness.integratedLufs} LUFS (True Peak ${probe.loudness.truePeakDbtp} dBTP)`
      : 'No audio stream',
    CONTACT_SHEET: path.basename(sheetPath),
  });
  fs.writeFileSync(styleDocPath, styleMd, 'utf8');

  return {
    ...metrics,
    files: { metricsPath, styleDocPath, contactSheet: sheetPath, keyframesDir },
  };
}

export async function cmdCut(positionals, flags) {
  const input = positionals[0];
  if (!input || !flags.edl || !flags.out) {
    throw new Error('Usage: video-kit cut <video> --edl <edl.json> --out <cut.mp4> [--dry-run] [--force] [--crf 18]');
  }
  const absIn = path.resolve(input);
  const absEdl = path.resolve(flags.edl);
  const absOut = path.resolve(flags.out);
  if (!fs.existsSync(absIn)) throw new Error(`Input file not found: ${absIn}`);
  if (!fs.existsSync(absEdl)) throw new Error(`EDL file not found: ${absEdl}`);

  const edl = JSON.parse(fs.readFileSync(absEdl, 'utf8'));
  const keep = Array.isArray(edl.keep) ? edl.keep : [];
  if (keep.length === 0) throw new Error('EDL has no `keep` segments.');

  // Enforce Step 3 Approval Gate unless dry-run or explicitly approved/forced
  if (!flags['dry-run'] && !flags.force && edl.status && edl.status !== 'approved') {
    throw new Error(
      `Approval Gate Blocked: EDL status is "${edl.status}". ` +
        'Present DRAFT-PLAN.md to the user first, then set `"status": "approved"` in edl.json (or pass --force when user explicitly authorized cutting).'
    );
  }

  const probe = await probeMedia(absIn);
  const hasAudio = Boolean(probe.audio);
  const crf = String(flags.crf || 18);

  const filterLines = [];
  const concatInputs = [];
  keep.forEach((seg, idx) => {
    const start = Math.max(0, Number(seg.start));
    const end = Math.min(probe.durationSec, Number(seg.end));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new Error(`Invalid segment #${idx + 1}: start=${seg.start}, end=${seg.end}`);
    }
    filterLines.push(`[0:v]trim=start=${start.toFixed(3)}:end=${end.toFixed(3)},setpts=PTS-STARTPTS[v${idx}];`);
    if (hasAudio) {
      filterLines.push(`[0:a]atrim=start=${start.toFixed(3)}:end=${end.toFixed(3)},asetpts=PTS-STARTPTS[a${idx}];`);
      concatInputs.push(`[v${idx}][a${idx}]`);
    } else {
      concatInputs.push(`[v${idx}]`);
    }
  });

  if (hasAudio) {
    filterLines.push(`${concatInputs.join('')}concat=n=${keep.length}:v=1:a=1[outv][outa]`);
  } else {
    filterLines.push(`${concatInputs.join('')}concat=n=${keep.length}:v=1:a=0[outv]`);
  }

  const filterGraph = filterLines.join('\n');
  const filterScriptPath = `${absOut}.filter.txt`;
  const useFilterFile = filterGraph.length >= 12000;
  const expectedDurationSec = Number(keep.reduce((acc, s) => acc + (Number(s.end) - Number(s.start)), 0).toFixed(3));

  const args = [
    '-y',
    '-i', absIn,
    ...(useFilterFile ? ['-/filter_complex', filterScriptPath] : ['-filter_complex', filterGraph]),
    '-map', '[outv]',
    ...(hasAudio ? ['-map', '[outa]'] : []),
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', crf,
    '-pix_fmt', 'yuv420p',
    ...(hasAudio ? ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] : []),
    '-movflags', '+faststart',
    absOut,
  ];

  if (flags['dry-run']) {
    return {
      ok: true,
      dryRun: true,
      segmentCount: keep.length,
      expectedDurationSec,
      filterGraph,
      command: ['ffmpeg', ...args],
      output: absOut,
    };
  }

  ensureDir(path.dirname(absOut));
  if (useFilterFile) fs.writeFileSync(filterScriptPath, filterGraph + '\n', 'utf8');
  try {
    await runProcess('ffmpeg', args);
  } finally {
    if (useFilterFile && fs.existsSync(filterScriptPath)) fs.unlinkSync(filterScriptPath);
  }

  const outProbe = await probeMedia(absOut);
  return {
    ok: true,
    output: absOut,
    segmentCount: keep.length,
    expectedDurationSec,
    actualDurationSec: outProbe.durationSec,
    probe: outProbe,
  };
}

export async function cmdMixAudio(positionals, flags) {
  const input = positionals[0];
  if (!input || !flags.out) {
    throw new Error(
      'Usage: video-kit mix-audio <video> [--bgm <music.mp3>] [--bgm-volume 0.14] [--duck] [--fade-in 0.8] [--fade-out 1.5] [--lufs -14] [--sfx <sfx.json>] --out <mixed.mp4>'
    );
  }
  const absIn = path.resolve(input);
  const absOut = path.resolve(flags.out);
  const probe = await probeMedia(absIn);
  if (!probe.audio) throw new Error(`Input has no voice/audio stream: ${absIn}`);

  const bgmPath = flags.bgm ? path.resolve(flags.bgm) : null;
  if (bgmPath && !fs.existsSync(bgmPath)) throw new Error(`BGM file not found: ${bgmPath}`);

  const sfxCues = [];
  if (flags.sfx) {
    const sfxJsonPath = path.resolve(flags.sfx);
    if (!fs.existsSync(sfxJsonPath)) throw new Error(`SFX JSON not found: ${sfxJsonPath}`);
    const parsed = JSON.parse(fs.readFileSync(sfxJsonPath, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('SFX JSON must be an array of { file, at, volume }.');
    for (const cue of parsed) {
      const cuePath = path.resolve(path.dirname(sfxJsonPath), cue.file);
      const resolved = fs.existsSync(cuePath) ? cuePath : path.resolve(cue.file);
      if (!fs.existsSync(resolved)) throw new Error(`SFX cue file not found: ${cue.file}`);
      sfxCues.push({
        file: resolved,
        at: Math.max(0, Number(cue.at || 0)),
        volume: Number(cue.volume ?? 0.25),
      });
    }
  }

  const bgmVol = Number(flags['bgm-volume'] ?? 0.14);
  const duck = Boolean(flags.duck);
  const fadeIn = Math.max(0, Number(flags['fade-in'] ?? 0.6));
  const fadeOut = Math.max(0, Number(flags['fade-out'] ?? 1.5));
  const targetLufs = Number(flags.lufs ?? -14);
  const dur = probe.durationSec;

  const args = ['-y', '-i', absIn];
  let inputIdx = 1;
  let bgmIdx = null;
  if (bgmPath) {
    args.push('-stream_loop', '-1', '-i', bgmPath);
    bgmIdx = inputIdx++;
  }
  const sfxIndices = [];
  for (const cue of sfxCues) {
    args.push('-i', cue.file);
    sfxIndices.push({ idx: inputIdx++, cue });
  }

  const filters = [];
  const mixInputs = [];

  // Normalize voice format to stereo 48kHz and gently clean rumble
  filters.push(`[0:a]aformat=sample_rates=48000:channel_layouts=stereo,highpass=f=75[v_clean];`);

  if (bgmIdx !== null) {
    const fadeOutStart = Math.max(0, dur - fadeOut);
    const fadeChain = [
      `aformat=sample_rates=48000:channel_layouts=stereo`,
      `atrim=0:${dur.toFixed(3)}`,
      `asetpts=PTS-STARTPTS`,
      `volume=${bgmVol}`,
      ...(fadeIn > 0 ? [`afade=t=in:st=0:d=${fadeIn.toFixed(2)}`] : []),
      ...(fadeOut > 0 ? [`afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${Math.min(fadeOut, dur).toFixed(2)}`] : []),
    ].join(',');
    filters.push(`[${bgmIdx}:a]${fadeChain}[bgm_base];`);

    if (duck) {
      filters.push(`[v_clean]asplit=2[v_main][v_sc];`);
      filters.push(`[bgm_base][v_sc]sidechaincompress=threshold=0.03:ratio=5:attack=25:release=350:makeup=1[bgm_ready];`);
      mixInputs.push('[v_main]', '[bgm_ready]');
    } else {
      mixInputs.push('[v_clean]', '[bgm_base]');
    }
  } else {
    mixInputs.push('[v_clean]');
  }

  sfxIndices.forEach(({ idx, cue }, n) => {
    const delayMs = Math.round(cue.at * 1000);
    filters.push(
      `[${idx}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${cue.volume},adelay=${delayMs}|${delayMs}[sfx${n}];`
    );
    mixInputs.push(`[sfx${n}]`);
  });

  if (mixInputs.length > 1) {
    filters.push(
      `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=2:normalize=0,loudnorm=I=${targetLufs}:TP=-1.0:LRA=11[aout]`
    );
  } else {
    filters.push(`${mixInputs[0]}loudnorm=I=${targetLufs}:TP=-1.0:LRA=11[aout]`);
  }

  const filterGraph = filters.join('\n');
  const filterScriptPath = `${absOut}.mix-filter.txt`;
  const useFilterFile = filterGraph.length >= 12000;

  args.push(
    ...(useFilterFile ? ['-/filter_complex', filterScriptPath] : ['-filter_complex', filterGraph]),
    ...(probe.video ? ['-map', '0:v', '-c:v', 'copy'] : []),
    '-map', '[aout]',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-movflags', '+faststart',
    absOut
  );

  if (flags['dry-run']) {
    return { ok: true, dryRun: true, filterGraph, command: ['ffmpeg', ...args], output: absOut };
  }

  ensureDir(path.dirname(absOut));
  if (useFilterFile) fs.writeFileSync(filterScriptPath, filterGraph + '\n', 'utf8');
  try {
    await runProcess('ffmpeg', args);
  } finally {
    if (useFilterFile && fs.existsSync(filterScriptPath)) fs.unlinkSync(filterScriptPath);
  }

  const outProbe = await probeMedia(absOut, { loudness: true });
  return {
    ok: true,
    output: absOut,
    settings: { bgm: bgmPath, bgmVol, duck, fadeIn, fadeOut, targetLufs, sfxCount: sfxCues.length },
    probe: outProbe,
  };
}

export async function cmdCaption(positionals, flags) {
  const input = positionals[0];
  if (!input || !flags.srt || !flags.out) {
    throw new Error('Usage: video-kit caption <video> --srt <subs.srt> [--style reels|minimal|bold] --out <captioned.mp4>');
  }
  const absIn = path.resolve(input);
  const absSrt = path.resolve(flags.srt);
  const absOut = path.resolve(flags.out);
  if (!fs.existsSync(absSrt)) throw new Error(`SRT file not found: ${absSrt}`);

  const probe = await probeMedia(absIn);
  if (!probe.video) throw new Error(`No video stream in ${absIn}`);

  const w = probe.video.width;
  const h = probe.video.height;
  const isVertical = h > w;
  const style = String(flags.style || (isVertical ? 'reels' : 'minimal')).toLowerCase();
  const cues = parseSrt(fs.readFileSync(absSrt, 'utf8'));
  if (!cues.length) throw new Error(`No subtitle cues parsed from ${absSrt}`);

  // Phone-safe & title-safe ASS styling
  const fontName = String(flags.font || process.env.ASS_FONT_NAME || (process.platform === 'linux' ? 'Noto Sans' : 'Arial'));
  const fontSize =
    style === 'bold'
      ? Math.round(h * (isVertical ? 0.036 : 0.056))
      : style === 'minimal'
        ? Math.round(h * (isVertical ? 0.028 : 0.044))
        : Math.round(h * (isVertical ? 0.033 : 0.05));
  const marginV = isVertical ? Math.round(h * 0.21) : Math.round(h * 0.08);
  const marginH = isVertical ? Math.round(w * 0.09) : Math.round(w * 0.08);
  const borderStyle = style === 'minimal' ? 3 : 1;
  const outline = style === 'bold' ? 4 : 3;
  const shadow = style === 'minimal' ? 0 : 2;
  const backColour = style === 'minimal' ? '&H88000000' : '&H80000000';

  const assHeader = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${w}`,
    `PlayResY: ${h}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${fontName},${fontSize},&H00FFFFFF,&H0000D7FF,&H00101010,${backColour},-1,0,0,0,100,100,0,0,${borderStyle},${outline},${shadow},2,${marginH},${marginH},${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = cues.map((c) => {
    const escaped = c.text.replace(/\r?\n/g, '\\N').replace(/\{/g, '(').replace(/\}/g, ')');
    return `Dialogue: 0,${formatAssTime(c.start)},${formatAssTime(c.end)},Default,,0,0,0,,${escaped}`;
  });

  const assPath = `${absOut}.captions.ass`;
  const vf = `ass='${escapeFfmpegFilterPath(assPath)}'`;
  const args = [
    '-y',
    '-i', absIn,
    '-vf', vf,
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', String(flags.crf || 18),
    '-pix_fmt', 'yuv420p',
    ...(probe.audio ? ['-c:a', 'copy'] : []),
    '-movflags', '+faststart',
    absOut,
  ];

  if (flags['dry-run']) {
    return { ok: true, dryRun: true, cueCount: cues.length, style, command: ['ffmpeg', ...args], output: absOut };
  }

  ensureDir(path.dirname(absOut));
  fs.writeFileSync(assPath, [...assHeader, ...events].join('\n') + '\n', 'utf8');
  try {
    await runProcess('ffmpeg', args);
  } finally {
    if (fs.existsSync(assPath)) fs.unlinkSync(assPath);
  }

  const outProbe = await probeMedia(absOut);
  return { ok: true, output: absOut, cueCount: cues.length, style, probe: outProbe };
}

export async function cmdExport(positionals, flags) {
  const input = positionals[0];
  if (!input || !flags.out) {
    throw new Error('Usage: video-kit export <video> --preset reels|shorts|tiktok|youtube|draft [--fit crop|pad|blur] --out <final.mp4>');
  }
  const absIn = path.resolve(input);
  const absOut = path.resolve(flags.out);
  const preset = String(flags.preset || 'reels').toLowerCase();
  const fit = String(flags.fit || 'crop').toLowerCase();
  const probe = await probeMedia(absIn);
  if (!probe.video) throw new Error(`No video stream in ${absIn}`);

  const PRESETS = {
    reels: { w: 1080, h: 1920, fps: 30, crf: 18, speed: 'medium', lufs: -14 },
    shorts: { w: 1080, h: 1920, fps: 30, crf: 18, speed: 'medium', lufs: -14 },
    tiktok: { w: 1080, h: 1920, fps: 30, crf: 18, speed: 'medium', lufs: -14 },
    youtube: { w: 1920, h: 1080, fps: 30, crf: 18, speed: 'medium', lufs: -14 },
    draft: { w: probe.video.height > probe.video.width ? 540 : 960, h: probe.video.height > probe.video.width ? 960 : 540, fps: 24, crf: 26, speed: 'ultrafast', lufs: -14 },
  };
  const cfg = PRESETS[preset];
  if (!cfg) throw new Error(`Unknown preset "${preset}". Supported: ${Object.keys(PRESETS).join(', ')}`);

  let filterArg;
  if (fit === 'blur') {
    filterArg = [
      '-filter_complex',
      `[0:v]scale=${cfg.w}:${cfg.h}:force_original_aspect_ratio=increase,crop=${cfg.w}:${cfg.h},boxblur=24:4[bg];[0:v]scale=${cfg.w}:${cfg.h}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,fps=${cfg.fps},format=yuv420p[vout]`,
      '-map', '[vout]',
    ];
  } else if (fit === 'pad') {
    filterArg = [
      '-vf',
      `scale=${cfg.w}:${cfg.h}:force_original_aspect_ratio=decrease,pad=${cfg.w}:${cfg.h}:(ow-iw)/2:(oh-ih)/2:color=0x0D0D0D,fps=${cfg.fps},format=yuv420p`,
      '-map', '0:v',
    ];
  } else {
    filterArg = [
      '-vf',
      `scale=${cfg.w}:${cfg.h}:force_original_aspect_ratio=increase,crop=${cfg.w}:${cfg.h},fps=${cfg.fps},format=yuv420p`,
      '-map', '0:v',
    ];
  }

  const args = [
    '-y',
    '-i', absIn,
    ...filterArg,
    ...(probe.audio ? ['-map', '0:a', '-af', `loudnorm=I=${cfg.lufs}:TP=-1.0:LRA=11`, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2'] : []),
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-preset', cfg.speed,
    '-crf', String(flags.crf || cfg.crf),
    '-movflags', '+faststart',
    absOut,
  ];

  if (flags['dry-run']) {
    return { ok: true, dryRun: true, preset, fit, target: cfg, command: ['ffmpeg', ...args], output: absOut };
  }

  ensureDir(path.dirname(absOut));
  await runProcess('ffmpeg', args);
  const outProbe = await probeMedia(absOut, { loudness: Boolean(probe.audio) });

  return {
    ok: true,
    preset,
    fit,
    output: absOut,
    verified:
      outProbe.video?.width === cfg.w &&
      outProbe.video?.height === cfg.h &&
      outProbe.durationSec > 0,
    probe: outProbe,
  };
}

export async function cmdExportCapCut(positionals, flags) {
  const videoPath = flags.video || positionals[0];
  if ((!videoPath && !flags.layers) || !flags.out) {
    throw new Error(
      'Usage: video-kit export-capcut [--video <clean.mp4>] [--edl <edl.json>] [--secondary-video <cam2.mp4>] [--secondary-offset <sec>] [--layers <layers.json>] [--voice <voice.wav>] [--bgm <bgm.mp3>] [--bgm-volume 0.16] [--fade-in 0.8] [--fade-out 1.5] [--sfx <sfx.json>] [--srt <subs.srt>] [--name "Project Name"] --out <capcut-folder> [--install-capcut] [--allow-capcut-open]'
    );
  }
  return exportCapCutProject({
    name: flags.name,
    video: videoPath,
    edl: flags.edl,
    secondaryVideo: flags['secondary-video'],
    secondaryOffsetSec: flags['secondary-offset'] !== undefined ? Number(flags['secondary-offset']) : 0,
    layers: flags.layers,
    voice: flags.voice,
    bgm: flags.bgm,
    bgmVolume: flags['bgm-volume'] !== undefined ? Number(flags['bgm-volume']) : 0.16,
    fadeIn: flags['fade-in'] !== undefined ? Number(flags['fade-in']) : 0.8,
    fadeOut: flags['fade-out'] !== undefined ? Number(flags['fade-out']) : 1.5,
    sfx: flags.sfx,
    srt: flags.srt,
    outDir: flags.out,
    installCapCut: Boolean(flags['install-capcut']),
    allowCapCutOpen: Boolean(flags['allow-capcut-open']),
    capcutDraftRoot: flags['capcut-root'],
  });
}

/**
 * Multi-Camera Clap / Audio Envelope Cross-Correlation Sync (Sang Huỳnh Step 2).
 * Computes `offsetSec` such that: camB_timestamp = camA_timestamp + offsetSec.
 */
export async function cmdSyncMulticam(positionals, flags) {
  const camA = positionals[0] || flags['cam-a'];
  const camB = positionals[1] || flags['cam-b'];
  if (!camA || !camB) {
    throw new Error('Usage: video-kit sync-multicam <camA.mp4> <camB.mp4> [--window 35] [--max-lag 15]');
  }
  const absA = path.resolve(camA);
  const absB = path.resolve(camB);
  const windowSec = Math.max(5, Number(flags.window || 35));
  const maxLagSec = Math.max(2, Number(flags['max-lag'] || 15));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vkit-sync-'));

  const extractEnvelope = async (mediaPath, tag) => {
    const rawPcm = path.join(tmpDir, `${tag}.s16le`);
    await runProcess('ffmpeg', [
      '-y', '-t', String(windowSec), '-i', mediaPath,
      '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', rawPcm,
    ]);
    const buf = fs.readFileSync(rawPcm);
    const samples = buf.length >> 1;
    const step = 80; // 10ms per bin @ 8000Hz -> 100Hz envelope resolution!
    const bins = Math.floor(samples / step);
    const env = new Float64Array(bins);
    let peakVal = 0;
    let peakBin = 0;
    for (let b = 0; b < bins; b++) {
      let sumSq = 0;
      const base = b * step * 2;
      for (let i = 0; i < step; i++) {
        const s = buf.readInt16LE(base + i * 2) / 32768;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / step);
      // Emphasize sharp clap/consonant onsets (positive derivative + energy)
      const onset = b > 0 ? Math.max(0, rms - env[b - 1] * 0.5) : rms;
      env[b] = onset;
      if (onset > peakVal) {
        peakVal = onset;
        peakBin = b;
      }
    }
    return { env, peakTimeSec: Number((peakBin * 0.01).toFixed(3)) };
  };

  try {
    const [a, b] = await Promise.all([extractEnvelope(absA, 'a'), extractEnvelope(absB, 'b')]);
    const maxLagBins = Math.round(maxLagSec * 100);
    let bestLag = 0;
    let bestScore = -1;
    for (let lag = -maxLagBins; lag <= maxLagBins; lag++) {
      let dot = 0;
      let normA = 0;
      let normB = 0;
      for (let i = 0; i < a.env.length; i++) {
        const j = i + lag;
        if (j < 0 || j >= b.env.length) continue;
        const va = a.env[i];
        const vb = b.env[j];
        dot += va * vb;
        normA += va * va;
        normB += vb * vb;
      }
      const denom = Math.sqrt(normA * normB);
      const corr = denom > 1e-9 ? dot / denom : 0;
      if (corr > bestScore) {
        bestScore = corr;
        bestLag = lag;
      }
    }
    const offsetSec = Number((bestLag * 0.01).toFixed(3));
    return {
      ok: true,
      camA: absA,
      camB: absB,
      offsetSec,
      confidence: Number(bestScore.toFixed(4)),
      clapPeakCamASec: a.peakTimeSec,
      clapPeakCamBSec: b.peakTimeSec,
      interpretation:
        offsetSec >= 0
          ? `Cam B started recording ${offsetSec}s earlier than Cam A (seek Cam B +${offsetSec}s to match Cam A).`
          : `Cam B started recording ${Math.abs(offsetSec)}s after Cam A.`,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function normalizeCompareTokens(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function tokenSimilarity(aTokens, bTokens) {
  if (!aTokens.length || !bTokens.length) return 0;
  const setA = new Set(aTokens);
  const setB = new Set(bTokens);
  let inter = 0;
  for (const w of setA) if (setB.has(w)) inter++;
  // Also check prefix restart (speaker stumbled halfway & restarted the exact same opening words!)
  const prefixLen = Math.min(3, aTokens.length, bTokens.length);
  const samePrefix = prefixLen >= 2 && aTokens.slice(0, prefixLen).join(' ') === bTokens.slice(0, prefixLen).join(' ');
  const dice = (2 * inter) / (setA.size + setB.size);
  return samePrefix ? Math.max(dice, 0.68) : dice;
}

/**
 * Stumble & "2-Second Pause" Retake Selector (Sang Huỳnh Step 2).
 * Detects silent gaps + repeated/stumbled sentences in transcript, drops bad earlier takes,
 * keeps the cleanest final take, and writes both `edl.json` (status="draft") and `CUT-LIST.md`!
 */
export async function cmdSelectTakes(positionals, flags) {
  const input = positionals[0];
  if (!input || !flags.out) {
    throw new Error(
      'Usage: video-kit select-takes <video> [--transcript <transcript.json|subs.srt>] [--lang vi] [--vocab "Sang, Repio"] --out <edl.json>'
    );
  }
  const absIn = path.resolve(input);
  const absOut = path.resolve(flags.out);
  const outDir = ensureDir(path.dirname(absOut));

  const silEdl = await cmdDetectSilences([absIn], {
    noise: flags.noise || '-32dB',
    'min-silence': flags['min-silence'] ?? 0.55,
    pad: flags.pad ?? 0.16,
  });

  let segments = [];
  if (flags.transcript) {
    const trAbs = path.resolve(flags.transcript);
    if (/\.srt$/i.test(trAbs)) {
      segments = parseSrt(fs.readFileSync(trAbs, 'utf8'));
    } else {
      const parsed = JSON.parse(fs.readFileSync(trAbs, 'utf8'));
      segments = parsed.segments || [];
    }
  } else {
    const trRes = await cmdTranscribe([absIn], {
      provider: flags.provider || 'auto',
      lang: flags.lang || 'vi',
      vocab: flags.vocab,
      'out-dir': outDir,
    });
    const parsed = JSON.parse(fs.readFileSync(trRes.files.jsonPath, 'utf8'));
    segments = parsed.segments || [];
  }

  const keep = [];
  const droppedRetakes = [];
  if (segments.length > 0) {
    for (let i = 0; i < segments.length; i++) {
      const cur = segments[i];
      const next = segments[i + 1];
      if (next) {
        const gap = next.start - cur.end;
        const sim = tokenSimilarity(normalizeCompareTokens(cur.text), normalizeCompareTokens(next.text));
        // If speaker paused (< 8s, e.g. the 2-second retake pause!) and repeated the same sentence, drop the earlier stumbled take!
        if (gap >= 0.25 && gap <= 8.5 && sim >= 0.54) {
          droppedRetakes.push({
            start: cur.start,
            end: cur.end,
            text: cur.text,
            replacedByStart: next.start,
            replacedByText: next.text,
            similarity: Number(sim.toFixed(2)),
          });
          continue;
        }
      }
      keep.push({
        id: `take-${String(keep.length + 1).padStart(2, '0')}`,
        start: Math.max(0, Number((cur.start - 0.08).toFixed(3))),
        end: Math.min(silEdl.originalDurationSec, Number((cur.end + 0.12).toFixed(3))),
        label: cur.text,
      });
    }
  } else {
    keep.push(...silEdl.keep);
  }

  // Merge tiny micro-gaps (< 0.22s) between consecutive kept sentences for natural flow
  const mergedKeep = [];
  for (const seg of keep) {
    const prev = mergedKeep[mergedKeep.length - 1];
    if (prev && seg.start - prev.end <= 0.22) {
      prev.end = Math.max(prev.end, seg.end);
      prev.label = `${prev.label} ${seg.label}`.trim();
    } else {
      mergedKeep.push({ ...seg });
    }
  }

  const keptDurationSec = Number(mergedKeep.reduce((a, s) => a + (s.end - s.start), 0).toFixed(3));
  const removedSec = Number(Math.max(0, silEdl.originalDurationSec - keptDurationSec).toFixed(3));
  const edl = {
    version: '1.0',
    source: absIn,
    status: flags.approve ? 'approved' : 'draft',
    originalDurationSec: silEdl.originalDurationSec,
    keptDurationSec,
    removedSec,
    removedPct: silEdl.originalDurationSec > 0 ? Number(((removedSec / silEdl.originalDurationSec) * 100).toFixed(1)) : 0,
    silenceCount: silEdl.silenceCount,
    retakeDroppedCount: droppedRetakes.length,
    droppedRetakes,
    keep: mergedKeep,
  };
  fs.writeFileSync(absOut, JSON.stringify(edl, null, 2) + '\n', 'utf8');

  const cutListMdPath = path.join(outDir, 'CUT-LIST.md');
  const md = [
    `# Danh Sách Cắt Thô & Lọc Câu Nói Vấp (Step 3 Approval Gate)`,
    ``,
    `- **Video gốc**: \`${path.basename(absIn)}\` (${silEdl.originalDurationSec}s)`,
    `- **Thời lượng giữ lại**: **${keptDurationSec}s** (Đã loại bỏ **${removedSec}s** khoảng lặng & **${droppedRetakes.length}** câu nói vấp lặp lại)`,
    `- **Trạng thái**: \`${edl.status}\``,
    ``,
    `## 1. Các câu nói vấp / lặp lại đã tự động loại bỏ (${droppedRetakes.length})`,
    droppedRetakes.length
      ? droppedRetakes
          .map(
            (d, i) =>
              `${i + 1}. ✕ \`[${formatTime(d.start)} -> ${formatTime(d.end)}]\` *"${d.text}"* → Thay bằng bản mượt hơn lúc \`${formatTime(d.replacedByStart)}\` (tương đồng ${Math.round(d.similarity * 100)}%)`
          )
          .join('\n')
      : `- Không phát hiện câu nói lặp lại.`,
    ``,
    `## 2. Danh sách các đoạn giữ lại đưa vào CapCut (${mergedKeep.length} đoạn)`,
    ...mergedKeep.map((k, i) => `${i + 1}. ✓ \`[${formatTime(k.start)} -> ${formatTime(k.end)}]\` (${(k.end - k.start).toFixed(1)}s): ${k.label}`),
    ``,
  ].join('\n');
  fs.writeFileSync(cutListMdPath, md, 'utf8');

  return { ...edl, edlPath: absOut, cutListMdPath };
}

/**
 * Highlight-Safe Camera Color Matcher (fixes Sang Huỳnh's 07:46 2-phone color mismatch & overexposure!).
 * Measures YUV luma/chroma averages on reference vs source camera and applies gently clamped EQ + colorbalance.
 */
export async function cmdMatchColor(positionals, flags) {
  const input = positionals[0];
  if (!input || !flags.ref || !flags.out) {
    throw new Error('Usage: video-kit match-color <source-cam.mp4> --ref <target-cam.mp4> --out <matched.mp4> [--dry-run]');
  }
  const absIn = path.resolve(input);
  const absRef = path.resolve(flags.ref);
  const absOut = path.resolve(flags.out);

  const measureYuv = async (vid) => {
    const p = await probeMedia(vid);
    const t = Math.min(2.0, Math.max(0.1, p.durationSec * 0.25));
    const { stderr } = await runProcess(
      'ffmpeg',
      ['-hide_banner', '-ss', String(t), '-i', vid, '-frames:v', '5', '-vf', 'signalstats,metadata=mode=print', '-f', 'null', '-'],
      { allowNonZero: true }
    );
    const avg = (key, fallback) => {
      const vals = [...stderr.matchAll(new RegExp(`${key}=([0-9.]+)`, 'g'))].map((m) => Number(m[1]));
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : fallback;
    };
    return { y: avg('YAVG', 128), u: avg('UAVG', 128), v: avg('VAVG', 128), yMax: avg('YHIGH', 220) };
  };

  const [srcStats, refStats] = await Promise.all([measureYuv(absIn), measureYuv(absRef)]);
  // Clamp brightness/contrast strictly to prevent skin highlight blowout!
  const rawBright = (refStats.y - srcStats.y) / 255;
  const headRoomScale = srcStats.yMax > 225 && rawBright > 0 ? 0.35 : 0.65;
  const brightness = Number(Math.max(-0.08, Math.min(0.08, rawBright * headRoomScale)).toFixed(3));
  const gamma = Number(Math.max(0.92, Math.min(1.08, 1 - rawBright * 0.25)).toFixed(3));
  // V channel = red/warmth, U channel = blue/coolness
  const rs = Number(Math.max(-0.12, Math.min(0.12, ((refStats.v - srcStats.v) / 128) * 0.55)).toFixed(3));
  const bs = Number(Math.max(-0.12, Math.min(0.12, ((refStats.u - srcStats.u) / 128) * 0.55)).toFixed(3));

  const vf = `eq=brightness=${brightness}:gamma=${gamma}:contrast=1.02,colorbalance=rs=${rs}:bs=${bs}:rm=${(rs * 0.7).toFixed(3)}:bm=${(bs * 0.7).toFixed(3)}`;
  const args = [
    '-y', '-i', absIn,
    '-vf', vf,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(flags.crf || 18), '-pix_fmt', 'yuv420p',
    '-c:a', 'copy', '-movflags', '+faststart', absOut,
  ];
  if (flags['dry-run']) {
    return { ok: true, dryRun: true, srcStats, refStats, filter: vf, command: ['ffmpeg', ...args], output: absOut };
  }
  ensureDir(path.dirname(absOut));
  await runProcess('ffmpeg', args);
  return { ok: true, output: absOut, srcStats, refStats, adjustmentsApplied: { brightness, gamma, redShift: rs, blueShift: bs }, filter: vf };
}

// --- HEADLESS STUDIO PROJECT COMMANDS (NO WEB UI CONNECTION REQUIRED!) ---
export async function cmdStudioList() {
  const { ensureStarterProject, listProjects } = await import('../studio/lib/project-store.mjs');
  ensureStarterProject();
  return { ok: true, projects: listProjects() };
}

export async function cmdStudioShow(positionals) {
  const slug = positionals[0];
  if (!slug) throw new Error('Usage: video-kit studio-show <slug>');
  const { loadProject } = await import('../studio/lib/project-store.mjs');
  const project = loadProject(slug);
  if (!project) throw new Error(`Studio project not found: ${slug}`);
  return { ok: true, project };
}

export async function cmdStudioVoice(positionals, flags) {
  const slug = positionals[0];
  if (!slug) throw new Error('Usage: video-kit studio-voice <slug> [--scene <index>]');
  const { loadProject } = await import('../studio/lib/project-store.mjs');
  const { generateVoiceoverForProject } = await import('../studio/lib/renderer.mjs');
  const project = loadProject(slug);
  if (!project) throw new Error(`Studio project not found: ${slug}`);
  const onlySceneIdx = flags.scene !== undefined ? Number(flags.scene) : null;
  const res = await generateVoiceoverForProject(project, () => {}, { onlySceneIdx });
  return { ok: true, slug, voiceMaster: res.voiceMaster, totalDurationSec: res.project.totalDurationSec };
}

export async function cmdStudioRender(positionals, flags) {
  const slug = positionals[0];
  if (!slug) throw new Error('Usage: video-kit studio-render <slug> [--quality draft|standard] [--resolution 720p|1080p] [--fps 30] [--scene <idx>] [--force]');
  const { loadProject } = await import('../studio/lib/project-store.mjs');
  const { renderStudioMp4 } = await import('../studio/lib/renderer.mjs');
  const project = loadProject(slug);
  if (!project) throw new Error(`Studio project not found: ${slug}`);
  const isScene = flags.scene !== undefined;
  if (!isScene && project.status !== 'approved' && !flags.force) {
    throw new Error(`Approval Gate Blocked: Studio project "${slug}" status is "${project.status}". Approve it first or pass --force.`);
  }
  return renderStudioMp4(project, {
    quality: flags.quality || 'standard',
    resolution: flags.resolution || null,
    fps: flags.fps ? Number(flags.fps) : null,
    sceneIndex: isScene ? Number(flags.scene) : null,
  });
}

export async function cmdStudioCapCut(positionals, flags) {
  const slug = positionals[0];
  if (!slug) throw new Error('Usage: video-kit studio-capcut <slug> [--install-capcut]');
  const { loadProject } = await import('../studio/lib/project-store.mjs');
  const { exportStudioCapCutLayered } = await import('../studio/lib/renderer.mjs');
  const project = loadProject(slug);
  if (!project) throw new Error(`Studio project not found: ${slug}`);
  return exportStudioCapCutLayered(project, { installCapCut: Boolean(flags['install-capcut']) });
}

function copyTreeSafe(src, dst, { excludeDirs = [] } = {}) {
  if (!fs.existsSync(src)) return 0;
  let copied = 0;
  const st = fs.statSync(src);
  if (st.isFile()) {
    ensureDir(path.dirname(dst));
    fs.copyFileSync(src, dst);
    return 1;
  }
  ensureDir(dst);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory() && excludeDirs.includes(entry.name)) continue;
    copied += copyTreeSafe(path.join(src, entry.name), path.join(dst, entry.name), { excludeDirs });
  }
  return copied;
}

export async function cmdPackageHandoff(positionals, flags) {
  const slug = positionals[0];
  if (!slug) {
    throw new Error('Usage: video-kit package-handoff <slug> [--project-dir <dir>] [--out <handoff-dir>] [--name <pkg-name>] [--zip] [--json]');
  }
  const projectDir = path.resolve(flags['project-dir'] || path.join(REPO_ROOT, 'projects', slug));
  if (!fs.existsSync(projectDir)) {
    throw new Error(`Project folder not found: ${projectDir}`);
  }

  const pkgName = String(flags.name || `BanGiao_${slug}`).replace(/[<>:"/\\|?*]+/g, '_').trim();
  const outRoot = path.resolve(flags.out || path.join(projectDir, 'handoff', pkgName));
  const rel = path.relative(projectDir, outRoot);
  const insideProject = rel && !rel.startsWith('..') && !path.isAbsolute(rel);
  if (!rel || (insideProject && rel.split(/[\\/]/)[0] !== 'handoff')) {
    throw new Error('--out must be outside the project folder or inside its handoff/ subfolder (never overwrite raw/work/output)');
  }
  if (fs.existsSync(outRoot)) fs.rmSync(outRoot, { recursive: true, force: true });

  // Luật R015 — 3 thư mục chuẩn:
  //   SOURCE/        = chỉ đầu vào gốc của sale (video quay, kịch bản/nội dung đã duyệt). Chỉ đọc.
  //   Cảnh trám…/    = ảnh nền, B-roll, thẻ minh chứng Glow, RESEARCH-SOURCES.md
  //   SẢN PHẨM/      = MỌI thứ bàn giao: MP4, ảnh bìa, caption, .srt, ảnh QA, giọng đọc, dự án CapCut + MO-TRONG-CAPCUT.bat
  const dirSource = ensureDir(path.join(outRoot, 'SOURCE'));
  const dirBroll = ensureDir(path.join(outRoot, 'Cảnh trám hoặc hình ảnh minh họa'));
  const dirProduct = ensureDir(path.join(outRoot, 'SẢN PHẨM'));
  const stats = { sourceFiles: 0, brollFiles: 0, productFiles: 0 };
  const at = (r) => path.join(projectDir, r);
  const outputDir = at('output');

  // 1. SOURCE
  if (fs.existsSync(at('raw'))) stats.sourceFiles += copyTreeSafe(at('raw'), path.join(dirSource, 'Video_Goc'));
  for (const doc of ['SCRIPT.md', 'BRIEF.md', 'DRAFT-PLAN.md', 'REVISION-PLAN.md', 'NOI-DUNG.json', 'edl.json', 'studio-project.json']) {
    if (fs.existsSync(at(doc))) stats.sourceFiles += copyTreeSafe(at(doc), path.join(dirSource, 'KichBan_Va_NoiDung', doc));
  }

  // 2. Cảnh trám hoặc hình ảnh minh họa
  for (const [srcRel, dstRel] of [
    ['assets', 'Anh_Nen_Va_Hinh_Minh_Hoa'],
    ['work/broll-natural', 'Anh_Nen_MauGoc_Doc_9x16'],
    ['work/broll-natural-16x9', 'Anh_Nen_MauGoc_Ngang_16x9'],
    ['output/broll-clips', 'Clip_Broll_Doc_9x16'],
    ['output/broll-clips-16x9', 'Clip_Broll_Ngang_16x9'],
    ['RESEARCH-SOURCES.md', 'RESEARCH-SOURCES.md'],
  ]) {
    if (fs.existsSync(at(srcRel))) stats.brollFiles += copyTreeSafe(at(srcRel), path.join(dirBroll, dstRel));
  }
  const proofCardsDir = at('work/proof-cards');
  if (fs.existsSync(proofCardsDir)) {
    for (const f of fs.readdirSync(proofCardsDir)) {
      if (/\.png$/i.test(f)) stats.brollFiles += copyTreeSafe(path.join(proofCardsDir, f), path.join(dirBroll, 'The_Minh_Chung_Glow_PNG', f));
    }
  }

  // 3. SẢN PHẨM: mọi thứ trong output/ (trừ clip B-roll đã chép ở trên), kể cả dự án CapCut tách lớp
  if (fs.existsSync(outputDir)) {
    for (const entry of fs.readdirSync(outputDir, { withFileTypes: true })) {
      if (/^broll-clips/i.test(entry.name)) continue;
      stats.productFiles += copyTreeSafe(path.join(outputDir, entry.name), path.join(dirProduct, entry.name), { excludeDirs: ['Backups'] });
    }
  }
  for (const [srcRel, dstRel] of [
    ['work/captions.srt', 'PhuDe/captions.srt'],
    ['work/voiceover.wav', 'Giong_Doc/voiceover.wav'],
    ['work/vo', 'Giong_Doc/Tung_Canh'],
    ['work/studio-tts', 'Giong_Doc/Tung_Canh'],
  ]) {
    if (fs.existsSync(at(srcRel))) stats.productFiles += copyTreeSafe(at(srcRel), path.join(dirProduct, dstRel));
  }

  let meta = null;
  for (const metaFile of ['NOI-DUNG.json', 'studio-project.json']) {
    if (!meta && fs.existsSync(at(metaFile))) {
      try { meta = JSON.parse(fs.readFileSync(at(metaFile), 'utf8')); } catch {}
    }
  }
  const title = meta?.title || meta?.meta?.title || slug;
  const capcutDirs = fs.readdirSync(dirProduct, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(dirProduct, e.name, 'draft_content.json')))
    .map((e) => e.name);
  // Luật R013: dự án CapCut nào trong gói cũng phải có MO-TRONG-CAPCUT.bat (mở trên máy khác bằng 1 cú bấm).
  // Dự án xuất từ mẫu video giải thích (explainer) chưa có file này -> thêm vào bản trong gói bàn giao.
  const installersAdded = [];
  for (const d of capcutDirs) {
    const dir = path.join(dirProduct, d);
    if (fs.existsSync(path.join(dir, 'MO-TRONG-CAPCUT.bat'))) continue;
    let draftName = d;
    try { draftName = JSON.parse(fs.readFileSync(path.join(dir, 'draft_meta_info.json'), 'utf8')).draft_name || d; } catch {}
    writePortableCapCutInstaller(dir, draftName);
    installersAdded.push(d);
    stats.productFiles += 2;
  }
  const capcutLine = capcutDirs.length
    ? `Dự án: ${capcutDirs.map((d) => '`SẢN PHẨM/' + d + '`').join(', ')}.`
    : 'Gói này chưa có dự án CapCut.';
  const guideMd = [
    `# Bàn giao video — ${title}`,
    '',
    '## 3 thư mục',
    '- **SẢN PHẨM/**: video MP4 đăng ngay, ảnh bìa, caption, phụ đề .srt, ảnh QA, giọng đọc, dự án CapCut tách lớp.',
    '- **Cảnh trám hoặc hình ảnh minh họa/**: ảnh nền, B-roll, thẻ minh chứng và nguồn/bản quyền (RESEARCH-SOURCES.md nếu có).',
    '- **SOURCE/**: đầu vào gốc (video quay, kịch bản / NOI-DUNG.json đã duyệt). Không sửa thư mục này.',
    '',
    '## Mở dự án trong CapCut PC',
    capcutLine,
    '1. **Tắt hẳn CapCut** trước (tránh ghi đè, luật R008).',
    '2. Windows: mở thư mục dự án, double-click **MO-TRONG-CAPCUT.bat** (tự sao lưu bản cũ, dọn cache CapCut 9+, đổi font cho máy này, đăng ký lên màn hình chính CapCut).',
    '3. macOS / dòng lệnh: `node ~/.heybay-video-kit/scripts/video-kit.mjs install-capcut "<thư mục dự án>"`.',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(dirProduct, 'HUONG-DAN-BAN-GIAO.md'), guideMd, 'utf8');
  stats.productFiles++;

  let zipInfo = null;
  if (flags.zip) {
    const zipPath = `${outRoot}.zip`;
    if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
    if (process.platform === 'win32') {
      // .NET ZipFile + UTF-8 (cờ UTF-8 cho tên có dấu); đường dẫn qua biến môi trường; không dùng bsdtar (luật R015).
      const ps = [
        "$ErrorActionPreference='Stop'",
        'Add-Type -AssemblyName System.IO.Compression',
        'Add-Type -AssemblyName System.IO.Compression.FileSystem',
        '[IO.Compression.ZipFile]::CreateFromDirectory($env:PACK_SRC, $env:PACK_DST, [IO.Compression.CompressionLevel]::Optimal, $false, [Text.Encoding]::UTF8)',
        '$arc = [IO.Compression.ZipFile]::Open($env:PACK_DST, [IO.Compression.ZipArchiveMode]::Read, [Text.Encoding]::UTF8)',
        '$n = $arc.Entries.Count; $arc.Dispose(); Write-Output $n',
      ].join('; ');
      const { stdout } = await runProcess('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], {
        env: { ...process.env, PACK_SRC: outRoot, PACK_DST: zipPath },
      });
      zipInfo = { path: zipPath, entryCount: Number(String(stdout).trim()), utf8: true };
    } else {
      const zipBin = findExecutable('zip');
      if (zipBin) {
        await runProcess(zipBin, ['-r', '-q', zipPath, '.'], { cwd: outRoot });
      } else {
        await runProcess('python3', [
          '-c',
          'import os,sys,zipfile\nsrc,dst=sys.argv[1],sys.argv[2]\nzf=zipfile.ZipFile(dst,"w",zipfile.ZIP_DEFLATED)\nfor dp,_,fns in os.walk(src):\n for fn in fns:\n  fp=os.path.join(dp,fn)\n  zf.write(fp,os.path.relpath(fp,src))\nzf.close()',
          outRoot,
          zipPath,
        ]);
      }
      zipInfo = { path: zipPath, utf8: true };
    }
    zipInfo.sizeMb = Number((fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2));
  }

  return {
    ok: true,
    slug,
    packageDir: outRoot,
    folders: { source: dirSource, brollAndVisuals: dirBroll, products: dirProduct },
    counts: stats,
    capcutProjects: capcutDirs,
    capcutInstallersAdded: installersAdded,
    zip: zipInfo,
  };
}

export async function cmdInstallCapCut(positionals, flags) {
  const dir = positionals[0] || flags.project;
  if (!dir) {
    throw new Error('Usage: video-kit install-capcut <capcut-project-dir> [--capcut-root <dir>] [--allow-capcut-open]');
  }
  return installPortableCapCutProject(dir, {
    allowCapCutOpen: Boolean(flags['allow-capcut-open']),
    capcutDraftRoot: flags['capcut-root'],
  });
}

const COMMANDS = {
  probe: cmdProbe,
  'init-project': cmdInitProject,
  'extract-audio': cmdExtractAudio,
  transcribe: cmdTranscribe,
  'detect-silences': cmdDetectSilences,
  'select-takes': cmdSelectTakes,
  'sync-multicam': cmdSyncMulticam,
  'match-color': cmdMatchColor,
  'analyze-ref': cmdAnalyzeRef,
  cut: cmdCut,
  'mix-audio': cmdMixAudio,
  caption: cmdCaption,
  export: cmdExport,
  'export-capcut': cmdExportCapCut,
  'install-capcut': cmdInstallCapCut,
  'package-handoff': cmdPackageHandoff,
  'contact-sheet': cmdContactSheet,
  'studio-list': cmdStudioList,
  'studio-show': cmdStudioShow,
  'studio-voice': cmdStudioVoice,
  'studio-render': cmdStudioRender,
  'studio-capcut': cmdStudioCapCut,
};

function printUsage() {
  console.log(`
AI Video Editor Kit — Deterministic CLI (Model-Agnostic)

Usage:
  node scripts/video-kit.mjs <command> [args] [flags]

Commands:
  init-project <slug>       Initialize isolated project folder (raw/ work/ output/ BRIEF.md DRAFT-PLAN.md edl.json)
  probe <media>             Inspect resolution, fps, duration, codecs, and optional --loudness
  extract-audio <video>     Extract clean WAV (16kHz mono) or MP3 audio
  transcribe <media|srt>    Multi-provider transcription (auto|srt|groq|openai|gemini|elevenlabs|whisper-local|hyperframes)
  detect-silences <media>   Detect dead air pauses and write a draft EDL (never cuts blindly)
  analyze-ref <ref-video>   Extract scene cuts, pacing, contact sheet, keyframes, and REFERENCE-STYLE.md
  cut <video>               Execute approved EDL cuts cleanly via FFmpeg (--edl <file> --out <file> [--dry-run])
  mix-audio <video>         Mix voice + BGM + sidechain ducking + 1.5s fade-out + SFX cues + loudness norm
  caption <video>           Burn phone-safe ASS subtitles from an SRT (--srt <file> --style reels|minimal|bold)
  export <video>            Platform-ready export (--preset reels|shorts|tiktok|youtube|draft --fit crop|pad|blur)
  export-capcut             Build portable multi-track CapCut PC project folder (+ 1-click MO-TRONG-CAPCUT.bat)
  install-capcut <dir>      Safely install portable CapCut draft onto any PC (backups, purges v9+ cache, updates root_meta_info)
  package-handoff <slug>    Package 3 canonical Sales folders (SOURCE, Cảnh trám hoặc hình ảnh minh họa, SẢN PHẨM) + UTF-8 ZIP
  contact-sheet <video>     Generate visual QA thumbnail grid (--tiles 3x2 --out sheet.png)

Global Flags:
  --json                    Machine-readable JSON output (recommended for AI agents)
  --dry-run                 Plan without rendering output files
`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    printUsage();
    process.exit(0);
  }
  const handler = COMMANDS[cmd];
  if (!handler) {
    console.error(`Unknown command: ${cmd}`);
    printUsage();
    process.exit(1);
  }
  const { positionals, flags } = parseCliArgs(rest);
  try {
    const result = await handler(positionals, flags);
    if (flags.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(JSON.stringify(result, null, 2));
    }
  } catch (err) {
    if (flags.json) {
      console.error(JSON.stringify({ ok: false, error: err.message }, null, 2));
    } else {
      console.error(`Error: ${err.message}`);
    }
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main();
}
