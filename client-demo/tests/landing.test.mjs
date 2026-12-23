import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const directory = fileURLToPath(new URL('../', import.meta.url));

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

async function stopServer(server) {
  await new Promise((resolve) => server.close(resolve));
}

function showcase(id) {
  return {
    salon: {
      id,
      name: 'Салон ' + id,
      address: 'Набережная, 12',
      hasHours: true,
      open: 540,
      close: 1200,
      phone: '+7 (999) 000-00-00',
      logoUrl: '/logo.webp',
    },
    services: [{ id: 's1', name: 'Стрижка', category: 'Волосы' }],
    masters: [{ name: 'Тест Мастер', job: 'Стилист', rates: { s1: { price: 1800 } } }],
  };
}

test('standalone landing obtains data only from the VAS HTTP API and preserves the selected branch', async (t) => {
  const calls = [];
  let defaultAvailable = true;
  const upstream = createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/api') {
      res.writeHead(400).end();
      return;
    }
    const parts = [];
    for await (const part of req) parts.push(part);
    const { action, slug } = JSON.parse(Buffer.concat(parts));
    calls.push([action, slug]);
    res.setHeader('content-type', 'application/json');
    if (action === 'directory') return res.end(JSON.stringify({ salons: [{ id: 'branch-2' }] }));
    if (
      action !== 'showcase' ||
      !(slug === 'branch-2' || (slug === 'branch-1' && defaultAvailable))
    ) {
      return res.writeHead(404).end('{}');
    }
    res.end(JSON.stringify(showcase(slug)));
  });
  const api = 'http://127.0.0.1:' + (await listen(upstream));
  t.after(() => stopServer(upstream));

  const reservation = createServer();
  const port = await listen(reservation);
  await stopServer(reservation);
  const demo = 'http://127.0.0.1:' + port;
  const processHandle = spawn(process.execPath, ['local.mjs'], {
    cwd: directory,
    env: { ...process.env, CLIENT_DEMO_PORT: String(port), VAS_SERVICE_URL: api + '/' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exit = once(processHandle, 'close');
  t.after(async () => {
    processHandle.kill();
    await exit;
  });
  let ready = false;
  for (let n = 0; n < 100; n++) {
    try {
      if ((await fetch(demo + '/style.css')).ok) {
        ready = true;
        break;
      }
    } catch {
      /* Wait for the process to bind. */
    }
    if (processHandle.exitCode !== null) break;
    await delay(50);
  }
  assert.ok(ready, 'standalone server started');
  const first = await fetch(demo);
  assert.equal(first.status, 200);
  const page = await first.text();
  for (const fragment of [
    'Салон branch-1',
    'Набережная, 12',
    '09:00 – 20:00',
    'tel:+79990000000',
    'Стрижка',
    'Тест Мастер',
    api + '/logo.webp',
    api + '/s/branch-1?auth=register',
  ])
    assert.ok(page.includes(fragment), fragment);
  assert.match(page, /1\s800 ₽/);

  const second = await fetch(demo + '/?branch=branch-2');
  const secondPage = await second.text();
  assert.ok(secondPage.includes('href="' + api + '/s/branch-2"'));
  assert.ok(!secondPage.includes('/s/branch-1'));

  const before = calls.length;
  assert.equal((await fetch(demo + '/?branch=unknown')).status, 404);
  assert.deepEqual(calls.slice(before), [['showcase', 'unknown']]);
  assert.equal((await fetch(demo + '/?branch=not.valid')).status, 404);
  assert.equal((await fetch(demo + '/server/app.mjs')).status, 404);
  assert.equal((await fetch(demo + '/package.json')).status, 404);

  // The Host request-header cannot be overridden by every fetch implementation.
  const { get } = await import('node:http');
  const blocked = await new Promise((resolve, reject) => {
    get(demo, { headers: { Host: 'wrong.example' } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    }).on('error', reject);
  });
  assert.equal(blocked, 404);

  defaultAvailable = false;
  const fallback = await fetch(demo);
  assert.ok((await fallback.text()).includes('Салон branch-2'));
  assert.deepEqual(calls.slice(-3), [
    ['showcase', 'branch-1'],
    ['directory', undefined],
    ['showcase', 'branch-2'],
  ]);
});
