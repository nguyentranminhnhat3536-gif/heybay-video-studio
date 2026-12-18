/* CapCut Studio AI v9.8 — Clean-Room CapCut Desktop NLE + Neural TTS + Karaoke + Craft Anything Verified */
const state = {
  config: null,
  projects: [],
  project: null,
  selectedSceneIdx: 0,
  selectedLayer: 'headline',
  selectedOverlayId: null,
  inspectorOpen: true,
  inspectorMode: 'clip', // 'clip' | 'project'
  leftCollapsed: false,
  activeInspTab: 'content',
  toolMode: 'select', // 'select' (A) | 'razor' (B)
  playheadSec: 0,
  isPlaying: false,
  rafId: null,
  lastTickMs: 0,
  pxPerSec: 18,
  canvasZoom: 'fit',
  saveTimer: null,
  chatBusy: false,
  muteVoice: false,
  muteBgm: false,
  hiddenTracks: { fx: false, titles: false, subs: false },
  lockedTracks: { fx: false, titles: false, subs: false, scenes: false },
  undoStack: [],
  redoStack: [],
  inlineEditTarget: null,
  inlineOverlayId: null,
  dragSceneFromIdx: null,
  micRecorder: null,
  micChunks: [],
  micStartMs: 0,
  micTimerId: null,
};

const $ = (id) => document.getElementById(id);

