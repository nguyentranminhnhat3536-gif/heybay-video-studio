// Căn mốc từng từ trong giọng đọc -> phụ đề + quy đổi mọi mốc "showAt" ra giây.
// Quy trình: whisper.cpp (mốc từng từ) -> ghép tuần tự với chữ trong lời đọc (chịu được số bị gộp "036-503-6006",
// "48" thay "bốn mươi tám", từ nghe sai) -> nội suy từ không ghép được -> bám vào khoảng lặng đo bằng ffmpeg silencedetect.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findPhrase, hasLines, parseAt, sceneVoiceText, spokenTokens } from './content.mjs';
import { sceneVoiceState, voiceFile, wordsFile, ensureVoices, readLinesTiming } from './voice.mjs';
import { ensureDir, ffprobeDuration, findBin, lev, normWord, r3, readJson, run, srtTime, stripDiacritics, writeJson } from './util.mjs';

export const LEAD = 0.25; // im lặng trước câu đầu
export const GAP = 0.4; // nghỉ giữa các cảnh
export const TAIL = 2.2; // giữ thẻ kết sau câu cuối
export const SCENE_LEAD = 0.12;
export const ALIGN_VERSION = 3; // đổi số này khi thuật toán căn đổi: mốc whisper thô được căn lại, không chạy whisper lần nữa

// ---------- công cụ ngoài ----------
export function detectWhisper() {
  const exe = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
  const root = path.join(os.homedir(), '.gemini', 'tools', 'whisper-cpp');
  const bins = [process.env.EXPLAINER_WHISPER_BIN, process.env.WHISPER_CPP_PATH, process.env.HYPERFRAMES_WHISPER_PATH, path.join(root, 'Release', exe), path.join(root, exe), findBin('whisper-cli')].filter(Boolean);
  const bin = bins.find((p) => fs.existsSync(p)) || null;
  const models = [process.env.WHISPER_CPP_MODEL, path.join(root, 'ggml-small-q5_1.bin'), path.join(root, 'ggml-small.bin'), path.join(root, 'ggml-base.bin')].filter(Boolean);
  const model = models.find((p) => fs.existsSync(p)) || null;
  return { bin, model, ready: Boolean(bin && model) };
}

const silenceCache = new Map();
/** Khoảng lặng của 1 file âm thanh (cache theo đường dẫn + thời điểm sửa). */
export function detectSilences(file) {
  const st = fs.statSync(file);
  const key = `${file}|${st.mtimeMs}|${st.size}`;
  if (silenceCache.has(key)) return silenceCache.get(key);
  const r = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-42dB:d=0.08', '-f', 'null', '-'], { allowFail: true });
  const dur = ffprobeDuration(file);
  const sil = [];
  let open = null;
  for (const line of String(r.stderr || '').split(/\r?\n/)) {
    const a = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (a) open = Math.max(0, Number(a[1]));
    const b = line.match(/silence_end:\s*(-?[\d.]+)/);
    if (b && open !== null) {
      sil.push([r3(open), r3(Number(b[1]))]);
      open = null;
    }
  }
  if (open !== null) sil.push([r3(open), r3(dur)]);
  let start = 0, end = dur;
  if (sil.length && sil[0][0] <= 0.03) start = sil[0][1];
  if (sil.length && sil[sil.length - 1][1] >= dur - 0.05 && sil[sil.length - 1][0] > start) end = sil[sil.length - 1][0];
  const res = { dur: r3(dur), silences: sil, speech: { start: r3(start), end: r3(end) } };
  silenceCache.set(key, res);
  return res;
}

