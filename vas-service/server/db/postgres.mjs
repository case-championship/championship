import pg from 'pg';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
export const sqlFile = (name) =>
  readFileSync(new URL('../../database/' + name, import.meta.url), 'utf8');
export function connection(database = process.env.PGDATABASE || 'beauty_vas') {
  const host = process.env.PGHOST || '127.0.0.1',
    port = Number(process.env.PGPORT || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error('Проверьте PGPORT в vas-service/.env');
  return {
    database,
    host,
    port,
    user: process.env.PGUSER || 'postgres',
    connectionTimeoutMillis: 6000,
    application_name: 'VAS',
    options: '-c timezone=UTC -c datestyle=ISO,MDY',
    max: 8,
    idleTimeoutMillis: 10000,
  };
}
export function openDB(database) {
  const pool = new pg.Pool(connection(database));
  pool.on('error', (e) => console.error('PostgreSQL:', e.code || 'ошибка подключения'));
  return pool;
}
export function explain(err) {
  return (
    {
      '28P01': 'Не подходит логин или пароль PostgreSQL. Проверьте PGUSER и PGPASSWORD.',
      '3D000': 'База не найдена. Создайте её в DBeaver или запустите настройку.',
      42501:
        'Недостаточно прав PostgreSQL. Для установки подключитесь с правами владельца базы или проверьте право CREATEDB.',
      '0A000': 'Для установки требуется расширение btree_gist на сервере PostgreSQL.',
      '42P01': 'База не готова. Запустите START.cmd.',
      ECONNREFUSED: 'PostgreSQL не отвечает. Проверьте службу, адрес и порт.',
      ENOTFOUND: 'Проверьте адрес сервера PostgreSQL.',
    }[err.code] || err.message
  );
}
