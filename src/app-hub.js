// SALES HUB 내 매장: 조회 월 이동, 의지 매출 보드(본사 일 목표 · 전년 동요일 비교), 날짜별 의지 매출 보존과 영업 후 결과, 마감 월 · 예정 월 보드
const WILL={map:new Map(),loaded:new Set(),busy:false,sent:new Map(),timer:null,pick:new Map()};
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
const sgnPct=v=>D.finite(v)?(v>=0?'+':'−')+(Math.abs(v)*100).toFixed(1)+'%':'—';
const signTone=v=>!D.finite(v)?'':v>0?'up':v<0?'down':'';

// ── 조회 월 ─────────────────────────────────────────
function monthNav(){const m=A.month,mode=monthMode(),prev=prevMonthOf(m),next=nextMonthOf(m),y=A.pickYear||+m.slice(0,4),tag={current:'진행 중',past:'마감',future:'예정'}[mode];
 const step=(label,month,aria,dis)=>'<button type="button" class="mn-step" data-act="month-go" data-month="'+month+'" aria-label="'+aria+'"'+(dis?' disabled':'')+'>'+label+'</button>';
 const grid=Array.from({length:12},(_,i)=>{const v=y+'-'+String(i+1).padStart(2,'0'),off=v<MONTH_MIN||v>monthMax();return '<button type="button" class="mp-m'+(v===m?' on':'')+(v===curMonth()?' now':'')+'" data-act="month-go" data-month="'+v+'"'+(off?' disabled':'')+' aria-pressed="'+(v===m)+'">'+(i+1)+'월</button>';}).join('');
 return '<div class="month-nav" role="group" aria-label="조회 월">'+step('<span aria-hidden="true">‹</span>',prev,'이전 달 '+ym(prev),prev<MONTH_MIN)+'<details class="month-pop"'+(A.monthPop?' open':'')+'><summary aria-label="조회 월 '+ym(m)+' · 눌러서 연월 선택"><b>'+ym(m)+'</b><span class="mn-tag '+mode+'">'+tag+'</span></summary><div class="mp-panel"><div class="mp-year"><button type="button" data-act="pick-year" data-year="'+(y-1)+'" aria-label="'+(y-1)+'년"'+(y-1<+MONTH_MIN.slice(0,4)?' disabled':'')+'>‹</button><b>'+y+'년</b><button type="button" data-act="pick-year" data-year="'+(y+1)+'" aria-label="'+(y+1)+'년"'+(y+1>+monthMax().slice(0,4)?' disabled':'')+'>›</button></div><div class="mp-grid">'+grid+'</div></div></details>'+step('<span aria-hidden="true">›</span>',next,'다음 달 '+ym(next),next>monthMax())+(mode==='current'?'':'<button type="button" class="mn-now" data-act="month-go" data-month="'+curMonth()+'">이번 달</button>')+'</div>';}

// ── 의지 매출 보존 ───────────────────────────────────
function willKey(code,date){return code+'|'+date;}
function wantWill(code){if(WILL.loaded.has(code)||WILL.busy)return WILL.loaded.has(code);WILL.busy=true;const t=D.today();api('/api/will?code='+encodeURIComponent(code)+'&from='+D.plus(t,-400)+'&to='+D.plus(t,31)).then(b=>{for(const it of b.items)WILL.map.set(willKey(code,it.date),it);WILL.loaded.add(code);}).catch(()=>WILL.loaded.add(code)).finally(()=>{WILL.busy=false;if(typeof render==='function'&&!document.activeElement?.matches?.('input,textarea'))render();});return false;}
const WILL_SAME=['value','dayTarget','prior','needCount','willUpt','priorStatus','focus','focusGoal','focusMode','upliftWeek','basisDays','basisKind','atv','asp','baseUpt'];
// 영업 전(그날 실적이 없을 때)에 화면에 보인 의지 매출을 그날 계획으로 남긴다. 실적이 들어온 날은 서버가 거절한다.
function rememberWill(code,date,plan){if(code!==myStore()||date<D.today()||!WILL.loaded.has(code))return;const k=willKey(code,date),old=WILL.map.get(k),sent=WILL.sent.get(k);
 if((old&&WILL_SAME.every(f=>old[f]===plan[f]))||(sent&&WILL_SAME.every(f=>sent[f]===plan[f])))return;WILL.sent.set(k,plan);clearTimeout(WILL.timer);
 WILL.timer=setTimeout(()=>api('/api/will',{code,date,plan}).then(b=>{if(!b.skipped)WILL.map.set(k,b);}).catch(()=>WILL.sent.delete(k)),1200);}
// 저장해 둔 계획과 그날 실제 실적 비교. 계획이 없던 날은 만들지 않는다.
function planResult(code,date){const p=WILL.map.get(willKey(code,date)),r=liveRow(code,date),a=D.actual(r);if(!p||!D.finite(a)||!D.finite(p.value)||p.value<=0)return null;
 const k=D.metrics([{date,...r}]);return {plan:p,focus:D.focusResult(p,r),actual:a,rate:a/p.value,diff:a-p.value,achievement:k.achievement,yoy:k.yoy,trans:r.transactions,units:r.units,upt:k.upt,targetDiff:D.finite(r.target)?a-r.target:null};}
