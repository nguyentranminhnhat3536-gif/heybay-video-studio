// Cảnh "trưng bày sản phẩm": tiêu đề ngắn + 1–3 khung kính trôi nổi (cửa sổ trình duyệt / điện thoại / thẻ kính)
// chứa ảnh chụp giao diện, camera đẩy chậm vào, ảnh dài tự cuộn, chữ mờ cỡ lớn phía sau, nhãn phát sáng bay quanh.
// Không có khung ảnh nào -> chế độ mở đầu bằng logo (logo trên thẻ trắng + vòng sáng lan toả + vệt sáng lướt qua).
// Hợp nhất với bg.glow (nền tối phát sáng vẽ sẵn, không cần ảnh nền).
import { escHtml, mdHtml, rgba } from '../lib/util.mjs';

export const type = 'showcase';
export const label = 'Trưng bày sản phẩm (khung kính chứa ảnh giao diện / logo mở đầu)';

const FRAMES = [['browser', 'Cửa sổ trình duyệt'], ['phone', 'Điện thoại'], ['card', 'Thẻ kính']];
const RATIO = { browser: 1.48, phone: 0.47, card: 1.14 };
const MAX = 3;
const POS_RE = /^-?\d+(\.\d+)?%\s+-?\d+(\.\d+)?%$/;

// Vị trí từng khung theo số khung: [tâm x %, tâm y %, cỡ %, xoay Y, xoay X, lớp].
// 16:9: cỡ = % chiều cao vùng hình; 9:16: cỡ = % chiều rộng (giữ khung trên vùng phụ đề).
const LAYOUT = {
  H: {
    1: [[50, 50, 100, 0, 6, 2]],
    2: [[43, 48, 92, 12, 4, 2], [75, 56, 88, -14, 2, 3]],
    3: [[21, 44, 62, 24, 4, 1], [51, 50, 92, 0, 4, 2], [80, 58, 84, -18, 2, 3]],
  },
  V: {
    1: [[50, 44, 100, 0, 6, 2]],
    2: [[46, 30, 92, 10, 4, 2], [76, 62, 27, -14, 2, 3]],
    3: [[28, 19, 54, 20, 4, 1], [52, 47, 84, 0, 4, 2], [80, 64, 25, -16, 2, 3]],
  },
};

// Xếp hình quạt đối xứng (layout: "fan"): khung giữa nổi lên trước, 2 khung bên lùi ra sau và nghiêng vào giữa.
const FAN = {
  H: { 2: [[36, 50, 84, 14, 4, 1], [64, 50, 84, -14, 4, 2]], 3: [[22, 52, 74, 22, 4, 1], [50, 50, 96, 0, 4, 3], [78, 52, 74, -22, 4, 1]] },
  V: { 2: [[32, 40, 56, 12, 4, 1], [68, 52, 56, -12, 4, 2]], 3: [[22, 36, 44, 20, 4, 1], [50, 44, 62, 0, 4, 3], [78, 36, 44, -20, 4, 1]] },
};
const LAYOUTS = [['auto', 'Tự động theo số khung (trình duyệt + điện thoại...)'], ['fan', 'Hình quạt đối xứng (khung giữa nổi lên trước)']];

const itemFields = (n) => [
  { key: `items.${n}.file`, label: `Khung ${n + 1}: ảnh giao diện (trống = không có khung này)`, kind: 'asset' },
  { key: `items.${n}.frame`, label: `Khung ${n + 1}: kiểu khung`, kind: 'select', options: FRAMES },
  { key: `items.${n}.url`, label: `Khung ${n + 1}: chữ trên thanh địa chỉ (VD heysoft.vn)`, kind: 'text' },
  { key: `items.${n}.pos`, label: `Khung ${n + 1}: vùng ảnh hiện ra (VD "50% 0%" = mép trên)`, kind: 'text' },
  { key: `items.${n}.scroll`, label: `Khung ${n + 1}: tự cuộn ảnh xuống tới (% chiều cao, 0 = đứng yên)`, kind: 'number', min: 0, max: 100 },
  { key: `items.${n}.at`, label: `Khung ${n + 1}: hiện lúc`, kind: 'showAt' },
];

