#!/usr/bin/env node
/**
 * Đóng gói tách biệt tuyệt đối bộ công cụ làm video cho từng công ty (`heybay` vs `heysoft`):
 *   npm run pack:sales                        -> đóng gói cả 2 bộ riêng biệt (heybay + heysoft)
 *   npm run pack:sales -- --company heysoft   -> chỉ đóng gói dist/heysoft-sales-video-kit.zip
 *   npm run pack:sales -- --company heybay    -> chỉ đóng gói dist/heybay-sales-video-kit.zip
 *
 * Cơ chế cách ly (R020):
 *   - Gói của HeySoft KHÔNG chứa thư mục companies/heybay hay video mẫu của HeyBay, cài riêng vào Documents\Video-Sale-HeySoft.
 *   - Gói của HeyBay KHÔNG chứa thư mục companies/heysoft hay video mẫu của HeySoft, cài riêng vào Documents\Video-Sale-HeyBay.
 *   - Mọi video mẫu trong STYLE MẪU bắt buộc vượt qua kiểm định chất lượng (30fps / yuv420p / âm thanh chuẩn) trước khi đóng gói.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { REPO_ROOT } from './lib/media.mjs';
import { syncAll } from './sync-agents.mjs';
import { auditMp4Quality } from '../skills/sales-video-pipeline/companies/heysoft/scripts/heysoft-editorial.mjs';

const COMPANY_CONFIGS = {
  heybay: {
    id: 'heybay',
    kitSlug: 'heybay-sales-video-kit',
    displayName: 'HeyBay Sales Video Kit (Đại Lý Vé Máy Bay)',
    workspaceFolderName: 'Video-Sale-HeyBay',
    toolkitDirName: '.heybay-video-kit',
    wsTemplateRel: 'templates/sales-workspace',
    otherCompanies: ['heysoft'],
    docTruocTitle: 'BỘ LÀM VIDEO BÁN HÀNG HEYBAY - ĐỌC TRƯỚC',
    docTruocStyles: '1. Tiểu phẩm tin nhắn, 2. Đúng hay Sai',
    docTruocRuleLine: 'Không nói giá vé cụ thể trong video; dùng "nhắn để báo giá hôm nay".',
  },
  heysoft: {
    id: 'heysoft',
    kitSlug: 'heysoft-sales-video-kit',
    displayName: 'HEYSOFT ERP & Fanpage Video Kit (Phần Mềm Quản Trị & Odoo ERP)',
    workspaceFolderName: 'Video-Sale-HeySoft',
    toolkitDirName: '.heysoft-video-kit',
    wsTemplateRel: 'templates/sales-workspace-heysoft',
    otherCompanies: ['heybay'],
    docTruocTitle: 'BỘ LÀM VIDEO FANPAGE & BÁN HÀNG HEYSOFT - ĐỌC TRƯỚC',
    docTruocStyles: '1. Editorial Chuyên Gia ERP, 2. Editorial Đồ Họa Fanpage (dựng thẳng từ dữ liệu chữ Sale)',
    docTruocRuleLine: 'Không tự bịa mức giá VND; kiểm định chất lượng QA 100% trước khi xuất vào SẢN PHẨM.',
  },
};

function parseCompanyArg(argv) {
  const idx = argv.indexOf('--company');
  const val = idx >= 0 && argv[idx + 1] ? argv[idx + 1].toLowerCase() : 'all';
  if (val === 'all') return ['heybay', 'heysoft'];
  if (!COMPANY_CONFIGS[val]) {
    throw new Error(`--company chỉ nhận "heybay", "heysoft" hoặc "all" (nhận "${val}").`);
  }
  return [val];
}

function copyDir(src, dest, { exclude = [] } = {}) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (exclude.includes(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d, { exclude });
    else fs.copyFileSync(s, d);
  }
}

const allowPlaceholders = process.argv.includes('--allow-placeholders');
const targets = parseCompanyArg(process.argv.slice(2));

// 0. Sync all adapters & plugins first so dist/ always carries zero-drift rules & skills!
syncAll({ checkOnly: false });

const builtKits = [];

for (const companyId of targets) {
  const cfg = COMPANY_CONFIGS[companyId];
  const OUT_DIR = path.join(REPO_ROOT, 'dist', cfg.kitSlug);
  const ZIP_PATH = path.join(REPO_ROOT, 'dist', `${cfg.kitSlug}.zip`);

  // 1. Validate company profile markdowns
  const companyDir = path.join(REPO_ROOT, 'skills', 'sales-video-pipeline', 'companies', cfg.id, 'company');
  if (!fs.existsSync(companyDir)) {
    throw new Error(`Không tìm thấy hồ sơ công ty tại ${companyDir}`);
  }
  const unfilled = fs
    .readdirSync(companyDir)
    .filter((f) => f.endsWith('.md'))
    .filter((f) => /\{\{[^}]+\}\}/.test(fs.readFileSync(path.join(companyDir, f), 'utf8')));
  if (unfilled.length && !allowPlaceholders) {
    console.error(`[DỪNG] Hồ sơ ${cfg.id} còn chỗ chưa điền ({{...}}): ${unfilled.join(', ')}`);
    process.exit(1);
  }

  // 1B. Pre-pack Video Quality Audit on STYLE MẪU demo videos for HEYSOFT
  const demoDir = path.join(REPO_ROOT, cfg.wsTemplateRel, 'STYLE MẪU');
  const demoMp4s = fs.existsSync(demoDir) ? fs.readdirSync(demoDir).filter((f) => f.endsWith('.mp4')) : [];
  if (!demoMp4s.length) {
    throw new Error(`[DỪNG] Thư mục ${cfg.wsTemplateRel}/STYLE MẪU chưa có video demo chuẩn (.mp4)!`);
  }
  for (const mp4 of demoMp4s) {
    const qa = auditMp4Quality(path.join(demoDir, mp4));
    if (!qa.ok) {
      const failed = qa.checks.filter((c) => !c.pass).map((c) => `${c.name}(${c.detail})`).join(', ');
      throw new Error(`[CHẶN ĐÓNG GÓI ${cfg.id.toUpperCase()}] Video mẫu "${mp4}" chưa đạt chuẩn QA: ${failed}`);
    }
  }

  // 2. Clean & build isolated portable kit directory
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.rmSync(ZIP_PATH, { force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  copyDir(path.join(REPO_ROOT, 'skills'), path.join(OUT_DIR, 'skills'));
  copyDir(path.join(REPO_ROOT, 'plugins', 'ai-video-editor'), path.join(OUT_DIR, 'plugins', 'ai-video-editor'));
  copyDir(path.join(REPO_ROOT, 'mcp'), path.join(OUT_DIR, 'plugins', 'ai-video-editor', 'mcp'));

  // STRICT ISOLATION: Strip other companies' profiles & styles from both skills/ and plugins/ inside this company's kit!
  for (const other of cfg.otherCompanies) {
    fs.rmSync(path.join(OUT_DIR, 'skills', 'sales-video-pipeline', 'companies', other), { recursive: true, force: true });
    fs.rmSync(path.join(OUT_DIR, 'plugins', 'ai-video-editor', 'skills', 'sales-video-pipeline', 'companies', other), { recursive: true, force: true });
  }

  // Portable CLI + CapCut Transfer + MCP Toolkit
  const toolkitDir = path.join(OUT_DIR, 'toolkit');
  copyDir(path.join(REPO_ROOT, 'scripts'), path.join(toolkitDir, 'scripts'));
  copyDir(path.join(REPO_ROOT, 'mcp'), path.join(toolkitDir, 'mcp'));
  copyDir(path.join(REPO_ROOT, 'studio'), path.join(toolkitDir, 'studio'), { exclude: ['projects'] });
  copyDir(path.join(REPO_ROOT, 'rules'), path.join(toolkitDir, 'rules'));
  fs.copyFileSync(path.join(REPO_ROOT, 'package.json'), path.join(toolkitDir, 'package.json'));

  // 3-Folder Company-Isolated Sales Workspace
  const wsDest = path.join(OUT_DIR, 'workspace');
  copyDir(path.join(REPO_ROOT, cfg.wsTemplateRel), wsDest);
  fs.writeFileSync(path.join(wsDest, 'CONG-TY.txt'), `${cfg.id}\n`, 'utf8');

  const qualityAndLearned = ['rules/quality-standards.md', 'rules/learned-rules.md']
    .map((f) => fs.readFileSync(path.join(REPO_ROOT, f), 'utf8').trim())
    .join('\n\n---\n\n');
  const baseWsMd = fs.readFileSync(path.join(wsDest, 'CLAUDE.md'), 'utf8').trim();
  const fullWsInstructions = `${baseWsMd}\n\n---\n\n${qualityAndLearned}\n`;
  for (const fn of ['CLAUDE.md', 'AGENTS.md', 'GEMINI.md']) {
    fs.writeFileSync(path.join(wsDest, fn), fullWsInstructions, 'utf8');
  }

  // Installer scripts + KIT-META.json + tailored DOC-TRUOC.txt
  fs.writeFileSync(
    path.join(OUT_DIR, 'KIT-META.json'),
    JSON.stringify(
      {
        company: cfg.id,
        displayName: cfg.displayName,
        workspaceFolderName: cfg.workspaceFolderName,
        toolkitDirName: cfg.toolkitDirName,
      },
      null,
      2
    ) + '\n',
    'utf8'
  );
  for (const f of ['CAI-DAT.bat', 'install-sales-kit.ps1', 'install-sales-kit.sh']) {
    fs.copyFileSync(path.join(REPO_ROOT, 'scripts', 'sales-kit', f), path.join(OUT_DIR, f));
  }
  fs.copyFileSync(path.join(REPO_ROOT, 'docs', 'SALES-PLAYBOOK.md'), path.join(OUT_DIR, 'HUONG-DAN-SALE.md'));

  const docTruoc = `${cfg.docTruocTitle}
==========================================================

CÀI ĐẶT (chỉ làm 1 lần, tách biệt hoàn toàn theo công ty)
  1. Giải nén file zip này (chuột phải > Extract All).
  2. Bấm đúp CAI-DAT.bat (Windows) hoặc chạy install-sales-kit.sh (macOS).
  3. Mở Antigravity / Claude Desktop (tab Code) / Cursor -> chọn thư mục:
     Documents\\${cfg.workspaceFolderName}
     (Thư mục này đã có sẵn CONG-TY.txt = ${cfg.id}, tuyệt đối không lẫn với công ty khác!)

CÁCH DÙNG NHANH CHO SALE / FANPAGE
  1. Xem video mẫu trong STYLE MẪU, gõ /chon-style để chọn style:
     (${cfg.docTruocStyles})
  2. Gõ /lam-video rồi dán dữ liệu/chủ đề của Sale (hoặc bỏ clip vào SOURCE).
  3. Xem BẢN XEM TRƯỚC (PREVIEW.md + bảng ảnh phân cảnh) -> gõ "Duyệt, render".
  4. Hệ thống tự động kiểm định chất lượng hình ảnh & âm thanh (QA-REPORT.md đạt PASS)
     trước khi xuất video hoàn chỉnh + dự án CapCut vào SẢN PHẨM\\<tên-video>.

QUY TẮC BẮT BUỘC
  - ${cfg.docTruocRuleLine}
  - Không đọc số điện thoại thành tiếng trong lời đọc; hiển thị trên viên Zalo 0365 036 006.
  - Khi cần mở trên CapCut PC: tắt CapCut -> bấm đúp MO-TRONG-CAPCUT.bat trong thư mục CapCut.
`;
  fs.writeFileSync(path.join(OUT_DIR, 'DOC-TRUOC.txt'), docTruoc, 'utf8');

  // Create UTF-8 .zip archive preserving Vietnamese folder names
  let zipMeta = {};
  if (process.platform === 'win32') {
    const ps = [
      '$ErrorActionPreference = "Stop"',
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      'if (Test-Path -LiteralPath $env:PACK_DST) { Remove-Item -LiteralPath $env:PACK_DST -Force }',
      '[IO.Compression.ZipFile]::CreateFromDirectory($env:PACK_SRC, $env:PACK_DST, [IO.Compression.CompressionLevel]::Optimal, $true, [Text.Encoding]::UTF8)',
      '$arc = [IO.Compression.ZipFile]::Open($env:PACK_DST, [IO.Compression.ZipArchiveMode]::Read, [Text.Encoding]::UTF8)',
      '$n = $arc.Entries.Count; $arc.Dispose(); Write-Output $n',
    ].join('; ');
    const raw = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], {
      env: { ...process.env, PACK_SRC: OUT_DIR, PACK_DST: ZIP_PATH },
      encoding: 'utf8',
    });
    zipMeta = { entries: Number(raw.trim()), utf8: true };
  } else {
    execFileSync('zip', ['-rq', ZIP_PATH, path.basename(OUT_DIR)], { cwd: path.dirname(OUT_DIR) });
    zipMeta = { utf8: true };
  }

  builtKits.push({
    company: cfg.id,
    workspaceFolderName: cfg.workspaceFolderName,
    outDir: OUT_DIR,
    zipPath: ZIP_PATH,
    sizeMb: Number((fs.statSync(ZIP_PATH).size / (1024 * 1024)).toFixed(2)),
    demoVideos: demoMp4s,
    zipMeta,
  });
}

console.log(JSON.stringify({ ok: true, kits: builtKits }, null, 2));
