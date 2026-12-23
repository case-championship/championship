import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {makePage} from './ui-page.mjs';

const user = {id:'c-1',role:'client',name:'Алексей',email:'client@example.invalid'};
const salon = {id:'branch-2',name:'Филиал 2',address:'Ярославль'};
const service = {id:'s-2-1',name:'Стрижка',category:'Волосы'};
const master = {active:true,name:'Ирина',id:'m-2',rates:{[service.id]:{min:45,price:1400}}};
const item = {service:service.id,master:master.id,min:30,price:1100,name:service.name,who:master.name,from:600,to:630};
const visit = {id:'past',salon:salon.id,location:salon,day:'2026-01-05',start:600,end:630,
  items:[item],total:1100,upcoming:false,cancelled:false,completed:true};
const state = {salon,user,visits:[visit],services:[service],masters:[master]};
const day = '2027-01-06';
async function waitFor(page,text){
  for(let i=0;i<120&&!page.root.textContent.includes(text);i++)await delay(15);
  assert.ok(page.root.textContent.includes(text),text+' / '+page.root.textContent);
}
async function click(page,text){
  await waitFor(page,text);
  const target=page.root.flat().find(el=>el.tagName==='BUTTON'&&el.textContent.includes(text));
  assert.ok(target,text);
  assert.equal(target.attrs.disabled,undefined);
  page.root.events.click({target,type:'click',button:0,preventDefault(){},stopPropagation(){}});
  await delay(55);
}
function mock(t,dispatch){
  const calls=[];
  t.mock.method(globalThis,'fetch',async(_,opts)=>{
    const fields=JSON.parse(opts.body);
    calls.push(fields);
    return Response.json(dispatch(fields));
  });
  return calls;
}
async function history(){
  const page=await makePage('http://localhost/s/branch-1?view=history');
  await click(page,'История');
  return page;
}
test('Повтор визита из другого филиала использует текущий тариф и не меняет старую запись',async t=>{
  const calls=mock(t,fields=>{
    if(fields.action==='state')return {...state,salon:fields.slug===salon.id?salon:{id:'branch-1',name:'Другой'}};
    if(fields.action==='slots')return {slots:{[day]:[720]}};
    if(fields.action==='book')return {...state,confirmed:'new',visits:[visit,{...visit,id:'new',day,start:720,end:765,total:1400}]};
    throw Error(fields.action);
  });
  const page=await history();
  await click(page,'Повторить запись');
  await waitFor(page,'Дата и время');
  assert.match(page.root.textContent,/Ирина/);
  const expected={master:master.id,service:service.id,min:45,price:1400};
  assert.deepEqual(calls.at(-1),{action:'slots',slug:salon.id,items:[expected]});
  await click(page,'12:00');
  await click(page,'Продолжить');
  assert.match(page.root.textContent,/Проверьте запись/);
  assert.equal(calls.some(f=>f.action==='book'),false);
  await click(page,'Подтвердить запись');
  await waitFor(page,'Вы записаны');
  assert.deepEqual(calls.at(-1),{action:'book',slug:salon.id,day,start:720,items:[expected]});
});
test('Если прежний мастер недоступен, замена без выбора клиента исключена',async t=>{
  const calls=mock(t,()=>({...state,masters:[{...master,id:'m-3'}]}));
  const page=await history();
  await click(page,'Повторить запись');
  await waitFor(page,'Нельзя повторить запись');
  assert.equal(calls.every(f=>f.action==='state'),true);
});
test('Повтор совместной записи сохраняет порядок участников и мастеров',async t=>{
  const masters=[master,{...master,id:'m-3',name:'Олег'}];
  const visits=masters.map((m,i)=>({...visit,id:'v'+i,items:[{...item,master:m.id,who:m.name}],
    group:{id:'family',mode:'family',index:i,count:2,together:true}}));
  const calls=mock(t,fields=>fields.action==='state'?{...state,masters,visits}:
    {options:{[day]:[{start:600,members:visits.map(v=>v.items[0])}]},nearest:{day,start:600}});
  const page=await history();
  await click(page,'Повторить запись группы');
  await waitFor(page,'Свободное время для всех');
  assert.deepEqual(calls.at(-1),{action:'groupSlots',slug:salon.id,mode:'family',together:true,
    members:masters.map(m=>({service:service.id,master:m.id}))});
});
