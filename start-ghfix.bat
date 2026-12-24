@echo off
rem ghfix: start local SNI-bypass proxy and open a dedicated Edge window
cd /d "%~dp0"
start "ghfix-proxy" /min node proxy.js
timeout /t 1 /nobreak >nul
start "" "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --proxy-server="http://127.0.0.1:8899" --ignore-certificate-errors --user-data-dir="%~dp0edge-profile" --no-first-run --no-default-browser-check "https://github.com/Papman007/GDDXX-Jarvis"