// 의지 목표 대비 결과: 고른 집중 KPI에만 그날 저장한 실행 목표를 보이고, 고르지 않은 KPI는 실적만. 미선택·판정 보류는 미달이 아니다.
function planVerdict(x){const p=x.plan,sel=p.focus||null,f=x.focus;
 const kpi=!sel?'<span class="pv-none">집중 KPI 선택 안 함</span>':!f?'<span class="pv-hold">집중 KPI('+KPI_NAME[sel]+') 판정 보류</span>':f.hit===null?'<span class="pv-hold">집중 KPI('+KPI_NAME[sel]+') 실적 자료 없음</span>':'<span class="'+(f.hit?'hit':'miss')+'">집중 KPI('+KPI_NAME[sel]+') '+(f.hit?'달성':'미달')+'</span>';
 return '<span class="'+(x.rate>=1?'hit':'miss')+'">의지 매출 '+(x.rate>=1?'달성':'미달')+'</span>'+kpi;}
function planResultHTML(code,date){const x=planResult(code,date);if(!x)return '';const p=x.plan,sel=p.focus||null,f=x.focus;
 const atvA=D.finite(x.trans)&&x.trans>0?x.actual/x.trans:null,aspA=D.finite(x.units)&&x.units>0?x.actual/x.units:null;
 const act={atv:D.finite(atvA)?won(atvA)+'원':'—',upt:D.finite(x.upt)?(sel==='upt'&&f&&f.actual!==null?n(Math.floor(f.actual*1000)/1000,3):n(x.upt,2))+'개':'—',trans:D.finite(x.trans)?n(x.trans)+'건':'—',asp:D.finite(aspA)?won(aspA)+'원':'—'};
 const goal=k=>sel!==k?'<span class="muted">—</span>':!f?'<span class="muted">목표 산출 대기</span>':kpiFmt(k,f.goal)+(p.focusMode==='keep'?'<span class="sub">최근 수준 유지</span>':'');
 const row=(label,g,a,cls='')=>'<tr'+(cls?' class="'+cls+'"':'')+'><th scope="row">'+label+'</th><td class="num">'+g+'</td><td class="num">'+a+'</td></tr>';
 const kpis=['atv','upt','trans',...(sel==='asp'?['asp']:[])];
 const items=sel&&f?[['기준 '+KPI_NAME[sel],kpiFmt(sel,p.focusBase)],...(p.focusVer>=2&&D.finite(p.focusTheory)?[['이론값',kpiFmt(sel,p.focusTheory)+' (의지 매출 차이를 이 지표 하나로 채울 때)']]:[]),...(sel==='upt'&&D.finite(x.trans)&&x.trans>0?[['판매수량 기준','실적 구매건수 '+n(x.trans)+'건 × '+n(f.goal,2)+' 올림 = 최소 '+n(Math.ceil(x.trans*f.goal-1e-9))+'개 · 실적 '+(D.finite(x.units)?n(x.units)+'개':'—')]]:[]),...(sel==='upt'&&D.finite(p.atv)&&D.finite(atvA)?[['객단가 (참고)','기준 '+won(p.atv)+'원 → 실적 '+won(atvA)+'원 ('+sgnPct(atvA/p.atv-1)+')']]:[])]:[];
 const basis=items.length?'<details class="plan-basis"><summary>산출 근거</summary><dl>'+items.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl></details>':'';
 return '<div class="plan-res"><h4>의지 목표 대비 결과</h4><table><thead><tr><th>구분</th><th class="num">의지 목표</th><th class="num">실적</th></tr></thead><tbody>'+
  row('매출',won(p.value)+'원',won(x.actual)+'원<span class="sub '+signTone(x.diff)+'">'+signed(x.diff)+'</span>')+
  row('목표비',pct(D.finite(p.dayTarget)&&p.dayTarget>0?p.value/p.dayTarget:null),pct(x.achievement))+
  row('전년비',pct(D.finite(p.prior)&&p.prior>0?p.value/p.prior:null),pct(x.yoy))+
  kpis.map(k=>row(KPI_NAME[k]+(sel===k?' <span class="pr-pick">집중</span>':''),goal(k),act[k],sel===k?'is-focus':'')).join('')+'</tbody></table>'+
  '<p class="plan-verdict"><b class="'+tone(x.rate)+'">의지 목표 달성률 '+pct(x.rate)+'</b>'+planVerdict(x)+'</p>'+basis+planActionHTML(code,date)+
  '<p class="meta">의지 목표는 '+md(date)+' 실적 입력 전 마지막으로 산출된 값으로 유지됩니다. 실적 입력 후에는 다시 계산하지 않습니다.</p></div>';}



