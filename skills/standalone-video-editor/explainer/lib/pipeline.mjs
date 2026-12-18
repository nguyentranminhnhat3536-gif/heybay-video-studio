// Các bước ghép lại thành lệnh: build / mix / render / deliver / qa.
import fs from 'node:fs';
import path from 'node:path';
import { alignAll, computeTiming, writeTimingFiles } from './align.mjs';
import { mixAudio, measureLufs, sfxFile, sfxTimes } from './audio.mjs';
import { capcutProject } from './capcut.mjs';
import { ASPECT_TAG, loadContent, projectOf, validateContent } from './content.mjs';
import { composeHtml, writeComposition } from './compose.mjs';
import { contactSheet, extractFrame, lintComposition, muxAudio, qaFrames, qaReportMd, renderGfx, shootFrames } from './render.mjs';
import { approvePreview, buildPreview, previewStatus, requireApproval } from './preview.mjs';
import { ensureDir, isCapCutOpen, r3, run, sha1, slash, SKILL_DIR, ffprobeDuration } from './util.mjs';
import { ensureVoices } from './voice.mjs';

export function loadProject(contentPath) {
  const proj = projectOf(contentPath);
  const content = loadContent(contentPath);
  return { proj, content };
}

export function mustValidate(proj, content) {
  const v = validateContent(content, proj);
  if (v.errors.length) throw new Error('NOI-DUNG.json chưa hợp lệ:\n - ' + v.errors.join('\n - '));
  return v;
}

/** timing.json + captions.srt + composition cho từng tỉ lệ. Không gọi mạng/whisper. */
export function buildAll(proj, content, { log } = {}) {
  mustValidate(proj, content);
  ensureDir(proj.work);
  const timing = computeTiming(proj, content);
  writeTimingFiles(proj, timing);
  const dirs = {};
  let marks = {};
  const warnings = [];
  for (const a of content.aspects) {
    const r = writeComposition(proj, content, a, timing);
    dirs[a] = r.dir;
    marks = r.marks;
    warnings.push(...r.warnings);
  }
  for (const s of timing.scenes) if (s.source.startsWith('estimate')) warnings.push(`Cảnh ${s.id}: mốc từ ${s.source === 'estimate-novoice' ? '(chưa có giọng)' : s.source === 'estimate-stale' ? '(lời đã đổi, cần đọc lại)' : '(ước lượng, chưa chạy align)'}`);
  for (const w of warnings) log?.('  cảnh báo: ' + w);
  return { timing, marks, dirs, warnings };
}

export async function renderAll(proj, content, timing, { aspects, quality, workers, log, force } = {}) {
  const out = {};
  for (const a of aspects || content.aspects) {
    const tag = ASPECT_TAG[a];
    const dir = proj.hfDir(a);
    const gfx = path.join(proj.render, `gfx-${tag}.mp4`);
    const hashFile = path.join(proj.render, `gfx-${tag}.hash`);
    const assetsDir = path.join(dir, 'assets');
    const sig = sha1(fs.readFileSync(path.join(dir, 'index.html'), 'utf8') + (fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).map((f) => `${f}:${fs.statSync(path.join(assetsDir, f)).size}:${fs.statSync(path.join(assetsDir, f)).mtimeMs}`).join('|') : '') + (quality || 'standard'));
    if (!force && fs.existsSync(gfx) && fs.existsSync(hashFile) && fs.readFileSync(hashFile, 'utf8') === sig) {
      log?.(`Render ${a}: không đổi so với lần trước, dùng lại ${path.basename(gfx)}`);
    } else {
      const lint = lintComposition(dir);
      if (!lint.ok) log?.('  hyperframes lint báo: ' + lint.out.trim().split('\n').slice(-3).join(' | '));
      await renderGfx(proj, a, { quality, workers, log });
      fs.writeFileSync(hashFile, sig);
    }
    out[a] = gfx;
  }
  return out;
}

const nextVersionDir = (output) => {
  let n = 1;
  while (fs.existsSync(path.join(output, `v${n}`))) n++;
  return path.join(output, `v${n}`);
};

/** Chuyển bản giao cũ (file + thư mục CapCut ngay trong output/) vào output/vN/. */
export function archiveOutput(proj, log) {
  if (!fs.existsSync(proj.output)) return null;
  const items = fs.readdirSync(proj.output).filter((f) => !/^v\d+$/.test(f));
  if (!items.length) return null;
  const dest = nextVersionDir(proj.output);
  ensureDir(dest);
  for (const f of items) fs.renameSync(path.join(proj.output, f), path.join(dest, f));
  log?.(`Bản giao cũ đã chuyển vào ${slash(path.relative(proj.dir, dest))}/`);
  return dest;
}

