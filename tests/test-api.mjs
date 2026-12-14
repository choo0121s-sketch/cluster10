import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash,randomBytes} from 'node:crypto';
import worker from '../dist/server/index.js';
import {harness,verifier} from './helpers.mjs';
await import('../src/domain.js');
const D=ClusterDomain,h=await harness(worker);
const get=async(path,cookie)=>(await h.call(path,{cookie})).json();
const post=async(path,cookie,data)=>h.post(path,{cookie,data});
const ok=async(r)=>{assert.equal(r.status,200,await r.clone().text());return r.json();};

for(const path of ['/api/stores','/api/sales?month=2026-11','/api/am/state','/assets/app.js','/auth/session','/api/official'])assert.equal((await h.call(path)).status,401,path);
const gateway=await(await h.call('/')).text();
assert.match(gateway,/href="\/am"/);assert.match(gateway,/href="\/sales"/);
assert.doesNotMatch(gateway,/MBL019|개인 코멘트|cluster_accounts/);
for(const [path,account] of [['/am','AM'],['/sales','HUB']]){
 const html=await(await h.call(path)).text();
 assert.match(html,new RegExp('name="account" type="hidden" value="'+account+'"'));
 assert.equal((html.match(/type="password"/g)||[]).length,1);
 assert.doesNotMatch(html,/type="text"|name="username"/);
}
assert.equal((await h.post('/auth/login',{form:{password:h.initial},requestOrigin:'null'})).status,403);
assert.equal((await h.post('/auth/login',{form:{password:h.initial},requestOrigin:null})).status,403);
assert.equal((await h.post('/auth/login',{form:{password:'wrong'}})).status,401);

// Legacy account rows and history stay intact, but old sessions and passwords are no longer usable.
const legacyPassword='Old'+randomBytes(16).toString('hex'),legacyToken=randomBytes(32).toString('base64url');
h.sql.prepare('INSERT INTO cluster_accounts(id,role,store_code,verifier,enabled,must_change,updated_at) VALUES(?,?,?,?,?,?,?)').run('MBM021','manager','MBM021',verifier(legacyPassword),1,0,new Date().toISOString());
h.sql.prepare('INSERT INTO am_sessions(token_hash,expires_at,user_id) VALUES(?,?,?)').run(createHash('sha256').update(legacyToken).digest('base64url'),Date.now()+86400000,'MBM021');
assert.equal((await h.call('/auth/session',{cookie:'__Host-am_workspace='+legacyToken})).status,401);
assert.equal((await h.post('/auth/login',{form:{account:'MBM021',password:legacyPassword}})).status,400);
const am=await h.login('AM',h.initial);
assert.equal((await get('/auth/session',am)).mustChange,true);
assert.equal((await h.call('/api/am/state',{cookie:am})).status,403);
const newPass='Operate'+randomBytes(18).toString('hex');
await ok(await post('/auth/password',am,{current:h.initial,next:newPass}));
assert.equal((await get('/auth/session',am)).mustChange,false);
assert.equal((await get('/auth/session',am)).id,undefined);
const sr=await get('/api/stores',am);assert.deepEqual(sr.stores.map(s=>s.code).sort(),D.roster.map(s=>s.code).sort());
const amVerifier=h.sql.prepare('SELECT verifier FROM cluster_accounts WHERE id=?').get('AM').verifier;
assert.equal(h.sql.prepare('SELECT enabled FROM cluster_accounts WHERE id=?').get('MBM021').enabled,0);
assert.equal((await post('/api/am/accounts',am,{code:'MBM021'})).status,410);
assert.equal((await h.post('/auth/login',{form:{account:'HUB',password:newPass}})).status,401);
assert.equal((await h.post('/auth/login',{form:{account:'AM',password:h.hubInitial}})).status,401);
const hub=await h.login('HUB',h.hubInitial);
assert.equal((await get('/auth/session',hub)).role,'hub');
assert.equal((await get('/auth/session',hub)).mustChange,false);
for(const path of ['/api/am/state','/api/am/accounts','/api/am/backup','/api/am/snapshots','/legacy','/workspace/access.js'])assert.equal((await h.call(path,{cookie:hub})).status,403,path);
assert.equal((await post('/auth/device-key',hub,{device:randomBytes(32).toString('base64url')})).status,403);
assert.equal((await post('/auth/password',hub,{current:h.hubInitial,next:newPass})).status,403);
assert.equal((await post('/api/am/hub-password',hub,{next:newPass})).status,403);
assert.match(await(await h.call('/am',{cookie:hub})).text(),/type="password"/);
assert.match(await(await h.call('/',{cookie:hub})).text(),/href="\/am"/);
assert.match(await(await h.call('/sales',{cookie:am})).text(),/data-portal="sales"/);

