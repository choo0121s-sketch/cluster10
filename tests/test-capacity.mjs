import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {harness} from './helpers.mjs';
// 무료 요금제 장기 운영 대비: 가벼운 AM 기록 저장, 자동 백업 정리, 나눠 받는 백업, 나눠 하는 복구
const h=await harness(worker);
const get=async(path,cookie)=>(await h.call(path,{cookie})).json();
const ok=async r=>{assert.equal(r.status,200,await r.clone().text());return r.json();};
let am=await h.login('AM',h.initial);
await ok(await h.post('/auth/password',{cookie:am,data:{current:h.initial,next:'Capacity-test-01'}}));
am=await h.login('AM','Capacity-test-01');
const post=(path,data)=>h.post(path,{cookie:am,data});

// 1) GET은 원문 그대로 + 용량 정보, 저장 응답에도 용량 정보
let s=await get('/api/am/state',am);
assert.equal(s.limit,1500000);assert.ok(s.bytes>0&&s.bytes===h.sql.prepare("SELECT length(data) n FROM cluster_state WHERE id='am'").get().n);
s.state.notes.push({id:'N1',body:'용량 시험 메모'});
let ack=await ok(await post('/api/am/state',s));
assert.equal(ack.revision,s.revision+1);assert.ok(ack.bytes>s.bytes);assert.equal(ack.limit,1500000);
// 스냅샷 형식은 이전과 같음 {state,revision,updatedAt}
const snaps=(await get('/api/am/snapshots',am)).snapshots;
const snap=await get('/api/am/snapshot?id='+snaps[0].id,am);
assert.equal(snap.revision,s.revision);assert.deepEqual(snap.state,s.state.notes.length&&{...s.state,notes:s.state.notes.slice(0,-1)});assert.equal(typeof snap.updatedAt,'string');

