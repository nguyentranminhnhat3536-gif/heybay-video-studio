// Cảnh "quiz": sân khấu game-show "Đúng hay Sai?": câu hỏi, 2–3 nút lựa chọn, đếm ngược 3-2-1, thí sinh chọn,
// lật đáp án (đúng tô màu thương hiệu + dấu tick, chọn sai rung và đỏ) + con dấu ĐÚNG!/SAI! + thẻ minh chứng.
import { escHtml, mdHtml, readableOn } from '../lib/util.mjs';

export const type = 'quiz';
export const label = 'Quiz: Đúng hay Sai? (game-show)';

export const fields = [
  { key: 'round', label: 'Nhãn vòng (VD CÂU 1/3)', kind: 'text' },
  { key: 'question', label: 'Câu hỏi (Enter = xuống dòng)', kind: 'textarea', required: true },
  { key: 'options', label: 'Các lựa chọn (2–3 cái, mỗi dòng một cái)', kind: 'options' },
  { key: 'answer', label: 'Đáp án đúng (phải trùng một lựa chọn)', kind: 'text', required: true },
  { key: 'pick', label: 'Thí sinh chọn (trống = không ai chọn)', kind: 'text' },
  { key: 'pickAt', label: 'Thí sinh chọn lúc', kind: 'showAt' },
  { key: 'countdown', label: 'Đếm ngược (0–5 giây, 0 = không đếm)', kind: 'number', min: 0, max: 5 },
  { key: 'countdownAt', label: 'Bắt đầu đếm ngược lúc', kind: 'showAt' },
  { key: 'revealAt', label: 'Lật đáp án lúc', kind: 'showAt' },
  { key: 'fact.text', label: 'Thẻ minh chứng: nội dung (hiện sau khi lật đáp án)', kind: 'textarea' },
  { key: 'fact.source', label: 'Thẻ minh chứng: nguồn', kind: 'text' },
];

export const defaults = () => ({
  round: 'CÂU 1/3',
  question: 'Câu hỏi đúng hay sai?',
  voice: 'Viết lời đọc của cảnh ở đây.',
  bg: { file: '', pos916: '50% 50%', pos169: '50% 50%', bw: false },
  options: ['ĐÚNG', 'SAI'],
  answer: 'SAI',
  pick: '',
  pickAt: '',
  countdown: 3,
  countdownAt: '',
  revealAt: '',
  fact: { text: '', source: '' },
});

const eq = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const optsOf = (s) => (Array.isArray(s.options) && s.options.length ? s.options : ['ĐÚNG', 'SAI']).map((x) => String(x));

export function validate(s, { tag, errors }) {
  const o = s.options === undefined ? ['ĐÚNG', 'SAI'] : s.options;
  if (!Array.isArray(o) || o.length < 2 || o.length > 3 || o.some((x) => !String(x ?? '').trim())) {
    errors.push(`${tag}: options cần 2–3 lựa chọn, không để trống.`);
    return;
  }
  if (new Set(o.map((x) => String(x).trim().toLowerCase())).size !== o.length) errors.push(`${tag}: options bị trùng nhau.`);
  if (!o.some((x) => eq(x, s.answer))) errors.push(`${tag}: answer "${s.answer ?? ''}" không nằm trong options (${o.join(' | ')}).`);
  if (s.pick !== undefined && s.pick !== '' && !o.some((x) => eq(x, s.pick))) errors.push(`${tag}: pick "${s.pick}" không nằm trong options (${o.join(' | ')}).`);
  if (s.countdown !== undefined && !(Number.isInteger(s.countdown) && s.countdown >= 0 && s.countdown <= 5)) errors.push(`${tag}: countdown phải là số nguyên từ 0 đến 5.`);
  if (s.fact !== undefined && (typeof s.fact !== 'object' || s.fact === null)) errors.push(`${tag}: fact phải là { text, source }.`);
}

