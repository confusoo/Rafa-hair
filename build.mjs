import {readdir,mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
const html=await readFile('index.html','utf8');
const script=await readFile('browser-client.mjs','utf8');
const cover=await readFile('cover.jpg').then(b=>b.toString('base64')).catch(()=>null);
const catalog={};
for(const name of await readdir('catalog'))catalog[name]=await readFile('catalog/'+name,'base64');
await mkdir('dist/server',{recursive:true});
await copyFile('worker.mjs','dist/server/index.js');
await writeFile('dist/server/assets.mjs',Object.entries({html,script,cover,catalog}).map(([k,v])=>'export const '+k+'='+JSON.stringify(v)+';').join('\n'));