async function api(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

function fmtTime(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const m = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${rem}`;
}

function fmtSmpte(sec, fps = 30) {
  const s = Math.max(0, Number(sec) || 0);
  const totalFrames = Math.round(s * fps);
  const ff = totalFrames % fps;
  const totalSecs = Math.floor(totalFrames / fps);
  const ss = totalSecs % 60;
  const mm = Math.floor(totalSecs / 60) % 60;
  const hh = Math.floor(totalSecs / 3600);
  return [hh, mm, ss, ff].map((n) => String(n).padStart(2, '0')).join(':');
}

function escapeText(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  return escapeText(str).replace(/"/g, '&quot;');
}

function buildColorFilterCss(adj = {}) {
  const parts = [];
  const f = adj.filter || 'none';
  if (f === 'clear') parts.push('contrast(1.08) saturate(1.14) brightness(1.03)');
  else if (f === 'cinema') parts.push('contrast(1.15) saturate(0.92) sepia(0.14) hue-rotate(-8deg)');
  else if (f === 'warm') parts.push('sepia(0.22) saturate(1.18) brightness(1.03)');
  else if (f === 'vivid') parts.push('saturate(1.38) contrast(1.08)');
  else if (f === 'mono') parts.push('grayscale(1) contrast(1.15)');

  const br = Number(adj.brightness || 0);
  const ct = Number(adj.contrast || 0);
  const sat = Number(adj.saturation || 0);
  const tmp = Number(adj.temp || 0);
  if (br !== 0) parts.push(`brightness(${(1 + br / 100).toFixed(2)})`);
  if (ct !== 0) parts.push(`contrast(${(1 + ct / 100).toFixed(2)})`);
  if (sat !== 0) parts.push(`saturate(${Math.max(0, 1 + sat / 100).toFixed(2)})`);
  if (tmp !== 0) parts.push(`hue-rotate(${(tmp * 0.35).toFixed(1)}deg)`);
  return parts.length ? parts.join(' ') : 'none';
}

// --- UNDO / REDO HISTORY STACK (CTRL+Z / CTRL+Y) ---
function pushUndoSnapshot() {
  if (!state.project) return;
  const snap = JSON.stringify(state.project);
  if (state.undoStack.length && state.undoStack[state.undoStack.length - 1] === snap) return;
  state.undoStack.push(snap);
  if (state.undoStack.length > 50) state.undoStack.shift();
  state.redoStack = [];
  updateUndoRedoButtons();
}

function updateUndoRedoButtons() {
  const canUndo = state.undoStack.length > 0;
  const canRedo = state.redoStack.length > 0;
  if ($('btn-top-undo')) $('btn-top-undo').disabled = !canUndo;
  if ($('btn-tl-undo')) $('btn-tl-undo').disabled = !canUndo;
  if ($('btn-top-redo')) $('btn-top-redo').disabled = !canRedo;
  if ($('btn-tl-redo')) $('btn-tl-redo').disabled = !canRedo;
}

function performUndo() {
  if (!state.undoStack.length || !state.project) return;
  state.redoStack.push(JSON.stringify(state.project));
  state.project = JSON.parse(state.undoStack.pop());
  if (state.selectedSceneIdx >= state.project.scenes.length) {
    state.selectedSceneIdx = Math.max(0, state.project.scenes.length - 1);
  }
  updateUndoRedoButtons();
  scheduleSave({ skipHistory: true });
}

function performRedo() {
  if (!state.redoStack.length || !state.project) return;
  state.undoStack.push(JSON.stringify(state.project));
  state.project = JSON.parse(state.redoStack.pop());
  if (state.selectedSceneIdx >= state.project.scenes.length) {
    state.selectedSceneIdx = Math.max(0, state.project.scenes.length - 1);
  }
  updateUndoRedoButtons();
  scheduleSave({ skipHistory: true });
}

function recomputeTimings() {
  if (!state.project) return;
  let cursor = 0;
  for (const sc of state.project.scenes) {
    sc.durationSec = Math.max(1.5, Number(sc.durationSec) || 6);
    sc.startSec = Number(cursor.toFixed(3));
    sc.endSec = Number((cursor + sc.durationSec).toFixed(3));
    cursor = sc.endSec;
  }
  state.project.totalDurationSec = Number(cursor.toFixed(3));
}

function setAutosaveLabel(text, saving = false) {
  const el = $('autosave-badge');
  if (!el) return;
  el.textContent = text;
  el.style.color = saving ? '#ffcf33' : '#7a7a85';
}

async function flushSaveNow() {
  if (!state.project) return;
  clearTimeout(state.saveTimer);
  recomputeTimings();
  setAutosaveLabel('● Đang lưu...', true);
  const res = await api(`/api/projects/${encodeURIComponent(state.project.slug)}`, {
    method: 'PUT',
    body: JSON.stringify(state.project),
  });
  state.project = res.project;
  const now = new Date();
  setAutosaveLabel(`✓ Đã lưu ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
}

function scheduleSave({ skipRender = false } = {}) {
  if (!state.project) return;
  recomputeTimings();
  if (!skipRender) renderAll();
  setAutosaveLabel('● Đang lưu...', true);
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(async () => {
    try {
      const res = await api(`/api/projects/${encodeURIComponent(state.project.slug)}`, {
        method: 'PUT',
        body: JSON.stringify(state.project),
      });
      state.project = res.project;
      const now = new Date();
      setAutosaveLabel(`✓ Đã lưu ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    } catch (err) {
      console.error('Autosave failed:', err);
      setAutosaveLabel('⚠ Lỗi lưu', true);
    }
  }, 320);
}

function currentScene() {
  if (!state.project?.scenes?.length) return null;
  if (state.selectedSceneIdx >= state.project.scenes.length) {
    state.selectedSceneIdx = state.project.scenes.length - 1;
  }
  return state.project.scenes[state.selectedSceneIdx];
}

function ensureLayerObj(sc, key) {
  sc.layout = sc.layout || {};
  sc.layout[key] = {
    dx: 0,
    dy: 0,
    scale: 1,
    rotate: 0,
    opacity: 1,
    color: '',
    visible: true,
    ...(sc.layout[key] || {}),
  };
  return sc.layout[key];
}

function ensureAdjustments(p) {
  p.adjustments = {
    filter: 'none',
    brightness: 0,
    contrast: 0,
    saturation: 0,
    temp: 0,
    vignette: 0,
    ...(p.adjustments || {}),
  };
  return p.adjustments;
}

function sceneAtTime(t) {
  if (!state.project?.scenes?.length) return 0;
  for (let i = 0; i < state.project.scenes.length; i++) {
    const sc = state.project.scenes[i];
    if (t >= sc.startSec && t < sc.endSec) return i;
  }
  return state.project.scenes.length - 1;
}

function getDesignDims() {
  const isVert = state.project?.aspect !== '16:9';
  return {
    isVert,
    designW: isVert ? 1080 : 1920,
    designH: isVert ? 1920 : 1080,
  };
}

function syncWorkspaceGridClasses() {
  const ws = $('workspace');
  if (!ws) return;
  ws.classList.toggle('left-hidden', state.leftCollapsed);
  ws.classList.toggle('right-hidden', !state.inspectorOpen);
  $('left-zone')?.classList.toggle('collapsed', state.leftCollapsed);
  $('right-inspector')?.classList.toggle('collapsed', !state.inspectorOpen);
  $('left-resizer')?.classList.toggle('hidden', state.leftCollapsed);
  $('right-resizer')?.classList.toggle('hidden', !state.inspectorOpen);
  $('btn-expand-left').style.display = state.leftCollapsed ? 'inline-flex' : 'none';
}

function updateStageScaler() {
  const inner = $('stage-design-inner');
  const frame = $('stage-frame');
  if (!inner || !frame || !state.project) return;
  const { isVert, designW, designH } = getDesignDims();
  inner.style.width = `${designW}px`;
  inner.style.height = `${designH}px`;
  inner.classList.toggle('is-16x9', !isVert);
  const w = frame.clientWidth || (isVert ? 330 : 640);
  inner.style.transform = `scale(${w / designW})`;
}

// --- TOAST & BACKGROUND JOB POLLING ---
function showToast(title, msg, pct = 10, isError = false) {
  const el = $('job-toast');
  if (!el) return;
  el.style.display = 'block';
  el.style.borderColor = isError ? '#ff303d' : '#00c1cd';
  $('job-title').textContent = title;
  $('job-msg').textContent = msg;
  $('job-pct').textContent = `${Math.round(pct)}%`;
  $('job-bar-fill').style.width = `${Math.max(4, Math.min(100, pct))}%`;
  $('job-bar-fill').style.background = isError ? '#ff303d' : '#00c1cd';
}

function hideToastDelayed(ms = 4200) {
  setTimeout(() => {
    if ($('job-toast')) $('job-toast').style.display = 'none';
  }, ms);
}

async function pollJob(jobId, title, onDone) {
  showToast(title, 'Đang khởi chạy...', 5);
  while (true) {
    await new Promise((r) => setTimeout(r, 850));
    const { job } = await api(`/api/jobs/${jobId}`);
    showToast(title, job.error || job.message || 'Đang xử lý...', job.pct || 10, job.status === 'failed');
    if (job.status === 'done') {
      if (onDone) await onDone(job.result);
      hideToastDelayed(4200);
      return job.result;
    }
    if (job.status === 'failed') {
      hideToastDelayed(7000);
      throw new Error(job.error || 'Job failed');
    }
  }
}

// --- PIXEL-EXACT SVG & CARD HTML PARITY WITH RENDERER.MJS ---
function buildHeroIconSvg(sc) {
  const hay = `${sc.badge || ''} ${sc.headline || ''} ${sc.subtext || ''} ${sc.narration || ''}`.toLowerCase();
  if (/pin|sạc dự phòng|power\s*bank|battery|mah/.test(hay)) {
    return `
      <svg width="260" height="225" viewBox="0 0 310 270" fill="none">
        <rect x="65" y="42" width="150" height="205" rx="26" fill="#0F2948" stroke="#60A5FA" stroke-width="4" />
        <rect x="112" y="24" width="56" height="20" rx="6" fill="#334155" stroke="#94A3B8" stroke-width="2" />
        <path d="M148 92L116 146H142L132 194L168 136H142L148 92Z" fill="#FBBF24" />
        <circle cx="110" cy="218" r="6" fill="#34D399" />
        <circle cx="130" cy="218" r="6" fill="#34D399" />
        <circle cx="150" cy="218" r="6" fill="#34D399" />
        <circle cx="170" cy="218" r="6" fill="#475569" />
        <circle cx="222" cy="84" r="54" fill="rgba(220,38,38,0.95)" stroke="#FECACA" stroke-width="5" />
        <line x1="194" y1="56" x2="250" y2="112" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" />
        <line x1="250" y1="56" x2="194" y2="112" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" />
      </svg>`;
  }
  if (/vneid|sinh trắc|khuôn mặt|face|cccd|sân bay|boarding|máy bay|bay/.test(hay)) {
    return `
      <svg width="260" height="225" viewBox="0 0 310 270" fill="none">
        <rect x="48" y="34" width="176" height="206" rx="26" fill="#0D223C" stroke="#34D399" stroke-width="4" />
        <path d="M84 94V74C84 66 90 60 98 60H118" stroke="#6EE7B7" stroke-width="6" stroke-linecap="round" />
        <path d="M188 94V74C188 66 182 60 174 60H154" stroke="#6EE7B7" stroke-width="6" stroke-linecap="round" />
        <path d="M84 156V176C84 184 90 190 98 190H118" stroke="#6EE7B7" stroke-width="6" stroke-linecap="round" />
        <path d="M188 156V176C188 184 182 190 174 190H154" stroke="#6EE7B7" stroke-width="6" stroke-linecap="round" />
        <circle cx="136" cy="112" r="24" stroke="#93C5FD" stroke-width="5" />
        <path d="M104 166C108 148 122 140 136 140C150 140 164 148 168 166" stroke="#93C5FD" stroke-width="5" stroke-linecap="round" />
        <line x1="78" y1="126" x2="194" y2="126" stroke="#00B884" stroke-width="4" stroke-dasharray="8 6" />
        <circle cx="222" cy="86" r="50" fill="#059669" stroke="#A7F3D0" stroke-width="5" />
        <path d="M198 86L215 103L248 70" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
      </svg>`;
  }
  const ring = sc.badgeTone === 'red' ? '#EF4444' : sc.badgeTone === 'amber' ? '#F59E0B' : '#00B884';
  return `
      <svg width="260" height="225" viewBox="0 0 310 270" fill="none">
        <circle cx="155" cy="135" r="88" fill="#0D223C" stroke="${ring}" stroke-width="6" />
        <circle cx="155" cy="135" r="62" stroke="#93C5FD" stroke-width="3" stroke-dasharray="8 8" />
        <path d="M155 82L170 118H206L176 140L188 176L155 154L122 176L134 140L104 118H140L155 82Z" fill="${ring}" />
      </svg>`;
}

function buildStageCardHtml(sc, brand) {
  const cards = sc.cards || [];
  if (sc.type === 'hero-alert') {
    return `
      <div class="hero-icon-wrap">${buildHeroIconSvg(sc)}</div>
      ${sc.subtext ? `<div class="source-strip">${escapeText(sc.subtext)}</div>` : ''}`;
  }
  if (sc.type === 'compare') {
    return cards
      .map(
        (c, i) => `
      <div class="glass-card card-${escapeAttr(c.tone || (i === 0 ? 'red' : 'green'))}">
        <div class="compare-title">${escapeText(c.title)}</div>
        ${c.tag ? `<div class="compare-tag tag-${escapeAttr(c.tone || 'green')}">${escapeText(c.tag)}</div>` : ''}
        ${c.desc ? `<div class="compare-desc">${escapeText(c.desc)}</div>` : ''}
      </div>`
      )
      .join('');
  }
  if (sc.type === 'meters') {
    const limitBanner = sc.limitLabel
      ? `<div class="limit-banner"><span class="limit-label">${escapeText(sc.limitLabel)}</span><span class="limit-val">${escapeText(sc.limitValue)}</span></div>`
      : '';
    const rows = cards
      .map(
        (c) => `
      <div class="meter-card">
        <div class="meter-top">
          <span class="meter-range">${escapeText(c.title)}</span>
          <span class="meter-status st-${escapeAttr(c.tone || 'green')}">${escapeText(c.tag || '')}</span>
        </div>
        <div class="bar-track"><div class="bar-fill fill-${escapeAttr(c.tone || 'green')}" style="width:${Math.min(100, Math.max(12, Number(c.barPct || 65)))}%"></div></div>
      </div>`
      )
      .join('');
    const formula = sc.formula ? `<div class="formula-box">${escapeText(sc.formula)}</div>` : '';
    return `${limitBanner}<div class="meter-list">${rows}</div>${formula}`;
  }
  if (sc.type === 'cta') {
    const services = cards.map((c) => `<div>✓ ${escapeText(c.title)}</div>`).join('');
    const primary = brand?.primaryColor || '#00B884';
    return `
      <div class="cta-card" style="border-color:${escapeAttr(primary)}">
        <div class="cta-logo">${escapeText(sc.headline || brand?.name || 'HEYBAY TRAVEL')}</div>
        ${sc.subtext ? `<div class="cta-tagline">${escapeText(sc.subtext)}</div>` : ''}
        ${services ? `<div class="cta-services">${services}</div>` : ''}
        <div class="cta-hotline" style="background:linear-gradient(90deg,#059669,${escapeAttr(primary)})">HOTLINE: ${escapeText(brand?.hotline || '036 503 6006')}</div>
        <div class="cta-web">${escapeText(brand?.website || 'heybay.vn')}</div>
      </div>`;
  }
  return cards
    .map(
      (c, i) => `
    <div class="glass-card card-${escapeAttr(c.tone || 'green')} check-item">
      <div class="check-num num-${escapeAttr(c.tone || 'green')}">${escapeText(c.icon || String(i + 1))}</div>
      <div>
        <div class="check-title">${escapeText(c.title)}</div>
        ${c.desc ? `<div class="check-desc">${escapeText(c.desc)}</div>` : ''}
      </div>
    </div>`
    )
    .join('');
}

function buildOverlayInnerHtml(ov, slug) {
  if (ov.kind === 'image' && ov.src) {
    const srcUrl = `/api/projects/${encodeURIComponent(slug)}/files/${ov.src}`;
    return `<img src="${escapeAttr(srcUrl)}" style="max-width:340px; max-height:420px; border-radius:18px; border:3px solid rgba(0,193,205,0.85); box-shadow:0 16px 36px rgba(0,0,0,0.6); display:block; pointer-events:none" alt="" />`;
  }
  if (ov.kind === 'arrow') {
    return `<div style="pointer-events:none"><svg width="150" height="90" viewBox="0 0 150 90" fill="none"><path d="M10 68 C50 65, 85 45, 132 18" stroke="#FF303D" stroke-width="10" stroke-linecap="round"/><path d="M108 14 L136 16 L124 42" stroke="#FF303D" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>${ov.text ? `<div style="background:#FF303D;color:#fff;font-weight:900;font-size:22px;padding:6px 14px;border-radius:10px;text-align:center">${escapeText(ov.text)}</div>` : ''}</div>`;
  }
  const bgMap = { red: '#DC2626', amber: '#D97706', green: '#059669', cyan: '#009EA8' };
  const bg = bgMap[ov.tone] || '#009EA8';
  return `<div style="background:${bg}; color:#FFF; font-weight:900; font-size:26px; padding:12px 24px; border-radius:16px; border:2.5px solid #FFF; box-shadow:0 12px 28px rgba(0,0,0,0.45); white-space:nowrap; pointer-events:none">${escapeText(ov.text || '★ VĂN BẢN')}</div>`;
}

// --- RENDER TOP BAR, CHAT, RESOURCE POOL & FILTERS ---
function renderTopBar() {
  const p = state.project;
  if (!p) return;
  $('project-select').innerHTML = state.projects
    .map((item) => `<option value="${escapeAttr(item.slug)}" ${item.slug === p.slug ? 'selected' : ''}>${escapeText(item.title)} (${escapeText(item.aspect)})</option>`)
    .join('');

  if (document.activeElement !== $('top-project-title')) {
    $('top-project-title').value = p.title || p.slug;
  }

  const gate = $('btn-approval-gate');
  if (p.status === 'approved') {
    gate.className = 'gate-pill gate-approved';
    $('approval-label').textContent = '✓ Đã duyệt';
  } else {
    gate.className = 'gate-pill gate-draft';
    $('approval-label').textContent = 'Bản nháp';
  }

  $('btn-quick-aspect').textContent = p.aspect || '9:16';

  if (state.config) {
    const ap = state.config.providers[state.config.activeProvider];
    if (ap) {
      const badge = ap.protocol === 'cli' ? 'CLI' : ap.id;
      $('active-ai-label').textContent = `${badge} · ${ap.model}`;
    }
  }
  updateUndoRedoButtons();
}

function renderChatMessages() {
  const p = state.project;
  const box = $('chat-messages');
  if (!p || !box) return;

  const history = p.chatHistory || [];
  const welcomeHtml = `
    <div class="chat-msg assistant">
      <div class="chat-meta">✦ CapCut Desktop v9.8 · Craft Anything Verified</div>
      <div class="chat-text">Đã đồng bộ chuẩn giao diện <strong>CapCut PC v9.8</strong>:
• <strong>Kho Phương tiện trên-trái:</strong> Thanh tab ngang <em>Phương tiện · Âm thanh · Văn bản · Nhãn dán · Chuyển tiếp · Bộ lọc · AI Chat</em> cùng cây thư mục con.
• <strong>Trình phát SMPTE:</strong> Mã thời gian <code>00:00:00:00</code> (30fps), chuẩn 1080p Vector SVG, Bộ lọc LUT &amp; Điều chỉnh màu trực tiếp, Karaoke từng chữ.
• <strong>Timeline NLE từ tính:</strong> Chế độ <strong>Chọn (A) / Dao cắt (B)</strong>, <strong>Xóa trái (Q) / Xóa phải (W)</strong>, <strong>Đánh dấu (M)</strong>, <strong>Nút Chuyển tiếp ⧉</strong> giữa các cảnh, <strong>Trục xem trước màu vàng (S)</strong> và hộp thoại <strong>Xuất (Ctrl+E)</strong> chuẩn CapCut!</div>
    </div>`;

  const msgsHtml = history
    .map((m) => {
      const isUser = m.role === 'user';
      const meta = isUser ? 'Bạn' : `✦ ${escapeText(m.provider || 'AI')} · ${escapeText(m.model || '')}`;
      let actions = '';
      if (!isUser) {
        const btns = [];
        if (m.changed && p.previousSnapshot) {
          btns.push(`<button class="btn btn-ghost btn-xs" data-undo-chat>↩ Hoàn tác AI</button>`);
        }
        if (m.suggestedAction === 'approve' && p.status !== 'approved') {
          btns.push(`<button class="btn btn-primary btn-xs" data-quick-act="approve">✓ Duyệt bản nháp</button>`);
        } else if (m.suggestedAction === 'generate-voice') {
          btns.push(`<button class="btn btn-secondary btn-xs" data-quick-act="voice">🔊 Tạo TTS</button>`);
        } else if (m.suggestedAction === 'render-mp4') {
          btns.push(`<button class="btn btn-cc-export btn-xs" data-quick-act="render">⬆ Xuất Video</button>`);
        }
        if (m.suggestedLearnedRule) {
          btns.push(`<button class="btn btn-emerald btn-xs" data-learn-msg="${escapeAttr(m.id)}">★ Lưu Skill</button>`);
        }
        if (btns.length) actions = `<div class="chat-actions">${btns.join('')}</div>`;
      }
      return `
        <div class="chat-msg ${isUser ? 'user' : 'assistant'}">
          <div class="chat-meta">${meta}</div>
          <div class="chat-text">${escapeText(m.text)}</div>
          ${actions}
        </div>`;
    })
    .join('');

  box.innerHTML = welcomeHtml + msgsHtml;
  box.scrollTop = box.scrollHeight;

  box.querySelectorAll('[data-undo-chat]').forEach((btn) => btn.addEventListener('click', handleServerUndo));
  box.querySelectorAll('[data-quick-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.quickAct;
      if (act === 'approve') {
        pushUndoSnapshot();
        state.project.status = 'approved';
        scheduleSave();
      } else if (act === 'voice') {
        $('btn-gen-voice').click();
      } else if (act === 'render') {
        openCcExportModal();
      }
    });
  });
  box.querySelectorAll('[data-learn-msg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const msg = (state.project.chatHistory || []).find((x) => x.id === btn.dataset.learnMsg);
      if (!msg?.suggestedLearnedRule) return;
      try {
        const res = await api('/api/rules/learn', {
          method: 'POST',
          body: JSON.stringify(msg.suggestedLearnedRule),
        });
        showToast('Bước 6 · Đã lưu Skill!', `Rule [${res.ruleId}] đã đồng bộ ${res.syncedFiles} adapter.`, 100);
        hideToastDelayed(4500);
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

function renderStoryboardAndTextDrawers() {
  const p = state.project;
  if (!p) return;

  const sbBox = $('storyboard-list');
  if (sbBox) {
    sbBox.innerHTML = p.scenes
      .map((sc, idx) => {
        const mediaTag = sc.bgVideo ? ' · 🎥 Video' : sc.bgImage ? ' · 🖼 Ảnh' : '';
        return `
      <div class="sb-item ${idx === state.selectedSceneIdx ? 'active' : ''}" data-sb-idx="${idx}">
        <div class="sb-top">
          <span class="sb-title">${idx + 1}. ${escapeText(sc.headline || sc.badge || sc.type)}</span>
          <div class="card-mini-btns">
            <button class="mini-act" data-sb-up="${idx}" title="Đẩy lên" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button class="mini-act" data-sb-down="${idx}" title="Đẩy xuống" ${idx === p.scenes.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="mini-act" data-sb-dup="${idx}" title="Nhân đôi">⧉</button>
            <button class="mini-act mini-act-del" data-sb-del="${idx}" title="Xóa" ${p.scenes.length <= 1 ? 'disabled' : ''}>✕</button>
          </div>
        </div>
        <div class="sb-meta">${fmtTime(sc.startSec)} → ${fmtTime(sc.endSec)} (${sc.durationSec}s) · ${escapeText(sc.type)}${mediaTag}</div>
      </div>`;
      })
      .join('');

    sbBox.querySelectorAll('.sb-item').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        selectScene(Number(row.dataset.sbIdx), true);
      });
    });
    sbBox.querySelectorAll('[data-sb-up]').forEach((b) => b.addEventListener('click', () => moveSceneOrder(Number(b.dataset.sbUp), -1)));
    sbBox.querySelectorAll('[data-sb-down]').forEach((b) => b.addEventListener('click', () => moveSceneOrder(Number(b.dataset.sbDown), 1)));
    sbBox.querySelectorAll('[data-sb-dup]').forEach((b) => b.addEventListener('click', () => duplicateSceneAt(Number(b.dataset.sbDup))));
    sbBox.querySelectorAll('[data-sb-del]').forEach((b) => b.addEventListener('click', () => deleteSceneAt(Number(b.dataset.sbDel))));
  }

  const capBox = $('batch-captions-list');
  const capInputFocused =
    capBox && capBox.contains(document.activeElement) && ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  if (capBox && !capInputFocused) {
    capBox.innerHTML = p.scenes
      .map(
        (sc, idx) => `
      <div class="card-edit-row">
        <div class="label-row">
          <strong style="font-size:10.5px;color:#00c1cd">Cảnh ${idx + 1} (${fmtTime(sc.startSec)} – ${fmtTime(sc.endSec)})</strong>
          <button class="btn-link" data-jump-cap="${idx}">Xem cảnh →</button>
        </div>
        <textarea rows="2" data-batch-cap="${idx}" placeholder="Phụ đề hiển thị...">${escapeText(sc.caption || '')}</textarea>
      </div>`
      )
      .join('');

    capBox.querySelectorAll('[data-jump-cap]').forEach((b) => b.addEventListener('click', () => selectScene(Number(b.dataset.jumpCap), true)));
    capBox.querySelectorAll('[data-batch-cap]').forEach((ta) => {
      ta.addEventListener('focus', () => pushUndoSnapshot());
      ta.addEventListener('input', () => {
        const idx = Number(ta.dataset.batchCap);
        if (!state.project?.scenes?.[idx]) return;
        state.project.scenes[idx].caption = ta.value;
        renderCanvas();
        if (idx === state.selectedSceneIdx && document.activeElement !== $('sc-caption')) {
          $('sc-caption').value = ta.value;
        }
        renderTimeline();
        scheduleSave({ skipRender: true });
      });
    });
  }
}

function renderBrandAudioFilterPanels() {
  const p = state.project;
  if (!p) return;
  const sc = currentScene();
  const adj = ensureAdjustments(p);

  $('hook-rationale').textContent = p.hookRationale || 'Nhắn AI Đạo Diễn để tối ưu Hook 3 giây đầu.';
  if (document.activeElement !== $('social-caption')) $('social-caption').value = p.socialCaption || '';

  if ($('brand-font')) $('brand-font').value = p.brand.fontFamily || 'Be Vietnam Pro';
  if (document.activeElement !== $('brand-name')) $('brand-name').value = p.brand.name;
  if (document.activeElement !== $('brand-subtitle')) $('brand-subtitle').value = p.brand.subtitle;
  if (document.activeElement !== $('brand-hotline')) $('brand-hotline').value = p.brand.hotline;
  if (document.activeElement !== $('brand-website')) $('brand-website').value = p.brand.website;
  $('brand-primary').value = p.brand.primaryColor || '#00B884';
  $('brand-bg').value = p.brand.bgColor || '#081526';
  $('brand-show-header').checked = p.brand.showHeader !== false;
  $('brand-show-footer').checked = p.brand.showFooter !== false;
  $('bg-opacity').value = Math.round((p.backdrop.opacity ?? 0.46) * 100);
  $('bg-opacity-val').textContent = `${$('bg-opacity').value}%`;
  $('project-aspect').value = p.aspect;

  if ($('voice-engine')) $('voice-engine').value = p.audio.voiceEngine || 'piper-vi-female';
  if ($('caption-style')) $('caption-style').value = p.audio.captionStyle || 'karaoke';
  $('voice-speed').value = p.audio.voiceSpeed;
  $('voice-speed-val').textContent = `${Number(p.audio.voiceSpeed).toFixed(2)}x`;
  $('voice-file-status').textContent = p.audio.voiceFile ? `Đã có: ${p.audio.voiceFile}` : 'Chưa có file voiceover — bấm Tạo TTS';
  $('audio-bgm-enabled').checked = p.audio.bgmEnabled !== false;
  $('audio-duck').checked = p.audio.duck !== false;
  $('audio-sfx').checked = p.audio.sfxEnabled !== false;
  $('bgm-volume').value = Math.round((p.audio.bgmVolume ?? 0.16) * 100);
  $('bgm-vol-val').textContent = `${$('bgm-volume').value}%`;
  $('fade-out').value = p.audio.fadeOut ?? 1.5;
  $('fade-out-val').textContent = `${p.audio.fadeOut ?? 1.5}s`;
  $('bgm-file-status').textContent = p.audio.bgmFile ? `Track riêng: ${p.audio.bgmFile}` : 'Mặc định: Lo-fi tích hợp sẵn (Play nghe ngay)';

  // Filters & Adjustments
  document.querySelectorAll('[data-filter]').forEach((b) => {
    b.classList.toggle('active', b.dataset.filter === (adj.filter || 'none'));
  });
  $('adj-brightness').value = adj.brightness || 0;
  $('adj-br-lbl').textContent = String(adj.brightness || 0);
  $('adj-contrast').value = adj.contrast || 0;
  $('adj-ct-lbl').textContent = String(adj.contrast || 0);
  $('adj-saturation').value = adj.saturation || 0;
  $('adj-sat-lbl').textContent = String(adj.saturation || 0);
  $('adj-temp').value = adj.temp || 0;
  $('adj-tmp-lbl').textContent = String(adj.temp || 0);
  $('adj-vignette').value = adj.vignette || 0;
  $('adj-vig-lbl').textContent = String(adj.vignette || 0);

  // Transitions
  if (sc) {
    const tr = sc.transition || 'dissolve';
    const td = Number(sc.transitionDur || 0.35);
    document.querySelectorAll('[data-set-trans]').forEach((b) => b.classList.toggle('active', b.dataset.setTrans === tr));
    $('trans-dur-range').value = td;
    $('trans-dur-lbl').textContent = `${td.toFixed(2)}s`;
  }
}

// --- 100% TRUE 1080×1920 PIXEL WYSIWYG STAGE MONITOR ---
function updateKaraokeHighlight() {
  const p = state.project;
  const sc = currentScene();
  const capEl = $('st-caption');
  if (!p || !sc || !capEl) return;

  const capStart = sc.startSec + (sc.capOffsetSec || 0.12);
  const capDur = sc.capDurationSec > 0 ? sc.capDurationSec : Math.max(0.5, sc.durationSec - (sc.capOffsetSec || 0.12) - 0.1);
  const capEnd = Math.min(sc.endSec - 0.05, capStart + capDur);

  if (state.isPlaying) {
    const inWin = state.playheadSec >= capStart - 0.05 && state.playheadSec <= capEnd + 0.08;
    capEl.style.visibility = inWin ? 'visible' : 'hidden';
  } else {
    capEl.style.visibility = 'visible';
  }

  if ((p.audio?.captionStyle || 'karaoke') !== 'karaoke') return;
  const words = capEl.querySelectorAll('.kw');
  if (!words.length) return;

  const spanDur = Math.max(0.4, (capEnd - capStart) * 0.92);
  const rel = state.playheadSec - capStart;
  const activeIdx = rel < 0 ? 0 : Math.min(words.length - 1, Math.floor((rel / spanDur) * words.length));
  words.forEach((w, wi) => w.classList.toggle('active-word', wi === activeIdx));
}

function renderFreeformOverlays() {
  const p = state.project;
  const sc = currentScene();
  const container = $('freeform-overlays-layer');
  if (!p || !sc || !container) return;

  const overlays = sc.overlays || [];
  container.innerHTML = overlays
    .map((ov) => {
      const isSel = state.selectedOverlayId === ov.id;
      const st = `left:${ov.x ?? 620}px; top:${ov.y ?? 320}px; transform:translate(-50%,-50%) rotate(${ov.rotate || 0}deg) scale(${ov.scale || 1}); opacity:${ov.opacity ?? 1};`;
      return `
        <div class="ov-item ${isSel ? 'selected' : ''}" data-ov-id="${escapeAttr(ov.id)}" style="${st}" title="Kéo để di chuyển · Đúp để sửa chữ">
          ${buildOverlayInnerHtml(ov, p.slug)}
          <button type="button" class="ov-del-btn" data-ov-del="${escapeAttr(ov.id)}" title="Xóa nhãn dán">✕</button>
          <span class="rotate-handle" data-ov-rotate="${escapeAttr(ov.id)}" title="Kéo để xoay góc">↻</span>
          <span class="resize-handle se" data-ov-resize="${escapeAttr(ov.id)}" title="Kéo để phóng to/thu nhỏ"></span>
        </div>`;
    })
    .join('');

  container.querySelectorAll('.ov-item').forEach((itemEl) => {
    const ovId = itemEl.dataset.ovId;
    const findOv = () => (currentScene()?.overlays || []).find((o) => o.id === ovId);

    itemEl.querySelector('[data-ov-del]')?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const s = currentScene();
      if (!s) return;
      pushUndoSnapshot();
      s.overlays = (s.overlays || []).filter((o) => o.id !== ovId);
      if (state.selectedOverlayId === ovId) state.selectedOverlayId = null;
      scheduleSave();
    });

    itemEl.querySelector('[data-ov-rotate]')?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ov = findOv();
      if (!ov) return;
      pushUndoSnapshot();
      state.selectedOverlayId = ovId;
      const rect = itemEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const startAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
      const origRot = Number(ov.rotate || 0);
      const onMove = (me) => {
        const curAngle = (Math.atan2(me.clientY - cy, me.clientX - cx) * 180) / Math.PI;
        let diff = curAngle - startAngle;
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        ov.rotate = Math.max(-90, Math.min(90, Math.round(origRot + diff)));
        $('drag-coords').textContent = `Nhãn dán: Xoay ${ov.rotate}°`;
        renderFreeformOverlays();
        renderInspector();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        scheduleSave();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    itemEl.querySelector('[data-ov-resize]')?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ov = findOv();
      if (!ov) return;
      pushUndoSnapshot();
      state.selectedOverlayId = ovId;
      const startX = e.clientX;
      const startY = e.clientY;
      const origScale = Number(ov.scale || 1);
      const onMove = (me) => {
        const delta = me.clientX - startX + (me.clientY - startY);
        ov.scale = Math.max(0.35, Math.min(2.6, Number((origScale + delta / 180).toFixed(2))));
        $('drag-coords').textContent = `Nhãn dán: Tỷ lệ ${Math.round(ov.scale * 100)}%`;
        renderFreeformOverlays();
        renderInspector();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        scheduleSave();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    itemEl.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ov = findOv();
      if (!ov || ov.kind === 'image') return;
      state.inlineEditTarget = null;
      state.inlineOverlayId = ovId;
      $('inline-edit-title').textContent = '✎ Sửa chữ trên Nhãn dán / Hộp chữ';
      $('inline-edit-textarea').value = ov.text || '';
      $('inline-text-modal').style.display = 'flex';
      setTimeout(() => $('inline-edit-textarea').focus(), 30);
    });

    itemEl.addEventListener('mousedown', (e) => {
      if (e.target.closest('button') || e.target.classList.contains('rotate-handle') || e.target.classList.contains('resize-handle')) return;
      e.preventDefault();
      e.stopPropagation();
      const ov = findOv();
      if (!ov) return;
      pushUndoSnapshot();
      state.selectedOverlayId = ovId;
      state.inspectorMode = 'clip';
      const inner = $('stage-design-inner');
      const { designW, designH } = getDesignDims();
      const rect = inner.getBoundingClientRect();
      const invScale = designW / Math.max(1, rect.width);
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = Number(ov.x ?? designW / 2);
      const origY = Number(ov.y ?? designH / 2);

      renderFreeformOverlays();
      renderInspector();

      const onMove = (me) => {
        let nx = Math.round(origX + (me.clientX - startX) * invScale);
        let ny = Math.round(origY + (me.clientY - startY) * invScale);
        nx = Math.max(40, Math.min(designW - 40, nx));
        ny = Math.max(40, Math.min(designH - 40, ny));

        const snapOn = $('toggle-snap-guides').checked;
        const sv = snapOn && Math.abs(nx - designW / 2) <= 16;
        const sh = snapOn && Math.abs(ny - designH / 2) <= 16;
        if (sv) nx = Math.round(designW / 2);
        if (sh) ny = Math.round(designH / 2);
        $('snap-guide-v').classList.toggle('hidden', !sv);
        $('snap-guide-h').classList.toggle('hidden', !sh);

        ov.x = nx;
        ov.y = ny;
        $('drag-coords').textContent = `Nhãn dán: X=${nx}, Y=${ny}`;
        itemEl.style.left = `${nx}px`;
        itemEl.style.top = `${ny}px`;
      };
      const onUp = () => {
        $('snap-guide-v').classList.add('hidden');
        $('snap-guide-h').classList.add('hidden');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        renderInspector();
        scheduleSave({ skipRender: true });
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });
}

function renderCanvas() {
  const p = state.project;
  const sc = currentScene();
  if (!p || !sc) return;

  const { isVert, designW, designH } = getDesignDims();
  const frame = $('stage-frame');
  const inner = $('stage-design-inner');
  frame.className = `stage-frame ${isVert ? 'ratio-9x16' : 'ratio-16x9'}`;
  const bgBase = p.brand.bgColor || '#081526';
  frame.style.background = bgBase;
  const zoomFactor = state.canvasZoom === 'fit' ? 1 : Number(state.canvasZoom || 1);
  frame.style.transform = zoomFactor === 1 ? '' : `scale(${zoomFactor})`;
  $('canvas-dim-badge').textContent = `${designW}×${designH} · 30fps`;

  const fontFam = p.brand.fontFamily || 'Be Vietnam Pro';
  inner.style.fontFamily = `"${fontFam}", "Be Vietnam Pro", "Inter", sans-serif`;
  inner.style.background = `radial-gradient(circle at 50% 18%, #143258 0%, ${bgBase} 58%, #050C17 100%)`;

  // Apply CapCut LUT Filter & Adjustments live on 1080p Canvas!
  const adj = ensureAdjustments(p);
  inner.style.filter = state.hiddenTracks.fx ? 'none' : buildColorFilterCss(adj);
  const vigAlpha = state.hiddenTracks.fx ? 0 : Math.max(0, Math.min(0.85, (Number(adj.vignette || 0) / 100) * 0.78));
  $('stage-vignette-overlay').style.background =
    vigAlpha > 0 ? `radial-gradient(circle at 50% 50%, transparent 50%, rgba(0,0,0,${vigAlpha.toFixed(3)}) 100%)` : 'none';

  updateStageScaler();

  const bgOpacity = String(p.backdrop.opacity ?? 0.46);
  const mirrorCss = sc.mirror ? 'scaleX(-1)' : '';

  const bgImg = $('stage-bg-img');
  if (p.backdrop.image && !p.backdrop.video) {
    const imgUrl = `/api/projects/${encodeURIComponent(p.slug)}/files/${p.backdrop.image}`;
    if (bgImg.dataset.relSrc !== imgUrl) {
      bgImg.src = imgUrl;
      bgImg.dataset.relSrc = imgUrl;
    }
    bgImg.style.display = 'block';
    bgImg.style.opacity = bgOpacity;
    bgImg.style.transform = mirrorCss;
  } else {
    bgImg.style.display = 'none';
  }

  const bgVid = $('stage-bg-video');
  if (p.backdrop.video) {
    const vidUrl = `/api/projects/${encodeURIComponent(p.slug)}/files/${p.backdrop.video}`;
    if (bgVid.dataset.relSrc !== vidUrl) {
      bgVid.src = vidUrl;
      bgVid.dataset.relSrc = vidUrl;
    }
    bgVid.style.display = 'block';
    bgVid.style.opacity = bgOpacity;
    bgVid.style.transform = mirrorCss;
  } else {
    bgVid.style.display = 'none';
    bgVid.pause();
  }

  const scBgImg = $('stage-scene-bg-img');
  if (sc.bgImage && !sc.bgVideo) {
    const scImgUrl = `/api/projects/${encodeURIComponent(p.slug)}/files/${sc.bgImage}`;
    if (scBgImg.dataset.relSrc !== scImgUrl) {
      scBgImg.src = scImgUrl;
      scBgImg.dataset.relSrc = scImgUrl;
    }
    scBgImg.style.display = 'block';
    scBgImg.style.opacity = bgOpacity;
    scBgImg.style.transform = mirrorCss;
  } else {
    scBgImg.style.display = 'none';
  }

  const scBgVid = $('stage-scene-bg-video');
  if (sc.bgVideo) {
    const scVidUrl = `/api/projects/${encodeURIComponent(p.slug)}/files/${sc.bgVideo}`;
    if (scBgVid.dataset.relSrc !== scVidUrl) {
      scBgVid.src = scVidUrl;
      scBgVid.dataset.relSrc = scVidUrl;
    }
    scBgVid.style.display = 'block';
    scBgVid.style.opacity = bgOpacity;
    scBgVid.style.transform = mirrorCss;
  } else {
    scBgVid.style.display = 'none';
    scBgVid.pause();
  }

  $('layer-header').style.display = p.brand.showHeader !== false ? 'flex' : 'none';
  $('layer-footer').style.display = p.brand.showFooter !== false ? 'flex' : 'none';
  $('st-brand-name').textContent = p.brand.name;
  $('st-brand-sub').textContent = p.brand.subtitle;
  $('st-top-pill').style.borderColor = p.brand.primaryColor || '#00B884';
  $('st-footer-web').textContent = `${p.brand.name} • ${p.brand.website}`;
  $('st-footer-hotline').textContent = `Hotline: ${p.brand.hotline}`;

  const applyLayer = (elId, contentId, key, forceHide = false) => {
    const el = $(elId);
    const contentEl = contentId ? $(contentId) : null;
    const lay = ensureLayerObj(sc, key);
    const trackHidden = (key === 'badge' && state.hiddenTracks.titles) || (key === 'caption' && state.hiddenTracks.subs);
    el.style.display = forceHide || trackHidden || lay.visible === false ? 'none' : 'block';
    el.style.opacity = String(lay.opacity ?? 1);
    el.style.transform = `translate(${lay.dx || 0}px, ${lay.dy || 0}px) rotate(${lay.rotate || 0}deg) scale(${lay.scale || 1})`;
    el.classList.toggle('selected', state.inspectorMode === 'clip' && !state.selectedOverlayId && state.selectedLayer === key);
    if (contentEl) contentEl.style.color = lay.color || '';
  };

  applyLayer('drag-badge', 'st-badge', 'badge');
  applyLayer('drag-headline', 'st-headline', 'headline', sc.type === 'cta');
  applyLayer('drag-cards', null, 'cards');
  applyLayer('drag-caption', 'st-caption', 'caption');

  const badgeEl = $('st-badge');
  badgeEl.className = `wy-badge wy-badge-${sc.badgeTone || 'green'}`;
  badgeEl.textContent = sc.badge || '';
  $('drag-badge').style.alignSelf = sc.type === 'hero-alert' || sc.type === 'cta' ? 'center' : 'flex-start';

  $('st-headline').textContent = sc.type === 'cta' ? '' : sc.headline || '';
  $('st-headline').style.textAlign = sc.type === 'hero-alert' ? 'center' : 'left';

  $('st-cards').innerHTML = buildStageCardHtml(sc, p.brand);

  const capStyle = p.audio?.captionStyle || 'karaoke';
  const capEl = $('st-caption');
  capEl.className = `wy-cap-line cap-style-${capStyle}`;
  const rawCap = String(sc.caption || sc.narration || '');
  if (capStyle === 'karaoke') {
    let wi = 0;
    capEl.innerHTML = rawCap
      .split(/(\s+)/)
      .map((tok) => {
        if (/^\s+$/.test(tok)) return tok.includes('\n') ? '<br/>' : ' ';
        const idx = wi++;
        return `<span class="kw" data-kw="${idx}">${escapeText(tok)}</span>`;
      })
      .join('');
  } else {
    capEl.textContent = rawCap;
  }
  updateKaraokeHighlight();
  renderFreeformOverlays();

  const pct = p.totalDurationSec > 0 ? (state.playheadSec / p.totalDurationSec) * 100 : 0;
  $('st-progress-fill').style.width = `${Math.min(100, pct)}%`;
  $('player-scene-pill').textContent = `Cảnh ${state.selectedSceneIdx + 1}/${p.scenes.length}`;
}

function triggerCanvasAnimPreview(animName, transName = 'none') {
  const mid = $('st-mid');
  const trEl = $('stage-trans-overlay');
  if (trEl && (transName === 'black' || transName === 'flash')) {
    trEl.style.background = transName === 'flash' ? 'rgba(0, 193, 205, 0.42)' : '#000';
    trEl.style.opacity = '0.88';
    setTimeout(() => {
      trEl.style.opacity = '0';
    }, 180);
  }
  if (!mid) return;
  mid.className = 'wy-stage-mid';
  const chosen = transName === 'slide' ? 'slide-left' : transName === 'zoom' ? 'zoom-in' : animName;
  if (!chosen || chosen === 'none') return;
  void mid.offsetWidth;
  mid.classList.add(`anim-preview-${chosen}`);
}

// --- CAPCUT CHI TIẾT INSPECTOR ---
function renderInspector() {
  const sc = currentScene();
  const p = state.project;
  if (!sc || !p) return;

  syncWorkspaceGridClasses();
  $('btn-toggle-inspector').classList.toggle('btn-primary', state.inspectorOpen);

  // Project Details mode vs Clip Inspector mode
  const isProjMode = state.inspectorMode === 'project';
  $('project-details-card')?.classList.toggle('hidden', !isProjMode);
  $('clip-inspector-wrap').style.display = isProjMode ? 'none' : 'flex';
  if (isProjMode) {
    const { designW, designH } = getDesignDims();
    $('pd-name').textContent = p.title || p.slug;
    $('pd-path').textContent = `projects/${p.slug}`;
    $('pd-aspect').textContent = p.aspect;
    $('pd-res').textContent = `${designW}×${designH}`;
    $('pd-filter').textContent = (p.adjustments?.filter || 'none').toUpperCase();
    $('pd-dur').textContent = fmtSmpte(p.totalDurationSec);
  }

  $('inspector-title').textContent = `Cảnh ${state.selectedSceneIdx + 1}/${p.scenes.length} · Chi tiết`;

  document.querySelectorAll('[data-select-layer]').forEach((b) => {
    b.classList.toggle('active', b.dataset.selectLayer === state.selectedLayer);
  });

  const lay = ensureLayerObj(sc, state.selectedLayer);
  if (document.activeElement !== $('prop-dx')) $('prop-dx').value = Math.round(lay.dx || 0);
  if (document.activeElement !== $('prop-dy')) $('prop-dy').value = Math.round(lay.dy || 0);
  if (document.activeElement !== $('prop-scale')) $('prop-scale').value = Number(lay.scale || 1).toFixed(2);
  $('prop-scale-range').value = Math.round((lay.scale || 1) * 100);
  $('prop-scale-lbl').textContent = `${Math.round((lay.scale || 1) * 100)}%`;
  if ($('prop-rotate-range')) $('prop-rotate-range').value = Math.round(lay.rotate || 0);
  if ($('prop-rotate-lbl')) $('prop-rotate-lbl').textContent = `${Math.round(lay.rotate || 0)}°`;
  $('prop-opacity-range').value = Math.round((lay.opacity ?? 1) * 100);
  $('prop-opacity-lbl').textContent = `${Math.round((lay.opacity ?? 1) * 100)}%`;
  $('prop-visible').checked = lay.visible !== false;
  if ($('prop-mirror')) $('prop-mirror').checked = Boolean(sc.mirror);
  $('prop-color').value = lay.color || '#ffffff';

  $('scene-bg-status').textContent = sc.bgVideo
    ? `🎥 Video B-roll: ${sc.bgVideo}`
    : sc.bgImage
      ? `🖼 Ảnh riêng: ${sc.bgImage}`
      : 'Đang dùng nền chung';

  // Freeform overlays list
  const ovBox = $('scene-overlays-list');
  const ovInputFocused =
    ovBox && ovBox.contains(document.activeElement) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  if (ovBox && !ovInputFocused) {
    const ovs = sc.overlays || [];
    if (!ovs.length) {
      ovBox.innerHTML = `<div class="hint-text">Chưa có nhãn dán/ảnh nổi. Mở tab "Nhãn dán" bên trái để chèn!</div>`;
    } else {
      ovBox.innerHTML = ovs
        .map(
          (ov, oIdx) => `
          <div class="card-edit-row" data-ov-row="${escapeAttr(ov.id)}">
            <div class="card-row-tools">
              <strong style="font-size:10.5px;color:#00c1cd">${ov.kind === 'image' ? '🖼 Ảnh nổi' : ov.kind === 'arrow' ? '➜ Mũi tên' : '✨ Nhãn dán'} #${oIdx + 1}</strong>
              <button class="mini-act mini-act-del" data-del-ov="${escapeAttr(ov.id)}" title="Xóa">✕</button>
            </div>
            ${
              ov.kind !== 'image'
                ? `<input type="text" data-ov-text="${escapeAttr(ov.id)}" value="${escapeAttr(ov.text || '')}" placeholder="Nội dung nhãn..." style="margin-bottom:4px" />`
                : `<div class="hint-text">${escapeText(ov.src)}</div>`
            }
            <div class="grid-2" style="margin-top:4px">
              <div><label style="font-size:9.5px;color:#7a7a85">Tỷ lệ: ${Math.round((ov.scale || 1) * 100)}%</label><input type="range" min="40" max="220" value="${Math.round((ov.scale || 1) * 100)}" data-ov-scale="${escapeAttr(ov.id)}" /></div>
              <div><label style="font-size:9.5px;color:#7a7a85">Xoay: ${Math.round(ov.rotate || 0)}°</label><input type="range" min="-60" max="60" value="${Math.round(ov.rotate || 0)}" data-ov-rot="${escapeAttr(ov.id)}" /></div>
            </div>
          </div>`
        )
        .join('');

      ovBox.querySelectorAll('[data-del-ov]').forEach((b) => {
        b.addEventListener('click', () => {
          const curSc = currentScene();
          if (!curSc) return;
          pushUndoSnapshot();
          curSc.overlays = (curSc.overlays || []).filter((o) => o.id !== b.dataset.delOv);
          if (state.selectedOverlayId === b.dataset.delOv) state.selectedOverlayId = null;
          scheduleSave();
        });
      });
      ovBox.querySelectorAll('[data-ov-text]').forEach((inp) => {
        inp.addEventListener('focus', () => pushUndoSnapshot());
        inp.addEventListener('input', () => {
          const curSc = currentScene();
          const ov = (curSc?.overlays || []).find((o) => o.id === inp.dataset.ovText);
          if (!ov) return;
          ov.text = inp.value;
          renderFreeformOverlays();
          scheduleSave({ skipRender: true });
        });
      });
      ovBox.querySelectorAll('[data-ov-scale]').forEach((rng) => {
        rng.addEventListener('input', () => {
          const curSc = currentScene();
          const ov = (curSc?.overlays || []).find((o) => o.id === rng.dataset.ovScale);
          if (!ov) return;
          ov.scale = Number(rng.value) / 100;
          renderFreeformOverlays();
          scheduleSave({ skipRender: true });
        });
      });
      ovBox.querySelectorAll('[data-ov-rot]').forEach((rng) => {
        rng.addEventListener('input', () => {
          const curSc = currentScene();
          const ov = (curSc?.overlays || []).find((o) => o.id === rng.dataset.ovRot);
          if (!ov) return;
          ov.rotate = Number(rng.value);
          renderFreeformOverlays();
          scheduleSave({ skipRender: true });
        });
      });
    }
  }

  if (document.activeElement !== $('sc-type')) $('sc-type').value = sc.type;
  if (document.activeElement !== $('sc-duration')) $('sc-duration').value = sc.durationSec;
  if (document.activeElement !== $('sc-badge')) $('sc-badge').value = sc.badge;
  if (document.activeElement !== $('sc-badge-tone')) $('sc-badge-tone').value = sc.badgeTone;
  if (document.activeElement !== $('sc-headline')) $('sc-headline').value = sc.headline;
  if (document.activeElement !== $('sc-subtext')) $('sc-subtext').value = sc.subtext || '';
  if (document.activeElement !== $('sc-narration')) $('sc-narration').value = sc.narration;
  if (document.activeElement !== $('sc-caption')) $('sc-caption').value = sc.caption;

  $('meters-extra-fields').style.display = sc.type === 'meters' ? 'block' : 'none';
  if (document.activeElement !== $('sc-limit-label')) $('sc-limit-label').value = sc.limitLabel || '';
  if (document.activeElement !== $('sc-limit-value')) $('sc-limit-value').value = sc.limitValue || '';
  if (document.activeElement !== $('sc-formula')) $('sc-formula').value = sc.formula || '';

  // Animation & Transition
  document.querySelectorAll('.anim-tile').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.anim === (sc.animation || 'slide-up'));
  });
  if ($('insp-sc-transition')) $('insp-sc-transition').value = sc.transition || 'dissolve';

  // Speed tab
  const spd = Number(sc.speed || 1);
  if ($('sc-speed-range')) $('sc-speed-range').value = spd;
  if ($('sc-speed-lbl')) $('sc-speed-lbl').textContent = `${spd.toFixed(2)}x`;
  if ($('sc-speed-dur-hint')) $('sc-speed-dur-hint').textContent = `Thời lượng phân cảnh: ${sc.durationSec}s (Tốc độ ${spd.toFixed(2)}x)`;
  document.querySelectorAll('#speed-preset-chips [data-speed]').forEach((b) => {
    b.classList.toggle('active', Math.abs(Number(b.dataset.speed) - spd) < 0.03);
  });

  // Cards editor list
  const cBox = $('cards-editor-list');
  const cardInputFocused =
    cBox && cBox.contains(document.activeElement) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  if (!cardInputFocused) {
    const isMeters = sc.type === 'meters';
    cBox.innerHTML = (sc.cards || [])
      .map(
        (c, i) => `
      <div class="card-edit-row" data-card-idx="${i}">
        <div class="card-row-tools">
          <div style="display:flex;gap:4px;align-items:center;flex:1">
            <select data-cf="tone" style="width:72px;padding:2px 4px">
              <option value="green" ${c.tone === 'green' ? 'selected' : ''}>🟢 Xanh</option>
              <option value="amber" ${c.tone === 'amber' ? 'selected' : ''}>🟡 Vàng</option>
              <option value="red" ${c.tone === 'red' ? 'selected' : ''}>🔴 Đỏ</option>
            </select>
            <input data-cf="icon" type="text" value="${escapeAttr(c.icon || '')}" placeholder="Icon" style="width:56px;padding:2px 5px" />
          </div>
          <div class="card-mini-btns">
            <button class="mini-act" data-card-up="${i}" title="Lên" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="mini-act" data-card-down="${i}" title="Xuống" ${i === sc.cards.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="mini-act" data-card-dup="${i}" title="Nhân đôi">⧉</button>
            <button class="mini-act mini-act-del" data-del-card="${i}" title="Xóa">✕</button>
          </div>
        </div>
        <input data-cf="title" type="text" value="${escapeAttr(c.title || '')}" placeholder="Tiêu đề thẻ" style="margin-bottom:4px;font-weight:700" />
        <input data-cf="tag" type="text" value="${escapeAttr(c.tag || '')}" placeholder="Nhãn phụ" style="margin-bottom:4px" />
        <textarea data-cf="desc" rows="2" placeholder="Mô tả ngắn gọn">${escapeText(c.desc || '')}</textarea>
        ${
          isMeters
            ? `<div style="margin-top:4px"><label style="font-size:9.5px;color:#7a7a85">Thanh đo: <span>${c.barPct || 65}%</span></label><input data-cf="barPct" type="range" min="12" max="100" value="${c.barPct || 65}" /></div>`
            : ''
        }
      </div>`
      )
      .join('');

    cBox.querySelectorAll('.card-edit-row').forEach((row) => {
      const idx = Number(row.dataset.cardIdx);
      row.querySelectorAll('[data-cf]').forEach((inp) => {
        inp.addEventListener('focus', () => pushUndoSnapshot());
        inp.addEventListener('input', () => {
          const curSc = currentScene();
          if (!curSc?.cards?.[idx]) return;
          const k = inp.dataset.cf;
          curSc.cards[idx][k] = k === 'barPct' ? Number(inp.value) : inp.value;
          renderCanvas();
          scheduleSave({ skipRender: true });
        });
      });
      row.querySelector('[data-card-up]')?.addEventListener('click', () => {
        const curSc = currentScene();
        if (!curSc || idx <= 0) return;
        pushUndoSnapshot();
        [curSc.cards[idx - 1], curSc.cards[idx]] = [curSc.cards[idx], curSc.cards[idx - 1]];
        scheduleSave();
      });
      row.querySelector('[data-card-down]')?.addEventListener('click', () => {
        const curSc = currentScene();
        if (!curSc || idx >= curSc.cards.length - 1) return;
        pushUndoSnapshot();
        [curSc.cards[idx + 1], curSc.cards[idx]] = [curSc.cards[idx], curSc.cards[idx + 1]];
        scheduleSave();
      });
      row.querySelector('[data-card-dup]')?.addEventListener('click', () => {
        const curSc = currentScene();
        if (!curSc?.cards?.[idx]) return;
        pushUndoSnapshot();
        curSc.cards.splice(idx + 1, 0, structuredClone(curSc.cards[idx]));
        scheduleSave();
      });
      row.querySelector('[data-del-card]')?.addEventListener('click', () => {
        const curSc = currentScene();
        if (!curSc?.cards) return;
        pushUndoSnapshot();
        curSc.cards.splice(idx, 1);
        scheduleSave();
      });
    });
  }

  // Artifacts box
  const art = p.artifacts || {};
  const rows = [];
  if (art.mp4) {
    const mp4Name = art.mp4.split(/[\\/]/).pop();
    rows.push(`<div class="artifact-row">🎬 <strong>MP4:</strong> ${escapeText(mp4Name)}<br/><a href="/api/projects/${encodeURIComponent(p.slug)}/files/output/${encodeURIComponent(mp4Name)}" download="${escapeAttr(mp4Name)}" target="_blank" style="color:#00c1cd;font-weight:700">⬇ Tải MP4</a></div>`);
    $('btn-preview-mp4').style.display = 'inline-flex';
  } else {
    $('btn-preview-mp4').style.display = 'none';
  }
  if (art.capcutDir) {
    const ccName = art.capcutDir.split(/[\\/]/).pop();
    rows.push(`<div class="artifact-row">📦 <strong>CapCut PC:</strong> <code>${escapeText(ccName)}</code><br/><a href="/api/projects/${encodeURIComponent(p.slug)}/download-capcut" style="color:#00c1cd;font-weight:700">⬇ Tải gói CapCut (.zip)</a></div>`);
  }
  if (art.installedCapCutDir) {
    rows.push(`<div class="artifact-row">✅ <strong>Đã cài vào CapCut PC:</strong> <code>${escapeText(art.installedCapCutDir)}</code></div>`);
  }
  $('artifacts-box').innerHTML = rows.length ? rows.join('') : 'Bấm "⬆ Xuất" (Ctrl+E) để tạo video hoặc gói CapCut PC.';
}

// --- CAPCUT MULTI-TRACK MAGNETIC TIMELINE ---
function renderTimeline() {
  const p = state.project;
  if (!p) return;
  const px = state.pxPerSec;
  const totalW = Math.max(880, Math.ceil((p.totalDurationSec + 6) * px));
  const tracksEl = $('timeline-tracks');
  tracksEl.style.width = `${totalW}px`;
  tracksEl.classList.toggle('razor-mode', state.toolMode === 'razor');

  // Time ruler + Timeline Markers (M)
  const ruler = $('time-ruler');
  let ticks = '';
  const majorStep = px >= 28 ? 2 : px >= 14 ? 5 : 10;
  for (let t = 0; t <= p.totalDurationSec + 6; t += 1) {
    if (t % majorStep === 0) {
      ticks += `<div class="ruler-tick" style="left:${t * px}px">${fmtTime(t)}</div>`;
    } else if (px >= 14) {
      ticks += `<div class="ruler-subtick" style="left:${t * px}px"></div>`;
    }
  }
  const markersHtml = (p.markers || [])
    .map(
      (mk) =>
        `<div class="tl-marker" data-mk-id="${escapeAttr(mk.id)}" data-mk-time="${mk.timeSec}" style="left:${mk.timeSec * px}px" title="Bấm để nhảy tới · Chuột phải để xóa điểm đánh dấu">🚩 ${escapeText(mk.label)}</div>`
    )
    .join('');
  ruler.innerHTML = ticks + markersHtml;

  ruler.querySelectorAll('[data-mk-id]').forEach((mkEl) => {
    mkEl.addEventListener('mousedown', (e) => e.stopPropagation());
    mkEl.addEventListener('click', (e) => {
      e.stopPropagation();
      state.playheadSec = Number(mkEl.dataset.mkTime || 0);
      state.selectedSceneIdx = sceneAtTime(state.playheadSec);
      syncAudioToPlayhead();
      renderCanvas();
      renderInspector();
      updatePlayheadUI();
    });
    mkEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      pushUndoSnapshot();
      p.markers = (p.markers || []).filter((m) => m.id !== mkEl.dataset.mkId);
      scheduleSave();
    });
  });

  $('lane-fx').classList.toggle('muted-lane', state.hiddenTracks.fx);
  $('lane-titles').classList.toggle('muted-lane', state.hiddenTracks.titles);
  $('lane-subs').classList.toggle('muted-lane', state.hiddenTracks.subs);
  $('lane-voice').classList.toggle('muted-lane', state.muteVoice);
  $('lane-bgm').classList.toggle('muted-lane', state.muteBgm);

  $('lane-fx').classList.toggle('locked-lane', state.lockedTracks.fx);
  $('lane-titles').classList.toggle('locked-lane', state.lockedTracks.titles);
  $('lane-subs').classList.toggle('locked-lane', state.lockedTracks.subs);
  $('lane-scenes').classList.toggle('locked-lane', state.lockedTracks.scenes);

  // FX / Filter adjustment track
  const adj = ensureAdjustments(p);
  const hasFx =
    adj.filter !== 'none' || adj.brightness || adj.contrast || adj.saturation || adj.temp || adj.vignette;
  $('lane-fx').innerHTML = hasFx
    ? `<div class="tl-clip clip-fx" data-open-filters style="left:0;width:${p.totalDurationSec * px}px">🎨 Bộ lọc: ${escapeText(adj.filter.toUpperCase())} · Sáng ${adj.brightness} · Tương phản ${adj.contrast} · Bão hòa ${adj.saturation}</div>`
    : `<div class="tl-clip clip-fx" data-open-filters style="left:0;width:${Math.min(240, p.totalDurationSec * px)}px;opacity:0.42">🎨 + Chèn Bộ lọc LUT / Điều chỉnh màu</div>`;
  $('lane-fx').querySelector('[data-open-filters]')?.addEventListener('click', () => switchLeftDrawerTab('filters'));

  // T1 Titles
  $('lane-titles').innerHTML = p.scenes
    .map(
      (sc, idx) =>
        `<div class="tl-clip clip-title ${idx === state.selectedSceneIdx ? 'active' : ''}" data-jump="${idx}" data-layer-pick="badge" style="left:${sc.startSec * px}px;width:${Math.max(22, sc.durationSec * px - 2)}px">T · ${escapeText(sc.badge || sc.headline)}</div>`
    )
    .join('');

  // T2 Auto Captions
  $('lane-subs').innerHTML = p.scenes
    .map((sc, idx) => {
      const capOff = Math.min(sc.durationSec - 0.6, Math.max(0, Number(sc.capOffsetSec || 0)));
      const capDur = sc.capDurationSec > 0 ? Math.min(sc.durationSec - capOff, sc.capDurationSec) : Math.max(0.6, sc.durationSec - capOff);
      return `<div class="tl-clip clip-sub ${idx === state.selectedSceneIdx ? 'active' : ''}" data-jump="${idx}" data-layer-pick="caption" style="left:${(sc.startSec + capOff) * px}px;width:${Math.max(22, capDur * px - 2)}px"><div class="clip-trim-left" data-sub-left-idx="${idx}"></div><span>💬 ${escapeText((sc.caption || '').replace(/\n/g, ' '))}</span><div class="clip-resize-handle" data-sub-right-idx="${idx}"></div></div>`;
    })
    .join('');

  // V1 Main Track + Clickable Transition Junctions (`⧉`)
  const v1ClipsHtml = p.scenes
    .map((sc, idx) => {
      const spdBadge = sc.speed && Math.abs(sc.speed - 1) > 0.03 ? ` · ${sc.speed}x` : '';
      return `<div class="tl-clip clip-scene ${idx === state.selectedSceneIdx ? 'active' : ''}" draggable="true" data-scene-drag="${idx}" data-jump="${idx}" style="left:${sc.startSec * px}px;width:${Math.max(32, sc.durationSec * px - 2)}px"><div class="clip-trim-left" data-trim-left-idx="${idx}"></div><span class="clip-thumb-tag">${escapeText(sc.type.slice(0, 4).toUpperCase())}</span><span>${idx + 1}. ${escapeText(sc.headline || sc.type)} (${sc.durationSec}s${spdBadge})</span><div class="clip-resize-handle" data-resize-idx="${idx}"></div></div>`;
    })
    .join('');

  const junctionsHtml = p.scenes
    .slice(1)
    .map((sc, i) => {
      const realIdx = i + 1;
      const hasTr = sc.transition && sc.transition !== 'none';
      return `<button type="button" class="trans-junction ${hasTr ? 'has-trans' : ''}" data-trans-idx="${realIdx}" style="left:${sc.startSec * px}px" title="Chuyển tiếp Cảnh ${realIdx} → ${realIdx + 1}: ${escapeAttr(sc.transition || 'dissolve')} (Bấm để đổi)">⧉</button>`;
    })
    .join('');
  $('lane-scenes').innerHTML = v1ClipsHtml + junctionsHtml;

  // A1 Voiceover with Waveform bars
  $('lane-voice').innerHTML = p.audio.voiceFile
    ? `<div class="tl-clip clip-voice" style="left:0;width:${p.totalDurationSec * px}px"><div class="waveform-bars"></div><span>🎙 TTS (${escapeText(p.audio.voiceEngine || 'neural')}) · ${fmtTime(p.totalDurationSec)} · ${Number(p.audio.voiceSpeed || 1.12).toFixed(2)}x</span></div>`
    : `<div class="tl-clip clip-voice" style="left:0;width:${p.totalDurationSec * px}px;opacity:0.65"><div class="waveform-bars"></div><span>🎙 Chưa tạo thoại — bấm "🔊 TTS" hoặc "🔊 Đọc thử cảnh này"</span></div>`;

  // A2 BGM with Waveform bars + Fade-out wedge + SFX markers
  const fadeW = Math.min(p.totalDurationSec * px * 0.4, Number(p.audio.fadeOut ?? 1.5) * px);
  const sfxMarkers = p.audio.sfxEnabled
    ? p.scenes
        .slice(1, 4)
        .map((sc) => `<div class="sfx-marker" style="left:${(sc.startSec + 0.1) * px}px" title="Hiệu ứng âm thanh Foley SFX">⚡</div>`)
        .join('')
    : '';
  $('lane-bgm').innerHTML = p.audio.bgmEnabled
    ? `<div class="tl-clip clip-bgm" style="left:0;width:${p.totalDurationSec * px}px"><div class="waveform-bars"></div><span>🎵 Nhạc nền Lo-fi · Vol ${Math.round((p.audio.bgmVolume ?? 0.16) * 100)}% ${p.audio.duck ? '· Ducking' : ''} · Fade ${p.audio.fadeOut}s</span><div class="fade-out-wedge" style="width:${fadeW}px"></div></div>${sfxMarkers}`
    : '';

  // Transition junction click -> cycle transition or open Transitions tab
  $('lane-scenes').querySelectorAll('[data-trans-idx]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.transIdx);
      selectScene(idx, true);
      switchLeftDrawerTab('effects');
    });
  });

  // Clip clicks (Select mode vs Razor Blade mode!)
  tracksEl.querySelectorAll('[data-jump]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.classList.contains('clip-resize-handle') || e.target.classList.contains('clip-trim-left')) return;
      e.stopPropagation();
      const idx = Number(el.dataset.jump);
      if (state.toolMode === 'razor' && el.classList.contains('clip-scene')) {
        const rect = tracksEl.getBoundingClientRect();
        const clickSec = Math.max(0, (e.clientX - rect.left) / state.pxPerSec);
        state.playheadSec = Number(clickSec.toFixed(2));
        splitSceneAtPlayhead();
        return;
      }
      state.inspectorMode = 'clip';
      state.selectedOverlayId = null;
      if (el.dataset.layerPick) state.selectedLayer = el.dataset.layerPick;
      selectScene(idx, true);
    });
    el.addEventListener('dblclick', () => {
      if (el.dataset.layerPick) openInlineTextModal(el.dataset.layerPick);
    });
  });

  // HTML5 Drag-and-Drop Reorder on V1 Scene Clips
  $('lane-scenes').querySelectorAll('[data-scene-drag]').forEach((clipEl) => {
    const idx = Number(clipEl.dataset.sceneDrag);
    clipEl.addEventListener('dragstart', (e) => {
      if (state.toolMode === 'razor') {
        e.preventDefault();
        return;
      }
      state.dragSceneFromIdx = idx;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(idx));
    });
    clipEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      clipEl.classList.add('drag-over-clip');
    });
    clipEl.addEventListener('dragleave', () => clipEl.classList.remove('drag-over-clip'));
    clipEl.addEventListener('drop', (e) => {
      e.preventDefault();
      clipEl.classList.remove('drag-over-clip');
      const fromIdx = state.dragSceneFromIdx;
      const toIdx = idx;
      state.dragSceneFromIdx = null;
      if (fromIdx === null || fromIdx === undefined || fromIdx === toIdx) return;
      pushUndoSnapshot();
      const [moved] = p.scenes.splice(fromIdx, 1);
      p.scenes.splice(toIdx, 0, moved);
      state.selectedSceneIdx = toIdx;
      recomputeTimings();
      state.playheadSec = p.scenes[toIdx].startSec;
      scheduleSave();
      showToast('⇄ Đã đổi thứ tự cảnh', `Chuyển Cảnh ${fromIdx + 1} sang vị trí Cảnh ${toIdx + 1}.`, 100);
      hideToastDelayed(2200);
    });
  });

  // Left-edge Trim on V1 Scene Clips
  $('lane-scenes').querySelectorAll('[data-trim-left-idx]').forEach((handle) => {
    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pushUndoSnapshot();
      const idx = Number(handle.dataset.trimLeftIdx);
      const sc = p.scenes[idx];
      const startX = e.clientX;
      const origDur = sc.durationSec;
      const origTrim = sc.trimStartSec || 0;
      const onMove = (me) => {
        const deltaSec = (me.clientX - startX) / state.pxPerSec;
        const clampedDelta = Math.min(origDur - 1.5, Math.max(-origTrim, deltaSec));
        sc.trimStartSec = Math.max(0, Number((origTrim + clampedDelta).toFixed(2)));
        sc.durationSec = Math.max(1.5, Number((origDur - clampedDelta).toFixed(1)));
        recomputeTimings();
        renderTimeline();
        renderInspector();
        renderStoryboardAndTextDrawers();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        scheduleSave();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });

  // Right-edge Trim on V1 Scene Clips
  $('lane-scenes').querySelectorAll('[data-resize-idx]').forEach((handle) => {
    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pushUndoSnapshot();
      const idx = Number(handle.dataset.resizeIdx);
      const startX = e.clientX;
      const startDur = p.scenes[idx].durationSec;
      const onMove = (me) => {
        const deltaSec = (me.clientX - startX) / state.pxPerSec;
        p.scenes[idx].durationSec = Math.max(1.5, Number((startDur + deltaSec).toFixed(1)));
        recomputeTimings();
        renderTimeline();
        renderInspector();
        renderStoryboardAndTextDrawers();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        scheduleSave();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });

  // Subtitle T2 Left Offset & Right Duration Trim
  $('lane-subs').querySelectorAll('[data-sub-left-idx]').forEach((handle) => {
    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pushUndoSnapshot();
      const idx = Number(handle.dataset.subLeftIdx);
      const sc = p.scenes[idx];
      const startX = e.clientX;
      const origOff = Number(sc.capOffsetSec || 0);
      const origDur = sc.capDurationSec > 0 ? sc.capDurationSec : sc.durationSec - origOff;
      const onMove = (me) => {
        const delta = (me.clientX - startX) / state.pxPerSec;
        const nextOff = Math.max(0, Math.min(sc.durationSec - 0.8, Number((origOff + delta).toFixed(2))));
        sc.capOffsetSec = nextOff;
        sc.capDurationSec = Math.max(0.8, Number((origDur - (nextOff - origOff)).toFixed(2)));
        renderTimeline();
        updateKaraokeHighlight();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        scheduleSave({ skipRender: true });
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });

  $('lane-subs').querySelectorAll('[data-sub-right-idx]').forEach((handle) => {
    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pushUndoSnapshot();
      const idx = Number(handle.dataset.subRightIdx);
      const sc = p.scenes[idx];
      const startX = e.clientX;
      const off = Number(sc.capOffsetSec || 0);
      const origDur = sc.capDurationSec > 0 ? sc.capDurationSec : sc.durationSec - off;
      const onMove = (me) => {
        const delta = (me.clientX - startX) / state.pxPerSec;
        sc.capDurationSec = Math.max(0.8, Math.min(sc.durationSec - off, Number((origDur + delta).toFixed(2))));
        renderTimeline();
        updateKaraokeHighlight();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        scheduleSave({ skipRender: true });
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });

  updatePlayheadUI();
}

function updatePlayheadUI() {
  if (!state.project) return;
  $('playhead').style.left = `${state.playheadSec * state.pxPerSec}px`;
  $('timecode-display').textContent = fmtSmpte(state.playheadSec);
  $('duration-display').textContent = fmtSmpte(state.project.totalDurationSec);
  const pct = state.project.totalDurationSec > 0 ? (state.playheadSec / state.project.totalDurationSec) * 100 : 0;
  $('st-progress-fill').style.width = `${Math.min(100, pct)}%`;
  updateKaraokeHighlight();
}

function renderAll() {
  renderTopBar();
  renderChatMessages();
  renderStoryboardAndTextDrawers();
  renderBrandAudioFilterPanels();
  renderCanvas();
  renderInspector();
  renderTimeline();
}

function selectScene(idx, seekPlayhead = false) {
  if (!state.project?.scenes?.length) return;
  state.selectedSceneIdx = Math.max(0, Math.min(state.project.scenes.length - 1, idx));
  state.selectedOverlayId = null;
  state.inspectorMode = 'clip';
  if (seekPlayhead) {
    state.playheadSec = state.project.scenes[state.selectedSceneIdx].startSec;
    syncAudioToPlayhead();
  }
  renderCanvas();
  renderInspector();
  renderTimeline();
  renderStoryboardAndTextDrawers();
}

// --- CAPCUT DESKTOP v9.8 NLE OPERATIONS (SPLIT, Q/W RIPPLE TRIM, FREEZE, MARKER, OVERLAYS) ---
function setToolMode(mode) {
  state.toolMode = mode === 'razor' ? 'razor' : 'select';
  $('btn-tool-select')?.classList.toggle('active', state.toolMode === 'select');
  $('btn-tool-razor')?.classList.toggle('active', state.toolMode === 'razor');
  $('timeline-tracks')?.classList.toggle('razor-mode', state.toolMode === 'razor');
}

function guardV1Unlocked() {
  if (state.lockedTracks.scenes) {
    showToast('🔒 Track V1 đang khóa', 'Bấm mở khóa (🔓) ở đầu Track V1 trước khi cắt hoặc xóa phân cảnh.', 100, true);
    hideToastDelayed(2200);
    return false;
  }
  return true;
}

function deleteLeftAtPlayhead() {
  if (!guardV1Unlocked()) return;
  const p = state.project;
  if (!p?.scenes?.length) return;
  const idx = sceneAtTime(state.playheadSec);
  const sc = p.scenes[idx];
  const cutIn = state.playheadSec - sc.startSec;
  const remain = sc.endSec - state.playheadSec;
  if (cutIn < 0.4 || remain < 1.5) {
    showToast('⇤ Không thể Xóa trái (Q)', 'Đặt kim thời gian cách đầu cảnh >= 0.4s và còn lại >= 1.5s.', 100, true);
    hideToastDelayed(2400);
    return;
  }
  pushUndoSnapshot();
  sc.trimStartSec = Number(((sc.trimStartSec || 0) + cutIn).toFixed(2));
  sc.durationSec = Number(remain.toFixed(2));
  recomputeTimings();
  state.playheadSec = sc.startSec;
  scheduleSave();
  showToast('⇤ Đã Xóa bên trái (Q)', `Cắt bỏ ${cutIn.toFixed(1)}s đầu Cảnh ${idx + 1}.`, 100);
  hideToastDelayed(2000);
}

function deleteRightAtPlayhead() {
  if (!guardV1Unlocked()) return;
  const p = state.project;
  if (!p?.scenes?.length) return;
  const idx = sceneAtTime(state.playheadSec);
  const sc = p.scenes[idx];
  const keepDur = state.playheadSec - sc.startSec;
  const removed = sc.endSec - state.playheadSec;
  if (keepDur < 1.5 || removed < 0.4) {
    showToast('⇥ Không thể Xóa phải (W)', 'Đặt kim thời gian sao cho phần giữ lại >= 1.5s.', 100, true);
    hideToastDelayed(2400);
    return;
  }
  pushUndoSnapshot();
  sc.durationSec = Number(keepDur.toFixed(2));
  recomputeTimings();
  state.playheadSec = sc.endSec;
  scheduleSave();
  showToast('⇥ Đã Xóa bên phải (W)', `Cắt bỏ ${removed.toFixed(1)}s cuối Cảnh ${idx + 1}.`, 100);
  hideToastDelayed(2000);
}

function freezeCurrentScene() {
  if (!guardV1Unlocked()) return;
  const p = state.project;
  const sc = currentScene();
  if (!p || !sc) return;
  pushUndoSnapshot();
  const frozen = structuredClone(sc);
  frozen.id = `freeze-${Date.now().toString(36)}`;
  frozen.durationSec = 3.0;
  frozen.animation = 'none';
  frozen.badge = `❄ DỪNG HÌNH · ${sc.badge || ''}`.slice(0, 34);
  frozen.voicePartFile = '';
  p.scenes.splice(state.selectedSceneIdx + 1, 0, frozen);
  state.selectedSceneIdx += 1;
  recomputeTimings();
  state.playheadSec = p.scenes[state.selectedSceneIdx].startSec;
  scheduleSave();
  showToast('❄ Đã tạo Dừng hình (Freeze)', 'Chèn khung dừng hình 3.0s ngay sau cảnh đang chọn.', 100);
  hideToastDelayed(2200);
}

function addTimelineMarker() {
  const p = state.project;
  if (!p) return;
  pushUndoSnapshot();
  p.markers = p.markers || [];
  const label = `M${p.markers.length + 1}`;
  p.markers.push({
    id: `mk-${Date.now().toString(36)}`,
    timeSec: Number(state.playheadSec.toFixed(2)),
    label,
  });
  scheduleSave();
  showToast('🚩 Đã thêm Điểm đánh dấu (M)', `${label} tại ${fmtSmpte(state.playheadSec)}`, 100);
  hideToastDelayed(1800);
}

function addFreeformOverlay(preset) {
  const sc = currentScene();
  if (!sc || !state.project) return;
  pushUndoSnapshot();
  const { designW, designH } = getDesignDims();
  sc.overlays = sc.overlays || [];
  const defs = {
    arrow: { kind: 'arrow', text: 'CHÚ Ý TẠI ĐÂY', tone: 'red', x: Math.round(designW * 0.62), y: Math.round(designH * 0.36) },
    ok: { kind: 'sticker', text: '✅ HỢP LỆ 100%', tone: 'green', x: Math.round(designW * 0.66), y: Math.round(designH * 0.28) },
    ban: { kind: 'sticker', text: '🚫 CẤM MANG', tone: 'red', x: Math.round(designW * 0.66), y: Math.round(designH * 0.28) },
    hot: { kind: 'sticker', text: '🔥 LƯU Ý MỚI', tone: 'amber', x: Math.round(designW * 0.5), y: Math.round(designH * 0.26) },
    text: { kind: 'sticker', text: '✎ VĂN BẢN MẶC ĐỊNH', tone: 'cyan', x: Math.round(designW * 0.5), y: Math.round(designH * 0.5) },
  };
  const cfg = defs[preset] || defs.hot;
  const newOv = {
    id: `ov-${Date.now().toString(36)}`,
    src: '',
    scale: 1,
    rotate: preset === 'ok' || preset === 'ban' ? -6 : 0,
    opacity: 1,
    ...cfg,
  };
  sc.overlays.push(newOv);
  state.selectedOverlayId = newOv.id;
  state.inspectorOpen = true;
  state.inspectorMode = 'clip';
  switchInspectorTab('transform');
  scheduleSave();
}

function splitSceneAtPlayhead() {
  if (!guardV1Unlocked()) return;
  const p = state.project;
  if (!p?.scenes?.length) return;
  const idx = sceneAtTime(state.playheadSec);
  const sc = p.scenes[idx];
  if (sc.durationSec < 3.0) {
    showToast('Cảnh quá ngắn để tách', 'Cảnh cần dài tối thiểu 3 giây để tách đôi.', 100, true);
    hideToastDelayed(2600);
    return;
  }

  pushUndoSnapshot();
  let offsetInScene = state.playheadSec - sc.startSec;
  if (offsetInScene < 1.0 || sc.durationSec - offsetInScene < 1.0) {
    offsetInScene = Number((sc.durationSec / 2).toFixed(1));
  }
  const durA = Number(offsetInScene.toFixed(1));
  const durB = Number(Math.max(1.5, sc.durationSec - durA).toFixed(1));

  const splitSentences = (txt) => {
    const parts = String(txt || '').split(/(?<=[.!?।…\n])\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const mid = Math.ceil(parts.length / 2);
      return [parts.slice(0, mid).join(' '), parts.slice(mid).join(' ')];
    }
    return [txt, txt];
  };

  const [narA, narB] = splitSentences(sc.narration);
  const [capA, capB] = splitSentences(sc.caption);

  const cloneB = structuredClone(sc);
  cloneB.id = `scene-${Date.now().toString(36)}`;
  cloneB.durationSec = durB;
  cloneB.narration = narB;
  cloneB.caption = capB;
  cloneB.voicePartFile = '';
  if (cloneB.cards?.length >= 2) {
    const midCard = Math.ceil(cloneB.cards.length / 2);
    sc.cards = sc.cards.slice(0, midCard);
    cloneB.cards = cloneB.cards.slice(midCard);
  }

  sc.durationSec = durA;
  sc.narration = narA;
  sc.caption = capA;
  sc.voicePartFile = '';

  p.scenes.splice(idx + 1, 0, cloneB);
  recomputeTimings();
  state.selectedSceneIdx = idx + 1;
  state.playheadSec = p.scenes[idx + 1].startSec;
  scheduleSave();
  showToast('✂ Đã tách phân cảnh', `Tách Cảnh ${idx + 1} thành 2 cảnh (${durA}s + ${durB}s).`, 100);
  hideToastDelayed(2400);
}

function moveSceneOrder(idx, dir) {
  if (!guardV1Unlocked()) return;
  const p = state.project;
  const target = idx + dir;
  if (!p || target < 0 || target >= p.scenes.length) return;
  pushUndoSnapshot();
  [p.scenes[idx], p.scenes[target]] = [p.scenes[target], p.scenes[idx]];
  state.selectedSceneIdx = target;
  recomputeTimings();
  state.playheadSec = p.scenes[target].startSec;
  scheduleSave();
}

function duplicateSceneAt(idx) {
  if (!guardV1Unlocked()) return;
  const p = state.project;
  if (!p?.scenes[idx]) return;
  pushUndoSnapshot();
  const clone = structuredClone(p.scenes[idx]);
  clone.id = `scene-${Date.now().toString(36)}`;
  p.scenes.splice(idx + 1, 0, clone);
  state.selectedSceneIdx = idx + 1;
  recomputeTimings();
  state.playheadSec = p.scenes[idx + 1].startSec;
  scheduleSave();
}

function deleteSceneAt(idx) {
  if (!guardV1Unlocked()) return;
  const p = state.project;
  if (!p || p.scenes.length <= 1) return;
  pushUndoSnapshot();
  p.scenes.splice(idx, 1);
  state.selectedSceneIdx = Math.max(0, Math.min(p.scenes.length - 1, idx));
  recomputeTimings();
  state.playheadSec = p.scenes[state.selectedSceneIdx].startSec;
  scheduleSave();
}

function addPresetScene(presetType = 'checklist') {
  const p = state.project;
  if (!p) return;
  pushUndoSnapshot();
  const num = p.scenes.length + 1;
  const templates = {
    'hero-alert': {
      type: 'hero-alert',
      badge: `⚡ ĐIỂM NHẤN 0${num}`,
      badgeTone: 'green',
      headline: 'TIÊU ĐỀ MỞ ĐẦU ẤN TƯỢNG',
      subtext: p.brand?.name || 'AI STUDIO',
      narration: 'Nhập câu mở đầu thu hút sự chú ý trong ba giây đầu tiên.',
      caption: 'Câu mở đầu thu hút trong 3 giây đầu tiên.',
      cards: [],
      durationSec: 8,
    },
    compare: {
      type: 'compare',
      badge: `SO SÁNH 0${num}`,
      badgeTone: 'amber',
      headline: 'ĐỐI CHIẾU ĐÚNG & SAI',
      subtext: '',
      narration: 'Lưu ý sự khác biệt giữa cách làm đúng quy định và sai lầm thường gặp.',
      caption: 'Đối chiếu rõ cách làm đúng và sai lầm phổ biến.',
      cards: [
        { tone: 'green', tag: '✓ NÊN LÀM', title: 'ĐÚNG QUY ĐỊNH', desc: 'Mô tả ngắn gọn phương án chuẩn.' },
        { tone: 'red', tag: '✕ TRÁNH NGAY', title: 'SAI LẦM DỄ MẮC', desc: 'Mô tả rủi ro cần tránh.' },
      ],
      durationSec: 10,
    },
    meters: {
      type: 'meters',
      badge: `THÔNG SỐ 0${num}`,
      badgeTone: 'green',
      headline: 'MỨC GIỚI HẠN QUAN TRỌNG',
      limitLabel: 'Mức khuyến nghị',
      limitValue: '100%',
      formula: 'Công thức / Lưu ý nhanh cho người xem',
      narration: 'Kiểm tra kỹ các ngưỡng thông số dưới đây trước khi thực hiện.',
      caption: 'Kiểm tra các mức giới hạn quan trọng.',
      cards: [
        { tone: 'green', title: 'Mức an toàn', tag: '✓ HỢP LỆ', barPct: 60 },
        { tone: 'amber', title: 'Mức cần lưu ý', tag: '! KIỂM TRA', barPct: 82 },
      ],
      durationSec: 10,
    },
    cta: {
      type: 'cta',
      badge: '📌 LƯU NGAY VIDEO NÀY',
      badgeTone: 'green',
      headline: p.brand?.name || 'LIÊN HỆ HỖ TRỢ NGAY',
      subtext: p.brand?.subtitle || '',
      narration: `Lưu ngay video này và liên hệ ${p.brand?.name || 'chúng tôi'} qua hotline để được hỗ trợ nhanh nhất!`,
      caption: `Liên hệ ${p.brand?.name || 'ngay'} · Hotline ${p.brand?.hotline || ''}`,
      cards: [
        { tone: 'green', title: 'Tư vấn nhanh chóng 24/7' },
        { tone: 'green', title: 'Hỗ trợ thủ tục trọn gói A–Z' },
      ],
      durationSec: 9,
    },
    checklist: {
      type: 'checklist',
      badge: `BƯỚC THỰC HIỆN 0${num}`,
      badgeTone: 'green',
      headline: 'QUY TRÌNH 3 BƯỚC NHANH',
      subtext: '',
      narration: 'Thực hiện lần lượt theo các bước đơn giản dưới đây.',
      caption: 'Thực hiện lần lượt theo các bước dưới đây.',
      cards: [
        { tone: 'green', icon: '1', title: 'BƯỚC 1: CHUẨN BỊ', desc: 'Mô tả ngắn gọn thao tác đầu tiên.' },
        { tone: 'green', icon: '2', title: 'BƯỚC 2: XÁC NHẬN', desc: 'Mô tả ngắn gọn thao tác tiếp theo.' },
      ],
      durationSec: 10,
    },
  };
  const tpl = templates[presetType] || templates.checklist;
  p.scenes.push({
    id: `scene-${Date.now().toString(36)}`,
    animation: 'slide-up',
    transition: 'dissolve',
    transitionDur: 0.35,
    layout: {},
    overlays: [],
    ...tpl,
  });
  state.selectedSceneIdx = p.scenes.length - 1;
  state.inspectorOpen = true;
  state.inspectorMode = 'clip';
  recomputeTimings();
  state.playheadSec = p.scenes[state.selectedSceneIdx].startSec;
  scheduleSave();
}

// --- INLINE DOUBLE-CLICK CANVAS TEXT MODAL ---
function openInlineTextModal(layerKey) {
  const sc = currentScene();
  if (!sc) return;
  if (layerKey === 'cards') {
    state.inspectorOpen = true;
    state.inspectorMode = 'clip';
    switchInspectorTab('content');
    renderInspector();
    return;
  }
  state.inlineOverlayId = null;
  state.inlineEditTarget = layerKey;
  const labels = { badge: 'Nhãn trên (Badge)', headline: 'Tiêu đề lớn (Headline)', caption: 'Phụ đề hiển thị (Caption)' };
  $('inline-edit-title').textContent = `✎ Sửa nhanh: ${labels[layerKey] || layerKey}`;
  $('inline-edit-textarea').value = layerKey === 'badge' ? sc.badge : layerKey === 'headline' ? sc.headline : sc.caption;
  $('inline-text-modal').style.display = 'flex';
  setTimeout(() => $('inline-edit-textarea').focus(), 30);
}

function saveInlineTextModal() {
  const sc = currentScene();
  if (!sc) return;
  const val = $('inline-edit-textarea').value;
  if (state.inlineOverlayId) {
    const ov = (sc.overlays || []).find((o) => o.id === state.inlineOverlayId);
    if (ov) {
      pushUndoSnapshot();
      ov.text = val.trim();
      state.inlineOverlayId = null;
      $('inline-text-modal').style.display = 'none';
      scheduleSave();
      return;
    }
  }
  const key = state.inlineEditTarget;
  if (!key) return;
  pushUndoSnapshot();
  if (key === 'badge') sc.badge = val.trim();
  else if (key === 'headline') sc.headline = val;
  else if (key === 'caption') sc.caption = val;
  $('inline-text-modal').style.display = 'none';
  scheduleSave();
}

// --- CONVERSATIONAL AI CHAT ---
async function sendChatMessage(overrideText) {
  const input = $('chat-input');
  const text = (overrideText !== undefined ? overrideText : input.value).trim();
  if (!text || state.chatBusy || !state.project) return;

  pushUndoSnapshot();
  if (overrideText === undefined) input.value = '';
  state.chatBusy = true;
  $('btn-send-chat').disabled = true;
  $('btn-send-chat').textContent = 'Đang xử lý...';

  state.project.chatHistory = [...(state.project.chatHistory || []), { id: 'tmp', role: 'user', text }];
  renderChatMessages();

  try {
    const providerId = $('chat-provider-select').value;
    const res = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ message: text, providerId }),
    });
    state.project = res.project;
    if (res.changed) {
      state.selectedSceneIdx = 0;
      state.playheadSec = 0;
    }
    renderAll();
  } catch (err) {
    state.project.chatHistory = [
      ...(state.project.chatHistory || []).filter((m) => m.id !== 'tmp'),
      { id: 'u-' + Date.now(), role: 'user', text },
      { id: 'err-' + Date.now(), role: 'assistant', provider: 'System', model: 'Error', text: `✕ Lỗi: ${err.message}` },
    ];
    renderChatMessages();
  } finally {
    state.chatBusy = false;
    $('btn-send-chat').disabled = false;
    $('btn-send-chat').textContent = 'Gửi ↵';
  }
}

