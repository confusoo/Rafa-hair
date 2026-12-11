import { html, script, cover,catalog } from './assets.mjs';
const defaults=[
 ['long-bob','Long bob','Médios','Comprimento na altura dos ombros, com pontas que emolduram o rosto.'],
 ['pixie','Pixie','Curtos','Corte curto com textura e movimento no topo.'],
 ['camadas','Camadas longas','Longos','Camadas que distribuem o volume e dão movimento ao comprimento.'],
 ['franja','Franja cortina','Franjas','Mechas frontais divididas ao meio, com contorno mais longo nas laterais.'],
 ['bob','Bob reto','Curtos','Linha reta próxima ao queixo, com acabamento definido.'],
 ['cacheado','Corte em camadas para cachos','Cacheados','Camadas adaptadas ao volume e ao caimento natural dos cachos.']
].map(([id,title,category,description])=>({id,title,category,description,service:'corte',image:'',alt:'',published:true}));
const suggestedMinutes={'long-bob':55,pixie:45,camadas:65,franja:20,bob:50,cacheado:80};
const amounts={'long-bob':3500,pixie:3000,camadas:4000,franja:1500,bob:3200,cacheado:4500,avaliacao:1000,corte:3500,cor:6500};
const validPrice=v=>Number.isSafeInteger(v)&&v>=0&&v<=99999999;
// The salon's price table (Tabela de preço). `fromPrice` marks prices shown as "a partir de".
const PRICE_TABLE=[['mechas','Mechas',30000,240,true],['progressiva','Progressiva',25000,180,true],['definitiva','Definitiva',25000,180,true],['botox','Botox',20000,120,true],['escova','Escova',5000,60,true],['cor','Coloração',20000,120,true],['tratamento','Tratamento',14999,60,true],['corte','Corte feminino',8500,60,false],['corte-masculino','Corte masculino',2500,30,false],['pe-mao','Pé e mão',7000,90,false]]
 .map(([id,title,price,minutes,fromPrice])=>({id,title,price,minutes,category:title,fromPrice}));
