import assert from 'node:assert/strict';
await import('../src/domain.js');const D=globalThis.ClusterDomain;
// 전년 동요일 비교
let c=D.priorCompare(2423310,{prior:2500000},[]);assert.equal(c.status,'ok');assert.equal(c.diff,-76690);assert.ok(Math.abs(c.rate-0.969324)<1e-6);
c=D.priorCompare(2423310,{prior:2000000},[]);assert.equal(c.diff,423310);assert.ok(c.rate>1);
c=D.priorCompare(1000,{prior:1000},[]);assert.equal(c.rate,1);assert.equal(c.diff,0);
assert.equal(D.priorCompare(1000,{prior:0},[]).status,'zero');assert.equal(D.priorCompare(1000,{prior:0},[]).rate,null);
assert.equal(D.priorCompare(1000,{prior:0,closedHint:true,closed:false},[]).status,'closed');
assert.equal(D.priorCompare(1000,{},[{prior:5}]).status,'none');
assert.equal(D.priorCompare(1000,{},[{prior:0},{}]).status,'new');
assert.equal(D.priorCompare(null,{prior:900},[]).rate,null);
// 마감 월: 월말 미입력까지 센다, 휴무 제외
const rows=D.dates('2026-11').map((date,i)=>({code:'X',date,target:1000,prior:900,...(i<27?{manualActual:1100,transactions:10,units:25}:{})}));rows[10]={...rows[10],manualActual:undefined,closed:true};
const m=D.monthClose(rows,'2026-11',{});assert.deepEqual(m.gaps,['2026-11-28','2026-11-29','2026-11-30']);assert.equal(m.closedDays,1);assert.equal(m.actual,26*1100);assert.equal(m.targetTotal,30000);assert.equal(m.targetGap,26*1100-30000);assert.equal(m.yoyGap,26*1100-26*900);
assert.equal(D.monthClose([],'2026-11',{}).actual,null);
console.log('PASS month board: prior-weekday compare (ok/zero/closed/none/new, exact won diffs), month close (gaps to month end, closed excluded, final achievement)');