const month='2026-11',fpos={type:'fpos',schema:1,hash:'a'.repeat(64),code:'MBM021',month,period:month,start:month+'-01',end:month+'-30',basis:'전년 동요일',days:D.dates(month).map(date=>({code:'MBM021',date,target:1000,prior:900,fposActual:null})),sourceSheets:['Page']};
assert.equal((await post('/api/import/preview',hub,{parsed:fpos,selectedCode:'MBL019'})).status,403);
assert.equal((await post('/api/import/preview',hub,{parsed:fpos})).status,403);
const preview=await ok(await post('/api/import/preview',hub,{parsed:fpos,selectedCode:'MBM021',filename:'임의 이름.xlsx'}));
await ok(await post('/api/import/commit',hub,{id:preview.id}));
let data=await get('/api/sales?month='+month,hub);
assert.equal(data.daily.length,30);assert.equal(data.months[0].targetTotal,30000);assert.equal(data.months[0].priorMonth,null);
assert.equal((await post('/api/import/preview',hub,{parsed:fpos,selectedCode:'MBM021'})).status,409);
assert.equal((await post('/api/import/preview',hub,{parsed:{...fpos,code:'MBM016',hash:'b'.repeat(64)},selectedCode:'MBM016'})).status,403);
// A historical visitor count survives even when a stale client sends another value.
h.sql.prepare("UPDATE cluster_daily SET data=json_set(data,'$.visitors',20) WHERE code=? AND date=?").run('MBM021','2026-11-01');
const daily={code:'MBM021',date:'2026-11-01',version:data.daily[0].version,manualActual:1100,units:10,transactions:5,visitors:2,kids:100};
await ok(await post('/api/daily',hub,daily));
assert.equal((await post('/api/daily',hub,daily)).status,409);
await ok(await post('/api/daily',hub,{...daily,code:'MBL019',version:0,kids:null}));
assert.equal((await post('/api/daily',hub,{...daily,code:'MBM016',version:0})).status,403);
assert.equal((await post('/api/daily',hub,{...daily,date:'2026-11-02',version:1,kids:2000})).status,400);
const next={...fpos,hash:'b'.repeat(64),days:fpos.days.map(d=>({...d,target:2000,fposActual:777}))};
const p2=await ok(await post('/api/import/preview',hub,{parsed:next,selectedCode:'MBM021'}));
await ok(await post('/api/import/commit',hub,{id:p2.id}));
data=await get('/api/sales?month='+month,am);
const d=data.daily.find(r=>r.code===daily.code&&r.date===daily.date),other=data.daily.find(r=>r.code==='MBL019');
assert.equal(d.manualActual,1100);assert.equal(d.fposActual,777);assert.equal(d.units,10);assert.equal(d.target,2000);assert.equal(d.visitors,20);
assert.equal(other.kids,null);assert.equal(other.visitors,undefined);
assert.deepEqual((await get('/api/sales?month='+month,hub)).daily,data.daily);
assert.equal((await get('/api/daily/history?code=MBM021&date=2026-11-01',hub)).history.length,1);
assert.equal((await get('/api/forecasts?month='+month,am)).history.length,4);

