// 최종 통합 요청(2026-12-14) 7.1 검증표: 가상 데이터
import assert from 'node:assert/strict';await import('../src/domain.js');const D=globalThis.ClusterDomain;const out=[];const row=(...a)=>out.push(a.join(' | '));
// 의지 매출: 30일 달(2026-11), 일 목표 500만 × 20영업일(1~20일) = 1억, 21~30일 휴무. 대상일 11일 → P=5,000만, R=5,000만, M=1억, T=500만
const mk=S=>{const rows=[];for(let d=1;d<=30;d++){const date='2026-11-'+String(d).padStart(2,'0');if(d<=20)rows.push({date,target:5e6,prior:4e6,...(d<=10?{manualActual:S/10}:{})});else rows.push({date,target:0,prior:0});}return rows;};
for(const [S,exp] of [[45e6,55e5],[50e6,5e6],[57.5e6,575e4],[49.99e6,5001000],[50.01e6,5001000]]){const r=D.recommend(mk(S),'2026-11-11');const v=Math.round(r.value);assert.equal(v,exp,'S='+S);row('의지 매출','누계 '+S/1e4+'만',exp,v,r.mode,'PASS');}
// 초과 흐름 유지: 115% 매장이 11일 575만 달성 → 12일도 115%, 575만
{const rows=mk(57.5e6);rows[10].manualActual=575e4;const r=D.recommend(rows,'2026-11-12');assert.equal(Math.round(r.value),575e4);assert.ok(Math.abs(r.rate-1.15)<1e-12);row('초과 유지','11일 575만 달성','575만 · 115%',Math.round(r.value),r.mode,'PASS');}
// 월 첫 영업일 = 일 목표, 실적 0원은 누계에 유효
{const r=D.recommend(mk(0).map(x=>({...x,manualActual:undefined})),'2026-11-01');assert.equal(r.mode,'start');assert.equal(r.value,5e6);row('월 첫 영업일','누계 없음',5e6,r.value,r.mode,'PASS');}
{const rows=mk(50e6);rows[0].manualActual=0;rows[1].manualActual=1e7;const r=D.recommend(rows,'2026-11-11');assert.equal(r.status,'ok');assert.equal(r.done,50e6);}
// 중간 누락 → 보류(0원으로 채우지 않음)
{const rows=mk(50e6);delete rows[4].manualActual;const r=D.recommend(rows,'2026-11-11');assert.equal(r.status,'missing');assert.deepEqual(r.gaps,['2026-11-05']);row('중간 누락','11/05 미입력','보류',r.status,'','PASS');}
// 월 목표 조기 달성 후에도 0원이 아님
{const r=D.recommend(mk(120e6),'2026-11-11');assert.equal(Math.round(r.value),12e6);row('월 목표 조기 달성','누계 1.2억',12e6,Math.round(r.value),r.mode,'PASS');}
// 집중 KPI: W=550만, B=100, A=5만, U=2.00, D=2.5만
{const rows=[];for(let i=1;i<=5;i++)rows.push({date:D.plus('2026-12-15',-[1,4,5,6,7][i-1]),manualActual:5e6,transactions:100,units:200});const b=D.kpiBasis(rows,'2026-12-15');assert.equal(b.ok,true);assert.equal(b.count,100);assert.equal(b.atv,5e4);assert.equal(b.upt,2);assert.equal(b.asp,25000);
 const a=D.focusPlan(55e5,b,'atv'),u=D.focusPlan(55e5,b,'upt'),t=D.focusPlan(55e5,b,'trans');assert.equal(a.goal,55000);assert.equal(u.goal,2.2);assert.equal(u.needUnits,220);assert.equal(u.extraUnits,20);assert.equal(t.goal,110);
 row('집중 KPI','W 550만','55,000원 / 2.20개(220, +20) / 110건',a.goal+'원 / '+u.goal+'개('+u.needUnits+', +'+u.extraUnits+') / '+t.goal+'건','','PASS');
 assert.equal(D.focusPlan(65e5,b,'atv').level,'normal');assert.equal(D.focusPlan(6500001,b,'atv').level,'high');assert.equal(D.focusPlan(5e6,b,'atv').level,'keep');row('130% 경계','650만 / 650만1원','경고 없음 / 경고','normal / high','','PASS');}
// 표본: 평일 4일→대체, 주말 4일 충족, 대체 2일 보류
{const wk=['2026-12-14','2026-12-11','2026-12-10','2026-12-09'].map(d=>({date:d,manualActual:4e6,transactions:100,units:200}));let b=D.kpiBasis(wk,'2026-12-15');assert.equal(b.fallback,true);
 const we=['2026-12-13','2026-12-12','2026-12-06','2026-12-05'].map(d=>({date:d,manualActual:6e6,transactions:120,units:300}));b=D.kpiBasis(we,'2026-12-19');assert.equal(b.fallback,false);assert.equal(b.n,4);
 b=D.kpiBasis(wk.slice(0,2),'2026-12-15');assert.equal(b.ok,false);row('표본','평일4 / 주말4 / 2일','대체 / 충족 / 보류','대체 / 충족 / 보류','','PASS');}
// 입력과 합산: 미입력 2일, 0원 1일, 휴무 1일
{const rows=[];for(let d=1;d<=7;d++){const date='2026-12-0'+d;rows.push(d===2||d===5?{date,target:1e6}:d===3?{date,target:1e6,manualActual:0,transactions:0,units:0}:d===6?{date,closed:true}:{date,target:1e6,manualActual:1e6});}
 let p=D.period(rows,'2026-12-01','2026-12-07','2026-12-07');assert.equal(p.missing,2);assert.equal(p.complete,false);assert.equal(p.actual,3e6);assert.equal(p.entered,4);
 rows[1].manualActual=1;rows[4].manualActual=1;p=D.period(rows,'2026-12-01','2026-12-07','2026-12-07');assert.equal(p.complete,true);row('입력과 합산','미입력2·0원1·휴무1','미입력 2일·입력일 합산 → 채우면 완료','missing 2, 합 300만 → complete','','PASS');}
// 비교 대상: 120/80/60, 목표 100/-/60, 전년 100/100/-
{const day='2026-12-01',ps=[{manualActual:120e4,target:100e4,prior:100e4},{manualActual:80e4,prior:100e4},{manualActual:60e4,target:60e4}].map(x=>D.period([{date:day,...x}],day,day,day));const g=D.aggregate(ps);
 assert.equal(g.actual,260e4);assert.equal(g.achievement,180/160);assert.equal(g.gap,20e4);assert.equal(g.yoy,1);assert.equal(g.yoyGap,0);const pos=ps.filter(p=>p.yoyGap>0).reduce((a,p)=>a+p.yoyGap,0),neg=ps.filter(p=>p.yoyGap<0).reduce((a,p)=>a+p.yoyGap,0);assert.equal(pos,20e4);assert.equal(neg,-20e4);
 row('비교 대상','3개점 하루','260만, 112.5%, +20만, 100%, +20만/−20만/0',g.actual+', '+(g.achievement*100).toFixed(1)+'%, '+g.gap+', '+(g.yoy*100)+'%, '+pos+'/'+neg+'/'+(pos+neg),'','PASS');}
console.log(out.join('\n'));console.log('test-final-integrated PASS');
