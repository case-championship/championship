// A loopback-only SMTP receiver for functional tests; it never relays messages.
import {createServer} from 'node:net'
export async function smtpSink(){
 const messages=[],sockets=new Set();let failNext=false
 const server=createServer(socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{})
  const send=line=>socket.write(line+'\r\n')
  let buffer='',data=null,recipient=''
  socket.setEncoding('utf8');send('220 localhost VAS test SMTP')
  socket.on('data',chunk=>{
   buffer+=chunk
   for(let end;(end=buffer.indexOf('\r\n'))>=0;){
    const line=buffer.slice(0,end);buffer=buffer.slice(end+2)
    if(data!==null){
     if(line!=='.'){data.push(line.startsWith('..')?line.slice(1):line);continue}
     if(failNext){failNext=false;send('451 Temporary test failure')}
     else{
      const raw=data.join('\r\n'),i=raw.indexOf('\r\n\r\n'),headers=raw.slice(0,i);let body=raw.slice(i+4)
      if(/Content-Transfer-Encoding:\s*base64/i.test(headers))body=Buffer.from(body,'base64').toString('utf8')
      if(/Content-Transfer-Encoding:\s*quoted-printable/i.test(headers)){
       const latin=body.replace(/=\r?\n/g,'').replace(/=([\da-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16)))
       body=Buffer.from(latin,'latin1').toString('utf8')
      }
      messages.push({recipient,headers,body});send('250 Message accepted')
     }
     data=null;recipient='';continue
    }
    const cmd=line.split(' ',1)[0].toUpperCase()
    if(cmd==='EHLO')socket.write('250-localhost\r\n250 8BITMIME\r\n')
    else if(cmd==='RCPT'){recipient=line.match(/<([^>]+)>/)?.[1]||'';send(recipient.endsWith('@example.invalid')?'250 OK':'550 Test recipients only')}
    else if(cmd==='DATA'){data=[];send('354 End data with <CRLF>.<CRLF>')}
    else if(cmd==='QUIT'){send('221 Bye');socket.end()}
    else if(['HELO','MAIL','RSET','NOOP'].includes(cmd))send('250 OK')
    else send('502 Command not implemented')
   }
  })
 })
 await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)})
 return {messages,port:server.address().port,failOnce(){failNext=true},async stop(){
   for(const socket of sockets)socket.destroy()
   await new Promise(ok=>server.close(ok))
 }}
}