function runWhisper(mp3, vocab, log) {
  const w = detectWhisper();
  if (!w.ready) return null;
  const tmp = path.join(os.tmpdir(), `explainer-${process.pid}-${path.basename(mp3, '.mp3')}.wav`);
  run('ffmpeg', ['-loglevel', 'error', '-y', '-i', mp3, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', tmp]);
  const prompt = `Từ riêng chính xác: ${(vocab || []).join(', ')}.`;
  const args = ['-m', w.model, '-l', 'vi', '-ml', '1', '-sow', '-np', '-f', tmp];
  if (vocab?.length) args.push('--prompt', prompt);
  const r = run(w.bin, args, { allowFail: true, timeout: 180000 });
  fs.rmSync(tmp, { force: true });
  if (r.status !== 0) {
    log?.(`  whisper lỗi: ${String(r.stderr || '').slice(-200)}`);
    return null;
  }
  const words = [];
  const toSec = (h, m, s, ms) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000;
  for (const line of String(r.stdout).split(/\r?\n/)) {
    const m = line.match(/^\[(\d+):(\d+):(\d+)[.,](\d+)\s*-->\s*(\d+):(\d+):(\d+)[.,](\d+)\]\s*(.*)$/);
    if (!m) continue;
    const text = m[9].trim();
    const n = normWord(text);
    if (!n || /^\[.*\]$/.test(text)) continue;
    words.push({ w: text, n, t0: toSec(m[1], m[2], m[3], m[4]), t1: toSec(m[5], m[6], m[7], m[8]) });
  }
  return words;
}

// ---------- ghép tuần tự (DP) ----------
const NUM_WORDS = new Set(['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười', 'mươi', 'trăm', 'nghìn', 'ngàn', 'triệu', 'lẻ', 'linh', 'tư', 'lăm', 'mốt', 'rưỡi', 'tỷ']);
const isNumWord = (n) => NUM_WORDS.has(n) || /^\d+$/.test(n);
const hasDigit = (n) => /\d/.test(n);

function sim(a, b) {
  if (a === b) return 1;
  const sa = stripDiacritics(a), sb = stripDiacritics(b);
  if (sa === sb) return 0.92;
  return Math.max(0, 1 - lev(sa, sb) / Math.max(sa.length, sb.length, 1));
}

/** Ghép chữ lời đọc A với chữ whisper B. Trả về mảng cho từng token A: { b0, b1 } (khoảng chỉ số B, b1 không gồm) hoặc null. */
export function alignSequences(A, B) {
  const n = A.length, m = B.length;
  const NEG = -1e9;
  const GAP_A = -0.8, GAP_B = -0.6;
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(NEG));
  const bp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
  dp[0][0] = 0;
  const put = (i, j, v, from) => {
    if (v > dp[i][j]) {
      dp[i][j] = v;
      bp[i][j] = from;
    }
  };
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const cur = dp[i][j];
      if (cur <= NEG / 2) continue;
      if (i < n) put(i + 1, j, cur + GAP_A, { t: 'a', i, j });
      if (j < m) put(i, j + 1, cur + GAP_B, { t: 'b', i, j });
      if (i < n && j < m) {
        const s = sim(A[i].n, B[j].n);
        put(i + 1, j + 1, cur + (s >= 0.5 ? 1.6 * s : -0.6), { t: 'm', i, j });
      }
      // B là số/chuỗi số nuốt nhiều chữ số đọc ("036-503-6006" <- "không ba sáu ...")
      if (j < m && hasDigit(B[j].n)) {
        for (let k = 2; k <= 14 && i + k <= n; k++) {
          if (!isNumWord(A[i + k - 1].n)) break;
          if (!A.slice(i, i + k).every((x) => isNumWord(x.n))) break;
          put(i + k, j + 1, cur + 1.1 * k, { t: 'B1', i, j, k });
        }
      }
      // 1 chữ đọc <- nhiều chữ whisper ("heybay" <- "hey" "bay")
      if (i < n) {
        for (let k = 2; k <= 3 && j + k <= m; k++) {
          const joined = B.slice(j, j + k).map((x) => stripDiacritics(x.n)).join('');
          if (sim(stripDiacritics(A[i].n), joined) >= 0.8) put(i + 1, j + k, cur + 1.7, { t: 'A1', i, j, k });
        }
      }
      // nhiều chữ đọc <- 1 chữ whisper ("visaquá" <- "visa" "quá")
      if (j < m) {
        for (let k = 2; k <= 3 && i + k <= n; k++) {
          const joined = A.slice(i, i + k).map((x) => stripDiacritics(x.n)).join('');
          if (sim(joined, stripDiacritics(B[j].n)) >= 0.85) put(i + k, j + 1, cur + 1.7, { t: 'B1', i, j, k });
        }
      }
    }
  }
  const map = new Array(n).fill(null);
  let i = n, j = m;
  while (i > 0 || j > 0) {
    const p = bp[i][j];
    if (!p) break;
    if (p.t === 'm') map[p.i] = { b0: p.j, b1: p.j + 1, many: 1, idx: 0 };
    else if (p.t === 'A1') map[p.i] = { b0: p.j, b1: p.j + p.k, many: 1, idx: 0 };
    else if (p.t === 'B1') for (let q = 0; q < p.k; q++) map[p.i + q] = { b0: p.j, b1: p.j + 1, many: p.k, idx: q };
    i = p.i;
    j = p.j;
  }
  return map;
}

