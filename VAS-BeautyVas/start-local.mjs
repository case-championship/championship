import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {existsSync, readFileSync, statSync} from 'node:fs';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const base=dirname(fileURLToPath(import.meta.url));
const servicePort=4173, salonPort=4174;
const root=resolve(base,'salon','dist');
import {cost} from './vas/public/time.mjs';
import {branchHours,branchPhoneHref,branchMedia} from './vas/public/branch-info.mjs';
import {salonEntry} from './vas/public/entry.mjs';
const local=`http://127.0.0.1:${servicePort}`;
const child=spawn(process.execPath,['local.mjs','--port',String(servicePort)],{cwd:resolve(base,'vas'),stdio:['inherit','inherit','inherit','ipc']});
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const server=createServer(async(req,res)=>{
 try{
  if(![`127.0.0.1:${salonPort}`,`localhost:${salonPort}`].includes(req.headers.host))throw Error('Host');
  const url=new URL(req.url,`http://127.0.0.1:${salonPort}`);
  const file=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+sep)||!existsSync(file)||!statSync(file).isFile())throw Error('Not found');
  const ext=extname(file);let data=readFileSync(file);
  if(ext==='.html'){
    const branch=url.searchParams.get('branch')
    if(branch!==null&&!/^[a-z0-9-]+$/.test(branch))throw Error('Branch')
    const {salon,masters,services}=await salonEntry(async(action,fields)=>{
      const response=await fetch(local+'/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})})
      if(!response.ok)throw Object.assign(Error('Branch'),{status:response.status})
      return response.json()
    },branch)
    const book=local+'/s/'+encodeURIComponent(salon.id)
    const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
    const groups=[...new Set(services.map(s=>s.category))].slice(0,3)
    const cards=groups.map(group=>{
      const list=services.filter(s=>s.category===group).slice(0,4).map(s=>{
        const prices=masters.map(m=>m.rates[s.id]?.price).filter(Number.isFinite)
        const price=(Math.min(...prices)===Math.max(...prices)?'':'от ')+cost(Math.min(...prices))
        return '<li><span>'+escape(s.name)+'</span><b>'+price+'</b></li>'
      }).join('')
      return '<article class="service-card"><h3>'+escape(group)+'</h3><ul class="service-list">'+list+'</ul></article>'
    }).join('')
    const team=masters.map(m=>'<article class="team-card"><span class="team-index" aria-hidden="true">'+escape(m.name.split(' ').map(w=>w[0]).slice(0,2).join(''))+'</span><h3>'+escape(m.name)+'</h3><p>'+escape(m.job)+'</p></article>').join('')
    const media=branchMedia(salon.logoUrl),src=media?.startsWith('/')?local+media:media
    const logo=src?'<img class="branch-logo" alt="" referrerpolicy="no-referrer" src="'+escape(src)+'">':''
    const phone=String(salon.phone||'').trim(),tel=branchPhoneHref(phone)
    const phoneRow=phone?'<dt>Телефон</dt><dd>'+(tel?'<a href="'+escape(tel)+'">'+escape(phone)+'</a>':escape(phone))+'</dd>':''
    const fields={name:escape(salon.name),address:escape(salon.address||'Адрес не указан'),hours:escape(branchHours(salon)),logo,phoneRow,book,register:book+'?auth=register',services:cards,team}
    data=data.toString('utf8').replace(/\{\{(\w+)\}\}/g,(tag,k)=>fields[k]??'')
  }
  res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
 }catch{res.writeHead(404);res.end('Not found');}
});
child.once('message',()=>server.listen(salonPort,'127.0.0.1',()=>{
  console.log(`Сайт салона: http://127.0.0.1:${salonPort}/\nVAS: ${local}/\nAdmin: ${local}/admin`)
  if(process.platform==='win32'){
    const opener=spawn('explorer.exe',[`http://127.0.0.1:${salonPort}/`],{stdio:'ignore',windowsHide:true})
    opener.on('error',()=>console.log(local));opener.unref()
  }
}));
server.on('error',e=>{console.error(e.message);child.kill();process.exitCode=1})
function close(){server.close();child.kill();}
process.on('SIGINT',close);process.on('SIGTERM',close);child.on('exit',code=>{if(server.listening)server.close();process.exitCode=code||process.exitCode||0});
