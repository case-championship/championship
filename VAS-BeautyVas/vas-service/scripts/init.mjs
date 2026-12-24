import pg from 'pg';
import { openDB, connection, explain, sqlFile } from '../server/db/postgres.mjs';
import { readState } from '../server/db/repository.mjs';
const target = connection().database;
const tables =
  'appointment_statuses appointments branch_statuses branches client_punctuality_ratings clients employees master_ratings master_schedules master_services masters roles salon_statuses salons services specializations'.split(
    ' ',
  );
async function createIfMissing() {
  const probe = new pg.Client(connection());
  try {
    await probe.connect();
    return;
  } catch (e) {
    if (e.code !== '3D000') throw e;
  } finally {
    await probe.end();
  }
  const admin = new pg.Client(connection('postgres'));
  try {
    await admin.connect();
    await admin.query(
      'CREATE DATABASE ' + pg.escapeIdentifier(target) + " WITH ENCODING 'UTF8' TEMPLATE template0",
    );
  } finally {
    await admin.end();
  }
}
async function init() {
  if (['postgres', 'template0', 'template1'].includes(target))
    throw Error('Выберите отдельную базу beauty_vas в vas-service/.env');
  if (process.argv.includes('--create')) await createIfMissing();
  const pool = openDB();
  let c;
  try {
    c = await pool.connect();
    const sql = (q, args) => c.query(q, args);
    await sql("SELECT pg_advisory_lock(hashtext('beauty_vas.install'))");
    const list = (
      await sql("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")
    ).rows.map((r) => r.table_name);
    const missing = tables.filter((name) => !list.includes(name));
    if (missing.length) {
      const other = (await sql("SELECT 1 FROM pg_namespace WHERE nspname IN ('vas','vas_app')"))
        .rowCount;
      if (list.length || other)
        throw Error(
          'В базе уже есть другая или неполная схема. Импорт остановлен. Отсутствуют ' +
            missing.join(', '),
        );
      if (!process.argv.includes('--restore'))
        throw Error(
          'Нет таблиц beauty_vas. Для восстановления в пустую базу используйте START.cmd.',
        );
      console.log('Восстанавливаю BeautyVas в пустой базе…');
      await sql(sqlFile('01_beauty_vas.sql'));
    }
    const lookup = async (table, expected) => {
      const rows = (await sql('SELECT id,name FROM public.' + table)).rows;
      if (!expected.every((name, i) => rows.some((r) => Number(r.id) === i + 1 && r.name === name)))
        throw Error(
          'Справочник ' + table + ' отличается от резервной копии. Проверьте подключение.',
        );
    };
    await lookup('roles', ['Администратор', 'Сотрудник салона красоты']);
    await lookup('appointment_statuses', [
      'Новая',
      'Подтверждена',
      'Завершена',
      'Отменена',
      'Неявка клиента',
    ]);
    await lookup('branch_statuses', ['Открыт', 'Временно закрыт']);
    await lookup('salon_statuses', ['Активен', 'Приостановлен']);
    const checks = await sql(
      "SELECT conname FROM pg_constraint WHERE conrelid='public.appointments'::regclass AND contype='x' AND conname IN ('ex_appointments_client_no_overlap','ex_appointments_master_no_overlap')",
    );
    if (checks.rowCount !== 2)
      throw Error(
        'В appointments отсутствует защита от пересечения записей. Проверьте расширение btree_gist и полноту восстановления.',
      );
    if (!(await sql("SELECT to_regclass('vas_app.sessions') AS ready")).rows[0].ready)
      await sql(sqlFile('02_vas_app.sql'));
    // Always run the additive migration, including on an existing vas_app install.
    await sql(sqlFile('04_consent_moderation.sql'));
    await sql(sqlFile('05_family_groups.sql'));
    await sql(sqlFile('06_branch_display.sql'));
    await sql(sqlFile('07_child_groups.sql'));
    await sql(sqlFile('08_master_portfolio.sql'));
    await sql(sqlFile('09_email_verification.sql'));
    await sql(sqlFile('10_email_outbox.sql'));
    await sql(sqlFile('11_email_activation.sql'));
    await sql(sqlFile('12_email_html.sql'));
    await sql(sqlFile('13_visit_reminders.sql'));
    await sql(sqlFile('14_overtime.sql'));
    const state = await readState(c);
    console.log(
      'PostgreSQL · ' +
        target +
        ' · филиалов ' +
        state.salons.length +
        ', мастеров ' +
        state.masters.length +
        ', визитов ' +
        state.visits.length,
    );
  } finally {
    c?.release(true);
    await pool.end();
  }
}
init().catch((e) => {
  console.error(explain(e));
  process.exitCode = 1;
});
