import assert from 'node:assert/strict';await import('../src/domain.js');const D=globalThis.ClusterDomain;
// 최종 개선안 1: 비교 가능 자료끼리만 목표비·차액·전년비·KPI를 계산한다.
const day=(date,o)=>({date,...o});
// A: 목표·전년 있음 / B: 실적만 있고 목표·전년 미등록 / C: 목표 초과
const A=D.metrics([day('2026-12-01',{manualActual:90,target:100,prior:80,units:9,transactions:3})]);
const B=D.metrics([day('2026-12-01',{manualActual:50})]);
const C=D.metrics([day('2026-12-01',{manualActual:300,target:200,prior:400,units:30,transactions:10})]);
let g=D.aggregate([A,B]);
assert.equal(g.actual,140,'전체 매출은 실적 있는 매장 합계');
assert.equal(g.achievement,0.9,'목표비는 목표 있는 매장만');
assert.equal(g.gap,-10,'목표비 90%면 차액도 부족 10 (B 실적을 섞으면 +40 초과로 잘못 나옴)');
assert.equal(g.target,100);assert.equal(g.targetExcludedStores,1);
assert.equal(g.yoyGap,10,'전년 차액도 같은 대상');assert.equal(g.priorExcludedStores,1);
g=D.aggregate([A,C]);
assert.equal(g.achievement,390/300,'원본 합계 재산출 (단순 평균 1.2 아님)');
assert.equal(g.gap,90);assert.equal(g.yoy,390/480);assert.equal(g.yoyGap,-90);
assert.equal(g.atv,390/13,'객단가 = 매출 합 ÷ 구매건수 합');assert.equal(g.upt,39/13);
// 한 매장 안에서 하루만 목표가 빠져도 나머지 날로 계속 계산
const M=D.metrics([day('2026-12-01',{manualActual:100,target:100,prior:50}),day('2026-12-02',{manualActual:120}),day('2026-12-03',{manualActual:80,target:100,prior:100})]);
assert.equal(M.actual,300);assert.equal(M.target,200);assert.equal(M.achievement,0.9);assert.equal(M.gap,-20);assert.equal(M.targetExcluded,1);
assert.equal(M.yoy,180/150);assert.equal(M.yoyGap,30);
// KPI: 구매건수 없는 날은 객단가에서 제외 (매출만 더하지 않음)
const K=D.metrics([day('2026-12-01',{manualActual:100,transactions:4,units:8}),day('2026-12-02',{manualActual:900})]);
assert.equal(K.atv,25,'객단가는 구매건수가 있는 날 매출만');assert.equal(K.upt,2);
// 0원 실적은 입력, 미입력은 제외, 정기휴무는 미입력 아님
const P=D.period([day('2026-12-01',{manualActual:0,target:100,prior:90}),day('2026-12-02',{closedHint:true}),day('2026-12-03',{target:100})],'2026-12-01','2026-12-03','2026-12-04');
assert.equal(P.actual,0);assert.equal(P.achievement,0);assert.equal(P.closedDays,1);assert.equal(P.missing,1);assert.deepEqual(P.missingDates,['2026-12-03']);
// 실적 없으면 예상 착지·목표 초과 없음
const E=D.monthly([day('2026-12-01',{target:100}),day('2026-12-02',{target:100})],'2026-12','2026-12-10');
assert.equal(E.actual,null);assert.equal(E.forecast,null);assert.equal(E.gap,null);assert.equal(E.cumGap,null);
// 예상 착지 차액도 예상 목표비와 같은 대상
const F=D.aggregate([{actual:10,forecast:300,targetTotal:200},{actual:10,forecast:100}]);
assert.equal(F.forecastGap,100);assert.equal(F.forecastAchievement,1.5);
// 윤년·말일
assert.equal(D.days('2028-02'),29);assert.equal(D.days('2027-02'),28);assert.equal(D.days('2026-12'),31);
console.log('PASS final-agg: 목표비·차액 같은 대상, 전년 차액, 원본 합계 재산출, 매장 내 일부 목표 누락, KPI 짝 자료, 0원·휴무·미입력 구분, 실적 없을 때 예상 착지 없음, 예상 차액, 윤년');
