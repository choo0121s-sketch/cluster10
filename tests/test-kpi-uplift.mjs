// 집중 KPI 고도화(12-14): 본사 주간 핵심지표 개선폭, 실행 목표 = min(이론값, 당일 도전값), 판정, 가상 엑셀 이력 읽기
import assert from 'node:assert/strict';await import('../src/domain.js');await import('../src/importer.js');
import {workbook,plus,X,CODES} from './fake-kpi.mjs';
const D=globalThis.ClusterDomain,I=globalThis.ClusterImport;let checks=0;const eq=(a,b,m)=>{assert.deepEqual(a,b,m);checks++;};const near=(a,b,m,e=1e-9)=>{assert.ok(Math.abs(a-b)<=e,m+': '+a+' vs '+b);checks++;};
const W0='2026-01-05';const wk=i=>plus(W0,7*i);
const mk=(n,f)=>Array.from({length:n},(_,i)=>({week:wk(i),...f(i)}));
// 1) 47주 연속 → 10주 묶음 38개, 12개 이상이라 사용
let weeks=mk(47,i=>({actual:1e7+(i%7)*3e5,units:500+(i%5)*20,transactions:250+(i%4)*10}));
let u=D.kpiUplift(weeks,'2026-12-14');eq(u.n,38,'47주 → 38구간');eq(u.ok,true,'38구간 사용');eq(u.firstWeek,wk(0));eq(u.lastWeek,wk(46));
// 2) 손 계산 대조: 첫 묶음
{const win=weeks.slice(0,10),last=win.slice(5);const third=a=>[...a].sort((x,y)=>y-x)[2];const S=k=>last.reduce((a,x)=>a+x[k],0);
 const H=third(win.map(x=>x.actual/x.transactions)),L=S('actual')/S('transactions');near(u.windows[0].up.atv,Math.max(0,H/L-1),'첫 묶음 객단가');
 near(u.windows[0].up.upt,Math.max(0,third(win.map(x=>x.units/x.transactions))-S('units')/S('transactions')),'첫 묶음 객수량 (증가분)');
 near(u.windows[0].up.trans,Math.max(0,third(win.map(x=>x.transactions))/(S('transactions')/5)-1),'첫 묶음 구매건수 (주당 평균 기준)');}
// 3) 동률은 각 주를 한 번씩 셈: 값 [10,10,10,9...] → 세 번째 = 10
{const w=mk(10,i=>({actual:i<3?1000:900,units:10,transactions:100}));const r=D.kpiUplift(w,'2026-12-14');near(r.windows[0].H.atv,10,'동률 3개 → 세 번째 높은 값 10');}
// 4) 하락은 0으로 두고 중앙값에 포함
{const w=mk(21,i=>({actual:1e6*(1+(i>=11?-0.02*(i-10):0)),units:100,transactions:100}));const r=D.kpiUplift(w,'2026-12-14');eq(r.n,12);assert.ok(r.windows.every(x=>x.up.atv>=0));checks++;assert.ok(r.windows.some(x=>x.up.atv===0)||r.median.atv>=0);checks++;}
// 5) 표본 11개(20주) = 사용 안 함, 12개(21주) = 사용
eq(D.kpiUplift(weeks.slice(0,20),'2026-12-14').n,11);eq(D.kpiUplift(weeks.slice(0,20),'2026-12-14').ok,false,'11구간 보류');eq(D.kpiUplift(weeks.slice(0,21),'2026-12-14').ok,true,'12구간 사용');
// 6) 중앙값: 짝수 개면 가운데 두 값 평균
{const r=D.kpiUplift(weeks.slice(0,21),'2026-12-14');const s=r.windows.map(x=>x.up.trans).sort((a,b)=>a-b);near(r.median.trans,(s[5]+s[6])/2,'짝수 중앙값');const r2=D.kpiUplift(weeks.slice(0,22),'2026-12-14');const s2=r2.windows.map(x=>x.up.trans).sort((a,b)=>a-b);near(r2.median.trans,s2[6],'홀수 중앙값');}
// 7) 빠진 주·0분모·공란·충돌은 연속을 끊고 사유를 남김(0으로 채우지 않음)
{const w=weeks.slice(0,30).filter(x=>x.week!==wk(12)).map(x=>x.week===wk(15)?{...x,transactions:0}:x.week===wk(18)?{...x,units:null}:x.week===wk(20)?{...x,conflict:true}:x);const r=D.kpiUplift(w,'2026-12-14');
 eq(r.excluded.map(x=>x.why),['주간 자료 없음','구매건수 0','공란','같은 주차 값 충돌']);eq(r.n,3,'끊긴 구간은 이어 붙이지 않음(0~11주만 10주 이상)');}
