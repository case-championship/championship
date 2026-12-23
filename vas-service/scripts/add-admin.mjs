import { createInterface } from 'node:readline/promises';
import { openDB, explain } from '../server/db/postgres.mjs';
import { passwordHash } from '../server/auth/credentials.mjs';
import { secret } from './prompt.mjs';

// Explicit local maintenance command. Never executed on ordinary startup or via HTTP.
export async function addAdmin(db, { email, name, password }) {
  const c = await db.connect();
  try {
    await c.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    const {
      rows: [owner],
    } = await c.query(`SELECT pg_has_role(current_user,datdba,'USAGE') AS ok
    FROM pg_database WHERE datname=current_database()`);
    if (!owner.ok) throw Error('Для этой операции нужен владелец базы.');
    const mail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail) || mail.length > 160)
      throw Error('Проверьте почту.');
    if (name.trim().length < 2 || name.length > 60) throw Error('Укажите имя администратора.');
    const [first, ...rest] = name.trim().split(/\s+/);
    if (
      (
        await c.query(
          'SELECT id FROM public.employees WHERE lower(email)=$1 UNION ALL SELECT id FROM public.clients WHERE lower(email)=$1',
          [mail],
        )
      ).rowCount
    )
      throw Error('Почта уже занята. Существующий аккаунт не изменён.');
    const result = await c.query(
      `INSERT INTO public.employees(first_name,last_name,email,password_hash,role_id)
    SELECT $1,$2,$3,$4,id FROM public.roles WHERE id=1 AND name='Администратор' RETURNING id`,
      [first, rest.join(' '), mail, await passwordHash(password)],
    );
    if (result.rowCount !== 1) throw Error('Проверьте справочник ролей.');
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
export async function promptAdmin() {
  const input = createInterface({ input: process.stdin, output: process.stdout });
  let name, email;
  try {
    name = await input.question('Имя и фамилия нового администратора VAS: ');
    email = await input.question('Новая электронная почта: ');
  } finally {
    input.close();
  }
  const password = await secret('Новый пароль VAS (минимум 8 символов): ');
  if (!password || password !== (await secret('Повторите пароль VAS: ')))
    throw Error('Пароли не совпали или ввод отменён.');
  const db = openDB();
  try {
    await addAdmin(db, { name, email, password });
    console.log(
      'Администратор создан. Вход на http://127.0.0.1:4173/admin после запуска START.cmd',
    );
  } catch (e) {
    throw Error(explain(e));
  } finally {
    await db.end();
  }
}
