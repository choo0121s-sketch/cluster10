import assert from 'node:assert/strict';await import('../src/domain.js');const D=ClusterDomain;
const mk=(month,n,extra={})=>D.dates(month).map((d,i)=>({date:d,target:100,prior:80,...(i<n?{manualActual:120,units:4,transactions:2,...extra}:{})}));
// 사용자 예시: 남은 6천만 / 남은 목표 5천만 = 120%
assert.equal(D.requiredRatio({target:1e8,actual:4e7,latest:'2026-12-10',missing:0,remainingTarget:5e7,restDays:21}).value,1.2);
let m=D.monthly(mk('2026-12',10),'2026-12','2026-12-10');assert.equal(m.remaining,3100-1200);assert.equal(m.remainingTarget,2100);assert.equal(m.required,1900/2100);assert.equal(m.requiredStatus,'ok');
// 달성 시 음수 대신 achieved
m=D.monthly(D.dates('2026-12').map((d,i)=>({date:d,target:100,...(i<28?{manualActual:200,units:1,transactions:1}:{})})),'2026-12','2026-12-28');assert.equal(m.requiredStatus,'achieved');assert.equal(m.required,null);
// 중간 누락 → 산출 보류
const gap=mk('2026-12',10);delete gap[3].manualActual;m=D.monthly(gap,'2026-12','2026-12-10');assert.equal(m.requiredStatus,'missing');assert.equal(m.required,null);
// 목표 누락 → 보류, 0 목표 → 보류
const nt=mk('2026-12',10);delete nt[20].target;assert.equal(D.monthly(nt,'2026-12','2026-12-10').requiredStatus,'no-target');
const zt=mk('2026-12',10,{manualActual:50}).map(r=>r.date>'2026-12-10'?{...r,target:0}:r);assert.equal(D.monthly(zt,'2026-12','2026-12-10').requiredStatus,'zero-target');
// 입력 없음
assert.equal(D.monthly(mk('2026-12',0),'2026-12','2026-12-10').requiredStatus,'no-input');
// 월말 마지막 날까지 입력·미달성 → no-days
assert.equal(D.monthly(D.dates('2026-12').map(d=>({date:d,target:100,manualActual:50,units:1,transactions:1})),'2026-12','2026-12-31').requiredStatus,'no-days');
// 주차: 월요일 시작, 월 경계 표시, 합계 일치
for(const month of ['2026-12','2027-01','2028-02','2026-11']){const rows=mk(month,15);const w=D.weeks(month,rows,month+'-28');assert.equal(w.reduce((a,x)=>a+x.days.length,0),D.days(month));assert.ok(w.every(x=>new Date(x.monday+'T00:00:00Z').getUTCDay()===1));
 const sumA=w.reduce((a,x)=>a+(x.actual||0),0),sumT=w.reduce((a,x)=>a+(x.target||0),0),mo=D.metrics(rows);assert.equal(sumA,mo.actual);assert.equal(sumT,mo.target);
 assert.equal(w[0].partial,w[0].from!==w[0].monday);}
const jan=D.weeks('2027-01',mk('2027-01',3),'2027-01-31');assert.equal(jan[0].monday,'2026-12-28');assert.equal(jan[0].from,'2027-01-01');assert.ok(jan[0].partial);
// 진행 중 주: 누계 목표 = 입력일 목표만, 전체 목표와 구분
const w2=D.weeks('2026-12',mk('2026-12',9),'2026-12-11')[1];assert.equal(w2.last,'2026-12-09');assert.equal(w2.target,300);assert.equal(w2.fullTarget,700);assert.equal(w2.achievement,1.2);assert.equal(w2.done,false);
// 통합 비율은 합계 기준 (비율 평균 아님)
const a=D.aggregate([{actual:100,target:200},{actual:300,target:200}]);assert.equal(a.achievement,1);
// 기준일 컷: 기준일 이후 입력은 비교에서 제외
const late=D.monthly(mk('2026-12',11),'2026-12','2026-12-10');assert.equal(late.latest,'2026-12-10');assert.equal(late.actual,1200);
console.log('PASS hub2: 잔여기간 필요 목표비(예시 120%, 달성/누락/목표 누락/분모 0/입력 없음/남은 날 없음), 월요일 주차·월 경계·연말연초·윤년 합계 일치, 진행 주 누계 목표 분리, 합계 기준 비율, 기준일 컷.');
const sun=D.weeks('2026-12',mk('2026-12',10),'2026-12-11',0);assert.equal(sun[0].monday,'2026-11-29');assert.equal(sun[1].monday,'2026-12-06');assert.equal(sun.reduce((a,x)=>a+x.days.length,0),31);
assert.equal(D.normalizeChannel('하나로마트'),'마트');assert.equal(D.normalizeChannel('NC'),null);assert.equal(D.normalizeChannel('롯데백화점'),'백화점');
console.log('PASS hub2: 주 시작 요일 변경(일요일), 유통 원문 정규화');