const ICON_OK = '<svg viewBox="0 0 64 64" class="qz-svg"><circle cx="32" cy="32" r="28" fill="#fff"/><path d="M18 33 L28 43 L47 22" fill="none" stroke="#1B7F3B" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_NO = '<svg viewBox="0 0 64 64" class="qz-svg"><circle cx="32" cy="32" r="28" fill="#fff"/><path d="M21 21 L43 43 M43 21 L21 43" fill="none" stroke="#C62828" stroke-width="7" stroke-linecap="round"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" class="qz-arrow"><path d="M4 8 L12 17 L20 8 Z" fill="currentColor"/></svg>';

export function html(s, c) {
  const opts = optsOf(s);
  const N = Number.isInteger(s.countdown) ? s.countdown : 3;
  const hasFact = Boolean(s.fact && String(s.fact.text || '').trim());
  const nums = Array.from({ length: N }, (_, k) => `<span class="qn n${k + 1}">${N - k}</span>`).join('');
  const ring = N > 0 ? `<div class="qz-ring"><svg viewBox="0 0 160 160"><circle class="bgc" cx="80" cy="80" r="76"/><circle class="trk" cx="80" cy="80" r="66"/><circle class="prg" cx="80" cy="80" r="66" pathLength="100" transform="rotate(-90 80 80)"/></svg><div class="qz-num">${nums}</div></div>` : '';
  const fact = hasFact ? `<div class="qz-fact"><div class="qz-ft">MINH CHỨNG</div><div class="qz-fq">${escHtml(s.fact.text)}</div>${s.fact.source ? `<div class="qz-fs">Nguồn: ${escHtml(s.fact.source)}</div>` : ''}</div>` : '';
  const pickRight = s.pick ? eq(s.pick, s.answer) : null;
  const stamp = pickRight === null ? `${String(s.answer ?? '').trim()}!` : pickRight ? 'ĐÚNG!' : 'SAI!';
  return `<div class="qz">
      <div class="qz-fx"><i class="qz-vig"></i><i class="qz-spot l"></i><i class="qz-spot r"></i><i class="qz-floor"></i></div>
      ${s.round ? `<div class="qz-round">${escHtml(s.round)}</div>` : ''}
      <h2 class="qz-q">${mdHtml(s.question || '')}</h2>
      ${ring || fact ? `<div class="qz-mid">${ring}${fact}</div>` : ''}
      <div class="qz-opts${opts.length > 2 ? ' three' : ''}">
        ${opts.map((o, i) => `<div class="qz-opt o${i + 1}"><div class="qz-tag"><span>CHỌN</span>${ARROW}</div><div class="qz-btn"><span class="qz-ic ok">${ICON_OK}</span><span class="qz-ic no">${ICON_NO}</span><b>${escHtml(o)}</b></div></div>`).join('\n        ')}
      </div>
      <div class="qz-stampw"><div class="qz-stamp ${pickRight === false ? 'bad' : 'good'}">${escHtml(stamp)}</div></div>
    </div>`;
}

