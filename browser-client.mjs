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
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Rafa Hair//Agenda//PT-BR','BEGIN:VEVENT','UID:'+a.id+'@hairrafa','DTSTAMP:'+stamp(new Date())+'Z','DTSTART;TZID='+a.zone+':'+stamp(wall),'DTEND;TZID='+a.zone+':'+stamp(end),'SUMMARY:Rafa Hair - '+label,'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
function bind(form,fn){
 form.onsubmit=async e=>{e.preventDefault();const submit=q('button',form);submit.disabled=true;
 try{await fn(Object.fromEntries(new FormData(form)))}catch(error){status(error.message,form)}finally{submit.disabled=false}};
}
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
// Smooth horizontal glide for carousels: own easing so it also animates where the browser jumps.
function glide(track,left){
 left=Math.max(0,Math.min(left,track.scrollWidth-track.clientWidth));
 cancelAnimationFrame(track._glide);
 const from=track.scrollLeft,distance=left-from,duration=reduced()?260:620,start=performance.now();
 if(Math.abs(distance)<1)return;
 track.style.scrollSnapType='none';track.style.scrollBehavior='auto';
 const ease=t=>1-Math.pow(1-t,4);
 const step=now=>{const t=Math.min(1,(now-start)/duration);track.scrollLeft=from+distance*ease(t);
  if(t<1)track._glide=requestAnimationFrame(step);else{track.style.scrollSnapType='';track.style.scrollBehavior=''}};
 track._glide=requestAnimationFrame(step);
}
// Opens a photo in the viewer: the full image flies out of the tapped thumbnail (same crop and corners)
// and flies back into it on close. Plain Web Animations, so it starts at once on every browser.
let photoSource=null,photoClosing=false;
const EASE='cubic-bezier(.16,1,.3,1)';
function photoFit(thumb){
 const w=thumb.naturalWidth||thumb.clientWidth||4,h=thumb.naturalHeight||thumb.clientHeight||5;
 const maxW=Math.min(innerWidth*.94,980),maxH=innerHeight*(innerWidth<=700?.72:.8),k=Math.min(maxW/w,maxH/h);
 return [Math.round(w*k),Math.round(h*k)];
}
function photoFrames(thumb,big){
 const a=thumb.getBoundingClientRect(),b=big.getBoundingClientRect();
 const s=Math.max(a.width/b.width,a.height/b.height);
 const dx=(a.left+a.width/2)-(b.left+b.width/2),dy=(a.top+a.height/2)-(b.top+b.height/2);
 const iy=Math.max(0,(b.height-a.height/s)/2),ix=Math.max(0,(b.width-a.width/s)/2);
 const radius=parseFloat(getComputedStyle(thumb.closest('.card')||thumb).borderRadius)||18;
 return [{transform:`translate(${dx}px,${dy}px) scale(${s})`,clipPath:`inset(${iy}px ${ix}px round ${radius/s}px)`},{transform:'none',clipPath:'inset(0px 0px round 22px)'}];
}
function openPhoto(thumb,build){
 const dialog=id('detail'),content=build(),big=content[0];
 const [w,h]=photoFit(thumb);big.style.width=w+'px';big.style.height=h+'px';big.decoding='sync';
 photoSource=thumb;photoClosing=false;
 id('detailbody').replaceChildren(...content);dialog.classList.add('photo-view');dialog.showModal();
 const extras=[id('dismiss'),...content.slice(1)];
 if(reduced()){dialog.animate({opacity:[0,1]},{duration:220,easing:'ease'});return}
 big.animate(photoFrames(thumb,big),{duration:560,easing:EASE});
 dialog.animate({backgroundColor:['rgba(18,10,14,0)','rgba(18,10,14,.9)']},{duration:420,easing:'ease'});
 for(const el of extras)el.animate({opacity:[0,1],transform:['translateY(8px)','none']},{duration:360,delay:180,easing:EASE,fill:'backwards'});
}
function closePhoto(){
 const dialog=id('detail'),big=q('#detailbody img'),thumb=photoSource;
 if(photoClosing||!dialog.open)return;
 photoClosing=true;photoSource=null;
 const done=()=>{dialog.close();photoClosing=false};
 if(!big||!thumb||!thumb.isConnected||reduced()){dialog.animate({opacity:[1,0]},{duration:200,easing:'ease'}).finished.then(done,done);return}
 for(const el of [id('dismiss'),...id('detailbody').children])if(el!==big)el.animate({opacity:[1,0]},{duration:160,fill:'forwards'});
 dialog.animate({backgroundColor:['rgba(18,10,14,.9)','rgba(18,10,14,0)']},{duration:420,easing:'ease',fill:'forwards'});
 big.animate(photoFrames(thumb,big).reverse(),{duration:440,easing:EASE,fill:'forwards'}).finished.then(done,done);
}
function photoCard(photo){const c=element('article',null,'card'), image=element('img');image.src=photo.image;image.alt=photo.alt;image.loading='lazy';c.append(image,element('h3',photo.title));return c}
const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const priceLabel=svc=>(svc.fromPrice?'a partir de ':'')+money(svc.price);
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
// ---- Financeiro ----
const EXPENSE_CATEGORIES=['Aluguel','Produtos','Contas (luz, água, internet)','Pessoal','Marketing','Equipamentos','Manutenção','Impostos','Tarifas bancárias','Outros'];
const FEES='Taxas do cartão';
const COST_COLORS={'Aluguel':'#68465d','Produtos':'#9a6b85','Contas (luz, água, internet)':'#5a7d8a','Pessoal':'#7f9a7a','Marketing':'#c99aa8','Equipamentos':'#b8b0c7','Manutenção':'#e0c097','Impostos':'#8a6f5a','Tarifas bancárias':'#c7a17f','Outros':'#a99ca4',[FEES]:'#d9a27a'};
const costColor=(name,i)=>COST_COLORS[name]||PALETTE[i%PALETTE.length];
const todayIn=zone=>new Intl.DateTimeFormat('en-CA',{timeZone:zone||'America/Sao_Paulo'}).format(new Date());
const monthDays=m=>new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5)),0)).getUTCDate();
const plain=v=>String(v||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
// Monthly bills appear once per month from their first month until they end, never ahead of the current month.
function expenseEntries(s,current){
 const out=[];
 for(const e of s.expenses){
  if(!e.recurring){out.push(e);continue}
  const last=e.until&&e.until<current?e.until:current, dd=Number(e.day.slice(8));
  for(let m=e.day.slice(0,7);m<=last;m=shiftMonth(m,1))out.push({...e,day:m+'-'+String(Math.min(dd,monthDays(m))).padStart(2,'0'),occurrence:m});
 }
 return out;
}
const KEYWORDS=[
 [/alugu|condomin|iptu/,'Aluguel'],
 [/energia|enel|light|cemig|copel|celesc|coelba|cpfl|equatorial|neoenergia|sabesp|saneamento|agua|internet|telefon|vivo|claro|\btim\b|\boi\b|net virtua|gas /,'Contas (luz, água, internet)'],
 [/loreal|l'oreal|wella|schwarzkopf|keune|truss|brae|kerastase|redken|cadiveu|distribuidora|cosmet|beauty|produto|shampoo|tintura|descolor/,'Produtos'],
 [/facebook|\bmeta\b|instagram|google|ads|anuncio|panfleto|grafica/,'Marketing'],
 [/\bdas\b|simples nac|darf|imposto|inss|\biss\b|receita federal|mei /,'Impostos'],
 [/salario|comiss|pro.?labore|assistente|diarista|faxina/,'Pessoal'],
 [/tarifa|cesta de servic|anuidade|\biof\b|juros/,'Tarifas bancárias'],
 [/conserto|manutenc|reparo|eletricista|encanador/,'Manutenção'],
 [/secador|chapinha|tesoura|cadeira|lavatorio|maquina|equipament/,'Equipamentos']
];
// Same description as an earlier expense → same category; otherwise keyword rules; otherwise Outros.
function guessCategory(s,title){
 const key=plain(title);
 const known=[...s.expenses].reverse().find(e=>plain(e.title)===key&&e.category&&e.category!=='Outros');
 if(known)return known.category;
 return KEYWORDS.find(([re])=>re.test(key))?.[1]||'Outros';
}
function parseAmount(v){
 let t=String(v||'').replace(/R\$|\s/g,'');
 if(!t)return NaN;
 const neg=/^-|\(.*\)|-$/.test(t)||/D$/i.test(t);t=t.replace(/[()+\-DC]/gi,'');
 if(t.includes(',')&&t.includes('.'))t=t.lastIndexOf(',')>t.lastIndexOf('.')?t.replace(/\./g,'').replace(',','.'):t.replace(/,/g,'');
 else if(t.includes(','))t=t.replace(/\./g,'').replace(',','.');
 const n=Number(t);return Number.isFinite(n)?(neg?-n:n):NaN;
}
function parseDay(v){
 const t=String(v||'').trim();let m;
 if((m=/^(\d{4})-?(\d{2})-?(\d{2})/.exec(t)))return m[1]+'-'+m[2]+'-'+m[3];
 if((m=/^(\d{2})[\/.-](\d{2})[\/.-](\d{4})/.exec(t)))return m[3]+'-'+m[2]+'-'+m[1];
 if((m=/^(\d{2})[\/.-](\d{2})[\/.-](\d{2})\b/.exec(t)))return '20'+m[3]+'-'+m[2]+'-'+m[1];
 return '';
}
function splitCsv(line,sep){
 const out=[];let cur='',quoted=false;
 for(let i=0;i<line.length;i++){const c=line[i];
  if(c==='"'){if(quoted&&line[i+1]==='"'){cur+='"';i++}else quoted=!quoted}
  else if(c===sep&&!quoted){out.push(cur.trim());cur=''}else cur+=c;
 }
 out.push(cur.trim());return out;
}
// Reads OFX or CSV statements into {day,title,amount(signed, R$),ref}.
function parseStatement(text,name){
 const lines=[];
 if(/<OFX>|<STMTTRN>/i.test(text)){
  for(const block of text.split(/<STMTTRN>/i).slice(1)){
   const tag=t=>new RegExp('<'+t+'>([^<\\r\\n]*)','i').exec(block)?.[1]?.trim()||'';
   const day=parseDay(tag('DTPOSTED')),amount=parseAmount(tag('TRNAMT').replace(',','.')),title=tag('MEMO')||tag('NAME')||'Lançamento',fit=tag('FITID');
   if(day&&Number.isFinite(amount))lines.push({day,title,amount,ref:fit?'ofx:'+fit+':'+day:''});
  }
 }else{
  const rows=text.split(/\r?\n/).filter(l=>l.trim());
  let header=-1,cols;
  for(let i=0;i<Math.min(rows.length,40)&&header<0;i++){
   const sep=[';','\t',','].sort((a,b)=>rows[i].split(b).length-rows[i].split(a).length)[0];
   const cells=splitCsv(rows[i],sep).map(plain);
   const find=re=>cells.findIndex(c=>re.test(c)&&!/saldo|balance/.test(c));
   const dayCol=find(/data|date/),amountCol=cells.findIndex(c=>/net_amount|valor|amount|quantia|montante/.test(c)&&!/saldo|balance|partial/.test(c)),titleCol=find(/descri|hist|memo|transaction_type|lancamento|detalhe|estabelecimento|titulo/);
   if(dayCol>=0&&amountCol>=0)header=i,cols={sep,dayCol,amountCol,titleCol,refCol:cells.findIndex(c=>/reference_id|identificador|documento|\bid\b/.test(c))};
  }
  if(header<0)throw Error('Não encontrei as colunas de data e valor neste arquivo. Exporte o extrato em OFX ou CSV.');
  for(const row of rows.slice(header+1)){
   const c=splitCsv(row,cols.sep),day=parseDay(c[cols.dayCol]),amount=parseAmount(c[cols.amountCol]);
   if(!day||!Number.isFinite(amount))continue;
   lines.push({day,title:(cols.titleCol>=0?c[cols.titleCol]:'')||'Lançamento',amount,ref:cols.refCol>=0&&c[cols.refCol]?'csv:'+c[cols.refCol]+':'+day:''});
  }
 }
 // Lines without an identifier get one from their content (and position among identical lines).
 const seen=new Map();
 for(const l of lines)if(!l.ref){const key=l.day+'|'+l.amount.toFixed(2)+'|'+plain(l.title);const n=(seen.get(key)||0)+1;seen.set(key,n);l.ref='hash:'+key.slice(0,100)+'|'+n}
 if(!lines.length)throw Error('Nenhum lançamento encontrado em '+name+'.');
 return lines;
}
function categorySelect(value,extra=[]){
 const select=element('select');
 for(const c of [...new Set([...EXPENSE_CATEGORIES,...extra,value].filter(Boolean))])select.append(new Option(c,c));
 select.value=value||'Outros';return select;
}
function showImport(s,lines){
 const box=id('import-preview'),known=new Set(s.expenses.map(e=>e.ref).filter(Boolean)),mp=Boolean(s.mercadopago);
 const outs=lines.filter(l=>l.amount<0);
 if(!outs.length){box.replaceChildren(element('p','Este extrato não tem saídas (despesas).','empty'));return}
 const custom=[...new Set(s.expenses.map(e=>e.category))];
 const rows=outs.map(l=>{
  const done=known.has(l.ref), fee=mp&&/tarifa|taxa|mercado ?pago.*(cobr|custo)/i.test(plain(l.title));
  const check=element('input');check.type='checkbox';check.checked=!done&&!fee;check.disabled=done;check.setAttribute('aria-label','Importar '+l.title);
  const category=categorySelect(guessCategory(s,l.title),custom);category.setAttribute('aria-label','Categoria de '+l.title);
  const tr=element('tr',null,'stack imp');if(done)tr.classList.add('muted');
  const note=done?'Já importado':fee?'Taxa já contada pelo Mercado Pago':'';
  const desc=element('td',l.title,'i-desc');if(note)desc.append(element('small',note));
  const c1=element('td',null,'i-chk');c1.append(check);const c4=element('td',null,'i-cat');c4.append(category);
  tr.append(c1,element('td',fmt(l.day),'muted i-date'),desc,element('td',money(Math.round(-l.amount*100)),'num i-amt'),c4);
  return {l,check,category,tr};
 });
 const table=element('table',null,'table import-table'),head=element('tr');
 for(const h of ['','Data','Descrição','Valor','Categoria'])head.append(element('th',h,h==='Valor'?'num':''));
 const thead=element('thead');thead.append(head);const tbody=element('tbody');tbody.append(...rows.map(r=>r.tr));table.append(thead,tbody);
 const go=element('button');go.type='button';
 const count=()=>{const n=rows.filter(r=>r.check.checked).length;go.textContent=n?'Importar '+n+' despesa(s)':'Nada selecionado';go.disabled=!n};
 rows.forEach(r=>r.check.onchange=count);count();
 const cancel=button('Cancelar',()=>{box.replaceChildren();id('import-file').value=''});
 go.onclick=async()=>{
  go.disabled=true;
  try{
   const items=rows.filter(r=>r.check.checked).map(r=>({day:r.l.day,title:r.l.title,amount:Math.round(-r.l.amount*100),category:r.category.value,ref:r.l.ref}));
   const {result}=await post({action:'expense-import',items});
   box.replaceChildren();id('import-file').value='';
   await refresh();
   id('import-status').textContent=result.added+' despesa(s) importada(s)'+(result.skipped?' · '+result.skipped+' já existiam':'')+'.';
  }catch(e){id('import-status').textContent=e.message;go.disabled=false}
 };
 const actions=element('div',null,'row');actions.append(go,cancel);
 const wrap=element('div',null,'table-wrap');wrap.append(table);
 box.replaceChildren(element('p',outs.length+' saída(s) encontradas. Confira as categorias e importe.','small'),wrap,actions);
}
function mpStatus(s){
 const mp=s.mercadopago,dot=id('mp-dot'),sync=id('mp-sync');
 id('mp-card').classList.toggle('connected',Boolean(mp));
 sync.hidden=!mp;
 if(!mp){
  dot.className='mp-dot';id('mp-title').textContent='Conecte o Mercado Pago';
  id('mp-note').textContent='As vendas da maquininha entram aqui sozinhas, com a taxa e o dia em que o dinheiro cai, e cada pagamento é ligado ao atendimento.';
  id('mp-summary').textContent='Conectar a maquininha';return;
 }
 const ago=mp.lastSync?Math.round((Date.now()-mp.lastSync)/60000):null;
 dot.className='mp-dot '+(mp.syncError?'warn':'ok');
 id('mp-title').textContent='Mercado Pago conectado'+(mp.user?' · '+mp.user:'');
 id('mp-note').textContent=mp.syncError||(ago===null?'Primeira sincronização em andamento…':'Atualizado '+(ago<1?'agora':'há '+(ago<60?ago+' min':Math.round(ago/60)+' h'))+' · atualiza sozinho a cada 10 minutos.');
 id('mp-summary').textContent='Trocar ou desconectar';
}
let mpAutoSynced=false;
async function mpAutoSync(s){
 if(!s.mercadopago||mpAutoSynced)return;mpAutoSynced=true;
 try{const {result}=await post({action:'mp-sync'});if(result.synced)await refresh()}catch{}
 setTimeout(()=>{mpAutoSynced=false},10*60000);
}
function drawFinance(s){
 mpStatus(s);mpAutoSync(s);
 fill(id('expense-category'),[...new Set([...EXPENSE_CATEGORIES,...s.expenses.map(e=>e.category)])].map(c=>({id:c,title:c})));
 if(!id('expense').elements.category.value)id('expense').elements.category.value='Outros';
 const today=todayIn(s.zone),current=today.slice(0,7);
 if(!id('expense').elements.day.value)id('expense').elements.day.value=today;
 const entries=expenseEntries(s,current);
 const payments=s.payments||[], linked=new Map(payments.filter(p=>p.appointment).map(p=>[p.appointment,p]));
 const byId=new Map(s.appointments.map(a=>[a.id,a]));
 const select=id('period'),previous=select.value||current;
 const months=[...new Set([current,...s.appointments.map(x=>x.day.slice(0,7)),...entries.map(x=>x.day.slice(0,7)),...payments.map(p=>p.day.slice(0,7))])].filter(m=>m<=current).sort().reverse();
 fill(select,[...months.map(m=>({id:m,title:monthLabel(m)})),{id:'all',title:'Todo o período'}]);
 select.value=months.includes(previous)||previous==='all'?previous:current;
 const inPeriod=(m,day)=>m==='all'||day.startsWith(m);
 const sum=(list,f)=>list.reduce((v,x)=>v+(f(x)||0),0);
 const received=p=>p.status==='charged_back'?0:p.amount-(p.refunded||0);
 // Revenue = receipts from Mercado Pago + finished appointments paid some other way (cash, other machine).
 function figures(m){
  const pays=payments.filter(p=>inPeriod(m,p.day)&&p.status!=='in_mediation');
  const cash=s.appointments.filter(a=>a.status==='Concluído'&&inPeriod(m,a.day)&&!linked.has(a.id));
  const gross=sum(pays,received)+sum(cash,a=>a.price),fees=sum(pays.filter(p=>p.status==='approved'),p=>p.fee);
  const costs=entries.filter(e=>inPeriod(m,e.day));
  const spent=sum(costs,e=>e.amount);
  return {pays,cash,gross,fees,costs,spent,net:gross-fees-spent};
 }
 function render(){
  const period=select.value,f=figures(period),prev=period==='all'?null:figures(shiftMonth(period,-1));
  const done=s.appointments.filter(a=>a.status==='Concluído'&&inPeriod(period,a.day)).length;
  id('fin-subtitle').textContent=(period==='all'?'Todo o período':monthLabel(period))+' · '+done+' atendimento(s) concluído(s)'+(f.pays.length?' · '+f.pays.length+' recebimento(s) no Mercado Pago':'');
  const compare=(now,before,goodWhenUp=true)=>{
   if(!prev)return ['',''];
   if(!before)return [now?'Sem base no mês anterior':'',''];
   const delta=Math.round((now-before)/Math.abs(before)*100);
   return [(delta>=0?'▲ ':'▼ ')+Math.abs(delta)+'% vs. '+monthLabel(shiftMonth(period,-1),{month:'short'}).replace('.',''),(delta>=0)===goodWhenUp?'up':'down'];
  };
  const pending=sum(payments.filter(p=>p.status==='approved'&&p.releaseDay>today),p=>p.net);
  const booked=sum(s.appointments.filter(a=>a.status==='Confirmado'&&a.day>=today&&inPeriod(period==='all'?'all':period,a.day)),a=>a.price);
  const outflow=f.spent+f.fees;
  id('totals').replaceChildren(
   kpi('Faturamento',f.gross,'#68465d',...compare(f.gross,prev?.gross)),
   kpi('Despesas e taxas',outflow,'#d9a27a',...compare(outflow,prev&&prev.spent+prev.fees,false)),
   kpi('Lucro líquido',f.net,f.net>=0?'#7f9a7a':'#b4433a',f.gross?'Margem de '+percent(f.net,f.gross):'',f.net>=0?'up':'down'),
   s.mercadopago?kpi('A liberar no Mercado Pago',pending,'#5a7d8a',pending?'Já descontadas as taxas':'Tudo já está disponível'):kpi('Agenda confirmada',booked,'#5a7d8a','A receber pelos próximos atendimentos')
  );
  const peak=Math.max(f.gross,outflow,1),pnl=element('div',null,'pnl');
  for(const [label,value,color] of [['Faturamento',f.gross,'#68465d'],['Taxas',f.fees,'#e6b48f'],['Despesas',f.spent,'#d9a27a']]){
   if(label==='Taxas'&&!f.fees&&!s.mercadopago)continue;
   const row=element('div',null,'pnl-row'),bar=element('div',null,'bar'),fillBar=element('i');
   fillBar.style.width=(value/peak*100)+'%';fillBar.style.setProperty('--accent',color);bar.append(fillBar);
   row.append(element('span',label),bar,element('strong',(label==='Faturamento'?'':'− ')+money(value)));pnl.append(row);
  }
  const netRow=element('div',null,'pnl-net'),netValue=element('strong',money(f.net));netValue.style.color=f.net>=0?'#2f7a4b':'#b4433a';
  netRow.append(element('span','Lucro líquido'),netValue);pnl.append(netRow);
  id('pnl').replaceChildren(pnl);
  id('pnl-note').textContent=f.gross?percent(outflow,f.gross)+' do faturamento vai para custos':'';
  // Where the money goes: expense categories plus card fees, largest first.
  const costCats=new Map();
  for(const e of f.costs)costCats.set(e.category||'Outros',(costCats.get(e.category||'Outros')||0)+e.amount);
  if(f.fees)costCats.set(FEES,f.fees);
  const costList=[...costCats].sort((a,b)=>b[1]-a[1]);
  if(costList.length){
   const top=costList[0][1],list=element('ul',null,'cost-list');
   costList.forEach(([name,value],i)=>{
    const li=element('li'),bar=element('div',null,'bar'),fillBar=element('i');
    fillBar.style.width=(value/top*100)+'%';fillBar.style.setProperty('--accent',costColor(name,i));bar.append(fillBar);
    const label=element('span',name);label.append(element('small',percent(value,outflow)));
    li.append(label,element('strong',money(value)),bar);list.append(li);
   });
   id('cost-breakdown').replaceChildren(list);
   id('cost-note').textContent=money(outflow);
  }else{id('cost-breakdown').replaceChildren(element('p','Nenhuma despesa neste período. Registre as contas ou importe o extrato do banco.','empty'));id('cost-note').textContent=''}
  // Revenue by category: a paid appointment counts with the amount actually received.
  const categories=new Map(),add=(k,v)=>categories.set(k,(categories.get(k)||0)+v);
  for(const p of f.pays){const a=byId.get(p.appointment);add(a?a.category||a.title:'Outros recebimentos',received(p))}
  for(const a of f.cash)if(Number.isInteger(a.price))add(a.category||a.title,a.price);
  const revEntries=[...categories].filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]),revTotal=sum(revEntries,e=>e[1]);
  if(revEntries.length){
   const wrap=element('div',null,'donut-wrap'),legend=element('ul',null,'legend');
   legend.append(...revEntries.map(([name,value],i)=>{const li=element('li'),dot=element('i');dot.style.setProperty('--c',PALETTE[i%PALETTE.length]);const label=element('span',name);label.append(element('small',percent(value,revTotal)));li.append(dot,label,element('strong',money(value)));return li}));
   wrap.append(donut(revEntries,revTotal),legend);id('breakdown').replaceChildren(wrap);
  }else id('breakdown').replaceChildren(element('p','Nenhum recebimento neste período.','empty'));
  const last=period==='all'?current:period,range=Array.from({length:6},(_,i)=>shiftMonth(last,i-5));
  const series={revenue:new Map(),expenses:new Map()};
  for(const m of range){const x=figures(m);series.revenue.set(m,x.gross);series.expenses.set(m,x.spent+x.fees)}
  const chartLegend=element('div',null,'chart-legend');
  for(const [label,color] of [['Faturamento','#68465d'],['Despesas e taxas','#d9a27a']]){const item=element('span',label),dot=element('i');dot.style.background=color;item.prepend(dot);chartLegend.append(item)}
  id('trend').replaceChildren(trendChart(range,series),chartLegend);
  const missing=f.cash.filter(a=>a.price==null).length;
  id('legacy').textContent=missing?missing+' atendimento(s) antigo(s) sem preço registrado.':'';
  // Expense list with inline category change; monthly bills can be stopped from the month shown.
  id('expense-total').textContent=f.costs.length?money(f.spent):'';
  const custom=[...new Set(s.expenses.map(e=>e.category))];
  if(f.costs.length){
   const table=element('table',null,'table'),head=element('thead'),headRow=element('tr'),body=element('tbody');
   for(const [label,cls] of [['Data',''],['Descrição',''],['Categoria',''],['Valor','num'],['','']])headRow.append(element('th',label,cls));head.append(headRow);
   body.append(...[...f.costs].sort((a,b)=>b.day.localeCompare(a.day)).map(e=>{
    const row=element('tr',null,'stack'),actions=element('td',null,'actions c-act'),cat=element('td',null,'c-cat'),title=element('td',e.title,'c-title');
    if(e.recurring)title.append(element('small','Todo mês'+(e.until?' até '+monthLabel(e.until,{month:'short',year:'numeric'}):''),'tag'));
    if(e.source==='extrato')title.append(element('small','Extrato','tag soft'));
    const select=categorySelect(e.category,custom);select.setAttribute('aria-label','Categoria de '+e.title);
    select.onchange=()=>change({action:'expense-edit',id:e.id,category:select.value});cat.append(select);
    if(e.recurring)actions.append(button('Encerrar',()=>{if(confirm('Parar de lançar "'+e.title+'" a partir de '+monthLabel(e.occurrence)+'?'))change({action:'expense-end',id:e.id,month:e.occurrence})}));
    actions.append(button('Excluir',()=>{if(confirm(e.recurring?'Excluir esta conta fixa de todos os meses?':'Excluir esta despesa?'))change({action:'remove-expense',id:e.id})}));
    row.append(element('td',fmt(e.day),'muted c-date'),title,cat,element('td',money(e.amount),'num c-amt'),actions);return row;
   }));
   table.append(head,body);const wrap=element('div',null,'table-wrap');wrap.append(table);id('expenses').replaceChildren(wrap);
  }else id('expenses').replaceChildren(element('p','Nenhuma despesa neste período.','empty'));
  // Mercado Pago receipts, each linked to the appointment it paid (changeable by hand).
  id('payments-card').hidden=!s.mercadopago&&!payments.length;
  const pays=[...f.pays].sort((a,b)=>(b.day+b.time).localeCompare(a.day+a.time));
  const unlinked=pays.filter(p=>p.status==='approved'&&!p.appointment).length;
  id('payments-note').textContent=pays.length?money(sum(pays,p=>p.net))+' líquido'+(unlinked?' · '+unlinked+' sem atendimento':''):'';
  if(pays.length){
   const table=element('table',null,'table'),head=element('thead'),headRow=element('tr'),body=element('tbody');
   for(const [label,cls] of [['Data',''],['Forma',''],['Valor','num'],['Taxa','num'],['Líquido','num'],['Cai em',''],['Atendimento','']])headRow.append(element('th',label,cls));head.append(headRow);
   body.append(...pays.map(p=>{
    const row=element('tr',null,'stack pay'),who=element('td',null,'p-who'),a=byId.get(p.appointment);
    if(p.status!=='approved')row.classList.add('muted');
    const sameDay=s.appointments.filter(x=>x.day===p.day&&x.price!=null&&(x.status==='Concluído'||x.status==='Confirmado'));
    const pick=element('select');pick.setAttribute('aria-label','Atendimento pago em '+fmt(p.day)+' '+p.time);
    pick.append(new Option(sameDay.length?'— sem atendimento —':'Sem atendimento no dia',''),...sameDay.map(x=>new Option(x.time+' · '+(x.name||x.title)+' · '+money(x.price),x.id)));
    pick.value=a&&sameDay.includes(a)?a.id:'';pick.disabled=!sameDay.length||p.status!=='approved';
    pick.onchange=()=>change({action:'payment-link',id:p.id,appointment:pick.value});
    who.append(pick);
    const method=p.method+(p.installments>1?' '+p.installments+'x':'')+(p.status==='refunded'?' · estornado':p.status==='charged_back'?' · contestado':p.status==='in_mediation'?' · em disputa':'');
    const future=p.releaseDay>today,release=element('td',future?fmt(p.releaseDay):'Disponível','p-release'+(future?' future':' muted'));
    const fee=element('td',p.fee?'− '+money(p.fee):'Sem taxa','num p-fee');
    row.append(element('td',fmt(p.day)+' '+p.time,'muted p-date'),element('td',method,'p-method'),element('td',money(p.amount),'num p-amount'),fee,element('td',money(p.net),'num p-net'),release,who);
    return row;
   }));
   table.append(head,body);const wrap=element('div',null,'table-wrap');wrap.append(table);
   const rows=[...body.children],LIMIT=8;
   if(rows.length>LIMIT){rows.slice(LIMIT).forEach(r=>r.hidden=true);const more=button('Ver todos os '+rows.length+' recebimentos',()=>{rows.forEach(r=>r.hidden=false);more.remove()});more.classList.add('more');id('payments').replaceChildren(wrap,more)}
   else id('payments').replaceChildren(wrap);
  }else id('payments').replaceChildren(element('p',s.mercadopago?'Nenhum recebimento neste período.':'Conecte o Mercado Pago para ver as vendas da maquininha aqui.','empty'));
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
 const goTo=i=>glide(track,stops[i]);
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
   if(c.image||c.sample){const img=element('img');img.src=c.image||c.sample;img.alt=c.image?(c.alt||c.title):'Corte '+c.title;img.loading='lazy';img.className='zoomable';img.tabIndex=0;img.setAttribute('role','button');img.onclick=()=>openPhoto(img,()=>{const big=element('img');big.src=img.src;big.alt=img.alt;return [big,element('h3',c.title)]});img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();img.onclick()}};tile.append(img)}
   tile.append(element('span',c.category+' · '+c.minutes+' min · '+money(c.price),'cut-category'),element('h3',c.title),element('p',c.description));
   if(c.service){const row=element('div',null,'row');row.append(button('Agendar este corte',()=>choose('cut:'+c.id)));tile.append(row)}
   return tile;
  }));
  id('cuts').scrollTo({left:0,behavior:'instant'});
  requestAnimationFrame(syncCutCarousel);
  [...id('cut-filters').children].forEach((b,i)=>b.setAttribute('aria-pressed',String((['',...categories][i])===category)));
 }
 id('cut-filters').replaceChildren(button('Todos',()=>show('')),...categories.map(c=>button(c,()=>show(c))));show('');
 fill(reserve.elements.service,[...s.cards.filter(c=>c.service).map(c=>({id:'cut:'+c.id,title:c.title+' · '+c.minutes+' min · '+money(c.price)})),...s.services.map(v=>({...v,title:v.title+' · '+priceLabel(v)}))],'Escolha um serviço');
 Object.assign(booking,{today:s.today,last:s.lastDay,whatsapp:s.whatsapp||''});
 if(s.turnstileSiteKey&&!window.turnstile){
  // Cloudflare Turnstile: usually invisible; it only asks for a click when it suspects a bot.
  window.onTurnstileLoad=()=>{booking.turnstile=window.turnstile.render('#turnstile',{sitekey:s.turnstileSiteKey,language:'pt-br'})};
  const tag=element('script');tag.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad';tag.async=true;document.head.append(tag);
 }
 if(reserve.elements.service.value)loadMonth(monthOf(s.today),true);else{booking.month=monthOf(s.today);drawPublicMonth()}
 // Price list in the order of the salon's price table.
 id('services').replaceChildren(...s.services.map(svc=>{
  const row=element('li',null,'price-row'),name=element('span',svc.title,'price-name'),dots=element('span',null,'price-dots'),value=element('span',null,'price-value');
  if(svc.fromPrice)value.append(element('small','a partir de'));
  value.append(element('strong',money(svc.price)));
  const book=element('button','Agendar','price-book');book.type='button';book.setAttribute('aria-label','Agendar '+svc.title);book.onclick=()=>choose(svc.id);
  row.append(name,dots,value,book);return row}));
 id('trabalhos').hidden=!s.photos.length;
 if(id('trabalhos').hidden){const more=q('.hero .btn.alt');more.href='#cortes';more.textContent='Ver cortes';q('a[href="/#trabalhos"]').hidden=true}
 id('gallery').replaceChildren(...s.photos.map(photo=>{
  const c=element('article',null,'card work'),img=element('img');img.src=photo.image;img.alt=photo.alt||photo.title;img.loading='lazy';c.append(img);
  c.onclick=()=>openPhoto(img,()=>{
   const big=element('img');big.src=photo.image;big.alt=img.alt;const items=[big];
   if(photo.service&&s.services.some(v=>v.id===photo.service)){const row=element('div',null,'row');row.append(button('Agendar este serviço',()=>{closePhoto();choose(photo.service)}));items.push(row)}
   return items});
  c.tabIndex=0;c.setAttribute('role','button');c.setAttribute('aria-label','Ampliar '+img.alt);c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();c.onclick()}};
  return c}));
 updateSummary();revealIn('#services .price-row,#gallery .card');
}
// Sections ease in as they reach the screen; skipped entirely when the visitor prefers less motion.
// Position-based so nothing stays hidden after fast scrolls or jumps to #agendar: anything that has
// reached the lower part of the screen, or is already above it, is shown.
const revealer=true;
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
async function shrink(file,size=1000,limit=150000){
 const img=new Image(), url=URL.createObjectURL(file);
 try{img.src=url;await img.decode();const canvas=document.createElement('canvas'),scale=Math.min(1,size/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const quality of [.84,.65,.45,.28]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=limit)return data}throw Error('Use uma foto menor.')}finally{URL.revokeObjectURL(url)}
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
const CONTENT_FIELDS=[
 ['Banner (topo da página)',[['heroImage','Foto do banner','image'],['heroTitle','Título',60],['heroAccent','Continuação do título (rosa, em itálico)',60],['heroText','Texto abaixo do título',300,'long']]],
 ['Seção Cortes',[['cutsLede','Frase de apoio',160]]],
 ['Tabela de preços',[['priceNote','Observação abaixo da tabela',240,'long']]],
 ['Seção “Prazer, Rafa”',[['aboutImage','Foto','image'],['aboutEyebrow','Chamada (letras pequenas)',60],['aboutTitle','Título',40],['aboutAccent','Destaque do título (rosa)',40],['aboutText','Texto',700,'long'],['aboutQuote','Frase em letra cursiva',120]]]
];
function contentForm(s){
 const form=id('content'),c=s.content||{};
 if(form.contains(document.activeElement))return;
 const groups=CONTENT_FIELDS.map(([title,fields])=>{
  const set=element('fieldset',null,'card content-group');set.append(element('legend',title));
  for(const [key,label,max,kind] of fields){
   if(max==='image'){
    const box=element('div',null,'content-image'),img=element('img');img.src=c[key]||'';img.alt='';
    const pick=element('label',label),file=element('input');file.type='file';file.accept='image/*';file.name=key;pick.append(file);
    file.onchange=()=>{if(file.files[0])img.src=URL.createObjectURL(file.files[0])};
    const reset=element('label',null,'check'),box2=element('input');box2.type='checkbox';box2.name=key+'Reset';reset.append(box2,' Voltar à foto original');
    box.append(img,pick,reset);set.append(box);continue;
   }
   const field=element('label',label),input=element(kind==='long'?'textarea':'input');
   input.name=key;input.maxLength=max;input.required=true;input.value=c[key]||'';if(kind==='long')input.rows=3;
   field.append(input);set.append(field);
  }
  return set;
 });
 form.replaceChildren(...groups,element('button','Salvar textos e fotos'));
}
async function saveContent(p){
 const body={action:'content'};
 for(const [,fields] of CONTENT_FIELDS)for(const [key,,max] of fields){
  if(max!=='image'){body[key]=p[key];continue}
  if(p[key+'Reset'])body[key]='';
  else if(p[key]?.size){try{body[key]=await shrink(p[key],1800,690000)}catch{throw Error('Não foi possível usar esta foto. Tente um JPG ou PNG.')}}
 }
 status('Salvando…');document.activeElement?.blur();
 await post(body);await refresh();status('Site atualizado. Abra a página inicial para ver.');
}
function adminView(s){
 contentForm(s);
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
 const from=element('label',null,'check'),box=element('input');box.type='checkbox';box.name='fromPrice';box.value='1';box.checked=svc.fromPrice===true;from.append(box,' Mostrar como “a partir de”');
 const tools=element('div',null,'row');tools.append(button('↑ Subir',()=>change({action:'service-edit',id:svc.id,change:'up'})),button('↓ Descer',()=>change({action:'service-edit',id:svc.id,change:'down'})),button('Remover',()=>{if(confirm('Remover “'+svc.title+'” da tabela de preços?'))change({action:'service-edit',id:svc.id,change:'delete'})}));
 form.append(priceField(svc.price),from,element('button','Salvar serviço'),tools);bind(form,p=>change({...p,fromPrice:p.fromPrice==='1',price:cents(p.price),minutes:Number(p.minutes),id:svc.id,action:'service'}));return form;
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
 if(a.phone&&a.status==='Confirmado')c.append(waButton('Confirmar pelo WhatsApp',a.phone,'Olá, '+a.name+'! Confirmando seu horário na Rafa Hair: '+a.title+' em '+fmt(a.day)+', às '+a.time+'. Até lá!'));
 if(a.phone&&(a.status==='Pendente'||a.status==='Expirado'))c.append(waButton('Abrir conversa',a.phone,'Olá, '+a.name+'! Recebemos seu pedido de horário na Rafa Hair: '+a.title+' em '+fmt(a.day)+', às '+a.time+'.'));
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
id('dismiss').onclick=()=>closePhoto();
id('detail').addEventListener('cancel',e=>{e.preventDefault();closePhoto()});
id('detail').addEventListener('click',e=>{if(e.target===id('detail')||e.target===id('detailbody'))closePhoto()});
id('detail').addEventListener('close',()=>{const d=id('detail');for(const an of d.getAnimations({subtree:true}))an.cancel();d.classList.remove('photo-view');photoSource=null;photoClosing=false});
if(admin){
 id('publico').hidden=true;id('admin').hidden=false;id('nav').hidden=true;
 const tabs=[...document.querySelectorAll('[data-tab]')];
 tabs.forEach(b=>b.onclick=()=>tabs.forEach(t=>{const active=t===b;id(t.dataset.tab).hidden=!active;t.setAttribute('aria-current',String(active))}));
 tabs[0].click();
 // Keep pending requests and their countdown current while the Agenda is open, without disturbing a form being filled in.
 setInterval(()=>{if(!id('agenda').hidden&&!document.hidden&&!id('admin').contains(document.activeElement?.closest('form')))refresh().catch(()=>{})},60000);
 bind(id('block'),p=>change({...p,minutes:Number(p.minutes),action:'block'}));
 bind(id('settings'),p=>change({...p,action:'settings'}));
 bind(id('expense'),async p=>{await post({...p,amount:cents(p.amount),recurring:p.recurring==='1',action:'expense'});const day=id('expense').elements.day.value;id('expense').reset();id('expense').elements.day.value=day;await refresh();status(p.recurring==='1'?'Conta fixa registrada: ela entra sozinha todo mês.':'Despesa registrada.',id('expense'))});
 bind(id('mp-form'),async p=>{status('Conectando…',id('mp-form'));const {result}=await post({action:'mp-token',token:p.token});id('mp-form').reset();await refresh();status(result.connected?'Mercado Pago conectado'+(result.added?' · '+result.added+' recebimento(s) importado(s).':'.'):'Mercado Pago desconectado.',id('mp-form'));if(result.connected)id('mp-connect').open=false});
 id('mp-sync').onclick=async()=>{const b=id('mp-sync');b.disabled=true;b.textContent='Atualizando…';try{const {result}=await post({action:'mp-sync',force:true});await refresh();status(result.added?result.added+' novo(s) recebimento(s).':'Tudo em dia.')}catch(e){status(e.message)}finally{b.disabled=false;b.textContent='Atualizar agora'}};
 id('import-file').onchange=async e=>{const file=e.target.files[0];id('import-status').textContent='';if(!file)return;
  try{if(file.size>3e6)throw Error('Arquivo muito grande (máximo 3 MB).');const buffer=await file.arrayBuffer();let text=new TextDecoder('utf-8').decode(buffer);if(text.includes('\ufffd'))text=new TextDecoder('windows-1252').decode(buffer);showImport(await api('?admin'),parseStatement(text,file.name))}
  catch(error){id('import-preview').replaceChildren();id('import-status').textContent=error.message}};
 bind(id('ig-token-form'),async p=>{await change({...p,action:'ig-token'});id('ig-token-form').reset()});
 bind(id('ig-form'),p=>change({...p,action:'ig-posts'}));
 bind(id('content'),saveContent);
 bind(id('newservice'),p=>change({...p,fromPrice:p.fromPrice==='1',price:cents(p.price),minutes:Number(p.minutes),action:'service'}));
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
   id('wa-hold').href=waLink(booking.whatsapp,'Olá! Confirmo meu horário na Rafa Hair: '+result.title+', '+longDay(result.day)+', às '+result.time+'. Nome: '+p.name.trim()+'. Código: '+result.code);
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
  for(const [key,step] of [['ig-prev',-1],['ig-next',1]])id(key).onclick=()=>glide(track,track.scrollLeft+step*(track.firstElementChild.clientWidth+14));
 }).catch(()=>{});
}
addEventListener('message',e=>{
 if(!/^https:\/\/(www\.)?instagram\.com$/.test(e.origin))return;
 let data;try{data=typeof e.data==='string'?JSON.parse(e.data):e.data}catch{return}
 const height=Number(data?.details?.height);
 if(data?.type!=='MEASURE'||!(height>0))return;
 for(const frame of document.querySelectorAll('.ig-track iframe'))if(frame.contentWindow===e.source)frame.style.height=Math.min(1000,Math.max(360,Math.ceil(height)))+'px';
});
