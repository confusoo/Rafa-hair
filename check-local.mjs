import assert from 'node:assert/strict';
import worker from './dist/server/index.js';
import {createStore,mysqlAdapter,sqliteAdapter} from './store.mjs';
// In-memory SQLite by default; set DB_HOST, DB_NAME, DB_USER and DB_PASSWORD to run against an empty MySQL database.
const {DB_HOST,DB_PORT,DB_NAME,DB_USER,DB_PASSWORD}=process.env;
const store=await createStore(DB_HOST?await mysqlAdapter({host:DB_HOST,port:DB_PORT,user:DB_USER,password:DB_PASSWORD,database:DB_NAME}):sqliteAdapter(':memory:'));
assert(await store.isEmpty(),'O teste precisa de um banco vazio.');
const env={store,ADMIN_PASSWORD:'admin',SESSION_SECRET:'test-only'};
const origin='https://hair.test';
let cookie='', testIp='10.0.0.1';
const request=(path,body,session=true)=>worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{origin,'x-forwarded-for':testIp,...(session&&cookie?{cookie}:{}),...(body instanceof URLSearchParams?{}:body?{'Content-Type':'application/json'}:{})},body:body instanceof URLSearchParams?body:body?JSON.stringify(body):undefined}),env);
assert.match(await(await request('/admin')).text(),/name="password"/);
assert.equal((await request('/api?admin')).status,403);
assert.equal((await request('/login',new URLSearchParams({user:'Rafahair23',password:'wrong'}))).status,401);
// The old username no longer opens the panel.
assert.equal((await request('/login',new URLSearchParams({user:'admin',password:'admin'}))).status,401);
const login=await request('/login',new URLSearchParams({user:'Rafahair23',password:'admin'}));
assert.equal(login.status,303);cookie=login.headers.get('set-cookie').split(';')[0];
const read=async path=>(await request(path)).json();
assert.equal((await read('/api')).cards.length,6);
assert.equal((await request('/api',{action:'card-delete',id:'pixie'},false)).status,403);
assert.equal((await request('/api',{action:'photo',title:'Foto',alt:'Corte',image:'data:image/jpeg;base64,AAAA',published:true})).status,200);
const photo=(await read('/api')).photos.find(x=>x.title==='Foto');
assert.match(photo.image,/^\/img\/[a-f0-9-]{36}$/);
const served=await request(photo.image);
assert.equal(served.headers.get('content-type'),'image/jpeg');
assert.deepEqual([...new Uint8Array(await served.arrayBuffer())],[0,0,0]);
// A card can reuse a gallery photo; the image survives until nothing references it.
assert.equal((await request('/api',{action:'card',id:'bob',title:'Bob reto',category:'Curtos',description:'Linha reta.',service:'corte',published:true,image:photo.image})).status,200);
assert.equal((await read('/api')).cards.find(c=>c.id==='bob').image,photo.image);
assert.equal((await request('/api',{action:'photo',title:'Outra',alt:'Outra',image:'data:image/jpeg;base64,AQID',published:true})).status,200);
const second=(await read('/api')).photos.find(x=>x.title==='Outra');
assert.equal((await request('/api',{action:'photo-edit',id:second.id,change:'delete'})).status,200);
assert.equal((await request(second.image)).status,404);
assert.equal((await request(photo.image)).status,200);
assert.equal((await request('/img/00000000-0000-0000-0000-000000000000')).status,404);
assert.equal((await read('/api')).photos.length,7);
const card={action:'card',title:'Novo',category:'Médios',description:'Descrição',service:'corte',published:true,image:'data:image/jpeg;base64,AAAA'};
assert.equal((await request('/api',card)).status,200);
const created=(await read('/api')).cards.find(c=>c.title==='Novo');
assert.equal((await request('/api',{...card,id:created.id,title:'Editado',published:false})).status,200);
assert.equal((await read('/api')).cards.length,6);
assert.equal((await request('/api',{action:'card-delete',id:'pixie'})).status,200);
assert.equal((await read('/api')).cards.length,5);
const {today}=await read('/api');
const day=new Date(today+'T00:00Z');day.setUTCDate(day.getUTCDate()+2);if(!day.getUTCDay())day.setUTCDate(day.getUTCDate()+1);
const date=day.toISOString().slice(0,10);
const cut=(await read('/api')).cards.find(c=>c.id==='long-bob');
assert.equal((await request('/api',{...cut,action:'card',minutes:90})).status,200);
const book={action:'book',service:'cut:long-bob',day:date,time:'09:00',name:'Teste',phone:'(11) 98765-4321',whatsapp:true};
const month=date.slice(0,7), before=await read('/api?'+new URLSearchParams({month,service:'cut:long-bob'}));
assert(before[date]>0);
assert(Object.keys(before).every(d=>d.startsWith(month)));
assert.deepEqual(await read('/api?month=2026-13&service=corte'),{});
assert.equal((await request('/api',{...book,phone:'123'},false)).status,409);
const pair=await Promise.all([request('/api',book,false),request('/api',book,false)]);
assert.deepEqual(pair.map(r=>r.status).sort(),[200,409]);
const {result}=await pair.find(r=>r.ok).json();
assert.equal(result.minutes,90);
const stored=(await read('/api?admin')).appointments.find(a=>a.id===result.id);
assert.equal(stored.phone,'+5511987654321');assert.equal(stored.whatsappOptIn,true);
assert.deepEqual((await read('/api?admin')).customers.map(c=>[c.id,c.name]),[['+5511987654321','Teste']]);
assert.equal((await read('/api?'+new URLSearchParams({month,service:'cut:long-bob'})))[date],before[date]-6);
const settings={action:'settings',zone:'America/Sao_Paulo',open:'09:00',close:'18:00',days:'1,2,3,4,5,6'};
assert.equal((await request('/api',{...settings,whatsapp:'abc'})).status,409);
assert.equal((await request('/api',{...settings,whatsapp:'11 91234-5678'})).status,200);
assert.equal((await read('/api')).whatsapp,'+5511912345678');
assert.equal((await request('/api',{...book,service:'cut:franja',time:'10:15'},false)).status,409);
assert.equal((await request('/api',{...book,service:'cut:franja',time:'10:30'},false)).status,200);
await request('/api',{...cut,action:'card',minutes:25});
const moved=await request('/api',{action:'move',id:result.id,day:date,time:'12:00'});
assert.equal((await moved.json()).result.minutes,90);
assert.deepEqual(await read('/instagram'),{photos:[]});
env.INSTAGRAM_ACCESS_TOKEN='fixture-env-token';
const igCalls=[];
globalThis.fetch=async(url,init)=>{
 url=new URL(url);igCalls.push(url.pathname+' '+(init?.headers?.Authorization||''));
 if(url.pathname==='/refresh_access_token')return Response.json({access_token:'refreshed-token',expires_in:5184000});
 return Response.json({data:[
  {timestamp:'2026-10-01T10:00:00+0000',media_type:'CAROUSEL_ALBUM',media_url:'https://example.test/album.jpg',permalink:'https://www.instagram.com/p/album/',children:{data:[{media_type:'VIDEO',thumbnail_url:'https://example.test/album-cover.jpg'},{media_type:'IMAGE',media_url:'https://example.test/2.jpg'}]}},
  {timestamp:'2026-10-03T10:00:00+0000',media_type:'VIDEO',media_url:'https://example.test/reel.mp4',thumbnail_url:'https://example.test/reel.jpg',permalink:'https://www.instagram.com/reel/new/'},
  {timestamp:'2026-10-02T10:00:00+0000',media_type:'IMAGE',media_url:'https://example.test/photo.jpg',permalink:'https://www.instagram.com/p/photo/'}
 ]});
};
const feed=(await read('/instagram')).photos;
assert.deepEqual(feed.map(x=>[x.kind,x.image]),[['video','https://example.test/reel.jpg'],['image','https://example.test/photo.jpg'],['album','https://example.test/album-cover.jpg']]);
assert.deepEqual(igCalls,['/refresh_access_token ','/me/media Bearer refreshed-token']);
const igState=(await read('/api?admin'));
assert(!('instagram' in igState));
assert.equal(igState.instagramFeed.source,'env');assert(igState.instagramFeed.expiresAt>Date.now());
assert.equal((await request('/api',{action:'ig-token',token:'short'})).status,409);
assert.equal((await request('/api',{action:'ig-token',token:'x'.repeat(60)},false)).status,403);
assert.equal((await request('/api',{action:'ig-token',token:'x'.repeat(60)})).status,200);
assert.equal((await read('/api?admin')).instagramFeed.source,'admin');
assert(!JSON.stringify(await read('/api')).includes('xxxxxxxxxx'));
console.log('Calendário de disponibilidade, celular e WhatsApp validados.');
console.log('Reservas concorrentes, duração editável, remarcação e carrossel validados.');

