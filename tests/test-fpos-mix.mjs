// 수기 입력·판매현황 등록 혼합 기준: 매출 누계는 그대로, 객단가·평균단가만 기준 표시 · 집중 KPI 판정은 3차 계획만 상품 매출 · 같은 값 수기→파일은 '기존 동일'로 빠지지 않음. 가상 값만 사용.
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';import {harness} from './helpers.mjs';
await import('../src/domain.js');const D=globalThis.ClusterDomain;
const fp=(gross,bagAmt,prodQty,rcptProd)=>({gross,qty:prodQty+2,bagQty:2,bagAmt,prodAmt:gross-bagAmt,prodQty,rcpt:rcptProd+1,rcptProd,rcptPos:rcptProd,rcptZero:0,rcptNeg:0,rcptBagOnly:1,ver:'fpos-2',fp:'x'});
const manual={date:'2026-12-01',manualActual:1000000,units:40,transactions:20};
const filed={date:'2026-12-02',manualActual:2000000,units:60,transactions:30,src:'fpos',fpos:fp(2000000,2000,60,30)};
const edited={date:'2026-12-03',manualActual:1500000,units:50,transactions:25,src:'fpos',fpos:fp(1490000,1000,50,25)};// 파일 저장 뒤 매출을 직접 고친 날 → 입력 매출 기준
// 매출 누계는 기준과 관계없이 입력 매출 합계
const m=D.metrics([manual,filed,edited]);assert.equal(m.actual,4500000,'매출 누계 정상');
assert.deepEqual(m.kpiMix,{fpos:1,manual:2,mixed:true});
assert.equal(m.atv,(1000000+1998000+1500000)/75,'객단가 = 날짜별 기준 금액 합 ÷ 구매건수');assert.equal(m.asp,(1000000+1998000+1500000)/150);
assert.equal(D.metrics([filed]).kpiMix.mixed,false);assert.equal(D.metrics([manual]).kpiMix.fpos,0);
// 여러 매장 합산에도 혼합 일수 전달
const ag=D.aggregate([D.metrics([manual]),D.metrics([filed])]);assert.deepEqual(ag.kpiMix,{fpos:1,manual:1,mixed:true});assert.equal(ag.actual,3000000);
// 집중 KPI 기준(kpiBasis)에도 혼합 표시
const rows=[];for(let i=1;i<=14;i++){const d=D.plus('2026-12-15',-i);rows.push(i%2?{...manual,date:d}:{...filed,date:d});}
const b=D.kpiBasis(rows,'2026-12-15');assert.ok(b.ok&&b.mix.mixed,'기준 KPI 혼합 표시');
// 판정: 예전(2차) 계획은 매출 실적 그대로, 3차 계획은 판매현황 등록일 상품 매출
assert.equal(D.FOCUS_VER,3);
const old=D.focusResult({focus:'atv',focusGoal:66650,focusVer:2,value:1},filed),neu=D.focusResult({focus:'atv',focusGoal:66650,focusVer:3,value:1},filed);
assert.equal(old.actual,2000000/30);assert.equal(old.hit,true);assert.equal(neu.actual,1998000/30);assert.equal(neu.hit,false,'3차: 쇼핑백 제외로 판정');
assert.equal(D.focusResult({focus:'asp',focusGoal:1,focusVer:3,value:1},manual).actual,1000000/40,'직접 입력일은 입력 매출');
assert.equal(D.focusResult({focus:'atv',focusGoal:1,focusVer:3,value:1},edited).actual,1500000/25,'파일 뒤 직접 고친 날은 입력 매출');
// 서버: 수기 입력 후 같은 매출·수량·건수 파일 → 기존 동일로 건너뛰지 않고 상품 순매출 정보 저장
const h=await harness(worker);const a0=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:a0,data:{current:h.initial,next:'0121'}});const am=await h.login('AM','0121');
await h.post('/api/am/hub-password',{cookie:am,data:{next:'10'}});const hub=await h.login('HUB','10');
h.sql.prepare("INSERT INTO cluster_daily(code,date,data,version,updated_at,updated_by) VALUES('MCL034','2026-12-10',?,1,'t','QA')").run(JSON.stringify({target:1,manualActual:2000000,units:60,transactions:30,kids:5000}));
const sm={...fp(2000000,2000,60,30)};delete sm.ver;delete sm.fp;
let r=await h.post('/api/daily/fpos/batch',{cookie:hub,data:{code:'MCL034',ver:'fpos-2',days:[{date:'2026-12-10',version:1,summary:sm}]}});let j=await r.json();
assert.equal(r.status,200,JSON.stringify(j));assert.equal(j.saved,1);assert.equal(j.same,0,'같은 숫자 수기 입력 → 정보 추가 저장');
const x=JSON.parse(h.sql.prepare("SELECT data FROM cluster_daily WHERE code='MCL034' AND date='2026-12-10'").get().data);assert.equal(x.fpos.prodAmt,1998000);assert.equal(x.kids,5000);assert.equal(D.metrics([{date:'2026-12-10',...x}]).atv,1998000/30);
// 다시 같은 파일 → 이제 기존 동일
r=await h.post('/api/daily/fpos/batch',{cookie:hub,data:{code:'MCL034',ver:'fpos-2',days:[{date:'2026-12-10',version:2,summary:sm}]}});j=await r.json();assert.equal(j.same,1);
// 다른 기기에서 먼저 고친 날(버전 바뀜)을 옛 버전으로 재시도 → 409, 최신 값 덮어쓰지 않음
h.sql.prepare("UPDATE cluster_daily SET data=?,version=5 WHERE code='MCL034' AND date='2026-12-10'").run(JSON.stringify({...x,manualActual:2100000,src:'manual'}));
r=await h.post('/api/daily/fpos/batch',{cookie:hub,data:{code:'MCL034',ver:'fpos-2',days:[{date:'2026-12-10',version:2,summary:{...sm,gross:2200000,prodAmt:2198000}}]}});j=await r.json();
assert.equal(j.failed,1);assert.equal(j.results[0].status,409);assert.equal(JSON.parse(h.sql.prepare("SELECT data FROM cluster_daily WHERE code='MCL034' AND date='2026-12-10'").get().data).manualActual,2100000,'최신 값 유지');
console.log('PASS fpos-mix: 매출 누계 유지·객단가 날짜별 기준·혼합 일수(매장·합산·기준 KPI)·집중 KPI 3차만 상품 매출 판정·수기 같은 값→정보 추가 저장·재등록 동일·다른 기기 수정 409 보호');
