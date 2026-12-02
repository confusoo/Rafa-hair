import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {Readable} from 'node:stream';
import {spawn} from 'node:child_process';

async function start(){
  const {default:worker}=await import('./dist/server/index.js');
  const sqlite=new DatabaseSync(process.env.HAIR_RAFA_DB||'hair-rafa.sqlite');
  sqlite.exec(readFileSync('schema.sql','utf8'));
  const DB={prepare(sql){const stmt=sqlite.prepare(sql);return {first:()=>stmt.get(),bind:(...args)=>({run:()=>({meta:{changes:Number(stmt.run(...args).changes)}})})}}};
  const SESSION_SECRET=randomBytes(32).toString('hex');
  const host='0.0.0.0';
  let port=Number(process.env.PORT||4173);
  let localOrigin='http://localhost';
  const server=createServer(async (req,res)=>{
   try{
    const headers=new Headers(req.headers);
    const hostHeader=headers.get('host')||'localhost';
    const requestUrl=new URL('http://'+hostHeader);
    // Hostinger terminates TLS before forwarding HTTP to Node.
    if(requestUrl.hostname==='rafahair.com.br'||requestUrl.hostname==='www.rafahair.com.br'){
     requestUrl.protocol='https:';
    }
    const target=new URL(req.url||'/', requestUrl);
    if(target.origin!==requestUrl.origin){
     res.writeHead(400).end('URL inválida.');
     return;
    }
    const result=await worker.fetch(new Request(target,{method:req.method,headers,...(req.method==='POST'?{body:Readable.toWeb(req),duplex:'half'}:{})}),{DB,INSTAGRAM_ACCESS_TOKEN:process.env.INSTAGRAM_ACCESS_TOKEN,ADMIN_PASSWORD:process.env.HAIR_RAFA_ADMIN_PASSWORD||'',SESSION_SECRET,LOCAL_PRIVATE:true});
    res.writeHead(result.status,Object.fromEntries(result.headers));
    if(result.body)Readable.fromWeb(result.body).pipe(res);else res.end();
   }catch(error){
    console.error('Falha ao processar '+req.method+' '+req.url+':',error);
    res.writeHead(500).end('Erro na execução local.');
   }
  });
  const lastPort=Math.min(port+20,65535);
  server.on('error',error=>{
   if(error.code==='EADDRINUSE'&&port<lastPort){
    server.listen(++port,host);
    return;
   }
   console.error('Não foi possível iniciar o site: '+error.message);
   process.exitCode=1;
  });
  server.on('listening',()=>{
   const address=server.address();
   if(address&&typeof address==='object'&&Number.isInteger(address.port)){
    localOrigin='http://127.0.0.1:'+address.port;
   }
   console.log('Site listener:',JSON.stringify(address));
   console.log('Painel: disponível em /admin');
   if(process.platform==='win32'&&process.env.HAIR_RAFA_OPEN_BROWSER==='1'){
    const browser=spawn('rundll32.exe',['url.dll,FileProtocolHandler',localOrigin],{detached:true,stdio:'ignore',windowsHide:true});
    browser.on('error',()=>console.log('Abra o endereço do site no navegador.'));
    browser.unref();
   }
  });
  server.listen(port,host);
}

start().catch(error=>{
 console.error('Não foi possível iniciar o site:',error);
 process.exitCode=1;
});
