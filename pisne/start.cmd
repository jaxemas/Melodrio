@echo off
rem Spustí Melodrio Písně s klíčem a portem z .env (viz .env.example).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nebyl nalezen. Nainstaluj Node.js 20 nebo novější.
  pause
  exit /b 1
)
node server.js
pause
