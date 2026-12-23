import assert from 'node:assert/strict'

// Dedicated test-only catalogue so availability does not depend on the imported shifts.
export async function childTeam(db) {
  const name=(await db.query('SELECT current_database() AS name')).rows[0].name
  assert.match(name,/^vas_test_[a-z0-9_]+$/)
  const {rows:[adult,kid]}=await db.query("INSERT INTO public.services(name) VALUES ('Тестовая процедура взрослого'),('Детская тестовая процедура') RETURNING id")
  const masterIds=[]
  for(let i=0;i<5;i++){
    const {rows:[m]}=await db.query("INSERT INTO public.masters(last_name,first_name,specialization_id,branch_id) SELECT $1,'Тест',min(id),1 FROM public.specializations RETURNING id",['Мастер '+i])
    masterIds.push(m.id)
    await db.query("INSERT INTO public.master_schedules(master_id,weekday,start_time,end_time,works) SELECT $1,w,'10:00','16:00',true FROM generate_series(1,7) w",[m.id])
    await db.query("INSERT INTO public.master_services(master_id,service_id,price,duration_minutes) VALUES($1,$2,1000,30)",[m.id,i?kid.id:adult.id])
  }
  return {adult:'s-1-'+adult.id,child:'s-1-'+kid.id,masterIds}
}
