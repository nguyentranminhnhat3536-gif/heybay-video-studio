// Render HyperFrames, ghép tiếng, ảnh bìa, QA (ảnh chụp nhiều mốc + kiểm tra hình học đường bay + ảnh lưới).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { ASPECT_DIR, ASPECT_TAG } from './content.mjs';
import { composeHtml } from './compose.mjs';
import { measureLufs } from './audio.mjs';
import { ensureDir, findBin, findChrome, r3, run, runAsync, slash, totalRamGb } from './util.mjs';

const WH = { '9:16': [1080, 1920], '16:9': [1920, 1080] };

export function hyperframesCmd() {
  const npx = findBin('npx');
  if (!npx) throw new Error('Không thấy npx (cần Node.js) để chạy HyperFrames.');
  return npx;
}

export function lintComposition(dir) {
  const r = run(hyperframesCmd(), ['hyperframes', 'lint', dir], { allowFail: true, timeout: 120000 });
  return { ok: r.status === 0, out: String(r.stdout || '') + String(r.stderr || '') };
}

/** Render đồ họa (không tiếng) ra work/render/gfx-<tag>.mp4. */
export async function renderGfx(proj, aspect, { quality = 'standard', workers, log, out: outFile } = {}) {
  const dir = proj.hfDir(aspect);
  if (!fs.existsSync(path.join(dir, 'index.html'))) throw new Error(`Chưa dựng composition ${aspect}. Chạy: build.`);
  ensureDir(proj.render);
  const out = outFile || path.join(proj.render, `gfx-${ASPECT_TAG[aspect]}.mp4`);
  const w = workers ?? (totalRamGb() <= 8.5 ? 1 : 2); // R006: máy ít RAM chỉ chạy 1 worker
  log?.(`Render ${aspect} (--quality ${quality} --workers ${w})... có thể mất vài phút`);
  const t0 = Date.now();
  await runAsync(hyperframesCmd(), ['hyperframes', 'render', dir, '--quality', quality, '--workers', String(w), '--output', out], { onLine: (l) => /error|fail|complete|encod/i.test(l) && log?.('  ' + l.slice(0, 160)) });
  log?.(`  xong ${aspect} sau ${Math.round((Date.now() - t0) / 1000)} giây`);
  return out;
}