/**
 * XEM TRƯỚC KHI RENDER: giọng đọc + căn mốc + dựng + trộn âm, rồi chụp 1 khung/cảnh và viết PREVIEW.md.
 * Không render MP4 (trừ khi draftVideo: MP4 nháp chất lượng thấp có tiếng). Sau đó DỪNG chờ người dùng duyệt.
 */
export async function previewAll(proj, content, opts = {}) {
  const { log } = opts;
  mustValidate(proj, content);
  const aspects = opts.aspects || content.aspects;
  log?.('1/5 Giọng đọc');
  await ensureVoices(proj, content, { log });
  log?.('2/5 Căn mốc từng từ');
  const al = await alignAll(proj, content, { log, noWhisper: opts.noWhisper });
  log?.('3/5 Dựng composition');
  const b = buildAll(proj, content, { log });
  log?.('4/5 Trộn âm thanh');
  const mix = mixAudio(proj, content, b.timing, { log });
  log?.('5/5 Chụp khung xem trước' + (opts.draftVideo ? ' + MP4 nháp' : ''));
  const pv = await buildPreview(proj, content, b, {
    aspects,
    log,
    shoot: (a, shots) => shootFrames(proj, a, shots),
    draftVideo: opts.draftVideo
      ? async (a) => {
          const tag = ASPECT_TAG[a];
          const gfx = path.join(proj.work, 'preview', `draft-gfx-${tag}.mp4`);
          await renderGfx(proj, a, { quality: 'draft', workers: opts.workers, log, out: gfx });
          return muxAudio(gfx, mix.mix, path.join(proj.work, 'preview', `XEM-TRUOC_${tag}.mp4`));
        }
      : null,
  });
  return {
    preview: pv.md,
    boards: pv.boards,
    videos: pv.videos,
    frames: Object.fromEntries(Object.entries(pv.frames).map(([a, fr]) => [a, fr.filter((x) => x.ok).length + '/' + fr.length])),
    total: b.timing.total,
    captions: { maxLag: al.report.stat.maxLag, misses: al.report.stat.misses },
    audio: { lufs: mix.lufs, truePeak: mix.truePeak },
    warnings: b.warnings,
    next: 'DỪNG: gửi người dùng PREVIEW.md + ảnh bảng phân cảnh, chờ họ góp ý hoặc nói duyệt. Duyệt rồi mới chạy approve, sau đó deliver.',
  };
}

export { approvePreview, previewStatus, requireApproval };

