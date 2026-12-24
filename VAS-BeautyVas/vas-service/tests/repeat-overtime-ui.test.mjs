import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {makePage} from './ui-page.mjs';
import {saveActivationDraft} from '../src/features/booking/activation-draft.mjs';

const day = '2027-01-05';
const branch = {id:'branch-test',name:'Тестовый салон',open:540,close:1140,hasHours:true};
const s = {id:'service-1',name:'Стрижка',category:'Волосы'};
const master = {id:'master-1',name:'Первый Мастер',salon:branch.id,days:[2,3],start:540,end:1080,rates:{[s.id]:{price:800,min:30}}};
const user = {role:'client',id:'client-42',name:'Посетитель',email:'return@example.invalid'};
const state = (overrides={})=>({
  user,salon:branch,services:[s],masters:[master],visits:[],today:{date:day,minute:600},
  repeatSuggestion:{day:'2026-12-10',items:[{service:s.id,master:master.id,name:'Старое название',who:'Старая подпись',price:300,min:15}]},...overrides,
});
const elements = page=>page.root.flat();
function button(page,text){
  return elements(page).find(el=>el.tagName==='BUTTON'&&(el.textContent.includes(text)||el.attrs['aria-label']===text));
}
async function waitFor(page,text){
  for(let i=0;i<80&&!page.root.textContent.includes(text);i++)await delay(12);
  assert.ok(page.root.textContent.includes(text),'Missing '+text+' in '+page.root.textContent);
}
async function click(page,text){
  const element=button(page,text);
  assert.ok(element,text);
  assert.equal(element.attrs.disabled,undefined);
  page.root.events.click({target:element,type:'click',button:0,preventDefault(){},stopPropagation(){}});
  await delay(35);
}
function api(t,dispatch){
  const calls=[];
  t.mock.method(globalThis,'fetch',async(_,opts)=>{
    const fields=JSON.parse(opts.body);
    calls.push(fields);
    return Response.json(await dispatch(fields));
  });
  return calls;
}
test('Повторный визит подставляет текущий тариф знакомого мастера, запрашивает новые часы и не бронирует автоматически',async t=>{
  const calls=api(t,f=>f.action==='state'?state():{slots:{[day]:[600,1080]},overtimeSlots:[{day,start:1080}]});
  const page=await makePage('http://localhost/s/'+branch.id);
  await waitFor(page,'Повторить запись');
  assert.match(page.root.textContent,/Первый Мастер/);
  assert.doesNotMatch(page.root.textContent,/Старое название|Старая подпись/);
  await click(page,'Повторить запись');
  await waitFor(page,'Выберите мастера');
  assert.ok(button(page,'Вы уже были у этого мастера'));
  assert.ok(!button(page,'Подтвердить запись'));
  await click(page,'Выбрать время');
  await waitFor(page,'Дополнительное время');
  assert.deepEqual(calls.map(x=>x.action),['state','slots']);
  assert.deepEqual(calls[1].items,[{service:s.id,master:master.id,price:800,min:30}]);
  assert.equal(button(page,'Продолжить').attrs.disabled,'');
  assert.equal(button(page,'10:00').attrs['aria-label'],undefined);
  await click(page,'18:00 · дополнительное время');
  await click(page,'Продолжить');
  await waitFor(page,'Проверьте запись');
  assert.match(page.root.textContent,/Мастер открыл время за пределами обычной смены/);
  assert.deepEqual(calls.map(x=>x.action),['state','slots']);
});
test('Анонимный пользователь не видит повторный визит, вход не содержит слова «клиента»',async t=>{
  api(t,()=>state({user:null}));
  const page=await makePage('http://localhost/s/'+branch.id);
  await waitFor(page,'Выберите услуги');
  assert.ok(!button(page,'Повторить запись'));
  await click(page,'Войти');
  const dialog=elements(page).find(el=>el.tagName==='DIALOG');
  assert.ok(dialog.textContent.includes('Создать аккаунт'));
  assert.doesNotMatch(dialog.textContent,/клиента/i);
});
test('Если услуга прошлого визита уже не предлагается, карточка повтора не показывается',async t=>{
  api(t,()=>state({repeatSuggestion:{day,items:[{service:'old-service',master:master.id}]}}));
  const page=await makePage('http://localhost/s/'+branch.id);
  await waitFor(page,'Выберите услуги');
  assert.ok(!button(page,'Повторить запись'));
});
test('Мастер предлагает дополнительные часы только после явного подтверждения, затем может закрыть их',async t=>{
  let windows=[];
  const data=()=>state({user:{role:'master',id:'e-1'},masterProfile:{...master,overtime:windows},repeatSuggestion:null});
  const calls=api(t,f=>{
    if(f.action==='state')return data();
    assert.equal(f.action,'overtime');
    assert.equal(f.master,master.id);assert.equal(f.day,day);assert.equal(f.slug,branch.id);
    windows=f.extraMinutes?[{day,start:1080,end:1080+f.extraMinutes}]:[];
    return data();
  });
  const page=await makePage('http://localhost/s/'+branch.id);
  await waitFor(page,'Кабинет мастера');
  await click(page,'Дополнительные часы');
  assert.match(page.root.textContent,/18:00–19:00 МСК/);
  assert.deepEqual(calls.map(x=>x.action),['state']);
  const form=elements(page).find(el=>el.tagName==='FORM');
  page.root.events.submit({target:form,type:'submit',preventDefault(){},stopPropagation(){}});
  await waitFor(page,'Открыто для записи:');
  assert.equal(calls[1].extraMinutes,60);
  await click(page,'Дополнительные часы');await waitFor(page,'Уже открыто');
  await click(page,'Закрыть эти часы');await waitFor(page,'закрыты.');
  assert.equal(calls[2].extraMinutes,0);
});
test('В кабинете мастера не видны прошедшие часы, истёкшее окно сегодня или дни вне горизонта',async t=>{
  const windows=[
    {day:'2027-01-03',start:1080,end:1140},
    {day,start:540,end:600},
    {day:'2027-04-04',start:1080,end:1140},
    {day:'2027-01-06',start:1080,end:1140},
  ];
  api(t,()=>state({user:{role:'master',id:'e-1'},masterProfile:{...master,overtime:windows}}));
  const page=await makePage('http://localhost/s/'+branch.id);
  await waitFor(page,'Дополнительные часы');
  assert.equal(button(page,'Дополнительные часы').textContent,'Дополнительные часы1');
  await click(page,'Дополнительные часы');
  const box=elements(page).find(el=>el.attrs.class==='vas-extra-published');
  assert.ok(box);
  assert.equal(box.flat().filter(el=>el.tagName==='BUTTON').length,1);
  assert.doesNotMatch(box.textContent,/09:00|апр/);
});