const PRICING_VERSION='2026-12';
// Texts and photos of the public page, edited in the panel (Site tab). Keys match the data-c marks in index.html.
export const CONTENT={heroTitle:'Beleza e autoestima',heroAccent:'em todas as fases.',heroText:'Mechas, coloração, progressiva, tratamentos e cortes com a Rafa. Escolha o serviço e reserve seu horário em poucos toques.',heroImage:'/capa.jpg',cutsLede:'Toque num corte para agendar.',priceNote:'Nos serviços “a partir de”, o valor final depende do comprimento e do volume do cabelo.',aboutEyebrow:'Quem cuida de você',aboutTitle:'Prazer,',aboutAccent:'Rafa.',aboutText:'Cada atendimento começa com uma conversa: o seu cabelo, a sua rotina e o resultado que você quer. Do corte à cor, tudo é feito com calma e cuidado, do início ao fim.',aboutQuote:'Beleza e autoestima em todas as fases!',aboutImage:'/catalog/rafa.jpg'};
const CONTENT_LIMITS={heroTitle:60,heroAccent:60,heroText:300,cutsLede:160,priceNote:240,aboutEyebrow:60,aboutTitle:40,aboutAccent:40,aboutText:700,aboutQuote:120};
const escapeHtml=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
function renderPage(content){
 return html.replace(/(<(\w+)\b[^>]*\bdata-c="(\w+)"[^>]*>)([^<]*)(<\/\2>)/g,(all,open,tag,key,text,close)=>key in CONTENT_LIMITS&&content[key]!==undefined?open+escapeHtml(content[key])+close:all)
  .replace(/(<img\b[^>]*\bdata-c="(\w+)"[^>]*\bsrc=")([^"]*)(")/g,(all,start,key,src,end)=>content[key]?start+escapeHtml(content[key])+end:all);
}
// Photos of the salon's work shipped with the site (catalog/trabalho-N.jpg).
const portfolio=Object.keys(catalog).filter(k=>/^trabalho-\d+\.jpg$/.test(k)).sort((a,b)=>parseInt(a.slice(9))-parseInt(b.slice(9))).map(k=>'/catalog/'+k);
// Fills defaults and repairs older data. `raw` comes from the store ({} on a new database).
function loadState(raw){
 const state={...structuredClone(seed),...structuredClone(raw||{})};
 // Repair known values saved by versions with broken source encoding.
 const repairedLabels=new Map([
  ['M\ufffddios','Médios'],
  ['Camadas que distribuem o volume e d\ufffdo movimento ao comprimento.','Camadas que distribuem o volume e dão movimento ao comprimento.'],
  ['Linha reta pr\ufffdxima ao queixo, com acabamento definido.','Linha reta próxima ao queixo, com acabamento definido.'],
  ['Avalia\ufffd\ufffdo capilar','Avaliação capilar'],
  ['Corte e finaliza\ufffd\ufffdo','Corte e finalização'],
  ['Colora\ufffd\ufffdo','Coloração'],
  ['Conclu\ufffddo','Concluído']
 ]);
 for(const item of [...state.services,...state.cards,...state.appointments]){
  for(const field of ['title','category','description','status']){
   if(repairedLabels.has(item[field]))item[field]=repairedLabels.get(item[field]);
  }
 }
 state.content={...CONTENT,...(state.content||{})};
 // The salon's portfolio photos become regular gallery photos once (stable ids), so the panel can manage them.
 if(!state.portfolioSeeded){
  const have=new Set(state.photos.map(x=>x.id));
  portfolio.forEach((src,i)=>{if(!have.has('portfolio-'+(i+1)))state.photos.push({id:'portfolio-'+(i+1),title:'Trabalho '+(i+1),alt:'Trabalho da Rafa Hair '+(i+1),service:'',image:src,published:true})});
  state.portfolioSeeded=true;
 }
 // Applies the price table once; later edits in the panel are kept.
 if(state.pricing!==PRICING_VERSION){
  state.services=structuredClone(PRICE_TABLE);
  for(const c of state.cards)if(c.price===undefined||c.price===amounts[c.id])c.price=8500;
  state.pricing=PRICING_VERSION;
 }
 for(const c of state.cards)c.minutes??=suggestedMinutes[c.id]??state.services.find(v=>v.id===c.service)?.minutes??60;
 for(const item of [...state.services,...state.cards]){
  item.price??=amounts[item.id]??0;
  if(catalog[item.id+'.jpg'])item.sample='/catalog/'+item.id+'.jpg';
 }
 for(const v of state.services)v.category??=v.title;
 state.expenses??=[];
 for(const e of state.expenses)e.category??='Outros';
 state.payments??=[];
 state.customers??=[];
 const now=Date.now();
 for(const a of state.appointments)if(a.status==='Pendente'&&!(a.expiresAt>now))a.status='Expirado';
 state.instagramPosts??=['https://www.instagram.com/reel/DgdeH86B0SY/','https://www.instagram.com/reel/DgYRDdtBcnb/','https://www.instagram.com/reel/DgVuTMFBeYT/'];
 return state;
}
function offering(s,id){
 if(typeof id==='string'&&id.startsWith('cut:')){
  const cut=s.cards.find(c=>c.id===id.slice(4)&&c.published&&c.service);
  return cut&&{id,title:cut.title,minutes:cut.minutes,price:cut.price,category:cut.category};
 }
 return s.services.find(x=>x.id===id);
}
const seed={zone:'America/Sao_Paulo',open:'09:00',close:'18:00',days:'1,2,3,4,5,6',services:[],photos:[],cards:defaults,appointments:[]};
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const clock=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const minute=v=>Number(v.slice(0,2))*60+Number(v.slice(3));
const time=v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0');
const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&new Date(v+'T00:00Z').toJSON()?.slice(0,10)===v;
const clean=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
function local(zone,now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
 return {day:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute};
}
const HORIZON_DAYS=90;
function lastDay(today){const d=new Date(today+'T00:00Z');d.setUTCDate(d.getUTCDate()+HORIZON_DAYS);return d.toISOString().slice(0,10)}
// Normalizes a phone number to E.164 (+5511987654321). Numbers without a country code are treated as Brazilian.
function phone(v){
 if(typeof v!=='string'||v.length>40)return null;
 const digits=v.replace(/\D/g,'');
 if(v.trim().startsWith('+'))return /^[1-9]\d{7,14}$/.test(digits)?'+'+digits:null;
 const national=digits.replace(/^0+/,'');
 if(/^[1-9]\d{9,10}$/.test(national))return '+55'+national;
 if(/^55[1-9]\d{9,10}$/.test(national))return '+'+national;
 return null;
}
// Pending bookings hold their time until they expire; cancelled and expired ones free it.
const busy=a=>a.status!=='Cancelado'&&a.status!=='Expirado';
const overlaps=(a,b)=>a.day===b.day&&minute(a.time)<minute(b.time)+b.minutes&&minute(b.time)<minute(a.time)+a.minutes;
const HOLD_MINUTES=30, MAX_OPEN_PER_PHONE=2;
const confirmationCode=()=>String(1000+crypto.getRandomValues(new Uint32Array(1))[0]%9000);
function options(s,day,id,ignore){
 const svc=ignore?s.appointments.find(a=>a.id===ignore):offering(s,id);
 if(!svc||!date(day)||!s.days.split(',').includes(String(new Date(day+'T00:00Z').getUTCDay())))return [];
 const now=local(s.zone);
 if(day<now.day||day>lastDay(now.day))return [];
 const result=[];
 for(let m=minute(s.open);m+svc.minutes<=minute(s.close);m+=15){
  if(day===now.day&&m<=minute(now.time))continue;
  if(s.appointments.some(a=>a.id!==ignore&&busy(a)&&a.day===day&&m<minute(a.time)+a.minutes&&minute(a.time)<m+svc.minutes))continue;
  result.push(time(m));
 }
 return result;
}
// Days of a month (YYYY-MM) that still have free slots for a service, mapped to the number of free slots.
function availability(s,month,id){
 const result={};
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')||!offering(s,id))return result;
 for(const d=new Date(month+'-01T00:00Z');d.toISOString().startsWith(month);d.setUTCDate(d.getUTCDate()+1)){
  const day=d.toISOString().slice(0,10),free=options(s,day,id).length;
  if(free)result[day]=free;
 }
 return result;
}
// Errors raised with fail() are shown to the user; anything else is logged and answered with a generic 503.
const fail=message=>{const error=new Error(message);error.expose=true;throw error};
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
const encoder=new TextEncoder();
async function signature(secret,value){
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
}
function same(a,b){
 let diff=a.length^b.length;
 for(let i=0;i<b.length;i++)diff|=(a.charCodeAt(i)||0)^b.charCodeAt(i);
 return diff===0;
}
async function owner(req,env){
 const value=/(?:^|; *)hair_admin=([^;]+)/.exec(req.headers.get('cookie')||'')?.[1]||'';
 const [payload,mac]=value.split('.');
 return Boolean(env.SESSION_SECRET&&env.ADMIN_PASSWORD&&mac&&/^\d+-[a-f0-9]{48}$/.test(payload)&&Number(payload.split('-')[0])>Date.now()&&same(mac,await signature(env.SESSION_SECRET,payload)));
}
const loginPage=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Painel Rafa Hair</title><style>body{background:#f7f2eb;color:#32242c;font:16px system-ui;display:grid;min-height:90vh;place-items:center}main{width:min(80vw,340px);padding:32px;background:#fffaf5}label,input,button{display:block;width:100%;margin-top:12px;box-sizing:border-box}input,button{padding:10px;font:inherit}button{background:#5e344e;color:white;border:0}main{border-radius:28px;box-shadow:0 12px 48px #68465d18;background:#fffaf6ed}body{background:linear-gradient(130deg,#efdedf,#f8f2ed,#e4ebe1)}input,button{border-radius:16px;min-height:44px}input{border:1px solid #d5c7d0}h1{font-family:'Avenir Next','Segoe UI',sans-serif;font-weight:500;letter-spacing:-.03em}</style><main><h1>Painel Rafa Hair</h1><form action="/login" method="post"><label>Usuário<input name="user" autocomplete="username" required></label><label>Senha<input name="password" type="password" autocomplete="current-password" required></label><button>Entrar</button></form><p><a href="/">Voltar ao site</a></p></main></html>`;
function mutate(s,p,admin){
 if(p.action==='book'||p.action==='move'){
  const current=p.action==='move'?s.appointments.find(a=>a.id===p.id&&a.status==='Confirmado'):null;
  if(p.action==='move'&&!current)fail('Agendamento indisponível.');
  const svc=current||offering(s,p.service);
  if(!svc||!options(s,p.day,svc.id,current?.id).includes(p.time))fail('Esse horário não está disponível. Escolha outro.');
  if(current){Object.assign(current,{day:p.day,time:p.time,minutes:svc.minutes});return current}
  if(!clean(p.name,100))fail('Informe seu nome.');
  const tel=phone(p.phone);
  if(!tel)fail('Informe um celular válido com DDD, por exemplo (11) 98765-4321.');
  const customer=s.customers.find(c=>c.id===tel);
  if(customer?.blocked)fail('Não foi possível concluir o agendamento. Fale com o salão pelo WhatsApp.');
  const today=local(s.zone).day;
  const open=s.appointments.filter(a=>a.phone===tel&&(a.status==='Pendente'||(a.status==='Confirmado'&&a.day>=today))).length;
  if(open>=MAX_OPEN_PER_PHONE)fail('Você já tem '+MAX_OPEN_PER_PHONE+' agendamentos em aberto. Para marcar outro, fale com o salão pelo WhatsApp.');
  if(customer)customer.name=p.name.trim();else s.customers.push({id:tel,name:p.name.trim(),blocked:false,createdAt:Date.now()});
  // With the salon's WhatsApp set, new clients confirm by sending a code; clients who already came are trusted.
  const trusted=s.appointments.some(a=>a.phone===tel&&a.status==='Concluído');
  const pending=Boolean(s.whatsapp)&&!trusted;
  const a={id:crypto.randomUUID(),day:p.day,time:p.time,zone:s.zone,price:svc.price,category:svc.category,minutes:svc.minutes,service:svc.id,title:svc.title,name:p.name.trim(),contact:tel,phone:tel,whatsappOptIn:p.whatsapp===true,notifications:[],status:pending?'Pendente':'Confirmado',createdAt:Date.now()};
  if(pending)Object.assign(a,{code:confirmationCode(),expiresAt:Date.now()+HOLD_MINUTES*60000});
  s.appointments.push(a);return {id:a.id,day:a.day,time:a.time,zone:a.zone,minutes:a.minutes,title:a.title,status:a.status,code:a.code,expiresAt:a.expiresAt};
 }
 if(!admin)fail('Acesso restrito.');
 if(p.action==='expense'){
  if(!date(p.day)||!clean(p.title,100)||!validPrice(p.amount)||!p.amount)fail('Confira a data, a descrição e o valor da despesa.');
  const category=p.category?String(p.category).trim():'Outros';
  if(!clean(category,40))fail('Escolha uma categoria.');
  s.expenses.push({id:crypto.randomUUID(),day:p.day,title:p.title.trim(),amount:p.amount,category,recurring:p.recurring===true,source:'manual'});return;
 }
 if(p.action==='expense-edit'){
  const e=s.expenses.find(x=>x.id===p.id);
  if(!e)fail('Despesa indisponível.');
  if('category' in p){if(!clean(p.category,40))fail('Escolha uma categoria.');e.category=p.category.trim()}
  if('title' in p){if(!clean(p.title,100))fail('Informe a descrição.');e.title=p.title.trim()}
  if('amount' in p){if(!validPrice(p.amount)||!p.amount)fail('Valor inválido.');e.amount=p.amount}
  return;
 }
 // A monthly expense stops repeating from `month` on; if it never ran, it is removed.
 if(p.action==='expense-end'){
  const e=s.expenses.find(x=>x.id===p.id&&x.recurring);
  if(!e||!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month||''))fail('Despesa indisponível.');
  const d=new Date(p.month+'-15T12:00Z');d.setUTCMonth(d.getUTCMonth()-1);const until=d.toISOString().slice(0,7);
  if(until<e.day.slice(0,7))s.expenses=s.expenses.filter(x=>x!==e);else e.until=until;
  return;
 }
 // Lines imported from a bank statement; `ref` identifies each line so a second import skips it.
 if(p.action==='expense-import'){
  if(!Array.isArray(p.items)||!p.items.length||p.items.length>500)fail('Selecione de 1 a 500 lançamentos.');
  const refs=new Set(s.expenses.map(e=>e.ref).filter(Boolean));let added=0;
  for(const item of p.items){
   const title=String(item.title||'').trim().slice(0,100)||'Lançamento do extrato', category=String(item.category||'Outros').trim().slice(0,40)||'Outros', ref=String(item.ref||'').slice(0,120);
   if(!date(item.day)||!validPrice(item.amount)||!item.amount||!ref)fail('Há lançamentos inválidos no arquivo.');
   if(refs.has(ref))continue;
   refs.add(ref);added++;
   s.expenses.push({id:crypto.randomUUID(),day:item.day,title,amount:item.amount,category,recurring:false,ref,source:'extrato'});
  }
  return {added,skipped:p.items.length-added};
 }
 if(p.action==='remove-expense'){s.expenses=s.expenses.filter(x=>x.id!==p.id);return}
 if(p.action==='payment-link'){
  const pay=s.payments.find(x=>x.id===p.id);
  if(!pay)fail('Recebimento indisponível.');
  if(p.appointment){
   const a=s.appointments.find(x=>x.id===p.appointment&&x.price!=null);
   if(!a)fail('Agendamento indisponível.');
   for(const other of s.payments)if(other.appointment===a.id)delete other.appointment;
   pay.appointment=a.id;if(a.status==='Confirmado')a.status='Concluído';
  }else pay.appointment='';
  return;
 }
 if(p.action==='ig-token'){
  const value=String(p.token||'').trim();
  if(!value){delete s.instagram;feedCache=undefined;return}
  if(!/^[A-Za-z0-9_.|-]{40,600}$/.test(value))fail('Cole o token de acesso do Instagram completo.');
  s.instagram={token:value,source:'admin',refreshedAt:Date.now()};feedCache=undefined;refreshTried=0;return;
 }
 if(p.action==='ig-posts'){
  const urls=String(p.urls||'').trim().split(/\s+/).filter(Boolean);
  if(urls.length>12||urls.some(u=>!/^https:\/\/(?:www\.)?instagram\.com\/(?:hairrafa\/)?(?:p|reel)\/[A-Za-z0-9_-]+\/?(?:\?[^#]*)?$/.test(u)))fail('Cole até 12 links de publicações do Instagram.');
  s.instagramPosts=[...new Set(urls.map(u=>'https://www.instagram.com'+new URL(u).pathname.replace('/hairrafa/','/').replace(/\/?$/,'/')))];return;
 }
 if(p.action==='block'){
  if(!date(p.day)||!clock(p.time)||!Number.isInteger(p.minutes)||p.minutes<15||p.minutes>720||minute(p.time)+p.minutes>1440)fail('Confira a data, o horário e a duração.');
  if(s.appointments.some(a=>busy(a)&&overlaps(a,p)))fail('Já existe um compromisso nesse intervalo.');
  s.appointments.push({id:crypto.randomUUID(),day:p.day,time:p.time,minutes:p.minutes,title:'Bloqueio',status:'Bloqueado'});return;
 }
 if(p.action==='confirm'){
  const a=s.appointments.find(x=>x.id===p.id&&(x.status==='Pendente'||x.status==='Expirado'));
  if(!a)fail('Agendamento indisponível.');
  // An expired booking can still be confirmed if nobody took the time in the meantime.
  if(s.appointments.some(x=>x!==a&&busy(x)&&overlaps(x,a)))fail('Esse horário já foi ocupado por outro compromisso.');
  a.status='Confirmado';delete a.expiresAt;return;
 }
 if(p.action==='customer-block'){
  const tel=phone(String(p.id||''));
  if(!tel)fail('Número inválido.');
  let c=s.customers.find(x=>x.id===tel);
  if(!c){c={id:tel,name:'',blocked:false,createdAt:Date.now()};s.customers.push(c)}
  c.blocked=p.blocked===true;
  if(c.blocked)for(const a of s.appointments)if(a.phone===tel&&a.status==='Pendente')a.status='Cancelado';
  return;
 }
 if(p.action==='status'){
  const a=s.appointments.find(a=>a.id===p.id);
  if(!a||!['Cancelado','Concluído','Falta'].includes(p.status))fail('Alteração inválida.');
  a.status=p.status;return;
 }
 if(p.action==='settings'){
  try{local(p.zone)}catch{fail('Informe um fuso horário válido.')}
  if(!clock(p.open)||!clock(p.close)||p.open>=p.close||!(/^[0-6](,[0-6])*$/).test(p.days))fail('Confira o expediente e os dias de atendimento.');
  if(p.zone!==s.zone&&s.appointments.some(a=>a.status==='Confirmado'))fail('Cancele ou conclua as reservas existentes antes de mudar o fuso.');
  const whatsapp=p.whatsapp?phone(p.whatsapp):'';
  if(whatsapp===null)fail('Informe o WhatsApp do salão com DDD.');
  Object.assign(s,{zone:p.zone,open:p.open,close:p.close,days:p.days});
  if('whatsapp' in p)s.whatsapp=whatsapp;
  return;
 }
 if(p.action==='service'){
  if(!clean(p.title,100)||!Number.isInteger(p.minutes)||p.minutes<15||p.minutes>480)fail('Confira o nome e a duração.');
  const existing=s.services.find(x=>x.id===p.id);
  const price=p.price??existing?.price??0, category=p.category??existing?.category??p.title;
  if(!validPrice(price)||!clean(category,60))fail('Confira o preço e a categoria.');
  const fromPrice=typeof p.fromPrice==='boolean'?p.fromPrice:existing?.fromPrice===true;
  if(existing)Object.assign(existing,{title:p.title,minutes:p.minutes,price,category,fromPrice});
  else s.services.push({id:crypto.randomUUID(),title:p.title,minutes:p.minutes,price,category,fromPrice});return;
 }
 if(p.action==='service-edit'){
  const i=s.services.findIndex(x=>x.id===p.id);
  if(i<0)fail('Serviço indisponível.');
  if(p.change==='up'&&i>0)s.services.splice(i-1,0,...s.services.splice(i,1));
  if(p.change==='down'&&i<s.services.length-1)s.services.splice(i+1,0,...s.services.splice(i,1));
  if(p.change==='delete'){
   if(s.appointments.some(a=>a.service===p.id&&['Confirmado','Pendente'].includes(a.status)))fail('Há agendamentos ativos com este serviço. Conclua ou cancele antes de remover.');
   s.services.splice(i,1);for(const c of s.cards)if(c.service===p.id)c.service='';for(const x of s.photos)if(x.service===p.id)x.service='';
  }
  return;
 }
 if(p.action==='card-delete'){
  s.cards=s.cards.filter(c=>c.id!==p.id);return;
 }
 if(p.action==='card'){
  if(!clean(p.title,100)||!clean(p.category,60)||!clean(p.description,400))fail('Preencha o nome, a categoria e a descrição.');
  if(p.service&&!s.services.some(x=>x.id===p.service))fail('Serviço inválido.');
  const existing=s.cards.find(x=>x.id===p.id);
  if(p.id&&!existing)fail('Card indisponível.');
  const image=p.removeImage?'':(p.image??existing?.image??'');
  if(image&&!/^\/img\/[a-f0-9-]{36}$/.test(image)&&(!/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(image)||image.length>150000))fail('A foto excede o tamanho permitido.');
  const minutes=p.minutes??existing?.minutes??60;
  if(!Number.isInteger(minutes)||minutes<5||minutes>480)fail('Escolha uma duração de 5 a 480 minutos.');
  const price=p.price??existing?.price??0;
  if(!validPrice(price))fail('Preço inválido.');
  const values={price,minutes,title:p.title.trim(),category:p.category.trim(),description:p.description.trim(),service:p.service,image,alt:p.alt||'',published:p.published===true};
  if(existing)Object.assign(existing,values);else s.cards.push({id:crypto.randomUUID(),...values});
  return;
 }
 if(p.action==='photo'){
  if(!clean(p.title,100)||!clean(p.alt,160)||!/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(p.image)||p.image.length>150000)fail('Confira os dados e o tamanho da foto.');
  s.photos.push({id:crypto.randomUUID(),title:p.title,alt:p.alt,service:p.service,image:p.image,published:p.published===true});return;
 }
 if(p.action==='content'){
  const next={...s.content};
  for(const [key,max] of Object.entries(CONTENT_LIMITS))if(key in p){
   const value=typeof p[key]==='string'?p[key].trim():'';
   if(!value||value.length>max)fail('Confira o texto “'+key+'” (até '+max+' caracteres).');
   next[key]=value;
  }
  for(const key of ['heroImage','aboutImage'])if(key in p){
   const value=p[key];
   if(value==='')next[key]=CONTENT[key];
   else if(value===s.content[key])continue;
   else if(typeof value==='string'&&/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(value)&&value.length<=700000)next[key]=value;
   else fail('A foto excede o tamanho permitido.');
  }
  s.content=next;return;
 }
 if(p.action==='photo-edit'){
  const i=s.photos.findIndex(x=>x.id===p.id);
  if(i<0)fail('Foto indisponível.');
  if(p.change==='toggle')s.photos[i].published=!s.photos[i].published;
  if(p.change==='first')s.photos.unshift(...s.photos.splice(i,1));
  if(p.change==='delete')s.photos.splice(i,1);
  return;
 }
 fail('Operação inválida.');
}
let feedCache, refreshTried=0;
// Token pasted in the admin panel wins; otherwise the INSTAGRAM_ACCESS_TOKEN variable (or its refreshed copy).
function igToken(s,env){
 const saved=s.instagram, fromEnv=env.INSTAGRAM_ACCESS_TOKEN||'';
 if(saved?.token&&(saved.source==='admin'||(fromEnv&&saved.from===fromEnv.slice(-16))))return saved;
 return fromEnv?{token:fromEnv,source:'env',from:fromEnv.slice(-16),refreshedAt:0}:null;
}
// Long-lived Instagram tokens expire after 60 days; refreshing weekly keeps the feed alive indefinitely.
async function refreshIgToken(env,current){
 if(Date.now()-(current.refreshedAt||0)<7*86400000||Date.now()-refreshTried<6*3600000)return current.token;
 refreshTried=Date.now();
 try{
  const url=new URL('https://graph.instagram.com/refresh_access_token');
  url.searchParams.set('grant_type','ig_refresh_token');url.searchParams.set('access_token',current.token);
  const response=await fetch(url,{signal:AbortSignal.timeout(8000)});
  const body=await response.json();
  if(!response.ok||typeof body.access_token!=='string')throw Error('HTTP '+response.status);
  await env.store.update(raw=>{
   const s=loadState(raw);
   s.instagram={...current,token:body.access_token,refreshedAt:Date.now(),expiresAt:Date.now()+(Number(body.expires_in)||5184000)*1000};
   return {state:s};
  });
  return body.access_token;
 }catch(e){console.error('Instagram token refresh failed:',e.message);return current.token}
}
// Latest posts of the connected profile, one tile per post (reels use their cover, albums their first photo).
async function instagramFeed(env){
 if(feedCache?.until>Date.now())return json({photos:feedCache.photos});
 let current;
 try{current=igToken(loadState(await env.store.read()),env)}catch{current=null}
 if(!current)return json({photos:[]});
 try{
  const token=await refreshIgToken(env,current);
  const url=new URL('https://graph.instagram.com/me/media');
  url.searchParams.set('fields','media_type,media_url,thumbnail_url,permalink,caption,timestamp,username,children{media_type,media_url,thumbnail_url}');
  url.searchParams.set('limit','24');
  const response=await fetch(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('HTTP '+response.status);
  const {data=[]}=await response.json();
  const cover=item=>item&&(item.media_type==='VIDEO'?item.thumbnail_url:item.media_url);
  const photos=[];
  for(const post of data.sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp))){
   if(!/^https:\/\/www\.instagram\.com\//.test(post.permalink||''))continue;
   const image=post.media_type==='CAROUSEL_ALBUM'?cover(post.children?.data?.find(cover))||post.media_url:cover(post);
   if(!image?.startsWith('https://'))continue;
   photos.push({image,link:post.permalink,kind:post.media_type==='VIDEO'?'video':post.media_type==='CAROUSEL_ALBUM'?'album':'image',date:post.timestamp,alt:(post.caption||'Publicação da Rafa Hair').slice(0,200)});
   if(photos.length===12)break;
  }
  feedCache={until:Date.now()+600000,photos};
  return json({photos});
 }catch(e){
  console.error('Instagram feed unavailable:',e.message);
  feedCache={until:Date.now()+60000,photos:feedCache?.photos||[]};
  return json({photos:feedCache.photos});
 }
}

// Mercado Pago: card-machine (Point), link and Pix receipts, read with the account's production access token.
const MP_API='https://api.mercadopago.com', MP_SYNC_EVERY=10*60000, MP_FIRST_DAYS=180;
let mpTried=0;
async function mpGet(token,path){
 const r=await fetch(MP_API+path,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
 if(r.status===401||r.status===403){const e=new Error('O Mercado Pago recusou o token. Gere um novo Access Token de produção e cole-o de novo.');e.expose=true;throw e}
 if(!r.ok)throw Error('Mercado Pago HTTP '+r.status);
 return r.json();
}
const methods={credit_card:'Crédito',debit_card:'Débito',prepaid_card:'Pré-pago',account_money:'Saldo Mercado Pago',ticket:'Boleto',bank_transfer:'Pix',atm:'Lotérica'};
const toCents=v=>Number.isFinite(Number(v))?Math.round(Number(v)*100):0;
function mpPayment(r,zone){
 const amount=toCents(r.transaction_amount), refunded=toCents(r.transaction_amount_refunded);
 const fees=(r.fee_details||[]).filter(f=>f.fee_payer!=='payer').reduce((v,f)=>v+toCents(f.amount),0);
 const netValue=r.transaction_details?.net_received_amount, net=Number(netValue)>0?toCents(netValue):Math.max(0,amount-fees);
 const at=local(zone,new Date(r.date_approved||r.date_created)), release=r.money_release_date?local(zone,new Date(r.money_release_date)).day:at.day;
 return {id:'mp'+r.id,day:at.day,time:at.time,amount,fee:Math.max(0,amount-net),net,refunded,method:r.payment_method_id==='pix'?'Pix':methods[r.payment_type_id]||String(r.payment_type_id||'Outro'),installments:Number(r.installments)||1,status:String(r.status),releaseDay:release,description:String(r.description||'').slice(0,100)};
}
const counted=new Set(['approved','refunded','charged_back','in_mediation']);
// Links each new receipt to the booking it most likely paid: same day, started before the payment,
// closest amount, then closest time. A confirmed booking that was paid is marked as done.
function matchPayments(s){
 const linked=new Set(s.payments.map(p=>p.appointment).filter(Boolean));
 for(const pay of [...s.payments].sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time))){
  if(pay.appointment!==undefined||pay.status!=='approved')continue;
  const candidates=s.appointments.filter(a=>a.day===pay.day&&(a.status==='Concluído'||a.status==='Confirmado')&&Number.isInteger(a.price)&&!linked.has(a.id)&&minute(a.time)<=minute(pay.time)+30&&pay.amount>=a.price*.5&&pay.amount<=a.price*2+5000);
  if(!candidates.length)continue;
  const end=a=>minute(a.time)+a.minutes;
  const best=candidates.sort((a,b)=>Math.abs(pay.amount-a.price)-Math.abs(pay.amount-b.price)||Math.abs(minute(pay.time)-end(a))-Math.abs(minute(pay.time)-end(b)))[0];
  pay.appointment=best.id;linked.add(best.id);
  if(best.status==='Confirmado')best.status='Concluído';
 }
}
// Reads the receipts since the last sync (minus a margin, to catch refunds) and saves them.
async function mpSync(env,force){
 const s0=loadState(await env.store.read()), mp=s0.mercadopago;
 if(!mp?.token)return {synced:false};
 if(!force&&(Date.now()-(mp.lastSync||0)<MP_SYNC_EVERY||Date.now()-mpTried<60000))return {synced:false};
 mpTried=Date.now();
 const since=new Date(mp.lastSync?mp.lastSync-10*86400000:Date.now()-MP_FIRST_DAYS*86400000).toISOString(), until=new Date().toISOString();
 let found=[], error='';
 try{
  for(let offset=0;offset<5000;offset+=100){
   const page=await mpGet(mp.token,'/v1/payments/search?sort=date_created&criteria=asc&range=date_created&begin_date='+encodeURIComponent(since)+'&end_date='+encodeURIComponent(until)+'&limit=100&offset='+offset);
   const results=page.results||[];
   found.push(...results.filter(r=>counted.has(r.status)).map(r=>mpPayment(r,s0.zone)));
   if(results.length<100||offset+100>=(page.paging?.total??0))break;
  }
 }catch(e){error=e.expose?e.message:'Não foi possível falar com o Mercado Pago agora. Tentaremos de novo em alguns minutos.';console.error('Mercado Pago sync failed:',e.message)}
 const result=await env.store.update(raw=>{
  const s=loadState(raw);
  if(!s.mercadopago||s.mercadopago.token!==mp.token)return {state:s,result:{synced:false}};
  let added=0;
  for(const pay of found){
   const existing=s.payments.find(x=>x.id===pay.id);
   if(existing)Object.assign(existing,pay);else{s.payments.push(pay);added++}
  }
  matchPayments(s);
  s.mercadopago={...s.mercadopago,syncError:error,...(error?{}:{lastSync:Date.now()})};
  return {state:s,result:{synced:!error,added,error}};
 });
 if(!error)console.log('Mercado Pago: sincronizado ('+found.length+' recebimento(s) lido(s), '+(result.added||0)+' novo(s)).');
 if(error&&force)fail(error);
 return result;
}
async function mpConnect(env,value){
 const tokenValue=String(value||'').trim();
 if(!tokenValue){
  await env.store.update(raw=>{const s=loadState(raw);delete s.mercadopago;return {state:s}});
  return {connected:false};
 }
 if(!/^APP_USR-[A-Za-z0-9-]{20,250}$/.test(tokenValue))fail('Cole o Access Token de produção completo (começa com APP_USR-).');
 let user;
 try{user=await mpGet(tokenValue,'/users/me')}catch(e){console.error('Mercado Pago: conexão recusada ('+e.message+').');throw e}
 console.log('Mercado Pago: conta conectada ('+String(user.nickname||user.id||'').slice(0,40)+').');
 await env.store.update(raw=>{const s=loadState(raw);s.mercadopago={token:tokenValue,user:String(user.nickname||user.email||user.id||'').slice(0,80),connectedAt:Date.now(),lastSync:0,syncError:''};return {state:s}});
 mpTried=0;
 return {connected:true,...await mpSync(env,true)};
}

// Booking limits per connection, kept in memory for one hour.
const MAX_ATTEMPTS_PER_HOUR=10, MAX_BOOKINGS_PER_HOUR=3, attempts=new Map();
function attemptsFor(ip){
 const now=Date.now();
 if(attempts.size>5000)for(const [k,v] of attempts)if(now-v.since>3600000)attempts.delete(k);
 let entry=attempts.get(ip);
 if(!entry||now-entry.since>3600000){entry={since:now,attempts:0,created:0};attempts.set(ip,entry)}
 return entry;
}
// Hostinger's proxy appends the visitor's address as the last X-Forwarded-For entry; earlier entries can be forged.
function clientIp(req){
 const forwarded=(req.headers.get('x-forwarded-for')||'').split(',').map(x=>x.trim()).filter(Boolean);
 return forwarded.at(-1)||req.headers.get('x-real-ip')||'local';
}
// Cloudflare Turnstile, enabled when TURNSTILE_SECRET is set. If Cloudflare is unreachable the booking goes
// through (the other limits still apply) rather than locking every client out.
async function humanCheck(env,response,ip){
 if(!env.TURNSTILE_SECRET)return true;
 if(typeof response!=='string'||!response||response.length>2048)return false;
 try{
  const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response,remoteip:ip}),signal:AbortSignal.timeout(8000)});
  return (await r.json()).success===true;
 }catch(e){console.error('Turnstile indisponível:',e.message);return true}
}

