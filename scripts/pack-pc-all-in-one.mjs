#!/usr/bin/env node
/**
 * Đóng gói trọn bộ ALL-IN-ONE cho PC Windows 16GB RAM (đường dẫn nội bộ ngắn chống lỗi 260 ký tự Windows!):
 *   ETHAN-PC-KIT/
 *     ├── 01-CAI-DAT-WINDOWS.bat
 *     ├── 02-CAI-DAT-WSL2-RUST-TOOLS.bat
 *     ├── MO-VIDEO-STUDIO-PORTAL.bat / MO-ACC-MANAGER.bat / MO-ALL-IN-SCRAPER.bat / MO-AI-POOL.bat / MO-TAT-CA-TOOL-WSL2.bat
 *     ├── DOC-TRUOC-SETUP-WINDOWS-16GB.txt
 *     ├── setup/ (setup-windows.ps1, setup-wsl2-ubuntu.sh)
 *     ├── video-kit/   (AI Video Studio 30/11 + Skill Edit HEYSOFT & HeyBay cách ly R020 + STYLE MẪU QA)
 *     ├── sales-kits/  (heysoft-sales-video-kit.zip + heybay-sales-video-kit.zip)
 *     ├── vps-backup/  (vps-full-backup-20261130.tar.gz — toàn bộ tool + data + 6 FB profile + Rust src từ VPS)
 *     └── win-tools/   (acc-manager, all-in-scraper, ai-pool, fb-crawler-ext, Python SEO tools, vps-configs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findExecutable, REPO_ROOT } from './lib/media.mjs';
import { syncAll } from './sync-agents.mjs';

const STAMP = '20261130';
const ROOT_FOLDER = 'ETHAN-PC-KIT';
const ZIP_BASENAME = `ETHAN-VPS-HEYSOFT-HEYBAY-PC-WIN16GB-${STAMP}.zip`;
const VPS_TAR_SRC = path.join(REPO_ROOT, 'dist', '_vps_export.tar.gz');
const OUT_DIR = path.join(REPO_ROOT, 'dist', ROOT_FOLDER);
const ZIP_PATH = path.join(REPO_ROOT, 'dist', ZIP_BASENAME);

if (!fs.existsSync(VPS_TAR_SRC)) {
  throw new Error(`Thiếu file kéo từ VPS: ${VPS_TAR_SRC}`);
}

const LF_EXTS = new Set(['.sh', '.service', '.conf', '.example', '.yml', '.yaml', '.mjs', '.js', '.json', '.md', '.txt']);
const LF_NAMES = new Set(['Dockerfile', '.dockerignore', '.env.vps.example']);

function copyNorm(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const base = path.basename(src);
  const ext = path.extname(base).toLowerCase();
  if (!base.endsWith('.bat') && (LF_NAMES.has(base) || LF_EXTS.has(ext))) {
    const text = fs.readFileSync(src, 'utf8').replace(/\r\n/g, '\n');
    fs.writeFileSync(dst, text, 'utf8');
  } else {
    fs.copyFileSync(src, dst);
  }
}

function copyTree(src, dst, { exclude = [] } = {}) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (exclude.includes(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyTree(s, d, { exclude });
    else copyNorm(s, d);
  }
}

function writeUtf8(filePath, content, crlf = false) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const normalized = content.replace(/\r\n/g, '\n');
  fs.writeFileSync(filePath, crlf ? normalized.replace(/\n/g, '\r\n') : normalized, 'utf8');
}

// 1. Sync multi-AI adapters first
syncAll({ checkOnly: false });

// 2. Clean target staging directory (also clean any older long-named dir)
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.rmSync(path.join(REPO_ROOT, 'dist', `ETHAN-VPS-HEYSOFT-HEYBAY-PC-WIN16GB-${STAMP}`), { recursive: true, force: true });
fs.rmSync(ZIP_PATH, { force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// 3. Populate video-kit/ (short path — avoids Windows 260-char MAX_PATH limit!)
const studioAppDir = path.join(OUT_DIR, 'video-kit');
for (const rf of ['package.json', 'Dockerfile', 'docker-compose.yml', '.dockerignore', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'README.md', 'LICENSE', '.env.example']) {
  const s = path.join(REPO_ROOT, rf);
  if (fs.existsSync(s)) copyNorm(s, path.join(studioAppDir, rf));
}
copyTree(path.join(REPO_ROOT, 'rules'), path.join(studioAppDir, 'rules'));
copyTree(path.join(REPO_ROOT, 'skills'), path.join(studioAppDir, 'skills'));
copyTree(path.join(REPO_ROOT, 'plugins', 'ai-video-editor'), path.join(studioAppDir, 'plugins', 'ai-video-editor'));
copyTree(path.join(REPO_ROOT, 'mcp'), path.join(studioAppDir, 'mcp'));
copyTree(path.join(REPO_ROOT, 'scripts'), path.join(studioAppDir, 'scripts'));
copyTree(path.join(REPO_ROOT, 'studio'), path.join(studioAppDir, 'studio'), { exclude: ['projects', '.studio-config.json'] });
copyTree(path.join(REPO_ROOT, 'templates', 'sales-workspace'), path.join(studioAppDir, 'templates', 'sales-workspace'));
copyTree(path.join(REPO_ROOT, 'templates', 'sales-workspace-heysoft'), path.join(studioAppDir, 'templates', 'sales-workspace-heysoft'));
copyTree(path.join(REPO_ROOT, 'vps'), path.join(studioAppDir, 'vps'));
for (const doc of ['VPS-DEPLOY.md', 'ADMIN-ROLLOUT.md', 'SALES-PLAYBOOK.md']) {
  const s = path.join(REPO_ROOT, 'docs', doc);
  if (fs.existsSync(s)) copyNorm(s, path.join(studioAppDir, 'docs', doc));
}

// 4. Copy freshly QA-verified Sales Kits (.zip) for HeySoft & HeyBay
const salesKitsDir = path.join(OUT_DIR, 'sales-kits');
fs.mkdirSync(salesKitsDir, { recursive: true });
const includedKits = [];
for (const kz of ['heysoft-sales-video-kit.zip', 'heybay-sales-video-kit.zip']) {
  const srcZip = path.join(REPO_ROOT, 'dist', kz);
  if (fs.existsSync(srcZip)) {
    fs.copyFileSync(srcZip, path.join(salesKitsDir, kz));
    includedKits.push(kz);
  }
}

// 5. Populate vps-backup/ (exact lossless 398MB Linux tarball from ethan-vps)
const vpsArchiveDir = path.join(OUT_DIR, 'vps-backup');
fs.mkdirSync(vpsArchiveDir, { recursive: true });
const targetTar = path.join(vpsArchiveDir, `vps-full-backup-${STAMP}.tar.gz`);
fs.copyFileSync(VPS_TAR_SRC, targetTar);

// 6. Extract Windows-native tools cleanly into win-tools/
const winToolsDir = path.join(OUT_DIR, 'win-tools');
fs.mkdirSync(winToolsDir, { recursive: true });
const tarBin = findExecutable('tar');
if (tarBin) {
  const winSafeEntries = [
    'marketing-suite/acc-manager',
    'marketing-suite/backlink_manager.py',
    'marketing-suite/company_crawler.py',
    'marketing-suite/gsheet_sync.py',
    'marketing-suite/seo_competitor.py',
    'marketing-suite/seo_suite_pro.py',
    'marketing-suite/wp_seo_autofix.py',
    'marketing-suite/Code.gs',
    'all-in-scraper',
    'ai-pool',
    'fb-crawler-ext',
    'tro-ly-fb-demo',
    'multi-ai-mcp',
    'vps-configs',
  ];
  for (const entry of winSafeEntries) {
    try {
      execFileSync(tarBin, ['-xzf', targetTar, '-C', winToolsDir, entry], { stdio: 'ignore' });
    } catch {}
  }
}

// 7. Write Windows 16GB RAM One-Click Setup & Launcher Scripts
const setupDir = path.join(OUT_DIR, 'setup');
fs.mkdirSync(setupDir, { recursive: true });

writeUtf8(
  path.join(OUT_DIR, '01-CAI-DAT-WINDOWS.bat'),
  `@echo off
chcp 65001 >nul
title CAI DAT ALL-IN-ONE (WINDOWS 16GB RAM) — HEYSOFT + HEYBAY + VPS TOOLS
echo.
echo ===========================================================================
echo   CAI DAT TRO LY VIDEO HEYSOFT / HEYBAY + TOOL WINDOWS (PC 16GB RAM)
echo ===========================================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup\\setup-windows.ps1"
pause
`,
  true
);

writeUtf8(
  path.join(OUT_DIR, '02-CAI-DAT-WSL2-RUST-TOOLS.bat'),
  `@echo off
chcp 65001 >nul
title CAI DAT TOAN BO TOOL RUST + FB CRAWLER TU VPS VAO WSL2 UBUNTU (WINDOWS 16GB RAM)
echo.
echo ===========================================================================
echo   NAP TOAN BO TOOL VPS (MARKETING SUITE, FB CRAWLER, SEO, RUST STUDIO)
echo   CHAY TRONG WSL2 UBUNTU — MO TRUC TIEP TREN CHROME WINDOWS (localhost)
echo ===========================================================================
echo.
wsl --status >nul 2>&1
if errorlevel 1 (
  echo [CHUA CO WSL2] Dang cai WSL2 + Ubuntu 24.04 cho Windows...
  echo Sau khi cai xong, vui long KHOI DONG LAI MAY roi bam dup lai file nay!
  wsl --install -d Ubuntu-24.04
  pause
  exit /b 0
)
for /f "delims=" %%I in ('wsl wslpath -a "%~dp0."') do set "WSL_KIT_DIR=%%I"
echo Thu muc goi cai trong WSL2: %WSL_KIT_DIR%
echo.
wsl bash -lc "tr -d '\\r' < '%WSL_KIT_DIR%/setup/setup-wsl2-ubuntu.sh' > /tmp/setup-wsl2-ubuntu.sh && chmod +x /tmp/setup-wsl2-ubuntu.sh && sudo bash /tmp/setup-wsl2-ubuntu.sh '%WSL_KIT_DIR%'"
echo.
echo Hoan tat! Dung file MO-TAT-CA-TOOL-WSL2.bat de bat/xem trang thai cac tool.
pause
`,
  true
);

writeUtf8(
  path.join(OUT_DIR, 'MO-VIDEO-STUDIO-PORTAL.bat'),
  `@echo off
chcp 65001 >nul
title AI Video Studio + Portal HEYSOFT & HeyBay (Port 3456)
cd /d "%~dp0video-kit"
set "HOST=127.0.0.1"
set "PORT=3456"
echo Dang khoi dong AI Video Studio & Portal Da Cong Ty (R020)...
echo   - Portal HEYSOFT: http://127.0.0.1:3456/heysoft
echo   - Portal HeyBay:  http://127.0.0.1:3456/heybay
echo   - Studio NLE:     http://127.0.0.1:3456/
start "" "http://127.0.0.1:3456/portal"
node scripts\\vps-init-workspaces.mjs
node studio\\server.mjs
pause
`,
  true
);

writeUtf8(
  path.join(OUT_DIR, 'MO-ACC-MANAGER.bat'),
  `@echo off
chcp 65001 >nul
title Acc Manager PC (Quan ly 30 acc Facebook)
cd /d "%~dp0win-tools\\marketing-suite\\acc-manager"
python -m acc_manager.panel
pause
`,
  true
);

writeUtf8(
  path.join(OUT_DIR, 'MO-ALL-IN-SCRAPER.bat'),
  `@echo off
chcp 65001 >nul
title All-In Scraper (FB Group + MST Masothue — Port 8765)
cd /d "%~dp0win-tools\\all-in-scraper"
if exist ".venv\\Scripts\\python.exe" (
  .venv\\Scripts\\python.exe app.py
) else (
  python app.py
)
pause
`,
  true
);

writeUtf8(
  path.join(OUT_DIR, 'MO-AI-POOL.bat'),
  `@echo off
chcp 65001 >nul
title AI Pool Router (Port 18720)
cd /d "%~dp0win-tools\\ai-pool"
python router.py
pause
`,
  true
);

writeUtf8(
  path.join(OUT_DIR, 'MO-TAT-CA-TOOL-WSL2.bat'),
  `@echo off
chcp 65001 >nul
title Khoi dong & Kiem tra toan bo Tool VPS trong WSL2
wsl bash -lc "if [ -x /usr/local/bin/ethan-pc-start ]; then sudo /usr/local/bin/ethan-pc-start; else echo 'Chua chay 02-CAI-DAT-WSL2-RUST-TOOLS.bat!'; fi"
pause
`,
  true
);

writeUtf8(
  path.join(setupDir, 'setup-windows.ps1'),
  `#!/usr/bin/env pwsh
# Cai dat All-In-One cho PC Windows 16GB RAM:
# 1. Kiem tra & cai Node.js 22 LTS, FFmpeg, Python 3.12 (qua winget)
# 2. Cai bo Skill Edit HEYSOFT + HeyBay (cach ly R020) cho Claude Code, Antigravity/Gemini, Codex/Agents
# 3. Tao 2 thu muc lam viec tach biet: Documents\\Video-Sale-HeySoft & Documents\\Video-Sale-HeyBay (du STYLE MAU QA)
# 4. Cai edge-tts + Python venv cho All-in Scraper
# 5. Tao file %USERPROFILE%\\.wslconfig toi uu RAM 6GB cho WSL2 (giu 10GB RAM cho Windows + CapCut + Chrome!)

$ErrorActionPreference = "Stop"
$KitRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$StudioDir = Join-Path $KitRoot "video-kit"
$WinToolsDir = Join-Path $KitRoot "win-tools"

function Say($msg, $color = "Gray") { Write-Host $msg -ForegroundColor $color }
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

Say "\`n=== BUOC 1: KIEM TRA CONG CU NEN TANG (NODE, FFMPEG, PYTHON) ===" Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Say "[CAI] Dang cai Node.js LTS qua winget..." Yellow
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
    Refresh-Path
  }
}
if (Get-Command node -ErrorAction SilentlyContinue) { Say "[OK] Node.js $(node --version)" Green } else { Say "[CANH BAO] Chua co Node.js — cai tai https://nodejs.org" Red }

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  Say "[CAI] Dang cai FFmpeg qua winget..." Yellow
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id Gyan.FFmpeg -e --accept-package-agreements --accept-source-agreements
    Refresh-Path
  }
}
if (Get-Command ffmpeg -ErrorAction SilentlyContinue) { Say "[OK] FFmpeg san sang" Green } else { Say "[CANH BAO] Chua co FFmpeg" Yellow }

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  Say "[CAI] Dang cai Python 3.12 qua winget..." Yellow
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id Python.Python.3.12 -e --accept-package-agreements --accept-source-agreements
    Refresh-Path
  }
}
if (Get-Command python -ErrorAction SilentlyContinue) {
  Say "[OK] Python $(python --version)" Green
  Say "[CAI] Dang cai edge-tts (giong doc AI tieng Viet cho HeySoft & HeyBay)..." Cyan
  try { python -m pip install --upgrade edge-tts | Out-Null; Say "[OK] edge-tts da cai xong" Green } catch { Say "[CANH BAO] Chua cai duoc edge-tts tu dong: $_" Yellow }
}

Say "\`n=== BUOC 2: CAI BO SKILL EDIT HEYSOFT + HEYBAY (CACH LY R020) ===" Cyan
$SkillsSrc = Join-Path $StudioDir "skills"
$PluginSrc = Join-Path $StudioDir "plugins\\ai-video-editor"

foreach ($dest in @((Join-Path $HOME ".claude\\skills"), (Join-Path $HOME ".agents\\skills"))) {
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  foreach ($sk in Get-ChildItem -Directory $SkillsSrc) {
    $t = Join-Path $dest $sk.Name
    if (Test-Path $t) { Remove-Item -Recurse -Force $t }
    Copy-Item -Recurse $sk.FullName $t
  }
  Say "[OK] Da cai tron bo skills (HeySoft + HeyBay) -> $dest" Green
}

$PluginDest = Join-Path $HOME ".gemini\\config\\plugins\\ai-video-editor"
if (Test-Path $PluginDest) { Remove-Item -Recurse -Force $PluginDest }
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $PluginDest) | Out-Null
Copy-Item -Recurse $PluginSrc $PluginDest
Say "[OK] Da cai Antigravity/Gemini Plugin -> $PluginDest" Green

foreach ($tk in @(".heysoft-video-kit", ".heybay-video-kit")) {
  $tkDest = Join-Path $HOME $tk
  if (Test-Path $tkDest) { Remove-Item -Recurse -Force $tkDest }
  New-Item -ItemType Directory -Force -Path $tkDest | Out-Null
  foreach ($sub in @("scripts", "mcp", "rules")) {
    Copy-Item -Recurse (Join-Path $StudioDir $sub) (Join-Path $tkDest $sub)
  }
  Copy-Item (Join-Path $StudioDir "package.json") (Join-Path $tkDest "package.json")
}
Say "[OK] Da cai toolkit CLI (.heysoft-video-kit & .heybay-video-kit)" Green

Say "\`n=== BUOC 3: TAO 2 THU MUC LAM VIEC TACH BIET (HEYSOFT & HEYBAY) ===" Cyan
$Docs = [Environment]::GetFolderPath("MyDocuments")
$QualityLearned = (Get-Content -Raw -Encoding UTF8 (Join-Path $StudioDir "rules\\quality-standards.md")).Trim() + "\`n\`n---\`n\`n" + (Get-Content -Raw -Encoding UTF8 (Join-Path $StudioDir "rules\\learned-rules.md")).Trim()

$WsSpecs = @(
  @{ Id = "heysoft"; Folder = "Video-Sale-HeySoft"; Template = "templates\\sales-workspace-heysoft" },
  @{ Id = "heybay";  Folder = "Video-Sale-HeyBay";  Template = "templates\\sales-workspace" }
)
foreach ($ws in $WsSpecs) {
  $wsDest = Join-Path $Docs $ws.Folder
  $wsSrc  = Join-Path $StudioDir $ws.Template
  New-Item -ItemType Directory -Force -Path $wsDest | Out-Null
  foreach ($item in Get-ChildItem $wsSrc) {
    $d = Join-Path $wsDest $item.Name
    if ($item.PSIsContainer) {
      New-Item -ItemType Directory -Force -Path $d | Out-Null
      foreach ($sub in Get-ChildItem $item.FullName) {
        $sd = Join-Path $d $sub.Name
        if (-not (Test-Path $sd)) { Copy-Item -Recurse $sub.FullName $sd }
      }
    } else {
      Copy-Item $item.FullName $d -Force
    }
  }
  [System.IO.File]::WriteAllText((Join-Path $wsDest "CONG-TY.txt"), "$($ws.Id)\`n", [System.Text.UTF8Encoding]::new($false))
  $baseMd = (Get-Content -Raw -Encoding UTF8 (Join-Path $wsSrc "CLAUDE.md")).Trim()
  $fullMd = "$baseMd\`n\`n---\`n\`n$QualityLearned\`n"
  foreach ($fn in @("CLAUDE.md", "AGENTS.md", "GEMINI.md")) {
    [System.IO.File]::WriteAllText((Join-Path $wsDest $fn), $fullMd, [System.Text.UTF8Encoding]::new($false))
  }
  Say "[OK] Workspace $($ws.Id.ToUpper()) -> $wsDest (CONG-TY.txt = $($ws.Id))" Green
}

Say "\`n=== BUOC 4: TOI UU .wslconfig CHO MAY WINDOWS 16GB RAM ===" Cyan
$WslCfg = Join-Path $HOME ".wslconfig"
if (-not (Test-Path $WslCfg)) {
  $cfgContent = "[wsl2]\`nmemory=6GB\`nprocessors=4\`nswap=4GB\`nlocalhostForwarding=true\`n"
  [System.IO.File]::WriteAllText($WslCfg, $cfgContent, [System.Text.UTF8Encoding]::new($false))
  Say "[OK] Da tao $WslCfg (gioi han WSL2 6GB RAM, giu 10GB cho Windows/Chrome/CapCut)" Green
} else {
  Say "[GIU NGUYEN] Da co $WslCfg" Gray
}

Say "\`n=== BUOC 5: CAI MOI TRUONG PYTHON CHO ALL-IN-SCRAPER (WINDOWS) ===" Cyan
$ScraperDir = Join-Path $WinToolsDir "all-in-scraper"
if ((Get-Command python -ErrorAction SilentlyContinue) -and (Test-Path (Join-Path $ScraperDir "requirements.txt"))) {
  $VenvDir = Join-Path $ScraperDir ".venv"
  if (-not (Test-Path $VenvDir)) {
    Say "Dang tao .venv cho all-in-scraper..." Cyan
    python -m venv $VenvDir
  }
  try {
    & (Join-Path $VenvDir "Scripts\\pip.exe") install -r (Join-Path $ScraperDir "requirements.txt")
    Say "[OK] Da cai thu vien Python cho all-in-scraper" Green
  } catch {
    Say "[CANH BAO] Mot vai goi all-in-scraper can cai thu cong: $_" Yellow
  }
}

Say "\`n=== HOAN TAT BUOC 1 (WINDOWS)! ===" Green
Say " - Mo Antigravity/Claude/Cursor vao Documents\\Video-Sale-HeySoft de lam video HEYSOFT (/chon-style, /lam-video)" White
Say " - Mo Antigravity/Claude/Cursor vao Documents\\Video-Sale-HeyBay de lam video HeyBay (/chon-style, /lam-video)" White
Say " - Bam dup MO-VIDEO-STUDIO-PORTAL.bat de mo Web Portal HEYSOFT & HeyBay tren trinh duyet" White
Say " - Bam dup MO-ACC-MANAGER.bat de chay Acc Manager PC (quan ly 30 acc FB)" White
Say " - Bam dup 02-CAI-DAT-WSL2-RUST-TOOLS.bat de nap toan bo Marketing Suite / FB Crawler / SEO / Rust tools tu VPS vao WSL2!" Yellow
`,
  false
);

writeUtf8(
  path.join(setupDir, 'setup-wsl2-ubuntu.sh'),
  `#!/usr/bin/env bash
# Nap toan bo tool VPS (Marketing Suite, FB Crawler + 6 profile Chrome, FB Panel, SEO, Web Crawler,
# All-in Scraper, AI Pool, AI Video Studio Rust, 3 project video cu) vao WSL2 Ubuntu tren PC Windows 16GB RAM!
set -euo pipefail

KIT_DIR="\${1:?Can truyen duong dan thu muc goi cai trong WSL2}"
USER_RUN="\${SUDO_USER:-\$USER}"
if [ "\$USER_RUN" = "root" ]; then
  USER_RUN="\$(awk -F: '\$3>=1000 && \$3<60000 {print \$1; exit}' /etc/passwd || echo root)"
fi
HOME_RUN="\$(eval echo "~\$USER_RUN")"
TAR_FILE="\$KIT_DIR/vps-backup/vps-full-backup-${STAMP}.tar.gz"

echo "=== [1/5] Kiem tra goi VPS backup: \$TAR_FILE ==="
if [ ! -f "\$TAR_FILE" ]; then
  echo "[LOI] Khong tim thay \$TAR_FILE"
  exit 1
fi

echo "=== [2/5] Cai dat goi nen tang Ubuntu (chromium, xvfb, python3, ffmpeg, node22) ==="
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends \\
  ca-certificates curl gnupg git zip unzip \\
  ffmpeg xvfb x11vnc websockify python3 python3-venv python3-pip \\
  fontconfig fonts-noto fonts-noto-core fonts-dejavu-core

apt-get install -y chromium || apt-get install -y chromium-browser || true

if ! command -v node >/dev/null 2>&1 || [ "\$(node -v | sed 's/^v//' | cut -d. -f1)" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

echo "=== [3/5] Giai nen toan bo tool VPS vao \$HOME_RUN ==="
mkdir -p "\$HOME_RUN"
tar -xzf "\$TAR_FILE" -C "\$HOME_RUN"

mkdir -p "\$HOME_RUN/ai-video-studio"
cp -a "\$KIT_DIR/video-kit/." "\$HOME_RUN/ai-video-studio/"
if [ -d "\$HOME_RUN/vps-video-backup/projects" ]; then
  mkdir -p "\$HOME_RUN/ai-video-studio/projects"
  cp -an "\$HOME_RUN/vps-video-backup/projects/." "\$HOME_RUN/ai-video-studio/projects/" || true
fi
[ -f "\$HOME_RUN/vps-video-backup/.studio-config.json" ] && cp -an "\$HOME_RUN/vps-video-backup/.studio-config.json" "\$HOME_RUN/ai-video-studio/" || true

for bin in \\
  "\$HOME_RUN/marketing-suite/marketing-suite" \\
  "\$HOME_RUN/marketing-suite/fb-group-crawler" \\
  "\$HOME_RUN/marketing-suite/group-finder" \\
  "\$HOME_RUN/marketing-suite/seed-poster" \\
  "\$HOME_RUN/marketing-suite/seo-tool" \\
  "\$HOME_RUN/marketing-suite/warm-engage" \\
  "\$HOME_RUN/marketing-suite/web-crawler" \\
  "\$HOME_RUN/fb-group-crawler/fb-group-crawler" \\
  "\$HOME_RUN/fb-member-crawler/fb-member-crawler" \\
  "\$HOME_RUN/fb-crawler-panel/fb-crawler-panel" \\
  "\$HOME_RUN/web-crawler/web-crawler" \\
  "\$HOME_RUN/seo-tool/seo-tool" \\
  "\$HOME_RUN/ai-video-studio-rust/bin/ai-video-studio-rust"; do
  [ -f "\$bin" ] && chmod +x "\$bin"
done

if [ -f "\$HOME_RUN/ai-video-studio-rust/bin/ai-video-studio-rust" ]; then
  mkdir -p "\$HOME_RUN/ai-video-studio-rust/target/release"
  cp -f "\$HOME_RUN/ai-video-studio-rust/bin/ai-video-studio-rust" "\$HOME_RUN/ai-video-studio-rust/target/release/ai-video-studio-rust"
fi

mkdir -p "\$HOME_RUN/.claude/skills" "\$HOME_RUN/.agents/skills" "\$HOME_RUN/.gemini/config/plugins"
cp -R "\$HOME_RUN/ai-video-studio/skills/." "\$HOME_RUN/.claude/skills/"
cp -R "\$HOME_RUN/ai-video-studio/skills/." "\$HOME_RUN/.agents/skills/"
rm -rf "\$HOME_RUN/.gemini/config/plugins/ai-video-editor"
cp -R "\$HOME_RUN/ai-video-studio/plugins/ai-video-editor" "\$HOME_RUN/.gemini/config/plugins/ai-video-editor"

echo "=== [4/5] Khoi tao Python venv (fb-crawler, all-in-scraper, edge-tts) ==="
if [ -d "\$HOME_RUN/all-in-scraper" ]; then
  python3 -m venv "\$HOME_RUN/all-in-scraper/.venv"
  "\$HOME_RUN/all-in-scraper/.venv/bin/pip" install --upgrade pip -r "\$HOME_RUN/all-in-scraper/requirements.txt" || true
fi
if [ -d "\$HOME_RUN/fb-crawler" ]; then
  python3 -m venv "\$HOME_RUN/fb-crawler/.venv"
  "\$HOME_RUN/fb-crawler/.venv/bin/pip" install --upgrade pip fastapi uvicorn playwright httpx pydantic python-dotenv edge-tts || true
  "\$HOME_RUN/fb-crawler/.venv/bin/playwright" install chromium || true
fi

PUPPETEER_SKIP_DOWNLOAD=1 npm i -g lighthouse @seomator/seo-audit || true

chown -R "\$USER_RUN:\$USER_RUN" "\$HOME_RUN"

echo "=== [5/5] Tao lenh khoi dong toan bo dich vu /usr/local/bin/ethan-pc-start ==="
cat > /usr/local/bin/ethan-pc-start <<EOF
#!/usr/bin/env bash
set -e
U="$USER_RUN"
H="$HOME_RUN"
LOGDIR="\$H/_pc-logs"
mkdir -p "\$LOGDIR"

start_bg() {
  local name="\$1"; shift
  if pgrep -f "\$name" >/dev/null 2>&1; then
    echo "  [DANG CHAY] \$name"
    return
  fi
  echo "  [BAT] \$name"
  su - "\$U" -c "nohup \$* > '\$LOGDIR/\${name}.log' 2>&1 &"
}

echo "=== KHOI DONG TOAN BO TOOL VPS TREN PC WINDOWS (WSL2) ==="
start_bg "marketing-suite" "cd '\$H/marketing-suite' && PORT=3462 PANEL_DATA='\$H/marketing-suite/data' PANEL_TOKEN_FILE='\$H/marketing-suite/.token' CRAWLER_BIN='\$H/fb-group-crawler/fb-group-crawler' WEB_BIN='\$H/web-crawler/web-crawler' SEO_BIN='\$H/seo-tool/seo-tool' xvfb-run -a '\$H/marketing-suite/marketing-suite'"
start_bg "ai-pool" "cd '\$H/ai-pool' && AI_POOL_FILE='\$H/marketing-suite/data/ai-pool.json' AI_POOL_PORT=18720 python3 '\$H/ai-pool/router.py'"
start_bg "fb-crawler-panel" "cd '\$H/fb-crawler-panel' && PORT=3461 PANEL_DATA='\$H/fb-crawler-panel/data' PANEL_TOKEN_FILE='\$H/fb-crawler-panel/.token' CRAWLER_BIN='\$H/fb-group-crawler/fb-group-crawler' xvfb-run -a '\$H/fb-crawler-panel/fb-crawler-panel'"
start_bg "uvicorn worker.app:app" "cd '\$H/fb-crawler' && set -a && [ -f .env ] && source .env; set +a; '\$H/fb-crawler/.venv/bin/uvicorn' worker.app:app --host 127.0.0.1 --port 18080"
start_bg "all-in-scraper/app.py" "cd '\$H/all-in-scraper' && SCRAPER_NO_BROWSER=1 FB_WORKER_BASE=http://127.0.0.1:18080 FB_WORKER_TOKEN_FILE='\$H/fb-crawler/.env' '\$H/all-in-scraper/.venv/bin/python' app.py"
start_bg "ai-video-studio-rust" "cd '\$H/ai-video-studio-rust' && HOST=127.0.0.1 PORT=3457 '\$H/ai-video-studio-rust/target/release/ai-video-studio-rust'"
start_bg "tro-ly-fb-demo" "python3 -m http.server 3460 --bind 127.0.0.1 --directory '\$H/tro-ly-fb-demo'"
start_bg "ai-video-studio/studio/server.mjs" "cd '\$H/ai-video-studio' && HOST=127.0.0.1 PORT=3456 VPS_DATA_DIR='\$H/video-workspaces' node studio/server.mjs"

sleep 2
echo ""
echo "=== DANH SACH LINK MO TREN CHROME WINDOWS ==="
echo "  Marketing Suite (FB/SEO/Seeding): http://localhost:3462/?token=\$(cat '\$H/marketing-suite/.token' 2>/dev/null)"
echo "  FB Crawler Panel:                 http://localhost:3461/?token=\$(cat '\$H/fb-crawler-panel/.token' 2>/dev/null)"
echo "  Video Portal HEYSOFT (R020):      http://localhost:3456/heysoft"
echo "  Video Portal HeyBay  (R020):      http://localhost:3456/heybay"
echo "  AI Video Studio NLE (Node):       http://localhost:3456/"
echo "  AI Video Studio Rust:             http://localhost:3457/"
echo "  All-In Scraper (FB + MST):        http://localhost:8765/"
echo "  FB Crawler Worker API:            http://localhost:18080/"
echo "  AI Pool Router:                   http://localhost:18720/"
echo "  Tro Ly FB Demo:                   http://localhost:3460/"
echo "  Log cac dich vu nam tai:          \$LOGDIR"
EOF
chmod +x /usr/local/bin/ethan-pc-start

echo ""
echo "==========================================================================="
echo "  DA NAP XONG TOAN BO TOOL VPS + SKILL HEYSOFT & HEYBAY VAO WSL2 UBUNTU!"
echo "  Chay 'sudo /usr/local/bin/ethan-pc-start' hoac bam MO-TAT-CA-TOOL-WSL2.bat"
echo "==========================================================================="
`,
  false
);

writeUtf8(
  path.join(OUT_DIR, 'DOC-TRUOC-SETUP-WINDOWS-16GB.txt'),
  `================================================================================
  TRON BO TOOL VPS ETHAN + SKILL EDIT VIDEO HEYSOFT & HEYBAY (PC WINDOWS 16GB RAM)
  Ngay dong goi: 30/11/2026
================================================================================

GOI NAY BAO GOM DAY DU 100%:
1. video-kit/ & sales-kits/
   - AI Video Studio ban moi nhat 30/11 (co Web Portal tach biet /heysoft & /heybay)
   - Tron bo Skill Edit HEYSOFT (Dark Emerald ERP, heysoft-editorial.mjs, QA 100%)
   - Tron bo Skill Edit HeyBay (Tieu pham tin nhan, Dung hay Sai, explainer.mjs)
   - San 2 goi Sales Kit doc lap trong sales-kits/:
     * heysoft-sales-video-kit.zip (63.49 MB, du 4 video STYLE MAU dat QA)
     * heybay-sales-video-kit.zip  (36.96 MB, du 2 video STYLE MAU dat QA)

2. vps-backup/vps-full-backup-${STAMP}.tar.gz (398 MB keo nguyen ban tu ethan-vps 103.77.243.252)
   - marketing-suite (binary + acc-manager + data 114MB + .token + toan bo script Python SEO/Backlink/GSheet/WP)
   - fb-crawler (worker + .env + cookies + account_pool + 6 Chrome profile Facebook da dang nhap, da loc Cache rac)
   - fb-crawler-panel, fb-crawler-ext, fb-direct (noVNC), fb-group-crawler, fb-member-crawler, fb-uploads
   - all-in-scraper (FB Group + MST Masothue), ai-pool (AI Router), tro-ly-fb-demo, multi-ai-mcp
   - ai-video-studio-rust (binary release + source + data) + 3 project video cu tren VPS (vps-video-backup)
   - Toan bo ma nguon Rust moi nhat (marketing-suite-src6, fb-crawler-rust-src4, group-finder-src,
     warm-engage-src, seed-poster-src, seo-tool-src, seo-tool-src3, web-crawler-src, fb-crawler-panel-src)
   - Toan bo file cau hinh VPS (vps-configs/systemd/*.service, tailscale-serve-status.txt, crontab, pc-bundle)

3. win-tools/
   - Da giai nen san cac tool chay truc tiep tren Windows (khong can WSL2):
     * win-tools/marketing-suite/acc-manager (Quan ly 30 acc FB — bam MO-ACC-MANAGER.bat)
     * win-tools/all-in-scraper (Cao FB + MST — bam MO-ALL-IN-SCRAPER.bat)
     * win-tools/ai-pool (Router AI — bam MO-AI-POOL.bat)
     * win-tools/fb-crawler-ext (Chrome Extension — nap vao chrome://extensions tren Windows)
     * Cac script Python SEO / Backlink / GSheet / WP AutoFix / Company Crawler

--------------------------------------------------------------------------------
CACH SETUP NHANH TREN PC WINDOWS 16GB RAM (CHI 2 BUOC):
--------------------------------------------------------------------------------
Buoc 1: Giai nen file ZIP nay ra thu muc ngan (VD: D:\\ETHAN-PC-KIT\\).

Buoc 2: Bam dup "01-CAI-DAT-WINDOWS.bat"
        -> Tu dong cai Node.js, FFmpeg, Python, edge-tts
        -> Cai tron bo Skill Edit HEYSOFT + HeyBay vao Claude / Antigravity / Cursor / Agents
        -> Tao san 2 thu muc tach biet tuyet doi (chuan R020):
           * Documents\\Video-Sale-HeySoft  (CONG-TY.txt = heysoft)
           * Documents\\Video-Sale-HeyBay   (CONG-TY.txt = heybay)
        -> Tao file .wslconfig gioi han WSL2 toi da 6GB RAM (giu 10GB RAM cho Windows + CapCut + Chrome!)
        -> Xong buoc nay ban dung ngay:
           * Antigravity / Claude Code go /chon-style, /lam-video cho HeySoft & HeyBay
           * MO-VIDEO-STUDIO-PORTAL.bat  (http://127.0.0.1:3456/heysoft & /heybay)
           * MO-ACC-MANAGER.bat          (Acc Manager 30 acc FB)
           * MO-ALL-IN-SCRAPER.bat       (Scraper FB + MST)
           * MO-AI-POOL.bat              (AI Pool Router)

Buoc 3 (Chay toan bo binary Rust cua VPS: Marketing Suite, FB Crawler Panel,
        SEO Tool, Web Crawler, Seed Poster, Warm Engage, Group Finder, Rust Studio):
        Bam dup "02-CAI-DAT-WSL2-RUST-TOOLS.bat"
        -> Neu PC chua co WSL2, script tu cai Ubuntu 24.04 (khoi dong lai may 1 lan roi bam lai).
        -> Script nap nguyen ven goi VPS vao WSL2 Ubuntu (giu 100% quyen +x, token, 6 profile FB, data).
        -> Sau do moi lan bat may chi can bam dup "MO-TAT-CA-TOOL-WSL2.bat" va mo Chrome Windows:
           * Marketing Suite:    http://localhost:3462/?token=<xem man hinh cmd>
           * FB Crawler Panel:   http://localhost:3461/?token=<xem man hinh cmd>
           * Video HEYSOFT:      http://localhost:3456/heysoft
           * Video HeyBay:       http://localhost:3456/heybay
           * All-In Scraper:     http://localhost:8765/
           * Rust Video Studio:  http://localhost:3457/

LUU Y BAO MAT:
- Goi nay co chua .token, .env va cookies/profile Facebook lay truc tiep tu VPS de PC moi chay ngay.
- KHONG chia se cong khai link Drive / file ZIP nay; chi dung cho PC noi bo cong ty.
`,
  true
);

// 8. Compress into single UTF-8 .zip archive (using Python zipfile -> supports >260 char paths & native UTF-8 & Store for already-compressed .gz/.zip/.mp4 for super fast zipping!)
const pyBin = findExecutable('python') || findExecutable('python3');
let entryCount = 0;
if (pyBin) {
  const pyCode = [
    'import os, sys, zipfile',
    'src, dst, root_name = sys.argv[1], sys.argv[2], sys.argv[3]',
    'STORE_EXTS = {".gz", ".zip", ".mp4", ".jpg", ".jpeg", ".png", ".webp", ".mp3"}',
    'cnt = 0',
    'with zipfile.ZipFile(dst, "w", allowZip64=True) as zf:',
    '  for dp, _, fns in os.walk(src):',
    '    for fn in sorted(fns):',
    '      fp = os.path.join(dp, fn)',
    '      rel = os.path.relpath(fp, src).replace("\\\\", "/")',
    '      arcname = f"{root_name}/{rel}"',
    '      ext = os.path.splitext(fn)[1].lower()',
    '      comp = zipfile.ZIP_STORED if ext in STORE_EXTS else zipfile.ZIP_DEFLATED',
    '      zf.write(fp, arcname, compress_type=comp)',
    '      cnt += 1',
    'print(cnt)',
  ].join('\n');
  const raw = execFileSync(pyBin, ['-c', pyCode, OUT_DIR, ZIP_PATH, ROOT_FOLDER], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  entryCount = Number(raw.trim());
} else {
  const psZip = [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    'if (Test-Path -LiteralPath $env:PACK_DST) { Remove-Item -LiteralPath $env:PACK_DST -Force }',
    '[IO.Compression.ZipFile]::CreateFromDirectory($env:PACK_SRC, $env:PACK_DST, [IO.Compression.CompressionLevel]::Optimal, $true, [Text.Encoding]::UTF8)',
    '$arc = [IO.Compression.ZipFile]::Open($env:PACK_DST, [IO.Compression.ZipArchiveMode]::Read, [Text.Encoding]::UTF8)',
    '$n = $arc.Entries.Count; $arc.Dispose(); Write-Output $n',
  ].join('; ');
  const raw = execFileSync(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psZip],
    {
      env: { ...process.env, PACK_SRC: OUT_DIR, PACK_DST: ZIP_PATH },
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    }
  );
  entryCount = Number(raw.trim());
}

const sizeMb = Number((fs.statSync(ZIP_PATH).size / (1024 * 1024)).toFixed(2));
console.log(
  JSON.stringify(
    {
      ok: true,
      rootFolder: ROOT_FOLDER,
      outDir: OUT_DIR,
      zipPath: ZIP_PATH,
      sizeMb,
      entries: entryCount,
      includedSalesKits: includedKits,
    },
    null,
    2
  )
);