async function handleServerUndo() {
  if (!state.project) return;
  try {
    const res = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/undo`, { method: 'POST', body: '{}' });
    state.project = res.project;
    state.selectedSceneIdx = 0;
    renderAll();
    showToast('Đã hoàn tác AI', 'Khôi phục kịch bản trước chỉnh sửa AI.', 100);
    hideToastDelayed(3000);
  } catch (err) {
    alert(err.message);
  }
}

// --- PLAYBACK: VOICE + INSTANT DEFAULT BGM + VIDEO B-ROLL + LIVE KARAOKE ---
function syncAudioToPlayhead() {
  const p = state.project;
  const sc = currentScene();
  if (!p) return;
  const vAudio = $('preview-voice');
  const bAudio = $('preview-bgm');
  vAudio.muted = state.muteVoice;
  bAudio.muted = state.muteBgm;

  if (p.audio.voiceFile) {
    const vUrl = `/api/projects/${encodeURIComponent(p.slug)}/files/${p.audio.voiceFile}`;
    if (!vAudio.src.includes(vUrl)) vAudio.src = vUrl;
    if (Number.isFinite(state.playheadSec)) {
      try {
        vAudio.currentTime = state.playheadSec;
      } catch {}
    }
  }

  if (p.audio.bgmEnabled !== false) {
    const bUrl = p.audio.bgmFile
      ? `/api/projects/${encodeURIComponent(p.slug)}/files/${p.audio.bgmFile}`
      : `/api/projects/${encodeURIComponent(p.slug)}/default-bgm.wav`;
    if (!bAudio.src.includes(bUrl)) bAudio.src = bUrl;
    const baseVol = Math.min(1, Number(p.audio.bgmVolume ?? 0.16));
    const duckFactor = p.audio.duck !== false && p.audio.voiceFile && !state.muteVoice ? 0.62 : 1.0;
    bAudio.volume = Math.max(0, Math.min(1, baseVol * duckFactor));
    try {
      bAudio.currentTime = state.playheadSec % (bAudio.duration || 45);
    } catch {}
  }

  const bgVid = $('stage-bg-video');
  if (p.backdrop?.video && bgVid.style.display !== 'none') {
    try {
      bgVid.currentTime = state.playheadSec % (bgVid.duration || 30);
    } catch {}
  }

  const scBgVid = $('stage-scene-bg-video');
  if (sc?.bgVideo && scBgVid.style.display !== 'none') {
    const scRel = Math.max(0, (sc.trimStartSec || 0) + (state.playheadSec - sc.startSec));
    try {
      scBgVid.currentTime = scRel % (scBgVid.duration || 30);
    } catch {}
  }
}

function togglePlayback() {
  if (!state.project) return;
  state.isPlaying = !state.isPlaying;
  $('btn-play-pause').textContent = state.isPlaying ? '⏸' : '▶';
  const vAudio = $('preview-voice');
  const bAudio = $('preview-bgm');
  const bgVid = $('stage-bg-video');
  const scBgVid = $('stage-scene-bg-video');

  if (state.isPlaying) {
    $('preview-scene-voice')?.pause();
    if (state.playheadSec >= state.project.totalDurationSec - 0.1) state.playheadSec = 0;
    syncAudioToPlayhead();
    if (state.project.audio.voiceFile && !state.muteVoice) vAudio.play().catch(() => {});
    if (state.project.audio.bgmEnabled !== false && !state.muteBgm) bAudio.play().catch(() => {});
    if (state.project.backdrop?.video) bgVid.play().catch(() => {});
    if (currentScene()?.bgVideo) scBgVid.play().catch(() => {});

    state.lastTickMs = performance.now();
    const tick = (now) => {
      if (!state.isPlaying) return;
      const dt = (now - state.lastTickMs) / 1000;
      state.lastTickMs = now;
      state.playheadSec += dt;

      const fadeSec = Number(state.project.audio.fadeOut ?? 1.5);
      const rem = state.project.totalDurationSec - state.playheadSec;
      if (fadeSec > 0 && rem < fadeSec && rem >= 0) {
        const baseVol = Math.min(1, Number(state.project.audio.bgmVolume ?? 0.16));
        bAudio.volume = Math.max(0, baseVol * (rem / fadeSec));
      }

      if (state.playheadSec >= state.project.totalDurationSec) {
        state.playheadSec = state.project.totalDurationSec;
        togglePlayback();
        return;
      }
      const activeIdx = sceneAtTime(state.playheadSec);
      if (activeIdx !== state.selectedSceneIdx) {
        state.selectedSceneIdx = activeIdx;
        const nextSc = state.project.scenes[activeIdx];
        renderCanvas();
        renderInspector();
        renderStoryboardAndTextDrawers();
        if (nextSc?.bgVideo) {
          syncAudioToPlayhead();
          scBgVid.play().catch(() => {});
        }
        triggerCanvasAnimPreview(nextSc?.animation, nextSc?.transition);
      }
      updatePlayheadUI();
      state.rafId = requestAnimationFrame(tick);
    };
    state.rafId = requestAnimationFrame(tick);
  } else {
    cancelAnimationFrame(state.rafId);
    vAudio.pause();
    bAudio.pause();
    bgVid.pause();
    scBgVid.pause();
    updateKaraokeHighlight();
  }
}

// --- CAPCUT CANVAS GIZMO & RESIZERS ---
function setupCanvasInteractions() {
  $('stage-design-inner')?.addEventListener('mousedown', (e) => {
    if (!e.target.closest('.ov-item') && !e.target.closest('.draggable-layer')) {
      if (state.selectedOverlayId) {
        state.selectedOverlayId = null;
        renderFreeformOverlays();
      }
    }
  });

  document.querySelectorAll('.draggable-layer').forEach((el) => {
    const key = el.dataset.layer;

    el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      openInlineTextModal(key);
    });

    const rotHandle = el.querySelector('.rotate-handle');
    if (rotHandle) {
      rotHandle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.selectedOverlayId = null;
        state.inspectorMode = 'clip';
        state.selectedLayer = key;
        const sc = currentScene();
        if (!sc) return;
        pushUndoSnapshot();
        const lay = ensureLayerObj(sc, key);
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const startAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
        const origRot = Number(lay.rotate || 0);

        renderCanvas();
        renderInspector();

        const onMove = (me) => {
          const curAngle = (Math.atan2(me.clientY - cy, me.clientX - cx) * 180) / Math.PI;
          let diff = curAngle - startAngle;
          if (diff > 180) diff -= 360;
          if (diff < -180) diff += 360;
          let nextRot = Math.max(-45, Math.min(45, Math.round(origRot + diff)));
          if ($('toggle-snap-guides').checked && Math.abs(nextRot) <= 3) nextRot = 0;
          lay.rotate = nextRot;
          $('drag-coords').textContent = `${key}: Xoay ${nextRot}°`;
          renderCanvas();
          renderInspector();
        };
        const onUp = () => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          scheduleSave();
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });
    }

    el.querySelectorAll('.resize-handle').forEach((handle) => {
      handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.selectedOverlayId = null;
        state.inspectorMode = 'clip';
        state.selectedLayer = key;
        const sc = currentScene();
        if (!sc) return;
        pushUndoSnapshot();
        const lay = ensureLayerObj(sc, key);
        const startX = e.clientX;
        const startY = e.clientY;
        const origScale = Number(lay.scale || 1);
        const dir = handle.dataset.handle;
        const signX = dir.includes('w') ? -1 : 1;
        const signY = dir.includes('n') ? -1 : 1;

        renderCanvas();
        renderInspector();

        const onMove = (me) => {
          const delta = (me.clientX - startX) * signX + (me.clientY - startY) * signY;
          const nextScale = Math.max(0.4, Math.min(2.2, Number((origScale + delta / 220).toFixed(2))));
          lay.scale = nextScale;
          $('drag-coords').textContent = `${key}: Tỷ lệ ${Math.round(nextScale * 100)}%`;
          renderCanvas();
          renderInspector();
        };
        const onUp = () => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          scheduleSave();
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });
    });

    el.addEventListener('mousedown', (e) => {
      if (e.target.classList.contains('resize-handle') || e.target.classList.contains('rotate-handle')) return;
      e.preventDefault();
      state.selectedOverlayId = null;
      state.inspectorMode = 'clip';
      state.selectedLayer = key;
      const sc = currentScene();
      if (!sc) return;
      pushUndoSnapshot();
      const lay = ensureLayerObj(sc, key);
      const startX = e.clientX;
      const startY = e.clientY;
      const origDx = lay.dx || 0;
      const origDy = lay.dy || 0;
      const inner = $('stage-design-inner');
      const { designW } = getDesignDims();
      const rect = inner.getBoundingClientRect();
      const invScale = designW / Math.max(1, rect.width);

      renderCanvas();
      renderInspector();

      const onMove = (me) => {
        let nextDx = Math.round(origDx + (me.clientX - startX) * invScale);
        let nextDy = Math.round(origDy + (me.clientY - startY) * invScale);

        const snapOn = $('toggle-snap-guides').checked;
        let snappedV = false;
        let snappedH = false;
        if (snapOn) {
          if (Math.abs(nextDx) <= 14) {
            nextDx = 0;
            snappedV = true;
          }
          if (Math.abs(nextDy) <= 14) {
            nextDy = 0;
            snappedH = true;
          }
        }
        $('snap-guide-v').classList.toggle('hidden', !snappedV);
        $('snap-guide-h').classList.toggle('hidden', !snappedH);

        lay.dx = nextDx;
        lay.dy = nextDy;
        $('drag-coords').textContent = `${key}: X=${nextDx}, Y=${nextDy} · ${Math.round((lay.scale || 1) * 100)}%`;
        renderCanvas();
        renderInspector();
      };
      const onUp = () => {
        $('snap-guide-v').classList.add('hidden');
        $('snap-guide-h').classList.add('hidden');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        scheduleSave();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  });

  if (typeof ResizeObserver !== 'undefined' && $('stage-frame')) {
    const ro = new ResizeObserver(() => updateStageScaler());
    ro.observe($('stage-frame'));
  }
}

// --- CAPCUT EXPORT DIALOG & MIC RECORDER ---
function openCcExportModal() {
  const p = state.project;
  if (!p) return;
  const { designW, designH } = getDesignDims();
  $('exp-title').value = p.title || p.slug;
  $('cc-exp-cover-badge').textContent = `Ảnh bìa · ${designW}×${designH}`;
  $('cc-exp-cover-title').textContent = p.scenes[0]?.headline || p.title;
  const estMb = Math.max(2.4, p.totalDurationSec * 0.24).toFixed(1);
  $('cc-exp-summary').textContent = `Thời lượng: ${fmtSmpte(p.totalDurationSec)} · Ước tính: ~${estMb} MB`;
  $('cc-export-modal').style.display = 'flex';
}

async function runConfirmedCcExport() {
  const p = state.project;
  if (!p) return;
  const wantVideo = $('exp-chk-video').checked;
  const wantCapCut = $('exp-chk-capcut').checked;
  const resolution = $('exp-resolution').value;
  const fps = Number($('exp-fps').value || 30);
  p.title = $('exp-title').value.trim() || p.title;

  if (!wantVideo && !wantCapCut) {
    return alert('Hãy chọn ít nhất 1 mục xuất (Xuất video MP4 hoặc Gói dự án CapCut PC).');
  }
  if (wantVideo && resolution === '1080p' && p.status !== 'approved') {
    const ok = confirm('Dự án đang ở trạng thái "Bản nháp" (Cổng duyệt Bước 3). Duyệt bản nháp này và Xuất ngay?');
    if (!ok) return;
    p.status = 'approved';
  }
  $('cc-export-modal').style.display = 'none';

  try {
    await flushSaveNow();
    if (wantVideo) {
      const { job } = await api(`/api/projects/${encodeURIComponent(p.slug)}/render-mp4`, {
        method: 'POST',
        body: JSON.stringify({
          quality: resolution === '720p' ? 'draft' : 'standard',
          resolution,
          fps,
          force: resolution === '720p',
        }),
      });
      await pollJob(job.id, `🎬 Đang xuất Video MP4 (${resolution} · ${fps}fps)`, (res) => {
        if (res?.project) {
          state.project = res.project;
          state.inspectorMode = 'clip';
          switchInspectorTab('anim');
          renderAll();
        }
      });
    }
    if (wantCapCut) {
      const { job } = await api(`/api/projects/${encodeURIComponent(p.slug)}/export-capcut`, {
        method: 'POST',
        body: JSON.stringify({ installCapCut: $('exp-chk-install-cc').checked }),
      });
      await pollJob(job.id, '📦 Đang xuất dự án CapCut PC tách lẻ từng thẻ', (res) => {
        if (res?.project) {
          state.project = res.project;
          state.inspectorMode = 'clip';
          switchInspectorTab('anim');
          renderAll();
        }
      });
    }
  } catch (err) {
    alert(err.message);
  }
}

async function toggleMicRecording() {
  const btn = $('btn-toggle-mic-rec');
  if (state.micRecorder && state.micRecorder.state === 'recording') {
    state.micRecorder.stop();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return alert('Trình duyệt không hỗ trợ thu âm Micro trực tiếp.');
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    state.micChunks = [];
    const rec = new MediaRecorder(stream);
    state.micRecorder = rec;
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) state.micChunks.push(e.data);
    };
    rec.onstop = async () => {
      clearInterval(state.micTimerId);
      stream.getTracks().forEach((t) => t.stop());
      btn.textContent = '● Bắt đầu ghi âm';
      $('mic-status').textContent = 'Đang lưu bản thu vào Track A1...';
      const blob = new Blob(state.micChunks, { type: 'audio/webm' });
      const file = new File([blob], `voice-record-${Date.now()}.webm`, { type: 'audio/webm' });
      const dataBase64 = await fileToBase64(file);
      const res = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/upload`, {
        method: 'POST',
        body: JSON.stringify({ kind: 'voice', filename: file.name, dataBase64 }),
      });
      state.project = res.project;
      renderAll();
      $('mic-modal').style.display = 'none';
      showToast('🎙 Đã lưu bản ghi âm!', 'Đã đặt giọng thu trực tiếp lên Track A1.', 100);
      hideToastDelayed(3000);
    };
    rec.start();
    state.micStartMs = Date.now();
    btn.textContent = '■ Dừng & Lưu vào A1';
    $('mic-status').textContent = 'Đang thu âm... Hãy đọc lời thoại của bạn.';
    state.micTimerId = setInterval(() => {
      $('mic-timer').textContent = fmtTime((Date.now() - state.micStartMs) / 1000);
    }, 100);
  } catch (err) {
    alert(`Không mở được Micro: ${err.message}`);
  }
}

