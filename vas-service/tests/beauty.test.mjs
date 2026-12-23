import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh} from './postgres-fixture.mjs'
import {api} from './registered-session-fixture.mjs'
import {readState} from '../server/db/repository.mjs'
import {sqlFile} from '../server/db/postgres.mjs'
import {randomUUID} from 'node:crypto'
import {hash} from 'bcryptjs'
import {addDays,todayInfo} from '../public/time.mjs'
const slug='branch-1'
const accepted={consent:true,consentVersion:'personal-data-2026-12-23-v1'}
function browser(db){
 let cookie=''
 return async (action,fields={},expected=200)=>{
  const response=await api(new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify({action,slug,...fields})}),db,true)
  const data=await response.json()
  if(expected)assert.equal(response.status,expected,action+' '+(data.error||''))
  if(response.headers.has('Set-Cookie'))cookie=response.headers.get('Set-Cookie').split(';')[0]
  return {...data,code:response.status}
 }
}
const credentials=()=>({email:randomUUID()+'@example.org',password:randomUUID(),name:'Тестовый Пользователь'})
const item=(m,id)=>({master:m.id,service:id,...m.rates[id]})
const free=slots=>Object.entries(slots).slice(1).find(([,times])=>times.length>3)
async function existing(db,role,branch=1){
 const client=role==='client',admin=role==='admin'
 const fields=credentials()
 const query=client?'UPDATE public.clients SET email=$1,password_hash=$2 WHERE id=1':
  'UPDATE public.employees SET email=$1,password_hash=$2 WHERE id=(SELECT min(id) FROM public.employees WHERE '+(admin?'role_id=1':'role_id=2 AND branch_id='+branch)+')'
 const update=await db.query(query,[fields.email,await hash(fields.password,5)])
 assert.equal(update.rowCount,1)
 const call=browser(db)
 const d=await call('login',{...fields,expectedRole:client?undefined:role})
 assert.equal(d.user.role,role)
 return call
}
test('Дамп, два запуска установки, роли, филиалы и изменения через SQL',async t=>{
 const db=await fresh(t)
 await db.query(sqlFile('02_vas_app.sql'))
 const read=browser(db),state=await readState(db)
 assert.equal(state.visits.length,34);assert.equal(state.users.length,31)
 assert.equal(state.masters.length,16)
 assert.equal(state.visits.flatMap(v=>v.reviews).length,26)
 const dir=(await read('directory')).salons
 assert.deepEqual(dir.map(s=>s.services.length),[18,14,13])
 assert.deepEqual(dir.map(s=>s.name),['Barbie','Beauty House','Beauty House'])
 for(const s of dir){
   const out=await read('showcase',{slug:s.id})
   assert.equal(out.salon.id,s.id)
   assert.ok(out.masters.every(m=>!m.contactPhone&&!m.email&&!m.hash))
 }
 const before=await read('state')
 assert.equal(before.setup,false)
 assert.equal(before.masters.length,8)
 const m=before.masters[0], k=Object.keys(m.rates)[0]
 await db.query('UPDATE public.master_services SET price=987.65 WHERE master_id=$1 AND service_id=$2',[m.id.slice(2),k.split('-')[2]])
 assert.equal((await read('state')).masters[0].rates[k].price,987.65)
 await read('setup',credentials(),403)
 await existing(db,'admin');await existing(db,'employee',2);await existing(db,'client')
})
test('Регистрация, вход, параллельное бронирование, перенос и отмена двух услуг',async t=>{
 const db=await fresh(t), a=browser(db), b=browser(db),anon=browser(db),creds=credentials()
 const {masters}=await a('register',{...creds,...accepted})
 await a('logout');await a('login',{...creds,password:'bad'},401)
 await a('login',creds);await b('register',{...credentials(),...accepted})
 const s1=Object.keys(masters[0].rates)[0],second=masters.find(m=>m.id!==masters[0].id&&Object.keys(m.rates).some(x=>x!==s1))
 const items=[item(masters[0],s1),item(second,Object.keys(second.rates).find(x=>x!==s1))]
 const [day,times]=free((await a('slots',{items})).slots)
 const fields={day,start:times[0],items}
 await anon('book',fields,401)
 await a('slots',{items:[{...items[0],price:0}]},409)
 const resp=await Promise.all([a('book',fields,null),b('book',fields,null)])
 assert.deepEqual(resp.map(x=>x.code).sort(),[200,409])
 const i=resp.findIndex(x=>x.code===200),winner=[a,b][i],loser=[b,a][i],id=resp[i].confirmed
 const query='SELECT a.* FROM public.appointments a JOIN vas_app.appointment_info i ON i.appointment_id=a.id WHERE i.visit_key=$1 ORDER BY i.position'
 const rows=async()=>(await db.query(query,[id])).rows
 const created=await rows()
 assert.equal(created.length,2)
 assert.equal(+created[0].ends_at,+created[1].starts_at)
 assert.notEqual(created[0].master_id,created[1].master_id)
 assert.equal((created[0].starts_at.getUTCHours()+3)*60+created[0].starts_at.getUTCMinutes(),fields.start)
 await loser('cancel',{id},403)
 await winner('book',{id,day,start:times[1]})
 assert.equal((await rows())[1].id,created[1].id)
 await winner('cancel',{id})
 assert.ok((await rows()).every(r=>r.status_id==='4'))
 assert.ok((await loser('slots',{items})).slots[day].includes(fields.start))
 assert.equal((await winner('state')).visits[0].cancelled,true)
})
test('Филиалы изолированы, редактирование услуг, мастера, смен, цен и доступа',async t=>{
 const db=await fresh(t),staff=await existing(db,'employee'),other=await existing(db,'employee',2)
 const info=await staff('state')
 await other('master',{id:info.masters[0].id},404)
 await staff('account',{...credentials(),role:'client'},403)
 const shared=info.services.find(s=>(s.id==='s-1-5'))
 await staff('service',{...shared,name:'Стрижка в первом филиале'})
 assert.equal((await other('state')).services.find(s=>s.id==='s-2-5')?.name,'Женская стрижка')
 const d=await staff('service',{name:'Новая процедура',category:'Волосы'})
 const service=d.services.find(s=>s.name==='Новая процедура').id
 const shifts=Array.from({length:7},(_,weekday)=>({weekday,start:600,end:1050,work:weekday!==2}))
 const data={name:'Мастер Тест',job:'Колорист',shifts,rates:{[service]:{price:1440.75,min:50}}}
 const m=(await staff('master',data)).masters.find(m=>m.name===data.name)
 assert.ok(m)
 const access=credentials()
 await staff('masterAccount',{master:m.id,...access,createOnly:true})
 const personal=browser(db)
 assert.equal((await personal('login',{...access,expectedRole:'master'})).masterProfile.id,m.id)
 const key=m.id.slice(2)
 assert.equal((await db.query('SELECT price FROM public.master_services WHERE master_id=$1',[key])).rows[0].price,'1440.75')
 assert.equal((await db.query('SELECT weekday FROM public.master_schedules WHERE master_id=$1 AND NOT works',[key])).rows[0].weekday,2)
 await staff('master',{...data,id:m.id,rates:{}})
 assert.ok(!(await staff('state')).masters.find(x=>x.id===m.id).rates[service])
 assert.equal((await personal('state')).user.role,'master')
})
test('Администратор добавляет салон, сотрудника и клиента, отключает доступ',async t=>{
 const db=await fresh(t),root=await existing(db,'admin')
 const attrs={code:'new-salon',name:'Тест',address:'Ярославль',open:540,close:1200}
 await root('salon',attrs)
 const fields={...credentials(),salon:attrs.code,role:'employee'}
 const d=await root('account',fields)
 const id=d.users.find(u=>u.email===fields.email).id
 const staff=browser(db)
 assert.equal((await staff('login',fields)).salon.id,attrs.code)
 await root('account',{...fields,id,active:false,password:''})
 assert.equal((await staff('state')).user,null)
 const person=credentials()
 await root('account',{...person,role:'client'})
 const client=browser(db)
 assert.equal((await client('login',person)).user.email,person.email)
 assert.equal((await db.query('SELECT count(*) n FROM public.salons')).rows[0].n,'3')
})
test('Один мастер, соседние интервалы, повторный вход, завершение и обе оценки',async t=>{
 const db=await fresh(t),staff=await existing(db,'employee'),client=browser(db)
 const {masters}=await client('register',{...credentials(),...accepted})
 const master=masters.find(m=>Object.keys(m.rates).length>1)
 const items=Object.keys(master.rates).slice(0,2).map(k=>item(master,k))
 const [day,times]=free((await client('slots',{items})).slots)
 const {confirmed:id}=await client('book',{items,day,start:times[0]})
 await client('book',{id,day,start:times[1]})
 await client('book',{id,day,start:times[0]})
 await staff('complete',{id},409)
 const target=addDays(todayInfo().date,-150)
 await db.query("UPDATE public.appointments SET starts_at=starts_at+($2::date-$3::date)*interval '1 day',ends_at=ends_at+($2::date-$3::date)*interval '1 day' WHERE id IN (SELECT appointment_id FROM vas_app.appointment_info WHERE visit_key=$1)",[id,target,day])
 await staff('complete',{id})
 const mark={id,master:master.id,punctuality:4,politeness:5}
 await client('review',{...mark,quality:4})
 await staff('review',mark)
 await staff('review',mark,409)
 assert.equal((await readState(db)).visits.find(v=>v.id===id).reviews.length,2)
})
test('Локальное создание дополнительного администратора без подмены старых аккаунтов',async t=>{
 const db=await fresh(t)
 const {addAdmin}=await import('../scripts/add-admin.mjs')
 const fields=credentials()
 await addAdmin(db,fields)
 await assert.rejects(addAdmin(db,fields),/уже занята/)
 assert.equal((await browser(db)('login',{...fields,entry:'public'})).user.role,'admin')
 await browser(db)('login',{...fields,password:'wrong-password',entry:'public'},401)
 const result=await browser(db)('login',{...fields,expectedRole:'admin'})
 assert.equal(result.user.role,'admin')
 assert.equal((await db.query('SELECT count(*) n FROM public.employees WHERE role_id=1')).rows[0].n,'3')
})