const original={...D.seed(),stores:D.roster.map(s=>({...s,code:s.alias,id:s.alias})),actions:[{id:'A1',code:'U05',title:'이전 과제',comment:'보존'}],comments:[{id:'N1',code:'B01',body:'개인 코멘트'}],photos:{}};
const hash=createHash('sha256').update(JSON.stringify(original)).digest('hex');
await ok(await post('/api/am/migrate',am,{hash,state:original}));
assert.equal((await ok(await post('/api/am/migrate',am,{hash,state:original}))).already,true);
const state=await get('/api/am/state',am);assert.equal(state.state.actions[0].code,'MCL052');assert.equal(state.state.comments[0].body,'개인 코멘트');
state.state.people.push({id:'P1',code:'MBM021',name:'비공개 인사기록'});
await ok(await post('/api/am/state',am,state));assert.equal((await post('/api/am/state',am,state)).status,409);
assert.doesNotMatch(JSON.stringify(await get('/api/sales?month='+month,hub)),/개인 코멘트|비공개 인사기록/);
// 본사 자료 5종: 실제 파일에서 만든 고정 자료(parsed-five.json)가 있으면 그것을, 없으면 같은 구조의 비식별 가상 자료를 쓴다.
// 가상 자료: 핵심지표는 가상 엑셀을 실제 파서로 읽고, 나머지 4종은 파서 출력과 같은 모양의 값만 만든다(파서 자체 검증은 실제 파일 필요).
const FIVE=process.env.PARSED_FIVE||'/workspace/scratch/859327163fa9/parser-research/parsed-five.json';
const five=await readFile(FIVE,'utf8').then(JSON.parse).catch(async()=>{const {workbook,plus,X}=await import('./fake-kpi.mjs');await import('../src/importer.js');const codes=D.roster.map(s=>s.code),P='2026-11-23',E='2026-11-29',base={period:P,start:P,end:E,schema:1,sourceSheets:['가상'],basis:'가상 자료',warnings:[]};
 const kpi=globalThis.ClusterImport.parse(X,workbook(Array.from({length:3},(_,i)=>plus(P,-14+7*i)),(c,w,i)=>({actual:47576350+i,units:900+i,transactions:400+i})),{});
 const m=(t,a,pr)=>({target:t,actual:a,prior:pr,start:P,end:E,basis:'가상',sourceRow:1});
 return [{...base,type:'inventory',rows:codes.map(c=>({code:c,name:c,periods:{week:m(1e7,9e6,8e6),month:m(4e7,3.6e7,3e7),year:m(4e8,3.9e8,3.5e8)}})),company:{week:m(1,1,1),month:m(1,1,1),year:m(1,1,1)},channels:{week:[],month:[],year:[]},storeMeta:codes.map(c=>({code:c,kids:c==='MBL019'?true:null}))},
  kpi,{...base,type:'kids',rows:[{code:'MBL019',kids:10311732,actual:47576350,priorKids:9e6}]},{...base,type:'season',rows:codes.map(c=>({code:c,items:[]}))},{...base,type:'top',rows:codes.map(c=>({code:c,products:c==='MCL052'?[{rank:1,name:'가상 상품',amount:1542014}]:[]}))}];});
