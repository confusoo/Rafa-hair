// Relational storage for Hair Rafa. Each collection of the app state is a table and the
// remaining top-level values live in `settings`. Works with MySQL (production on Hostinger)
// and SQLite (local use and tests). Writes run in a locked transaction and only touch the
// rows that changed, so concurrent bookings are checked one at a time.
import {existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

const TEXT='text', INT='int', BOOL='bool', JSONV='json', DAY='day', CLOCK='clock';
export const tables={
 services:{title:TEXT,minutes:INT,price:INT,category:TEXT,fromPrice:BOOL},
 cards:{title:TEXT,category:TEXT,description:TEXT,service:TEXT,image:TEXT,alt:TEXT,published:BOOL,minutes:INT,price:INT},
 photos:{title:TEXT,alt:TEXT,service:TEXT,image:TEXT,published:BOOL},
 appointments:{day:DAY,time:CLOCK,minutes:INT,zone:TEXT,service:TEXT,title:TEXT,price:INT,category:TEXT,name:TEXT,contact:TEXT,phone:TEXT,whatsappOptIn:BOOL,notifications:JSONV,status:TEXT,code:TEXT,expiresAt:INT,createdAt:INT},
 expenses:{day:DAY,title:TEXT,amount:INT,category:TEXT,recurring:BOOL,until:TEXT,ref:TEXT,source:TEXT},
 // Card and Pix receipts read from Mercado Pago; `appointment` links a receipt to the booking it paid.
 payments:{day:DAY,time:CLOCK,amount:INT,fee:INT,net:INT,refunded:INT,method:TEXT,installments:INT,status:TEXT,releaseDay:DAY,description:TEXT,appointment:TEXT},
 customers:{name:TEXT,blocked:BOOL,createdAt:INT}
};
// Values computed on load that must not be stored.
const derived=new Set(['sample']);
const snake=name=>name.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
const IMAGE=/^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=]+)$/i;

const types={
 mysql:{key:'VARCHAR(64) NOT NULL PRIMARY KEY',[TEXT]:'TEXT',[INT]:'BIGINT',[BOOL]:'TINYINT(1)',[JSONV]:'MEDIUMTEXT',[DAY]:'CHAR(10)',[CLOCK]:'CHAR(5)',position:'INT NOT NULL DEFAULT 0',blob:'MEDIUMBLOB',long:'MEDIUMTEXT'},
 sqlite:{key:'TEXT NOT NULL PRIMARY KEY',[TEXT]:'TEXT',[INT]:'INTEGER',[BOOL]:'INTEGER',[JSONV]:'TEXT',[DAY]:'TEXT',[CLOCK]:'TEXT',position:'INTEGER NOT NULL DEFAULT 0',blob:'BLOB',long:'TEXT'}
};

export function sqliteAdapter(file){
 const db=new DatabaseSync(file);
 const conn={query:async(sql,params=[])=>db.prepare(sql).all(...params),run:async(sql,params=[])=>{db.prepare(sql).run(...params)}};
 let queue=Promise.resolve();
 return {dialect:'sqlite',...conn,
  transaction(fn){
   // One connection: transactions are queued so they never interleave.
   const next=queue.then(async()=>{
    db.exec('BEGIN IMMEDIATE');
    try{const result=await fn(conn);db.exec('COMMIT');return result}
    catch(e){db.exec('ROLLBACK');throw e}
   });
   queue=next.catch(()=>{});return next;
  },
  close:()=>db.close()
 };
}

export async function mysqlAdapter({host,port,user,password,database}){
 const {default:mysql}=await import('mysql2/promise');
 // On Hostinger, localhost may resolve to IPv6 (::1), which the database user is not granted.
 const pool=mysql.createPool({host:host==='localhost'?'127.0.0.1':host,port:Number(port)||3306,user,password,database,connectionLimit:5,charset:'utf8mb4',dateStrings:true});
 const wrap=c=>({query:async(sql,params=[])=>(await c.query(sql,params))[0],run:async(sql,params=[])=>{await c.query(sql,params)}});
 return {dialect:'mysql',...wrap(pool),
  async transaction(fn){
   const c=await pool.getConnection();
   try{
    await c.beginTransaction();
    // Every write locks the same row, so bookings are validated one after another, even across processes.
    await c.query('SELECT id FROM app_lock WHERE id=1 FOR UPDATE');
    const result=await fn(wrap(c));
    await c.commit();return result;
   }catch(e){await c.rollback().catch(()=>{});throw e}
   finally{c.release()}
  },
  close:()=>pool.end()
 };
}

