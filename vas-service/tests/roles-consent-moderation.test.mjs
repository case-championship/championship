import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {hash} from 'bcryptjs'
import {api} from './registered-session-fixture.mjs'
import {sqlFile} from '../server/db/postgres.mjs'
import {fresh} from './postgres-fixture.mjs'
const consentVersion='personal-data-2026-12-23-v1'
const accepted={consent:true,consentVersion}
const credentials=()=>({email:randomUUID()+'@example.invalid',password:randomUUID(),name:'Тестовый Аккаунт'})
function visitor(pool,cookies={value:''}){
 return async(action,fields={},expected=200)=>{
   const r=await api(new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json',cookie:cookies.value},body:JSON.stringify({slug:'branch-1',action,...fields})}),pool,true)
   const out=await r.json();if(expected!==null)assert.equal(r.status,expected,action+': '+(out.error||''))
   if(r.headers.has('set-cookie'))cookies.value=r.headers.get('set-cookie').split(';')[0]
   return {...out,code:r.status}
 }
}
async function member(db,role,branch=1){
 const info=credentials(), password=await hash(info.password,5), session={value:''}, call=visitor(db,session);let id
 if(role==='client'){
   const r=await db.query('UPDATE public.clients SET email=$1,password_hash=$2 WHERE id=1 RETURNING id',[info.email,password]);id='c-'+r.rows[0].id
 }else{
   const r=await db.query('INSERT INTO public.employees(last_name,first_name,email,password_hash,role_id,branch_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',['Тест','Аккаунт',info.email,password,role==='admin'?1:2,role==='admin'?null:branch]);id='e-'+r.rows[0].id
   if(role==='host'||role==='master')await db.query('INSERT INTO vas_app.employee_options(employee_id,active,is_host,master_id) VALUES($1,true,$2,$3)',[r.rows[0].id,role==='host',role==='master'?(await db.query('SELECT min(id) AS id FROM public.masters WHERE branch_id=$1',[branch])).rows[0].id:null])
 }
 const d=await call('login',{email:info.email,password:info.password});assert.equal(d.user.id,id);assert.equal(d.user.role,role)
 return {id,call,info,session,d}
}
const scalar=async(db,s,args)=>(await db.query(s,args)).rows[0].n
const counts=async db=>(await db.query('SELECT (SELECT count(*) FROM public.clients) clients,(SELECT count(*) FROM public.appointments) visits,(SELECT count(*) FROM public.master_ratings) mr,(SELECT count(*) FROM public.client_punctuality_ratings) cr,(SELECT count(*) FROM vas_app.sessions) sessions')).rows[0]
test('Единый вход по логину и паролю для пяти ролей; профиль определяется сервером',async t=>{
 const db=await fresh(t)
 for(const role of ['client','admin','employee','host','master']){
   const {call,id,d}=await member(db,role);assert.equal((await call('state')).user.id,id)
   if(role==='admin')assert.ok(d.salons.length>1)
   if(role==='host')assert.deepEqual(d.salons.map(x=>x.id),['branch-1'])
   if(role==='master')assert.ok(d.masterProfile.id)
   await call('logout');assert.equal((await call('state')).user,null)
 }
})
test('Совпадающий e-mail в старой базе: разные пароли ведут в свои кабинеты, неоднозначный вход не создаёт сессию',async t=>{
 const db=await fresh(t),client=await member(db,'client'),admin=await member(db,'admin');await client.call('logout');await admin.call('logout')
 await db.query('UPDATE public.employees SET email=$1 WHERE id=$2',[client.info.email,admin.id.slice(2)])
 const enter=(password,extra={},expected=200)=>visitor(db)('login',{email:client.info.email,password,...extra},expected)
 assert.equal((await enter(client.info.password)).user.id,client.id);assert.equal((await enter(admin.info.password)).user.id,admin.id)
 await db.query('UPDATE public.employees SET password_hash=$1 WHERE id=$2',[await hash(client.info.password,5),admin.id.slice(2)])
 const before=await scalar(db,'SELECT count(*) n FROM vas_app.sessions')
 await enter(client.info.password,{},401);await enter(client.info.password,{expectedRole:'admin'},401)
 assert.equal(await scalar(db,'SELECT count(*) n FROM vas_app.sessions'),before)
})
test('Согласие клиента явно, актуально и сохраняется атомарно; повторная регистрация не создаёт второе согласие',async t=>{
 const db=await fresh(t),client=visitor(db),info=credentials();const orig=await counts(db)
 for(const bad of [{},{consent:false,consentVersion},{consent:'true',consentVersion},{consent:true},{consent:true,consentVersion:'old'}]){
   await client('register',{...info,...bad},400);assert.deepEqual(await counts(db),orig)
 }
 assert.equal(await scalar(db,'SELECT count(*) n FROM vas_app.client_consents'),'0')
 // Deliberately fail the consent write in this isolated test DB. The account/session must roll back with it.
 await db.query('ALTER TABLE vas_app.client_consents ADD CONSTRAINT qa_reject_consent CHECK(false) NOT VALID')
 const denied=await client('register',{...info,...accepted},null);assert.ok(denied.code>=400);assert.deepEqual(await counts(db),orig)
 await db.query('ALTER TABLE vas_app.client_consents DROP CONSTRAINT qa_reject_consent')
 const out=await client('register',{...info,...accepted});const id=out.user.id.slice(2)
 const q='SELECT consent_version,consented_at FROM vas_app.client_consents WHERE client_id=$1';const rows=(await db.query(q,[id])).rows
 assert.equal(rows.length,1);assert.equal(rows[0].consent_version,consentVersion);assert.ok(rows[0].consented_at instanceof Date)
 await client('logout');const duplicate=await client('register',{...info,...accepted});assert.equal(duplicate.activationRequired,true);assert.equal(duplicate.user,undefined);assert.deepEqual((await db.query(q,[id])).rows,rows)
 await client('login',info);assert.equal((await client('state')).user.id,out.user.id)
})
test('Миграция уже существующего vas_app: два реальных запуска init без потери записей или вымышленного согласия',async t=>{
 const db=await fresh(t,false);await db.query(sqlFile('02_vas_app.sql'))
 const before=await counts(db);assert.equal(before.visits,'34');assert.equal(before.mr,'13');assert.equal(before.cr,'13')
 assert.equal(await scalar(db,"SELECT to_regclass('vas_app.client_consents') n"),null)
 const dbName=await scalar(db,'SELECT current_database() n');assert.match(dbName,/^vas_test_[0-9a-f]{32}$/)
 const run=promisify(execFile),script=fileURLToPath(new URL('../scripts/init.mjs',import.meta.url))
 for(let k=0;k<2;k++){
   await run(process.execPath,[script],{env:{...process.env,PGDATABASE:dbName}})
   assert.deepEqual(await counts(db),before);assert.equal(await scalar(db,'SELECT count(*) n FROM vas_app.client_consents'),'0')
 }
 const {call,info}=await member(db,'client');await call('logout');await call('login',info);assert.equal(await scalar(db,'SELECT count(*) n FROM vas_app.client_consents'),'0')
})
const findRating=(v,id)=>v.ratingEntries.find(x=>x.id===id)
const edits=r=>r.direction==='master'?{punctuality:2,politeness:4,quality:1}:{punctuality:3,politeness:5}
const marks=r=>Object.fromEntries(['punctuality','politeness',...(r.direction==='master'?['quality']:[])].map(k=>[k,r[k]]))
const update=(call,r,val)=>call('ratingModerate',{id:r.id,operation:'update',...val})
const remove=(call,r)=>call('ratingModerate',{id:r.id,operation:'delete',confirm:true})
const independentAggregate=(all,r)=>{
 const rows=all.filter(x=>x.direction===r.direction&&x[r.direction]===r[r.direction]);const fields=r.direction==='master'?['punctuality','politeness','quality']:['punctuality','politeness'];const avg=xs=>xs.length?Math.round(xs.reduce((a,b)=>a+b,0)/xs.length*10)/10:null
 const groups=fields.map(k=>rows.map(v=>v[k]).filter(Number.isInteger));return {count:rows.length,average:avg(groups.flat()),...Object.fromEntries(fields.map((k,i)=>[k,avg(groups[i])]))}
}
const readRating=(db,r)=>db.query(r.direction==='master'?'SELECT punctuality_rating AS punctuality,politeness_rating AS politeness,work_quality_rating AS quality FROM public.master_ratings WHERE id=$1':'SELECT c.rating AS punctuality,l.client_politeness AS politeness FROM public.client_punctuality_ratings c LEFT JOIN vas_app.review_links l ON l.client_rating_id=c.id WHERE c.id=$1',[r.id.slice(3)]).then(d=>d.rows)
test('Администратор и сотрудник модерируют обе категории оценок; права по салону, шкала, подтверждение, журнал и пересчёт',async t=>{
 const db=await fresh(t),admin=await member(db,'admin'),staff=await member(db,'employee',1),other=await member(db,'employee',2),client=await member(db,'client'),master=await member(db,'master')
 const all=admin.d.ratingEntries,local=staff.d.ratingEntries,foreign=other.d.ratingEntries
 assert.ok(all.length>=26);assert.ok(local.length&&local.length<all.length);assert.ok(foreign.length)
 assert.ok(local.every(r=>r.salon==='branch-1'));assert.ok(foreign.every(r=>r.salon==='branch-2'))
 const viewOther=await staff.call('state',{slug:'branch-2'});assert.equal(viewOther.salon.id,'branch-1');assert.ok(viewOther.ratingEntries.every(r=>r.salon==='branch-1'))
 for(const actor of [client,master]){
  assert.equal(actor.d.ratingEntries,undefined)
  await actor.call('ratingModerate',{id:local[0].id,operation:'update',...edits(local[0])},403)
 }
 await staff.call('ratingModerate',{id:foreign[0].id,operation:'update',...edits(foreign[0])},404)
 const entry=local.find(r=>r.direction==='master');assert.ok(entry)
 for(const [field,bad] of [['punctuality',0],['politeness',6],['quality',2.5]])
   await staff.call('ratingModerate',{id:entry.id,operation:'update',...edits(entry),[field]:bad},400)
 for(const c of [{},{confirm:false}])await staff.call('ratingModerate',{id:entry.id,operation:'delete',...c},400)
 assert.deepEqual(marks(findRating(await admin.call('state'),entry.id)),marks(entry))
 const legacy=local.find(r=>r.direction==='client'&&r.politeness===null);assert.ok(legacy,'old untouched client score is null, not 0/5')
 assert.equal(findRating(await update(staff.call,legacy,{punctuality:4,politeness:null}),legacy.id).politeness,null)
 for(const [actor,entries] of [[staff,local],[admin,foreign]])for(const direction of ['master','client']){
   const r=entries.find(x=>x.direction===direction);assert.ok(r)
   const oldRating=direction==='master'?(await visitor(db)('state',{slug:r.salon})).masters.find(m=>m.id===r.master).rating:
    (await admin.call('state')).users.find(u=>u.id===r.client).rating
   const values=edits(r),out=await update(actor.call,r,values);assert.deepEqual(marks(findRating(out,r.id)),values)
   assert.deepEqual((await readRating(db,r))[0],values)
   const updated=await visitor(db.reconnect(),actor.session)('state');assert.deepEqual(marks(findRating(updated,r.id)),values)
   const newRating=()=>direction==='master'?visitor(db)('state',{slug:r.salon}).then(d=>d.masters.find(m=>m.id===r.master).rating):admin.call('state').then(d=>d.users.find(u=>u.id===r.client).rating)
   assert.equal((await newRating()).count,oldRating.count)
   assert.deepEqual(await newRating(),independentAggregate((await admin.call('state')).ratingEntries,r))
   await remove(actor.call,r);assert.deepEqual(await readRating(db,r),[])
   assert.equal(findRating(await visitor(db.reconnect(),actor.session)('state'),r.id),undefined);assert.equal((await newRating()).count,oldRating.count-1)
   assert.deepEqual(await newRating(),independentAggregate((await admin.call('state')).ratingEntries,r))
   const audit=(await db.query('SELECT actor_id,operation,before_marks,after_marks FROM vas_app.rating_moderation_audit WHERE direction=$1 AND rating_id=$2 ORDER BY changed_at',[direction,r.id.slice(3)])).rows
   assert.ok(audit.some(a=>a.actor_id===actor.id.slice(2)&&a.operation==='update'&&a.before_marks&&a.after_marks));assert.ok(audit.some(a=>a.actor_id===actor.id.slice(2)&&a.operation==='delete'&&a.before_marks&&a.after_marks===null))
 }
})
test('Историческая оценка без обращения привязана к мастеру, а не к выдуманной записи',async t=>{
 const db=await fresh(t)
 const pair=(await db.query('SELECT m.id AS mid,c.id AS cid FROM public.masters m CROSS JOIN public.clients c WHERE m.branch_id=1 AND NOT EXISTS(SELECT 1 FROM public.appointments a WHERE a.master_id=m.id AND a.client_id=c.id) LIMIT 1')).rows[0];assert.ok(pair)
 const raw=(await db.query('INSERT INTO public.client_punctuality_ratings(master_id,client_id,rating) VALUES($1,$2,3) RETURNING id',[pair.mid,pair.cid])).rows[0]
 const staff=await member(db,'employee'),id='cr-'+raw.id,r=findRating(staff.d,id);assert.ok(r);assert.equal(r.salon,'branch-1');assert.equal(r.visitId,null);assert.equal(r.politeness,null)
 const values={politeness:5,punctuality:1};await update(staff.call,r,values)
 const next=findRating(await visitor(db.reconnect(),staff.session)('state'),id);assert.deepEqual(marks(next),values);assert.equal(next.visitId,null)
 await remove(staff.call,r);assert.deepEqual(await readRating(db,r),[])
})