export function css(c) {
  const { V, u, theme: t, brand, pop } = c;
  const hf = `"${brand.fontHeading}","${brand.fontBody}",sans-serif`;
  const acc = pop ? '#FFD43B' : t.primary;
  const ink = '#1B1208';
  const btnH = V ? 200 : 168;
  return `
/* quiz */
.qz{flex:1;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${V ? 36 : 22}px}
.qz-fx{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none}
.qz-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 42%,rgba(0,0,0,.05) 25%,rgba(0,0,0,.72) 100%),linear-gradient(180deg,rgba(6,10,24,.45),rgba(6,10,24,.2) 50%,rgba(6,10,24,.55))}
.qz-spot{position:absolute;top:-6%;width:${V ? 64 : 36}%;height:108%;background:linear-gradient(180deg,rgba(255,244,205,.30) 0%,rgba(255,244,205,.08) 60%,rgba(255,244,205,0) 100%);clip-path:polygon(43% 0,57% 0,100% 100%,0 100%);filter:blur(16px);mix-blend-mode:screen}
.qz-spot.l{left:${V ? -14 : 6}%}
.qz-spot.r{right:${V ? -14 : 6}%}
.qz-floor{position:absolute;left:0;right:0;bottom:0;height:${V ? 20 : 26}%;background:radial-gradient(ellipse at 50% 110%,${acc}88 0%,${acc}22 45%,transparent 72%)}
.qz-round,.qz-q,.qz-mid,.qz-opts{position:relative;z-index:1}
.qz-round{border:${pop ? 4 : 2}px solid ${acc};color:${pop ? ink : acc};background:${pop ? acc : t.panel};border-radius:999px;padding:${V ? '10px 30px' : '8px 28px'};font-size:${Math.round(30 * u)}px;font-weight:900;letter-spacing:.1em}
.qz-q{font-family:${hf};font-size:${V ? 74 : 62}px;line-height:1.14;font-weight:900;text-align:center;text-wrap:balance;max-width:${V ? 100 : 92}%;background:rgba(6,12,22,.55);backdrop-filter:blur(10px);padding:${V ? '26px 40px' : '18px 40px'};border-radius:26px;text-shadow:0 3px 14px #000c${pop ? `;-webkit-text-stroke:6px ${ink};paint-order:stroke fill` : ''}}
.qz-mid{display:grid;justify-items:center;align-items:center;width:100%;min-height:${V ? 250 : 196}px}
.qz-ring{grid-area:1/1;position:relative;width:${V ? 240 : 190}px;height:${V ? 240 : 190}px;opacity:0}
.qz-ring svg{display:block;width:100%;height:100%}
.qz-ring .bgc{fill:rgba(8,14,26,.82)}
.qz-ring .trk{fill:none;stroke:#ffffff33;stroke-width:14}
.qz-ring .prg{fill:none;stroke:${acc};stroke-width:14;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:0}
.qz-num{position:absolute;inset:0}
.qn{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:${hf};font-size:${V ? 130 : 104}px;font-weight:900;color:#fff;opacity:0;text-shadow:0 4px 18px #000a}
.qz-fact{grid-area:1/1;width:100%;max-width:${V ? 100 : 78}%;opacity:0;background:${t.panel};backdrop-filter:blur(16px);border:${pop ? 4 : 2}px solid ${pop ? ink : t.line};border-left:10px solid ${acc};border-radius:24px;padding:${V ? '28px 36px' : '22px 36px'}}
.qz-ft{font-size:${V ? 24 : 20}px;font-weight:800;letter-spacing:.14em;color:${acc};margin-bottom:${V ? 12 : 8}px}
.qz-fq{font-size:${V ? 40 : 32}px;line-height:1.32;font-weight:700;text-wrap:pretty}
.qz-fs{margin-top:${V ? 12 : 8}px;font-size:${V ? 26 : 22}px;color:#AFC2D8;font-weight:700}
.qz-opts{display:flex;gap:${V ? 30 : 50}px;width:100%;justify-content:center;margin-top:${V ? 30 : 36}px;${V ? '' : ''}}
.qz-opts.three{${V ? 'flex-direction:column;align-items:center' : 'gap:34px'}}
.qz-opt{position:relative;flex:1;max-width:${V ? 440 : 520}px;${V ? '' : ''}}
.qz-opts.three .qz-opt{${V ? 'flex:none;width:80%;max-width:none' : 'max-width:430px'}}
.qz-btn{position:relative;display:flex;align-items:center;justify-content:center;gap:16px;height:${btnH}px;padding:0 ${V ? 70 : 76}px;border-radius:32px;background:rgba(10,18,34,.82);border:${pop ? 8 : 5}px solid rgba(255,255,255,.5);backdrop-filter:blur(8px);color:#fff;font-family:${hf};font-size:${V ? 66 : 64}px;font-weight:900;letter-spacing:.02em;text-align:center;box-shadow:0 ${pop ? 10 : 18}px ${pop ? 0 : 50}px ${pop ? ink : '#0009'}}
.qz-opts.three .qz-btn{font-size:${V ? 56 : 50}px;height:${V ? 150 : 150}px}
.qz-btn b{font-weight:900;${pop ? `-webkit-text-stroke:5px ${ink};paint-order:stroke fill;` : ''}}
.qz-ic{position:absolute;left:${V ? 22 : 26}px;top:50%;margin-top:-${V ? 34 : 32}px;width:${V ? 68 : 64}px;height:${V ? 68 : 64}px;opacity:0}
.qz-svg{display:block;width:100%;height:100%}
.qz-tag{position:absolute;left:0;right:0;top:-${V ? 80 : 74}px;display:flex;flex-direction:column;align-items:center;opacity:0;color:#FFD43B}
.qz-tag span{background:#FFD43B;color:${ink};font-size:${V ? 30 : 26}px;font-weight:900;letter-spacing:.12em;border-radius:12px;padding:4px 18px;border:3px solid ${ink}}
.qz-arrow{display:block;width:${V ? 38 : 32}px;height:${V ? 38 : 32}px;margin-top:-3px;filter:drop-shadow(0 2px 0 ${ink})}
.qz-stampw{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;pointer-events:none}
.qz-stamp{margin-top:${V ? -20 : -50}px;border:${pop ? 12 : 9}px solid ${t.primary};color:${t.primary};font-family:${hf};font-size:${Math.round(110 * u)}px;line-height:1.05;font-weight:900;padding:14px 46px;border-radius:20px;background:${t.bg}F2;letter-spacing:.03em;white-space:nowrap;box-shadow:0 20px 60px #000a;opacity:0}
.qz-stamp.bad{border-color:${t.danger};color:${t.danger}}
`;
}

