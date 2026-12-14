// 핵심지표 원본에 담당 매장 자료가 없을 때: 정상 매장만 등록, 없는 매장은 경고·판정 보류, 기존 자료 보존(0으로 채우지 않음).
// 같은 매장명이 다른 코드로 있으면(잘못된 매장코드) 등록 중단, 같은 코드 두 행도 중단. 가상 숫자만 사용.
import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import worker from '../dist/server/index.js';import {harness} from './helpers.mjs';
await import('../src/domain.js');await import('../src/importer.js');import {workbook,plus,X} from './fake-kpi.mjs';
const D=globalThis.ClusterDomain,I=globalThis.ClusterImport;const h=await harness(worker);
const am0=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:am0,data:{current:h.initial,next:'0121'}});const am=await h.login('AM','0121');
const post=async(p,c,d)=>{const r=await h.post(p,{cookie:c,data:d});return [r.status,await r.json()];};
const parsed=b=>{const p=I.parse(X,b,{});p.hash=createHash('sha256').update(b).digest('hex');return p;};
const weeks=Array.from({length:14},(_,i)=>plus('2026-08-17',7*i)),last=weeks.at(-1);
const v=(code,w,i,bump=0)=>({actual:1e7+i*1e5+code.charCodeAt(4)*1000+bump,units:500+i,transactions:250+i});
const official=()=>JSON.parse(h.sql.prepare("SELECT data FROM cluster_official WHERE type='kpi' AND period=?").get(last).data);
const wk=(c,w)=>h.sql.prepare('SELECT data FROM cluster_kpi_weeks WHERE code=? AND week=?').get(c,w);
// 1) 같은 주차를 11개점 모두 있는 자료로 먼저 등록
let [s,b]=await post('/api/import/preview',am,{parsed:parsed(workbook(weeks,v)),filename:'full.xlsx'});assert.equal(s,200,JSON.stringify(b));[s]=await post('/api/import/commit',am,{id:b.id});assert.equal(s,200);
const before52=official().rows.find(r=>r.code==='MCL052');assert.ok(before52);
// 2) 정정 파일: 마지막 주에 MCL052 행이 없음(자료 부재) + 다른 매장 한 곳 값 정정
const gone=(c,w,i)=>c==='MCL052'&&w===last?null:v(c,w,i,c==='MCM018'&&w===last?7e5:0);let p=parsed(workbook(weeks,gone));
assert.deepEqual(p.missing,['MCL052']);assert.equal(p.rows.length,10);assert.ok(p.warnings.some(x=>/롯데 울산\(MCL052\).*등록하지 않습니다.*0으로 채우지 않/.test(x)),p.warnings.join('|'));
assert.ok(!p.weeks.some(w=>w.code==='MCL052'&&w.week===last));
[s,b]=await post('/api/import/preview',am,{parsed:p,filename:'missing.xlsx'});assert.equal(s,200,JSON.stringify(b));assert.deepEqual(b.weekDiff.stores,['MCM018']);[s]=await post('/api/import/commit',am,{id:b.id});assert.equal(s,200);
const o=official();assert.equal(o.rows.length,11);const kept=o.rows.find(r=>r.code==='MCL052');assert.equal(kept.kept,true);assert.equal(kept.actual,before52.actual);assert.deepEqual(o.kept,['MCL052']);
assert.equal(o.rows.find(r=>r.code==='MCM018').actual,v('MCM018',last,13,7e5).actual);
assert.equal(JSON.parse(wk('MCL052',last).data).actual,v('MCL052',last,13).actual,'기존 주간 이력 보존');
// 3) 처음 등록하는 주차에서 자료 부재 → 10개점만 등록, MCL052 주간 행 없음(0 아님), 이력 부족이면 판정 보류
const next=plus(last,7),w2=[...weeks,next];p=parsed(workbook(w2,(c,w,i)=>c==='MCL052'&&w===next?null:v(c,w,i)));[s,b]=await post('/api/import/preview',am,{parsed:p});assert.equal(s,200,JSON.stringify(b));[s]=await post('/api/import/commit',am,{id:b.id});assert.equal(s,200);
const o2=JSON.parse(h.sql.prepare("SELECT data FROM cluster_official WHERE type='kpi' AND period=?").get(next).data);assert.equal(o2.rows.length,10);assert.deepEqual(o2.missing,['MCL052']);assert.equal(wk('MCL052',next),undefined);
const few=Array.from({length:3},(_,i)=>({code:'MCL052',week:plus('2026-11-02',7*i),actual:1e7,units:500,transactions:250}));const u=D.kpiUplift(few,'2026-12-14');assert.equal(u.ok,false);
// 4) 잘못된 매장코드: 같은 매장명이 다른 코드로 있으면 등록 중단
assert.throws(()=>I.parse(X,workbook(weeks,(c,w,i)=>c==='MCL052'&&w===last?{...v(c,w,i),code:'MCL099',name:'롯데 울산'}:v(c,w,i)),{}),/매장코드가 등록된 코드와 다릅니다: 롯데 울산 \(원본 MCL099 · 등록 MCL052/);
assert.throws(()=>I.parse(X,workbook(weeks,(c,w,i)=>c==='MCL052'&&w===last?{...v(c,w,i),code:'',name:'롯데 울산점'}:v(c,w,i)),{}),/원본 코드 없음 · 등록 MCL052/);
// 5) 같은 코드 두 행 → 중단
assert.throws(()=>I.parse(X,workbook(weeks,(c,w,i)=>c==='MCL034'&&w===last?[v(c,w,i),v(c,w,i,1)]:v(c,w,i)),{}),/같은 매장코드가 두 번/);
// 6) 담당 매장 자료가 하나도 없으면 중단
assert.throws(()=>I.parse(X,workbook(weeks,(c,w,i)=>w===last?null:v(c,w,i)),{}),/담당 매장 자료가 없습니다/);
// 7) 등록 다음 날부터 적용: 오늘 처음 등록된 주는 오늘 계산에서 빠지고, 오늘 정정된 주는 정정 전 값을 쓴다. 내일은 새 값.
const kst=new Date(Date.now()+9*3600e3).toISOString().slice(0,10),tmr=plus(kst,1);const r18=await h.call('/api/kpi-weeks?code=MCM018',{cookie:am});const ws=(await r18.json()).weeks;assert.ok(ws.every(w=>w.since&&w.updatedAt));
assert.equal(D.kpiWeeksOn(ws,kst).length,0,'오늘 처음 등록 → 오늘은 미적용');assert.equal(D.kpiWeeksOn(ws,tmr).length,ws.length);
const fixed=ws.find(w=>w.week===last);assert.ok(fixed.corrected);assert.equal(fixed.prev.actual,v('MCM018',last,13,7e5).actual,'3)의 파일이 정정 전 값으로 되돌림');
const back=ws.map(w=>({...w,since:'2026-01-01T00:00:00Z'}));const on=D.kpiWeeksOn(back,kst).find(w=>w.week===last);assert.equal(on.actual,v('MCM018',last,13,7e5).actual,'오늘 정정 → 오늘은 정정 전 값');assert.equal(D.kpiWeeksOn(back,tmr).find(w=>w.week===last).actual,v('MCM018',last,13).actual);
console.log('PASS kpi-missing: 등록 다음 날 적용(신규 제외·당일 정정은 이전 값), 자료 부재 매장 경고·미등록(0 아님)·기존 행/이력 보존·판정 보류, 잘못된 코드(다른 코드·코드 없음) 중단, 중복 중단, 전부 없음 중단');
