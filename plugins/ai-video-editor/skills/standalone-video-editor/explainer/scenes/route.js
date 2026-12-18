// Cảnh đường bay A -> quá cảnh -> B. Luật R011: chấm/nhãn tính từ chính hình học đường cong,
// máy bay dừng trước chấm cuối, nét vẽ luôn đi SAU máy bay.
import { escHtml, mdHtml } from '../lib/util.mjs';
import { PLANE } from './icons.js';

export const type = 'route';
export const label = 'Đường bay A - quá cảnh - B';

export const fields = [
  { key: 'title', label: 'Tiêu đề (Enter = xuống dòng)', kind: 'textarea', required: true },
  { key: 'labels.start', label: 'Nhãn điểm đầu', kind: 'text', required: true },
  { key: 'labels.mid', label: 'Nhãn điểm quá cảnh', kind: 'text', required: true },
  { key: 'labels.end', label: 'Nhãn điểm cuối', kind: 'text', required: true },
  { key: 'chip.text', label: 'Chip dưới điểm quá cảnh', kind: 'text' },
  { key: 'chip.showAt', label: 'Chip hiện lúc', kind: 'showAt' },
  { key: 'fly.startAt', label: 'Máy bay cất cánh lúc (mặc định: bắt đầu đọc)', kind: 'showAt' },
  { key: 'fly.endAt', label: 'Máy bay tới nơi lúc (mặc định: 80% lời đọc)', kind: 'showAt' },
];

export const defaults = () => ({
  title: 'Câu hỏi của cảnh?',
  voice: 'Viết lời đọc của cảnh ở đây.',
  bg: { file: '', pos916: '50% 60%', pos169: '50% 65%', bw: false },
  labels: { start: 'ĐIỂM ĐI', mid: 'SÂN BAY QUÁ CẢNH', end: 'ĐIỂM ĐẾN' },
  chip: { text: 'ghi chú ngắn', showAt: '' },
  fly: { startAt: '', endAt: '' },
});

export const DEFAULT_POINTS = [[80, 220], [500, 150], [920, 80]]; // điểm trên đường cong (toạ độ viewBox 1000x300)
export const DEFAULT_CONTROL = [300, 40];

/** Hình học đường bay (viewBox 1000x300). Hàm thuần để test: chấm phải nằm đúng trên đường. */
export function routeGeometry(s = {}) {
  const pts = (s.route?.points && s.route.points.length === 3 ? s.route.points : DEFAULT_POINTS).map((p) => [Number(p[0]), Number(p[1])]);
  const c = s.route?.control || DEFAULT_CONTROL;
  const d = `M${pts[0][0]} ${pts[0][1]} Q${c[0]} ${c[1]} ${pts[1][0]} ${pts[1][1]} T${pts[2][0]} ${pts[2][1]}`;
  return { pts, control: c, d, viewBox: [1000, 300] };
}

export function html(s, c) {
  const g = routeGeometry(s);
  const pid = `rp-${c.sid}`;
  const l = s.labels || {};
  const chip = s.chip?.text ? `<em>${escHtml(s.chip.text)}</em>` : '';
  return `<div class="hl"><h1>${mdHtml(s.title || '')}</h1></div>
      <div class="gfx route">
        <svg class="route-svg" viewBox="0 0 1000 300" preserveAspectRatio="none"><path id="${pid}" d="${g.d}" fill="none" stroke="${c.theme.lineMyth}" stroke-width="6" stroke-dasharray="14 14"/><path class="rp-draw" pathLength="1000" d="${g.d}" fill="none" stroke="${c.theme.primary}" stroke-width="6" stroke-linecap="round"/></svg>
        <div class="node n1" data-px="${g.pts[0][0]}" data-py="${g.pts[0][1]}"><span class="dot"></span><span>${escHtml(l.start || '')}</span></div>
        <div class="node n2 mid" data-px="${g.pts[1][0]}" data-py="${g.pts[1][1]}"><span class="dot"></span><span>${escHtml(l.mid || '')}</span>${chip}</div>
        <div class="node n3" data-px="${g.pts[2][0]}" data-py="${g.pts[2][1]}"><span class="dot"></span><span class="above">${escHtml(l.end || '')}</span></div>
        <div class="plane">${PLANE}</div>
      </div>`;
}

