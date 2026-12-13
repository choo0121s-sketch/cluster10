// SALES HUB 내 매장: 조회 월 이동, 의지 매출 보드(본사 일 목표 · 전년 동요일 비교), 날짜별 의지 매출 보존과 영업 후 결과, 마감 월 · 예정 월 보드
const WILL={map:new Map(),loaded:new Set(),busy:false,sent:new Map(),timer:null};
const MONTH_MIN='2020-01';
function curMonth(){return D.today().slice(0,7);}
function monthMode(month=A.month){const c=curMonth();return month===c?'current':month<c?'past':'future';}
function monthMax(){let m=curMonth();for(let i=0;i<24;i++)m=nextMonthOf(m);return m;}
function ym(month){return month.slice(0,4)+'년 '+(+month.slice(5))+'월';}
// 조회 월과 상관없이 실제 날짜의 원본 행. 이번 달·입력 날짜의 달은 refresh에서 항상 함께 불러온다.
function liveRow(code,date){cacheMerge([],[]);return A.cache.rows.get(code+'|'+date)||A.daily.find(r=>r.code===code&&r.date===date)||{};}
function liveRows(code,month){if(month===A.month)return A.daily.filter(r=>r.code===code);cacheMerge([],[]);return cachedRows(code,month+'-01',monthEnd(month));}
function liveStats(code,month){const meta=month===A.month?(A.months.find(r=>r.code===code)||{}):cachedMeta(code,month);return D.monthly(liveRows(code,month),month,D.today(),meta);}
const signed=v=>D.finite(v)?(v>0?'+':v<0?'−':'')+won(Math.abs(v))+'원':'—';
function datesText(list,max=4){const runs=[];for(const d of list){const r=runs.at(-1);if(r&&D.plus(r[1],1)===d)r[1]=d;else runs.push([d,d]);}const t=runs.map(([a,b])=>a===b?md(a):md(a)+'~'+md(b));return t.slice(0,max).join(', ')+(t.length>max?' 외':'');}
const signTone=v=>!D.finite(v)?'':v>0?'up':v<0?'down':'';

// ── 조회 월 ─────────────────────────────────────────
function monthNav(){const m=A.month,mode=monthMode(),prev=prevMonthOf(m),next=nextMonthOf(m),y=A.pickYear||+m.slice(0,4),tag={current:'진행 중',past:'마감',future:'예정'}[mode];
 const step=(label,month,aria,dis)=>'<button type="button" class="mn-step" data-act="month-go" data-month="'+month+'" aria-label="'+aria+'"'+(dis?' disabled':'')+'>'+label+'</button>';
 const grid=Array.from({length:12},(_,i)=>{const v=y+'-'+String(i+1).padStart(2,'0'),off=v<MONTH_MIN||v>monthMax();return '<button type="button" class="mp-m'+(v===m?' on':'')+(v===curMonth()?' now':'')+'" data-act="month-go" data-month="'+v+'"'+(off?' disabled':'')+' aria-pressed="'+(v===m)+'">'+(i+1)+'월</button>';}).join('');
 return '<div class="month-nav" role="group" aria-label="조회 월">'+step('<span aria-hidden="true">‹</span>',prev,'이전 달 '+ym(prev),prev<MONTH_MIN)+'<details class="month-pop"'+(A.monthPop?' open':'')+'><summary aria-label="조회 월 '+ym(m)+' · 눌러서 연월 선택"><b>'+ym(m)+'</b><span class="mn-tag '+mode+'">'+tag+'</span></summary><div class="mp-panel"><div class="mp-year"><button type="button" data-act="pick-year" data-year="'+(y-1)+'" aria-label="'+(y-1)+'년"'+(y-1<+MONTH_MIN.slice(0,4)?' disabled':'')+'>‹</button><b>'+y+'년</b><button type="button" data-act="pick-year" data-year="'+(y+1)+'" aria-label="'+(y+1)+'년"'+(y+1>+monthMax().slice(0,4)?' disabled':'')+'>›</button></div><div class="mp-grid">'+grid+'</div></div></details>'+step('<span aria-hidden="true">›</span>',next,'다음 달 '+ym(next),next>monthMax())+(mode==='current'?'':'<button type="button" class="mn-now" data-act="month-go" data-month="'+curMonth()+'">이번 달</button>')+'</div>';}

