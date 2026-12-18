// Đọc lời bằng edge-tts (hoặc giọng giả "stub" để thử), có bộ nhớ đệm theo nội dung lời.
import fs from 'node:fs';
import path from 'node:path';
import { LINE_GAP, hasLines, resolveVoice, sceneVoiceText, spokenTokens } from './content.mjs';
import { ensureDir, ffprobeDuration, findBin, readJson, run, sha1, sleep, writeJson } from './util.mjs';

const STUB_WORD = 0.32; // giây mỗi từ của giọng giả
const STUB_TONE = 0.24; // phần có tiếng trong mỗi từ
const STUB_PAUSE = 0.5; // nghỉ thêm sau dấu câu
const STUB_LEAD = 0.15;

export const voiceFile = (proj, scene) => path.join(proj.vo, `${scene.id}.mp3`);
export const wordsFile = (proj, scene) => path.join(proj.vo, `${scene.id}.words.json`);
export const linesFile = (proj, scene) => path.join(proj.vo, `${scene.id}.lines.json`);
const linesDir = (proj) => path.join(proj.vo, '_lines');
const norm = (t) => String(t).replace(/\s+/g, ' ').trim();

/** Mã băm của 1 dòng thoại: giọng + tốc độ + cao độ + lời. Sửa 1 dòng thì chỉ dòng đó phải đọc lại. */
export function lineHash(content, line) {
  const r = resolveVoice(content, line.who);
  return sha1(JSON.stringify({ engine: content.voice.engine, voice: r.voice, rate: r.rate, pitch: r.pitch || '+0Hz', say: norm(line.say) }));
}

/** Mốc từng dòng thoại (giây, tính từ đầu file giọng của cảnh) hoặc null nếu chưa có / không còn khớp. */
export function readLinesTiming(proj, scene, hash) {
  try {
    const j = readJson(linesFile(proj, scene));
    return j.voiceHash === hash ? j : null;
  } catch {
    return null;
  }
}
const cachePath = (proj) => path.join(proj.vo, 'cache.json');

/** Mã băm nội dung lời + giọng + tốc độ: đổi một trong các thứ này thì phải đọc lại. */
export function voiceHash(content, scene) {
  const v = content.voice;
  if (hasLines(scene)) return sha1(JSON.stringify({ engine: v.engine, gap: LINE_GAP, lines: scene.lines.map((l) => lineHash(content, l)) }));
  const sp = scene.speaker && content.cast?.[scene.speaker] ? resolveVoice(content, scene.speaker) : null;
  const o = { engine: v.engine, voice: sp ? sp.voice : v.voice, rate: sp ? sp.rate : v.rate, text: norm(scene.voice) };
  const pitch = sp ? sp.pitch : v.pitch;
  if (pitch) o.pitch = pitch; // chỉ thêm khi có, để mã băm của dự án cũ không đổi
  return sha1(JSON.stringify(o));
}

export function loadCache(proj) {
  try {
    return readJson(cachePath(proj));
  } catch {
    return { version: 1, scenes: {} };
  }
}
const saveCache = (proj, cache) => writeJson(cachePath(proj), cache);

/** Trạng thái giọng đọc 1 cảnh: có file chưa, còn khớp nội dung không. */
export function sceneVoiceState(proj, content, scene, cache = loadCache(proj)) {
  const file = voiceFile(proj, scene);
  const exists = fs.existsSync(file) && fs.statSync(file).size > 500;
  const hash = voiceHash(content, scene);
  const fresh = exists && cache.scenes?.[scene.id]?.hash === hash;
  return { id: scene.id, file, exists, hash, fresh, stale: exists && !fresh };
}

