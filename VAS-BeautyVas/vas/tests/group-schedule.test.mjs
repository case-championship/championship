import {test} from 'node:test'
import assert from 'node:assert/strict'
import {addDays,dayOf} from '../public/time.mjs'
import {availability} from '../server/booking/schedule.mjs'
import {groupAvailability as search,groupPlan as plan,singleRecommendations as released,isChildService} from '../server/booking/group-schedule.mjs'

const salon={id:'a',open:540,close:660}, day='2026-12-23', now={date:day,minute:530}, u={id:'me'}
const allWeek=Array.from({length:7},(_,weekday)=>({weekday,start:540,end:660,work:true}))
const adult=(service='hair',master=null)=>({service,master,kind:'adult'})
const kid=(master=null)=>({service:'kid',master,kind:'child'})
const services=['hair','kid','nails','care'].map((id,i)=>({id,name:['Стрижка','Детская стрижка','Маникюр','Уход'][i],salon:'a',active:true}))
const m=(id,rates,more={})=>({id,name:'Мастер '+id,salon:'a',active:true,shifts:allWeek,rates:Object.fromEntries(Object.entries(rates).map(([id,[price,min]])=>[id,{price,min}])),...more})
const setup=(masters,visits=[])=>({services,masters,visits})
const active=(client,master,from,to,more={})=>({client,salon:'a',day,start:from,end:to,cancelled:false,items:[{master,service:'hair',from,to}],...more})
const stamp=(day,min)=>Date.parse(day+'T00:00:00+03:00')+min*60000
const freed=(from,to,more={})=>active('previous','z',from,to,{cancelled:true,cancelledAt:stamp(day,520),cancelledByRole:'client',...more})
const spec=[adult(),kid()]
test('пара: редкий детский тариф резервируется ребёнку, цены и длительности сняты с действительных тарифов',()=>{
 const s=setup([m('a',{hair:[100,60],kid:[149.5,30]}),m('b',{hair:[200.5,45]})])
 const p=plan(s,salon,spec,true,u,day,540,now)
 assert.deepEqual(p.members.map(x=>[x.kind,x.master,x.service,x.from,x.to]),[['adult','b','hair',540,585],['child','a','kid',540,570]])
 assert.equal(p.total,350);assert.equal(p.end,585)
 const g=search(s,salon,spec,true,u,now)
 assert.deepEqual(g.nearest,{day,start:540});assert.equal(Object.keys(g.options).length,35)
 assert.deepEqual(g.options[day][0].members,p.members)
 const choice=p.members
 assert.deepEqual(plan(s,salon,spec,true,u,day,540,now,choice),p)
 s.masters[1].rates.hair.price=250
 assert.equal(plan(s,salon,spec,true,u,day,540,now,choice),null)
})
test('два–пять разных участников: маски, территориальная изоляция, запрет невалидных и не детских тарифов',()=>{
 const s=setup([1,2,3,4,5].map(i=>m(String(i),{hair:[i,30]})))
 for(let n=2;n<=5;n++){
   const p=plan(s,salon,Array.from({length:n},()=>adult()),true,u,day,540,now)
   assert.equal(new Set(p.members.map(x=>x.master)).size,n)
 }
 assert.throws(()=>plan(s,salon,[adult()],true,u,day,540,now),/от 2 до 5/)
 assert.throws(()=>plan(s,salon,Array.from({length:6},()=>adult()),true,u,day,540,now),/от 2 до 5/)
 assert.throws(()=>plan(s,salon,[adult(),{...kid(),service:'hair'}],true,u,day,540,now),/детскую услугу/)
 assert.throws(()=>plan(s,salon,[adult(),{...adult(),clientId:u.id}],true,u,day,540,now),/отдельным/)
 assert.equal(isChildService({name:'Недетская процедура'}),false)
 assert.equal(isChildService({name:'Уход для ребёнка'}),true)
 assert.equal(isChildService({name:'Детская стрижка',isChild:false}),false)
 assert.equal(plan(s,salon,spec,true,u,day,540,now),null)
 assert.equal(plan(s,salon,[adult('hair','1'),adult('hair','1')],true,u,day,540,now),null)
 assert.equal(plan(s,salon,[adult('hair','2'),adult('hair','1')],true,u,day,540,now).members[0].master,'2')
 assert.throws(()=>plan(setup([m('x',{hair:[2,30]},{salon:'b'})]),salon,[adult('hair','x'),adult()],true,u,day,540,now),/не оказывает/)
 assert.equal(plan(setup([m('x',{hair:[1,30]},{archived:true}),m('a',{hair:[1,30]})]),salon,[adult(),adult()],true,u,day,540,now),null)
})
test('смена, день недели, отсутствие прошлых/выходящих за горизонт/невозможных дат; смежная граница разрешена',()=>{
 const s=setup([m('m',{hair:[5,30]}),m('n',{kid:[5,30]},{shifts:allWeek.map(x=>({...x,work:x.weekday===dayOf(day),start:555,end:615}))})],
   [active('other','m',555,585)])
 assert.equal(plan(s,salon,spec,true,u,day,540,now),null)
 assert.equal(plan(s,salon,spec,true,u,day,570,now),null)
 assert.ok(plan(s,salon,spec,true,u,day,585,now))
 assert.equal(plan(s,salon,spec,true,u,day,600,now),null)
 assert.equal(plan(s,salon,spec,true,u,day,585,{date:day,minute:585}),null)
 assert.equal(plan(s,salon,spec,true,u,day,586,now),null)
 assert.equal(plan(s,salon,spec,true,u,addDays(day,1),585,now),null)
 assert.equal(plan(s,salon,spec,true,u,addDays(day,35),585,now),null)
 assert.equal(plan(s,salon,spec,true,u,'2027-02-30',585,{date:'2027-02-22',minute:3}),null)
})
test('личные пересечения проверяются для владельца и известного участника, в том числе в других филиалах',()=>{
 const group=[{...adult(),clientId:'me'},{...kid(),clientId:'family-guest'}]
 const s=setup([m('a',{hair:[5,45]}),m('b',{kid:[5,30]})])
 for(const client of ['me','family-guest']){
   s.visits=[active(client,'elsewhere',550,555,{salon:'b'})]
   assert.equal(plan(s,salon,group,true,u,day,540,now),null)
   assert.ok(plan(s,salon,group,true,u,day,555,now))
 }
})
test('по очереди: поиск альтернативной длительности, один мастер может идти дважды, день не перепрыгиваем',()=>{
 const s=setup([m('cheap',{hair:[1,45]}),m('fast',{hair:[2,30],nails:[3,30]},{shifts:allWeek.map(x=>({...x,end:600}))})])
 const p=plan(s,salon,[adult(),adult('nails')],false,u,day,540,now)
 assert.deepEqual(p.members.map(x=>[x.master,x.from,x.to]),[['fast',540,570],['fast',570,600]])
 assert.equal(plan(s,salon,[adult(),adult('nails')],false,u,day,585,now),null)
 assert.ok(plan(s,salon,[adult(),adult('nails')],true,u,day,540,now))
})
test('приоритет только реально освобождённому совместимому интервалу; повторное занятие снимает подсказку',()=>{
 const s=setup([m('a',{hair:[1,30]}),m('z',{hair:[2,30]}),m('k',{kid:[3,30]})],[freed(570,615)])
 const p=plan(s,salon,spec,true,u,day,570,now)
 assert.equal(p.priority,true);assert.equal(p.members[0].master,'z')
 assert.equal(plan(s,salon,spec,true,u,day,555,now).priority,false)
 assert.equal(plan(s,salon,spec,true,u,day,585,now).priority,false)
 assert.deepEqual(search(s,salon,spec,true,u,now).prioritySlots,[{day,start:570}])
 const single=[{service:'hair',master:'z',min:30,price:2}]
 const get=()=>released(s,salon,single,availability(s,salon,single,u,null,now),now)
 assert.deepEqual(get(),[{day,start:570}])
 s.visits.push(active('new','z',570,585));assert.deepEqual(get(),[])
 assert.equal(plan(s,salon,spec,true,u,day,570,now).priority,false)
 s.visits=[freed(570,590)];assert.deepEqual(get(),[])
 s.visits=[freed(570,615,{items:[{master:'other',service:'hair',from:570,to:615}]})];assert.deepEqual(get(),[])
 for(const data of [{cancelledByRole:'employee'},{cancelledAt:null},{cancelledAt:stamp(day,571)},{cancelledAt:stamp(day,570)-86400001}]){
   s.visits=[freed(570,615,data)];assert.deepEqual(get(),[])
 }
 const tomorrow=addDays(day,1)
 s.visits=[freed(570,615,{day:tomorrow,cancelledAt:stamp(day,400)})];assert.deepEqual(get(),[])
 s.visits=[freed(570,615,{day:tomorrow,cancelledAt:stamp(day,575)})]
 const laterNow={date:day,minute:580}
 assert.deepEqual(released(s,salon,single,availability(s,salon,single,u,null,laterNow),laterNow),[{day:tomorrow,start:570}])
})
test('освободившийся мастер, которого нельзя отдать первому участнику, не лишает группу действительного плана',()=>{
 const s=setup([m('z',{hair:[1,30],kid:[2,60]}),m('a',{hair:[3,30]})],[freed(570,615)])
 const p=plan(s,salon,spec,true,u,day,570,now)
 assert.equal(p.priority,false);assert.deepEqual(p.members.map(x=>x.master),['a','z'])
 assert.equal(plan(s,salon,spec,true,u,day,570,now,[{master:'z'},{master:'z'}]),null)
})

test('отменённую процедуру можно заменить другой услугой того же мастера при совпадении начала и достаточной длительности',()=>{
 const s=setup([m('z',{hair:[1,30],nails:[2,45],care:[4,60]}),m('k',{kid:[3,30]})],[freed(570,615)])
 const item=(service)=>[{master:'z',service,...s.masters[0].rates[service]}]
 for(const [service,expected] of [['hair',true],['nails',true],['care',false]]){
   const parts=item(service)
   assert.deepEqual(released(s,salon,parts,availability(s,salon,parts,null,null,now),now),expected?[{day,start:570}]:[])
   assert.equal(plan(s,salon,[adult(service,'z'),kid()],true,u,day,570,now).priority,expected)
 }
})
