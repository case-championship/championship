import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/http/app.mjs';
import { api } from '../server/http/api.mjs';
import { validateAction } from '../server/http/validation.mjs';
import { isMailAddress } from '../server/email/mailer.mjs';
import { appointmentMessage } from '../server/email/templates.mjs';

test('Типы, размеры, разметка, вложенные ключи и идентификаторы проверяются до обращения к базе',async()=>{
  const invalid = [
    {action:'register',name:'<b>Мария</b>'},
    {action:'review',comment:'<img src=x>'},
    {action:'portfolioSave',title:'<?xml version="1.0"?>'},
    {action:'state',slug:"salon' OR 'x'='x"},
    {action:'salon',address:'улица\u0000дом'},
    {action:'register',name:'Мария',role:'admin'},
    {action:'master',rates:[]},
    {action:'master',shifts:[null]},
    {action:'master',rates:{constructor:{price:1,min:30}}},
    JSON.parse('{"action":"master","rates":{"__proto__":{"price":1}}}'),
    {action:'account',active:'false'},
    {action:'register',consent:1},
    {action:'book',day:'2027-02-29',start:540},
    {action:'book',day:'2028-02-29',start:-1},
    {action:'slots',items:[{master:['m-1'],service:'s-1-2'}]},
    {action:'book',items:[{master:'m-2',service:'s-1-1',price:'12',min:10}]},
    {action:'groupSlots',members:[{service:'s-1-1',client:'c-2'}]},
    {action:'master',rating:{a:{b:{c:{d:{e:1}}}}}},
    {action:'telegramLink',chat_id:100},
  ];
  let accessed=false;
  const db={connect(){accessed=true;throw Error('unexpected database access');}};
  for (const payload of invalid) {
    const response=await api(new Request('http://localhost/api',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}),db,true);
    assert.equal(response.status,400,JSON.stringify(payload));
    assert.ok((await response.json()).error);
  }
  assert.equal(accessed,false);
  assert.doesNotThrow(()=>validateAction({action:'register',name:"Анна О'Нил",password:'A<>!@#123'}));
  assert.doesNotThrow(()=>validateAction({action:'book',day:'2028-02-29',start:600}));
  assert.equal(isMailAddress('anna+vas@example.org'),true);
  for (const address of ['.invalid@test.net','a.@test.net','a@b-.net','a@test.net\r\nBcc: b@test.net'])
    assert.equal(isMailAddress(address),false);
  const card=appointmentMessage({id:'branch-1',name:'<Салон>',address:'А & Б'},
    [{day:'2027-01-05',start:510,items:[{from:510,to:530,name:'<b>Тест</b>',who:"О'Нил"}]}],false,true);
  assert.ok(card.html.includes('&lt;Салон&gt;') && card.html.includes('&lt;b&gt;Тест&lt;/b&gt;'));
  assert.ok(!card.html.includes('<b>Тест</b>'));
});

test('Express принимает JSON в UTF-8, ограничивает частоту и отклоняет XML и запросы с чужого сайта', async t=>{
  const server=createApp({db:{},port:0}).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();});
  const base='http://127.0.0.1:'+server.address().port;
  const page=await fetch(base+'/s/branch-1');
  assert.equal(page.status,200);
  assert.match(page.headers.get('content-security-policy'),/script-src 'self'/);
  assert.match(page.headers.get('content-security-policy'),/object-src 'none'/);
  assert.equal(page.headers.get('x-frame-options'),'DENY');
  const post=async(body,type='application/json',headers={})=>{
    const r=await fetch(base+'/api',{method:'POST',headers:{'Content-Type':type,...headers},body});
    await r.text();
    return r.status;
  };
  assert.equal(await post('<test/>','text/xml'),415);
  assert.equal(await post('<test/>','application/xml'),415);
  assert.equal(await post('<test/>'),400);
  assert.equal(await post('{}','application/json; charset=utf-16'),415);
  assert.equal(await post(Buffer.from([123,34,255,34,58,49,125])),400);
  assert.equal(await post('{}','application/json',{Origin:'https://other.invalid'}),403);
  for (let i=0;i<40;i++) assert.equal(await post('{"action":"login","email":false}'),400);
  assert.equal(await post('{"action":"login","email":false}'),429);
});
