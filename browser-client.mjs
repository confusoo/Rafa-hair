const q=(s,p=document)=>p.querySelector(s), id=s=>document.getElementById(s);
const element=(tag,value,cls)=>{const e=document.createElement(tag);if(value)e.textContent=value;if(cls)e.className=cls;return e};
const button=(label,fn)=>{const b=element('button',label,'alt');b.type='button';b.onclick=fn;return b};
const reserve=id('reserve'), admin=location.pathname==='/admin';
const status=(msg,form)=>{(form?.querySelector('output')??id('message')).textContent=msg};
async function api(query='',payload){
 const r=await fetch('/api'+query,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{});
 const data=await r.json();if(!r.ok)throw Error(data.error);return data;
}
const post=p=>api('',p);
function fill(select,array,placeholder){
 const old=select.value;
 select.replaceChildren(...(placeholder?[new Option(placeholder,'')]:[]),...array.map(x=>new Option(x.title,x.id)));
 if([...select.options].some(x=>x.value===old))select.value=old;
}
// Public booking calendar: only days with free slots can be picked, then only free times are shown.
const booking={today:'',last:'',month:'',avail:{},whatsapp:''};
let monthToken=0, slotToken=0;
const monthOf=day=>day.slice(0,7);
const longDay=day=>new Date(day+'T12:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC',weekday:'long',day:'2-digit',month:'2-digit'});
const waLink=(number,text)=>'https://wa.me/'+number.replace(/\D/g,'')+'?text='+encodeURIComponent(text);
const hint=msg=>{id('pick-hint').textContent=msg};
function clearSlots(){slotToken++;reserve.elements.time.value='';id('slot-box').hidden=true;id('slots').replaceChildren();updateSummary()}
const motion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
// Live recap of the choice so far, shown beside (desktop) or above (phone) the form.
function updateSummary(){
 const {service,day,time}=reserve.elements, option=service.selectedOptions[0], summary=id('summary');
 if(!summary)return;
 const label=option?.value?option.text.split(' · ')[0]:'';
 id('summary-text').textContent=!label?'Escolha um serviço para começar':label+' · '+(day.value?longDay(day.value)+' · '+(time.value||'escolha o horário'):'escolha o dia');
 summary.classList.toggle('ready',Boolean(label&&day.value&&time.value));
}
function drawPublicMonth(){
 const month=booking.month;if(!month)return;
 const label=monthLabel(month);id('pub-month').textContent=label[0].toUpperCase()+label.slice(1);
 const grid=id('pub-dates'), start=new Date(month+'-01T12:00Z');
 grid.replaceChildren(...['D','S','T','Q','Q','S','S'].map(x=>{const e=element('span',x);e.setAttribute('aria-hidden','true');return e}));
 for(let i=0;i<start.getUTCDay();i++)grid.append(element('span'));
 for(const d=new Date(start);d.toISOString().startsWith(month);d.setUTCDate(d.getUTCDate()+1)){
  const day=d.toISOString().slice(0,10), free=booking.avail[day], b=button(String(d.getUTCDate()),()=>selectDay(day,true));
  b.disabled=!free;
  b.setAttribute('aria-label',d.toLocaleDateString('pt-BR',{timeZone:'UTC',dateStyle:'full'})+(free?', '+free+(free>1?' horários livres':' horário livre'):', indisponível'));
  b.setAttribute('aria-pressed',String(day===reserve.elements.day.value));
  if(free)b.classList.add('free');
  if(day===booking.today)b.classList.add('today');
  grid.append(b);
 }
 id('pub-prev').disabled=month<=monthOf(booking.today);
 id('pub-next').disabled=month>=monthOf(booking.last);
}
async function loadMonth(month,findFirst=false){
 const service=reserve.elements.service.value, token=++monthToken;
 booking.month=month;booking.avail={};reserve.elements.day.value='';clearSlots();drawPublicMonth();
 id('pick').disabled=id('pick').hidden=!service;
 if(!service){hint('Escolha um serviço para ver os dias disponíveis.');return}
 hint('Carregando dias disponíveis…');
 try{
  let avail=await api('?'+new URLSearchParams({month,service}));
  // When a service is chosen, jump to the first month that still has free slots.
  while(findFirst&&!Object.keys(avail).length&&month<monthOf(booking.last)){
   if(token!==monthToken)return;
   month=shiftMonth(month,1);avail=await api('?'+new URLSearchParams({month,service}));
  }
  if(token!==monthToken)return;
  booking.month=month;booking.avail=avail;drawPublicMonth();
  const days=Object.keys(avail).sort();
  if(!days.length){hint(findFirst?'Não há horários livres nos próximos meses. Fale com o salão.':'Nenhum dia livre neste mês. Veja o próximo.');return}
  hint('');
  if(findFirst)await selectDay(days[0]);
 }catch(e){if(token===monthToken)hint(e.message)}
}
async function selectDay(day,byUser=false){
 clearSlots();reserve.elements.day.value=day;drawPublicMonth();updateSummary();
 const service=reserve.elements.service.value, token=slotToken, box=id('slots');
 id('slot-box').hidden=false;
 id('slot-title').textContent='Horários · '+new Date(day+'T12:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'});
 box.replaceChildren(element('p','Carregando horários…','muted'));
 try{
  const list=await api('?'+new URLSearchParams({day,service}));
  if(token!==slotToken)return;
  if(!list.length){delete booking.avail[day];drawPublicMonth();box.replaceChildren(element('p','Este dia acabou de lotar. Escolha outro dia.','muted'));return}
  const pick=time=>{reserve.elements.time.value=time;for(const b of box.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.textContent===time));updateSummary();if(innerWidth<=720)reserve.elements.name.scrollIntoView({block:'center',behavior:motion()})};
  box.replaceChildren(...[['Manhã',t=>t<'12:00'],['Tarde',t=>t>='12:00'&&t<'18:00'],['Noite',t=>t>='18:00']].flatMap(([label,test])=>{
   const times=list.filter(test);if(!times.length)return [];
   const group=element('div',null,'slot-group'), row=element('div',null,'slot-list');
   row.setAttribute('role','group');row.setAttribute('aria-label',label);
   row.append(...times.map(t=>{const b=button(t,()=>pick(t));b.setAttribute('aria-pressed','false');return b}));
   group.append(element('span',label),row);return [group];
  }));
  // On phones, bring the times into view after tapping a day.
  if(byUser&&innerWidth<=720)id('slot-box').scrollIntoView({block:'nearest',behavior:motion()});
 }catch(e){if(token===slotToken)box.replaceChildren(element('p',e.message,'muted'))}
}
function choose(service){if(service)reserve.elements.service.value=service;loadMonth(monthOf(booking.today),true);location.hash='agendar'}
function ical(a){
 const wall=new Date(a.day+'T'+a.time+':00Z'), end=new Date(wall.getTime()+a.minutes*60000);
 const stamp=d=>d.toISOString().replace(/[-:]/g,'').slice(0,15);
 const label=a.title.replace(/[\\;,\r\n]/g,' ');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Hair Rafa//Agenda//PT-BR','BEGIN:VEVENT','UID:'+a.id+'@hairrafa','DTSTAMP:'+stamp(new Date())+'Z','DTSTART;TZID='+a.zone+':'+stamp(wall),'DTEND;TZID='+a.zone+':'+stamp(end),'SUMMARY:Hair Rafa - '+label,'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
function bind(form,fn){
 form.onsubmit=async e=>{e.preventDefault();const submit=q('button',form);submit.disabled=true;
 try{await fn(Object.fromEntries(new FormData(form)))}catch(error){status(error.message,form)}finally{submit.disabled=false}};
}
function photoCard(photo){const c=element('article',null,'card'), image=element('img');image.src=photo.image;image.alt=photo.alt;image.loading='lazy';c.append(image,element('h3',photo.title));return c}
const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const cents=value=>Math.round(Number(value)*100);
function priceField(value){
 const label=element('label','Preço (R$)'),input=element('input');input.name='price';input.type='number';input.step='.01';input.min=0;input.required=true;input.value=(value/100).toFixed(2);label.append(input);return label;
}
const PALETTE=['#68465d','#9a6b85','#7f9a7a','#d9a27a','#5a7d8a','#c99aa8','#b8b0c7','#e0c097'];
const svgEl=(tag,attrs={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e};
const monthLabel=(m,opts={month:'long',year:'numeric'})=>new Date(m+'-15T12:00Z').toLocaleDateString('pt-BR',{timeZone:'UTC',...opts});
const shiftMonth=(m,step)=>{const d=new Date(m+'-15T12:00Z');d.setUTCMonth(d.getUTCMonth()+step);return d.toISOString().slice(0,7)};
const percent=(part,whole)=>whole?Math.round(part/whole*100)+'%':'—';
function donut(entries,total){
 const size=170,r=62,cx=size/2,cy=size/2,svg=svgEl('svg',{viewBox:'0 0 '+size+' '+size,class:'donut',role:'img','aria-label':'Gráfico de receita por categoria'});
 if(entries.length===1){svg.append(svgEl('circle',{cx,cy,r,fill:'none',stroke:PALETTE[0],'stroke-width':30}))}
 else{
  let angle=-Math.PI/2;
  entries.forEach(([,value],i)=>{
   const sweep=value/total*Math.PI*2,end=angle+sweep,large=sweep>Math.PI?1:0;
   const x1=cx+r*Math.cos(angle),y1=cy+r*Math.sin(angle),x2=cx+r*Math.cos(end),y2=cy+r*Math.sin(end);
   svg.append(svgEl('path',{d:'M'+x1+' '+y1+' A'+r+' '+r+' 0 '+large+' 1 '+x2+' '+y2,fill:'none',stroke:PALETTE[i%PALETTE.length],'stroke-width':30,'stroke-linecap':'butt'}));
   angle=end;
  });
 }
 const label=svgEl('text',{x:cx,y:cy-4,'text-anchor':'middle','font-size':11,fill:'#62545f'});label.textContent='Total';
 const value=svgEl('text',{x:cx,y:cy+16,'text-anchor':'middle','font-size':15,'font-weight':600,fill:'#392f37'});value.textContent=money(total);
 svg.append(label,value);return svg;
}
function trendChart(months,series){
 const w=640,h=220,pad={l:54,r:12,t:12,b:30},iw=w-pad.l-pad.r,ih=h-pad.t-pad.b;
 const peak=Math.max(1,...months.flatMap(m=>[series.revenue.get(m)||0,series.expenses.get(m)||0]));
 const step=Math.pow(10,Math.floor(Math.log10(peak)))/2,top=Math.ceil(peak/step)*step;
 const svg=svgEl('svg',{viewBox:'0 0 '+w+' '+h,class:'chart',role:'img','aria-label':'Receita e despesas por mês'});
 for(let i=0;i<=4;i++){const y=pad.t+ih-ih*i/4;svg.append(svgEl('line',{x1:pad.l,x2:w-pad.r,y1:y,y2:y,stroke:'#e6dbe1'}));const t=svgEl('text',{x:pad.l-8,y:y+4,'text-anchor':'end'});t.textContent=money(top*i/4).replace(/,00$/,'');svg.append(t)}
 const slot=iw/months.length,bar=Math.min(26,slot*.3);
 months.forEach((m,i)=>{
  const x=pad.l+slot*i+slot/2;
  for(const [key,color,offset] of [['revenue','#68465d',-bar-2],['expenses','#d9a27a',2]]){
   const v=series[key].get(m)||0,bh=ih*v/top;
   const rect=svgEl('rect',{x:x+offset,y:pad.t+ih-bh,width:bar,height:bh,rx:5,fill:color});
   const title=svgEl('title');title.textContent=monthLabel(m)+' · '+(key==='revenue'?'Receita ':'Despesas ')+money(v);rect.append(title);svg.append(rect);
  }
  const t=svgEl('text',{x,y:h-8,'text-anchor':'middle'});t.textContent=monthLabel(m,{month:'short'}).replace('.','');svg.append(t);
 });
 return svg;
}
function kpi(label,value,accent,note,direction){
 const tile=element('article',null,'kpi');tile.style.setProperty('--accent',accent);
 tile.append(element('span',label),element('strong',money(value)));
 if(note)tile.append(element('small',note,direction));
 return tile;
}
function drawFinance(s){
 const select=id('period'),previous=select.value||'all';
 const months=[...new Set([...s.appointments,...s.expenses].map(x=>x.day.slice(0,7)))].sort().reverse();
 fill(select,[{id:'all',title:'Todo o período'},...months.map(m=>({id:m,title:monthLabel(m)}))]);
 select.value=months.includes(previous)?previous:'all';
 const sum=(list,key)=>list.reduce((v,x)=>v+(x[key]??0),0);
 const completedIn=m=>s.appointments.filter(a=>a.status==='Concluído'&&(m==='all'||a.day.startsWith(m)));
 const expensesIn=m=>s.expenses.filter(e=>m==='all'||e.day.startsWith(m));
 function render(){
  const period=select.value,completed=completedIn(period),expenses=expensesIn(period);
  const revenue=sum(completed,'price'),cost=sum(expenses,'amount'),net=revenue-cost;
  const projected=sum(s.appointments.filter(a=>a.status==='Confirmado'&&(period==='all'||a.day.startsWith(period))),'price');
  id('fin-subtitle').textContent=(period==='all'?'Todo o período':monthLabel(period))+' · '+completed.length+' atendimento(s) concluído(s)';
  const compare=(current,before)=>{
   if(period==='all')return [];
   if(!before)return [current?'Sem base no mês anterior':'Nada registrado','']; 
   const delta=Math.round((current-before)/before*100);
   return [(delta>=0?'▲ ':'▼ ')+Math.abs(delta)+'% vs. '+monthLabel(shiftMonth(period,-1),{month:'short'}),delta>=0?'up':'down'];
  };
  const prevMonth=period==='all'?null:shiftMonth(period,-1);
  const prevRevenue=prevMonth?sum(completedIn(prevMonth),'price'):0,prevCost=prevMonth?sum(expensesIn(prevMonth),'amount'):0;
  const [revNote,revDir]=compare(revenue,prevRevenue);
  const [costNote,costDir]=compare(cost,prevCost);
  id('totals').replaceChildren(
   kpi('Receita',revenue,'#68465d',revNote,revDir),
   kpi('Despesas',cost,'#d9a27a',costNote,costDir==='up'?'down':costDir==='down'?'up':''),
   kpi('Lucro líquido',net,net>=0?'#7f9a7a':'#b4433a',revenue?'Margem de '+percent(net,revenue):'',net>=0?'up':'down'),
   kpi('A receber',projected,'#5a7d8a','Agenda confirmada')
  );
  const peak=Math.max(revenue,cost,1);
  const pnl=element('div',null,'pnl');
  for(const [label,value,color] of [['Receita',revenue,'#68465d'],['Despesas',cost,'#d9a27a']]){
   const row=element('div',null,'pnl-row'),bar=element('div',null,'bar'),fillBar=element('i');
   fillBar.style.width=(value/peak*100)+'%';fillBar.style.setProperty('--accent',color);bar.append(fillBar);
   row.append(element('span',label),bar,element('strong',money(value)));pnl.append(row);
  }
  const netRow=element('div',null,'pnl-net'),netValue=element('strong',money(net));netValue.style.color=net>=0?'#2f7a4b':'#b4433a';
  netRow.append(element('span','Lucro líquido'),netValue);pnl.append(netRow);
  id('pnl').replaceChildren(pnl);
  id('pnl-note').textContent=revenue?percent(cost,revenue)+' da receita vai para despesas':'';
  const categories=new Map();
  for(const a of completed.filter(a=>Number.isInteger(a.price))){const key=a.category||a.title;categories.set(key,(categories.get(key)||0)+a.price)}
  const entries=[...categories].sort((a,b)=>b[1]-a[1]);
  if(entries.length){
   const wrap=element('div',null,'donut-wrap'),legend=element('ul',null,'legend');
   legend.append(...entries.map(([name,value],i)=>{const li=element('li'),dot=element('i');dot.style.setProperty('--c',PALETTE[i%PALETTE.length]);const label=element('span',name);label.append(element('small',percent(value,revenue)));li.append(dot,label,element('strong',money(value)));return li}));
   wrap.append(donut(entries,revenue),legend);id('breakdown').replaceChildren(wrap);
  }else id('breakdown').replaceChildren(element('p','Nenhum atendimento concluído com preço neste período.','empty'));
  const last=period==='all'?(months[0]||new Date().toISOString().slice(0,7)):period;
  const range=Array.from({length:6},(_,i)=>shiftMonth(last,i-5));
  const series={revenue:new Map(),expenses:new Map()};
  for(const a of s.appointments)if(a.status==='Concluído')series.revenue.set(a.day.slice(0,7),(series.revenue.get(a.day.slice(0,7))||0)+(a.price??0));
  for(const e of s.expenses)series.expenses.set(e.day.slice(0,7),(series.expenses.get(e.day.slice(0,7))||0)+e.amount);
  const chartLegend=element('div',null,'chart-legend');
  for(const [label,color] of [['Receita','#68465d'],['Despesas','#d9a27a']]){const item=element('span',label),dot=element('i');dot.style.background=color;item.prepend(dot);chartLegend.append(item)}
  id('trend').replaceChildren(trendChart(range,series),chartLegend);
  const missing=completed.filter(a=>a.price==null).length;
  id('legacy').textContent=missing?missing+' atendimento(s) antigo(s) sem preço registrado.':'';
  id('expense-total').textContent=expenses.length?money(cost):'';
  if(expenses.length){
   const table=element('table',null,'table'),head=element('thead'),headRow=element('tr'),body=element('tbody');
   for(const [label,cls] of [['Data',''],['Descrição',''],['Valor','num'],['','']])headRow.append(element('th',label,cls));head.append(headRow);
   body.append(...[...expenses].sort((a,b)=>b.day.localeCompare(a.day)).map(e=>{
    const row=element('tr'),actions=element('td');
    actions.append(button('Excluir',()=>{if(confirm('Excluir esta despesa?'))change({action:'remove-expense',id:e.id})}));
    row.append(element('td',fmt(e.day),'muted'),element('td',e.title),element('td',money(e.amount),'num'),actions);return row;
   }));
   table.append(head,body);id('expenses').replaceChildren(table);
  }else id('expenses').replaceChildren(element('p','Nenhuma despesa neste período.','empty'));
 }
 select.onchange=render;render();
}


function syncCutCarousel(){
 const track=id('cuts'),cards=[...track.children],prev=id('cut-prev'),next=id('cut-next');
 const start=cards[0]?.offsetLeft??0;
 const offsets=cards.map(card=>card.offsetLeft-start);
 const max=Math.max(0,track.scrollWidth-track.clientWidth);
 const stops=[...new Set(offsets.map(offset=>Math.min(offset,max)))];
 id('cut-controls').hidden=stops.length<2;
 const at=stops.reduce((best,offset,i)=>Math.abs(offset-track.scrollLeft)<Math.abs(stops[best]-track.scrollLeft)?i:best,0);
 const position=(at+1)+' / '+stops.length;
 if(id('cut-position').textContent!==position)id('cut-position').textContent=position;
 const motion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
 const goTo=i=>track.scrollTo({left:stops[i],behavior:motion()});
 const dots=id('cut-dots');
 if(dots.children.length!==stops.length)dots.replaceChildren(...stops.map((_,i)=>{const b=element('button');b.type='button';b.setAttribute('aria-label','Ir para o grupo '+(i+1)+' de '+stops.length);return b}));
 [...dots.children].forEach((b,i)=>{b.setAttribute('aria-current',String(i===at));b.onclick=()=>goTo(i)});
 prev.onclick=()=>goTo((at-1+stops.length)%stops.length);
 next.onclick=()=>goTo((at+1)%stops.length);
}
function publicView(s){
 drawInstagram(s.instagramPosts||[]);
 id('zone').textContent=s.zone;
 const categories=[...new Set(s.cards.map(c=>c.category))];
 function show(category){
  id('cuts').replaceChildren(...s.cards.filter(c=>!category||c.category===category).map(c=>{
   const tile=element('article',null,'card cut');
   if(c.image||c.sample){const img=element('img');img.src=c.image||c.sample;img.alt=c.image?(c.alt||c.title):'Imagem ilustrativa · '+c.title;img.loading='lazy';tile.append(img)}
   tile.append(element('span',c.category+' · '+c.minutes+' min · '+money(c.price),'cut-category'),element('h3',c.title),element('p',c.description));
   if(c.service){const row=element('div',null,'row');row.append(button('Agendar este corte',()=>choose('cut:'+c.id)));tile.append(row)}
   return tile;
  }));
  id('cuts').scrollTo({left:0,behavior:'instant'});
  requestAnimationFrame(syncCutCarousel);
  [...id('cut-filters').children].forEach((b,i)=>b.setAttribute('aria-pressed',String((['',...categories][i])===category)));
 }
 id('cut-filters').replaceChildren(button('Todos',()=>show('')),...categories.map(c=>button(c,()=>show(c))));show('');
 fill(reserve.elements.service,[...s.cards.filter(c=>c.service).map(c=>({id:'cut:'+c.id,title:c.title+' · '+c.minutes+' min · '+money(c.price)})),...s.services.map(v=>({...v,title:v.title+' · '+money(v.price)}))],'Escolha um serviço');
 Object.assign(booking,{today:s.today,last:s.lastDay,whatsapp:s.whatsapp||''});
 if(s.turnstileSiteKey&&!window.turnstile){
  // Cloudflare Turnstile: usually invisible; it only asks for a click when it suspects a bot.
  window.onTurnstileLoad=()=>{booking.turnstile=window.turnstile.render('#turnstile',{sitekey:s.turnstileSiteKey,language:'pt-br'})};
  const tag=element('script');tag.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad';tag.async=true;document.head.append(tag);
 }
 if(reserve.elements.service.value)loadMonth(monthOf(s.today),true);else{booking.month=monthOf(s.today);drawPublicMonth()}
 id('services').replaceChildren(...s.services.map(svc=>{
 const c=element('article',null,'card');if(svc.sample){const img=element('img');img.src=svc.sample;img.alt='Ilustração de '+svc.title;img.loading='lazy';c.append(img)}c.append(element('h3',svc.title),element('p',svc.minutes+' min · '+money(svc.price)),button('Agendar',()=>choose(svc.id)));return c}));
 id('trabalhos').hidden=!s.photos.length;
 if(!s.photos.length){const more=q('.hero .btn.alt');more.href='#cortes';more.textContent='Ver cortes';q('a[href="/#trabalhos"]').hidden=true}
 id('gallery').replaceChildren(...(s.photos.length?s.photos.map(photo=>{
 const c=photoCard(photo);c.append(button('Ver trabalho',()=>{
 const detail=photoCard(photo);
 if(photo.service)detail.append(button('Agendar este serviço',()=>{id('detail').close();choose(photo.service)}));
 id('detailbody').replaceChildren(detail);id('detail').showModal();
 }));return c}):[element('p','Em breve, trabalhos selecionados pela Rafa.')]));
 if(s.photos.length){id('hero').src=s.photos[0].image;id('hero').alt=s.photos[0].alt}
 updateSummary();revealIn('#services .card,#gallery .card');
}
// Sections ease in as they reach the screen; skipped entirely when the visitor prefers less motion.
// Position-based so nothing stays hidden after fast scrolls or jumps to #agendar: anything that has
// reached the lower part of the screen, or is already above it, is shown.
const revealer=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let revealPending=false;
function revealVisible(){
 revealPending=false;
 for(const el of document.querySelectorAll('.reveal:not(.in)'))if(el.getBoundingClientRect().top<innerHeight*.92)el.classList.add('in');
}
const queueReveal=()=>{if(!revealPending){revealPending=true;requestAnimationFrame(revealVisible)}};
function revealIn(selector){if(!revealer)return;for(const el of document.querySelectorAll(selector))el.classList.add('reveal');queueReveal()}
function enhancePublicPage(){
 if(revealer)document.documentElement.classList.add('js');
 const header=q('header'), quick=id('quickbook');
 const onScroll=()=>{header.classList.toggle('scrolled',scrollY>12);if(revealer)queueReveal()};
 addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',queueReveal,{passive:true});onScroll();
 // Floating "Agendar" bar on phones, hidden while the hero, the booking form or the footer is on screen.
 if('IntersectionObserver' in window){
  quick.hidden=false;const visible=new Set();
  const watch=new IntersectionObserver(entries=>{for(const e of entries)visible[e.isIntersecting?'add':'delete'](e.target);quick.classList.toggle('away',visible.size>0)});
  for(const el of [q('.hero'),id('agendar'),q('footer')])watch.observe(el);
 }
 revealIn('#publico section>.eyebrow,#publico section>h2,#publico .lede,.booking-side,#reserve,.ig-title');
}
async function change(p){try{await post(p);await refresh();status('Alteração salva.')}catch(e){status(e.message)}}
async function shrink(file){
 const img=new Image(), url=URL.createObjectURL(file);
 try{img.src=url;await img.decode();const canvas=document.createElement('canvas'),scale=Math.min(1,1000/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const quality of [.84,.65,.45,.28]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=150000)return data}throw Error('Use uma foto menor.')}finally{URL.revokeObjectURL(url)}
}
const fmt=day=>day.split('-').reverse().join('/');
function cardForm(card,services,photos){
 const form=element('form',null,'card');
 form.append(element('h3',card?.title||'Novo card'));
 for(const [key,label,max] of [['title','Nome do corte',100],['category','Categoria',60],['description','Descrição',400],['alt','Descrição da foto',160]]){
  const field=element('label',label),input=element(key==='description'?'textarea':'input');
  input.name=key;input.maxLength=max;input.value=card?.[key]||'';input.required=key!=='alt';field.append(input);form.append(field);
 }
 const durationLabel=element('label','Duração do corte (minutos)'),duration=element('input');
 duration.type='number';duration.name='minutes';duration.min='5';duration.max='480';duration.required=true;duration.value=card?.minutes??60;
 durationLabel.append(duration);form.append(durationLabel,priceField(card?.price??0));
 const serviceLabel=element('label','Serviço vinculado'), service=element('select');service.name='service';fill(service,services,'Sem serviço');service.value=card?.service||'';serviceLabel.append(service);form.append(serviceLabel);
 const libraryLabel=element('label','Usar foto da galeria'), library=element('select');library.name='library';fill(library,photos,'Manter a foto atual');libraryLabel.append(library);form.append(libraryLabel);
 const fileLabel=element('label','Enviar nova foto'),file=element('input');file.name='file';file.type='file';file.accept='image/*';fileLabel.append(file);form.append(fileLabel);
 if(card?.image||card?.sample){const img=element('img');img.src=card.image||card.sample;img.alt=card.alt||card.title;form.append(img)}
 for(const [key,label,checked] of [['published','Exibir na página inicial',card?.published??true],['removeImage','Remover foto atual',false]]){
  if(key==='removeImage'&&!card?.image)continue;
  const field=element('label',label,'check'),input=element('input');input.name=key;input.type='checkbox';input.checked=checked;field.prepend(input);form.append(field);
 }
 form.append(element('button',card?'Salvar card':'Adicionar card'),element('output'));
 if(card)form.append(button('Excluir card',()=>{if(confirm('Excluir este card?'))change({action:'card-delete',id:card.id})}));
 bind(form,async p=>{
  const selected=photos.find(x=>x.id===p.library);
  const image=p.file?.size?await shrink(p.file):selected?.image;
  await post({action:'card',price:cents(p.price),minutes:Number(p.minutes),id:card?.id,title:p.title,category:p.category,description:p.description,alt:p.alt,service:p.service,image,published:!!p.published,removeImage:!!p.removeImage&&!image});await refresh();status('Card salvo.');
 });
 return form;
}
let selectedDay, monthStart;
function editor(label,form){const wrapper=element('details');wrapper.append(element('summary',label),form);return wrapper}
function drawMonth(s){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('pt-BR',{timeZone:s.zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));
 selectedDay??=parts.year+'-'+parts.month+'-'+parts.day;
 monthStart??=new Date(selectedDay.slice(0,7)+'-01T12:00:00Z');
 const format=(d,opts)=>d.toLocaleDateString('pt-BR',{timeZone:'UTC',...opts});
 id('month').textContent=format(monthStart,{month:'long',year:'numeric'});
 id('daytitle').textContent=format(new Date(selectedDay+'T12:00Z'),{weekday:'short',day:'numeric',month:'long'});
 id('block').elements.day.value=selectedDay;
 const grid=id('dates');grid.replaceChildren(...['D','S','T','Q','Q','S','S'].map(x=>element('span',x)));
 for(let i=0;i<monthStart.getUTCDay();i++)grid.append(element('span'));
 const cursor=new Date(monthStart);
 while(cursor.getUTCMonth()===monthStart.getUTCMonth()){
  const day=cursor.toISOString().slice(0,10),b=button(String(cursor.getUTCDate()),()=>{selectedDay=day;adminView(s)});
  b.setAttribute('aria-label',format(cursor,{dateStyle:'full'}));b.setAttribute('aria-pressed',String(day===selectedDay));
  if(s.appointments.some(a=>a.day===day&&a.status!=='Cancelado'&&a.status!=='Expirado'))b.classList.add('occupied');
  grid.append(b);cursor.setUTCDate(cursor.getUTCDate()+1);
 }
 for(const [key,step] of [['prev',-1],['next',1]])id(key).onclick=()=>{monthStart.setUTCMonth(monthStart.getUTCMonth()+step);selectedDay=monthStart.toISOString().slice(0,10);adminView(s)};
}

function renderCatalogPhotos(s){
 const cards=s.cards.filter(item=>item.image||item.sample).map(item=>({...item,source:item.image||item.sample,kind:item.published?'Corte publicado':'Corte oculto',editable:true}));
 const services=s.services.filter(item=>item.sample).map(item=>({...item,source:item.sample,kind:'Serviço'}));
 const entries=[{title:'Capa da página inicial',source:s.photos.find(photo=>photo.published)?.image||'/capa.jpg',kind:'Capa'},...cards,...services];
 id('catalog-photos').replaceChildren(...entries.map(item=>{
  const tile=photoCard({image:item.source,title:item.title,alt:item.alt||item.title});
  tile.append(element('p',item.kind,'muted'));
  if(item.editable)tile.append(button('Editar corte',()=>{
   q('[data-tab="cards"]').click();
   const editor=id('card-list').children[[...s.cards].findIndex(c=>c.id===item.id)];
   editor.open=true;
   editor.scrollIntoView({block:'start'});
   q('summary',editor).focus({preventScroll:true});
  }));
  return tile;
 }));
}
function adminView(s){
 renderCatalogPhotos(s);
 drawFinance(s);id('ig-form').elements.urls.value=s.instagramPosts.join('\n');
 id('card-new').replaceChildren(editor('Adicionar corte',cardForm(null,s.services,s.photos)));
 id('card-list').replaceChildren(...s.cards.map(c=>editor(c.title,cardForm(c,s.services,s.photos))));
 drawMonth(s);
 const ig=s.instagramFeed;id('ig-status').textContent=!ig?'Feed automático desconectado: o site mostra as publicações escolhidas abaixo.':'Feed automático conectado'+(ig.source==='env'?' pela variável INSTAGRAM_ACCESS_TOKEN':'')+(ig.expiresAt?' · token válido até '+new Date(ig.expiresAt).toLocaleDateString('pt-BR'):'')+'.';
 for(const k of ['zone','open','close','days','whatsapp'])id('settings').elements[k].value=s[k]??'';
 fill(id('photo').elements.service,s.services,'Sem serviço vinculado');
 id('photos').replaceChildren(...s.photos.map(photo=>{
 const c=photoCard(photo), row=element('div',null,'row');
 for(const [label,action] of [[photo.published?'Retirar do site':'Publicar','toggle'],['Mover para o início','first'],['Remover','delete']])row.append(button(label,()=>{if(action!=='delete'||confirm('Remover esta foto?'))change({action:'photo-edit',id:photo.id,change:action})}));
 c.append(element('p',photo.published?'Publicada':'Rascunho'),row);return c}));
 if(!s.photos.length)id('photos').append(element('p','Nenhuma foto enviada ainda.'));
 const blocked=new Set(s.customers.filter(c=>c.blocked).map(c=>c.id));
 const pendings=s.appointments.filter(a=>a.status==='Pendente').sort((a,b)=>a.expiresAt-b.expiresAt);
 id('pending').hidden=!pendings.length;
 id('pending-list').replaceChildren(...pendings.map(a=>appointmentCard(a,blocked)));
 id('blocked-list').replaceChildren(...(blocked.size?[...blocked].map(tel=>{
  const row=element('div',null,'row'), who=s.customers.find(c=>c.id===tel);
  row.append(element('span',(who?.name?who.name+' · ':'')+tel),button('Desbloquear',()=>change({action:'customer-block',id:tel,blocked:false})));return row;
 }):[element('p','Nenhum número bloqueado. Use "Bloquear número" num agendamento da Agenda.','muted')]));
 id('appointments').replaceChildren(...s.appointments.filter(a=>a.day===selectedDay).sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time)).map(a=>appointmentCard(a,blocked)));
 if(!id('appointments').children.length)id('appointments').append(element('p','Nenhum compromisso para este dia.'));
 id('editservices').replaceChildren(...s.services.map(svc=>{
 const form=element('form',null,'card');
 for(const [key,label,value] of [['title','Serviço',svc.title],['category','Categoria financeira',svc.category],['minutes','Duração em minutos',svc.minutes]]){const field=element('label',label),input=element('input');input.name=key;input.value=value;input.required=true;if(key==='minutes'){input.type='number';input.min=15;input.max=480}field.append(input);form.append(field)}
 form.append(priceField(svc.price),element('button','Salvar serviço'));bind(form,p=>change({...p,price:cents(p.price),minutes:Number(p.minutes),id:svc.id,action:'service'}));return form;
 }));
}
function waButton(label,number,text){const wa=element('a',label,'btn alt');wa.href=waLink(number,text);wa.target='_blank';wa.rel='noopener';return wa}
function appointmentCard(a,blocked){
 const c=element('article',null,'card');c.append(element('h3',a.title),element('p',fmt(a.day)+' · '+a.time+' · '+a.minutes+' min'));
 const state=element('p');
 if(a.status==='Pendente'){
  const left=Math.max(0,Math.ceil((a.expiresAt-Date.now())/60000));
  state.append(element('span',left?'Aguardando WhatsApp · '+left+' min':'Expirando',left>10?'badge':'badge late'));
 }else state.textContent=a.status;
 c.append(state);
 if(a.code&&(a.status==='Pendente'||a.status==='Expirado')){const code=element('p');code.append('Código: ',element('span',a.code,'code'));c.append(code)}
 if(a.name)c.append(element('p',a.name+' · '+a.contact+(a.phone?(a.whatsappOptIn?' · aceita WhatsApp':' · sem WhatsApp'):'')+(blocked.has(a.phone)?' · bloqueado':'')));
 if(a.phone&&a.status==='Confirmado')c.append(waButton('Confirmar pelo WhatsApp',a.phone,'Olá, '+a.name+'! Confirmando seu horário na Hair Rafa: '+a.title+' em '+fmt(a.day)+', às '+a.time+'. Até lá!'));
 if(a.phone&&(a.status==='Pendente'||a.status==='Expirado'))c.append(waButton('Abrir conversa',a.phone,'Olá, '+a.name+'! Recebemos seu pedido de horário na Hair Rafa: '+a.title+' em '+fmt(a.day)+', às '+a.time+'.'));
 const row=element('div',null,'row');
 if(a.status==='Pendente'||a.status==='Expirado'){
  const ok=button(a.status==='Expirado'?'Confirmar mesmo assim':'Confirmar',()=>change({action:'confirm',id:a.id}));
  if(a.status==='Pendente')ok.classList.remove('alt');
  row.append(ok);
  if(a.status==='Pendente')row.append(button('Recusar',()=>{if(confirm('Recusar este pedido e liberar o horário?'))change({action:'status',id:a.id,status:'Cancelado'})}));
 }
 if(['Confirmado','Bloqueado'].includes(a.status))row.append(button(a.status==='Bloqueado'?'Liberar horário':'Cancelar',()=>{if(confirm('Liberar este horário?'))change({action:'status',id:a.id,status:'Cancelado'})}));
 if(a.status==='Confirmado'){
 for(const label of ['Concluído','Falta'])row.append(button(label,()=>change({action:'status',id:a.id,status:label})));
 const form=element('form');for(const [type,value] of [['date',a.day],['time',a.time]]){const input=element('input');input.type=type;input.name=type==='date'?'day':'time';input.value=value;input.required=true;const label=element('label',type==='date'?'Nova data':'Novo horário');label.append(input);form.append(label)}
 form.append(element('button','Remarcar'));bind(form,p=>change({...p,id:a.id,action:'move'}));c.append(form);
 }
 if(a.phone&&!blocked.has(a.phone))row.append(button('Bloquear número',()=>{if(confirm('Bloquear '+a.phone+'? Esse número não poderá mais agendar pelo site, e os pedidos pendentes dele serão recusados.'))change({action:'customer-block',id:a.phone,blocked:true})}));
 c.append(row);return c;
}
async function refresh(){const s=await api(admin?'?admin':'');if(admin)adminView(s);else publicView(s)}
id('dismiss').onclick=()=>id('detail').close();
if(admin){
 id('publico').hidden=true;id('admin').hidden=false;
 const tabs=[...document.querySelectorAll('[data-tab]')];
 tabs.forEach(b=>b.onclick=()=>tabs.forEach(t=>{const active=t===b;id(t.dataset.tab).hidden=!active;t.setAttribute('aria-current',String(active))}));
 tabs[0].click();
 // Keep pending requests and their countdown current while the Agenda is open, without disturbing a form being filled in.
 setInterval(()=>{if(!id('agenda').hidden&&!document.hidden&&!id('admin').contains(document.activeElement?.closest('form')))refresh().catch(()=>{})},60000);
 bind(id('block'),p=>change({...p,minutes:Number(p.minutes),action:'block'}));
 bind(id('settings'),p=>change({...p,action:'settings'}));
 bind(id('expense'),async p=>{await post({...p,amount:cents(p.amount),action:'expense'});id('expense').reset();await refresh();status('Despesa registrada.')});
 bind(id('ig-token-form'),async p=>{await change({...p,action:'ig-token'});id('ig-token-form').reset()});
 bind(id('ig-form'),p=>change({...p,action:'ig-posts'}));
 bind(id('newservice'),p=>change({...p,price:cents(p.price),minutes:Number(p.minutes),action:'service'}));
 bind(id('photo'),async p=>{let image;try{image=await shrink(p.file)}catch{throw Error('Não foi possível abrir a foto. Tente um arquivo JPG ou PNG.')}await post({title:p.title,alt:p.alt,service:p.service,image,published:!!p.publish,action:'photo'});id('photo').reset();await refresh();status(p.publish?'Foto publicada.':'Rascunho salvo.')});
}else{
 enhancePublicPage();
 id('cuts').addEventListener('scroll',syncCutCarousel,{passive:true});
 new ResizeObserver(syncCutCarousel).observe(id('cuts'));
 reserve.elements.service.onchange=()=>loadMonth(monthOf(booking.today),true);
 for(const [key,step] of [['pub-prev',-1],['pub-next',1]])id(key).onclick=()=>loadMonth(shiftMonth(booking.month,step));
 bind(reserve,async p=>{
 const link=id('calendar'), wa=id('wa-confirm'), hold=id('hold');if(link.href.startsWith('blob:'))URL.revokeObjectURL(link.href);link.hidden=wa.hidden=hold.hidden=true;
 if(!p.day||!p.time)throw Error('Escolha um dia e um horário no calendário.');
 try{
  const {result}=await post({...p,whatsapp:p.whatsapp==='1',action:'book'});
  if(result.status==='Pendente'){
   // New clients confirm by sending the code from their own WhatsApp, which also proves the number is theirs.
   status('Horário reservado! Falta só confirmar pelo WhatsApp.',reserve);
   id('hold-minutes').textContent=Math.max(1,Math.round((result.expiresAt-Date.now())/60000));
   id('hold-code').textContent=result.code;
   id('wa-hold').href=waLink(booking.whatsapp,'Olá! Confirmo meu horário na Hair Rafa: '+result.title+', '+longDay(result.day)+', às '+result.time+'. Nome: '+p.name.trim()+'. Código: '+result.code);
   hold.hidden=false;hold.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }else{
   status('Agendamento confirmado para '+fmt(result.day)+', às '+result.time+'.',reserve);
   link.href=URL.createObjectURL(new Blob([ical(result)],{type:'text/calendar'}));link.download='hair-rafa.ics';link.hidden=false;
   if(booking.whatsapp){wa.href=waLink(booking.whatsapp,'Olá! Acabei de agendar '+result.title+' para '+fmt(result.day)+', às '+result.time+'. Nome: '+p.name.trim()+'.');wa.hidden=false}
  }
  await loadMonth(booking.month);
 }catch(e){await loadMonth(booking.month);if(booking.avail[p.day])await selectDay(p.day);throw e}
 finally{if(booking.turnstile!==undefined)window.turnstile?.reset(booking.turnstile)}
 });
}
refresh().catch(e=>status(e.message,admin?null:reserve));