async function prepareSchema(db){
 const t=types[db.dialect], q=n=>db.dialect==='mysql'?'`'+n+'`':'"'+n+'"', tail=db.dialect==='mysql'?' DEFAULT CHARSET=utf8mb4':'';
 const columns={settings:{k:'key',v:t.long},images:{id:'key',mime:'VARCHAR(40)',data:t.blob,created_at:t[INT]},app_lock:{id:db.dialect==='mysql'?'INT NOT NULL PRIMARY KEY':'INTEGER NOT NULL PRIMARY KEY'}};
 for(const [name,cols] of Object.entries(tables))columns[name]={id:'key',position:t.position,...Object.fromEntries(Object.entries(cols).map(([k,type])=>[snake(k),t[type]]))};
 for(const [name,cols] of Object.entries(columns)){
  const def=Object.entries(cols).map(([c,type])=>q(c)+' '+(type==='key'?t.key:type));
  await db.run('CREATE TABLE IF NOT EXISTS '+q(name)+' ('+def.join(', ')+')'+tail);
  // Add columns introduced by newer versions of the app.
  const existing=new Set((db.dialect==='mysql'
   ?await db.query('SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?',[name])
   :await db.query('SELECT name FROM pragma_table_info(?)',[name])).map(r=>r.name));
  for(const [c,type] of Object.entries(cols))if(!existing.has(c))await db.run('ALTER TABLE '+q(name)+' ADD COLUMN '+q(c)+' '+(type==='key'?t.key:type));
 }
 if(db.dialect==='mysql'){
  const indexes=new Set((await db.query("SELECT INDEX_NAME AS name FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='appointments'")).map(r=>r.name));
  if(!indexes.has('appointments_day'))await db.run('CREATE INDEX appointments_day ON appointments (day)');
  await db.run('INSERT IGNORE INTO app_lock VALUES (1)');
 }else{
  await db.run('CREATE INDEX IF NOT EXISTS appointments_day ON appointments (day)');
  await db.run('INSERT OR IGNORE INTO app_lock VALUES (1)');
 }
 return q;
}

function toRow(table,item,position){
 const row={id:String(item.id),position};
 for(const [k,type] of Object.entries(tables[table])){
  const v=item[k];
  row[snake(k)]=v===undefined||v===null?null:type===BOOL?(v?1:0):type===JSONV?JSON.stringify(v):type===INT?Number(v):String(v);
 }
 for(const k of Object.keys(item))if(k!=='id'&&!derived.has(k)&&!(k in tables[table]))console.warn('Campo não armazenado em '+table+':',k);
 return row;
}
function fromRow(table,row){
 const item={id:row.id};
 for(const [k,type] of Object.entries(tables[table])){
  const v=row[snake(k)];
  if(v===null||v===undefined)continue;
  item[k]=type===BOOL?Boolean(Number(v)):type===JSONV?JSON.parse(v):type===INT?Number(v):String(v);
 }
 return item;
}

