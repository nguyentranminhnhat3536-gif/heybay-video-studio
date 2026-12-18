// Bước XEM TRƯỚC KHI RENDER (cổng duyệt): dựng nhanh khung hình từng cảnh + giọng đọc đã trộn, để người dùng xem
// và yêu cầu sửa TRƯỚC khi tốn thời gian render MP4. render/deliver chỉ chạy khi nội dung hiện tại đã được duyệt.
import fs from 'node:fs';
import path from 'node:path';
import { ASPECT_TAG, sceneVoiceText } from './content.mjs';
import { ensureDir, readJson, run, sha1, slash, writeJson } from './util.mjs';

const previewDir = (proj) => path.join(proj.work, 'preview');
const previewFile = (proj) => path.join(previewDir(proj), 'preview.json');
const approvalFile = (proj) => path.join(proj.work, 'PREVIEW-APPROVED.json');

/** Chữ ký của thứ người dùng duyệt: nội dung NOI-DUNG.json + danh sách ảnh/âm thanh trong assets/. */
export function contentSig(proj) {
  const raw = JSON.stringify(JSON.parse(fs.readFileSync(proj.contentPath, 'utf8')));
  const list = (dir) =>
    fs.existsSync(dir)
      ? fs.readdirSync(dir, { recursive: true }).map(String).sort().filter((f) => fs.statSync(path.join(dir, f)).isFile()).map((f) => `${slash(f)}:${fs.statSync(path.join(dir, f)).size}`)
      : [];
  return sha1(raw + '|' + list(proj.assets).join(','));
}

export function previewStatus(proj) {
  const sig = contentSig(proj);
  const pv = fs.existsSync(previewFile(proj)) ? readJson(previewFile(proj)) : null;
  const ap = fs.existsSync(approvalFile(proj)) ? readJson(approvalFile(proj)) : null;
  return {
    sig,
    previewed: Boolean(pv && pv.sig === sig),
    approved: Boolean(ap && ap.sig === sig),
    previewAt: pv?.at || null,
    approvedAt: ap?.sig === sig ? ap.at : null,
    stale: Boolean(ap && ap.sig !== sig),
  };
}

/** Chặn render/deliver khi bản hiện tại chưa được duyệt (trừ khi người dùng đã cho phép làm thẳng từ đầu). */
export function requireApproval(proj, { skipPreview } = {}) {
  if (skipPreview) return { skipped: true };
  const st = previewStatus(proj);
  if (st.approved) return st;
  const rel = slash(path.relative(process.cwd(), proj.contentPath)) || 'NOI-DUNG.json';
  throw new Error(
    (st.stale ? 'Nội dung đã đổi sau lần duyệt trước, cần xem trước và duyệt lại. ' : 'Chưa duyệt bản xem trước. ') +
      `Chạy: preview "${rel}" -> người dùng xem PREVIEW.md / trình sửa -> approve "${rel}". ` +
      '(Chỉ dùng --skip-preview khi người dùng đã cho phép render thẳng.)'
  );
}

/** Ghi nhận người dùng đã duyệt — chỉ khi họ đã được xem đúng bản này. */
export function approvePreview(proj, { by = 'user', note } = {}) {
  const st = previewStatus(proj);
  if (!st.previewed && by !== 'editor') throw new Error('Bản hiện tại chưa có bản xem trước (nội dung đã đổi hoặc chưa chạy preview). Chạy preview rồi mới duyệt.');
  const rec = { sig: st.sig, at: new Date().toISOString(), by, ...(note ? { note } : {}) };
  writeJson(approvalFile(proj), rec);
  return rec;
}