// ── 의지 매출 보존 ───────────────────────────────────
function willKey(code,date){return code+'|'+date;}
function wantWill(code){if(WILL.loaded.has(code)||WILL.busy)return WILL.loaded.has(code);WILL.busy=true;const t=D.today();api('/api/will?code='+encodeURIComponent(code)+'&from='+D.plus(t,-400)+'&to='+D.plus(t,31)).then(b=>{for(const it of b.items)WILL.map.set(willKey(code,it.date),it);WILL.loaded.add(code);}).catch(()=>WILL.loaded.add(code)).finally(()=>{WILL.busy=false;if(typeof render==='function'&&!document.activeElement?.matches?.('input,textarea'))render();});return false;}
const WILL_SAME=['value','dayTarget','prior','needCount','willUpt','priorStatus'];
// 영업 전(그날 실적이 없을 때)에 화면에 보인 의지 매출을 그날 계획으로 남긴다. 실적이 들어온 날은 서버가 거절한다.
function rememberWill(code,date,plan){if(code!==myStore()||date<D.today()||!WILL.loaded.has(code))return;const k=willKey(code,date),old=WILL.map.get(k),sent=WILL.sent.get(k);
 if((old&&WILL_SAME.every(f=>old[f]===plan[f]))||(sent&&WILL_SAME.every(f=>sent[f]===plan[f])))return;WILL.sent.set(k,plan);clearTimeout(WILL.timer);
 WILL.timer=setTimeout(()=>api('/api/will',{code,date,plan}).then(b=>{if(!b.skipped)WILL.map.set(k,b);}).catch(()=>WILL.sent.delete(k)),1200);}
// 저장해 둔 계획과 그날 실제 실적 비교. 계획이 없던 날은 만들지 않는다.
function planResult(code,date){const p=WILL.map.get(willKey(code,date)),r=liveRow(code,date),a=D.actual(r);if(!p||!D.finite(a)||!D.finite(p.value)||p.value<=0)return null;
 const k=D.metrics([{date,...r}]);return {plan:p,actual:a,rate:a/p.value,diff:a-p.value,achievement:k.achievement,yoy:k.yoy,trans:r.transactions,upt:k.upt,targetDiff:D.finite(r.target)?a-r.target:null};}
function planResultHTML(code,date){const x=planResult(code,date);if(!x)return '';const p=x.plan;
 const row=(k,plan,act,extra='')=>'<tr><th scope="row">'+k+'</th><td class="num">'+plan+'</td><td class="num">'+act+'</td><td class="num">'+extra+'</td></tr>';
 return '<div class="plan-res"><h4>의지 매출 대비 결과 <span class="'+tone(x.rate)+'">'+pct(x.rate)+'</span></h4><table><thead><tr><th></th><th class="num">영업 전 계획</th><th class="num">실제</th><th class="num">차이</th></tr></thead><tbody>'+
  row('매출',won(p.value)+'원',won(x.actual)+'원','<span class="'+signTone(x.diff)+'">'+signed(x.diff)+'</span>')+
  row('목표비',pct(D.finite(p.dayTarget)&&p.dayTarget>0?p.value/p.dayTarget:null),pct(x.achievement))+
  row('전년비',pct(D.finite(p.prior)&&p.prior>0?p.value/p.prior:null),pct(x.yoy))+
  row('구매건수',D.finite(p.needCount)?n(p.needCount)+'건':'—',D.finite(x.trans)?n(x.trans)+'건':'—',D.finite(p.needCount)&&D.finite(x.trans)?(x.trans-p.needCount>0?'+':'')+n(x.trans-p.needCount)+'건':'')+
  row('객수량',D.finite(p.willUpt)?n(p.willUpt,2):'—',n(x.upt,2))+'</tbody></table><p class="meta">계획은 '+md(date)+' 영업 전 마지막으로 계산된 값입니다. 실적을 입력한 뒤에는 다시 계산하지 않습니다.</p></div>';}