// --- MULTI-AI SETTINGS MODAL ---
function populateProviderSelects() {
  if (!state.config) return;
  const providers = Object.values(state.config.providers);
  const cliList = providers.filter((p) => p.protocol === 'cli');
  const apiList = providers.filter((p) => p.protocol !== 'cli');

  const formatOpt = (p) => {
    const tag = p.protocol === 'cli' ? (p.cliInstalled ? ' [✓ Đã cài]' : ' [Chưa cài]') : '';
    return `<option value="${escapeAttr(p.id)}" ${p.id === state.config.activeProvider ? 'selected' : ''}>${escapeText(p.label)}${tag}</option>`;
  };

  $('cfg-provider').innerHTML = `
    <optgroup label="Tài khoản đăng nhập sẵn (CLI)">
      ${cliList.map(formatOpt).join('')}
    </optgroup>
    <optgroup label="API Key, Managed Gateway & Local Server">
      ${apiList.map(formatOpt).join('')}
    </optgroup>`;

  $('chat-provider-select').innerHTML = providers
    .map((p) => {
      const badge = p.protocol === 'cli' ? (p.cliInstalled ? '[CLI ✓]' : '[CLI]') : '';
      return `<option value="${escapeAttr(p.id)}" ${p.id === state.config.activeProvider ? 'selected' : ''}>${badge} ${escapeText(p.id)} · ${escapeText(p.model)}</option>`;
    })
    .join('');
}

