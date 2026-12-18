// Tiếng động tự tạo (tất định, không ngẫu nhiên giữa các lần chạy): nhẹ, ngắn, không chói, đỉnh thấp hơn nhiều so với giọng đọc.
// Mỗi hàm ghi 1 file WAV stereo 48 kHz. Dùng qua tên "auto-..." trong sfx[].file.
import fs from 'node:fs';

export const SR = 48000;

export function writeWav(file, L, R) {
  const N = L.length;
  const buf = Buffer.alloc(44 + N * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + N * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

const TAU = 2 * Math.PI;
const lcg = (seed) => {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
};
/** Dựng tín hiệu mono từ hàm f(t, i), rồi ghi 2 kênh. gain = biên độ đỉnh mong muốn. */
function render(file, dur, f, gain) {
  const N = Math.floor(dur * SR);
  const x = new Float32Array(N);
  let peak = 1e-9;
  for (let i = 0; i < N; i++) {
    x[i] = f(i / SR, i);
    peak = Math.max(peak, Math.abs(x[i]));
  }
  const fade = Math.min(Math.floor(0.004 * SR), N); // 4 ms cuối về 0, tránh tiếng "tách"
  for (let i = 0; i < N; i++) x[i] = (x[i] / peak) * gain * (i > N - fade ? (N - i) / fade : 1);
  writeWav(file, x, x);
}

/** Tiếng "thịch" nhẹ (kick trầm + chút nhiễu giấy), rất ngắn. Giữ nguyên như bản đầu. */
export function synthThump(file) {
  const N = Math.floor(0.35 * SR);
  const L = new Float32Array(N), Rc = new Float32Array(N);
  let seed = 777, lp = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const f = 70 + 60 * Math.exp(-t * 40);
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const n = (seed / 0x7fffffff) * 2 - 1;
    lp = lp * 0.85 + n * 0.15;
    const w = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 22) * 0.7 + lp * Math.exp(-t * 35) * 0.9;
    L[i] = w * 0.6;
    Rc[i] = w * 0.6;
  }
  writeWav(file, L, Rc);
}

/** Bong bóng chat hiện lên: "póp" mềm ~70 ms. */
export function synthPop(file) {
  render(file, 0.07, (t) => {
    const f = 520 + 520 * (1 - Math.exp(-t * 90));
    return Math.sin(TAU * f * t) * Math.min(1, t / 0.003) * Math.exp(-t * 55);
  }, 0.5);
}

/** Tích tắc đồng hồ ~40 ms. */
export function synthTick(file) {
  const n = lcg(4242);
  render(file, 0.04, (t) => (Math.sin(TAU * 1700 * t) * 0.8 + n() * 0.25) * Math.min(1, t / 0.0012) * Math.exp(-t * 130), 0.45);
}

/** Chuông nhỏ "ting", tắt dần ~0.6 s. */
export function synthDing(file) {
  render(file, 0.6, (t) => {
    const e = Math.min(1, t / 0.003);
    return e * (Math.sin(TAU * 1175 * t) * Math.exp(-t * 7) + 0.35 * Math.sin(TAU * 2349 * t) * Math.exp(-t * 11) + 0.15 * Math.sin(TAU * 3520 * t) * Math.exp(-t * 16));
  }, 0.45);
}

/** Hai nốt đi lên báo "đúng rồi" ~0.7 s. */
export function synthChime(file) {
  const note = (t, f) => (t < 0 ? 0 : Math.min(1, t / 0.004) * (Math.sin(TAU * f * t) * Math.exp(-t * 6.5) + 0.3 * Math.sin(TAU * 2 * f * t) * Math.exp(-t * 10)));
  render(file, 0.7, (t) => note(t, 784) + note(t - 0.16, 1175), 0.45);
}

/** Tiếng "bzzt" trầm, mềm báo "sai rồi" ~0.35 s. */
export function synthBuzz(file) {
  render(file, 0.35, (t) => {
    const env = Math.min(1, t / 0.012) * Math.exp(-t * 4.5);
    const f = 118 - 14 * t;
    let w = 0;
    for (let k = 1; k <= 5; k++) w += Math.sin(TAU * f * k * t) / (k * k * 0.9);
    return w * env * (0.75 + 0.25 * Math.sin(TAU * 26 * t));
  }, 0.4);
}

/** "Rẹt" kiểu kim đĩa than trượt, nhẹ nhàng ~0.35 s (hài). */
export function synthScratch(file) {
  const n = lcg(99);
  let ph = 0, lp = 0;
  render(file, 0.35, (t) => {
    const k = t / 0.35;
    const f = 1500 * Math.pow(0.14, k) + 160; // trượt từ cao xuống thấp
    ph += (TAU * f) / SR;
    lp = lp * 0.55 + n() * 0.45;
    const env = Math.min(1, t / 0.01) * (1 - k * 0.5) * (k < 0.9 ? 1 : (1 - k) / 0.1);
    return (Math.sin(ph) * 0.55 + Math.sin(ph * 2.01) * 0.2 + lp * 0.35) * env;
  }, 0.38);
}

export const SFX_PRESETS = {
  'auto-thump': synthThump,
  'auto-pop': synthPop,
  'auto-tick': synthTick,
  'auto-ding': synthDing,
  'auto-chime': synthChime,
  'auto-buzz': synthBuzz,
  'auto-scratch': synthScratch,
};
export const SFX_NAMES = Object.keys(SFX_PRESETS);
