// Đọc, bổ sung mặc định và kiểm tra NOI-DUNG.json. Mọi thông báo lỗi bằng tiếng Việt.
import fs from 'node:fs';
import path from 'node:path';
import { SCENE_TYPES, TYPE_NAMES } from '../scenes/index.js';
import { hasEmoji, hexOk, normWord, readJson, stripDiacritics } from './util.mjs';
import { SFX_NAMES } from './sfxsynth.mjs';

export const ASPECTS = ['9:16', '16:9'];
export const ASPECT_DIR = { '9:16': 'hf-9x16', '16:9': 'hf-16x9' };
export const ASPECT_TAG = { '9:16': '9x16', '16:9': '16x9' };
export const THEMES = ['glass', 'pop'];
export const VI_VOICES = ['vi-VN-HoaiMyNeural', 'vi-VN-NamMinhNeural'];
export const REACT_STYLES = ['pop', 'shake', 'zoom'];
export const LINE_GAP = 0.35; // giây nghỉ giữa 2 dòng thoại trong cùng một cảnh

/** Cảnh có nhiều dòng thoại (nhiều giọng) không? */
export const hasLines = (s) => Array.isArray(s?.lines) && s.lines.length > 0;
/** Lời đọc của cảnh: ghép các lines[].say, hoặc voice nếu là cảnh 1 giọng. Dùng ở mọi nơi cần "lời đọc". */
export function sceneVoiceText(s) {
  if (hasLines(s)) return s.lines.map((l) => String(l?.say ?? '').trim()).filter(Boolean).join(' ');
  return String(s?.voice ?? '');
}
/** Giọng/tốc độ/cao độ của một thành viên cast (hoặc giọng chung nếu who trống/không có). */
export function resolveVoice(content, who) {
  const g = content.voice || {};
  const m = who ? content.cast?.[who] : null;
  if (!m) return { voice: g.voice, rate: g.rate, pitch: g.pitch };
  return { voice: m.voice || g.voice, rate: m.rate || g.rate, pitch: m.pitch || '+0Hz' };
}
/** Cảnh này có ẩn phụ đề chạy dưới màn hình không? (chat mặc định ẩn vì bong bóng đã hiện chữ) */
export const captionsHidden = (s) => (s?.noCaptions === undefined ? s?.type === 'chat' : Boolean(s.noCaptions));

export const DEFAULT_BRAND = {
  primary: '#32B67A',
  button: '#2F9E1F',
  bgDark: '#081526',
  fontHeading: 'Montserrat',
  fontBody: 'Be Vietnam Pro',
  logo: '',
  hotline: '',
  source: '',
};

/** Thư mục dự án = thư mục chứa NOI-DUNG.json. */
export function projectOf(contentPath) {
  const abs = path.resolve(contentPath);
  const dir = path.dirname(abs);
  return {
    contentPath: abs,
    dir,
    assets: path.join(dir, 'assets'),
    work: path.join(dir, 'work'),
    vo: path.join(dir, 'work', 'vo'),
    render: path.join(dir, 'work', 'render'),
    qa: path.join(dir, 'work', 'qa'),
    output: path.join(dir, 'output'),
    timingPath: path.join(dir, 'work', 'timing.json'),
    hfDir: (aspect) => path.join(dir, 'work', ASPECT_DIR[aspect]),
  };
}

export function loadContent(contentPath) {
  const abs = path.resolve(contentPath);
  if (!fs.existsSync(abs)) throw new Error(`Không thấy file nội dung: ${abs}`);
  let raw;
  try {
    raw = readJson(abs);
  } catch (e) {
    throw new Error(`NOI-DUNG.json không đọc được (sai cú pháp JSON): ${e.message}`);
  }
  return withDefaults(raw);
}

