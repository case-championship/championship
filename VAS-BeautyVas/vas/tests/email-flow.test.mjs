import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {api} from '../server/http/api.mjs'
import {createMailer,enqueueEmail} from '../server/email/mailer.mjs'
import {fresh} from './postgres-fixture.mjs'
import {childTeam} from './child-team-fixture.mjs'
import {smtpSink} from './smtp-sink.mjs'
import {testCode} from './registered-session-fixture.mjs'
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
const pendingCount=(db,email)=>number(db,'SELECT count(*)::int n FROM vas_app.pending_registrations WHERE email=$1',[email])
const users=(db,email)=>number(db,'SELECT count(*)::int n FROM public.clients WHERE lower(email)=$1',[email])
const outCount=(db,email,kind)=>number(db,'SELECT count(*)::int n FROM vas_app.email_outbox WHERE recipient=$1 AND kind=$2',[email,kind])
const incoming=(db,email)=>db.query("SELECT subject,body FROM vas_app.email_outbox WHERE recipient=$1 AND kind='appointment' ORDER BY created_at DESC LIMIT 1",[email]).then(r=>r.rows[0])
const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
function containsVisit(mail,day,start,names){
 assert.ok(mail?.body)
 const txt=mail.body, [y,m,d]=day.split('-')
 assert.ok(txt.includes(day)||txt.includes(d+'.'+m+'.'+y),'Expected actual ISO or Russian date')
 assert.ok(txt.includes(clock(start)),'Expected Moscow start time')
 for(const name of names)assert.ok(txt.includes(name),'Missing booked service or master')
}
async function verified(db){
 const c=person(),v=visitor(db),challenge=await v('register',c)
 await v('verifyEmail',{challengeId:challenge.challengeId,code:await testCode(db,c.email)})
 return {c,v}
}
test('Почта: до подтверждения нет аккаунта и сессии, код одноразовый, есть срок и лимиты; старый вход сохранён',async t=>{
 const db=await fresh(t),v=visitor(db),a=person()
 db.mailer={enabled:false}
 await v('register',a,503);assert.equal(await pendingCount(db,a.email),0)
 db.mailer={enabled:true}
 const challenge=await v('register',a),id=challenge.challengeId,original=await testCode(db,a.email)
 assert.equal(challenge.verificationRequired,true);assert.equal(challenge.session,null);assert.ok(!('code' in challenge))
 assert.equal(await users(db,a.email),0);assert.equal((await v('state')).user,null)
 const credentials={email:a.email,password:a.password}
 assert.equal((await v('login',credentials)).challengeId,id)
 await v('resendVerification',{challengeId:id},429)
 const wrong=original==='000000'?'000001':'000000'
 for(let i=0;i<4;i++)await v('verifyEmail',{challengeId:id,code:wrong},400)
 await v('verifyEmail',{challengeId:id,code:wrong},429);await v('verifyEmail',{challengeId:id,code:original},429)
 await db.query("UPDATE vas_app.pending_registrations SET last_sent_at=now()-interval '61 seconds' WHERE challenge_id=$1",[id])
 assert.equal((await v('resendVerification',{challengeId:id})).challengeId,id)
 const replacement=await testCode(db,a.email);assert.notEqual(replacement,original)
 await v('verifyEmail',{challengeId:id,code:original},400)
 const success=await v('verifyEmail',{challengeId:id,code:replacement});assert.ok(success.session);assert.equal(success.user.role,'client')
 assert.equal(await users(db,a.email),1);assert.equal(await pendingCount(db,a.email),0)
 assert.equal(await number(db,'SELECT count(*)::int n FROM vas_app.verified_emails WHERE email=$1',[a.email]),1)
 await visitor(db)('verifyEmail',{challengeId:id,code:replacement},400)
 await v('logout');assert.equal((await v('login',credentials)).user.id,success.user.id)
 const expired=person(),ch=await visitor(db)('register',expired),b=await testCode(db,expired.email)
 await db.query("UPDATE vas_app.pending_registrations SET expires_at=now()-interval '1 second' WHERE challenge_id=$1",[ch.challengeId])
 await visitor(db)('verifyEmail',{challengeId:ch.challengeId,code:b},400)
 assert.equal(await users(db,expired.email),0)
 // A pre-migration account has no verification row but continues to sign in.
 await db.query('DELETE FROM vas_app.verified_emails WHERE email=$1',[a.email])
 await v('logout');assert.equal((await v('login',credentials)).user.id,success.user.id)
})
test('Почта: одиночная, семейная запись и перенос создают ровно одно письмо; неудачная запись — ни одного',async t=>{
 const db=await fresh(t),team=await childTeam(db),{v,c}=await verified(db),state=await v('state')
 const master=state.masters.find(m=>m.id==='m-'+team.masterIds[0]),service=state.services.find(s=>s.id===team.adult)
 const items=[{master:master.id,service:service.id,...master.rates[service.id]}],slots=(await v('slots',{items})).slots
 const [day,times]=Object.entries(slots).slice(1).find(([,ss])=>ss.length>=8)
 await visitor(db)('book',{items,day,start:times[0]},401)
 assert.equal(await outCount(db,c.email,'appointment'),0)
 const r=await v('book',{items,day,start:times[0]});assert.equal(r.emailQueued,true)
 containsVisit(await incoming(db,c.email),day,times[0],[master.name,service.name]);assert.equal(await outCount(db,c.email,'appointment'),1)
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
test('Nodemailer на loopback: SMTP видит только committed письмо; временный отказ оставляет его на повтор, после успеха код стирается',async t=>{
 const db=await fresh(t),sink=await smtpSink(),mailer=createMailer(db,{env:{SMTP_HOST:'127.0.0.1',SMTP_PORT:String(sink.port),SMTP_SECURE:'false',SMTP_REQUIRE_TLS:'false',SMTP_FROM:'vas@example.invalid'}})
 t.after(async()=>{await mailer.stop();await sink.stop()})
 assert.equal(mailer.enabled,true)
 const args={kind:'appointment',to:'smtp-test@example.invalid',subject:'VAS: тестовая запись',text:'Завтра в 12:45 — процедура у мастера.'}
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
 const sent=(await db.query('SELECT sent_at,body FROM vas_app.email_outbox WHERE id=$1',[retry.rows[0].id])).rows[0]
 assert.ok(sent.sent_at);assert.equal(sent.body,null);await mailer.kick();assert.equal(sink.messages.length,1)
})
