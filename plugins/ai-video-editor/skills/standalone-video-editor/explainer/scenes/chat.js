// Cảnh "chat": khung điện thoại với cuộc trò chuyện nhiều người. Giao diện chung, KHÔNG sao chép Zalo/Messenger.
// Bong bóng hiện đúng lúc dòng thoại bắt đầu được đọc (có "đang soạn tin" 0,5 giây trước), danh sách tự cuộn để bong bóng mới nhất luôn thấy.
// Mỗi dòng có thể kèm thẻ minh chứng (fact) bên cạnh khung điện thoại và chữ phản ứng (react).
import { darkenForWhite, escHtml } from '../lib/util.mjs';
import { REACT_STYLES } from '../lib/content.mjs';
import { reactEl, reactAnim } from '../lib/react.mjs';

export const type = 'chat';
export const label = 'Chat: khung điện thoại + thoại nhiều người';

export const fields = [
  { key: 'header', label: 'Tên cuộc trò chuyện (VD HeyBay · Vé máy bay)', kind: 'text' },
  { key: 'status', label: 'Dòng trạng thái nhỏ (VD đang hoạt động)', kind: 'text' },
  { key: 'clock', label: 'Giờ nhỏ ở góc (VD 23:58)', kind: 'text' },
  { key: 'dayLabel', label: 'Nhãn ngày (VD 28 Tết)', kind: 'text' },
  { key: 'lines', label: 'Các dòng thoại (mỗi dòng 1 bong bóng; "chữ hiện" để trống = giống chữ đọc)', kind: 'dialogue', fact: true, react: true },
];

export const defaults = () => ({
  header: 'Tên cuộc trò chuyện',
  status: 'đang hoạt động',
  clock: '',
  dayLabel: '',
  bg: { file: '', pos916: '50% 50%', pos169: '50% 50%', bw: false },
  lines: [
    { who: '', say: 'Dòng thoại thứ nhất.' },
    { who: '', say: 'Dòng thoại thứ hai.' },
  ],
});

export function validate(s, { tag, cast, errors, warnings }) {
  if (!Array.isArray(s.lines) || !s.lines.length) {
    if (s.lines === undefined) errors.push(`${tag}: cảnh chat cần lines (các dòng thoại).`);
    return;
  }
  s.lines.forEach((l, i) => {
    if (l && l.text !== undefined && l.text !== null && !String(l.text).trim() && String(l.say || '').trim()) warnings.push(`${tag}, dòng thoại ${i + 1}: text rỗng, bong bóng sẽ hiện chữ đọc.`);
  });
  const sides = new Set(s.lines.map((l) => cast[l?.who]?.side).filter(Boolean));
  if (sides.size < 2) warnings.push(`${tag}: chat chỉ có người nói ở 1 bên (left/right). Nên có cả hai bên để giống cuộc trò chuyện.`);
}

const bubbleText = (l) => escHtml(String(l.text !== undefined && String(l.text).trim() ? l.text : l.say).trim());

function avatar(m, c) {
  if (m?.avatar === 'logo' && c.brand.logo) return `<div class="ch-av logo"><img src="${c.asset(c.brand.logo)}?v=ch" alt="logo"/></div>`;
  const t = m?.avatar && m.avatar !== 'logo' ? m.avatar : (m?.name || '?').slice(0, 2).toUpperCase();
  return `<div class="ch-av">${escHtml(t)}</div>`;
}

/** Người ở đầu khung chat (đối phương bên trái màn hình): ưu tiên thành viên có avatar "logo", rồi người bên trái, rồi người cuối. */
function headMember(c, lines) {
  const used = [...new Set(lines.map((l) => l.who))].map((k) => c.cast[k]).filter(Boolean);
  return used.find((m) => m.avatar === 'logo') || used.find((m) => m.side === 'left') || used[used.length - 1] || null;
}