// ── 비교 줄(본사 일 목표 · 전년 동요일) ───────────────
function cmpRow(label,amount,rateLabel,rate,diff,note){return '<div class="cmp-row" role="row"><span class="cmp-k" role="rowheader">'+label+'</span><b class="cmp-v" role="cell">'+amount+'</b>'+(note?'<span class="cmp-note" role="cell">'+note+'</span>':'<span class="cmp-r" role="cell">'+rateLabel+' <b class="'+tone(rate)+'">'+pct(rate)+'</b></span><span class="cmp-d '+signTone(diff)+'" role="cell">'+signed(diff)+'</span>')+'</div>';}
function priorCell(pc){return {ok:won(pc.prior)+'원',zero:'0원',closed:'휴무',none:'자료 없음',new:'자료 없음'}[pc.status];}
function priorNote(pc){return {zero:'전년 매출 0원 · 전년비 산출 안 함',closed:'전년 동요일 정기휴무 · 비교 안 함',none:'판매리포트에 이날 전년 실적이 없습니다',new:'전년 실적 없음 · 신규 매장 또는 미등록'}[pc.status]||'';}
function willCompare(value,dayTarget,pc,hold){const hasV=D.finite(value)&&!hold;
 const t=D.finite(dayTarget)?cmpRow('본사 일 목표',won(dayTarget)+'원','목표비',hasV&&dayTarget>0?value/dayTarget:null,hasV?value-dayTarget:null,hasV?'':' '):cmpRow('본사 일 목표','미등록','',null,null,'월 목표를 등록하면 표시됩니다');
 const p=pc.status==='ok'?cmpRow('전년 동요일',priorCell(pc),'전년비',hasV?pc.rate:null,hasV?pc.diff:null,hasV?'':' '):cmpRow('전년 동요일',priorCell(pc),'',null,null,priorNote(pc));
 const warn=hasV&&pc.status==='ok'&&pc.diff<0?'<p class="cmp-warn" role="note">의지 매출을 달성해도 전년보다 <b>'+won(-pc.diff)+'원</b> 부족합니다.</p>':'';
 return '<div class="will-cmp" role="table" aria-label="비교 기준">'+(hasV?'<div class="cmp-row cmp-head" role="row"><span role="columnheader">비교 기준</span><span role="columnheader">금액</span><span role="columnheader">의지 매출 달성 시</span><span role="columnheader">차액</span></div>':'')+t+p+'</div>'+warn;}

