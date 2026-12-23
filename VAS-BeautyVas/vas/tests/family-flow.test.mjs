import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {hash} from 'bcryptjs'
import {fresh} from './postgres-fixture.mjs'
import {api} from './registered-session-fixture.mjs'
import {sqlFile} from '../server/db/postgres.mjs'
import {addDays,todayInfo} from '../public/time.mjs'
const accepted={consent:true,consentVersion:'personal-data-2026-12-23-v1'}
const slug='branch-1',creds=()=>({email:randomUUID()+'@example.invalid',password:randomUUID(),name:'Тестовый клиент'})
function visitor(db,cookies={value:''}){
 return async(action,fields={},expected=200)=>{
  const res=await api(new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json',cookie:cookies.value},body:JSON.stringify({slug,action,...fields})}),db,true)
  const data=await res.json();if(expected!==null)assert.equal(res.status,expected,action+': '+(data.error||''))
  if(res.headers.has('set-cookie'))cookies.value=res.headers.get('set-cookie').split(';')[0]
  return {...data,code:res.status}
 }
}
const scalar=async(db,s,args)=>(await db.query(s,args)).rows[0].n
async function client(db){const call=visitor(db),u=await call('register',{...creds(),...accepted});return {call,id:u.user.id}}
async function staff(db,branch=1){const call=visitor(db),c=creds();await db.query('INSERT INTO public.employees(last_name,first_name,email,password_hash,role_id,branch_id) VALUES($1,$2,$3,$4,2,$5)',['QA','Сотрудник',c.email,await hash(c.password,5),branch]);await call('login',c);return call}
const family=(members,together=true)=>({mode:'family',together,members})
const child=members=>({mode:'child',together:true,members})
const member=(s,m)=>({service:s,master:m})
const dates=(slots)=>Object.entries(slots.options).filter(([day,opts])=>opts.length>0&&day>todayInfo().date)
const opt=(slots,day,start)=>slots.options[day]?.find(r=>r.start===start)
const payload=(req,day,o)=>({...req,day,start:o.start,selection:o.members})
const item=(s,m,rate)=>({service:s,master:m,...rate})
async function catalog(db){
 // Deliberately unequal shifts and durations in this isolated DB: one master starts after the others, the last finishes early.
 const employee=await staff(db),s=(await employee('service',{name:'Групповой тест',category:'Контроль'})).services.find(s=>s.name==='Групповой тест').id
 const masters=[];const durations=[30,45,60,75,90];const state=await employee('state');const open=state.salon.open
 for(let n=0;n<5;n++){
   const starts=n===4?open+60:open,ends=n===4?open+360:open+480
   const shifts=Array.from({length:7},(_,weekday)=>({weekday,start:starts,end:ends,work:true}))
   const who='Тест мастер '+(n+1),data=await employee('master',{name:who,job:'Стилист',shifts,rates:{[s]:{price:1000+100*n,min:durations[n]}}})
   masters.push(data.masters.find(m=>m.name===who))
 }
 return {employee,s,masters,open,durations,members:masters.map(m=>member(s,m.id))}
}
const visitCounts=async db=>(await db.query('SELECT (SELECT count(*) FROM public.appointments) a,(SELECT count(*) FROM vas_app.booking_groups) g,(SELECT count(*) FROM vas_app.group_members) m,(SELECT count(*) FROM vas_app.family_dependents) d')).rows[0]
const appointmentRows=async(db,visits)=>(await db.query(`SELECT a.id,a.client_id,a.master_id,a.starts_at,a.ends_at,a.status_id FROM public.appointments a JOIN vas_app.appointment_info i ON i.appointment_id=a.id WHERE i.visit_key=ANY($1::text[]) ORDER BY a.starts_at,a.master_id`,[visits])).rows
const constraintNames=async db=>(await db.query("SELECT conname,pg_get_constraintdef(oid) def FROM pg_constraint WHERE conrelid='public.appointments'::regclass AND contype='x' ORDER BY conname")).rows
function fixedMorning(t){const date=addDays(todayInfo().date,1);const now=Date.parse(date+'T09:00:00+03:00');t.mock.method(Date,'now',()=>now);return date}
test('Миграция 05 на уже работавшей базе 04 идемпотентна: старые визиты, оценки, согласие и оба запрета накладок сохранены',async t=>{
 const db=await fresh(t,false);await db.query(sqlFile('02_vas_app.sql'));await db.query(sqlFile('04_consent_moderation.sql'))
 // Pre-existing accounts with a recorded consent and seeded visits/ratings.
 await db.query('INSERT INTO vas_app.client_consents(client_id,consent_version) VALUES(1,$1)',[accepted.consentVersion]);
 const counts=async()=>(await db.query('SELECT (SELECT count(*) FROM public.clients) c,(SELECT count(*) FROM public.appointments) a,(SELECT count(*) FROM public.master_ratings) mr,(SELECT count(*) FROM public.client_punctuality_ratings) cr,(SELECT count(*) FROM vas_app.client_consents) gc')).rows[0]
 const before=await counts(),constraints=await constraintNames(db);assert.equal(before.a,'34');assert.equal(before.gc,'1');assert.equal(constraints.length,2)
 const name=await scalar(db,'SELECT current_database() n');assert.match(name,/^vas_test_[0-9a-f]{32}$/)
 const run=promisify(execFile),script=fileURLToPath(new URL('../scripts/init.mjs',import.meta.url))
 for(let k=0;k<2;k++){
  await run(process.execPath,[script],{env:{...process.env,PGDATABASE:name}})
  assert.deepEqual(await counts(),before);assert.deepEqual(await constraintNames(db),constraints)
  assert.deepEqual(await visitCounts(db),{a:'34',g:'0',m:'0',d:'0'})
 }
})
test('Семья 2–5: разные смены, подбор мастеров, точная длительность каждого участника, история только владельца',async t=>{
 const db=await fresh(t),owner=await client(db),stranger=await client(db),{s,masters,open,durations,members,employee}=await catalog(db)
 for(const n of [1,6])await owner.call('groupSlots',family(Array.from({length:n},()=>({service:s}))),400)
 const req=family(members),free=await owner.call('groupSlots',req);const [day,options]=dates(free)[0];assert.ok(options.length)
 assert.equal(options[0].start,open+60);assert.ok(options.every(o=>o.start+90<=open+360));assert.deepEqual(options[0].members.map(m=>m.master),members.map(m=>m.master));assert.equal(new Set(options[0].members.map(m=>m.master)).size,5)
 for(const o of options)assert.ok(o.members.every((m,i)=>m.from===o.start&&m.to-m.from===durations[i]&&m.price===1000+100*i))
 // Same service for everyone with no preselected master must yield distinct qualified specialists.
 const auto=await owner.call('groupSlots',family(members.map(({service})=>({service}))));const autoOption=dates(auto)[0][1][0];assert.equal(new Set(autoOption.members.map(m=>m.master)).size,5)
 const nUsers=await scalar(db,'SELECT count(*) n FROM public.clients WHERE email IS NOT NULL'),nConsent=await scalar(db,'SELECT count(*) n FROM vas_app.client_consents')
 await visitor(db)('groupBook',payload(req,day,options[0]),401)
 const booked=await owner.call('groupBook',payload(req,day,options[0]));const keys=booked.confirmedVisits;assert.equal(new Set(keys).size,5);assert.ok(booked.confirmedGroup)
 const saved=await appointmentRows(db,keys);assert.equal(saved.length,5);assert.deepEqual(saved.map(a=>String(a.master_id)),masters.map(m=>m.id.slice(2)))
 assert.ok(saved.every(a=>a.starts_at.valueOf()===saved[0].starts_at.valueOf()));assert.deepEqual(saved.map(a=>(a.ends_at-a.starts_at)/60000),durations)
 const history=(await owner.call('state')).visits.filter(v=>keys.includes(v.id));assert.equal(history.length,5);assert.ok(history.every(v=>v.group.id===booked.confirmedGroup&&v.group.count===5));assert.equal((await stranger.call('state')).visits.filter(v=>keys.includes(v.id)).length,0)
 const unrelated=await staff(db,2);assert.ok(!(await unrelated('state')).visits.some(v=>keys.includes(v.id)));assert.equal((await employee('state')).visits.filter(v=>keys.includes(v.id)).length,5)
 await stranger.call('groupCancel',{id:booked.confirmedGroup},403)
 assert.equal(await scalar(db,'SELECT count(*) n FROM vas_app.client_consents'),nConsent)
 assert.equal(await scalar(db,'SELECT count(*) n FROM public.clients WHERE email IS NOT NULL'),nUsers)
 assert.equal(await scalar(db,'SELECT count(*) n FROM vas_app.sessions s JOIN vas_app.family_dependents d ON d.client_id=s.client_id'),'0')
 // A previously selected slot disappeared for a different client; touching the end is allowed again.
 const after=await stranger.call('groupSlots',req);assert.equal(opt(after,day,options[0].start),undefined);assert.ok(opt(after,day,options[0].start+90))
 await owner.call('groupCancel',{id:booked.confirmedGroup});assert.ok((await appointmentRows(db,keys)).every(a=>a.status_id==='4'));assert.ok(opt(await stranger.call('groupSlots',req),day,options[0].start))
})
test('Последовательный режим одного мастера; цена/занятая часть блокируют всю группу без частичного сохранения',async t=>{
 const db=await fresh(t),owner=await client(db),other=await client(db),p=await catalog(db),{s,members,masters}=p
 for(const n of [2,3,4]){
  const r=await owner.call('groupSlots',family(members.slice(0,n)));const [,o]=dates(r)[0];assert.equal(o[0].members.length,n)
 }
 const one=family([members[0],members[0]],false),sl=await owner.call('groupSlots',one),[day,opts]=dates(sl)[0];const o=opts[0]
 assert.equal(o.members[0].to,o.members[1].from);assert.equal(o.members[1].from,o.start+30);assert.equal(o.members[0].master,o.members[1].master)
 const req=family(members.slice(0,3)),q=await owner.call('groupSlots',req),[parallelDay,qopts]=dates(q)[0],offer=qopts[0];const bad=payload(req,parallelDay,offer);bad.selection=bad.selection.map((m,i)=>i===1?{...m,price:m.price+15}:m)
 let before=await visitCounts(db);await owner.call('groupBook',bad,409);assert.deepEqual(await visitCounts(db),before)
 // The third required specialist becomes busy between choosing the slot and pressing Confirm.
 const hold=await other.call('book',{day:parallelDay,start:offer.start,items:[item(s,members[2].master,masters[2].rates[s])]})
 before=await visitCounts(db);await owner.call('groupBook',payload(req,parallelDay,offer),409);assert.deepEqual(await visitCounts(db),before)
 await other.call('cancel',{id:hold.confirmed});const booked=await owner.call('groupBook',payload(one,day,o));const rows=await appointmentRows(db,booked.confirmedVisits)
 assert.equal(rows.length,2);assert.equal(+rows[0].ends_at,+rows[1].starts_at);assert.equal(rows[0].master_id,rows[1].master_id)
})
test('С ребёнком: действующая детская услуга и другой мастер одновременно с услугой родителя, без данных ребёнка',async t=>{
 const db=await fresh(t),owner=await client(db),state=await owner.call('state')
 const kids=state.services.find(s=>s.childEligible&&s.name==='Детская стрижка');assert.ok(kids)
 const childMaster=state.masters.find(m=>m.rates[kids.id]),adultMaster=state.masters.find(m=>m.id!==childMaster.id&&!m.rates[kids.id]&&Object.keys(m.rates).some(id=>state.services.some(s=>s.id===id&&!s.childEligible)))
 assert.ok(childMaster&&adultMaster);const adultService=state.services.find(s=>!s.childEligible&&adultMaster.rates[s.id]);assert.ok(adultService)
 const req=child([member(adultService.id,adultMaster.id),{service:kids.id}]),sl=await owner.call('groupSlots',req),[day,opts]=dates(sl)[0],chosen=opts[0],kid=chosen.members[1];assert.ok(state.masters.find(m=>m.id===kid.master).rates[kids.id]);assert.notEqual(chosen.members[0].master,kid.master);assert.equal(chosen.members[0].from,kid.from)
 const bads=[{...req,together:false},child(req.members.toSpliced(1,1,{service:adultService.id})),child(req.members.toSpliced(1,1,{service:kids.id,master:adultMaster.id}))]
 for(const b of bads){const result=await owner.call('groupSlots',b,null);assert.ok(result.code>=400||Object.values(result.options||{}).every(slots=>slots.length===0),'некорректная комбинация не предлагается')}
 const booked=await owner.call('groupBook',payload(req,day,chosen));assert.equal(booked.confirmedVisits.length,2)
 const done=(await owner.call('state')).visits.filter(v=>booked.confirmedVisits.includes(v.id));assert.equal(done.length,2);assert.ok(done.every(v=>v.group.mode==='child'));assert.equal(new Set(done.map(v=>v.start)).size,1);assert.equal(new Set(done.flatMap(v=>v.items.map(i=>i.master))).size,2)
 const guests=(await db.query('SELECT c.email,c.phone,c.password_hash FROM vas_app.family_dependents d JOIN public.clients c ON c.id=d.client_id WHERE d.owner_id=$1',[owner.id.slice(2)])).rows
 assert.equal(guests.length,1);assert.equal(guests[0].email,null);assert.ok(!guests[0].phone);assert.equal(guests[0].password_hash,'!'); // child identity/contact data is never requested or necessary
 assert.equal(await scalar(db,'SELECT count(*) n FROM vas_app.client_consents JOIN vas_app.family_dependents USING(client_id)'),'0')
})
test('Недавно освобождённое время: первоочерёдно только совместимое реальное свободное окно в пределах 24 часов',async t=>{
 const db=await fresh(t),a=await client(db),b=await client(db),{s,members,masters,employee}=await catalog(db),day=fixedMorning(t)
 const grouped=family(members.slice(0,2)),single={items:[item(s,members[0].master,masters[0].rates[s])]},other={items:[item(s,members[1].master,masters[1].rates[s])]}
 const nearby=(await b.call('slots',single)).slots[day].filter(x=>x>=todayInfo().minute+60);assert.ok(nearby.length>3);const start=nearby[2],later=addDays(day,3)
 const held=await a.call('book',{...single,day,start}),far=await a.call('book',{...single,day:later,start});await a.call('cancel',{id:far.confirmed})
 const before=(await b.call('slots',single)).prioritySlots;assert.ok(!before.some(x=>x.day===day&&x.start===start)&&!before.some(x=>x.day===later&&x.start===start))
 await a.call('cancel',{id:held.confirmed});
 // Model the database clock as well as the JS clock for deterministic 24-hour boundary checks.
 await db.query('UPDATE vas_app.cancellation_releases SET released_at=$1',[new Date(Date.now())]);
 const p=(await b.call('slots',single)).prioritySlots;assert.deepEqual(p[0],{day,start});assert.ok(!p.some(x=>x.day===later&&x.start===start))
 const gp=await b.call('groupSlots',grouped);assert.ok(gp.prioritySlots.some(x=>x.day===day&&x.start===start));assert.equal(opt(gp,day,start).priority,true)
 assert.ok(!(await b.call('slots',other)).prioritySlots.some(x=>x.day===day&&x.start===start))
 const short=(await employee('service',{name:'Короткая проверка',category:'Контроль'})).services.find(x=>x.name==='Короткая проверка').id;
 const long=(await employee('service',{name:'Длинная проверка',category:'Контроль'})).services.find(x=>x.name==='Длинная проверка').id;
 const m=masters[0];await employee('master',{...m,rates:{...m.rates,[short]:{min:15,price:200},[long]:{min:45,price:300}}});
 assert.ok((await b.call('slots',{items:[item(short,m.id,{min:15,price:200})]})).prioritySlots.some(x=>x.day===day&&x.start===start),'другая услуга также подходит, если помещается');
 assert.ok(!(await b.call('slots',{items:[item(long,m.id,{min:45,price:300})]})).prioritySlots.some(x=>x.day===day&&x.start===start),'длинная услуга не помещается');
 const separateStart=(await a.call('slots',other)).slots[day].filter(x=>x>start+45).at(-1);assert.ok(separateStart);const byStaff=await a.call('book',{...other,day,start:separateStart});await employee('cancel',{id:byStaff.confirmed});
 assert.ok(!(await b.call('slots',other)).prioritySlots.some(x=>x.day===day&&x.start===separateStart),'отмена сотрудником не рекомендация')
 const second=await a.call('book',{...other,day,start});assert.ok(!(await b.call('groupSlots',grouped)).prioritySlots.some(x=>x.day===day&&x.start===start));assert.ok((await b.call('slots',single)).prioritySlots.some(x=>x.day===day&&x.start===start))
 await b.call('book',{...single,day,start});assert.ok(!(await a.call('slots',single)).prioritySlots.some(x=>x.day===day&&x.start===start))
})
test('Перенос группы атомарен, конкуренция не создаёт дубликатов, мастер отменяет только свою часть',async t=>{
 const db=await fresh(t),owner=await client(db),other=await client(db),{s,members,masters,employee}=await catalog(db)
 const req=family(members.slice(0,2)),windows=await owner.call('groupSlots',req),[day,options]=dates(windows)[0];const original=await owner.call('groupBook',payload(req,day,options[0]));const keys=original.confirmedVisits,group=original.confirmedGroup
 const originalRows=await appointmentRows(db,keys);const move={...req,id:group},res=await owner.call('groupSlots',move),targetDay=dates(res)[2][0],target=res.options[targetDay][1]
 const blocker=await other.call('book',{day:targetDay,start:target.start,items:[item(s,members[1].master,masters[1].rates[s])]})
 await owner.call('groupBook',payload(move,targetDay,target),409);assert.deepEqual(await appointmentRows(db,keys),originalRows)
 await other.call('cancel',{id:blocker.confirmed});const moved=await owner.call('groupBook',payload(move,targetDay,target));assert.equal(moved.confirmedGroup,group);assert.deepEqual(moved.confirmedVisits,keys)
 const movedRows=await appointmentRows(db,keys);assert.deepEqual(movedRows.map(r=>r.id),originalRows.map(r=>r.id));assert.ok(movedRows.every(r=>+r.starts_at!==+originalRows[0].starts_at&&+r.starts_at===+movedRows[0].starts_at))
 const masterAccess=creds();await employee('masterAccount',{master:members[1].master,...masterAccess,createOnly:true});const master=visitor(db);await master('login',masterAccess)
 await master('cancel',{id:keys[1]});const partial=await appointmentRows(db,keys);assert.deepEqual(partial.map(r=>r.status_id),[movedRows[0].status_id,'4'])
 const denied=await owner.call('groupBook',payload(move,targetDay,target),null);assert.ok(denied.code>=400);assert.deepEqual(await appointmentRows(db,keys),partial)
 const nextDay=dates(windows)[5][0],same=payload(req,nextDay,windows.options[nextDay][0]),before=await visitCounts(db)
 const attempts=await Promise.all([owner.call('groupBook',same,null),other.call('groupBook',same,null)]);assert.deepEqual(attempts.map(a=>a.code).sort(),[200,409]);const after=await visitCounts(db);assert.equal(Number(after.a)-Number(before.a),2);assert.equal(Number(after.g)-Number(before.g),1)
})

test('Одна почта, разные сеансы: два независимых визита к разным мастерам не пересекаются',async t=>{
 const db=await fresh(t),p=await catalog(db),c=creds(),first=visitor(db),second=visitor(db),other=await client(db)
 const owner=await first('register',{...c,...accepted})
 const duplicate=await visitor(db)('register',{...c,email:c.email.toUpperCase(),...accepted})
 assert.equal(duplicate.verificationRequired,true);assert.equal(duplicate.user,undefined)
 assert.equal((await second('login',{...c,email:c.email.toUpperCase()})).user.id,owner.user.id)
 const choices=p.masters.slice(0,3).map(m=>({items:[item(p.s,m.id,m.rates[p.s])]}))
 const [day,options]=dates(await first('groupSlots',family(p.members.slice(0,3))))[0],start=options[0].start
 const [a,b]=await Promise.all([first('book',{...choices[0],day,start},null),second('book',{...choices[1],day,start},null)])
 assert.deepEqual([a.code,b.code].sort(),[200,409])
 const winning=a.code===200?0:1,losing=1-winning,end=start+p.durations[winning],id=[a,b][winning].confirmed
 const free=(await second('slots',choices[losing])).slots[day]
 assert.ok(!free.includes(start)&&!free.includes(start+15))
 assert.ok(free.includes(end))
 await second('book',{...choices[losing],day,start:start+15},409)
 const different=await other.call('book',{...choices[2],day,start})
 assert.ok(different.confirmed)
 const adjacent=await second('book',{...choices[losing],day,start:end})
 await first('book',{id:adjacent.confirmed,day,start},409)
 await first('cancel',{id})
 assert.ok((await first('slots',choices[winning])).slots[day].includes(start))
})

test('Один аккаунт: отдельная и новая групповая запись не пересекаются с оставшимся участником семьи',async t=>{
 const db=await fresh(t),owner=await client(db),p=await catalog(db)
 const req=family(p.members.slice(0,2)),windows=await owner.call('groupSlots',req),[day,opts]=dates(windows)[0],o=opts[0],start=o.start
 // Preselect a second group with different masters before the first booking.
 const req2=family(p.members.slice(2,4)),before=await owner.call('groupSlots',req2),stale=opt(before,day,start+30)
 assert.ok(stale)
 const booked=await owner.call('groupBook',payload(req,day,o))
 const third={items:[item(p.s,p.masters[2].id,p.masters[2].rates[p.s])]}
 // The organizer's 30-minute visit is over but a 45-minute guest visit remains.
 await owner.call('book',{...third,day,start:start+30},409)
 assert.ok(!(await owner.call('slots',third)).slots[day].includes(start+30))
 assert.equal(opt(await owner.call('groupSlots',req2),day,start+30),undefined)
 await owner.call('groupBook',payload(req2,day,stale),409)
 assert.ok((await owner.call('slots',third)).slots[day].includes(start+45))
 // Cancellation of only the organizer must not release the still active family interval.
 await owner.call('cancel',{id:booked.confirmedVisits[0]})
 assert.ok(!(await owner.call('slots',third)).slots[day].includes(start))
 await owner.call('book',{...third,day,start},409)
 await owner.call('groupCancel',{id:booked.confirmedGroup})
 assert.ok((await owner.call('slots',third)).slots[day].includes(start))
 await owner.call('book',{...third,day,start})
})

test('Пересечение между филиалами закрыто, включая одновременное подтверждение из двух вкладок',async t=>{
 const db=await fresh(t),p=await catalog(db),c=creds(),first=visitor(db),second=visitor(db),employee=await staff(db,2)
 await first('register',{...c,...accepted});await second('login',c)
 const name='Проверка второго филиала',s=(await employee('service',{slug:'branch-2',name,category:'Контроль'})).services.find(s=>s.name===name).id
 const shifts=Array.from({length:7},(_,weekday)=>({weekday,start:600,end:960,work:true}))
 const d=await employee('master',{slug:'branch-2',name:'Мастер второго филиала',job:'Стилист',shifts,rates:{[s]:{price:1000,min:30}}})
 const m=d.masters.find(m=>m.name==='Мастер второго филиала')
 const one={items:[item(p.s,p.masters[0].id,p.masters[0].rates[p.s])]},two={slug:'branch-2',items:[item(s,m.id,m.rates[s])]}
 const a=(await first('slots',one)).slots,b=(await second('slots',two)).slots
 const day=Object.keys(a).slice(1).find(day=>a[day].some(x=>b[day]?.includes(x))),start=a[day].find(x=>b[day]?.includes(x))
 assert.ok(day&&Number.isInteger(start))
 const result=await Promise.all([first('book',{...one,day,start},null),second('book',{...two,day,start},null)])
 assert.deepEqual(result.map(r=>r.code).sort(),[200,409])
 const failed=result[0].code===409?one:two
 assert.ok(!(await first('slots',failed)).slots[day].includes(start))
})
