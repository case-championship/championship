import { randomUUID, randomInt, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ensure } from '../booking/schedule.mjs';
import { enqueueEmail } from './mailer.mjs';

const derive = promisify(scrypt),
  TTL = 15 * 60000,
  DAY = 86400000,
  HOUR = 3600000,
  COOLDOWN = 60000,
  MAX = 5;
const valid = (id) =>
  typeof id === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);
const idOf = () => randomUUID(),
  clock = (ms) => new Date(ms);
const response = (id, email, remaining) => ({
  data: { verificationRequired: true, challengeId: id, email, resendAfterSeconds: remaining },
});
const invalid = () => ({
  error: 'Код неверный или уже недействителен. Запросите новый код.',
  status: 400,
});
const limited = () => ({ error: 'Попытки исчерпаны. Запросите новый код позже.', status: 429 });
const cooldown = (row, now) =>
  Math.max(0, Math.ceil((row.last_sent_at.getTime() + COOLDOWN - now) / 1000));
function policy(row, now) {
  const remaining = cooldown(row, now);
  if (remaining)
    return { error: 'Новый код можно запросить через ' + remaining + ' сек.', status: 429 };
  if (now - row.window_start.getTime() < HOUR && row.send_count >= MAX)
    return { error: 'Слишком много писем. Попробуйте через час.', status: 429 };
}
async function encoded(code) {
  const salt = randomBytes(16),
    hash = await derive(code, salt, 32);
  return salt.toString('hex') + ':' + hash.toString('hex');
}
async function equal(code, encoded) {
  const [s, h] = encoded.split(':');
  return timingSafeEqual(await derive(code, Buffer.from(s, 'hex'), 32), Buffer.from(h, 'hex'));
}
async function generate(prev) {
  let code;
  do {
    code = String(randomInt(1000000)).padStart(6, '0');
  } while (prev && (await equal(code, prev)));
  return { code, hash: await encoded(code) };
}
async function sendCode(c, email, code, expiry) {
  await enqueueEmail(c, {
    kind: 'verification',
    to: email,
    subject: 'VAS’ · Код подтверждения почты',
    text:
      'Ваш код подтверждения VAS’: ' +
      code +
      '\n\nВведите его в форме регистрации. Код действует 15 минут. Не сообщайте его другим людям. Если вы не регистрировались, проигнорируйте письмо.',
    expiresAt: clock(expiry),
  });
}
export async function beginRegistration(c, details, alreadyRegistered, now) {
  const { email, name, phone, passwordHash, consentVersion } = details;
  const fake = () => response(idOf(), email, 60);
  await c.query('DELETE FROM vas_app.pending_registrations WHERE registered_at < $1', [
    clock(now - DAY),
  ]);
  // Registration, including a duplicate address, never reveals who has an account.
  if (alreadyRegistered) return fake();
  const row = (
    await c.query('SELECT * FROM vas_app.pending_registrations WHERE email=$1 FOR UPDATE', [email])
  ).rows[0];
  if (row && policy(row, now)) return fake();
  const id = idOf(),
    { code, hash } = await generate(row?.code_hash),
    expiry = now + TTL;
  const window = row && now - row.window_start.getTime() < HOUR ? row.window_start : clock(now);
  const count = window === row?.window_start ? row.send_count + 1 : 1;
  await c.query(
    `INSERT INTO vas_app.pending_registrations(email,challenge_id,name,phone,password_hash,consent_version,registered_at,
    code_hash,expires_at,attempts,last_sent_at,window_start,send_count) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,0,$7,$10,$11)
    ON CONFLICT(email) DO UPDATE SET challenge_id=EXCLUDED.challenge_id,name=EXCLUDED.name,phone=EXCLUDED.phone,password_hash=EXCLUDED.password_hash,
    consent_version=EXCLUDED.consent_version,registered_at=EXCLUDED.registered_at,code_hash=EXCLUDED.code_hash,expires_at=EXCLUDED.expires_at,
    attempts=0,last_sent_at=EXCLUDED.last_sent_at,window_start=EXCLUDED.window_start,send_count=EXCLUDED.send_count`,
    [
      email,
      id,
      name,
      phone,
      passwordHash,
      consentVersion,
      clock(now),
      hash,
      clock(expiry),
      window,
      count,
    ],
  );
  await sendCode(c, email, code, expiry);
  return response(id, email, 60);
}
export async function pendingLogin(c, email, now) {
  const {
    rows: [row],
  } = await c.query(
    'SELECT * FROM vas_app.pending_registrations WHERE email=$1 AND registered_at >= $2',
    [email, clock(now - DAY)],
  );
  return row
    ? { hash: row.password_hash, result: response(row.challenge_id, row.email, cooldown(row, now)) }
    : null;
}
export async function resendCode(c, b, now) {
  if (!valid(b.challengeId)) return invalid();
  const {
    rows: [row],
  } = await c.query(
    'SELECT * FROM vas_app.pending_registrations WHERE challenge_id=$1 AND registered_at >= $2 FOR UPDATE',
    [b.challengeId, clock(now - DAY)],
  );
  if (!row) return invalid();
  const limit = policy(row, now);
  if (limit) return limit;
  const { code, hash } = await generate(row.code_hash),
    expiry = now + TTL,
    renew = now - row.window_start.getTime() >= HOUR;
  await c.query(
    `UPDATE vas_app.pending_registrations SET code_hash=$2,expires_at=$3,last_sent_at=$4,attempts=0,
    window_start=$5,send_count=$6 WHERE challenge_id=$1`,
    [
      b.challengeId,
      hash,
      clock(expiry),
      clock(now),
      renew ? clock(now) : row.window_start,
      renew ? 1 : row.send_count + 1,
    ],
  );
  await sendCode(c, row.email, code, expiry);
  return response(row.challenge_id, row.email, 60);
}
export async function consumeCode(c, b, now) {
  if (!valid(b.challengeId)) return invalid();
  const {
    rows: [row],
  } = await c.query(
    'SELECT * FROM vas_app.pending_registrations WHERE challenge_id=$1 AND registered_at >= $2 FOR UPDATE',
    [b.challengeId, clock(now - DAY)],
  );
  if (!row || row.expires_at.getTime() <= now) return invalid();
  if (row.attempts >= MAX) return limited();
  if (
    typeof b.code !== 'string' ||
    !/^\d{6}$/.test(b.code) ||
    !(await equal(b.code, row.code_hash))
  ) {
    // Return a normal transaction result, not a thrown error which would roll back the attempt count.
    await c.query(
      'UPDATE vas_app.pending_registrations SET attempts=attempts+1 WHERE challenge_id=$1',
      [b.challengeId],
    );
    return row.attempts + 1 >= MAX ? limited() : invalid();
  }
  await c.query('DELETE FROM vas_app.pending_registrations WHERE challenge_id=$1', [b.challengeId]);
  return { record: row };
}
export const requireMail = (scope) =>
  ensure(scope.mailEnabled, 'Почта сервиса не настроена. Обратитесь к администратору салона.', 503);
