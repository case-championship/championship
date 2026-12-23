import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {openDB,explain} from './server/db/postgres.mjs'
import {api} from './server/http/api.mjs'
import {portfolioBodyLimit} from './server/http/portfolio.mjs'
import {createMailer} from './server/email/mailer.mjs'
const preview=process.argv.includes('--preview')&&process.env.SITES_MANAGED_LINUX_CONTAINER==='1'
const args=process.argv
const argument=name=>args.includes(name)?args[args.indexOf(name)+1]:null
const port=Number(argument('--port')||process.env.PORT||4173)
const db=openDB()
try{await db.query('SELECT b.id FROM public.branches b LEFT JOIN vas_app.branch_links l ON l.branch_id=b.id LIMIT 1')}
catch(e){console.error(explain(e));await db.end();process.exit(1)}
// The worker runs on its own database connection and never sends inside a booking transaction.
db.mailer=createMailer(db)
if(!db.mailer.enabled)console.log('VAS: SMTP не настроен. Подтверждение новых аккаунтов и письма недоступны; см. docs/EMAIL.md.')
const types={mjs:'text/javascript',js:'text/javascript',html:'text/html',css:'text/css',webp:'image/webp',ico:'image/x-icon'}
const server=createServer(async(req,res)=>{
  try{
    const host=req.headers.host
    if(!preview&&!['127.0.0.1:'+port,'localhost:'+port].includes(host)){res.writeHead(403);res.end();return}
    const url=new URL(req.url,preview&&req.headers.origin?req.headers.origin:'http://'+host)
    if(url.pathname==='/api'){
      const parts=[]
      let size=0
      for await(const part of req){
        size+=part.length
        if(size>portfolioBodyLimit){res.writeHead(413,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:'Запрос слишком большой'}));return}
        parts.push(part)
      }
      const data=Buffer.concat(parts,size).toString('utf8')
      const input=new Request(url,{method:req.method,headers:req.headers,body:req.method==='POST'?data:undefined})
      const response=await api(input,db,true)
      res.writeHead(response.status,Object.fromEntries(response.headers))
      res.end(await response.text())
    }else{
      const path=url.pathname==='/'||/^\/admin\/?$/.test(url.pathname)||/^\/(?:s|salon)\/[a-z0-9-]+\/?$/.test(url.pathname)?'/index.html':url.pathname
      if(!/^\/(vendor\/)?[a-z0-9_-]+\.(mjs|js|css|html|webp|ico)$/.test(path))throw Error('missing')
      const file=readFileSync(new URL('./public'+path,import.meta.url))
      res.writeHead(200,{'Content-Type':types[path.split('.').pop()],'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'})
      res.end(file)
    }
  }catch{res.writeHead(404);res.end('Not found')}
})
server.listen(port,preview?'0.0.0.0':'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+port+'/'
  console.log('VAS · PostgreSQL  '+url);process.send?.('ready')
  db.mailer.start()
  if(process.argv.includes('--open')&&process.platform==='win32'){
    const opener=spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'})
    opener.on('error',()=>console.log('Open the link above in your browser.'))
    opener.unref()
  }
})