export function withDefaults(c) {
  const o = JSON.parse(JSON.stringify(c || {}));
  o.version = o.version ?? 1;
  o.aspects = Array.isArray(o.aspects) && o.aspects.length ? o.aspects : [...ASPECTS];
  o.brand = { ...DEFAULT_BRAND, ...(o.brand || {}) };
  o.voice = { engine: 'edge-tts', voice: 'vi-VN-HoaiMyNeural', rate: '+8%', vocab: [], ...(o.voice || {}) };
  o.music = { file: 'auto', volume: 0.55, duck: true, fadeOut: 1.5, ...(o.music || {}) };
  o.sfx = Array.isArray(o.sfx) ? o.sfx : [];
  o.captions = { highlight: [], ...(o.captions || {}) };
  o.theme = o.theme ?? 'glass';
  if (o.cast && typeof o.cast === 'object' && !Array.isArray(o.cast)) {
    const sides = ['left', 'right'];
    Object.entries(o.cast).forEach(([k, m], i) => {
      if (!m || typeof m !== 'object') return;
      if (m.name === undefined) m.name = k;
      if (m.voice === undefined) m.voice = o.voice.voice;
      if (m.rate === undefined) m.rate = o.voice.rate;
      if (m.pitch === undefined) m.pitch = '+0Hz';
      if (m.side === undefined) m.side = sides[i % 2];
      if (m.avatar === undefined || m.avatar === '') m.avatar = String(m.name || k).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase().slice(0, 2) || '?';
    });
  } else if (o.cast === undefined) o.cast = {};
  o.scenes = Array.isArray(o.scenes) ? o.scenes : [];
  return o;
}