export default {async fetch(req,env){
 const url=new URL(req.url), path=url.pathname;
 if(path==='/instagram'&&req.method==='GET')return instagramFeed(env);
 const admin=await owner(req,env);
 const cookieFlags='; Path=/; HttpOnly; SameSite=Strict'+(url.protocol==='https:'?'; Secure':'');
 if(path==='/login'&&req.method==='POST'){
  if(req.headers.get('origin')!==url.origin)return json({error:'Origem inválida.'},403);
  const fields=await req.formData();
  if(!env.ADMIN_PASSWORD||!env.SESSION_SECRET||fields.get('user')!==(env.ADMIN_USER||'Rafahair23')||!same(String(fields.get('password')||''),env.ADMIN_PASSWORD)){
   return new Response(loginPage.replace('<form','<p role="alert">Usuário ou senha incorretos.</p><form'),{status:401,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  }
  const payload=(Date.now()+28800000)+'-'+token();
  return new Response(null,{status:303,headers:{Location:'/admin','Set-Cookie':'hair_admin='+payload+'.'+await signature(env.SESSION_SECRET,payload)+cookieFlags+'; Max-Age=28800'}});
 }
 if(path==='/logout'&&req.method==='POST'&&req.headers.get('origin')===url.origin){
  return new Response(null,{status:303,headers:{Location:'/admin','Set-Cookie':'hair_admin='+cookieFlags+'; Max-Age=0'}});
 }
 if(req.method==='GET'){
  if(path==='/admin'&&!admin)return new Response(loginPage,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  if(path==='/'||path==='/admin'){
   let page=html;
   try{page=renderPage(loadState(await env.store.read()).content)}catch(error){console.error('Página inicial sem conteúdo personalizado:',error)}
   return new Response(page,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
  }
  if(path.startsWith('/catalog/')&&Object.hasOwn(catalog,path.slice(9)))return new Response(Uint8Array.from(atob(catalog[path.slice(9)]),c=>c.charCodeAt(0)),{headers:{'Content-Type':path.endsWith('.png')?'image/png':'image/jpeg','Cache-Control':'public,max-age=86400'}});
  if(/^\/img\/[a-f0-9-]{36}$/.test(path)){
   const image=await env.store.image(path.slice(5)).catch(()=>null);
   if(!image)return json({error:'Imagem indisponível.'},404);
   return new Response(image.data,{headers:{'Content-Type':image.mime,'Cache-Control':'public,max-age=31536000,immutable'}});
  }
  if(path==='/app.js')return new Response(script,{headers:{'Content-Type':'text/javascript; charset=utf-8'}});
  if(path==='/capa.jpg'&&cover)return new Response(Uint8Array.from(atob(cover),x=>x.charCodeAt(0)),{headers:{'Content-Type':cover.startsWith('iVBOR')?'image/png':'image/jpeg','Cache-Control':'public,max-age=3600'}});
 }
 if(path!=='/api')return json({error:'Página indisponível.'},404);
 if(req.method==='POST'&&req.headers.get('origin')!==url.origin)return json({error:'Origem inválida.'},403);
 const privateView=url.searchParams.has('admin');
 if(privateView&&!admin)return json({error:'Acesso restrito.'},403);
 try{
  if(req.method==='GET'){
   const s=loadState(await env.store.read());
   if(privateView){const {instagram,mercadopago,...rest}=s, ig=igToken(s,env);return json({...rest,instagramFeed:ig?{source:ig.source,expiresAt:ig.expiresAt||null}:null,mercadopago:mercadopago?{user:mercadopago.user,connectedAt:mercadopago.connectedAt,lastSync:mercadopago.lastSync||0,syncError:mercadopago.syncError||''}:null})}
   if(url.searchParams.has('month'))return json(availability(s,url.searchParams.get('month'),url.searchParams.get('service')));
   if(url.searchParams.has('day'))return json(options(s,url.searchParams.get('day'),url.searchParams.get('service')));
   const today=local(s.zone).day;
   return json({instagramPosts:s.instagramPosts,zone:s.zone,today,lastDay:lastDay(today),whatsapp:s.whatsapp||'',holdMinutes:HOLD_MINUTES,turnstileSiteKey:env.TURNSTILE_SECRET&&env.TURNSTILE_SITE_KEY||'',services:s.services,cards:s.cards.filter(c=>c.published),photos:s.photos.filter(x=>x.published),content:s.content});
  }
  if(req.method!=='POST')return json({error:'Método inválido.'},405);
  const raw=await req.text();if(raw.length>900000)return json({error:'Arquivo muito grande.'},413);
  const p=JSON.parse(raw);
  if(p.action!=='book'&&!admin)return json({error:'Acesso restrito.'},403);
  if(p.action==='mp-token')return json({ok:true,result:await mpConnect(env,p.token)});
  if(p.action==='mp-sync')return json({ok:true,result:await mpSync(env,p.force===true)});
  let limit;
  if(p.action==='book'){
   // Hidden field that people never see: only bots fill it in.
   if(p.website)return json({error:'Não foi possível concluir o agendamento.'},409);
   const ip=clientIp(req);limit=attemptsFor(ip);
   if(limit.attempts>=MAX_ATTEMPTS_PER_HOUR||limit.created>=MAX_BOOKINGS_PER_HOUR)return json({error:'Muitas tentativas seguidas. Tente novamente mais tarde ou fale com o salão pelo WhatsApp.'},429);
   limit.attempts++;
   if(!await humanCheck(env,p['cf-turnstile-response'],ip))return json({error:'Confirme que você não é um robô e tente de novo.'},409);
  }
  // The store validates and saves inside one locked transaction, so two bookings can never take the same time.
  const result=await env.store.update(raw=>{const s=loadState(raw);return {state:s,result:mutate(s,p,admin)}});
  if(limit)limit.created++;
  return json({ok:true,result});
 }catch(e){
  if(e.expose)return json({error:e.message},409);
  console.error(e);return json({error:'Serviço temporariamente indisponível.'},503);
 }
}};
export {loadState as normalizeState};


