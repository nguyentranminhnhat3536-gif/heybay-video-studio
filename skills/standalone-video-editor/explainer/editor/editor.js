// Trình sửa NOI-DUNG.json: form bên phải, xem trước chạy thật (chính composition HyperFrames) ở giữa.
(() => {
  const $ = (s) => document.querySelector(s);
  const TOKEN = document.querySelector('meta[name=token]').content;
  const S = { schema: null, content: null, assets: [], voices: [], aspect: '9:16', sel: 0, brandOpen: false, dirty: false, hist: [], fut: [], info: null, t: 1.5, playing: false, hasMix: false, lastPush: 0, openWords: null };

  // ---------- tiện ích ----------
  async function api(path, opts = {}) {
    const o = { method: opts.method || 'GET', headers: { 'x-editor-token': TOKEN } };
    if (opts.body !== undefined) {
      if (opts.raw) o.body = opts.body;
      else {
        o.body = JSON.stringify(opts.body);
        o.headers['content-type'] = 'application/json';
      }
    }
    const r = await fetch(path, o);
    let j = {};
    try {
      j = await r.json();
    } catch {}
    j._status = r.status;
    return j;
  }
  const getPath = (o, p) => String(p).split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
  function setPath(o, p, v) {
    const ks = String(p).split('.');
    let cur = o;
    ks.forEach((k, i) => {
      if (i === ks.length - 1) cur[k] = v;
      else {
        if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = /^\d+$/.test(ks[i + 1]) ? [] : {};
        cur = cur[k];
      }
    });
  }
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const norm = (s) => String(s).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const scene = () => S.content.scenes[S.sel];
  const VI_VOICES = ['vi-VN-HoaiMyNeural', 'vi-VN-NamMinhNeural'];
  const castKeys = () => Object.keys(S.content.cast || {});
  // lời đọc của cảnh: ghép lines[].say nếu là cảnh nhiều dòng thoại
  const sceneVoice = (s) => (Array.isArray(s.lines) && s.lines.length ? s.lines.map((l) => l.say || '').join(' ') : s.voice || '');
  // chat/quiz/thoại cần ít nhất 2 người nói: tự thêm bộ mặc định nếu chưa có cast
  function ensureCast() {
    if (castKeys().length) return;
    S.content.cast = {
      khach: { name: 'Anh Tuấn', voice: 'vi-VN-NamMinhNeural', rate: '+6%', pitch: '+0Hz', side: 'left', avatar: 'AT' },
      heybay: { name: 'HeyBay', voice: 'vi-VN-HoaiMyNeural', rate: '+8%', pitch: '+0Hz', side: 'right', avatar: S.content.brand?.logo ? 'logo' : 'HB' },
    };
  }
  const stats = (id) => S.voices.find((v) => v.id === id) || {};

  // ---------- lịch sử ----------
  function snapshot() {
    const now = Date.now();
    if (now - S.lastPush > 700) {
      S.hist.push(JSON.stringify(S.content));
      if (S.hist.length > 100) S.hist.shift();
      S.fut = [];
    }
    S.lastPush = now;
  }
  function undo() {
    if (!S.hist.length) return;
    S.fut.push(JSON.stringify(S.content));
    S.content = JSON.parse(S.hist.pop());
    afterStructural();
  }
  function redo() {
    if (!S.fut.length) return;
    S.hist.push(JSON.stringify(S.content));
    S.content = JSON.parse(S.fut.pop());
    afterStructural();
  }
  function afterStructural() {
    S.sel = Math.min(S.sel, S.content.scenes.length - 1);
    markDirty();
    renderAll();
    schedulePreview();
  }
  function markDirty() {
    S.dirty = true;
    $('#dirty').textContent = 'chưa lưu';
  }
  function changed() {
    markDirty();
    schedulePreview();
    renderList();
  }

  // ---------- danh sách cảnh ----------
  function renderList() {
    const el = $('#sceneList');
    el.innerHTML = '';
    S.content.scenes.forEach((s, i) => {
      const d = document.createElement('div');
      d.className = 'sc' + (!S.brandOpen && i === S.sel ? ' sel' : '');
      d.draggable = true;
      const need = !(stats(s.id).fresh);
      d.innerHTML = `<div class="t">${i + 1}. ${esc(S.schema.types[s.type]?.label || s.type)}</div><div class="s">${esc(sceneVoice(s))}</div><div class="bar">${need ? '<span class="badge">cần đọc lại</span>' : ''}<button class="small" data-a="up">Lên</button><button class="small" data-a="down">Xuống</button><button class="small" data-a="dup">Nhân bản</button><button class="small" data-a="del">Xoá</button></div>`;
      d.onclick = (e) => {
        const a = e.target.dataset.a;
        if (a) {
          e.stopPropagation();
          return sceneOp(a, i);
        }
        S.sel = i;
        S.brandOpen = false;
        renderAll();
        const info = S.info?.scenes?.[i];
        if (info) seek(info.start + 0.5);
      };
      d.ondragstart = (e) => e.dataTransfer.setData('text/plain', String(i));
      d.ondragover = (e) => (e.preventDefault(), d.classList.add('over'));
      d.ondragleave = () => d.classList.remove('over');
      d.ondrop = (e) => {
        e.preventDefault();
        d.classList.remove('over');
        const from = Number(e.dataTransfer.getData('text/plain'));
        if (from !== i) moveScene(from, i);
      };
      el.appendChild(d);
    });
  }
  function moveScene(from, to) {
    snapshot();
    const [x] = S.content.scenes.splice(from, 1);
    S.content.scenes.splice(to, 0, x);
    S.sel = to;
    afterStructural();
  }
  function newId() {
    let n = S.content.scenes.length + 1;
    const ids = new Set(S.content.scenes.map((s) => s.id));
    while (ids.has('s' + String(n).padStart(2, '0'))) n++;
    return 's' + String(n).padStart(2, '0');
  }
  function sceneOp(a, i) {
    const sc = S.content.scenes;
    snapshot();
    if (a === 'up' && i > 0) return moveScene(i, i - 1);
    if (a === 'down' && i < sc.length - 1) return moveScene(i, i + 1);
    if (a === 'dup') {
      const c = JSON.parse(JSON.stringify(sc[i]));
      c.id = newId();
      sc.splice(i + 1, 0, c);
      S.sel = i + 1;
    }
    if (a === 'del') {
      if (sc.length <= 1) return alert('Phải còn ít nhất 1 cảnh.');
      if (!confirm('Xoá cảnh này?')) return;
      sc.splice(i, 1);
      S.content.sfx = (S.content.sfx || []).filter((x) => sc.some((s) => s.id === x.scene));
    }
    afterStructural();
  }
  function addScene() {
    const type = $('#addType').value;
    const d = JSON.parse(JSON.stringify(S.schema.types[type].defaults));
    d.id = newId();
    d.type = type;
    d.bg = { ...d.bg, file: S.assets[0] || '' };
    if (Array.isArray(d.lines)) {
      ensureCast();
      const keys = castKeys();
      d.lines.forEach((l, i) => (l.who = keys[i % keys.length]));
    }
    snapshot();
    S.content.scenes.push(d);
    S.sel = S.content.scenes.length - 1;
    S.brandOpen = false;
    afterStructural();
  }

  // ---------- ô nhập ----------
  function bind(el, path, kind) {
    el.addEventListener(kind === 'check' ? 'change' : 'input', () => {
      snapshot();
      let v = kind === 'check' ? el.checked : kind === 'number' ? Number(el.value) : el.value;
      if (kind === 'lines') v = el.value.split('\n').map((x) => x.trim()).filter(Boolean);
      if (kind === 'csv') v = el.value.split(',').map((x) => x.trim()).filter(Boolean);
      setPath(S.root || S.content, path, v);
      changed();
    });
  }
  function field(label, html, help) {
    const d = document.createElement('div');
    d.className = 'f';
    d.innerHTML = `<label>${esc(label)}</label>${html}${help ? `<div class="help">${esc(help)}</div>` : ''}`;
    return d;
  }
  const fText = (obj, path, label, o = {}) => {
    const v = getPath(obj, path) ?? '';
    const d = field(label, o.area ? `<textarea>${esc(v)}</textarea>` : `<input type="${o.type || 'text'}" value="${esc(v)}" ${o.attrs || ''}/>`, o.help);
    const inp = d.querySelector('input,textarea');
    S.root = obj;
    inp.addEventListener(o.type === 'number' ? 'input' : 'input', () => {
      snapshot();
      const val = o.type === 'number' ? Number(inp.value) : inp.value;
      setPath(obj, path, val);
      changed();
    });
    return d;
  };
  const fSelect = (obj, path, label, options) => {
    const v = getPath(obj, path) ?? '';
    const d = field(label, `<select>${options.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`);
    d.querySelector('select').onchange = (e) => {
      snapshot();
      setPath(obj, path, e.target.value);
      changed();
    };
    return d;
  };
  const fCheck = (obj, path, label) => {
    const d = field('', `<label class="chk"><input type="checkbox" ${getPath(obj, path) ? 'checked' : ''}/> ${esc(label)}</label>`);
    d.querySelector('input').onchange = (e) => {
      snapshot();
      setPath(obj, path, e.target.checked);
      changed();
    };
    return d;
  };
  const fColor = (obj, path, label) => {
    const v = getPath(obj, path) || '#000000';
    const d = field(label, `<div class="row"><input type="color" value="${esc(v)}" style="width:54px;padding:0"/><input type="text" value="${esc(v)}"/></div>`);
    const [c, t] = d.querySelectorAll('input');
    const set = (val) => {
      snapshot();
      setPath(obj, path, val.toUpperCase());
      changed();
    };
    c.oninput = () => ((t.value = c.value), set(c.value));
    t.oninput = () => /^#[0-9a-f]{6}$/i.test(t.value) && ((c.value = t.value), set(t.value));
    return d;
  };
  function assetSelect(obj, path, label, allowEmpty) {
    const v = getPath(obj, path) || '';
    const opts = (allowEmpty ? [['', '(mặc định)']] : []).concat(S.assets.map((a) => [a, a]));
    const d = field(label, `<select>${opts.map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><div class="thumbs">${S.assets.map((a) => `<img src="/files/${esc(a)}" data-a="${esc(a)}" class="${a === v ? 'on' : ''}" title="${esc(a)}"/>`).join('')}</div><input type="file" accept="image/jpeg,image/png,image/webp" style="margin-top:4px"/>`);
    const pick = (val) => {
      snapshot();
      setPath(obj, path, val);
      changed();
      renderForm();
    };
    d.querySelector('select').onchange = (e) => pick(e.target.value);
    d.querySelectorAll('.thumbs img').forEach((im) => (im.onclick = () => pick(im.dataset.a)));
    d.querySelector('input[type=file]').onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const r = await api('/api/upload?name=' + encodeURIComponent(f.name), { method: 'POST', body: f, raw: true });
      if (!r.ok) return showErrors(r.errors || [r.error || 'Tải ảnh lỗi']);
      S.assets = r.assets;
      pick(r.file);
    };
    return d;
  }
  function wordsFor(text) {
    return String(text || '').split(/\s+/).filter(Boolean).map((w) => ({ w: w.replace(/^[("“']+|[)"”',.;:?!…]+$/gu, ''), n: norm(w) })).filter((x) => x.n);
  }
  function showAtField(obj, path, label) {
    const v = getPath(obj, path) ?? '';
    const d = field(label, `<div class="row"><input type="text" value="${esc(v)}" placeholder="vd: từ chối  |  từ chối +0.3  |  2.4 (giây)"/><button class="small" type="button">Chọn từ</button></div><div class="words" hidden></div>`, 'Ghi một từ/cụm trong lời đọc: hiện đúng lúc từ đó được đọc.');
    const inp = d.querySelector('input');
    const box = d.querySelector('.words');
    inp.oninput = () => {
      snapshot();
      setPath(obj, path, inp.value);
      changed();
    };
    d.querySelector('button').onclick = () => {
      const open = box.hidden;
      box.hidden = !open;
      if (!open) return;
      const ws = wordsFor(sceneVoice(scene()));
      box.innerHTML = ws.map((x, i) => `<span data-i="${i}">${esc(x.w)}</span>`).join('');
      box.onclick = (e) => {
        const i = e.target.dataset.i;
        if (i === undefined) return;
        const k = Number(i);
        const word = ws[k];
        let val;
        if (e.shiftKey && inp.value && !/^[\d.]+$/.test(inp.value)) val = inp.value.replace(/#\d+$/, '') + ' ' + word.w;
        else {
          const nth = ws.slice(0, k).filter((x) => x.n === word.n).length + 1;
          val = word.w + (nth > 1 ? '#' + nth : '');
        }
        inp.value = val;
        snapshot();
        setPath(obj, path, val);
        changed();
      };
    };
    return d;
  }

  // ---------- form cảnh ----------
  function renderForm() {
    const f = $('#form');
    f.innerHTML = '';
    if (S.brandOpen) return renderBrand(f);
    const s = scene();
    const mod = S.schema.types[s.type];
    const head = document.createElement('div');
    head.className = 'grp';
    head.innerHTML = `<div class="sectionTitle">Cảnh ${S.sel + 1} (${esc(s.id)})</div>`;
    head.appendChild(fSelect(s, 'type', 'Kiểu cảnh', Object.entries(S.schema.types).map(([k, m]) => [k, m.label])));
    head.querySelector('select').onchange = (e) => changeType(e.target.value);
    f.appendChild(head);

    const vg = document.createElement('div');
    vg.className = 'grp';
    vg.innerHTML = `<div class="sectionTitle">Lời đọc ${stats(s.id).fresh ? '' : '<span class="badge">cần đọc lại</span>'}</div>`;
    if (Array.isArray(s.lines)) {
      vg.appendChild(dialogueField(s));
      if (s.type !== 'chat') {
        const back = document.createElement('button');
        back.textContent = 'Quay về một giọng (bỏ các dòng thoại)';
        back.onclick = () => (snapshot(), (s.voice = sceneVoice(s)), delete s.lines, afterStructural());
        vg.appendChild(back);
      }
    } else {
      vg.appendChild(fText(s, 'voice', 'Lời đọc của cảnh', { area: true, help: 'Đổi lời rồi bấm "Đọc lại giọng": giọng và mốc phụ đề của cảnh này tự cập nhật.' }));
      if (castKeys().length) vg.appendChild(fSelect(s, 'speaker', 'Người nói (giọng riêng trong cast)', [['', '(giọng chung của video)'], ...castKeys().map((k) => [k, `${k} - ${S.content.cast[k].name || ''}`])]));
      const multi = document.createElement('button');
      multi.textContent = 'Chuyển sang thoại nhiều người';
      multi.onclick = () => {
        snapshot();
        ensureCast();
        s.lines = [{ who: castKeys()[0], say: s.voice || '' }];
        delete s.voice;
        delete s.speaker;
        afterStructural();
      };
      vg.appendChild(multi);
    }
    const b = document.createElement('button');
    b.textContent = 'Đọc lại giọng (cảnh này)';
    b.onclick = () => rereadVoice(s.id);
    vg.appendChild(b);
    vg.appendChild(fText(s, 'hold', 'Giữ thêm sau lời đọc (giây, bỏ trống = mặc định)', { type: 'number', attrs: 'step="0.1" min="0"' }));
    const hold = vg.querySelector('input[type=number]');
    hold.oninput = () => {
      snapshot();
      if (hold.value === '') delete s.hold;
      else s.hold = Number(hold.value);
      changed();
    };
    f.appendChild(vg);

    const g = document.createElement('div');
    g.className = 'grp';
    g.innerHTML = `<div class="sectionTitle">Nội dung ${esc(mod.label)}</div>`;
    for (const fd of mod.fields) if (fd.kind !== 'dialogue') g.appendChild(buildField(s, fd));
    f.appendChild(g);

    // chung mọi cảnh: ẩn phụ đề chạy, chữ phản ứng
    const xg = document.createElement('div');
    xg.className = 'grp';
    xg.innerHTML = '<div class="sectionTitle">Hiệu ứng vui</div>';
    const capOff = s.noCaptions === undefined ? s.type === 'chat' : Boolean(s.noCaptions);
    const nc = field('', `<label class="chk"><input type="checkbox" ${capOff ? 'checked' : ''}/> Ẩn phụ đề chạy phía dưới trong cảnh này (SRT/CapCut vẫn giữ)</label>`);
    nc.querySelector('input').onchange = (e) => (snapshot(), (s.noCaptions = e.target.checked), changed());
    xg.appendChild(nc);
    xg.appendChild(reactList(s));
    f.appendChild(xg);

    const bg = document.createElement('div');
    bg.className = 'grp';
    bg.innerHTML = '<div class="sectionTitle">Ảnh nền</div>';
    bg.appendChild(assetSelect(s, 'bg.file', 'Ảnh nền (đặt dưới lớp phủ màu thương hiệu)'));
    bg.appendChild(cropRow(s, 'bg.pos916', 'Khung cắt 9:16'));
    bg.appendChild(cropRow(s, 'bg.pos169', 'Khung cắt 16:9'));
    bg.appendChild(fCheck(s, 'bg.bw', 'Ảnh đen trắng'));
    bg.appendChild(fCheck(s, 'bg.glow', 'Nền tối phát sáng vẽ sẵn (không cần ảnh, bỏ qua ảnh nền)'));
    f.appendChild(bg);

    const cg = document.createElement('div');
    cg.className = 'grp';
    cg.innerHTML = '<div class="sectionTitle">Phụ đề: chữ hiện khác chữ đọc</div>';
    const list = document.createElement('div');
    (s.captionOverrides || []).forEach((o, i) => {
      const r = document.createElement('div');
      r.className = 'pr row';
      r.innerHTML = `<input type="text" value="${esc(o.say)}" placeholder="chữ đọc"/><input type="text" value="${esc(o.show)}" placeholder="chữ hiện"/><button class="small">x</button>`;
      const [a, c] = r.querySelectorAll('input');
      a.oninput = () => (snapshot(), (o.say = a.value), changed());
      c.oninput = () => (snapshot(), (o.show = c.value), changed());
      r.querySelector('button').onclick = () => (snapshot(), s.captionOverrides.splice(i, 1), changed(), renderForm());
      list.appendChild(r);
    });
    cg.appendChild(list);
    const add = document.createElement('button');
    add.textContent = 'Thêm dòng';
    add.onclick = () => (snapshot(), (s.captionOverrides = s.captionOverrides || []).push({ say: '', show: '' }), renderForm());
    cg.appendChild(add);
    f.appendChild(cg);
  }
  function cropRow(obj, path, label) {
    const v = String(getPath(obj, path) || '50% 50%').match(/(-?[\d.]+)%\s+(-?[\d.]+)%/) || [0, 50, 50];
    const d = field(label, `<div class="crop"><span>Ngang</span><input type="range" min="0" max="100" value="${v[1]}"/><span>Dọc</span><input type="range" min="0" max="100" value="${v[2]}"/></div>`);
    const [x, y] = d.querySelectorAll('input');
    const upd = () => (snapshot(), setPath(obj, path, `${x.value}% ${y.value}%`), changed());
    x.oninput = upd;
    y.oninput = upd;
    return d;
  }
  function buildField(s, fd) {
    const k = fd.key;
    switch (fd.kind) {
      case 'textarea': return fText(s, k, fd.label, { area: true });
      case 'showAt': return showAtField(s, k, fd.label);
      case 'select': return fSelect(s, k, fd.label, fd.options);
      case 'asset': return assetSelect(s, k, fd.label, true);
      case 'pair': return pairField(s, k, fd);
      case 'pairs': return pairsField(s, k, fd);
      case 'number': return fText(s, k, fd.label, { type: 'number', attrs: `step="1" min="${fd.min ?? 0}" max="${fd.max ?? 99}"` });
      case 'options': return optionsField(s, k, fd);
      default: return fText(s, k, fd.label);
    }
  }
  function optionsField(s, k, fd) {
    const cur = getPath(s, k) || [];
    const d = field(fd.label, `<textarea>${esc(cur.join('\n'))}</textarea>`, 'Mỗi dòng một lựa chọn, tối đa 3.');
    const ta = d.querySelector('textarea');
    ta.oninput = () => (snapshot(), setPath(s, k, ta.value.split('\n').map((x) => x.trim()).filter(Boolean)), changed());
    return d;
  }
  // danh sách dòng thoại: ai nói + lời đọc + chữ hiện trong bong bóng; thẻ minh chứng và chữ phản ứng là ô nhỏ tuỳ chọn
  function dialogueField(s) {
    const d = field(s.type === 'chat' ? 'Các dòng thoại (mỗi dòng một bong bóng)' : 'Các dòng thoại (mỗi người một giọng riêng)', '<div class="dlg"></div><div class="help">Lời đọc = chữ đọc to. "Chữ hiện" để trống thì hiện đúng chữ đọc; điền khi cần viết số (30 Tết) thay cho chữ (ba mươi Tết).</div>');
    const box = d.querySelector('.dlg');
    const lines = s.lines;
    const draw = () => {
      box.innerHTML = '';
      lines.forEach((l, i) => {
        const el = document.createElement('div');
        el.className = 'dl';
        const who = [...new Set([...castKeys(), l.who].filter((x) => x !== undefined))];
        el.innerHTML = `<div class="row"><select class="who">${who.map((k) => `<option value="${esc(k)}" ${k === l.who ? 'selected' : ''}>${esc(k)}${S.content.cast?.[k] ? ' - ' + esc(S.content.cast[k].name || '') : ' (chưa có trong cast)'}</option>`).join('')}</select><button class="small" data-a="up" type="button">Lên</button><button class="small" data-a="down" type="button">Xuống</button><button class="small" data-a="del" type="button">x</button></div>
          <textarea class="say" placeholder="Lời đọc (chữ nói to)">${esc(l.say || '')}</textarea>
          <input type="text" class="txt" placeholder="Chữ hiện trong bong bóng (trống = giống lời đọc)" value="${esc(l.text || '')}"/>
          <details ${l.fact || l.react ? 'open' : ''}><summary>Thẻ minh chứng / chữ phản ứng</summary>
            <input type="text" class="ft" placeholder="Minh chứng: nội dung" value="${esc(l.fact?.text || '')}"/>
            <input type="text" class="fs" placeholder="Minh chứng: nguồn" value="${esc(l.fact?.source || '')}"/>
            <div class="row"><input type="text" class="rt" placeholder="Chữ phản ứng (VD ỦA?!)" value="${esc(l.react?.text || '')}"/><select class="rs">${['pop', 'shake', 'zoom'].map((k) => `<option ${k === (l.react?.style || 'pop') ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
          </details>`;
        const q = (c) => el.querySelector(c);
        q('.who').onchange = (e) => (snapshot(), (l.who = e.target.value), changed());
        q('.say').oninput = (e) => (snapshot(), (l.say = e.target.value), changed());
        q('.txt').oninput = (e) => (snapshot(), e.target.value ? (l.text = e.target.value) : delete l.text, changed());
        const setFact = () => {
          snapshot();
          if (q('.ft').value || q('.fs').value) l.fact = { text: q('.ft').value, source: q('.fs').value };
          else delete l.fact;
          changed();
        };
        q('.ft').oninput = setFact;
        q('.fs').oninput = setFact;
        const setReact = () => {
          snapshot();
          if (q('.rt').value) l.react = { text: q('.rt').value, style: q('.rs').value };
          else delete l.react;
          changed();
        };
        q('.rt').oninput = setReact;
        q('.rs').onchange = setReact;
        el.querySelectorAll('button').forEach((bt) => {
          bt.onclick = () => {
            const a = bt.dataset.a;
            snapshot();
            if (a === 'del') {
              if (lines.length <= 1) return alert('Phải còn ít nhất 1 dòng thoại.');
              lines.splice(i, 1);
            } else if (a === 'up' && i > 0) [lines[i - 1], lines[i]] = [lines[i], lines[i - 1]];
            else if (a === 'down' && i < lines.length - 1) [lines[i + 1], lines[i]] = [lines[i], lines[i + 1]];
            changed();
            draw();
          };
        });
        box.appendChild(el);
      });
      const add = document.createElement('button');
      add.className = 'small';
      add.type = 'button';
      add.textContent = 'Thêm dòng thoại';
      add.onclick = () => {
        snapshot();
        ensureCast();
        const keys = castKeys();
        const last = lines[lines.length - 1];
        lines.push({ who: keys[(Math.max(0, keys.indexOf(last?.who)) + 1) % keys.length], say: '' });
        changed();
        draw();
      };
      box.appendChild(add);
    };
    draw();
    return d;
  }
  // chữ phản ứng ở cấp cảnh: [{ text, at, style }]
  function reactList(s) {
    const d = field('Chữ phản ứng kiểu truyện tranh (ỦA?!, TRỜI ƠI!)', '<div class="rl"></div>', 'pop = nảy lên; shake = rung cả cảnh; zoom = nhấn nhanh. Mốc "hiện lúc" chọn theo từ trong lời đọc.');
    const box = d.querySelector('.rl');
    const draw = () => {
      box.innerHTML = '';
      (s.react || []).forEach((r, i) => {
        const el = document.createElement('div');
        el.className = 'dl';
        el.innerHTML = `<div class="row"><input type="text" class="rt" placeholder="Chữ (tối đa 24 ký tự)" value="${esc(r.text || '')}"/><select class="rs">${['pop', 'shake', 'zoom'].map((k) => `<option ${k === (r.style || 'pop') ? 'selected' : ''}>${k}</option>`).join('')}</select><button class="small" type="button">x</button></div>`;
        el.querySelector('.rt').oninput = (e) => (snapshot(), (r.text = e.target.value), changed());
        el.querySelector('.rs').onchange = (e) => (snapshot(), (r.style = e.target.value), changed());
        el.querySelector('button').onclick = () => (snapshot(), s.react.splice(i, 1), s.react.length || delete s.react, changed(), renderForm());
        el.appendChild(showAtField(r, 'at', 'Hiện lúc'));
        box.appendChild(el);
      });
      const add = document.createElement('button');
      add.className = 'small';
      add.type = 'button';
      add.textContent = 'Thêm chữ phản ứng';
      add.onclick = () => (snapshot(), (s.react = s.react || []).push({ text: '', at: '', style: 'pop' }), renderForm());
      box.appendChild(add);
    };
    draw();
    return d;
  }
  function pairField(s, k, fd) {
    const cur = getPath(s, k) || ['', ''];
    const d = field(fd.label, `<div class="row"><input type="text" value="${esc(cur[0])}" placeholder="${esc(fd.placeholders?.[0] || '')}"/><input type="text" value="${esc(cur[1])}" placeholder="${esc(fd.placeholders?.[1] || '')}"/></div>`);
    const [a, b] = d.querySelectorAll('input');
    const u = () => (snapshot(), setPath(s, k, [a.value, b.value]), changed());
    a.oninput = u;
    b.oninput = u;
    return d;
  }
  function pairsField(s, k, fd) {
    const rows = getPath(s, k) || [];
    const d = field(fd.label, '<div class="pairs"></div>');
    const box = d.querySelector('.pairs');
    const draw = () => {
      box.innerHTML = '';
      rows.forEach((r, i) => {
        const el = document.createElement('div');
        el.className = 'pr';
        el.innerHTML = `<input type="text" value="${esc(r[0])}"/><input type="text" value="${esc(r[1])}"/><button class="small">x</button>`;
        const [a, b] = el.querySelectorAll('input');
        const u = () => (snapshot(), (r[0] = a.value), (r[1] = b.value), setPath(s, k, rows), changed());
        a.oninput = u;
        b.oninput = u;
        el.querySelector('button').onclick = () => (snapshot(), rows.splice(i, 1), setPath(s, k, rows), changed(), draw());
        box.appendChild(el);
      });
      if (rows.length < (fd.max || 4)) {
        const add = document.createElement('button');
        add.className = 'small';
        add.textContent = 'Thêm hàng';
        add.onclick = () => (snapshot(), rows.push(['', '']), setPath(s, k, rows), changed(), draw());
        box.appendChild(add);
      }
    };
    draw();
    return d;
  }
  function changeType(type) {
    const s = scene();
    const d = JSON.parse(JSON.stringify(S.schema.types[type].defaults));
    snapshot();
    const next = { ...d, id: s.id, type, bg: s.bg };
    if (s.hold !== undefined) next.hold = s.hold;
    for (const k of ['speaker', 'noCaptions', 'react']) if (s[k] !== undefined) next[k] = s[k];
    if (Array.isArray(s.lines) && s.lines.length) {
      next.lines = s.lines;
      delete next.voice;
    } else if (Array.isArray(d.lines)) {
      ensureCast();
      next.lines = [{ who: castKeys()[0], say: s.voice || 'Dòng thoại thứ nhất.' }, { who: castKeys()[1] || castKeys()[0], say: 'Dòng thoại thứ hai.' }];
      delete next.voice;
    } else next.voice = s.voice;
    S.content.scenes[S.sel] = next;
    afterStructural();
  }

  // ---------- thương hiệu / giọng / nhạc ----------
  function renderBrand(f) {
    const c = S.content;
    const mk = (title) => {
      const g = document.createElement('div');
      g.className = 'grp';
      g.innerHTML = `<div class="sectionTitle">${title}</div>`;
      f.appendChild(g);
      return g;
    };
    let g = mk('Thương hiệu');
    for (const [k, l] of [['primary', 'Màu chính (nhấn, đường bay, thanh tiến độ)'], ['button', 'Màu nút / chip'], ['primaryLight', 'Màu chữ nhấn trong phụ đề'], ['bgDark', 'Màu nền tối']]) g.appendChild(fColor(c, 'brand.' + k, l));
    g.appendChild(fText(c, 'brand.fontHeading', 'Font tiêu đề (có dấu tiếng Việt)'));
    g.appendChild(fText(c, 'brand.fontBody', 'Font nội dung'));
    g.appendChild(assetSelect(c, 'brand.logo', 'Logo (đặt trên khung trắng)', true));
    g.appendChild(fText(c, 'brand.hotline', 'Hotline'));
    g.appendChild(fText(c, 'brand.source', 'Nguồn màu/logo (link website)'));
    g = mk('Giọng đọc');
    g.appendChild(fSelect(c, 'voice.engine', 'Bộ đọc', [['edge-tts', 'edge-tts (giọng thật)'], ['stub', 'stub (giọng giả để thử)']]));
    g.appendChild(fText(c, 'voice.voice', 'Giọng'));
    g.appendChild(fText(c, 'voice.rate', 'Tốc độ (VD +8%)'));
    const vc = fText(c, 'voice.vocab', 'Từ riêng cho whisper (cách nhau dấu phẩy)');
    const vi = vc.querySelector('input');
    vi.value = (c.voice.vocab || []).join(', ');
    vi.oninput = () => (snapshot(), (c.voice.vocab = vi.value.split(',').map((x) => x.trim()).filter(Boolean)), markDirty());
    g.appendChild(vc);
    g = mk('Giao diện & người nói');
    g.appendChild(fSelect(c, 'theme', 'Giao diện chung', [['glass', 'glass: kính tối, chữ màu thương hiệu (mặc định)'], ['pop', 'pop: sáng, vui, chữ trắng viền dày, nhấn vàng']]));
    g.appendChild(castEditor(c));
    g = mk('Nhạc nền');
    g.appendChild(fText(c, 'music.volume', 'Âm lượng nhạc (0-1)', { type: 'number', attrs: 'step="0.05" min="0" max="1"' }));
    g.appendChild(fText(c, 'music.fadeOut', 'Fade-out cuối (giây)', { type: 'number', attrs: 'step="0.1" min="0" max="10"' }));
    g.appendChild(fCheck(c, 'music.duck', 'Nhạc tự nhỏ lại khi có giọng'));
    g = mk('Phụ đề & bài đăng');
    const hl = fText(c, 'captions.highlight', 'Từ khoá tô màu trong phụ đề (mỗi dòng 1 từ)', { area: true });
    const ta = hl.querySelector('textarea');
    ta.value = (c.captions?.highlight || []).join('\n');
    ta.oninput = () => (snapshot(), (c.captions = c.captions || {}), (c.captions.highlight = ta.value.split('\n').map((x) => x.trim()).filter(Boolean)), changed());
    g.appendChild(hl);
    const pc = fText(c, 'post.caption', 'Caption đăng bài (CAPTION.txt)', { area: true });
    const pa = pc.querySelector('textarea');
    pa.value = [].concat(c.post?.caption || []).join('\n');
    pa.oninput = () => (snapshot(), (c.post = c.post || {}), (c.post.caption = pa.value.split('\n')), markDirty());
    g.appendChild(pc);
  }

  // người nói (cast): tên, giọng, tốc độ, cao độ, bên bong bóng chat, avatar
  function castEditor(c) {
    const wrap = document.createElement('div');
    const draw = () => {
      wrap.innerHTML = '<div class="help">Mỗi người nói một giọng riêng (tiếng Việt chỉ có 2 giọng: HoaiMy nữ, NamMinh nam; đổi cao độ để phân biệt thêm). Cảnh dùng người nói qua "Người nói" hoặc "Các dòng thoại".</div>';
      Object.entries(c.cast || {}).forEach(([k, m]) => {
        const el = document.createElement('div');
        el.className = 'dl';
        const voices = [...new Set([...VI_VOICES, m.voice].filter(Boolean))];
        el.innerHTML = `<div class="row"><b style="flex:1">${esc(k)}</b><button class="small" type="button">Xoá</button></div>
          <input type="text" class="n" placeholder="Tên hiện trên chat" value="${esc(m.name || '')}"/>
          <div class="row"><select class="v">${voices.map((v) => `<option ${v === m.voice ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select><select class="sd"><option value="left" ${m.side === 'left' ? 'selected' : ''}>chat bên trái</option><option value="right" ${m.side === 'right' ? 'selected' : ''}>chat bên phải</option></select></div>
          <div class="row"><input type="text" class="r" placeholder="Tốc độ +6%" value="${esc(m.rate || '')}"/><input type="text" class="p" placeholder="Cao độ +0Hz" value="${esc(m.pitch || '')}"/><input type="text" class="a" placeholder="Avatar (AT hoặc logo)" value="${esc(m.avatar || '')}"/></div>`;
        const q = (x) => el.querySelector(x);
        q('.n').oninput = (e) => (snapshot(), (m.name = e.target.value), markDirty());
        q('.v').onchange = (e) => (snapshot(), (m.voice = e.target.value), markDirty());
        q('.sd').onchange = (e) => (snapshot(), (m.side = e.target.value), markDirty());
        q('.r').oninput = (e) => (snapshot(), (m.rate = e.target.value), markDirty());
        q('.p').oninput = (e) => (snapshot(), (m.pitch = e.target.value), markDirty());
        q('.a').oninput = (e) => (snapshot(), (m.avatar = e.target.value), markDirty());
        q('button').onclick = () => (snapshot(), delete c.cast[k], markDirty(), draw());
        wrap.appendChild(el);
      });
      const add = document.createElement('button');
      add.className = 'small';
      add.type = 'button';
      add.textContent = 'Thêm người nói';
      add.onclick = () => {
        const key = (prompt('Khoá ngắn không dấu cho người nói (VD khach, mc):') || '').trim();
        if (!/^[a-z][a-z0-9_-]*$/i.test(key) || (c.cast || {})[key]) return key && alert('Khoá chưa hợp lệ hoặc đã có.');
        snapshot();
        c.cast = c.cast || {};
        const n = Object.keys(c.cast).length;
        c.cast[key] = { name: key, voice: VI_VOICES[n % 2], rate: '+6%', pitch: '+0Hz', side: n % 2 ? 'right' : 'left', avatar: key.slice(0, 2).toUpperCase() };
        markDirty();
        draw();
      };
      wrap.appendChild(add);
    };
    draw();
    return wrap;
  }

  // ---------- xem trước ----------
  let previewTimer = null, previewSeq = 0;
  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(refreshPreview, 350);
  }
  async function refreshPreview() {
    const seq = ++previewSeq;
    const r = await api('/api/compose', { method: 'POST', body: { content: S.content, aspect: S.aspect } });
    if (seq !== previewSeq) return;
    if (!r.ok) return showErrors(r.errors || [r.error || 'Không dựng được bản xem trước']);
    hideErrors();
    S.info = r;
    S.voices = r.voices;
    renderList();
    const fr = $('#frame');
    fr.style.width = r.W + 'px';
    fr.style.height = r.H + 'px';
    $('#frameWrap').style.width = r.W + 'px';
    $('#frameWrap').style.height = r.H + 'px';
    fit();
    $('#seek').max = r.total;
    fr.onload = () => waitTimeline(0);
    fr.srcdoc = r.html;
    drawTimeline();
    drawSafe();
    $('#audioNote').textContent = S.voices.some((v) => !v.fresh) ? 'Có cảnh cần đọc lại: tiếng chưa khớp' : '';
  }
  function waitTimeline(n) {
    const tl = $('#frame').contentWindow?.__timelines?.main;
    if (tl) return seek(S.t, true);
    if (n < 60) setTimeout(() => waitTimeline(n + 1), 150);
  }
  function fit() {
    const st = $('#stage');
    const W = parseInt($('#frame').style.width) || 1080, H = parseInt($('#frame').style.height) || 1920;
    const sc = Math.min((st.clientWidth - 20) / W, (st.clientHeight - 20) / H);
    $('#frameWrap').style.transform = `scale(${sc})`;
    $('#frameWrap').style.margin = `${(-(H * (1 - sc)) / 2)}px ${(-(W * (1 - sc)) / 2)}px`;
  }
  function drawSafe() {
    const o = $('#safeOverlay');
    o.hidden = !$('#safe').checked;
    if (o.hidden) return;
    const v = S.aspect === '9:16';
    // Ước lượng khung an toàn Reels/TikTok/Shorts (xem ghi chú trong tài liệu): vùng bị giao diện app che
    o.innerHTML = v
      ? '<i style="left:0;right:0;top:0;height:13%"></i><i style="left:0;right:0;bottom:0;height:22%"></i><i style="right:0;top:55%;bottom:22%;width:14%"></i>'
      : '<i style="left:0;right:0;top:0;height:5%"></i><i style="left:0;right:0;bottom:0;height:5%"></i>';
  }
  function seek(t, silent) {
    S.t = Math.max(0, Math.min(t, S.info?.total || 0));
    const tl = $('#frame').contentWindow?.__timelines?.main;
    if (tl) tl.seek(S.t);
    $('#seek').value = S.t;
    $('#time').textContent = `${fmt(S.t)} / ${fmt(S.info?.total || 0)}`;
    const head = document.querySelector('#timeline .head');
    if (head && S.info) head.style.left = (S.t / S.info.total) * 100 + '%';
    if (!silent && S.playing) syncAudio();
  }
  let raf = null, t0 = 0, base = 0;
  function syncAudio() {
    const a = $('#audio');
    if (!S.hasMix || S.voices.some((v) => !v.fresh)) return;
    try {
      a.currentTime = S.t;
    } catch {}
  }
  function play() {
    if (!S.info) return;
    if (S.t >= S.info.total - 0.05) S.t = 0;
    S.playing = true;
    $('#btnPlay').textContent = 'Dừng';
    const a = $('#audio');
    if (S.hasMix && !S.voices.some((v) => !v.fresh)) {
      a.src = '/files/work/render/mix.wav?ts=' + (S.mixTs || 0);
      a.currentTime = S.t;
      a.play().catch(() => {});
    }
    t0 = performance.now();
    base = S.t;
    const loop = () => {
      if (!S.playing) return;
      const t = base + (performance.now() - t0) / 1000;
      if (t >= S.info.total) return pause();
      seek(t, true);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  function pause() {
    S.playing = false;
    $('#btnPlay').textContent = 'Phát';
    $('#audio').pause();
    cancelAnimationFrame(raf);
  }
  function drawTimeline() {
    const tl = $('#timeline');
    const T = S.info.total;
    tl.innerHTML = S.info.scenes.map((s, i) => `<div class="blk" style="left:${(s.start / T) * 100}%;width:${((s.end - s.start) / T) * 100}%">${i + 1}. ${esc(S.content.scenes[i]?.type || '')}</div>`).join('') + S.info.captions.map((c) => `<div class="cap" style="left:${(c.start / T) * 100}%;width:${Math.max(0.4, ((c.end - c.start) / T) * 100)}%">${esc(c.text)}</div>`).join('') + '<div class="head"></div>';
    seek(S.t, true);
  }

  // ---------- lưu / xuất ----------
  function showErrors(list) {
    const e = $('#errors');
    e.hidden = false;
    e.innerHTML = '<b>Chưa hợp lệ:</b><br>' + list.map((x) => '- ' + esc(x)).join('<br>');
  }
  function hideErrors() {
    $('#errors').hidden = true;
  }
  async function save() {
    const r = await api('/api/content', { method: 'PUT', body: S.content });
    if (!r.ok) {
      showErrors(r.errors || [r.error || 'Lưu lỗi']);
      return false;
    }
    hideErrors();
    S.dirty = false;
    S.voices = r.voices;
    $('#dirty').textContent = 'đã lưu (sao lưu ' + (r.backup ? r.backup.split(/[\\/]/).pop() : '-') + ')';
    renderList();
    return true;
  }
  async function rereadVoice(id) {
    if (!(await save())) return;
    $('#dirty').textContent = 'đang đọc lại cảnh ' + id + '...';
    const r = await api('/api/voice', { method: 'POST', body: { scene: id } });
    if (!r.ok) return showErrors(r.errors || [r.error || 'Đọc lại giọng lỗi']);
    S.voices = r.voices;
    $('#dirty').textContent = 'đã đọc lại ' + id + ' (mix cần xuất lại)';
    S.hasMix = false;
    renderAll();
    refreshPreview();
  }
  async function exportVideo() {
    if (!confirm('Bạn đã bấm Phát xem thử từng cảnh và ưng chưa?\nXuất video = DUYỆT bản này rồi render (mất vài phút mỗi tỉ lệ).')) return;
    if (!(await save())) return;
    const r = await api('/api/deliver', { method: 'POST', body: {} });
    if (!r.ok) return showErrors(r.errors || [r.error || 'Không bắt đầu xuất được']);
    const box = $('#jobBox'), log = $('#jobLog');
    box.hidden = false;
    log.textContent = 'Đang chạy... (mỗi tỉ lệ khung render vài phút)';
    const poll = async () => {
      const j = await api('/api/jobs/' + r.jobId);
      log.textContent = (j.log || []).join('\n') + (j.status === 'done' ? '\nXONG. Xem thư mục output/.' : j.status === 'error' ? '\nLỖI: ' + j.error : '');
      log.scrollTop = log.scrollHeight;
      if (j.status === 'running') setTimeout(poll, 2000);
      else if (j.status === 'done') {
        S.hasMix = true;
        S.mixTs = Date.now();
        refreshPreview();
      }
    };
    poll();
  }

  function renderAll() {
    renderList();
    renderForm();
  }

  async function init() {
    S.schema = await api('/api/schema');
    const c = await api('/api/content');
    S.content = c.content;
    S.content.captions = S.content.captions || { highlight: [] };
    S.assets = c.assets;
    S.voices = c.voices;
    S.hasMix = c.hasMix;
    $('#title').textContent = 'Trình sửa video giải thích - ' + c.slug;
    $('#addType').innerHTML = Object.entries(S.schema.types).map(([k, m]) => `<option value="${k}">${esc(m.label)}</option>`).join('');
    $('#btnAdd').onclick = addScene;
    $('#btnBrand').onclick = () => ((S.brandOpen = true), renderAll());
    $('#btnUndo').onclick = undo;
    $('#btnRedo').onclick = redo;
    $('#btnSave').onclick = save;
    $('#btnExport').onclick = exportVideo;
    $('#jobClose').onclick = () => ($('#jobBox').hidden = true);
    $('#btnPlay').onclick = () => (S.playing ? pause() : play());
    $('#seek').oninput = (e) => (pause(), seek(Number(e.target.value)));
    $('#timeline').onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      pause();
      seek(((e.clientX - r.left) / r.width) * (S.info?.total || 0));
    };
    $('#safe').onchange = drawSafe;
    const setAspect = (a) => {
      S.aspect = a;
      $('#asp916').classList.toggle('on', a === '9:16');
      $('#asp169').classList.toggle('on', a === '16:9');
      refreshPreview();
    };
    $('#asp916').onclick = () => setAspect('9:16');
    $('#asp169').onclick = () => setAspect('16:9');
    window.addEventListener('resize', fit);
    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') (e.preventDefault(), save());
      else if (mod && e.key.toLowerCase() === 'z') (e.preventDefault(), undo());
      else if (mod && e.key.toLowerCase() === 'y') (e.preventDefault(), redo());
    });
    window.addEventListener('beforeunload', (e) => {
      if (S.dirty) e.preventDefault();
    });
    window.__editor = S; // phục vụ kiểm tra tự động
    renderAll();
    refreshPreview();
  }
  init();
})();