/** Từ mốc whisper (thô) + lời đọc -> mốc cho từng từ lời đọc, có nội suy và bám khoảng lặng. */
export function alignTokens(tokens, rawWords, { speech, silences }) {
  const map = alignSequences(tokens, rawWords);
  const out = tokens.map((t, i) => ({ w: t.w, n: t.n, punct: t.punct, t0: null, t1: null, src: 'interp', raw: null }));
  // 1. mốc trực tiếp
  const groups = new Map();
  map.forEach((mp, i) => {
    if (!mp) return;
    const key = `${mp.b0}-${mp.b1}`;
    if (mp.many > 1) {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
      return;
    }
    const first = rawWords[mp.b0], last = rawWords[mp.b1 - 1];
    out[i].t0 = first.t0;
    out[i].t1 = last.t1;
    out[i].raw = first.t0;
    out[i].src = 'whisper';
  });
  for (const [key, idxs] of groups) {
    const [b0] = key.split('-').map(Number);
    const b = rawWords[b0];
    const wts = idxs.map((i) => tokens[i].n.length + 1);
    const sum = wts.reduce((x, y) => x + y, 0);
    let cur = b.t0;
    idxs.forEach((i, q) => {
      const d = ((b.t1 - b.t0) * wts[q]) / sum;
      out[i].t0 = cur;
      out[i].t1 = cur + d;
      out[i].raw = q === 0 ? b.t0 : cur;
      out[i].src = 'whisper';
      cur += d;
    });
  }
  interpolate(out, speech);
  // mốc từng từ của whisper -sow lệch ngẫu nhiên tới ~0.2 s: trộn với mô hình chia đều theo âm tiết trên phần có tiếng
  const model = estimateTokens(tokens, { speech, silences });
  const ALPHA = 0.35;
  out.forEach((t, i) => {
    if (t.src === 'whisper') {
      t.t0 = ALPHA * t.t0 + (1 - ALPHA) * model[i].t0;
      t.t1 = ALPHA * t.t1 + (1 - ALPHA) * model[i].t1;
    } else {
      t.t0 = model[i].t0;
      t.t1 = model[i].t1;
    }
  });
  snapToSilences(out, silences, speech);
  return out;
}

function interpolate(out, speech) {
  let i = 0;
  while (i < out.length) {
    if (out[i].t0 !== null) {
      i++;
      continue;
    }
    let j = i;
    while (j < out.length && out[j].t0 === null) j++;
    const from = i > 0 ? out[i - 1].t1 : speech.start;
    const to = j < out.length ? out[j].t0 : speech.end;
    const lo = Math.min(from, to), hi = Math.max(from, to, lo + 0.06 * (j - i));
    const wts = out.slice(i, j).map((t) => t.n.length + 1);
    const sum = wts.reduce((a, b) => a + b, 0);
    let cur = lo;
    for (let q = i; q < j; q++) {
      const d = ((hi - lo) * wts[q - i]) / sum;
      out[q].t0 = cur;
      out[q].t1 = cur + d;
      cur += d;
    }
    i = j;
  }
}

/**
 * Bám khoảng lặng đo bằng ffmpeg: mỗi khoảng lặng (>= 0.08 s) là 1 ranh giới giữa 2 từ.
 * Ranh giới (giữa từ k và k+1) gần tâm khoảng lặng nhất (<= 0.22 s) được kéo về đúng mép khoảng lặng,
 * rồi các từ trong từng đoạn giữa 2 ranh giới được co giãn đều cho khớp đoạn đó.
 */
