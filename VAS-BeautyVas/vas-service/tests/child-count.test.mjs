import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {api} from './registered-session-fixture.mjs'
import {sqlFile} from '../server/db/postgres.mjs'
import {fresh} from './postgres-fixture.mjs'
import {childTeam} from './child-team-fixture.mjs'

async function customer(db) {
  let cookie=''
  async function call(action,fields={},expected=200) {
    const response=await api(new Request('http://localhost/api',{method:'POST',
      headers:{'content-type':'application/json',cookie},body:JSON.stringify({slug:'branch-1',action,...fields})}),db,true)
    const result=await response.json();assert.equal(response.status,expected,action+': '+(result.error||''))
    if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
    return result
  }
  await call('register',{name:'Семья Тест',email:randomUUID()+'@example.invalid',password:randomUUID(),consent:true,consentVersion:'personal-data-2026-12-23-v1'})
  return call
}
const request=(t,n)=>({mode:'child',together:true,members:Array.from({length:n},(_,i)=>({service:i?t.child:t.adult}))})
async function choose(call,req){
  const r=await call('groupSlots',req);assert.ok(r.nearest);const {day,start}=r.nearest
  return {...req,day,start,selection:r.options[day].find(o=>o.start===start).members}
}
const groupRows=async(db,id)=>(await db.query(`SELECT g.id,g.member_count,g.mode,g.together,m.member_index,m.kind,m.label,m.appointment_id,m.visit_key,m.client_id,
  a.service_id,a.master_id,a.starts_at,a.ends_at FROM vas_app.booking_groups g JOIN vas_app.group_members m ON m.group_id=g.id
  JOIN public.appointments a ON a.id=m.appointment_id WHERE g.id=$1 ORDER BY m.member_index`,[id])).rows
const counts=async db=>(await db.query('SELECT (SELECT count(*) FROM public.appointments) a,(SELECT count(*) FROM vas_app.booking_groups) g,(SELECT count(*) FROM vas_app.group_members) m,(SELECT count(*) FROM vas_app.family_dependents) d')).rows[0]

test('07: существующая запись родитель + ребёнок сохраняется при повторной миграции из 05/06',async t=>{
  const db=await fresh(t,false)
  for(const name of ['02_vas_app.sql','04_consent_moderation.sql','05_family_groups.sql','06_branch_display.sql','09_email_verification.sql','10_email_outbox.sql','11_email_activation.sql','12_email_html.sql','13_visit_reminders.sql','14_overtime.sql'])await db.query(sqlFile(name))
  const team=await childTeam(db),call=await customer(db)
  const old=await call('groupBook',await choose(call,request(team,2)))
  const original=await groupRows(db,old.confirmedGroup);assert.equal(original.length,2)
  const oldCounts=await counts(db)
  for(let i=0;i<2;i++){
    await db.query(sqlFile('07_child_groups.sql'))
    assert.deepEqual(await groupRows(db,old.confirmedGroup),original);assert.deepEqual(await counts(db),oldCounts)
  }
  const extended=await call('groupBook',await choose(call,request(team,3)))
  assert.equal((await groupRows(db,extended.confirmedGroup)).length,3)
  await assert.rejects(db.query('UPDATE vas_app.booking_groups SET together=false WHERE id=$1',[extended.confirmedGroup]),{code:'23514'})
  await assert.rejects(db.query('UPDATE vas_app.booking_groups SET member_count=6 WHERE id=$1',[extended.confirmedGroup]),{code:'23514'})
})
test('Родитель с 1–4 детьми: каждый детский тариф, физически разные мастера и одновременный старт подтверждены SQL',async t=>{
  const db=await fresh(t),team=await childTeam(db),call=await customer(db)
  for(const n of [2,3,4,5]){
    const booking=await call('groupBook',await choose(call,request(team,n)))
    assert.equal(booking.confirmedVisits.length,n)
    const rows=await groupRows(db,booking.confirmedGroup)
    assert.equal(rows.length,n);assert.ok(rows.every(r=>r.member_count===n&&r.together&&r.mode==='child'))
    assert.equal(new Set(rows.map(r=>+r.starts_at)).size,1);assert.equal(new Set(rows.map(r=>r.master_id)).size,n)
    assert.equal(new Set(rows.map(r=>r.client_id)).size,n)
    assert.deepEqual(rows.map(r=>r.kind),['parent',...Array(n-1).fill('child')])
    assert.deepEqual(rows.map(r=>r.label),['Родитель','Ребёнок','Ребёнок 2','Ребёнок 3','Ребёнок 4'].slice(0,n))
    assert.ok(rows.every((r,i)=>'s-1-'+r.service_id===(i?team.child:team.adult)))
    await call('groupCancel',{id:booking.confirmedGroup})
  }
})
test('Нельзя подтвердить неполную группу: неподходящие услуги, размер, последовательный режим, нехватка специалистов',async t=>{
  const db=await fresh(t),team=await childTeam(db),call=await customer(db),other=await customer(db),req=request(team,5)
  const original=await choose(call,req),before=await counts(db)
  for(const fields of [request(team,6),{...req,together:false},...[0,1,2,3,4].map(i=>({...req,members:req.members.map((m,j)=>i===j?{service:i?team.adult:team.child}:m)}))]){
    await call('groupSlots',fields,400);await call('groupBook',{...original,...fields},400)
  }
  assert.deepEqual(await counts(db),before)
  // Ordinary race: another customer fills the required adult's appointment in the meantime.
  const a=original.selection[0]
  await other('book',{day:original.day,start:original.start,items:[{master:a.master,service:a.service,price:a.price,min:a.min}]})
  const taken=await counts(db);await call('groupBook',original,409);assert.deepEqual(await counts(db),taken)
  await db.query('UPDATE public.master_schedules SET works=false WHERE master_id=$1',[team.masterIds[4]])
  const insufficient=await call('groupSlots',req);assert.equal(insufficient.nearest,null)
  assert.ok(Object.values(insufficient.options).every(slots=>slots.length===0))
  assert.ok((await call('groupSlots',request(team,4))).nearest)
})
