// Transport-level JSON contracts. Domain rules (permissions, eligible masters, overlap,
// prices and availability) are checked again against PostgreSQL inside the transaction.
import { isMailAddress } from '../email/address.mjs';
import { ensure } from '../booking/schedule.mjs';

const plain = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
const unsafeKey = new Set(['__proto__', 'prototype', 'constructor']);
const boolean = (v) => typeof v === 'boolean';
const integer = (lo, hi) => (v) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const text =
  (max, min = 0, multi = false) =>
  (v) =>
    typeof v === 'string' &&
    v.length <= max &&
    v.trim().length >= min &&
    v.isWellFormed() &&
    !(multi ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u : /[\u0000-\u001f\u007f]/u).test(v);
const oneOf =
  (...values) =>
  (v) =>
    values.includes(v);
const nullable = (test) => (v) => v === null || test(v);
const array = (test, min, max) => (v) =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(test);
const identifier = (v) =>
  typeof v === 'string' && v.length <= 180 && /^[a-z\d][a-z\d._-]*$/i.test(v) && !unsafeKey.has(v);
const branch = (v) => typeof v === 'string' && v.length <= 50 && /^[a-z0-9][a-z0-9-]*$/.test(v);
const calendarDay = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v.startsWith('0000-'))
    return false;
  const t = Date.parse(v + 'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
};
const phone = (max, minDigits) => (v) =>
  text(max)(v) &&
  (v.trim() === '' ||
    (/^\+?[\d ()-]+$/.test(v.trim()) && integer(minDigits, 15)(v.replace(/\D/g, '').length)));
const price = (v) =>
  Number.isFinite(v) && v >= 0 && v <= 1_000_000 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const password = (v) =>
  typeof v === 'string' && v.isWellFormed() && !v.includes('\0') && Buffer.byteLength(v) <= 72;
const email = (v) => text(160, 1)(v) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(v.trim());
const minute = integer(0, 1439),
  end = integer(0, 1440),
  duration = integer(1, 1440);
const points = integer(1, 5);
const record =
  (fields, required = []) =>
  (v) =>
    plain(v) &&
    required.every((k) => Object.hasOwn(v, k)) &&
    Object.keys(v).every((k) => !unsafeKey.has(k) && Object.hasOwn(fields, k) && fields[k](v[k]));

const line = {
  service: identifier,
  master: identifier,
  price,
  min: duration,
  // Some clients echo the labels from the offer; the server always recomputes them.
  name: text(256),
  who: text(256),
  from: minute,
  to: end,
};
const lineValue = record(line, ['service', 'master', 'price', 'min']);
const groupValue = record({ ...line, kind: oneOf('adult', 'child'), overtime: boolean }, [
  'service',
  'master',
  'price',
  'min',
  'from',
  'to',
]);
const rate = record({ price, min: integer(5, 720) }, ['price', 'min']);
const rates = (v) =>
  plain(v) &&
  Object.keys(v).length <= 512 &&
  Object.entries(v).every(([k, r]) => identifier(k) && rate(r));