export function snapToSilences(out, silences, speech) {
  if (!out.length) return;
  const gaps = (silences || []).filter((g) => g[0] > 0.03 && g[1] < speech.end + 0.05 && g[1] > g[0]).sort((x, y) => x[0] - y[0]);
  const n = out.length;
  const bounds = []; // { k, g0, g1 }
  let lastK = -1;
  for (const [g0, g1] of gaps) {
    const c = (g0 + g1) / 2;
    let best = -1, bs = 1e9, bd = 1e9;
    for (let k = lastK + 1; k < n - 1; k++) {
      const bk = (out[k].t1 + out[k + 1].t0) / 2;
      const d = Math.abs(bk - c);
      const score = d - (out[k].punct ? 0.25 : 0); // dấu câu trong lời đọc thường trùng chỗ nghỉ thật
      if (score < bs) {
        bs = score;
        bd = d;
        best = k;
      }
      if (bk > c + 0.6) break;
    }
    if (best >= 0 && bd <= (out[best].punct ? 0.45 : 0.22) + (g1 - g0) / 2) {
      bounds.push({ k: best, g0, g1 });
      lastK = best;
    }
  }
  // đoạn token [i0..i1] -> khoảng thời gian [from, to]
  const segs = [];
  let i0 = 0, from = speech.start;
  for (const bd of bounds) {
    segs.push({ i0, i1: bd.k, from, to: bd.g0 });
    i0 = bd.k + 1;
    from = bd.g1;
  }
  segs.push({ i0, i1: n - 1, from, to: Math.max(speech.end, from + 0.05 * (n - i0)) });
  for (const sg of segs) {
    if (sg.i1 < sg.i0) continue;
    const o0 = out[sg.i0].t0, o1 = out[sg.i1].t1;
    const span = Math.max(o1 - o0, 0.001);
    const len = Math.max(sg.to - sg.from, 0.04 * (sg.i1 - sg.i0 + 1));
    for (let q = sg.i0; q <= sg.i1; q++) {
      const a0 = sg.from + ((out[q].t0 - o0) / span) * len;
      const a1 = sg.from + ((out[q].t1 - o0) / span) * len;
      out[q].t0 = a0;
      out[q].t1 = Math.max(a1, a0 + 0.04);
    }
  }
  for (let i = 0; i < n; i++) {
    if (i > 0 && out[i].t0 < out[i - 1].t0) out[i].t0 = out[i - 1].t0;
    if (i > 0 && out[i - 1].t1 > out[i].t0 + 0.0001) out[i - 1].t1 = Math.max(out[i - 1].t0 + 0.04, out[i].t0);
  }
  for (const t of out) {
    t.t0 = r3(t.t0);
    t.t1 = r3(t.t1);
  }
}

/** Ước lượng mốc khi chưa có whisper: chia theo độ dài chữ trên phần có tiếng (bỏ qua khoảng lặng đo được). */
export function estimateTokens(tokens, { dur, speech, silences }) {
  const sil = (silences || []).filter((s) => s[0] > 0.03 && s[1] > s[0]);
  const ns = [];
  let c = speech.start;
  for (const [s0, s1] of sil) {
    if (s1 <= speech.start || s0 >= speech.end) continue;
    if (s0 > c) ns.push([c, Math.min(s0, speech.end)]);
    c = Math.max(c, s1);
  }
  if (c < speech.end) ns.push([c, speech.end]);
  if (!ns.length) ns.push([speech.start, Math.max(speech.end, speech.start + 0.1)]);
  const total = ns.reduce((a, [x, y]) => a + (y - x), 0);
  const wts = tokens.map((t) => 1 + 0.12 * t.n.length);
  const sum = wts.reduce((a, b) => a + b, 0) || 1;
  const at = (pos) => {
    let rem = pos;
    for (const [x, y] of ns) {
      if (rem <= y - x) return x + rem;
      rem -= y - x;
    }
    return ns[ns.length - 1][1];
  };
  let acc = 0;
  const res = tokens.map((t, i) => {
    const p0 = (acc / sum) * total;
    acc += wts[i];
    const p1 = (acc / sum) * total;
    return { w: t.w, n: t.n, punct: t.punct, t0: r3(at(p0)), t1: r3(at(p1)), src: 'estimate', raw: null };
  });
  return res;
}

export function estimateDuration(text) {
  const toks = spokenTokens(text);
  return r3(toks.length * 0.36 + toks.filter((t) => t.punct).length * 0.35 + 0.3);
}