/** Ghép tiếng vào đồ họa. */
export function muxAudio(gfx, wav, out) {
  run('ffmpeg', ['-loglevel', 'error', '-y', '-i', gfx, '-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]);
  return out;
}

export function extractFrame(video, t, out, scaleW) {
  const vf = scaleW ? ['-vf', `scale=${scaleW}:-2`] : [];
  run('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(Math.max(0, t)), '-i', video, '-frames:v', '1', ...vf, '-q:v', '2', out]);
  return out;
}

/** Ảnh lưới: 2 khung mỗi cảnh (35% và 85%), xếp theo cột. */
export function contactSheet(video, timing, aspect, out) {
  const tmp = path.join(path.dirname(out), `.sheet-${ASPECT_TAG[aspect]}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  ensureDir(tmp);
  const w = aspect === '9:16' ? 300 : 480;
  const times = [];
  timing.scenes.forEach((s) => {
    times.push(s.start + (s.end - s.start) * 0.35, s.start + (s.end - s.start) * 0.85);
  });
  times.forEach((t, i) => extractFrame(video, Math.min(t, timing.total - 0.1), path.join(tmp, `f${String(i).padStart(3, '0')}.png`), w));
  const cols = aspect === '9:16' ? 8 : 4;
  const rows = Math.ceil(times.length / cols);
  run('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '1', '-i', path.join(tmp, 'f%03d.png'), '-vf', `tile=${cols}x${rows}:padding=4:color=black`, '-frames:v', '1', out]);
  fs.rmSync(tmp, { recursive: true, force: true });
  return out;
}

// ---------- QA bằng Chrome không giao diện ----------
function staticServer(root) {
  const mime = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.js': 'text/javascript', '.css': 'text/css' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const p = path.resolve(root, '.' + u);
    if (!p.startsWith(path.resolve(root)) || !fs.existsSync(p) || !fs.statSync(p).isFile()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'content-type': mime[path.extname(p).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port })));
}

function chromeRun(chrome, args, timeoutMs = 90000) {
  return new Promise((resolve) => {
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'explainer-chrome-qa-'));
    const linuxFlags = process.platform === 'linux' ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] : [];
    const p = spawn(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', ...linuxFlags, `--user-data-dir=${prof}`, ...args], { windowsHide: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', () => {});
    const done = () => {
      clearTimeout(timer);
      try { fs.rmSync(prof, { recursive: true, force: true }); } catch {}
      resolve(out);
    };
    const timer = setTimeout(() => p.kill(), timeoutMs);
    p.on('close', done);
    p.on('error', done);
  });
}

async function chromeShot(chrome, url, W, H, out) {
  await chromeRun(chrome, [`--window-size=${W},${H}`, '--virtual-time-budget=7000', `--screenshot=${out}`, url]);
  return fs.existsSync(out);
}

async function chromeProbe(chrome, url, W, H) {
  const out = await chromeRun(chrome, [`--window-size=${W},${H}`, '--virtual-time-budget=7000', '--dump-dom', url]);
  const m = String(out).match(/<pre id="probe"[^>]*>([\s\S]*?)<\/pre>/);
  if (!m) return null;
  try {
    return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  } catch {
    return null;
  }
}

/**
 * QA: ảnh chụp ≥3 mốc mỗi cảnh (cảnh đường bay: 4 mốc trong lúc bay + sau khi dừng) cho mỗi tỉ lệ,
 * kiểm tra hình học đường bay (R011): chấm nằm trên đường, máy bay không vượt chấm cuối, nét vẽ không đi trước máy bay.
 */
export async function qaFrames(proj, content, timing, marks, aspects, { log } = {}) {
  const chrome = findChrome();
  if (!chrome) throw new Error('Không thấy Chrome để chụp ảnh QA (đặt CHROME_PATH nếu cài ở chỗ lạ).');
  const { srv, port } = await staticServer(proj.work);
  const report = [];
  try {
    for (const aspect of aspects) {
      const [W, H] = WH[aspect];
      const tag = ASPECT_TAG[aspect];
      const outDir = ensureDir(path.join(proj.qa, tag));
      const base = `http://127.0.0.1:${port}/${ASPECT_DIR[aspect]}/index.html`;
      for (const s of timing.scenes) {
        const m = marks[s.id] || {};
        const span = s.end - s.start;
        let times;
        if (m.flyStart !== undefined) {
          const D = m.flyEnd - m.flyStart;
          times = [m.flyStart + D * 0.25, m.flyStart + D * 0.5, m.flyStart + D * 0.8, m.flyEnd + 0.7];
        } else times = [s.start + span * 0.3, s.start + span * 0.6, s.start + span * 0.9];
        times = times.map((t) => r3(Math.min(t, s.end - 0.05)));
        for (const t of times) {
          const file = path.join(outDir, `${s.id}_t${t.toFixed(2)}.png`);
          await chromeShot(chrome, `${base}?t=${t}`, W, H, file);
          report.push({ aspect, scene: s.id, t, file: slash(path.relative(proj.dir, file)), ok: fs.existsSync(file) });
        }
        if (m.flyStart !== undefined) {
          const probes = [];
          for (let k = 0; k < times.length; k++) {
            const pr = await chromeProbe(chrome, `${base}?t=${times[k]}&probe=1`, W, H);
            const row = pr && pr.find((x) => x.scene === s.id);
            if (row) probes.push({ t: times[k], during: times[k] <= m.flyEnd + 0.01, ...row });
          }
          const worstDot = Math.max(0, ...probes.flatMap((p) => p.dots.map((d) => d.dist)));
          const overshoot = probes.some((p) => p.plane.s > p.endDotS - 0.02);
          const leads = probes.filter((p) => p.during).some((p) => p.revealed > p.plane.s + 0.03);
          const ok = probes.length > 0 && worstDot <= 3 && !overshoot && !leads;
          report.push({ aspect, scene: s.id, kind: 'route-geometry', ok, worstDotPx: worstDot, planeOvershoot: overshoot, revealLeadsPlane: leads, probes });
          log?.(`  ${aspect} ${s.id}: chấm lệch tối đa ${worstDot}px, máy bay vượt chấm cuối: ${overshoot ? 'CÓ' : 'không'}, nét vẽ vượt máy bay: ${leads ? 'CÓ' : 'không'}`);
        }
      }
    }
  } finally {
    srv.close();
  }
  return report;
}

/** Chụp nhanh composition tại các mốc cho trước (không render MP4) — dùng cho bước xem trước. */
export async function shootFrames(proj, aspect, shots) {
  const chrome = findChrome();
  if (!chrome) throw new Error('Không thấy Chrome để chụp khung xem trước (đặt CHROME_PATH nếu cài ở chỗ lạ).');
  const { srv, port } = await staticServer(proj.work);
  const [W, H] = WH[aspect];
  const base = `http://127.0.0.1:${port}/${ASPECT_DIR[aspect]}/index.html`;
  const out = [];
  try {
    for (const sh of shots) {
      ensureDir(path.dirname(sh.file));
      await chromeShot(chrome, `${base}?t=${r3(sh.t)}`, W, H, sh.file);
      out.push({ ...sh, t: r3(sh.t), ok: fs.existsSync(sh.file) });
    }
  } finally {
    srv.close();
  }
  return out;
}

export function qaReportMd(proj, content, info) {
  const L = [`# QA - ${content.slug}`, ''];
  for (const [k, v] of Object.entries(info.files || {})) L.push(`- ${k}: ${v}`);
  if (info.loudness) L.push('', `Âm lượng bản cuối: ${info.loudness.map((x) => `${x.aspect} ${x.lufs} LUFS (đỉnh ${x.truePeak} dBFS)`).join('; ')}`);
  const geo = (info.frames || []).filter((f) => f.kind === 'route-geometry');
  if (geo.length) {
    L.push('', '## Hình học đường bay (R011)');
    for (const g of geo) L.push(`- ${g.aspect} ${g.scene}: ${g.ok ? 'đạt' : 'KHÔNG ĐẠT'} - chấm lệch tối đa ${g.worstDotPx}px, vượt chấm cuối: ${g.planeOvershoot ? 'có' : 'không'}, nét vẽ vượt máy bay: ${g.revealLeadsPlane ? 'có' : 'không'}`);
  }
  const shots = (info.frames || []).filter((f) => !f.kind);
  L.push('', `## Ảnh chụp (${shots.length})`);
  for (const f of shots) L.push(`- ${f.aspect} ${f.scene} t=${f.t}s: ${f.file}`);
  L.push('', 'Chưa kiểm tra: nghe thử âm thanh bằng tai; mở dự án CapCut bằng CapCut Desktop.');
  const p = path.join(proj.dir, 'QA-REPORT.md');
  fs.writeFileSync(p, L.join('\n') + '\n', 'utf8');
  return p;
}

export { measureLufs, composeHtml };