// 2) 위험한 키는 원문 검사와 이스케이프 우회 모두 차단, 매장 삭제 차단, 1.5MB 초과 차단
let cur=await get('/api/am/state',am);
for(const raw of ['{"revision":'+cur.revision+',"state":{"__proto__":{"x":1}}}','{"revision":'+cur.revision+',"state":{"\\u005f_proto__":{"x":1}}}']){
 const r=await h.post('/api/am/state',{cookie:am,raw,type:'application/json'});assert.equal(r.status,400,raw);
}
assert.equal((await post('/api/am/state',{revision:cur.revision,state:{...cur.state,stores:cur.state.stores.slice(1)}})).status,400);
assert.equal((await post('/api/am/state',{revision:cur.revision,state:{...cur.state,notes:[{id:'BIG',body:'가'.repeat(1500001)}]}})).status,413);
assert.equal((await get('/api/am/state',am)).revision,cur.revision);
// 인라인 사진은 여전히 첨부로 분리
cur.state.photos={P1:'data:image/png;base64,'+Buffer.from([137,80,78,71,1,2,3]).toString('base64')};
ack=await ok(await post('/api/am/state',cur));
assert.match((await get('/api/am/state',am)).state.photos.P1,/^\/api\/am\/file\//);

// 3) 자동 백업 정리: 최근 30개 + 최근 30일 하루 1개만 남김
h.sql.exec('DELETE FROM cluster_snapshots');
const old=Date.now()-40*86400000;
for(let i=0;i<50;i++){const id='old'+i,t=new Date(old+i*3600000).toISOString();await h.env.BUCKET.put('snapshots/'+id+'.json','{}');h.sql.prepare("INSERT INTO cluster_snapshots(id,kind,object_key,created_at,revision) VALUES(?,'am-state',?,?,1)").run(id,'snapshots/'+id+'.json',t);}
for(let d=1;d<=3;d++)for(let i=0;i<3;i++){const id='day'+d+'-'+i,t=new Date(Date.now()-d*86400000+i*60000).toISOString();await h.env.BUCKET.put('snapshots/'+id+'.json','{}');h.sql.prepare("INSERT INTO cluster_snapshots(id,kind,object_key,created_at,revision) VALUES(?,'am-state',?,?,1)").run(id,'snapshots/'+id+'.json',t);}
h.sql.prepare("INSERT INTO cluster_snapshots(id,kind,object_key,created_at,revision) VALUES('keep-restore','before-restore','snapshots/keep-restore.json',?,1)").run(new Date(old).toISOString());
for(let i=0;i<4;i++){cur=await get('/api/am/state',am);cur.state.notes.push({id:'P'+i,body:'정리 시험'});await ok(await post('/api/am/state',cur));}
const left=h.sql.prepare("SELECT id FROM cluster_snapshots WHERE kind='am-state' ORDER BY created_at DESC").all().map(r=>r.id);
assert.equal(left.length,30,'최근 30개만 남아야 함');
assert.ok(!left.some(id=>id.startsWith('old0')),'40일 전 자동 백업은 삭제');
assert.ok(h.sql.prepare("SELECT 1 FROM cluster_snapshots WHERE id='keep-restore'").get(),'복구 전 백업은 유지');
assert.equal(h.env.BUCKET.data.has('snapshots/old0.json'),false,'보관함 파일도 삭제');
// 30개를 넘는 오래된 것 중 최근 30일 하루 마지막 1개는 보존
for(let i=0;i<30;i++){cur=await get('/api/am/state',am);cur.state.notes.push({id:'Q'+i,body:'x'});await ok(await post('/api/am/state',cur));}
const kept=h.sql.prepare("SELECT id FROM cluster_snapshots WHERE kind='am-state'").all().map(r=>r.id);
for(let d=1;d<=3;d++){assert.ok(kept.includes('day'+d+'-2'),'하루 마지막 백업 보존 '+d);assert.ok(!kept.includes('day'+d+'-0'),'하루 중간 백업 삭제 '+d);}
assert.equal(kept.filter(id=>id.startsWith('old')).length,0);

// 4) 나눠 받는 백업 = 한 번에 받는 백업
const days=[];for(let i=0;i<700;i++){const date=new Date(Date.UTC(2025,0,1)+i*86400000).toISOString().slice(0,10);days.push(date);h.sql.prepare("INSERT INTO cluster_daily(code,date,data,version,updated_at,updated_by) VALUES('MCL034',?,?,1,?,'HUB')").run(date,JSON.stringify({manualActual:1000+i,units:3}),new Date().toISOString());}
for(let i=0;i<450;i++)h.sql.prepare("INSERT INTO cluster_audit(id,actor,action,subject,before_data,after_data,created_at) VALUES(?,?,?,?,?,?,?)").run('A'+i,'HUB','daily','MCL034|'+days[i],null,'{"x":1}',new Date().toISOString());
const full=await get('/api/am/backup',am);
const manifest=await get('/api/am/backup/manifest',am);
assert.deepEqual(manifest.tables,Object.keys(full.tables));
const paged={};let requests=0;
for(const t of manifest.tables){paged[t]=[];let after=0;for(;;){const p=await get('/api/am/backup/page?table='+t+'&after='+after,am);requests++;paged[t].push(...p.rows);if(p.next==null)break;after=p.next;}}
for(const t of manifest.tables)assert.deepEqual(paged[t],full.tables[t],t);
assert.ok(requests>manifest.tables.length,'여러 조각으로 나뉘어야 함');
assert.equal((await h.call('/api/am/backup/page?table=cluster_accounts&after=0',{cookie:am})).status,400);
const hub=await h.login('HUB',h.hubInitial);
for(const p of ['/api/am/backup/manifest','/api/am/backup/page?table=cluster_daily&after=0'])assert.equal((await h.call(p,{cookie:hub})).status,403);
assert.equal((await h.post('/api/am/restore/chunk',{cookie:hub,data:{confirm:'RESTORE',table:'cluster_daily',rows:[]}})).status,403);

// 5) 첨부 존재 확인
const fileId=(await get('/api/am/state',am)).state.photos.P1.split('/').pop();
assert.deepEqual((await ok(await post('/api/am/files/known',{ids:[fileId,'nope']}))).known,[fileId]);

// 6) 나눠 하는 복구: 백업 시점 값으로 되돌림, 이후 추가된 다른 기록 유지, 잘못된 조각은 거부
const backup={format:'cluster10-backup',schema:1,tables:paged};
h.sql.prepare("UPDATE cluster_daily SET data=? WHERE code='MCL034' AND date=?").run(JSON.stringify({manualActual:1}),days[0]);
h.sql.prepare("INSERT INTO cluster_daily(code,date,data,version,updated_at,updated_by) VALUES('MCL034','2027-06-01','{\"manualActual\":5}',1,?,'HUB')").run(new Date().toISOString());
cur=await get('/api/am/state',am);cur.state.notes.push({id:'AFTER',body:'백업 이후 메모'});await ok(await post('/api/am/state',cur));
const bad=structuredClone(paged.cluster_daily.slice(0,2));bad[1].date='2026-02-31';
assert.equal((await post('/api/am/restore/chunk',{confirm:'RESTORE',table:'cluster_daily',rows:bad})).status,400);
assert.equal(JSON.parse(h.sql.prepare("SELECT data FROM cluster_daily WHERE code='MCL034' AND date=?").get(days[0]).data).manualActual,1,'거부된 조각은 반영 안 됨');
assert.equal((await post('/api/am/restore/chunk',{confirm:'RESTORE',table:'cluster_accounts',rows:[]})).status,400);
let count=0;
for(const t of manifest.restoreTables){const rows=backup.tables[t]||[];for(let i=0;i<rows.length;i+=250){const chunk=rows.slice(i,i+250);await ok(await post('/api/am/restore/chunk',{confirm:'RESTORE',table:t,rows:chunk}));count+=chunk.length;}}
const amRow=backup.tables.cluster_state.find(r=>r.id==='am');
const fin=await ok(await post('/api/am/restore/finish',{confirm:'RESTORE',state:JSON.parse(amRow.data),count}));
assert.ok(fin.snapshotId);
assert.equal(JSON.parse(h.sql.prepare("SELECT data FROM cluster_daily WHERE code='MCL034' AND date=?").get(days[0]).data).manualActual,1000);
assert.ok(h.sql.prepare("SELECT 1 FROM cluster_daily WHERE date='2027-06-01'").get(),'백업 이후 다른 날짜 기록 유지');
const after=await get('/api/am/state',am);
assert.ok(!after.state.notes.some(n=>n.id==='AFTER'),'AM 기록은 백업 시점으로');
const pre=await get('/api/am/snapshot?id='+fin.snapshotId,am);assert.ok(pre.state.notes.some(n=>n.id==='AFTER'),'복구 직전 AM 기록은 자동 백업에 보존');
assert.equal(h.sql.prepare("SELECT kind FROM cluster_snapshots WHERE id=?").get(fin.snapshotId).kind,'before-restore');
assert.ok(h.sql.prepare("SELECT 1 FROM cluster_audit WHERE action='restore' AND subject=?").get(fin.snapshotId));
// 같은 조각을 다시 보내도 안전(덮어쓰기)
await ok(await post('/api/am/restore/chunk',{confirm:'RESTORE',table:'cluster_daily',rows:paged.cluster_daily.slice(0,5)}));
assert.equal(h.sql.prepare("SELECT count(*) n FROM cluster_daily WHERE code='MCL034'").get().n,701);

// 7) 보관함 사용량과 무료 1GB 보호(KV일 때만)
let usage=await get('/api/am/storage',am);assert.equal(usage.kvLimit,null);assert.ok(usage.files.count>=1&&usage.snapshots.count>0&&usage.stateBytes>0);
h.env.BUCKET.limitBytes=1e9;h.sql.prepare("INSERT INTO cluster_files(id,name,mime,size,created_at,owner) VALUES('big','입점이력.xlsx','application/pdf',899999990,?,'AM')").run(new Date().toISOString());
const pdf=new TextEncoder().encode('%PDF-1.4 fake');
const full413=await h.post('/api/am/upload',{cookie:am,raw:pdf,type:'application/pdf'});assert.equal(full413.status,413);assert.match((await full413.json()).error,/구글드라이브/);
h.sql.prepare("UPDATE cluster_files SET size=1000 WHERE id='big'").run();
await ok(await h.post('/api/am/upload',{cookie:am,raw:pdf,type:'application/pdf'}));
usage=await get('/api/am/storage',am);assert.equal(usage.kvLimit,1e9);
// 8) 변경 이력 색인
assert.ok(h.sql.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='cluster_audit_subject'").get());
console.log('PASS capacity: raw state load, light save with size meter, unsafe-key guard, snapshot pruning (30 recent + daily 30d), paged backup equals full backup, known-file check, chunked restore, storage meter and 1GB guard, audit index.');