// ---------- căn 1 cảnh ----------
/** Căn mốc từ cho 1 cảnh (cần đã có giọng đọc). Ghi work/vo/<id>.words.json. */
export function alignScene(proj, content, scene, { log, noWhisper } = {}) {
  const st = sceneVoiceState(proj, content, scene);
  if (!st.exists) throw new Error(`Cảnh ${scene.id} chưa có giọng đọc. Chạy: voice trước.`);
  const wf = wordsFile(proj, scene);
  if (fs.existsSync(wf)) {
    const cached = readJson(wf);
    if (cached.voiceHash === st.hash && (cached.source === 'stub' || (cached.source === 'whisper' && cached.v === ALIGN_VERSION))) return { ...cached, cached: true };
  }
  const tokens = spokenTokens(sceneVoiceText(scene));
  const sd = detectSilences(st.file);
  let raw = null;
  const prev = fs.existsSync(wf) ? readJson(wf) : null;
  if (prev && prev.voiceHash === st.hash && prev.source === 'whisper' && prev.raw) raw = prev.raw; // căn lại từ mốc thô đã lưu
  else if (!noWhisper) raw = runWhisper(st.file, content.voice.vocab, log);
  let words, source;
  if (raw && raw.length) {
    words = alignTokens(tokens, raw, sd);
    source = 'whisper';
    const direct = words.filter((w) => w.src === 'whisper').length;
    log?.(`  ${scene.id}: whisper ${raw.length} từ, ghép trực tiếp ${direct}/${tokens.length} từ lời đọc`);
  } else {
    words = estimateTokens(tokens, { dur: sd.dur, ...sd });
    source = 'estimate';
    log?.(`  ${scene.id}: KHÔNG có whisper -> ước lượng theo độ dài chữ + khoảng lặng (kém chính xác)`);
  }
  const res = { v: ALIGN_VERSION, voiceHash: st.hash, source, dur: sd.dur, speech: sd.speech, silences: sd.silences, words, raw: raw || null };
  if (source === 'whisper') writeJson(wf, res);
  return res;
}

// ---------- bố cục thời gian + phụ đề ----------
const PUNCT_SHOW = (p) => (/[?]/.test(p) ? '?' : /[!]/.test(p) ? '!' : '');

function displayUnits(scene, tokens) {
  const units = [];
  if (typeof scene.caption === 'string' && scene.caption.trim()) {
    const cw = scene.caption.trim().split(/\s+/);
    cw.forEach((w, k) => {
      const i0 = Math.min(tokens.length - 1, Math.floor((k * tokens.length) / cw.length));
      const i1 = Math.max(i0, Math.min(tokens.length - 1, Math.ceil(((k + 1) * tokens.length) / cw.length) - 1));
      const m = w.match(/^(.*?)([.,:;?!…]+)?$/u);
      units.push({ text: m[1] + PUNCT_SHOW(m[2] || ''), i0, i1, punct: m[2] || '' });
    });
    return units;
  }
  const ovs = (scene.captionOverrides || []).map((o) => ({ words: String(o.say).split(/\s+/).map(normWord).filter(Boolean), show: String(o.show) }));
  let i = 0;
  while (i < tokens.length) {
    const hit = ovs.find((o) => o.words.every((w, k) => tokens[i + k] && tokens[i + k].n === w));
    if (hit) {
      const i1 = i + hit.words.length - 1;
      units.push({ text: hit.show + PUNCT_SHOW(tokens[i1].punct), i0: i, i1, punct: tokens[i1].punct });
      i = i1 + 1;
    } else {
      units.push({ text: tokens[i].w + PUNCT_SHOW(tokens[i].punct), i0: i, i1: i, punct: tokens[i].punct });
      i++;
    }
  }
  return units;
}

/** Chia phụ đề theo dấu câu, tối đa 7 từ/cụm (giống bản dựng tay trước đây). */
export function chunkUnits(units) {
  const parts = [];
  let cur = [];
  for (const u of units) {
    cur.push(u);
    if (/[.,:;?!…]/.test(u.punct)) {
      parts.push(cur);
      cur = [];
    }
  }
  if (cur.length) parts.push(cur);
  const chunks = [];
  for (const p of parts) {
    for (let i = 0; i < p.length; i += 7) {
      const slice = p.slice(i, i + 7);
      if (slice.length < 3 && chunks.length && i > 0) chunks[chunks.length - 1].push(...slice);
      else chunks.push([...slice]);
    }
  }
  return chunks;
}