if(!process.env.PARSED_FIVE)console.log('INFO 본사 자료 5종: '+(five[0].sourceSheets?.[0]==='가상'?'가상 자료(실제 파일 없음)':'고정 자료 파일'));
for(const [i,p]of five.entries()){
 p.hash=createHash('sha256').update(JSON.stringify(p)).digest('hex');
 const pr=await ok(await post('/api/import/preview',am,{parsed:p,filename:'renamed-'+i+'.xlsx'}));
 await ok(await post('/api/import/commit',am,{id:pr.id}));
}
const official=await get('/api/official?period=2026-11-23',hub);
assert.equal(official.datasets.length,5);
assert.equal(official.datasets.find(r=>r.type==='top').rows.find(r=>r.code==='MCL052').products[0].amount,1542014);
assert.equal((await post('/api/import/preview',hub,{parsed:five[0]})).status,403);
assert.equal((await get('/api/import/history',hub)).history.length,2);
assert.ok((await get('/api/import/history',hub)).history.every(r=>r.type==='fpos'));
assert.equal((await get('/api/stores',am)).stores.find(s=>s.code==='MBL019').kids,true);
const file=await ok(await h.post('/api/am/upload',{cookie:am,raw:new Uint8Array([255,216,255,217]),type:'image/jpeg'}));
assert.equal((await h.call(file.url,{cookie:hub})).status,403);assert.equal((await h.call(file.url,{cookie:am})).status,200);
const backup=await get('/api/am/backup',am);
assert.equal(backup.format,'cluster10-backup');assert.ok(!backup.tables.cluster_accounts);assert.equal(backup.tables.cluster_daily.length,31);
assert.ok((await get('/api/am/snapshots',am)).snapshots.length>0);
await ok(await post('/api/am/restore',am,{confirm:'RESTORE',backup}));
assert.equal((await get('/api/sales?month='+month,am)).daily.length,31);
assert.deepEqual((await get('/api/forecasts?month='+month,am)).history,(await get('/api/forecasts?month='+month,hub)).history);
assert.equal((await get('/api/am/backup',am)).tables.cluster_imports.length,backup.tables.cluster_imports.length);
assert.equal((await post('/api/import/preview',hub,{parsed:next,selectedCode:'MBM021'})).status,409);
const beforeBad=await get('/api/am/state',am),bad=structuredClone(backup);
bad.tables.cluster_state[0].data=JSON.stringify({...beforeBad.state,notes:[{id:'MALFORMED',body:'must not save'}]});bad.tables.cluster_daily[0].date='2026-02-31';
assert.equal((await post('/api/am/restore',am,{confirm:'RESTORE',backup:bad})).status,400);
assert.deepEqual(await get('/api/am/state',am),beforeBad);
assert.equal((await post('/api/daily',hub,{...daily,version:d.version})).status,409);
assert.equal((await get('/api/am/migration-status?hash='+hash,am)).already,true);

await h.post('/auth/logout',{cookie:hub});assert.equal((await h.call('/api/sales?month='+month,{cookie:hub})).status,401);
const active=await h.login('HUB',h.hubInitial),newHubPass='Shared'+randomBytes(16).toString('hex');
await ok(await post('/api/am/hub-password',am,{next:newHubPass}));
assert.equal((await h.call('/auth/session',{cookie:active})).status,401);
assert.equal((await h.post('/auth/login',{form:{account:'HUB',password:h.hubInitial}})).status,401);
assert.equal((await get('/auth/session',await h.login('HUB',newHubPass))).role,'hub');
assert.equal(h.sql.prepare('SELECT verifier FROM cluster_accounts WHERE id=?').get('AM').verifier,amVerifier);
assert.equal((await get('/auth/session',am)).role,'am');
assert.ok(await h.login('AM',newPass));
assert.equal((await h.post('/api/daily',{cookie:am,data:daily,requestOrigin:'https://evil.example'})).status,403);
const rotated=await ok(await post('/api/am/rotate-owner',am,{current:newPass}));
assert.ok(rotated.temporaryPassword.length>20);assert.equal((await h.call('/auth/session',{cookie:am})).status,401);
const renewed=await h.login('AM',rotated.temporaryPassword);
assert.equal((await get('/auth/session',renewed)).mustChange,true);assert.equal((await h.call('/api/am/state',{cookie:renewed})).status,403);
console.log('PASS API: two password-only portals, separate AM/shared HUB authentication, retired store sessions, AM privacy, shared store editing, optional kids, preserved historical visitors, selected-code FPOS validation, CAS/audit, five real HQ datasets, backup/restore, session revocation and unchanged AM password.');
