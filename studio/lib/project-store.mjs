/**
 * Studio Project Store — saves/loads structured Studio projects under projects/<slug>/studio-project.json
 * with strict path containment and a rich pre-populated Heybay demo starter project.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ensureDir, REPO_ROOT } from '../../scripts/lib/media.mjs';

export const PROJECTS_ROOT = process.env.VPS_STUDIO_PROJECTS_DIR
  ? path.resolve(process.env.VPS_STUDIO_PROJECTS_DIR)
  : path.join(REPO_ROOT, 'projects');

export function sanitizeSlug(raw) {
  const clean = String(raw || 'untitled')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return clean || 'untitled';
}

export function resolveProjectDir(slug) {
  const safe = sanitizeSlug(slug);
  const full = path.resolve(PROJECTS_ROOT, safe);
  if (!full.startsWith(path.resolve(PROJECTS_ROOT) + path.sep)) {
    throw new Error('Invalid project slug path.');
  }
  return { slug: safe, dir: full };
}

export function defaultElementLayout(scene) {
  const norm = (v) => ({
    dx: Number(v?.dx || 0),
    dy: Number(v?.dy || 0),
    scale: Math.max(0.35, Math.min(2.4, Number(v?.scale || 1))),
    rotate: Math.max(-60, Math.min(60, Number(v?.rotate || 0))),
    opacity: v?.opacity !== undefined ? Math.max(0.1, Math.min(1, Number(v.opacity))) : 1,
    color: String(v?.color || ''),
    visible: v?.visible !== false,
  });
  const raw = scene?.layout || {};
  return {
    badge: norm(raw.badge),
    headline: norm(raw.headline),
    visual: norm(raw.visual),
    cards: norm(raw.cards),
    caption: norm(raw.caption),
  };
}

function normalizeOverlay(ov, idx) {
  return {
    id: String(ov?.id || `ov-${idx + 1}`),
    kind: ['sticker', 'image', 'arrow', 'badge'].includes(ov?.kind) ? ov.kind : 'sticker',
    text: String(ov?.text || ''),
    src: String(ov?.src || ''),
    tone: ['green', 'amber', 'red', 'cyan'].includes(ov?.tone) ? ov.tone : 'cyan',
    x: Number(ov?.x ?? 620),
    y: Number(ov?.y ?? 320),
    scale: Math.max(0.3, Math.min(2.6, Number(ov?.scale || 1))),
    rotate: Math.max(-90, Math.min(90, Number(ov?.rotate || 0))),
    opacity: ov?.opacity !== undefined ? Math.max(0.1, Math.min(1, Number(ov.opacity))) : 1,
  };
}

export function normalizeProject(project, slug) {
  const safeSlug = sanitizeSlug(slug || project.slug || project.title);
  const scenes = (project.scenes || []).map((sc, idx) => ({
    id: sc.id || `scene-${idx + 1}`,
    type: ['hero-alert', 'compare', 'meters', 'checklist', 'cta'].includes(sc.type) ? sc.type : 'checklist',
    badge: String(sc.badge || `CẢNH 0${idx + 1}`),
    badgeTone: ['red', 'green', 'amber'].includes(sc.badgeTone) ? sc.badgeTone : 'green',
    headline: String(sc.headline || ''),
    subtext: String(sc.subtext || ''),
    narration: String(sc.narration || ''),
    caption: String(sc.caption || sc.narration || ''),
    formula: String(sc.formula || ''),
    limitLabel: String(sc.limitLabel || ''),
    limitValue: String(sc.limitValue || ''),
    cards: Array.isArray(sc.cards) ? sc.cards : [],
    overlays: Array.isArray(sc.overlays) ? sc.overlays.map(normalizeOverlay) : [],
    durationSec: Math.max(1.5, Number(sc.durationSec || 10)),
    startSec: Number(sc.startSec || 0),
    endSec: Number(sc.endSec || 0),
    capOffsetSec: Math.max(0, Number(sc.capOffsetSec || 0)),
    capDurationSec: Math.max(0, Number(sc.capDurationSec || 0)),
    bgImage: sc.bgImage || '',
    bgVideo: sc.bgVideo || '',
    trimStartSec: Math.max(0, Number(sc.trimStartSec || 0)),
    voicePartFile: sc.voicePartFile || '',
    animation: ['slide-up', 'pop', 'fade', 'zoom-in', 'slide-left', 'none'].includes(sc.animation)
      ? sc.animation
      : 'slide-up',
    transition: ['none', 'dissolve', 'black', 'slide', 'zoom', 'flash'].includes(sc.transition)
      ? sc.transition
      : 'dissolve',
    transitionDur: Math.max(0.15, Math.min(1.5, Number(sc.transitionDur || 0.35))),
    mirror: Boolean(sc.mirror),
    speed: Math.max(0.25, Math.min(3.0, Number(sc.speed || 1))),
    layout: defaultElementLayout(sc),
  }));

  // Compute sequential timeline cursor
  let cursor = 0;
  for (const sc of scenes) {
    sc.startSec = Number(cursor.toFixed(3));
    sc.endSec = Number((cursor + sc.durationSec).toFixed(3));
    cursor = sc.endSec;
  }

  return {
    slug: safeSlug,
    title: String(project.title || safeSlug),
    status: project.status === 'approved' ? 'approved' : 'draft',
    aspect: project.aspect === '16:9' ? '16:9' : '9:16',
    language: project.language === 'en' ? 'en' : 'vi',
    updatedAt: new Date().toISOString(),
    brand: {
      name: project.brand?.name || 'HEYBAY TRAVEL',
      subtitle: project.brand?.subtitle || 'Heyday Global • Đại lý vé cấp 1',
      hotline: project.brand?.hotline || '036 503 6006',
      website: project.brand?.website || 'heybay.vn • TP.HCM & Quảng Ngãi',
      primaryColor: project.brand?.primaryColor || '#00B884',
      bgColor: project.brand?.bgColor || '#081526',
      fontFamily: ['Be Vietnam Pro', 'Montserrat', 'Plus Jakarta Sans', 'Anton', 'Inter'].includes(project.brand?.fontFamily)
        ? project.brand.fontFamily
        : 'Be Vietnam Pro',
      showHeader: project.brand?.showHeader !== false,
      showFooter: project.brand?.showFooter !== false,
    },
    backdrop: {
      image: project.backdrop?.image || '',
      video: project.backdrop?.video || '',
      opacity: project.backdrop?.opacity ?? 0.46,
      showRadar: project.backdrop?.showRadar !== false,
    },
    adjustments: {
      filter: ['none', 'clear', 'cinema', 'warm', 'vivid', 'mono'].includes(project.adjustments?.filter)
        ? project.adjustments.filter
        : 'none',
      brightness: Math.max(-50, Math.min(50, Number(project.adjustments?.brightness || 0))),
      contrast: Math.max(-50, Math.min(50, Number(project.adjustments?.contrast || 0))),
      saturation: Math.max(-100, Math.min(100, Number(project.adjustments?.saturation || 0))),
      temp: Math.max(-50, Math.min(50, Number(project.adjustments?.temp || 0))),
      vignette: Math.max(0, Math.min(100, Number(project.adjustments?.vignette || 0))),
    },
    markers: Array.isArray(project.markers)
      ? project.markers.slice(0, 50).map((m, i) => ({
          id: String(m?.id || `mk-${i + 1}`),
          timeSec: Math.max(0, Number(m?.timeSec || 0)),
          label: String(m?.label || `M${i + 1}`),
        }))
      : [],
    audio: {
      voiceMode: project.audio?.voiceMode || 'tts', // 'tts' | 'upload'
      voiceEngine: [
        'piper-vi-female',
        'piper-vi-male',
        'gtts-female',
        'gtts-warm',
        'gtts-male',
        'openai-nova',
        'openai-onyx',
        'elevenlabs',
      ].includes(project.audio?.voiceEngine)
        ? project.audio.voiceEngine
        : 'piper-vi-female',
      captionStyle: ['karaoke', 'box', 'clean-yellow'].includes(project.audio?.captionStyle)
        ? project.audio.captionStyle
        : 'karaoke',
      voiceSpeed: Number(project.audio?.voiceSpeed ?? 1.12),
      voiceFile: project.audio?.voiceFile || '',
      bgmEnabled: project.audio?.bgmEnabled !== false,
      bgmFile: project.audio?.bgmFile || '',
      bgmVolume: Number(project.audio?.bgmVolume ?? 0.16),
      duck: project.audio?.duck !== false,
      fadeOut: Number(project.audio?.fadeOut ?? 1.5),
      lufs: Number(project.audio?.lufs ?? -14),
      sfxEnabled: project.audio?.sfxEnabled !== false,
    },
    socialCaption: String(project.socialCaption || ''),
    hookRationale: String(project.hookRationale || ''),
    totalDurationSec: Number(cursor.toFixed(3)),
    scenes,
    chatHistory: Array.isArray(project.chatHistory) ? project.chatHistory.slice(-60) : [],
    previousSnapshot: project.previousSnapshot || null,
    artifacts: project.artifacts || {},
  };
}

export function saveProject(project, slugOverride) {
  const normalized = normalizeProject(project, slugOverride || project.slug);
  const { dir } = resolveProjectDir(normalized.slug);
  ensureDir(path.join(dir, 'raw'));
  ensureDir(path.join(dir, 'work'));
  ensureDir(path.join(dir, 'output'));
  fs.writeFileSync(path.join(dir, 'studio-project.json'), JSON.stringify(normalized, null, 2) + '\n', 'utf8');
  return normalized;
}

export function loadProject(slug) {
  const { slug: safe, dir } = resolveProjectDir(slug);
  const jsonPath = path.join(dir, 'studio-project.json');
  if (!fs.existsSync(jsonPath)) return null;
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  return normalizeProject(raw, safe);
}

export function listProjects() {
  ensureDir(PROJECTS_ROOT);
  const items = [];
  for (const entry of fs.readdirSync(PROJECTS_ROOT, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const pJson = path.join(PROJECTS_ROOT, entry.name, 'studio-project.json');
    if (fs.existsSync(pJson)) {
      try {
        const data = JSON.parse(fs.readFileSync(pJson, 'utf8'));
        const outputDir = path.join(PROJECTS_ROOT, entry.name, 'output');
        const mp4Name = String(data.artifacts?.mp4 || '').split(/[\\/]/).filter(Boolean).pop();
        const ccName = String(data.artifacts?.capcutDir || '').split(/[\\/]/).filter(Boolean).pop();
        const hasMp4 = Boolean(
          data.artifacts?.mp4 && (fs.existsSync(data.artifacts.mp4) || (mp4Name && fs.existsSync(path.join(outputDir, mp4Name))))
        );
        const hasCapCut = Boolean(
          data.artifacts?.capcutDir && (fs.existsSync(data.artifacts.capcutDir) || (ccName && fs.existsSync(path.join(outputDir, ccName))))
        );
        items.push({
          slug: entry.name,
          title: data.title || entry.name,
          aspect: data.aspect || '9:16',
          status: data.status || 'draft',
          sceneCount: data.scenes?.length || 0,
          totalDurationSec: data.totalDurationSec || 0,
          updatedAt: data.updatedAt || null,
          hasMp4,
          hasCapCut,
        });
      } catch {}
    }
  }
  return items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

export function ensureStarterProject() {
  const existing = loadProject('heybay-sac-du-phong');
  if (existing) return existing;

  const hfBg = path.join(PROJECTS_ROOT, 'heybay-sac-du-phong', 'work', 'hf', 'bg-aviation.png');
  const existingMp4 = path.join(PROJECTS_ROOT, 'heybay-sac-du-phong', 'output', 'heybay-sac-du-phong-9x16.mp4');
  const existingCapCut = path.join(PROJECTS_ROOT, 'heybay-sac-du-phong', 'output', 'Heybay_SacDuPhong_TachLop');
  const existingVoice = path.join(PROJECTS_ROOT, 'heybay-sac-du-phong', 'work', 'voiceover.wav');
  const existingBgm = path.join(PROJECTS_ROOT, 'heybay-sac-du-phong', 'raw', 'bgm-upbeat-lofi.wav');

  const starter = {
    slug: 'heybay-sac-du-phong',
    title: '4 Quy Định Pin Sạc Dự Phòng Trên Máy Bay',
    status: 'approved',
    aspect: '9:16',
    language: 'vi',
    brand: {
      name: 'HEYBAY TRAVEL',
      subtitle: 'Heyday Global • Đại lý vé cấp 1',
      hotline: '036 503 6006',
      website: 'heybay.vn • TP.HCM & Quảng Ngãi',
      primaryColor: '#00B884',
      bgColor: '#081526',
    },
    backdrop: {
      image: fs.existsSync(hfBg) ? 'work/hf/bg-aviation.png' : '',
      opacity: 0.46,
      showRadar: true,
    },
    audio: {
      voiceMode: 'tts',
      voiceSpeed: 1.12,
      voiceFile: fs.existsSync(existingVoice) ? 'work/voiceover.wav' : '',
      bgmEnabled: true,
      bgmFile: fs.existsSync(existingBgm) ? 'raw/bgm-upbeat-lofi.wav' : '',
      bgmVolume: 0.16,
      duck: true,
      fadeOut: 1.5,
      lufs: -14,
      sfxEnabled: true,
    },
    hookRationale: 'Mở đầu trực tiếp bằng cảnh báo bị giữ lại cửa an ninh với pin sạc dự phòng — vấn đề 90% hành khách bay gặp phải.',
    socialCaption:
      '⚠️ CẦM SẠC DỰ PHÒNG LÊN MÁY BAY — 4 QUY ĐỊNH BẮT BUỘC PHẢI BIẾT!\n\n✅ 1. TUYỆT ĐỐI CẤM KÝ GỬI: Chỉ mang trong hành lý xách tay.\n✅ 2. GIỚI HẠN: Tối đa 02 viên/khách (<100Wh mang tự do, 100–160Wh xin hãng, >160Wh cấm).\n✅ 3. CẤM SỬ DỤNG SUỐT CHUYẾN BAY: Không sạc máy/USB ghế, để túi ghế trước dễ quan sát.\n✅ 4. CHỐNG CHẬP MẠCH: Bọc túi chống sốc riêng hoặc dán cách điện đầu cực.\n\n📞 Hotline: 036 503 6006 • 🌐 heybay.vn',
    scenes: [
      {
        id: 'scene-1',
        type: 'hero-alert',
        badge: '⚠ CẢNH BÁO AN NINH HÀNG KHÔNG',
        badgeTone: 'red',
        headline: 'CẤM DÙNG SẠC DỰ PHÒNG\nTRÊN MÁY BAY!',
        subtext: '4 QUY ĐỊNH BẮT BUỘC • Vietnam Airlines & Vietjet',
        narration:
          'Cầm sạc dự phòng lên máy bay, coi chừng bị giữ lại cửa an ninh! Đây là 4 quy định mới nhất từ Vietnam Airlines và Vietjet mà ai chuẩn bị bay cũng phải biết.',
        caption: '4 quy định mới từ Vietnam Airlines & Vietjet\nmà ai chuẩn bị bay cũng phải biết.',
        cards: [],
        durationSec: 9.5,
      },
      {
        id: 'scene-2',
        type: 'compare',
        badge: 'QUY ĐỊNH 01 / 04',
        badgeTone: 'red',
        headline: 'TUYỆT ĐỐI CẤM KÝ GỬI',
        subtext: '',
        narration:
          'Thứ nhất, tuyệt đối cấm để sạc dự phòng trong hành lý ký gửi. Bạn bắt buộc phải mang theo trong hành lý xách tay lên khoang hành khách.',
        caption: '1. Tuyệt đối CẤM ký gửi — bắt buộc mang\ntrong hành lý xách tay lên khoang khách.',
        cards: [
          {
            tone: 'red',
            tag: '✕ CẤM TUYỆT ĐỐI',
            title: 'HÀNH LÝ KÝ GỬI',
            desc: 'Không để pin Lithium dưới bụng máy bay — nguy cơ cháy nổ không thể xử lý kịp.',
          },
          {
            tone: 'green',
            tag: '✓ BẮT BUỘC MANG THEO',
            title: 'HÀNH LÝ XÁCH TAY',
            desc: 'Luôn mang trực tiếp lên khoang hành khách cùng người.',
          },
        ],
        durationSec: 7.8,
      },
      {
        id: 'scene-3',
        type: 'meters',
        badge: 'QUY ĐỊNH 02 / 04',
        badgeTone: 'green',
        headline: 'DUNG LƯỢNG & SỐ LƯỢNG',
        limitLabel: 'Số lượng tối đa mỗi khách',
        limitValue: '02 VIÊN',
        formula: 'Mẹo đổi nhanh: 20.000mAh × 3.7V ÷ 1000 = 74Wh ✓ AN TOÀN',
        narration:
          'Thứ hai, mỗi hành khách được mang tối đa hai viên sạc dự phòng. Pin dưới một trăm oát giờ, tương đương khoảng hai mươi nghìn mili ampe giờ, được mang tự do. Từ một trăm đến một trăm sáu mươi oát giờ phải xin hãng trước, còn trên mức này bị cấm hoàn toàn.',
        caption: '2. Tối đa 02 viên/khách • Dưới 100Wh mang tự do\n100–160Wh xin hãng • Trên 160Wh CẤM.',
        cards: [
          { tone: 'green', title: '< 100Wh', tag: '✓ MANG TỰ DO', barPct: 58 },
          { tone: 'amber', title: '100 – 160Wh', tag: '! XIN HÃNG TRƯỚC', barPct: 78 },
          { tone: 'red', title: '> 160Wh', tag: '✕ CẤM HOÀN TOÀN', barPct: 100 },
        ],
        durationSec: 18.1,
      },
      {
        id: 'scene-4',
        type: 'checklist',
        badge: 'QUY ĐỊNH 03 & 04 / 04',
        badgeTone: 'amber',
        headline: 'TRÊN KHOANG & ĐÓNG GÓI',
        narration:
          'Thứ ba, nghiêm cấm sử dụng trong suốt chuyến bay. Không sạc điện thoại, không cắm cổng U S B trên ghế, và phải lấy pin ra để ở túi ghế phía trước cho dễ quan sát. Thứ tư, chống chập mạch bằng cách bỏ mỗi viên vào túi chống sốc riêng, hộp gốc, hoặc dán băng keo cách điện đầu cực hở.',
        caption: '3–4. Cấm dùng trên khoang, để túi ghế trước\nvà bọc túi chống sốc riêng chống chập mạch.',
        cards: [
          {
            tone: 'red',
            icon: '✕',
            title: 'CẤM SỬ DỤNG SUỐT CHUYẾN BAY',
            desc: 'Không sạc điện thoại, máy tính bảng và không cắm cổng USB ghế để sạc ngược pin.',
          },
          {
            tone: 'amber',
            icon: '!',
            title: 'ĐỂ TÚI GHẾ TRƯỚC DỄ QUAN SÁT',
            desc: 'Lấy sạc dự phòng ra khỏi balo để phát hiện ngay nếu quá nhiệt hoặc bốc khói.',
          },
          {
            tone: 'green',
            icon: '✓',
            title: 'CHỐNG CHẬP MẠCH ĐẦU CỰC',
            desc: 'Bỏ mỗi viên vào túi chống sốc riêng, hộp gốc hoặc dán băng keo cách điện cực hở.',
          },
        ],
        durationSec: 20.6,
      },
      {
        id: 'scene-5',
        type: 'cta',
        badge: '📌 LƯU NGAY CHO CHUYẾN BAY SẮP TỚI',
        badgeTone: 'green',
        headline: 'HEYBAY TRAVEL',
        subtext: 'Tổng Đại Lý Vé Máy Bay Cấp 1 • Heyday Global',
        narration:
          'Lưu ngay video này cho chuyến bay sắp tới. Cần đặt vé nội địa, quốc tế hay tư vấn thủ tục bay trọn gói, nhắn ngay cho Heybay qua hotline không ba sáu, năm không ba, sáu không không sáu nhé!',
        caption: 'Đặt vé & hỗ trợ thủ tục trọn gói:\nNhắn HEYBAY • Hotline 036 503 6006',
        cards: [
          { tone: 'green', title: 'Đặt vé nội địa & quốc tế giá tốt' },
          { tone: 'green', title: 'Vé đoàn, du học & doanh nghiệp' },
          { tone: 'green', title: 'Hỗ trợ thủ tục bay & hành lý trọn gói' },
        ],
        durationSec: 14.4,
      },
    ],
    artifacts: {
      mp4: fs.existsSync(existingMp4) ? existingMp4 : '',
      capcutDir: fs.existsSync(existingCapCut) ? existingCapCut : '',
    },
  };

  return saveProject(starter, 'heybay-sac-du-phong');
}
