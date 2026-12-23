import { spawn } from 'node:child_process';
import { openDB, explain } from './server/db/postgres.mjs';
import { createMailer } from './server/email/mailer.mjs';
import { createApp } from './server/http/app.mjs';

const args = process.argv;
const argument = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const preview = args.includes('--preview') && process.env.SITES_MANAGED_LINUX_CONTAINER === '1';
const port = Number(argument('--port') || process.env.PORT || 4173);
const db = openDB();
try {
  await db.query(
    'SELECT b.id FROM public.branches b LEFT JOIN vas_app.branch_links l ON l.branch_id=b.id LIMIT 1',
  );
} catch (err) {
  console.error(explain(err));
  await db.end();
  process.exit(1);
}

// The worker owns a separate database connection and never sends inside a booking transaction.
db.mailer = createMailer(db);
if (!db.mailer.enabled)
  console.log(
    'VAS: SMTP не настроен. Подтверждение новых аккаунтов и письма недоступны; см. docs/EMAIL.md.',
  );

const app = createApp({ db, port, preview });
app.listen(port, preview ? '0.0.0.0' : '127.0.0.1', (err) => {
  if (err) {
    console.error('VAS: не удалось открыть порт ' + port);
    process.exitCode = 1;
    void db.end();
    return;
  }
  const url = 'http://127.0.0.1:' + port + '/';
  console.log('VAS · PostgreSQL  ' + url);
  process.send?.('ready');
  db.mailer.start();
  if (args.includes('--open') && process.platform === 'win32') {
    const opener = spawn('explorer.exe', [url], { windowsHide: true, stdio: 'ignore' });
    opener.on('error', () => console.log('Open the link above in your browser.'));
    opener.unref();
  }
});
