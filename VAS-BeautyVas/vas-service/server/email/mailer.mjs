import nodemailer from 'nodemailer';
import { randomUUID } from 'node:crypto';

import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { isMailAddress } from './address.mjs';
import { currentReminder } from './reminders.mjs';

export { isMailAddress };
const parseBool = (value, fallback) =>
  value === undefined || value === '' ? fallback : String(value).toLowerCase() === 'true';
export async function enqueueEmail(c, { kind, to, subject, text, html = null, expiresAt = null }) {
  if (
    !['verification', 'appointment'].includes(kind) ||
    !isMailAddress(to) ||
    typeof subject !== 'string' ||
    !subject ||
    subject.length > 200 ||
    /[\r\n]/.test(subject) ||
    typeof text !== 'string' ||
    !text ||
    text.length > 30000 ||
    (html !== null && (typeof html !== 'string' || !html || html.length > 250000))
  )
    throw Error('Некорректные данные письма');
  const id = randomUUID();
  // A new verification message replaces any pending one for this address.
  if (kind === 'verification')
    await c.query(
      `UPDATE vas_app.email_outbox SET failed_at=clock_timestamp(),last_error='superseded',subject=NULL,body=NULL,html_body=NULL
    WHERE kind='verification' AND lower(recipient)=lower($1) AND sent_at IS NULL AND failed_at IS NULL`,
      [to],
    );
  await c.query(
    `INSERT INTO vas_app.email_outbox(id,kind,recipient,subject,body,html_body,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,COALESCE($7::timestamptz,clock_timestamp()+interval '1 day'))`,
    [id, kind, to, subject, text, html, expiresAt == null ? null : new Date(expiresAt)],
  );
  return id;
}

export function smtpSettings(env = process.env) {
  const host = String(env.SMTP_HOST || '').trim(),
    from = String(env.SMTP_FROM || '').trim(),
    user = String(env.SMTP_USER || '').trim(),
    pass = String(env.SMTP_PASS || '');
  const port = Number(env.SMTP_PORT || 587),
    secure = parseBool(env.SMTP_SECURE, port === 465);
  const loopback = ['localhost', '127.0.0.1', '::1'].includes(host);
  // Never transmit credentials to a remote SMTP server without encrypted transport.
  const requireTLS = !secure && (!loopback || parseBool(env.SMTP_REQUIRE_TLS, true));
  const enabled = Boolean(
    host &&
    isMailAddress(from) &&
    Number.isInteger(port) &&
    port >= 1 &&
    port <= 65535 &&
    Boolean(user) === Boolean(pass) &&
    (!user || secure || requireTLS),
  );
  return {
    enabled,
    from,
    options: {
      host,
      port,
      secure,
      requireTLS,
      ...(user && pass ? { auth: { user, pass } } : {}),
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 15000,
      tls: { rejectUnauthorized: true },
      disableFileAccess: true,
      disableUrlAccess: true,
    },
  };
}

// Opt-in system IPv4 lookup avoids waiting for an unavailable IPv6 DNS resolver.
// TLS SNI and certificate hostname verification still use the configured SMTP hostname.
export async function connectSmtpTransport(settings, env = process.env) {
  const { host } = settings.options;
  if (parseBool(env.SMTP_USE_SYSTEM_IPV4, false) && !isIP(host)) {
    const { address } = await lookup(host, { family: 4 });
    return nodemailer.createTransport({
      ...settings.options,
      host: address,
      servername: host,
      tls: { ...settings.options.tls, servername: host, rejectUnauthorized: true },
    });
  }
  return nodemailer.createTransport(settings.options);
}

