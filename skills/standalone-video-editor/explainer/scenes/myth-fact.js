// Cảnh "Nhiều người nghĩ / Thực tế": thẻ hiểu lầm bị gạch ngang, thẻ thực tế hiện sau.
import { escHtml, mdHtml } from '../lib/util.mjs';

export const type = 'myth-fact';
export const label = 'Nhiều người nghĩ / Thực tế';

export const fields = [
  { key: 'title', label: 'Tiêu đề (Enter = xuống dòng)', kind: 'textarea', required: true },
  { key: 'myth.tag', label: 'Nhãn thẻ hiểu lầm', kind: 'text' },
  { key: 'myth.text', label: 'Nội dung hiểu lầm', kind: 'text', required: true },
  { key: 'myth.strikeAt', label: 'Gạch ngang lúc', kind: 'showAt' },
  { key: 'fact.tag', label: 'Nhãn thẻ thực tế', kind: 'text' },
  { key: 'fact.text', label: 'Nội dung thực tế (**đậm**)', kind: 'text', required: true },
  { key: 'fact.showAt', label: 'Thẻ thực tế hiện lúc', kind: 'showAt' },
];

export const defaults = () => ({
  title: 'Câu hỏi?\n= đúng hay sai?',
  voice: 'Viết lời đọc của cảnh ở đây.',
  bg: { file: '', pos916: '50% 50%', pos169: '50% 55%', bw: true },
  myth: { tag: 'NHIỀU NGƯỜI NGHĨ', text: 'Điều nhiều người tin', strikeAt: '' },
  fact: { tag: 'THỰC TẾ', text: 'Điều **thực tế** là khác', showAt: '' },
});

export function html(s) {
  return `<div class="hl"><h1>${mdHtml(s.title || '')}</h1></div>
      <div class="gfx split">
        <div class="card myth"><div class="tag">${escHtml(s.myth?.tag || '')}</div><p>${mdHtml(s.myth?.text || '')}</p><div class="strike"></div></div>
        <div class="card fact"><div class="tag">${escHtml(s.fact?.tag || '')}</div><p>${mdHtml(s.fact?.text || '')}</p></div>
      </div>`;
}

export function css(c) {
  const { V, u, theme: t } = c;
  return `
/* myth-fact */
.split{flex-direction:${V ? 'column' : 'row'};gap:${V ? 44 : 60}px}
.card{width:${V ? 860 : 760}px;border-radius:28px;padding:${V ? '40px 48px' : '44px 50px'};position:relative}
.card .tag{font-size:${Math.round(28 * u)}px;font-weight:800;letter-spacing:.16em;margin-bottom:18px}
.card p{text-wrap:balance;font-size:${Math.round(52 * u)}px;line-height:1.25;font-weight:800}
.myth{background:${t.mythBg};backdrop-filter:blur(16px);border:2px solid ${t.mythLine};color:#8C9BB0}
.myth .tag{color:#6E7F96}
.strike{position:absolute;left:40px;right:40px;top:58%;height:8px;background:${t.danger};border-radius:4px;transform-origin:left}
.fact{background:linear-gradient(135deg,${t.factA},${t.factB});backdrop-filter:blur(16px);border:2px solid ${t.primary}}
.fact .tag{color:${t.primary}}
.fact b{color:${t.primaryLight}}
`;
}

export function anim(s, c) {
  const { sel, a, v, f, at } = c;
  return [
    `tl.from('${sel} .myth',{x:-80,opacity:0,duration:.55,ease:'expo.out'},${f(a + 0.2)});`,
    `tl.fromTo('${sel} .strike',{scaleX:0},{scaleX:1,duration:.45,ease:'power3.inOut'},${f(at(s.myth?.strikeAt, v + 2.6))});`,
    `tl.from('${sel} .fact',{x:80,opacity:0,duration:.55,ease:'expo.out'},${f(at(s.fact?.showAt, v + 3.0))});`,
  ];
}
