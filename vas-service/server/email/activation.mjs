import { randomUUID } from 'node:crypto';
import { digest, token } from '../auth/credentials.mjs';
import { ensure } from '../booking/schedule.mjs';
import { enqueueEmail } from './mailer.mjs';
import { activationMessage, publicBaseUrl } from './templates.mjs';

const HOUR = 60 * 60 * 1000;
const TTL = 24 * HOUR;
const COOLDOWN = 60 * 1000;
const MAX_SENDS = 5;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuidPattern = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;

export const requireMail = (scope) =>
  ensure(scope.mailEnabled, 'Почта сервиса не настроена. Обратитесь к администратору салона.', 503);

export const invalidLink = () => ({
  error: 'Ссылка недействительна или устарела. Войдите в аккаунт и запросите новое письмо.',
  status: 400,
});

export function bookingBranch(state, slug) {
  const valid = (s) => !s.archived && slugPattern.test(s.id);
  return (
    state.salons.find((s) => s.id === slug && valid(s))?.id ||
    state.salons.find(valid)?.id ||
    'branch-1'
  );
}

const pending = (email, challengeId, resendAfterSeconds) => ({
  data: { activationRequired: true, isActivated: false, email, challengeId, resendAfterSeconds },
});

export const duplicateRegistration = (email) => pending(email, randomUUID(), COOLDOWN / 1000);

function remaining(row, now) {
  return Math.max(0, Math.ceil((row.activation_last_sent_at.getTime() + COOLDOWN - now) / 1000));
}

async function generate(c, email, now) {
  const rawToken = token();
  const expiresAt = new Date(now + TTL);
  const link = new URL('/activate', publicBaseUrl());
  link.searchParams.set('token', rawToken);
  await enqueueEmail(c, {
    kind: 'verification',
    to: email,
    ...activationMessage(link.href, expiresAt),
    expiresAt,
  });
  return { hash: await digest(rawToken), expiresAt };
}

// saveAccounts() writes these onto the new client row in the same transaction as consent and mail.
export async function beginActivation(c, state, user, slug, now) {
  const value = await generate(c, user.email, now);
  const challengeId = randomUUID();
  state.newActivation = {
    ...value,
    client: user.id,
    email: user.email,
    challengeId,
    branch: bookingBranch(state, slug),
    sentAt: new Date(now),
  };
  return pending(user.email, challengeId, COOLDOWN / 1000);
}

export async function pendingLogin(c, user, now) {
  const {
    rows: [row],
  } = await c.query(
    'SELECT activation_challenge_id,activation_last_sent_at FROM public.clients WHERE id=$1 AND NOT is_activated',
    [user.id.slice(2)],
  );
  if (!row?.activation_challenge_id) return invalidLink();
  return pending(user.email, row.activation_challenge_id, remaining(row, now));
}

export async function resendActivation(c, state, id, now) {
  if (typeof id !== 'string' || !uuidPattern.test(id)) return invalidLink();
  const {
    rows: [row],
  } = await c.query(
    'SELECT * FROM public.clients WHERE activation_challenge_id=$1 AND NOT is_activated FOR UPDATE',
    [id],
  );
  const user = row && state.users.find((u) => u.id === 'c-' + row.id);
  if (!user || !user.active || user.archived || user.dependent) return invalidLink();
  const wait = remaining(row, now);
  if (wait) return { error: 'Новую ссылку можно запросить через ' + wait + ' сек.', status: 429 };
  const reset = now - row.activation_window_start.getTime() >= HOUR;
  if (!reset && row.activation_send_count >= MAX_SENDS)
    return { error: 'Слишком много писем. Попробуйте через час.', status: 429 };

  const value = await generate(c, user.email, now);
  await c.query(
    `UPDATE public.clients SET activation_token_hash=$2,activation_expires_at=$3,activation_email=$4,
       activation_last_sent_at=$5,activation_window_start=$6,activation_send_count=$7
     WHERE id=$1 AND NOT is_activated`,
    [
      row.id,
      value.hash,
      value.expiresAt,
      user.email,
      new Date(now),
      reset ? new Date(now) : row.activation_window_start,
      reset ? 1 : row.activation_send_count + 1,
    ],
  );
  return pending(user.email, id, COOLDOWN / 1000);
}

export async function consumeActivation(c, state, rawToken, currentUser) {
  if (typeof rawToken !== 'string' || !/^[0-9a-f]{64}$/.test(rawToken)) return null;
  const {
    rows: [row],
  } = await c.query(
    `SELECT id,activation_branch_slug FROM public.clients
      WHERE activation_token_hash=$1 AND activation_expires_at > clock_timestamp()
      AND NOT is_activated AND activation_email=lower(email) FOR UPDATE`,
    [await digest(rawToken)],
  );
  const user = row && state.users.find((u) => u.id === 'c-' + row.id);
  if (
    !user ||
    !user.active ||
    user.archived ||
    user.dependent ||
    (currentUser && user.id !== currentUser.id)
  )
    return null;
  const { rowCount } = await c.query(
    `UPDATE public.clients SET is_activated=true,activation_token_hash=NULL,activation_expires_at=NULL,
       activation_email=NULL,activation_challenge_id=NULL,activation_branch_slug=NULL,
       activation_last_sent_at=NULL,activation_window_start=NULL,activation_send_count=0
     WHERE id=$1 AND NOT is_activated AND activation_expires_at > clock_timestamp()`,
    [row.id],
  );
  if (!rowCount) return null;
  user.isActivated = true;
  state.verifiedEmail = { client: user.id, email: user.email };
  return { user, branch: bookingBranch(state, row.activation_branch_slug) };
}
