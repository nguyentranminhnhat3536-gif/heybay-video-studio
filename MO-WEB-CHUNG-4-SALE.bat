@echo off
chcp 65001 >nul
title HeyBay AI Video Studio - Web Chung 4 Sale
cd /d "%~dp0"

echo.
echo ============================================================
echo   HEYBAY AI VIDEO STUDIO - KHOI DONG WEB CHUNG CHO 4 SALE
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] May nay chua cai Node.js!
  echo Hay bam dup file CAI-DAT.bat truoc (chi can lam 1 lan).
  echo.
  pause
  exit /b 1
)

if not exist ".env" (
  echo [1/3] Tao file cau hinh .env mac dinh...
  > ".env" echo HOST=0.0.0.0
  >> ".env" echo PORT=3456
  >> ".env" echo STUDIO_ACCESS_TOKEN=heybay2026
  >> ".env" echo HEYBAY_ACCESS_TOKEN=heybay2026
)

set "LAN_IP="
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1 -ExpandProperty IPAddress)" 2^>nul`) do set "LAN_IP=%%I"

if "%LAN_IP%"=="" set "LAN_IP=<IP-MAY-NAY>"

echo [2/3] Mo cong Firewall 3456 (neu co quyen Admin)...
netsh advfirewall firewall add rule name="HeyBay Video Studio 3456" dir=in action=allow protocol=TCP localport=3456 >nul 2>nul

echo.
echo ============================================================
echo   DA SAN SANG! GUI LINK NAY CHO 4 BAN SALE (CUNG WIFI/LAN):
echo.
echo     - Tren may nay:          http://localhost:3456/heybay
echo     - May Win cu / may khac: http://%LAN_IP%:3456/heybay
echo.
echo     - Mat khau mac dinh:     heybay2026
echo       (muon doi mat khau thi sua trong file .env)
echo.
echo   * Lan dau mo web -> bam nut Cai dat AI (goc phai) -> chon
echo     tai khoan Claude CLI / Gemini CLI / API Key 1 lan duy nhat.
echo   * GIU CUA SO DEN NAY MO KHI TEAM DANG LAM VIDEO!
echo ============================================================
echo.

start "" "http://localhost:3456/heybay"
npm run vps:start
pause