const original=result.id;
await request('/api',{action:'status',id:original,status:'Concluído'});
const expense={action:'expense',day:date,title:'Produtos',amount:1200};
assert.equal((await request('/api',expense,false)).status,403);
assert.equal((await request('/api',expense)).status,200);
assert.equal((await request('/api',{...cut,action:'card',price:9999})).status,200);
const privateState=await read('/api?admin');
assert.equal(privateState.appointments.find(a=>a.id===original).price,8500);
assert.equal(privateState.expenses[0].amount,1200);
const publicState=await read('/api');
assert(!('expenses' in publicState)&&!('appointments' in publicState));
assert.equal(publicState.cards.find(c=>c.id===cut.id).price,9999);
assert.equal((await request('/api',{action:'ig-posts',urls:'https://www.instagram.com/hairrafa/reel/DgdeH86B0SY/?igsh=test'})).status,200);
assert.deepEqual((await read('/api')).instagramPosts,['https://www.instagram.com/reel/DgdeH86B0SY/']);
assert.equal((await request('/catalog/pixie.jpg')).status,200);
// Price table: ten services in the table's order, "a partir de" where the table says so; panel edits persist.
{
 const {services,photos}=await read('/api');
 assert.deepEqual(services.map(v=>v.title),['Mechas','Progressiva','Definitiva','Botox','Escova','Coloração','Tratamento','Corte feminino','Corte masculino','Pé e mão']);
 assert.deepEqual(services.map(v=>v.price),[30000,25000,25000,20000,5000,20000,14999,8500,2500,7000]);
 assert.deepEqual(services.filter(v=>v.fromPrice).length,7);
 // The salon's portfolio became regular gallery photos, managed in the panel.
 const seeded=photos.filter(x=>x.id.startsWith('portfolio-'));
 assert(seeded.length>=6&&seeded.every(x=>/^\/catalog\/trabalho-\d+\.jpg$/.test(x.image)));
 assert.equal((await request('/api',{action:'photo-edit',id:'portfolio-2',change:'toggle'})).status,200);
 assert(!(await read('/api')).photos.some(x=>x.id==='portfolio-2'));
 assert.equal((await request('/api',{action:'photo-edit',id:'portfolio-2',change:'toggle'})).status,200);
 const png=await request('/catalog/logo.png');assert.equal(png.headers.get('content-type'),'image/png');
 assert.equal((await request('/api',{action:'service',id:'escova',title:'Escova',minutes:60,price:6000,category:'Escova',fromPrice:false})).status,200);
 const escova=(await read('/api')).services.find(v=>v.id==='escova');
 assert.deepEqual([escova.price,escova.fromPrice],[6000,false]);
 // Order and removal of services.
 assert.equal((await request('/api',{action:'service-edit',id:'escova',change:'up'})).status,200);
 assert.equal((await read('/api')).services[3].id,'escova');
 assert.equal((await request('/api',{action:'service',title:'Hidratação',minutes:60,price:9000,category:'Tratamento',fromPrice:true})).status,200);
 const hid=(await read('/api')).services.find(v=>v.title==='Hidratação');
 assert.equal((await request('/api',{action:'service-edit',id:hid.id,change:'delete'})).status,200);
 assert(!(await read('/api')).services.some(v=>v.id===hid.id));
}
// Site texts and photos: edited in the panel, rendered into the home page by the server.
{
 let page=await(await request('/',null,false)).text();
 assert.match(page,/data-c="heroTitle">Beleza e autoestima</);
 assert.equal((await request('/api',{action:'content',heroTitle:'Novo <título>',aboutText:'Texto novo',heroImage:'data:image/jpeg;base64,AAAA'},false)).status,403);
 assert.equal((await request('/api',{action:'content',heroTitle:'Novo <título>',aboutText:'Texto novo',heroImage:'data:image/jpeg;base64,AAAA'})).status,200);
 const {content}=await read('/api');
 assert.equal(content.heroTitle,'Novo <título>');assert.match(content.heroImage,/^\/img\/[a-f0-9-]{36}$/);
 assert.equal(content.aboutImage,'/catalog/rafa.jpg');
 page=await(await request('/',null,false)).text();
 assert.match(page,/data-c="heroTitle">Novo &lt;título&gt;</);
 assert.match(page,/data-c="aboutText">Texto novo</);
 assert(page.includes('data-c="heroImage" src="'+content.heroImage+'"'));
 assert.equal((await request(content.heroImage)).status,200);
 assert.equal((await request('/api',{action:'content',heroTitle:''})).status,409);
 assert.equal((await request('/api',{action:'content',heroImage:''})).status,200);
 const reset=(await read('/api')).content;
 assert.equal(reset.heroImage,'/capa.jpg');
 assert.equal((await request(content.heroImage)).status,404);
}
console.log('Preços históricos, privacidade financeira, despesas e links do Instagram validados.');

