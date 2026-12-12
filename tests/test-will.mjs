import assert from 'node:assert/strict';await import('../src/domain.js');const D=globalThis.ClusterDomain;
const r=(date,act,tr,u)=>({date,manualActual:act,transactions:tr,units:u});
// 최근 7영업일, 원본 합계
const rows=['2026-12-05','2026-12-06','2026-12-07','2026-12-08','2026-12-10','2026-12-11','2026-12-12','2026-12-13'].map((d,i)=>r(d,1000000+i*100000,20,46));rows.push(r('2026-12-09',null,null,null));
let b=D.willBasis(rows,'2026-12-14');assert.equal(b.ok,true);assert.equal(b.days.length,7);assert.equal(b.days.at(-1),'2026-12-06');const sales=[1,2,3,4,5,6,7].reduce((a,i)=>a+1000000+i*100000,0);assert.equal(b.sales,sales);assert.equal(b.trans,140);assert.equal(b.units,322);assert.equal(b.atv,sales/140);assert.equal(b.upt,2.3);assert.equal(b.asp,sales/322);
assert.equal(D.willBasis(rows.slice(0,2),'2026-12-14').ok,false);
assert.equal(D.willBasis([r('2026-12-12',1e6,0,10),r('2026-12-11',1e6,10,0),r('2026-12-10',1e6,10,10)],'2026-12-14').ok,false);
assert.equal(D.willBasis(rows.slice(5,8),'2026-12-14').partial,true);
// 사용자 예시 형태: 의지 3,768,459 / 본사 3,000,000 / 객단가 54,480 / 평균단가 23,670 / 객수량 2.30
b={ok:true,atv:54480,upt:2.3,asp:23670};const p=D.willPlan(3768459,3000000,b);
assert.equal(p.baseCount,56);assert.equal(p.needCount,70);assert.equal(p.extraCount,14);assert.equal(p.needUnits,160);assert.equal(p.willUpt,160/56);assert.equal(p.extraUnits,33);assert.equal(p.stretch,false);
assert.equal(D.willPlan(5e6,3e6,b).stretch,true);assert.equal(D.willPlan(2e6,3e6,b).extraSales,0);assert.equal(D.willPlan(2e6,3e6,b).extraCount,0);
assert.equal(D.willPlan(3e6,0,b),null);assert.equal(D.willPlan(null,3e6,b),null);assert.equal(D.willPlan(3e6,3e6,{ok:false}),null);
console.log('PASS will: 최근 7영업일 원본 합계(객단가·객수량·평균단가), 3일 미만·분모 0 보류, 5일 미만 참고, 구매건수·필요 판매수량·의지 객수량·추가 판매수량 올림, 객수량 30% 초과 경고');