// ── 이번 달: 금일 의지 매출 ────────────────────────────
function willHero(code,m){const now=D.today(),cm=now.slice(0,7);if(A.month!==cm)return A.month<cm?closeBoard(code):futureBoard(code);
 const rows=liveRows(code,cm),r=D.recommend(rows,now),mon=(+cm.slice(5))+'월 목표';m=liveStats(code,cm);wantWill(code);
 const left=D.finite(m.targetTotal)?m.targetTotal-(D.finite(m.actual)?m.actual:0):null;
 const foot='<div class="will-foot"><span>'+mon+' <b>'+(D.finite(m.targetTotal)?won(m.targetTotal)+'원':'미등록')+'</b></span>'+(left===null?'':left>0?'<span>달성까지 <b>'+won(left)+'원</b></span>':'<span>월 목표 <b class="will-done">'+(left<0?'초과 달성 +'+won(-left)+'원':'달성')+'</b></span>');
 if(!r.date)return '<section class="will v2 will-empty" aria-label="의지 매출"><div class="will-main"><h2 class="will-title">의지 매출</h2><p class="will-msg">이번 달 남은 영업일이 없습니다. 다음 달 목표를 등록하면 이어서 표시됩니다.</p></div>'+foot+'</div></section>';
 const when=r.date===now?'오늘':'다음 영업일',title='<h2 class="will-title" id="will-title"><span class="will-date">'+md(r.date)+'</span> 의지 매출<span class="will-when">'+when+'</span></h2>';
 let basis=null;if(['ok','achieved'].includes(r.status)){const pm=prevMonthOf(cm),src=want(pm,cm)?cachedRows(code,D.plus(r.date,-28),D.plus(r.date,-1)):rows;basis=D.willBasis(src,r.date);}
 const value=r.status==='ok'?Math.round(r.value):r.status==='achieved'?r.dayTarget:null,plan=D.willPlan(value,r.dayTarget,basis),row=liveRow(code,r.date),pc=D.priorCompare(value,row,rows),hold=!['ok','achieved'].includes(r.status);
 let main,ways='',why='';
 if(!hold){main='<p class="will-value'+(r.status==='ok'&&r.rate>1?' over':'')+'"><span class="num">'+won(value)+'</span><span class="unit">원</span></p>'+(r.status==='achieved'?'<p class="will-note">월 목표를 이미 달성해 본사 일 목표를 의지 매출로 둡니다.</p>':'')+willCompare(value,r.dayTarget,pc,false);
  rememberWill(code,r.date,{status:r.status,value,dayTarget:r.dayTarget,prior:pc.prior,priorStatus:pc.status,rate:r.status==='ok'?r.rate:1,...(plan?{needCount:plan.needCount,baseCount:plan.baseCount,extraCount:plan.extraCount,willUpt:plan.willUpt,extraUnits:plan.extraUnits,baseUpt:basis.upt,atv:basis.atv,asp:basis.asp,basisDays:basis.days.length}:{})});
  const daysTxt=basis?.days?.length?'최근 '+basis.days.length+'영업일':'';
  if(!plan)ways='<div class="will-ways empty"><h3>달성 방법</h3><p>판매수량·구매건수가 함께 입력된 날이 3일 이상 쌓이면 필요 구매건수와 객수량을 계산합니다.'+(basis?.days?.length?' 지금은 '+basis.days.length+'일입니다.':'')+'</p></div>';
  else ways='<div class="will-ways"><h3>달성 방법 <span>'+(plan.extraSales>0?'둘 중 하나로 채우면 됩니다':'본사 목표 수준이면 충분합니다')+'</span></h3><div class="ways"><section class="way"><h4>필요 구매건수</h4><p class="way-val">'+n(plan.needCount)+'<small>건</small></p><p class="way-sub">'+(plan.extraSales>0?'본사 목표 '+n(plan.baseCount)+'건 대비 <b>+'+n(plan.extraCount)+'건</b>':'본사 목표 '+n(plan.baseCount)+'건 이내')+'</p></section><div class="way-or" aria-hidden="true">또는</div><section class="way'+(plan.stretch?' stretch':'')+'"><h4>의지 객수량</h4><p class="way-val">'+n(plan.willUpt,2)+'<small>개</small></p><p class="way-sub">평소 '+n(basis.upt,2)+(plan.extraSales>0?' → 판매수량 <b>+'+n(plan.extraUnits)+'개</b>':' 수준 유지')+'</p>'+(plan.stretch?'<p class="way-warn">평소보다 '+pct(plan.lift-1)+' 높아 객수량만으로는 어렵습니다. 구매건수와 나눠 채워 주세요.</p>':'')+'</section></div><p class="will-atv">'+daysTxt+' 합계 기준 · 객단가 '+won(basis.atv)+'원 · 평균단가 '+won(basis.asp)+'원'+(basis.partial?' · 자료가 적어 참고용':'')+'</p></div>';
  const step=(k,v,e)=>'<li><span>'+k+'</span><b>'+v+'</b><em>'+e+'</em></li>';
  if(r.status==='ok'){const done=m.targetTotal-r.remaining,prev=D.plus(r.date,-1);why='<ol>'+step('남은 금액',won(m.targetTotal)+' − '+won(done)+' = '+won(r.remaining)+'원','월 목표 − '+md(prev)+'까지 실적')+step('필요 페이스',won(r.remaining)+' ÷ '+won(r.restTarget)+' = '+pct(r.rate),'남은 금액 ÷ '+md(r.date)+'~월말 일별 목표 합계')+step('의지 매출',won(r.dayTarget)+' × '+won(r.remaining)+' ÷ '+won(r.restTarget)+' = '+won(value)+'원','본사 일 목표 × 필요 페이스. 화면의 '+pct(r.rate)+'는 반올림 표시라 곱하면 몇 원 차이가 나므로 원래 금액으로 계산합니다(원 단위 반올림)')+
   (pc.status==='ok'?step('예상 전년비',won(value)+' ÷ '+won(pc.prior)+' = '+pct(pc.rate),'의지 매출 ÷ 전년 동요일 매출(판매리포트 전년 비교 기준) · 전년 실적은 비교용이며 의지 매출 계산에는 쓰지 않습니다'):'')+
   (plan?step('기준 KPI','객단가 '+won(basis.atv)+'원 · 객수량 '+n(basis.upt,2)+' · 평균단가 '+won(basis.asp)+'원',daysTxt+'('+basis.days.slice(-1).map(md)+'~'+md(basis.days[0])+') 매출 '+won(basis.sales)+' · 구매건수 '+n(basis.trans)+' · 판매수량 '+n(basis.units)+' 합계로 계산')+step('필요 구매건수',won(value)+' ÷ '+won(basis.atv)+' → '+n(plan.needCount)+'건','의지 매출 ÷ 기준 객단가, 올림 · 본사 목표 기준 '+n(plan.baseCount)+'건(본사 일 목표 ÷ 객단가, 올림)')+step('의지 객수량',n(plan.needUnits)+'개 ÷ '+n(plan.baseCount)+'건 = '+n(plan.willUpt,2),'필요 판매수량(의지 매출 ÷ 평균단가, 올림) ÷ 본사 목표 기준 구매건수')+step('추가 판매수량',won(plan.extraSales)+' ÷ '+won(basis.asp)+' → '+n(plan.extraUnits)+'개','추가 매출 ÷ 평균단가, 올림 · 참고치')+'<li class="why-note">구매건수와 객수량은 각각 따로 계산한 방법입니다. 둘 다 동시에 채울 필요는 없습니다.</li>':step('구매건수·객수량','계산 보류','판매수량·구매건수가 함께 입력된 날이 최근 4주 안에 3일 이상 필요'))+'</ol>';}
 }else{const msg={'missing':'<b>'+(r.gaps||[]).slice(0,4).map(md).join(', ')+((r.gaps||[]).length>4?' 외':'')+'</b> 실적을 입력하면 계산됩니다.','zero-target':'남은 기간 일별 목표 합계가 0원이라 계산할 수 없습니다.','no-target':'월 목표가 등록되지 않았습니다. 아래 「월 목표 등록」에서 판매리포트를 올려 주세요.'}[r.status]||'';
  main='<p class="will-value hold"><span class="num">계산 보류</span></p><p class="will-msg">'+msg+'</p>'+(r.status==='missing'&&code===myStore()?'<div class="will-act">'+button(md(r.gaps[0])+' 실적 입력','set-date',{date:r.gaps[0]},'light')+'</div>':'')+(D.finite(r.dayTarget)||pc.status==='ok'?willCompare(null,r.dayTarget,pc,true):'');}
 const mine=code===myStore(),has=mine&&!!(ACT.map.get(actKey(code,r.date))?.text||'').trim();if(!why)why='<p class="why-empty">'+(r.status==='achieved'?'월 목표를 달성해 본사 일 목표를 그대로 씁니다.':'의지 매출이 계산되면 산출 근거가 여기에 표시됩니다.')+'</p>';
 const last=lastResult(code,r.date),res=last?'<div class="will-res"><span>'+md(last.date)+' 결과</span><b>'+won(last.x.actual)+'원</b><span>의지 매출 '+won(last.x.plan.value)+'원 대비 <b class="'+tone(last.x.rate)+'">'+pct(last.x.rate)+'</b> <em class="'+signTone(last.x.diff)+'">'+signed(last.x.diff)+'</em></span>'+button('계획 대비 보기','plan-result',{code,date:last.date},'link-btn')+'</div>':'';
 const details='<details class="will-why"'+(A.whyOpen?' open':'')+'><summary>'+(mine?'산출 근거 · 금일 ACTION':'산출 근거')+'<span class="act-dot"'+(has?'':' hidden')+'>메모 있음</span></summary><div class="why-grid'+(mine?'':' solo')+'"><div class="why-calc"><h3>산출 근거</h3>'+why+'</div>'+actionPanel(code,r.date)+'</div></details>';
 return '<section class="will v2'+(hold?' is-hold':'')+'" aria-labelledby="will-title"><div class="will-main">'+title+main+'</div><div class="will-side">'+ways+'</div>'+res+foot+details+'</div></section>';}
