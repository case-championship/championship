import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fresh} from './postgres-fixture.mjs'
import {api} from './registered-session-fixture.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {makePage} from './ui-page.mjs'
test('React · сайт без карты, переход в VAS, две услуги, регистрация, подтверждение и отмена',async t=>{
  const real=globalThis.setInterval
  t.mock.method(globalThis,'setInterval',(...args)=>real(...args).unref())
  const db=await fresh(t)
  const url='http://localhost/'
  let cookie=''
  globalThis.fetch=async (path,options)=>{
    const res=await api(new Request(new URL(path,location),{...options,headers:{...options.headers,cookie}}),db,true)
    if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
    return res
  }
  const page=await makePage(url)
  const waitFor=async text=>{
    for(let i=0;i<100&&!page.root.textContent.includes(text);i++)await delay(15)
    assert.ok(page.root.textContent.includes(text),text)
  }
  await waitFor("Записаться через VAS'")
  assert.doesNotMatch(page.root.textContent,/Салоны красоты|Все салоны/)
  assert.match(page.root.textContent,/Ателье/)
  const register=page.root.flat().find(x=>x.tagName==='A'&&x.textContent.includes("Регистрация в VAS'"))
  const book=page.root.flat().find(x=>x.tagName==='A'&&x.textContent.includes("Записаться через VAS'"))
  assert.equal(register.attrs.href,'/s/branch-1?auth=register')
  assert.equal(book.attrs.href,'/s/branch-1')
  await page.navigate(register.attrs.href)
  await waitFor('Зарегистрироваться')
  assert.ok(page.root.flat().some(x=>x.tagName==='FORM'))
  const consent=page.root.flat().find(x=>x.tagName==='INPUT'&&(x.type==='checkbox'||x.attrs.type==='checkbox'))
  assert.ok(consent,'Отдельное согласие на обработку данных')
  assert.ok(consent.checked!==true&&!Object.hasOwn(consent.attrs,'checked'),'Согласие изначально не выбрано')
  await page.navigate(book.attrs.href)
  let root=page.root
  const findButton=str=>root.flat().find(n=>n.tagName==='BUTTON'&&(n.textContent.includes(str)||n.attrs['aria-label']===str))
  async function click(str){
    const target=findButton(str)
    assert.ok(target,'Missing '+str+' in '+root.textContent)
    assert.equal(target.attrs.disabled,undefined)
    root.events.click({target,type:'click',button:0,preventDefault(){},stopPropagation(){}})
    await delay(110)
  }
  for(let i=0;i<30&&!findButton('Женская стрижка');i++)await delay(15)
  assert.match(root.textContent,/Выберите услуги/)
  assert.match(root.textContent,/Онлайн-запись VAS/)
  for(let i=0;i<60&&!document.title.includes('Ателье');i++)await delay(15)
  assert.match(document.title,/VAS · Ателье/)
  await click('Женская стрижка')
  await click('Окрашивание корней')
  assert.match(root.textContent,/Выбрано услуг: 2/)
  await click('Продолжить')
  await click('Выбрать время')
  assert.match(root.textContent,/Дата и время/)
  const first=root.flat().find(n=>n.tagName==='BUTTON'&&/^\d\d:\d\d$/.test(n.textContent))
  assert.ok(first)
  await click(first.textContent)
  await click('Продолжить')
  assert.match(root.textContent,/Создать аккаунт клиента/)
  await click('Создать аккаунт клиента')
  const form=root.flat().find(n=>n.tagName==='FORM')
  assert.ok(form)
  globalThis.FormData=class extends Map{constructor(){super([['email','test@example.org'],['name','Alice'],['password',crypto.randomUUID()],['consent','on']])}}
  root.events.submit({target:form,type:'submit',preventDefault(){},stopPropagation(){}})
  for(let i=0;i<120&&!findButton('Подтвердить запись');i++)await delay(15)
  assert.match(root.textContent,/Проверьте запись/)
  await click('Подтвердить запись')
  await waitFor('Вы записаны')
  await click('Посмотреть мои записи')
  assert.match(root.textContent,/Перенести/)
  await click('Отменить')
  await click('Да, отменить')
  assert.match(root.textContent,/Нет предстоящих записей/)
  await click('Выйти')
})
