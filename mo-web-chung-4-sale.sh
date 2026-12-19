#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f ".env" ]; then
  cat << 'EOF' > .env
HOST=0.0.0.0
PORT=3456
STUDIO_ACCESS_TOKEN=heybay2026
HEYBAY_ACCESS_TOKEN=heybay2026
EOF
fi

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || ipconfig getifaddr en0 2>/dev/null || echo 'localhost')"

echo "============================================================"
echo "  HEYBAY AI VIDEO STUDIO — WEB CHUNG CHO 4 SALE"
echo "  - Tren may nay:          http://localhost:3456/heybay"
echo "  - May Win cu / may khac: http://${LAN_IP}:3456/heybay"
echo "  - Mat khau mac dinh:     heybay2026 (sua trong file .env)"
echo "============================================================"

npm run vps:start
