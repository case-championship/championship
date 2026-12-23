import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {hash} from 'bcryptjs'
import {api} from '../server/http/api.mjs'
import {sqlFile} from '../server/db/postgres.mjs'
import {fresh} from './postgres-fixture.mjs'

const migration = '06_branch_display.sql'
const keys = ['name','address','phone','open','close','hasHours','logoUrl','bannerUrl']
const projection = s => Object.fromEntries(keys.map(k => [k,s[k]]))
function visitor(db) {
  let cookie = ''
  return async (action, fields={}, status=200) => {
    const response = await api(new Request('http://localhost/api', {
      method:'POST', headers:{'content-type':'application/json',cookie},
      body:JSON.stringify({slug:'branch-2',action,...fields})
    }),db,true)
    const result = await response.json()
    assert.equal(response.status,status,action+': '+(result.error||''))
    if (response.headers.get('set-cookie')) cookie=response.headers.get('set-cookie').split(';')[0]
    return result
  }
}
async function account(db,role) {
  const email=randomUUID()+'@example.invalid',password=randomUUID()
  const row=await db.query('INSERT INTO public.employees(last_name,first_name,email,password_hash,role_id,branch_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',
    ['Проверка','Панели',email,await hash(password,5),role==='host'?2:1,role==='host'?2:null])
  if(role==='host') await db.query('INSERT INTO vas_app.employee_options(employee_id,active,is_host) VALUES($1,true,true)',[row.rows[0].id])
  const visit=visitor(db); assert.equal((await visit('login',{email,password})).user.role,role)
  return visit
}

test('Витрина читает реквизиты из PostgreSQL; адрес и фон принадлежат филиалу, название и логотип сети',async t=>{
  const db=await fresh(t),read=visitor(db),get=async (id,action='state')=>(await read(action,{slug:'branch-'+id})).salon
  const anotherBrand=projection(await get(1)),otherBranch=projection(await get(3))
  const expected={name:'Тестовая сеть',address:'Адрес проверки, 82',phone:'+7 (999) 000-01-82',
    open:510,close:1290,hasHours:true,logoUrl:'/studios.webp',bannerUrl:'/treatments.webp'}
  await db.query('UPDATE public.salons SET name=$1,logo_url=$2 WHERE id=(SELECT salon_id FROM public.branches WHERE id=2)',[expected.name,expected.logoUrl])
  await db.query("UPDATE public.branches SET address=$1,phone=$2,opening_time='08:30',closing_time='21:30' WHERE id=2",[expected.address,expected.phone])
  await db.query('UPDATE vas_app.branch_display SET banner_url=$1 WHERE branch_id=2',[expected.bannerUrl])
  // Reapplying migration must preserve independently edited data.
  await db.query(sqlFile(migration))
  const email=randomUUID()+'@example.invalid'
  await db.query('UPDATE public.clients SET email=$1 WHERE id=1',[email])
  for (const action of ['state','showcase','directory']) {
    const result=await read(action)
    const branch=action==='directory'?result.salons.find(s=>s.id==='branch-2'):result.salon
    assert.deepEqual(projection(branch),expected)
    assert.equal(JSON.stringify(result).includes(email),false)
    assert.equal(result.users,undefined);assert.equal(result.visits,undefined)
    for(const m of result.masters||[]) {assert.equal(m.email,undefined);assert.equal(m.contactPhone,undefined)}
  }
  assert.deepEqual(projection(await get(1)),anotherBrand)
  assert.deepEqual(projection(await get(3)),{...otherBranch,name:expected.name,logoUrl:expected.logoUrl})

  await db.query('UPDATE public.branches SET opening_time=NULL,closing_time=NULL,phone=NULL WHERE id=2')
  await db.query('UPDATE public.salons SET logo_url=NULL WHERE id=(SELECT salon_id FROM public.branches WHERE id=2)')
  await db.query('UPDATE vas_app.branch_display SET banner_url=NULL WHERE branch_id=2')
  await db.query(sqlFile(migration))
  const empty=await get(2);assert.equal(empty.hasHours,false)
  for(const k of ['open','close','phone','logoUrl','bannerUrl']) assert.equal(empty[k],null,k)
  // SQL editors can contain old or unsupported links; they must never reach the public card.
  await db.query("UPDATE public.salons SET logo_url='ftp://example.invalid/logo.png' WHERE id=(SELECT salon_id FROM public.branches WHERE id=2)")
  await db.query("UPDATE vas_app.branch_display SET banner_url='/no-such-asset.webp' WHERE branch_id=2")
  const unsupported=await get(2);assert.equal(unsupported.logoUrl,null);assert.equal(unsupported.bannerUrl,null)
  const {rows:[created]}=await db.query("INSERT INTO public.branches(address,salon_id,status_id) SELECT 'Новый тестовый адрес',salon_id,1 FROM public.branches WHERE id=2 RETURNING id")
  const newBranch=await get(created.id);assert.equal(newBranch.bannerUrl,'/atelier.webp');assert.equal(newBranch.hasHours,false)
})

