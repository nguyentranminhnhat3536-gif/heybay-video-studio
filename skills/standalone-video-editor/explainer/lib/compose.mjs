// Sinh composition HyperFrames (HTML + CSS + GSAP) từ NOI-DUNG.json + timing.json cho từng tỉ lệ khung.
import fs from 'node:fs';
import path from 'node:path';
import { SCENE_TYPES } from '../scenes/index.js';
import { makeResolver } from './align.mjs';
import { captionsHidden } from './content.mjs';
import { reactAnim, reactCss, reactEl } from './react.mjs';
import { ensureDir, escHtml, mixHex, rgba, shiftHex, slash } from './util.mjs';

export const GSAP_URLS = ['https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js', 'https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/MotionPathPlugin.min.js'];

/** Bảng màu suy ra từ brand (giữ nguyên diện mạo bản Heybay khi brand giống cũ). */
export function buildTheme(brand) {
  const bg = brand.bgDark;
  return {
    bg,
    bgMid: shiftHex(bg, [8, 18, 36]),
    bgEnd: shiftHex(bg, [-3, -8, -14]),
    primary: brand.primary,
    button: brand.button,
    primaryLight: brand.primaryLight || mixHex(brand.primary, '#FFFFFF', 0.3),
    danger: brand.danger || '#FF4D4F',
    line: shiftHex(bg, [26, 35, 52]),
    lineMyth: shiftHex(bg, [34, 37, 44]),
    panel: rgba(shiftHex(bg, [2, 3, 6]), 0.72),
    mythBg: rgba(shiftHex(bg, [7, 1, -4]), 0.8),
    mythLine: shiftHex(bg, [34, 37, 44]),
    factA: rgba(mixHex(bg, brand.primary, 0.27), 0.85),
    factB: rgba(shiftHex(bg, [3, 21, 24]), 0.85),
    overlayTint: mixHex(shiftHex(bg, [-4, -4, -4]), brand.primary, 0.12),
  };
}

const fontsUrl = (brand) => {
  const fam = (name, w) => `family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@${w}`;
  const a = fam(brand.fontBody, '500;700;800;900');
  const b = brand.fontHeading === brand.fontBody ? '' : '&' + fam(brand.fontHeading, '700;800;900');
  return `https://fonts.googleapis.com/css2?${a}${b}&display=block`;
};

/**
 * Lớp phủ trên ảnh nền — brand.bgOverlay:
 *  "brand"   : ảnh giảm bão hoà + gradient màu thương hiệu 58–90% (R010).
 *  "neutral" (mặc định, R012): giữ nguyên màu ảnh gốc, chỉ tối nhẹ (đen, không màu) ở mép trên/dưới cho chữ đọc rõ.
 *  "none"   : ảnh gốc, không phủ gì (chữ chỉ dựa vào bóng đổ và thẻ kính mờ).
 */
function bgOverlayCss(c) {
  const t = c.theme;
  const mode = c.brand.bgOverlay || 'neutral'; // R012: mặc định giữ màu ảnh gốc
  const img = '.bg img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:50% 50%';
  const bw = '.bg.bw img{filter:grayscale(1) brightness(.8) contrast(1.05)}';
  // Ảnh giữ màu gốc → chữ màu nhấn dễ chìm trên nền sáng: đặt kính mờ tối sau khối tiêu đề + tăng bóng chữ.
  const legible = `.pt-head{background:rgba(6,12,10,.5);backdrop-filter:blur(10px);padding:${c.V ? '26px 30px' : '28px 32px'};border-radius:24px}
.pt-title,.hl h1,.kicker,.ctaq,.sub,.hot{text-shadow:0 2px 6px #000d,0 6px 30px #000b}
.hot small{color:#E3EBF5}`;
  if (mode === 'none') return `${img}}\n${bw}\n${legible}`;
  if (mode === 'neutral') {
    return `${img}}\n${bw}\n.bg::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.55) 0%,rgba(0,0,0,.22) 30%,rgba(0,0,0,.18) 60%,rgba(0,0,0,.6) 100%)}\n${legible}`;
  }
  return `${img};filter:saturate(.7) brightness(.85)}\n${bw}\n.bg::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,${rgba(t.bg, 0.88)} 0%,${rgba(t.bg, 0.58)} 38%,${rgba(t.bg, 0.62)} 62%,${rgba(t.overlayTint, 0.9)} 100%)}`;
}

