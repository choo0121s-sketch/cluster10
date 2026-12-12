import assert from 'node:assert/strict';await import('../src/domain.js');const D=globalThis.ClusterDomain;
// 월 2회 정기휴무 매장: 9·23일 원본 빈칸(closedHint), 목표·전년 0원
const m='2026-12',rows=D.dates(m).map(date=>{const d=+date.slice(8),closed=d===9||d===23;return {date,target:closed?0:100,prior:closed?0:90,closedHint:closed,...(d<=12&&!closed?{manualActual:110,units:20,transactions:10,visitors:40,kids:11}:{})};});
const r=D.monthly(rows,m,'2026-12-12');
assert.equal(r.missing,0,'휴무일은 미입력 아님');assert.equal(r.closedDays,1);assert.equal(r.openDays,29);
assert.equal(r.targetTotal,2900);assert.equal(r.forecast,2900*1.1,'예상착지 = 입력일 페이스 × 월 목표');
assert.equal(r.restOpenDays,18,'남은 영업일(13~31일 중 23일 제외)');assert.equal(r.requiredDaily,(2900-1210)/18);
assert.equal(r.remainingTarget,1800);assert.equal(r.required,(2900-1210)/1800,'잔여 목표 합계 기준');
const w=D.weeks(m,rows,'2026-12-12',1)[1];assert.equal(w.gaps,0,'주별 누락에서 휴무 제외');assert.equal(w.closedDays,1);
const w2=D.weeks(m,rows,'2026-12-31',1);assert.equal(w2[0].done,true);
// 목표 0원만으로는 휴무 아님 / 실제 0원 매출은 정상 입력
const x={date:'2026-12-05',target:0,prior:80};assert.equal(D.isClosed(x),false);assert.equal(D.isClosed({...x,closed:true}),true);assert.equal(D.isClosed({date:'2026-12-09',target:0,prior:0,closedHint:true,manualActual:0}),false);
// KPI 합계 기준(단순 평균 아님)
const k=D.metrics([{manualActual:100,transactions:1,units:1,visitors:10,kids:0},{manualActual:300,transactions:5,units:15,visitors:10,kids:30}]);
assert.equal(k.atv,400/6);assert.equal(k.upt,16/6);assert.equal(k.asp,400/16);assert.equal(k.conversion,6/20);assert.equal(k.kidsShare,30/400);
assert.equal(D.metrics([{manualActual:100,transactions:0,units:0}]).atv,null,'분모 0 → 산출 불가');
assert.equal(D.metrics([{manualActual:100,transactions:1,units:1,visitors:null}]).conversion,null,'입점객 미집계 ≠ 0');
console.log('PASS hub3: 정기휴무 판정(원본 빈칸·지정·해제·0원 매출), 영업일·잔여 일평균·필요 목표비, 주별 누락 제외, KPI 합계 기준·분모 0·미집계 구분');
