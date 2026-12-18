// Cảnh "một điều cần biết": nhãn (VD "ĐIỀU 01 / 03"), tiêu đề 2 tông màu, thẻ mô tả,
// rồi (tuỳ chọn) đổi sang thẻ so sánh 2 dòng HOẶC thẻ minh chứng (trích dẫn + nguồn) ở cùng vị trí.
// Mỗi lúc chỉ 1 thẻ hiện cùng tiêu đề + phụ đề → tối đa 3 lớp chữ.
import { escHtml, hexOk } from '../lib/util.mjs';

export const type = 'point';
export const label = 'Một điều cần biết (tiêu đề + thẻ + minh chứng)';

const TONES = [['good', 'Tốt (màu nhấn)'], ['bad', 'Xấu (màu đỏ)'], ['plain', 'Trung tính']];

export const fields = [
  { key: 'label', label: 'Nhãn nhỏ (VD ĐIỀU 01 / 03 · ...)', kind: 'text' },
  { key: 'title', label: 'Tiêu đề (Enter = xuống dòng, **chữ** = màu nhấn)', kind: 'textarea', required: true },
  { key: 'accent', label: 'Màu nhấn riêng cảnh này (#RRGGBB, trống = màu thương hiệu)', kind: 'text' },
  { key: 'glow', label: 'Thẻ nảy lên + viền phát sáng (glow)', kind: 'check' },
  { key: 'body', label: 'Thẻ mô tả (**đậm** được)', kind: 'textarea' },
  { key: 'bodyAt', label: 'Thẻ mô tả hiện lúc', kind: 'showAt' },
  { key: 'panel', label: 'Thẻ thứ hai', kind: 'select', options: [['none', 'Không có'], ['compare', 'So sánh 2 dòng'], ['proof', 'Minh chứng (trích dẫn + nguồn)']] },
  { key: 'panelAt', label: 'Thẻ thứ hai hiện lúc (thay thẻ mô tả)', kind: 'showAt' },
  { key: 'compare.title', label: 'So sánh: tiêu đề nhỏ', kind: 'text' },
  { key: 'compare.rows.0.label', label: 'So sánh dòng 1: bên trái', kind: 'text' },
  { key: 'compare.rows.0.value', label: 'So sánh dòng 1: kết quả', kind: 'text' },
  { key: 'compare.rows.0.tone', label: 'So sánh dòng 1: màu', kind: 'select', options: TONES },
  { key: 'compare.rows.1.label', label: 'So sánh dòng 2: bên trái', kind: 'text' },
  { key: 'compare.rows.1.value', label: 'So sánh dòng 2: kết quả', kind: 'text' },
  { key: 'compare.rows.1.tone', label: 'So sánh dòng 2: màu', kind: 'select', options: TONES },
  { key: 'compare.note', label: 'So sánh: ghi chú dưới (VD Ví dụ minh hoạ)', kind: 'text' },
  { key: 'proof.source', label: 'Minh chứng: nguồn (VD Điều lệ vận chuyển Vietnam Airlines, Điều 3.3.5)', kind: 'text' },
  { key: 'proof.quote', label: 'Minh chứng: trích dẫn (ngắn, nguyên văn)', kind: 'textarea' },
  { key: 'proof.note', label: 'Minh chứng: dòng tóm tắt dưới (**đậm** được)', kind: 'text' },
];

export const defaults = () => ({
  label: 'ĐIỀU 01 / 03',
  title: 'Dòng tiêu đề\n**dòng màu nhấn**',
  voice: 'Viết lời đọc của cảnh ở đây.',
  bg: { file: '', pos916: '50% 50%', pos169: '50% 50%', bw: false },
  accent: '',
  glow: true,
  body: 'Một đến hai câu giải thích ngắn.',
  bodyAt: '',
  panel: 'none',
  panelAt: '',
  compare: { title: '', rows: [{ label: '', value: '', tone: 'good' }, { label: '', value: '', tone: 'bad' }], note: '' },
  proof: { source: '', quote: '', note: '' },
});

