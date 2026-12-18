#!/usr/bin/env node
/**
 * Đóng gói trọn bộ AI Video Editor VPS Kit (Web Studio/Portal + REST API + MCP + CLI
 * + bộ skill edit cách ly tuyệt đối HEYSOFT & HeyBay chuẩn R020):
 *
 *   npm run pack:vps                      -> tạo dist/ai-video-vps-kit/ + .tar.gz + .zip
 *   npm run pack:vps -- --with-sales-kits -> tự build & nhúng thêm 2 bộ Sales Kit (.zip) để VPS phục vụ tải về
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findExecutable, REPO_ROOT } from './lib/media.mjs';
import { syncAll } from './sync-agents.mjs';
import { auditMp4Quality } from '../skills/sales-video-pipeline/companies/heysoft/scripts/heysoft-editorial.mjs';

const LF_EXTENSIONS = new Set(['.sh', '.service', '.conf', '.example', '.yml', '.yaml', '.mjs', '.js', '.json', '.md', '.txt']);
const LF_NAMES = new Set(['Dockerfile', '.dockerignore', '.env.vps.example']);

function shouldNormalizeLf(filePath) {
  const base = path.basename(filePath);
  if (LF_NAMES.has(base)) return true;
  if (base.endsWith('.bat')) return false;
  return LF_EXTENSIONS.has(path.extname(base).toLowerCase());
}

function copyFileNormalized(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (shouldNormalizeLf(src)) {
    const raw = fs.readFileSync(src, 'utf8').replace(/\r\n/g, '\n');
    fs.writeFileSync(dest, raw, 'utf8');
  } else {
    fs.copyFileSync(src, dest);
  }
}

function copyTree(src, dest, { exclude = [] } = {}) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (exclude.includes(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyTree(s, d, { exclude });
    else copyFileNormalized(s, d);
  }
}

const withSalesKits = process.argv.includes('--with-sales-kits');
const skipDemoQa = process.argv.includes('--skip-demo-qa');

// 1. Sync all multi-AI adapters & plugins first (zero-drift guarantee)
syncAll({ checkOnly: false });

// 2. Verify BOTH companies exist, have filled profiles, and pass QA on approved STYLE MẪU demo videos
const companyQa = {};
const companyChecks = [
  { id: 'heysoft', wsTemplate: 'templates/sales-workspace-heysoft' },
  { id: 'heybay', wsTemplate: 'templates/sales-workspace' },
];

for (const c of companyChecks) {
  const compDir = path.join(REPO_ROOT, 'skills', 'sales-video-pipeline', 'companies', c.id, 'company');
  if (!fs.existsSync(compDir)) {
    throw new Error(`[DỪNG] Thiếu hồ sơ công ty ${c.id} tại ${compDir}`);
  }
  const demoDir = path.join(REPO_ROOT, c.wsTemplate, 'STYLE MẪU');
  const demos = fs.existsSync(demoDir) ? fs.readdirSync(demoDir).filter((f) => f.endsWith('.mp4')).sort() : [];
  if (!demos.length) {
    throw new Error(`[DỪNG] Thiếu video demo mẫu (.mp4) tại ${demoDir}`);
  }
  const qaRows = [];
  for (const mp4 of demos) {
    if (!skipDemoQa) {
      const qa = auditMp4Quality(path.join(demoDir, mp4));
      if (!qa.ok) {
        const failed = qa.checks.filter((x) => !x.pass).map((x) => `${x.name}(${x.detail})`).join(', ');
        throw new Error(`[CHẶN ĐÓNG GÓI VPS] Video mẫu ${c.id} "${mp4}" trượt QA: ${failed}`);
      }
      qaRows.push({ file: mp4, ok: true, durationSec: qa.metrics?.durationSec, fps: qa.metrics?.fps, lufs: qa.metrics?.lufs });
    } else {
      qaRows.push({ file: mp4, ok: true, skipped: true });
    }
  }
  companyQa[c.id] = qaRows;
}

if (withSalesKits) {
  execFileSync(process.execPath, [path.join(REPO_ROOT, 'scripts', 'pack-sales-kit.mjs')], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
  });
}

// 3. Assemble portable VPS bundle in dist/ai-video-vps-kit/
const BUNDLE_NAME = 'ai-video-vps-kit';
const OUT_DIR = path.join(REPO_ROOT, 'dist', BUNDLE_NAME);
const TAR_PATH = path.join(REPO_ROOT, 'dist', `${BUNDLE_NAME}.tar.gz`);
const ZIP_PATH = path.join(REPO_ROOT, 'dist', `${BUNDLE_NAME}.zip`);

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.rmSync(TAR_PATH, { force: true });
fs.rmSync(ZIP_PATH, { force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const rootFiles = [
  'package.json',
  'Dockerfile',
  'docker-compose.yml',
  '.dockerignore',
  '.gitattributes',
  'AGENTS.md',
  'CLAUDE.md',
  'GEMINI.md',
  'LICENSE',
  'README.md',
];
for (const rf of rootFiles) {
  const src = path.join(REPO_ROOT, rf);
  if (fs.existsSync(src)) copyFileNormalized(src, path.join(OUT_DIR, rf));
}

copyTree(path.join(REPO_ROOT, 'rules'), path.join(OUT_DIR, 'rules'));
copyTree(path.join(REPO_ROOT, 'skills'), path.join(OUT_DIR, 'skills'));
copyTree(path.join(REPO_ROOT, 'plugins', 'ai-video-editor'), path.join(OUT_DIR, 'plugins', 'ai-video-editor'));
copyTree(path.join(REPO_ROOT, 'mcp'), path.join(OUT_DIR, 'mcp'));
copyTree(path.join(REPO_ROOT, 'scripts'), path.join(OUT_DIR, 'scripts'));
copyTree(path.join(REPO_ROOT, 'studio'), path.join(OUT_DIR, 'studio'), { exclude: ['projects', '.studio-config.json'] });
copyTree(path.join(REPO_ROOT, 'templates', 'sales-workspace'), path.join(OUT_DIR, 'templates', 'sales-workspace'));
copyTree(path.join(REPO_ROOT, 'templates', 'sales-workspace-heysoft'), path.join(OUT_DIR, 'templates', 'sales-workspace-heysoft'));
copyTree(path.join(REPO_ROOT, 'vps'), path.join(OUT_DIR, 'vps'));

// Copy relevant docs into VPS bundle
for (const doc of ['VPS-DEPLOY.md', 'ADMIN-ROLLOUT.md', 'SALES-PLAYBOOK.md']) {
  const s = path.join(REPO_ROOT, 'docs', doc);
  if (fs.existsSync(s)) copyFileNormalized(s, path.join(OUT_DIR, 'docs', doc));
}

// Optionally embed desktop Sales Kits (.zip) so VPS can serve /api/kits/{heysoft,heybay}/download
const embeddedKits = [];
if (withSalesKits) {
  fs.mkdirSync(path.join(OUT_DIR, 'dist'), { recursive: true });
  for (const zipName of ['heysoft-sales-video-kit.zip', 'heybay-sales-video-kit.zip']) {
    const zSrc = path.join(REPO_ROOT, 'dist', zipName);
    if (fs.existsSync(zSrc)) {
      fs.copyFileSync(zSrc, path.join(OUT_DIR, 'dist', zipName));
      embeddedKits.push(zipName);
    }
  }
}

const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
const manifest = {
  bundle: BUNDLE_NAME,
  version: pkgJson.version || '1.0.0',
  builtAt: new Date().toISOString(),
  isolationRule: 'R020',
  companies: ['heysoft', 'heybay'],
  endpoints: {
    health: '/api/health',
    portalAll: '/portal',
    portalHeySoft: '/heysoft',
    portalHeyBay: '/heybay',
    studioAdmin: '/',
    apiCompanies: '/api/companies',
  },
  demoQa: companyQa,
  embeddedSalesKits: embeddedKits,
};
fs.writeFileSync(path.join(OUT_DIR, 'VPS-MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

const quickDeployTxt = `AI VIDEO EDITOR VPS KIT — HƯỚNG DẪN TRIỂN KHAI NHANH (HEYSOFT + HeyBay R020)
=============================================================================

1. Tải gói lên VPS Linux (Ubuntu 22.04/24.04 hoặc Debian 12):
   scp ai-video-vps-kit.tar.gz root@<IP-VPS>:/root/

2. Giải nén & cài đặt 1 lệnh trên VPS:
   tar -xzf ai-video-vps-kit.tar.gz
   cd ai-video-vps-kit

   # Cách A (Khuyên dùng — Docker Compose, tự cài Docker nếu chưa có):
   sudo bash vps/install-vps.sh --docker

   # Cách B (Cài trực tiếp lên Ubuntu/Debian + systemd + cài skill cho Claude/Antigravity):
   sudo bash vps/install-vps.sh --native

   (Thêm cờ --public nếu muốn mở trực tiếp port 3456 thay vì chạy sau Nginx)

3. Truy cập sau khi cài xong:
   - Portal riêng HEYSOFT: http://<IP-hoặc-domain>:3456/heysoft  (dùng HEYSOFT_ACCESS_TOKEN)
   - Portal riêng HeyBay:  http://<IP-hoặc-domain>:3456/heybay   (dùng HEYBAY_ACCESS_TOKEN)
   - Portal tổng & Studio: http://<IP-hoặc-domain>:3456/portal   (dùng STUDIO_ACCESS_TOKEN)

4. Dùng AI Agent / CLI trực tiếp trên VPS:
   - Không gian HEYSOFT: /opt/video-kit/data/workspaces/heysoft (hoặc /var/lib/ai-video-kit/workspaces/heysoft)
   - Không gian HeyBay:  /opt/video-kit/data/workspaces/heybay  (hoặc /var/lib/ai-video-kit/workspaces/heybay)
   - Lệnh nhanh: vps-cli doctor | vps-cli heysoft ... | vps-cli heybay ... | vps-cli mcp

Xem hướng dẫn Nginx HTTPS, n8n webhook và bảo mật chi tiết tại: docs/VPS-DEPLOY.md
`;
fs.writeFileSync(path.join(OUT_DIR, 'DEPLOY-NHANH.txt'), quickDeployTxt.replace(/\r\n/g, '\n'), 'utf8');

// 4. Create Linux-friendly .tar.gz archive (UTF-8, preserves paths cleanly for `scp` -> Linux VPS)
const tarBin = findExecutable('tar');
let tarInfo = null;
if (tarBin) {
  // Chạy tar NGAY TRONG dist/ với đường dẫn tương đối: GNU tar của Git Bash hiểu "D:\..." là máy chủ từ xa ("Cannot connect to D:").
  execFileSync(tarBin, ['-czf', path.basename(TAR_PATH), BUNDLE_NAME], { stdio: 'inherit', cwd: path.dirname(OUT_DIR) });
  tarInfo = {
    path: TAR_PATH,
    sizeMb: Number((fs.statSync(TAR_PATH).size / (1024 * 1024)).toFixed(2)),
  };
}

// 5. Create UTF-8 .zip archive as well
let zipInfo = null;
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
  zipInfo = {
    path: ZIP_PATH,
    entries: Number(raw.trim()),
    utf8: true,
    sizeMb: Number((fs.statSync(ZIP_PATH).size / (1024 * 1024)).toFixed(2)),
  };
} else {
  execFileSync('zip', ['-rq', ZIP_PATH, BUNDLE_NAME], { cwd: path.dirname(OUT_DIR) });
  zipInfo = {
    path: ZIP_PATH,
    utf8: true,
    sizeMb: Number((fs.statSync(ZIP_PATH).size / (1024 * 1024)).toFixed(2)),
  };
}

console.log(
  JSON.stringify(
    {
      ok: true,
      bundle: BUNDLE_NAME,
      outDir: OUT_DIR,
      tarGz: tarInfo,
      zip: zipInfo,
      companies: manifest.companies,
      demoQa: companyQa,
      embeddedSalesKits: embeddedKits,
    },
    null,
    2
  )
);
