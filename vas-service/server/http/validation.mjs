import { ensure } from '../booking/schedule.mjs';

// Public fields accepted by each action. Legacy editors also send presentation fields;
// they are never copied into entities or used to select an account or price.
const fields = {
  state: '', directory: '', showcase: '', logout: '',
  login: 'email password expectedRole entry name phone consent consentVersion role salon',
  register: 'email password name phone consent consentVersion',
  setup: 'email password name phone',
  activateEmail: 'token', resendActivation: 'challengeId',
  telegramLink: '', telegramStatus: '', telegramDisconnect: '',
  masterPortfolio: 'master',
  portfolioSave: 'id master title image description', portfolioDelete: 'id master',
  slots: 'id items client', book: 'id items client day start',
  groupSlots: 'id mode together members', groupBook: 'id mode together members day start selection',
  groupCancel: 'id', cancel: 'id', complete: 'id master',
  review: 'id master punctuality politeness quality comment',
  ratingModerate: 'id operation confirm punctuality politeness quality',
  archive: 'id type confirm',
  salon: 'id code name address phone logoUrl bannerUrl open close active hasHours canEditLogo',
  account: 'id name phone email password salon role active',
  masterAccount: 'master name email password active createOnly expectedAccountId salon',
  master: 'id name job active contactPhone employmentStart shifts start end days rates salon rating account accountId',
  service: 'id name active category salon order childEligible',
};
const allowed = new Map(Object.entries(fields).map(([action, names]) =>
  [action, new Set(['slug', 'action', ...names.split(' ').filter(Boolean)])]));
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x)
  && Object.getPrototypeOf(x) === Object.prototype;
const identifier = x => typeof x === 'string' && /^[a-z0-9][a-z0-9_-]{0,179}$/i.test(x);
const safeKey = k => !['__proto__', 'prototype', 'constructor'].includes(k);
const plainFields = new Set(['name', 'job', 'address', 'category', 'comment', 'description',
  'title', 'who', 'phone', 'contactPhone', 'email', 'code', 'bannerUrl', 'logoUrl']);
function inspect(value, key, depth) {
  ensure(depth <= 5, 'Слишком сложная структура запроса');
  if (typeof value === 'string') {
    ensure(value.isWellFormed() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value));
    if (plainFields.has(key)) {
      ensure(!/[<>]|[\u202a-\u202e\u2066-\u2069]/u.test(value), 'Введите текст без разметки');
      if (!['comment','description'].includes(key)) ensure(!/[\r\n\t]/.test(value));
    }
    return;
  }
  if (typeof value === 'number') ensure(Number.isFinite(value));
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    ensure(value.length <= 30, 'Слишком много элементов');
    for (const item of value) inspect(item, key, depth + 1);
    return;
  }
  ensure(record(value));
  for (const [k,v] of Object.entries(value)) {
    ensure(k.length <= 180 && safeKey(k) && /^[a-zA-Z0-9_-]+$/.test(k), 'Недопустимое поле');
    inspect(v, k, depth + 1);
  }
}
function checkRows(list, keys, max) {
  ensure(Array.isArray(list) && list.length <= max);
  for (const row of list) {
    ensure(record(row) && Object.keys(row).every(k => keys.includes(k)), 'Проверьте состав записи');
    for (const k of ['master','service']) if (row[k] != null) ensure(identifier(row[k]));
    for (const k of ['min','from','to','weekday','start','end']) if (Object.hasOwn(row,k)) ensure(Number.isSafeInteger(row[k]));
    if (Object.hasOwn(row,'price')) ensure(Number.isFinite(row.price) && row.price >= 0);
  }
}
export function validateAction(b) {
  ensure(record(b) && typeof b.action === 'string', 'Укажите действие');
  const keys = allowed.get(b.action);
  ensure(keys, 'Неизвестный запрос', 404);
  ensure(Object.keys(b).every(k => keys.has(k)), 'Неизвестное поле запроса');
  inspect(b, '', 0);
  if (Object.hasOwn(b,'slug')) ensure(typeof b.slug === 'string' && /^[a-z0-9-]{1,80}$/.test(b.slug), 'Проверьте филиал');
  for (const k of ['id','master','client','salon','expectedAccountId']) {
    if (Object.hasOwn(b,k) && !(b[k] === null && ['id','salon','expectedAccountId'].includes(k)))
      ensure(identifier(b[k]), 'Проверьте идентификатор');
  }
  for (const k of ['active','createOnly','confirm','consent','together']) {
    if (Object.hasOwn(b,k)) ensure(typeof b[k] === 'boolean', 'Ожидается логическое значение');
  }
  for (const k of ['name','job','category','email','password','title','description','comment','code','address','contactPhone','employmentStart','role','type','expectedRole','entry','mode','operation','consentVersion','image']) {
    if (Object.hasOwn(b,k)) ensure(typeof b[k] === 'string', 'Проверьте формат поля');
  }
  if (['register','setup','account'].includes(b.action) && typeof b.name === 'string') {
    ensure(/^[\p{L}\p{M}][\p{L}\p{M} .’'‐‑-]*$/u.test(b.name.trim()), 'Проверьте имя и фамилию');
  }
  if (b.password !== undefined) ensure(Buffer.byteLength(b.password) <= 72, 'Пароль не должен превышать 72 байта');
  if (b.phone !== undefined) ensure(typeof b.phone === 'string' || (b.action === 'salon' && b.phone === null));
  if (b.action === 'book' || b.action === 'groupBook') {
    ensure(typeof b.day === 'string' && Number.isInteger(b.start), 'Выберите дату и время');
  }
  if (b.day !== undefined) {
    const d = typeof b.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.day) && new Date(b.day+'T00:00:00Z');
    ensure(d && Number.isFinite(+d) && d.toISOString().slice(0,10) === b.day, 'Проверьте дату');
  }
  if (b.start !== undefined) ensure(Number.isInteger(b.start) && b.start >= 0 && b.start < 1440, 'Проверьте время');
  if (b.items !== undefined) checkRows(b.items, ['service','master','min','price','name','who','from','to'],30);
  if (b.members !== undefined) checkRows(b.members, ['service','master','kind'],5);
  if (b.selection !== undefined) checkRows(b.selection, ['service','master','kind','min','price','from','to','name','who'],5);
  if (b.shifts !== undefined) checkRows(b.shifts, ['weekday','work','start','end'],7);
  if (b.days !== undefined) ensure(Array.isArray(b.days) && b.days.length <= 7 && new Set(b.days).size === b.days.length);
  if (b.rates !== undefined) {
    ensure(record(b.rates), 'Проверьте тарифы');
    for (const [id,r] of Object.entries(b.rates)) {
      ensure(identifier(id) && record(r) && Object.keys(r).every(k => ['min','price'].includes(k)), 'Проверьте тариф');
    }
  }
}
