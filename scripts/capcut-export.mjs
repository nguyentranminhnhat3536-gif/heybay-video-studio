#!/usr/bin/env node
/**
 * Native CapCut Desktop (PC) Project Exporter.
 * Generates a 100% self-contained, portable CapCut project folder (draft_content.json,
 * draft_meta_info.json, draft_cover.jpg, Resources/) with separate editable timeline tracks:
 *   - Track 1 (video): Visual / graphics track (muted automatically if separate voice track supplied)
 *   - Track 2 (text):  Editable CapCut native subtitle clips imported from .srt
 *   - Track 3 (audio): Dedicated voiceover track
 *   - Track 4 (audio): Dedicated BGM track with native CapCut fade-in / fade-out handles
 *   - Track 5 (audio): Timestamped SFX cues
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ensureDir,
  parseSrt,
  probeMedia,
  runProcess,
} from './lib/media.mjs';
import { isCapCutRunning } from './doctor.mjs';

const DRAFT_PLACEHOLDER = '##_draftpath_placeholder_0E685133-18CE-45ED-8CB8-2904A212EC80_##';

function uuid() {
  return crypto.randomUUID().toUpperCase();
}

function toUs(seconds) {
  return Math.max(0, Math.round((Number(seconds) || 0) * 1_000_000));
}

function defaultWindowsFontPath() {
  const candidates = [
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/arialbd.ttf',
    'C:/Windows/Fonts/arial.ttf',
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return '';
}

function detectCapCutDraftRoot() {
  if (process.platform === 'win32') {
    // Also check CapCut Desktop's own GlobalSettings if user configured a custom draft location!
    const settingsCandidates = [
      path.join(process.env.LOCALAPPDATA || '', 'CapCut', 'User Data', 'Config', 'GlobalSettings'),
      path.join(process.env.LOCALAPPDATA || '', 'CapCut', 'User Data', 'Config', 'settings.json'),
    ];
    for (const cfg of settingsCandidates) {
      if (cfg && fs.existsSync(cfg)) {
        try {
          const raw = fs.readFileSync(cfg, 'utf8');
          const m = raw.match(/([A-Za-z]:[\\/][^"\r\n]*com\.lveditor\.draft)/);
          if (m && fs.existsSync(m[1])) return m[1];
        } catch {}
      }
    }
    const candidates = [
      path.join(process.env.LOCALAPPDATA || '', 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft'),
      'D:\\CapCut\\User Data\\Projects\\com.lveditor.draft',
    ];
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c;
    }
  } else if (process.platform === 'darwin') {
    const macPath = path.join(os.homedir(), 'Movies', 'CapCut', 'User Data', 'Projects', 'com.lveditor.draft');
    if (fs.existsSync(macPath)) return macPath;
  }
  return null;
}

function cleanStaleCapCutCache(targetDraftDir) {
  if (!fs.existsSync(targetDraftDir)) return;
  const staleExact = [
    'Timelines',
    'Resources',
    'template.json',
    'template-2.tmp',
    'timeline_layout.json',
    'draft_content.json.bak',
    'draft.extra',
    'key_value.json',
    'performance_opt_info.json',
  ];
  for (const name of staleExact) {
    const p = path.join(targetDraftDir, name);
    if (fs.existsSync(p)) {
      fs.rmSync(p, { recursive: true, force: true });
    }
  }
  // Remove CapCut v9.5 per-timeline GUID cache directories like {3f7e27a8-...} while preserving Backups/
  for (const entry of fs.readdirSync(targetDraftDir, { withFileTypes: true })) {
    if (entry.isDirectory() && /^\{[0-9a-fA-F-]+\}$/.test(entry.name)) {
      fs.rmSync(path.join(targetDraftDir, entry.name), { recursive: true, force: true });
    }
  }
}

function upsertCapCutRootMeta(targetRoot, { draftId, draftName, installedPath, totalDurationUs, totalMaterialSize, nowUs }) {
  const rootMetaPath = path.join(targetRoot, 'root_meta_info.json');
  let rootObj = {
    all_draft_store: [],
    draft_ids: 0,
    root_path: targetRoot.replace(/\\/g, '/'),
  };
  if (fs.existsSync(rootMetaPath)) {
    try {
      const raw = fs.readFileSync(rootMetaPath, 'utf8');
      fs.writeFileSync(path.join(targetRoot, 'root_meta_info.json.bak'), raw, 'utf8');
      rootObj = JSON.parse(raw);
      if (!Array.isArray(rootObj.all_draft_store)) rootObj.all_draft_store = [];
    } catch {}
  }

  const foldSlash = installedPath.replace(/\\/g, '/');
  const rootSlash = targetRoot.replace(/\\/g, '/');
  const entry = {
    cloud_draft_cover: false,
    cloud_draft_sync: false,
    draft_cloud_last_action_download: false,
    draft_cloud_purchase_info: '',
    draft_cloud_template_id: '',
    draft_cloud_tutorial_info: '',
    draft_cloud_videocut_purchase_info: '',
    draft_cover: `${foldSlash}\\draft_cover.jpg`,
    draft_fold_path: foldSlash,
    draft_id: draftId,
    draft_is_ai_shorts: false,
    draft_is_cloud_temp_draft: false,
    draft_is_infinite_canvas_draft: false,
    draft_is_invisible: false,
    draft_is_pippit_draft: false,
    draft_is_web_article_video: false,
    draft_json_file: `${foldSlash}\\draft_content.json`,
    draft_name: draftName,
    draft_new_version: '',
    draft_root_path: rootSlash,
    draft_timeline_materials_size: Number(totalMaterialSize || 0),
    draft_type: '',
    draft_web_article_video_enter_from: '',
    pippit_avatar_url: '',
    pippit_extra_info: '',
    pippit_id: '',
    pippit_user_name: '',
    streaming_edit_draft_ready: true,
    tm_draft_cloud_completed: '',
    tm_draft_cloud_entry_id: -1,
    tm_draft_cloud_modified: 0,
    tm_draft_cloud_parent_entry_id: -1,
    tm_draft_cloud_space_id: -1,
    tm_draft_cloud_user_id: -1,
    tm_draft_create: nowUs,
    tm_draft_modified: nowUs,
    tm_draft_removed: 0,
    tm_duration: totalDurationUs,
  };

  rootObj.all_draft_store = rootObj.all_draft_store.filter(
    (d) =>
      String(d.draft_name || '').toLowerCase() !== String(draftName).toLowerCase() &&
      String(d.draft_fold_path || '').replace(/\\/g, '/').toLowerCase() !== foldSlash.toLowerCase()
  );
  rootObj.all_draft_store.unshift(entry);
  rootObj.draft_ids = Math.max(Number(rootObj.draft_ids || 0), rootObj.all_draft_store.length);
  fs.writeFileSync(rootMetaPath, JSON.stringify(rootObj), 'utf8');
  return rootMetaPath;
}

export function writePortableCapCutInstaller(absOut, draftName) {
  const ps1 = `# Tu dong nap du an CapCut nay sang BAT KY MAY TINH NAO (Windows)
# - Kiem tra CapCut dang tat de tranh hong file
# - Tu dong backup ban cu & xoa cache Timelines cu cua CapCut v9+
# - Tu dong cap nhat duong dan may moi + dang ky vao root_meta_info.json
$ErrorActionPreference = "Stop"
$SrcDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DraftName = ${JSON.stringify(draftName)}

if (Get-Process -Name "CapCut" -ErrorAction SilentlyContinue) {
  Write-Host "[DUNG] CapCut Desktop dang mo! Hay tat han CapCut roi chay lai MO-TRONG-CAPCUT.bat." -ForegroundColor Red
  Read-Host "Nhan Enter de thoat"
  exit 1
}

$Root = Join-Path $env:LOCALAPPDATA "CapCut\\User Data\\Projects\\com.lveditor.draft"
$GlobalCfg = Join-Path $env:LOCALAPPDATA "CapCut\\User Data\\GlobalSettings"
if (Test-Path $GlobalCfg) {
  try {
    $cfgRaw = Get-Content $GlobalCfg -Raw -Encoding UTF8
    if ($cfgRaw -match 'currentCustomDraftPath=([^\\r\\n]+)') {
      $cand = $Matches[1].Trim()
      if ($cand -and (Test-Path $cand)) { $Root = $cand }
    }
  } catch {}
}
if (-not (Test-Path $Root) -and (Test-Path "D:\\CapCut\\User Data\\Projects\\com.lveditor.draft")) {
  $Root = "D:\\CapCut\\User Data\\Projects\\com.lveditor.draft"
}
if (-not (Test-Path $Root)) {
  New-Item -ItemType Directory -Force -Path $Root | Out-Null
}

$SafeName = ($DraftName -replace '[<>:"/\\\\|?*]+', '_').Trim()
$Dest = Join-Path $Root $SafeName
$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"

$SameDir = ([System.IO.Path]::GetFullPath($SrcDir).TrimEnd('\\').ToLowerInvariant() -eq [System.IO.Path]::GetFullPath($Dest).TrimEnd('\\').ToLowerInvariant())
if (-not $SameDir -and (Test-Path $Dest)) {
  if (Test-Path (Join-Path $Dest "draft_content.json")) {
    $Bak = Join-Path $Dest "Backups\\backup-$Stamp"
    New-Item -ItemType Directory -Force -Path $Bak | Out-Null
    foreach ($f in @("draft_content.json", "draft_meta_info.json")) {
      $fp = Join-Path $Dest $f
      if (Test-Path $fp) { Copy-Item $fp (Join-Path $Bak $f) -Force }
    }
  }
  foreach ($stale in @("Timelines", "Resources", "template.json", "template-2.tmp", "timeline_layout.json", "draft_content.json.bak", "draft.extra", "key_value.json", "performance_opt_info.json")) {
    $sp = Join-Path $Dest $stale
    if (Test-Path $sp) { Remove-Item $sp -Recurse -Force }
  }
  Get-ChildItem $Dest -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\\{[0-9a-fA-F-]+\\}$' } | Remove-Item -Recurse -Force
}

if (-not $SameDir) {
  New-Item -ItemType Directory -Force -Path $Dest | Out-Null
  Get-ChildItem $SrcDir | Where-Object { $_.Name -notin @("MO-TRONG-CAPCUT.bat", "install-to-capcut.ps1", "Backups") } | ForEach-Object {
    Copy-Item $_.FullName (Join-Path $Dest $_.Name) -Recurse -Force
  }
}

# Dam bao font tieng Viet ton tai tren may dich Windows
$LocalFont = @("C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/tahoma.ttf") | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($LocalFont) {
  $DcPath = Join-Path $Dest "draft_content.json"
  try {
    $DcRaw = Get-Content $DcPath -Raw -Encoding UTF8
    $DcRaw = [Regex]::Replace($DcRaw, '"/System/Library/Fonts/[^"]+"', ('"' + $LocalFont + '"'))
    $DcRaw = [Regex]::Replace($DcRaw, '"/usr/(local/)?share/fonts/[^"]+"', ('"' + $LocalFont + '"'))
    $DcRaw = [Regex]::Replace($DcRaw, '"C:/Windows/Fonts/[^"]+"', ('"' + $LocalFont + '"'))
    [System.IO.File]::WriteAllText($DcPath, $DcRaw, [System.Text.UTF8Encoding]::new($false))
  } catch {}
}

# Cap nhat draft_meta_info.json cho duong dan cua may moi
$MetaPath = Join-Path $Dest "draft_meta_info.json"
$Meta = Get-Content $MetaPath -Raw -Encoding UTF8 | ConvertFrom-Json
$FoldSlash = $Dest.Replace("\\", "/")
$RootSlash = $Root.Replace("\\", "/")
$NowUs = [int64]([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() * 1000)
$Meta.draft_fold_path = $FoldSlash
$Meta.draft_root_path = $RootSlash
$Meta.tm_draft_modified = $NowUs
[System.IO.File]::WriteAllText($MetaPath, ($Meta | ConvertTo-Json -Depth 12 -Compress), [System.Text.UTF8Encoding]::new($false))

# Dang ky vao root_meta_info.json de hien ngay tren man hinh chinh CapCut PC
$RootMetaPath = Join-Path $Root "root_meta_info.json"
if (Test-Path $RootMetaPath) {
  Copy-Item $RootMetaPath "$RootMetaPath.bak" -Force
  $Rm = Get-Content $RootMetaPath -Raw -Encoding UTF8 | ConvertFrom-Json
} else {
  $Rm = [PSCustomObject]@{ all_draft_store = @(); draft_ids = 0; root_path = $RootSlash }
}
$Entry = [PSCustomObject]@{
  cloud_draft_cover = $false; cloud_draft_sync = $false; draft_cloud_last_action_download = $false;
  draft_cloud_purchase_info = ""; draft_cloud_template_id = ""; draft_cloud_tutorial_info = ""; draft_cloud_videocut_purchase_info = "";
  draft_cover = "$FoldSlash\\draft_cover.jpg"; draft_fold_path = $FoldSlash; draft_id = $Meta.draft_id;
  draft_is_ai_shorts = $false; draft_is_cloud_temp_draft = $false; draft_is_infinite_canvas_draft = $false;
  draft_is_invisible = $false; draft_is_pippit_draft = $false; draft_is_web_article_video = $false;
  draft_json_file = "$FoldSlash\\draft_content.json"; draft_name = $Meta.draft_name; draft_new_version = "";
  draft_root_path = $RootSlash; draft_timeline_materials_size = [int64]$Meta.draft_timeline_materials_size_;
  draft_type = ""; draft_web_article_video_enter_from = ""; pippit_avatar_url = ""; pippit_extra_info = "";
  pippit_id = ""; pippit_user_name = ""; streaming_edit_draft_ready = $true; tm_draft_cloud_completed = "";
  tm_draft_cloud_entry_id = -1; tm_draft_cloud_modified = 0; tm_draft_cloud_parent_entry_id = -1;
  tm_draft_cloud_space_id = -1; tm_draft_cloud_user_id = -1; tm_draft_create = $NowUs; tm_draft_modified = $NowUs;
  tm_draft_removed = 0; tm_duration = [int64]$Meta.tm_duration
}
$Filtered = @($Rm.all_draft_store | Where-Object { ($_.draft_name -ne $Meta.draft_name) -and (($_.draft_fold_path -replace '\\\\', '/') -ne $FoldSlash) })
$Rm.all_draft_store = @($Entry) + $Filtered
$Rm.draft_ids = [Math]::Max([int]$Rm.draft_ids, $Rm.all_draft_store.Count)
[System.IO.File]::WriteAllText($RootMetaPath, ($Rm | ConvertTo-Json -Depth 12 -Compress), [System.Text.UTF8Encoding]::new($false))

Write-Host "[OK] Da nap du an '$($Meta.draft_name)' vao CapCut PC!" -ForegroundColor Green
Write-Host "     Hay mo CapCut Desktop - du an nam ngay vi tri dau tien!" -ForegroundColor Cyan
Read-Host "Nhan Enter de dong"
`;
  const bat = `@echo off\r\nREM Double-click file nay de nap du an nay thang vao CapCut Desktop tren bat ky may nao.\r\npowershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-to-capcut.ps1"\r\n`;
  // UTF-8 CÓ BOM: PowerShell 5.1 (mặc định trên Windows) đọc file không BOM theo bảng mã ANSI,
  // làm hỏng tên dự án có dấu tiếng Việt (VD "Vé Tết" -> "VÃ© Táº¿t").
  fs.writeFileSync(path.join(absOut, 'install-to-capcut.ps1'), '\uFEFF' + ps1, 'utf8');
  fs.writeFileSync(path.join(absOut, 'MO-TRONG-CAPCUT.bat'), bat, 'utf8');
}

export function installPortableCapCutProject(projectDir, { allowCapCutOpen = false, capcutDraftRoot } = {}) {
  const absSrc = path.resolve(projectDir);
  const srcDc = path.join(absSrc, 'draft_content.json');
  const srcMeta = path.join(absSrc, 'draft_meta_info.json');
  if (!fs.existsSync(srcDc) || !fs.existsSync(srcMeta)) {
    throw new Error(`Not a valid CapCut draft folder (missing draft_content.json / draft_meta_info.json): ${absSrc}`);
  }
  if (!allowCapCutOpen && isCapCutRunning()) {
    throw new Error('CapCut Desktop đang mở! Hãy tắt hẳn CapCut trước khi nạp dự án để tránh xung đột file.');
  }
  const targetRoot = capcutDraftRoot ? path.resolve(capcutDraftRoot) : detectCapCutDraftRoot();
  if (!targetRoot) {
    throw new Error('Không tìm thấy thư mục nháp CapCut Desktop trên máy này.');
  }

  const meta = JSON.parse(fs.readFileSync(srcMeta, 'utf8'));
  const dc = JSON.parse(fs.readFileSync(srcDc, 'utf8'));
  const draftName = String(meta.draft_name || dc.name || path.basename(absSrc)).trim();
  const safeFolderName = draftName.replace(/[<>:"/\\|?*]+/g, '_').trim() || 'AI_Video_Project';
  const installedPath = path.join(targetRoot, safeFolderName);

  const sameDir = path.resolve(absSrc).toLowerCase() === path.resolve(installedPath).toLowerCase();
  let backupDir = null;
  if (!sameDir && fs.existsSync(installedPath)) {
    if (fs.existsSync(path.join(installedPath, 'draft_content.json'))) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      backupDir = ensureDir(path.join(installedPath, 'Backups', `backup-${stamp}`));
      for (const jf of ['draft_content.json', 'draft_meta_info.json']) {
        const p = path.join(installedPath, jf);
        if (fs.existsSync(p)) fs.copyFileSync(p, path.join(backupDir, jf));
      }
    }
    cleanStaleCapCutCache(installedPath);
  }

  if (!sameDir) {
    ensureDir(installedPath);
    for (const entry of fs.readdirSync(absSrc, { withFileTypes: true })) {
      if (['MO-TRONG-CAPCUT.bat', 'install-to-capcut.ps1', 'Backups'].includes(entry.name)) continue;
      fs.cpSync(path.join(absSrc, entry.name), path.join(installedPath, entry.name), { recursive: true, force: true });
    }
  }

  // Remap text font_path to this OS's verified Vietnamese font so Windows <-> macOS transfers never lose diacritics!
  const localFont = defaultWindowsFontPath();
  if (localFont && Array.isArray(dc.materials?.texts)) {
    for (const tm of dc.materials.texts) {
      if (tm.font_path) tm.font_path = localFont;
      if (typeof tm.content === 'string') {
        try {
          const parsed = JSON.parse(tm.content);
          if (Array.isArray(parsed.styles)) {
            for (const st of parsed.styles) {
              if (st.font) st.font.path = localFont;
            }
          }
          tm.content = JSON.stringify(parsed);
          tm.base_content = tm.content;
        } catch {}
      }
    }
    fs.writeFileSync(path.join(installedPath, 'draft_content.json'), JSON.stringify(dc), 'utf8');
  }

  const nowUs = Date.now() * 1000;
  meta.draft_fold_path = installedPath.replace(/\\/g, '/');
  meta.draft_root_path = targetRoot.replace(/\\/g, '/');
  meta.tm_draft_modified = nowUs;
  fs.writeFileSync(path.join(installedPath, 'draft_meta_info.json'), JSON.stringify(meta), 'utf8');

  const rootMetaPath = upsertCapCutRootMeta(targetRoot, {
    draftId: meta.draft_id || dc.id,
    draftName,
    installedPath,
    totalDurationUs: Number(meta.tm_duration || dc.duration || 0),
    totalMaterialSize: Number(meta.draft_timeline_materials_size_ || 0),
    nowUs,
  });

  return { ok: true, draftName, installedCapCutDir: installedPath, backupDir, rootMetaPath };
}

function createEmptyMaterials() {
  return {
    flowers: [],
    videos: [],
    tail_leaders: [],
    audios: [],
    images: [],
    texts: [],
    effects: [],
    stickers: [],
    canvases: [],
    transitions: [],
    audio_effects: [],
    audio_fades: [],
    beats: [],
    material_animations: [],
    placeholders: [],
    placeholder_infos: [],
    speeds: [],
    common_mask: [],
    chromas: [],
    text_templates: [],
    realtime_denoises: [],
    audio_pannings: [],
    audio_pitch_shifts: [],
    video_trackings: [],
    hsl: [],
    drafts: [],
    color_curves: [],
    hsl_curves: [],
    primary_color_wheels: [],
    log_color_wheels: [],
    video_effects: [],
    ai_text_effects: [],
    audio_balances: [],
    handwrites: [],
    manual_deformations: [],
    manual_beautys: [],
    plugin_effects: [],
    sound_channel_mappings: [],
    green_screens: [],
    shapes: [],
    material_colors: [],
    digital_humans: [],
    digital_human_model_dressing: [],
    smart_crops: [],
    ai_translates: [],
    audio_track_indexes: [],
    loudnesses: [],
    vocal_beautifys: [],
    vocal_separations: [],
    smart_relights: [],
    time_marks: [],
    multi_language_refs: [],
    video_shadows: [],
    video_strokes: [],
    video_radius: [],
  };
}

function makeBaseSegment({
  materialId,
  sourceStartUs,
  sourceDurUs,
  targetStartUs,
  targetDurUs,
  volume = 1,
  clip = null,
  uniformScale = null,
  extraRefs = [],
  renderIndex = 0,
  trackRenderIndex = 0,
  enableVideoFields = false,
}) {
  return {
    id: uuid(),
    source_timerange: sourceDurUs !== null ? { start: sourceStartUs, duration: sourceDurUs } : null,
    target_timerange: { start: targetStartUs, duration: targetDurUs },
    render_timerange: { start: 0, duration: 0 },
    desc: '',
    state: 0,
    speed: 1,
    is_loop: false,
    is_tone_modify: false,
    reverse: false,
    intensifies_audio: false,
    cartoon: false,
    volume,
    last_nonzero_volume: volume > 0 ? volume : 1,
    clip,
    uniform_scale: uniformScale,
    material_id: materialId,
    extra_material_refs: extraRefs,
    render_index: renderIndex,
    keyframe_refs: [],
    enable_lut: enableVideoFields,
    enable_adjust: enableVideoFields,
    enable_hsl: false,
    visible: true,
    group_id: '',
    enable_color_curves: true,
    enable_hsl_curves: true,
    track_render_index: trackRenderIndex,
    hdr_settings: enableVideoFields ? { mode: 1, intensity: 1, nits: 1000 } : null,
    hdr_vivid_settings: null,
    enable_color_wheels: true,
    track_attribute: 0,
    is_placeholder: false,
    template_id: '',
    enable_smart_color_adjust: false,
    template_scene: 'default',
    common_keyframes: [],
    caption_info: null,
    responsive_layout: {
      enable: false,
      target_follow: '',
      size_layout: 0,
      horizontal_pos_layout: 0,
      vertical_pos_layout: 0,
    },
    enable_color_match_adjust: false,
    enable_color_correct_adjust: false,
    enable_adjust_mask: false,
    raw_segment_id: '',
    lyric_keyframes: null,
    enable_video_mask: true,
    digital_human_template_group_id: '',
    color_correct_alg_result: '',
    source: 'segmentsourcenormal',
    enable_mask_stroke: false,
    enable_mask_shadow: false,
    enable_color_adjust_pro: false,
    segment_color_tag: '',
  };
}

function makeVideoMaterial({ id, relResourcePath, fileName, durationUs, width, height, hasAudio, type = 'video' }) {
  return {
    id,
    unique_id: crypto.createHash('md5').update(id).digest('hex'),
    type,
    duration: type === 'photo' ? 10800000000 : durationUs,
    path: `${DRAFT_PLACEHOLDER}/${relResourcePath}`,
    media_path: '',
    local_id: '',
    has_audio: hasAudio,
    reverse_path: '',
    intensifies_path: '',
    reverse_intensifies_path: '',
    intensifies_audio_path: '',
    cartoon_path: '',
    width,
    height,
    category_id: '',
    category_name: 'local',
    material_id: '',
    material_name: fileName,
    material_url: '',
    crop: {
      upper_left_x: 0,
      upper_left_y: 0,
      upper_right_x: 1,
      upper_right_y: 0,
      lower_left_x: 0,
      lower_left_y: 1,
      lower_right_x: 1,
      lower_right_y: 1,
    },
    crop_ratio: 'free',
    audio_fade: null,
    crop_scale: 1,
    extra_type_option: 8,
    stable: { stable_level: 0, matrix_path: '', time_range: { start: 0, duration: 0 } },
    matting: {
      flag: 0,
      path: '',
      interactiveTime: [],
      has_use_quick_brush: false,
      strokes: [],
      has_use_quick_eraser: false,
      expansion: 0,
      feather: 0,
      reverse: false,
      custom_matting_id: '',
      enable_matting_stroke: false,
      is_clould: false,
      mask_video_path: '',
      cloud_product_fps: 0,
    },
    source: 0,
    source_platform: 0,
    formula_id: '',
    check_flag: 62978047,
    video_algorithm: {
      algorithms: [],
      time_range: null,
      path: '',
      gameplay_configs: [],
      ai_in_painting_config: [],
      complement_frame_config: null,
      motion_blur_config: null,
      deflicker: null,
      noise_reduction: null,
      quality_enhance: null,
      super_resolution: null,
      ai_background_configs: [],
      smart_complement_frame: null,
      aigc_generate: null,
      aigc_generate_list: [],
      mouth_shape_driver: null,
      ai_expression_driven: null,
      ai_motion_driven: null,
      image_interpretation: null,
      story_video_modify_video_config: {
        task_id: '',
        is_overwrite_last_video: false,
        tracker_task_id: '',
        generate_id: '',
        generate_card_id: '',
      },
      skip_algorithm_index: [],
    },
    is_unified_beauty_mode: false,
    is_set_beauty_mode: false,
    object_locked: null,
    smart_motion: null,
    multi_camera_info: null,
    freeze: null,
    picture_from: 'none',
    picture_set_category_id: '',
    picture_set_category_name: '',
    team_id: '',
    local_material_id: crypto.randomUUID(),
    origin_material_id: '',
    request_id: '',
    has_sound_separated: false,
    is_text_edit_overdub: false,
    is_ai_generate_content: false,
    is_video_copilot_aigc_content: false,
    aigc_type: 'none',
    is_copyright: false,
    aigc_history_id: '',
    aigc_item_id: '',
    local_material_from: '',
    smart_match_info: null,
    beauty_face_preset_infos: [],
    beauty_body_preset_id: '',
    beauty_face_auto_preset: { preset_id: '', name: '', rate_map: '', scene: '' },
    beauty_face_auto_preset_infos: [],
    beauty_body_auto_preset: null,
    live_photo_timestamp: -1,
    live_photo_cover_path: '',
    content_feature_info: null,
    corner_pin: null,
    surface_trackings: [],
    video_mask_stroke: {
      resource_id: '',
      path: '',
      type: '',
      color: '',
      size: 0,
      alpha: 0,
      distance: 0,
      texture: 0,
      horizontal_shift: 0,
      vertical_shift: 0,
    },
    video_mask_shadow: {
      resource_id: '',
      path: '',
      color: '',
      alpha: 0,
      blur: 0,
      distance: 0,
      angle: 0,
    },
    pre_applied_vip_materials: [],
    workflow_node_id: '',
  };
}

function makeAudioMaterial({ id, relResourcePath, fileName, durationUs, type = 'extract_music' }) {
  return {
    id,
    unique_id: crypto.createHash('md5').update(id).digest('hex'),
    type,
    name: fileName,
    duration: durationUs,
    path: `${DRAFT_PLACEHOLDER}/${relResourcePath}`,
    category_name: 'local',
    wave_points: [],
    music_id: crypto.randomUUID(),
    app_id: 0,
    text_id: '',
    tone_type: '',
    source_platform: 0,
    video_id: '',
    effect_id: '',
    resource_id: '',
    third_resource_id: '',
    category_id: '',
    intensifies_path: '',
    formula_id: '',
    check_flag: 1,
    team_id: '',
    local_material_id: crypto.randomUUID(),
    tone_speaker: '',
    mock_tone_speaker: '',
    tone_effect_id: '',
    tone_effect_name: '',
    tone_platform: '',
    cloned_model_type: '',
    tone_category_id: '',
    tone_category_name: '',
    tone_second_category_id: '',
    tone_second_category_name: '',
    tone_emotion_name_key: '',
    tone_emotion_style: '',
    tone_emotion_role: '',
    tone_emotion_selection: '',
    tone_emotion_scale: 0,
    moyin_emotion: '',
    request_id: '',
    query: '',
    search_id: '',
    sound_separate_type: '',
    is_text_edit_overdub: false,
    is_ugc: false,
    is_ai_clone_tone: false,
    is_ai_clone_tone_post: false,
    source_from: '',
    copyright_limit_type: 'none',
    aigc_history_id: '',
    aigc_item_id: '',
    music_source: '',
    pgc_id: '',
    pgc_name: '',
    similiar_music_info: { original_song_id: '', original_song_name: '' },
    ai_music_type: 0,
    ai_music_enter_from: '',
    lyric_type: 0,
    tts_task_id: '',
    tts_generate_scene: '',
    ai_music_generate_scene: 0,
    tts_benefit_info: { benefit_type: 'none', benefit_log_id: '', benefit_log_extra: '', benefit_amount: -1 },
    tts_language_info: null,
  };
}

function makeSubtitleTextMaterial({
  id,
  text,
  groupId,
  fontPath,
  fontSize = 8,
  type = 'subtitle',
  colorRgb = [1, 1, 1],
  colorHex = '#FFFFFF',
  bgHex = '#060F1C',
  bgAlpha = 0.78,
  bgStyle = 1,
  alignment = 1,
  lineMaxWidth = 0.82,
}) {
  const richContent = JSON.stringify({
    text,
    styles: [
      {
        fill: { content: { render_type: 'solid', solid: { color: colorRgb } } },
        font: { path: fontPath, id: '' },
        size: fontSize,
        bold: true,
        strokes: [
          {
            width: 0.08,
            content: { render_type: 'solid', solid: { color: [0.02, 0.06, 0.12] } },
          },
        ],
        shadows: [
          {
            thickness_projection_angle: -45,
            thickness_projection_enable: false,
            diffuse: 0.03,
            alpha: 0.55,
            distance: 5.0,
            content: { render_type: 'solid', solid: { color: [0, 0, 0] } },
            angle: -45,
            thickness_projection_distance: 0,
          },
        ],
        range: [0, text.length],
      },
    ],
  });

  return {
    recognize_task_id: '',
    id,
    name: '',
    recognize_text: text,
    recognize_model: '',
    punc_model: '',
    type,
    content: richContent,
    base_content: richContent,
    words: { start_time: [], end_time: [], text: [] },
    current_words: { start_time: [], end_time: [], text: [] },
    global_alpha: 1,
    combo_info: { text_templates: [] },
    caption_template_info: {
      resource_id: '',
      third_resource_id: '',
      resource_name: '',
      category_id: '',
      category_name: '',
      effect_id: '',
      request_id: '',
      path: '',
      is_new: false,
      source_platform: 0,
    },
    layer_weight: 1,
    letter_spacing: 0,
    text_curve: null,
    text_loop_on_path: false,
    offset_on_path: 0,
    enable_path_typesetting: false,
    text_exceeds_path_process_type: 0,
    text_typesetting_paths: null,
    text_typesetting_paths_file: '',
    text_typesetting_path_index: 0,
    line_spacing: 0.05,
    has_shadow: true,
    shadow_color: '#000000',
    shadow_alpha: 0.55,
    shadow_smoothing: 0.45,
    shadow_distance: 5,
    shadow_point: { x: 0.636, y: -0.636 },
    shadow_angle: -45,
    shadow_thickness_projection_enable: false,
    shadow_thickness_projection_angle: 0,
    shadow_thickness_projection_distance: 0,
    border_alpha: 1,
    border_color: '#06101E',
    border_width: 0.08,
    border_mode: 0,
    style_name: '',
    text_color: colorHex,
    text_alpha: 1,
    font_name: '',
    font_title: 'none',
    font_size: fontSize,
    font_path: fontPath,
    font_id: '',
    font_resource_id: '',
    initial_scale: 1,
    font_url: '',
    typesetting: 0,
    alignment,
    line_feed: 1,
    use_effect_default_color: false,
    is_rich_text: false,
    shape_clip_x: false,
    shape_clip_y: false,
    ktv_color: '',
    text_to_audio_ids: [],
    bold_width: 0.008,
    italic_degree: 0,
    underline: false,
    underline_width: 0.05,
    underline_offset: 0.22,
    sub_type: 0,
    check_flag: 39,
    text_size: 30,
    font_category_name: '',
    font_source_platform: 0,
    font_third_resource_id: '',
    font_category_id: '',
    add_type: type === 'subtitle' ? 1 : 0,
    operation_type: 0,
    recognize_type: 0,
    fonts: [],
    background_color: bgHex,
    background_alpha: bgAlpha,
    background_style: bgStyle,
    background_round_radius: 0.22,
    background_width: 0.16,
    background_height: 0.16,
    background_vertical_offset: 0,
    background_horizontal_offset: 0,
    background_fill: '',
    single_char_bg_enable: false,
    single_char_bg_color: '',
    single_char_bg_alpha: 1,
    single_char_bg_round_radius: 0.3,
    single_char_bg_width: 0,
    single_char_bg_height: 0,
    single_char_bg_vertical_offset: 0,
    single_char_bg_horizontal_offset: 0,
    font_team_id: '',
    tts_auto_update: false,
    text_preset_resource_id: '',
    group_id: groupId,
    preset_id: '',
    preset_name: '',
    preset_category: '',
    preset_category_id: '',
    preset_index: 0,
    preset_has_set_alignment: false,
    force_apply_line_max_width: false,
    language: 'vi-VN',
    relevance_segment: [],
    original_size: [],
    fixed_width: -1,
    fixed_height: -1,
    autoAdaptCanvasEnabled: false,
    line_max_width: lineMaxWidth,
    oneline_cutoff: false,
    cutoff_postfix: '',
    subtitle_template_original_fontsize: 0,
    subtitle_keywords: { range: [] },
    inner_padding: -1,
    multi_language_current: 'none',
    source_from: '',
    is_lyric_effect: false,
    lyric_group_id: '',
    lyrics_template: {
      resource_id: '',
      resource_name: '',
      panel: '',
      effect_id: '',
      path: '',
      category_id: '',
      category_name: '',
      request_id: '',
    },
    is_batch_replace: false,
    is_words_linear: false,
    ssml_content: '',
    subtitle_keywords_config: null,
    sub_template_id: -1,
    translate_original_text: '',
  };
}

function addSpeedRef(materials) {
  const id = uuid();
  materials.speeds.push({ id, type: 'speed', mode: 0, speed: 1, curve_speed: null });
  return id;
}

function addPlaceholderRef(materials) {
  const id = uuid();
  materials.placeholder_infos.push({
    id,
    type: 'placeholder_info',
    meta_type: 'none',
    res_path: '',
    res_text: '',
    error_path: '',
    error_text: '',
  });
  return id;
}

function addCanvasRef(materials) {
  const id = uuid();
  materials.canvases.push({
    id,
    type: 'canvas_color',
    color: '',
    blur: 0,
    image: '',
    album_image: '',
    image_id: '',
    image_name: '',
    source_platform: 0,
    team_id: '',
  });
  return id;
}

function addChannelMapRef(materials) {
  const id = uuid();
  materials.sound_channel_mappings.push({
    id,
    type: '',
    audio_channel_mapping: 0,
    is_config_open: false,
  });
  return id;
}

function addVocalSepRef(materials) {
  const id = uuid();
  materials.vocal_separations.push({
    id,
    type: 'vocal_separation',
    choice: 0,
    removed_sounds: [],
    time_range: null,
    production_path: '',
    final_algorithm: '',
    enter_from: '',
  });
  return id;
}

function addAudioFadeRef(materials, fadeInSec, fadeOutSec) {
  const id = uuid();
  materials.audio_fades.push({
    id,
    type: 'audio_fade',
    fade_in_duration: toUs(fadeInSec),
    fade_out_duration: toUs(fadeOutSec),
    fade_type: 0,
  });
  return id;
}

function addAnimationRef(materials) {
  const id = uuid();
  materials.material_animations.push({
    id,
    type: 'sticker_animation',
    animations: [],
    multi_language_current: 'none',
  });
  return id;
}

function copyIntoResources(srcPath, resourcesDir, preferredName) {
  const abs = path.resolve(srcPath);
  if (!fs.existsSync(abs)) throw new Error(`Media file not found: ${abs}`);
  const fileName = preferredName || path.basename(abs);
  const dest = path.join(resourcesDir, fileName);
  fs.copyFileSync(abs, dest);
  return {
    absDest: dest,
    fileName,
    relResourcePath: `Resources/${fileName}`,
    sizeBytes: fs.statSync(dest).size,
  };
}

function hexToRgb01(hex) {
  const clean = String(hex || '#FFFFFF').replace('#', '');
  if (clean.length !== 6) return [1, 1, 1];
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function pxToCapCutTransform(cx, cy, canvasW, canvasH) {
  return {
    x: Number(((cx - canvasW / 2) / (canvasW / 2)).toFixed(6)),
    y: Number((-(cy - canvasH / 2) / (canvasH / 2)).toFixed(6)),
  };
}

function exactPhotoScale(imgW, imgH, canvasW, canvasH) {
  // CapCut fits photo at scale=1 using min(canvasW/imgW, canvasH/imgH).
  // Inverting that preserves exact 1:1 design pixels while keeping tight bounding-box selection handles!
  const s = Math.max(imgW / canvasW, imgH / canvasH);
  return Number(s.toFixed(6));
}

export async function exportCapCutProject({
  name,
  video,
  edl,
  secondaryVideo,
  secondaryOffsetSec = 0,
  layers,
  voice,
  bgm,
  bgmVolume = 0.16,
  fadeIn = 0.8,
  fadeOut = 1.5,
  sfx,
  srt,
  outDir,
  installCapCut = false,
  allowCapCutOpen = false,
  capcutDraftRoot,
} = {}) {
  if (!video && !layers) throw new Error('export-capcut requires --video <path> or --layers <layers.json>');
  if (!outDir) throw new Error('export-capcut requires --out <folder>');

  let layerSpec = null;
  let layersBaseDir = process.cwd();
  if (layers) {
    const absLayers = path.resolve(layers);
    if (!fs.existsSync(absLayers)) throw new Error(`Layers JSON not found: ${absLayers}`);
    layersBaseDir = path.dirname(absLayers);
    layerSpec = JSON.parse(fs.readFileSync(absLayers, 'utf8'));
  }

  const draftName = String(name || layerSpec?.name || (video ? path.parse(video).name : 'AI_Video_Project')).trim();
  const absOut = ensureDir(path.resolve(outDir));
  const resourcesDir = ensureDir(path.join(absOut, 'Resources'));

  let width = layerSpec?.canvas?.width || 1080;
  let height = layerSpec?.canvas?.height || 1920;
  let fps = layerSpec?.canvas?.fps || 30;
  let durationSec = Number(layerSpec?.durationSec || 0);
  let videoProbe = null;

  if (video) {
    videoProbe = await probeMedia(video);
    if (!videoProbe.video) throw new Error(`No video stream found in: ${video}`);
    width = videoProbe.video.width;
    height = videoProbe.video.height;
    fps = Math.round(videoProbe.video.fps || 30);
    durationSec = Math.max(durationSec, videoProbe.durationSec);
  }
  let edlKeep = null;
  if (edl) {
    const edlObj = typeof edl === 'string' ? JSON.parse(fs.readFileSync(path.resolve(edl), 'utf8')) : edl;
    if (Array.isArray(edlObj?.keep) && edlObj.keep.length > 0) {
      edlKeep = edlObj.keep.filter((s) => Number(s.end) > Number(s.start));
      if (edlKeep.length > 0) {
        const keptDur = edlKeep.reduce((acc, s) => acc + (Number(s.end) - Number(s.start)), 0);
        durationSec = Number(keptDur.toFixed(3));
      }
    }
  }
  if (durationSec <= 0) throw new Error('Could not determine project duration (supply --video or durationSec in layers.json).');

  const isVertical = height > width;
  const totalDurationUs = toUs(durationSec);

  const materials = createEmptyMaterials();
  const tracks = [];
  const metaMaterials = [];
  let totalMaterialSize = 0;

  const nowSec = Math.floor(Date.now() / 1000);
  const nowUs = Date.now() * 1000;
  const draftId = uuid();
  let nextTrackRenderIdx = 0;
  let coverSourcePath = null;
  let visualTrackCount = 0;
  let visualElementCount = 0;
  let titleCount = 0;

  // --- VISUAL TRACKS: SINGLE VIDEO, NON-DESTRUCTIVE EDL ROUGH-CUT (+ OPTIONAL 2ND CAMERA), OR MULTI-LAYER STACK ---
  if (video) {
    const videoCopy = copyIntoResources(video, resourcesDir, `video${path.extname(video) || '.mp4'}`);
    coverSourcePath = videoCopy.absDest;
    totalMaterialSize += videoCopy.sizeBytes;
    const rawVideoDurUs = toUs(videoProbe.durationSec);
    const videoMatId = uuid();
    materials.videos.push(
      makeVideoMaterial({
        id: videoMatId,
        relResourcePath: videoCopy.relResourcePath,
        fileName: videoCopy.fileName,
        durationUs: rawVideoDurUs,
        width,
        height,
        hasAudio: Boolean(videoProbe.audio),
        type: 'video',
      })
    );
    metaMaterials.push({
      ai_group_type: '',
      create_time: nowSec,
      duration: rawVideoDurUs,
      enter_from: 0,
      extra_info: videoCopy.fileName,
      file_Path: `${DRAFT_PLACEHOLDER}/${videoCopy.relResourcePath}`,
      height,
      id: crypto.randomUUID(),
      import_time: nowSec,
      import_time_ms: nowUs,
      item_source: 1,
      material_color_tag: '',
      md5: '',
      metetype: 'video',
      roughcut_time_range: { duration: rawVideoDurUs, start: 0 },
      sub_time_range: { duration: -1, start: -1 },
      type: 0,
      width,
    });

    const mainRenderIdx = nextTrackRenderIdx++;
    const mainSegments = [];
    if (edlKeep && edlKeep.length > 0) {
      let targetCursorUs = 0;
      for (const seg of edlKeep) {
        const sStartUs = toUs(seg.start);
        const sDurUs = Math.max(80_000, toUs(Number(seg.end) - Number(seg.start)));
        mainSegments.push(
          makeBaseSegment({
            materialId: videoMatId,
            sourceStartUs: sStartUs,
            sourceDurUs: sDurUs,
            targetStartUs: targetCursorUs,
            targetDurUs: sDurUs,
            volume: voice ? 0 : 1,
            clip: {
              scale: { x: 1, y: 1 },
              rotation: 0,
              transform: { x: 0, y: 0 },
              flip: { vertical: false, horizontal: false },
              alpha: 1,
            },
            uniformScale: { on: true, value: 1 },
            extraRefs: [
              addSpeedRef(materials),
              addPlaceholderRef(materials),
              addCanvasRef(materials),
              addAnimationRef(materials),
              addChannelMapRef(materials),
              addVocalSepRef(materials),
            ],
            renderIndex: 0,
            trackRenderIndex: mainRenderIdx,
            enableVideoFields: true,
          })
        );
        targetCursorUs += sDurUs;
        visualElementCount++;
      }
    } else {
      mainSegments.push(
        makeBaseSegment({
          materialId: videoMatId,
          sourceStartUs: 0,
          sourceDurUs: totalDurationUs,
          targetStartUs: 0,
          targetDurUs: totalDurationUs,
          volume: voice ? 0 : 1,
          clip: {
            scale: { x: 1, y: 1 },
            rotation: 0,
            transform: { x: 0, y: 0 },
            flip: { vertical: false, horizontal: false },
            alpha: 1,
          },
          uniformScale: { on: true, value: 1 },
          extraRefs: [
            addSpeedRef(materials),
            addPlaceholderRef(materials),
            addCanvasRef(materials),
            addAnimationRef(materials),
            addChannelMapRef(materials),
            addVocalSepRef(materials),
          ],
          renderIndex: 0,
          trackRenderIndex: mainRenderIdx,
          enableVideoFields: true,
        })
      );
      visualElementCount++;
    }

    tracks.push({
      id: uuid(),
      type: 'video',
      flag: 0,
      attribute: 0,
      name: 'Main Video',
      is_default_name: false,
      segments: mainSegments,
    });
    visualTrackCount++;

    // Optional synced 2nd camera angle track (B-Cam muted, synced via clap/audio offsetSec!)
    if (secondaryVideo && fs.existsSync(path.resolve(secondaryVideo))) {
      const secProbe = await probeMedia(secondaryVideo);
      if (secProbe.video) {
        const secCopy = copyIntoResources(secondaryVideo, resourcesDir, `cam2${path.extname(secondaryVideo) || '.mp4'}`);
        totalMaterialSize += secCopy.sizeBytes;
        const secDurUs = toUs(secProbe.durationSec);
        const secMatId = uuid();
        materials.videos.push(
          makeVideoMaterial({
            id: secMatId,
            relResourcePath: secCopy.relResourcePath,
            fileName: secCopy.fileName,
            durationUs: secDurUs,
            width: secProbe.video.width,
            height: secProbe.video.height,
            hasAudio: Boolean(secProbe.audio),
            type: 'video',
          })
        );
        const secRenderIdx = nextTrackRenderIdx++;
        const secSegments = [];
        const spans = edlKeep && edlKeep.length > 0 ? edlKeep : [{ start: 0, end: durationSec }];
        let targetCursorUs = 0;
        spans.forEach((seg, idx) => {
          const cam2StartSec = Number(seg.start) + Number(secondaryOffsetSec || 0);
          const segDurSec = Number(seg.end) - Number(seg.start);
          const sDurUs = Math.max(80_000, toUs(segDurSec));
          // Alternate B-Cam on odd segments (or keep synced on Track V2 so editor can toggle visibility!)
          if (cam2StartSec >= 0 && cam2StartSec + segDurSec <= secProbe.durationSec + 0.15) {
            const segObj = makeBaseSegment({
              materialId: secMatId,
              sourceStartUs: toUs(cam2StartSec),
              sourceDurUs: Math.min(sDurUs, Math.max(80_000, secDurUs - toUs(cam2StartSec))),
              targetStartUs: targetCursorUs,
              targetDurUs: sDurUs,
              volume: 0, // Use clean primary mic audio on V1!
              clip: {
                scale: { x: 1, y: 1 },
                rotation: 0,
                transform: { x: 0, y: 0 },
                flip: { vertical: false, horizontal: false },
                alpha: idx % 2 === 1 ? 1 : 0, // Pre-cut B-cam angle switch on alternate sentences, adjustable in CapCut!
              },
              uniformScale: { on: true, value: 1 },
              extraRefs: [
                addSpeedRef(materials),
                addPlaceholderRef(materials),
                addCanvasRef(materials),
                addAnimationRef(materials),
                addChannelMapRef(materials),
                addVocalSepRef(materials),
              ],
              renderIndex: secRenderIdx,
              trackRenderIndex: secRenderIdx,
              enableVideoFields: true,
            });
            secSegments.push(segObj);
            visualElementCount++;
          }
          targetCursorUs += sDurUs;
        });
        if (secSegments.length > 0) {
          tracks.push({
            id: uuid(),
            type: 'video',
            flag: 0,
            attribute: 0,
            name: 'Angle_2_Synced',
            is_default_name: false,
            segments: secSegments,
          });
          visualTrackCount++;
        }
      }
    }
  }

  // Multi-layer visual tracks from layers.json (each PNG/video overlay becomes an independent clickable layer!)
  if (layerSpec && Array.isArray(layerSpec.visualTracks)) {
    for (let tIdx = 0; tIdx < layerSpec.visualTracks.length; tIdx++) {
      const vTrack = layerSpec.visualTracks[tIdx];
      const segments = [];
      const renderIdx = nextTrackRenderIdx++;

      for (let i = 0; i < (vTrack.items || []).length; i++) {
        const item = vTrack.items[i];
        const candidateRel = path.resolve(layersBaseDir, item.file);
        const srcAbs = fs.existsSync(candidateRel) ? candidateRel : path.resolve(item.file);
        if (!fs.existsSync(srcAbs)) throw new Error(`Layer asset not found: ${item.file}`);

        const ext = path.extname(srcAbs).toLowerCase();
        const isImage = /\.(png|jpg|jpeg|webp)$/i.test(ext);
        const safeName = `${item.id || `layer-${tIdx}-${i}`}${ext}`;
        const copied = copyIntoResources(srcAbs, resourcesDir, safeName);
        if (!coverSourcePath && tIdx === 0) coverSourcePath = copied.absDest;
        totalMaterialSize += copied.sizeBytes;

        let imgW = item.width;
        let imgH = item.height;
        let hasAudio = false;
        let srcDurUs = toUs(item.end - item.start);
        if (!imgW || !imgH || !isImage) {
          const p = await probeMedia(srcAbs);
          imgW = imgW || p.video?.width || width;
          imgH = imgH || p.video?.height || height;
          hasAudio = Boolean(p.audio);
          if (!isImage && p.durationSec > 0) srcDurUs = Math.min(srcDurUs, toUs(p.durationSec));
        }

        const matId = uuid();
        materials.videos.push(
          makeVideoMaterial({
            id: matId,
            relResourcePath: copied.relResourcePath,
            fileName: item.label || copied.fileName,
            durationUs: srcDurUs,
            width: imgW,
            height: imgH,
            hasAudio,
            type: isImage ? 'photo' : 'video',
          })
        );
        metaMaterials.push({
          ai_group_type: '',
          create_time: nowSec,
          duration: isImage ? 10800000000 : srcDurUs,
          enter_from: 0,
          extra_info: item.label || copied.fileName,
          file_Path: `${DRAFT_PLACEHOLDER}/${copied.relResourcePath}`,
          height: imgH,
          id: crypto.randomUUID(),
          import_time: nowSec,
          import_time_ms: nowUs,
          item_source: 1,
          material_color_tag: '',
          md5: '',
          metetype: isImage ? 'photo' : 'video',
          roughcut_time_range: { duration: toUs(item.end - item.start), start: 0 },
          sub_time_range: { duration: -1, start: -1 },
          type: 0,
          width: imgW,
        });

        const segStartUs = toUs(item.start);
        const segDurUs = Math.max(100_000, toUs(item.end - item.start));
        const cx = item.cx ?? width / 2;
        const cy = item.cy ?? height / 2;
        const baseScale = item.scale ?? (isImage ? exactPhotoScale(imgW, imgH, width, height) : 1);
        const transform = pxToCapCutTransform(cx, cy, width, height);

        segments.push(
          makeBaseSegment({
            materialId: matId,
            sourceStartUs: 0,
            sourceDurUs: segDurUs,
            targetStartUs: segStartUs,
            targetDurUs: segDurUs,
            volume: item.volume ?? (isImage ? 1 : 0),
            clip: {
              scale: { x: baseScale, y: baseScale },
              rotation: item.rotation || 0,
              transform,
              flip: { vertical: false, horizontal: false },
              alpha: item.alpha ?? 1,
            },
            uniformScale: { on: true, value: baseScale },
            extraRefs: [
              addSpeedRef(materials),
              addPlaceholderRef(materials),
              addCanvasRef(materials),
              addAnimationRef(materials),
              addChannelMapRef(materials),
              addVocalSepRef(materials),
            ],
            renderIndex: renderIdx,
            trackRenderIndex: renderIdx,
            enableVideoFields: true,
          })
        );
        visualElementCount++;
      }

      if (segments.length > 0) {
        tracks.push({
          id: uuid(),
          type: 'video',
          flag: 0,
          attribute: 0,
          name: vTrack.name || `Layer ${tIdx + 1}`,
          is_default_name: false,
          segments,
        });
        visualTrackCount++;
      }
    }
  }

  // --- NATIVE EDITABLE TEXT TRACKS FROM LAYERS.JSON (Headlines, Badges, Callouts) ---
  const fontPath = defaultWindowsFontPath();
  if (layerSpec && Array.isArray(layerSpec.textTracks)) {
    for (let tIdx = 0; tIdx < layerSpec.textTracks.length; tIdx++) {
      const tTrack = layerSpec.textTracks[tIdx];
      const textSegments = [];
      const renderIdx = nextTrackRenderIdx++;
      const groupId = `title_${Date.now()}_${tIdx}`;

      for (const item of tTrack.items || []) {
        const matId = uuid();
        const colorHex = item.color || '#FFFFFF';
        materials.texts.push(
          makeSubtitleTextMaterial({
            id: matId,
            text: item.text,
            groupId,
            fontPath: item.fontPath || fontPath,
            fontSize: item.fontSize || (isVertical ? 11 : 10),
            type: 'text',
            colorRgb: hexToRgb01(colorHex),
            colorHex,
            bgHex: item.bgColor || '',
            bgAlpha: item.bgColor ? (item.bgAlpha ?? 0.85) : 0,
            bgStyle: item.bgColor ? 1 : 0,
            alignment: item.alignment ?? 1,
            lineMaxWidth: item.lineMaxWidth ?? 0.82,
          })
        );
        const transform = pxToCapCutTransform(item.cx ?? width / 2, item.cy ?? height / 2, width, height);
        textSegments.push(
          makeBaseSegment({
            materialId: matId,
            sourceStartUs: 0,
            sourceDurUs: null,
            targetStartUs: toUs(item.start),
            targetDurUs: Math.max(200_000, toUs(item.end - item.start)),
            volume: 1,
            clip: {
              scale: { x: 1, y: 1 },
              rotation: 0,
              transform,
              flip: { vertical: false, horizontal: false },
              alpha: 1,
            },
            uniformScale: { on: true, value: 1 },
            extraRefs: [addAnimationRef(materials)],
            renderIndex: 14000 + tIdx,
            trackRenderIndex: renderIdx,
          })
        );
        titleCount++;
      }

      if (textSegments.length > 0) {
        tracks.push({
          id: uuid(),
          type: 'text',
          flag: 0,
          attribute: 0,
          name: tTrack.name || `Text ${tIdx + 1}`,
          is_default_name: false,
          segments: textSegments,
        });
      }
    }
  }

  // --- EDITABLE CAPCUT SUBTITLE TRACK (from SRT) ---
  let captionCount = 0;
  if (srt) {
    const absSrt = path.resolve(srt);
    if (!fs.existsSync(absSrt)) throw new Error(`SRT file not found: ${absSrt}`);
    copyIntoResources(absSrt, resourcesDir, 'captions.srt');
    const cues = parseSrt(fs.readFileSync(absSrt, 'utf8'));
    if (cues.length > 0) {
      const groupId = `vi-VN_${Date.now()}`;
      const textSegments = [];
      const subTrackRenderIdx = nextTrackRenderIdx++;
      for (const cue of cues) {
        const startUs = toUs(cue.start);
        const durUs = Math.max(200_000, toUs(cue.end - cue.start));
        const textMatId = uuid();
        materials.texts.push(
          makeSubtitleTextMaterial({
            id: textMatId,
            text: cue.text,
            groupId,
            fontPath,
            fontSize: isVertical ? 8 : 7,
          })
        );
        const animRef = addAnimationRef(materials);
        textSegments.push(
          makeBaseSegment({
            materialId: textMatId,
            sourceStartUs: 0,
            sourceDurUs: null,
            targetStartUs: startUs,
            targetDurUs: durUs,
            volume: 1,
            clip: {
              scale: { x: 1, y: 1 },
              rotation: 0,
              transform: { x: 0, y: isVertical ? -0.42 : -0.72 },
              flip: { vertical: false, horizontal: false },
              alpha: 1,
            },
            uniformScale: { on: true, value: 1 },
            extraRefs: [animRef],
            renderIndex: 14500,
            trackRenderIndex: subTrackRenderIdx,
          })
        );
      }
      captionCount = textSegments.length;
      tracks.push({
        id: uuid(),
        type: 'text',
        flag: 1,
        attribute: 0,
        name: 'Subtitles',
        is_default_name: false,
        segments: textSegments,
      });
    }
  }

  let audioTrackRenderIdx = nextTrackRenderIdx++;

  // --- CUSTOM MULTI-SEGMENT AUDIO TRACKS FROM LAYERS.JSON (e.g. per-scene voiceover stems!) ---
  let customAudioTrackCount = 0;
  if (layerSpec && Array.isArray(layerSpec.audioTracks)) {
    for (let aIdx = 0; aIdx < layerSpec.audioTracks.length; aIdx++) {
      const aTrack = layerSpec.audioTracks[aIdx];
      const aSegments = [];
      const curRenderIdx = audioTrackRenderIdx++;

      for (let i = 0; i < (aTrack.items || []).length; i++) {
        const item = aTrack.items[i];
        const candidateRel = path.resolve(layersBaseDir, item.file);
        const srcAbs = fs.existsSync(candidateRel) ? candidateRel : path.resolve(item.file);
        if (!fs.existsSync(srcAbs)) throw new Error(`Audio layer asset not found: ${item.file}`);

        const ext = path.extname(srcAbs) || '.wav';
        const safeName = `${item.id || `audio-${aIdx}-${i}`}${ext}`;
        const copied = copyIntoResources(srcAbs, resourcesDir, safeName);
        totalMaterialSize += copied.sizeBytes;

        const probe = await probeMedia(srcAbs);
        const rawDurUs = Math.max(80_000, toUs(probe.durationSec));
        const segDurUs = item.end > item.start ? Math.min(rawDurUs, Math.max(80_000, toUs(item.end - item.start))) : rawDurUs;
        const matId = uuid();

        materials.audios.push(
          makeAudioMaterial({
            id: matId,
            relResourcePath: copied.relResourcePath,
            fileName: item.label || copied.fileName,
            durationUs: rawDurUs,
            type: aTrack.audioType || 'extract_music',
          })
        );
        metaMaterials.push({
          ai_group_type: '',
          create_time: nowSec,
          duration: rawDurUs,
          enter_from: 0,
          extra_info: item.label || copied.fileName,
          file_Path: `${DRAFT_PLACEHOLDER}/${copied.relResourcePath}`,
          height: 0,
          id: crypto.randomUUID(),
          import_time: nowSec,
          import_time_ms: nowUs,
          item_source: 1,
          material_color_tag: '',
          md5: '',
          metetype: 'music',
          roughcut_time_range: { duration: rawDurUs, start: 0 },
          sub_time_range: { duration: -1, start: -1 },
          type: 0,
          width: 0,
        });

        const segRefs = [
          addSpeedRef(materials),
          addPlaceholderRef(materials),
          addChannelMapRef(materials),
          addVocalSepRef(materials),
        ];
        if ((item.fadeIn || 0) > 0 || (item.fadeOut || 0) > 0) {
          segRefs.push(addAudioFadeRef(materials, item.fadeIn || 0, item.fadeOut || 0));
        }

        aSegments.push(
          makeBaseSegment({
            materialId: matId,
            sourceStartUs: 0,
            sourceDurUs: segDurUs,
            targetStartUs: toUs(item.start || 0),
            targetDurUs: segDurUs,
            volume: Number(item.volume ?? 1.0),
            extraRefs: segRefs,
            renderIndex: 0,
            trackRenderIndex: curRenderIdx,
          })
        );
      }

      if (aSegments.length > 0) {
        customAudioTrackCount++;
        tracks.push({
          id: uuid(),
          type: 'audio',
          flag: 0,
          attribute: 0,
          name: aTrack.name || `Audio ${aIdx + 1}`,
          is_default_name: false,
          segments: aSegments,
        });
      }
    }
  }

  // --- TRACK 3: DEDICATED VOICEOVER AUDIO TRACK ---
  if (voice) {
    const voiceProbe = await probeMedia(voice);
    const voiceCopy = copyIntoResources(voice, resourcesDir, `voiceover${path.extname(voice) || '.wav'}`);
    totalMaterialSize += voiceCopy.sizeBytes;
    const voiceDurUs = Math.min(totalDurationUs, toUs(voiceProbe.durationSec));
    const voiceMatId = uuid();
    materials.audios.push(
      makeAudioMaterial({
        id: voiceMatId,
        relResourcePath: voiceCopy.relResourcePath,
        fileName: voiceCopy.fileName,
        durationUs: toUs(voiceProbe.durationSec),
        type: 'extract_music',
      })
    );
    metaMaterials.push({
      ai_group_type: '',
      create_time: nowSec,
      duration: toUs(voiceProbe.durationSec),
      enter_from: 0,
      extra_info: voiceCopy.fileName,
      file_Path: `${DRAFT_PLACEHOLDER}/${voiceCopy.relResourcePath}`,
      height: 0,
      id: crypto.randomUUID(),
      import_time: nowSec,
      import_time_ms: nowUs,
      item_source: 1,
      material_color_tag: '',
      md5: '',
      metetype: 'music',
      roughcut_time_range: { duration: toUs(voiceProbe.durationSec), start: 0 },
      sub_time_range: { duration: -1, start: -1 },
      type: 0,
      width: 0,
    });

    const voiceSeg = makeBaseSegment({
      materialId: voiceMatId,
      sourceStartUs: 0,
      sourceDurUs: voiceDurUs,
      targetStartUs: 0,
      targetDurUs: voiceDurUs,
      volume: 1.0,
      extraRefs: [addSpeedRef(materials), addPlaceholderRef(materials), addChannelMapRef(materials), addVocalSepRef(materials)],
      renderIndex: 0,
      trackRenderIndex: audioTrackRenderIdx++,
    });

    tracks.push({
      id: uuid(),
      type: 'audio',
      flag: 0,
      attribute: 0,
      name: 'Voiceover',
      is_default_name: false,
      segments: [voiceSeg],
    });
  }

  // --- TRACK 4: DEDICATED BGM AUDIO TRACK (with native CapCut fade-in & 1.5s fade-out!) ---
  if (bgm) {
    const bgmProbe = await probeMedia(bgm);
    const bgmCopy = copyIntoResources(bgm, resourcesDir, `bgm${path.extname(bgm) || '.wav'}`);
    totalMaterialSize += bgmCopy.sizeBytes;
    const bgmSrcDurUs = toUs(bgmProbe.durationSec);
    const bgmTargetUs = Math.min(totalDurationUs, bgmSrcDurUs);
    const bgmMatId = uuid();
    materials.audios.push(
      makeAudioMaterial({
        id: bgmMatId,
        relResourcePath: bgmCopy.relResourcePath,
        fileName: bgmCopy.fileName,
        durationUs: bgmSrcDurUs,
        type: 'music',
      })
    );
    metaMaterials.push({
      ai_group_type: '',
      create_time: nowSec,
      duration: bgmSrcDurUs,
      enter_from: 0,
      extra_info: bgmCopy.fileName,
      file_Path: `${DRAFT_PLACEHOLDER}/${bgmCopy.relResourcePath}`,
      height: 0,
      id: crypto.randomUUID(),
      import_time: nowSec,
      import_time_ms: nowUs,
      item_source: 1,
      material_color_tag: '',
      md5: '',
      metetype: 'music',
      roughcut_time_range: { duration: bgmSrcDurUs, start: 0 },
      sub_time_range: { duration: -1, start: -1 },
      type: 0,
      width: 0,
    });

    const bgmExtraRefs = [
      addSpeedRef(materials),
      addPlaceholderRef(materials),
      addChannelMapRef(materials),
      addVocalSepRef(materials),
    ];
    if (fadeIn > 0 || fadeOut > 0) {
      bgmExtraRefs.push(addAudioFadeRef(materials, fadeIn, fadeOut));
    }

    const bgmSeg = makeBaseSegment({
      materialId: bgmMatId,
      sourceStartUs: 0,
      sourceDurUs: bgmTargetUs,
      targetStartUs: 0,
      targetDurUs: bgmTargetUs,
      volume: Number(bgmVolume),
      extraRefs: bgmExtraRefs,
      renderIndex: 0,
      trackRenderIndex: audioTrackRenderIdx++,
    });

    tracks.push({
      id: uuid(),
      type: 'audio',
      flag: 0,
      attribute: 0,
      name: 'BGM',
      is_default_name: false,
      segments: [bgmSeg],
    });
  }

  // --- TRACK 5: TIMESTAMPED SFX CUES TRACK ---
  let sfxCount = 0;
  if (sfx) {
    const absSfx = path.resolve(sfx);
    if (!fs.existsSync(absSfx)) throw new Error(`SFX JSON not found: ${absSfx}`);
    const cues = JSON.parse(fs.readFileSync(absSfx, 'utf8'));
    if (Array.isArray(cues) && cues.length > 0) {
      const sfxSegments = [];
      const copiedBySrc = new Map();

      for (let i = 0; i < cues.length; i++) {
        const cue = cues[i];
        const candidateRel = path.resolve(path.dirname(absSfx), cue.file);
        const srcFile = fs.existsSync(candidateRel) ? candidateRel : path.resolve(cue.file);
        if (!fs.existsSync(srcFile)) continue;

        let info = copiedBySrc.get(srcFile);
        if (!info) {
          const probe = await probeMedia(srcFile);
          const copied = copyIntoResources(srcFile, resourcesDir, `sfx-${copiedBySrc.size + 1}${path.extname(srcFile) || '.wav'}`);
          totalMaterialSize += copied.sizeBytes;
          info = { copied, durUs: Math.max(80_000, toUs(probe.durationSec)) };
          copiedBySrc.set(srcFile, info);
        }

        const matId = uuid();
        materials.audios.push(
          makeAudioMaterial({
            id: matId,
            relResourcePath: info.copied.relResourcePath,
            fileName: cue.label || info.copied.fileName,
            durationUs: info.durUs,
            type: 'sound',
          })
        );

        sfxSegments.push(
          makeBaseSegment({
            materialId: matId,
            sourceStartUs: 0,
            sourceDurUs: info.durUs,
            targetStartUs: toUs(cue.at || 0),
            targetDurUs: info.durUs,
            volume: Number(cue.volume ?? 0.3),
            extraRefs: [addSpeedRef(materials), addPlaceholderRef(materials), addChannelMapRef(materials), addVocalSepRef(materials)],
            renderIndex: 0,
            trackRenderIndex: audioTrackRenderIdx,
          })
        );
      }

      if (sfxSegments.length > 0) {
        sfxCount = sfxSegments.length;
        tracks.push({
          id: uuid(),
          type: 'audio',
          flag: 0,
          attribute: 0,
          name: 'SFX',
          is_default_name: false,
          segments: sfxSegments,
        });
      }
    }
  }

  // Extract crisp cover thumbnail
  const coverPath = path.join(absOut, 'draft_cover.jpg');
  const explicitCover = layerSpec?.coverImage ? path.resolve(layersBaseDir, layerSpec.coverImage) : null;
  if (explicitCover && fs.existsSync(explicitCover)) {
    await runProcess('ffmpeg', ['-y', '-i', explicitCover, '-q:v', '3', coverPath]);
  } else if (coverSourcePath) {
    const isCoverImg = /\.(png|jpg|jpeg|webp)$/i.test(coverSourcePath);
    if (isCoverImg) {
      await runProcess('ffmpeg', ['-y', '-i', coverSourcePath, '-q:v', '3', coverPath]);
    } else {
      const coverTime = Math.min(2.0, Math.max(0.2, durationSec / 3));
      await runProcess('ffmpeg', ['-y', '-ss', coverTime.toFixed(2), '-i', coverSourcePath, '-frames:v', '1', '-q:v', '3', coverPath]);
    }
  }

  const draftContent = {
    id: draftId,
    version: 360000,
    new_version: '187.0.0',
    name: draftName,
    duration: totalDurationUs,
    create_time: nowSec,
    update_time: nowSec,
    fps,
    is_drop_frame_timecode: false,
    color_space: 0,
    config: {
      video_mute: false,
      record_audio_last_index: 1,
      extract_audio_last_index: 1,
      original_sound_last_index: 1,
      subtitle_recognition_id: '',
      subtitle_taskinfo: [],
      lyrics_recognition_id: '',
      lyrics_taskinfo: [],
      subtitle_sync: true,
      lyrics_sync: true,
      voice_change_sync: false,
      sticker_max_index: 1,
      adjust_max_index: 1,
      material_save_mode: 0,
      export_range: null,
      maintrack_adsorb: true,
      combination_max_index: 1,
      attachment_info: [],
      zoom_info_params: null,
      system_font_list: [],
      multi_language_mode: 'none',
      multi_language_main: 'none',
      multi_language_current: 'none',
      multi_language_list: [],
      subtitle_keywords_config: null,
      use_float_render: false,
      hdr_vivid: false,
    },
    canvas_config: {
      ratio: isVertical ? '9:16' : '16:9',
      width,
      height,
      background: null,
    },
    tracks,
    group_container: null,
    materials,
    keyframes: {
      videos: [],
      audios: [],
      texts: [],
      stickers: [],
      filters: [],
      adjusts: [],
      handwrites: [],
      effects: [],
    },
    keyframe_graph_list: [],
    platform: {
      os: process.platform === 'darwin' ? 'mac' : 'windows',
      os_version: os.release(),
      app_id: 359289,
      app_version: '9.5.0',
      app_source: 'cc',
      device_id: '',
      hard_disk_id: '',
      mac_address: '',
    },
    last_modified_platform: {
      os: process.platform === 'darwin' ? 'mac' : 'windows',
      os_version: os.release(),
      app_id: 359289,
      app_version: '9.5.0',
      app_source: 'cc',
      device_id: '',
      hard_disk_id: '',
      mac_address: '',
    },
    mutable_config: null,
    cover: null,
    retouch_cover: null,
    extra_info: { text_to_video: null, track_info: null, subtitle_fragment_info_list: [] },
    relationships: [],
    mixed_track_mode_on: false,
    render_index_track_mode_on: true,
    free_render_index_mode_on: false,
    static_cover_image_path: '',
    source: 'default',
    time_marks: null,
    path: '',
    lyrics_effects: [],
    uneven_animation_template_info: { composition: '', content: '', order: '', sub_template_info_list: [] },
    draft_type: 'video',
    smart_ads_info: { page_from: '', routine: '', draft_url: '' },
    function_assistant_info: {
      smart_rec_applied: false,
      fixed_rec_applied: false,
      auto_adjust: false,
      auto_adjust_segid_list: [],
      color_correction: false,
      color_correction_segid_list: [],
      enhance_quality: false,
      smooth_slow_motion: false,
      deflicker_segid_list: [],
      video_noise_segid_list: [],
      enhance_quality_segid_list: [],
      smart_segid_list: [],
      retouch: false,
      retouch_segid_list: [],
      enhande_voice: false,
      enhance_voice_segid_list: [],
      audio_noise_segid_list: [],
      auto_caption: false,
      auto_caption_segid_list: [],
      auto_caption_template_id: '',
      caption_opt: false,
      caption_opt_segid_list: [],
      eye_correction: false,
      eye_correction_segid_list: [],
      normalize_loudness: false,
      normalize_loudness_segid_list: [],
      normalize_loudness_audio_denoise_segid_list: [],
      auto_adjust_fixed: false,
      auto_adjust_fixed_value: 50,
      color_correction_fixed: false,
      color_correction_fixed_value: 50,
      normalize_loudness_fixed: false,
      enhande_voice_fixed: false,
      retouch_fixed: false,
      enhance_quality_fixed: false,
      smooth_slow_motion_fixed: false,
      fps: { num: 0, den: 1 },
    },
  };

  const makeDraftMeta = (foldPath, rootPath) => ({
    cloud_draft_cover: false,
    cloud_draft_sync: false,
    cloud_package_completed_time: '',
    draft_cloud_capcut_purchase_info: '',
    draft_cloud_last_action_download: false,
    draft_cloud_package_type: '',
    draft_cloud_purchase_info: '',
    draft_cloud_template_id: '',
    draft_cloud_tutorial_info: '',
    draft_cloud_videocut_purchase_info: '',
    draft_cover: 'draft_cover.jpg',
    draft_deeplink_url: '',
    draft_enterprise_info: {
      draft_enterprise_extra: '',
      draft_enterprise_id: '',
      draft_enterprise_name: '',
      enterprise_material: [],
    },
    draft_fold_path: foldPath.replace(/\\/g, '/'),
    draft_has_unfinished_aigc_video_effect: false,
    draft_id: draftId,
    draft_is_ae_produce: false,
    draft_is_ai_packaging_used: false,
    draft_is_ai_shorts: false,
    draft_is_ai_translate: false,
    draft_is_article_video_draft: false,
    draft_is_cloud_temp_draft: false,
    draft_is_from_deeplink: 'false',
    draft_is_infinite_canvas_draft: false,
    draft_is_invisible: false,
    draft_is_pippit_draft: false,
    draft_is_web_article_video: false,
    draft_materials: [{ type: 0, value: metaMaterials }],
    draft_materials_copied_info: [],
    draft_name: draftName,
    draft_need_rename_folder: false,
    draft_new_version: '',
    draft_removable_storage_device: '',
    draft_root_path: rootPath,
    draft_segment_extra_info: [],
    draft_timeline_materials_size_: totalMaterialSize,
    draft_type: '',
    draft_web_article_video_enter_from: '',
    pippit_avatar_url: '',
    pippit_extra_info: '',
    pippit_id: '',
    pippit_user_name: '',
    tm_draft_cloud_completed: '',
    tm_draft_cloud_entry_id: -1,
    tm_draft_cloud_modified: 0,
    tm_draft_cloud_parent_entry_id: -1,
    tm_draft_cloud_space_id: -1,
    tm_draft_cloud_user_id: -1,
    tm_draft_create: nowUs,
    tm_draft_modified: nowUs,
    tm_draft_removed: 0,
    tm_duration: totalDurationUs,
  });

  // Write portable project files
  fs.writeFileSync(path.join(absOut, 'draft_content.json'), JSON.stringify(draftContent), 'utf8');
  fs.writeFileSync(
    path.join(absOut, 'draft_meta_info.json'),
    JSON.stringify(makeDraftMeta(absOut, path.dirname(absOut))),
    'utf8'
  );
  fs.writeFileSync(
    path.join(absOut, 'draft_settings'),
    `[General]\ndraft_create_time=${nowSec}\ndraft_last_edit_time=${nowSec}\nreal_edit_seconds=1\nreal_edit_keys=1\ntimeline_use_split_scene=true\n`,
    'utf8'
  );
  fs.writeFileSync(path.join(absOut, 'draft_virtual_store.json'), JSON.stringify({ draft_materials: [], draft_virtual_store: [] }), 'utf8');
  fs.writeFileSync(path.join(absOut, 'draft_agency_config.json'), JSON.stringify({}), 'utf8');
  fs.writeFileSync(path.join(absOut, 'draft_biz_config.json'), JSON.stringify({}), 'utf8');
  fs.writeFileSync(path.join(absOut, 'attachment_pc_common.json'), JSON.stringify({}), 'utf8');
  fs.writeFileSync(
    path.join(absOut, 'HOW-TO-OPEN-IN-CAPCUT.txt'),
    [
      `CapCut Desktop Project: ${draftName}`,
      '',
      'Windows (KHUYÊN DÙNG — 1 CLICK AN TOÀN):',
      '  1. Tắt hẳn CapCut Desktop nếu đang mở.',
      '  2. Double-click file MO-TRONG-CAPCUT.bat ngay trong thư mục này.',
      '     (Tự động backup bản cũ, xóa cache Timelines cũ của CapCut v9+, chuẩn hóa font & đăng ký lên đầu trang chủ CapCut!)',
      '  3. Mở lại CapCut Desktop -> dự án nằm ngay vị trí đầu tiên.',
      '',
      'macOS / CLI đa máy:',
      '  1. Tắt hẳn CapCut Desktop.',
      '  2. Chạy: node ~/.heybay-video-kit/scripts/video-kit.mjs install-capcut "<đường-dẫn-thư-mục-này>"',
      '     (Hoặc copy thư mục này vào ~/Movies/CapCut/User Data/Projects/com.lveditor.draft/)',
      '  3. Mở lại CapCut Desktop -> mở dự án.',
      '',
      'Included editable tracks:',
      `  - Visual tracks: ${visualTrackCount} tracks (${visualElementCount} editable clips/overlays at ${width}x${height} @ ${fps}fps)`,
      `  - Native editable CapCut titles/badges: ${titleCount} clips`,
      `  - Native editable CapCut subtitles: ${captionCount} cues (also saved as Resources/captions.srt)`,
      `  - Voiceover audio track: ${voice ? 'Yes' : 'No (using video audio)'}`,
      `  - BGM audio track: ${bgm ? `Yes (vol=${bgmVolume}, fadeIn=${fadeIn}s, fadeOut=${fadeOut}s)` : 'No'}`,
      `  - SFX track: ${sfxCount} cues`,
    ].join('\n') + '\n',
    'utf8'
  );

  writePortableCapCutInstaller(absOut, draftName);

  let installedPath = null;
  let backupDir = null;
  let rootMetaPath = null;
  if (installCapCut) {
    if (!allowCapCutOpen && isCapCutRunning()) {
      throw new Error(
        `CapCut Desktop đang mở! Hãy tắt ứng dụng CapCut trước khi ghi dự án vào Drafts để tránh xung đột ghi đè file (hoặc truyền --allow-capcut-open). Bản dự án độc lập vẫn đã được lưu an toàn tại: ${absOut}`
      );
    }
    const inst = installPortableCapCutProject(absOut, { allowCapCutOpen, capcutDraftRoot });
    installedPath = inst.installedCapCutDir;
    backupDir = inst.backupDir;
    rootMetaPath = inst.rootMetaPath;
  }

  return {
    ok: true,
    draftName,
    draftId,
    projectDir: absOut,
    installedCapCutDir: installedPath,
    backupDir,
    rootMetaPath,
    canvas: { width, height, fps, ratio: isVertical ? '9:16' : '16:9' },
    durationSec,
    tracks: {
      videoTracks: visualTrackCount,
      video: visualElementCount,
      titles: titleCount,
      subtitles: captionCount,
      voiceover: Boolean(voice) || customAudioTrackCount > 0,
      audioTracks: customAudioTrackCount + (voice ? 1 : 0) + (bgm ? 1 : 0) + (sfxCount > 0 ? 1 : 0),
      bgm: Boolean(bgm),
      sfx: sfxCount,
    },
    files: {
      draftContent: path.join(absOut, 'draft_content.json'),
      draftMeta: path.join(absOut, 'draft_meta_info.json'),
      cover: coverPath,
      resourcesDir,
    },
  };
}
