import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createSalonApp } from './vas/server/http/salon-app.mjs';

const base = dirname(fileURLToPath(import.meta.url));
const servicePort = 4173;
const salonPort = 4174;
const serviceOrigin = `http://127.0.0.1:${servicePort}`;
const salonUrl = `http://127.0.0.1:${salonPort}/`;
const app = createSalonApp({ serviceOrigin, salonPort });

const child = spawn(process.execPath, ['local.mjs', '--port', String(servicePort)], {
  cwd: resolve(base, 'vas'),
  stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
});

let server;

function onListening() {
  console.log(`Сайт салона: ${salonUrl}\nVAS: ${serviceOrigin}/\nAdmin: ${serviceOrigin}/admin`);
  if (process.platform !== 'win32') return;

  const opener = spawn('explorer.exe', [salonUrl], { stdio: 'ignore', windowsHide: true });
  opener.on('error', () => console.log(serviceOrigin));
  opener.unref();
}

function stop() {
  server?.close();
  child.kill();
}

// The salon must not open before the booking service has initialized its database.
child.once('message', () => {
  server = app.listen(salonPort, '127.0.0.1');
  server.once('listening', onListening);
  server.on('error', (error) => {
    console.error(error.message);
    child.kill();
    process.exitCode = 1;
  });
});

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('exit', (code) => {
  if (server?.listening) server.close();
  process.exitCode = code || process.exitCode || 0;
});
