import {readdir,readFile,mkdir,cp,writeFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
async function files(dir){const result=[];for(const entry of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isDirectory())result.push(...await files(p));else result.push(p);}return result.sort();}
const inputs=await files('dist'),hash=createHash('sha256');for(const file of inputs){hash.update(file.replaceAll('\\','/'));hash.update(await readFile(file));}
const version=`2026.12.03-online-${hash.digest('hex').slice(0,10)}`,release=`releases/${version}`,target=`docs/${release}`;
await mkdir(target,{recursive:true});await cp('dist',target,{recursive:true});
await writeFile(`${target}/version.mjs`,`export const VERSION=${JSON.stringify(version)};\nexport const PROTOCOL=1;\n`);
let html=await readFile('dist/index.html','utf8');html=html.replace(/href="([^"/]+\.css)"/g,(_,name)=>`href="./${release}/${name}"`).replace('src="app.mjs"',`src="./${release}/app.mjs"`);
await writeFile('docs/index.html',html);await writeFile('docs/version.json',JSON.stringify({version}));await writeFile('docs/.nojekyll','');
let count=0,bytes=0;for(const f of await files('docs')){count++;bytes+=(await stat(f)).size;}
console.log(JSON.stringify({version,path:'docs',files:count,bytes}));
