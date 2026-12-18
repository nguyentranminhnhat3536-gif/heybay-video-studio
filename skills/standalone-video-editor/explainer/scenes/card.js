// Thẻ thông tin lớn (VD: từng quốc gia), có chip, 2 dòng mô tả, bộ đếm "1/3" và huy hiệu tuỳ chọn.
import { escHtml, mdHtml } from '../lib/util.mjs';

export const type = 'card';
export const label = 'Thẻ thông tin lớn (quốc gia...)';

export const fields = [
  { key: 'kicker', label: 'Dòng dẫn phía trên', kind: 'text' },
  { key: 'name', label: 'Tên lớn', kind: 'text', required: true },
  { key: 'watermark', label: 'Mã chìm (VD US)', kind: 'text' },
  { key: 'counter', label: 'Bộ đếm (VD 1/3)', kind: 'text' },
  { key: 'chip.text', label: 'Chip', kind: 'text' },
  { key: 'chip.showAt', label: 'Chip hiện lúc', kind: 'showAt' },
  { key: 'line1', label: 'Dòng nhỏ', kind: 'text' },
  { key: 'line2', label: 'Dòng mô tả chính', kind: 'text' },
  { key: 'linesAt', label: 'Hai dòng mô tả hiện lúc', kind: 'showAt' },
  { key: 'badge.text', label: 'Huy hiệu tròn (VD 48H, bỏ trống = không có)', kind: 'text' },
  { key: 'badge.showAt', label: 'Huy hiệu chạy lúc', kind: 'showAt' },
];

export const defaults = () => ({
  kicker: 'Dòng dẫn',
  voice: 'Viết lời đọc của cảnh ở đây.',
  bg: { file: '', pos916: '50% 50%', pos169: '50% 50%', bw: false },
  name: 'TÊN',
  watermark: 'XX',
  counter: '1/3',
  chip: { text: 'CẦN VISA', showAt: '' },
  line1: 'Dòng nhỏ',
  line2: 'Dòng mô tả chính',
  linesAt: '',
  badge: { text: '', showAt: '' },
});

const ringSvg = (c) => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="${c.theme.lineMyth}" stroke-width="7"/><circle class="ring" cx="50" cy="50" r="44" fill="none" stroke="${c.theme.primary}" stroke-width="7" stroke-linecap="round" transform="rotate(-90 50 50)" stroke-dasharray="276.5" stroke-dashoffset="276.5"/></svg>`;

export function html(s, c) {
  let count = '';
  if (s.counter) {
    const m = String(s.counter).match(/^\s*(\S+?)\s*\/\s*(\S+)\s*$/);
    count = m ? `<div class="count">${escHtml(m[1])}<span>/${escHtml(m[2])}</span></div>` : `<div class="count">${escHtml(s.counter)}</div>`;
  }
  return `<div class="hl"><span class="kicker">${escHtml(s.kicker || '')}</span></div>
      <div class="gfx country">
        ${count}
        <div class="ccard">
          <div class="code">${escHtml(s.watermark || '')}</div>
          <div class="cname">${escHtml(s.name || '')}</div>
          ${s.chip?.text ? `<div class="chip">${escHtml(s.chip.text)}</div>` : ''}
          <div class="cl1">${mdHtml(s.line1 || '')}</div>
          <div class="cl2">${mdHtml(s.line2 || '')}</div>
          ${s.badge?.text ? `<div class="clock">${ringSvg(c)}<span>${escHtml(s.badge.text)}</span></div>` : ''}
        </div>
      </div>`;
}

export function css(c) {
  const { V, u, theme: t } = c;
  return `
/* card */
.country{flex-direction:column}
.count{position:absolute;top:${V ? 0 : -20}px;right:${V ? 10 : 40}px;font-size:${Math.round(40 * u)}px;font-weight:900;color:${t.primary}}
.count span{color:#4F6584}
.ccard{width:${V ? 900 : 1380}px;background:${t.panel};backdrop-filter:blur(16px);border:2px solid ${t.line};border-radius:32px;padding:${V ? '56px 60px' : '52px 70px'};position:relative;overflow:hidden}
.code{position:absolute;right:${V ? 30 : 60}px;top:${V ? -30 : -60}px;font-size:${V ? 300 : 360}px;font-weight:900;color:#ffffff08;letter-spacing:-.04em}
.cname{font-size:${Math.round(150 * u)}px;font-weight:900;line-height:1;letter-spacing:-.02em}
.chip{display:inline-block;margin:28px 0 34px;background:${t.button};color:#FFFFFF;font-weight:900;font-size:${Math.round(36 * u)}px;padding:12px 26px;border-radius:14px;letter-spacing:.06em}
.cl1{font-size:${Math.round(38 * u)}px;color:#9FB3CC;font-weight:700;margin-bottom:12px}
.cl2{font-size:${V ? 54 : 48}px;font-weight:800;line-height:1.25;max-width:${V ? 590 : 900}px;text-wrap:balance}
.clock{position:absolute;right:${V ? 50 : 80}px;${V ? 'bottom:56px' : 'top:52px'};width:${V ? 170 : 190}px;height:${V ? 170 : 190}px}
.clock svg{width:100%;height:100%}
.clock span{position:absolute;inset:0;display:grid;place-items:center;font-weight:900;font-size:${Math.round(44 * u)}px}
.cname,.count{font-family:"${c.brand.fontHeading}","${c.brand.fontBody}",sans-serif}
`;
}

export function anim(s, c) {
  const { sel, a, v, dur, f, at } = c;
  const L = [];
  L.push(`tl.from('${sel} .ccard',{y:90,opacity:0,duration:.6,ease:'expo.out'},${f(a + 0.1)});`);
  L.push(`tl.from('${sel} .cname',{x:-40,opacity:0,duration:.5,ease:'expo.out'},${f(a + 0.3)});`);
  L.push(`tl.from('${sel} .code',{x:120,opacity:0,duration:1.2,ease:'power2.out'},${f(a + 0.2)});`);
  if (s.chip?.text) L.push(`tl.from('${sel} .chip',{scale:0,opacity:0,duration:.35,ease:'back.out(2.4)'},${f(at(s.chip?.showAt, v + Math.min(2.2, dur * 0.35)))});`);
  L.push(`tl.from('${sel} .cl1, ${sel} .cl2',{y:24,opacity:0,stagger:.2,duration:.45,ease:'power3.out'},${f(at(s.linesAt, v + Math.min(2.6, dur * 0.42)))});`);
  if (s.counter) L.push(`tl.from('${sel} .count',{y:-20,opacity:0,duration:.4},${f(a + 0.2)});`);
  if (s.badge?.text) L.push(`tl.to('${sel} .ring',{strokeDashoffset:0,duration:2,ease:'power2.inOut'},${f(at(s.badge?.showAt, v + 1.2))});`);
  return L;
}
