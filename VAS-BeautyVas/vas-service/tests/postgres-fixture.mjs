import { openDB, sqlFile } from '../server/db/postgres.mjs';
import { randomUUID } from 'node:crypto';
// No truncation, test against a separate database with a random name.
export async function fresh(t, app = true) {
  const admin = openDB('postgres');
  const name = 'vas_test_' + randomUUID().replaceAll('-', '');
  try {
    await admin.query('CREATE DATABASE ' + name + " TEMPLATE template0 ENCODING 'UTF8'");
  } catch (e) {
    await admin.end();
    throw e;
  }
  const pools = [];
  const connect = () => {
    const p = openDB(name);
    p.mailer = { enabled: true };
    pools.push(p);
    return p;
  }; // No SMTP worker is started for these disposable pools.
  const db = connect();
  t.after(async () => {
    try {
      for (const p of pools) if (!p.ending) await p.end();
      await admin.query('DROP DATABASE ' + name);
    } finally {
      await admin.end();
    }
  });
  await db.query(sqlFile('01_beauty_vas.sql'));
  if (app) {
    await db.query(sqlFile('02_vas_app.sql'));
    await db.query(sqlFile('04_consent_moderation.sql'));
    await db.query(sqlFile('05_family_groups.sql'));
    await db.query(sqlFile('06_branch_display.sql'));
    await db.query(sqlFile('07_child_groups.sql'));
    await db.query(sqlFile('08_master_portfolio.sql'));
    await db.query(sqlFile('09_email_verification.sql'));
    await db.query(sqlFile('10_email_outbox.sql'));
    await db.query(sqlFile('11_email_activation.sql'));
    await db.query(sqlFile('12_email_html.sql'));
    await db.query(sqlFile('13_visit_reminders.sql'));
    await db.query(sqlFile('14_overtime.sql'));
  }
  db.reconnect = connect;
  return db;
}