/** Cắt các cụm phụ đề tại chỗ bắt đầu một dòng thoại mới (bounds = chỉ số từ đầu mỗi dòng). */
function splitAtBounds(chunks, bounds) {
  const out = [];
  for (const ch of chunks) {
    let cur = [];
    for (const u of ch) {
      if (cur.length && bounds.has(u.i0)) {
        out.push(cur);
        cur = [];
      }
      cur.push(u);
    }
    if (cur.length) out.push(cur);
  }
  return out;
}

/** Tính toàn bộ mốc thời gian từ nội dung + giọng đọc hiện có. Không gọi whisper/mạng. */
export function computeTiming(proj, content) {
  const scenes = [];
  const captions = [];
  let t = 0;
  content.scenes.forEach((s, i) => {
    const st = sceneVoiceState(proj, content, s);
    const vtext = sceneVoiceText(s);
    const tokens = spokenTokens(vtext);
    let dur, words, source, silences = null, raw = null;
    if (st.fresh) {
      const wf = wordsFile(proj, s);
      const cached = fs.existsSync(wf) ? readJson(wf) : null;
      dur = r3(ffprobeDuration(st.file));
      if (cached && cached.voiceHash === st.hash) {
        words = cached.words;
        source = cached.source;
        silences = cached.silences;
        raw = cached.raw || null;
      } else {
        const sd = detectSilences(st.file);
        words = estimateTokens(tokens, sd);
        source = 'estimate';
        silences = sd.silences;
      }
    } else {
      dur = estimateDuration(vtext);
      words = estimateTokens(tokens, { dur, speech: { start: 0.1, end: dur - 0.1 }, silences: [] });
      source = st.exists ? 'estimate-stale' : 'estimate-novoice';
    }
    const last = i === content.scenes.length - 1;
    const start = r3(t);
    const voiceAt = r3(t + (i === 0 ? LEAD : SCENE_LEAD));
    const tail = typeof s.hold === 'number' ? s.hold : last ? TAIL : GAP;
    const end = r3(voiceAt + dur + tail);
    const toks = words.map((w, q) => ({ ...w, w: tokens[q]?.w ?? w.w, n: tokens[q]?.n ?? w.n, punct: tokens[q]?.punct ?? '', t0: r3(voiceAt + w.t0), t1: r3(voiceAt + w.t1) }));
    // Cảnh nhiều dòng thoại: mốc bắt đầu/kết thúc từng dòng (giây trên timeline video). Bong bóng chat và các mốc theo dòng dùng số này.
    let linesT = null;
    let bounds = null;
    if (hasLines(s)) {
      const lf = st.fresh ? readLinesTiming(proj, s, st.hash) : null;
      const exact = source === 'whisper' || source === 'stub';
      let k = 0;
      bounds = new Set();
      linesT = s.lines.map((l, i) => {
        const n = spokenTokens(l.say).length;
        const first = toks[k];
        const last = toks[Math.min(toks.length - 1, k + n - 1)];
        if (k > 0) bounds.add(k);
        k += n;
        const L = lf?.lines?.[i];
        let t0;
        if (exact && first) t0 = first.t0;
        else if (L) t0 = voiceAt + L.start + 0.12;
        else t0 = first ? first.t0 : voiceAt;
        if (L && exact) t0 = Math.min(Math.max(t0, voiceAt + L.start), voiceAt + L.end); // mốc từ không được ra ngoài đoạn của dòng
        let t1 = L ? voiceAt + L.end : last ? last.t1 : t0 + 0.5;
        return { who: l.who, t0: t0, t1 };
      });
      linesT.forEach((l, i) => {
        if (i > 0) l.t0 = Math.max(l.t0, linesT[i - 1].t0 + 0.05);
        l.t0 = r3(l.t0);
        l.t1 = r3(Math.max(l.t1, l.t0 + 0.1));
      });
    }
    scenes.push({ id: s.id, start, voiceAt, voice: dur, end, source, voiceFresh: st.fresh, voiceHash: st.hash, tokens: toks, silences: silences ? silences.map(([a, b]) => [r3(voiceAt + a), r3(voiceAt + b)]) : null, ...(linesT ? { lines: linesT } : {}) });
    t = end;

    // phụ đề
    const units = displayUnits(s, toks);
    let chunks = chunkUnits(units);
    if (bounds && bounds.size) chunks = splitAtBounds(chunks, bounds); // phụ đề không bao giờ gộp 2 dòng thoại
    chunks.forEach((ch, k) => {
      const first = toks[ch[0].i0];
      const lastTok = toks[ch[ch.length - 1].i1];
      const next = chunks[k + 1] ? toks[chunks[k + 1][0].i0] : null;
      let cend = next ? Math.min(next.t0, lastTok.t1 + 0.4) : Math.min(lastTok.t1 + 0.3, end - 0.15);
      cend = Math.max(cend, first.t0 + 0.4);
      captions.push({
        scene: s.id,
        start: r3(first.t0),
        end: r3(cend),
        text: ch.map((u) => u.text).join(' '),
        tok0: ch[0].i0,
        tok1: ch[ch.length - 1].i1,
      });
    });
  });
  return { version: 1, slug: content.slug, total: r3(t), scenes, captions };
}

