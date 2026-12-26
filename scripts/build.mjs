import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';import { createHash } from 'node:crypto';import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url)),dest=path.join(root,'dist');
const read=p=>readFile(path.join(root,p),'utf8');
const app=(await Promise.all(['core','records','imports','reports','am','hub','board','fpos','labor','main'].map(n=>read('src/app-'+n+'.js')))).join('\n');
const sources={'/assets/domain.js':['src/domain.js','text/javascript'],'/assets/importer.js':['src/importer.js','text/javascript'],'/assets/labor.js':['src/labor.js','text/javascript'],'/assets/labor-import.js':['src/labor-import.js','text/javascript'],'/assets/import-worker.js':['src/import-worker.js','text/javascript'],'/assets/xlsx.js':['vendor/xlsx.full.min.js','text/javascript'],'/assets/legacy-migration.js':['src/legacy-migration.js','text/javascript'],'/assets/app.css':['src/app.css','text/css'],'/workspace/access.js':['src/access.js','text/javascript']};
const assets={'/assets/app.js':{body:app,mime:'text/javascript; charset=utf-8'}};for(const [url,[p,mime]]of Object.entries(sources))assets[url]={body:await read(p),mime:mime+'; charset=utf-8'};
// 배포 버전 = 화면·스크립트·서버 코드 내용의 지문. 내용이 바뀌면 값이 바뀌어 옛 화면이 새 버전을 알아챈다.
const pages={entryHTML:'src/entry.html',loginHTML:'src/login.html',workspaceHTML:'src/workspace.html',appHTML:'src/app.html'},pageBodies={};for(const [key,p]of Object.entries(pages))pageBodies[key]=await read(p);
const serverParts=await Promise.all(['src/domain.js','src/labor.js','worker/api.js','worker/labor.js','worker/widget.js','worker/touch-icon.js','worker/index.js'].map(read));
const appBuild=createHash('sha256').update(JSON.stringify([assets,pageBodies,serverParts])).digest('hex').slice(0,12);
pageBodies.appHTML=pageBodies.appHTML.replaceAll('{{BUILD}}',appBuild);
const embedded=['const appBuild='+JSON.stringify(appBuild)+';'];for(const [key,body]of Object.entries(pageBodies))embedded.push('const '+key+'='+JSON.stringify(body)+';');embedded.push('const assetMap='+JSON.stringify(assets)+';');
const migs=[];for(const f of ['0000_workspace_auth.sql','0001_cluster_shared.sql','0002_weather.sql','0003_notices.sql','0004_actions.sql','0005_audit_subject.sql','0006_am_items.sql','0007_will_plans.sql','0008_widget_devices.sql','0009_kpi_weeks.sql','0010_labor.sql'])migs.push({id:f,statements:(await read('drizzle/'+f)).split('--> statement-breakpoint').map(x=>x.trim()).filter(Boolean)});embedded.push('const schemaMigrations='+JSON.stringify(migs)+';');
await rm(dest,{recursive:true,force:true});await mkdir(path.join(dest,'server'),{recursive:true});await mkdir(path.join(dest,'.openai'),{recursive:true});
await writeFile(path.join(dest,'server/index.js'),embedded.join('\n')+'\n'+await read('src/domain.js')+'\n'+await read('src/labor.js')+'\n'+await read('worker/api.js')+'\n'+await read('worker/labor.js')+'\n'+await read('worker/widget.js')+'\n'+await read('worker/touch-icon.js')+'\n'+await read('worker/index.js'));
await copyFile(path.join(root,'.openai/hosting.json'),path.join(dest,'.openai/hosting.json'));
await writeFile(path.join(root,'tests/.app-check.js'),app);
console.log('Built Worker and '+Object.keys(assets).length+' authenticated assets. Build '+appBuild);
