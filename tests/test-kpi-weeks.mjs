// 본사 핵심지표 주별 이력 서버 경로: 미리보기 차이(새로/같은 값/정정), 재등록 무변화, 정정분만 갱신·기록, HUB 조회 범위, 백업 포함
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import worker from '../dist/server/index.js';import {harness} from './helpers.mjs';
await import('../src/domain.js');await import('../src/importer.js');import {workbook,plus,X} from './fake-kpi.mjs';
const I=globalThis.ClusterImport;const h=await harness(worker);
const am0=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:am0,data:{current:h.initial,next:'0121'}});const am=await h.login('AM','0121');
await h.post('/api/am/hub-password',{cookie:am,data:{next:'10'}});const hub=await h.login('HUB','10');
const post=async(p,c,d)=>{const r=await h.post(p,{cookie:c,data:d});return [r.status,await r.json()];};const get=async(p,c)=>{const r=await h.call(p,{cookie:c});return [r.status,await r.json()];};
const weeks=Array.from({length:12},(_,i)=>plus('2026-09-07',7*i));
const v=(code,w,i,bump=0)=>({actual:1e7+i*1e5+(code.charCodeAt(4)*1000)+bump,units:500+i,transactions:250+i});
const parsed=(bytes)=>{const p=I.parse(X,bytes,{});p.hash=createHash('sha256').update(bytes).digest('hex');return p;};
// 1) 첫 등록: 12주 × 11개점 = 132건 새로 추가
let p=parsed(workbook(weeks,v));let [s,b]=await post('/api/import/preview',am,{parsed:p,filename:'핵심지표_1130주.xlsx'});assert.equal(s,200,JSON.stringify(b));
assert.equal(b.weekDiff.added.length,132);assert.equal(b.weekDiff.changed.length,0);[s]=await post('/api/import/commit',am,{id:b.id});assert.equal(s,200);
const count=()=>h.sql.prepare('SELECT count(*) c FROM cluster_kpi_weeks').get().c;assert.equal(count(),132);
// 2) 같은 파일 재등록 → 409, 가중치 늘지 않음
[s]=await post('/api/import/preview',am,{parsed:p});assert.equal(s,409);assert.equal(count(),132);
// 3) 파일명·시트 순서가 달라도(다른 해시) 같은 값이면 '같은 값'으로만 처리
let p2=parsed(workbook([...weeks].reverse(),(c,w,i)=>v(c,w,weeks.indexOf(w))));[s,b]=await post('/api/import/preview',am,{parsed:p2,filename:'다른이름.xlsx'});assert.equal(s,200);assert.equal(b.weekDiff.same,132);assert.equal(b.weekDiff.added.length,0);
// 4) 정정 자료: 한 매장 한 주 값이 바뀜 → 미리보기에 변경분·영향 매장, 등록 후 그 값만 바뀌고 이전 값·기록 남음
const fix=weeks[5];let p3=parsed(workbook([...weeks,plus(weeks.at(-1),7)],(c,w,i)=>v(c,w,i,c==='MCM018'&&w===fix?5e5:0)));[s,b]=await post('/api/import/preview',am,{parsed:p3});assert.equal(s,200);
assert.equal(b.weekDiff.changed.length,1);assert.deepEqual(b.weekDiff.stores,['MCM018']);assert.equal(b.weekDiff.added.length,11);[s]=await post('/api/import/commit',am,{id:b.id});assert.equal(s,200);
const row=JSON.parse(h.sql.prepare('SELECT data FROM cluster_kpi_weeks WHERE code=? AND week=?').get('MCM018',fix).data);assert.equal(row.actual,v('MCM018',fix,5).actual+5e5);assert.equal(row.prev.actual,v('MCM018',fix,5).actual);
assert.equal(count(),143);const au=h.sql.prepare("SELECT after_data FROM cluster_audit WHERE action='kpi-weeks' ORDER BY created_at DESC").get();assert.equal(JSON.parse(au.after_data).changed,1);
// 5) 공식 자료(주차 1건)에는 주별 이력을 다시 넣지 않음(가볍게)
const off=JSON.parse(h.sql.prepare("SELECT data FROM cluster_official WHERE type='kpi' ORDER BY period DESC").get().data);assert.equal(off.weeks,undefined);assert.equal(off.weekCount,143);
// 6) 조회: HUB는 매장 지정 조회만, AM은 전체
[s,b]=await get('/api/kpi-weeks?code=MCM018',hub);assert.equal(s,200);assert.equal(b.weeks.length,13);assert.ok(b.weeks.find(w=>w.week===fix).corrected);
[s]=await get('/api/kpi-weeks',hub);assert.equal(s,403);[s,b]=await get('/api/kpi-weeks',am);assert.equal(s,200);assert.equal(b.weeks.length,143);
[s]=await get('/api/kpi-weeks?code=MBM016',hub);assert.equal(s,403,'시험 매장 제외');
// 7) 잘못된 이력(월요일 아님, 같은 매장·주 두 번)은 거절
const bad=structuredClone(p3);bad.hash='a'.repeat(64);bad.weeks[0].week='2026-09-08';[s]=await post('/api/import/preview',am,{parsed:bad});assert.equal(s,400);
const dup=structuredClone(p3);dup.hash='b'.repeat(64);dup.weeks.push(dup.weeks[0]);[s]=await post('/api/import/preview',am,{parsed:dup});assert.equal(s,400);
// 8) HUB는 본사 자료 등록 불가
[s]=await post('/api/import/preview',hub,{parsed:p3});assert.equal(s,403);
// 9) 백업에 포함
[s,b]=await get('/api/am/backup',am);assert.equal(s,200);assert.equal(b.tables.cluster_kpi_weeks.length,143);
// 10) 의지 계획에 새 산식 값 보존(개선폭·기준 주차·실행 목표·이론값·버전)
const day=plus(new Date(Date.now()+9*3600e3).toISOString().slice(0,10),1);
[s,b]=await post('/api/will',hub,{code:'MCL034',date:day,plan:{value:3e6,focus:'upt',focusVer:2,focusMode:'challenge',focusGoal:2.04,focusTheory:3.01,focusChallenge:2.04,focusUplift:0.07,upliftWeek:'2026-11-23',upliftFrom:'2026-01-05',upliftN:38,upAtv:0.05,upUpt:0.07,upTrans:0.1,focusExtraUnits:4}});assert.equal(s,200,JSON.stringify(b));
[s,b]=await get('/api/will?code=MCL034&from='+day+'&to='+day,hub);const sv=b.items[0];assert.equal(sv.focusVer,2);assert.equal(sv.focusMode,'challenge');assert.equal(sv.upliftWeek,'2026-11-23');assert.equal(sv.upUpt,0.07);assert.equal(sv.focusTheory,3.01);
[s]=await post('/api/will',hub,{code:'MCL034',date:day,plan:{value:3e6,focusMode:'zzz',upliftWeek:'bad'}});assert.equal(s,200);[s,b]=await get('/api/will?code=MCL034&from='+day+'&to='+day,hub);assert.equal(b.items[0].focusMode,undefined);assert.equal(b.items[0].upliftWeek,undefined);
console.log('PASS kpi-weeks: 첫 등록 132건, 같은 파일 409, 다른 이름 같은 값 무변화, 정정 1건만 갱신·이전 값·기록, 공식 자료 가볍게, HUB 매장 조회만, 잘못된 주차·중복 거절, 백업 포함, 계획에 새 산식 값 보존');