// ── 의지 KPI · 금일 집중 KPI (추가 개선) ─────────────────
const KPI_NAME={atv:'객단가',upt:'객수량',trans:'구매건수',asp:'평균단가'},KPI_WILL={atv:'의지 객단가',upt:'의지 객수량',trans:'의지 구매건수',asp:'의지 평균단가'},KPI_PICK=['atv','upt','trans'];
const KPI_ACTIONS={atv:['코디네이션 판매 제안','상위 가격대 상품 비교 제안','정상가 주력 상품 집중 판매','신상품 노출·추천','고단가 상품 상담 판매 강화'],trans:['고객 그리팅','피팅룸 응대 강화','결품·사이즈 점검','미구매 퇴점 고객 최소화','시간대별 판매 인력 운영'],upt:['다점 구매 제안','이너·삭스 연계 제안','세트 구매 제안','바구니 활용','가격인하 상품 추가 구매 유도'],asp:['고단가 주력 상품 집중 판매','정상가 상품 판매 강화','신상품 노출 확대','고단가 상품 코디네이션 제안','주력 상품 상담 판매 강화']};
function kpiFmt(k,v){return !D.finite(v)?'—':k==='trans'?n(v)+'건':k==='upt'?n(v,2)+'개':won(v)+'원';}
function kpiDelta(k,v){if(!D.finite(v))return '—';const sg=v>0?'+':v<0?'−':'±',a=Math.abs(v);return sg+(k==='trans'?n(a)+'건':k==='upt'?n(a,2):won(a)+'원');}
function focusSel(code,date){const k=willKey(code,date);return WILL.pick.has(k)?WILL.pick.get(k):(WILL.map.get(k)?.focus||'');}
const kindName=k=>k==='weekend'?'주말':'평일';
function basisLabel(b){return b.fallback?'최근 '+b.n+'영업일 통합 기준 <em class="fk-alt">대체 기준 · 최근 '+kindName(b.kind)+' 자료 '+b.sameDays+'일</em>':'최근 '+kindName(b.kind)+' '+b.n+'영업일 기준';}
// 계획에 남길 값. 집중 KPI는 점장이 고른 경우에만 남긴다.
// 본사 주간 핵심지표(매장별 개선폭). 그날 계획에 한 번 남긴 개선폭은 그날 안에 자료가 갱신돼도 바꾸지 않는다.
const KW={map:new Map(),busy:new Set()};
function wantKpiWeeks(code){if(KW.map.has(code))return KW.map.get(code);if(!KW.busy.has(code)){KW.busy.add(code);api('/api/kpi-weeks?code='+encodeURIComponent(code)).then(b=>KW.map.set(code,{weeks:b.weeks||[]})).catch(()=>KW.map.set(code,{weeks:[],error:true})).finally(()=>{KW.busy.delete(code);if(typeof render==='function'&&!document.activeElement?.matches?.('input,textarea'))render();});}return null;}
function dayUplift(code,date){const p=WILL.map.get(willKey(code,date));if(p&&D.validDate(p.upliftWeek)&&D.finite(p.upAtv)&&D.finite(p.upUpt)&&D.finite(p.upTrans)){const k=wantKpiWeeks(code),live=k&&!k.error?D.kpiUplift(D.kpiWeeksOn(k.weeks,date),date):null;return {ok:true,frozen:true,newer:!!(live?.ok&&live.lastWeek&&live.lastWeek!==p.upliftWeek),n:p.upliftN,need:12,median:{atv:p.upAtv,upt:p.upUpt,trans:p.upTrans},lastWeek:p.upliftWeek,firstWeek:p.upliftFrom||null};}
 const k=wantKpiWeeks(code);if(!k)return {ok:false,loading:true,n:0,need:12};const on=D.kpiWeeksOn(k.weeks,date),u=D.kpiUplift(on,date);if(k.error)return {...u,error:true};const pending=on.length!==k.weeks.length||on.some((w,i)=>w!==k.weeks[i]);return pending?{...u,pending:true}:u;}
// 계획에 남길 값. 집중 KPI는 점장이 고른 경우에만 남긴다.
function willSnapshot(value,b,sel,up){if(!b?.ok)return {};const t=D.focusPlan(value,b,'trans'),f=sel?D.focusExec(value,b,sel,up):null;
 return {basisKind:b.used,basisTarget:b.kind,basisFallback:b.fallback||undefined,basisDays:b.n,basisDates:b.days,basisSales:b.sales,basisTrans:b.trans,basisUnits:b.units,baseCount:b.count,baseUpt:b.upt,atv:b.atv,asp:b.asp,lift:t?.lift,needCount:t?.goal,
  ...(up?.ok?{upliftWeek:up.lastWeek,upliftFrom:up.firstWeek||undefined,upliftN:up.n,upAtv:up.median.atv,upUpt:up.median.upt,upTrans:up.median.trans}:{}),
  ...(f?{focus:sel,focusVer:D.FOCUS_VER,focusMode:f.mode,focusBase:f.base,focusTheory:f.theory,focusChallenge:f.challenge,focusUplift:f.uplift,...(D.finite(f.exec)?{focusGoal:f.exec,focusExtra:f.extra,focusExtraUnits:f.extraUnits||undefined}:{}),focusAtv:f.goalAtv,focusUnits:f.needUnits}:{})};}
function levelNote(lift){if(!D.finite(lift))return '';if(lift<=1)return '<p class="fk-note keep">최근 영업 흐름과 비슷하거나 낮은 목표입니다. 지금 흐름을 지키는 데 집중하세요.</p>';
 if(lift>1.3)return '<p class="fk-note high">최근 영업 흐름 대비 높은 목표입니다(최근 일평균 매출의 '+pct(lift)+'). 한 지표만으로는 어려울 수 있어 구매건수와 객단가를 함께 개선하는 전략을 권장합니다.</p>';return '';}