/** Nền tối phát sáng vẽ bằng CSS (bg.glow): gradient màu thương hiệu + 3 tia sáng từ trên + vòng chân trời phía dưới. Chỉ 1 lớp cho cả video, đặt dưới mọi cảnh. */
function glowBgCss(c) {
  const { V, theme: t } = c;
  return `
.glowbg{position:absolute;inset:0;overflow:hidden;z-index:0;background:radial-gradient(ellipse 90% 70% at 50% -10%,${mixHex(t.bg, t.primary, 0.35)} 0%,${t.bgMid} 38%,${t.bg} 70%,${t.bgEnd} 100%)}
.glowbg::before{content:"";position:absolute;inset:0;background-image:radial-gradient(${rgba('#FFFFFF', 0.5)} 1px,transparent 1.6px);background-size:${V ? '60px 60px' : '64px 64px'};opacity:.12;-webkit-mask-image:linear-gradient(180deg,#000 0%,transparent 75%);mask-image:linear-gradient(180deg,#000 0%,transparent 75%)}
.gb-beam{position:absolute;top:-25%;height:${V ? '95%' : '120%'};width:${V ? '30%' : '20%'};border-radius:50%;background:linear-gradient(180deg,${rgba(t.primaryLight, 0.55)} 0%,${rgba(t.primary, 0.22)} 45%,transparent 80%);filter:blur(${V ? 34 : 40}px);mix-blend-mode:screen;transform-origin:50% 0%}
.gb-beam.b1{left:${V ? '2%' : '14%'}}.gb-beam.b2{left:${V ? '36%' : '41%'}}.gb-beam.b3{left:68%}
.gb-arc{position:absolute;left:-25%;right:-25%;top:${V ? '80%' : '74%'};height:120%;border-radius:50%;border-top:3px solid ${rgba(t.primaryLight, 0.9)};background:radial-gradient(ellipse 60% 30% at 50% 0%,${rgba(t.primary, 0.4)} 0%,transparent 70%);box-shadow:0 -10px 60px ${rgba(t.primary, 0.55)},inset 0 24px 70px ${rgba(t.primary, 0.35)};transform-origin:50% 0%}
`;
}

/** Giao diện "pop": phụ đề trắng đậm, viền tối dày, từ khoá vàng ấm (thay cho màu thương hiệu). */
function popCaptionCss() {
  return `.cap{color:#fff;font-weight:900;-webkit-text-stroke:12px #0B0F18;paint-order:stroke fill;text-shadow:0 4px 0 #0B0F18,0 8px 22px #000b}
.cap b{color:#FFD43B}
`;
}

