import { existsSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { parseEnv } from 'node:util';
import { connectSmtpTransport, smtpSettings, isMailAddress } from '../server/email/mailer.mjs';
import { secret } from './prompt.mjs';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
const examplePath = fileURLToPath(new URL('../.env.example', import.meta.url));
const original = readFileSync(existsSync(envPath) ? envPath : examplePath, 'utf8');
const previous = parseEnv(original);
const example = parseEnv(readFileSync(examplePath, 'utf8'));

function checkedOrigin(input) {
  const url = new URL(input);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    (!local && url.protocol !== 'https:') ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw Error(
      'Укажите HTTPS-адрес сервиса без пути, либо http://127.0.0.1:4173 для локального запуска.',
    );
  return url.origin;
}

async function ask(label, initial = '') {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (
      (await rl.question(label + (initial ? ' [' + initial + ']' : '') + ': ')).trim() || initial
    );
  } finally {
    rl.close();
  }
}

function updateEnv(values) {
  const keys = new Set(Object.keys(values));
  const kept = original.split(/\r?\n/).filter((line) => {
    const key = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z_0-9]*)\s*=/)?.[1];
    return !keys.has(key);
  });
  const result =
    kept.join('\n').trimEnd() +
    '\n\n' +
    Object.entries(values)
      .map(([key, value]) => key + '=' + JSON.stringify(value))
      .join('\n') +
    '\n';
  const tmp = envPath + '.tmp-' + process.pid;
  try {
    writeFileSync(tmp, result, { mode: 0o600, flag: 'wx' });
    renameSync(tmp, envPath);
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp);
  }
}

try {
  console.log('VAS · настройка отправки через Mail.ru');
  const email = (
    await ask('Адрес отправителя', previous.SMTP_USER || example.SMTP_USER)
  ).toLowerCase();
  if (!isMailAddress(email)) throw Error('Проверьте адрес почты.');
  const origin = checkedOrigin(
    await ask('Адрес VAS для ссылок', previous.VAS_PUBLIC_URL || 'http://127.0.0.1:4173'),
  );
  const password = await secret('Пароль внешнего приложения (ввод скрыт): ');
  if (!password || /["\\\r\n]/.test(password))
    throw Error('Пароль не введён или содержит неподдерживаемые символы.');
  const values = {
    SMTP_HOST: 'smtp.mail.ru',
    SMTP_PORT: '465',
    SMTP_SECURE: 'true',
    SMTP_USE_SYSTEM_IPV4: 'true',
    SMTP_USER: email,
    SMTP_PASS: password,
    SMTP_FROM: email,
    VAS_PUBLIC_URL: origin,
  };
  const config = smtpSettings(values);
  if (!config.enabled) throw Error('Проверьте SMTP-настройки.');
  let transport;
  let verified = false;
  try {
    transport = await connectSmtpTransport(config, values);
    await transport.verify();
    verified = true;
    console.log('SMTP авторизация прошла. Пробные письма не отправлялись.');
  } catch (error) {
    const reason =
      typeof error.code === 'string' && /^[A-Z0-9_]{1,24}$/.test(error.code)
        ? error.code
        : 'SMTP_ERROR';
    console.log('SMTP не удалось проверить (' + reason + ').');
  } finally {
    transport?.close();
  }
  if (
    !verified &&
    !/^(?:да|д|yes|y)$/i.test(
      await ask('Сохранить настройки для повторной попытки? (да/нет)', 'нет'),
    )
  )
    throw Error('Настройки не изменены.');
  updateEnv(values);
  console.log('Настройки сохранены в vas-service/.env. Перезапустите START.cmd.');
} catch (error) {
  console.error(error.message || 'Не удалось настроить почту.');
  process.exitCode = 1;
}
