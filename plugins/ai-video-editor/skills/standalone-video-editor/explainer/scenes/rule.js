// Cảnh "mẹo nhớ nhanh": 2 ô biểu tượng + chữ "hoặc" + dòng kết luận.
import { escHtml, mdHtml } from '../lib/util.mjs';
import { ICONS, ICON_NAMES, ICON_LABELS } from './icons.js';

export const type = 'rule';
export const label = 'Mẹo: 2 ô biểu tượng + kết luận';

const tile = (n) => [
  { key: `tiles.${n}.icon`, label: `Ô ${n + 1}: biểu tượng`, kind: 'select', options: ICON_NAMES.map((k) => [k, ICON_LABELS[k]]) },
  { key: `tiles.${n}.text`, label: `Ô ${n + 1}: chữ`, kind: 'text', required: true },
  { key: `tiles.${n}.showAt`, label: `Ô ${n + 1} hiện lúc`, kind: 'showAt' },
];

export const fields = [
  { key: 'title', label: 'Tiêu đề (Enter = xuống dòng)', kind: 'textarea', required: true },
  ...tile(0),
  { key: 'or.text', label: 'Chữ giữa 2 ô', kind: 'text' },
  { key: 'or.showAt', label: 'Chữ giữa hiện lúc', kind: 'showAt' },
  ...tile(1),
  { key: 'result.text', label: 'Kết luận (chữ to)', kind: 'text', required: true },
  { key: 'result.sub', label: 'Chữ nhỏ dưới kết luận', kind: 'text' },
  { key: 'result.showAt', label: 'Kết luận hiện lúc', kind: 'showAt' },
];

export const defaults = () => ({
  title: 'Mẹo nhớ nhanh',
  voice: 'Viết lời đọc của cảnh ở đây.',
  bg: { file: '', pos916: '50% 50%', pos169: '50% 50%', bw: false },
  tiles: [{ icon: 'suitcase', text: 'Ý thứ nhất', showAt: '' }, { icon: 'swap', text: 'Ý thứ hai', showAt: '' }],
  or: { text: 'hoặc', showAt: '' },
  result: { text: '= KẾT LUẬN', sub: 'chữ nhỏ giải thích', showAt: '' },
});

export function html(s) {
  const t = s.tiles || [];
  const tileHtml = (x, n) => `<div class="rtile t${n}">${ICONS[x?.icon] || ICONS.check}<span>${escHtml(x?.text || '')}</span></div>`;
  return `<div class="hl"><h1>${mdHtml(s.title || '')}</h1></div>
      <div class="gfx rule">
        ${tileHtml(t[0], 1)}
        <div class="ror">${escHtml(s.or?.text || '')}</div>
        ${tileHtml(t[1], 2)}
        <div class="req">${escHtml(s.result?.text || '')}${s.result?.sub ? `<small>${escHtml(s.result.sub)}</small>` : ''}</div>
      </div>`;
}

export function css(c) {
  const { V, u, theme: t } = c;
  return `
/* rule */
.rule{flex-direction:${V ? 'column' : 'row'};gap:${V ? 26 : 40}px}
.rtile{width:${V ? 520 : 360}px;background:${t.panel};backdrop-filter:blur(16px);border:2px solid ${t.line};border-radius:28px;padding:30px;display:flex;${V ? 'flex-direction:row;gap:30px' : 'flex-direction:column;gap:18px'};align-items:center;font-size:${Math.round(44 * u)}px;font-weight:800}
.ico{width:${V ? 120 : 130}px;height:${V ? 120 : 130}px;color:${t.primary};flex:none}
.ror{font-size:${Math.round(34 * u)}px;color:#E3EBF5;text-shadow:0 2px 10px #000c;font-weight:700}
.req{text-shadow:0 4px 24px #000,0 0 2px #000;${V ? 'margin-top:20px;' : ''}font-size:${Math.round(76 * u)}px;font-weight:900;color:${t.primary};text-align:center;line-height:1.05;font-family:"${c.brand.fontHeading}","${c.brand.fontBody}",sans-serif}
.req small{display:block;font-size:${Math.round(36 * u)}px;color:#F4F7FB;font-weight:700;margin-top:14px;font-family:"${c.brand.fontBody}","${c.brand.fontHeading}",sans-serif}
`;
}

export function anim(s, c) {
  const { sel, v, f, at } = c;
  const t = s.tiles || [];
  return [
    `tl.from('${sel} .t1',{y:50,opacity:0,duration:.5,ease:'expo.out'},${f(at(t[0]?.showAt, v + 1.4))});`,
    `tl.from('${sel} .ror',{opacity:0,duration:.3},${f(at(s.or?.showAt, v + 2.0))});`,
    `tl.from('${sel} .t2',{y:50,opacity:0,duration:.5,ease:'expo.out'},${f(at(t[1]?.showAt, v + 2.4))});`,
    `tl.from('${sel} .req',{scale:.6,opacity:0,duration:.5,ease:'back.out(2)'},${f(at(s.result?.showAt, v + 3.6))});`,
  ];
}
