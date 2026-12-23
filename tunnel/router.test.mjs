import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { makeHandler,tunnelOrigin } from './router.mjs';
import { checkPages } from './check.mjs';
import { fresh } from '../vas-service/tests/postgres-fixture.mjs';
import { testLink } from '../vas-service/tests/registered-session-fixture.mjs';
import { randomUUID } from 'node:crypto';

test('LocalTunnel · витрина, форма, письмо и активация с единым HTTPS-адресом',async t=>{
  const db=await fresh(t);
  const old=process.env.VAS_PUBLIC_URL;
  const origin='https://test-vas.loca.lt';
  process.env.VAS_PUBLIC_URL=origin;
  t.after(()=>{
    if(old===undefined)delete process.env.VAS_PUBLIC_URL;
    else process.env.VAS_PUBLIC_URL=old;
  });
  assert.throws(()=>tunnelOrigin('https://test-vas.loca.lt.example.invalid'));
  assert.throws(()=>tunnelOrigin('http://test-vas.loca.lt'));
  let handle;
  const server=createServer((req,res)=>handle(req,res));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();});
  const port=server.address().port;
  handle=makeHandler(db,port,origin);
  const url='http://127.0.0.1:'+port;
  const get=path=>fetch(url+path);
  const loopback=(href,init)=>fetch(url+new URL(href).pathname,init);
  assert.deepEqual(await checkPages(origin,loopback),['OK','OK']);
  const landing=await get('/');
  assert.equal(landing.status,200);
  assert.equal(landing.url,url+'/demo/');
  const page=await landing.text();
  assert.ok(page.includes(origin+'/s/branch-1?auth=register'));
  assert.ok(!page.includes('127.0.0.1'));
  const [site,service]=await Promise.all(['/demo/style.css','/style.css'].map(async path=>(await get(path)).text()));
  assert.ok(site.includes('Atelier Serif')&&service.includes('.booking'));
  assert.equal((await get('/demo/assets/atelier-hero.webp')).status,200);
  assert.equal((await get('/s/branch-1')).status,200);
  assert.equal((await get('/.env')).status,404);
  assert.equal((await get('/demo/README.md')).status,404);
  const post=(body,from=origin)=>fetch(url+'/api',{method:'POST',
    headers:{origin:from,'content-type':'application/json','x-forwarded-host':'wrong.invalid','x-forwarded-proto':'http'},
    body:JSON.stringify({slug:'branch-1',...body})});
  assert.equal((await post({action:'state'},'https://wrong.invalid')).status,403);
  const response=await post({action:'state'});
  assert.equal(response.status,200);
  assert.ok((await response.json()).masters.length);
  const email=randomUUID()+'@example.invalid';
  const reg=await post({action:'register',email,password:randomUUID(),name:'Тест Локальный',
    consent:true,consentVersion:'personal-data-2026-12-23-v1'});
  assert.equal(reg.status,200);
  const link=await testLink(db,email);
  assert.equal(link.origin,origin);
  const activate=await fetch(url+link.pathname+link.search,{redirect:'manual'});
  assert.equal(activate.status,303);
  assert.match(activate.headers.get('set-cookie'),/; Secure/);
  assert.equal(activate.headers.get('location'),'/s/branch-1?activation=success');
});

test('LocalTunnel · ошибка записи и страница подтверждения не считаются успехом', async()=>{
  const origin='https://test-vas.loca.lt';
  const request = async href=>href===origin+'/'
    ? new Response('<title>Tunnel website ahead!</title>') : new Response(null,{status:503});
  assert.deepEqual(await checkPages(origin,request),['страница подтверждения LocalTunnel','HTTP 503']);
});

test('LocalTunnel · проверка не переходит на посторонний сайт', async()=>{
  const origin='https://test-vas.loca.lt';
  const seen=[];
  const request=async(href,init)=>{
    assert.equal(init.redirect,'manual');
    seen.push(href);
    return Response.redirect('https://other.invalid/demo/',302);
  };
  assert.deepEqual(await checkPages(origin,request),['неожиданное перенаправление','HTTP 302']);
  assert.deepEqual(seen,[origin+'/',origin+'/s/branch-1']);
});