function drawInstagram(posts){
 fetch('/instagram').then(r=>r.json()).then(({photos})=>{
  const track=id('ig-track');
  if(!photos.length){
   for(const url of posts){const frame=element('iframe');frame.src=url+'embed/';frame.title='Publicação de @hairrafa';frame.loading='lazy';frame.scrolling='no';frame.allow='encrypted-media';track.append(frame)}
  }
  for(const photo of photos){
   const link=element('a',null,'ig-post'),img=element('img');link.href=photo.link;link.target='_blank';link.rel='noopener';img.src=photo.image;img.alt=photo.alt;img.loading='lazy';link.append(img);
   if(photo.kind!=='image'){const badge=element('span',photo.kind==='video'?'▶':'❐','ig-badge');badge.setAttribute('aria-hidden','true');link.append(badge);link.setAttribute('aria-label',(photo.kind==='video'?'Reel: ':'Carrossel: ')+photo.alt)}
   if(photo.date){const days=Math.floor((Date.now()-Date.parse(photo.date))/86400000);link.append(element('span',days<1?'Hoje':days<2?'Ontem':days<30?'Há '+days+' dias':new Date(photo.date).toLocaleDateString('pt-BR',{day:'numeric',month:'short'}),'ig-date'))}
   track.append(link);
  }
  id('ig-controls').hidden=track.children.length<2;
  for(const [key,step] of [['ig-prev',-1],['ig-next',1]])id(key).onclick=()=>track.scrollBy({left:step*(track.firstElementChild.clientWidth+14),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }).catch(()=>{});
}
addEventListener('message',e=>{
 if(!/^https:\/\/(www\.)?instagram\.com$/.test(e.origin))return;
 let data;try{data=typeof e.data==='string'?JSON.parse(e.data):e.data}catch{return}
 const height=Number(data?.details?.height);
 if(data?.type!=='MEASURE'||!(height>0))return;
 for(const frame of document.querySelectorAll('.ig-track iframe'))if(frame.contentWindow===e.source)frame.style.height=Math.min(1000,Math.max(360,Math.ceil(height)))+'px';
});