export function writeTimingFiles(proj, timing) {
  writeJson(proj.timingPath, timing);
  fs.writeFileSync(path.join(proj.work, 'captions.srt'), timing.captions.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n'), 'utf8');
}

// ---------- đổi mốc showAt ra giây ----------
/** Trả về hàm at(spec, fallbackSec) cho 1 cảnh trong timing. */
export function makeResolver(sceneTiming, onMiss) {
  return (spec, fallback) => {
    const p = (() => {
      try {
        return parseAt(spec);
      } catch (e) {
        onMiss?.(`${spec}: ${e.message}`);
        return null;
      }
    })();
    if (!p) return fallback;
    if (p.kind === 'sec') return sceneTiming.voiceAt + p.sec;
    const idx = findPhrase(sceneTiming.tokens, p.words, p.nth);
    if (idx < 0) {
      onMiss?.(`không thấy "${p.words.join(' ')}" trong lời đọc ${sceneTiming.id}`);
      return fallback;
    }
    return sceneTiming.tokens[idx].t0 + p.offset;
  };
}

// ---------- báo cáo lệch ----------
export function buildAlignReport(proj, content, timing, { threshold = 0.1 } = {}) {
  const rows = [];
  let misses = 0;
  const lags = [];
  const indLags = [];
  const byScene = new Map(timing.scenes.map((s) => [s.id, s]));
  timing.captions.forEach((c, i) => {
    const sc = byScene.get(c.scene);
    const tok = sc.tokens[c.tok0];
    const lag = r3(c.start - tok.t0);
    // đối chiếu độc lập: mốc hết khoảng lặng (tiếng bắt đầu) gần nhất do silencedetect đo trên file giọng
    let onset = null;
    if (sc.silences) {
      const ends = sc.silences.filter((g) => g[1] - g[0] >= 0.18 || g[0] <= sc.voiceAt + 0.03).map((g) => g[1]).filter((e) => tok.t1 > e - 0.02);
      const near = ends.filter((e) => Math.abs(e - c.start) <= 0.5 && !sc.tokens.some((tk, q) => q !== c.tok0 && tk.t0 >= e - 0.05 && tk.t0 < c.start - 0.001)).sort((a, b) => Math.abs(a - c.start) - Math.abs(b - c.start))[0];
      if (near !== undefined) onset = near;
    }
    const indLag = onset === null ? null : r3(c.start - onset);
    const rawLag = tok.raw !== null && tok.raw !== undefined ? r3(c.start - (sc.voiceAt + (tok.raw - sc.voiceAt))) : null;
    const bad = Math.abs(lag) > threshold || (indLag !== null && Math.abs(indLag) > threshold);
    if (bad) misses++;
    lags.push(Math.abs(lag));
    if (indLag !== null) indLags.push(Math.abs(indLag));
    rows.push({ n: i + 1, scene: c.scene, text: c.text, start: c.start, word: tok.w, wordStart: tok.t0, src: tok.src, lag, onset, indLag, rawLag, bad });
  });
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const stat = { count: rows.length, maxLag: r3(Math.max(0, ...lags)), meanLag: r3(mean(lags)), indCount: indLags.length, maxInd: r3(Math.max(0, ...indLags)), meanInd: r3(mean(indLags)), misses };
  const fmt = (x) => (x === null ? '-' : (x >= 0 ? '+' : '') + x.toFixed(3));
  const lines = [];
  lines.push(`# Báo cáo căn phụ đề - ${content.slug}`);
  lines.push('');
  lines.push(`Ngưỡng đạt: lệch <= ${threshold.toFixed(2)} giây ở MỌI dòng.`);
  lines.push('');
  lines.push('## Tóm tắt');
  lines.push('');
  lines.push(`- Số dòng phụ đề: **${stat.count}**`);
  lines.push(`- Lệch so với từ đầu của dòng (mốc đã căn): lớn nhất **${stat.maxLag.toFixed(3)} s**, trung bình **${stat.meanLag.toFixed(3)} s**`);
  lines.push(`- Đối chiếu độc lập với khoảng lặng đo bằng ffmpeg silencedetect (${stat.indCount} dòng đứng ngay sau chỗ nghỉ): lớn nhất **${stat.maxInd.toFixed(3)} s**, trung bình **${stat.meanInd.toFixed(3)} s**`);
  lines.push(`- Dòng vượt ngưỡng: **${stat.misses}**`);
  lines.push('');
  lines.push('Nguồn mốc từng cảnh: ' + timing.scenes.map((s) => `${s.id}=${s.source}`).join(', '));
  lines.push('');
  lines.push('## Chi tiết từng dòng');
  lines.push('');
  lines.push('| # | Cảnh | Phụ đề | Phụ đề bắt đầu (s) | Từ đầu lời đọc | Từ bắt đầu (s) | Lệch | Hết lặng gần nhất (s) | Lệch độc lập | Kết quả |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    lines.push(`| ${r.n} | ${r.scene} | ${r.text.replace(/\|/g, '/')} | ${r.start.toFixed(3)} | ${r.word} (${r.src}) | ${r.wordStart.toFixed(3)} | ${fmt(r.lag)} | ${r.onset === null ? '-' : r.onset.toFixed(3)} | ${fmt(r.indLag)} | ${r.bad ? 'LỆCH' : 'đạt'} |`);
  }
  lines.push('');
  lines.push('Ghi chú: "Từ bắt đầu" là mốc từ đã căn (whisper.cpp + bám khoảng lặng). "Hết lặng gần nhất" đo độc lập từ chính file giọng nên chỉ có ở các dòng mở đầu sau chỗ nghỉ. Dòng giữa câu không có chỗ nghỉ để đối chiếu độc lập, nên dựa vào mốc từ của whisper.');
  if (timing.scenes.some((s) => s.source !== 'whisper' && s.source !== 'stub')) lines.push('\nCẢNH BÁO: có cảnh chưa căn bằng whisper (ước lượng), độ chính xác thấp hơn.');
  const text = lines.join('\n') + '\n';
  fs.writeFileSync(path.join(proj.dir, 'ALIGN-REPORT.md'), text, 'utf8');
  return { rows, stat, path: path.join(proj.dir, 'ALIGN-REPORT.md') };
}

/** align: đọc giọng thiếu? (không) -> căn từng cảnh -> timing.json + captions.srt + ALIGN-REPORT.md */
export async function alignAll(proj, content, { log, noWhisper, only } = {}) {
  ensureDir(proj.work);
  for (const s of content.scenes) {
    if (only && !only.includes(s.id)) continue;
    const st = sceneVoiceState(proj, content, s);
    if (!st.fresh) {
      if (!st.exists) throw new Error(`Cảnh ${s.id} chưa có giọng đọc. Chạy: voice.`);
      throw new Error(`Cảnh ${s.id}: lời đọc đã đổi so với file giọng. Chạy: voice --scene ${s.id}.`);
    }
    alignScene(proj, content, s, { log, noWhisper });
  }
  const timing = computeTiming(proj, content);
  writeTimingFiles(proj, timing);
  const report = buildAlignReport(proj, content, timing);
  return { timing, report };
}

export { ensureVoices, voiceFile };
