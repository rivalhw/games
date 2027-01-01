@echo off
cd /d "%~dp0"
echo Starting Gilded Table (Texas Hold'em) game server...
echo Open the "Phone:" address below in your phone browser (same Wi-Fi).
powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1
pause