function baseCss(c) {
  const { V, W, H, u, theme: t, brand } = c;
  const hf = `"${brand.fontHeading}","${brand.fontBody}",sans-serif`;
  return `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:${t.bg}}
body{font-family:"${brand.fontBody}","${brand.fontHeading}",sans-serif;color:#F4F7FB}
#root{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:radial-gradient(ellipse at 50% ${V ? 30 : 20}%,${t.bgMid} 0%,${t.bg} 60%,${t.bgEnd} 100%)}
.grid{position:absolute;inset:-10%;background-image:linear-gradient(#ffffff08 1px,transparent 1px),linear-gradient(90deg,#ffffff08 1px,transparent 1px);background-size:${V ? 90 : 96}px ${V ? 90 : 96}px}
.glow{position:absolute;width:${V ? 900 : 1100}px;height:${V ? 900 : 1100}px;border-radius:50%;background:radial-gradient(circle,${t.primary}26 0%,transparent 65%);left:${V ? -200 : 900}px;top:${V ? 900 : -300}px}
.brand{position:absolute;left:${V ? 72 : 80}px;top:${V ? 96 : 34}px;background:#fff;border-radius:14px;padding:6px 14px;z-index:5;box-shadow:0 8px 24px #0006}
.brand img{display:block;height:${V ? 58 : 50}px}
.bbar{position:absolute;top:${V ? 104 : 40}px;right:${V ? 72 : 80}px;z-index:5;background:${rgba(t.bg, 0.78)};border:2px solid ${t.primary};color:#fff;border-radius:999px;padding:${V ? '12px 22px' : '10px 22px'};font-size:${V ? 26 : 24}px;font-weight:800;letter-spacing:.02em;box-shadow:0 8px 24px #0006}
.bbar.zalo{background:#0068FF;border-color:#93C5FD;box-shadow:0 0 0 3px rgba(147,197,253,.35),0 0 26px rgba(0,104,255,.8),0 8px 24px #0006}
.btag{position:absolute;top:${V ? 0 : 46}px;left:${V ? 0 : 330}px;z-index:5;color:#E3EBF5;font-size:24px;font-weight:700;text-shadow:0 2px 10px #000c}
.prog{position:absolute;left:${V ? 72 : 80}px;right:${V ? 72 : 80}px;top:${V ? 196 : 116}px;display:flex;gap:8px;z-index:5}
.prog span{flex:1;height:5px;border-radius:3px;background:#ffffff1f;overflow:hidden;position:relative}
.prog span b{position:absolute;inset:0;background:${t.primary};transform-origin:left}
.scene{position:absolute;inset:0;opacity:0;display:flex;flex-direction:column;align-items:center;padding:${V ? '250px 90px 420px' : '150px 140px 220px'};isolation:isolate}
.hl{width:100%;text-align:center;min-height:${V ? 250 : 150}px;display:flex;flex-direction:column;justify-content:center;align-items:center}
.hl h1{font-size:${Math.round(84 * u)}px;line-height:1.12;font-weight:900;letter-spacing:-.01em}
.kicker{font-size:${Math.round(44 * u)}px;font-weight:700;color:#E3EBF5;text-shadow:0 2px 12px #000c;letter-spacing:.02em}
.gfx{position:relative;width:100%;flex:1;display:flex;align-items:center;justify-content:center}
.hl h1,.stamp{font-family:${hf}}
.bg{position:absolute;inset:0;overflow:hidden;z-index:-1}
${bgOverlayCss(c)}
.caps{position:absolute;left:${V ? 110 : 260}px;right:${V ? 130 : 260}px;${V ? 'top:1395px' : 'top:870px'};height:${V ? 190 : 140}px;display:flex;align-items:center;justify-content:center;z-index:6}
.cap{position:absolute;opacity:0;text-wrap:balance;font-size:${V ? 54 : 46}px;line-height:1.28;font-weight:800;text-align:center;text-shadow:0 3px 14px #000c;max-width:100%}
.cap b{color:${t.primaryLight};font-weight:900}
${c.pop ? popCaptionCss() : ''}`;
}

/**
 * Dựng HTML 1 composition. opts: { preview } - preview dùng đường dẫn tương đối dự án (kèm <base>), bản render dùng assets/ sao chép.
 * Trả về { html, marks, warnings, assets: [{src, dest}] }.
 */
