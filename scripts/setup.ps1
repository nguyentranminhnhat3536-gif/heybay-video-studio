#!/usr/bin/env pwsh
$ErrorActionPreference = "Stop"

Write-Host "`n=== AI Video Editor Kit — Windows Setup ===`n" -ForegroundColor Cyan

# 1. Verify Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "[FAIL] Node.js (>= 20, recommended >= 22) is required. Install via: winget install OpenJS.NodeJS.LTS" -ForegroundColor Red
  exit 1
}

# 2. Verify FFmpeg
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  Write-Host "[WARN] FFmpeg not found on PATH." -ForegroundColor Yellow
  Write-Host "       Install it with: winget install --id Gyan.FFmpeg -e" -ForegroundColor Yellow
}

# 3. Create .env from example if missing
if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
  Copy-Item ".env.example" ".env"
  Write-Host "[OK] Created .env from .env.example (optional: add GROQ_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY / ELEVENLABS_API_KEY)" -ForegroundColor Green
}

# 4. Sync all AI model adapters (Claude, Gemini/Antigravity, Codex, Cursor, Windsurf, Copilot, Cline, Plugin, Universal Prompt)
Write-Host "`nSyncing multi-AI adapters and skills..." -ForegroundColor Cyan
node scripts/sync-agents.mjs

# 5. Run environment doctor
Write-Host "`nRunning environment doctor..." -ForegroundColor Cyan
node scripts/doctor.mjs

Write-Host "`nSetup complete! Open this folder in ANY AI coding agent (Claude Code/Desktop, Antigravity, Gemini CLI, Codex, Cursor, Windsurf, Copilot, Cline, OpenCode) or register mcp/server.mjs.`n" -ForegroundColor Green
