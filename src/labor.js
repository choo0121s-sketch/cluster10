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

 // ── 자동 검사 항목 ── stop=등록 불가, warn=확인 필요. 서버에는 항목 이름과 건수(n)만 보낸다.
 const CHECKS={
  store:['stop','매장이 확인되지 않습니다'],notours:['stop','담당 매장이 아닙니다'],month:['stop','선택한 달의 시트가 없습니다'],days:['stop','날짜가 그 달 일수와 맞지 않습니다'],
  cells:['stop','계산 결과가 비어 있거나 오류입니다'],nobudget:['warn','본사 가용인건비가 아직 등록되지 않았습니다'],dup:['stop','같은 매장 파일이 두 개입니다'],same:['ok','이미 등록된 내용과 같습니다'],
  storename:['warn','매장코드와 매장명이 서로 다릅니다'],nameonly:['warn','파일에 매장코드가 없어 매장명으로 찾았습니다'],
  budget:['warn','본사 가용인건비와 MWS의 월 목표 인건비가 다릅니다'],rate:['warn','본사 목표 인건비율과 MWS의 목표율이 다릅니다'],
  target:['warn','SALES HUB 월 매출 목표와 MWS의 매출 목표가 다릅니다'],notarget:['warn','SALES HUB에 이 달 매출 목표가 없어 비교하지 못했습니다'],
  diff:['warn','월 계획 인건비와 일별 합계가 다릅니다'],daysum:['warn','일별 합산이 맞지 않습니다'],
  blank:['warn','근무계획이 비어 있는 날이 있습니다'],prejoin:['warn','입사일 전에 근무가 들어 있습니다'],postleave:['warn','퇴사일 뒤에 근무가 들어 있습니다'],
  arhours:['warn','아르바이트 근무시간이 이상합니다'],arnone:['warn','아르바이트 명단에 있지만 근무시간이 없습니다'],mark:['warn','알 수 없는 근무 표시가 있습니다'],replace:['warn','이미 등록된 계획과 내용이 다릅니다']};
 const PERSON=['blank','prejoin','postleave','arhours','arnone','mark'];
 function cleanChecks(list){const out=[];for(const c of Array.isArray(list)?list.slice(0,30):[]){if(!c||!Object.hasOwn(CHECKS,c.id)||out.some(x=>x.id===c.id))continue;out.push(Number.isInteger(c.n)&&c.n>0&&c.n<1e4?{id:c.id,n:c.n}:{id:c.id});}return out;}
 const levelOf=list=>list.some(c=>CHECKS[c.id][0]==='stop')?'stop':list.some(c=>CHECKS[c.id][0]==='warn')?'warn':'ok';
 const LEVEL={ok:'정상',warn:'확인 필요',stop:'등록 불가',none:'미등록'};

 // 화면이 가진 기준(본사 가용인건비·HUB 매출 목표·기존 계획)과 파일 집계를 대조한다. facts.checks = 파일 안에서 찾은 문제.
 function judge(facts,{budget,hubTarget,current}={}){const out=[...(facts.checks||[])],p=facts.plan,add=(id,o={})=>out.push({id,...o});if(!p)return {checks:out,level:levelOf(out)};
  if(!budget)add('nobudget');else{if(finite(p.budget)&&Math.abs(p.budget-budget.budget)>1)add('budget',{a:budget.budget,b:p.budget});if(finite(p.rate)&&Math.abs(p.rate-budget.rate)>0.00005)add('rate',{a:budget.rate,b:p.rate});}
  if(!finite(hubTarget))add('notarget');else if(finite(p.target)&&Math.abs(p.target-hubTarget)>1000)add('target',{a:hubTarget,b:p.target});
  if(current){add(samePlan(p,current)?'same':'replace');}
  return {checks:out,level:levelOf(out)};}
 const samePlan=(a,b)=>!!a&&!!b&&['cost','hours'].every(k=>a[k]?.length===b[k]?.length&&a[k].every((v,i)=>Math.abs(v-b[k][i])<0.01))&&Math.abs((a.plan||0)-(b.plan||0))<0.01;

 // ── 계산식 ①~⑩ ──
 // m: D.monthly 결과(HUB), budget:{budget,rate}, initial/current: 저장된 계획
 function calc({month,m,budget,initial,current}){
  const rate=finite(budget?.rate)&&budget.rate>0?budget.rate:null,avail=finite(budget?.budget)?budget.budget:null;
  const plan0=initial?sum(initial.cost):null,plan=current?sum(current.cost):null;
  const latest=m?.latest||'',missing=m?.missing||0,sales=latest&&finite(m?.actual)?m.actual:null,forecast=finite(m?.forecast)?m.forecast:null,target=finite(m?.targetTotal)?m.targetTotal:null;
  const cost=current&&latest?sum(current.cost,0,dayOf(latest)):null;                        // ① 누계 계획 인건비
  const cumRate=missing?null:ratio(cost,sales===null?null:sales/VAT);                        // ② 누계 인건비율(미입력일이 있으면 보류)
  const expRate=ratio(plan,forecast===null?null:forecast/VAT);                               // ④ = ③ ÷ (예상 착지 ÷ 1.1)
  const fit=forecast!==null&&rate!==null?forecast/VAT*rate:null;                             // ⑤ 착지 기준 적정 인건비
  const room=fit!==null&&plan!==null?fit-plan:null;                                         // ⑥ 여유(+)·초과(−)
  const budgetRoom=avail!==null&&plan!==null?avail-plan:null;                               // ⑦ 본사 가용 − 월 예상
  const need=plan!==null&&rate!==null?plan/rate*VAT:null;                                   // ⑧ 목표율 유지 필요 월매출
  const more=need!==null&&forecast!==null?need-forecast:null;                               // ⑨ 추가 필요 매출(음수면 그만큼 여유)
  const base0=target!==null?target:finite(initial?.target)?initial.target:null;
  const rate0=ratio(plan0,base0===null?null:base0/VAT);
  const hold=!budget?'nobudget':!current?'noplan':target===null?'notarget':!latest?'nosales':missing?'missing':forecast===null?'nosales':forecast<=0?'zero':'';
  return {month,rate,avail,plan0,plan,rate0,budgetGap0:avail!==null&&plan0!==null?avail-plan0:null,latest,missing,sales,forecast,target,cost,cumRate,cumDiff:cumRate!==null&&rate!==null?cumRate-rate:null,
   expRate,diff:expRate!==null&&rate!==null?expRate-rate:null,fit,room,budgetRoom,need,more,provisional:missing>0,hold,changed:!!(initial&&current&&initial.id!==current.id)};}
 const HOLD={nobudget:'본사 가용인건비 미등록',noplan:'인력계획(MWS) 미등록',notarget:'월 매출 목표 미등록',nosales:'매출 입력 전',missing:'매출 미입력일 있음',zero:'매출이 0원이라 계산 안 함'};
 // 1차에서는 기준 폭(±몇 %p)을 정하지 않는다. 방향만 나눈다.
 const direction=c=>c.hold?'hold':!finite(c.diff)?'hold':c.diff>0?'over':'in';

 // 같은 매장끼리만 합산한다. 비율은 합계를 다시 나눈다(매장별 비율 평균 금지).
 function cluster(list){const cum=list.filter(x=>x.c.cumRate!==null&&x.c.rate!==null),exp=list.filter(x=>x.c.expRate!==null&&x.c.rate!==null&&!x.c.hold),add=(a,f)=>a.reduce((t,x)=>t+f(x.c),0);
  const fitSum=add(exp,c=>c.fit),planSum=add(exp,c=>c.plan),netF=add(exp,c=>c.forecast/VAT),netS=add(cum,c=>c.sales/VAT);
  return {total:list.length,cumN:cum.length,expN:exp.length,cumRate:ratio(cum.length?add(cum,c=>c.cost):null,netS),cumTarget:ratio(cum.length?add(cum,c=>c.sales/VAT*c.rate):null,netS),expRate:ratio(exp.length?planSum:null,netF),expTarget:ratio(exp.length?fitSum:null,netF),
   sales:cum.length?add(cum,c=>c.sales):null,cost:cum.length?add(cum,c=>c.cost):null,forecast:exp.length?add(exp,c=>c.forecast):null,plan:exp.length?planSum:null,fit:exp.length?fitSum:null,avail:exp.length?add(exp,c=>c.avail):null,room:exp.length?fitSum-planSum:null,over:exp.filter(x=>x.c.diff>0).length,excluded:list.filter(x=>!exp.includes(x)).map(x=>({code:x.code,why:HOLD[x.c.hold]||'계산 자료 부족'}))};}

 // ── 변경 반영 규칙 ── 적용일 전 날짜는 기존 승인 금액을 그대로 두고, 적용일부터만 새 계획으로 바꾼다.
 // 하루 금액은 한 번만 더해지므로 같은 비용이 두 번 잡히지 않는다. 지난 날짜까지 고치려면 AM이 따로 고른다(past=true).
 function merge(base,next,from,past=false){if(!base||past)return {...next};const k=Math.max(0,dayOf(from)-1),out={...next};for(const f of PLAN_DAYS)out[f]=next[f]&&base[f]?next[f].map((v,i)=>i<k?base[f][i]:v):next[f];return out;}
 function compare(base,next,from,today=D.today()){const cost=next.cost.map((v,i)=>v-(base?base.cost[i]:0)),days=D.dates(from.slice(0,7)),k=dayOf(from)-1,moved=i=>Math.abs(cost[i])>=1;
  const past=days.map((d,i)=>({date:d,diff:cost[i],i})).filter(x=>x.i<k&&moved(x.i));const merged=merge(base,next,from);
  return {before:base?sum(base.cost):null,after:sum(merged.cost),file:sum(next.cost),afterAll:sum(next.cost),past,pastDiff:past.reduce((a,x)=>a+x.diff,0),first:days.find((d,i)=>moved(i))||'',days:days.map((d,i)=>({date:d,before:base?base.cost[i]:null,after:merged.cost[i],diff:merged.cost[i]-(base?base.cost[i]:0)})),elapsed:from<today,merged};}

 // ── 수요일 점검 ── 점검일(수) 전날 화요일까지 마감 실적. 그때 승인돼 있던 계획과 본사 기준으로 한 번만 남긴다.
 function wednesdays(today,weeks=5){const out=[];let d=today;while(D.weekday(d)!=='수')d=D.plus(d,-1);for(let i=0;i<weeks;i++){out.push(d);d=D.plus(d,-7);}return out;}
 const kst=iso=>new Date(Date.parse(iso)+9*36e5).toISOString().slice(0,10);
 function pickAsOf(list,wed,at){const old=list.filter(x=>kst(at(x))<=wed);if(old.length)return {v:old.at(-1),late:false};const next=list.find(x=>kst(at(x))<D.plus(wed,7));return next?{v:next,late:true}:null;}
 // rows: 그 달 일별 실적 행, plans: 승인 순서대로 [{id,seq,kind,decidedAt,data}], budgets: 버전 순서대로 [{version,budget,rate,createdAt}]
 function check({wed,rows,plans,budgets}){const tue=D.plus(wed,-1),month=tue.slice(0,7),by=new Map(rows.filter(r=>r.date.startsWith(month)).map(r=>[r.date,r]));
  const gaps=D.between(month+'-01',tue).filter(d=>{const r=by.get(d);return !r||(!finite(D.actual(r))&&!D.isClosed(r));});if(gaps.length)return {wait:'sales',gaps};
  const P=pickAsOf(plans,wed,x=>x.decidedAt),B=pickAsOf(budgets,wed,x=>x.createdAt);if(!P||!B)return {wait:'plan'};
  const init=plans.filter(x=>x.kind==='initial'&&x.seq<=P.v.seq).at(-1)||plans[0],m=D.monthly([...by.values()],month,tue);
  const c=calc({month,m,budget:B.v,initial:{...init.data,id:init.id},current:{...P.v.data,id:P.v.id}});if(c.hold||c.cumRate===null||c.expRate===null)return {wait:'calc',why:c.hold};
  return {record:{month,basis:m.latest,sales:c.sales,ach:m.achievement,cost:c.cost,cumRate:c.cumRate,forecast:c.forecast,plan:c.plan,expRate:c.expRate,rate:c.rate,diff:c.diff,room:c.room,avail:c.avail,seq:P.v.seq,...(P.late||B.late?{late:true}:{})}};}
 return {VAT,REASONS,CHECKS,PERSON,LEVEL,HOLD,sum,dayOf,cleanPlan,cleanChecks,levelOf,judge,samePlan,calc,direction,cluster,merge,compare,wednesdays,kst,check};
})();