const fmt = (t) => {
  const m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`;
};
const oneLine = (s) => String(s || '').replace(/\*\*/g, '').replace(/\s*\r?\n\s*/g, ' / ').trim();

/** Chữ hiện trên màn hình của một cảnh: mọi chuỗi chữ trong cảnh, trừ lời đọc, đường dẫn file, mốc thời gian, màu. */
const NOT_TEXT = new Set(['id', 'type', 'voice', 'file', 'image', 'bg', 'logo', 'icon', 'accent', 'panel', 'fit', 'pos', 'kenburns', 'captionOverrides', 'sfx', 'tone', 'kind', 'variant', 'style', 'align', 'side', 'say', 'who', 'speaker', 'noCaptions']);
function screenTexts(scene) {
  const out = [];
  const walk = (v, key) => {
    if (NOT_TEXT.has(key) || /At$/.test(key || '')) return;
    if (typeof v === 'string') {
      if (!/^#[0-9a-f]{3,8}$/i.test(v) && !/.(jpe?g|png|webp|mp3|wav|mp4)$/i.test(v) && v.trim()) out.push(oneLine(v));
    } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
  };
  walk(scene);
  return [...new Set(out)];
}

/**
 * Tạo bản xem trước: 1 khung hình/cảnh cho mỗi tỉ lệ (chụp composition bằng Chrome, không render MP4),
 * ảnh bảng phân cảnh, PREVIEW.md (giờ, lời đọc, chữ trên màn hình, ảnh nền), và tuỳ chọn MP4 nháp có tiếng.
 */
export async function buildPreview(proj, content, b, { aspects, shoot, draftVideo, log } = {}) {
  const dir = ensureDir(previewDir(proj));
  const res = { frames: {}, boards: {}, videos: {} };
  for (const a of aspects) {
    const tag = ASPECT_TAG[a];
    const fdir = path.join(dir, tag);
    fs.rmSync(fdir, { recursive: true, force: true });
    ensureDir(fdir);
    const times = b.timing.scenes.map((s) => {
      const m = b.marks[s.id] || {};
      const t = m.flyEnd !== undefined ? m.flyEnd + 0.7 : s.start + (s.end - s.start) * 0.75;
      return Math.min(t, s.end - 0.05);
    });
    res.frames[a] = await shoot(a, b.timing.scenes.map((s, i) => ({ scene: s.id, t: times[i], file: path.join(fdir, `${String(i + 1).padStart(2, '0')}_${s.id}.png`) })));
    const ok = res.frames[a].filter((f) => f.ok);
    if (ok.length) {
      const list = path.join(fdir, 'frames.txt');
      fs.writeFileSync(list, ok.map((f) => `file '${slash(f.file).replace(/'/g, "'\\''")}'`).join('\n'));
      const board = path.join(proj.dir, `PREVIEW_${tag}.png`);
      const cols = a === '9:16' ? Math.min(ok.length, 6) : Math.min(ok.length, 3);
      const w = a === '9:16' ? 320 : 640;
      run('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${w}:-2,tile=${cols}x${Math.ceil(ok.length / cols)}:padding=8:color=0x111111`, '-frames:v', '1', board]);
      res.boards[a] = board;
    }
    if (draftVideo) {
      log?.(`Xem trước ${a}: render MP4 nháp (chất lượng thấp) có tiếng...`);
      res.videos[a] = await draftVideo(a);
    }
  }

  const st = previewStatus(proj);
  const L = [
    `# XEM TRƯỚC KHI RENDER — ${content.title || content.slug}`,
    '',
    `Tổng thời lượng: **${b.timing.total.toFixed(1)} giây**, ${b.timing.scenes.length} cảnh, tỉ lệ ${aspects.join(' + ')}.`,
    '',
    '## Xem thế nào',
    ...aspects.filter((a) => res.boards[a]).map((a) => `- Bảng phân cảnh ${a}: \`${slash(path.relative(proj.dir, res.boards[a]))}\``),
    ...aspects.filter((a) => res.videos[a]).map((a) => `- Video nháp có tiếng ${a} (chất lượng thấp, chỉ để xem nhịp): \`${slash(path.relative(proj.dir, res.videos[a]))}\``),
    '- Xem chạy thật có tiếng, sửa trực tiếp: mở **trình sửa** (lệnh `editor`), bấm Phát.',
    '- Nghe riêng giọng đọc + nhạc: `work/render/mix.wav`.',
    '',
    '## Từng cảnh',
    '',
    '| # | Cảnh | Thời gian | Lời đọc | Chữ trên màn hình | Ảnh nền |',
    '|---|---|---|---|---|---|',
  ];
  b.timing.scenes.forEach((s, i) => {
    const sc = content.scenes.find((x) => x.id === s.id) || {};
    const bg = sc.bg?.glow ? 'nền tối phát sáng' : sc.bg?.file || sc.bg || '';
    L.push(`| ${i + 1} | ${s.id} (${sc.type || ''}) | ${fmt(s.start)}–${fmt(s.end)} | ${oneLine(sceneVoiceText(sc)).replace(/\|/g, '/')} | ${screenTexts(sc).join('<br>').replace(/\|/g, '/')} | ${typeof bg === 'string' ? bg : ''} |`);
  });
  if (b.warnings?.length) L.push('', '## Cảnh báo', ...b.warnings.map((w) => `- ${w}`));
  L.push(
    '',
    '## Muốn sửa gì?',
    'Nói cụ thể theo số cảnh, ví dụ: "Cảnh 2 đổi tiêu đề thành …", "Cảnh 4 nói chậm lại / bỏ câu …", "đổi ảnh nền cảnh 3", "nhạc nhỏ hơn".',
    'Claude sửa NOI-DUNG.json rồi tạo lại bản xem trước. **Chưa render video cho đến khi bạn nói "Duyệt, render".**',
    '',
    `<!-- preview-sig: ${st.sig} -->`
  );
  const md = path.join(proj.dir, 'PREVIEW.md');
  fs.writeFileSync(md, L.join('\n') + '\n', 'utf8');
  writeJson(previewFile(proj), { sig: st.sig, at: new Date().toISOString(), aspects, total: b.timing.total, boards: Object.fromEntries(Object.entries(res.boards).map(([k, v]) => [k, slash(path.relative(proj.dir, v))])) });
  return { md, ...res, sig: st.sig };
}
