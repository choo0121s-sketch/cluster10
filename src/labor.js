'use strict';
// 인건비 공통 계산(1차, 2026-12-26). 화면·서버·엑셀 읽기가 같은 식을 쓴다.
// 매출과 예상 착지는 SALES HUB 값(D.monthly)만 쓰고, MWS 안의 매출은 대조용으로만 본다. 반올림은 표시할 때만 한다.
globalThis.ClusterLabor=(()=>{
 const D=globalThis.ClusterDomain,{finite,ratio}=D,VAT=1.1;
 const sum=(a,from=0,to=Infinity)=>{let t=0;for(let i=from;i<Math.min(a.length,to);i++)t+=a[i]||0;return t;};
 const dayOf=d=>Number(d.slice(8));
 const REASONS=['채용 지연','채용 취소','중도 퇴사','신규 채용','근무시간 조정','추가 인력 투입','기타'];

 // ── 저장 허용 항목: 여기에 없는 값은 서버가 받지 않는다(직원 이름·급여·입퇴사일·개인 스케줄 유입 차단) ──
 const PLAN_NUM=['target','budget','rate','plan','rowTotal'],PLAN_DAYS=['cost','hours','avail','work'],STAFF=['own','contract','ar','arActive'];
 const r4=v=>Math.round(v*1e4)/1e4;
 function cleanPlan(x,month){const bad=m=>{throw Error(m);};if(!x||typeof x!=='object'||Array.isArray(x))bad('인력계획 집계를 확인해 주세요.');
  const extra=Object.keys(x).filter(k=>![...PLAN_NUM,...PLAN_DAYS,'staff'].includes(k));if(extra.length)bad('저장할 수 없는 항목이 들어 있습니다.');
  const n=D.days(month),out={};
  for(const k of PLAN_NUM){const v=x[k];if(v===null||v===undefined){out[k]=null;continue;}if(!finite(v)||v<0||v>1e12)bad('인력계획의 금액을 확인해 주세요.');out[k]=k==='rate'?v:r4(v);}
  for(const k of PLAN_DAYS){const a=x[k];if((k==='avail'||k==='work')&&(a===null||a===undefined)){out[k]=null;continue;}if(!Array.isArray(a)||a.length!==n||a.some(v=>!finite(v)||v<0||v>1e10))bad('일별 '+({cost:'계획 인건비',hours:'인시',avail:'가용 인원',work:'근무 인원'})[k]+' 값이 '+n+'일치가 아니거나 잘못되었습니다.');out[k]=a.map(r4);}
  const s=x.staff||{};if(typeof s!=='object'||Object.keys(s).some(k=>!STAFF.includes(k)))bad('저장할 수 없는 항목이 들어 있습니다.');
  out.staff={};for(const k of STAFF){const v=s[k];if(v===null||v===undefined){out.staff[k]=null;continue;}if(!Number.isInteger(v)||v<0||v>999)bad('인원 수를 확인해 주세요.');out.staff[k]=v;}
  if(!(sum(out.cost)>0))bad('일별 계획 인건비 합계가 0원입니다.');
  return out;}

 // ── 자동 검사 항목 ── stop=등록 불가, hold=등록은 되지만 운영 판단·합산에서 뺌, note=인건비 금액에 영향 없는 안내, ok=문제 없음.
 // 서버에는 항목 이름과 건수(n)만 보낸다. 등록 뒤에도 계획 버전에 그대로 남는다.
 const CHECKS={
  store:['stop','매장이 확인되지 않습니다'],notours:['stop','담당 매장이 아닙니다'],month:['stop','선택한 달의 시트가 없습니다'],days:['stop','날짜가 그 달 일수와 맞지 않습니다'],
  cells:['stop','계산 결과가 비어 있거나 오류입니다'],dup:['stop','같은 매장 파일이 두 개 이상입니다'],
  diff:['hold','월 계획 인건비와 일별 합계가 다릅니다'],daysum:['hold','인건비 합계가 서로 맞지 않습니다'],blank:['hold','근무계획이 비어 있는 날이 있습니다'],prejoin:['hold','입사일 전에 근무가 들어 있습니다'],postleave:['hold','퇴사일 뒤에 근무가 들어 있습니다'],
  zeropay:['hold','근무는 있는데 인건비가 0원입니다'],arhours:['hold','아르바이트 근무시간이 이상합니다'],pastold:['hold','지난 날짜에 이전 계획의 오류 금액이 남아 있습니다'],
  storename:['note','매장코드와 매장명이 서로 다릅니다'],nameonly:['note','파일에 매장코드가 없어 매장명으로 찾았습니다'],nobudget:['note','본사 가용인건비가 아직 등록되지 않았습니다'],
  budget:['note','본사 가용인건비와 MWS의 월 목표 인건비가 다릅니다'],rate:['note','본사 목표 인건비율과 MWS의 목표율이 다릅니다'],target:['note','SALES HUB 월 매출 목표와 MWS의 매출 목표가 다릅니다'],notarget:['note','SALES HUB에 이 달 매출 목표가 없어 비교하지 못했습니다'],
  salesum:['note','MWS의 일별 매출 목표 합계가 월 매출 목표와 다릅니다'],arnone:['note','아르바이트 명단에 있지만 근무시간이 없습니다'],idle:['note','직원 명단에 있지만 근무계획과 인건비가 없습니다'],mark:['note','알 수 없는 근무 표시가 있습니다'],replace:['note','이미 등록된 계획과 내용이 다릅니다'],
  same:['ok','이미 등록된 내용과 같습니다']};
 // 엑셀이 계산한 값끼리 견줄 때 봐주는 차이(원). 직원마다 생기는 원 단위 반올림이 쌓인 정도는 오류로 보지 않는다.
 const TOL=100,DAY_TOL=10;
 const RANK=['stop','hold','note','ok'];
 function cleanChecks(list){const out=[];for(const c of Array.isArray(list)?list.slice(0,30):[]){if(!c||!Object.hasOwn(CHECKS,c.id)||out.some(x=>x.id===c.id))continue;out.push(Number.isInteger(c.n)&&c.n>0&&c.n<1e4?{id:c.id,n:c.n}:{id:c.id});}return out;}
 const levelOf=list=>RANK[Math.min(3,...list.map(c=>RANK.indexOf(CHECKS[c.id][0])))];
 const LEVEL={ok:'정상',note:'안내',hold:'판단 보류',stop:'등록 불가',none:'미등록'};
 const holdsIn=list=>(list||[]).filter(c=>CHECKS[c.id]?.[0]==='hold');

 // 화면이 가진 기준(본사 가용인건비·HUB 매출 목표·기존 계획)과 파일 집계를 대조한다. facts.checks = 파일 안에서 찾은 문제.
 function judge(facts,{budget,hubTarget,current}={}){const out=[...(facts.checks||[])],p=facts.plan,add=(id,o={})=>out.push({id,...o});if(!p)return {checks:out,level:levelOf(out)};
  if(!budget)add('nobudget');else{if(finite(p.budget)&&Math.abs(p.budget-budget.budget)>1)add('budget',{a:budget.budget,b:p.budget});if(finite(p.rate)&&Math.abs(p.rate-budget.rate)>0.00005)add('rate',{a:budget.rate,b:p.rate});}
  if(!finite(hubTarget))add('notarget');else if(finite(p.target)&&Math.abs(p.target-hubTarget)>1000)add('target',{a:hubTarget,b:p.target});
  if(current){add(samePlan(p,current)?'same':'replace');}
  return {checks:out,level:levelOf(out)};}
 const samePlan=(a,b)=>!!a&&!!b&&['cost','hours'].every(k=>a[k]?.length===b[k]?.length&&a[k].every((v,i)=>Math.abs(v-b[k][i])<0.01))&&Math.abs((a.plan||0)-(b.plan||0))<0.01;

 // ── 기준일 ── 이번 달은 한국시간 어제까지, 지난달은 말일까지 매출이 다 있어야 확정이다. 정기휴무와 0원 입력은 미입력이 아니다.
 const refOf=(month,today=D.today())=>{const end=D.dates(month).at(-1),y=D.plus(today,-1);return y<month+'-01'?'':y<end?y:end;};
 function basisOf(m,month,ref){const latest=m?.latest||'',to=ref>latest?ref:latest,by=new Map((m?.days||[]).map(r=>[r.date,r])),gaps=to?D.between(month+'-01',to).filter(d=>{const r=by.get(d);return !r||(!finite(D.actual(r))&&!D.isClosed(r));}):[];
  // 인건비 누계 끝날 = 매출이 확인된 마지막 날. 뒤쪽 정기휴무일은 매출이 없어도 확인된 날이므로 포함한다.
  const after=gaps.find(d=>d>latest),basis=!latest?'':after?D.plus(after,-1):to;return {latest,ref,gaps,basis,inner:gaps.some(d=>d<basis)};}

 // ── 휴무일 매출 목표 ── HUB 예상 착지 = 입력일 실적 ÷ 입력일 목표 × 월 목표 합계. 정기휴무일에 목표가 남아 있으면 그 금액이 월 목표에만 들어가 착지가 커진다.
 // HUB 산식은 그대로 두고, 인건비에서는 그런 달을 판단 보류로 둔다(이미 지난 휴무일과 앞으로 올 휴무일 모두).
 const shutTargets=days=>(days||[]).filter(r=>D.isClosed(r)&&finite(r.target)&&r.target>0).map(r=>({date:r.date,target:r.target}));

 // ── 계산식 ①~⑩ ──
 // m: D.monthly 결과(HUB), budget:{budget,rate}, initial/current: 저장된 계획(current.checks = 등록할 때 남은 검사 항목), ref: 확인해야 할 마지막 날
 function calc({month,m,budget,initial,current,ref=refOf(month)}){
  const rate=finite(budget?.rate)&&budget.rate>0?budget.rate:null,avail=finite(budget?.budget)?budget.budget:null;
  const plan0=initial?sum(initial.cost):null,plan=current?sum(current.cost):null,{latest,gaps,basis,inner}=basisOf(m,month,ref),missing=gaps.length;
  const sales=latest&&finite(m?.actual)?m.actual:null,forecast=finite(m?.forecast)?m.forecast:null,target=finite(m?.targetTotal)?m.targetTotal:null;
  const cost=current&&basis?sum(current.cost,0,dayOf(basis)):null;                          // ① 누계 계획 인건비(매출과 같은 기간)
  const cumRate=inner?null:ratio(cost,sales===null?null:sales/VAT);                          // ② 누계 인건비율(중간에 빈 날이 있으면 계산하지 않음)
  const expRate=ratio(plan,forecast===null?null:forecast/VAT);                               // ④ = ③ ÷ (예상 착지 ÷ 1.1)
  const fit=forecast!==null&&rate!==null?forecast/VAT*rate:null;                             // ⑤ 착지 기준 적정 인건비
  const room=fit!==null&&plan!==null?fit-plan:null;                                         // ⑥ 여유(+)·초과(−)
  const budgetRoom=avail!==null&&plan!==null?avail-plan:null;                               // ⑦ 본사 가용 − 월 예상
  const need=plan!==null&&rate!==null?plan/rate*VAT:null;                                   // ⑧ 목표율 유지 필요 월매출
  const more=need!==null&&forecast!==null?need-forecast:null;                               // ⑨ 추가 필요 매출(0 이하면 없음)
  const base0=target!==null?target:finite(initial?.target)?initial.target:null;
  const rate0=ratio(plan0,base0===null?null:base0/VAT),mws=holdsIn(current?.checks),shut=shutTargets(m?.days);
  // 월 마감이 끝났으면(말일까지 빠짐없음) 예상 착지는 실제 월 매출과 같아야 한다. 1원 넘게 다르면 판단하지 않는다.
  const closed=!!basis&&!missing&&basis===D.dates(month).at(-1),closeGap=closed&&forecast!==null&&sales!==null&&Math.abs(forecast-sales)>1?forecast-sales:0;
  const holds=[!budget&&'nobudget',!current&&'noplan',target===null&&'notarget',latest&&missing?'missing':!latest||forecast===null?'nosales':forecast<=0?'zero':'',shut.length?'shut':closeGap?'closegap':'',mws.length&&'mws'].filter(Boolean);
  return {month,rate,avail,plan0,plan,rate0,budgetGap0:avail!==null&&plan0!==null?avail-plan0:null,latest,basis,ref,gaps,missing,sales,forecast,target,cost,cumRate,cumDiff:cumRate!==null&&rate!==null?cumRate-rate:null,
   expRate,diff:expRate!==null&&rate!==null?expRate-rate:null,fit,room,budgetRoom,need,more,planDiff:plan!==null&&plan0!==null?plan-plan0:null,provisional:holds.length>0,hold:holds[0]||'',holds,mws,shut,closed,closeGap,changed:!!(initial&&current&&initial.id!==current.id)};}
 const HOLD={nobudget:'본사 기준 미등록',noplan:'MWS 미등록',notarget:'매출 목표 미등록',nosales:'매출 입력 전',missing:'매출 미입력',zero:'매출 0원',shut:'휴무일 목표 확인',closegap:'마감 매출 불일치',mws:'MWS 확인 필요'};
 const md=d=>Number(d.slice(5,7))+'.'+d.slice(8);
 const some=a=>a.slice(0,3).map(md).join(', ')+(a.length>3?' 외 '+(a.length-3)+'일':'');
 const holdText=(c,k=c.hold,full=false)=>k==='missing'?'매출 '+c.missing+'일 미입력'+(full?'('+some(c.gaps)+')':''):k==='shut'&&full?'정기휴무일 '+c.shut.length+'일에 매출 목표가 남아 있음('+some(c.shut.map(x=>x.date))+')':k==='closegap'&&full?'마감 실적과 예상 착지가 다름':k==='mws'&&full?'MWS 확인 필요: '+c.mws.map(x=>CHECKS[x.id][1]).join(', '):HOLD[k]||'계산 자료 부족';
 // 판단은 세 가지뿐이다: 초과 예상 / 목표율 이내 / 자료 확인 필요. ±몇 %p 폭이나 채용 결론은 넣지 않는다.
 const direction=c=>c.hold||!finite(c.diff)?'hold':c.diff>0?'over':'in';

 // 공식 합산: 자료가 모두 확인된 매장만, 누계와 예상 모두 같은 매장으로 더한다. 비율은 합계를 다시 나눈다(매장별 비율 평균 금지).
 function cluster(list){const on=list.filter(x=>direction(x.c)!=='hold'),has=on.length>0,add=(a,f)=>a.reduce((t,x)=>t+f(x.c),0),all=list.filter(x=>x.c.avail!==null);
  const fit=add(on,c=>c.fit),plan=add(on,c=>c.plan),netF=add(on,c=>c.forecast/VAT),netS=add(on,c=>c.sales/VAT),v=(x)=>has?x:null;
  return {total:list.length,n:on.length,cumRate:ratio(v(add(on,c=>c.cost)),netS),cumTarget:ratio(v(add(on,c=>c.sales/VAT*c.rate)),netS),expRate:ratio(v(plan),netF),expTarget:ratio(v(fit),netF),
   sales:v(add(on,c=>c.sales)),cost:v(add(on,c=>c.cost)),forecast:v(add(on,c=>c.forecast)),plan:v(plan),fit:v(fit),avail:v(add(on,c=>c.avail)),availAll:all.length?add(all,c=>c.avail):null,availN:all.length,room:v(fit-plan),over:on.filter(x=>x.c.diff>0).length,excluded:list.filter(x=>!on.includes(x)).map(x=>({code:x.code,why:holdText(x.c)}))};}

 // ── 변경 반영 규칙 ── 적용일 전 날짜는 기존 승인 금액을 그대로 두고, 적용일부터만 새 계획으로 바꾼다. 지난 날짜까지 고치려면 AM이 따로 고른다(past=true).
 // MWS는 월 금액을 근무일수로 똑같이 나누므로, 지난 근무가 그대로여도 뒤쪽 근무시간을 바꾸면 지난 날의 하루 금액까지 달라진다(shift).
 // 그 차액은 적용일 뒤 날짜에 비례로 얹는다: 지난 누계는 그대로이고 월 합계는 새 MWS와 같아진다. 지난 근무 자체가 바뀐 파일에서는 얹지 않고 past로 알린다.
 const sameDay=(a,b,i)=>['hours','avail','work'].every(k=>!a[k]||!b[k]||Math.abs(a[k][i]-b[k][i])<0.001);
 function split(base,next,from){const k=Math.max(0,dayOf(from)-1),idx=[...Array(k).keys()],worked=idx.filter(i=>!sameDay(base,next,i)),gap=idx.reduce((t,i)=>t+next.cost[i]-base.cost[i],0),rest=sum(next.cost,k),carry=!worked.length&&rest>0&&rest+gap>0?gap:0;return {k,worked,gap,rest,carry};}
 function merge(base,next,from,past=false){if(!base||past)return {...next};const {k,rest,carry}=split(base,next,from),f=rest>0?(rest+carry)/rest:1,out={...next};for(const x of PLAN_DAYS)out[x]=next[x]&&base[x]?next[x].map((v,i)=>i<k?base[x][i]:x==='cost'?v*f:v):next[x];return out;}
 function compare(base,next,from,today=D.today()){const cost=next.cost.map((v,i)=>v-(base?base.cost[i]:0)),days=D.dates(from.slice(0,7)),moved=i=>Math.abs(cost[i])>=1,S=base?split(base,next,from):{worked:[],gap:0,carry:0};
  const past=S.worked.map(i=>({date:days[i],diff:cost[i],i})),merged=merge(base,next,from),after=sum(merged.cost);
  return {before:base?sum(base.cost):null,after,file:sum(next.cost),afterAll:sum(next.cost),past,pastDiff:past.length?S.gap:0,shift:past.length?0:S.gap,carry:S.carry,first:days.find((d,i)=>base?!sameDay(base,next,i):moved(i))||days.find((d,i)=>moved(i))||'',days:days.map((d,i)=>({date:d,before:base?base.cost[i]:null,after:merged.cost[i],diff:merged.cost[i]-(base?base.cost[i]:0)})),elapsed:from<today,merged};}
 // 지난 날짜를 그대로 두고 승인하면, 이전 계획이 갖고 있던 오류 금액도 지난 날짜에 남는다. 그 사실을 새 버전에도 남긴다.
 const nextChecks=(checks,cur,c,past)=>{const out=(checks||[]).filter(x=>x.id!=='pastold');if(!past&&c.past.length&&holdsIn(cur?.meta?.checks).length)out.push({id:'pastold'});return out;};

 // ── 수요일 점검 ── 점검일(수) 전날 화요일까지 마감 실적. 그때 승인돼 있던 계획과 본사 기준으로 한 번만 남긴다.
 function wednesdays(today,weeks=5){const out=[];let d=today;while(D.weekday(d)!=='수')d=D.plus(d,-1);for(let i=0;i<weeks;i++){out.push(d);d=D.plus(d,-7);}return out;}
 const kst=iso=>new Date(Date.parse(iso)+9*36e5).toISOString().slice(0,10);
 function pickAsOf(list,wed,at){const old=list.filter(x=>kst(at(x))<=wed);if(old.length)return {v:old.at(-1),late:false};const next=list.find(x=>kst(at(x))<D.plus(wed,7));return next?{v:next,late:true}:null;}
 // rows: 그 달 일별 실적 행, plans: 승인 순서대로 [{id,seq,kind,decidedAt,data}], budgets: 버전 순서대로 [{version,budget,rate,createdAt}]
 function check({wed,rows,plans,budgets}){const tue=D.plus(wed,-1),month=tue.slice(0,7),by=new Map(rows.filter(r=>r.date.startsWith(month)).map(r=>[r.date,r]));
  const gaps=D.between(month+'-01',tue).filter(d=>{const r=by.get(d);return !r||(!finite(D.actual(r))&&!D.isClosed(r));});if(gaps.length)return {wait:'sales',gaps};
  const P=pickAsOf(plans,wed,x=>x.decidedAt),B=pickAsOf(budgets,wed,x=>x.createdAt);if(!P||!B)return {wait:'plan'};
  const init=plans.filter(x=>x.kind==='initial'&&x.seq<=P.v.seq).at(-1)||plans[0],m=D.monthly([...by.values()],month,tue);
  const c=calc({month,m,budget:B.v,initial:{...init.data,id:init.id},current:{...P.v.data,id:P.v.id,checks:P.v.checks},ref:tue});if(c.holds.some(h=>h!=='mws')||c.cumRate===null||c.expRate===null)return {wait:'calc',why:c.hold};
  return {record:{month,basis:c.basis,sales:c.sales,ach:m.achievement,cost:c.cost,cumRate:c.cumRate,forecast:c.forecast,plan:c.plan,expRate:c.expRate,rate:c.rate,diff:c.diff,room:c.room,avail:c.avail,seq:P.v.seq,...(c.mws.length?{hold:'mws'}:{}),...(P.late||B.late?{late:true}:{})}};}
 return {VAT,REASONS,CHECKS,RANK,LEVEL,HOLD,shutTargets,TOL,DAY_TOL,holdsIn,holdText,refOf,nextChecks,sum,dayOf,cleanPlan,cleanChecks,levelOf,judge,samePlan,calc,direction,cluster,merge,compare,wednesdays,kst,check};
})();
