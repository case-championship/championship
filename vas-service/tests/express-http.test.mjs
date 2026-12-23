import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { hash } from 'bcryptjs';

import { createApp } from '../server/http/app.mjs';
import { createSalonApp } from '../../client-demo/server/app.mjs';
import { createMailer } from '../server/email/mailer.mjs';
import { fresh } from './postgres-fixture.mjs';
import { childTeam } from './child-team-fixture.mjs';
import { smtpSink } from './smtp-sink.mjs';
import { activationLink, testLink } from './registered-session-fixture.mjs';

const branch = 'branch-1';
const consentVersion = 'personal-data-2026-12-23-v1';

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

async function service(t, db) {
  return serve(t, createApp({ db, port: 0, preview: false }));
}

// This also lets us express the Host independently of the ephemeral listening port.
function requestAt(origin, path, host, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = request(origin + path, { method, headers: { Host: host } }, (res) => {
      const parts = [];
      res.on('data', (part) => parts.push(part));
      res.on('error', reject);
      res.on('end', () =>
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(parts).toString('utf8'),
        }),
      );
    });
    req.on('error', reject);
    req.end();
  });
}

function browser(origin) {
  let cookie = '';
  const visit = async (action, fields = {}, expected = 200) => {
    const res = await fetch(origin + '/api', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Origin: origin,
        Cookie: cookie,
      },
      body: JSON.stringify({ action, slug: branch, ...fields }),
    });
    assert.match(res.headers.get('content-type'), /application\/json/);
    const data = await res.json();
    assert.equal(res.status, expected, action + ': ' + (data.error || ''));
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { data, setCookie };
  };
  visit.followActivation = async (link) => {
    const res = await fetch(origin + link.pathname + link.search, {redirect:'manual', headers:{Cookie:cookie}});
    const setCookie = res.headers.get('set-cookie');
    if(setCookie) cookie=setCookie.split(';')[0];
    return {status:res.status,setCookie,location:res.headers.get('location')};
  };
  return visit;
}