test('Оформление филиала: сотрудник-хост редактирует свой адрес, администратор — общий логотип; URL проверяются',async t=>{
  const db=await fresh(t),read=visitor(db),host=await account(db,'host'),admin=await account(db,'admin')
  const get=async id=>(await read('state',{slug:'branch-'+id})).salon
  const original=await get(2)
  const fields={id:original.id,name:original.name,address:original.address,open:300,close:1425}
  assert.equal((await host('state')).salons[0].canEditLogo,false)
  await host('salon',{...fields,address:'Новый адрес филиала',phone:'+79990000183',bannerUrl:'/studios.webp'})
  assert.equal((await get(2)).address,'Новый адрес филиала');assert.equal((await get(2)).bannerUrl,'/studios.webp')
  const sister=projection(await get(3))
  await host('salon',{...fields,id:'branch-3'},403)
  await host('salon',{...fields,logoUrl:'/treatments.webp'},403)
  assert.deepEqual(projection(await get(3)),sister)
  await admin('salon',{...fields,logoUrl:'/treatments.webp',bannerUrl:'https://example.invalid/salon.jpg'})
  assert.equal((await get(3)).logoUrl,'/treatments.webp')
  assert.equal((await get(2)).bannerUrl,'https://example.invalid/salon.jpg')
  for(const bad of ['ftp://example.invalid/brand.png','relative.png']) {
    await admin('salon',{...fields,bannerUrl:bad},400)
    assert.equal((await get(2)).bannerUrl,'https://example.invalid/salon.jpg')
  }
  await admin('salon',{...fields,logoUrl:null,bannerUrl:null})
  assert.equal((await get(2)).bannerUrl,null);assert.equal((await get(3)).logoUrl,null)
  await db.query("UPDATE public.branches SET opening_time='07:21:18',closing_time=NULL WHERE id=2")
  await admin('salon',{id:'branch-2',address:'Изменён только адрес'})
  const preserved=(await db.query('SELECT opening_time,closing_time FROM public.branches WHERE id=2')).rows[0]
  assert.equal(preserved.opening_time,'07:21:18');assert.equal(preserved.closing_time,null);assert.equal((await get(2)).hasHours,false)
  // Database owner's current DEFAULT is respected, including for branches created through the application.
  await db.query("ALTER TABLE vas_app.branch_display ALTER COLUMN banner_url SET DEFAULT '/studios.webp'")
  const created=await admin('salon',{code:'qa-brand-new',name:'Тестовый салон',address:'Тестовый адрес'})
  assert.equal(created.salons.find(s=>s.id==='qa-brand-new').bannerUrl,'/studios.webp')
  assert.equal((await read('state',{slug:'qa-brand-new'})).salon.bannerUrl,'/studios.webp')
})
