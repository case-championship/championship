import test from 'node:test';
import assert from 'node:assert/strict';
import { hash } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { api } from './registered-session-fixture.mjs';
import { fresh } from './postgres-fixture.mjs';
import { sqlFile } from '../server/db/postgres.mjs';
import { addDays, todayInfo } from '../public/time.mjs';
import { repeatSuggestion } from '../server/booking/repeat.mjs';

const slug = 'branch-1';
const creds = () => ({
  email: randomUUID() + '@example.invalid',
  password: randomUUID(),
  name: 'Тестовый пользователь',
});
function browser(db) {
  let cookie = '';
  return async (action, fields = {}, expected = 200) => {
    const res = await api(
      new Request('http://localhost/api', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ slug, action, ...fields }),
      }),
      db,
      true,
    );
    const data = await res.json();
    if (expected !== null) assert.equal(res.status, expected, action + ': ' + (data.error || ''));
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return { ...data, code: res.status };
  };
}
async function staff(db, branch = 1) {
  const x = creds(),
    call = browser(db);
  await db.query(
    'INSERT INTO public.employees(last_name,first_name,email,password_hash,role_id,branch_id) VALUES($1,$2,$3,$4,2,$5)',
    ['Тест', 'Администратор', x.email, await hash(x.password, 5), branch],
  );
  await call('login', { email: x.email, password: x.password });
  return call;
}
async function client(db) {
  const call = browser(db),
    data = await call('register', {
      ...creds(),
      consent: true,
      consentVersion: 'personal-data-2026-12-23-v1',
    });
  return { call, id: data.user.id };
}

test('Сверхурочная запись: реальный API, разрешение на одну дату, запрет конфликтов и отзыва занятого окна', async (t) => {
  const db = await fresh(t);
  await db.query(sqlFile('14_overtime.sql')); // Reapplying does not drop existing settings.
  const employee = await staff(db),
    outsider = await staff(db, 2),
    anon = browser(db),
    a = await client(db),
    b = await client(db);
  const svc = (
    await employee('service', { name: 'Процедура сверхурочно', category: 'Волосы' })
  ).services.find((s) => s.name === 'Процедура сверхурочно').id;
  const { salon } = await employee('state');
  const shifts = Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    start: salon.open,
    end: salon.close,
    work: true,
  }));
  const make = async (name) =>
    (
      await employee('master', {
        name,
        job: 'Стилист',
        shifts,
        rates: { [svc]: { price: 1000, min: 30 } },
      })
    ).masters.find((m) => m.name === name);
  const first = await make('Дополнительное время один'),
    second = await make('Дополнительное время два');
  const personalCred = creds();
  await employee('masterAccount', { master: first.id, ...personalCred, createOnly: true });
  const personal = browser(db);
  await personal('login', {
    email: personalCred.email,
    password: personalCred.password,
    expectedRole: 'master',
  });
  const day = addDays(todayInfo().date, 2),
    another = addDays(day, 1),
    start = salon.close;
  const fields = { day, master: first.id, extraMinutes: 60 },
    items = [{ master: first.id, service: svc, price: 1000, min: 30 }];
  await anon('overtime', fields, 401);
  await b.call('overtime', fields, 403);
  await personal('overtime', { ...fields, master: second.id }, 403);
  await outsider('overtime', fields, 403);
  await personal('overtime', { ...fields, extraMinutes: 31 }, 400);
  await personal('overtime', { ...fields, day: addDays(day, 35) }, 400);
  await personal('overtime', { ...fields, day: '2027-02-31' }, 400);
  assert.equal((await a.call('slots', { items })).slots[day].includes(start), false);
  const offered = await personal('overtime', fields);
  assert.deepEqual(offered.masterProfile.overtime, [{ day, start, end: start + 60 }]);
  await db.query(sqlFile('14_overtime.sql'));
  const slots = await a.call('slots', { items });
  assert.ok(slots.slots[day].includes(start));
  assert.ok(slots.overtimeSlots.some((x) => x.day === day && x.start === start));
  assert.ok(slots.overtimeSlots.some((x) => x.day === day && x.start === start - 15)); // partial crossing
  assert.ok(!slots.slots[another].includes(start));
  assert.ok(!slots.slots[day].includes(start + 45));
  assert.ok(!(await anon('state')).masters.some((m) => 'overtime' in m));
  const group = {
    mode: 'family',
    together: true,
    members: [
      { service: svc, master: first.id },
      { service: svc, master: second.id },
    ],
  };
  assert.ok(!(await b.call('groupSlots', group)).slots[day].includes(start));
  await employee('overtime', { ...fields, master: second.id });
  const g = await b.call('groupSlots', group),
    offeredGroup = g.options[day].find((o) => o.start === start);
  assert.ok(offeredGroup.overtime && offeredGroup.members.every((m) => m.overtime));
  const booking = { day, start, items };
  const race = await Promise.all([a.call('book', booking, null), b.call('book', booking, null)]);
  assert.deepEqual(race.map((r) => r.code).sort(), [200, 409]);
  const winner = [a, b][race.findIndex((r) => r.code === 200)];
  await personal('overtime', { ...fields, extraMinutes: 0 }, 409);
  const shorterShift = {
    id: first.id,
    name: first.name,
    job: first.job,
    rates: first.rates,
    shifts: shifts.map((row) => ({ ...row, end: row.end - 30 })),
  };
  await employee('master', shorterShift, 409);
  await b.call('groupBook', { ...group, day, start, selection: offeredGroup.members }, 409);
  await winner.call('cancel', { id: race.find((r) => r.code === 200).confirmed });
  const familyBooked = await b.call('groupBook', {
    ...group,
    day,
    start,
    selection: offeredGroup.members,
  });
  assert.equal(familyBooked.confirmedVisits.length, 2);
  await b.call('groupCancel', { id: familyBooked.confirmedGroup });
  await personal('overtime', { ...fields, extraMinutes: 0 });
  assert.ok(!(await anon('slots', { items })).slots[day].includes(start));
  await a.call('book', booking, 409);
  await employee('overtime', fields);
  await employee('master', shorterShift);
  assert.deepEqual((await personal('state')).masterProfile.overtime, []);
  // Restoring weekly hours later does not resurrect the previous approval.
  await employee('master', { ...shorterShift, shifts });
  assert.ok(!(await a.call('slots', { items })).slots[day].includes(start));
});

