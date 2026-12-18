/* Trình sửa video trên trình duyệt: đọc và ghi cùng một file timeline.json với dòng lệnh.
   Thuần JS, không build, không CDN. Giao tiếp với máy chủ cục bộ (127.0.0.1) qua /api/*. */
(() => {
  'use strict';

  const TOKEN = document.querySelector('meta[name="editor-token"]').content;

  // ---------------------------------------------------------------------------------------------
  // Khung an toàn: phần giao diện của TikTok / Reels / Shorts che mất, tính theo tỉ lệ của khung hình dọc 1080x1920.
  // GHI CHÚ NGUỒN: đây là ước lượng. Các hướng dẫn công khai (TikTok Ads Help, Meta Ads Guide, Google Ads Help)
  // và các nhà thiết kế đo khác nhau: phía trên 108-250 px, phía dưới 320-480 px (quảng cáo còn rộng hơn: Meta 14% / 35%,
  // YouTube 288 / 672 px), cột nút bên phải 120-190 px. Ở đây lấy giá trị giữa khoảng cho bài đăng thường;
  // giao diện app đổi theo từng phiên bản nên luôn kiểm tra lại bằng cách đăng thử.
  // ---------------------------------------------------------------------------------------------
  const SAFE_ZONES = {
    tiktok: { label: 'TikTok', top: 0.068, bottom: 0.21, left: 0.04, right: 0.13 },
    reels: { label: 'Reels', top: 0.13, bottom: 0.17, left: 0.055, right: 0.11 },
    shorts: { label: 'Shorts', top: 0.094, bottom: 0.2, left: 0.045, right: 0.13 },
  };
  const SIDE_COLUMN = { from: 0.5, to: 0.87 }; // cột nút thích / bình luận / chia sẻ nằm ở khoảng này theo chiều cao
  const SIDE_TOLERANCE = 0.02; // chữ lấn vào cột nút dưới 2% bề ngang thì chưa báo

  const ROLE_LABEL = { hook: 'Hook mở đầu', 'lower-third': 'Tên + chức danh', keyword: 'Từ khoá', cta: 'Kêu gọi (CTA)' };
  const POS_LABEL = { top: 'Trên cùng', upper: 'Phía trên', center: 'Giữa', lower: 'Phía dưới', bottom: 'Sát đáy' };

  const $ = (s, r = document) => r.querySelector(s);
  const r3 = (n) => Math.round(n * 1000) / 1000;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function h(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else if (k === 'text') n.textContent = v;
      else if (k in n && k !== 'list') n[k] = v;
      else n.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid !== undefined && kid !== null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return n;
  }
  function fmt(sec) {
    const s = Math.max(0, sec || 0);
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`;
  }

  const state = {
    tl: null,
    info: null,
    sel: null, // { kind: 'clip'|'caption'|'text'|'graphic', id }
    T: 0,
    playing: false,
    pps: 80,
    range: null, // { a, b } trên timeline đầu ra
    safe: 'tiktok',
    dirty: false,
    saving: false,
    undo: [],
    redo: [],
    last: { key: null, t: 0 },
    spans: [],
    total: 0,
    curSpan: 0,
    shownSpan: -1,
    ovKey: '',
    warn: {},
    job: null,
    saveTimer: null,
    duck: null,
  };

  // ---------------------------------------------------------------------------------------------
  // Máy chủ
  // ---------------------------------------------------------------------------------------------
  async function api(path, { method = 'GET', body } = {}) {
    let res;
    try {
      res = await fetch(path, { method, headers: { 'Content-Type': 'application/json', 'x-editor-token': TOKEN }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      return { ok: false, error: 'Mất kết nối với trình sửa (máy chủ đã tắt?). Chạy lại lệnh open-editor.' };
    }
    const j = await res.json().catch(() => ({ ok: false, error: 'Máy chủ trả về dữ liệu lỗi.' }));
    j.httpStatus = res.status;
    return j;
  }

  // ---------------------------------------------------------------------------------------------
  // Timeline: tính toán dùng chung
  // ---------------------------------------------------------------------------------------------
  const fpsOf = (tl = state.tl) => tl.canvas.fps || 30;
  function computeSpans(tl = state.tl) {
    const fps = fpsOf(tl);
    let f = 0;
    return tl.tracks.clips.map((c) => {
      const n = Math.max(1, Math.round((c.out - c.in) * fps));
      const sp = { id: c.id, in: c.in, start: f / fps, dur: n / fps, frames: n };
      f += n;
      return sp;
    });
  }
  const spanIndexAt = (T) => {
    let idx = 0;
    for (let i = 0; i < state.spans.length; i++) if (state.spans[i].start <= T + 1e-6) idx = i;
    return idx;
  };
  const listFor = (tl, kind) => ({ clip: tl.tracks.clips, caption: tl.tracks.captions, text: tl.tracks.texts, graphic: tl.tracks.graphics }[kind]);
  const findItem = (kind, id, tl = state.tl) => listFor(tl, kind).find((x) => x.id === id) || null;
  const selItem = () => (state.sel ? findItem(state.sel.kind, state.sel.id) : null);
  const posFrac = (position) => {
    const { posY } = state.info.metrics;
    return ((state.tl.canvas.height >= state.tl.canvas.width ? posY.tall : posY.wide)[position]) ?? 0.5;
  };
  const textY = (t) => (typeof t.y === 'number' ? t.y : posFrac(t.position || 'upper'));
  const captionY = () => (typeof state.tl.style?.captionY === 'number' ? state.tl.style.captionY : posFrac('bottom'));
  const accent = () => (state.tl.brand?.accent || state.info.metrics.defaultAccent).toUpperCase();

  // ---------------------------------------------------------------------------------------------
  // Sửa + hoàn tác + tự lưu
  // ---------------------------------------------------------------------------------------------
  function pushUndo(key) {
    const now = Date.now();
    const coalesce = key && state.last.key === key && now - state.last.t < 900;
    if (!coalesce) {
      state.undo.push(JSON.stringify(state.tl));
      if (state.undo.length > 100) state.undo.shift();
    }
    state.last = { key, t: now };
    state.redo.length = 0;
  }
  function mutate(fn, key, { props = true } = {}) {
    pushUndo(key);
    fn(state.tl);
    afterChange({ props });
  }
  async function serverOps(ops) {
    const j = await api('/api/ops', { method: 'POST', body: { timeline: state.tl, ops } });
    if (!j.ok) {
      setStatus(j.error || 'Không thực hiện được thao tác này.', { error: true });
      renderAll();
      return false;
    }
    pushUndo(null);
    state.tl = j.timeline;
    afterChange({ props: true });
    setStatus(j.notes.join('; ') || 'Đã sửa.');
    return true;
  }
  function undo() {
    if (!state.undo.length) return;
    state.redo.push(JSON.stringify(state.tl));
    state.tl = JSON.parse(state.undo.pop());
    state.last = { key: null, t: 0 };
    afterChange({ props: true });
  }
  function redo() {
    if (!state.redo.length) return;
    state.undo.push(JSON.stringify(state.tl));
    state.tl = JSON.parse(state.redo.pop());
    state.last = { key: null, t: 0 };
    afterChange({ props: true });
  }
  function scheduleSave() {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => save(), 1500);
  }
  async function save({ quiet = false } = {}) {
    clearTimeout(state.saveTimer);
    while (state.saving) await new Promise((r) => setTimeout(r, 100));
    if (!state.dirty) return true;
    state.saving = true;
    state.pendingAfterSave = false;
    setSaveState();
    const j = await api('/api/timeline', { method: 'PUT', body: state.tl });
    state.saving = false;
    if (j.ok) {
      // còn thay đổi mới trong lúc đang lưu thì vẫn coi là chưa lưu và lưu tiếp
      state.dirty = Boolean(state.pendingAfterSave);
      if (state.dirty) scheduleSave();
      if (!quiet) setStatus('Đã lưu (có bản sao lưu timeline.json.bak-...).');
    } else {
      const detail = j.errors?.length ? ` ${j.errors.slice(0, 3).join(' | ')}` : '';
      setStatus((j.error || 'Không lưu được.') + detail, { error: true });
    }
    setSaveState(j.ok ? null : 'Lỗi khi lưu');
    return Boolean(j.ok);
  }
  function setSaveState(text) {
    $('#saveState').textContent = text || (state.saving ? 'Đang lưu...' : state.dirty ? 'Chưa lưu' : 'Đã lưu');
    $('#saveState').style.color = state.dirty || text ? 'var(--accent)' : 'var(--muted)';
  }

  function afterChange({ props = true } = {}) {
    if (state.saving) state.pendingAfterSave = true;
    state.dirty = true;
    refresh({ props });
    setSaveState();
    scheduleSave();
  }
  function refresh({ props = true } = {}) {
    state.spans = computeSpans();
    state.total = r3(state.spans.reduce((a, s) => a + s.frames, 0) / fpsOf());
    state.duck = null;
    if (state.T > state.total) state.T = state.total;
    if (state.sel && !selItem()) state.sel = null;
    state.warn = computeWarnings();
    renderSentences();
    renderTimeline();
    if (props) renderProps();
    renderSafe();
    updateBadge();
    updateButtons();
    state.ovKey = '';
    if (!state.playing) syncVideo();
    syncBgm(false);
    renderFrame(true);
  }

  // ---------------------------------------------------------------------------------------------
  // Cảnh báo vùng an toàn
  // ---------------------------------------------------------------------------------------------
  function estimateBox(text, px, boxed, cy) {
    const { width: W, height: H } = state.tl.canvas;
    const maxChars = Math.max(6, Math.floor((0.84 * W) / (px * 0.5)));
    let lines = 0;
    let longest = 0;
    for (const ln of String(text).split('\n')) {
      lines += Math.max(1, Math.ceil(ln.length / maxChars));
      // dòng dài bị ngắt theo từ nên thực tế chỉ lấp khoảng 85% bề ngang tối đa
      longest = Math.max(longest, ln.length > maxChars ? maxChars * 0.85 : ln.length);
    }
    const pad = boxed ? px * 0.6 : 0;
    const hgt = lines * px * 1.25 + pad;
    const wid = Math.min(0.84 * W, longest * px * 0.5 + pad);
    return { y0: (cy * H - hgt / 2) / H, y1: (cy * H + hgt / 2) / H, halfW: wid / 2 / W };
  }
  function computeWarnings() {
    const out = {};
    const zone = SAFE_ZONES[state.safe];
    if (!zone || !state.info) return out;
    const roles = state.info.metrics.roles;
    const check = (kind, it, role, cy) => {
      const st = roles[role] || roles.keyword;
      const px = st.px * (kind === 'text' && it.scale ? it.scale : 1);
      const b = estimateBox(it.text, px, Boolean(st.box), cy);
      const msgs = [];
      if (b.y0 < zone.top) msgs.push(`Chữ lấn vào vùng phía trên bị che bởi ${zone.label} (khoảng ${Math.round(zone.top * 100)}% đầu khung).`);
      if (b.y1 > 1 - zone.bottom) msgs.push(`Chữ lấn vào vùng phía dưới bị che bởi ${zone.label} (khoảng ${Math.round(zone.bottom * 100)}% cuối khung: tên tài khoản, mô tả, nhạc).`);
      const overlapsSide = b.y1 > SIDE_COLUMN.from && b.y0 < SIDE_COLUMN.to;
      if (overlapsSide && 0.5 + b.halfW > 1 - zone.right + SIDE_TOLERANCE) msgs.push(`Chữ chạm cột nút thích / bình luận ở mép phải của ${zone.label}. Rút ngắn dòng hoặc ngắt dòng.`);
      if (msgs.length) out[`${kind}:${it.id}`] = msgs;
    };
    for (const c of state.tl.tracks.captions) check('caption', c, 'caption', captionY());
    for (const t of state.tl.tracks.texts) check('text', t, t.role, textY(t));
    return out;
  }
  function updateBadge() {
    const n = Object.keys(state.warn).length;
    const b = $('#warnBadge');
    b.hidden = n === 0;
    b.textContent = `${n} chữ lấn vùng bị che`;
  }

  // ---------------------------------------------------------------------------------------------
  // Phát video + nhạc nền
  // ---------------------------------------------------------------------------------------------
  const vid = $('#vid');
  const bgmEl = $('#bgmAudio');

  function syncVideo() {
    if (!state.spans.length || !state.info?.media.main?.url) return;
    const i = spanIndexAt(state.T);
    state.curSpan = i;
    const sp = state.spans[i];
    const t = sp.in + (state.T - sp.start);
    if (Math.abs(vid.currentTime - t) > 0.03) {
      try {
        vid.currentTime = t;
      } catch {}
    }
  }
  function bgmSource() {
    const b = state.tl.tracks.bgm;
    if (!b || !b.file || b.file === 'none') return '';
    if (b.file === 'auto-lofi') return '/media/bgm';
    if (!b.file.startsWith('..') && !/^[a-zA-Z]:|^\//.test(b.file)) return '/media/file/' + b.file.split('/').map(encodeURIComponent).join('/');
    return '/media/bgm';
  }
  function mergedCaptionSpans() {
    if (state.duck) return state.duck;
    const arr = state.tl.tracks.captions.map((c) => ({ s: c.start, e: c.end })).sort((a, b) => a.s - b.s);
    const merged = [];
    for (const c of arr) {
      const last = merged[merged.length - 1];
      if (last && c.s - last.e < 0.5) last.e = Math.max(last.e, c.e);
      else merged.push({ ...c });
    }
    state.duck = merged;
    return merged;
  }
  function bgmGain(T) {
    const b = state.tl.tracks.bgm;
    if (!b) return 0;
    const normal = b.volume ?? 0.16;
    let v = normal;
    if (b.duckUnderVoice !== false) {
      const duck = b.duckVolume ?? 0.05;
      const ramp = 0.18;
      let k = 0;
      const spans = state.tl.tracks.captions.length ? mergedCaptionSpans() : [{ s: 0, e: state.total }];
      for (const m of spans) {
        if (T >= m.s && T <= m.e) k = 1;
        else if (T >= m.s - ramp && T < m.s) k = Math.max(k, (T - (m.s - ramp)) / ramp);
        else if (T > m.e && T <= m.e + ramp) k = Math.max(k, 1 - (T - m.e) / ramp);
      }
      v = normal + (duck - normal) * k;
    }
    const fi = b.fadeInSec ?? 0.6;
    const fo = b.fadeOutSec ?? 1.5;
    if (fi > 0 && T < fi) v *= T / fi;
    if (fo > 0 && T > state.total - fo) v *= Math.max(0, (state.total - T) / fo);
    return clamp(v, 0, 1);
  }
  function syncBgm(restart) {
    const src = bgmSource();
    const abs = src ? new URL(src, location.href).href : '';
    if (bgmEl.src !== abs) {
      if (abs) bgmEl.src = abs;
      else bgmEl.removeAttribute('src');
    }
    if (!abs) return bgmEl.pause();
    if (state.playing) {
      if (restart && bgmEl.duration) bgmEl.currentTime = state.T % bgmEl.duration;
      bgmEl.play().catch(() => {});
    } else bgmEl.pause();
  }
  function play() {
    if (state.playing || !state.spans.length) return;
    if (state.T >= state.total - 0.03) state.T = 0;
    syncVideo();
    state.playing = true;
    vid.play().catch(() => {});
    syncBgm(true);
    updatePlayButton();
    requestAnimationFrame(tick);
  }
  function pause() {
    state.playing = false;
    vid.pause();
    bgmEl.pause();
    updatePlayButton();
    renderFrame(true);
  }
  function tick() {
    if (!state.playing) return;
    let sp = state.spans[state.curSpan];
    if (!sp) return pause();
    let T = sp.start + (vid.currentTime - sp.in);
    if (T >= sp.start + sp.dur - 0.02) {
      const ni = state.curSpan + 1;
      if (ni >= state.spans.length) {
        state.T = state.total;
        pause();
        return;
      }
      state.curSpan = ni;
      sp = state.spans[ni];
      if (Math.abs(vid.currentTime - sp.in) > 0.08) vid.currentTime = sp.in;
      T = sp.start;
    }
    state.T = Math.max(0, T);
    renderFrame(false);
    requestAnimationFrame(tick);
  }
  function seek(T) {
    state.T = clamp(T, 0, state.total);
    syncVideo();
    if (state.playing) syncBgm(true);
    renderFrame(true);
  }
  function updatePlayButton() {
    const btn = $('#btnPlay');
    btn.innerHTML = state.playing
      ? '<svg viewBox="0 0 16 16"><rect x="3" y="2" width="3.4" height="12"/><rect x="9.6" y="2" width="3.4" height="12"/></svg>'
      : '<svg viewBox="0 0 16 16"><path d="M3 1.5v13l11-6.5z"/></svg>';
  }

  // ---------------------------------------------------------------------------------------------
  // Khung xem trước
  // ---------------------------------------------------------------------------------------------
  function layoutStage() {
    if (!state.tl) return;
    const wrap = $('#stageWrap');
    const { width: W, height: H } = state.tl.canvas;
    const availW = wrap.clientWidth - 16;
    const availH = wrap.clientHeight - 16;
    const k = Math.min(availW / W, availH / H);
    const st = $('#stage');
    st.style.width = Math.max(40, W * k) + 'px';
    st.style.height = Math.max(40, H * k) + 'px';
    st.style.setProperty('--k', String(k));
    st.className = `fit-${state.tl.canvas.fit || 'fill'}`;
  }
  function activeAt(T) {
    const inWin = (x) => x.start <= T + 1e-6 && T < x.end - 1e-6;
    return {
      captions: state.tl.tracks.captions.filter(inWin),
      texts: state.tl.tracks.texts.filter(inWin),
      graphics: state.tl.tracks.graphics.filter(inWin),
    };
  }
  function rebuildOverlay(act) {
    const ov = $('#overlay');
    ov.replaceChildren();
    const { width: W, height: H } = state.tl.canvas;
    const roles = state.info.metrics.roles;
    const logo = state.info.metrics.logo;
    const lg = state.tl.tracks.logo;
    if (state.tl.brand?.logo && lg?.enabled !== false && logo && state.info.media.logo?.url) {
      const on = (lg?.start || 0) <= state.T && (lg?.end == null || state.T < lg.end);
      if (on) ov.append(h('img', { class: 'logo', src: state.info.media.logo.url, alt: '', style: { left: `${(logo.x / W) * 100}%`, top: `${(logo.y / H) * 100}%`, width: `${(logo.wPx / W) * 100}%` } }));
    }
    for (const g of act.graphics) {
      const m = state.info.media[`gfx/${g.id}`];
      if (m?.kind === 'image' && m.url) ov.append(h('img', { class: 'gfx', src: m.url, alt: '' }));
      else ov.append(h('div', { class: 'gfx-chip', text: `Đồ họa ${g.id}: xem khi xuất video` }));
    }
    const add = (kind, it, role, cy) => {
      const st = roles[role] || roles.keyword;
      const px = st.px * (kind === 'text' && it.scale ? it.scale : 1);
      const color = kind === 'text' && it.color ? it.color : st.color;
      const sel = state.sel && state.sel.kind === kind && state.sel.id === it.id;
      const node = h('div', {
        class: `ov ${kind === 'caption' ? 'caption' : 'text'} ${st.box ? 'boxed' : ''} ${sel ? 'sel' : ''} ${state.warn[`${kind}:${it.id}`] ? 'warn' : ''}`,
        text: it.text,
        style: { top: `${cy * 100}%`, color, background: st.box || '', '--px': String(px) },
      });
      node.addEventListener('mousedown', (e) => startOverlayDrag(e, kind, it.id));
      ov.append(node);
    };
    for (const t of act.texts) add('text', t, t.role, textY(t));
    for (const c of act.captions) add('caption', c, 'caption', captionY());
  }
  function renderFrame(force) {
    if (!state.tl) return;
    const T = state.T;
    $('#timeLabel').textContent = `${fmt(T)} / ${fmt(state.total)}`;
    const ph = $('#playhead');
    ph.style.left = `${T * state.pps}px`;
    if (state.playing) {
      const sc = $('#tlScroll');
      const x = T * state.pps;
      if (x < sc.scrollLeft || x > sc.scrollLeft + sc.clientWidth - 40) sc.scrollLeft = Math.max(0, x - 80);
    }
    const si = spanIndexAt(T);
    if (si !== state.shownSpan || force) {
      state.shownSpan = si;
      document.querySelectorAll('#sentences li').forEach((li, i) => li.classList.toggle('now', i === si));
    }
    const act = activeAt(T);
    const key = [
      act.captions.map((c) => c.id + c.text).join(','),
      act.texts.map((t) => t.id + t.text + (t.y ?? '') + (t.scale ?? '') + (t.color ?? '') + (t.position ?? '') + t.role).join(','),
      act.graphics.map((g) => g.id).join(','),
      state.sel ? state.sel.kind + state.sel.id : '',
      state.tl.style?.captionY ?? '',
      state.tl.style?.captionScale ?? '',
      state.tl.tracks.logo?.enabled,
      state.safe,
    ].join('|');
    if (key !== state.ovKey || force) {
      state.ovKey = key;
      rebuildOverlay(act);
    }
    if (state.tl.tracks.bgm && state.playing) bgmEl.volume = bgmGain(T);
  }

  function renderSafe() {
    const layer = $('#safeLayer');
    layer.replaceChildren();
    const z = SAFE_ZONES[state.safe];
    if (!z) return;
    const pct = (v) => `${v * 100}%`;
    layer.append(
      h('div', { class: 'band', style: { left: 0, right: 0, top: 0, height: pct(z.top) }, text: `${z.label}: phần trên bị che` }),
      h('div', { class: 'band', style: { left: 0, right: 0, bottom: 0, height: pct(z.bottom) }, text: `${z.label}: tên tài khoản, mô tả, nhạc` }),
      h('div', { class: 'band', style: { right: 0, width: pct(z.right), top: pct(SIDE_COLUMN.from), height: pct(SIDE_COLUMN.to - SIDE_COLUMN.from) }, text: 'Nút' })
    );
  }

  // Kéo chữ trên khung xem trước để đổi vị trí dọc
  function startOverlayDrag(e, kind, id) {
    e.preventDefault();
    select(kind, id);
    const stage = $('#stage');
    const rect = stage.getBoundingClientRect();
    let moved = false;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      moved = true;
      const y = r3(clamp((ev.clientY - rect.top) / rect.height, 0.02, 0.98));
      if (kind === 'caption') mutate((tl) => ((tl.style ||= {}).captionY = y), 'drag-caption-y', { props: false });
      else mutate((tl) => (findItem('text', id, tl).y = y), `drag-y-${id}`, { props: false });
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (moved) renderProps();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  // ---------------------------------------------------------------------------------------------
  // Chọn
  // ---------------------------------------------------------------------------------------------
  function select(kind, id) {
    state.sel = kind ? { kind, id } : null;
    state.ovKey = '';
    document.querySelectorAll('.blk[data-kind]').forEach((b) => b.classList.toggle('sel', Boolean(state.sel) && b.dataset.kind === state.sel.kind && b.dataset.id === state.sel.id));
    renderProps();
    renderSentences();
    renderFrame(true);
  }

  // ---------------------------------------------------------------------------------------------
  // Danh sách câu
  // ---------------------------------------------------------------------------------------------
  function renderSentences() {
    const ol = $('#sentences');
    ol.replaceChildren();
    state.tl.tracks.clips.forEach((c, i) => {
      const sp = state.spans[i];
      const li = h(
        'li',
        { class: state.sel && state.sel.kind === 'clip' && state.sel.id === c.id ? 'sel' : '', onclick: () => {
          select('clip', c.id);
          seek(sp.start);
        } },
        h('span', { class: 't', text: c.label || `Câu ${i + 1}`, title: c.label || '' }),
        h('span', { class: 'time mono', text: `${fmt(sp.start)} - ${fmt(sp.start + sp.dur)}` }),
        h('button', { text: 'Xoá', title: 'Xoá câu này khỏi video', onclick: (e) => {
          e.stopPropagation();
          deleteSelected('clip', c.id);
        } })
      );
      ol.append(li);
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Timeline nhiều lớp
  // ---------------------------------------------------------------------------------------------
  function renderTimeline() {
    const pps = state.pps;
    const innerW = Math.max($('#tlScroll').clientWidth, state.total * pps + 120);
    $('#tlInner').style.width = `${innerW}px`;
    // thước
    const ruler = $('#ruler');
    ruler.replaceChildren();
    const steps = [0.5, 1, 2, 5, 10, 15, 30, 60];
    const step = steps.find((s) => s * pps >= 64) || 60;
    for (let t = 0; t <= state.total + step; t += step) ruler.append(h('div', { class: 'tick mono', style: { left: `${t * pps}px` }, text: fmt(t).replace(/\.00$/, '') }));
    const lane = (n) => $(`.lane[data-lane="${n}"]`);
    for (const n of ['texts', 'captions', 'clips', 'graphics', 'bgm']) lane(n).replaceChildren();
    const isSel = (kind, id) => state.sel && state.sel.kind === kind && state.sel.id === id;

    state.tl.tracks.texts.forEach((t) => lane('texts').append(timedBlock('text', t, `${ROLE_LABEL[t.role] || t.role}: ${t.text}`)));
    state.tl.tracks.captions.forEach((c) => lane('captions').append(timedBlock('caption', c, c.text.replace(/\n/g, ' '))));
    state.tl.tracks.graphics.forEach((g) => lane('graphics').append(timedBlock('graphic', g, `${g.preset || 'Đồ họa'} ${g.id}`)));

    state.tl.tracks.clips.forEach((c, i) => {
      const sp = state.spans[i];
      const b = h('div', {
        class: `blk clip ${isSel('clip', c.id) ? 'sel' : ''}`,
        style: { left: `${sp.start * pps}px`, width: `${Math.max(8, sp.dur * pps - 1)}px` },
        title: `${c.label || c.id}\nNguồn ${fmt(c.in)} - ${fmt(c.out)}`,
        'data-id': c.id,
        'data-kind': 'clip',
      }, h('span', { class: 'lbl', text: c.label || c.id }), h('i', { class: 'h l' }), h('i', { class: 'h r' }));
      b.addEventListener('mousedown', (e) => startClipDrag(e, c.id, e.target.classList.contains('l') ? 'l' : e.target.classList.contains('r') ? 'r' : 'move'));
      lane('clips').append(b);
    });

    const bgm = state.tl.tracks.bgm;
    const bl = lane('bgm');
    if (bgm) {
      bl.append(h('div', { class: 'blk bgm', style: { width: `${state.total * pps}px` } }, h('span', { class: 'lbl', text: `${bgm.file === 'auto-lofi' ? 'Lo-fi tự tạo' : bgm.file} · âm lượng ${Math.round((bgm.volume ?? 0.16) * 100)}%` })));
      if (bgm.duckUnderVoice !== false) for (const m of mergedCaptionSpans()) bl.append(h('div', { class: 'duck', style: { left: `${m.s * pps}px`, width: `${(m.e - m.s) * pps}px` }, title: 'Nhạc hạ nhỏ khi có người nói' }));
    } else bl.append(h('span', { class: 'muted', style: { padding: '8px 10px', display: 'block' }, text: 'Không dùng nhạc nền' }));

    renderRange();
    $('#playhead').style.left = `${state.T * pps}px`;
  }

  function timedBlock(kind, item, label) {
    const pps = state.pps;
    const sel = state.sel && state.sel.kind === kind && state.sel.id === item.id;
    const b = h('div', {
      class: `blk ${kind === 'text' ? 'text' : ''} ${sel ? 'sel' : ''} ${state.warn[`${kind}:${item.id}`] ? 'warn' : ''}`,
      style: { left: `${item.start * pps}px`, width: `${Math.max(8, (item.end - item.start) * pps - 1)}px` },
      title: label,
      'data-id': item.id,
      'data-kind': kind,
    }, h('span', { class: 'lbl', text: label }), h('i', { class: 'h l' }), h('i', { class: 'h r' }));
    b.addEventListener('mousedown', (e) => startTimedDrag(e, kind, item.id, e.target.classList.contains('l') ? 'l' : e.target.classList.contains('r') ? 'r' : 'move'));
    if (kind !== 'graphic') b.addEventListener('dblclick', () => inlineEdit(kind, item.id, b));
    return b;
  }

  const snapFrame = (t) => Math.round(t * fpsOf()) / fpsOf();
  const MIN_DUR = 0.2;

  function startTimedDrag(e, kind, id, mode) {
    if (e.button !== 0) return;
    e.preventDefault();
    select(kind, id);
    const it0 = clone(findItem(kind, id));
    const x0 = e.clientX;
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientX - x0) < 3) return;
      moved = true;
      const dx = (ev.clientX - x0) / state.pps;
      let s = it0.start;
      let en = it0.end;
      if (mode === 'move') {
        const d = en - s;
        s = clamp(snapFrame(it0.start + dx), 0, Math.max(0, state.total - d));
        en = s + d;
      } else if (mode === 'l') s = clamp(snapFrame(it0.start + dx), 0, it0.end - MIN_DUR);
      else en = clamp(snapFrame(it0.end + dx), it0.start + MIN_DUR, state.total);
      mutate((tl) => {
        const it = findItem(kind, id, tl);
        it.start = r3(s);
        it.end = r3(en);
      }, `drag-${id}`, { props: false });
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (moved) renderProps();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  function startClipDrag(e, id, mode) {
    if (e.button !== 0) return;
    e.preventDefault();
    select('clip', id);
    const idx = state.tl.tracks.clips.findIndex((c) => c.id === id);
    const c = state.tl.tracks.clips[idx];
    const sp = state.spans[idx];
    const srcDur = state.info.media.main?.durationSec || Infinity;
    const x0 = e.clientX;
    const blk = e.currentTarget;
    let moved = false;
    let marker = null;
    let dropIndex = idx;
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientX - x0) < 4) return;
      moved = true;
      const dx = (ev.clientX - x0) / state.pps;
      if (mode === 'r') {
        const out = clamp(c.out + dx, c.in + 0.1, srcDur);
        blk.style.width = `${Math.max(8, (out - c.in) * state.pps - 1)}px`;
        setStatus(`Cắt cuối câu: ${fmt(out)} trên file gốc`);
      } else if (mode === 'l') {
        const inn = clamp(c.in + dx, 0, c.out - 0.1);
        blk.style.width = `${Math.max(8, (c.out - inn) * state.pps - 1)}px`;
        setStatus(`Cắt đầu câu: ${fmt(inn)} trên file gốc`);
      } else {
        blk.style.opacity = '0.6';
        blk.style.transform = `translateX(${ev.clientX - x0}px)`;
        const tx = sp.start + sp.dur / 2 + dx;
        dropIndex = state.spans.filter((s, i) => i !== idx && s.start + s.dur / 2 < tx).length;
        const others = state.spans.filter((s, i) => i !== idx);
        const at = dropIndex >= others.length ? (others.length ? others[others.length - 1].start + others[others.length - 1].dur : 0) : others[dropIndex].start;
        marker ||= h('div', { class: 'ghost-marker' });
        marker.style.left = `${at * state.pps}px`;
        if (!marker.parentNode) $('#tlInner').append(marker);
      }
    };
    const up = async (ev) => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      marker?.remove();
      if (!moved) {
        const rect = $('#tlInner').getBoundingClientRect();
        seek((ev.clientX - rect.left) / state.pps);
        return;
      }
      const dx = (ev.clientX - x0) / state.pps;
      if (mode === 'r') await serverOps([{ type: 'trim-clip', id, out: r3(clamp(c.out + dx, c.in + 0.1, srcDur)) }]);
      else if (mode === 'l') await serverOps([{ type: 'trim-clip', id, in: r3(clamp(c.in + dx, 0, c.out - 0.1)) }]);
      else if (dropIndex !== idx) await serverOps([{ type: 'move-clip', id, to: dropIndex }]);
      else renderTimeline();
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  function inlineEdit(kind, id, blockEl) {
    const it = findItem(kind, id);
    if (!it) return;
    const r = blockEl.getBoundingClientRect();
    const ta = h('textarea', { class: 'inline-edit', style: { left: `${Math.max(8, r.left)}px`, top: `${Math.max(8, r.top - 6)}px`, width: `${Math.max(240, r.width)}px` } });
    ta.value = it.text;
    document.body.append(ta);
    ta.focus();
    ta.select();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      const v = ta.value;
      ta.remove();
      if (ok && v.trim() && v !== it.text) mutate((tl) => (findItem(kind, id, tl).text = v), `text-${id}`);
    };
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        finish(true);
      } else if (e.key === 'Escape') finish(false);
      e.stopPropagation();
    });
    ta.addEventListener('blur', () => finish(true));
  }

  // thước: bấm = tua, kéo = chọn một đoạn để xuất
  function startRulerDrag(e) {
    e.preventDefault();
    const inner = $('#tlInner');
    const xOf = (ev) => (ev.clientX - inner.getBoundingClientRect().left) / state.pps;
    const t0 = clamp(xOf(e), 0, state.total);
    let moved = false;
    const move = (ev) => {
      const t = clamp(xOf(ev), 0, state.total);
      if (!moved && Math.abs(t - t0) * state.pps < 5) return;
      moved = true;
      state.range = { a: r3(Math.min(t0, t)), b: r3(Math.max(t0, t)) };
      renderRange();
      updateButtons();
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      if (!moved) seek(t0);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }
  function renderRange() {
    const box = $('#rangeBox');
    const r = state.range;
    box.hidden = !r;
    $('#btnClearRange').hidden = !r;
    $('#rangeLabel').textContent = r ? `Đoạn chọn: ${fmt(r.a)} - ${fmt(r.b)} (${r3(r.b - r.a)}s)` : 'Kéo trên thước thời gian để chọn một đoạn cần xuất riêng';
    if (r) {
      box.style.left = `${r.a * state.pps}px`;
      box.style.width = `${(r.b - r.a) * state.pps}px`;
    }
  }
  function setZoom(pps) {
    state.pps = clamp(pps, 8, 600);
    renderTimeline();
    renderFrame(true);
  }
  function zoomFit() {
    setZoom(Math.max(10, ($('#tlScroll').clientWidth - 140) / Math.max(1, state.total)));
  }

  // ---------------------------------------------------------------------------------------------
  // Bảng thuộc tính
  // ---------------------------------------------------------------------------------------------
  const row = (label, ...ctrls) => h('div', { class: 'row' }, h('span', { class: 'lab', text: label }), h('div', { class: 'val' }, ...ctrls));
  function numInput(value, { min, max, step = 0.05 }, onChange) {
    const i = h('input', { type: 'number', min, max, step, value: String(r3(value)) });
    i.addEventListener('change', () => {
      const v = Number(i.value);
      if (Number.isFinite(v)) onChange(v);
    });
    return i;
  }
  function slider(value, { min, max, step }, onInput, show) {
    const out = h('span', { class: 'muted', text: show(value) });
    const s = h('input', { type: 'range', min, max, step, value: String(value) });
    s.addEventListener('input', () => {
      out.textContent = show(Number(s.value));
      onInput(Number(s.value));
    });
    return h('div', { class: 'val' }, s, out);
  }
  function select_(options, value, onChange) {
    const s = h('select');
    for (const [v, label] of options) s.append(h('option', { value: v, text: label, selected: v === value }));
    s.addEventListener('change', () => onChange(s.value));
    return s;
  }

  function renderProps() {
    const box = $('#props');
    box.replaceChildren();
    const it = selItem();
    const kind = state.sel?.kind;
    const sections = [];

    if (!it) {
      sections.push(h('section', {}, h('h3', { text: 'Chưa chọn phần nào' }), h('p', { class: 'note', text: 'Bấm vào một câu, dòng phụ đề, chữ trên màn hình hoặc đồ họa ở timeline để sửa. Bấm đúp vào chữ để gõ lại ngay. Kéo chữ trên khung xem trước để đổi vị trí.' })));
    } else if (kind === 'clip') sections.push(clipSection(it));
    else if (kind === 'caption' || kind === 'text') sections.push(textSection(kind, it));
    else if (kind === 'graphic') sections.push(graphicSection(it));

    sections.push(captionStyleSection(), bgmSection(), logoSection());
    box.append(...sections);
  }

  function warnBlock(kind, id) {
    const w = state.warn[`${kind}:${id}`];
    return w ? h('div', { class: 'warnbox' }, w.map((m) => h('div', { text: m }))) : null;
  }

  function clipSection(c) {
    const idx = state.tl.tracks.clips.findIndex((x) => x.id === c.id);
    const sp = state.spans[idx];
    const srcDur = state.info.media.main?.durationSec;
    return h('section', {},
      h('h3', { text: `Câu ${idx + 1}` }),
      row('Tên câu', (() => {
        const i = h('input', { type: 'text', value: c.label || '' });
        i.addEventListener('input', () => mutate((tl) => (findItem('clip', c.id, tl).label = i.value), `label-${c.id}`, { props: false }));
        return i;
      })()),
      h('p', { class: 'note', text: `Trên video: ${fmt(sp.start)} - ${fmt(sp.start + sp.dur)} (${r3(sp.dur)}s)` }),
      row('Lấy từ file gốc', h('div', { class: 'pair' },
        numInput(c.in, { min: 0, max: srcDur, step: 0.05 }, (v) => serverOps([{ type: 'trim-clip', id: c.id, in: v }])),
        numInput(c.out, { min: 0, max: srcDur, step: 0.05 }, (v) => serverOps([{ type: 'trim-clip', id: c.id, out: v }])))),
      h('p', { class: 'note', text: `Giây bắt đầu / kết thúc trên file gốc${srcDur ? ` (file dài ${r3(srcDur)}s)` : ''}. Hoặc kéo hai mép của câu trên timeline.` }),
      h('button', { class: 'danger', text: 'Xoá câu này', onclick: () => deleteSelected('clip', c.id) })
    );
  }

  function textSection(kind, it) {
    const isText = kind === 'text';
    const total = state.total;
    const acc = accent();
    const ta = h('textarea', { rows: 3 });
    ta.value = it.text;
    ta.addEventListener('input', () => mutate((tl) => (findItem(kind, it.id, tl).text = ta.value), `text-${it.id}`, { props: false }));
    const kids = [
      h('h3', { text: isText ? `Chữ trên màn hình (${it.id})` : `Phụ đề ${it.id}` }),
      warnBlock(kind, it.id),
    ];
    if (isText) kids.push(row('Loại', select_(Object.entries(ROLE_LABEL), it.role, (v) => mutate((tl) => (findItem('text', it.id, tl).role = v), null))));
    kids.push(row('Nội dung', ta));
    kids.push(row('Bắt đầu / kết thúc', h('div', { class: 'pair' },
      numInput(it.start, { min: 0, max: total, step: 0.05 }, (v) => mutate((tl) => (findItem(kind, it.id, tl).start = r3(clamp(v, 0, it.end - MIN_DUR))), null)),
      numInput(it.end, { min: 0, max: total, step: 0.05 }, (v) => mutate((tl) => (findItem(kind, it.id, tl).end = r3(clamp(v, it.start + MIN_DUR, total))), null)))));
    if (isText) {
      kids.push(row('Vị trí', select_(Object.entries(POS_LABEL), it.position || 'upper', (v) => mutate((tl) => {
        const t = findItem('text', it.id, tl);
        t.position = v;
        delete t.y;
      }, null))));
      kids.push(row('Vị trí dọc', slider(Math.round(textY(it) * 100), { min: 3, max: 97, step: 1 }, (v) => mutate((tl) => (findItem('text', it.id, tl).y = r3(v / 100)), `y-${it.id}`, { props: false }), (v) => `${v}% từ trên xuống`)));
      kids.push(row('Cỡ chữ', slider(it.scale || 1, { min: 0.6, max: 1.6, step: 0.05 }, (v) => mutate((tl) => {
        const t = findItem('text', it.id, tl);
        if (Math.abs(v - 1) < 0.02) delete t.scale;
        else t.scale = r3(v);
      }, `scale-${it.id}`, { props: false }), (v) => `${Math.round(v * 100)}%`)));
      const cur = it.color ? (it.color.toUpperCase() === '#FFFFFF' ? 'white' : 'accent') : 'default';
      const radio = (value, label) => h('label', {}, h('input', { type: 'radio', name: 'tcolor', value, checked: cur === value, onchange: () => mutate((tl) => {
        const t = findItem('text', it.id, tl);
        if (value === 'default') delete t.color;
        else t.color = value === 'white' ? '#FFFFFF' : acc;
      }, null) }), label);
      kids.push(row('Màu', h('div', { class: 'radios' }, radio('default', 'Mặc định'), radio('accent', 'Màu thương hiệu'), radio('white', 'Trắng'))));
    } else {
      kids.push(h('p', { class: 'note', text: 'Vị trí và cỡ phụ đề đổi chung cho cả video ở mục "Phụ đề chung" bên dưới, hoặc kéo chữ trên khung xem trước.' }));
    }
    kids.push(h('button', { class: 'danger', text: isText ? 'Xoá chữ này' : 'Xoá dòng phụ đề', onclick: () => deleteSelected(kind, it.id) }));
    return h('section', {}, ...kids);
  }

  function graphicSection(g) {
    return h('section', {},
      h('h3', { text: `Đồ họa ${g.id}` }),
      h('p', { class: 'note', text: `${g.preset || 'Đồ họa'} · ${fmt(g.start)} - ${fmt(g.end)} · ${g.file || '(chưa có file)'}` }),
      h('p', { class: 'note', text: 'Kéo trên timeline để đổi thời điểm. Đồ họa nền trong suốt (.mov) chỉ hiện khi xuất video.' }),
      h('button', { class: 'danger', text: 'Xoá đồ họa', onclick: () => deleteSelected('graphic', g.id) })
    );
  }

  function captionStyleSection() {
    const st = state.tl.style || {};
    return h('section', {},
      h('h3', { text: 'Phụ đề chung' }),
      row('Vị trí dọc', slider(Math.round(captionY() * 100), { min: 30, max: 95, step: 1 }, (v) => mutate((tl) => ((tl.style ||= {}).captionY = r3(v / 100)), 'caption-y', { props: false }), (v) => `${v}% từ trên xuống`)),
      row('Cỡ chữ', slider(st.captionScale || 1, { min: 0.6, max: 1.6, step: 0.05 }, (v) => mutate((tl) => ((tl.style ||= {}).captionScale = r3(v)), 'caption-scale', { props: false }), (v) => `${Math.round(v * 100)}%`)),
      st.source ? h('p', { class: 'note', text: `Phong cách đang áp dụng: ${st.source}` }) : null
    );
  }

  function bgmSection() {
    const b = state.tl.tracks.bgm;
    const files = state.info.audioFiles.slice();
    if (b && b.file && b.file !== 'auto-lofi' && !files.includes(b.file)) files.push(b.file);
    const opts = [['auto-lofi', 'Lo-fi tự tạo'], ['none', 'Không dùng nhạc'], ...files.map((f) => [f, f])];
    const cur = b ? b.file : 'none';
    const kids = [
      h('h3', { text: 'Nhạc nền' }),
      row('Bản nhạc', select_(opts, cur, (v) => mutate((tl) => {
        if (v === 'none') tl.tracks.bgm = null;
        else if (tl.tracks.bgm) tl.tracks.bgm.file = v;
        else tl.tracks.bgm = { file: v, volume: 0.16, duckUnderVoice: true, duckVolume: 0.05, fadeInSec: 0.6, fadeOutSec: 1.5 };
      }, null))),
    ];
    if (b) {
      kids.push(
        row('Âm lượng', slider(b.volume ?? 0.16, { min: 0, max: 0.5, step: 0.01 }, (v) => mutate((tl) => (tl.tracks.bgm.volume = r3(v)), 'bgm-vol', { props: false }), (v) => `${Math.round(v * 100)}%`)),
        row('Hạ nhạc khi nói', h('div', { class: 'val' }, h('input', { type: 'checkbox', checked: b.duckUnderVoice !== false, onchange: (e) => mutate((tl) => (tl.tracks.bgm.duckUnderVoice = e.target.checked), null) }))),
        b.duckUnderVoice !== false ? row('Mức khi nói', slider(b.duckVolume ?? 0.05, { min: 0, max: 0.2, step: 0.01 }, (v) => mutate((tl) => (tl.tracks.bgm.duckVolume = r3(v)), 'bgm-duck', { props: false }), (v) => `${Math.round(v * 100)}%`)) : null,
        row('Nhạc nhỏ dần cuối', numInput(b.fadeOutSec ?? 1.5, { min: 0, max: 10, step: 0.1 }, (v) => mutate((tl) => (tl.tracks.bgm.fadeOutSec = r3(clamp(v, 0, 10))), null)))
      );
    }
    return h('section', {}, ...kids);
  }

  function logoSection() {
    if (!state.tl.brand?.logo) return h('section', {}, h('h3', { text: 'Logo' }), h('p', { class: 'note', text: 'Video này chưa có logo (điền file logo trong company/BRAND.md rồi tạo lại timeline).' }));
    const enabled = state.tl.tracks.logo?.enabled !== false;
    return h('section', {},
      h('h3', { text: 'Logo' }),
      row('Hiện logo', h('div', { class: 'val' }, h('input', { type: 'checkbox', checked: enabled, onchange: (e) => mutate((tl) => ((tl.tracks.logo ||= { start: 0, end: null }).enabled = e.target.checked), null) }))),
      row('Vị trí', select_([['top-right', 'Góc trên bên phải'], ['top-left', 'Góc trên bên trái']], state.tl.brand.logoPosition || 'top-right', (v) => mutate((tl) => (tl.brand.logoPosition = v), null)))
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Thao tác: xoá, thêm
  // ---------------------------------------------------------------------------------------------
  async function deleteSelected(kind, id) {
    if (kind === 'clip') {
      if (state.tl.tracks.clips.length <= 1) return setStatus('Không thể xoá câu cuối cùng.', { error: true });
      const ok = await serverOps([{ type: 'remove-clip', id }]);
      if (ok) state.sel = null;
      return renderAll();
    }
    mutate((tl) => {
      const list = listFor(tl, kind);
      list.splice(list.findIndex((x) => x.id === id), 1);
    }, null);
    state.sel = null;
    renderAll();
  }
  function nextId(prefix, list) {
    let n = list.length + 1;
    while (list.some((x) => x.id === `${prefix}${String(n).padStart(2, '0')}`)) n++;
    return `${prefix}${String(n).padStart(2, '0')}`;
  }
  function addText() {
    const start = r3(Math.min(state.T, Math.max(0, state.total - 1)));
    const end = r3(Math.min(state.total, start + 3));
    const id = nextId('t-', state.tl.tracks.texts);
    mutate((tl) => tl.tracks.texts.push({ id, role: 'keyword', start, end, text: 'Chữ mới', position: 'upper' }), null);
    select('text', id);
    setTimeout(() => $('#props textarea')?.select(), 0);
  }
  function addCaption() {
    const start = r3(Math.min(state.T, Math.max(0, state.total - 1)));
    const end = r3(Math.min(state.total, start + 2));
    const id = nextId('s', state.tl.tracks.captions);
    mutate((tl) => tl.tracks.captions.push({ id, start, end, text: 'Phụ đề mới' }), null);
    select('caption', id);
    setTimeout(() => $('#props textarea')?.select(), 0);
  }

  // ---------------------------------------------------------------------------------------------
  // Thanh trạng thái, hộp thoại, xuất, CapCut, học phong cách
  // ---------------------------------------------------------------------------------------------
  function setStatus(text, { error = false, progress = null, action = null } = {}) {
    $('#statusbar').classList.toggle('error', error);
    $('#statusText').textContent = text;
    const pr = $('#progress');
    pr.hidden = progress === null;
    if (progress !== null) $('#progBar').style.width = `${Math.round(progress * 100)}%`;
    const a = $('#statusAction');
    a.hidden = !action;
    a.onclick = action ? action.onclick : null;
    if (action) a.textContent = action.label;
  }
  function modal(build) {
    const m = $('#modal');
    const card = $('#modalCard');
    card.replaceChildren();
    const close = () => (m.hidden = true);
    build(card, close);
    m.hidden = false;
    return close;
  }
  function confirmBox(title, text, okLabel) {
    return new Promise((resolve) => {
      modal((card, close) => {
        card.append(
          h('h3', { text: title }),
          h('p', { text }),
          h('div', { class: 'actions' },
            h('button', { text: 'Huỷ', onclick: () => (close(), resolve(false)) }),
            h('button', { class: 'primary', text: okLabel, onclick: () => (close(), resolve(true)) }))
        );
      });
    });
  }

  function updateButtons() {
    const busy = state.job && state.job.status === 'running';
    $('#btnExport').disabled = busy;
    $('#btnExportRange').disabled = busy || !state.range || state.range.b - state.range.a < 0.2;
    $('#btnCapcut').disabled = busy;
    $('#btnUndo').disabled = !state.undo.length;
    $('#btnRedo').disabled = !state.redo.length;
  }

  async function pollJob(jobId, label, onDone) {
    state.job = { id: jobId, status: 'running' };
    updateButtons();
    for (;;) {
      const j = await api(`/api/jobs/${jobId}`);
      if (!j.ok) {
        state.job = null;
        updateButtons();
        return setStatus(j.error || 'Mất liên lạc với tiến trình.', { error: true });
      }
      if (j.status === 'running') {
        setStatus(`${j.stage || label}...`, { progress: j.progress || 0 });
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      state.job = j;
      updateButtons();
      if (j.status === 'error') return setStatus(`Lỗi: ${j.error}`, { error: true });
      return onDone(j);
    }
  }
  async function runExport(range) {
    if (!(await save({ quiet: true }))) return setStatus('Chưa lưu được nên chưa xuất. Sửa lỗi ở trên rồi thử lại.', { error: true });
    let body = range ? { range: { start: range.a, end: range.b } } : {};
    let j = await api('/api/render', { method: 'POST', body });
    if (j.httpStatus === 409 && j.needApproval) {
      if (!(await confirmBox('Bản này chưa được duyệt', j.error, 'Vẫn xuất'))) return;
      body = { ...body, approve: true };
      j = await api('/api/render', { method: 'POST', body });
    }
    if (!j.ok) return setStatus(j.error || 'Không bắt đầu xuất được.', { error: true });
    pollJob(j.jobId, range ? 'Đang xuất đoạn' : 'Đang xuất video', (done) => {
      const r = done.result;
      setStatus(range ? `Đã xuất đoạn: ${r.output} (${r3(r.durationSec)}s)` : `Đã xuất video + dự án CapCut: ${r.output}`, {
        action: { label: 'Mở thư mục', onclick: () => api('/api/open-folder', { method: 'POST', body: { path: r.folder } }) },
      });
    });
  }
  async function installCapCut() {
    const info = await api('/api/info');
    if (!info.capcutProject) return setStatus('Chưa có dự án CapCut: bấm "Xuất video" trước.', { error: true });
    if (info.capcutOpen) return setStatus('CapCut đang mở. Tắt hẳn CapCut rồi bấm lại.', { error: true });
    if (!(await confirmBox('Cài vào CapCut', 'Hãy chắc chắn CapCut đã được tắt hẳn. Bản dự án cũ trùng tên (nếu có) sẽ được sao lưu trước khi ghi.', 'Cài vào CapCut'))) return;
    const j = await api('/api/install-capcut', { method: 'POST', body: { confirm: true } });
    if (!j.ok) return setStatus(j.error, { error: true });
    setStatus(`Đã cài vào CapCut: ${j.installedCapCutDir}${j.backupDir ? ' (đã sao lưu bản cũ)' : ''}`);
  }

  function learnStyleDialog() {
    modal((card, close) => {
      const url = h('input', { type: 'text', placeholder: 'Dán link video mẫu (TikTok, YouTube, Facebook...)' });
      const file = h('input', { type: 'text', placeholder: 'hoặc tên file video mẫu đã chép vào thư mục video' });
      const result = h('div', {});
      const go = h('button', { class: 'primary', text: 'Phân tích' });
      const note = state.info.ytDlp
        ? 'Chỉ đo cách dựng (nhịp cắt, vị trí chữ, âm lượng). Không lấy nội dung hay thương hiệu của video mẫu.'
        : 'Máy chưa có yt-dlp nên không tải được từ link: hãy tự tải video mẫu về, chép vào thư mục của video này rồi nhập tên file ở ô thứ hai.';
      card.append(
        h('h3', { text: 'Học phong cách từ video mẫu' }),
        h('p', { class: 'note', text: note }),
        h('div', { class: 'row stack' }, url), h('div', { class: 'row stack' }, file), result,
        h('div', { class: 'actions' }, h('button', { text: 'Đóng', onclick: close }), go)
      );
      go.onclick = async () => {
        const body = url.value.trim() ? { url: url.value.trim() } : file.value.trim() ? { file: file.value.trim() } : null;
        if (!body) return (result.textContent = 'Nhập link hoặc tên file.');
        go.disabled = true;
        result.textContent = 'Đang phân tích...';
        const j = await api('/api/learn-style', { method: 'POST', body });
        if (!j.ok) {
          go.disabled = false;
          return (result.textContent = j.error);
        }
        for (;;) {
          const s = await api(`/api/jobs/${j.jobId}`);
          if (s.status === 'running') {
            result.textContent = `${s.stage}...`;
            await new Promise((r) => setTimeout(r, 800));
            continue;
          }
          go.disabled = false;
          if (s.status === 'error') return (result.textContent = `Lỗi: ${s.error}`);
          return showStyleResult(result, s.result.style, close);
        }
      };
    });
  }
  function showStyleResult(box, style, close) {
    const a = style.apply || {};
    const lines = [
      `Số cảnh: ${style.scenes.count}, trung bình ${style.scenes.avgSec}s mỗi cảnh (${style.scenes.cutsPer10s} lần cắt mỗi 10 giây, nhịp ${style.pacing.label}).`,
      style.textZone ? `Vùng chữ quanh ${Math.round(style.textZone.centerY * 100)}% chiều cao khung (độ tin cậy ${style.textZone.confidence}).` : 'Không thấy vùng chữ nổi bật.',
      style.audio.present ? `Âm lượng ${style.audio.integratedLufs ?? '?'} LUFS; nhạc nền: ${style.audio.backgroundMusic} (phỏng đoán).` : 'Video mẫu không có tiếng.',
    ];
    const willApply = [];
    if (a.captionY !== undefined) willApply.push(`phụ đề ở ${Math.round(a.captionY * 100)}% chiều cao, cỡ ${Math.round((a.captionScale || 1) * 100)}%`);
    if (a.hookPosition) willApply.push(`hook ở vị trí "${POS_LABEL[a.hookPosition]}"`);
    box.replaceChildren(
      h('ul', {}, lines.map((l) => h('li', { text: l }))),
      h('p', { class: 'note', text: willApply.length ? `Sẽ áp vào video này: ${willApply.join('; ')}.` : 'Độ tin cậy vùng chữ chưa đủ nên chưa có gì để áp vào vị trí chữ. Nhịp cắt được ghi vào STYLE.md để dùng lần dựng sau.' }),
      willApply.length
        ? h('div', { class: 'actions' }, h('button', { class: 'primary', text: 'Áp vào video này', onclick: () => {
          mutate((tl) => {
            tl.style = { ...(tl.style || {}), source: 'học từ video mẫu' };
            if (a.captionY !== undefined) tl.style.captionY = a.captionY;
            if (a.captionScale !== undefined) tl.style.captionScale = a.captionScale;
            if (a.hookPosition) for (const t of tl.tracks.texts) if (t.role === 'hook') {
              t.position = a.hookPosition;
              delete t.y;
            }
          }, null);
          close();
          setStatus('Đã áp phong cách (bấm Hoàn tác để quay lại).');
        } }))
        : null
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Khởi động + sự kiện
  // ---------------------------------------------------------------------------------------------
  function renderAll() {
    refresh({ props: true });
  }

  function bindEvents() {
    $('#btnSave').onclick = () => save();
    $('#btnUndo').onclick = undo;
    $('#btnRedo').onclick = redo;
    $('#btnPlay').onclick = () => (state.playing ? pause() : play());
    $('#btnExport').onclick = () => runExport(null);
    $('#btnExportRange').onclick = () => state.range && runExport(state.range);
    $('#btnCapcut').onclick = installCapCut;
    $('#btnStyle').onclick = learnStyleDialog;
    $('#btnQuit').onclick = async () => {
      if (!(await confirmBox('Tắt trình sửa?', 'Máy chủ của trình sửa sẽ dừng. Muốn mở lại hãy chạy lại lệnh open-editor. Thay đổi chưa lưu sẽ được lưu trước.', 'Tắt'))) return;
      await save({ quiet: true });
      await api('/api/shutdown', { method: 'POST', body: {} });
      document.body.innerHTML = '<p style="padding:24px">Trình sửa đã tắt. Có thể đóng tab này.</p>';
    };
    $('#btnAddText').onclick = addText;
    $('#btnAddCaption').onclick = addCaption;
    $('#zoomIn').onclick = () => setZoom(state.pps * 1.35);
    $('#zoomOut').onclick = () => setZoom(state.pps / 1.35);
    $('#zoomFit').onclick = zoomFit;
    $('#btnClearRange').onclick = () => {
      state.range = null;
      renderRange();
      updateButtons();
    };
    $('#safeSel').onchange = (e) => {
      state.safe = e.target.value;
      state.warn = computeWarnings();
      renderSafe();
      renderTimeline();
      renderProps();
      updateBadge();
      state.ovKey = '';
      renderFrame(true);
    };
    $('#ruler').addEventListener('mousedown', startRulerDrag);
    for (const ln of document.querySelectorAll('.lane')) {
      ln.addEventListener('mousedown', (e) => {
        if (e.target !== ln) return;
        const rect = $('#tlInner').getBoundingClientRect();
        select(null);
        seek((e.clientX - rect.left) / state.pps);
      });
    }
    $('#tlScroll').addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom(state.pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    }, { passive: false });
    window.addEventListener('resize', () => {
      layoutStage();
      renderTimeline();
    });
    window.addEventListener('beforeunload', (e) => {
      if (state.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    window.addEventListener('keydown', onKey, true);
    vid.addEventListener('error', () => {
      const m = $('#stageMsg');
      m.hidden = false;
      m.textContent = 'Trình duyệt không phát được file video gốc này (định dạng lạ?). Vẫn sửa, lưu và xuất bình thường; chỉ phần xem trước bị hạn chế.';
    });
  }

  function onKey(e) {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      return save();
    }
    if (typing) {
      const textual = tag !== 'input' || ['text', 'number', 'search'].includes(e.target.type);
      if (textual) return; // ô gõ chữ: giữ phím tắt mặc định của trình duyệt
      if (!(mod && ['z', 'y'].includes(e.key.toLowerCase()))) return;
    }
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      return e.shiftKey ? redo() : undo();
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      return redo();
    }
    if (e.key === ' ') {
      e.preventDefault();
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
      return state.playing ? pause() : play();
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.sel) {
      e.preventDefault();
      return deleteSelected(state.sel.kind, state.sel.id);
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const d = (e.shiftKey ? 1 : 1 / fpsOf()) * (e.key === 'ArrowLeft' ? -1 : 1);
      if (state.playing) pause();
      return seek(state.T + d);
    }
  }

  async function init() {
    updatePlayButton();
    const [tlRes, info] = await Promise.all([fetch('/api/timeline'), api('/api/info')]);
    if (!tlRes.ok || !info.ok) {
      $('#saveState').textContent = 'Không đọc được timeline.json';
      return setStatus('Không đọc được timeline.json: ' + (info.error || tlRes.status), { error: true });
    }
    state.tl = await tlRes.json();
    state.info = info;
    $('#title').textContent = info.slug;
    document.title = `Trình sửa video: ${info.slug}`;
    if (info.media.main?.url) vid.src = info.media.main.url;
    else {
      $('#stageMsg').hidden = false;
      $('#stageMsg').textContent = `Không thấy file video gốc: ${info.media.main?.file || state.tl.sources.main}`;
    }
    bindEvents();
    layoutStage();
    new ResizeObserver(() => {
      layoutStage();
      renderFrame(true);
    }).observe($('#stageWrap'));
    state.dirty = false;
    refresh({ props: true });
    zoomFit();
    setSaveState();
    syncBgm(false);
    bgmEl.volume = 0;
    setStatus(`Đã mở ${info.timelinePath}`);
    window.__editor = { state, api, mutate, serverOps, seek, play, pause, computeWarnings, save };
  }
  init();
})();