const KPI_LINE={atv:'코디·상위 가격대 제안으로 한 번에 더 담기',upt:'구매 고객마다 함께 살 상품 1개 더 제안',trans:'그리팅·피팅룸 응대로 둘러보는 고객을 구매로'};
function upText(k,u){return !D.finite(u)?'—':k==='upt'?'+'+n(u,2)+'개/건':'+'+n(u*100,1)+'%';}
function weekLabel(up){return up?.lastWeek?'본사 '+md(up.lastWeek)+'주까지 '+up.n+'구간':'';}
function upStatus(up){return up.loading?'본사 주간 자료 확인 중':up.error?'본사 주간 자료를 불러오지 못했습니다':'주간 자료 부족 (개선폭 '+(up.n||0)+'/'+(up.need||12)+'구간)'+(up.pending?' · 오늘 등록된 본사 주간 자료는 내일부터 적용됩니다':'');}
function focusWait(up){up=up||{};return up.loading?['확인 중','본사 주간 자료를 확인하고 있습니다.']:up.error?['불러오기 오류','본사 주간 자료를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.']:up.pending?['목표 산출 대기','오늘 등록한 주간 자료는 내일부터 적용됩니다. 현재는 최근 실적만 표시합니다.']:['목표 산출 대기','현재는 최근 실적만 표시합니다. 주간 자료가 충분히 반영되면 실행 목표를 제공합니다.'];}
function focusBoard(code,date,value,b,sel,dayTarget,up){const mine=code===myStore();
 if(b?.loading)return '<div class="will-ways empty"><h3>금일 집중 KPI</h3><p>최근 실적을 불러오는 중입니다…</p></div>';
 if(!b?.ok)return '<div class="will-ways empty"><h3>금일 집중 KPI</h3><p>최근 '+kindName(b?.kind)+' 유효 실적이 3영업일 미만이라 KPI를 산출하지 않습니다. 매출·구매건수·판매수량이 함께 입력된 날이 쌓이면 표시됩니다.'+(b?.days?.length?' 지금은 '+b.days.length+'일입니다.':'')+'</p></div>';
 const tabs='<div class="fk-tabs" role="group" aria-label="금일 집중 KPI 선택">'+KPI_PICK.map(k=>'<button type="button" class="fk-tab'+(sel===k?' on':'')+'" data-act="focus-pick" data-code="'+esc(code)+'" data-date="'+date+'" data-kpi="'+k+'" aria-pressed="'+(sel===k)+'"'+(mine?'':' disabled')+'>'+KPI_NAME[k]+'</button>').join('')+'</div>';
 const f=sel?D.focusExec(value,b,sel,up):null,lift=value/b.salesDay;let body;
 if(f&&f.mode==='data')body='<div class="fk-main"><p class="fk-label">'+KPI_NAME[sel]+' · 오늘 실행 목표</p><p class="fk-flow"><span class="fk-base">최근 '+kpiFmt(sel,f.baseShown)+'</span><em class="fk-extra wait'+(up?.error?' err':'')+'">'+focusWait(up)[0]+'</em></p><p class="fk-up">'+esc(focusWait(up)[1])+'</p></div>';
 else if(f){const keep=f.mode==='keep',ex=keep?'<em class="fk-extra keep">최근 수준 유지</em>':'<em class="fk-extra">'+kpiDelta(sel,f.extra)+'</em>';
  const line=keep?(f.theory<=f.base?'의지 매출은 최근 '+KPI_NAME[sel]+' 수준으로 충분합니다. 지금 흐름을 지켜 주세요.':'이 매장은 최근 '+KPI_NAME[sel]+' 개선폭이 0이라 최근 수준 유지가 목표입니다.'):KPI_LINE[sel]+(sel==='upt'&&f.extraUnits>0?' · 추가 판매 환산 약 '+n(f.extraUnits)+'개':'');
  body='<div class="fk-main"><p class="fk-label">'+KPI_NAME[sel]+' · 오늘 실행 목표</p><p class="fk-flow"><span class="fk-base">최근 '+kpiFmt(sel,f.baseShown)+'</span><span class="fk-arrow" aria-hidden="true">→</span><b class="fk-goal">'+kpiFmt(sel,f.exec)+'</b>'+ex+'</p><p class="fk-up">개선폭 <b>'+upText(sel,f.uplift)+'</b> <span>매장 주간 기록의 중앙값'+(f.mode==='theory'?' · 의지 매출에 필요한 만큼만':'')+'</span></p><p class="fk-line">'+esc(line)+'</p></div>'+(mine?'<button type="button" class="link-btn fk-act" data-act="focus-act">금일 ACTION에 실행 항목 추가</button>':'');}
 else body='<dl class="will-facts fk-base4">'+[['객단가',won(b.atv)+'원'],['객수량',n(b.upt,2)+'개'],['구매건수',n(b.count)+'건'],['평균단가',won(b.asp)+'원']].map(([k,v])=>'<div><dt>최근 '+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl><p class="fk-hint">'+(mine?'선택하지 않아도 의지 매출과 실적 입력은 그대로 쓸 수 있습니다.':'이 매장은 집중 KPI를 고르지 않았습니다.')+'</p>';
 const src=basisLabel(b)+(up?.ok?' · '+weekLabel(up)+(up.newer||up.pending?' · 오늘 등록된 본사 주간 자료는 내일부터 적용':''):'')+' · 계산 과정은 산출 근거에서 볼 수 있습니다';
 return '<div class="will-ways focus"><h3>금일 집중 KPI <span>'+(mine?(up?.ok?'하나를 골라 오늘의 실행 목표를 확인하세요':'지표를 고르면 최근 실적을 볼 수 있습니다'):'매장이 고른 지표')+'</span></h3>'+tabs+body+levelNote(lift)+'<p class="will-atv">'+src+'</p></div>';}
function kpiSteps(value,b,sel,dayTarget,step,up){if(b?.loading)return step('의지 KPI','불러오는 중','최근 실적을 불러오고 있습니다');if(!b?.ok)return step('의지 KPI','계산 보류','최근 같은 유형 영업일과 최근 7영업일 모두 유효 실적이 3일 미만');
 const dl=b.days.map(md).join(', '),ex=b.excluded.length?step('제외한 날',b.excluded.slice(0,6).map(x=>md(x.date)+' '+x.why).join(' · ')+(b.excluded.length>6?' 외 '+(b.excluded.length-6)+'일':''),'정기휴무·미입력·0원·구매건수/판매수량 누락은 넣지 않습니다'):'';
 let out=step('적용 기준',b.fallback?'최근 '+b.n+'영업일 통합 (대체 기준)':'최근 '+kindName(b.kind)+' '+b.n+'영업일',(b.fallback?'최근 '+kindName(b.kind)+' 유효 자료가 '+b.sameDays+'일뿐이라 평일·주말을 합쳐 계산 · ':'')+'포함한 날 '+dl)+ex+
  step('합계','매출 '+won(b.sales)+'원 · 구매건수 '+n(b.trans)+'건 · 판매수량 '+n(b.units)+'개',b.n+'영업일 합계')+
  step('기준 KPI','구매건수 '+n(b.count)+'건 · 객단가 '+won(b.atv)+'원 · 객수량 '+n(b.upt,2)+' · 평균단가 '+won(b.asp)+'원','구매건수 = 총구매건수 ÷ '+b.n+'일 · 객단가 = 총매출 ÷ 총구매건수 · 객수량 = 총판매수량 ÷ 총구매건수 · 평균단가 = 총매출 ÷ 총판매수량 (일별 값의 평균이 아님)');
 const f=sel?D.focusExec(value,b,sel,up):null;
 if(f){const th=sel==='atv'?[won(value)+' ÷ '+n(b.count,1)+'건 → '+won(f.theory)+'원','의지 매출 ÷ 기준 구매건수, 원 단위 올림']:sel==='trans'?[won(value)+' ÷ '+won(b.atv)+' → '+n(f.theory)+'건','의지 매출 ÷ 기준 객단가, 올림']:[won(value)+' ÷ ('+n(b.count,1)+'건 × '+won(b.asp)+'원) → '+n(f.theory,2),'의지 매출 ÷ (기준 구매건수 × 기준 평균단가), 0.01 단위 올림'];
  out+=step('이론값',th[0],th[1]+' · 의지 매출 차이를 이 지표 하나로 모두 채울 때의 값입니다');
  if(f.mode==='data')out+=step('실행 목표',focusWait(up)[0],upStatus(up||{})+' · 개선폭은 10주 묶음 12구간 이상이 쌓여야 계산합니다 · 다른 매장의 값이나 이론값을 대신 쓰지 않습니다');
  else{const ch=sel==='upt'?n(b.upt,4)+' + '+n(f.uplift,4)+' = '+n(f.challenge,3):sel==='atv'?won(b.atv)+'원 × (1 + '+n(f.uplift*100,2)+'%) = '+won(f.challenge)+'원':n(b.count,1)+'건 × (1 + '+n(f.uplift*100,2)+'%) = '+n(f.challenge,1)+'건';
   out+=step('당일 도전값',ch,'최근 일별 기준 '+(sel==='upt'?'+ 개선폭':'× (1 + 개선폭)')+' · 개선폭 = '+weekLabel(up)+'의 중앙값(10주 묶음마다 세 번째로 높은 주 ÷ 마지막 5주 기준, 하락은 0)'+(up?.frozen?' · 오늘 처음 계산한 기준으로 고정':''));
   out+=step('실행 목표',kpiFmt(sel,f.exec)+(f.mode==='keep'?' (최근 수준 유지)':''),f.mode==='keep'?(f.theory<=f.base?'이론값이 최근 기준 이하라 추가 요구량 0':'개선폭이 0이거나 표시 단위로 오르지 않아 추가 요구량 0'):'이론값과 당일 도전값 중 작은 값'+(f.mode==='challenge'?' · '+(sel==='upt'?'0.01개':sel==='atv'?'원':'건')+' 단위 반올림':' · 이론값(올림)'));
   if(sel==='upt'&&f.mode!=='keep')out+=step('추가 판매 환산','약 '+n(f.extraUnits)+'개',n(f.extra,2)+'개/건 × 기준 구매건수 '+n(b.count,1)+'건 · 이만큼 더 팔면 의지 매출을 달성한다는 뜻이 아닙니다. 당일 판정은 실적 구매건수 × 실행 목표(올림) 이상 판매 여부입니다');}
  out+=step('유지 가정',sel==='atv'?'구매건수 '+n(b.count,1)+'건':sel==='trans'?'객단가 '+won(b.atv)+'원':'구매건수 '+n(b.count,1)+'건 · 평균단가 '+won(b.asp)+'원','이론값 계산을 위한 가정입니다. 영업 중 다른 지표를 함께 올려도 됩니다. 실행 목표만으로는 의지 매출에 못 미칠 수 있습니다.');}
 out+='<li class="why-note">본사 목표 대비 추가 매출('+(D.finite(dayTarget)?signed(value-dayTarget):'—')+')과 최근 영업 흐름 대비 증감(최근 일평균 매출 '+won(b.salesDay)+'원의 '+pct(value/b.salesDay)+')은 서로 다른 기준입니다. 보드 오른쪽 증감은 최근 영업 흐름 대비입니다.</li>';return out;}
function planActionHTML(code,date){if(portal!=='am'&&code!==myStore())return '';wantActions(code);const t=(ACT.map.get(actKey(code,date))?.text||'').trim();return t?'<div class="plan-act"><h5>'+md(date)+' 금일 ACTION</h5><p>'+esc(t).replace(/\n/g,'<br>')+'</p></div>':'';}
// AM: 매장별 의지 매출 · 집중 KPI · ACTION 실행 이력 (최근 14일)
function willHistory(code){const ready=wantWill(code);wantActions(code);const t=D.today();want(D.plus(t,-15).slice(0,7),t.slice(0,7));if(!ready)return panel('의지 매출 · 집중 KPI 실행 이력','<p class="meta">불러오는 중…</p>');
 const list=[];for(let i=0;i<=14;i++){const d=D.plus(t,-i),p=WILL.map.get(willKey(code,d));if(p)list.push({d,p,x:planResult(code,d)});}
 if(!list.length)return panel('의지 매출 · 집중 KPI 실행 이력',empty('최근 14일 동안 저장된 의지 목표가 없습니다.'));
 const rows=list.map(({d,p,x})=>{const fr=x?.focus,act=(ACT.map.get(actKey(code,d))?.text||'').trim();return {cells:['<button type="button" class="link-btn" data-act="plan-result" data-code="'+esc(code)+'" data-date="'+d+'">'+md(d)+'</button>',won(p.value)+'원',x?won(x.actual)+'원':'<span class="muted">실적 전</span>',x?'<span class="'+tone(x.rate)+'">'+pct(x.rate)+'</span>':'—',p.focus?KPI_NAME[p.focus]+' '+(D.finite(p.focusGoal)?kpiFmt(p.focus,p.focusGoal)+(p.focusMode==='keep'?' (유지)':''):'판정 보류')+(fr&&fr.actual!==null?' → '+(p.focus==='upt'?n(Math.floor(fr.actual*1000)/1000,3):kpiFmt(p.focus,fr.actual))+' <b class="'+(fr.hit?'good':'bad')+'-text">'+(fr.hit?'달성':'미달')+'</b>':'')+(p.focus==='upt'&&x&&x.trans&&D.finite(p.atv)?'<span class="sub">객단가 '+sgnPct(x.actual/x.trans/p.atv-1)+' · 매출 '+pct(x.rate)+'</span>':''):'<span class="muted">선택 안 함</span>',act?esc(act.length>60?act.slice(0,60)+'…':act):'<span class="muted">—</span>']};});
 return panel('의지 매출 · 집중 KPI 실행 이력 (최근 14일)',table(['날짜','의지 매출','실적','의지 목표 달성률','집중 KPI 실행 목표 → 실적','금일 ACTION'],rows,['','num','num','num','','']));}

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
 // 지난달 실적을 다 불러오기 전에는 KPI 기준을 계산·저장하지 않는다(이번 달 자료만으로 잠깐 다른 기준이 저장되는 일을 막음).
 let basis=null;if(['ok','achieved'].includes(r.status)){const from=D.plus(r.date,-36);basis=want(from.slice(0,7),cm)?D.kpiBasis(cachedRows(code,from,D.plus(r.date,-1)),r.date):{ok:false,loading:true};}
 const value=r.status==='ok'?Math.round(r.value):r.status==='achieved'?r.dayTarget:null,sel=focusSel(code,r.date),row=liveRow(code,r.date),pc=D.priorCompare(value,row,rows),hold=!['ok','achieved'].includes(r.status);
 let main,ways='',why='';const up=hold||!basis?.ok?null:dayUplift(code,r.date);
 if(!hold){main='<p class="will-value'+(r.status==='ok'&&r.rate>1?' over':'')+'"><span class="num">'+won(value)+'</span><span class="unit">원</span></p>'+'<p class="will-note">'+({recover:'월 목표 회복 산식 적용',even:'누계 목표비 100% · 본사 일 목표 유지',start:'월 첫 영업일 · 본사 일 목표 적용',over:'누계 목표비 '+pct(r.rate)+' 유지'}[r.mode]||'')+'</p>'+willCompare(value,r.dayTarget,pc,false);
  if(!basis?.loading)rememberWill(code,r.date,{status:r.status,value,dayTarget:r.dayTarget,prior:pc.prior,priorStatus:pc.status,rate:r.status==='ok'?r.rate:1,...willSnapshot(value,basis,sel,up)});
  ways=focusBoard(code,r.date,value,basis,sel,r.dayTarget,up);
  const step=(k,v,e)=>'<li><span>'+k+'</span><b>'+v+'</b><em>'+e+'</em></li>';
  if(r.status==='ok'){const prev=D.plus(r.date,-1),cum=r.doneTarget>0?step('누계 목표비',won(r.done)+' ÷ '+won(r.doneTarget)+' = '+pct(r.cumRate),md(r.date)+' 직전('+md(prev)+')까지 실적 ÷ 같은 기간 본사 목표 · 원값으로 판단 → '+(r.mode==='over'?'100% 초과: 현재 누계 목표비 유지':r.mode==='even'?'정확히 100%: 본사 일 목표 유지':'100% 미만: 월 목표 회복 산식')):step('누계 목표비','누계 전',md(r.date)+'은 이달 첫 영업일이라 본사 일 목표를 기본으로 씁니다');
   why='<ol>'+cum+(r.mode==='recover'?step('남은 금액',won(m.targetTotal)+' − '+won(r.done)+' = '+won(r.remaining)+'원','월 목표 − '+md(prev)+'까지 실적')+step('필요 페이스',won(r.remaining)+' ÷ '+won(r.restTarget)+' = '+pct(r.rate),'남은 금액 ÷ '+md(r.date)+'~월말 일별 목표 합계')+step('의지 매출',won(r.dayTarget)+' × '+won(r.remaining)+' ÷ '+won(r.restTarget)+' = '+won(value)+'원','본사 일 목표 × 필요 페이스. 표시 비율은 반올림이라 원래 금액으로 계산합니다(원 단위 반올림)'):
    r.mode==='over'?step('의지 매출',won(r.dayTarget)+' × '+won(r.done)+' ÷ '+won(r.doneTarget)+' = '+won(value)+'원','본사 일 목표 × 누계 목표비. 표시 비율('+pct(r.rate)+')이 아니라 원래 금액으로 계산합니다(원 단위 반올림)'):step('의지 매출',won(r.dayTarget)+'원','본사 일 목표 그대로'))+
   (pc.status==='ok'?step('예상 전년비',won(value)+' ÷ '+won(pc.prior)+' = '+pct(pc.rate),'의지 매출 ÷ 전년 동요일 매출(판매리포트 전년 비교 기준) · 전년 실적은 비교용이며 의지 매출 계산에는 쓰지 않습니다'):'')+
   kpiSteps(value,basis,sel,r.dayTarget,step,up)+'</ol>';}
 }else{const msg={'missing':'<b>'+(r.gaps||[]).slice(0,4).map(md).join(', ')+((r.gaps||[]).length>4?' 외':'')+'</b> 실적을 입력하면 계산됩니다.','zero-target':'남은 기간 일별 목표 합계가 0원이라 계산할 수 없습니다.','no-target':'월 목표가 등록되지 않았습니다. 아래 「월 목표 등록」에서 판매리포트를 올려 주세요.'}[r.status]||'';
  main='<p class="will-value hold"><span class="num">계산 보류</span></p><p class="will-msg">'+msg+'</p>'+(r.status==='missing'&&code===myStore()?'<div class="will-act">'+button(md(r.gaps[0])+' 실적 입력','set-date',{date:r.gaps[0]},'light')+'</div>':'')+(D.finite(r.dayTarget)||pc.status==='ok'?willCompare(null,r.dayTarget,pc,true):'');}
 const mine=code===myStore(),has=mine&&!!(ACT.map.get(actKey(code,r.date))?.text||'').trim();if(!why)why='<p class="why-empty">'+(r.status==='achieved'?'월 목표를 달성해 본사 일 목표를 그대로 씁니다.':'의지 매출이 계산되면 산출 근거가 여기에 표시됩니다.')+'</p>';
 const last=lastResult(code,r.date),res=last?'<div class="will-res"><span>'+md(last.date)+' 결과</span><b>'+won(last.x.actual)+'원</b><span>의지 목표 달성률 <b class="'+tone(last.x.rate)+'">'+pct(last.x.rate)+'</b> <em class="'+signTone(last.x.diff)+'">'+signed(last.x.diff)+'</em></span>'+(last.x.plan.focus?'<span class="fk-res '+(!last.x.focus||last.x.focus.hit===null?'hold':last.x.focus.hit?'hit':'miss')+'">집중 '+KPI_NAME[last.x.plan.focus]+' '+(!last.x.focus?'판정 보류':last.x.focus.hit===null?'자료 없음':last.x.focus.hit?'달성':'미달')+'</span>':'')+button('의지 목표 대비 보기','plan-result',{code,date:last.date},'link-btn')+'</div>':'';
 const details='<details class="will-why why-toggle"'+(A.whyOpen?' open':'')+'><summary aria-controls="why-panel">'+(mine?'산출 근거 · 금일 ACTION':'산출 근거')+'<span class="act-dot"'+(has?'':' hidden')+'>메모 있음</span></summary></details>',panel='<div class="why-panel" id="why-panel"'+(A.whyOpen?'':' hidden')+'><div class="why-grid'+(mine?'':' solo')+'"><div class="why-calc"><h3>산출 근거</h3>'+why+'</div>'+actionPanel(code,r.date)+'</div></div>';
 return '<section class="will v2'+(hold?' is-hold':'')+'" aria-labelledby="will-title"><div class="will-main">'+title+main+'</div><div class="will-side">'+ways+'</div>'+res+foot+details+'</div>'+panel+'</section>';}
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
 return (isMine?taskStrip(code)+quickEntryBar(code):'')+storeHead(code)+wxLine([s.region])+(isMine?'':otherStoreBanner(code))+'<div class="hub-bar">'+tabBar()+monthNav()+'</div>'+body;}
