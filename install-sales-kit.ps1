#!/usr/bin/env pwsh
# Bo cai da may Sales Video Kit (tu dong nhan dien goi HeyBay hoac HeySoft qua KIT-META.json, tach biet 100% thu muc lam viec!)

$ErrorActionPreference = "Stop"
$KitDir = Split-Path -Parent $MyInvocation.MyCommand.Path

$MetaPath = Join-Path $KitDir "KIT-META.json"
$Company = "heybay"
$DisplayName = "Sales Video Kit"
$WsFolder = "Video-Sale-HeyBay"
$ToolkitName = ".heybay-video-kit"
if (Test-Path $MetaPath) {
  $Meta = Get-Content -Raw -Encoding UTF8 $MetaPath | ConvertFrom-Json
  if ($Meta.company) { $Company = $Meta.company }
  if ($Meta.displayName) { $DisplayName = $Meta.displayName }
  if ($Meta.workspaceFolderName) { $WsFolder = $Meta.workspaceFolderName }
  if ($Meta.toolkitDirName) { $ToolkitName = $Meta.toolkitDirName }
}

function Say($msg, $color = "Gray") { Write-Host $msg -ForegroundColor $color }
function Ask($question) {
  $answer = Read-Host "$question (Y/N)"
  return $answer -match '^(y|yes|c|co)$'
}
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

Say "`n=== $DisplayName - CAI DAT DA MAY ===`n" Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Say "[THIEU] Chua co Node.js." Yellow
  if ((Get-Command winget -ErrorAction SilentlyContinue) -and (Ask "Cai Node.js LTS bang winget ngay bay gio?")) {
    winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements
    Refresh-Path
  }
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Say "[LOI] Cai Node.js LTS tai https://nodejs.org roi chay lai CAI-DAT.bat." Red
    Read-Host "Nhan Enter de thoat"; exit 1
  }
}
Say "[OK] Node.js $(node --version)" Green

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  Say "[THIEU] Chua co FFmpeg." Yellow
  if ((Get-Command winget -ErrorAction SilentlyContinue) -and (Ask "Cai FFmpeg bang winget ngay bay gio?")) {
    winget install --id Gyan.FFmpeg -e --accept-package-agreements
    Refresh-Path
  }
} else {
  Say "[OK] FFmpeg" Green
}

$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"

# Merge-safe install for Antigravity/Gemini Plugin & Skills (preserves existing sibling companies if another company kit was already installed on the same admin machine!)
function Merge-InstallSkillTree($SrcRoot, $DestRoot) {
  New-Item -ItemType Directory -Force -Path $DestRoot | Out-Null
  foreach ($skill in Get-ChildItem -Directory $SrcRoot) {
    $target = Join-Path $DestRoot $skill.Name
    if ($skill.Name -eq "sales-video-pipeline" -and (Test-Path (Join-Path $target "companies"))) {
      # Preserve other companies' folders on multi-company machines while updating this company!
      foreach ($item in Get-ChildItem $skill.FullName) {
        if ($item.Name -eq "companies") {
          foreach ($comp in Get-ChildItem -Directory $item.FullName) {
            $compDst = Join-Path $target "companies\$($comp.Name)"
            if (Test-Path $compDst) { Remove-Item -Recurse -Force $compDst }
            Copy-Item -Recurse $comp.FullName $compDst
          }
        } else {
          $dstItem = Join-Path $target $item.Name
          if (Test-Path $dstItem) { Remove-Item -Recurse -Force $dstItem }
          Copy-Item -Recurse $item.FullName $dstItem
        }
      }
    } else {
      if (Test-Path $target) {
        $backup = Join-Path (Split-Path -Parent $DestRoot) "skills-backup\$Stamp"
        New-Item -ItemType Directory -Force -Path $backup | Out-Null
        Move-Item $target (Join-Path $backup $skill.Name)
      }
      Copy-Item -Recurse $skill.FullName $target
    }
  }
}

$PluginSrc = Join-Path $KitDir "plugins\ai-video-editor"
if (Test-Path $PluginSrc) {
  $PluginDest = Join-Path $HOME ".gemini\config\plugins\ai-video-editor"
  New-Item -ItemType Directory -Force -Path $PluginDest | Out-Null
  Copy-Item (Join-Path $PluginSrc "plugin.json") (Join-Path $PluginDest "plugin.json") -Force
  Copy-Item -Recurse (Join-Path $PluginSrc "rules") (Join-Path $PluginDest "rules") -Force
  Copy-Item -Recurse (Join-Path $PluginSrc "mcp") (Join-Path $PluginDest "mcp") -Force
  Merge-InstallSkillTree (Join-Path $PluginSrc "skills") (Join-Path $PluginDest "skills")
  Say "[OK] Antigravity/Gemini Video Plugin -> $PluginDest" Green
}

$SkillsSrc = Join-Path $KitDir "skills"
foreach ($SkillsDest in @((Join-Path $HOME ".claude\skills"), (Join-Path $HOME ".agents\skills"))) {
  Merge-InstallSkillTree $SkillsSrc $SkillsDest
  Say "[OK] Skills ($Company) -> $SkillsDest" Green
}

$ToolkitDest = Join-Path $HOME $ToolkitName
if (Test-Path $ToolkitDest) { Remove-Item -Recurse -Force $ToolkitDest }
Copy-Item -Recurse (Join-Path $KitDir "toolkit") $ToolkitDest
Say "[OK] Toolkit -> $ToolkitDest" Green

$Docs = [Environment]::GetFolderPath("MyDocuments")
$Workspace = Join-Path $Docs $WsFolder
New-Item -ItemType Directory -Force -Path $Workspace | Out-Null
$WsSrc = Join-Path $KitDir "workspace"
foreach ($item in Get-ChildItem $WsSrc) {
  $destItem = Join-Path $Workspace $item.Name
  if ($item.PSIsContainer) {
    New-Item -ItemType Directory -Force -Path $destItem | Out-Null
    foreach ($sub in Get-ChildItem $item.FullName) {
      $subDest = Join-Path $destItem $sub.Name
      if (-not (Test-Path $subDest)) { Copy-Item -Recurse $sub.FullName $subDest }
    }
  } else {
    Copy-Item $item.FullName $destItem -Force
  }
}
Copy-Item (Join-Path $KitDir "HUONG-DAN-SALE.md") (Join-Path $Workspace "HUONG-DAN-SALE.md") -Force
Say "[OK] Thu muc lam viec rieng biet ($Company): $Workspace" Green

$Tool = Join-Path $HOME ".claude\skills\standalone-video-editor\scripts\standalone-video-edit.mjs"
try { node $Tool doctor } catch {}
if (Ask "`nCai whisper.cpp de AI chep loi tieng Viet offline (~190MB, chi cai 1 lan)?") {
  node $Tool setup
}

Say "`n=== HOAN TAT! MO THU MUC RIENG CUA $($Company.ToUpper()): $Workspace ===" Green
Read-Host "Nhan Enter de dong"
