#!/usr/bin/env node
/**
 * Mẫu video giải thích sửa được tận gốc: NOI-DUNG.json -> 2 MP4 (9:16 + 16:9) + dự án CapCut + phụ đề + ảnh bìa + QA.
 * Không phụ thuộc npm. Cần Node >= 20 + FFmpeg; dùng thêm HyperFrames (npx), edge-tts (uvx) và whisper.cpp nếu có.
 *
 *   node explainer.mjs validate <NOI-DUNG.json>
 *   node explainer.mjs voice    <NOI-DUNG.json> [--scene s03] [--force] [--adopt]
 *   node explainer.mjs align    <NOI-DUNG.json> [--no-whisper]
 *   node explainer.mjs build    <NOI-DUNG.json>
 *   node explainer.mjs editor   <NOI-DUNG.json> [--port 3460] [--no-open]
 *   node explainer.mjs preview  <NOI-DUNG.json> [--video] [--aspect 16:9]   (XEM TRƯỚC KHI RENDER -> PREVIEW.md, rồi DỪNG chờ duyệt)
 *   node explainer.mjs approve  <NOI-DUNG.json> [--note "..."]          (ghi nhận người dùng đã duyệt bản xem trước)
 *   node explainer.mjs render   <NOI-DUNG.json> [--aspect 9:16] [--quality standard|draft] [--workers 1]
 *   node explainer.mjs mix      <NOI-DUNG.json>
 *   node explainer.mjs deliver  <NOI-DUNG.json> [--install-capcut] [--skip-qa-frames] [--no-whisper]
 *   node explainer.mjs qa       <NOI-DUNG.json> [--aspect 9:16]
 *   node explainer.mjs init     <thư-mục-dự-án>        (chép NOI-DUNG.json mẫu)
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { alignAll } from '../explainer/lib/align.mjs';
import { ASPECTS, validateContent } from '../explainer/lib/content.mjs';
import { createExplainerEditor } from '../explainer/lib/editor-server.mjs';
import { approvePreview, buildAll, deliverAll, loadProject, mustValidate, previewAll, previewStatus, renderAll, requireApproval, runQa } from '../explainer/lib/pipeline.mjs';
import { mixAudio } from '../explainer/lib/audio.mjs';
import { ensureVoices } from '../explainer/lib/voice.mjs';
import { EXPLAINER_DIR, ensureDir, ffmpegAvailable } from '../explainer/lib/util.mjs';

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const nx = argv[i + 1];
      if (nx !== undefined && !nx.startsWith('--')) {
        flags[k] = nx;
        i++;
      } else flags[k] = true;
    } else pos.push(a);
  }
  return { pos, flags };
}

const log = (l) => console.error(l);

function aspectsFrom(flags, content) {
  if (!flags.aspect) return content.aspects;
  const a = String(flags.aspect);
  if (!ASPECTS.includes(a)) throw new Error('--aspect chỉ nhận 9:16 hoặc 16:9.');
  return [a];
}

const CMDS = {
  async validate({ pos }) {
    const { proj, content } = loadProject(need(pos));
    const v = validateContent(content, proj);
    return { ok: v.errors.length === 0, errors: v.errors, warnings: v.warnings, scenes: content.scenes.length };
  },
  async voice({ pos, flags }) {
    const { proj, content } = loadProject(need(pos));
    mustValidate(proj, content);
    const r = await ensureVoices(proj, content, { only: flags.scene ? [String(flags.scene)] : undefined, force: Boolean(flags.force), adopt: Boolean(flags.adopt), log });
    return { ok: true, scenes: r };
  },
  async align({ pos, flags }) {
    const { proj, content } = loadProject(need(pos));
    mustValidate(proj, content);
    const { timing, report } = await alignAll(proj, content, { log, noWhisper: Boolean(flags['no-whisper']) });
    return { ok: true, total: timing.total, captions: timing.captions.length, sources: timing.scenes.map((s) => `${s.id}=${s.source}`), stat: report.stat, report: report.path };
  },
  async build({ pos }) {
    const { proj, content } = loadProject(need(pos));
    const b = buildAll(proj, content, { log });
    return { ok: true, total: b.timing.total, dirs: b.dirs, warnings: b.warnings };
  },
  async preview({ pos, flags }) {
    const { proj, content } = loadProject(need(pos));
    const r = await previewAll(proj, content, { log, aspects: flags.aspect ? aspectsFrom(flags, content) : undefined, draftVideo: Boolean(flags.video), noWhisper: Boolean(flags['no-whisper']), workers: flags.workers ? Number(flags.workers) : undefined });
    return { ok: true, ...r };
  },
  async approve({ pos, flags }) {
    const { proj } = loadProject(need(pos));
    const rec = approvePreview(proj, { note: flags.note && String(flags.note) });
    return { ok: true, approved: rec, next: 'Giờ mới được chạy deliver (render MP4 + CapCut).' };
  },
  async status({ pos }) {
    const { proj } = loadProject(need(pos));
    return { ok: true, ...previewStatus(proj) };
  },
  async render({ pos, flags }) {
    const { proj, content } = loadProject(need(pos));
    requireApproval(proj, { skipPreview: Boolean(flags['skip-preview']) });
    const b = buildAll(proj, content, { log });
    const r = await renderAll(proj, content, b.timing, { aspects: aspectsFrom(flags, content), quality: flags.quality && String(flags.quality), workers: flags.workers ? Number(flags.workers) : undefined, log, force: true });
    return { ok: true, renders: r };
  },
  async mix({ pos }) {
    const { proj, content } = loadProject(need(pos));
    const b = buildAll(proj, content, { log });
    const m = mixAudio(proj, content, b.timing, { log });
    return { ok: true, mix: m.mix, stems: m.stems, lufs: m.lufs, truePeak: m.truePeak, sfx: m.sfx };
  },
  async deliver({ pos, flags }) {
    const { proj, content } = loadProject(need(pos));
    const r = await deliverAll(proj, content, {
      log,
      aspects: flags.aspect ? aspectsFrom(flags, content) : undefined,
      installCapcut: Boolean(flags['install-capcut']),
      skipQaFrames: Boolean(flags['skip-qa-frames']),
      noWhisper: Boolean(flags['no-whisper']),
      quality: flags.quality && String(flags.quality),
      workers: flags.workers ? Number(flags.workers) : undefined,
      forceRender: Boolean(flags['force-render']),
      skipPreview: Boolean(flags['skip-preview']),
    });
    return { ok: true, ...r };
  },
  async qa({ pos, flags }) {
    const { proj, content } = loadProject(need(pos));
    return { ok: true, ...(await runQa(proj, content, { aspects: aspectsFrom(flags, content), log })) };
  },
  async init({ pos }) {
    const dir = path.resolve(pos[0] || '');
    if (!pos[0]) throw new Error('Cần thư mục dự án: init <thư-mục>.');
    ensureDir(path.join(dir, 'assets'));
    const dest = path.join(dir, 'NOI-DUNG.json');
    if (fs.existsSync(dest)) throw new Error(`${dest} đã tồn tại, không ghi đè.`);
    fs.copyFileSync(path.join(EXPLAINER_DIR, 'example', 'NOI-DUNG.json'), dest);
    return { ok: true, created: dest, note: 'Chép ảnh nền vào assets/ rồi sửa NOI-DUNG.json (hoặc chạy lệnh editor).' };
  },
  async editor({ pos, flags }) {
    const abs = path.resolve(need(pos));
    loadProject(abs);
    const ed = createExplainerEditor(abs);
    const explicit = flags.port !== undefined;
    const info = await ed.listen(explicit ? Number(flags.port) : 3460, explicit && Number(flags.port) !== 0);
    console.log(JSON.stringify(info));
    log(`Trình sửa đang chạy: ${info.url}  (Ctrl+C hoặc POST /api/shutdown để dừng)`);
    if (!flags['no-open']) {
      try {
        const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', info.url]] : process.platform === 'darwin' ? ['open', [info.url]] : ['xdg-open', [info.url]];
        spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      } catch {}
    }
    process.on('SIGINT', () => ed.close().then(() => process.exit(0)));
    return new Promise(() => {}); // chạy tới khi bị dừng
  },
};

function need(pos) {
  if (!pos[0]) throw new Error('Thiếu đường dẫn NOI-DUNG.json.');
  return pos[0];
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || !CMDS[cmd]) {
    console.log('Usage: node explainer.mjs <validate|voice|align|build|editor|preview|approve|status|render|mix|deliver|qa|init> <NOI-DUNG.json> [options]');
    process.exit(cmd ? 1 : 0);
  }
  if (!ffmpegAvailable() && cmd !== 'validate' && cmd !== 'editor' && cmd !== 'approve' && cmd !== 'status') throw new Error('Cần FFmpeg (ffmpeg + ffprobe) trong PATH.');
  const { pos, flags } = parseArgs(rest);
  const res = await CMDS[cmd]({ pos, flags });
  console.log(JSON.stringify(res, null, 2));
  if (cmd === 'validate' && !res.ok) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error(JSON.stringify({ ok: false, error: err.message }, null, 2));
    process.exit(1);
  });
}