export function html(s, c) {
  const lines = s.lines || [];
  const side = (who) => (c.cast[who]?.side === 'right' ? 'r' : 'l');
  const facts = lines.map((l, i) => ({ l, i })).filter((x) => x.l.fact && String(x.l.fact.text || '').trim());
  c.store.facts = facts.map((x) => x.i);
  c.store.reacts = {};
  const rows = lines
    .map((l, i) => {
      const sd = side(l.who);
      const next = lines[i + 1];
      const seen = sd === 'r' && next && side(next.who) === 'l';
      const hasImg = Boolean(l.image && String(l.image).trim());
      const pic = hasImg ? `<div class="ch-pic"><img src="${c.asset(l.image)}" alt=""/></div>` : '';
      const body = hasImg ? `<div class="ch-col ${sd}"><div class="ch-b ${sd}">${bubbleText(l)}</div>${pic}</div>` : `<div class="ch-b ${sd}">${bubbleText(l)}</div>`;
      return `<div class="ch-row ${sd}${seen ? ' sn' : ''}${hasImg ? ' has-img' : ''}"><div class="ch-typ ${sd}"><i></i><i></i><i></i></div>${body}${seen ? '<span class="ch-seen">Đã xem</span>' : ''}</div>`;
    })
    .join('\n        ');
  const reacts = lines
    .map((l, i) => {
      if (!l.react || !String(l.react.text || '').trim()) return '';
      const n = c.rn();
      c.store.reacts[i] = n;
      return reactEl(`rx${n}`, l.react.text, n % 2 ? -6 : 5, { phone: true, shift: n % 2 ? -50 : 50, V: c.V });
    })
    .join('');
  const hm = headMember(c, lines);
  const factHtml = facts
    .map((x) => {
      const f = x.l.fact;
      return `<div class="ch-fact"><div class="ch-ft">MINH CHỨNG</div><div class="ch-fq">${escHtml(f.text)}</div>${f.source ? `<div class="ch-fs">Nguồn: ${escHtml(f.source)}</div>` : ''}</div>`;
    })
    .join('');
  return `<div class="ch${facts.length ? ' hasfact' : ''}">
      <div class="ch-phone">
        <div class="ch-screen">
          <div class="ch-status"><span>${escHtml(s.clock || '')}</span><i class="ch-notch"></i><span>${escHtml(s.dayLabel || '')}</span></div>
          <div class="ch-head">${avatar(hm, c)}<div class="ch-ht"><b>${escHtml(s.header || hm?.name || '')}</b>${s.status ? `<small><i class="ch-dot"></i>${escHtml(s.status)}</small>` : ''}</div></div>
          <div class="ch-body"><div class="ch-list">
        ${rows}
          </div></div>
        </div>
        ${reacts}
      </div>
      ${facts.length ? `<div class="ch-side">${factHtml}</div>` : ''}
    </div>`;
}