// 보드 날짜 이전 7일 안에서 계획이 남아 있고 실적이 입력된 가장 최근 날
function lastResult(code,before){for(let i=1;i<=7;i++){const date=D.plus(before,-i),x=planResult(code,date);if(x)return {date,x};}return null;}

// ── 지난 달: 마감 결과 ────────────────────────────────
function closeBoard(code){const c=D.monthClose(A.daily.filter(r=>r.code===code),A.month,A.months.find(r=>r.code===code)||{}),mon=(+A.month.slice(5))+'월',gaps=c.gaps.length,has=D.finite(c.actual);
 const pill=has?(gaps?'<span class="will-when warn">미입력 '+gaps+'일 · 잠정</span>':'<span class="will-when ok">마감</span>'):'<span class="will-when">실적 없음</span>';
 const title='<h2 class="will-title" id="will-title"><span class="will-date">'+ym(A.month)+'</span> 마감 실적'+pill+'</h2>';
 if(!has)return '<section class="will v2 close-board" aria-labelledby="will-title"><div class="will-main">'+title+'<p class="will-msg">이 달에 입력된 실적이 없습니다.'+(D.finite(c.targetTotal)?' 월 목표는 '+won(c.targetTotal)+'원이었습니다.':'')+'</p></div><div class="will-foot"><span>'+button('일별 실적 보기','hub-tab',{tab:'daily'},'link-btn')+'</span></div></section>';
 const t=D.finite(c.targetTotal)?cmpRow(mon+' 목표',won(c.targetTotal)+'원','달성률',c.achievementFinal,c.targetGap):cmpRow(mon+' 목표','미등록','',null,null,'목표가 등록되지 않은 달입니다');
 const p=D.finite(c.prior)&&c.prior>0?cmpRow('전년 동요일 합계',won(c.prior)+'원','전년비',c.yoy,c.yoyGap):cmpRow('전년 동요일 합계','자료 없음','',null,null,'전년 실적이 없어 전년비를 계산하지 않습니다');
 const kpi='<dl class="will-facts close-kpi">'+[['구매건수',D.finite(c.transactions)?n(c.transactions)+'건':'—'],['판매수량',D.finite(c.units)?n(c.units)+'개':'—'],['객단가',D.finite(c.atv)?won(c.atv)+'원':'—'],['객수량',n(c.upt,2)],['평균단가',D.finite(c.asp)?won(c.asp)+'원':'—'],['입력 · 휴무',n(c.entered)+'일 · '+n(c.closedDays)+'일']].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
 const gapLine=gaps?'<p class="cmp-warn" role="note">미입력 <b>'+datesText(c.gaps)+'</b> ('+gaps+'일). 입력한 날짜만 합산한 잠정 실적입니다.</p>':'';
 return '<section class="will v2 close-board" aria-labelledby="will-title"><div class="will-main">'+title+'<p class="will-value"><span class="num">'+won(c.actual)+'</span><span class="unit">원</span></p><p class="will-cap">최종 실적'+(gaps?' (잠정)':'')+'</p><div class="will-cmp" role="table" aria-label="마감 비교"><div class="cmp-row cmp-head" role="row"><span role="columnheader">비교 기준</span><span role="columnheader">금액</span><span role="columnheader">최종 비율</span><span role="columnheader">차액</span></div>'+t+p+'</div>'+gapLine+'</div><div class="will-side"><div class="will-ways"><h3>최종 KPI <span>'+(c.latest?md(c.latest)+'까지 입력':'')+'</span></h3>'+kpi+'</div></div><div class="will-foot"><span>'+button('일별·주별 실적 보기','hub-tab',{tab:'daily'},'link-btn')+'</span></div></section>';}

