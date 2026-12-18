#!/usr/bin/env bash
set -euo pipefail

echo ""
echo "=== AI Video Editor Kit — Setup (macOS / Linux) ==="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[FAIL] Node.js (>= 20, recommended >= 22) is required."
  exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "[WARN] FFmpeg not found on PATH."
  echo "       macOS: brew install ffmpeg | Ubuntu/Debian: sudo apt install ffmpeg"
fi

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp ".env.example" ".env"
  echo "[OK] Created .env from .env.example (optional: fill any transcription API key)"
fi

echo ""
echo "Syncing multi-AI adapters and skills..."
node scripts/sync-agents.mjs

echo ""
echo "Running environment doctor..."
node scripts/doctor.mjs

echo ""
echo "Setup complete! Open this folder in ANY AI coding agent (Claude, Gemini/Antigravity, Codex, Cursor, Windsurf, Copilot, Cline, OpenCode) or connect mcp/server.mjs."