export function css(c) {
  const { V, theme: t, brand, pop } = c;
  const hf = `"${brand.fontHeading}","${brand.fontBody}",sans-serif`;
  const acc = pop ? '#FFD43B' : t.primary;
  const mine = darkenForWhite(t.primary); // bong bóng bên phải: màu thương hiệu, tối vừa đủ để chữ trắng đọc rõ
  const TYP = V ? 84 : 64;
  const fs = V ? 40 : 29;
  const bd = pop ? '3px solid #1B1208' : 'none';
  return `
/* chat */
.ch{position:absolute;${V ? 'left:90px;right:90px;top:236px;bottom:110px' : 'left:100px;right:100px;top:136px;bottom:44px;display:flex;align-items:center;justify-content:center;gap:90px'}}
.ch-phone{position:relative;${V ? (/*có thẻ*/ '') : 'width:540px;height:100%;flex:0 0 540px'}border-radius:${V ? 70 : 58}px;background:linear-gradient(145deg,#1E2837,#06090E);padding:${V ? 18 : 14}px;box-shadow:0 40px 90px #000b,0 0 0 2px #33425A inset${pop ? ',0 0 0 5px #1B1208' : ''}}
.ch.hasfact .ch-phone{${V ? 'position:absolute;left:40px;right:40px;top:430px;bottom:0' : ''}}
.ch:not(.hasfact) .ch-phone{${V ? 'position:absolute;inset:0' : ''}}
.ch-screen{height:100%;border-radius:${V ? 54 : 46}px;background:#EEF2F6;overflow:hidden;display:flex;flex-direction:column;color:#14202E}
.ch-status{position:relative;display:flex;justify-content:space-between;align-items:center;padding:${V ? '22px 38px 8px' : '16px 30px 6px'};font-size:${V ? 28 : 22}px;font-weight:700;color:#3A4657}
.ch-notch{position:absolute;left:50%;top:${V ? 14 : 10}px;width:${V ? 150 : 120}px;height:${V ? 32 : 26}px;margin-left:-${V ? 75 : 60}px;border-radius:16px;background:#0A0E14}
.ch-head{display:flex;gap:${V ? 22 : 16}px;align-items:center;padding:${V ? '18px 30px 20px' : '14px 24px 16px'};background:#fff;border-bottom:2px solid #E1E7EE}
.ch-av{flex:0 0 auto;width:${V ? 92 : 66}px;height:${V ? 92 : 66}px;border-radius:50%;background:linear-gradient(135deg,${t.primaryLight},${t.primary});color:#06210F;display:flex;align-items:center;justify-content:center;font-size:${V ? 36 : 26}px;font-weight:900;overflow:hidden}
.ch-av.logo{background:#fff;border:2px solid #D6DEE8}
.ch-av img{display:block;flex:none;width:${V ? 74 : 52}px;height:${V ? 74 : 52}px;object-fit:contain}
.ch-ht b{display:block;font-size:${V ? 40 : 29}px;line-height:1.15;font-weight:800;font-family:${hf}}
.ch-ht small{display:flex;align-items:center;gap:8px;margin-top:4px;font-size:${V ? 28 : 21}px;color:#5B6B80;font-weight:600}
.ch-dot{width:${V ? 16 : 12}px;height:${V ? 16 : 12}px;border-radius:50%;background:#2EBE6B;display:inline-block}
.ch-body{flex:1;position:relative;overflow:hidden;-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 34px)}
.ch-list{position:relative;padding:${V ? '30px 26px 40px' : '24px 20px 36px'};display:flex;flex-direction:column;gap:${V ? 24 : 18}px}
.ch-row{position:relative;display:flex;width:100%}
.ch-row.l{justify-content:flex-start}
.ch-row.r{justify-content:flex-end}
.ch-row.sn{margin-bottom:${V ? 34 : 26}px}
.ch-b{max-width:72%;min-height:${TYP}px;padding:${V ? '18px 28px' : '14px 22px'};border-radius:${V ? 38 : 30}px;font-size:${fs}px;line-height:1.3;font-weight:600;opacity:0;text-wrap:pretty;border:${bd}}
.ch-b.l{background:#DDE3EB;color:#14202E;border-bottom-left-radius:8px;transform-origin:0% 100%}
.ch-b.r{background:${mine};color:#FFFFFF;border-bottom-right-radius:8px;transform-origin:100% 100%}
.ch-col{display:flex;flex-direction:column;gap:${V ? 14 : 10}px;max-width:${V ? '82%' : '78%'}}
.ch-col.l{align-items:flex-start}
.ch-col.r{align-items:flex-end}
.ch-col .ch-b{max-width:100%}
.ch-pic{opacity:0;border-radius:${V ? 26 : 20}px;overflow:hidden;background:#fff;box-shadow:0 12px 30px #0004;border:${pop ? '3px solid #1B1208' : '2px solid #CBD5E1'};transform-origin:0% 0%}
.ch-row.r .ch-pic{transform-origin:100% 0%}
.ch-pic img{display:block;max-width:100%;max-height:${V ? 520 : 340}px;width:auto;height:auto;object-fit:contain}
.ch-typ{position:absolute;top:0;height:${TYP}px;display:flex;align-items:center;gap:${V ? 11 : 9}px;padding:0 ${V ? 30 : 24}px;border-radius:${V ? 38 : 30}px;opacity:0}
.ch-typ.l{left:0;background:#DDE3EB;border-bottom-left-radius:8px}
.ch-typ.r{right:0;background:${mine};border-bottom-right-radius:8px}
.ch-typ i{display:block;width:${V ? 14 : 11}px;height:${V ? 14 : 11}px;border-radius:50%}
.ch-typ.l i{background:#7C8A9E}
.ch-typ.r i{background:#ffffffcc}
.ch-seen{position:absolute;right:${V ? 10 : 8}px;bottom:-${V ? 34 : 26}px;font-size:${V ? 24 : 19}px;color:#5B6B80;font-weight:700;opacity:0}
.ch-side{${V ? 'position:absolute;left:0;right:0;top:0;height:400px;' : 'flex:0 0 760px;height:100%;'}display:grid;align-items:center}
.ch-fact{grid-area:1/1;opacity:0;background:${t.panel};backdrop-filter:blur(16px);border:${pop ? 4 : 2}px solid ${pop ? '#1B1208' : t.line};border-left:10px solid ${acc};border-radius:24px;padding:${V ? '30px 36px' : '32px 40px'}}
.ch-ft{font-size:${V ? 26 : 22}px;font-weight:800;letter-spacing:.14em;color:${acc};margin-bottom:${V ? 16 : 14}px}
.ch-fq{font-size:${V ? 40 : 36}px;line-height:1.36;font-weight:700;text-wrap:pretty}
.ch-fs{margin-top:${V ? 16 : 14}px;font-size:${V ? 26 : 23}px;color:#AFC2D8;font-weight:700}
`;
}

