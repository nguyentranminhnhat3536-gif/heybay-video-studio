// Dự án CapCut nhẹ, sửa nhanh: lớp video (đồ họa + nền, KHÔNG phụ đề) + phụ đề là chữ CapCut thật
// + giọng đọc từng cảnh + nhạc nền + tiếng động. Dùng lại bộ dựng CapCut của standalone-video-edit.mjs.
// Không bao giờ ghi vào thư mục thật của CapCut Desktop (R008): chỉ tạo thư mục dự án trong output/.
import path from 'node:path';
import { ASPECT_TAG } from './content.mjs';
import { measureLufs } from './audio.mjs';
import { voiceFile } from './voice.mjs';
import { SKILL_DIR, run, writeJson } from './util.mjs';

const RUNNER = path.join(SKILL_DIR, 'scripts', 'standalone-video-edit.mjs');

export function capcutProject(proj, content, timing, aspect, { gfxVideo, stems, sfx, outDir }) {
  const [W, H] = aspect === '9:16' ? [1080, 1920] : [1920, 1080];
  const tag = ASPECT_TAG[aspect];
  const gain = (f) => {
    const l = measureLufs(f).lufs;
    return l === null ? 1 : Math.max(0.5, Math.min(2, 10 ** ((-14 - l) / 20)));
  };
  const tl = {
    version: 1,
    status: 'approved',
    canvas: { width: W, height: H, fps: 30, aspect, fit: 'fill' },
    brand: { accent: content.brand.primary, font: content.brand.fontBody, logo: null, logoPosition: 'top-right' },
    sources: { main: gfxVideo, cam2: null, cam2OffsetSec: 0 },
    tracks: {
      clips: [{ id: 'c01', label: 'Đồ họa + nền (không phụ đề)', source: 'main', in: 0, out: Math.floor((timing.total - 0.05) * 30) / 30 }],
      captions: timing.captions.map((c, i) => ({ id: `p${String(i + 1).padStart(2, '0')}`, start: c.start, end: c.end, text: c.text })),
      texts: [],
      logo: { enabled: false, start: 0, end: null },
      graphics: [],
      bgm: { file: stems.bgm, volume: 1, duckUnderVoice: false, duckVolume: 1, fadeInSec: 0, fadeOutSec: 0 },
      voice: timing.scenes.map((s) => {
        const f = voiceFile(proj, { id: s.id });
        return { id: s.id, file: f, start: s.voiceAt, volume: Number(gain(f).toFixed(3)) };
      }),
      sfx: (sfx || []).map((x, i) => ({ id: `sfx${i + 1}`, file: x.fileAbs, start: x.time, volume: x.volume ?? 0.5 })),
    },
    meta: { slug: content.slug, generatedBy: 'explainer' },
  };
  const tlPath = path.join(proj.work, `timeline-${tag}.json`);
  writeJson(tlPath, tl);
  const r = run(process.execPath, [RUNNER, 'capcut-draft', '--timeline', tlPath, '--out', outDir, '--name', `${content.slug}_${tag}`, '--work-dir', path.join(proj.work, 'capcut-tmp')], { allowFail: true });
  if (r.status !== 0) throw new Error(`Dựng dự án CapCut lỗi: ${String(r.stderr || r.stdout).slice(-500)}`);
  let info = {};
  try {
    info = JSON.parse(String(r.stdout).trim());
  } catch {}
  return { timeline: tlPath, outDir, info };
}