export async function deliverAll(proj, content, opts = {}) {
  const { log } = opts;
  mustValidate(proj, content);
  {
    const g = requireApproval(proj, { skipPreview: opts.skipPreview });
    if (g.skipped) log?.('  (bỏ qua bước duyệt xem trước theo yêu cầu --skip-preview)');
  }
  const aspects = opts.aspects || content.aspects;
  const res = { warnings: [] };
  log?.('1/7 Giọng đọc');
  res.voices = await ensureVoices(proj, content, { log });
  log?.('2/7 Căn mốc từng từ (whisper.cpp)');
  const al = await alignAll(proj, content, { log, noWhisper: opts.noWhisper });
  res.align = al.report.stat;
  log?.(`  phụ đề: lệch lớn nhất ${al.report.stat.maxLag}s, độc lập lớn nhất ${al.report.stat.maxInd}s, dòng vượt ngưỡng ${al.report.stat.misses}`);
  log?.('3/7 Dựng composition');
  const b = buildAll(proj, content, { log });
  res.warnings.push(...b.warnings);
  log?.('4/7 Trộn âm thanh');
  const mix = mixAudio(proj, content, b.timing, { log });
  res.audio = { lufs: mix.lufs, truePeak: mix.truePeak };
  log?.('5/7 Render đồ họa');
  const gfx = await renderAll(proj, content, b.timing, { aspects, quality: opts.quality, workers: opts.workers, log, force: opts.forceRender });
  log?.('6/7 Ghép tiếng + xuất bản giao');
  const arch = opts.archive === false ? null : archiveOutput(proj, log);
  ensureDir(proj.output);
  const slug = content.slug;
  res.files = {};
  const sfx = sfxTimes(proj, content, b.timing).map((x) => ({ ...x, fileAbs: sfxFile(proj, x.file) }));
  const loud = [];
  for (const a of aspects) {
    const tag = ASPECT_TAG[a];
    const mp4 = path.join(proj.output, `${slug}_${tag}.mp4`);
    muxAudio(gfx[a], mix.mix, mp4);
    res.files[`mp4_${tag}`] = mp4;
    const m = measureLufs(mp4);
    loud.push({ aspect: a, ...m, durationSec: r3(ffprobeDuration(mp4)) });
    // ảnh bìa
    const hook = b.marks[b.timing.scenes[0].id] || {};
    const t = content.cover?.at !== undefined ? Number(content.cover.at) : hook.stamp !== undefined ? hook.stamp + 0.8 : b.timing.scenes[0].voiceAt + 1.5;
    const cover = path.join(proj.output, `cover_${tag}.jpg`);
    extractFrame(mp4, t, cover);
    res.files[`cover_${tag}`] = cover;
    const sheet = path.join(proj.output, `qa-sheet_${tag}.png`);
    contactSheet(mp4, b.timing, a, sheet);
    res.files[`sheet_${tag}`] = sheet;
    // dự án CapCut (không ghi vào CapCut thật)
    const ccDir = path.join(proj.output, `CapCut_${slug}_${tag}`);
    fs.rmSync(ccDir, { recursive: true, force: true });
    const cc = capcutProject(proj, content, b.timing, a, { gfxVideo: gfx[a], stems: mix.stems, sfx, outDir: ccDir });
    res.files[`capcut_${tag}`] = ccDir;
    res.capcut = cc.info.trackNames;
    res.warnings.push(...(cc.info.warnings || []));
  }
  res.loudness = loud;
  fs.copyFileSync(path.join(proj.work, 'captions.srt'), path.join(proj.output, `${slug}.srt`));
  res.files.srt = path.join(proj.output, `${slug}.srt`);
  const post = content.post?.caption;
  if (post) {
    fs.writeFileSync(path.join(proj.output, 'CAPTION.txt'), (Array.isArray(post) ? post.join('\n') : post) + '\n', 'utf8');
    res.files.caption = path.join(proj.output, 'CAPTION.txt');
  }
  res.archived = arch;
  res.timing = { total: b.timing.total, scenes: b.timing.scenes.map((s) => [s.id, s.start, s.voiceAt, s.end]) };
  if (opts.installCapcut) {
    if (isCapCutOpen()) res.warnings.push('CapCut Desktop đang mở: CHƯA cài vào CapCut (R008). Tắt CapCut rồi chạy lại với --install-capcut.');
    else {
      for (const a of aspects) {
        const r = run(process.execPath, [path.join(SKILL_DIR, 'scripts', 'standalone-video-edit.mjs'), 'install-capcut', path.join(proj.output, `CapCut_${slug}_${ASPECT_TAG[a]}`)], { allowFail: true });
        res.warnings.push(r.status === 0 ? `Đã cài vào CapCut (${a}).` : `Cài CapCut lỗi: ${String(r.stderr || r.stdout).slice(-200)}`);
      }
    }
  }
  log?.('7/7 QA');
  if (!opts.skipQaFrames) {
    const frames = await qaFrames(proj, content, b.timing, b.marks, aspects, { log });
    res.qa = qaReportMd(proj, content, { frames, loudness: loud, files: { 'Ảnh lưới': Object.entries(res.files).filter(([k]) => k.startsWith('sheet_')).map(([, v]) => slash(path.relative(proj.dir, v))).join(', '), 'Báo cáo căn phụ đề': 'ALIGN-REPORT.md' } });
    res.routeGeometry = frames.filter((f) => f.kind === 'route-geometry').map((f) => ({ aspect: f.aspect, scene: f.scene, ok: f.ok, worstDotPx: f.worstDotPx }));
  }
  return res;
}

export async function runQa(proj, content, { aspects, log } = {}) {
  mustValidate(proj, content);
  const b = buildAll(proj, content, { log });
  const frames = await qaFrames(proj, content, b.timing, b.marks, aspects || content.aspects, { log });
  const loud = [];
  const files = {};
  for (const a of aspects || content.aspects) {
    const mp4 = path.join(proj.output, `${content.slug}_${ASPECT_TAG[a]}.mp4`);
    if (fs.existsSync(mp4)) {
      loud.push({ aspect: a, ...measureLufs(mp4) });
      const sheet = path.join(proj.output, `qa-sheet_${ASPECT_TAG[a]}.png`);
      contactSheet(mp4, b.timing, a, sheet);
      files[`Ảnh lưới ${a}`] = slash(path.relative(proj.dir, sheet));
    }
  }
  const report = qaReportMd(proj, content, { frames, loudness: loud, files });
  return { report, frames: frames.length, route: frames.filter((f) => f.kind === 'route-geometry').map((f) => ({ aspect: f.aspect, scene: f.scene, ok: f.ok, worstDotPx: f.worstDotPx })), loudness: loud };
}

export { composeHtml };