export function anim(s, c) {
  const { sel, a, v, f, at, mark, theme: t, V, pop } = c;
  const L = [];
  const lines = s.lines || [];
  const TYP = V ? 84 : 64;
  const PAD = V ? 70 : 56;
  L.push(`tl.from('${sel} .ch-phone',{y:60,opacity:0,scale:.96,duration:.6,ease:'expo.out'},${f(a + 0.1)});`);
  if (c.store.facts?.length) L.push(`tl.from('${sel} .ch-side',{opacity:0,duration:.4},${f(a + 0.3)});`);
  const row = (i) => `${sel} .ch-row:nth-child(${i + 1})`;
  let prevB = a + 0.3;
  let prevScroll = -9;
  const tB = [];
  lines.forEach((l, i) => {
    const first = String(l.say || '').trim().split(/\s+/).slice(0, 2).join(' ');
    let tb = c.lines?.[i]?.t0 ?? at(first, v + i * 1.6);
    tb = Math.max(tb, prevB + 0.1, a + 0.45);
    tB.push(tb);
    mark(`line${i + 1}`, tb);
    // "đang soạn tin" ~0,5 giây trước bong bóng, không đè lên bong bóng trước
    const tt = Math.max(tb - 0.5, prevB + 0.22, a + 0.25);
    const showTyp = tb - tt >= 0.22;
    if (showTyp) {
      L.push(`tl.fromTo('${row(i)} .ch-typ',{opacity:0,scale:.8},{opacity:1,scale:1,duration:.18,ease:'back.out(2)',immediateRender:true},${f(tt)});`);
      const reps = Math.max(0, Math.floor((tb - tt - 0.1) / 0.5) - 1);
      L.push(`tl.to('${row(i)} .ch-typ i',{y:-${V ? 9 : 7},duration:.25,stagger:.12,yoyo:true,repeat:${reps * 2 + 1},ease:'sine.inOut'},${f(tt + 0.05)});`);
      L.push(`tl.to('${row(i)} .ch-typ',{opacity:0,duration:.06},${f(tb - 0.05)});`);
    }
    // cuộn: bong bóng mới nhất (cả chỗ "đang soạn" và ảnh đính kèm nếu có) luôn nằm trong khung
    const hasImg = Boolean(l.image && String(l.image).trim());
    const sc0 = hasImg ? Math.max(tb - 0.12, prevScroll + 0.42) : Math.max(showTyp ? tt : tb - 0.05, prevScroll + 0.42);
    const scDur = hasImg ? 0.48 : Math.max(0.15, Math.min(0.4, tb + 0.2 - sc0));
    prevScroll = sc0;
    L.push(`tl.to('${sel} .ch-list',{y:()=>{const b=document.querySelector('${sel} .ch-body'),r=document.querySelector('${row(i)}');return Math.min(0,b.clientHeight-r.offsetTop-r.offsetHeight-${PAD});},duration:${scDur.toFixed(3)},ease:'power2.out',immediateRender:false},${f(sc0)});`);
    L.push(`tl.fromTo('${row(i)} .ch-b',{opacity:0,scale:.85,y:18},{opacity:1,scale:1,y:0,duration:.34,ease:'back.out(2.2)',immediateRender:true},${f(tb)});`);
    if (hasImg) {
      const ti = tb + 0.28;
      mark(`img${i + 1}`, ti);
      L.push(`tl.fromTo('${row(i)} .ch-pic',{opacity:0,scale:.88,y:20},{opacity:1,scale:1,y:0,duration:.42,ease:'back.out(1.7)',immediateRender:true},${f(ti)});`);
    }
    prevB = tb;
  });
  // "Đã xem" khi người bên trái trả lời
  lines.forEach((l, i) => {
    if (c.cast[l.who]?.side === 'right' && lines[i + 1] && c.cast[lines[i + 1].who]?.side !== 'right') L.push(`tl.to('${row(i)} .ch-seen',{opacity:1,duration:.3},${f(tB[i + 1])});`);
  });
  // thẻ minh chứng: hiện cùng dòng thoại, ở lại đến khi thẻ sau thay
  const fi = c.store.facts || [];
  const acc = pop ? '#FFD43B' : t.primary;
  const g0 = `0 0 0 0px ${acc}00, 0 0 0px 0px ${acc}00`;
  const gPeak = `0 0 0 3px ${acc}DD, 0 0 70px 8px ${acc}AA`;
  const gRest = `0 0 0 2px ${acc}66, 0 0 26px 2px ${acc}55`;
  fi.forEach((lineIdx, k) => {
    const tf = tB[lineIdx] + 0.1;
    const sel2 = `${sel} .ch-fact:nth-child(${k + 1})`;
    mark(`fact${k + 1}`, tf);
    L.push(`tl.fromTo('${sel2}',{opacity:0,y:${V ? -30 : 30},scale:.92},{opacity:1,y:0,scale:1,duration:.5,ease:'back.out(1.8)'},${f(tf)});`);
    L.push(`tl.fromTo('${sel2}',{boxShadow:'${g0}'},{boxShadow:'${gPeak}',duration:.3,ease:'power2.out'},${f(tf)});`);
    L.push(`tl.to('${sel2}',{boxShadow:'${gRest}',duration:.9,ease:'power2.inOut'},${f(tf + 0.3)});`);
    const nextT = fi[k + 1] !== undefined ? tB[fi[k + 1]] + 0.1 : null;
    if (nextT !== null) L.push(`tl.to('${sel2}',{opacity:0,y:-20,duration:.25,ease:'power2.in'},${f(nextT - 0.25)});`);
  });
  // chữ phản ứng gắn với dòng thoại (+0,15 giây)
  lines.forEach((l, i) => {
    const n = c.store.reacts?.[i];
    if (!n) return;
    const tr = tB[i] + 0.15;
    mark(`react${n}`, tr);
    L.push(...reactAnim(c, { wrapSel: `${sel} .rx${n}`, sceneSel: sel, t: tr, style: REACT_STYLES.includes(l.react.style) ? l.react.style : 'pop', rot: n % 2 ? -6 : 5 }));
  });
  return L;
}
