import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {makePage} from './ui-page.mjs';
import {saveActivationDraft, popActivationDraft} from '../src/features/booking/activation-draft.mjs';

const day = '2027-01-05';
const branch = 'branch-test';
const user = {role:'client',id:'client-42',name:'Клиент',email:'activation@example.invalid'};
const svc = {id:'service-1',name:'Стрижка',category:'Волосы'};
const master = {id:'master-1',name:'Первый Мастер',rates:{[svc.id]:{price:800,min:30}}};
const selected = {service:svc.id,master:master.id};
const solo = {mode:'solo',step:3,members:[selected],day,start:600};
const memory = () => {
  const values = new Map();
  return {values, getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
};
const state = account => ({user:account,salon:{id:branch,name:'Тестовый салон'},services:[svc],masters:[master],visits:[]});
async function waitFor(page,text){
  for(let i=0;i<100&&!page.root.textContent.includes(text);i++)await delay(12);
  assert.ok(page.root.textContent.includes(text),'Missing '+text+' in '+page.root.textContent);
}
function button(page,text){
  return page.root.flat().find(el=>el.tagName==='BUTTON'&&el.textContent.includes(text));
}
async function click(page,text){
  const element=button(page,text);
  assert.ok(element,text);
  assert.equal(element.attrs.disabled,undefined);
  page.root.events.click({target:element,type:'click',button:0,preventDefault(){},stopPropagation(){}});
  await delay(45);
}
function mockAPI(t,dispatch){
  const calls=[];
  t.mock.method(globalThis,'fetch',async(_,opts)=>{
    const fields=JSON.parse(opts.body);
    calls.push(fields.action);
    return Response.json(await dispatch(fields));
  });
  return calls;
}
test('Черновик активации изолирован по филиалу, ограничен сроком и не содержит реквизитов аккаунта',()=>{
  const store=globalThis.localStorage=memory();
  saveActivationDraft(branch,{...solo,email:user.email,password:'excluded',token:'excluded',members:[{...selected,price:8080,name:'excluded'}]});
  assert.equal(popActivationDraft('other-branch'),null);
  const [[key,json]]=store.values;
  assert.doesNotMatch(json,/excluded|password|token|email|8080/i);
  assert.deepEqual(popActivationDraft(branch).members,[selected]);
  assert.equal(popActivationDraft(branch),null);
  store.setItem(key,JSON.stringify({...JSON.parse(json),until:Date.now()-1}));
  assert.equal(popActivationDraft(branch),null);
});
test('Открытая ссылка возвращает выбор и актуальное время, но не бронирует без нажатия клиента',async t=>{
  globalThis.localStorage=memory();
  saveActivationDraft(branch,solo);
  const calls=mockAPI(t,f=>{
    if(f.action==='state')return state(user);
    if(f.action==='slots'){
      assert.deepEqual(f.items,[{...selected,...master.rates[svc.id]}]);
      return {slots:{[day]:[600]}};
    }
    throw Error(f.action);
  });
  const page=await makePage('http://localhost/s/'+branch+'?activation=success');
  await waitFor(page,'Проверьте запись');
  assert.match(page.root.textContent,/Почта подтверждена/);
  assert.match(page.root.textContent,/10:00/);
  assert.deepEqual(calls,['state','slots']);
});
test('Занятый слот после активации возвращает к свободным вариантам без автоматической замены',async t=>{
  globalThis.localStorage=memory();
  saveActivationDraft(branch,solo);
  const calls=mockAPI(t,f=>f.action==='slots'?{slots:{[day]:[630]}}:state(user));
  const page=await makePage('http://localhost/s/'+branch+'?activation=success');
  await waitFor(page,'Выбранное время больше недоступно');
  assert.equal(button(page,'Продолжить').attrs.disabled,'');
  assert.deepEqual(calls,['state','slots']);
});
test('Семейный выбор после подтверждения запрашивает новое расписание группы и показывает проверку',async t=>{
  globalThis.localStorage=memory();
  const members=[selected,{service:svc.id,master:null}];
  saveActivationDraft(branch,{mode:'family',step:2,together:true,members,day,start:600});
  const calls=mockAPI(t,f=>{
    if(f.action==='state')return state(user);
    if(f.action==='groupSlots'){
      assert.deepEqual(f.members,members);
      const group=members.map((m,i)=>({...m,master:'master-'+(i+1),name:svc.name,who:'Мастер '+(i+1),from:600,to:630,price:800}));
      return {options:{[day]:[{start:600,members:group}]},nearest:{day,start:600}};
    }
    throw Error(f.action);
  });
  const page=await makePage('http://localhost/s/'+branch+'?activation=success');
  await waitFor(page,'Проверьте записи');
  assert.deepEqual(calls,['state','groupSlots']);
});
test('Невалидная ссылка открывает восстановление; без подтверждения нет входа или брони',async t=>{
  globalThis.localStorage=memory();
  let activeUser=null;
  const calls=mockAPI(t,f=>{
    if(f.action==='state')return state(activeUser);
    if(f.action==='login')return {activationRequired:true,email:user.email,challengeId:'test-challenge',resendAfterSeconds:0};
    if(f.action==='resendActivation')return {challengeId:'test-challenge',resendAfterSeconds:1};
    throw Error(f.action);
  });
  const original=globalThis.FormData;
  globalThis.FormData=class extends Map{constructor(){super([['email',user.email],['password','not-stored']]);}};
  t.after(()=>{globalThis.FormData=original;});
  const page=await makePage('http://localhost/s/'+branch+'?activation=invalid');
  await waitFor(page,'Ссылка больше не действует');
  const form=page.root.flat().find(el=>el.tagName==='FORM');
  page.root.events.submit({target:form,type:'submit',preventDefault(){},stopPropagation(){}});
  await waitFor(page,'Проверьте почту');
  assert.doesNotMatch(page.root.textContent,/Введите шестизначный код/);
  assert.equal(page.root.flat().filter(el=>el.tagName==='INPUT'&&el.attrs.name==='code').length,0);
  await click(page,'Отправить ссылку ещё раз');
  await waitFor(page,'Новое письмо запрошено');
  await click(page,'Я подтвердил почту');
  await waitFor(page,'Подтверждённый вход пока не найден');
  activeUser=user;
  await click(page,'Я подтвердил почту');
  await waitFor(page,'Мои записи');
  assert.equal(page.root.flat().filter(el=>el.tagName==='DIALOG').length,0);
  assert.deepEqual(calls,['state','login','resendActivation','state','state']);
});
test('Исходная вкладка сохраняет выбранную запись при регистрации и продолжает её при возврате из почты',async t=>{
  globalThis.localStorage=memory();
  let activeUser=null,focusHandler;
  const calls=mockAPI(t,f=>{
    if(f.action==='state')return state(activeUser);
    if(f.action==='slots')return {slots:{[day]:[600]}};
    if(f.action==='register')return {activationRequired:true,email:user.email,challengeId:'test-challenge',resendAfterSeconds:0};
    throw Error(f.action);
  });
  const original=globalThis.FormData;
  globalThis.FormData=class extends Map{constructor(){super([['email',user.email],['password','not-stored'],['name','Личный текст'],['consent','on']]);}};
  t.after(()=>{globalThis.FormData=original;});
  const page=await makePage('http://localhost/s/'+branch);
  window.addEventListener=(name,fn)=>{if(name==='focus')focusHandler=fn;};
  await waitFor(page,'Выберите услуги');
  await click(page,'Стрижка');await click(page,'Продолжить');await click(page,'Выбрать время');
  await click(page,'10:00');await click(page,'Продолжить');await click(page,'Создать аккаунт клиента');
  const form=page.root.flat().find(el=>el.tagName==='FORM');
  page.root.events.submit({target:form,type:'submit',preventDefault(){},stopPropagation(){}});
  await waitFor(page,'Проверьте почту');
  const [,encoded]=[...globalThis.localStorage.values][0];
  assert.deepEqual(JSON.parse(encoded).draft.members,[selected]);
  assert.equal(JSON.parse(encoded).draft.start,600);
  assert.doesNotMatch(encoded,/not-stored|test-challenge|личный|example/i);
  activeUser={...user,email:'other@example.invalid'};
  focusHandler();await delay(35);
  assert.match(page.root.textContent,/Проверьте почту/);
  activeUser=user;
  focusHandler();
  await waitFor(page,'Проверьте запись');
  assert.match(page.root.textContent,/10:00/);
  assert.deepEqual(calls,['state','slots','register','state','state','slots']);
});