function edgeTtsCommands() {
  const cmds = [];
  if (process.env.EXPLAINER_EDGE_TTS) cmds.push(process.env.EXPLAINER_EDGE_TTS.split(' '));
  if (process.env.EDGE_TTS_BIN && fs.existsSync(process.env.EDGE_TTS_BIN)) cmds.push([process.env.EDGE_TTS_BIN]);
  if (fs.existsSync('/opt/video-kit/.venv/bin/edge-tts')) cmds.push(['/opt/video-kit/.venv/bin/edge-tts']);
  const e = findBin('edge-tts');
  if (e) cmds.push([e]);
  const uvx = findBin('uvx');
  if (uvx) cmds.push([uvx, 'edge-tts']);
  const py3 = findBin('python3');
  if (py3) cmds.push([py3, '-m', 'edge_tts']);
  const py = findBin('python') || findBin('py');
  if (py) cmds.push([py, '-m', 'edge_tts']);
  return cmds;
}

/** Chuỗi xử lý giọng đọc phòng thu (48kHz / 192kbps): lọc ù, ấm giọng, sáng tiếng Việt, giảm xì s/x, nén mượt, cắt im lặng thừa đầu câu. */
const STUDIO_VOICE_FILTER =
  'highpass=f=80,' +
  'equalizer=f=180:width_type=o:width=1.2:g=2.0,' +
  'equalizer=f=3200:width_type=o:width=1.5:g=2.2,' +
  'equalizer=f=6800:width_type=o:width=1.0:g=-1.8,' +
  'acompressor=threshold=-18dB:ratio=2.5:attack=12:release=120:makeup=1.5,' +
  'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04,' +
  'aresample=48000';

function polishVoiceFile(rawFile, outFile) {
  const polished = outFile + '.polished.mp3';
  run('ffmpeg', [
    '-loglevel', 'error', '-y',
    '-i', rawFile,
    '-af', STUDIO_VOICE_FILTER,
    '-c:a', 'libmp3lame', '-b:a', '192k', '-ac', '1', '-ar', '48000',
    polished,
  ]);
  fs.renameSync(polished, outFile);
  if (rawFile !== outFile) fs.rmSync(rawFile, { force: true });
}