function openAiModal() {
  if (!state.config) return;
  populateProviderSelects();
  fillProviderModalFields(state.config.activeProvider);
  $('cfg-test-result').style.display = 'none';
  $('ai-modal').style.display = 'flex';
}

function fillProviderModalFields(pid) {
  const p = state.config.providers[pid];
  if (!p) return;
  $('cfg-model').value = p.model || '';
  $('cfg-baseurl').value = p.baseUrl || '';
  $('cfg-apikey').value = p.apiKey || '';
  $('cfg-headers').value = p.customHeaders || '';

  const isCli = p.protocol === 'cli';
  const isDemo = p.protocol === 'demo';
  const supportsModels = p.protocol === 'anthropic' || p.protocol === 'openai';
  $('cfg-baseurl-wrap').style.display = isCli || isDemo ? 'none' : 'block';
  $('cfg-apikey-wrap').style.display = isCli || isDemo ? 'none' : 'block';
  $('cfg-headers-wrap').style.display = isCli || isDemo ? 'none' : 'block';
  $('btn-import-claude-cfg').style.display = pid === 'anthropic' ? 'inline-block' : 'none';
  $('btn-fetch-models').style.display = supportsModels ? 'inline-block' : 'none';

  const cliBox = $('cfg-cli-status');
  if (isCli) {
    cliBox.style.display = 'block';
    cliBox.textContent = p.cliInstalled
      ? `✓ Đã phát hiện ${p.cliBinary} CLI tại: ${p.cliPath}\nDùng trực tiếp tài khoản đã đăng nhập.`
      : `⚠ Chưa cài ${p.cliBinary} CLI trên máy.\nChạy lệnh: ${p.installHint}`;
  } else {
    cliBox.style.display = 'none';
  }

  $('cfg-model-chips').innerHTML = (p.suggestedModels || [])
    .map((m) => `<button type="button" class="chip" data-pick-model="${escapeAttr(m)}">${escapeText(m)}</button>`)
    .join('');
  $('cfg-model-chips').querySelectorAll('[data-pick-model]').forEach((b) => {
    b.addEventListener('click', () => {
      $('cfg-model').value = b.dataset.pickModel;
    });
  });
}

