// 의지 KPI 추가 개선: 평일/주말 기준, 대체 기준, 자료 부족, 집중 KPI 산출과 올림 검증
import assert from 'node:assert/strict';await import('../src/domain.js');const D=globalThis.ClusterDomain;
const r=(date,act,tr,u,extra={})=>({date,manualActual:act,transactions:tr,units:u,...extra});
// 2026-12: 12-14(월) 평일, 12-12(토)·12-13(일) 주말. 12-11(금)은 평일.
assert.equal(D.dayKind('2026-12-11'),'weekday');assert.equal(D.dayKind('2026-12-12'),'weekend');assert.equal(D.dayKind('2026-12-13'),'weekend');
const days=[];for(let i=1;i<=40;i++)days.push(D.plus('2026-12-15',-i));
const val=d=>D.dayKind(d)==='weekend'?{a:6000000,t:120,u:300}:{a:4000000,t:100,u:200};
const full=days.map(d=>{const v=val(d);return r(d,v.a,v.t,v.u);});
// 평일 대상(12-15 화): 최근 평일 5일 = 12-14,12-11,12-10,12-09,12-08 (12-12·13 주말 제외, 당일 제외)
let b=D.kpiBasis([...full,r('2026-12-15',9e9,1,1)],'2026-12-15');
assert.equal(b.ok,true);assert.equal(b.used,'weekday');assert.equal(b.fallback,false);assert.deepEqual(b.days,['2026-12-14','2026-12-11','2026-12-10','2026-12-09','2026-12-08']);
assert.equal(b.sales,2e7);assert.equal(b.trans,500);assert.equal(b.units,1000);assert.equal(b.count,100);assert.equal(b.atv,40000);assert.equal(b.upt,2);assert.equal(b.asp,20000);
// 주말 대상(12-19 토): 최근 주말 4일 = 12-13,12-12,12-06,12-05
b=D.kpiBasis(full,'2026-12-19');assert.equal(b.used,'weekend');assert.deepEqual(b.days,['2026-12-13','2026-12-12','2026-12-06','2026-12-05']);assert.equal(b.count,120);
// 금요일 대상 = 평일 기준
assert.equal(D.kpiBasis(full,'2026-12-18').used,'weekday');
// 월초·연초: 이전 달·이전 해 자료 연결
const jan=[];for(let i=1;i<=20;i++){const d=D.plus('2027-01-02',-i);const v=val(d);jan.push(r(d,v.a,v.t,v.u));}
b=D.kpiBasis(jan,'2027-01-02');assert.equal(b.used,'weekend');assert.equal(b.days[0],'2026-12-27');assert.equal(b.days.length,4);
b=D.kpiBasis(jan,'2027-01-01');assert.equal(b.used,'weekday');assert.deepEqual(b.days,['2026-12-31','2026-12-30','2026-12-29','2026-12-28','2026-12-25']);
// 정기휴무·미입력·0원·필수값 누락 제외 + 사유 기록
const mixed=full.map(x=>x.date==='2026-12-14'?r(x.date,null,null,null,{closed:true}):x.date==='2026-12-11'?r(x.date,0,0,0):x.date==='2026-12-10'?r(x.date,4e6,null,200):x.date==='2026-12-09'?{date:x.date}:x.date==='2026-12-08'?r(x.date,4e6,100,50):x);
b=D.kpiBasis(mixed,'2026-12-15');assert.equal(b.used,'weekday');assert.deepEqual(b.days,['2026-12-07','2026-12-04','2026-12-03','2026-12-02','2026-12-01']);
assert.deepEqual(b.excluded.map(x=>x.why),['정기휴무','매출 0원','구매건수·판매수량 누락','미입력','판매수량이 구매건수보다 적음']);
// 같은 유형 부족 → 최근 7영업일 통합 대체(28일 안)
const few=full.filter(x=>x.date>='2026-12-10');b=D.kpiBasis(few,'2026-12-15');assert.equal(b.fallback,true);assert.equal(b.used,'mixed');assert.equal(b.sameDays,3);assert.equal(b.days.length,5);assert.equal(b.ok,true);
// 3영업일 미만 → 산출 안 함
b=D.kpiBasis(full.filter(x=>x.date>='2026-12-13'),'2026-12-15');assert.equal(b.ok,false);assert.equal(b.days.length,2);
// 조회 범위 제한: 35일보다 오래된 같은 유형 자료는 쓰지 않음
b=D.kpiBasis(full.filter(x=>x.date<'2026-11-10'),'2026-12-15');assert.equal(b.ok,false);
// 일별 비율 평균이 아니라 합계로 계산
b=D.kpiBasis([r('2026-12-14',1000000,10,10),r('2026-12-11',9000000,90,270),r('2026-12-10',1000000,10,10),r('2026-12-09',1000000,10,10),r('2026-12-08',1000000,10,10)],'2026-12-15');
assert.equal(b.upt,310/130);assert.equal(b.atv,13000000/130);
// 집중 KPI
const B=D.kpiBasis(full,'2026-12-15');// count 100, atv 40000, upt 2, asp 20000, salesDay 4,000,000
let p=D.focusPlan(4400000,B,'trans');assert.equal(p.goal,110);assert.equal(p.extra,10);assert.equal(p.level,'normal');
p=D.focusPlan(4400000,B,'upt');assert.equal(p.goal,2.2);assert.equal(p.extra,0.2);assert.equal(p.needUnits,220);assert.equal(p.extraUnits,20);assert.equal(p.goalAtv,44000);
p=D.focusPlan(4400000,B,'asp');assert.equal(p.goal,22000);assert.equal(p.extra,2000);assert.equal(p.goalAtv,44000);
assert.equal(D.focusPlan(3900000,B,'trans').level,'keep');assert.equal(D.focusPlan(5300000,B,'trans').level,'high');
assert.equal(D.focusPlan(0,B,'trans'),null);assert.equal(D.focusPlan(4e6,{ok:false},'trans'),null);assert.equal(D.focusPlan(4e6,B,'atv').goal,40000);assert.equal(D.focusPlan(4e6,B,'xx'),null);
// 올림 검증: 화면 표시값(유지 지표 반올림 포함)으로 달성해도 의지 매출 이상
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;let checked=0;
for(let k=0;k<3000;k++){const n=3+Math.floor(rnd()*5),rows=[];for(let i=1;i<=n;i++){const t=20+Math.floor(rnd()*300),u=t+Math.floor(rnd()*t*2),a=Math.round(u*(5000+rnd()*40000));rows.push(r(D.plus('2026-12-15',-i),a,t,u));}
 const bb=D.kpiBasis(rows,'2026-12-15');if(!bb.ok)continue;const v=Math.round(bb.salesDay*(0.7+rnd()*0.9));
 const t=D.focusPlan(v,bb,'trans'),u=D.focusPlan(v,bb,'upt'),s=D.focusPlan(v,bb,'asp');
 assert.ok(t.goal*bb.atv>=v-1e-6&&t.goal*t.shown.atv>=v,'구매건수 '+JSON.stringify([v,t.goal,bb.atv]));
 assert.ok(u.shown.count*u.goal*u.shown.asp>=v-1e-6&&bb.count*u.goal*bb.asp>=v-1e-6,'객수량 '+JSON.stringify([v,u.goal]));
 assert.ok(s.shown.count*s.shown.upt*s.goal>=v-1e-6&&bb.count*bb.upt*s.goal>=v-1e-6,'평균단가 '+JSON.stringify([v,s.goal]));
 assert.ok(Number.isInteger(t.goal)&&Number.isInteger(s.goal)&&Math.abs(u.goal*100-Math.round(u.goal*100))<1e-9&&Number.isInteger(u.needUnits));checked++;}
assert.ok(checked>2000);
// 결과: 매출 달성과 KPI 달성 따로
const plan={value:4400000,focus:'trans',focusBase:100,focusGoal:110};
let x=D.focusResult(plan,r('2026-12-15',4500000,105,230));assert.equal(x.hit,false);assert.equal(x.salesHit,true);assert.equal(x.diff,-5);
x=D.focusResult(plan,r('2026-12-15',4300000,112,230));assert.equal(x.hit,true);assert.equal(x.salesHit,false);
x=D.focusResult({...plan,focus:'upt',focusGoal:2.2},r('2026-12-15',4400000,100,220));assert.equal(x.hit,true);
x=D.focusResult({...plan,focus:'asp',focusGoal:22000},r('2026-12-15',4400000,100,200));assert.equal(x.hit,true);assert.equal(x.actual,22000);
assert.equal(D.focusResult({value:1},r('2026-12-15',1,1,1)),null);
assert.equal(D.focusResult(plan,r('2026-12-15',4400000,null,null)).hit,null);
console.log('test-focus-kpi PASS ('+checked+' rounding cases)');
