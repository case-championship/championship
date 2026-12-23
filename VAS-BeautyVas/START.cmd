@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0vas"
if exist "C:\Program Files\nodejs\node.exe" set "PATH=C:\Program Files\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS from https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules\pg\package.json" goto install
if not exist "node_modules\bcryptjs\package.json" goto install
if not exist "node_modules\nodemailer\package.json" goto install
if exist "node_modules\express\package.json" goto run
:install
  call npm.cmd ci --omit=dev --ignore-scripts --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
:run
node scripts\launcher.mjs %1
if errorlevel 1 (
  pause
  exit /b 1
)