export async function createStore(db){
 const q=await prepareSchema(db);
 const fingerprint=row=>JSON.stringify(row);
 async function load(conn){
  const settings=await conn.query('SELECT k,v FROM settings');
  // A database that was never written to returns an empty state, so the app applies its defaults.
  if(!settings.length)return {state:{},seen:{}};
  const state=Object.fromEntries(settings.map(r=>[r.k,JSON.parse(r.v)])), seen={settings:new Map(settings.map(r=>[r.k,r.v]))};
  for(const table of Object.keys(tables)){
   const rows=await conn.query('SELECT * FROM '+q(table)+' ORDER BY position, id');
   state[table]=rows.map(r=>fromRow(table,r));
   seen[table]=new Map(state[table].map((item,i)=>[item.id,fingerprint(toRow(table,item,i))]));
  }
  return {state,seen};
 }
 async function save(conn,seen,state){
  let imagesChanged=false;
  // Uploaded pictures arrive as data URLs; keep the bytes in `images` and reference them by URL.
  // Site photos (banner, "Sobre") live in the content setting, under keys ending in Image.
  const content=state.content&&typeof state.content==='object'?state.content:{};
  const slots=[...[...(state.photos||[]),...(state.cards||[])].map(item=>[item,'image']),...Object.keys(content).filter(k=>k.endsWith('Image')).map(k=>[content,k])];
  for(const [item,key] of slots){
   const match=IMAGE.exec(item[key]||'');
   if(!match)continue;
   const id=crypto.randomUUID();
   await conn.run('INSERT INTO images (id,mime,data,created_at) VALUES (?,?,?,?)',[id,match[1].toLowerCase(),Buffer.from(match[2],'base64'),Date.now()]);
   item[key]='/img/'+id;imagesChanged=true;
  }
  if((seen.settings||new Map()).get('content')!==JSON.stringify(state.content))imagesChanged=true;
  for(const table of Object.keys(tables)){
   const before=seen[table]||new Map(), items=state[table]||[], ids=new Set();
   for(const [i,item] of items.entries()){
    const row=toRow(table,item,i);ids.add(row.id);
    if(before.get(row.id)===fingerprint(row))continue;
    if(table==='photos'||table==='cards')imagesChanged=true;
    const cols=Object.keys(row);
    await conn.run('DELETE FROM '+q(table)+' WHERE id=?',[row.id]);
    await conn.run('INSERT INTO '+q(table)+' ('+cols.map(q).join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')',Object.values(row));
   }
   for(const id of before.keys())if(!ids.has(id)){
    await conn.run('DELETE FROM '+q(table)+' WHERE id=?',[id]);
    if(table==='photos'||table==='cards')imagesChanged=true;
   }
  }
  const before=seen.settings||new Map(), keys=new Set();
  for(const [k,v] of Object.entries(state)){
   if(k in tables||v===undefined)continue;
   const value=JSON.stringify(v);keys.add(k);
   if(before.get(k)===value)continue;
   await conn.run('DELETE FROM settings WHERE k=?',[k]);
   await conn.run('INSERT INTO settings (k,v) VALUES (?,?)',[k,value]);
  }
  for(const k of before.keys())if(!keys.has(k))await conn.run('DELETE FROM settings WHERE k=?',[k]);
  if(imagesChanged){
   const used=new Set([...[...(state.photos||[]),...(state.cards||[])].map(x=>x.image),...Object.values(content)].map(v=>typeof v==='string'&&v.startsWith('/img/')&&v.slice(5)).filter(Boolean));
   for(const {id} of await conn.query('SELECT id FROM images'))if(!used.has(id))await conn.run('DELETE FROM images WHERE id=?',[id]);
  }
 }
 return {
  dialect:db.dialect,
  read:async()=>(await load(db)).state,
  // fn receives the current state and returns {state, result}; throwing rolls everything back.
  update:fn=>db.transaction(async conn=>{
   const {state,seen}=await load(conn);
   const {state:next,result}=await fn(state);
   await save(conn,seen,next);return result;
  }),
  isEmpty:async()=>!(await db.query('SELECT k FROM settings LIMIT 1')).length,
  image:async id=>(await db.query('SELECT mime,data FROM images WHERE id=?',[id]))[0],
  close:()=>db.close()
 };
}

// Reads the single-row JSON state saved by earlier versions of the app (table `state`).
export function readLegacyState(file){
 if(!file||file===':memory:'||!existsSync(file))return null;
 const db=new DatabaseSync(file,{readOnly:true});
 try{
  if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='state'").get())return null;
  const row=db.prepare('SELECT data FROM state WHERE id=1').get();
  return row?JSON.parse(row.data):null;
 }finally{db.close()}
}
