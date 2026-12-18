// Trình sửa trên trình duyệt cho NOI-DUNG.json. Chỉ nghe 127.0.0.1, token mỗi phiên, chặn đường dẫn ra ngoài thư mục video.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { alignScene, computeTiming, writeTimingFiles } from './align.mjs';
import { composeHtml } from './compose.mjs';
import { ASPECTS, THEMES, VI_VOICES, loadContent, projectOf, validateContent, withDefaults } from './content.mjs';
import { approvePreview, deliverAll } from './pipeline.mjs';
import { ensureVoices, sceneVoiceState } from './voice.mjs';
import { EXPLAINER_DIR, backupFile, ensureDir, writeJson } from './util.mjs';
import { SCENE_TYPES } from '../scenes/index.js';
import { SFX_NAMES } from './sfxsynth.mjs';
import { ICON_NAMES } from '../scenes/icons.js';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.srt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};
const UPLOAD_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const realInside = (dir, target) => {
  try {
    const d = fs.realpathSync(dir);
    const t = fs.realpathSync(target);
    return t === d || t.startsWith(d + path.sep);
  } catch {
    return false;
  }
};

export function createExplainerEditor(contentPath, { token = crypto.randomBytes(16).toString('hex') } = {}) {
  const proj = projectOf(contentPath);
  const jobs = new Map();
  let server = null;
  let port = 0;

  const json = (res, code, obj) => {
    const body = JSON.stringify(obj);
    res.writeHead(code, { 'content-type': MIME['.json'], 'cache-control': 'no-store' });
    res.end(body);
  };
  const readBody = (req, limit = 2_000_000) =>
    new Promise((resolve, reject) => {
      const chunks = [];
      let n = 0;
      req.on('data', (c) => {
        n += c.length;
        if (n > limit) {
          reject(Object.assign(new Error('Dữ liệu quá lớn.'), { code: 413 }));
          req.destroy();
        } else chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });

  function schema() {
    const types = {};
    for (const [k, m] of Object.entries(SCENE_TYPES)) types[k] = { label: m.label, fields: m.fields, defaults: m.defaults() };
    return { types, icons: ICON_NAMES, aspects: ASPECTS, voices: VI_VOICES, sfx: SFX_NAMES, themes: THEMES };
  }

  function listAssets() {
    const out = [];
    const walk = (d, depth) => {
      if (!fs.existsSync(d) || depth > 2) return;
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p, depth + 1);
        else if (/\.(jpe?g|png|webp)$/i.test(e.name) && !/test/i.test(e.name)) out.push(path.relative(proj.dir, p).replace(/\\/g, '/'));
      }
    };
    walk(proj.assets, 0);
    return out.sort();
  }

  function voiceStatus(content) {
    return content.scenes.map((s) => {
      const st = sceneVoiceState(proj, content, s);
      return { id: s.id, exists: st.exists, fresh: st.fresh, needsVoice: !st.fresh };
    });
  }

  async function handle(req, res) {
    const host = String(req.headers.host || '');
    if (!new RegExp(`^(127\\.0\\.0\\.1|localhost):${port}$`).test(host)) return json(res, 403, { ok: false, error: 'Host không hợp lệ.' });
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    const p = url.pathname;
    const write = req.method !== 'GET' && req.method !== 'HEAD';
    if (write && req.headers['x-editor-token'] !== token) return json(res, 403, { ok: false, error: 'Thiếu hoặc sai token phiên.' });

    try {
      if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
        const html = fs.readFileSync(path.join(EXPLAINER_DIR, 'editor', 'index.html'), 'utf8').replace(/__TOKEN__/g, token);
        res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
        return res.end(html);
      }
      if (req.method === 'GET' && (p === '/editor.js' || p === '/editor.css')) {
        res.writeHead(200, { 'content-type': MIME[path.extname(p)], 'cache-control': 'no-store' });
        return res.end(fs.readFileSync(path.join(EXPLAINER_DIR, 'editor', p.slice(1))));
      }
      if (req.method === 'GET' && p === '/api/schema') return json(res, 200, { ok: true, ...schema() });
      if (req.method === 'GET' && p === '/api/content') {
        const raw = JSON.parse(fs.readFileSync(proj.contentPath, 'utf8'));
        const c = withDefaults(raw);
        return json(res, 200, { ok: true, content: raw, slug: c.slug, assets: listAssets(), voices: voiceStatus(c), hasMix: fs.existsSync(path.join(proj.render, 'mix.wav')) });
      }
      if (req.method === 'PUT' && p === '/api/content') {
        let body;
        try {
          body = JSON.parse((await readBody(req)).toString('utf8'));
        } catch {
          return json(res, 400, { ok: false, errors: ['Nội dung gửi lên không phải JSON hợp lệ.'] });
        }
        const v = validateContent(withDefaults(body), proj);
        if (v.errors.length) return json(res, 400, { ok: false, errors: v.errors });
        const backup = backupFile(proj.contentPath, 20);
        writeJson(proj.contentPath, body);
        return json(res, 200, { ok: true, backup, warnings: v.warnings, voices: voiceStatus(withDefaults(body)) });
      }
      if (req.method === 'POST' && p === '/api/compose') {
        const { content: draft, aspect } = JSON.parse((await readBody(req, 4_000_000)).toString('utf8'));
        const c = withDefaults(draft);
        const v = validateContent(c, proj);
        if (v.errors.length) return json(res, 200, { ok: false, errors: v.errors });
        const timing = computeTiming(proj, c);
        const r = composeHtml(proj, c, ASPECTS.includes(aspect) ? aspect : '9:16', timing, { preview: true });
        return json(res, 200, {
          ok: true, html: r.html, W: r.W, H: r.H, total: timing.total, warnings: r.warnings, marks: r.marks,
          scenes: timing.scenes.map((s) => ({ id: s.id, start: s.start, end: s.end, voiceAt: s.voiceAt, source: s.source, voiceFresh: s.voiceFresh })),
          captions: timing.captions.map((x) => ({ start: x.start, end: x.end, text: x.text })),
          voices: voiceStatus(c),
        });
      }
      if (req.method === 'POST' && p === '/api/voice') {
        const { scene } = JSON.parse((await readBody(req)).toString('utf8'));
        const c = loadContent(proj.contentPath);
        if (!c.scenes.some((s) => s.id === scene)) return json(res, 400, { ok: false, errors: [`Không có cảnh ${scene}.`] });
        const logs = [];
        const done = await ensureVoices(proj, c, { only: [scene], log: (l) => logs.push(l) });
        alignScene(proj, c, c.scenes.find((s) => s.id === scene), { log: (l) => logs.push(l) });
        writeTimingFiles(proj, computeTiming(proj, c));
        return json(res, 200, { ok: true, result: done, logs, voices: voiceStatus(c) });
      }
      if (req.method === 'POST' && p === '/api/deliver') {
        const c = loadContent(proj.contentPath);
        const v = validateContent(c, proj);
        if (v.errors.length) return json(res, 400, { ok: false, errors: v.errors });
        const id = crypto.randomBytes(6).toString('hex');
        const job = { id, status: 'running', log: [], result: null, error: null, startedAt: Date.now() };
        jobs.set(id, job);
        // Người dùng bấm "Xuất video" sau khi đã xem chạy thử có tiếng trong trình sửa = duyệt bản xem trước.
        approvePreview(proj, { by: 'editor', note: 'Bấm Xuất video trong trình sửa' });
        deliverAll(proj, c, { log: (l) => job.log.push(l) })
          .then((r) => ((job.status = 'done'), (job.result = r)))
          .catch((e) => ((job.status = 'error'), (job.error = e.message)));
        return json(res, 202, { ok: true, jobId: id });
      }
      if (req.method === 'GET' && p.startsWith('/api/jobs/')) {
        const job = jobs.get(p.slice(10));
        return job ? json(res, 200, { ok: true, ...job, log: job.log.slice(-60) }) : json(res, 404, { ok: false });
      }
      if (req.method === 'POST' && p === '/api/upload') {
        const name = path.basename(String(url.searchParams.get('name') || 'anh.jpg')).replace(/[^A-Za-z0-9._-]+/g, '_');
        const ext = path.extname(name).toLowerCase();
        if (!UPLOAD_EXT.has(ext)) return json(res, 400, { ok: false, errors: ['Chỉ nhận ảnh .jpg, .png, .webp.'] });
        const buf = await readBody(req, 20_000_000);
        const head = buf.subarray(0, 12);
        const okMagic = (head[0] === 0xff && head[1] === 0xd8) || head.subarray(1, 4).toString() === 'PNG' || (head.subarray(0, 4).toString() === 'RIFF' && head.subarray(8, 12).toString() === 'WEBP');
        if (!okMagic) return json(res, 400, { ok: false, errors: ['File không phải ảnh hợp lệ.'] });
        ensureDir(proj.assets);
        let dest = path.join(proj.assets, name);
        for (let i = 1; fs.existsSync(dest); i++) dest = path.join(proj.assets, `${path.basename(name, ext)}-${i}${ext}`);
        fs.writeFileSync(dest, buf);
        return json(res, 200, { ok: true, file: path.relative(proj.dir, dest).replace(/\\/g, '/'), assets: listAssets() });
      }
      if (req.method === 'POST' && p === '/api/shutdown') {
        json(res, 200, { ok: true });
        setTimeout(() => close(), 100);
        return;
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && p.startsWith('/files/')) {
        let rel;
        try {
          rel = decodeURIComponent(p.slice(7));
        } catch {
          return json(res, 400, { ok: false });
        }
        if (rel.includes('\0') || path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) return json(res, 403, { ok: false });
        const abs = path.resolve(proj.dir, rel);
        if (!abs.startsWith(proj.dir + path.sep) || !fs.existsSync(abs) || !fs.statSync(abs).isFile() || !realInside(proj.dir, abs)) return json(res, 404, { ok: false });
        const size = fs.statSync(abs).size;
        const type = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
        const range = req.headers.range && String(req.headers.range).match(/^bytes=(\d*)-(\d*)$/);
        if (range) {
          let s = range[1] === '' ? size - Number(range[2]) : Number(range[1]);
          let e = range[1] !== '' && range[2] !== '' ? Math.min(Number(range[2]), size - 1) : size - 1;
          if (!(s >= 0 && s < size && e >= s)) {
            res.writeHead(416, { 'content-range': `bytes */${size}` });
            return res.end();
          }
          res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${s}-${e}/${size}`, 'content-length': e - s + 1, 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
          return fs.createReadStream(abs, { start: s, end: e }).pipe(res);
        }
        res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
        return req.method === 'HEAD' ? res.end() : fs.createReadStream(abs).pipe(res);
      }
      return json(res, 404, { ok: false, error: 'Không có đường dẫn này.' });
    } catch (e) {
      return json(res, e.code === 413 ? 413 : 500, { ok: false, error: e.message });
    }
  }

  function close() {
    return new Promise((resolve) => (server ? server.close(() => resolve()) : resolve()));
  }

  async function listen(wantPort = 3460, strict = false) {
    server = http.createServer((req, res) => handle(req, res));
    const tryListen = (pt) =>
      new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(pt, '127.0.0.1', () => {
          server.removeAllListeners('error');
          resolve(server.address().port);
        });
      });
    try {
      port = await tryListen(wantPort);
    } catch (e) {
      if (e.code === 'EADDRINUSE' && !strict && wantPort !== 0) port = await tryListen(0);
      else throw e;
    }
    return { url: `http://127.0.0.1:${port}/`, port, token, content: proj.contentPath };
  }

  return { listen, close, proj };
}