// ---------- từ lời đọc ----------
/** Tách lời đọc thành các từ: { w: chữ gốc, n: chữ chuẩn hoá, punct: dấu câu cuối từ }. */
export function spokenTokens(text) {
  const out = [];
  for (const raw of String(text || '').split(/\s+/).filter(Boolean)) {
    const m = raw.match(/^(.*?)([.,:;?!…]+)?$/u);
    const w = (m ? m[1] : raw).replace(/^[("“'‘\[]+|[)"”'’\]]+$/gu, '');
    const n = normWord(w);
    if (!n) {
      if (out.length && m && m[2]) out[out.length - 1].punct += m[2];
      continue;
    }
    out.push({ w, n, punct: m && m[2] ? m[2] : '', idx: out.length });
  }
  return out;
}

/** "từ chối +0.3" | "visa#2" | 2.4 -> { kind, ... }. Ném lỗi nếu cú pháp sai. */
export function parseAt(spec) {
  if (spec === undefined || spec === null || spec === '') return null;
  if (typeof spec === 'number') {
    if (!Number.isFinite(spec) || spec < 0) throw new Error(`mốc giây phải là số >= 0 (đang là ${spec})`);
    return { kind: 'sec', sec: spec };
  }
  let s = String(spec).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return { kind: 'sec', sec: Number(s) };
  let offset = 0;
  const mo = s.match(/^(.*?)\s+([+-]\d+(?:\.\d+)?)s?$/);
  if (mo) {
    s = mo[1].trim();
    offset = Number(mo[2]);
  }
  let nth = 1;
  const mn = s.match(/^(.*?)#(\d+)$/);
  if (mn) {
    s = mn[1].trim();
    nth = Math.max(1, Number(mn[2]));
  }
  const words = s.split(/\s+/).map(normWord).filter(Boolean);
  if (!words.length) throw new Error('mốc theo từ bị trống');
  return { kind: 'phrase', words, nth, offset };
}

/** Tìm cụm từ trong danh sách token. Trả về chỉ số token đầu hoặc -1. */
export function findPhrase(tokens, words, nth = 1) {
  const eq = (a, b) => a === b;
  const loose = (a, b) => stripDiacritics(a) === stripDiacritics(b);
  for (const cmp of [eq, loose]) {
    let seen = 0;
    for (let i = 0; i + words.length <= tokens.length; i++) {
      let ok = true;
      for (let j = 0; j < words.length; j++) if (!cmp(tokens[i + j].n, words[j])) { ok = false; break; }
      if (ok && ++seen === nth) return i;
    }
  }
  return -1;
}

/** Mọi trường mốc (khoá kết thúc bằng "At") trong 1 cảnh: [{ path, value }]. */
export function collectAnchors(scene) {
  const out = [];
  const walk = (o, p) => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      const np = p ? `${p}.${k}` : k;
      if (/At$/.test(k) && (typeof v === 'string' || typeof v === 'number')) out.push({ path: np, value: v });
      else if (v && typeof v === 'object') walk(v, np);
    }
  };
  walk(scene, '');
  return out;
}

function deepStrings(o, p, cb) {
  if (typeof o === 'string') cb(o, p);
  else if (Array.isArray(o)) o.forEach((x, i) => deepStrings(x, `${p}[${i}]`, cb));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) deepStrings(v, p ? `${p}.${k}` : k, cb);
}

export function getPath(o, p) {
  return p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
}

/** Kiểm tra cấu trúc nội dung. Trả về { errors, warnings }. `proj` dùng để kiểm tra file tồn tại. */
export function validateContent(c, proj) {
  const errors = [];
  const warnings = [];
  const fileExists = (rel) => {
    if (!proj) return true;
    const p = path.isAbsolute(rel) ? rel : path.resolve(proj.dir, rel);
    return fs.existsSync(p);
  };
  if (!c || typeof c !== 'object' || Array.isArray(c)) return { errors: ['NOI-DUNG.json phải là một đối tượng JSON.'], warnings };
  if (c.version !== 1) errors.push('version phải là 1.');
  if (c.slug !== undefined && !/^[a-z0-9][a-z0-9-]*$/.test(String(c.slug))) errors.push('slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang (VD heybay-visa-qua-canh).');
  if (!c.slug) errors.push('Thiếu slug (tên ngắn của video, dùng đặt tên file).');
  if (!Array.isArray(c.aspects) || !c.aspects.length || c.aspects.some((a) => !ASPECTS.includes(a))) errors.push('aspects phải là danh sách gồm "9:16" và/hoặc "16:9".');

  const b = c.brand || {};
  for (const k of ['primary', 'button', 'bgDark']) if (!hexOk(b[k])) errors.push(`brand.${k} phải là mã màu dạng #RRGGBB (đang là "${b[k] ?? ''}").`);
  for (const k of ['primaryLight', 'danger']) if (b[k] !== undefined && b[k] !== '' && !hexOk(b[k])) errors.push(`brand.${k} phải là mã màu dạng #RRGGBB.`);
  for (const k of ['fontHeading', 'fontBody']) if (!b[k] || typeof b[k] !== 'string' || /["<>;{}]/.test(b[k])) errors.push(`brand.${k} phải là tên font (không chứa dấu nháy kép hay ký tự đặc biệt).`);
  if (b.bgOverlay !== undefined && !['brand', 'neutral', 'none'].includes(b.bgOverlay)) errors.push('brand.bgOverlay chỉ nhận brand (phủ màu thương hiệu), neutral (giữ màu ảnh gốc, tối nhẹ mép trên/dưới) hoặc none (không phủ).');
  if (b.bar !== undefined && (typeof b.bar !== 'object' || Array.isArray(b.bar))) errors.push('brand.bar phải là đối tượng { enabled, tagline, right }.');
  if (b.bar && b.bar.style !== undefined && !['', 'brand', 'zalo'].includes(b.bar.style)) errors.push('brand.bar.style chỉ nhận brand (viền màu thương hiệu) hoặc zalo (viên xanh Zalo phát sáng, nhấp nháy ở cảnh kêu gọi — luật R016).');
  if (b.logo && !fileExists(b.logo)) errors.push(`Không thấy file logo: ${b.logo}`);

  const v = c.voice || {};
  if (!['edge-tts', 'elevenlabs', 'openai', 'stub'].includes(v.engine)) errors.push('voice.engine chỉ nhận "edge-tts", "elevenlabs", "openai" hoặc "stub".');
  if (!v.voice || typeof v.voice !== 'string') errors.push('voice.voice thiếu (VD vi-VN-HoaiMyNeural).');
  if (v.pitch !== undefined && !/^[+-]\d{1,3}Hz$/.test(String(v.pitch))) errors.push('voice.pitch phải có dạng +0Hz, -12Hz hoặc +20Hz.');
  if (!/^[+-]\d{1,3}%$/.test(String(v.rate ?? ''))) errors.push('voice.rate phải có dạng +5% hoặc -10%.');

  if (c.theme !== undefined && !THEMES.includes(c.theme)) errors.push('theme chỉ nhận glass (mặc định, giữ diện mạo cũ) hoặc pop (sáng, vui, chữ viền dày).');
  const cast = c.cast && typeof c.cast === 'object' && !Array.isArray(c.cast) ? c.cast : {};
  if (c.cast !== undefined && (typeof c.cast !== 'object' || Array.isArray(c.cast) || c.cast === null)) errors.push('cast phải là đối tượng { "khach": { name, voice, rate, pitch, side, avatar } }.');
  for (const [k, mm] of Object.entries(cast)) {
    const ct = `cast.${k}`;
    if (!/^[a-z][a-z0-9_-]*$/i.test(k)) errors.push(`${ct}: khoá chỉ gồm chữ không dấu, số, gạch (VD khach, heybay).`);
    if (!mm || typeof mm !== 'object') {
      errors.push(`${ct}: phải là đối tượng { name, voice, rate, pitch, side, avatar }.`);
      continue;
    }
    if (typeof mm.name !== 'string' || !mm.name.trim()) errors.push(`${ct}.name phải là tên hiện trên chat (không để trống).`);
    if (v.engine === 'edge-tts') {
      if (!/^[a-z]{2,3}-[A-Z]{2}(-[A-Za-z]+)?-[A-Za-z]+Neural$/.test(String(mm.voice))) errors.push(`${ct}.voice phải là tên giọng edge-tts (VD vi-VN-NamMinhNeural), đang là "${mm.voice ?? ''}".`);
      else if (/^vi-VN-/.test(mm.voice) && !VI_VOICES.includes(mm.voice)) errors.push(`${ct}.voice: tiếng Việt chỉ có ${VI_VOICES.join(' và ')}.`);
    }
    if (!/^[+-]\d{1,3}%$/.test(String(mm.rate))) errors.push(`${ct}.rate phải có dạng +6% hoặc -10%.`);
    if (!/^[+-]\d{1,3}Hz$/.test(String(mm.pitch))) errors.push(`${ct}.pitch phải có dạng +0Hz, -12Hz hoặc +20Hz.`);
    if (!['left', 'right'].includes(mm.side)) errors.push(`${ct}.side chỉ nhận left hoặc right (bên bong bóng chat).`);
    if (typeof mm.avatar !== 'string' || !(mm.avatar === 'logo' || (mm.avatar.length >= 1 && [...mm.avatar].length <= 3))) errors.push(`${ct}.avatar phải là 1–3 chữ cái hoặc "logo" (logo thương hiệu trong vòng tròn trắng).`);
    else if (mm.avatar === 'logo' && !b.logo) warnings.push(`${ct}.avatar = "logo" nhưng brand.logo trống, sẽ dùng chữ cái thay thế.`);
  }

  const m = c.music || {};
  if (typeof m.volume !== 'number' || m.volume < 0 || m.volume > 1) errors.push('music.volume phải từ 0 đến 1.');
  if (typeof m.fadeOut !== 'number' || m.fadeOut < 0 || m.fadeOut > 10) errors.push('music.fadeOut phải từ 0 đến 10 giây.');
  if (m.file && m.file !== 'auto' && !fileExists(m.file)) errors.push(`Không thấy file nhạc nền: ${m.file}`);

  if (!Array.isArray(c.scenes) || !c.scenes.length) {
    errors.push('Cần ít nhất 1 cảnh trong scenes.');
    return { errors, warnings };
  }
  const ids = new Set();
  c.scenes.forEach((s, i) => {
    const tag = `Cảnh ${i + 1}${s?.id ? ` (${s.id})` : ''}`;
    if (!s || typeof s !== 'object') return errors.push(`${tag}: phải là một đối tượng.`);
    if (!s.id || !/^[a-z][a-z0-9_-]*$/i.test(s.id)) errors.push(`${tag}: id phải bắt đầu bằng chữ, chỉ gồm chữ/số/gạch (VD s01).`);
    else if (ids.has(s.id)) errors.push(`${tag}: id bị trùng.`);
    else ids.add(s.id);
    const mod = SCENE_TYPES[s.type];
    if (!mod) return errors.push(`${tag}: type "${s.type}" không có. Dùng một trong: ${TYPE_NAMES.join(', ')}.`);
    const dialog = s.lines !== undefined;
    if (dialog) {
      if (!Array.isArray(s.lines) || !s.lines.length) errors.push(`${tag}: lines không được rỗng (cần ít nhất 1 dòng thoại).`);
      if (s.voice !== undefined && String(s.voice).trim()) errors.push(`${tag}: đã có lines thì không dùng voice (lời đọc lấy từ lines[].say). Xoá voice hoặc xoá lines.`);
      (Array.isArray(s.lines) ? s.lines : []).forEach((l, j) => {
        const lt = `${tag}, dòng thoại ${j + 1}`;
        if (!l || typeof l !== 'object') return errors.push(`${lt}: phải là đối tượng { who, say, text }.`);
        if (!l.who || !cast[l.who]) errors.push(`${lt}: who "${l.who ?? ''}" không có trong cast${Object.keys(cast).length ? ` (có: ${Object.keys(cast).join(', ')})` : ' (chưa khai báo cast)'}.`);
        if (!l.say || !spokenTokens(l.say).length) errors.push(`${lt}: thiếu lời đọc (say).`);
        if (l.text !== undefined && typeof l.text !== 'string') errors.push(`${lt}: text phải là chuỗi.`);
        if (l.image !== undefined && String(l.image).trim() && !fileExists(l.image)) errors.push(`${lt}: không thấy file ảnh ${l.image}.`);
        if (l.fact !== undefined && (!l.fact || typeof l.fact !== 'object' || !String(l.fact.text || '').trim())) errors.push(`${lt}: fact cần có text (và nên có source).`);
        if (l.react !== undefined) {
          if (!l.react || typeof l.react !== 'object' || !String(l.react.text || '').trim()) errors.push(`${lt}: react cần có text (VD "ỦA?!").`);
          else if ([...String(l.react.text)].length > 24) errors.push(`${lt}: react.text tối đa 24 ký tự.`);
          if (l.react?.style !== undefined && !REACT_STYLES.includes(l.react.style)) errors.push(`${lt}: react.style chỉ nhận ${REACT_STYLES.join(', ')}.`);
        }
      });
    } else if (!s.voice || !String(s.voice).trim()) errors.push(`${tag}: thiếu lời đọc (voice).`);
    if (s.speaker !== undefined && s.speaker !== '') {
      if (!cast[s.speaker]) errors.push(`${tag}: speaker "${s.speaker}" không có trong cast.`);
      else if (dialog) warnings.push(`${tag}: có lines nên speaker bị bỏ qua (mỗi dòng thoại có who riêng).`);
    }
    if (s.noCaptions !== undefined && typeof s.noCaptions !== 'boolean') errors.push(`${tag}: noCaptions phải là true hoặc false.`);
    if (s.react !== undefined) {
      if (!Array.isArray(s.react)) errors.push(`${tag}: react phải là danh sách [{ text, at, style }].`);
      else s.react.forEach((r, j) => {
        const rt = `${tag}, react ${j + 1}`;
        if (!r || !String(r.text || '').trim()) return errors.push(`${rt}: thiếu text (VD "ỦA?!").`);
        if ([...String(r.text)].length > 24) errors.push(`${rt}: text tối đa 24 ký tự.`);
        if (r.style !== undefined && !REACT_STYLES.includes(r.style)) errors.push(`${rt}: style chỉ nhận ${REACT_STYLES.join(', ')}.`);
        if (r.at !== undefined && r.at !== '' && r.at !== null) {
          try {
            const p = parseAt(r.at);
            if (p?.kind === 'phrase' && findPhrase(spokenTokens(sceneVoiceText(s)), p.words, p.nth) < 0) errors.push(`${rt}: mốc at = "${r.at}" không có trong lời đọc của cảnh.`);
          } catch (e) {
            errors.push(`${rt}: mốc at: ${e.message}.`);
          }
        }
      });
    }
    if (s.hold !== undefined && !(typeof s.hold === 'number' && s.hold >= 0 && s.hold <= 20)) errors.push(`${tag}: hold phải từ 0 đến 20 giây.`);
    if (!s.bg || (!s.bg.file && !s.bg.glow)) errors.push(`${tag}: thiếu ảnh nền (bg.file) — hoặc bật bg.glow (nền tối phát sáng vẽ sẵn).`);
    else if (s.bg.file && !s.bg.glow && !fileExists(s.bg.file)) errors.push(`${tag}: không thấy ảnh nền ${s.bg.file}.`);
    for (const k of ['pos916', 'pos169']) if (s.bg?.[k] !== undefined && !/^-?\d+(\.\d+)?%\s+-?\d+(\.\d+)?%$/.test(String(s.bg[k]))) errors.push(`${tag}: bg.${k} phải có dạng "50% 40%".`);
    for (const k of ['extra916', 'extra169']) if (s.bg?.[k] !== undefined && s.bg[k] !== '' && !/^([a-z-]+:\s*-?[\d.]+(%|px)?;?\s*)+$/i.test(String(s.bg[k]))) errors.push(`${tag}: bg.${k} chỉ nhận CSS đơn giản như "width:170%;left:-4%".`);
    for (const f of mod.fields || []) {
      if (f.required && !String(getPath(s, f.key) ?? '').trim() && !(f.kind === 'pairs' && (getPath(s, f.key) || []).length)) errors.push(`${tag}: thiếu "${f.label}".`);
      if (f.kind === 'asset' && String(getPath(s, f.key) ?? '').trim() && !fileExists(getPath(s, f.key))) errors.push(`${tag}: không thấy file ${getPath(s, f.key)} (${f.label}).`);
    }
    // mốc showAt
    const toks = spokenTokens(sceneVoiceText(s));
    for (const a of collectAnchors(s)) {
      if (a.value === '' || a.value === null) continue;
      try {
        const p = parseAt(a.value);
        if (p?.kind === 'phrase' && findPhrase(toks, p.words, p.nth) < 0) errors.push(`${tag}: mốc ${a.path} = "${a.value}" không có trong lời đọc của cảnh.`);
      } catch (e) {
        errors.push(`${tag}: mốc ${a.path}: ${e.message}.`);
      }
    }
    for (const o of s.captionOverrides || []) {
      if (!o || !o.say || !o.show) errors.push(`${tag}: captionOverrides cần cả "say" (chữ đọc) và "show" (chữ hiện).`);
      else {
        const w = String(o.say).split(/\s+/).map(normWord).filter(Boolean);
        if (findPhrase(toks, w) < 0) errors.push(`${tag}: captionOverrides "${o.say}" không có trong lời đọc.`);
      }
    }
    if (s.accent !== undefined && s.accent !== '' && !hexOk(s.accent)) errors.push(`${tag}: accent phải là mã màu dạng #RRGGBB hoặc để trống.`);
    if (s.type === 'point' && !['none', 'compare', 'proof', undefined].includes(s.panel)) errors.push(`${tag}: panel chỉ nhận none, compare hoặc proof.`);
    if (s.caption !== undefined && typeof s.caption !== 'string') errors.push(`${tag}: caption phải là chuỗi.`);
    mod.validate?.(s, { tag, cast, errors, warnings });
  });
  for (const [i, x] of (c.sfx || []).entries()) {
    if (!x || !ids.has(x.scene)) errors.push(`sfx[${i}]: cảnh "${x?.scene}" không tồn tại.`);
    else if (x.file && /^auto-/.test(x.file)) {
      if (!SFX_NAMES.includes(x.file)) errors.push(`sfx[${i}]: tiếng động tự tạo "${x.file}" không có. Dùng một trong: ${SFX_NAMES.join(', ')}.`);
    } else if (x.file && !fileExists(x.file)) errors.push(`sfx[${i}]: không thấy file ${x.file}.`);
  }
  if (!Array.isArray(c.captions?.highlight)) errors.push('captions.highlight phải là danh sách từ khoá.');
  deepStrings(c, '', (s, p) => {
    if (hasEmoji(s)) errors.push(`${p}: có emoji. Video giải thích không dùng emoji (luật R009).`);
  });
  const lowBytes = JSON.stringify(c).length;
  if (lowBytes > 400000) warnings.push('NOI-DUNG.json rất lớn, kiểm tra lại.');
  return { errors, warnings };
}