// ── 다음 달 이후: 예정 ────────────────────────────────
function futureBoard(code){const rows=A.daily.filter(r=>r.code===code),meta=A.months.find(r=>r.code===code)||{},m=D.monthly(rows,A.month,D.today(),meta),days=D.dates(A.month),tDays=days.filter(d=>D.finite(rows.find(r=>r.date===d)?.target)).length,pDays=rows.filter(r=>D.finite(r.prior)&&r.prior>0).length,mon=(+A.month.slice(5))+'월';
 const title='<h2 class="will-title" id="will-title"><span class="will-date">'+ym(A.month)+'</span> 예정<span class="will-when">아직 시작 전</span></h2>';
 const val=D.finite(m.targetTotal)?'<p class="will-value"><span class="num">'+won(m.targetTotal)+'</span><span class="unit">원</span></p><p class="will-cap">'+mon+' 목표</p>':'<p class="will-value hold"><span class="num">목표 미등록</span></p><p class="will-msg">아래 「월 목표 등록」에서 '+mon+' 판매리포트를 미리 올릴 수 있습니다.</p>';
 const pr=D.finite(m.priorTotal)&&m.priorTotal>0?'<div class="will-cmp" role="table" aria-label="전년 비교"><div class="cmp-row cmp-head" role="row"><span role="columnheader">비교 기준</span><span role="columnheader">금액</span><span role="columnheader">목표 기준</span><span role="columnheader">차액</span></div>'+cmpRow('전년 동요일 합계',won(m.priorTotal)+'원','목표 전년비',D.finite(m.targetTotal)?m.targetTotal/m.priorTotal:null,D.finite(m.targetTotal)?m.targetTotal-m.priorTotal:null)+'</div>':'';
 return '<section class="will v2 future-board" aria-labelledby="will-title"><div class="will-main">'+title+val+pr+'</div><div class="will-side"><div class="will-ways"><h3>등록 현황</h3><dl class="will-facts">'+[['일별 목표',tDays?tDays+'일 / '+days.length+'일':'미등록'],['전년 동요일',pDays?pDays+'일':'미등록']].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl><p class="will-atv">예상착지와 의지 매출은 그 달이 시작된 뒤 실적이 쌓이면 계산합니다. 실적은 해당 날짜가 지나야 입력할 수 있습니다.</p></div></div></section>';}

// ── 내 매장 화면 ────────────────────────────────────
function myStoreView(){const mine=myStore();if(!mine||A.picking)return storePicker();const code=viewCode(),isMine=code===mine,s=storeOf(code)||{},mode=monthMode();A.tab=A.tab||'input';A.analysisCode=code;
 let body='';if(A.tab==='input'){const m=monthStats(code),date=isMine?(A.inputDate||yesterday()):'',
   // 조회 월과 입력 날짜를 섞지 않는다: 그 달 날짜만 입력란을 보이고, 이번 달 화면은 1일의 전월 말일 입력(전일)도 허용한다. 미래 달은 입력란 없음.
   showEntry=isMine&&mode!=='future'&&!!date&&(date.slice(0,7)===A.month||(mode==='current'&&date===yesterday())),
   entry=showEntry?'<div class="mystore-entry">'+entryGuardNote(code)+entryCard(code,date,liveRow(code,date))+'</div>':'';
  const status=mode==='current'?summaryCard(code,m)+recentDays(code,m,date,isMine)+weekMini(code):mode==='past'?recentDays(code,m,date,isMine)+weekMini(code):weekMini(code);
  body=willHero(code,m)+(mode==='future'&&isMine?monthTargetPanel(code):'')+'<div class="mystore'+(entry?'':' solo')+'">'+entry+'<div class="mystore-status">'+status+'</div></div>'+(isMine&&mode!=='future'?monthTargetPanel(code):'');}
 else if(A.tab==='daily')body=dailyWeeklyView(code,isMine);else body=trendView(code);
 return (isMine?quickEntryBar(code):'')+storeHead(code,button('입력 매장 변경','pick-store'))+wxLine([s.region])+(isMine?noticeLine(code):otherStoreBanner(code))+'<div class="hub-bar">'+tabBar()+monthNav()+'</div>'+body;}
function planResultModal(code,date){const h=planResultHTML(code,date);modal(storeName(code)+' · '+md(date)+' 계획 대비 결과',h||empty('이 날짜에는 영업 전 의지 매출 기록이 없습니다.'),button('닫기','close'));}

// 월 이동 · 연도 선택 · 결과 보기 (다른 리스너보다 먼저 상태를 정리한다)
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');const pop=document.querySelector('.month-pop[open]');if(pop&&!e.target.closest('.month-pop')){pop.open=false;A.monthPop=false;}if(!el)return;const d=el.dataset;
 if(d.act==='month-go'){A.monthPop=false;A.pickYear=null;}
 else if(d.act==='pick-year'){e.preventDefault();const next=el.matches('.mp-year button:last-child');A.pickYear=+d.year;A.monthPop=true;render();setTimeout(()=>document.querySelector('.mp-year button:'+(next?'last':'first')+'-child')?.focus(),0);}
 else if(d.act==='plan-result'){planResultModal(d.code,d.date);}},true);