const acc = (s, c) => (hexOk(s.accent) ? s.accent : c.theme.primary);
// **đậm** có thể kéo qua nhiều dòng (Enter): tô màu nhấn từng dòng, rồi xuống dòng bằng <br/>.
const nl = (t) =>
  escHtml(String(t || ''))
    .replace(/\*\*([\s\S]+?)\*\*/g, (_, x) => x.split(/\r?\n/).map((l) => `<b>${l}</b>`).join('\n'))
    .replace(/\r?\n/g, '<br/>');

function panelHtml(s, c) {
  if (s.panel === 'compare') {
    const rows = (s.compare?.rows || []).filter((r) => r && (r.label || r.value));
    return `<div class="pt-panel pt-compare">
      ${s.compare?.title ? `<div class="pt-ptitle">${escHtml(s.compare.title)}</div>` : ''}
      ${rows.map((r) => `<div class="pt-row"><span class="pt-rl">${escHtml(r.label)}</span><span class="pt-rv pt-${['good', 'bad'].includes(r.tone) ? r.tone : 'plain'}">${escHtml(r.value)}</span></div>`).join('')}
      ${s.compare?.note ? `<div class="pt-note">${nl(s.compare.note)}</div>` : ''}
    </div>`;
  }
  if (s.panel === 'proof') {
    return `<div class="pt-panel pt-proof">
      <div class="pt-ptitle">MINH CHỨNG</div>
      <div class="pt-quote">“${escHtml(s.proof?.quote || '')}”</div>
      ${s.proof?.source ? `<div class="pt-src">Nguồn: ${escHtml(s.proof.source)}</div>` : ''}
      ${s.proof?.note ? `<div class="pt-note">${nl(s.proof.note)}</div>` : ''}
    </div>`;
  }
  return '';
}

export function html(s, c) {
  return `<div class="pt" style="--acc:${acc(s, c)}">
      <div class="pt-head">
        ${s.label ? `<div class="pt-label">${escHtml(s.label)}</div>` : ''}
        <h2 class="pt-title">${nl(s.title)}</h2>
      </div>
      <div class="pt-slot">
        ${s.body ? `<div class="pt-body">${nl(s.body)}</div>` : ''}
        ${panelHtml(s, c)}
      </div>
    </div>`;
}

export function css(c) {
  const { V, theme: t, brand } = c;
  const hf = `"${brand.fontHeading}","${brand.fontBody}",sans-serif`;
  return `
/* point */
.pt{width:100%;height:100%;display:flex;${V ? 'flex-direction:column;justify-content:center;gap:34px' : 'flex-direction:row;gap:60px;align-items:center'}}
.pt-head{${V ? '' : 'flex:0 0 47%;'}display:flex;flex-direction:column;align-items:flex-start;gap:${V ? 22 : 20}px}
.pt-label{display:inline-block;border:2px solid var(--acc);color:var(--acc);background:${t.panel};border-radius:999px;padding:${V ? '10px 22px' : '8px 20px'};font-size:${V ? 28 : 24}px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
.pt-title{font-family:${hf};font-size:${V ? 66 : 58}px;line-height:1.12;font-weight:900;letter-spacing:-.01em;text-wrap:balance;text-shadow:0 4px 24px #000a;text-transform:uppercase}
.pt-title b{color:var(--acc);font-weight:900}
.pt-slot{display:grid;align-items:${V ? 'start' : 'center'};${V ? 'width:100%;min-height:420px' : 'flex:1;height:100%'}}
.pt-body,.pt-panel{grid-area:1/1;background:${t.panel};backdrop-filter:blur(16px);border:2px solid ${t.line};border-left:8px solid var(--acc);border-radius:24px;padding:${V ? '34px 38px' : '34px 40px'}}
.pt-body{font-size:${V ? 44 : 38}px;line-height:1.35;font-weight:700;text-wrap:pretty}
.pt-body b{color:var(--acc)}
.pt-panel{opacity:0}
.pt-ptitle{font-size:${V ? 26 : 22}px;font-weight:800;letter-spacing:.14em;color:var(--acc);margin-bottom:${V ? 22 : 18}px}
.pt-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:${V ? 20 : 16}px 0;border-top:2px solid ${t.line}}
.pt-rl{font-size:${V ? 40 : 34}px;font-weight:800}
.pt-rv{font-size:${V ? 34 : 30}px;font-weight:900;padding:10px 20px;border-radius:14px;white-space:nowrap}
.pt-good{background:var(--acc);color:#fff}
.pt-bad{background:${t.danger};color:#fff}
.pt-plain{background:#ffffff1f;color:#fff}
.pt-quote{font-size:${V ? 40 : 34}px;line-height:1.38;font-weight:700;text-wrap:pretty}
.pt-src{margin-top:${V ? 20 : 16}px;font-size:${V ? 26 : 22}px;color:#AFC2D8;font-weight:700}
.pt-note{margin-top:${V ? 22 : 18}px;font-size:${V ? 34 : 30}px;line-height:1.3;font-weight:800;color:#fff}
.pt-note b{color:var(--acc)}
`;
}