export function createMailer(db, { env = process.env, transport = null, interval = 5000 } = {}) {
  const settings = smtpSettings(env);
  const enabled = settings.enabled;
  let smtp = enabled ? transport : null;
  let timer = null,
    running = null,
    closed = false;
  async function sendNext() {
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      // Remove content (including activation links) from expired rows.
      await c.query(`UPDATE vas_app.email_outbox SET failed_at=clock_timestamp(),last_error='expired',subject=NULL,body=NULL,html_body=NULL
        WHERE sent_at IS NULL AND failed_at IS NULL AND expires_at<=clock_timestamp()`);
      const row = (
        await c.query(`SELECT * FROM vas_app.email_outbox WHERE sent_at IS NULL AND failed_at IS NULL
        AND expires_at>clock_timestamp() AND next_attempt_at<=clock_timestamp()
        ORDER BY next_attempt_at,created_at LIMIT 1 FOR UPDATE SKIP LOCKED`)
      ).rows[0];
      if (!row) {
        await c.query('COMMIT');
        return false;
      }
      if (!isMailAddress(row.recipient)) {
        await c.query(
          `UPDATE vas_app.email_outbox SET failed_at=clock_timestamp(),last_error='invalid-recipient',subject=NULL,body=NULL,html_body=NULL WHERE id=$1`,
          [row.id],
        );
        await c.query('COMMIT');
        return true;
      }
      const message =
        row.kind === 'reminder'
          ? await currentReminder(c, row)
          : { subject: row.subject, text: row.body, html: row.html_body };
      if (!message) {
        await c.query(
          `UPDATE vas_app.email_outbox SET failed_at=clock_timestamp(),last_error='no-longer-applicable',
          subject=NULL,body=NULL,html_body=NULL WHERE id=$1`,
          [row.id],
        );
        await c.query('COMMIT');
        return true;
      }
      try {
        if (!smtp) smtp = await connectSmtpTransport(settings, env);
        const result = await smtp.sendMail({
          from: { name: 'VAS’', address: settings.from },
          to: { address: row.recipient, name: '' },
          subject: message.subject,
          text: message.text,
          ...(message.html ? { html: message.html } : {}),
          messageId: '<' + row.id + '@vas.local>',
          disableFileAccess: true,
          disableUrlAccess: true,
        });
        if (!result.accepted?.length || result.rejected?.length)
          throw Object.assign(Error('rejected'), { code: 'EREJECTED' });
        await c.query(
          `UPDATE vas_app.email_outbox SET sent_at=clock_timestamp(),attempts=attempts+1,last_error=NULL,subject=NULL,body=NULL,html_body=NULL WHERE id=$1`,
          [row.id],
        );
      } catch (error) {
        if (!transport) {
          smtp?.close?.();
          smtp = null;
        }
        const attempts = row.attempts + 1;
        // Store only a stable non-sensitive failure code, never SMTP payload, credential or address.
        const reason =
          typeof error.code === 'string' && /^[A-Z0-9_]{1,24}$/.test(error.code)
            ? error.code
            : 'SMTP_ERROR';
        if (attempts >= 8 || row.expires_at <= new Date()) {
          await c.query(
            `UPDATE vas_app.email_outbox SET attempts=$2,failed_at=clock_timestamp(),last_error=$3,subject=NULL,body=NULL,html_body=NULL WHERE id=$1`,
            [row.id, attempts, reason],
          );
        } else {
          const delay = Math.min(15, 2 ** (attempts - 1));
          await c.query(
            `UPDATE vas_app.email_outbox SET attempts=$2,last_error=$3,next_attempt_at=clock_timestamp()+($4::integer*interval '1 minute') WHERE id=$1`,
            [row.id, attempts, reason, delay],
          );
        }
      }
      await c.query('COMMIT');
      return true;
    } catch (error) {
      await c.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      c.release();
    }
  }
  async function drain() {
    // Bound a single batch; the regular timer picks up remaining rows.
    for (let n = 0; n < 20 && !closed; n++) if (!(await sendNext())) break;
  }
  function kick() {
    if (!enabled || closed) return Promise.resolve();
    if (!running)
      running = drain()
        .catch((err) => {
          console.error(
            'VAS: очередь почты временно недоступна (' +
              (typeof err.code === 'string' && /^[A-Z0-9_]{1,24}$/.test(err.code)
                ? err.code
                : 'ERROR') +
              ').',
          );
        })
        .finally(() => {
          running = null;
        });
    return running;
  }
  function start() {
    if (!enabled || closed || timer) return;
    timer = setInterval(() => {
      void kick();
    }, interval);
    timer.unref?.();
    void kick();
  }
  async function stop() {
    closed = true;
    if (timer) clearInterval(timer);
    timer = null;
    await running;
    smtp?.close?.();
  }
  return { enabled, kick, start, stop };
}
