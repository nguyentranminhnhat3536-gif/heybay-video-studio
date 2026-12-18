// Tiện ích dùng chung cho mẫu video giải thích. Không phụ thuộc npm.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EXPLAINER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SKILL_DIR = path.resolve(EXPLAINER_DIR, '..');

export const sha1 = (s) => crypto.createHash('sha1').update(s).digest('hex');
export const r3 = (n) => Number(Number(n).toFixed(3));
export const slash = (p) => String(p).replace(/\\/g, '/');
export const ensureDir = (p) => (fs.mkdirSync(p, { recursive: true }), p);
export const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
export const writeJson = (p, o) => (ensureDir(path.dirname(p)), fs.writeFileSync(p, JSON.stringify(o, null, 2) + '\n', 'utf8'));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function findBin(name) {
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    for (const e of exts) {
      const p = path.join(dir, name + e);
      try {
        if (fs.statSync(p).isFile()) return p;
      } catch {}
    }
  }
  return null;
}

const shq = (a) => (/[\s&|<>^()"]/.test(String(a)) ? `"${String(a).replace(/"/g, '\\"')}"` : String(a));

/** Chạy lệnh đồng bộ; ném lỗi nếu mã thoát khác 0 (trừ khi opts.allowFail). */
export function run(cmd, args = [], opts = {}) {
  const needShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd);
  const r = spawnSync(needShell ? `"${cmd}"` : cmd, needShell ? args.map(shq) : args, { encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024, shell: needShell, ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0 && !opts.allowFail) throw new Error(`${path.basename(cmd)} lỗi (mã ${r.status}): ${String(r.stderr || r.stdout || '').trim().slice(-600)}`);
  return r;
}

/** Chạy lệnh không đồng bộ, đẩy từng dòng log qua onLine. */
export function runAsync(cmd, args = [], { cwd, onLine, env } = {}) {
  return new Promise((resolve, reject) => {
    const needShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd);
    const p = spawn(needShell ? `"${cmd}"` : cmd, needShell ? args.map(shq) : args, { cwd, env: env ? { ...process.env, ...env } : process.env, windowsHide: true, shell: needShell });
    let out = '';
    const feed = (d) => {
      const s = d.toString();
      out += s;
      if (out.length > 400000) out = out.slice(-200000);
      if (onLine) for (const l of s.split(/\r?\n/)) if (l.trim()) onLine(l);
    };
    p.stdout.on('data', feed);
    p.stderr.on('data', feed);
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${path.basename(cmd)} lỗi (mã ${code}): ${out.slice(-600)}`))));
  });
}

export function ffprobeDuration(file) {
  const r = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { allowFail: true });
  const d = parseFloat(String(r.stdout || '').trim());
  return Number.isFinite(d) ? d : 0;
}

export function ffmpegAvailable() {
  return Boolean(findBin('ffmpeg') && findBin('ffprobe'));
}

// ---------- chữ ----------
export const EMOJI_RE = /[\p{Extended_Pictographic}\uFE0F\u200D]/u;
export const hasEmoji = (s) => EMOJI_RE.test(String(s || ''));
export const stripDiacritics = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
/** Chuẩn hoá 1 từ để so khớp: NFC, chữ thường, chỉ giữ chữ + số. */
export const normWord = (s) => String(s).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
export const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Chữ thường -> HTML: xuống dòng thành <br/>, **đậm** thành <b>. */
export const mdHtml = (s) => escHtml(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\r?\n/g, '<br/>');

export function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// ---------- màu ----------
export const hexOk = (h) => /^#[0-9a-f]{6}$/i.test(String(h || ''));
export const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const clamp8 = (n) => Math.max(0, Math.min(255, Math.round(n)));
export const rgbToHex = (rgb) => '#' + rgb.map((n) => clamp8(n).toString(16).padStart(2, '0')).join('').toUpperCase();
export const shiftHex = (h, d) => rgbToHex(hexToRgb(h).map((v, i) => v + d[i]));
export const mixHex = (a, b, t) => {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
};
export const rgba = (h, a) => `rgba(${hexToRgb(h).join(',')},${a})`;

// ---------- thời gian ----------
export function srtTime(x) {
  const ms = Math.round(x * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor((ms % 3600000) / 60000))}:${p(Math.floor((ms % 60000) / 1000))},${p(ms % 1000, 3)}`;
}

export function stamp() {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`;
}

/** Ghi bản sao lưu file.bak-<thời gian>, giữ `keep` bản mới nhất. */
export function backupFile(abs, keep = 20) {
  if (!fs.existsSync(abs)) return null;
  const bak = `${abs}.bak-${stamp()}`;
  fs.copyFileSync(abs, bak);
  const dir = path.dirname(abs);
  const base = path.basename(abs) + '.bak-';
  const all = fs.readdirSync(dir).filter((f) => f.startsWith(base)).sort();
  for (const f of all.slice(0, Math.max(0, all.length - keep))) fs.rmSync(path.join(dir, f), { force: true });
  return bak;
}

export function isCapCutOpen() {
  try {
    if (process.platform === 'win32') return /CapCut\.exe/i.test(spawnSync('tasklist', ['/FI', 'IMAGENAME eq CapCut.exe', '/NH'], { encoding: 'utf8', windowsHide: true }).stdout || '');
    if (process.platform === 'darwin') return spawnSync('pgrep', ['-x', 'CapCut']).status === 0;
  } catch {}
  return false;
}

export function totalRamGb() {
  return os.totalmem() / 1024 ** 3;
}

export function findChrome() {
  const cands = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    process.env.CHROME_BIN,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/local/bin/chromium',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    findBin('google-chrome'),
    findBin('chromium'),
    findBin('chromium-browser'),
  ].filter(Boolean);
  const direct = cands.find((p) => fs.existsSync(p));
  if (direct) return direct;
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

// ---------- độ tương phản ----------
const lin = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const luminance = (h) => {
  const [r, g, b] = hexToRgb(h).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** Tối dần màu cho đến khi chữ trắng đọc rõ được trên nền này (tỉ lệ tương phản >= min). */
export function darkenForWhite(hex, min = 4.5) {
  let c = hex;
  for (let k = 1; k <= 12 && contrast(c, '#FFFFFF') < min; k++) c = mixHex(hex, '#000000', k * 0.06);
  return c;
}
/** Chữ trắng hay gần-đen đọc rõ hơn trên nền này. */
export const readableOn = (hex) => (contrast(hex, '#FFFFFF') >= contrast(hex, '#0B1420') ? '#FFFFFF' : '#0B1420');