export function anim(s, c) {
  const { sel, a, v, dur, f, at, mark, theme: t, pop } = c;
  const L = [];
  const opts = optsOf(s);
  const N = Number.isInteger(s.countdown) ? s.countdown : 3;
  const hasFact = Boolean(s.fact && String(s.fact.text || '').trim());
  const ai = Math.max(0, opts.findIndex((o) => eq(o, s.answer)));
  const pi = s.pick ? opts.findIndex((o) => eq(o, s.pick)) : -1;
  const acc = pop ? '#FFD43B' : t.primary;

  L.push(`tl.from('${sel} .qz-round',{y:-30,opacity:0,duration:.45,ease:'expo.out'},${f(a + 0.1)});`);
  L.push(`tl.from('${sel} .qz-q',{y:40,opacity:0,duration:.55,ease:'expo.out'},${f(a + 0.2)});`);
  L.push(`tl.from('${sel} .qz-opt',{y:60,opacity:0,scale:.92,stagger:.15,duration:.5,ease:'back.out(1.6)'},${f(a + 0.5)});`);
  L.push(`tl.fromTo('${sel} .qz-spot.l',{x:-30},{x:30,duration:${(c.e - a).toFixed(3)},ease:'none'},${f(a)});`);
  L.push(`tl.fromTo('${sel} .qz-spot.r',{x:30},{x:-30,duration:${(c.e - a).toFixed(3)},ease:'none'},${f(a)});`);

  const tCount = Math.max(a + 0.6, at(s.countdownAt, v + dur * 0.4));
  const tReveal = Math.max(tCount + 0.3, at(s.revealAt, N > 0 ? tCount + N + 0.25 : v + dur * 0.7));
  const tPick = Math.min(Math.max(a + 0.7, at(s.pickAt, tCount > a + 1.6 ? tCount - 0.8 : v + dur * 0.3)), tReveal - 0.3);
  const tFact = tReveal + 1.1;

  // đếm ngược 3-2-1: vòng tròn cạn dần, mỗi giây một số
  if (N > 0) {
    L.push(`tl.fromTo('${sel} .qz-ring',{opacity:0,scale:.7},{opacity:1,scale:1,duration:.35,ease:'back.out(2)'},${f(tCount - 0.4)});`);
    L.push(`tl.fromTo('${sel} .qz-ring .prg',{strokeDashoffset:0},{strokeDashoffset:100,duration:${N},ease:'none'},${f(tCount)});`);
    for (let k = 0; k < N; k++) {
      mark(`tick${k + 1}`, tCount + k);
      L.push(`tl.fromTo('${sel} .qz-ring .n${k + 1}',{scale:1.6,opacity:0},{scale:1,opacity:1,duration:.22,ease:'back.out(2)'},${f(tCount + k)});`);
      L.push(`tl.to('${sel} .qz-ring .n${k + 1}',{opacity:0,duration:.1},${f(tCount + k + 0.88)});`);
    }
    const ringOut = Math.min(tCount + N + 0.15, tFact - 0.3);
    L.push(`tl.to('${sel} .qz-ring',{opacity:0,scale:.8,duration:.25,ease:'power2.in'},${f(Math.max(ringOut, tCount + 0.5))});`);
  }

  // thí sinh chọn
  if (pi >= 0) {
    mark('pick', tPick);
    L.push(`tl.to('${sel} .qz-opt.o${pi + 1} .qz-btn',{borderColor:'#FFD43B',scale:1.05,duration:.3,ease:'back.out(2.4)'},${f(tPick)});`);
    L.push(`tl.fromTo('${sel} .qz-opt.o${pi + 1} .qz-tag',{opacity:0,y:-14},{opacity:1,y:0,duration:.3,ease:'back.out(2)'},${f(tPick)});`);
  }

  // lật đáp án
  mark('reveal', tReveal);
  const prim = t.primary;
  const onPrim = readableOn(prim);
  opts.forEach((o, i) => {
    const b = `${sel} .qz-opt.o${i + 1} .qz-btn`;
    if (i === ai) {
      L.push(`tl.to('${b}',{backgroundColor:'${prim}',borderColor:'#FFFFFF',color:'${onPrim}',scale:1.07,duration:.35,ease:'back.out(2)'},${f(tReveal)});`);
      L.push(`tl.fromTo('${b} .qz-ic.ok',{scale:0,opacity:0},{scale:1,opacity:1,duration:.4,ease:'back.out(2.6)'},${f(tReveal + 0.1)});`);
    } else if (i === pi) {
      L.push(`tl.to('${b}',{backgroundColor:'${t.danger}',borderColor:'#FFFFFF',duration:.2,ease:'power2.out'},${f(tReveal)});`);
      [-14, 12, -9, 6, -3, 0].forEach((x, k) => L.push(`tl.to('${sel} .qz-opt.o${i + 1}',{x:${x},duration:.07,ease:'none'},${f(tReveal + 0.05 + k * 0.07)});`));
      L.push(`tl.fromTo('${b} .qz-ic.no',{scale:0,opacity:0},{scale:1,opacity:1,duration:.4,ease:'back.out(2.6)'},${f(tReveal + 0.1)});`);
    } else {
      L.push(`tl.to('${sel} .qz-opt.o${i + 1}',{opacity:.4,duration:.3},${f(tReveal)});`);
    }
  });
  if (pi >= 0 && pi !== ai) L.push(`tl.to('${sel} .qz-opt.o${pi + 1} .qz-tag',{opacity:0,duration:.2},${f(tReveal)});`);
  // con dấu ĐÚNG!/SAI!
  L.push(`tl.fromTo('${sel} .qz-stamp',{scale:2.6,opacity:0,rotation:-20},{scale:1,opacity:1,rotation:-8,duration:.32,ease:'power4.in'},${f(tReveal + 0.12)});`);
  L.push(`tl.to('${sel} .qz-q',{x:6,duration:.05,yoyo:true,repeat:3,ease:'none'},${f(tReveal + 0.44)});`);
  L.push(`tl.to('${sel} .qz-stamp',{opacity:0,y:20,duration:.3,ease:'power2.in'},${f(tFact - 0.1)});`);

  // thẻ minh chứng trượt lên
  if (hasFact) {
    mark('fact', tFact);
    const g0 = `0 0 0 0px ${acc}00, 0 0 0px 0px ${acc}00`;
    L.push(`tl.fromTo('${sel} .qz-fact',{opacity:0,y:70,scale:.94},{opacity:1,y:0,scale:1,duration:.55,ease:'back.out(1.7)'},${f(tFact)});`);
    L.push(`tl.fromTo('${sel} .qz-fact',{boxShadow:'${g0}'},{boxShadow:'0 0 0 3px ${acc}DD, 0 0 70px 8px ${acc}AA',duration:.3,ease:'power2.out'},${f(tFact)});`);
    L.push(`tl.to('${sel} .qz-fact',{boxShadow:'0 0 0 2px ${acc}66, 0 0 26px 2px ${acc}55',duration:.9,ease:'power2.inOut'},${f(tFact + 0.3)});`);
  }
  return L;
}