// 8) 마감 전 주 제외: asOf가 주 중간이면 그 주는 쓰지 않음
eq(D.kpiUplift(weeks,plus(wk(46),3)).n,37,'진행 중인 주 제외');
// 9) 연도 경계: 2025-12-29 → 2026-01-05 연속
{const w=Array.from({length:12},(_,i)=>({week:plus('2025-11-24',7*i),actual:1e6,units:100,transactions:50}));const r=D.kpiUplift(w,'2026-12-14');eq(r.n,3,'연도 경계 연속');}
// 10) 실행 목표 예시 (요청서 5절)
const bU={ok:true,count:58,atv:40000,upt:1.97,asp:40000/1.97,salesDay:58*40000,unitsDay:58*1.97},up={ok:true,n:38,median:{atv:0.05,upt:0.07,trans:0.10}};
let f=D.focusExec(58*bU.asp*3.01,bU,'upt',up);eq([f.theory,f.exec,f.mode,f.extraUnits],[3.01,2.04,'challenge',4],'객수량 1.97 +0.07 → 2.04, 환산 약 4개');
const judge=(units,tr=58)=>D.focusResult({focus:'upt',focusGoal:f.exec,focusVer:2},{manualActual:1,transactions:tr,units}).hit;eq(judge(118),false,'118개 미달');eq(judge(119),true,'119개 달성');
f=D.focusExec(58*bU.asp*2.00,bU,'upt',up);eq([f.theory,f.exec,f.mode],[2,2,'theory'],'이론값 2.00 → 실행 목표 2.00');
const b2={ok:true,count:60,atv:40000,upt:2,asp:20000,salesDay:2.4e6,unitsDay:120};
f=D.focusExec(5e6,b2,'atv',up);eq([f.exec,f.mode],[42000,'challenge'],'객단가 40,000 +5% → 42,000');f=D.focusExec(5e6,b2,'trans',up);eq([f.exec,f.mode],[66,'challenge'],'구매건수 60 +10% → 66건');
// 이론값이 최근 기준 이하 → 유지, 추가 0
f=D.focusExec(2.0e6,b2,'trans',up);eq([f.mode,f.exec,f.extra],['keep',60,0],'이론값 ≤ 기준 → 최근 수준 유지');
// 개선폭 0 → 유지
f=D.focusExec(5e6,b2,'atv',{ok:true,n:20,median:{atv:0,upt:0,trans:0}});eq([f.mode,f.extra],['keep',0],'개선폭 0 → 유지');
// 표시 단위로 오르지 않으면 유지 (객수량 +0.004 → 2.00)
f=D.focusExec(5e6,b2,'upt',{ok:true,n:20,median:{atv:0,upt:0.004,trans:0}});eq([f.mode,f.exec],['keep',2],'표시 단위 미상승 → 유지');
// 자료 부족 → 판정 보류(목표 없음), 다른 매장 값 대입 안 함
f=D.focusExec(5e6,b2,'atv',{ok:false,n:5});eq([f.mode,f.exec,f.goal],['data',null,null],'자료 부족 → 보류');eq(D.focusResult({focus:'atv',focusVer:2},{manualActual:1,transactions:1}),null,'목표 없으면 판정 안 함');
// 이론값 상한은 올림: 객단가 이론 = ceil(W/B)
f=D.focusExec(40001*60+1,b2,'atv',{ok:true,n:20,median:{atv:0.5,upt:0,trans:0}});eq([f.mode,f.exec],['theory',Math.ceil((40001*60+1)/60)],'이론값 올림 상한');
// 판정은 약속한 목표와 반올림 전 실적: 객단가 41,999.6 < 42,000 미달
eq(D.focusResult({focus:'atv',focusGoal:42000,focusVer:2},{manualActual:419996,transactions:10}).hit,false,'41,999.6원 미달(반올림 안 함)');
// 예전 계획(focusVer 없음)은 예전 방식 그대로
eq(D.focusResult({focus:'atv',focusGoal:42000},{manualActual:419996,transactions:10}).hit,true,'예전 계획은 예전 판정');
// 11) 3,000건 무작위: 실행 목표 ≤ 이론값, ≥ 최근 표시값, 이론 모드면 달성 시 의지 매출 이상
let rnd=7;const R=()=>(rnd=(rnd*1103515245+12345)%2147483648)/2147483648;
for(let i=0;i<3000;i++){const b={ok:true,count:20+R()*120,atv:15000+R()*60000,upt:1.2+R()*1.6};b.asp=b.atv/b.upt;b.salesDay=b.count*b.atv;b.unitsDay=b.count*b.upt;const W=b.salesDay*(0.7+R()*0.9);const u0={ok:true,n:20,median:{atv:R()*0.12,upt:R()*0.15,trans:R()*0.2}};
 for(const k of ['atv','upt','trans']){const g=D.focusExec(W,b,k,u0);if(g.mode!=='keep')assert.ok(g.exec<=g.theory+1e-9,'≤ 이론값');else assert.equal(g.extra,0);assert.ok(g.exec>=g.baseShown-1e-9,'≥ 최근값');if(g.mode==='theory'){const S={count:Math.round(b.count),atv:Math.round(b.atv),asp:Math.round(b.asp)};const sales=k==='atv'?g.exec*b.count:k==='trans'?g.exec*b.atv:g.exec*b.count*b.asp;assert.ok(sales>=W-1,'이론 모드 달성 시 의지 매출 이상');}checks++;}}
