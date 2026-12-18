// Chữ "phản ứng" kiểu truyện tranh (ỦA?!, TRỜI ƠI!): nảy lên (scale từ 0, back.out), nằm ~1,2 giây rồi mờ.
// style: pop (chỉ nảy) | shake (rung cả cảnh vài px ~0,4 giây) | zoom (nhấn nhanh 1,06 lần).
import { escHtml } from './util.mjs';

export const REACT_HOLD = 1.2;

// Cỡ chữ gốc (px) và bề ngang tối đa được chiếm (px) theo khung hình.
const BASE = { V: 170, H: 140, Vp: 120, Hp: 92 };
const MAX_W = { V: 972, H: 1150 }; // 9:16 ~90% bề ngang 1080; 16:9 ~60% bề ngang 1920
const EM_PER_CHAR = 0.7; // Montserrat 900 chữ in hoa: mỗi ký tự ~0,7 em (tính dư cho viền chữ)

/**
 * Cho chữ phản ứng vừa khung: chữ dài (> 10 ký tự, có khoảng trắng) ngắt thành 2 dòng ở khoảng trắng gần giữa nhất,
 * rồi co cỡ chữ để dòng dài nhất không vượt bề ngang cho phép (trừ phần dịch trái/phải).
 */
export function fitReact(text, { V, phone = false, shift = 0 } = {}) {
  const t = String(text || '').trim();
  let lines = [t];
  if ([...t].length > 10 && t.includes(' ')) {
    const mid = t.length / 2;
    let best = -1;
    for (let i = 0; i < t.length; i++) if (t[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
    lines = [t.slice(0, best).trim(), t.slice(best + 1).trim()];
  }
  const longest = Math.max(...lines.map((l) => [...l].length), 1);
  const base = phone ? (V ? BASE.Vp : BASE.Hp) : V ? BASE.V : BASE.H;
  const avail = (V ? MAX_W.V : MAX_W.H) - 2 * Math.abs(shift);
  const font = Math.max(48, Math.min(base, Math.floor(avail / (longest * EM_PER_CHAR))));
  return { lines, font };
}

/** CSS dùng chung (compose chỉ thêm 1 lần khi có chữ phản ứng). Căn giữa bằng flex, không dùng transform (R012). */
export function reactCss(c) {
  const { V, brand, pop } = c;
  const hf = `"${brand.fontHeading}","${brand.fontBody}",sans-serif`;
  const stroke = pop ? 18 : 14;
  return `
/* react */
.rxw{position:absolute;inset:0;display:flex;align-items:flex-start;justify-content:center;padding-top:${V ? 215 : 100}px;pointer-events:none;z-index:7}
.rx{font-family:${hf};font-size:${V ? BASE.V : BASE.H}px;line-height:1;font-weight:900;color:#FFD43B;white-space:nowrap;text-align:center;letter-spacing:.01em;opacity:0;-webkit-text-stroke:${stroke}px #1B1208;paint-order:stroke fill;text-shadow:0 ${pop ? 10 : 8}px 0 #1B1208,0 18px 40px #000a}
/* trong khung chat: đặt ở nửa trên điện thoại (đè tin cũ), KHÔNG đè tin nhắn mới nhất ở dưới cùng */
.rxp{inset:${V ? '34% 0 40% 0' : '18% 0 46% 0'};padding-top:0;align-items:center;z-index:9}
.rxp .rx{font-size:${V ? BASE.Vp : BASE.Hp}px;-webkit-text-stroke:${Math.round(stroke * 0.75)}px #1B1208}
`;
}

/** Một khối chữ phản ứng. cls = lớp định danh (VD "rx3"), phone = đặt trong khung điện thoại, V = khung dọc 9:16. */
export function reactEl(cls, text, rot, { phone = false, shift = 0, V = false } = {}) {
  const { lines, font } = fitReact(text, { V, phone, shift });
  const style = [shift ? `margin-left:${shift}px` : '', `font-size:${font}px`].filter(Boolean).join(';');
  return `<div class="rxw${phone ? ' rxp' : ''} ${cls}"><div class="rx" style="${style}">${lines.map(escHtml).join('<br/>')}</div></div>`;
}

/** Lệnh GSAP cho 1 chữ phản ứng nảy tại giây t. sceneSel = chọn cả cảnh (để rung/zoom). */
export function reactAnim(c, { wrapSel, sceneSel, t, style = 'pop', rot }) {
  const f = c.f;
  const el = `${wrapSel} .rx`;
  const L = [];
  L.push(`tl.fromTo('${el}',{scale:0,opacity:0,rotation:${rot - 14}},{scale:1,opacity:1,rotation:${rot},duration:.38,ease:'back.out(2.4)',immediateRender:true},${f(t)});`);
  L.push(`tl.to('${el}',{opacity:0,scale:1.1,duration:.26,ease:'power2.in'},${f(t + REACT_HOLD - 0.26)});`);
  if (style === 'shake') {
    const k = [-10, 9, -7, 5, -3, 0];
    k.forEach((x, i) => L.push(`tl.to('${sceneSel}',{x:${x},duration:.07,ease:'none'},${f(t + 0.02 + i * 0.07)});`));
  } else if (style === 'zoom') {
    L.push(`tl.to('${sceneSel}',{scale:1.06,duration:.12,ease:'power2.out',transformOrigin:'50% 50%'},${f(t)});`);
    L.push(`tl.to('${sceneSel}',{scale:1,duration:.34,ease:'power2.inOut'},${f(t + 0.12)});`);
  }
  return L;
}