test('Express: страница записи и статические файлы; контракт ошибок API и ограничений на запрос', async (t) => {
  const db = await fresh(t);
  const base = await service(t, db);
  for (const path of ['/', '/admin', '/admin/', '/s/branch-1', '/salon/branch-1/']) {
    const res = await fetch(base + path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.match(await res.text(), /app\.js/);
  }
  const css = await fetch(base + '/style.css', { method: 'HEAD' });
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type'), /text\/css/);
  assert.equal(css.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(await css.text(), '');
  for (const path of ['/unknown', '/package.json', '/server/http/app.mjs', '/not-found.css']) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  assert.equal((await requestAt(base, '/', 'other.invalid')).status, 403);

  const invalid = [
    { method: 'GET', status: 405 },
    { method: 'PUT', status: 405 },
    { method: 'POST', origin: 'https://other.invalid', body: '{}', status: 403 },
    { method: 'POST', type: 'text/plain', body: '{}', status: 415 },
    { method: 'POST', body: '{', status: 400 },
    { method: 'POST', body: '[]', status: 400 },
    {
      method: 'POST',
      body: JSON.stringify({ action: 'state', note: 'x'.repeat(50000) }),
      status: 413,
    },
    {
      method: 'POST',
      body: JSON.stringify({ action: 'portfolioSave', image: 'x'.repeat(500000) }),
      status: 413,
    },
  ];
  for (const { method, origin, type, body, status } of invalid) {
    const res = await fetch(base + '/api', {
      method,
      body,
      headers: { 'Content-Type': type || 'application/json', Origin: origin || base },
    });
    assert.equal(res.status, status);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.match(res.headers.get('content-type'), /application\/json/);
    assert.ok((await res.json()).error);
  }
});

test('Express: клиент подтверждает почту, повторно входит, создаёт запись и получает письмо', async (t) => {
  const db = await fresh(t);
  const team = await childTeam(db);
  const sink = await smtpSink();
  const mailer = createMailer(db, {
    env: {
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(sink.port),
      SMTP_SECURE: 'false',
      SMTP_REQUIRE_TLS: 'false',
      SMTP_FROM: 'vas@example.invalid',
    },
  });
  // Release the worker before fresh() closes its pool, even when an assertion fails.
  try {
    db.mailer = mailer;
    const base = await service(t, db);
    const visit = browser(base);
    const credentials = { email: randomUUID() + '@example.invalid', password: randomUUID() };
    const register = await visit('register', {
      ...credentials,
      name: 'Тест HTTP',
      consent: true,
      consentVersion,
    });
    assert.equal(register.setCookie, null);
    assert.equal(register.data.activationRequired, true);
    assert.equal((await visit('state')).data.user, null);

    await mailer.kick();
    assert.equal(sink.messages.length, 1);
    const verification = sink.messages[0];
    assert.equal(verification.recipient, credentials.email);
    const link = activationLink(verification.body);
    assert.ok(verification.html.includes('href="'+link.href+'"'));
    assert.match(verification.headers,/multipart\/alternative/i);
    assert.equal(link.pathname, '/activate');
    assert.equal((await db.query('SELECT is_activated FROM public.clients WHERE email=$1',[credentials.email])).rows[0].is_activated,false);
    link.searchParams.set('returnTo','https://other.invalid/');
    const redirected = await visit.followActivation(link);
    assert.equal(redirected.status,303);
    assert.equal(redirected.location,'/s/branch-1?activation=success');
    for (const attr of ['HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=604800']) {
      assert.ok(redirected.setCookie.includes(attr), 'Missing session cookie attribute: ' + attr);
    }
    const verified=await visit('state');
    assert.equal(verified.data.user.role,'client');
    assert.equal((await db.query('SELECT is_activated FROM public.clients WHERE email=$1',[credentials.email])).rows[0].is_activated,true);
    const replay=await browser(base).followActivation(link);
    assert.equal(replay.setCookie,null);
    assert.equal(new URL(replay.location,base).origin,base);
    assert.equal(new URL(replay.location,base).searchParams.get('activation'),'invalid');
    assert.ok((await visit('logout')).setCookie.includes('Max-Age=0'));
    assert.equal((await visit('state')).data.user, null);
    const state = (await visit('login', credentials)).data;
    assert.equal(state.user.id, verified.data.user.id);

    const master = state.masters.find((m) => m.id === 'm-' + team.masterIds[0]);
    const svc = state.services.find((s) => s.id === team.adult);
    const items = [{ service: svc.id, master: master.id, ...master.rates[svc.id] }];
    const { slots } = (await visit('slots', { items })).data;
    const [day, [start]] = Object.entries(slots)
      .slice(1)
      .find(([, list]) => list.length);
    const { confirmed, emailQueued } = (await visit('book', { items, day, start })).data;
    assert.ok(confirmed);
    assert.equal(emailQueued, true);
    await visit('book', { items, day, start }, 409);

    await mailer.kick();
    assert.equal(sink.messages.length, 2);
    const appointment = sink.messages[1];
    assert.equal(appointment.recipient, credentials.email);
    const date = day.split('-').reverse().join('.');
    const time = [Math.floor(start / 60), start % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':');
    for (const value of [date, time, svc.name, master.name])
      { assert.ok(appointment.body.includes(value)); assert.ok(appointment.html.includes(value)); }
    assert.match(appointment.headers,/multipart\/alternative/i);
    assert.ok((await visit('state')).data.visits.some((v) => v.id === confirmed));
    assert.equal((await browser(base)('state')).data.user, null);
  } finally {
    await mailer.stop();
    await sink.stop();
  }
});

test('Ссылка второго филиала: просмотр заголовков не активирует аккаунт, переход возвращает именно в его филиал', async (t) => {
  const db = await fresh(t);
  const base = await service(t, db);
  const client = browser(base), email = randomUUID() + '@example.invalid';
  await client('register', {
    slug: 'branch-2', email, password: randomUUID(), name: 'Другой филиал', consent: true, consentVersion,
  });
  const link = await testLink(db, email);
  const path = link.pathname + link.search, options = {redirect:'manual'};
  const preview = await fetch(base + path, {...options,method:'HEAD'});
  assert.equal(preview.status,204);assert.equal(preview.headers.get('set-cookie'),null);
  const prefetch = await fetch(base + path, {...options,headers:{'Sec-Purpose':'prefetch'}});
  assert.equal(prefetch.status,204);assert.equal(prefetch.headers.get('set-cookie'),null);
  const dormant=(await db.query('SELECT is_activated FROM public.clients WHERE email=$1',[email])).rows[0];
  assert.equal(dormant.is_activated,false);
  link.searchParams.set('redirect','https://other.invalid/');
  const opened=await client.followActivation(link);
  assert.equal(opened.status,303);assert.equal(opened.location,'/s/branch-2?activation=success');
  assert.ok(opened.setCookie);
});

test('Express: личный кабинет мастера публикует фотографию, доступную в открытом портфолио', async (t) => {
  const db = await fresh(t);
  const base = await service(t, db);
  const team = await childTeam(db);
  const id = team.masterIds[0];
  const credentials = { email: randomUUID() + '@example.invalid', password: randomUUID() };
  const employee = await db.query(
    `INSERT INTO public.employees(last_name, first_name, email, password_hash, role_id, branch_id)
     VALUES ('Тест', 'Портфолио', $1, $2, 2, 1) RETURNING id`,
    [credentials.email, await hash(credentials.password, 5)],
  );
  await db.query(
    'INSERT INTO vas_app.employee_options(employee_id, master_id, active) VALUES($1, $2, true)',
    [employee.rows[0].id, id],
  );

  const owner = browser(base);
  const guest = browser(base);
  assert.equal((await owner('login', credentials)).data.user.role, 'master');
  const bytes = await readFile(new URL('../public/atelier.webp', import.meta.url));
  const image = 'data:image/webp;base64,' + bytes.toString('base64');
  // Larger than the ordinary JSON limit and valid under the dedicated portfolio limit.
  assert.ok(image.length > 50000 && image.length < 500000);
  const work = { title: 'Пробная работа', description: 'Фотография для проверки HTTP', image };
  await guest('portfolioSave', work, 401);
  const { works } = (await owner('portfolioSave', work)).data;
  assert.equal(works.length, 1);
  const publicProfile = (await guest('masterPortfolio', { master: 'm-' + id })).data;
  assert.equal(publicProfile.works[0].image, image);
  assert.equal(publicProfile.works[0].title, work.title);
  assert.equal(publicProfile.master.id, 'm-' + id);
  await owner('portfolioDelete', { id: works[0].id });
  assert.deepEqual((await guest('masterPortfolio', { master: 'm-' + id })).data.works, []);
});

test('Express: витрина салона берёт данные из сервиса и ведёт на запись нужного филиала', async (t) => {
  const db = await fresh(t);
  const api = await service(t, db);
  const host = 'localhost:4174';
  const base = await serve(t, createSalonApp({ serviceOrigin: api, salonPort: 4174 }));
  const address = 'Проспект, 10 & 12';
  await db.query('UPDATE public.branches SET address=$1 WHERE id=2', [address]);
  const home = await requestAt(base, '/?branch=branch-2', host);
  assert.equal(home.status, 200);
  assert.match(home.headers['content-type'], /text\/html/);
  assert.ok(home.body.includes('Проспект, 10 &amp; 12'));
  assert.ok(home.body.includes(api + '/s/branch-2?auth=register'));
  assert.ok(home.body.includes(api + '/s/branch-2"'));
  const asset = await requestAt(base, '/style.css', host, 'HEAD');
  assert.equal(asset.status, 200);
  assert.match(asset.headers['content-type'], /text\/css/);
  assert.equal(asset.body, '');
  for (const path of [
    '/?branch=unknown-branch',
    '/?branch=bad.name',
    '/package.json',
    '/assets/missing.webp',
  ]) {
    assert.equal((await requestAt(base, path, host)).status, 404, path);
  }
  assert.equal((await requestAt(base, '/', 'other.invalid')).status, 404);
});