function planResultModal(code,date){const h=planResultHTML(code,date);modal(storeName(code)+' · '+md(date)+' 의지 목표 대비 결과',h.replace('<h4>의지 목표 대비 결과</h4>','')||empty('이 날짜에는 저장된 의지 목표가 없습니다.'),button('닫기','close'));}

// 월 이동 · 연도 선택 · 결과 보기 (다른 리스너보다 먼저 상태를 정리한다)
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');const pop=document.querySelector('.month-pop[open]');if(pop&&!e.target.closest('.month-pop')){pop.open=false;A.monthPop=false;}if(!el)return;const d=el.dataset;
 if(d.act==='month-go'){A.monthPop=false;A.pickYear=null;}
 else if(d.act==='pick-year'){e.preventDefault();const next=el.matches('.mp-year button:last-child');A.pickYear=+d.year;A.monthPop=true;render();setTimeout(()=>document.querySelector('.mp-year button:'+(next?'last':'first')+'-child')?.focus(),0);}
 else if(d.act==='gap-split'){A.gapOpen=A.gapOpen===d.k?null:d.k;render();setTimeout(()=>document.querySelector('.gap-tile[data-k="'+d.k+'"]')?.focus(),0);}
 else if(d.act==='plan-result'){planResultModal(d.code,d.date);}
 else if(d.act==='focus-pick'){if(d.code!==myStore())return;const k=willKey(d.code,d.date);WILL.pick.set(k,focusSel(d.code,d.date)===d.kpi?'':d.kpi);render();setTimeout(()=>document.querySelector('.fk-tab[data-kpi="'+d.kpi+'"]')?.focus(),0);}
 else if(d.act==='focus-act'){A.whyOpen=true;const w=document.querySelector('.why-toggle'),pn=document.querySelector('.why-panel');if(w&&pn){w.open=true;pn.hidden=false;const t=pn.querySelector('.act-picks')||pn.querySelector('.act');t?.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(()=>pn.querySelector('.act-pick')?.focus(),300);}}
 else if(d.act==='act-pick'){const ta=document.querySelector('#act-text');if(!ta||ta.disabled)return;const line='· '+d.item,lines=ta.value.split('\n'),has=lines.some(l=>l.trim()===line);ta.value=has?lines.filter(l=>l.trim()!==line).join('\n'):(ta.value.trim()?ta.value.replace(/\s+$/,'')+'\n':'')+line;el.setAttribute('aria-pressed',String(!has));el.classList.toggle('on',!has);saveActionSoon(ta,300);}},true);
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('.gap-tile')){e.preventDefault();e.target.click();}});
document.addEventListener('toggle',e=>{if(e.target.matches?.('.month-pop')){A.monthPop=e.target.open;if(!e.target.open)A.pickYear=null;}},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const pop=document.querySelector('.month-pop[open]');if(pop){pop.open=false;A.monthPop=false;pop.querySelector('summary')?.focus();}}});

