// Cảnh mở đầu: bảng giờ bay + con dấu đỏ.
import { escHtml, mdHtml } from '../lib/util.mjs';

export const type = 'hook-board';
export const label = 'Mở đầu - bảng giờ bay + con dấu';

export const fields = [
  { key: 'kicker', label: 'Dòng dẫn phía trên', kind: 'text', required: true },
  { key: 'board.head', label: 'Tiêu đề 2 cột của bảng', kind: 'pair', placeholders: ['Cột trái', 'Cột phải'] },
  { key: 'board.rows', label: 'Các hàng của bảng (ký tự › vẽ thành mũi tên)', kind: 'pairs', min: 1, max: 4, required: true },
  { key: 'stamp.text', label: 'Chữ con dấu', kind: 'text', required: true },
  { key: 'stamp.showAt', label: 'Con dấu đóng lúc', kind: 'showAt' },
];

export const defaults = () => ({
  kicker: 'Câu hỏi mở đầu?',
  voice: 'Viết lời đọc của cảnh mở đầu ở đây.',
  bg: { file: '', pos916: '50% 50%', pos169: '50% 40%', bw: false },
  board: { head: ['CHUYẾN BAY', 'TRẠNG THÁI'], rows: [['SGN › LHR', 'TRANSIT 3H'], ['DÒNG PHỤ TRÁI', 'DÒNG PHỤ PHẢI']] },
  stamp: { text: 'CHỮ CON DẤU', showAt: '' },
});

const arrows = (s) => escHtml(s).replace(/›/g, '<i>›</i>');

export function html(s) {
  const head = s.board?.head || ['CHUYẾN BAY', 'TRẠNG THÁI'];
  const rows = s.board?.rows || [];
  return `<div class="hl"><span class="kicker">${escHtml(s.kicker || '')}</span></div>
      <div class="gfx">
        <div class="board">
          <div class="board-head"><span>${escHtml(head[0])}</span><span>${escHtml(head[1])}</span></div>
          ${rows.map((r, i) => `<div class="row r${i + 1}"><span class="mono">${arrows(r[0] || '')}</span><span class="mono${i === 0 ? ' acc' : ''}">${escHtml(r[1] || '')}</span></div>`).join('\n          ')}
        </div>
        <div class="stamp">${mdHtml(s.stamp?.text || '')}</div>
      </div>`;
}

export function css(c) {
  const { V, u, theme: t } = c;
  return `
/* hook-board */
.board{width:${V ? 880 : 1180}px;background:${t.panel};backdrop-filter:blur(16px);border:2px solid ${t.line};border-radius:24px;padding:${V ? 34 : 30}px ${V ? 40 : 48}px;box-shadow:0 30px 80px #0008}
.board-head{display:flex;justify-content:space-between;font-size:${Math.round(26 * u)}px;color:#7F95B2;font-weight:700;letter-spacing:.14em;padding-bottom:18px;border-bottom:2px solid ${t.line}}
.row{display:flex;justify-content:space-between;align-items:center;padding:${V ? 28 : 22}px 0;font-size:${Math.round(40 * u)}px;font-weight:800;border-bottom:2px solid ${t.line}}
.row:last-child{border-bottom:none;font-size:${Math.round(30 * u)}px;color:#C9D6E6}
.row.r1:last-child{font-size:${Math.round(40 * u)}px;color:inherit}
.mono{font-variant-numeric:tabular-nums;letter-spacing:.04em}
.mono i{font-style:normal;color:${t.primary}}
.acc{color:${t.primary}}
.stamp{z-index:2;position:absolute;left:50%;top:${V ? 74 : 80}%;transform:translate(-50%,-50%) rotate(-6deg);border:8px solid ${t.danger};color:${t.danger};font-size:${Math.round(56 * u)}px;line-height:1.05;font-weight:900;text-align:center;padding:18px 34px;border-radius:16px;background:${t.bg}F2;letter-spacing:.02em;white-space:nowrap;box-shadow:0 20px 60px #000a}
`;
}

export function anim(s, c) {
  const { sel, a, v, f, at } = c;
  const L = [];
  L.push(`tl.from('${sel} .board',{y:60,opacity:0,scale:.96,duration:.6,ease:'expo.out'},${f(a + 0.1)});`);
  L.push(`tl.from('${sel} .row',{rotationX:-90,opacity:0,transformOrigin:'50% 0%',stagger:.18,duration:.45,ease:'back.out(1.6)'},${f(a + 0.35)});`);
  const t = at(s.stamp?.showAt, v + 3.0);
  L.push(`tl.fromTo('${sel} .stamp',{scale:2.6,opacity:0,rotation:-20},{scale:1,opacity:1,rotation:-8,duration:.32,ease:'power4.in'},${f(t)});`);
  L.push(`tl.to('${sel} .board',{x:8,duration:.05,yoyo:true,repeat:3,ease:'none'},${f(t + 0.32)});`);
  c.mark('stamp', t + 0.3);
  return L;
}
