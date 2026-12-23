@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || goto failed
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node.exe >nul 2>nul || goto missing
where npm.cmd >nul 2>nul || goto missing
if not exist "vas-service\node_modules\express\package.json" (
  call npm.cmd ci --prefix vas-service --omit=dev --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto failed
)
if not exist "client-demo\node_modules\express\package.json" (
  call npm.cmd ci --prefix client-demo --omit=dev --ignore-scripts --no-audit --no-fund
  if errorlevel 1 goto failed
)
if not exist "tunnel\node_modules\localtunnel\package.json" (
  echo Installing LocalTunnel...
  call npm.cmd install --prefix tunnel --ignore-scripts --omit=dev --no-audit --no-fund
  if errorlevel 1 goto failed
)
node start-tunnel.mjs
if errorlevel 1 goto failed
exit /b 0
:missing
echo Install Node.js 24 LTS with npm from https://nodejs.org/
:failed
echo LocalTunnel startup failed. See the message above.
pause
exit /b 1