async function synthElevenLabs(vs, text, outFile, log) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    log?.('  Không có ELEVENLABS_API_KEY -> tự chuyển sang edge-tts (Studio Vocal Master).');
    return synthEdge(vs, text, outFile, log);
  }
  const voiceId = vs.voiceId || process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
  const modelId = vs.model || 'eleven_multilingual_v2';
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({
      text,
      model_id: modelId,
      voice_settings: { stability: 0.45, similarity_boost: 0.78, style: 0.25, use_speaker_boost: true },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs TTS lỗi (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const raw = outFile + '.raw.mp3';
  fs.writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  polishVoiceFile(raw, outFile);
}

async function synthOpenAI(vs, text, outFile, log) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    log?.('  Không có OPENAI_API_KEY -> tự chuyển sang edge-tts (Studio Vocal Master).');
    return synthEdge(vs, text, outFile, log);
  }
  const model = vs.model || 'gpt-4o-mini-tts';
  const voice = vs.openaiVoice || 'coral';
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      voice,
      input: text,
      instructions: 'Đọc tiếng Việt tự nhiên, thân thiện như nhân viên tư vấn vé máy bay đang trò chuyện, nhấn nhá rõ ràng, không đọc đều đều như robot.',
      response_format: 'mp3',
    }),
  });
  if (!res.ok) throw new Error(`OpenAI TTS lỗi (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const raw = outFile + '.raw.mp3';
  fs.writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  polishVoiceFile(raw, outFile);
}

async function synthByEngine(engine, vs, text, outFile, log) {
  if (engine === 'elevenlabs') return synthElevenLabs(vs, text, outFile, log);
  if (engine === 'openai') return synthOpenAI(vs, text, outFile, log);
  return synthEdge(vs, text, outFile, log);
}

async function synthEdge(vs, text, outFile, log) {
  const cmds = edgeTtsCommands();
  if (!cmds.length) throw new Error('Không thấy edge-tts (cần uvx hoặc edge-tts). Cài uv/edge-tts, hoặc đặt voice.engine = "stub" để thử không cần mạng.');
  const tmp = outFile + '.part.mp3';
  let lastErr = '';
  // Dịch vụ edge-tts hay trả rỗng (NoAudioReceived) từng đợt ngắn, kể cả với câu bình thường:
  // thử 7 lần, chờ tăng dần (tổng ~1 phút) rồi mới báo lỗi.
  const WAIT = [2000, 4000, 7000, 10000, 15000, 20000];
  const TRIES = WAIT.length + 1;
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    for (const base of cmds) {
      fs.rmSync(tmp, { force: true });
      const r = run(base[0], [...base.slice(1), '--voice', vs.voice, `--rate=${vs.rate}`, ...(vs.pitch ? [`--pitch=${vs.pitch}`] : []), '--text', text, '--write-media', tmp], { allowFail: true, timeout: 120000 });
      const ok = fs.existsSync(tmp) && fs.statSync(tmp).size > 2000 && ffprobeDuration(tmp) > 0.3;
      if (ok) {
        polishVoiceFile(tmp, outFile);
        return;
      }
      lastErr = String(r.stderr || r.stdout || '').trim().slice(-300);
    }
    if (attempt === TRIES) break;
    log?.(`  edge-tts trả về rỗng/lỗi (lần ${attempt}/${TRIES}), thử lại sau ${WAIT[attempt - 1] / 1000} giây...`);
    await sleep(WAIT[attempt - 1]);
  }
  fs.rmSync(tmp, { force: true });
  throw new Error(`edge-tts thất bại sau ${TRIES} lần thử (dịch vụ giọng đọc của Microsoft đang lỗi, thử lại sau ít phút). ${lastErr}`);
}

/** Giọng giả: tiếng bíp theo từng từ + nghỉ sau dấu câu. Ghi luôn mốc từ chuẩn (ground truth). */
function synthStub(text, outFile) {
  const toks = spokenTokens(text);
  let t = STUB_LEAD;
  const words = [];
  const terms = [];
  toks.forEach((k, i) => {
    const t0 = t;
    const t1 = t + STUB_TONE;
    terms.push(`between(t\\,${t0.toFixed(3)}\\,${t1.toFixed(3)})*sin(2*PI*${220 + (i % 5) * 40}*t)*0.35`);
    words.push({ w: k.w, n: k.n, t0: Number(t0.toFixed(3)), t1: Number(t1.toFixed(3)) });
    t += STUB_WORD + (k.punct ? STUB_PAUSE : 0);
  });
  const dur = t + 0.15;
  run('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `aevalsrc=${terms.join('+') || '0'}:s=24000:d=${dur.toFixed(3)}`, '-c:a', 'libmp3lame', '-b:a', '64k', '-ac', '1', outFile]);
  return { words, dur };
}

/** Đọc từng dòng thoại bằng giọng của người nói (có bộ nhớ đệm theo dòng), rồi nối lại có nghỉ 0,35 giây. */
async function synthLines(proj, content, s, st, { force, log }) {
  const dir = ensureDir(linesDir(proj));
  const stub = content.voice.engine === 'stub';
  const stat = { synth: 0, cache: 0 };
  const clips = [];
  for (const l of s.lines) {
    const h = lineHash(content, l).slice(0, 20);
    const file = path.join(dir, `${h}.mp3`);
    const wf = path.join(dir, `${h}.words.json`);
    const ok = !force && fs.existsSync(file) && fs.statSync(file).size > 500 && (!stub || fs.existsSync(wf));
    if (ok) stat.cache++;
    else {
      const r = resolveVoice(content, l.who);
      log?.(`  dòng thoại (${l.who}, ${r.voice} ${r.rate} ${r.pitch || '+0Hz'}): ${norm(l.say).slice(0, 48)}`);
      if (stub) writeJson(wf, synthStub(norm(l.say), file));
      else await synthByEngine(content.voice.engine, r, norm(l.say), file, log);
      stat.synth++;
    }
    clips.push({ file, dur: ffprobeDuration(file), words: stub ? readJson(wf).words : null });
  }
  const n = clips.length;
  const parts = clips.map((_, k) => `[${k}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono${k < n - 1 ? `,apad=pad_dur=${LINE_GAP}` : ''}[a${k}]`);
  const out = voiceFile(proj, s);
  run('ffmpeg', ['-loglevel', 'error', '-y', ...clips.flatMap((c) => ['-i', c.file]), '-filter_complex', `${parts.join(';')};${clips.map((_, k) => `[a${k}]`).join('')}concat=n=${n}:v=0:a=1[out]`, '-map', '[out]', '-c:a', 'libmp3lame', '-b:a', '192k', '-ac', '1', '-ar', '48000', out]);
  let t = 0;
  const lines = s.lines.map((l, i) => {
    const start = Number(t.toFixed(3));
    t += clips[i].dur;
    const end = Number(t.toFixed(3));
    t += LINE_GAP;
    return { i, who: l.who, start, end };
  });
  const dur = ffprobeDuration(out);
  writeJson(linesFile(proj, s), { voiceHash: st.hash, gap: LINE_GAP, dur: Number(dur.toFixed(3)), lines });
  if (stub) {
    const words = clips.flatMap((c, i) => c.words.map((w) => ({ ...w, t0: Number((w.t0 + lines[i].start).toFixed(3)), t1: Number((w.t1 + lines[i].start).toFixed(3)) })));
    writeJson(wordsFile(proj, s), { voiceHash: st.hash, source: 'stub', dur, words, silences: null });
  } else fs.rmSync(wordsFile(proj, s), { force: true });
  return stat;
}

/**
 * Đọc lại những cảnh cần đọc. opts: { only: [id], force, adopt, log }.
 * adopt = nhận file mp3 đang có là đúng với lời hiện tại (không gọi mạng), dùng khi chuyển dự án cũ sang mẫu.
 * Trả về [{ id, status: 'cache'|'synth'|'adopt' }].
 */
export async function ensureVoices(proj, content, opts = {}) {
  ensureDir(proj.vo);
  const cache = loadCache(proj);
  const out = [];
  for (const s of content.scenes) {
    if (opts.only && !opts.only.includes(s.id)) continue;
    const st = sceneVoiceState(proj, content, s, cache);
    if (st.fresh && !opts.force) {
      out.push({ id: s.id, status: 'cache' });
      continue;
    }
    if (opts.adopt && st.exists) {
      cache.scenes[s.id] = { hash: st.hash, engine: content.voice.engine, voice: content.voice.voice, rate: content.voice.rate, adopted: true, at: new Date().toISOString() };
      out.push({ id: s.id, status: 'adopt' });
      continue;
    }
    const file = voiceFile(proj, s);
    let linesStat = null;
    if (hasLines(s)) {
      opts.log?.(`Đọc cảnh ${s.id} (${s.lines.length} dòng thoại, ${content.voice.engine})...`);
      linesStat = await synthLines(proj, content, s, st, { force: opts.force, log: opts.log });
    } else {
      const sp = resolveVoice(content, s.speaker);
      opts.log?.(`Đọc cảnh ${s.id} (${content.voice.engine}, ${sp.voice} ${sp.rate}${s.speaker ? `, người nói ${s.speaker}` : ''})...`);
      if (content.voice.engine === 'stub') {
        const { words, dur } = synthStub(s.voice, file);
        writeJson(wordsFile(proj, s), { voiceHash: st.hash, source: 'stub', dur, words, silences: null });
      } else {
        await synthByEngine(content.voice.engine, { ...sp, pitch: s.speaker ? sp.pitch : content.voice.pitch }, norm(s.voice), file, opts.log);
        fs.rmSync(wordsFile(proj, s), { force: true }); // mốc từ cũ không còn đúng
      }
    }
    cache.scenes[s.id] = { hash: st.hash, engine: content.voice.engine, voice: content.voice.voice, rate: content.voice.rate, at: new Date().toISOString(), ...(linesStat ? { lines: linesStat } : {}) };
    out.push({ id: s.id, status: 'synth', ...(linesStat ? { lines: linesStat } : {}) });
  }
  saveCache(proj, cache);
  return out;
}