document.addEventListener('toggle',e=>{if(e.target.matches?.('.month-pop')){A.monthPop=e.target.open;if(!e.target.open)A.pickYear=null;}},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const pop=document.querySelector('.month-pop[open]');if(pop){pop.open=false;A.monthPop=false;pop.querySelector('summary')?.focus();}}});

// 전일 실적 바로가기 (매장명 위): 전일 미입력 · 입력 완료 · 정기휴무 · 과거 미입력. 누르면 그 날짜 입력란으로 이동한다.
function quickEntryBar(code){const y=yesterday(),t=D.today(),ym0=y.slice(0,7);if(!A.cache?.loaded?.has(ym0))return '';
 const row=liveRow(code,y)||{},act=D.actual(row),from=t.slice(8)==='01'?ym0+'-01':t.slice(0,7)+'-01';
 const past=D.between(from,D.plus(y,-1)).filter(d=>{const r=liveRow(code,d)||{date:d};return !D.finite(D.actual(r))&&!D.isClosed(r);});
 const lab='전일 '+md(y);let main;
 if(D.finite(act))main='<span class="qe-state good">'+lab+' 입력 완료</span><span class="qe-val">'+won(act)+'원</span>'+button('수정','set-date',{date:y,unlock:1},'mini');
 else if(D.isClosed(row))main='<span class="qe-state">'+lab+' 정기휴무</span>';
 else main='<span class="qe-state bad">'+lab+' 실적 미입력</span>'+button('전일 실적 입력','set-date',{date:y},'primary mini');
 const pastTxt=past.length?'<span class="qe-past"><span class="qe-state warn">과거 미입력 '+past.length+'일</span> '+button(md(past[0])+' 입력','set-date',{date:past[0]},'mini')+'</span>':'';
 return '<div class="quick-entry" role="status">'+main+pastTxt+'</div>';}