export function css(c) {
  const { V, theme: t } = c;
  const RW = V ? 900 : 1400, SH = V ? 420 : 380, D = V ? 44 : 34;
  return `
/* route */
.route{width:${RW}px}
.route-svg{position:absolute;left:0;top:50%;width:100%;height:${SH}px;transform:translateY(-50%)}
.rp-draw{stroke-dasharray:1000;stroke-dashoffset:1000}
.node{position:absolute;display:flex;flex-direction:column;align-items:center;gap:12px;font-size:${V ? 40 : 30}px;font-weight:800;text-align:center;text-wrap:balance;width:${V ? 300 : 320}px;margin-left:-${V ? 150 : 160}px;line-height:1.15}
.node .dot{width:${D}px;height:${D}px;border-radius:50%;background:${t.bg};border:7px solid ${t.primary}}
.node em{font-style:normal;font-size:${V ? 32 : 24}px;color:#FFFFFF;background:${t.button};padding:8px 16px;border-radius:40px;font-weight:800}
.node .above{position:absolute;bottom:calc(100% + 12px);left:50%;transform:translateX(-50%);white-space:nowrap}
.plane{position:absolute;left:0;top:0;opacity:0;width:${V ? 96 : 80}px;height:${V ? 96 : 80}px;color:#fff;margin:-${V ? 48 : 40}px 0 0 -${V ? 48 : 40}px}
.plane-svg{width:100%;height:100%}
`;
}

/** CSS vị trí chấm, tính từ toạ độ điểm trên đường (R011), cho đúng từng tỉ lệ khung. */
export function cssPositions(s, c) {
  const { V } = c;
  const RW = V ? 900 : 1400, SH = V ? 420 : 380, D = V ? 44 : 34;
  const g = routeGeometry(s);
  return g.pts
    .map(([x, y], i) => `#${c.sid} .n${i + 1}{left:${((x / 1000) * RW).toFixed(1)}px;top:calc(50% + ${((y / 300) * SH - SH / 2 - D / 2).toFixed(1)}px)}`)
    .join('\n');
}

export function anim(s, c) {
  const { sel, a, v, dur, f, at } = c;
  const L = [];
  const t0 = at(s.fly?.startAt, v);
  const t1 = Math.max(t0 + 0.6, at(s.fly?.endAt, t0 + dur * 0.8));
  const D = t1 - t0;
  L.push(`tl.from('${sel} .node',{scale:0,opacity:0,stagger:.25,duration:.45,ease:'back.out(2)'},${f(a + 0.2)});`);
  L.push(`tl.fromTo('${sel} .rp-draw',{strokeDashoffset:1000},{strokeDashoffset:100,duration:${f(D)},ease:'power1.inOut'},${f(t0)});`);
  L.push(`tl.to('${sel} .rp-draw',{strokeDashoffset:0,duration:0.35,ease:'power2.out'},${f(t1 + 0.03)});`);
  L.push(`tl.set('${sel} .plane',{opacity:1},${f(t0)});`);
  L.push(`tl.to('${sel} .plane',{motionPath:{path:'#rp-${c.sid}',align:'#rp-${c.sid}',alignOrigin:[0.5,0.5],autoRotate:true,start:0,end:0.9},duration:${f(D)},ease:'power1.inOut'},${f(t0)});`);
  if (s.chip?.text) L.push(`tl.from('${sel} .node em',{y:20,opacity:0,duration:.4,ease:'back.out(2)'},${f(at(s.chip?.showAt, v + dur * 0.55))});`);
  c.mark('flyStart', t0);
  c.mark('flyEnd', t1);
  return L;
}