export function anim(s, c) {
  const { sel, a, v, dur, f, at, mark } = c;
  const L = [];
  L.push(`tl.from('${sel} .pt-label',{x:-30,opacity:0,duration:.45,ease:'expo.out'},${f(a + 0.1)});`);
  L.push(`tl.from('${sel} .pt-title',{y:40,opacity:0,duration:.55,ease:'expo.out'},${f(a + 0.2)});`);
  const tb = at(s.bodyAt, v + 0.5);
  // Glow (mặc định bật): thẻ nảy lên kèm viền phát sáng màu nhấn, sáng mạnh rồi dịu lại, nhịp thêm 1 lần.
  const glow = s.glow !== false;
  const h = acc(s, c);
  const g0 = `0 0 0 0px ${h}00, 0 0 0px 0px ${h}00`;
  const gPeak = `0 0 0 3px ${h}DD, 0 0 70px 8px ${h}AA`;
  const gRest = `0 0 0 2px ${h}66, 0 0 26px 2px ${h}55`;
  const glowIn = (el, t0, pulse) => {
    if (!glow) return;
    L.push(`tl.fromTo('${sel} ${el}',{boxShadow:'${g0}'},{boxShadow:'${gPeak}',duration:.3,ease:'power2.out'},${f(t0)});`);
    L.push(`tl.to('${sel} ${el}',{boxShadow:'${gRest}',duration:.9,ease:'power2.inOut'},${f(t0 + 0.3)});`);
    if (pulse) L.push(`tl.to('${sel} ${el}',{boxShadow:'${gPeak}',duration:.55,ease:'sine.inOut',yoyo:true,repeat:1},${f(t0 + 1.4)});`);
  };
  const pop = glow ? ',scale:.92' : '';
  const popTo = glow ? ',scale:1' : '';
  if (s.body) {
    L.push(`tl.fromTo('${sel} .pt-body',{y:30,opacity:0${pop}},{y:0,opacity:1${popTo},duration:.5,ease:'${glow ? 'back.out(1.8)' : 'power3.out'}'},${f(tb)});`);
    glowIn('.pt-body', tb, false);
  }
  if (s.panel === 'compare' || s.panel === 'proof') {
    const tp = Math.max(tb + 2.2, at(s.panelAt, v + dur * 0.45));
    mark('panel', tp);
    if (s.body) L.push(`tl.to('${sel} .pt-body',{opacity:0,y:-20,duration:.25,ease:'power2.in'},${f(tp - 0.25)});`);
    L.push(`tl.fromTo('${sel} .pt-panel',{opacity:0,y:30${pop}},{opacity:1,y:0${popTo},duration:.5,ease:'${glow ? 'back.out(1.8)' : 'power3.out'}'},${f(tp)});`);
    glowIn('.pt-panel', tp, true);
    if (s.panel === 'compare') L.push(`tl.from('${sel} .pt-row',{x:-24,opacity:0,stagger:.35,duration:.4,ease:'power3.out'},${f(tp + 0.25)});`);
  }
  return L;
}