export const fields = [
  { key: 'kicker', label: 'Nhãn nhỏ trên tiêu đề', kind: 'text' },
  { key: 'title', label: 'Tiêu đề ngắn (Enter = xuống dòng, **chữ** = màu nhấn)', kind: 'textarea', required: true },
  { key: 'watermark', label: 'Chữ mờ cỡ lớn phía sau (VD tên thương hiệu, con số)', kind: 'text' },
  { key: 'layout', label: 'Cách xếp khung', kind: 'select', options: LAYOUTS },
  { key: 'logo', label: 'Logo cảnh mở đầu (dùng khi không có khung ảnh; trống = logo thương hiệu)', kind: 'asset' },
  ...[0, 1, 2].flatMap(itemFields),
  { key: 'chips', label: 'Nhãn phát sáng quanh khung (tối đa 4, cách nhau bằng dấu |)', kind: 'text' },
  { key: 'chipsAt', label: 'Nhãn phát sáng hiện lúc', kind: 'showAt' },
];

export const defaults = () => ({
  kicker: 'TÊN THƯƠNG HIỆU',
  title: 'Tiêu đề **ngắn gọn**',
  voice: 'Viết lời đọc của cảnh ở đây.',
  bg: { file: '', glow: true, pos916: '50% 50%', pos169: '50% 50%', bw: false },
  watermark: '',
  layout: 'auto',
  logo: '',
  items: [{ file: '', frame: 'browser', url: '', pos: '50% 0%', scroll: 0, at: '' }],
  chips: '',
  chipsAt: '',
});

