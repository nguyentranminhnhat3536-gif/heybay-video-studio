// Thẻ kết: logo, dòng phụ, câu hỏi, nút, hotline.
import { escHtml, mdHtml } from '../lib/util.mjs';

export const type = 'cta';
export const label = 'Thẻ kết: logo + nút + hotline';

export const fields = [
  { key: 'logo', label: 'Logo (bỏ trống = logo thương hiệu)', kind: 'asset' },
  { key: 'sub', label: 'Dòng phụ dưới logo', kind: 'text' },
  { key: 'question', label: 'Câu hỏi (Enter = xuống dòng)', kind: 'textarea', required: true },
  { key: 'button.text', label: 'Chữ trên nút', kind: 'text', required: true },
  { key: 'button.showAt', label: 'Nút hiện lúc', kind: 'showAt' },
  { key: 'hotline.label', label: 'Nhãn nhỏ trên số', kind: 'text' },
  { key: 'hotline.number', label: 'Số hotline (bỏ trống = số thương hiệu)', kind: 'text' },
  { key: 'hotline.showAt', label: 'Hotline hiện lúc', kind: 'showAt' },
];

export const defaults = () => ({
  voice: 'Viết lời đọc của thẻ kết ở đây.',
  bg: { file: '', pos916: '50% 50%', pos169: '50% 60%', bw: false },
  logo: '',
  sub: 'Dòng giới thiệu ngắn',
  question: 'Câu hỏi gọi hành động?',
  button: { text: 'Nút kêu gọi', showAt: '' },
  hotline: { label: 'HOTLINE', number: '', showAt: '' },
});

export function html(s, c) {
  const logo = s.logo || c.brand.logo;
  const number = s.hotline?.number || c.brand.hotline || '';
  return `<div class="gfx cta">
        ${logo ? `<div class="logo"><img src="${c.asset(logo)}?v=cta" alt="logo"/></div>` : ''}
        <div class="sub">${escHtml(s.sub || '')}</div>
        <div class="ctaq">${mdHtml(s.question || '')}</div>
        <div class="btn">${escHtml(s.button?.text || '')}</div>
        ${number ? `<div class="hot"><small>${escHtml(s.hotline?.label || 'HOTLINE')}</small>${escHtml(number)}</div>` : ''}
      </div>`;
}

export function css(c) {
  const { V, u, theme: t } = c;
  return `
/* cta */
.cta{flex-direction:column;text-align:center;gap:${V ? 18 : 14}px;padding-top:${V ? 120 : 30}px}
.logo{background:#fff;border-radius:28px;padding:${V ? '22px 40px' : '16px 34px'};box-shadow:0 20px 60px #0008}
.logo img{display:block;height:${V ? 150 : 120}px}
.sub{font-size:${Math.round(34 * u)}px;color:#E3EBF5;text-shadow:0 2px 10px #000c;margin-top:${V ? 14 : 12}px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;margin-bottom:${V ? 40 : 18}px}
.ctaq{font-size:${Math.round(66 * u)}px;font-weight:900;line-height:1.15;margin-bottom:${V ? 30 : 18}px;font-family:"${c.brand.fontHeading}","${c.brand.fontBody}",sans-serif}
.btn{display:inline-block;background:${t.button};color:#FFFFFF;font-weight:900;font-size:${Math.round(48 * u)}px;padding:${V ? '28px 54px' : '22px 50px'};border-radius:999px;box-shadow:0 0 0 0 ${t.button}88}
.hot{margin-top:${V ? 36 : 20}px;font-size:${Math.round(78 * u)}px;font-weight:900;letter-spacing:.03em;font-variant-numeric:tabular-nums;font-family:"${c.brand.fontHeading}","${c.brand.fontBody}",sans-serif}
.hot small{display:block;font-size:${Math.round(28 * u)}px;color:#7F95B2;letter-spacing:.2em;font-weight:700}
`;
}

export function anim(s, c) {
  const { sel, a, v, f, at, theme: t } = c;
  const bt = at(s.button?.showAt, v + 2.4);
  return [
    `tl.from('${sel} .logo',{y:-40,opacity:0,duration:.6,ease:'expo.out'},${f(a + 0.1)});`,
    `tl.from('${sel} .sub',{opacity:0,duration:.5},${f(a + 0.4)});`,
    `tl.from('${sel} .ctaq',{y:30,opacity:0,duration:.5,ease:'expo.out'},${f(a + 0.3)});`,
    `tl.from('${sel} .btn',{scale:.7,opacity:0,duration:.5,ease:'back.out(2)'},${f(bt)});`,
    `tl.to('${sel} .btn',{boxShadow:'0 0 0 28px ${t.button}00',duration:1.1,repeat:2,ease:'power2.out'},${f(bt + 0.6)});`,
    `tl.from('${sel} .hot',{y:30,opacity:0,duration:.5,ease:'expo.out'},${f(at(s.hotline?.showAt, v + 6.4))});`,
  ];
}