test('Рекомендация прежней записи: в HTTP-ответе только свой выполненный визит, актуальная цена и мастер', async (t) => {
  const db = await fresh(t);
  await db.query(sqlFile('14_overtime.sql'));
  const a = await client(db),
    b = await client(db),
    base = await a.call('state');
  assert.equal(base.repeatSuggestion, null);
  const m = base.masters.find((m) => Object.keys(m.rates).length),
    service = Object.keys(m.rates)[0],
    masterId = m.id.slice(2),
    serviceId = service.split('-')[2];
  const day = addDays(todayInfo().date, -150),
    past = day + ' 10:00:00+03';
  await db.query(
    "INSERT INTO public.appointments(client_id,master_id,service_id,starts_at,ends_at,status_id) VALUES($1,$2,$3,$4::timestamptz,$4::timestamptz+interval '30 min',3)",
    [a.id.slice(2), masterId, serviceId, past],
  );
  await db.query(
    'UPDATE public.master_services SET price=1234.5 WHERE master_id=$1 AND service_id=$2',
    [masterId, serviceId],
  );
  let s = (await a.call('state')).repeatSuggestion;
  assert.equal(s.day, day);
  assert.equal(s.items[0].price, 1234.5);
  assert.equal(s.items[0].master, m.id);
  assert.equal((await b.call('state')).repeatSuggestion, null);
  assert.equal((await a.call('state', { slug: 'branch-2' })).repeatSuggestion, null);
  assert.equal((await browser(db)('state')).repeatSuggestion, undefined);
  const free = await a.call('slots', { items: s.items });
  const [newDay, starts] = Object.entries(free.slots)
    .slice(1)
    .find(([, ss]) => ss.length);
  assert.ok((await a.call('book', { day: newDay, start: starts[0], items: s.items })).confirmed);
  await db.query('INSERT INTO vas_app.inactive_rates(master_id,service_id) VALUES($1,$2)', [
    masterId,
    serviceId,
  ]);
  assert.equal((await a.call('state')).repeatSuggestion, null);
});

test('Рекомендация не смешивает гостя, отменённый визит и устаревшие услуги с личной записью', () => {
  const salon = { id: 'a' },
    user = { id: 'u', role: 'client' },
    today = { date: '2027-01-20', minute: 600 };
  const v = {
    client: 'u',
    salon: 'a',
    completed: true,
    day: '2027-01-01',
    start: 500,
    end: 560,
    items: [{ master: 'm', service: 's' }],
  };
  const state = {
    services: [{ id: 's', salon: 'a', name: 'Услуга сейчас', active: true }],
    masters: [
      {
        id: 'm',
        salon: 'a',
        active: true,
        name: 'Текущий мастер',
        rates: { s: { min: 30, price: 90 } },
      },
    ],
    visits: [
      { ...v, day: '2027-01-19', cancelled: true },
      { ...v, day: '2027-01-18', group: {}, client: 'guest', owner: 'u' },
      { ...v, day: '2027-01-17', items: [{ master: 'unknown', service: 's' }] },
      v,
    ],
  };
  assert.deepEqual(repeatSuggestion(state, user, salon, today), {
    day: v.day,
    items: [
      {
        master: 'm',
        service: 's',
        name: 'Услуга сейчас',
        who: 'Текущий мастер',
        min: 30,
        price: 90,
      },
    ],
  });
});
