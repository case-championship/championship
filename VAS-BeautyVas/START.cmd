@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0vas-service" || goto failed

if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS with npm from https://nodejs.org/
  goto failed
)

if not exist "node_modules\pg\package.json" goto installService
if not exist "node_modules\bcryptjs\package.json" goto installService
if not exist "node_modules\nodemailer\package.json" goto installService
if exist "node_modules\express\package.json" goto serviceReady
:installService
call npm.cmd ci --omit=dev --ignore-scripts --no-audit --no-fund
if errorlevel 1 goto failed

:serviceReady
if /I "%~1"=="--add-admin" goto launch
cd /d "%~dp0client-demo" || goto failed
if exist "node_modules\express\package.json" goto launch
call npm.cmd ci --omit=dev --ignore-scripts --no-audit --no-fund
if errorlevel 1 goto failed

:launch
cd /d "%~dp0vas-service" || goto failed
if /I "%~1"=="--add-admin" (
  node scripts\launcher.mjs --add-admin
) else (
  node scripts\launcher.mjs
)
if errorlevel 1 goto failed
exit /b 0

:failed
pause
exit /b 1
