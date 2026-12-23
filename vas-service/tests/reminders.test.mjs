import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fresh} from './postgres-fixture.mjs';
import {api} from './registered-session-fixture.mjs';
import {childTeam} from './child-team-fixture.mjs';
import {smtpSink} from './smtp-sink.mjs';
import {createMailer} from '../server/email/mailer.mjs';
import {createTelegram} from '../server/reminders/telegram.mjs';
import {createReminderWorker} from '../server/reminders/worker.mjs';
import {remindAt} from '../server/reminders/schedule.mjs';
import {sqlFile} from '../server/db/postgres.mjs';

const hour = 3600000;
test('Время напоминания зависит от близости визита',()=>{
  assert.equal(+remindAt(48*hour,0),24*hour);
  assert.equal(+remindAt(7*hour,0),5*hour);
  assert.equal(+remindAt(hour,0),45*60000);
  assert.equal(+remindAt(4*60000,0),2*60000);
});
function browser(db){
  let cookie='';
  return async(action,fields={},expected=200)=>{
    const res=await api(new Request('http://localhost/api',{method:'POST',
      headers:{'Content-Type':'application/json',cookie},body:JSON.stringify({action,slug:'branch-1',...fields})}),db,true);
    const data=await res.json();
    assert.equal(res.status,expected,action+' '+(data.error||''));
    if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
    return data;
  };
}
async function account(db){
  const email=randomUUID()+'@example.invalid',client=browser(db);
  const state=await client('register',{name:'Иван О’Коннор',password:randomUUID(),email,
    consent:true,consentVersion:'personal-data-2026-12-23-v1'});
  return {client,email,state};
}
const due=(db,key)=>db.query("UPDATE vas_app.visit_reminders SET next_attempt_at=now()-interval '10 seconds' WHERE booking_key=$1",[key]);
const jobs=async(db,key)=>(await db.query('SELECT * FROM vas_app.visit_reminders WHERE booking_key=$1 ORDER BY channel',[key])).rows;

test('Письмо после переноса, повтор при ошибке SMTP, отсутствие дублей и отмена',async t=>{
  const db=await fresh(t), team=await childTeam(db),{client,email,state}=await account(db);
  const m=state.masters.find(m=>m.id==='m-'+team.masterIds[0]);
  const items=[{master:m.id,service:team.adult,...m.rates[team.adult]}];
  const [day,options]=Object.entries((await client('slots',{items})).slots)[3];
  const {confirmed:id}=await client('book',{items,day,start:options[0]});
  const key='visit-'+id;
  const before=await jobs(db,key);
  assert.equal(before.length,2);
  assert.equal(+before[0].starts_at- +before[0].next_attempt_at,24*hour);
  await due(db,key);
  await client('book',{id,day,start:options[4]});
  const [moved]=await jobs(db,key);
  assert.equal(+moved.starts_at- +before[0].starts_at,hour);
  assert.ok(+moved.next_attempt_at>Date.now());
  const {confirmed:cancel}=await client('book',{items,day,start:options[8]});
  await client('cancel',{id:cancel});
  assert.equal((await jobs(db,'visit-'+cancel)).length,0);
  const sink=await smtpSink();
  db.mailer=createMailer(db,{env:{SMTP_HOST:'127.0.0.1',SMTP_PORT:String(sink.port),
    SMTP_SECURE:'false',SMTP_REQUIRE_TLS:'false',SMTP_FROM:'vas@example.invalid'}});
  t.after(async()=>{await db.mailer.stop();await sink.stop();});
  const worker=createReminderWorker(db);
  await worker.kick();
  assert.equal(sink.messages.length,0);
  sink.failOnce();
  await due(db,key);
  await worker.kick();
  assert.equal(sink.messages.length,0);
  assert.equal((await jobs(db,key))[0].attempts,1);
  await due(db,key);
  await Promise.all([worker.kick(),createReminderWorker(db).kick()]);
  await db.query(sqlFile('13_visit_reminders.sql'));
  await worker.kick();
  assert.equal(sink.messages.length,1);
  assert.equal(sink.messages[0].recipient,email);
  assert.match(sink.messages[0].body,/Напоминаем/);
  assert.match(sink.messages[0].html,/Напоминание о записи/);
  assert.ok(sink.messages[0].body.includes(m.name));
  assert.ok(sink.messages[0].body.includes('11:00'));
  assert.ok((await jobs(db,key))[0].sent_at);
});
test('Telegram подключается только через одноразовую ссылку в личном чате. Группа получает одно напоминание',async t=>{
  const db=await fresh(t),team=await childTeam(db),{client}=await account(db);
  const messages=[],updates=[];
  const request=async(url,params)=>{
    const method=url.split('/').at(-1), body=JSON.parse(params.body);
    let result=true;
    if(method==='getMe')result={id:123456,username:'TestVAS_bot'};
    else if(method==='getUpdates')result=updates.filter(u=>u.update_id>=body.offset);
    else if(method==='sendMessage')messages.push(body);
    else throw Error('Unexpected bot method');
    return Response.json({ok:true,result});
  };
  db.telegram=createTelegram(db,{env:{VAS_TELEGRAM_BOT_TOKEN:'123456:'+'x'.repeat(32)},request});
  await db.telegram.poll();
  await browser(db)('telegramLink',{},401);
  await client('telegramLink',{chat_id:100},400);
  const {url}=await client('telegramLink');
  const code=new URL(url).searchParams.get('start');
  const post=async(text,id,type='private')=>{
    updates.push({update_id:updates.length+1,message:{text,chat:{type,id},from:{id}}});
    await db.telegram.poll();
  };
  await post('/start '+code,123,'group');
  assert.equal((await client('telegramStatus')).connected,false);
  await post('/start '+code,123);
  await post('/start '+code,456);
  assert.deepEqual(await client('telegramStatus'),{connected:true});
  const fields={mode:'child',together:true,members:[{service:team.adult},{service:team.child},{service:team.child}]};
  const [day,[plan]]=Object.entries((await client('groupSlots',fields)).options)[3];
  const book=await client('groupBook',{...fields,day,start:plan.start,selection:plan.members});
  const key='group-'+book.confirmedGroup;
  await client('cancel',{id:book.confirmedVisits[1]});
  const sent=[];
  db.mailer={enabled:true,sendReminder:async(_,card)=>sent.push(card)};
  await due(db,key);
  const worker=createReminderWorker(db);
  await worker.kick();await worker.kick();
  assert.equal(sent.length,1);
  assert.ok(!sent[0].text.includes(plan.members[1].who));
  assert.ok(sent[0].text.includes(plan.members[2].who));
  const notifications=messages.filter(m=>m.text.includes('Напоминание о записи'));
  assert.equal(notifications.length,1);
  assert.equal(notifications[0].chat_id,'123');
  await post('/stop',123);
  assert.equal((await client('telegramStatus')).connected,false);
  await client('groupCancel',{id:book.confirmedGroup});
  const again=await client('groupBook',{...fields,day,start:plan.start,selection:plan.members});
  await client('groupCancel',{id:again.confirmedGroup});
  assert.equal((await jobs(db,'group-'+again.confirmedGroup)).length,0);
});