// 전일 실적 바로가기 (매장 업무 아래): 전일 미입력 · 과거 미입력일 때만. 누르면 그 날짜 입력란으로 이동한다.
function quickEntryBar(code){const y=yesterday(),t=D.today(),ym0=y.slice(0,7);if(!A.cache?.loaded?.has(ym0))return '';
 const row=liveRow(code,y)||{},act=D.actual(row),from=t.slice(8)==='01'?ym0+'-01':t.slice(0,7)+'-01';
 const past=D.between(from,D.plus(y,-1)).filter(d=>{const r=liveRow(code,d)||{date:d};return !D.finite(D.actual(r))&&!D.isClosed(r);});
 const lab='전일 '+md(y);let main;
 // 전일 입력 완료·정기휴무는 보드 아래 전일 결과·최근 7일에서 확인하므로 여기서는 미입력일 때만 보여 준다.
 if(D.finite(act)||D.isClosed(row))main='';
 else main='<span class="qe-state bad">'+lab+' 실적 미입력</span>'+button('전일 실적 입력','set-date',{date:y},'primary mini');
 const pastTxt=past.length?'<span class="qe-past"><span class="qe-state warn">과거 미입력 '+past.length+'일</span> '+button(md(past[0])+' 입력','set-date',{date:past[0]},'mini')+'</span>':'';
 if(!main&&!pastTxt)return '';return '<div class="quick-entry" role="status">'+main+pastTxt+'</div>';}

