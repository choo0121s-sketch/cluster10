import assert from 'node:assert/strict';await import('../src/domain.js');const D=globalThis.ClusterDomain;
const r=(date,act,tr)=>({date,manualActual:act,transactions:tr});
let x=D.willAtv([r('2026-12-07',1000000,20),r('2026-11-30',3000000,40),r('2026-12-13',9e6,10)],'2026-12-14');assert.equal(x.basis,'same-weekday');assert.equal(x.atv,4000000/60);
x=D.willAtv([r('2026-12-07',1000000,20),r('2026-12-12',2e6,40),r('2026-12-13',2e6,40)],'2026-12-14');assert.equal(x.basis,'recent');assert.equal(x.atv,5e6/100);
assert.equal(D.willAtv([r('2026-12-13',2e6,40)],'2026-12-14'),null);
assert.equal(D.willAtv([r('2026-12-07',1e6,0),r('2026-11-30',1e6,null)],'2026-12-14'),null);
assert.deepEqual(D.willCounts(3768459,3000000,54480),{need:70,base:56,extra:14});assert.deepEqual(D.willCounts(2e6,3e6,50000),{need:40,base:60,extra:0});assert.equal(D.willCounts(null,1,1),null);
console.log('PASS will: 객단가 기준(최근 4주 같은 요일 2일 이상 → 최근 7영업일 3일 이상 → 없음), 합계÷합계, 구매건수 올림, 추가 건수 0 하한');