// WhatsApp confirmation: with the salon's WhatsApp set, a new client's booking is held with a code.
testIp='10.0.0.2';
const later=new Date(date+'T00:00Z');later.setUTCDate(later.getUTCDate()+7);if(!later.getUTCDay())later.setUTCDate(later.getUTCDate()+1);
const date2=later.toISOString().slice(0,10);
const slots=()=>read('/api?'+new URLSearchParams({day:date2,service:'corte'}));
const appointment=async id=>(await read('/api?admin')).appointments.find(a=>a.id===id);
const newClient={action:'book',service:'corte',day:date2,time:'09:00',name:'Nova',phone:'21 99876-5432',whatsapp:true};
const pend=(await (await request('/api',newClient,false)).json()).result;
assert.equal(pend.status,'Pendente');assert.match(pend.code,/^\d{4}$/);
assert(pend.expiresAt>Date.now()+29*60000&&pend.expiresAt<=Date.now()+30*60000);
assert(!(await slots()).includes('09:00'),'Pending booking holds its time.');
assert.equal((await request('/api',{...newClient,time:'11:00'},false)).status,200);
const third=await request('/api',{...newClient,time:'13:00'},false);
assert.equal(third.status,409);assert.match((await third.json()).error,/2 agendamentos em aberto/);
// Once the hold runs out the time is free again and the request shows as expired.
await store.update(raw=>{raw.appointments.find(a=>a.id===pend.id).expiresAt=Date.now()-1000;return {state:raw}});
assert((await slots()).includes('09:00'));
assert.equal((await appointment(pend.id)).status,'Expirado');
assert.equal((await request('/api',{action:'confirm',id:pend.id},false)).status,403);
assert.equal((await request('/api',{action:'confirm',id:pend.id})).status,200);
assert.equal((await appointment(pend.id)).status,'Confirmado');
assert(!(await slots()).includes('09:00'));
assert.equal((await request('/api',{action:'confirm',id:pend.id})).status,409);
// A client with a completed visit is confirmed straight away.
testIp='10.0.0.3';
const returning=(await (await request('/api',{...book,service:'corte',day:date2,time:'15:00'},false)).json()).result;
assert.equal(returning.status,'Confirmado');assert.equal(returning.code,undefined);
// Blocking a number refuses its pending requests and new bookings.
assert.equal((await request('/api',{action:'customer-block',id:'+5521998765432',blocked:true},false)).status,403);
assert.equal((await request('/api',{action:'customer-block',id:'+5521998765432',blocked:true})).status,200);
const afterBlock=await read('/api?admin');
assert.equal(afterBlock.appointments.find(a=>a.phone==='+5521998765432'&&a.time==='11:00').status,'Cancelado');
assert.equal(afterBlock.customers.find(c=>c.id==='+5521998765432').blocked,true);
testIp='10.0.0.4';
assert.equal((await request('/api',{...newClient,time:'16:00'},false)).status,409);
assert.equal((await request('/api',{action:'customer-block',id:'+5521998765432',blocked:false})).status,200);
// Hidden trap field filled in: refused and nothing is saved.
assert.equal((await request('/api',{...newClient,phone:'31 99999-0000',time:'16:00',website:'https://spam.test'},false)).status,409);
assert(!(await read('/api?admin')).appointments.some(a=>a.phone==='+5531999990000'));
// At most 3 bookings per connection per hour; a forged first X-Forwarded-For entry does not get around it.
testIp='10.0.0.9';
const dayFree=new Date(date2+'T00:00Z');dayFree.setUTCDate(dayFree.getUTCDate()+7);if(!dayFree.getUTCDay())dayFree.setUTCDate(dayFree.getUTCDate()+1);
const date3=dayFree.toISOString().slice(0,10);
for(const [i,time] of ['09:00','11:00','13:00'].entries())assert.equal((await request('/api',{...newClient,day:date3,time,phone:'41 9800-000'+i},false)).status,200);
testIp='1.2.3.4, 10.0.0.9';
assert.equal((await request('/api',{...newClient,day:date3,time:'15:00',phone:'41 98000-0009'},false)).status,429);
// Turnstile is checked only when a secret is configured.
testIp='10.0.0.10';
env.TURNSTILE_SECRET='secret';env.TURNSTILE_SITE_KEY='site-key';
globalThis.fetch=async(url,init)=>Response.json({success:new URLSearchParams(init.body).get('response')==='good-token'});
assert.equal((await read('/api')).turnstileSiteKey,'site-key');
const human={...newClient,day:date3,time:'16:00',phone:'51 98000-0001'};
assert.equal((await request('/api',human,false)).status,409);
assert.equal((await request('/api',{...human,'cf-turnstile-response':'bad-token'},false)).status,409);
assert.equal((await request('/api',{...human,'cf-turnstile-response':'good-token'},false)).status,200);
delete env.TURNSTILE_SECRET;
assert.equal((await read('/api')).turnstileSiteKey,'');
console.log('Confirmação pelo WhatsApp, expiração, bloqueio de números e proteções contra robôs validados.');
// Mercado Pago: token check, receipts sync, automatic link to the appointment, refunds and throttling.
{
 const {normalizeState}=await import('./dist/server/index.js');
 const zone=(await read('/api?admin')).zone;
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:zone}).format(new Date());
 await store.update(raw=>{const s=normalizeState(raw);s.appointments.push({id:'mp-appt',day:today,time:'00:00',minutes:30,zone,service:'corte',title:'Corte',price:3500,category:'Corte',name:'Ana',phone:'+5511999990000',contact:'+5511999990000',whatsappOptIn:false,notifications:[],status:'Confirmado',createdAt:Date.now()});return {state:s}});
 const now=new Date().toISOString(), later=new Date(Date.now()+86400000).toISOString();
 let calls=[], fail401=false;
 globalThis.fetch=async(url,init)=>{
  url=String(url);calls.push(url);
  assert.equal(init.headers.Authorization,'Bearer APP_USR-1234567890123456-abcdefabcdef');
  if(fail401)return new Response('{}',{status:401});
  if(url.endsWith('/users/me'))return Response.json({id:1,nickname:'HAIRRAFA'});
  assert.match(url,/\/v1\/payments\/search\?.*range=date_created/);
  return Response.json({paging:{total:4,limit:100,offset:0},results:[
   {id:11,status:'approved',transaction_amount:35,transaction_details:{net_received_amount:34.13},fee_details:[{type:'mercadopago_fee',amount:.87,fee_payer:'collector'}],payment_type_id:'debit_card',payment_method_id:'debmaster',installments:1,date_created:now,date_approved:now,money_release_date:later},
   {id:12,status:'approved',transaction_amount:50,transaction_details:{net_received_amount:50},fee_details:[],payment_type_id:'bank_transfer',payment_method_id:'pix',date_created:now,money_release_date:now},
   {id:13,status:'refunded',transaction_amount:20,transaction_amount_refunded:20,transaction_details:{net_received_amount:19},payment_type_id:'credit_card',installments:2,date_created:now},
   {id:14,status:'rejected',transaction_amount:99,date_created:now}
  ]});
 };
 assert.equal((await request('/api',{action:'mp-token',token:'abc'})).status,409);
 assert.equal((await request('/api',{action:'mp-token',token:'APP_USR-1234567890123456-abcdefabcdef'},false)).status,403);
 const connected=await (await request('/api',{action:'mp-token',token:'APP_USR-1234567890123456-abcdefabcdef'})).json();
 assert.equal(connected.result.connected,true);assert.equal(connected.result.added,3);
 let priv=await read('/api?admin');
 assert.equal(priv.mercadopago.user,'HAIRRAFA');assert(!('token' in priv.mercadopago));
 assert(!JSON.stringify(priv).includes('APP_USR'));
 const pub=await read('/api');assert(!('payments' in pub)&&!('mercadopago' in pub));
 const debit=priv.payments.find(x=>x.id==='mp11');
 assert.deepEqual([debit.amount,debit.fee,debit.net,debit.method,debit.day,debit.appointment],[3500,87,3413,'Débito',today,'mp-appt']);
 assert(debit.releaseDay>=today);
 assert.equal(priv.payments.find(x=>x.id==='mp12').method,'Pix');
 assert.equal(priv.payments.find(x=>x.id==='mp12').appointment,undefined);
 assert.equal(priv.payments.find(x=>x.id==='mp13').refunded,2000);
 assert.equal(priv.appointments.find(a=>a.id==='mp-appt').status,'Concluído');
 // Automatic syncs are throttled; a manual one always runs.
 calls=[];
 assert.equal((await (await request('/api',{action:'mp-sync'})).json()).result.synced,false);
 assert.equal(calls.length,0);
 // Unlinking by hand is kept on the next sync.
 assert.equal((await request('/api',{action:'payment-link',id:'mp11',appointment:''})).status,200);
 assert.equal((await (await request('/api',{action:'mp-sync',force:true})).json()).result.added,0);
 assert.equal((await read('/api?admin')).payments.find(x=>x.id==='mp11').appointment,'');
 assert.equal((await request('/api',{action:'payment-link',id:'mp11',appointment:'mp-appt'})).status,200);
 assert.equal((await read('/api?admin')).payments.find(x=>x.id==='mp11').appointment,'mp-appt');
 fail401=true;
 const refused=await request('/api',{action:'mp-sync',force:true});
 assert.equal(refused.status,409);assert.match((await refused.json()).error,/recusou o token/);
 assert.match((await read('/api?admin')).mercadopago.syncError,/recusou/);
 fail401=false;
 assert.equal((await request('/api',{action:'mp-token',token:''})).status,200);
 priv=await read('/api?admin');
 assert.equal(priv.mercadopago,null);assert.equal(priv.payments.length,3);
}
// Expenses: categories, monthly bills, editing and statement import without duplicates.
{
 assert.equal((await request('/api',{action:'expense',day:'2026-01-05',title:'Aluguel do salão',amount:150000,category:'Aluguel',recurring:true})).status,200);
 let rent=(await read('/api?admin')).expenses.find(e=>e.title==='Aluguel do salão');
 assert.deepEqual([rent.category,rent.recurring],['Aluguel',true]);
 assert.equal((await request('/api',{action:'expense-end',id:rent.id,month:'2026-04'})).status,200);
 rent=(await read('/api?admin')).expenses.find(e=>e.id===rent.id);
 assert.equal(rent.until,'2026-03');
 assert.equal((await request('/api',{action:'expense-edit',id:rent.id,category:'Outros'})).status,200);
 assert.equal((await read('/api?admin')).expenses.find(e=>e.id===rent.id).category,'Outros');
 assert.equal((await request('/api',{action:'expense-end',id:rent.id,month:'2026-01'})).status,200);
 assert(!(await read('/api?admin')).expenses.some(e=>e.id===rent.id));
 assert(((await read('/api?admin')).expenses.every(e=>e.category)));
 const items=[{day:'2026-02-10',title:'ENEL',amount:23050,category:'Contas (luz, água, internet)',ref:'ofx:1'},{day:'2026-02-11',title:'Distribuidora',amount:48000,category:'Produtos',ref:'ofx:2'}];
 assert.deepEqual((await (await request('/api',{action:'expense-import',items})).json()).result,{added:2,skipped:0});
 assert.deepEqual((await (await request('/api',{action:'expense-import',items})).json()).result,{added:0,skipped:2});
 assert.equal((await request('/api',{action:'expense-import',items:[{day:'2026-02-30',title:'x',amount:1,ref:'r'}]})).status,409);
 assert.equal((await read('/api?admin')).expenses.filter(e=>e.source==='extrato').length,2);
}
console.log('Mercado Pago, contas fixas, categorias e importação de extrato validados.');
await store.close();
console.log('Banco testado: '+store.dialect+'.');