// 12) 가상 엑셀: 주별 이력 읽기 (시트 이름 회계연도 보정, 공란 null, 0 유지, 시트 간 충돌, 월간 시트 제외, 담당 외 코드 제외)
const ws=Array.from({length:6},(_,i)=>plus('2025-12-15',7*i));
const bytes=workbook(ws,(code,w,i)=>code==='MCL052'&&w!==ws.at(-1)?null:code==='MBL019'&&w==='2026-01-05'?{actual:'',units:300,transactions:150}:code==='MBL024'&&w==='2026-01-12'?{actual:0,units:0,transactions:0}:{actual:1e7+i*1e5,units:500+i,transactions:250},{fiscal:{'2025-12-15':2026,'2025-12-22':2026,'2025-12-29':2026},extra:[['1월12일주(2026) ',ws[4],99],['A1월13일주(2025)','2025-01-13',7],['11월24일주(2025)','2025-11-24',8]]});
const p=I.parse(X,bytes,{});eq(p.type,'kpi');eq(p.period,ws.at(-1),'최근 주 = 현재 주차');
const by=k=>p.weeks.find(w=>w.code+'|'+w.week===k);
eq([...new Set(p.weeks.map(w=>w.week))],ws,'회계연도 표기 12월29일주(2026) → 2025-12-29 로 정렬, 월간 시트 제외');
eq(p.weeks.some(w=>w.code==='ZZZ999'),false,'담당 외 코드 제외');eq(p.weeks.some(w=>w.week<'2025-12-15'),false,'전년 비교 시트(A로 시작·이전 연도 표기) 제외');eq(p.weeks.filter(w=>w.code==='MCL052').length,1,'롯데 울산은 1주만');
eq(by('MBL019|2026-01-05').actual,null,'공란은 null');eq(by('MBL024|2026-01-12').transactions,0,'실제 0은 0');eq(by('MCL034|2026-01-12').conflict,true,'같은 주차 다른 값 → 충돌');
assert.ok(p.warnings.some(w=>/값이 달라/.test(w)));checks++;
console.log('PASS kpi-uplift ('+checks+' checks): 47주→38구간, 세 번째 높은 값·동률, 하락 0 포함 중앙값, 11/12 표본, 빠진 주·0분모·공란·충돌 끊김, 미마감 제외, 연도 경계, 요청서 예시(2.04·4개·118/119·2.00·42,000·66), 유지·보류·올림, 3,000건 무작위, 가상 엑셀 이력');
