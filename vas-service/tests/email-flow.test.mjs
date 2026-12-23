import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash, randomUUID} from 'node:crypto'
import {api} from '../server/http/api.mjs'
import {createMailer,enqueueEmail} from '../server/email/mailer.mjs'
import {fresh} from './postgres-fixture.mjs'
import {childTeam} from './child-team-fixture.mjs'
import {smtpSink} from './smtp-sink.mjs'
import {testLink} from './registered-session-fixture.mjs'
const person=()=>({email:randomUUID()+'@example.invalid',name:'Тестовый клиент',password:randomUUID(),consent:true,consentVersion:'personal-data-2026-12-23-v1'})
function visitor(db){
 let cookie=''
 return async(action,fields={},expected=200)=>{
  const req=new Request('http://localhost/api',{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify({action,slug:'branch-1',...fields})})
  const res=await api(req,db,true),data=await res.json(),session=res.headers.get('set-cookie')
  if(expected!==null)assert.equal(res.status,expected,action+': '+(data.error||''))
  if(session)cookie=session.split(';')[0]
  return {...data,session,status:res.status}
 }
}
const number=async(db,sql,args=[])=>(await db.query(sql,args)).rows[0].n
const users=(db,email)=>number(db,'SELECT count(*)::int n FROM public.clients WHERE lower(email)=$1',[email])
const outCount=(db,email,kind)=>number(db,'SELECT count(*)::int n FROM vas_app.email_outbox WHERE recipient=$1 AND kind=$2',[email,kind])
const incoming=(db,email)=>db.query("SELECT subject,body,html_body FROM vas_app.email_outbox WHERE recipient=$1 AND kind='appointment' ORDER BY created_at DESC LIMIT 1",[email]).then(r=>r.rows[0])
const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
function containsVisit(mail,day,start,names){
 assert.ok(mail?.body)
 const txt=mail.body, [y,m,d]=day.split('-')
 assert.ok(txt.includes(day)||txt.includes(d+'.'+m+'.'+y),'Expected actual ISO or Russian date')
 assert.ok(txt.includes(clock(start)),'Expected Moscow start time')
 for(const name of names){assert.ok(txt.includes(name),'Missing booked service or master');assert.ok(mail.html_body.includes(name),'Missing name in HTML card')}
 assert.ok(mail.html_body.includes(clock(start)));assert.match(mail.html_body,/<table/i)
}
async function verified(db){
 const c=person(),v=visitor(db)
 await v('register',c)
 await v('activateEmail',{token:(await testLink(db,c.email)).searchParams.get('token')})
 return {c,v}
}
test('Почта: неактивная учётная запись, атомарная активация; истечение, повторная отправка и однократное применение ссылки',async t=>{
 const db=await fresh(t),v=visitor(db),a=person()
 db.mailer={enabled:false}
 await v('register',a,503);assert.equal(await users(db,a.email),0)
 db.mailer={enabled:true}
 const challenge=await v('register',a),id=challenge.challengeId
 const original=(await testLink(db,a.email)).searchParams.get('token')
 assert.equal(challenge.activationRequired,true);assert.equal(challenge.session,null)
 assert.ok(!JSON.stringify(challenge).includes(original))
 const account=async email=>(await db.query('SELECT id,is_activated,activation_token_hash,activation_expires_at FROM public.clients WHERE lower(email)=$1',[email])).rows[0]
 const before=await account(a.email)
 assert.equal(before.is_activated,false)
 assert.equal(before.activation_token_hash,createHash('sha256').update(original).digest('hex'))
 assert.ok(before.activation_expires_at>new Date())
 assert.equal((await v('state')).user,null)
 const credentials={email:a.email,password:a.password}
 const login=await v('login',credentials)
 assert.equal(login.challengeId,id);assert.equal(login.session,null);assert.equal((await v('state')).user,null)
 const dupe=await v('register',{...a,password:randomUUID()})
 assert.equal(dupe.session,null);assert.equal(await users(db,a.email),1)
 const catalog=await v('state'),master=catalog.masters.find(m=>Object.keys(m.rates).length),svc=Object.keys(master.rates)[0]
 const items=[{master:master.id,service:svc,...master.rates[svc]}],slots=(await v('slots',{items})).slots
 const [day,available]=Object.entries(slots).find(([,ss])=>ss.length);await v('book',{items,day,start:available[0]},401)
 await v('resendActivation',{challengeId:id},429)
 const expired=person()
 await visitor(db)('register',expired)
 const second=(await testLink(db,expired.email)).searchParams.get('token')
 assert.notEqual(second,original)
 await db.query("UPDATE public.clients SET activation_expires_at=now()-interval '1 second' WHERE email=$1",[expired.email])
 await visitor(db)('activateEmail',{token:second},400)
 assert.equal((await account(expired.email)).is_activated,false)
 await v('activateEmail',{token:randomUUID().replaceAll('-','')},400)
 await db.query("UPDATE public.clients SET activation_last_sent_at=now()-interval '61 seconds' WHERE activation_challenge_id=$1",[id])
 assert.equal((await v('resendActivation',{challengeId:id})).challengeId,id)
 const replacement=(await testLink(db,a.email)).searchParams.get('token')
 assert.notEqual(replacement,original)
 await v('activateEmail',{token:original},400)
 const results=await Promise.all([v('activateEmail',{token:replacement},null),visitor(db)('activateEmail',{token:replacement},null)])
 assert.deepEqual(results.map(x=>x.status).sort(),[200,400])
 const success=results.find(x=>x.status===200);assert.ok(success.session);assert.equal(success.user.role,'client')
 assert.equal(results.find(x=>x.status===400).session,null)
 const after=await account(a.email);assert.equal(after.id,before.id);assert.equal(after.is_activated,true);assert.equal(after.activation_token_hash,null)
 assert.equal(await users(db,a.email),1);assert.equal((await visitor(db)('login',credentials)).user.id,success.user.id)
 await visitor(db)('activateEmail',{token:replacement},400)
 const old=(await db.query('SELECT is_activated FROM public.clients WHERE id=1')).rows[0]
 assert.equal(old.is_activated,true)
})
test('Почта: одиночная, семейная запись и перенос создают ровно одно письмо; неудачная запись — ни одного',async t=>{
 const db=await fresh(t),team=await childTeam(db),{v,c}=await verified(db)
 await db.query('UPDATE public.branches SET address=$1 WHERE id=1',['Тест & <корпус>'])
 const state=await v('state')
 const master=state.masters.find(m=>m.id==='m-'+team.masterIds[0]),service=state.services.find(s=>s.id===team.adult)
 const items=[{master:master.id,service:service.id,...master.rates[service.id]}],slots=(await v('slots',{items})).slots
 const [day,times]=Object.entries(slots).slice(1).find(([,ss])=>ss.length>=8)
 await visitor(db)('book',{items,day,start:times[0]},401)
 assert.equal(await outCount(db,c.email,'appointment'),0)
 const r=await v('book',{items,day,start:times[0]});assert.equal(r.emailQueued,true)
 const single=await incoming(db,c.email);containsVisit(single,day,times[0],[master.name,service.name]);assert.ok(single.body.includes('Тест & <корпус>'));assert.ok(single.html_body.includes('Тест &amp; &lt;корпус&gt;'));assert.equal(await outCount(db,c.email,'appointment'),1)
 await v('book',{items,day,start:times[0]},409);assert.equal(await outCount(db,c.email,'appointment'),1)
 await v('book',{id:r.confirmed,day,start:times[3]});containsVisit(await incoming(db,c.email),day,times[3],[master.name,service.name]);assert.equal(await outCount(db,c.email,'appointment'),2)
 const group={mode:'child',together:true,members:[{service:team.adult},{service:team.child}]}
 const choose=async fields=>{const win=await v('groupSlots',fields);const [d,opts]=Object.entries(win.options).slice(2).find(([,o])=>o.length>1);const o=opts.at(-1);return {...fields,day:d,start:o.start,selection:o.members}}
 const fields=await choose(group),gr=await v('groupBook',fields);assert.equal(gr.emailQueued,true)
 containsVisit(await incoming(db,c.email),fields.day,fields.start,fields.selection.flatMap(m=>[m.who,m.name]))
 assert.equal(await outCount(db,c.email,'appointment'),3)
 const moved=await choose({...group,id:gr.confirmedGroup});const otherStart=moved.start-15
 const middle=(await v('groupSlots',{...group,id:gr.confirmedGroup})).options[moved.day].find(x=>x.start===otherStart)
 assert.ok(middle)
 const m=await v('groupBook',{...moved,start:middle.start,selection:middle.members});assert.equal(m.emailQueued,true)
 containsVisit(await incoming(db,c.email),moved.day,middle.start,middle.members.flatMap(x=>[x.name,x.who]));assert.equal(await outCount(db,c.email,'appointment'),4)
})
test('Nodemailer на loopback: SMTP видит только committed письмо; временный отказ оставляет его на повтор, текст и HTML стираются после отправки',async t=>{
 const db=await fresh(t),sink=await smtpSink(),mailer=createMailer(db,{env:{SMTP_HOST:'127.0.0.1',SMTP_PORT:String(sink.port),SMTP_SECURE:'false',SMTP_REQUIRE_TLS:'false',SMTP_FROM:'vas@example.invalid'}})
 t.after(async()=>{await mailer.stop();await sink.stop()})
 assert.equal(mailer.enabled,true)
 const args={kind:'appointment',to:'smtp-test@example.invalid',subject:'VAS: тестовая запись',text:'Завтра в 12:45 — процедура у мастера.',html:'<p>Визит в 12:45</p>'}
 const c=await db.connect()
 try{
  await c.query('BEGIN');await enqueueEmail(c,args);await mailer.kick();assert.equal(sink.messages.length,0);await c.query('ROLLBACK')
  await c.query('BEGIN');await enqueueEmail(c,args);await c.query('COMMIT')
 }finally{c.release()}
 sink.failOnce();await mailer.kick();assert.equal(sink.messages.length,0)
 const retry=await db.query('SELECT id,attempts,body,sent_at,failed_at FROM vas_app.email_outbox WHERE recipient=$1',[args.to])
 assert.equal(retry.rows[0].attempts,1);assert.equal(retry.rows[0].sent_at,null);assert.equal(retry.rows[0].failed_at,null);assert.ok(retry.rows[0].body)
 await db.query("UPDATE vas_app.email_outbox SET next_attempt_at=now()-interval '1 second' WHERE id=$1",[retry.rows[0].id]);await mailer.kick()
 assert.equal(sink.messages.length,1);assert.equal(sink.messages[0].recipient,args.to);assert.ok(sink.messages[0].body.includes('Завтра в 12:45'))
 assert.match(sink.messages[0].headers,/multipart\/alternative/i);assert.equal(sink.messages[0].html,args.html)
 const sent=(await db.query('SELECT sent_at,body,html_body FROM vas_app.email_outbox WHERE id=$1',[retry.rows[0].id])).rows[0]
 assert.ok(sent.sent_at);assert.equal(sent.body,null);assert.equal(sent.html_body,null);await mailer.kick();assert.equal(sink.messages.length,1)
})
