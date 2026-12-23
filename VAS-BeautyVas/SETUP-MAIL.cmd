@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0vas-service" || goto failed
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 goto failed
if exist "node_modules\nodemailer\package.json" goto run
call npm.cmd ci --omit=dev --ignore-scripts --no-audit --no-fund
if errorlevel 1 goto failed
:run
node scripts\setup-mail.mjs
set "code=%errorlevel%"
pause
exit /b %code%
:failed
echo Install Node.js 24 LTS and try again.
pause
exit /b 1
