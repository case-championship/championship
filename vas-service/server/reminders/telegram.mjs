import { randomBytes } from 'node:crypto';
import { digest } from '../auth/credentials.mjs';
import { ensure } from '../booking/schedule.mjs';

export async function telegramAccount(c, user, action, bot) {
  ensure(user?.role === 'client', 'Войдите как клиент', user ? 403 : 401);
  const id = user.id.slice(2);
  if (action === 'telegramDisconnect') {
    await c.query('DELETE FROM vas_app.telegram_links WHERE client_id=$1', [id]);
    return { connected: false };
  }
  const link = (await c.query('SELECT chat_id FROM vas_app.telegram_links WHERE client_id=$1', [id])).rows[0];
  if (link?.chat_id || action === 'telegramStatus') return { connected: Boolean(link?.chat_id) };
  ensure(bot?.username, 'Бот временно недоступен. Попробуйте позже.', 503);
  const secret = randomBytes(24).toString('base64url');
  const result = await c.query(
    `INSERT INTO vas_app.telegram_links AS t(client_id,token_hash,expires_at)
     VALUES($1,$2,now()+interval '10 minutes')
     ON CONFLICT(client_id) DO UPDATE SET token_hash=$2,expires_at=excluded.expires_at
       WHERE t.chat_id IS NULL`,
    [id,await digest(secret)],
  );
  ensure(result.rowCount, 'Telegram уже подключён',409);
  return { connected:false, url:'https://t.me/' + bot.username + '?start=' + secret };
}

async function applyUpdate(c, message) {
  if (message?.chat?.type !== 'private' || message.from?.is_bot || message.from?.id !== message.chat.id ||
      !Number.isSafeInteger(message.chat.id) || message.chat.id <= 0) return;
  const chat = message.chat.id;
  if (message.text === '/stop') {
    await c.query('DELETE FROM vas_app.telegram_links WHERE chat_id=$1',[chat]);
    return [chat,'Напоминания VAS’ в Telegram отключены.'];
  }
  const match = /^\/start ([a-zA-Z0-9_-]{32})$/.exec(message.text || '');
  if (!match) return;
  const result = await c.query(
    `UPDATE vas_app.telegram_links SET chat_id=$1,token_hash=NULL,expires_at=NULL
     WHERE token_hash=$2 AND expires_at>clock_timestamp() AND chat_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM vas_app.telegram_links WHERE chat_id=$1)`,
    [chat,await digest(match[1])],
  );
  return [chat, result.rowCount
    ? 'Напоминания VAS’ подключены. Чтобы отключить их, отправьте /stop.'
    : 'Ссылка недействительна или чат уже подключён. Для смены аккаунта отправьте /stop и запросите новую ссылку в VAS’.'];
}

export function createTelegram(db, {env=process.env, request=globalThis.fetch}={}) {
  const token = env.VAS_TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !/^[1-9][0-9]{4,15}:[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const botId = token.split(':')[0];
  let timer, running, username, lastWarning = 0;
  async function call(method, body={}) {
    const response = await request('https://api.telegram.org/bot'+token+'/'+method, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
      redirect:'error', signal:AbortSignal.timeout(12000),
    });
    if (!response.ok) throw Error('Telegram unavailable');
    const data = await response.json();
    if (!data.ok) throw Error('Telegram error');
    return data.result;
  }
  const send = (chat,text) => call('sendMessage',{chat_id:String(chat),text,
    link_preview_options:{is_disabled:true}});
  async function poll() {
    if (!username) {
      const me = await call('getMe');
      if (String(me?.id)!==botId || !/^[a-zA-Z0-9_]{5,32}$/.test(me.username||'')) throw Error('Bot identity');
      username = me.username;
    }
    const c = await db.connect();
    const replies = [];
    try {
      await c.query('BEGIN');
      const lock = await c.query("SELECT pg_try_advisory_xact_lock(hashtext('vas.telegram'),hashtext($1)) AS acquired",[botId]);
      if (!lock.rows[0].acquired) { await c.query('ROLLBACK'); return; }
      const cursor = await c.query('SELECT next_update FROM vas_app.telegram_cursor WHERE bot_id=$1',[botId]);
      const offset = Number(cursor.rows[0]?.next_update || 0);
      const updates = await call('getUpdates',{offset,timeout:3,limit:30,allowed_updates:['message']});
      let next = offset;
      for (const update of updates) {
        if (!Number.isSafeInteger(update.update_id) || update.update_id < next) continue;
        const reply = await applyUpdate(c,update.message);
        if (reply) replies.push(reply);
        next = update.update_id + 1;
      }
      if (next !== offset) await c.query(
        'INSERT INTO vas_app.telegram_cursor(bot_id,next_update) VALUES($1,$2) ON CONFLICT(bot_id) DO UPDATE SET next_update=$2',
        [botId,next]);
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK').catch(()=>{});
      throw e;
    } finally { c.release(); }
    for (const [chat,text] of replies) await send(chat,text).catch(()=>{});
  }
  function tick() {
    if (running) return;
    running = poll().catch(()=>{
      if (Date.now()-lastWarning > 300000) {
        lastWarning = Date.now();
        console.warn('VAS: проверьте доступ к Telegram, токен и отсутствие webhook.');
      }
    }).finally(()=>{running=null;});
  }
  return {
    get username(){return username;}, send, poll,
    start(){if(!timer){tick();timer=setInterval(tick,5000);timer.unref();}},
    async stop(){clearInterval(timer);timer=null;await running;},
  };
}
