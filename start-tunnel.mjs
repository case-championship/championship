import { fork, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { connection, openDB } from './vas-service/server/db/postgres.mjs';
import { secret } from './vas-service/scripts/prompt.mjs';
import { createMailer } from './vas-service/server/email/mailer.mjs';
import { createTelegram } from './vas-service/server/reminders/telegram.mjs';
import { createReminderWorker } from './vas-service/server/reminders/worker.mjs';
import { makeHandler, tunnelOrigin } from './tunnel/router.mjs';
import { checkPages } from './tunnel/check.mjs';

const file = relative => fileURLToPath(new URL(relative, import.meta.url));
let db, client, handler, reminders, stopping = false;
const gateway = createServer({requestTimeout:30000,headersTimeout:12000}, (req,res) => {
  if (!handler) return res.writeHead(503, {'Retry-After':'3'}).end();
  handler(req,res);
});

async function shutdown(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  handler = null;
  if (client?.connected) client.disconnect();
  gateway.close();
  gateway.closeAllConnections();
  const force = setTimeout(()=>process.exit(code),15000);
  force.unref();
  await Promise.allSettled([reminders?.stop(),db?.telegram?.stop(),db?.mailer?.stop()]);
  await db?.end();
}
process.once('SIGINT',()=>void shutdown(0));
process.once('SIGTERM',()=>void shutdown(0));

async function openTunnel(port) {
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([name])=>/^(?:SystemRoot|WINDIR|TEMP|TMP|PATH|HOME|USERPROFILE|APPDATA|LOCALAPPDATA)$/i.test(name)));
  client = fork(file('./tunnel/client.cjs'), [String(port)], {
    env, execArgv:[], windowsHide:true, stdio:['ignore','inherit','inherit','ipc'],
  });
  const result = await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('LocalTunnel не отвечает. Проверьте подключение к интернету.')),35000);
    const failed=()=>{
      clearTimeout(timer);
      reject(Error('Не удалось получить ссылку. Проверьте доступ к localtunnel.me и повторите запуск.'));
    };
    client.once('error',failed);
    client.once('exit',()=>{
      failed();
      if (handler && !stopping) {
        console.error('Соединение с LocalTunnel закрыто. Запустите START-TUNNEL.cmd ещё раз.');
        void shutdown(1);
      }
    });
    client.once('message',message=>{clearTimeout(timer);resolve(message.url);});
  });
  return tunnelOrigin(result);
}

try {
  const config=connection();
  console.log('VAS · PostgreSQL · '+config.host+':'+config.port+'/'+config.database);
  console.log('Публичный режим. Используйте демонстрационную базу и тестовые учётные записи.');
  if (!process.env.PGPASSWORD && process.platform==='win32') {
    const password=await secret('Введите пароль PostgreSQL (ввод скрыт): ');
    if(!password) throw Error('Пароль не введён.');
    process.env.PGPASSWORD=password;
  }
  const init=spawn(process.execPath,[file('./vas-service/scripts/init.mjs'),'--create','--restore'],{
    stdio:'inherit',windowsHide:true,
  });
  const [code]=await once(init,'exit');
  if (code!==0 || stopping) throw Error('Не удалось подготовить базу.');
  db=openDB();
  gateway.listen(0,'127.0.0.1');
  await once(gateway,'listening');
  const port=gateway.address().port;
  console.log('Подключаю LocalTunnel…');
  const origin=await openTunnel(port);
  if (stopping) throw Error('Запуск остановлен.');
  // Session-specific links must never be written back to the user's .env.
  process.env.VAS_PUBLIC_URL=origin;
  db.mailer=createMailer(db);
  db.telegram=createTelegram(db);
  reminders=createReminderWorker(db);
  handler=makeHandler(db,port,origin);
  db.mailer.start();
  db.telegram?.start();
  reminders.start();
  if (!db.mailer.enabled) console.log('SMTP не настроен. Для регистрации по почте запустите SETUP-MAIL.cmd и перезапустите туннель.');
  console.log('Проверяю сайт и запись по публичным ссылкам…');
  let pages = await checkPages(origin);
  if (!stopping && pages.some(status => status !== 'OK')) {
    console.log('Повторяю проверку…');
    pages = await checkPages(origin);
  }
  if (!stopping) {
    console.log('\nСайт салона   [' + pages[0] + '] ' + origin + '/');
    console.log('Онлайн-запись [' + pages[1] + '] ' + origin + '/s/branch-1');
    if (pages.some(status => status !== 'OK'))
      console.log('Доступ к обеим страницам не подтверждён. Проверьте ссылки в браузере перед показом.');
    console.log('Если LocalTunnel попросит IP Address, скопируйте IP с этой же страницы и нажмите Continue.');
    console.log('Оставьте это окно открытым. Для остановки нажмите Ctrl+C.');
  }
} catch (error) {
  console.error(error.message);
  await shutdown(1);
}