// 매장별 입력 권한(최종 개선안 2): 이 브라우저의 매장 등록 상태 안내. 'off'면 표시 안 함, '기록만'은 부드러운 안내, '등록 매장만'은 저장 불가 안내.
function entryGuardNote(code){const mode=A.settings?.writeGuard||'log';if(mode==='off'||!A.notices||A.notices.amView)return '';const reg=A.notices.store?.code||'',strict=mode==='enforce';
 if(reg===code)return '';
 if(!reg&&!strict&&code===myStore())return ''; // 미등록 안내는 상단 매장 업무 줄 한 곳에서만 보인다(매출 입력 가능 + 공지·ACTION 등록 필요).
 const go=button('이 PC 매장 등록','route',{page:'notices'},'mini'+(strict?' primary':''));
 if(reg)return '<p class="guard-note'+(strict?' strict':'')+'"><span>이 PC는 <b>'+esc(storeName(reg))+'</b>으로 등록되어 있습니다. '+(strict?'다른 매장 실적은 저장할 수 없습니다.':'다른 매장 실적을 저장하면 AM 화면에 기록이 남습니다.')+'</span></p>';
 return '<p class="guard-note'+(strict?' strict':'')+'"><span>'+(A.notices.revoked?'이 PC의 매장 연결이 해제되었습니다. ':'이 PC는 아직 매장 등록 전입니다. ')+(strict?'등록된 매장 PC에서만 실적을 저장할 수 있습니다. AM에게 받은 6자리 코드로 등록해 주세요.':'지금은 그대로 저장됩니다. 공지보드와 같은 6자리 코드로 한 번만 등록해 두세요.')+'</span>'+go+'</p>';}
