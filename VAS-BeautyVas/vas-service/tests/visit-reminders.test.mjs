import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fresh } from './postgres-fixture.mjs';
import { childTeam } from './child-team-fixture.mjs';
import { api } from './registered-session-fixture.mjs';
import { smtpSink } from './smtp-sink.mjs';
import { createMailer, connectSmtpTransport, smtpSettings } from '../server/email/mailer.mjs';
import { reminderDue } from '../server/email/reminders.mjs';

const hour = 3600000;
test('Напоминание: границы 24 и 2 часа; у срочной записи нет второго письма', () => {
  const now = Date.now();
  assert.equal(+reminderDue(now + 36 * hour, now), now + 12 * hour);
  assert.equal(+reminderDue(now + 24 * hour, now), now);
  assert.equal(+reminderDue(now + 23 * hour, now), now + 21 * hour);
  assert.equal(+reminderDue(now + 2 * hour, now), now);
  assert.equal(reminderDue(now + 2 * hour - 1, now), null);
  assert.equal(reminderDue(now - hour, now), null);
});

test('SMTP: системный IPv4 сохраняет имя SNI и проверку сертификата', async () => {
  const env = {
    SMTP_HOST: 'localhost',
    SMTP_PORT: '465',
    SMTP_SECURE: 'true',
    SMTP_FROM: 'test@example.invalid',
    SMTP_USE_SYSTEM_IPV4: 'true',
  };
  const t = await connectSmtpTransport(smtpSettings(env), env);
  try {
    assert.equal(t.options.host, '127.0.0.1');
    assert.equal(t.options.servername, 'localhost');
    assert.equal(t.options.tls.servername, 'localhost');
    assert.equal(t.options.tls.rejectUnauthorized, true);
    assert.equal(t.options.secure, true);
  } finally {
    t.close();
  }
});