export function composeHtml(proj, content, aspect, timing, opts = {}) {
  const V = aspect === '9:16';
  const W = V ? 1080 : 1920, H = V ? 1920 : 1080;
  const u = V ? 1 : 0.95;
  const brand = content.brand;
  const theme = buildTheme(brand);
  const warnings = [];
  const marks = {};
  const assets = [];
  const used = new Map();
  const asset = (rel) => {
    if (!rel) return '';
    if (opts.preview) return slash(rel);
    if (used.has(rel)) return used.get(rel);
    let name = path.basename(rel);
    if ([...used.values()].some((v) => v === `assets/${name}`)) name = `${used.size}-${name}`;
    const dest = `assets/${name}`;
    used.set(rel, dest);
    assets.push({ src: path.isAbsolute(rel) ? rel : path.resolve(proj.dir, rel), dest });
    return dest;
  };
  const pop = content.theme === 'pop';
  const cast = content.cast || {};
  const baseCtx = { V, W, H, u, theme, brand, asset, pop, cast };
  const timingById = new Map(timing.scenes.map((s) => [s.id, s]));
  const hl = (s) => {
    let o = escHtml(s);
    for (const k of content.captions.highlight || []) o = o.split(escHtml(k)).join(`<b>${escHtml(k)}</b>`);
    return o;
  };

  let css = baseCss({ ...baseCtx });
  if (content.scenes.some((s) => s.bg?.glow)) css += glowBgCss(baseCtx);
  if (content.scenes.some((s) => (Array.isArray(s.react) && s.react.length) || (Array.isArray(s.lines) && s.lines.some((l) => l && l.react)))) css += reactCss(baseCtx);
  const hiddenCaps = new Set(content.scenes.filter(captionsHidden).map((s) => s.id));
  const sections = [];
  const js = [`const tl=gsap.timeline({paused:true});`];
  timing.scenes.forEach((st, i) => {
    const s = content.scenes[i];
    const mod = SCENE_TYPES[s.type];
    const sceneMarks = {};
    const ctx = {
      ...baseCtx,
      sid: s.id,
      sel: `#${s.id}`,
      a: st.start,
      e: st.end,
      v: st.voiceAt,
      dur: st.voice,
      f: (n) => Number(n).toFixed(3),
      at: makeResolver(st, (m) => warnings.push(`${s.id}: ${m}`)),
      mark: (k, t) => (sceneMarks[k] = Number(Number(t).toFixed(3))),
      lines: st.lines,
      store: {},
      rn: () => ++reactN,
    };
    let reactN = 0;
    marks[s.id] = sceneMarks;
    css += mod.css(ctx);
    if (mod.cssPositions) css += '\n' + mod.cssPositions(s, ctx) + '\n';
    const bg = s.bg || {};
    const pos = (V ? bg.pos916 : bg.pos169) || '50% 50%';
    const extra = (V ? bg.extra916 : bg.extra169) || '';
    // chữ phản ứng ở cấp cảnh: đánh số trước để các kiểu cảnh (chat) đánh tiếp số của riêng mình
    const sceneReacts = (Array.isArray(s.react) ? s.react : []).filter((r) => r && String(r.text || '').trim()).map((r) => ({ r, n: ctx.rn() }));
    const reactHtmlStr = sceneReacts.map(({ r, n }) => reactEl(`rx${n}`, r.text, n % 2 ? -6 : 5, { shift: n % 2 ? -90 : 90, V })).join('');
    const inner = mod.html(s, ctx);
    // bg.glow: cảnh trong suốt, nhìn xuyên xuống 1 lớp nền phát sáng dùng chung ở gốc (ít lớp mờ nặng -> HyperFrames không đen hình, nền liền mạch giữa các cảnh)
    const bgHtml = bg.glow
      ? ''
      : `<div class="bg${bg.bw ? ' bw' : ''}"><img src="${asset(bg.file)}?v=${s.id}" style="object-position:${pos}${extra ? ';' + extra.replace(/;$/, '') : ''}"/></div>`;
    sections.push(`<section class="scene" id="${s.id}">${bgHtml}${inner}${reactHtmlStr}</section>`);

    const sel = ctx.sel, a = st.start, e = st.end;
    js.push(`tl.fromTo('.prog span:nth-child(${i + 1}) b',{scaleX:0},{scaleX:1,duration:${ctx.f(e - a)},ease:'none'},${ctx.f(a)});`);
    js.push(`tl.fromTo('${sel}',{opacity:0},{opacity:1,duration:0.3,ease:'power2.out'},${ctx.f(a)});`);
    if (!bg.glow) js.push(`tl.fromTo('${sel} .bg img',{scale:1},{scale:1.08,duration:${ctx.f(e - a)},ease:'none'},${ctx.f(a)});`);
    if (inner.includes('class="hl"')) js.push(`tl.from('${sel} .hl > *',{y:40,opacity:0,duration:0.5,ease:'expo.out'},${ctx.f(a + 0.05)});`);
    if (i < timing.scenes.length - 1) js.push(`tl.to('${sel}',{opacity:0,y:${V ? -30 : -20},duration:0.28,ease:'power2.in'},${ctx.f(e - 0.28)});`);
    js.push(...mod.anim(s, ctx));
    sceneReacts.forEach(({ r, n }) => {
      const tr = ctx.at(r.at, st.voiceAt + 0.3);
      ctx.mark(`react${n}`, tr);
      js.push(...reactAnim(ctx, { wrapSel: `${sel} .rx${n}`, sceneSel: sel, t: tr, style: r.style || 'pop', rot: n % 2 ? -6 : 5 }));
    });
    // Luật R016: viên Zalo/hotline ở góc nhấp nháy sáng trong cảnh kêu gọi.
    if (s.type === 'cta' && brand.bar?.enabled && brand.bar.right && brand.bar.style === 'zalo') js.push(`tl.to('.bbar',{scale:1.1,duration:.45,yoyo:true,repeat:5,ease:'sine.inOut'},${ctx.f(a + 0.6)});`);
  });
  timing.captions.forEach((c, i) => {
    if (hiddenCaps.has(c.scene)) return; // cảnh ẩn phụ đề chạy (noCaptions): SRT/CapCut vẫn giữ nguyên
    js.push(`tl.fromTo('#c${i}',{opacity:0,y:14},{opacity:1,y:0,duration:.16,ease:'power2.out'},${c.start});`);
    const next = timing.captions[i + 1];
    const outAt = Math.max(c.start + 0.2, Math.min(c.end - 0.06, next ? next.start - 0.12 : Infinity));
    js.push(`tl.to('#c${i}',{opacity:0,duration:.08},${outAt.toFixed(3)});`);
  });
  const anyGlow = content.scenes.some((s) => s.bg?.glow);
  if (anyGlow) {
    // nền phát sáng dùng chung: tia sáng đung đưa chậm + vòng chân trời nở nhẹ suốt video (kết thúc trước timing.total)
    const T = timing.total;
    [-16, 4, 20].forEach((rot, k) => {
      const d = 3.6 + k * 0.5, t0 = k * 0.3, rep = Math.max(0, Math.floor((T - t0) / d) - 1);
      js.push(`tl.fromTo('.gb-beam.b${k + 1}',{rotation:${rot},xPercent:${k % 2 ? 10 : -10},opacity:.4},{rotation:${rot + (k % 2 ? -6 : 6)},xPercent:${k % 2 ? -10 : 10},opacity:.85,duration:${d},ease:'sine.inOut',yoyo:true,repeat:${rep}},${t0});`);
    });
    const da = 5.4;
    js.push(`tl.fromTo('.gb-arc',{scale:1},{scale:1.05,duration:${da},ease:'sine.inOut',yoyo:true,repeat:${Math.max(0, Math.floor(T / da) - 1)}},0);`);
  }
  js.push(`window.__timelines=window.__timelines||{};window.__timelines['main']=tl;
const __qs=new URLSearchParams(location.search);
const __qaSeek=__qs.get('t');
if(__qaSeek!==null){document.fonts.ready.then(()=>{tl.seek(Number(__qaSeek));if(__qs.get('probe')){window.__probe();}});}
window.__probe=function(){
  const out=[];
  document.querySelectorAll('.scene').forEach(sc=>{
    const path=sc.querySelector('svg path[id^="rp-"]');
    if(!path) return;
    const ctm=path.getScreenCTM();
    const L=path.getTotalLength();
    const pts=[];
    for(let k=0;k<=800;k++){const p=path.getPointAtLength(L*k/800);pts.push({s:k/800,x:ctm.a*p.x+ctm.c*p.y+ctm.e,y:ctm.b*p.x+ctm.d*p.y+ctm.f});}
    const near=(cx,cy)=>{let best=1e9,bs=0;for(const q of pts){const d=Math.hypot(q.x-cx,q.y-cy);if(d<best){best=d;bs=q.s;}}return {dist:best,s:bs};};
    const center=(el)=>{const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];};
    const dots=[...sc.querySelectorAll('.node .dot')].map(d=>{const c=center(d);const n=near(c[0],c[1]);return {dist:+n.dist.toFixed(2),s:+n.s.toFixed(4)};});
    const plane=sc.querySelector('.plane');const pc=center(plane);const pn=near(pc[0],pc[1]);
    const off=parseFloat(getComputedStyle(sc.querySelector('.rp-draw')).strokeDashoffset);
    out.push({scene:sc.id,dots,plane:{dist:+pn.dist.toFixed(2),s:+pn.s.toFixed(4),opacity:+getComputedStyle(plane).opacity},revealed:+((1000-off)/1000).toFixed(4),endDotS:dots[dots.length-1]?dots[dots.length-1].s:null});
  });
  let pre=document.getElementById('probe');if(!pre){pre=document.createElement('pre');pre.id='probe';pre.style.cssText='position:fixed;left:0;top:0;z-index:99;opacity:0';document.body.appendChild(pre);}
  pre.textContent=JSON.stringify(out);return out;
};`);

  const capsHtml = timing.captions.map((c, i) => (hiddenCaps.has(c.scene) ? '' : `<div class="cap" id="c${i}">${hl(c.text)}</div>`)).join('');
  const logo = brand.logo ? `<div class="brand"><img src="${asset(brand.logo)}" alt="logo"/></div>` : '';
  const bar = brand.bar?.enabled
    ? `${brand.bar.right ? `<div class="bbar${brand.bar.style === 'zalo' ? ' zalo' : ''}">${escHtml(brand.bar.right)}</div>` : ''}${!V && brand.bar.tagline ? `<div class="btag">${escHtml(brand.bar.tagline)}</div>` : ''}`
    : '';
  const html = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"/>${opts.preview ? '<base href="/files/"/>' : ''}
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link href="${fontsUrl(brand)}" rel="stylesheet"/>
<style>${css}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${timing.total}" data-width="${W}" data-height="${H}" data-fps="30">

${anyGlow ? '<div class="glowbg"><i class="gb-beam b1"></i><i class="gb-beam b2"></i><i class="gb-beam b3"></i><i class="gb-arc"></i></div>' : ''}
${logo}
${bar}
<div class="prog">${timing.scenes.map(() => '<span><b></b></span>').join('')}</div>
${sections.join('\n')}
<div class="caps">${capsHtml}</div>
</div>
${GSAP_URLS.map((u2) => `<script src="${u2}"></script>`).join('\n')}
<script>gsap.registerPlugin(MotionPathPlugin);
${js.join('\n')}
</script></body></html>`;
  return { html, marks, warnings, assets, W, H };
}

/** Ghi composition vào work/hf-9x16 | hf-16x9 (kèm ảnh sao chép). Trả về { dir, marks, warnings }. */
export function writeComposition(proj, content, aspect, timing) {
  const r = composeHtml(proj, content, aspect, timing);
  const dir = proj.hfDir(aspect);
  fs.rmSync(path.join(dir, 'assets'), { recursive: true, force: true });
  ensureDir(path.join(dir, 'assets'));
  for (const a of r.assets) {
    if (!fs.existsSync(a.src)) {
      r.warnings.push(`Không thấy ${a.src}`);
      continue;
    }
    fs.copyFileSync(a.src, path.join(dir, a.dest));
  }
  fs.writeFileSync(path.join(dir, 'index.html'), r.html, 'utf8');
  return { dir, marks: r.marks, warnings: r.warnings };
}
