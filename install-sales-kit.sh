#!/usr/bin/env bash
# Bo cai Sales Video Kit cho macOS / Linux (tach biet rieng theo KIT-META.json: Video-Sale-HeyBay vs Video-Sale-HeySoft)
set -euo pipefail
KIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STAMP="$(date +%Y%m%d-%H%M%S)"

WS_FOLDER="Video-Sale-HeyBay"
TOOLKIT_NAME=".heybay-video-kit"
if [ -f "$KIT_DIR/KIT-META.json" ] && command -v node >/dev/null 2>&1; then
  WS_FOLDER="$(node -e "console.log(JSON.parse(require('fs').readFileSync('$KIT_DIR/KIT-META.json','utf8')).workspaceFolderName || 'Video-Sale-HeyBay')")"
  TOOLKIT_NAME="$(node -e "console.log(JSON.parse(require('fs').readFileSync('$KIT_DIR/KIT-META.json','utf8')).toolkitDirName || '.heybay-video-kit')")"
fi

echo "=== CAI DAT $WS_FOLDER (macOS / Linux) ==="
command -v node >/dev/null 2>&1 || { echo "[LOI] Can cai Node.js >= 20 truoc."; exit 1; }

if [ -d "$KIT_DIR/plugins/ai-video-editor" ]; then
  mkdir -p "$HOME/.gemini/config/plugins"
  rm -rf "$HOME/.gemini/config/plugins/ai-video-editor"
  cp -R "$KIT_DIR/plugins/ai-video-editor" "$HOME/.gemini/config/plugins/ai-video-editor"
fi

for DEST in "$HOME/.claude/skills" "$HOME/.agents/skills"; do
  mkdir -p "$DEST"
  for SK in "$KIT_DIR/skills"/*; do
    [ -d "$SK" ] || continue
    NAME="$(basename "$SK")"
    rm -rf "$DEST/$NAME"
    cp -R "$SK" "$DEST/$NAME"
  done
done

rm -rf "$HOME/$TOOLKIT_NAME"
cp -R "$KIT_DIR/toolkit" "$HOME/$TOOLKIT_NAME"

WS="$HOME/Documents/$WS_FOLDER"
mkdir -p "$WS/SOURCE" "$WS/Cảnh trám hoặc hình ảnh minh họa" "$WS/SẢN PHẨM" "$WS/_lam-viec" "$WS/STYLE MẪU"
cp -Rn "$KIT_DIR/workspace/"* "$WS/" 2>/dev/null || true
cp -f "$KIT_DIR/workspace/CONG-TY.txt" "$WS/CONG-TY.txt"
cp -f "$KIT_DIR/workspace/AGENTS.md" "$WS/AGENTS.md"
cp -f "$KIT_DIR/workspace/CLAUDE.md" "$WS/CLAUDE.md"
cp -f "$KIT_DIR/workspace/GEMINI.md" "$WS/GEMINI.md"
cp -f "$KIT_DIR/HUONG-DAN-SALE.md" "$WS/HUONG-DAN-SALE.md"
echo "[OK] Workspace ready -> $WS"