async function ready(t) {
  const db = await fresh(t),
    team = await childTeam(db),
    sink = await smtpSink();
  const env = {
    SMTP_HOST: 'localhost',
    SMTP_USE_SYSTEM_IPV4: 'true',
    SMTP_PORT: String(sink.port),
    SMTP_SECURE: 'false',
    SMTP_REQUIRE_TLS: 'false',
    SMTP_FROM: 'vas@example.invalid',
  };
  const makeMailer = () => createMailer(db, { env });
  const mailer = makeMailer();
  t.after(async () => {
    await mailer.stop();
    await sink.stop();
  });
  const owner = randomUUID() + '@example.invalid';
  let cookie = '';
  const run = async (action, fields = {}) => {
    const res = await api(
      new Request('http://localhost/api', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ action, slug: 'branch-1', ...fields }),
      }),
      db,
      true,
    );
    const data = await res.json();
    assert.equal(res.status, 200, action + ': ' + (data.error || ''));
    const session = res.headers.get('set-cookie');
    if (session) cookie = session.split(';')[0];
    return data;
  };
  await run('register', {
    name: 'Тестовый клиент',
    email: owner,
    password: randomUUID(),
    consent: true,
    consentVersion: 'personal-data-2026-12-23-v1',
  });
  const catalog = await run('state'),
    master = catalog.masters.find((m) => m.id === 'm-' + team.masterIds[0]);
  const items = [{ master: master.id, service: team.adult, ...master.rates[team.adult] }];
  const futureSlots = async (id) => {
    const { slots } = await run('slots', id ? { id } : { items });
    return Object.entries(slots)
      .slice(3)
      .find(([, ss]) => ss.length >= 8);
  };
  const list = async () =>
    (
      await db.query(
        "SELECT * FROM vas_app.email_outbox WHERE kind='reminder' AND recipient=$1 ORDER BY created_at,id",
        [owner],
      )
    ).rows;
  const forceDue = async () =>
    db.query(
      "UPDATE vas_app.email_outbox SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE recipient=$1 AND kind='reminder' AND failed_at IS NULL AND sent_at IS NULL",
      [owner],
    );
  const reminders = () =>
    sink.messages.filter((m) => m.body.includes('Напоминаем о предстоящем визите.'));
  return {
    db,
    run,
    owner,
    items,
    futureSlots,
    mailer,
    makeMailer,
    list,
    forceDue,
    reminders,
    team,
    sink,
  };
}
test('Напоминание: book и перенос перепланируют, два worker-а и повторный запуск отправляют одну актуальную карточку', async (t) => {
  const {
    db,
    run,
    owner,
    items,
    futureSlots,
    mailer,
    makeMailer,
    list,
    forceDue,
    reminders,
    sink,
  } = await ready(t);
  const [day, options] = await futureSlots();
  const { confirmed } = await run('book', { items, day, start: options[0] });
  let [job] = await list();
  assert.equal(+job.reminder_start - +job.next_attempt_at, 24 * hour);
  await mailer.kick();
  assert.equal(reminders().length, 0);
  await run('book', { id: confirmed, day, start: options[3] });
  const jobs = await list();
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].last_error, 'replanned');
  assert.equal(jobs[0].body, null);
  await mailer.kick();
  await forceDue();
  sink.failOnce();
  await mailer.kick();
  assert.equal(reminders().length, 0);
  assert.equal((await list())[1].attempts, 1);
  // A new pool connection and a new transport simulate process restart; two drains can race.
  await mailer.stop();
  const m1 = makeMailer(),
    m2 = makeMailer();
  try {
    await forceDue();
    await Promise.all([m1.kick(), m2.kick()]);
    await m1.kick();
    const [msg] = reminders();
    assert.equal(reminders().length, 1);
    assert.equal(msg.recipient, owner);
    assert.ok(msg.html.includes('Напоминание о записи'));
    const time = (n) =>
      String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
    assert.ok(msg.body.includes(time(options[3])));
    assert.ok(!(await list())[1].body);
    assert.ok((await list())[1].sent_at);
  } finally {
    await m1.stop();
    await m2.stop();
  }
});
test('Напоминание: отмена, отключение почты учётной записи или смена адреса не отправляют письмо', async (t) => {
  const { db, run, items, futureSlots, owner, mailer, list, forceDue, reminders } = await ready(t);
  const [day, ss] = await futureSlots();
  const { confirmed } = await run('book', { items, day, start: ss[0] });
  await run('cancel', { id: confirmed });
  await forceDue();
  await mailer.kick();
  assert.equal(reminders().length, 0);
  assert.equal((await list())[0].last_error, 'no-longer-applicable');
  await run('book', { items, day, start: ss[3] });
  await db.query('UPDATE public.clients SET is_activated=false WHERE email=$1', [owner]);
  await forceDue();
  await mailer.kick();
  assert.equal(reminders().length, 0);
  assert.equal((await list())[1].last_error, 'no-longer-applicable');
  await db.query('UPDATE public.clients SET is_activated=true WHERE email=$1', [owner]);
  await run('book', { items, day, start: ss[6] });
  await db.query('UPDATE public.clients SET email=$2 WHERE email=$1', [
    owner,
    'changed@example.invalid',
  ]);
  await forceDue();
  await mailer.kick();
  assert.equal(reminders().length, 0);
  assert.equal((await list())[2].last_error, 'no-longer-applicable');
});
test('Семья: одно напоминание на почту родителя с корректными услугами обоих участников', async (t) => {
  const { run, team, owner, mailer, list, forceDue, reminders } = await ready(t);
  const group = {
    mode: 'child',
    together: true,
    members: [{ service: team.adult }, { service: team.child }],
  };
  const { options } = await run('groupSlots', group);
  const [day, choices] = Object.entries(options)
    .slice(3)
    .find(([, ss]) => ss.length >= 2);
  const slot = choices[0];
  const out = await run('groupBook', { ...group, day, start: slot.start, selection: slot.members });
  assert.equal((await list()).length, 1);
  assert.equal((await list())[0].reminder_key, 'group:' + out.confirmedGroup);
  await forceDue();
  await mailer.kick();
  const [mail] = reminders();
  assert.equal(reminders().length, 1);
  assert.equal(mail.recipient, owner);
  for (const selection of slot.members) {
    assert.ok(mail.html.includes(selection.who));
    assert.ok(mail.body.includes(selection.name));
  }
  assert.ok(mail.body.includes('Ребёнок'));
});