async function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function loadProjectBySlug(slug) {
  const { project } = await api(`/api/projects/${encodeURIComponent(slug)}`);
  state.project = project;
  state.selectedSceneIdx = 0;
  state.selectedOverlayId = null;
  state.inspectorMode = 'clip';
  state.playheadSec = 0;
  state.undoStack = [];
  state.redoStack = [];
  renderAll();
}

function switchLeftDrawerTab(tabId) {
  state.leftCollapsed = false;
  syncWorkspaceGridClasses();
  document.querySelectorAll('.rail-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.drawer-tab').forEach((t) => t.classList.toggle('active', t.id === `tab-${tabId}`));
  setTimeout(updateStageScaler, 20);
}

function switchInspectorTab(itabId) {
  state.activeInspTab = itabId;
  state.inspectorMode = 'clip';
  document.querySelectorAll('.insp-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.itab === itabId));
  document.querySelectorAll('.insp-pane').forEach((p) => p.classList.toggle('active', p.id === `itab-${itabId}`));
  renderInspector();
}

function openVideoPreviewModal(title, videoUrl) {
  if ($('video-modal-title')) $('video-modal-title').textContent = title;
  const player = $('rendered-video-player');
  player.src = videoUrl;
  $('video-modal').style.display = 'flex';
  player.play().catch(() => {});
}

async function bootstrap() {
  const [{ config }, { projects }] = await Promise.all([api('/api/config'), api('/api/projects')]);
  state.config = config;
  state.projects = projects;
  populateProviderSelects();
  if (projects.length) {
    await loadProjectBySlug(projects[0].slug);
  }
}

function wireEvents() {
  // CapCut Top Menu Dropdown & Shortcuts Modal
  $('btn-cc-menu')?.addEventListener('click', (e) => {
    e.stopPropagation();
    $('cc-dropdown-menu').classList.toggle('hidden');
  });
  window.addEventListener('click', () => $('cc-dropdown-menu')?.classList.add('hidden'));
  document.querySelectorAll('[data-menu-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.menuAct;
      if (act === 'new') $('btn-new-project').click();
      else if (act === 'duplicate-project') {
        if (!state.project) return;
        api(`/api/projects/${encodeURIComponent(state.project.slug)}/duplicate`, { method: 'POST', body: '{}' })
          .then((res) => {
            state.projects = res.projects;
            state.project = res.project;
            state.selectedSceneIdx = 0;
            state.playheadSec = 0;
            renderAll();
            showToast('⧉ Đã nhân bản dự án', res.project.title, 100);
            hideToastDelayed(2400);
          })
          .catch((err) => alert(err.message));
      } else if (act === 'delete-project') {
        if (!state.project) return;
        if (!confirm(`Xóa vĩnh viễn dự án "${state.project.title}"?`)) return;
        api(`/api/projects/${encodeURIComponent(state.project.slug)}`, { method: 'DELETE' })
          .then(async (res) => {
            state.projects = res.projects;
            if (res.projects.length) await loadProjectBySlug(res.projects[0].slug);
            showToast('🗑 Đã xóa dự án', res.deletedSlug, 100);
            hideToastDelayed(2400);
          })
          .catch((err) => alert(err.message));
      } else if (act === 'import-raw') {
        switchLeftDrawerTab('scenes');
        $('upload-raw-footage')?.click();
      } else if (act === 'project-details') {
        state.inspectorOpen = true;
        state.inspectorMode = 'project';
        renderInspector();
      } else if (act === 'shortcuts') {
        $('shortcuts-modal').style.display = 'flex';
      } else if (act === 'export-capcut') {
        $('btn-export-capcut').click();
      }
    });
  });

  $('btn-shortcuts-modal')?.addEventListener('click', () => ($('shortcuts-modal').style.display = 'flex'));
  $('btn-close-shortcuts')?.addEventListener('click', () => ($('shortcuts-modal').style.display = 'none'));

  // Left CapCut Horizontal Category Bar + Sub-Tree Navigation
  document.querySelectorAll('.rail-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchLeftDrawerTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-media-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-media-sec]').forEach((b) => b.classList.toggle('active', b === btn));
      const target = document.querySelector(`[data-media-pane="${btn.dataset.mediaSec}"]`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  $('btn-toggle-skill-drawer')?.addEventListener('click', () => {
    $('skill-inline-panel')?.classList.toggle('hidden');
  });

  $('btn-collapse-left').addEventListener('click', () => {
    state.leftCollapsed = true;
    syncWorkspaceGridClasses();
    setTimeout(updateStageScaler, 20);
  });
  $('btn-expand-left').addEventListener('click', () => {
    state.leftCollapsed = false;
    syncWorkspaceGridClasses();
    setTimeout(updateStageScaler, 20);
  });

  // Right Inspector tabs + Project Details toggle
  document.querySelectorAll('.insp-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchInspectorTab(btn.dataset.itab));
  });
  $('btn-show-proj-details')?.addEventListener('click', () => {
    state.inspectorMode = 'project';
    renderInspector();
  });
  $('btn-back-to-clip-insp')?.addEventListener('click', () => {
    state.inspectorMode = 'clip';
    renderInspector();
  });
  $('btn-pd-modify-aspect')?.addEventListener('click', () => $('btn-quick-aspect').click());

  // Draggable Left & Right Vertical Splitters
  $('left-resizer')?.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = $('left-zone').offsetWidth;
    const onMove = (me) => {
      const nextW = Math.max(290, Math.min(540, startW + (me.clientX - startX)));
      document.documentElement.style.setProperty('--left-w', `${nextW}px`);
      updateStageScaler();
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });

  $('right-resizer')?.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = $('right-inspector').offsetWidth;
    const onMove = (me) => {
      const nextW = Math.max(280, Math.min(480, startW - (me.clientX - startX)));
      document.documentElement.style.setProperty('--right-w', `${nextW}px`);
      updateStageScaler();
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });

  // Undo / Redo
  $('btn-top-undo')?.addEventListener('click', performUndo);
  $('btn-tl-undo').addEventListener('click', performUndo);
  $('btn-top-redo')?.addEventListener('click', performRedo);
  $('btn-tl-redo').addEventListener('click', performRedo);

  $('top-project-title').addEventListener('focus', () => pushUndoSnapshot());
  $('top-project-title').addEventListener('input', (e) => {
    if (!state.project) return;
    state.project.title = e.target.value;
    scheduleSave({ skipRender: true });
  });

  // Chat send & quick chips
  $('btn-send-chat').addEventListener('click', () => sendChatMessage());
  $('chat-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChatMessage();
    }
  });
  document.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => sendChatMessage(chip.dataset.prompt));
  });
  $('btn-clear-chat').addEventListener('click', async () => {
    if (!state.project || !confirm('Xóa lịch sử chat của dự án này?')) return;
    const res = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/chat`, { method: 'DELETE' });
    state.project = res.project;
    renderChatMessages();
  });
  $('chat-provider-select').addEventListener('change', async (e) => {
    const pid = e.target.value;
    const { config } = await api('/api/config', { method: 'POST', body: JSON.stringify({ activeProvider: pid }) });
    state.config = config;
    renderTopBar();
  });

  // Project switch / create / Step 3 gate
  $('project-select').addEventListener('change', (e) => loadProjectBySlug(e.target.value));
  $('btn-new-project').addEventListener('click', async () => {
    const title = prompt('Tên dự án video mới:', 'Video Mới');
    if (!title) return;
    const { project } = await api('/api/projects', { method: 'POST', body: JSON.stringify({ title }) });
    const { projects } = await api('/api/projects');
    state.projects = projects;
    state.project = project;
    state.selectedSceneIdx = 0;
    state.playheadSec = 0;
    state.undoStack = [];
    state.redoStack = [];
    renderAll();
  });
  $('btn-approval-gate').addEventListener('click', () => {
    if (!state.project) return;
    pushUndoSnapshot();
    state.project.status = state.project.status === 'approved' ? 'draft' : 'approved';
    scheduleSave();
  });

  // Aspect, Zoom & Fullscreen
  $('btn-quick-aspect').addEventListener('click', () => {
    if (!state.project) return;
    pushUndoSnapshot();
    state.project.aspect = state.project.aspect === '16:9' ? '9:16' : '16:9';
    scheduleSave();
  });
  $('canvas-zoom-select').addEventListener('change', (e) => {
    state.canvasZoom = e.target.value;
    renderCanvas();
  });
  $('btn-player-fullscreen')?.addEventListener('click', () => {
    const vp = $('canvas-viewport');
    if (!document.fullscreenElement) vp?.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  });

  // Inspector open/close
  $('btn-toggle-inspector').addEventListener('click', () => {
    state.inspectorOpen = !state.inspectorOpen;
    renderInspector();
    setTimeout(updateStageScaler, 20);
  });
  $('btn-close-inspector').addEventListener('click', () => {
    state.inspectorOpen = false;
    renderInspector();
    setTimeout(updateStageScaler, 20);
  });

  // CapCut NLE Toolbar Actions
  $('btn-tool-select')?.addEventListener('click', () => setToolMode('select'));
  $('btn-tool-razor')?.addEventListener('click', () => setToolMode('razor'));
  $('btn-split-scene').addEventListener('click', splitSceneAtPlayhead);
  $('btn-delete-left')?.addEventListener('click', deleteLeftAtPlayhead);
  $('btn-delete-right')?.addEventListener('click', deleteRightAtPlayhead);
  $('btn-freeze-scene')?.addEventListener('click', freezeCurrentScene);
  $('btn-mirror-scene')?.addEventListener('click', () => {
    const sc = currentScene();
    if (!sc) return;
    pushUndoSnapshot();
    sc.mirror = !sc.mirror;
    scheduleSave();
  });
  $('btn-add-marker')?.addEventListener('click', addTimelineMarker);
  $('btn-add-scene').addEventListener('click', () => addPresetScene('checklist'));
  $('btn-drawer-add-scene').addEventListener('click', () => addPresetScene('checklist'));
  document.querySelectorAll('[data-add-preset]').forEach((btn) => {
    btn.addEventListener('click', () => addPresetScene(btn.dataset.addPreset));
  });
  document.querySelectorAll('[data-add-ov]').forEach((btn) => {
    btn.addEventListener('click', () => addFreeformOverlay(btn.dataset.addOv));
  });
  $('btn-dup-scene').addEventListener('click', () => duplicateSceneAt(state.selectedSceneIdx));
  $('btn-del-scene').addEventListener('click', () => deleteSceneAt(state.selectedSceneIdx));
  $('btn-move-left').addEventListener('click', () => moveSceneOrder(state.selectedSceneIdx, -1));
  $('btn-move-right').addEventListener('click', () => moveSceneOrder(state.selectedSceneIdx, 1));

  // Track Lock, Visibility & Mute toggles
  document.querySelectorAll('[data-lock-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.lockTrack;
      state.lockedTracks[k] = !state.lockedTracks[k];
      btn.textContent = state.lockedTracks[k] ? '🔒' : '🔓';
      renderTimeline();
    });
  });
  document.querySelectorAll('[data-toggle-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.toggleTrack;
      state.hiddenTracks[k] = !state.hiddenTracks[k];
      btn.classList.toggle('off', state.hiddenTracks[k]);
      renderCanvas();
      renderTimeline();
    });
  });
  $('btn-mute-voice').addEventListener('click', () => {
    state.muteVoice = !state.muteVoice;
    $('btn-mute-voice').textContent = state.muteVoice ? '🔇' : '🔊';
    $('preview-voice').muted = state.muteVoice;
    renderTimeline();
  });
  $('btn-mute-bgm').addEventListener('click', () => {
    state.muteBgm = !state.muteBgm;
    $('btn-mute-bgm').textContent = state.muteBgm ? '🔇' : '🔊';
    $('preview-bgm').muted = state.muteBgm;
    renderTimeline();
  });

  // Filters, Adjustments & Transitions
  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pushUndoSnapshot();
      ensureAdjustments(state.project).filter = btn.dataset.filter;
      scheduleSave();
    });
  });
  const bindAdj = (id, key, lblId) => {
    $(id)?.addEventListener('input', (e) => {
      const v = Number(e.target.value) || 0;
      ensureAdjustments(state.project)[key] = v;
      if ($(lblId)) $(lblId).textContent = String(v);
      renderCanvas();
      renderTimeline();
      scheduleSave({ skipRender: true });
    });
  };
  bindAdj('adj-brightness', 'brightness', 'adj-br-lbl');
  bindAdj('adj-contrast', 'contrast', 'adj-ct-lbl');
  bindAdj('adj-saturation', 'saturation', 'adj-sat-lbl');
  bindAdj('adj-temp', 'temp', 'adj-tmp-lbl');
  bindAdj('adj-vignette', 'vignette', 'adj-vig-lbl');

  $('btn-reset-adjust')?.addEventListener('click', () => {
    pushUndoSnapshot();
    state.project.adjustments = { filter: 'none', brightness: 0, contrast: 0, saturation: 0, temp: 0, vignette: 0 };
    scheduleSave();
  });

  document.querySelectorAll('[data-set-trans]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sc = currentScene();
      if (!sc) return;
      pushUndoSnapshot();
      sc.transition = btn.dataset.setTrans;
      triggerCanvasAnimPreview(sc.animation, sc.transition);
      scheduleSave();
    });
  });
  $('trans-dur-range')?.addEventListener('input', (e) => {
    const sc = currentScene();
    if (!sc) return;
    sc.transitionDur = Number(e.target.value);
    $('trans-dur-lbl').textContent = `${sc.transitionDur.toFixed(2)}s`;
    scheduleSave({ skipRender: true });
  });
  $('btn-apply-trans-all')?.addEventListener('click', () => {
    const sc = currentScene();
    if (!sc || !state.project) return;
    pushUndoSnapshot();
    for (const s of state.project.scenes) {
      s.transition = sc.transition || 'dissolve';
      s.transitionDur = sc.transitionDur || 0.35;
    }
    scheduleSave();
    showToast('✓ Đã áp dụng Chuyển tiếp', `Áp hiệu ứng "${sc.transition}" cho toàn bộ phân cảnh.`, 100);
    hideToastDelayed(2000);
  });
  $('insp-sc-transition')?.addEventListener('change', (e) => {
    const sc = currentScene();
    if (!sc) return;
    pushUndoSnapshot();
    sc.transition = e.target.value;
    triggerCanvasAnimPreview(sc.animation, sc.transition);
    scheduleSave();
  });

  // Speed Panel
  const applySceneSpeed = (newSpeed) => {
    const sc = currentScene();
    if (!sc) return;
    const prevSpd = Number(sc.speed || 1);
    const baseDur = sc.durationSec * prevSpd;
    sc.speed = Math.max(0.5, Math.min(2.5, Number(newSpeed)));
    sc.durationSec = Math.max(1.5, Number((baseDur / sc.speed).toFixed(1)));
    recomputeTimings();
    renderAll();
    scheduleSave({ skipRender: true });
  };
  document.querySelectorAll('#speed-preset-chips [data-speed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pushUndoSnapshot();
      applySceneSpeed(Number(btn.dataset.speed));
    });
  });
  $('sc-speed-range')?.addEventListener('change', (e) => {
    pushUndoSnapshot();
    applySceneSpeed(Number(e.target.value));
  });

  // Brand, Font & Audio inputs
  $('btn-copy-caption').addEventListener('click', () => {
    navigator.clipboard?.writeText($('social-caption').value);
    $('btn-copy-caption').textContent = 'Đã copy ✓';
    setTimeout(() => ($('btn-copy-caption').textContent = 'Copy'), 1500);
  });
  $('social-caption').addEventListener('input', (e) => {
    state.project.socialCaption = e.target.value;
    scheduleSave({ skipRender: true });
  });
  $('brand-font')?.addEventListener('change', (e) => {
    pushUndoSnapshot();
    state.project.brand.fontFamily = e.target.value;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });

  const bindBrand = (id, key) => {
    $(id).addEventListener('focus', () => pushUndoSnapshot());
    $(id).addEventListener('input', (e) => {
      state.project.brand[key] = e.target.value;
      renderCanvas();
      scheduleSave({ skipRender: true });
    });
  };
  bindBrand('brand-name', 'name');
  bindBrand('brand-subtitle', 'subtitle');
  bindBrand('brand-hotline', 'hotline');
  bindBrand('brand-website', 'website');
  bindBrand('brand-primary', 'primaryColor');
  bindBrand('brand-bg', 'bgColor');
  $('brand-show-header').addEventListener('change', (e) => {
    pushUndoSnapshot();
    state.project.brand.showHeader = e.target.checked;
    scheduleSave();
  });
  $('brand-show-footer').addEventListener('change', (e) => {
    pushUndoSnapshot();
    state.project.brand.showFooter = e.target.checked;
    scheduleSave();
  });
  $('bg-opacity').addEventListener('input', (e) => {
    state.project.backdrop.opacity = Number(e.target.value) / 100;
    $('bg-opacity-val').textContent = `${e.target.value}%`;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });
  $('project-aspect').addEventListener('change', (e) => {
    pushUndoSnapshot();
    state.project.aspect = e.target.value;
    scheduleSave();
  });

  // Media Uploads
  const bindUpload = (inputId, kind, extraFn) => {
    const el = $(inputId);
    if (!el) return;
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      showToast('Đang nhập tệp phương tiện...', file.name, 40);
      try {
        const dataBase64 = await fileToBase64(file);
        const extra = extraFn ? extraFn() : {};
        const res = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/upload`, {
          method: 'POST',
          body: JSON.stringify({ kind, filename: file.name, dataBase64, ...extra }),
        });
        state.project = res.project;
        renderAll();
        showToast('Nhập tệp thành công', res.relPath, 100);
        hideToastDelayed(3000);
      } catch (err) {
        showToast('Lỗi tải tệp', err.message, 100, true);
        hideToastDelayed(5000);
      }
      e.target.value = '';
    });
  };
  bindUpload('upload-backdrop', 'backdrop');
  bindUpload('insp-upload-scene-bg', 'scene-bg', () => ({ sceneIdx: state.selectedSceneIdx }));
  bindUpload('upload-overlay-img', 'overlay-image', () => ({ sceneIdx: state.selectedSceneIdx }));
  bindUpload('upload-voice', 'voice');
  bindUpload('upload-bgm', 'bgm');

  $('upload-raw-footage')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file || !state.project) return;
    const onlyScene = Boolean($('chk-footage-scene-only')?.checked);
    showToast('✂ Đang nhập video thô...', file.name, 15);
    try {
      const dataBase64 = await fileToBase64(file);
      const payload = { filename: file.name, dataBase64, ...(onlyScene ? { sceneIdx: state.selectedSceneIdx } : {}) };
      const { job } = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/import-footage`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await pollJob(job.id, '✂ Tự cắt khoảng lặng Video thô', (res) => {
        if (res?.project) {
          state.project = res.project;
          renderAll();
        }
      });
    } catch (err) {
      showToast('Lỗi xử lý video thô', err.message, 100, true);
      hideToastDelayed(6000);
    }
    e.target.value = '';
  });

  $('btn-clear-scene-bg').addEventListener('click', () => {
    const sc = currentScene();
    if (!sc || (!sc.bgImage && !sc.bgVideo)) return;
    pushUndoSnapshot();
    sc.bgImage = '';
    sc.bgVideo = '';
    scheduleSave();
  });

  // Audio, Neural TTS & Mic Recorder
  $('voice-engine')?.addEventListener('change', (e) => {
    pushUndoSnapshot();
    state.project.audio.voiceEngine = e.target.value;
    renderTimeline();
    scheduleSave({ skipRender: true });
  });
  $('caption-style')?.addEventListener('change', (e) => {
    pushUndoSnapshot();
    state.project.audio.captionStyle = e.target.value;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });
  $('voice-speed').addEventListener('input', (e) => {
    state.project.audio.voiceSpeed = Number(e.target.value);
    $('voice-speed-val').textContent = `${Number(e.target.value).toFixed(2)}x`;
    scheduleSave({ skipRender: true });
  });
  $('audio-bgm-enabled').addEventListener('change', (e) => {
    state.project.audio.bgmEnabled = e.target.checked;
    scheduleSave();
  });
  $('audio-duck').addEventListener('change', (e) => {
    state.project.audio.duck = e.target.checked;
    scheduleSave();
  });
  $('audio-sfx').addEventListener('change', (e) => {
    state.project.audio.sfxEnabled = e.target.checked;
    scheduleSave();
  });
  $('bgm-volume').addEventListener('input', (e) => {
    state.project.audio.bgmVolume = Number(e.target.value) / 100;
    $('bgm-vol-val').textContent = `${e.target.value}%`;
    if ($('preview-bgm')) $('preview-bgm').volume = Math.min(1, state.project.audio.bgmVolume);
    renderTimeline();
    scheduleSave({ skipRender: true });
  });
  $('fade-out').addEventListener('input', (e) => {
    state.project.audio.fadeOut = Number(e.target.value);
    $('fade-out-val').textContent = `${e.target.value}s`;
    renderTimeline();
    scheduleSave({ skipRender: true });
  });

  const openMicModal = () => {
    $('mic-timer').textContent = '00:00.0';
    $('mic-modal').style.display = 'flex';
  };
  $('btn-record-mic')?.addEventListener('click', openMicModal);
  $('btn-tl-record')?.addEventListener('click', openMicModal);
  $('btn-close-mic')?.addEventListener('click', () => ($('mic-modal').style.display = 'none'));
  $('btn-toggle-mic-rec')?.addEventListener('click', toggleMicRecording);

  // Inspector Transform, Mirror & Style
  document.querySelectorAll('[data-select-layer]').forEach((b) => {
    b.addEventListener('click', () => {
      state.selectedOverlayId = null;
      state.selectedLayer = b.dataset.selectLayer;
      renderCanvas();
      renderInspector();
    });
  });

  $('prop-dx').addEventListener('input', (e) => {
    ensureLayerObj(currentScene(), state.selectedLayer).dx = Number(e.target.value) || 0;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });
  $('prop-dy').addEventListener('input', (e) => {
    ensureLayerObj(currentScene(), state.selectedLayer).dy = Number(e.target.value) || 0;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });
  $('prop-scale').addEventListener('input', (e) => {
    const val = Math.max(0.4, Math.min(2.2, Number(e.target.value) || 1));
    ensureLayerObj(currentScene(), state.selectedLayer).scale = val;
    $('prop-scale-range').value = Math.round(val * 100);
    $('prop-scale-lbl').textContent = `${Math.round(val * 100)}%`;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });
  $('prop-scale-range').addEventListener('input', (e) => {
    const val = Number(e.target.value) / 100;
    ensureLayerObj(currentScene(), state.selectedLayer).scale = val;
    $('prop-scale').value = val.toFixed(2);
    $('prop-scale-lbl').textContent = `${e.target.value}%`;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });
  $('prop-rotate-range')?.addEventListener('input', (e) => {
    const deg = Number(e.target.value) || 0;
    ensureLayerObj(currentScene(), state.selectedLayer).rotate = deg;
    if ($('prop-rotate-lbl')) $('prop-rotate-lbl').textContent = `${deg}°`;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });
  $('prop-opacity-range').addEventListener('input', (e) => {
    const val = Number(e.target.value) / 100;
    ensureLayerObj(currentScene(), state.selectedLayer).opacity = val;
    $('prop-opacity-lbl').textContent = `${e.target.value}%`;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });
  $('prop-visible').addEventListener('change', (e) => {
    pushUndoSnapshot();
    ensureLayerObj(currentScene(), state.selectedLayer).visible = e.target.checked;
    scheduleSave();
  });
  $('prop-mirror')?.addEventListener('change', (e) => {
    pushUndoSnapshot();
    currentScene().mirror = e.target.checked;
    scheduleSave();
  });
  $('prop-color').addEventListener('input', (e) => {
    ensureLayerObj(currentScene(), state.selectedLayer).color = e.target.value;
    renderCanvas();
    scheduleSave({ skipRender: true });
  });
  $('btn-clear-layer-color').addEventListener('click', () => {
    pushUndoSnapshot();
    ensureLayerObj(currentScene(), state.selectedLayer).color = '';
    scheduleSave();
  });

  $('btn-align-cx').addEventListener('click', () => {
    pushUndoSnapshot();
    ensureLayerObj(currentScene(), state.selectedLayer).dx = 0;
    scheduleSave();
  });
  $('btn-align-cy').addEventListener('click', () => {
    pushUndoSnapshot();
    ensureLayerObj(currentScene(), state.selectedLayer).dy = 0;
    scheduleSave();
  });
  $('btn-reset-layer').addEventListener('click', () => {
    pushUndoSnapshot();
    currentScene().layout[state.selectedLayer] = { dx: 0, dy: 0, scale: 1, rotate: 0, opacity: 1, color: '', visible: true };
    scheduleSave();
  });
  $('btn-reset-layout').addEventListener('click', () => {
    pushUndoSnapshot();
    currentScene().layout = {};
    scheduleSave();
  });

  // Scene Content Fields
  const bindSceneField = (id, key, isNum = false) => {
    $(id).addEventListener('focus', () => pushUndoSnapshot());
    $(id).addEventListener('input', (e) => {
      currentScene()[key] = isNum ? Number(e.target.value) : e.target.value;
      recomputeTimings();
      renderCanvas();
      renderTimeline();
      renderStoryboardAndTextDrawers();
      if (key === 'type') renderInspector();
      scheduleSave({ skipRender: true });
    });
  };
  bindSceneField('sc-type', 'type');
  bindSceneField('sc-duration', 'durationSec', true);
  bindSceneField('sc-badge', 'badge');
  bindSceneField('sc-badge-tone', 'badgeTone');
  bindSceneField('sc-headline', 'headline');
  bindSceneField('sc-subtext', 'subtext');
  bindSceneField('sc-limit-label', 'limitLabel');
  bindSceneField('sc-limit-value', 'limitValue');
  bindSceneField('sc-formula', 'formula');
  bindSceneField('sc-narration', 'narration');
  bindSceneField('sc-caption', 'caption');

  $('btn-sync-cap-nar').addEventListener('click', () => {
    const sc = currentScene();
    if (!sc) return;
    pushUndoSnapshot();
    sc.caption = sc.narration;
    scheduleSave();
  });

  $('btn-gen-scene-voice')?.addEventListener('click', async () => {
    if (!state.project) return;
    const sIdx = state.selectedSceneIdx;
    try {
      await flushSaveNow();
      const { job } = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/scenes/${sIdx}/generate-voice`, {
        method: 'POST',
        body: '{}',
      });
      await pollJob(job.id, `🔊 Tạo & nghe thử TTS Cảnh ${sIdx + 1}`, (res) => {
        if (res?.project) {
          state.project = res.project;
          renderAll();
          const partRel = state.project.scenes[sIdx]?.voicePartFile;
          if (partRel && $('preview-scene-voice')) {
            const aud = $('preview-scene-voice');
            aud.src = `/api/projects/${encodeURIComponent(state.project.slug)}/files/${partRel}?t=${Date.now()}`;
            aud.play().catch(() => {});
          }
        }
      });
    } catch (err) {
      alert(err.message);
    }
  });

  $('btn-add-card').addEventListener('click', () => {
    const sc = currentScene();
    pushUndoSnapshot();
    sc.cards = sc.cards || [];
    sc.cards.push({ tone: 'green', icon: '✓', tag: 'MỚI', title: 'Nội dung thẻ mới', desc: 'Mô tả ngắn gọn.', barPct: 70 });
    scheduleSave();
  });

  document.querySelectorAll('.anim-tile').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sc = currentScene();
      if (!sc) return;
      pushUndoSnapshot();
      sc.animation = btn.dataset.anim;
      renderInspector();
      triggerCanvasAnimPreview(sc.animation);
      scheduleSave({ skipRender: true });
    });
  });

  $('toggle-safe-zones').addEventListener('change', (e) => {
    $('safe-zone-guide').classList.toggle('hidden', !e.target.checked);
  });

  // Inline text modal
  $('btn-close-inline-edit').addEventListener('click', () => ($('inline-text-modal').style.display = 'none'));
  $('btn-save-inline-edit').addEventListener('click', saveInlineTextModal);
  $('inline-edit-textarea').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      saveInlineTextModal();
    } else if (e.key === 'Escape') {
      $('inline-text-modal').style.display = 'none';
    }
  });

  // Transport & Frame-Step Controls (30fps SMPTE!)
  $('btn-play-pause').addEventListener('click', togglePlayback);
  $('btn-seek-start').addEventListener('click', () => {
    state.playheadSec = 0;
    state.selectedSceneIdx = 0;
    syncAudioToPlayhead();
    renderAll();
  });
  $('btn-seek-end')?.addEventListener('click', () => {
    if (!state.project) return;
    state.playheadSec = state.project.totalDurationSec;
    state.selectedSceneIdx = state.project.scenes.length - 1;
    syncAudioToPlayhead();
    renderAll();
  });
  const stepFrame = (frames) => {
    if (!state.project) return;
    state.playheadSec = Math.max(0, Math.min(state.project.totalDurationSec, Number((state.playheadSec + frames / 30).toFixed(4))));
    state.selectedSceneIdx = sceneAtTime(state.playheadSec);
    syncAudioToPlayhead();
    renderCanvas();
    renderInspector();
    updatePlayheadUI();
  };
  $('btn-step-back')?.addEventListener('click', () => stepFrame(-1));
  $('btn-step-fwd')?.addEventListener('click', () => stepFrame(1));
  $('btn-prev-scene').addEventListener('click', () => selectScene(state.selectedSceneIdx - 1, true));
  $('btn-next-scene').addEventListener('click', () => selectScene(state.selectedSceneIdx + 1, true));

  const setZoom = (val) => {
    state.pxPerSec = Math.max(8, Math.min(60, Number(val)));
    $('tl-zoom').value = state.pxPerSec;
    renderTimeline();
  };
  $('tl-zoom').addEventListener('input', (e) => setZoom(e.target.value));
  $('btn-zoom-in').addEventListener('click', () => setZoom(state.pxPerSec + 5));
  $('btn-zoom-out').addEventListener('click', () => setZoom(state.pxPerSec - 5));
  $('btn-zoom-fit').addEventListener('click', () => {
    if (!state.project) return;
    const availW = Math.max(300, $('timeline-scroll').clientWidth - 40);
    setZoom(Math.floor(availW / Math.max(5, state.project.totalDurationSec + 2)));
  });
  $('timeline-scroll').addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
        setZoom(state.pxPerSec + (e.deltaY < 0 ? 3 : -3));
      }
    },
    { passive: false }
  );

  // Yellow CapCut Hover Preview Axis + Click empty timeline -> Project Details
  $('timeline-tracks').addEventListener('mousemove', (e) => {
    const ax = $('preview-axis');
    if (!ax || !$('chk-preview-axis')?.checked || !state.project) {
      ax?.classList.add('hidden');
      return;
    }
    const rect = $('timeline-tracks').getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    const hoverSec = Math.min(state.project.totalDurationSec, x / state.pxPerSec);
    ax.style.left = `${x}px`;
    $('preview-axis-tag').textContent = fmtSmpte(hoverSec);
    ax.classList.remove('hidden');
  });
  $('timeline-tracks').addEventListener('mouseleave', () => $('preview-axis')?.classList.add('hidden'));
  $('timeline-tracks').addEventListener('click', (e) => {
    if (e.target.classList.contains('track-lane') || e.target.id === 'timeline-tracks') {
      state.inspectorMode = 'project';
      renderCanvas();
      renderInspector();
    }
  });

  // Horizontal Timeline Resizer
  $('timeline-resizer').addEventListener('mousedown', (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = $('timeline-dock').offsetHeight;
    const onMove = (me) => {
      const nextH = Math.max(175, Math.min(440, startH - (me.clientY - startY)));
      document.documentElement.style.setProperty('--tl-height', `${nextH}px`);
      updateStageScaler();
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });

  // Playhead Scrubbing
  const startScrub = (e) => {
    e.preventDefault();
    const seekAt = (ev) => {
      const rect = $('timeline-tracks').getBoundingClientRect();
      const x = Math.max(0, ev.clientX - rect.left);
      let t = Math.min(state.project.totalDurationSec, Number((x / state.pxPerSec).toFixed(2)));
      if ($('chk-tl-snap').checked) {
        for (const sc of state.project.scenes) {
          if (Math.abs(t - sc.startSec) * state.pxPerSec <= 7) {
            t = sc.startSec;
            break;
          }
        }
        for (const mk of state.project.markers || []) {
          if (Math.abs(t - mk.timeSec) * state.pxPerSec <= 7) {
            t = mk.timeSec;
            break;
          }
        }
      }
      state.playheadSec = t;
      state.selectedSceneIdx = sceneAtTime(t);
      syncAudioToPlayhead();
      renderCanvas();
      renderInspector();
      updatePlayheadUI();
    };
    seekAt(e);
    const onMove = (ev) => seekAt(ev);
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };
  $('time-ruler').addEventListener('mousedown', startScrub);
  $('playhead-knob').addEventListener('mousedown', startScrub);

  // Authentic CapCut PC Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key === '/') {
      e.preventDefault();
      $('shortcuts-modal').style.display = $('shortcuts-modal').style.display === 'flex' ? 'none' : 'flex';
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      openCcExportModal();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
      e.preventDefault();
      if (e.shiftKey) performRedo();
      else performUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inInput) {
      e.preventDefault();
      performRedo();
      return;
    }
    if (inInput) return;

    const k = e.key.toLowerCase();
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlayback();
    } else if ((e.ctrlKey || e.metaKey) && k === 'b') {
      e.preventDefault();
      splitSceneAtPlayhead();
    } else if (!e.ctrlKey && !e.metaKey && k === 'a') {
      setToolMode('select');
    } else if (!e.ctrlKey && !e.metaKey && k === 'b') {
      setToolMode('razor');
    } else if (!e.ctrlKey && !e.metaKey && k === 'q') {
      e.preventDefault();
      deleteLeftAtPlayhead();
    } else if (!e.ctrlKey && !e.metaKey && k === 'w') {
      e.preventDefault();
      deleteRightAtPlayhead();
    } else if (!e.ctrlKey && !e.metaKey && k === 'm') {
      e.preventDefault();
      addTimelineMarker();
    } else if (!e.ctrlKey && !e.metaKey && k === 'p') {
      if ($('chk-main-magnet')) $('chk-main-magnet').checked = !$('chk-main-magnet').checked;
    } else if (!e.ctrlKey && !e.metaKey && k === 'n') {
      if ($('chk-tl-snap')) $('chk-tl-snap').checked = !$('chk-tl-snap').checked;
    } else if (!e.ctrlKey && !e.metaKey && k === 's') {
      if ($('chk-preview-axis')) $('chk-preview-axis').checked = !$('chk-preview-axis').checked;
    } else if (e.key === ',') {
      e.preventDefault();
      stepFrame(-1);
    } else if (e.key === '.') {
      e.preventDefault();
      stepFrame(1);
    } else if ((e.ctrlKey || e.metaKey) && k === 'd') {
      e.preventDefault();
      duplicateSceneAt(state.selectedSceneIdx);
    } else if (e.key === 'Delete') {
      e.preventDefault();
      const sc = currentScene();
      if (state.selectedOverlayId && sc) {
        pushUndoSnapshot();
        sc.overlays = (sc.overlays || []).filter((o) => o.id !== state.selectedOverlayId);
        state.selectedOverlayId = null;
        scheduleSave();
      } else {
        deleteSceneAt(state.selectedSceneIdx);
      }
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const sc = currentScene();
      if (!sc) return;
      e.preventDefault();
      const step = e.shiftKey ? 16 : 4;
      if (state.selectedOverlayId) {
        const ov = (sc.overlays || []).find((o) => o.id === state.selectedOverlayId);
        if (ov) {
          if (e.key === 'ArrowLeft') ov.x -= step;
          if (e.key === 'ArrowRight') ov.x += step;
          if (e.key === 'ArrowUp') ov.y -= step;
          if (e.key === 'ArrowDown') ov.y += step;
          renderFreeformOverlays();
          scheduleSave({ skipRender: true });
          return;
        }
      }
      const lay = ensureLayerObj(sc, state.selectedLayer);
      if (e.key === 'ArrowLeft') lay.dx -= step;
      if (e.key === 'ArrowRight') lay.dx += step;
      if (e.key === 'ArrowUp') lay.dy -= step;
      if (e.key === 'ArrowDown') lay.dy += step;
      renderCanvas();
      renderInspector();
      scheduleSave({ skipRender: true });
    }
  });

  // --- EXPORT, TTS & CAPCUT JOBS ---
  $('btn-open-export-modal')?.addEventListener('click', openCcExportModal);
  $('btn-close-cc-export')?.addEventListener('click', () => ($('cc-export-modal').style.display = 'none'));
  $('btn-cancel-cc-export')?.addEventListener('click', () => ($('cc-export-modal').style.display = 'none'));
  $('btn-confirm-cc-export')?.addEventListener('click', runConfirmedCcExport);

  const triggerVoice = async () => {
    try {
      await flushSaveNow();
      const { job } = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/generate-voice`, { method: 'POST', body: '{}' });
      await pollJob(job.id, '🔊 Tạo giọng đọc Neural toàn dự án', (res) => {
        if (res?.project) {
          state.project = res.project;
          renderAll();
        }
      });
    } catch (err) {
      alert(err.message);
    }
  };
  $('btn-gen-voice').addEventListener('click', triggerVoice);
  $('btn-audio-gen-voice').addEventListener('click', triggerVoice);

  const triggerRenderScenePreview = async () => {
    if (!state.project) return;
    const sIdx = state.selectedSceneIdx;
    try {
      await flushSaveNow();
      const { job } = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/render-mp4`, {
        method: 'POST',
        body: JSON.stringify({ quality: 'draft', sceneIndex: sIdx }),
      });
      await pollJob(job.id, `🎬 Render thử nhanh Cảnh ${sIdx + 1}`, (res) => {
        if (res?.project) {
          state.project = res.project;
          renderAll();
        }
        if (res?.previewFile) {
          openVideoPreviewModal(
            `🎬 Xem Thử Nhanh — Cảnh ${sIdx + 1}`,
            `/api/projects/${encodeURIComponent(state.project.slug)}/files/output/${encodeURIComponent(res.previewFile)}?t=${Date.now()}`
          );
        }
      });
    } catch (err) {
      alert(err.message);
    }
  };
  $('btn-render-scene')?.addEventListener('click', triggerRenderScenePreview);
  $('btn-insp-scene-preview')?.addEventListener('click', triggerRenderScenePreview);

  const triggerRenderDraft = async () => {
    if (!state.project) return;
    try {
      await flushSaveNow();
      const { job } = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/render-mp4`, {
        method: 'POST',
        body: JSON.stringify({ quality: 'draft', resolution: '720p', fps: 24, force: true }),
      });
      await pollJob(job.id, '⚡ Xuất nháp nhanh 720p 24fps', (res) => {
        if (res?.project) {
          state.project = res.project;
          state.inspectorMode = 'clip';
          switchInspectorTab('anim');
          renderAll();
          const fname = (res.project.artifacts?.mp4 || '').split(/[\\/]/).pop();
          if (fname) {
            openVideoPreviewModal(
              '⚡ Bản Nháp Nhanh 720p',
              `/api/projects/${encodeURIComponent(state.project.slug)}/files/output/${encodeURIComponent(fname)}?t=${Date.now()}`
            );
          }
        }
      });
    } catch (err) {
      alert(err.message);
    }
  };
  $('btn-render-draft')?.addEventListener('click', triggerRenderDraft);
  $('btn-insp-draft')?.addEventListener('click', triggerRenderDraft);

  const triggerRenderMp4 = async () => {
    if (!state.project) return;
    if (state.project.status !== 'approved') {
      const ok = confirm('Dự án đang ở trạng thái "Bản nháp" (Cổng duyệt Bước 3). Duyệt bản nháp này và Xuất MP4 Full HD 1080p ngay?');
      if (!ok) return;
      state.project.status = 'approved';
    }
    try {
      await flushSaveNow();
      const { job } = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/render-mp4`, {
        method: 'POST',
        body: JSON.stringify({ quality: 'standard', resolution: '1080p', fps: 30 }),
      });
      await pollJob(job.id, '🎬 Xuất Video MP4 Full HD 1080p (30fps · -14 LUFS)', (res) => {
        if (res?.project) {
          state.project = res.project;
          state.inspectorMode = 'clip';
          switchInspectorTab('anim');
          renderAll();
        }
      });
    } catch (err) {
      alert(err.message);
    }
  };
  $('btn-render-mp4')?.addEventListener('click', triggerRenderMp4);
  $('btn-insp-mp4')?.addEventListener('click', triggerRenderMp4);

  const triggerExportCapCut = async () => {
    try {
      await flushSaveNow();
      const { job } = await api(`/api/projects/${encodeURIComponent(state.project.slug)}/export-capcut`, {
        method: 'POST',
        body: JSON.stringify({ installCapCut: $('chk-install-capcut').checked }),
      });
      await pollJob(job.id, '📦 Xuất dự án CapCut PC (tách lẻ từng thẻ PNG)', (res) => {
        if (res?.project) {
          state.project = res.project;
          state.inspectorMode = 'clip';
          switchInspectorTab('anim');
          renderAll();
        }
      });
    } catch (err) {
      alert(err.message);
    }
  };
  $('btn-export-capcut').addEventListener('click', triggerExportCapCut);
  $('btn-insp-capcut').addEventListener('click', triggerExportCapCut);

  $('btn-save-learned-rule').addEventListener('click', async () => {
    const payload = {
      title: $('learn-title').value.trim(),
      critique: $('learn-critique').value.trim(),
      rule: $('learn-rule').value.trim(),
      check: $('learn-check').value.trim(),
    };
    if (!payload.title || !payload.critique || !payload.rule || !payload.check) {
      return alert('Điền đủ 4 ô (Tên rule, Điểm đã chê, Luật sửa, Cách kiểm tra) để lưu Skill Bước 6.');
    }
    try {
      const res = await api('/api/rules/learn', { method: 'POST', body: JSON.stringify(payload) });
      showToast('Bước 6 · Đã lưu & Sync Mọi AI!', `Đã thêm [${res.ruleId}] và đồng bộ ${res.syncedFiles} adapter.`, 100);
      hideToastDelayed(5000);
    } catch (err) {
      alert(err.message);
    }
  });

  // AI Settings Modal
  $('btn-ai-settings').addEventListener('click', openAiModal);
  $('btn-close-ai-modal').addEventListener('click', () => ($('ai-modal').style.display = 'none'));
  $('cfg-provider').addEventListener('change', (e) => fillProviderModalFields(e.target.value));
  const saveModalProviderConfig = async () => {
    const pid = $('cfg-provider').value;
    const { config } = await api('/api/config', {
      method: 'POST',
      body: JSON.stringify({
        activeProvider: pid,
        providers: {
          [pid]: {
            model: $('cfg-model').value.trim(),
            baseUrl: $('cfg-baseurl').value.trim(),
            apiKey: $('cfg-apikey').value.trim(),
            customHeaders: $('cfg-headers').value.trim(),
          },
        },
      }),
    });
    state.config = config;
    return { pid, config };
  };
  $('btn-save-ai').addEventListener('click', async () => {
    await saveModalProviderConfig();
    populateProviderSelects();
    renderTopBar();
    $('ai-modal').style.display = 'none';
  });
  $('btn-fetch-models').addEventListener('click', async () => {
    const box = $('cfg-test-result');
    box.style.display = 'block';
    box.textContent = 'Đang tải danh sách model từ gateway...';
    try {
      const { pid } = await saveModalProviderConfig();
      const r = await api('/api/config/models', { method: 'POST', body: JSON.stringify({ providerId: pid }) });
      const sorted = [...(r.models || [])].sort((a, b) => (a.startsWith('claude-') ? 0 : 1) - (b.startsWith('claude-') ? 0 : 1));
      $('cfg-model-chips').innerHTML = sorted
        .slice(0, 14)
        .map((m) => `<button type="button" class="chip" data-pick-model="${escapeAttr(m)}">${escapeText(m)}</button>`)
        .join('');
      $('cfg-model-chips').querySelectorAll('[data-pick-model]').forEach((b) => {
        b.addEventListener('click', () => {
          $('cfg-model').value = b.dataset.pickModel;
        });
      });
      box.textContent = `✓ Đã tải ${r.count} model từ gateway (bấm chip để chọn nhanh).`;
    } catch (err) {
      box.textContent = `✕ Không tải được model: ${err.message}`;
    }
  });
  $('btn-import-claude-cfg').addEventListener('click', async () => {
    const box = $('cfg-test-result');
    box.style.display = 'block';
    box.textContent = 'Đang đọc ~/.claude/settings.json...';
    try {
      const r = await api('/api/config/import-claude-settings', { method: 'POST', body: '{}' });
      state.config = r.config;
      populateProviderSelects();
      fillProviderModalFields('anthropic');
      renderTopBar();
      box.textContent = `✓ Đã nhập cấu hình từ ~/.claude/settings.json (${r.imported?.baseUrl || ''}).`;
    } catch (err) {
      box.textContent = `✕ Lỗi nhập cấu hình: ${err.message}`;
    }
  });
  $('btn-test-ai').addEventListener('click', async () => {
    const { pid } = await saveModalProviderConfig();
    const box = $('cfg-test-result');
    box.style.display = 'block';
    box.textContent = 'Đang kiểm tra kết nối...';
    try {
      const r = await api('/api/config/test', { method: 'POST', body: JSON.stringify({ providerId: pid }) });
      box.textContent = r.quotaLimited
        ? `⚠ ${r.reply}`
        : `✓ Kết nối thành công (${r.provider} · ${r.model}): ${r.reply}`;
    } catch (err) {
      box.textContent = `✕ Lỗi kết nối: ${err.message}`;
    }
  });

  $('btn-preview-mp4').addEventListener('click', () => {
    const mp4 = state.project?.artifacts?.mp4;
    if (!mp4) return;
    const fname = mp4.split(/[\\/]/).pop();
    openVideoPreviewModal(
      '🎬 Xem Trước Video MP4 Đã Xuất',
      `/api/projects/${encodeURIComponent(state.project.slug)}/files/output/${encodeURIComponent(fname)}?t=${Date.now()}`
    );
  });
  $('btn-close-video-modal').addEventListener('click', () => {
    $('rendered-video-player').pause();
    $('video-modal').style.display = 'none';
  });
}

wireEvents();
setupCanvasInteractions();
bootstrap().catch((err) => console.error('Bootstrap failed:', err));
