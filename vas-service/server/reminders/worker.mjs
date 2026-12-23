import { readState } from '../db/repository.mjs';
import { isMailAddress } from '../email/mailer.mjs';
import { appointmentMessage, publicBaseUrl } from '../email/templates.mjs';
import { clock } from '../../public/time.mjs';
import { bookingKey, visitTime } from './schedule.mjs';

// Each channel owns a separate row. Keep its lock until the provider accepts the
// message or the retry time is committed. A second worker skips locked deliveries.
export function createReminderWorker(db, { interval=30000 }={}) {
  let timer, running;
  async function deliver(c, job) {
    const state = await readState(c);
    const visits = state.visits.filter(v => bookingKey(v) === job.booking_key && !v.cancelled && !v.completed)
      .sort((a,b)=>a.start-b.start || (a.group?.index||0)-(b.group?.index||0));
    const first = visits[0];
    if (!first || visitTime(first) !== +job.starts_at || +job.starts_at <= Date.now()) return false;
    const owner = state.users.find(u => u.id === (first.owner || first.client));
    const branch = state.salons.find(s => s.id === first.salon);
    if (!owner?.active || owner.role !== 'client' || owner.isActivated === false || owner.archived ||
        owner.dependent || !branch || branch.archived ||
        visits.some(v => (v.owner || v.client) !== owner.id || v.salon !== branch.id)) return false;
    if (job.channel === 'email') {
      if (!isMailAddress(owner.email)) return false;
      const message = appointmentMessage(branch,visits,false,true);
      await db.mailer.sendReminder(owner.email,message,job.booking_key+'-'+job.starts_at.valueOf());
    } else {
      const row = (await c.query('SELECT chat_id FROM vas_app.telegram_links WHERE client_id=$1 AND chat_id IS NOT NULL FOR SHARE',
        [owner.id.slice(2)])).rows[0];
      if (!row || +job.starts_at <= Date.now()) return false;
      const text = [
        'VAS’ · Напоминание о записи',
        first.day.split('-').reverse().join('.')+' в '+clock(first.start)+' (МСК)',
        branch.name,branch.address,
        publicBaseUrl()+'/s/'+encodeURIComponent(branch.id)+'?view=history',
        'Отключить напоминания в Telegram — /stop',
      ].filter(Boolean).join('\n');
      await db.telegram.send(row.chat_id,text);
    }
    return true;
  }
  async function next(channels) {
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      const job = (await c.query(
        `SELECT * FROM vas_app.visit_reminders
         WHERE channel=ANY($1::text[]) AND sent_at IS NULL AND skipped_at IS NULL
           AND next_attempt_at<=now() AND starts_at>now()
         ORDER BY next_attempt_at,booking_key,channel LIMIT 1 FOR UPDATE SKIP LOCKED`, [channels])).rows[0];
      if (!job) {await c.query('COMMIT');return false;}
      const key = [job.booking_key,job.channel];
      let sent;
      try {
        sent = await deliver(c,job);
      } catch (error) {
        // A SQL failure must roll back. SMTP/Telegram failures get bounded retries.
        if (error.severity) throw error;
        await c.query(
          `UPDATE vas_app.visit_reminders SET attempts=attempts+1,
           next_attempt_at=now()+($3::int * interval '1 minute'),
           skipped_at=CASE WHEN attempts>=7 THEN now() END
           WHERE booking_key=$1 AND channel=$2`,
          [...key,Math.min(15,2 ** job.attempts)]);
        await c.query('COMMIT');
        return true;
      }
      await c.query(
        `UPDATE vas_app.visit_reminders SET sent_at=CASE WHEN $3::boolean THEN now() END,
         skipped_at=CASE WHEN NOT $3::boolean THEN now() END
         WHERE booking_key=$1 AND channel=$2`, [...key,sent]);
      await c.query('COMMIT');
      return true;
    } catch (error) {
      await c.query('ROLLBACK').catch(()=>{});
      throw error;
    } finally { c.release(); }
  }
  async function drain() {
    const channels = [];
    if (db.mailer?.enabled) channels.push('email');
    if (db.telegram?.username) channels.push('telegram');
    if (!channels.length) return;
    await db.query("DELETE FROM vas_app.visit_reminders WHERE starts_at < now() - interval '7 days'");
    for(let i=0;i<30;i++) if (!(await next(channels))) break;
  }
  function kick() {
    running ??= drain().finally(()=>{running=null;});
    return running;
  }
  function tick() {
    void kick().catch(()=>console.warn('VAS: не удалось проверить напоминания. Проверьте миграцию 13 и подключение к базе.'));
  }
  return {kick,
    start(){if(!timer){tick();timer=setInterval(tick,interval);timer.unref();}},
    async stop(){clearInterval(timer);timer=null;await running;},
  };
}
