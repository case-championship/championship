// Dependent booking/ratings tests use the real public activation flow.
// Mail can be inspected only in a randomly named disposable PostgreSQL test database.
import assert from 'node:assert/strict';
import { api as publicApi } from '../server/http/api.mjs';

export function activationLink(body) {
  const match = body?.match(/https?:\/\/[^\s<>"']+\/activate\?token=[A-Za-z0-9_-]+/);
  assert.ok(match, 'Expected a unique activation link in the verification email');
  return new URL(match[0]);
}

export async function testLink(db, email) {
  const { rows: names } = await db.query('SELECT current_database() name');
  assert.match(names[0].name, /^vas_test_[0-9a-f]{32}$/);
  const { rows } = await db.query(
    `SELECT body FROM vas_app.email_outbox
     WHERE kind='verification' AND recipient=$1 AND body IS NOT NULL
     ORDER BY created_at DESC LIMIT 1`,
    [email.trim().toLowerCase()],
  );
  return activationLink(rows[0]?.body);
}

export async function api(req, db, local) {
  const fields = await req.clone().json(), response = await publicApi(req, db, local);
  if (!response.ok || !['register', 'login'].includes(fields.action)) return response;
  const pending = await response.clone().json();
  if (!pending.activationRequired) return response;
  const { rows } = await db.query(
    'SELECT email FROM public.clients WHERE activation_challenge_id=$1 AND NOT is_activated',
    [pending.challengeId],
  );
  if (!rows.length) return response; // Duplicate registrations intentionally look the same.
  const link = await testLink(db, rows[0].email);
  return publicApi(new Request(req.url, {
    method: 'POST', headers: req.headers,
    body: JSON.stringify({ action: 'activateEmail', slug: fields.slug, token: link.searchParams.get('token') }),
  }), db, local);
}
