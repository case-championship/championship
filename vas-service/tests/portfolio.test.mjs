import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {hash} from 'bcryptjs'
import {api} from './registered-session-fixture.mjs'
import {fresh} from './postgres-fixture.mjs'
import {childTeam} from './child-team-fixture.mjs'

const photo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAH0lEQVR4nGPcXhDJgAEsY2IxBSGACZfEqIZRDUNfAwCZFQKSxHsKFgAAAABJRU5ErkJggg=='
const webp='data:image/webp;base64,UklGRj4AAABXRUJQVlA4IDIAAADwAQCdASoQABAAAUAmJagCdLoAArl04wAAyMj4Ovs8qVH43ASs/t/8cyyfZ9y/JwAAAA=='
const work={title:'Холодный блонд',description:'Мягкий переход оттенков',image:photo}
function visitor(db){
 let cookie=''
 return async(action,fields={},expected=200)=>{
   const r=await api(new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json',cookie},body:JSON.stringify({slug:'branch-1',action,...fields})}),db,true)
   const result=await r.json()
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   if(expected==='deny')assert.ok(r.status>=400&&r.status<500,action+': expected 4xx; got '+r.status)
   else assert.equal(r.status,expected,action+': '+(result.error||''))
   return result
 }
}
async function account(db,master=null){
 const email=randomUUID()+'@example.invalid',password=randomUUID(),call=visitor(db)
 const e=(await db.query("INSERT INTO public.employees(last_name,first_name,email,password_hash,role_id,branch_id) VALUES('Проверка','Доступ',$1,$2,2,1) RETURNING id",[email,await hash(password,5)])).rows[0]
 if(master)await db.query('INSERT INTO vas_app.employee_options(employee_id,master_id,active) VALUES($1,$2,true)',[e.id,master.slice(2)])
 const info=await call('login',{email,password})
 assert.equal(info.user.role,master?'master':'employee')
 return call
}
async function client(db){
 const call=visitor(db),email=randomUUID()+'@example.invalid',name='Частное Имя',password=randomUUID()
 await call('register',{email,name,password,consent:true,consentVersion:'personal-data-2026-12-23-v1'})
 return {call,email,name}
}
function verifyNoPrivate(data){
 const forbidden=new Set(['email','phone','contact','contactPhone','hireDate','hiredAt','personalPhone','client','clientId','clientName','customer','visitId','appointmentId','password','password_hash','hash','token','token_hash','user','session','sessions','ratingEntries','users','visits'])
 const walk=obj=>{if(obj&&typeof obj==='object')for(const [k,v] of Object.entries(obj)){assert.ok(!forbidden.has(k),'Unexpected private field: '+k);walk(v)}}
 walk(data)
}
const marks=x=>[x.punctuality,x.politeness,x.quality]
test('Профиль мастера для гостя: оценки из БД, без данных клиентов; строгая привязка к филиалу',async t=>{
 const db=await fresh(t),anon=visitor(db),state=await anon('state')
 const master=state.masters.find(m=>m.rating.count>0);assert.ok(master)
 const rq={master:master.id},out=await anon('masterPortfolio',rq)
 assert.equal(out.master.id,master.id);assert.equal(out.master.name,master.name);assert.equal(out.master.job,master.job)
 const stored=(await db.query('SELECT punctuality_rating AS punctuality,politeness_rating AS politeness,work_quality_rating AS quality FROM public.master_ratings WHERE master_id=$1',[master.id.slice(2)])).rows
 assert.ok(stored.length>0);assert.deepEqual(out.reviews.map(marks).sort(),stored.map(marks).sort())
 assert.equal(out.works.length,0);verifyNoPrivate(out)
 await anon('masterPortfolio',{...rq,slug:'branch-2'},'deny')
 await anon('masterPortfolio',{master:'m-9999999'},'deny')
 await db.query('INSERT INTO vas_app.master_options(master_id,active) VALUES($1,false) ON CONFLICT(master_id) DO UPDATE SET active=false',[master.id.slice(2)])
 await anon('masterPortfolio',rq,'deny')
})

test('Работы мастера: изоляция кабинетов, изображение проверяется, изменение/удаление сохраняется',async t=>{
 const db=await fresh(t),team=await childTeam(db),[one,two]=team.masterIds.map(n=>'m-'+n)
 const uploader=await account(db,one),other=await account(db,two),guest=visitor(db),buyer=await client(db),staff=await account(db)
 for(const call of [guest,buyer.call,staff])await call('portfolioSave',work,'deny')
 for(const image of ['','not-an-image','data:image/png;base64,dGVzdA==','https://example.invalid/photo.png',photo.replace('image/png','image/jpeg'),'data:image/png;base64,'+'A'.repeat(650000)])
   await uploader('portfolioSave',{...work,image},'deny')
 await uploader('portfolioSave',{...work,title:'  '},'deny')
 assert.equal((await guest('masterPortfolio',{master:one})).works.length,0)
 const saved=await uploader('portfolioSave',work);assert.equal(saved.works.length,1)
 const id=saved.works[0].id;assert.ok(id)
 const stored=(await visitor(db.reconnect())('masterPortfolio',{master:one})).works[0]
 assert.deepEqual([stored.id,stored.title,stored.description,stored.image],[id,work.title,work.description,photo])
 verifyNoPrivate(stored)
 for(const call of [guest,buyer.call,other])for(const [action,data] of [['portfolioSave',{...work,id,title:'Чужая правка'}],['portfolioDelete',{id}]]){
   await call(action,data,'deny')
 }
 assert.equal((await guest('masterPortfolio',{master:one})).works[0].title,work.title)
 assert.equal((await guest('masterPortfolio',{master:two})).works.length,0)
 await uploader('portfolioSave',{...work,id,title:'Тёплый блонд',image:webp})
 const changed=(await visitor(db.reconnect())('masterPortfolio',{master:one})).works
 assert.equal(changed.length,1);assert.equal(changed[0].title,'Тёплый блонд');assert.equal(changed[0].image,webp)
 await uploader('portfolioDelete',{id})
 assert.deepEqual((await visitor(db.reconnect())('masterPortfolio',{master:one})).works,[])
})

test('После завершённого визита публикуется отзыв о мастере, но не оценка клиента; модерация сохраняется',async t=>{
 const db=await fresh(t),team=await childTeam(db),owner=await client(db),stranger=await client(db),staff=await account(db),guest=visitor(db)
 const master='m-'+team.masterIds[0],items=[{service:team.adult,master,price:1000,min:30}]
 const [day,options]=Object.entries((await owner.call('slots',{items})).slots).slice(1).find(([,arr])=>arr.length>0)
 const {confirmed:id}=await owner.call('book',{day,start:options[0],items}),comment='Подобрали удачный оттенок, результат понравился.'
 const review={id,master,punctuality:4,politeness:5,quality:4,comment}
 await owner.call('review',review,409)
 await db.query("UPDATE public.appointments SET starts_at=starts_at-interval '140 days',ends_at=ends_at-interval '140 days' WHERE id IN (SELECT appointment_id FROM vas_app.appointment_info WHERE visit_key=$1)",[id])
 await owner.call('review',review,409);await staff('complete',{id})
 await stranger.call('review',review,403);await owner.call('review',{...review,comment:'я'.repeat(501)},'deny')
 await owner.call('review',review);await owner.call('review',review,409)
 await staff('review',{id,master,punctuality:1,politeness:2})
 const current=await visitor(db.reconnect())('masterPortfolio',{master});verifyNoPrivate(current)
 assert.ok(!JSON.stringify(current).includes(owner.email)&&!JSON.stringify(current).includes(owner.name))
 assert.equal(current.reviews.length,1);const entry=current.reviews[0]
 assert.equal(entry.comment,comment);assert.deepEqual(marks(entry),[4,5,4])
 const rid=(await staff('state')).ratingEntries.find(x=>x.master===master&&x.direction==='master').id
 await staff('ratingModerate',{id:rid,operation:'update',punctuality:3,politeness:4,quality:5})
 const mod=(await guest('masterPortfolio',{master})).reviews[0];assert.deepEqual(marks(mod),[3,4,5]);assert.equal(mod.comment,comment)
 await staff('ratingModerate',{id:rid,operation:'delete',confirm:true})
 assert.deepEqual((await visitor(db.reconnect())('masterPortfolio',{master})).reviews,[])
})
