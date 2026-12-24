import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { get as httpGet } from 'node:http';
import { randomUUID } from 'node:crypto';
import { checkActionBody, checkEnvelope } from '../server/http/protocol.mjs';
import { createApp } from '../server/http/app.mjs';
import { createSalonApp } from '../../client-demo/server/app.mjs';
import { fresh } from './postgres-fixture.mjs';

const registration = {
  action: 'register',
  slug: 'branch-1',
  name: 'Ирина О’Брайен & Ко',
  email: 'irina+booking@example.invalid',
  password: 'practice-only-password',
  consentVersion: 'personal-data-2026-12-23-v1',
  consent: true,
};
const line = { service: 's-1-2', master: 'm-3', min: 30, price: 450 };
const valid = (body) => checkActionBody(body, JSON.stringify(body).length);
const denied = (fn, status = 400) => assert.throws(fn, (err) => err.status === status);

test('Типы, размеры, допустимые поля и вложенные записи проверяются до обращения к базе', () => {
  valid(registration);
  valid({
    action: 'groupSlots',
    mode: 'child',
    together: true,
    members: [{ service: 's-1-2' }, { service: 's-1-3', master: null }],
  });
  valid({ action: 'book', items: [line], day: '2028-02-29', start: 945 });
  const ordinaryReview = {
    action: 'review',
    id: 'visit-1',
    master: 'm-3',
    punctuality: 4,
    politeness: 5,
    quality: 4,
    comment: 'Длина < 10 см, всё отлично.\nСпасибо!',
  };
  valid(ordinaryReview);
  for (const body of [
    { ...registration, consent: 'true' },
    { ...registration, isActivated: true },
    { ...registration, email: 'two addresses' },
    { ...registration, phone: '123-abc' },
    { ...registration, password: 'а'.repeat(38) },
    { ...ordinaryReview, quality: 4.5 },
    { ...ordinaryReview, comment: 'я'.repeat(501) },
    { action: 'book', items: [line], day: '2027-02-29', start: 540 },
    { action: 'book', items: [{ ...line, price: '450' }], day: '2028-01-15', start: 540 },
    { action: 'slots', items: [{ ...line, extra: 7 }] },
    { action: 'state', slug: {} },
    {
      action: 'groupSlots',
      mode: 'family',
      together: true,
      members: Array(6).fill({ service: 's-1-2' }),
    },
    { action: 'master', rates: { example: { price: -1, min: 30 } } },
    { action: 'overtime', slug: 'branch-1', master: 'm-3', day: '2028-12-01', extraMinutes: 13 },
  ])
    denied(() => valid(body));
  denied(() => valid({ action: 'unknownAction' }), 404);
});

test('API принимает только JSON UTF-8 с разрешённого источника', () => {
  const send = (type, origin = 'https://vas.example.invalid') =>
    checkEnvelope('POST', origin, 'https://vas.example.invalid', type, 20);
  send('application/json; charset=utf-8');
  for (const type of [
    'application/xml',
    'text/xml',
    'text/plain',
    'application/json; charset=utf-16',
    'application/x-www-form-urlencoded',
  ])
    denied(() => send(type), 415);
  denied(() => send('application/json', 'https://other.invalid'), 403);
});

async function serve(t, app) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(
    () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  );
  return 'http://127.0.0.1:' + server.address().port;
}
test('Публичное развёртывание без админа не открывает первичную настройку; локальная установка работает', async (t) => {
  const db = await fresh(t);
  await db.query('DELETE FROM public.employees WHERE role_id=1');
  const previous = process.env.VAS_PUBLIC_URL;
  t.after(() => {
    if (previous === undefined) delete process.env.VAS_PUBLIC_URL;
    else process.env.VAS_PUBLIC_URL = previous;
  });
  const publicOrigin = 'https://salon.example.invalid';
  process.env.VAS_PUBLIC_URL = publicOrigin;
  const remote = await serve(t, createApp({ db, port: 0 }));
  const call = (base, body, forwarded = false) =>
    fetch(base + '/api', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: forwarded ? publicOrigin : base,
        ...(forwarded
          ? { 'X-Forwarded-Host': 'salon.example.invalid', 'X-Forwarded-Proto': 'https' }
          : {}),
      },
      body: JSON.stringify(body),
    });
  assert.equal((await (await call(remote, { action: 'state' }, true)).json()).setup, false);
  const admin = {
    action: 'setup',
    name: 'Локальный администратор',
    email: 'setup@example.invalid',
    password: randomUUID(),
  };
  assert.equal((await call(remote, admin, true)).status, 403);
  delete process.env.VAS_PUBLIC_URL;
  const local = await serve(t, createApp({ db, port: 0 }));
  assert.equal((await (await call(local, { action: 'state' })).json()).setup, true);
  assert.equal((await call(local, admin)).status, 200);
});

test('Обе страницы запрещают исполнение встроенных скриптов, обычный клиент работает без него', async (t) => {
  const service = await serve(t, createApp({ db: null, port: 0 }));
  const demo = await serve(t, createSalonApp());
  for (const [url, opts] of [
    [service + '/', {}],
    [demo + '/assets/branding.js', { headers: { Host: 'localhost:4174' } }],
  ]) {
    const res = await new Promise((resolve, reject) => {
      httpGet(url, opts, (response) => {
        response.resume();
        resolve(response);
      }).on('error', reject);
    });
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['content-security-policy'], /script-src 'self';/);
    assert.match(res.headers['content-security-policy'], /object-src 'none'/);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
  }
  const res = await fetch(service + '/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/xml' },
    body: '<notice/>',
  });
  assert.equal(res.status, 415);
});
