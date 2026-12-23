import { spawn } from 'node:child_process';
import { secret } from './prompt.mjs';
import { promptAdmin } from './add-admin.mjs';
import { connection } from '../server/db/postgres.mjs';
import { fileURLToPath } from 'node:url';
const project = fileURLToPath(new URL('../', import.meta.url));
const run = (file, args = []) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [file, ...args], {
      cwd: project,
      stdio: 'inherit',
      env: process.env,
    });
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error('Операция остановлена.')),
    );
  });
try {
  const c = connection();
  console.log('VAS · PostgreSQL · ' + c.user + '@' + c.host + ':' + c.port + '/' + c.database);
  if (!process.env.PGPASSWORD && process.platform === 'win32') {
    if (!process.stdin.isTTY) throw Error('Для запуска без терминала задайте пароль в vas/.env.');
    const password = await secret('Пароль пользователя PostgreSQL (ввод скрыт): ');
    if (!password) throw Error('Пароль не введён.');
    process.env.PGPASSWORD = password;
  }
  if (process.argv.includes('--add-admin')) {
    await run('scripts/init.mjs');
    await promptAdmin();
  } else {
    await run('scripts/init.mjs', ['--create', '--restore']);
    await run('../start-local.mjs');
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