const itemsOf = (s) => (Array.isArray(s.items) ? s.items : []).filter((it) => it && String(it.file || '').trim()).slice(0, MAX);
const chipsOf = (s) => String(s.chips || '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 4);
const posOf = (it) => (it.pos && POS_RE.test(String(it.pos).trim()) ? String(it.pos).trim() : '50% 0%');

export function validate(s, { tag, errors }) {
  if (s.items !== undefined && !Array.isArray(s.items)) {
    errors.push(`${tag}: items phải là danh sách khung ảnh.`);
    return;
  }
  const items = Array.isArray(s.items) ? s.items : [];
  if (items.filter((it) => it && String(it.file || '').trim()).length > MAX) errors.push(`${tag}: tối đa ${MAX} khung ảnh (items).`);
  items.forEach((it, k) => {
    if (!it || !String(it.file || '').trim()) return;
    if (it.frame !== undefined && it.frame !== '' && !RATIO[it.frame]) errors.push(`${tag}: items[${k}].frame chỉ nhận browser, phone, card.`);
    if (it.pos !== undefined && it.pos !== '' && !POS_RE.test(String(it.pos).trim())) errors.push(`${tag}: items[${k}].pos phải có dạng "50% 0%".`);
    if (it.scroll !== undefined && it.scroll !== '' && !(typeof it.scroll === 'number' && it.scroll >= 0 && it.scroll <= 100)) errors.push(`${tag}: items[${k}].scroll phải từ 0 đến 100.`);
  });
  if (s.layout !== undefined && s.layout !== '' && !LAYOUTS.some(([k]) => k === s.layout)) errors.push(`${tag}: layout chỉ nhận auto, fan.`);
  if (String(s.chips || '').split('|').filter((x) => x.trim()).length > 4) errors.push(`${tag}: tối đa 4 nhãn phát sáng (chips).`);
}

export function html(s, c) {
  const items = itemsOf(s);
  const chips = chipsOf(s);
  const wm = String(s.watermark || '').trim();
  const head = `<div class="hl">${s.kicker ? `<div class="kicker sc-kick">${escHtml(s.kicker)}</div>` : ''}<h1 class="sc-h1">${mdHtml(s.title)}</h1></div>`;
  let stage;
  if (!items.length) {
    const logo = s.logo || c.brand.logo;
    stage = `<div class="sc-logo-wrap"><i class="sc-halo"></i><i class="sc-ring r1"></i><i class="sc-ring r2"></i>${logo ? `<div class="sc-logo"><img src="${c.asset(logo)}?v=${c.sid}" alt="logo"/><i class="sc-shine"></i></div>` : ''}</div>`;
  } else {
    const lay = (s.layout === 'fan' && items.length > 1 ? FAN : LAYOUT)[c.V ? 'V' : 'H'][items.length];
    stage = items
      .map((it, k) => {
        const [x, y, size, ry, rx, z] = lay[k];
        const frame = RATIO[it.frame] ? it.frame : 'browser';
        const bar = frame === 'browser' ? `<div class="sc-bar"><i></i><i></i><i></i>${it.url ? `<span>${escHtml(it.url)}</span>` : ''}</div>` : '';
        const notch = frame === 'phone' ? '<i class="sc-notch"></i>' : '';
        // .sc-slot giữ vị trí + nghiêng 3D bằng CSS (GSAP không đụng tới); GSAP chỉ animate .sc-dv (xuất hiện) và .sc-fl (trôi nổi)
        return `<div class="sc-slot k${k}" style="left:${x}%;top:${y}%;${c.V ? `width:${size}%` : `height:${size}%`};aspect-ratio:${RATIO[frame]};z-index:${z};transform:translate(-50%,-50%) perspective(1800px) rotateY(${ry}deg) rotateX(${rx}deg)"><div class="sc-dv"><div class="sc-fl sc-${frame}">${bar}<div class="sc-scr">${notch}<img src="${c.asset(it.file)}?v=${c.sid}${k}" style="object-position:${posOf(it)}" alt=""/></div></div></div></div>`;
      })
      .join('');
  }
  const chipsHtml = chips.length ? `<div class="sc-chips">${chips.map((t, k) => `<div class="sc-chip c${k}">${escHtml(t)}</div>`).join('')}</div>` : '';
  return `${wm ? `<div class="sc-wm">${escHtml(wm)}</div>` : ''}${head}<div class="gfx sc-gfx"><div class="sc-stage">${stage}</div>${chipsHtml}</div>`;
}

export function css(c) {
  const { V, u, theme: t, brand } = c;
  const hf = `"${brand.fontHeading}","${brand.fontBody}",sans-serif`;
  const glass = `background:${rgba('#FFFFFF', 0.07)};border:1px solid ${rgba('#FFFFFF', 0.18)};box-shadow:0 30px 80px #000b,0 0 0 1px ${rgba(t.primary, 0.25)},0 0 70px ${rgba(t.primary, 0.3)}`;
  const chipPos = V
    ? `.sc-chips{position:absolute;left:0;right:0;bottom:11%;display:flex;flex-wrap:wrap;justify-content:center;gap:16px;z-index:4}
.sc-chip{position:relative}`
    : `.sc-chips{position:absolute;inset:0;pointer-events:none;z-index:4}
.sc-chip{position:absolute}
.sc-chip.c0{right:76%;top:8%}.sc-chip.c1{left:76%;top:28%}.sc-chip.c2{right:76%;top:54%}.sc-chip.c3{left:76%;top:76%}`;
  return `/* showcase */
.hl .sc-h1{font-size:${Math.round((V ? 80 : 72) * u)}px}
.hl .sc-h1 b{color:${t.primaryLight};text-shadow:0 0 28px ${rgba(t.primary, 0.6)}}
.hl .sc-kick{color:${t.primaryLight};letter-spacing:.2em;font-size:${Math.round((V ? 34 : 30) * u)}px;font-weight:800;margin-bottom:10px}
.sc-stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transform-origin:50% 60%}
.sc-wm{position:absolute;left:-10%;right:-10%;top:${V ? '43%' : '38%'};text-align:center;font-family:${hf};font-weight:900;font-size:${V ? 250 : 330}px;line-height:1;letter-spacing:.04em;color:#fff;opacity:.06;white-space:nowrap;z-index:-1}
.sc-slot{position:absolute}
.sc-dv,.sc-fl{width:100%;height:100%}
.sc-fl{display:flex;flex-direction:column;overflow:hidden;${glass}}
.sc-browser{border-radius:${V ? 22 : 20}px}
.sc-card{border-radius:${V ? 26 : 22}px;padding:${V ? 12 : 10}px;backdrop-filter:blur(12px)}
.sc-phone{border-radius:${V ? 46 : 40}px;padding:${V ? 12 : 10}px;background:#0B0F16;border:2px solid ${rgba('#FFFFFF', 0.22)}}
.sc-bar{flex:none;height:${V ? 46 : 40}px;display:flex;align-items:center;gap:9px;padding:0 16px;background:${rgba(t.bg, 0.85)};border-bottom:1px solid ${rgba('#FFFFFF', 0.1)}}
.sc-bar i{width:12px;height:12px;border-radius:50%;background:#FF5F57;flex:none}
.sc-bar i:nth-child(2){background:#FEBC2E}.sc-bar i:nth-child(3){background:#28C840}
.sc-bar span{margin-left:14px;min-width:40%;height:${V ? 28 : 24}px;border-radius:999px;background:${rgba('#000000', 0.35)};color:#D7E2EE;font-size:${V ? 18 : 15}px;font-weight:700;display:flex;align-items:center;padding:0 16px;letter-spacing:.02em;white-space:nowrap}
.sc-scr{position:relative;flex:1;overflow:hidden;background:#fff}
.sc-card .sc-scr{border-radius:${V ? 16 : 14}px}
.sc-phone .sc-scr{border-radius:${V ? 34 : 30}px}
.sc-scr img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.sc-notch{position:absolute;z-index:2;top:10px;left:35%;width:30%;height:${V ? 22 : 18}px;border-radius:999px;background:#0B0F16}
.sc-logo-wrap{position:relative;width:${V ? 560 : 500}px;height:${V ? 560 : 500}px;display:grid;place-items:center}
.sc-ring,.sc-halo{position:absolute;inset:0;border-radius:50%}
.sc-ring{border:3px solid ${t.primary};box-shadow:0 0 30px ${rgba(t.primary, 0.7)},inset 0 0 30px ${rgba(t.primary, 0.45)};opacity:0}
.sc-halo{inset:-30%;background:radial-gradient(circle,${rgba(t.primary, 0.45)} 0%,${rgba(t.primary, 0.12)} 40%,transparent 68%)}
.sc-logo{position:relative;overflow:hidden;background:#fff;border-radius:${V ? 40 : 36}px;padding:${V ? 30 : 26}px;box-shadow:0 0 0 6px ${rgba(t.primary, 0.35)},0 0 90px ${rgba(t.primary, 0.75)},0 24px 60px #000a}
.sc-logo img{display:block;height:${V ? 240 : 210}px;width:auto}
.sc-shine{position:absolute;top:-20%;bottom:-20%;left:0;width:38%;background:linear-gradient(100deg,transparent,${rgba('#FFFFFF', 0.85)},transparent)}
.sc-chip{display:flex;align-items:center;gap:12px;white-space:nowrap;background:${rgba(t.bg, 0.8)};border:2px solid ${t.primary};color:#fff;border-radius:999px;padding:14px 26px;font-size:${V ? 34 : 30}px;font-weight:800;box-shadow:0 0 0 4px ${rgba(t.primary, 0.18)},0 0 32px ${rgba(t.primary, 0.6)},0 12px 30px #0009}
.sc-chip::before{content:"";width:12px;height:12px;border-radius:50%;background:${t.primaryLight};box-shadow:0 0 12px ${t.primaryLight}}
${chipPos}`;
}

export function anim(s, c) {
  const { sel, a, e, v, f, at, V } = c;
  const out = [];
  const items = itemsOf(s);
  const chips = chipsOf(s);
  const span = Math.max(0.5, e - a);
  // camera đẩy chậm vào suốt cảnh
  out.push(`tl.fromTo('${sel} .sc-stage',{scale:${items.length ? 0.94 : 0.9}},{scale:${items.length ? 1.04 : 1.02},duration:${f(span)},ease:'none'},${f(a)});`);
  if (String(s.watermark || '').trim()) {
    out.push(`tl.fromTo('${sel} .sc-wm',{opacity:0},{opacity:.06,duration:.8,ease:'power1.out'},${f(a)});`);
    out.push(`tl.fromTo('${sel} .sc-wm',{x:${V ? 60 : 120}},{x:${V ? -60 : -120},duration:${f(span)},ease:'none'},${f(a)});`);
  }
  if (!items.length) {
    const t0 = a + 0.15;
    c.mark('logo', t0);
    out.push(`tl.from('${sel} .sc-logo',{scale:.55,opacity:0,duration:.9,ease:'back.out(1.7)'},${f(t0)});`);
    out.push(`tl.from('${sel} .sc-halo',{scale:.4,opacity:0,duration:1.2,ease:'expo.out'},${f(t0)});`);
    for (let k = 0; k < 2; k++) {
      const start = t0 + 0.3 + k * 0.7;
      const reps = Math.max(0, Math.floor((e - start - 1.4) / 1.4));
      out.push(`tl.fromTo('${sel} .sc-ring.r${k + 1}',{scale:.7,opacity:.9},{scale:1.9,opacity:0,duration:1.4,ease:'power1.out',repeat:${reps}},${f(start)});`);
    }
    // chỉ animate transform (xPercent): HyperFrames chụp từng khung, thuộc tính bố cục như left sẽ giật theo điểm ảnh
    out.push(`tl.fromTo('${sel} .sc-shine',{xPercent:-160,skewX:-18},{xPercent:345,skewX:-18,duration:.9,ease:'power2.inOut'},${f(t0 + 0.9)});`);
  }
  items.forEach((it, k) => {
    const t0 = at(it.at, v + 0.1 + k * 0.45);
    c.mark(`item${k}`, t0);
    out.push(`tl.from('${sel} .k${k} .sc-dv',{y:${V ? 160 : 140},opacity:0,scale:.86,duration:.9,ease:'expo.out'},${f(t0)});`);
    const fl0 = t0 + 0.9, per = 2.6;
    const reps = Math.floor((e - fl0) / per) - 1; // kết thúc trước khi hết cảnh
    if (reps >= 0) out.push(`tl.to('${sel} .k${k} .sc-fl',{y:${k % 2 ? 12 : -12},duration:${per},ease:'sine.inOut',yoyo:true,repeat:${reps}},${f(fl0)});`);
    const sc = Number(it.scroll) || 0;
    if (sc > 0) {
      const pos = posOf(it);
      const d = Math.max(1, e - t0 - 1.6);
      out.push(`tl.fromTo('${sel} .k${k} .sc-scr img',{objectPosition:'${pos}'},{objectPosition:'${pos.split(/\s+/)[0]} ${Math.min(100, sc)}%',duration:${f(d)},ease:'power1.inOut'},${f(t0 + 0.8)});`);
    }
  });
  if (chips.length) {
    const t0 = at(s.chipsAt, v + 0.6 + items.length * 0.3);
    c.mark('chips', t0);
    chips.forEach((_, k) => {
      out.push(`tl.from('${sel} .sc-chip.c${k}',{x:${V ? 0 : k % 2 ? 60 : -60},y:${V ? 30 : 0},opacity:0,scale:.8,duration:.55,ease:'back.out(1.8)'},${f(t0 + k * 0.32)});`);
    });
  }
  return out;
}