// 매장별 입력 권한(최종 개선안 2): 이 브라우저의 매장 등록 상태 안내. 'off'면 표시 안 함, '기록만'은 부드러운 안내, '등록 매장만'은 저장 불가 안내.
function entryGuardNote(code){const mode=A.settings?.writeGuard||'log';if(mode==='off'||!A.notices)return '';const reg=A.notices.store?.code||'',strict=mode==='enforce';
 if(reg===code)return '';
 const go=button('이 PC 매장 등록','route',{page:'notices'},'mini'+(strict?' primary':''));
 if(reg)return '<p class="guard-note'+(strict?' strict':'')+'"><span>이 PC는 <b>'+esc(storeName(reg))+'</b>으로 등록되어 있습니다. '+(strict?'다른 매장 실적은 저장할 수 없습니다.':'다른 매장 실적을 저장하면 AM 화면에 기록이 남습니다.')+'</span></p>';
 return '<p class="guard-note'+(strict?' strict':'')+'"><span>'+(A.notices.revoked?'이 PC의 매장 연결이 해제되었습니다. ':'이 PC는 아직 매장 등록 전입니다. ')+(strict?'등록된 매장 PC에서만 실적을 저장할 수 있습니다. AM에게 받은 6자리 코드로 등록해 주세요.':'지금은 그대로 저장됩니다. 공지보드와 같은 6자리 코드로 한 번만 등록해 두세요.')+'</span>'+go+'</p>';}
