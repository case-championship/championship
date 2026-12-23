import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createSalonApp } from './client-demo/server/app.mjs';

const servicePort = 4173;
const salonPort = 4174;
const serviceOrigin = `http://127.0.0.1:${servicePort}`;
const salonUrl = `http://127.0.0.1:${salonPort}/`;

const service = spawn(process.execPath, ['local.mjs', '--port', String(servicePort)], {
  cwd: fileURLToPath(new URL('./vas-service/', import.meta.url)),
  stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
});

// The service inherited its environment. Do not pass DB or SMTP credentials to the demo or browser.
for (const name of Object.keys(process.env)) {
  if (/^(PG[A-Z_]+|POSTGRES_.*|SMTP_.*|VAS_TELEGRAM_BOT_TOKEN|DATABASE_URL)$/i.test(name)) delete process.env[name];
}

const app = createSalonApp({ serviceOrigin, salonPort });
let salonServer;
let stopping = false;

function stop() {
  if (stopping) return;
  stopping = true;
  salonServer?.close();
  if (service.exitCode === null && !service.killed) service.kill();
}

function showSites() {
  console.log(
    `Демо-сайт салона: ${salonUrl}\nСервис VAS': ${serviceOrigin}/\nКабинет администратора: ${serviceOrigin}/admin`,
  );
  if (process.platform !== 'win32') return;

  const browser = spawn('explorer.exe', [salonUrl], { stdio: 'ignore', windowsHide: true });
  browser.on('error', () => console.log(`Откройте сайт салона в браузере: ${salonUrl}`));
  browser.unref();
}

// Let the service verify its database before the demo site opens in the browser.
service.on('message', (message) => {
  if (message !== 'ready' || stopping || salonServer) return;
  salonServer = app.listen(salonPort, '127.0.0.1');
  salonServer.once('listening', showSites);
  salonServer.once('error', (error) => {
    console.error(`Не удалось запустить сайт салона: ${error.message}`);
    process.exitCode = 1;
    stop();
  });
});

service.once('error', (error) => {
  console.error(`Не удалось запустить VAS': ${error.message}`);
  process.exitCode = 1;
  stop();
});
service.once('exit', (code) => {
  const unexpectedExit = !stopping;
  stop();
  if (unexpectedExit) process.exitCode = code ?? 1;
});

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
