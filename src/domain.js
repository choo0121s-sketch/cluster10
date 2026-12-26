'use strict';
globalThis.ClusterDomain = (() => {
 const roster=[['U01','MBL019','업스퀘어 울산','울산'],['U02','MCL034','이마트 울산점','울산'],['U03','MBL024','북울산점','울산'],['U04','MCL047','울산원예농협','울산'],['U05','MCL052','롯데 울산','울산'],['B01','MBM021','롯데 동래','부산'],['B02','MCM029','NC 덕천점','부산'],['B03','MCM035','롯데마트 화명점','부산'],['B04','MCM018','신세계 센텀','부산'],['B05','MCM020','NC 해운대','부산'],['B06','MBM030','이마트 해운대','부산']].map(([alias,code,name,region])=>({alias,code,name,region,active:true,kids:null}));
 const aliases=Object.fromEntries(roster.map(s=>[s.alias,s.code]));
 const hqTypes={inventory:'수불',kpi:'핵심지표',kids:'복합점 키즈 매출 실적',season:'성인 시즌 재고 모니터링',top:'주별 TOP'};
 const present=x=>x!==null&&x!==undefined&&x!=='';
 const finite=x=>typeof x==='number'&&Number.isFinite(x);
 const ratio=(a,b)=>finite(a)&&finite(b)&&b>0?a/b:null;
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const plus=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 const validMonth=m=>typeof m==='string'&&/^20\d\d-(0[1-9]|1[012])$/.test(m);
 const days=m=>validMonth(m)?new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).getUTCDate():0;
 const dates=m=>Array.from({length:days(m)},(_,i)=>m+'-'+String(i+1).padStart(2,'0'));
 const monday=d=>plus(d,-((new Date(d+'T00:00:00Z').getUTCDay()+6)%7));
 const weekday=d=>'일월화수목금토'[new Date(d+'T00:00:00Z').getUTCDay()];
 const code=c=>aliases[c]||c;
 const actual=r=>finite(r.manualActual)?r.manualActual:finite(r.fposActual)?r.fposActual:null;
 // 상품 KPI 매출(객단가·평균단가 분자): 판매현황 파일로 저장한 날은 쇼핑백 제외 상품 순매출, 그 외(직접 입력)는 매출 실적. 파일 저장 뒤 매출을 직접 고쳤다면(총매출과 다르면) 매출 실적을 쓴다.
 const kpiProd=r=>!!(r&&r.fpos&&finite(r.fpos.prodAmt)&&finite(actual(r))&&r.fpos.gross===actual(r));
 const kpiAmt=r=>kpiProd(r)?r.fpos.prodAmt:actual(r);
 // 객단가·평균단가 기준이 섞였는지: 상품 매출(판매현황 등록일) 일수와 직접 입력 매출 일수. 매출 누계에는 영향 없음.
 const kpiMix=rows=>{let fpos=0,manual=0;for(const r of rows||[]){if(!finite(actual(r))||!finite(r.transactions))continue;kpiProd(r)?fpos++:manual++;}return {fpos,manual,mixed:fpos>0&&manual>0};};
 const sum=(rows,key)=>rows.reduce((a,r)=>a+(finite(r[key])?r[key]:0),0);
 const complete=(rows,key)=>rows.length>0&&rows.every(r=>finite(r[key]));
 // 비교 가능 자료 쌍: 분자·분모가 모두 있는 날만 모은다 [분자 합, 분모 합, 일수]. 매장·기간 합산은 이 쌍을 더해 다시 나눈다(비율 단순 평균 금지).
 function pairsOf(r){const P={},add=(key,num,den)=>{let a=0,b=0,n=0;for(const x of r){const nv=num(x),dv=den(x);if(finite(nv)&&finite(dv)){a+=nv;b+=dv;n++;}}P[key]=[a,b,n];};
  add('target',x=>x.actual,x=>x.target);add('prior',x=>x.actual,x=>x.prior);add('conversion',x=>x.transactions,x=>x.visitors);add('upt',x=>x.units,x=>x.transactions);add('atv',x=>kpiAmt(x),x=>x.transactions);add('asp',x=>kpiAmt(x),x=>x.units);add('kidsShare',x=>x.kids,x=>x.actual);return P;}
 const pairRatio=p=>p&&p[2]?ratio(p[0],p[1]):null,pairGap=p=>p&&p[2]?p[0]-p[1]:null;
 function metrics(rows){
  const r=rows.filter(x=>finite(actual(x))).map(x=>({...x,actual:actual(x)}));
  const total=sum(r,'actual'),P=pairsOf(r);
  const get=k=>complete(r,k)?sum(r,k):null;
  const units=get('units'),transactions=get('transactions'),visitors=get('visitors'),kids=get('kids');
  // 목표·전년: 실적과 짝이 맞는 날만. 차액도 같은 대상으로 계산해 목표비와 어긋나지 않게 한다.
  const target=P.target[2]?P.target[1]:null,prior=P.prior[2]?P.prior[1]:null;
  return {actual:r.length?total:null,target,prior,targetActual:P.target[2]?P.target[0]:null,priorActual:P.prior[2]?P.prior[0]:null,units,transactions,visitors,kids,
   achievement:pairRatio(P.target),yoy:pairRatio(P.prior),gap:pairGap(P.target),yoyGap:pairGap(P.prior),
   conversion:pairRatio(P.conversion),upt:pairRatio(P.upt),atv:pairRatio(P.atv),asp:pairRatio(P.asp),kidsShare:pairRatio(P.kidsShare),
   kpiMix:kpiMix(r),entered:r.length,targetDays:P.target[2],priorDays:P.prior[2],targetExcluded:r.length-P.target[2],priorExcluded:r.length-P.prior[2],pairs:P};
 }
 // 정기휴무: 실적이 없고, AM/점장이 휴무로 지정했거나(closed:true), 지정 해제(closed:false)가 아니면서 판매리포트 원본에서 목표·전년 실적이 모두 빈칸(closedHint)이거나 목표·전년 모두 0원인 날. 목표 0원만으로는 휴무로 보지 않는다.
 function isClosed(r){return !!r&&!finite(actual(r))&&(r.closed===true||(r.closed!==false&&(r.closedHint===true||(r.target===0&&r.prior===0))));}
 function between(from,to){const out=[];for(let d=from;d<=to;d=plus(d,1))out.push(d);return out;}
 // 기간 집계: 기준일(asOf) 이후 날짜는 넣지 않는다. 입력일만 합산하고, 정기휴무는 누락으로 세지 않는다.
 function period(rows,from,to,asOf=today()){const end=to<asOf?to:asOf,by=new Map(rows.map(r=>[r.date,r])),days=from<=end?between(from,end).map(date=>({date,...by.get(date)})):[];
  const entered=days.filter(r=>finite(actual(r))),closedN=days.filter(isClosed).length,missing=days.filter(r=>!finite(actual(r))&&!isClosed(r)).map(r=>r.date),k=metrics(entered);
  return {...k,from,to:end,days,dayCount:days.length,closedDays:closedN,openDays:days.length-closedN,missing:missing.length,missingDates:missing,complete:!missing.length&&entered.length>0,allClosed:days.length>0&&closedN===days.length,gap:k.gap};}
 // 금일(다음 영업일) 의지 매출 = 대상일 본사 일 목표 × (월 목표 − 대상일 전날까지 실적) ÷ 대상일~월말 일별 목표 합계
 function recommend(rows,now=today()){const month=now.slice(0,7),all=dates(month).map(date=>({date,...rows.find(r=>r.date===date)}));const todayRow=all.find(r=>r.date===now);let target=now;if(todayRow&&(finite(actual(todayRow))||isClosed(todayRow)))target=plus(now,1);
  while(target.slice(0,7)===month&&isClosed(all.find(r=>r.date===target)))target=plus(target,1);const next=target!==now;
  if(target.slice(0,7)!==month)return {status:'no-days',date:null,next};
  if(!complete(all,'target'))return {status:'no-target',date:target,next};
  const before=all.filter(r=>r.date<target),gaps=before.filter(r=>!finite(actual(r))&&!isClosed(r)).map(r=>r.date),total=sum(all,'target'),done=before.reduce((a,r)=>a+(finite(actual(r))?actual(r):0),0),remaining=total-done,rest=all.filter(r=>r.date>=target),restTarget=sum(rest,'target'),day=all.find(r=>r.date===target);
  if(gaps.length)return {status:'missing',date:target,next,gaps,dayTarget:day.target};
  // 2026-12-14 최종 통합: 직전까지 누계 목표비(S/P, 원값)로 분기. 100% 미만 = 회복 산식, 100% = 일 목표, 100% 초과 = 누계 목표비 유지. 누계 전(월 첫 영업일) = 일 목표.
  const T=day.target,P=sum(before,'target'),S=done,base={status:'ok',date:target,next,dayTarget:T,done:S,doneTarget:P,remaining,restTarget,cumRate:P>0?S/P:null};
  if(!(P>0))return {...base,mode:'start',value:T,rate:1,extra:0};
  if(S===P)return {...base,mode:'even',value:T,rate:1,extra:0};
  if(S>P){const value=T*S/P;return {...base,mode:'over',value,rate:S/P,extra:value-T};}
  if(restTarget<=0)return {status:'zero-target',date:target,next,remaining};
  const rate=remaining/restTarget,value=T*rate;return {...base,mode:'recover',value,extra:value-T,rate};}
 function willBasis(rows,target){const ok=r=>r&&r.date<target&&r.date>=plus(target,-28)&&finite(actual(r))&&actual(r)>0&&finite(r.transactions)&&r.transactions>0&&finite(r.units)&&r.units>0;
  const list=rows.filter(ok).sort((a,b)=>a.date<b.date?1:-1).slice(0,7);if(list.length<3)return {ok:false,days:list.map(r=>r.date)};const sales=list.reduce((a,r)=>a+actual(r),0),trans=list.reduce((a,r)=>a+r.transactions,0),units=list.reduce((a,r)=>a+r.units,0);
  return {ok:true,days:list.map(r=>r.date),sales,trans,units,atv:sales/trans,upt:units/trans,asp:sales/units,partial:list.length<5};}
 function willPlan(value,dayTarget,b){if(!b?.ok||!finite(value)||!finite(dayTarget)||dayTarget<=0)return null;const baseCount=Math.ceil(dayTarget/b.atv),needCount=Math.ceil(value/b.atv),needUnits=Math.ceil(value/b.asp),extraSales=Math.max(0,value-dayTarget);
  const willUpt=baseCount>0?needUnits/baseCount:null,lift=finite(willUpt)&&b.upt>0?willUpt/b.upt:null;return {baseCount,needCount,extraCount:Math.max(0,needCount-baseCount),needUnits,baseUnits:Math.ceil(dayTarget/b.asp),willUpt,extraUnits:Math.ceil(extraSales/b.asp),extraSales,lift,stretch:finite(lift)&&lift>1.3};}
 // ── 의지 KPI(2026-12 추가 개선) ─────────────────────────
 // 평일(월~금)·주말(토·일)을 나눠 최근 같은 유형 영업일로 기준 KPI를 만든다. 대상일 당일은 넣지 않는다.
 // 같은 유형이 모자라면 최근 7영업일 통합으로 대체하고, 유효 자료가 3영업일 미만이면 산출하지 않는다.
 const dayKind=d=>{const w=new Date(d+'T00:00:00Z').getUTCDay();return w===0||w===6?'weekend':'weekday';};
 const KPI_LOOK=35,KPI_MIX_LOOK=28;
 function kpiDayCheck(r){if(!r)return '미입력';if(isClosed(r))return '정기휴무';const a=actual(r);if(!finite(a))return '미입력';if(a===0)return '매출 0원';if(a<0)return '매출 확인 필요';
  if(!finite(r.transactions)||!finite(r.units))return '구매건수·판매수량 누락';if(r.transactions<=0||r.units<=0)return '구매건수·판매수량 0';if(r.units<r.transactions)return '판매수량이 구매건수보다 적음';return '';}
 function kpiBasis(rows,target){const by=new Map();for(const r of rows||[])if(r&&r.date&&r.date<target)by.set(r.date,r);
  const kind=dayKind(target),need=kind==='weekend'?4:5,pick=[],excluded=[];
  for(let i=1;i<=KPI_LOOK&&pick.length<need;i++){const d=plus(target,-i);if(dayKind(d)!==kind)continue;const r=by.get(d),why=kpiDayCheck(r);if(why)excluded.push({date:d,why});else pick.push({date:d,...r});}
  let use=pick,fallback=false,used=kind;
  if(pick.length<need){fallback=true;used='mixed';use=[];for(let i=1;i<=KPI_MIX_LOOK&&use.length<7;i++){const d=plus(target,-i),r=by.get(d);if(!kpiDayCheck(r))use.push({date:d,...r});}}
  const base={kind,used,fallback,need,sameDays:pick.length,days:use.map(r=>r.date),excluded};
  if(use.length<3)return {...base,ok:false};
  const sales=use.reduce((a,r)=>a+actual(r),0),kSales=use.reduce((a,r)=>a+kpiAmt(r),0),trans=use.reduce((a,r)=>a+r.transactions,0),units=use.reduce((a,r)=>a+r.units,0),n=use.length;
  return {...base,ok:true,mix:kpiMix(use),n,sales,trans,units,count:trans/n,salesDay:sales/n,unitsDay:units/n,atv:kSales/trans,upt:units/trans,asp:kSales/units};}
 const ceilTo=(x,step)=>Math.ceil(x/step-1e-9)*step;
 // 집중 KPI 하나만 바꾸고 나머지는 기준값 유지. 화면에 보이는 반올림 값으로 곱해도 의지 매출에 못 미치지 않도록 목표는 올림한다.
 function focusPlan(value,b,kpi){if(!b?.ok||!finite(value)||value<=0||!['trans','upt','asp','atv'].includes(kpi))return null;
  const S={count:Math.round(b.count),atv:Math.round(b.atv),upt:Math.round(b.upt*100)/100,asp:Math.round(b.asp),units:Math.round(b.unitsDay)};if(S.count<=0||S.atv<=0||S.upt<=0||S.asp<=0)return null;
  const lift=value/b.salesDay,level=lift<=1?'keep':lift>1.3?'high':'normal';let o;
  if(kpi==='trans'){const goal=Math.max(Math.ceil(value/b.atv-1e-9),Math.ceil(value/S.atv-1e-9));o={base:b.count,baseShown:S.count,goal,extra:goal-S.count,hold:{atv:b.atv}};}
  else if(kpi==='upt'){const goal=Math.round(ceilTo(Math.max(value/(b.count*b.asp),value/(S.count*S.asp)),0.01)*100)/100,needUnits=Math.ceil(value/b.asp-1e-9);o={base:b.upt,baseShown:S.upt,goal,extra:Math.round((goal-S.upt)*100)/100,goalAtv:value/b.count,needUnits,extraUnits:needUnits-S.units,hold:{count:b.count,asp:b.asp}};}
  else if(kpi==='atv'){const goal=Math.max(Math.ceil(value/b.count-1e-9),Math.ceil(value/S.count-1e-9));o={base:b.atv,baseShown:S.atv,goal,extra:goal-S.atv,hold:{count:b.count}};}
  else{const goal=Math.max(Math.ceil(value/(b.count*b.upt)-1e-9),Math.ceil(value/(S.count*S.upt)-1e-9));o={base:b.asp,baseShown:S.asp,goal,extra:goal-S.asp,goalAtv:value/b.count,hold:{count:b.count,upt:b.upt}};}
  return {kpi,value,lift,level,shown:S,...o};}
 // ── 집중 KPI 고도화(12-14): 본사 주간 핵심지표로 매장별 개선폭을 구하고, 실행 목표 = min(이론값, 당일 도전값) ──
 const UP_WIN=10,UP_RANK=3,UP_LAST=5,UP_MIN=12,FOCUS_VER=3;
 // 주간 자료 1주(매장)의 계산 가능 여부. 공란(null)과 실제 0을 구분한다.
 function weekCheck(w){if(!w)return '주간 자료 없음';if(w.conflict)return '같은 주차 값 충돌';const f=[w.actual,w.units,w.transactions];if(f.some(v=>v===null||v===undefined))return '공란';if(f.some(v=>!finite(v)))return '숫자 아님';
  if(w.transactions<=0)return '구매건수 0';if(w.units<=0)return '판매수량 0';if(w.actual<=0)return '매출 0 이하';return '';}
 const third=list=>[...list].sort((a,b)=>b-a)[UP_RANK-1];
 const median=list=>{if(!list.length)return null;const s=[...list].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
 // weeks: [{week(월요일),actual,units,transactions,conflict?}] 한 매장. asOf 이전에 끝난(마감된) 주만 쓴다.
 // 등록 다음 날부터 적용: date 당일(한국 시각)에 처음 등록된 주는 빼고, 당일 정정된 주는 정정 전 값을 쓴다.
 function kpiWeeksOn(weeks,date){const kst=ts=>{const t=Date.parse(ts||'');return Number.isFinite(t)?new Date(t+9*3600e3).toISOString().slice(0,10):'';};return (weeks||[]).flatMap(w=>{if(!w)return [];if(w.since&&kst(w.since)>=date)return [];if(w.prev&&kst(w.updatedAt)>=date)return [{...w,actual:w.prev.actual,units:w.prev.units,transactions:w.prev.transactions,conflict:false}];return [w];});}
 function kpiUplift(weeks,asOf){const list=(weeks||[]).filter(w=>w&&validDate(w.week)&&plus(w.week,6)<asOf).sort((a,b)=>a.week<b.week?-1:1);
  const windows=[],excluded=[];let run=[],prev=null;
  for(const w of list){if(prev){for(let d=plus(prev,7);d<w.week;d=plus(d,7)){excluded.push({week:d,why:'주간 자료 없음'});run=[];}}prev=w.week;
   const why=weekCheck(w);if(why){excluded.push({week:w.week,why});run=[];continue;}run.push(w);if(run.length<UP_WIN)continue;
   const win=run.slice(-UP_WIN),last=win.slice(-UP_LAST),S=k=>last.reduce((a,x)=>a+x[k],0);
   const H={atv:third(win.map(x=>x.actual/x.transactions)),upt:third(win.map(x=>x.units/x.transactions)),trans:third(win.map(x=>x.transactions))},L={atv:S('actual')/S('transactions'),upt:S('units')/S('transactions'),trans:S('transactions')/UP_LAST};
   windows.push({from:win[0].week,to:win.at(-1).week,H,L,up:{atv:Math.max(0,H.atv/L.atv-1),upt:Math.max(0,H.upt-L.upt),trans:Math.max(0,H.trans/L.trans-1)}});}
  const n=windows.length,med=n?{atv:median(windows.map(x=>x.up.atv)),upt:median(windows.map(x=>x.up.upt)),trans:median(windows.map(x=>x.up.trans))}:null;
  return {ok:n>=UP_MIN,n,need:UP_MIN,median:med,firstWeek:windows[0]?.from||null,lastWeek:windows.at(-1)?.to||null,weeks:list.length,excluded,windows};}
 const unitRound={atv:v=>Math.round(v),trans:v=>Math.round(v),upt:v=>Math.round(v*100)/100};
 // 이론값(의지 매출을 한 지표로 다 채우는 값, 기존 올림 유지)과 당일 도전값(최근 일별 기준 × 매장별 개선폭) 중 작은 값.
 function focusExec(value,b,kpi,up){const th=focusPlan(value,b,kpi);if(!th||!['atv','upt','trans'].includes(kpi))return th?{...th,theory:th.goal,mode:'none'}:null;
  const base={atv:b.atv,upt:b.upt,trans:b.count}[kpi],shown=th.baseShown,theory=th.goal;
  if(!up?.ok||!up.median)return {...th,theory,base,mode:'data',exec:null,goal:null,extra:null,uplift:null};
  const u=up.median[kpi],challenge=kpi==='upt'?base+u:base*(1+u);let exec,mode;
  if(theory<=base||u<=0){exec=shown;mode='keep';}else if(theory<=challenge){exec=theory;mode='theory';}else{exec=unitRound[kpi](challenge);mode='challenge';}
  if(mode!=='keep'&&exec<=shown){exec=shown;mode='keep';}
  const extra=mode==='keep'?0:unitRound[kpi](exec-shown);
  return {...th,theory,base,uplift:u,challenge,exec,goal:exec,extra,mode,extraUnits:kpi==='upt'&&mode!=='keep'?Math.round(extra*b.count):0};}
 // 의지 목표 대비 실적: 매출 달성과 집중 KPI 달성을 따로 판정한다.
 function focusResult(plan,row){if(!plan?.focus||!finite(plan.focusGoal))return null;const a=actual(row),t=row?.transactions,u=row?.units;
  const k=plan.focusVer>=3&&finite(a)?kpiAmt(row):a; // 3차(상품 매출 기준) 계획만 판매현황 등록일 쇼핑백 제외. 예전 계획은 매출 실적 그대로.
  const v=plan.focus==='atv'?(finite(t)&&t>0&&finite(k)?k/t:null):plan.focus==='trans'?(finite(t)?t:null):plan.focus==='upt'?(finite(t)&&t>0&&finite(u)?u/t:null):(finite(u)&&u>0&&finite(k)?k/u:null);
  // 2차 산식(focusVer≥2): 화면에 약속한 실행 목표와 반올림 전 실적을 비교한다. 예전 계획은 예전 방식 그대로.
  const hit=v===null?null:plan.focusVer>=2?v>=plan.focusGoal:plan.focus==='upt'?Math.round(v*100)/100>=plan.focusGoal:(plan.focus==='asp'||plan.focus==='atv')?Math.round(v)>=plan.focusGoal:v>=plan.focusGoal;
  return {kpi:plan.focus,base:plan.focusBase,goal:plan.focusGoal,actual:v,diff:v===null?null:v-plan.focusGoal,hit,salesHit:finite(a)&&finite(plan.value)?a>=plan.value:null};}
 // ── 도전 목표 저장값(화면과 서버 공용) ── 집중 KPI는 점장이 고른 경우에만 남긴다.
 function willSnapshot(value,b,sel,up){if(!b?.ok)return {};const t=focusPlan(value,b,'trans'),f=sel?focusExec(value,b,sel,up):null;
  return {basisKind:b.used,basisTarget:b.kind,basisFallback:b.fallback||undefined,basisDays:b.n,basisDates:b.days,basisSales:b.sales,basisTrans:b.trans,basisUnits:b.units,baseCount:b.count,baseUpt:b.upt,atv:b.atv,asp:b.asp,lift:t?.lift,needCount:t?.goal,
   ...(up?.ok?{upliftWeek:up.lastWeek,upliftFrom:up.firstWeek||undefined,upliftN:up.n,upAtv:up.median.atv,upUpt:up.median.upt,upTrans:up.median.trans}:{}),
   ...(f?{focus:sel,focusVer:FOCUS_VER,focusMode:f.mode,focusBase:f.base,focusTheory:f.theory,focusChallenge:f.challenge,focusUplift:f.uplift,...(finite(f.exec)?{focusGoal:f.exec,focusExtra:f.extra,focusExtraUnits:f.extraUnits||undefined}:{}),focusAtv:f.goalAtv,focusUnits:f.needUnits}:{})};}
 const willRecord=(r,value,pc,snap)=>({status:r.status,value,dayTarget:r.dayTarget,prior:pc.prior,priorStatus:pc.status,rate:r.status==='ok'?r.rate:1,...snap});
 // 그날 계획에 한 번 남긴 본사 개선폭. 있으면 그대로 쓴다.
 const willFrozen=p=>p&&validDate(p.upliftWeek)&&finite(p.upAtv)&&finite(p.upUpt)&&finite(p.upTrans)?{ok:true,frozen:true,n:p.upliftN,need:UP_MIN,median:{atv:p.upAtv,upt:p.upUpt,trans:p.upTrans},lastWeek:p.upliftWeek,firstWeek:p.upliftFrom||null}:null;
 // 서버 자동 산출: 화면(challengePanel)과 같은 함수·같은 순서로 다음 영업일의 도전 목표를 낸다. 산출할 수 없으면 null.
 // rows = 한 매장의 36일 전~월말 일별 자료, planOf(date) = 이미 저장된 계획, focus를 주면 그 집중 KPI로(안 주면 저장된 선택 유지).
 function willNext(rows,weeks,planOf,now=today(),focus){const month=now.slice(0,7),mine=rows.filter(r=>r.date.slice(0,7)===month),r=recommend(mine,now);if(!r.date||r.status!=='ok')return null;
  const value=Math.round(r.value),prev=planOf(r.date)||null,sel=focus===undefined?prev?.focus||'':focus||'',from=plus(r.date,-36),b=kpiBasis(rows.filter(x=>x.date>=from&&x.date<r.date),r.date),pc=priorCompare(value,mine.find(x=>x.date===r.date)||{},mine);
  const up=b.ok?willFrozen(prev)||kpiUplift(kpiWeeksOn(weeks,r.date),r.date):null;return {date:r.date,plan:willRecord(r,value,pc,willSnapshot(value,b,sel,up))};}
 // 의지 매출과 전년 동요일(FPOS 판매리포트의 전년 비교 기준) 비교. 비율은 원값으로 계산하고 표시할 때만 반올림한다.
 // status: ok | zero(전년 0원) | closed(전년 동요일 휴무: 원본 목표·전년 모두 빈칸) | none(그날 전년 자료 없음) | new(이달 전년 자료 전체 없음: 신규 매장·미등록)
 function priorCompare(value,row,monthRows){const p=row?.prior;
  if(finite(p)&&p>0)return {status:'ok',prior:p,rate:finite(value)?value/p:null,diff:finite(value)?value-p:null};
  if(p===0)return {status:row.closedHint===true?'closed':'zero',prior:0,rate:null,diff:null};
  return {status:(monthRows||[]).some(r=>finite(r.prior)&&r.prior>0)?'none':'new',prior:null,rate:null,diff:null};}
 // 지난 달 마감 결과. 미입력일(휴무 제외)은 월말까지 모두 센다.
 function monthClose(rows,month,meta={}){const byDate=new Map(rows.filter(r=>r.date?.startsWith(month)).map(r=>[r.date,r])),all=dates(month).map(date=>({date,...byDate.get(date)}));
  const m=monthly(rows,month,dates(month).at(-1),meta),k=metrics(all),gaps=all.filter(r=>!finite(actual(r))&&!isClosed(r)).map(r=>r.date);
  return {...k,month,targetTotal:m.targetTotal,achievementFinal:ratio(k.actual,m.targetTotal),targetGap:finite(k.actual)&&finite(m.targetTotal)?k.actual-m.targetTotal:null,yoyGap:k.yoyGap,gaps,closedDays:all.filter(isClosed).length,latest:m.latest};}
 function monthly(rows,month,asOf=today(),meta={}){
  const byDate=new Map(rows.filter(r=>r.date?.startsWith(month)).map(r=>[r.date,r]));
  const all=dates(month).map(date=>({date,...byDate.get(date)}));
  const observed=all.filter(r=>r.date<=asOf&&finite(actual(r)));
  const latest=observed.at(-1)?.date||'';
  const elapsed=latest?all.filter(r=>r.date<=latest):[];
  const target=complete(all,'target')?sum(all,'target'):null;
  const closed=isClosed;
  const missing=elapsed.filter(r=>!finite(actual(r))&&!closed(r)).length;
  const stats=metrics(observed);
  const pace=to=>{const seen=to.filter(r=>finite(actual(r)));return target!==null&&seen.length&&complete(seen,'target')?((rate)=>rate===null?null:rate*target)(ratio(seen.reduce((a,r)=>a+actual(r),0),sum(seen,'target'))):null;};
  const forecast=pace(observed);
  const fc=Number.isFinite(forecast)?forecast:null;
  const remaining=finite(target)&&finite(stats.actual)?Math.max(0,target-stats.actual):null;
  const remainderDays=latest?all.filter(r=>r.date>latest).length:all.length;
  const rest=latest?all.filter(r=>r.date>latest):[],restOpen=rest.filter(r=>!closed(r)).length;
  const remainingTarget=target!==null&&latest?sum(rest,'target'):null;
  const need=requiredRatio({target,actual:stats.actual,latest,missing,remainingTarget,restDays:restOpen});
  return {...stats,month,targetTotal:target,priorMonth:finite(meta.priorMonth)?meta.priorMonth:null,priorBasis:meta.priorBasis||'전년 동요일',forecast:fc,forecastAchievement:ratio(fc,target),forecastYoy:ratio(fc,meta.priorMonth),priorTotal:complete(all,'prior')?sum(all,'prior'):null,forecastYoyWeekday:complete(all,'prior')?ratio(fc,sum(all,'prior')):null,cumGap:stats.gap,forecastGap:finite(fc)&&finite(target)?fc-target:null,remaining,requiredDaily:ratio(remaining,latest?restOpen:all.filter(r=>!closed(r)).length),restOpenDays:latest?restOpen:all.filter(r=>!closed(r)).length,openDays:all.filter(r=>!closed(r)).length,remainingTarget,required:need.value,requiredStatus:need.status,missing,missingDates:elapsed.filter(r=>!finite(actual(r))&&!closed(r)).map(r=>r.date),closedDays:elapsed.filter(closed).length,latest,remainderDays,early:elapsed.length>0&&elapsed.length<7,days:all,forecastHistory:observed.map(r=>({date:r.date,value:pace(observed.filter(d=>d.date<=r.date))}))};
 }
 // 잔여기간 필요 목표비 = 월 목표까지 남은 매출 ÷ 남은 기간 FPOS 일별 목표 합계. 계산 기준일 = 마지막 연속 입력일(latest).
 function requiredRatio({target,actual,latest,missing,remainingTarget,restDays}){
  if(!finite(target)||target<=0)return {value:null,status:'no-target'};
  if(!latest||!finite(actual))return {value:null,status:'no-input'};
  if(missing>0)return {value:null,status:'missing'};
  if(actual>=target)return {value:null,status:'achieved'};
  if(!restDays)return {value:null,status:'no-days'};
  if(!finite(remainingTarget)||remainingTarget<=0)return {value:null,status:'zero-target'};
  return {value:(target-actual)/remainingTarget,status:'ok'};
 }
 // 월요일 시작 주차. 월 경계를 넘는 주는 조회 월에 포함된 날짜만 집계하고 범위를 함께 돌려준다.
 function weekStartOf(d,start=1){return plus(d,-((new Date(d+'T00:00:00Z').getUTCDay()-start+7)%7));}
 function weeks(month,rows,asOf=today(),start=1){
  const list=dates(month),byDate=new Map(rows.filter(r=>r.date?.startsWith(month)).map(r=>[r.date,r])),out=[];
  for(const d of list){const m=weekStartOf(d,start);let w=out.at(-1);if(!w||w.monday!==m){w={monday:m,sunday:plus(m,6),index:out.length+1,days:[]};out.push(w);}w.days.push({date:d,...byDate.get(d)});}
  return out.map(w=>{const from=w.days[0].date,to=w.days.at(-1).date,entered=w.days.filter(r=>r.date<=asOf&&finite(actual(r))),last=entered.at(-1)?.date||'',gaps=last?w.days.filter(r=>r.date<=last&&!finite(actual(r))&&!isClosed(r)).length:0,closedDays=w.days.filter(isClosed).length;
   const k=metrics(entered),fullTarget=complete(w.days,'target')?sum(w.days,'target'):null;
   return {...w,from,to,partial:from!==w.monday||to!==w.sunday,last,gaps,done:!!last&&w.days.every(r=>finite(actual(r))||isClosed(r)),closedDays,started:!!last,fullTarget,...k};});
 }
 // 주차 진행 상태(KST 날짜 기준, 오전 시각 기준 없음). 오늘과 전일은 다음 날 입력하는 흐름이라 누락으로 보지 않는다.
 // 예정: 시작 전 · 미입력: 전일보다 앞선 날에 빈칸 · 마감: 지난 주 전부 입력 · 진행 중: 이번 주 빈칸 없음(첫날 포함).
 // 정기휴무는 제외하고, 0원으로 입력한 날은 입력한 날이다.
 // 2026-12-15 통합 요청서 1: 미입력은 월초(또는 주 시작)~전일 영업일 빈칸을 모두 센다. 전일도 한 번 포함하고, 시각(10시 등) 기준은 두지 않는다.
 // 정기휴무는 제외, 입력된 0원은 완료. 목표가 비어 있다는 이유만으로 휴무로 보지 않는다(isClosed 규칙 그대로).
 function weekState(w,asOf=today()){if(!w||w.from>asOf)return {key:'plan',label:'예정',missing:0};const inWeek=w.days.filter(r=>r.date<asOf),miss=inWeek.filter(r=>!isClosed(r)&&!finite(actual(r))),closedN=inWeek.filter(isClosed).length,open=inWeek.length-closedN,info={missing:miss.length,open,closed:closedN,entered:open-miss.length};
  if(miss.length)return {key:'miss',label:'미입력',...info,yday:miss.some(r=>r.date===plus(asOf,-1))};
  if(w.to<asOf)return {key:'done',label:'마감',...info};
  return {key:'run',label:'진행 중',...info};}
 // 월 누계 미입력: 해당 월 1일~min(월말, 전일). 화면·AM 알림이 모두 이 함수 하나를 쓴다.
 function monthMissing(rows,month,asOf=today()){const from=month+'-01',end=dates(month).at(-1),y=plus(asOf,-1),to=end<y?end:y;if(to<from)return {count:0,dates:[],from,to:null,open:0,closed:0,entered:0};const p=period((rows||[]).filter(r=>r.date>=from&&r.date<=to),from,to,to);return {count:p.missing,dates:p.missingDates,from,to,open:p.openDays,closed:p.closedDays,entered:p.openDays-p.missing};}
 function aggregate(items){
  const sums={};for(const k of ['actual','units','transactions','visitors','kids','targetTotal','forecast','remaining','priorMonth']){const subset=items.filter(s=>finite(s[k]));sums[k]=subset.length?sum(subset,k):null;sums[k+'Count']=subset.length;}
  const weighted=(num,den)=>{const pair=items.filter(s=>finite(s[num])&&finite(s[den]));return ratio(sum(pair,num),sum(pair,den));};
  // 매장별 비교 가능 쌍을 더한다. 쌍이 없는 옛 형식 항목은 매장 단위 짝으로 대신한다.
  const P={};for(const key of ['target','prior','conversion','upt','atv','asp','kidsShare']){let a=0,b=0,n=0,stores=0;for(const it of items){let p=it.pairs?.[key];
    if(!p){const map={target:['actual','target'],prior:['actual','prior'],conversion:['transactions','visitors'],upt:['units','transactions'],atv:['actual','transactions'],asp:['actual','units'],kidsShare:['kids','actual']}[key];p=finite(it[map[0]])&&finite(it[map[1]])?[it[map[0]],it[map[1]],1]:[0,0,0];}
    if(p[2]){a+=p[0];b+=p[1];n+=p[2];stores++;}}P[key]=[a,b,n,stores];}
  const withActual=items.filter(s=>finite(s.actual)).length,mx=items.reduce((a,it)=>({fpos:a.fpos+(it.kpiMix?.fpos||0),manual:a.manual+(it.kpiMix?.manual||0)}),{fpos:0,manual:0});mx.mixed=mx.fpos>0&&mx.manual>0;
  return {...sums,kpiMix:mx,target:P.target[3]?P.target[1]:null,prior:P.prior[3]?P.prior[1]:null,targetActual:P.target[3]?P.target[0]:null,priorActual:P.prior[3]?P.prior[0]:null,targetCount:P.target[3],priorCount:P.prior[3],
   achievement:pairRatio(P.target),yoy:pairRatio(P.prior),gap:pairGap(P.target),yoyGap:pairGap(P.prior),
   conversion:pairRatio(P.conversion),upt:pairRatio(P.upt),atv:pairRatio(P.atv),asp:pairRatio(P.asp),kidsShare:pairRatio(P.kidsShare),
   targetExcludedStores:withActual-P.target[3],priorExcludedStores:withActual-P.prior[3],targetExcludedDays:items.reduce((a,x)=>a+(x.pairs?.target?.[2]?x.targetExcluded||0:0),0),priorExcludedDays:items.reduce((a,x)=>a+(x.pairs?.prior?.[2]?x.priorExcluded||0:0),0),
   forecastAchievement:weighted('forecast','targetTotal'),forecastYoy:weighted('forecast','priorMonth'),forecastGap:(fp=>fp.length?sum(fp,'forecast')-sum(fp,'targetTotal'):null)(items.filter(s=>finite(s.forecast)&&finite(s.targetTotal))),count:items.length,pairs:P};
 }
 function seed(){return {stores:roster.map(s=>({...s,id:s.code,_v:'1'})),sales:[],weeklySales:[],actions:[],cases:[],weeks:[],links:[],events:[],routines:[],visits:[],people:[],notes:[],comments:[],photos:{},periods:{},requests:{},through:today(),routineStart:today(),defaultMonth:'2027-01',today:today(),mode:'shared',schemaVersion:2};}
 function migrateLegacy(input){
  if(!input||typeof input!=='object'||!Array.isArray(input.stores))throw Error('기존 매장 데이터를 확인할 수 없습니다.');
  const result=structuredClone(input),changes=[],conflicts=[];
  const remap=v=>typeof v==='string'?v.replace(/(^|\|)(U0[1-5]|B0[1-6])(?=$|\|)/g,(_,sep,a)=>sep+aliases[a]):v;
  for(const [kind,list] of Object.entries(result)){
   if(!Array.isArray(list))continue;
   const ids=new Set();for(const r of list){if(!r||typeof r!=='object')continue;const old=r.code;r.code=old===undefined?undefined:code(old);if(old&&old!==r.code)changes.push({kind,from:old,to:r.code});
    for(const key of ['id','action','target','store','storeCode'])if(typeof r[key]==='string')r[key]=remap(r[key]);
    if(kind!=='events'&&r.id&&ids.has(r.id)){conflicts.push({kind,id:r.id,incoming:structuredClone(r),current:structuredClone(list.find(x=>x.id===r.id))});r.__migrationDuplicate=true;}if(r.id)ids.add(r.id);
   }
  }
  for(const [kind,list]of Object.entries(result))if(Array.isArray(list))result[kind]=list.filter(r=>!r?.__migrationDuplicate);
  for(const s of roster){const old=result.stores.find(r=>r.code===s.code);if(old)Object.assign(old,{id:s.code,code:s.code,name:s.name,region:s.region,active:old.active!==false});else result.stores.push({...s,id:s.code,_v:'1'});}
  const defaults=seed();for(const [k,v] of Object.entries(defaults))if(result[k]===undefined)result[k]=v;
  result.stores.forEach(s=>{if(s.code==='MBM016')s.active=false;});result.migrationConflicts=[...(result.migrationConflicts||[]),...conflicts];result.schemaVersion=2;result.mode='shared';return {state:result,changes,conflicts};
 }
 function mergeLegacy(current,incoming){
  const state=structuredClone(current),conflicts=[];for(const [k,list]of Object.entries(incoming)){
   if(!Array.isArray(list)){if(!present(state[k]))state[k]=list;continue;}
   if(!Array.isArray(state[k]))state[k]=[];
   for(const row of list){if(k==='events'){if(!state[k].some(e=>JSON.stringify(e)===JSON.stringify(row)))state[k].push(row);continue;}const existing=state[k].find(r=>r.id&&r.id===row.id);if(!existing)state[k].push(row);else if(JSON.stringify(existing)!==JSON.stringify(row)){
    const populated=Object.entries(existing).some(([f,v])=>!['id','code','name','region','alias','active','kids','_v','month'].includes(f)&&present(v));
    if(!populated)Object.assign(existing,row);else {conflicts.push({kind:k,id:row.id,incoming:row,current:existing});}
   }}
  }
  state.migrationConflicts=[...(state.migrationConflicts||[]),...conflicts];return {state,conflicts};
 }
 function validateDaily(row){
  if(!validDate(row.date))throw Error('올바른 날짜를 선택해 주세요.');
  for(const k of ['manualActual','units','transactions','visitors','kids'])if(present(row[k])&&(!finite(row[k])||row[k]<0||row[k]>1e12||!Number.isInteger(row[k])))throw Error('매출·수량은 0 이상의 정수로 입력해 주세요.');
  if(!finite(row.manualActual))throw Error('매출을 입력해 주세요.');
  if(!finite(row.units)||!finite(row.transactions))throw Error('판매수량과 구매건수를 입력해 주세요.');
  if(finite(row.visitors)&&row.transactions>row.visitors)throw Error('구매건수가 입점객 수보다 큽니다. 원본 수치를 확인해 주세요.');
  if(finite(row.kids)&&row.kids>row.manualActual)throw Error('키즈 매출이 전체 매출보다 큽니다.');return row;
 }
 return {willSnapshot,willRecord,willFrozen,willNext,FOCUS_VER,kpiMix,kpiAmt,monthMissing,weekCheck,kpiUplift,kpiWeeksOn,focusExec,dayKind,kpiBasis,kpiDayCheck,focusPlan,focusResult,isClosed,priorCompare,monthClose,between,period,recommend,willBasis,willPlan,requiredRatio,weeks,weekState,weekStartOf,channels:['마트','백화점','가두점'],channelDraft:{MBM021:'백화점',MCL052:'백화점',MCM029:'백화점',MCM020:'백화점',MCM018:'백화점',MCL034:'마트',MBM030:'마트',MCM035:'마트',MCL047:'마트',MBL024:'가두점',MBL019:'가두점'},normalizeChannel:v=>{const t=String(v??'').replace(/\s/g,'');return !t?null:/백화/.test(t)?'백화점':/마트|할인|대형/.test(t)?'마트':/가두|로드|단독/.test(t)?'가두점':null;},roster,aliases,hqTypes,present,finite,ratio,today,plus,validDate,validMonth,days,dates,monday,weekday,code,actual,sum,metrics,monthly,aggregate,seed,migrateLegacy,mergeLegacy,validateDaily};
})();