test('Группа видит обычное и дополнительное время отдельно, а участники подтверждают выбранный интервал вручную',async t=>{
  const values=new Map(),storage=globalThis.localStorage;
  globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  t.after(()=>globalThis.localStorage=storage);
  const members=[{service:s.id,master:master.id},{service:s.id,master:null}];
  saveActivationDraft(branch.id,{mode:'family',step:2,together:true,members,day,start:600});
  const option=(start,overtime)=>({start,overtime,members:members.map((m,i)=>({...m,master:'master-'+(i+1),name:s.name,who:'Мастер '+(i+1),from:start,to:start+30,price:800}))});
  const calls=api(t,f=>f.action==='state'?state():{options:{[day]:[option(600,false),option(1080,true)]},nearest:{day,start:600},overtimeSlots:[{day,start:1080}]});
  const page=await makePage('http://localhost/s/'+branch.id+'?activation=success');
  await waitFor(page,'Проверьте записи');
  assert.doesNotMatch(page.root.textContent,/за пределами обычной смены/);
  await click(page,'Назад');
  await waitFor(page,'Дополнительное время');
  assert.equal(button(page,'18:00 · дополнительное время').attrs['aria-pressed'],'false');
  await click(page,'18:00 · дополнительное время');
  await click(page,'Выбрать это время');
  await waitFor(page,'Проверьте записи');
  assert.match(page.root.textContent,/Вариант включает приём за пределами обычной смены/);
  assert.match(page.root.textContent,/Мастер 1/);assert.match(page.root.textContent,/Мастер 2/);
  assert.deepEqual(calls.map(c=>c.action),['state','groupSlots']);
});