const shift = record({ weekday: integer(0, 6), work: boolean, start: minute, end }, [
  'weekday',
  'work',
  'start',
  'end',
]);
// Staff clients can echo the last master card while editing it. These projected fields are
// shape-checked but never used for writes (only the dedicated actions change accounts/ratings).
const average = nullable((v) => Number.isFinite(v) && v >= 1 && v <= 5);
const rating = record({
  count: integer(0, Number.MAX_SAFE_INTEGER),
  average,
  punctuality: average,
  politeness: average,
  quality: average,
});
const accountInfo = nullable(record({ email, active: boolean }, ['email', 'active']));
const overtimeInfo = array(
  record({ day: calendarDay, start: minute, end }, ['day', 'start', 'end']),
  0,
  100,
);
const mailbox = (v) => text(160, 1)(v) && isMailAddress(v.trim());
const person = { name: text(60, 2), phone: phone(26, 10), email: mailbox, password };
const itemId = { id: nullable(identifier) };
const solo = { ...itemId, client: identifier, items: array(lineValue, 0, 30) };
const group = {
  ...itemId,
  mode: oneOf('family', 'child'),
  together: boolean,
  members: array(record({ service: identifier, master: nullable(identifier) }, ['service']), 2, 5),
};
const authRole = oneOf('client', 'master', 'host', 'employee', 'admin');
const specs = {
  state: {},
  directory: {},
  showcase: {},
  logout: {},
  login: {
    ...person,
    email,
    expectedRole: oneOf('admin', 'employee', 'host', 'master'),
    // Older clients sent the account form when logging in. These fields confer no authority.
    entry: text(24),
    role: authRole,
    salon: nullable(branch),
  },
  register: { ...person, consent: boolean, consentVersion: text(64, 1) },
  setup: person,
  resendActivation: { challengeId: identifier },
  activateEmail: { token: text(128, 1) },
  slots: solo,
  book: { ...solo, day: calendarDay, start: minute },
  groupSlots: group,
  groupBook: { ...group, day: calendarDay, start: minute, selection: array(groupValue, 2, 5) },
  groupCancel: itemId,
  cancel: itemId,
  complete: { ...itemId, master: identifier },
  review: {
    ...itemId,
    master: identifier,
    punctuality: points,
    politeness: points,
    quality: points,
    comment: text(500, 0, true),
  },
  ratingModerate: {
    ...itemId,
    operation: oneOf('update', 'delete'),
    confirm: boolean,
    punctuality: points,
    politeness: nullable(points),
    quality: points,
  },
  masterPortfolio: { master: identifier },
  portfolioSave: {
    ...itemId,
    master: identifier,
    title: text(80, 1),
    description: text(500, 0, true),
    image: text(480000, 1),
  },
  portfolioDelete: { ...itemId, master: identifier },
  salon: {
    ...itemId,
    name: text(45, 1),
    address: text(120, 1),
    active: boolean,
    code: text(50, 2),
    open: nullable(minute),
    close: nullable(end),
    phone: nullable(phone(30, 7)),
    logoUrl: nullable(text(2048)),
    bannerUrl: nullable(text(2048)),
  },
  masterAccount: {
    master: identifier,
    email: mailbox,
    password,
    active: boolean,
    createOnly: boolean,
    expectedAccountId: nullable(identifier),
    name: text(60, 2),
  },
  account: {
    ...itemId,
    ...person,
    role: oneOf('employee', 'client', 'host'),
    salon: nullable(branch),
    active: boolean,
  },
  master: {
    ...itemId,
    name: text(65, 1),
    job: text(60, 1),
    active: boolean,
    contactPhone: phone(26, 10),
    employmentStart: (v) => v === '' || calendarDay(v),
    shifts: array(shift, 7, 7),
    rates,
    days: array(integer(0, 6), 0, 7),
    start: minute,
    end,
    salon: branch,
    rating,
    overtime: overtimeInfo,
    account: accountInfo,
    accountId: nullable(identifier),
  },
  service: {
    ...itemId,
    name: text(65, 1),
    category: text(30, 1),
    active: boolean,
    // These are informational fields on existing service cards, not editable properties.
    childEligible: boolean,
    order: integer(0, Number.MAX_SAFE_INTEGER),
    salon: branch,
  },
  archive: {
    ...itemId,
    confirm: boolean,
    type: oneOf('salon', 'employee', 'client', 'masterAccount', 'host', 'master', 'service'),
  },
  overtime: {
    master: identifier,
    day: calendarDay,
    extraMinutes: (v) => integer(0, 120)(v) && v % 15 === 0,
  },
};
const need = {
  login: ['email', 'password'],
  register: ['name', 'email', 'password', 'consent', 'consentVersion'],
  setup: ['name', 'email', 'password'],
  resendActivation: ['challengeId'],
  activateEmail: ['token'],
  groupSlots: ['mode', 'together', 'members'],
  groupBook: ['mode', 'together', 'members', 'selection', 'day', 'start'],
  groupCancel: ['id'],
  cancel: ['id'],
  complete: ['id'],
  review: ['id', 'master', 'punctuality', 'politeness'],
  ratingModerate: ['id', 'operation'],
  archive: ['id', 'type', 'confirm'],
  portfolioSave: ['title', 'image'],
  portfolioDelete: ['id'],
  masterPortfolio: ['master'],
  book: ['day', 'start'],
  overtime: ['slug', 'master', 'day', 'extraMinutes'],
};
export function validateActionBody(body) {
  ensure(plain(body), 'Ожидается объект JSON');
  ensure(Object.hasOwn(body, 'action') && typeof body.action === 'string', 'Не указано действие');
  ensure(
    Object.hasOwn(specs, body.action) && !unsafeKey.has(body.action),
    'Неизвестный запрос',
    404,
  );
  const fields = specs[body.action];
  for (const [k, v] of Object.entries(body)) {
    if (k === 'action') continue;
    if (k === 'slug') {
      ensure(branch(v), 'Проверьте код филиала');
      continue;
    }
    ensure(Object.hasOwn(fields, k) && !unsafeKey.has(k), 'Запрос содержит неизвестное поле');
    // k is a known field name; never echo a submitted value or an untrusted key.
    ensure(fields[k](v), 'Некорректное значение поля: ' + k);
  }
  for (const k of need[body.action] || [])
    ensure(Object.hasOwn(body, k), 'Не заполнено поле: ' + k);
}
