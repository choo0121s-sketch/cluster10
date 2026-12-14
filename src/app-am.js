// ===== AM WORKSPACE 2차: 종합 현황 · 공통 기간 조회 · 라운딩 일정 · 주간관리 =====
// 새 AM 기록(라운딩 등)은 AM 기록 묶음과 분리된 /api/am/items 에 종류·기간별로 저장한다.

// ---- 공통 기간: [직접 설정][전일][금주][전주][월 누계][기간 더보기] ----
const spanKinds=[['month','월별'],['quarter','분기'],['h1','상반기 (1~6월)'],['h2','하반기 (7~12월)'],['year','연간']];
function spanBounds(sp){const y=+sp.year||+D.today().slice(0,4),p=n=>String(n).padStart(2,'0');
 if(sp.kind==='month'){const m=+sp.idx||1;const mm=y+'-'+p(m);return {from:mm+'-01',to:mm+'-'+p(D.days(mm)),label:y+'년 '+m+'월'};}
 if(sp.kind==='quarter'){const q=+sp.idx||1,m0=(q-1)*3+1,end=y+'-'+p(m0+2);return {from:y+'-'+p(m0)+'-01',to:end+'-'+p(D.days(end)),label:y+'년 '+q+'분기'};}
 if(sp.kind==='h1')return {from:y+'-01-01',to:y+'-06-30',label:y+'년 상반기'};
 if(sp.kind==='h2')return {from:y+'-07-01',to:y+'-12-31',label:y+'년 하반기'};
 return {from:y+'-01-01',to:y+'-12-31',label:y+'년 연간'};}
function spanRange(sp){const b=spanBounds(sp),y=yesterday();if(b.from>y)return {from:b.from,to:b.to,basis:'',span:true,label:b.label,empty:b.label+'은 아직 시작되지 않았습니다.'};const to=b.to<y?b.to:y;return {from:b.from,to,basis:to,span:true,label:b.label,partial:to<b.to};}
function defaultSpan(){const t=D.today();return {kind:'h'+(+t.slice(5,7)<=6?1:2),year:+t.slice(0,4),idx:+t.slice(5,7)};}

function amPeriodControls(r){const d=dashState(),t=D.today(),open=!!A.moreOpen,sp=d.span||defaultSpan();
 const presets=dashPresets.map(([k,l])=>'<button type="button" class="'+(d.preset===k?'on':'')+'" aria-pressed="'+(d.preset===k)+'" data-act="dash-preset" data-preset="'+k+'">'+l+'</button>').join('');
 const more='<button type="button" class="more '+(d.preset==='span'?'on':'')+'" aria-expanded="'+open+'" data-act="span-toggle">'+(d.preset==='span'?esc(spanBounds(sp).label):'기간 더보기')+' ▾</button>';
 let row2='';if(d.preset==='custom')row2='<label>시작일<input type="date" id="dash-from" max="'+t+'" value="'+r.from+'"></label><label>종료일<input type="date" id="dash-to" max="'+t+'" value="'+r.to+'"></label>';
 const years=[];for(let y=+t.slice(0,4);y>=2026;y--)years.push(y);
 const idxOpts=sp.kind==='month'?Array.from({length:12},(_,i)=>[i+1,(i+1)+'월']):sp.kind==='quarter'?[[1,'1분기'],[2,'2분기'],[3,'3분기'],[4,'4분기']]:[];
 const pop=open?'<div class="span-pop" role="group" aria-label="기간 더보기"><label>단위<select id="span-kind">'+spanKinds.map(([k,l])=>option(k,l,sp.kind)).join('')+'</select></label><label>연도<select id="span-year">'+years.map(y=>option(String(y),y+'년',String(sp.year))).join('')+'</select></label>'+(idxOpts.length?'<label>'+(sp.kind==='month'?'월':'분기')+'<select id="span-idx">'+idxOpts.map(([v,l])=>option(String(v),l,String(sp.idx||1))).join('')+'</select></label>':'')+'<button type="button" class="primary" data-act="span-apply">조회</button></div>':'';
 return '<div class="am-period"><div class="seg dash-presets" role="group" aria-label="조회 기간">'+presets+more+'</div>'+pop+'<div class="controls">'+row2+'<label>지역<select id="region-filter">'+option('','전체',A.region)+option('부산','부산',A.region)+option('울산','울산',A.region)+'</select></label><label>유통<select id="channel-filter">'+option('','전체',A.channel||'')+D.channels.map(c=>option(c,c,A.channel||'')).join('')+option('none','미분류',A.channel||'')+'</select></label></div></div>';}

// ---- 라운딩 일정 ----
const SCH={days:new Map(),loaded:new Set(),busy:false};
const schTypes={store:['매장',''],hq:['본사','hq'],off:['휴무','off'],annual:['연차','leave'],half:['반차','leave'],etc:['기타','etc']};
function wantSchedule(from,to){const weeks=[];for(let d=D.monday(from);d<=to;d=D.plus(d,7))weeks.push(d);const need=weeks.filter(w=>!SCH.loaded.has(w));if(!need.length)return true;if(!SCH.busy){SCH.busy=true;const f=need[0],t=D.plus(need.at(-1),6);api('/api/am/items?kind=schedule&from='+f+'&to='+t).then(b=>{for(const d of D.between(f,t))SCH.days.delete(d);for(const it of b.items)SCH.days.set(it.id,it);for(const w of need)SCH.loaded.add(w);}).catch(e=>{notify(e.message);for(const w of need)SCH.loaded.add(w);}).finally(()=>{SCH.busy=false;render();});}return false;}
function schedOf(date){return SCH.days.get(date)?.entries||[];}
const normName=v=>String(v||'').toUpperCase().replace(/\s+/g,'').replace(/점$/,'');
// 매장 이름 일부로 매장을 찾는다. 두 매장 이상에 걸리면(예: '해운대') 확정하지 않는다.
// 별칭: 기본 줄임말 + AM이 미리보기에서 지정한 별칭(am_items kind 'alias'). 두 매장에 걸리는 말(예: 해운대)은 넣지 않는다.
const BASE_ALIAS={'롯울':'롯데울산','롯데울산':'롯데울산','이울':'이마트울산','이마트울산':'이마트울산','업스':'업스퀘어울산','업스퀘어':'업스퀘어울산','원예':'울산원예농협','원예농협':'울산원예농협','농협':'울산원예농협','북울':'북울산','동래':'롯데동래','롯동':'롯데동래','덕천':'NC덕천','엔씨덕천':'NC덕천','화명':'롯데마트화명','롯마화명':'롯데마트화명','센텀':'신세계센텀','신센':'신세계센텀','신세계':'신세계센텀','엔씨해운대':'NC해운대','이마트해운대':'이마트해운대','이해':'이마트해운대'};
const ALIAS={map:null,busy:false};
function wantAliases(){if(ALIAS.map||ALIAS.busy)return;ALIAS.busy=true;api('/api/am/items?kind=alias&from=2000-01-01&to=2000-01-01').then(b=>{ALIAS.map=b.items.find(i=>i.id==='store-alias')?.map||{};}).catch(()=>{ALIAS.map={};}).finally(()=>{ALIAS.busy=false;});}
function aliasCode(t){const own=ALIAS.map?.[t];if(own)return own==='-'?'-':activeStores().some(s=>s.code===own)?own:null;const base=BASE_ALIAS[t];if(!base)return null;const hit=activeStores().filter(s=>normName(s.name)===base);return hit.length===1?hit[0].code:null;}
async function saveAlias(token,code){const map={...(ALIAS.map||{}),[normName(token)]:code};await api('/api/am/items',{kind:'alias',items:[{id:'store-alias',from:'2000-01-01',to:'2000-01-01',data:{map}}]});ALIAS.map=map;}
function matchStore(token){const t=normName(token);if(t.length<2)return null;const al=aliasCode(t);if(al)return al;const list=activeStores().map(s=>({s,k:normName(s.name)}));
 const exact=list.filter(x=>x.k===t);if(exact.length===1)return exact[0].s.code;
 const inside=list.filter(x=>t.includes(x.k)).sort((a,b)=>b.k.length-a.k.length);if(inside.length&&(inside.length===1||inside[0].k.length>inside[1].k.length))return inside[0].s.code;
 const part=list.filter(x=>x.k.includes(t));return part.length===1?part[0].s.code:null;}
function parseSchedCell(text){const entries=[];let time='';
 for(let tok of String(text||'').split(/[\n\r,;·/]+/)){tok=tok.trim();if(!tok)continue;
  // 출근시간: 08:30, 9시, 오전 9:00:00, 오후 1:30, 9:00:00 AM
  const tm=tok.match(/(오전|오후|AM|PM)?\s*(\d{1,2})\s*(?::|시)\s*(\d{2})?(?::\d{2})?\s*(?:분)?\s*(AM|PM)?/i);if(tm&&+tm[2]<24){let h=+tm[2];const ap=(tm[1]||tm[4]||'').toUpperCase();if((ap==='오후'||ap==='PM')&&h<12)h+=12;if((ap==='오전'||ap==='AM')&&h===12)h=0;time=String(h).padStart(2,'0')+':'+(tm[3]||'00');tok=tok.replace(tm[0],'').trim();if(!tok)continue;}
  if(/연차/.test(tok)){entries.push({t:'annual'});continue;}
  if(/반차/.test(tok)){entries.push({t:'half',label:tok});continue;}
  if(/^(휴무|휴일|공휴일|대휴|OFF)$/i.test(tok)||/휴무/.test(tok)){entries.push({t:'off'});continue;}
  const code=matchStore(tok);if(code){if(!entries.some(e=>e.code===code))entries.push({t:'store',code});continue;}
  if(/본사|회의|교육|워크숍|워크샵|출장|미팅/.test(tok)){entries.push({t:'hq',label:tok==='본사'?'':tok});continue;}
  entries.push({t:'etc',label:tok.slice(0,40),unk:aliasCode(normName(tok))!=='-'});}
 return {entries,time};}
function entryText(e){return e.t==='store'?storeName(e.code):e.t==='hq'?(e.label||'본사'):e.t==='etc'?e.label:e.t==='half'?(e.label||'반차'):schTypes[e.t][0];}
function schedText(day){return [...(day?.entries||[]).map(entryText),day?.time||''].filter(Boolean).join(', ');}
// 구글 시트 복사본(탭 구분, 줄바꿈 칸은 큰따옴표)을 표로 읽는다.
function parseTSV(text){const rows=[[]];let cell='',q=false;text=String(text||'').replace(/\r\n?/g,'\n');
 for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=c;}else if(c==='"'&&cell==='')q=true;else if(c==='\t'){rows.at(-1).push(cell);cell='';}else if(c==='\n'){rows.at(-1).push(cell);cell='';rows.push([]);}else cell+=c;}
 rows.at(-1).push(cell);return rows.filter(r=>r.some(v=>v.trim()));}
function pasteToWeek(text,monday){const grid=parseTSV(text);if(!grid.length)return [];const width=Math.max(...grid.map(r=>r.length));
 // 날짜 머리행(예: 12/15, 12/15(월), 15(월), 15일)이 있으면 그 날짜로, 없으면 오른쪽 7칸을 월~일로 본다.
 const WD='일월화수목금토';const dateOf=v=>{const s=String(v).trim();let m=s.match(/^(?:(\d{4})[./-])?(\d{1,2})[./월-]\s*(\d{1,2})일?\s*(?:\(?([월화수목금토일])\)?)?/);if(m)return {y:m[1]?+m[1]:null,mo:+m[2],d:+m[3],wd:m[4]||''};m=s.match(/^(\d{1,2})\s*(?:일)?\s*\(?([월화수목금토일])\)?$/)||s.match(/^(\d{1,2})일$/);return m?{y:null,mo:null,d:+m[1],wd:m[2]||''}:null;};
 const hi=grid.findIndex(r=>r.filter(v=>dateOf(v)).length>=3);let cols=null,body=grid,warn=[];
 if(hi>=0){const hd=grid[hi].map(dateOf),base=Date.parse(monday);
  // 연도 추정: 연도가 없으면 보고 있는 주와 가장 가까운 해(12월→1월 넘어가는 주 포함). 일만 있으면 보고 있는 주 기준.
  const full=hd.map(x=>{if(!x)return null;if(!x.mo){const w=D.between(monday,D.plus(monday,6)).find(d=>+d.slice(8)===x.d);return w||null;}const y0=x.y||+monday.slice(0,4);const cand=(x.y?[y0]:[y0-1,y0,y0+1]).map(y=>y+'-'+String(x.mo).padStart(2,'0')+'-'+String(x.d).padStart(2,'0')).filter(D.validDate);return cand.sort((a,b)=>Math.abs(Date.parse(a)-base)-Math.abs(Date.parse(b)-base))[0]||null;});
  const ds=full.filter(Boolean);if(ds.length){const mon2=D.monday(ds[0]);if(mon2!==monday&&ds.every(d=>D.monday(d)===mon2)){monday=mon2;}}
  hd.forEach((x,i)=>{if(x?.wd&&full[i]&&WD[new Date(full[i]+'T00:00:00Z').getUTCDay()]!==x.wd)warn.push(md(full[i])+' 요일 표기('+x.wd+')가 달력과 다릅니다');});
  const week=D.between(monday,D.plus(monday,6));cols=full.map(d=>d&&week.includes(d)?d:null);body=grid.filter((_,i)=>i!==hi);
  const outside=full.filter(d=>d&&!week.includes(d));if(outside.length)warn.push('이 주에 속하지 않는 날짜 '+outside.length+'개는 넣지 않았습니다. 한 주씩 붙여넣어 주세요.');}
 else{const week=D.between(monday,D.plus(monday,6)),start=Math.max(0,width-7);cols=Array.from({length:width},(_,i)=>i>=start?week[i-start]:null);if(width<7)warn.push('7칸보다 적게 붙여넣었습니다. 오른쪽 끝을 일요일로 맞췄으니 날짜를 확인해 주세요.');}
 const week=D.between(monday,D.plus(monday,6));
 const days=week.map(date=>{const texts=[];cols.forEach((d,c)=>{if(d===date)for(const r of body)if(r[c]&&r[c].trim())texts.push(r[c]);});const raw=texts.join('\n');return {date,raw,...parseSchedCell(raw)};});
 days.warn=warn;days.monday=monday;return days;}
// 기존 저장 일정과 비교: same(같음) / changed(덮어씀) / new(새로) / cleared(지움)
function schedSig(day){return JSON.stringify([(day?.entries||[]).map(e=>e.t+':'+(e.code||e.label||'')).sort(),day?.time||'']);}
function schedDiff(days){return days.map(d=>{const old=SCH.days.get(d.date),has=!!(old&&(old.entries?.length||old.time)),now=!!(d.entries.length||d.time);return !has&&!now?'':!has?'new':!now?'cleared':schedSig(old)===schedSig(d)?'same':'changed';});}
async function saveWeekSchedule(days){const items=days.filter(d=>d.entries.length||d.time).map(d=>({id:d.date,from:d.date,to:d.date,data:{entries:d.entries,time:d.time,raw:String(d.raw||'').slice(0,500)}})),remove=days.filter(d=>!d.entries.length&&!d.time).map(d=>d.date);await api('/api/am/items',{kind:'schedule',items,remove});for(const d of days){if(d.entries.length||d.time)SCH.days.set(d.date,{id:d.date,entries:d.entries,time:d.time,raw:d.raw});else SCH.days.delete(d.date);}}

function chipHTML(e,date){const [label,cls]=schTypes[e.t]||schTypes.etc;if(e.t==='store')return '<button type="button" class="sch-chip store" data-act="view-store" data-code="'+esc(e.code)+'">'+esc(storeName(e.code))+'</button>';if(e.t==='etc'&&e.unk)return '<span class="sch-chip unk" title="매장으로 확정하지 못했습니다">미인식 · '+esc(e.label)+'</span>';return '<span class="sch-chip '+cls+'">'+esc(e.t==='hq'?(e.label||'본사'):e.t==='etc'?e.label:e.t==='half'&&e.label&&e.label!=='반차'?e.label:label)+'</span>';}
function weekStrip(){const t=D.today(),mon=D.monday(t),days=D.between(mon,D.plus(mon,6)),tm=D.plus(t,1);const ready=wantSchedule(mon,D.plus(mon,13));const any=days.some(d=>schedOf(d).length);
 const cells=days.map(d=>{const day=SCH.days.get(d),mark=d===t?'today':d===tm?'next':'';return '<li class="sch-day '+mark+(d<t?' past':'')+'"><button type="button" class="sch-date" data-act="sched-open" data-date="'+d+'"><b>'+D.weekday(d)+'</b> '+(+d.slice(5,7))+'.'+(+d.slice(8))+(mark?'<span class="sch-tag">'+(mark==='today'?'오늘':'내일')+'</span>':'')+'</button><div class="sch-items">'+(day?.entries?.length?day.entries.map(e=>chipHTML(e,d)).join(''):'<span class="sch-none">—</span>')+'</div>'+(day?.time?'<span class="sch-time">'+esc(day.time)+'</span>':'')+'</li>';}).join('');
 const nextOut=!days.includes(tm),nx=SCH.days.get(tm);const nextLine=nextOut?'<p class="sch-next"><span class="sch-tag">내일</span> '+shortDay(tm)+' '+(nx?.entries?.length?nx.entries.map(e=>chipHTML(e,tm)).join(''):'<span class="sch-none">일정 없음</span>')+'</p>':'';
 if(ready&&!any&&!nx?.entries?.length)return '<div class="sch-strip compact"><div class="sch-head"><h3>이번 주 라운딩</h3><span class="meta">등록된 일정이 없습니다</span>'+button('일정 관리','sched-open',{date:t},'mini')+'</div></div>';
 return '<div class="sch-strip"><div class="sch-head"><h3>이번 주 라운딩</h3>'+button('일정 관리','sched-open',{date:t},'mini')+'</div><ol class="sch-week">'+cells+'</ol>'+nextLine+'</div>';}
function visitMarks(){const t=D.today(),out=new Map();for(const [d,label] of [[t,'오늘'],[D.plus(t,1),'내일']])for(const e of schedOf(d))if(e.t==='store'&&!out.has(e.code))out.set(e.code,label);return out;}

// ---- 업무 목록 (개선과제 · 주간 업무 · 입점 FB 기한을 한곳에) ----
function dLabel(due){const t=D.today();if(!due)return '';const n=Math.round((Date.parse(due)-Date.parse(t))/864e5);return n===0?'오늘':n<0?'D+'+(-n):'D-'+n;}
function amTasks(){const t=D.today(),we=D.plus(D.monday(t),6),s=A.state||{},out=[];
 for(const r of s.actions||[])if(openTask(r)&&((r.due&&r.due<=we)||r.priority==='긴급'))out.push({kind:'actions',id:r.id,title:titleOf('actions',r),code:r.code,due:r.due||'',src:'개선과제',urgent:r.priority==='긴급'});
 for(const r of s.weeks||[]){const due=r.due||r.date||'';if(openTask(r)&&due&&due<=we)out.push({kind:'weeks',id:r.id,title:titleOf('weeks',r),code:r.code,due,src:'AM 업무',urgent:r.priority==='긴급'});}
 for(const r of s.visits||[])if(r.fbStatus!=='완료'&&r.due&&r.due<=we)out.push({kind:'visits',id:r.id,title:(visitRole(r)==='CL'?'CL 입점 FB · ':'입점 FB · ')+(String(r.feedback||'').split('\n')[0].slice(0,40)||storeName(r.code)),code:r.code,due:r.due,src:'입점이력',urgent:false});
 if(EV.loaded.has('event'))for(const c of evChecks())if(c.due<=we)out.push({kind:'events',act:c.kind==='talk'?'ev-venue':'ev-open',id:c.kind==='talk'?c.talk.venue:c.e.id,title:(c.kind==='talk'?'행사 차기 확인 · ':'행사 '+c.lab+' · ')+c.what+(c.kind==='event'?' ('+c.e.title+')':''),code:c.e.code,due:c.due,dueText:c.dueText,src:'행사 관리',urgent:c.n<=30});
 for(const x of salesAlerts())out.push(x);
 return out.sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||b.urgent-a.urgent);}
function taskRow(x){const t=D.today(),tone=x.due&&x.due<t?'late':x.due&&x.due<=D.plus(t,1)?'soon':x.urgent?'soon':'';return '<li class="task '+tone+'"><button type="button" class="task-main" data-act="'+(x.act||'detail')+'" data-kind="'+x.kind+'" data-id="'+esc(x.id)+'"'+(x.page?' data-page="'+x.page+'" data-tab="'+(x.tab||'')+'"':'')+'><span class="dot" aria-hidden="true"></span><span class="task-title">'+esc(x.title)+'</span><span class="task-sub">'+esc(x.where||storeName(x.code))+' · '+x.src+(x.urgent?' · 긴급':'')+'</span></button><span class="task-due">'+(x.dueText||(x.due?dLabel(x.due):'기한 없음'))+'</span></li>';}

// ---- 영업 실적 현황 ----
function amMetrics(g,r,inc){return coreMetrics(g,r,inc);}
const amTabs=[['sales','매출 현황'],['kpi','KPI 현황'],['mix','성별 구성비'],['ops','운영 현황']];
function lastVisit(code){const v=(A.state?.visits||[]).filter(v=>v.code===code&&v.date&&isOwn(v)).sort((a,b)=>b.date.localeCompare(a.date));return {last:v[0],prev:v.find((x,i)=>i>0&&D.finite(x.score))};}
function amTable(stats,r){const d=dashState(),tab=amTabs.some(([k])=>k===d.metric)?d.metric:'sales',marks=visitMarks(),vis=stats.some(x=>D.finite(x.p.visitors)),kids=stats.some(x=>D.finite(x.p.kids));
 const unitAllowed=tab==='sales'||tab==='kpi',unit=unitAllowed?d.unit:'store';
 const nameCell=x=>'<button type="button" class="store-link" data-act="dash-store" data-code="'+x.s.code+'">'+esc(x.s.name)+'</button>'+issueMark(x.s.code,r)+(marks.has(x.s.code)?'<span class="visit-dot" title="'+marks.get(x.s.code)+' 방문 예정">'+marks.get(x.s.code)+' 방문</span>':'')+(tab==='ops'?'':statPill(x,r))+'<span class="sub">'+esc(x.s.region+' · '+channelText(x.s))+'</span>';
 let rows;
 if(unit==='store')rows=stats.map(x=>{const lv=lastVisit(x.s.code),last=lv.last?.date||privateStore(x.s.code).round||'',gap=last?Math.floor((Date.parse(D.today())-Date.parse(last))/864e5):null,tasks=(A.state?.actions||[]).filter(t=>t.code===x.s.code&&openTask(t));
  const ar=INV.list?latestArea(x.s.code):null;return {name:nameCell(x),v:{...x.p,perArea:ar?.salesArea>0&&D.finite(x.p.actual)?x.p.actual/ar.salesArea:null,yoyGap:x.p.yoyGap,forecastAchievement:x.mm?.forecastAchievement,required:x.mm?.requiredStatus==='ok'?x.mm.required:null,last,gapDays:gap,score:lv.last?.score,scoreDelta:D.finite(lv.last?.score)&&D.finite(lv.prev?.score)?lv.last.score-lv.prev.score:null,openTasks:tasks.length,lateTasks:tasks.filter(late).length,focus:privateStore(x.s.code).focus||''},ok:tab==='ops'||x.ok,cls:(marks.has(x.s.code)?'visit ':'')+(tab==='ops'||x.ok?'':'dim')};});
 else{const keys=unit==='channel'?[...D.channels,'']:['부산','울산'],of=x=>unit==='channel'?(channelOf(x.s)||''):x.s.region;rows=keys.map(k=>{const list=stats.filter(x=>of(x)===k);if(!list.length)return null;const a=groupAgg(list);return {name:'<b>'+esc(k||'미분류')+'</b><span class="sub">'+(a.n?a.n+'/'+a.N+'개점 반영':'집계 전')+'</span>',v:{...a,yoyGap:a.yoyGap},ok:a.n>0,cls:a.n?'':'dim'};}).filter(Boolean);}
 const won2=v=>D.finite(v)?won(v):'—',signed=v=>D.finite(v)?'<span class="'+(v<0?'bad':'good')+'">'+(v<0?'−':'+')+won(Math.abs(v))+'</span>':'—',tp=v=>'<span class="'+tone(v)+'">'+pct(v)+'</span>';
 let cols;
 if(tab==='kpi')cols=[['name','매장'],['transactions','구매건수',v=>n(v)],['units','판매수량',v=>n(v)],['atv','객단가',won2],['upt','객수량',v=>n(v,2)],['asp','평균단가',won2],...(vis?[['visitors','입점객',v=>n(v)],['conversion','구매율',pct]]:[]),...(kids?[['kidsShare','키즈 구성비',pct]]:[]),...(unit==='store'&&wantInventory()&&INV.list?.length?[['perArea','평당 매출',won2]]:[])];
 else if(tab==='ops')cols=[['name','매장'],['last','최근 입점',v=>v?shortDay(v):'<span class="muted">기록 없음</span>','text'],['gapDays','미방문',v=>D.finite(v)?'<span class="'+(v>30?'warn':'')+'">'+v+'일</span>':'—'],['score','최근 점수',v=>D.finite(v)?n(v,1):'—'],['scoreDelta','직전 대비',v=>D.finite(v)?'<span class="'+(v<0?'bad':v>0?'good':'')+'">'+(v>0?'+':v<0?'−':'')+n(Math.abs(v),1)+'</span>':'—'],['openTasks','진행 과제',(v,x)=>n(v)+(x.lateTasks?' <span class="bad">(지연 '+x.lateTasks+')</span>':'')],['focus','핵심 관리 방향',v=>v?'<span class="focus-cell">'+esc(v)+'</span>':'<span class="muted">미등록</span>','text']];
 else cols=[['name','매장'],['target','기간 목표',won2],['actual','기간 실적',won2],['achievement','목표비',tp],['yoy','전년비',tp],['gap','목표 대비',signed],['yoyGap','전년 대비',signed],...(r.running?[['forecastAchievement','예상 목표비',pct],['required','필요 목표비',v=>'<span class="'+(D.finite(v)&&v>1?'warn':'')+'">'+pct(v)+'</span>']]:[])];
 if(unit!=='store')cols[0][1]=unit==='channel'?'유통':'지역';
 const sort=d.sort&&cols.some(c=>c[0]===d.sort.key)?d.sort:null;
 if(sort){const k=sort.key,dir=sort.dir==='asc'?1:-1,text=cols.find(c=>c[0]===k)[3]==='text',has=x=>text?!!x.v[k]:D.finite(x.v[k]);const a=rows.filter(x=>x.ok&&has(x)).sort((p,q)=>text?String(p.v[k]).localeCompare(String(q.v[k]))*dir:(p.v[k]-q.v[k])*dir);rows=[...a,...rows.filter(x=>!a.includes(x))];}
 const th=cols.map(([k,l],i)=>i===0?'<th>'+l+'</th>':'<th class="'+(cols[i][3]==='text'?'':'num')+'"><button type="button" class="sort-btn" data-act="dash-sort" data-key="'+k+'" aria-label="'+l+' 정렬">'+l+(sort?.key===k?(sort.dir==='asc'?' ▲':' ▼'):'')+'</button></th>').join('');
 const body=tab==='mix'?'':rows.map(x=>'<tr class="'+x.cls+'">'+cols.map(([k,l,f,ty],i)=>i===0?'<td>'+x.name+'</td>':'<td class="'+(ty==='text'?'':'num')+'">'+f(x.v[k],x.v)+'</td>').join('')+'</tr>').join('');
 const seg=(act,cur,opts,aria)=>'<div class="seg" role="group" aria-label="'+aria+'">'+opts.map(([k,l])=>'<button type="button" class="'+(cur===k?'on':'')+'" aria-pressed="'+(cur===k)+'" data-act="'+act+'" data-v="'+k+'">'+l+'</button>').join('')+'</div>';
 const content=tab==='mix'?mixTable(stats.map(x=>x.s)):'<div class="table-wrap"><table><thead><tr>'+th+'</tr></thead><tbody>'+body+'</tbody></table></div>';
 const note=tab==='mix'?'상품 성별 기준(고객 성별 아님) · 성인 상품(MS·MT·MB) 실판매금액 대비 비중 · 키즈와 기타 라인은 제외 · 합계는 매장 비율 평균이 아닌 금액 합계로 계산':tab==='ops'?'최근 입점·점수는 입점이력, 진행 과제는 개선과제 기준입니다. 매출 조회 기간과 관계없이 오늘 기준입니다.':'흐린 행은 기간 내 미입력이 있어 합계·정렬에서 제외했습니다. 골드 표시는 오늘·내일 방문 예정 매장입니다.';
 return '<section class="panel dash-table am-table"><div class="dash-switch">'+seg('dash-metric',tab,amTabs,'지표')+(unitAllowed?seg('dash-unit',unit,[['store','매장별'],['channel','유통별'],['region','지역별']],'비교 단위'):'')+'</div>'+content+(note?'<p class="meta">'+note+'</p>':'')+'</section>';}


// ---- 수불: 성별 구성비 · 영업 면적 (본사 자료 5종의 수불 등록본에서 읽기만 한다) ----
const INV={list:null,busy:false};
function wantInventory(){if(INV.list)return true;if(!INV.busy){INV.busy=true;api('/api/official?type=inventory&limit=26').then(b=>{INV.list=b.datasets.sort((a,c)=>c.period.localeCompare(a.period));}).catch(e=>{INV.list=[];notify(e.message);}).finally(()=>{INV.busy=false;render();});}return false;}
function mixWeeks(){const list=(INV.list||[]).filter(x=>x.mix?.rows?.length);return {cur:list[0]||null,prev:list[0]?list.find(x=>x.period===D.plus(list[0].period,-7))||null:null,all:list};}
function latestArea(code){for(const x of INV.list||[]){const m=(x.storeMeta||[]).find(r=>r.code===code);if(m&&D.finite(m.adultArea??m.area))return {...m,adultArea:m.adultArea??m.area,salesArea:m.salesArea??((m.area||0)+(m.kidsArea||0)),period:x.period};}return null;}
function areaText(code,p){wantInventory();const a=latestArea(code);if(a)return n(a.salesArea,2)+'평 (성인 '+n(a.adultArea,2)+' · 키즈 '+n(a.kidsArea||0,2)+') · 수불 '+md(a.period)+' 주 기준';return D.finite(p?.area)?p.area+'평 (수기 입력)':'';}
const shareOf=(r,k)=>r&&r.adult>0?r[k]/r.adult:null;
function pp(v){return D.finite(v)?'<span class="'+(v>0?'good':v<0?'bad':'')+'">'+(v>0?'+':v<0?'−':'±')+Math.abs(v*100).toFixed(1)+'%p</span>':'—';}
function mixTable(list){if(!wantInventory())return loadingBox();const {cur,prev}=mixWeeks();if(!cur)return '<div class="empty">아직 성별 구성비를 계산할 수불 자료가 없습니다. 본사 자료 5종에서 주간 수불 파일(전주 판매 시트 포함)을 등록하면 자동으로 채워집니다.</div>';
 const d=dashState(),find=(ds,c)=>ds?.mix?.rows?.find(r=>r.code===c);
 let rows=list.map(s=>{const a=find(cur,s.code),b=find(prev,s.code);const v={w:shareOf(a,'w'),m:shareOf(a,'m'),u:shareOf(a,'u'),adult:a?.adult,kids:a?.kids};for(const k of ['w','m','u'])v[k+'D']=D.finite(v[k])&&D.finite(shareOf(b,k))?v[k]-shareOf(b,k):null;return {s,v,ok:!!a?.adult};});
 const sumOf=(ds,k)=>list.reduce((t,s)=>t+(find(ds,s.code)?.[k]||0),0),tot={adult:sumOf(cur,'adult')},ptot={adult:sumOf(prev,'adult')};for(const k of ['w','m','u']){tot[k]=tot.adult?sumOf(cur,k)/tot.adult:null;tot[k+'D']=prev&&ptot.adult&&D.finite(tot[k])?tot[k]-sumOf(prev,k)/ptot.adult:null;}tot.kids=sumOf(cur,'kids');
 const cols=[['w','여성',pct],['wD','전주차',pp],['m','남성',pct],['mD','전주차',pp],['u','공용',pct],['uD','전주차',pp],['adult','성인 매출',v=>D.finite(v)?won(v):'—'],['kids','키즈 매출',v=>D.finite(v)&&v>0?won(v):'—']];
 if(d.sort&&cols.some(c=>c[0]===d.sort.key)){const k=d.sort.key,dir=d.sort.dir==='asc'?1:-1,a=rows.filter(x=>x.ok&&D.finite(x.v[k])).sort((p,q)=>(p.v[k]-q.v[k])*dir);rows=[...a,...rows.filter(x=>!a.includes(x))];}
 const th='<th>매장</th>'+cols.map(([k,l])=>'<th class="num"><button type="button" class="sort-btn" data-act="dash-sort" data-key="'+k+'">'+l+(d.sort?.key===k?(d.sort.dir==='asc'?' ▲':' ▼'):'')+'</button></th>').join('');
 const tr=(name,v,cls='')=>'<tr class="'+cls+'"><td>'+name+'</td>'+cols.map(([k,,f])=>'<td class="num">'+f(v[k])+'</td>').join('')+'</tr>';
 const range=x=>md(x.mix.start||x.start)+' ~ '+md(x.mix.end||x.end);
 return '<p class="mix-basis"><b>수불 집계 주차 '+range(cur)+'</b>'+(prev?' · 전주차 비교 '+range(prev):' · <span class="warn">전주 수불이 없어 증감은 표시하지 않습니다</span>')+' · 위 매출 조회 기간과 별개입니다</p><div class="table-wrap"><table><thead><tr>'+th+'</tr></thead><tbody>'+rows.map(x=>tr('<button type="button" class="store-link" data-act="view-store" data-code="'+x.s.code+'">'+esc(x.s.name)+'</button>',x.v,x.ok?'':'dim')).join('')+tr('<b>'+list.length+'개점 합계</b>',tot,'total')+'</tbody></table></div>';}

// ---- 입점 및 개선 현황 ----
function improveBoard(){const t=D.today(),s=A.state||{},stores=activeStores();const viReady=wantVisitItems(D.plus(t,-365)),rt=repeatTop(D.plus(t,-89),t);
 const longGap=stores.map(st=>{const lv=lastVisit(st.code),last=lv.last?.date||privateStore(st.code).round||'';return {st,last,gap:last?Math.floor((Date.parse(t)-Date.parse(last))/864e5):null};}).filter(x=>x.gap===null||x.gap>30).sort((a,b)=>(b.gap??1e9)-(a.gap??1e9));
 const fb=(s.visits||[]).filter(v=>v.fbStatus!=='완료'&&v.feedback).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
 const pri=stores.map(st=>{const tasks=(s.actions||[]).filter(r=>r.code===st.code&&openTask(r));const lv=lastVisit(st.code);const drop=D.finite(lv.last?.score)&&D.finite(lv.prev?.score)&&lv.last.score<lv.prev.score;const rep=repeatInfo(st.code).size;const score=tasks.filter(late).length*3+tasks.filter(r=>r.priority==='긴급').length*2+(drop?2:0)+tasks.length+rep*2;return {st,tasks,drop,rep,score,lateN:tasks.filter(late).length};}).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,5);
 const li=(main,sub,code)=>'<li><button type="button" class="store-link plain" data-act="view-store" data-code="'+esc(code)+'">'+esc(main)+'</button><span>'+sub+'</span></li>';
 const col=(title,items,emptyText)=>'<div class="imp-col"><h3>'+title+'</h3>'+(items.length?'<ul class="imp-list">'+items.join('')+'</ul>':'<p class="meta">'+emptyText+'</p>')+'</div>';
 return '<section class="panel am-improve"><div class="panel-head"><h2>입점 및 개선 현황</h2><div class="buttons">'+button('입점이력','route',{page:'visits'},'mini')+button('개선과제','route',{page:'actions'},'mini')+'</div></div><div class="imp-grid">'+
  col('개선 우선 매장',pri.map(x=>li(x.st.name,[x.tasks.length?'진행 과제 '+x.tasks.length:'',x.lateN?'<b class="bad">지연 '+x.lateN+'</b>':'',x.drop?'점수 하락':'',x.rep?'<b class="bad">반복·재발 미비 '+x.rep+'</b>':''].filter(Boolean).join(' · '),x.st.code)),'진행 중인 개선과제·반복 미비 항목이 없습니다.')+
  col('미완료 입점 피드백',fb.slice(0,5).map(v=>li(storeName(v.code),esc(String(v.feedback).split('\n')[0].slice(0,28))+(v.due?' · '+dLabel(v.due):''),v.code)),'미완료 피드백이 없습니다.')+
  col('장기 미방문 (30일 초과)',longGap.slice(0,5).map(x=>li(x.st.name,x.gap===null?'입점 기록 없음':x.gap+'일',x.st.code)),'30일 넘게 방문하지 않은 매장이 없습니다.')+
  '</div>'+repeatBlock(rt,viReady)+'</section>';}
function repeatBlock(rt,ready){const h='<div class="imp-top"><h3>클러스터 공통 미비 TOP 5 <small>최근 90일 · AM 본인 평가 '+rt.stores+'개점 기준'+(rt.sample?' · <span class="tag warn">샘플 포함</span>':'')+'</small></h3>';if(!ready&&!rt.stores)return h+'<p class="meta">불러오는 중…</p></div>';if(!rt.top.length)return h+'<p class="meta">'+(rt.stores?'매장별 최근 입점에서 현재 미비(X) 항목이 없습니다.':'AM 본인 입점 기록에서 본사 입점이력 엑셀을 읽으면 항목별 O·X로 자동 집계됩니다.')+'</p></div>';const max=Math.max(1,rt.stores);return h+'<ol class="rep-list">'+rt.top.map(e=>'<li><div class="rep-text"><small>'+esc(e.x.cat+' › '+(e.x.sub||''))+'</small><span>'+esc(e.x.text)+'</span></div><div class="rep-bar" aria-hidden="true"><i style="width:'+Math.round(e.n/max*100)+'%"></i></div><div class="rep-n"><b>'+e.n+'개점</b><small>'+(e.rep?'반복·재발 '+e.rep+' · ':'')+'최근 '+esc(e.last.slice(5).replace('-','/'))+'</small></div></li>').join('')+'</ol><p class="meta">매장마다 가장 최근 본인 입점의 현재 X만 셉니다. 이미 개선된 항목은 과거 횟수가 많아도 빠집니다.</p></div>';}

function amDashboard(){const d=dashState(),list=hubList(),t=D.today();let r=dashRange();
 // 최종 개선안 9-2 배치: ① 날짜·날씨·주요 버튼 ② 핵심 영업 지표 ③ 업무·관리 알림(0건 숨김) ④ 금주 라운딩 ⑤ 매장별 비교 ⑥ 입점·개선
 let out='<div class="page-head am-head"><div><div class="eyebrow">AM OVERVIEW</div><h1>'+(+t.slice(5,7))+'월 '+(+t.slice(8))+'일 '+D.weekday(t)+'요일</h1></div><div class="buttons">'+button('빠른 메모','quick-memo',{})+button('입점 기록','new',{kind:'visits'})+button('업무 추가','new',{kind:'weeks'},'primary')+'</div></div>'+wxLine(A.region?[A.region]:['부산','울산']);
 let perf='',cmp='';
 perf+='<h2 class="zone">핵심 영업 지표</h2>'+amPeriodControls(r);
 if(r.empty)perf+='<div class="panel">'+empty(r.empty)+'</div>';
 else if(r.from>r.to)perf+='<div class="panel">'+empty('시작일이 종료일보다 늦습니다. 기간을 다시 선택해 주세요.')+'</div>';
 else if(!want(r.from.slice(0,7),r.to.slice(0,7)))perf+='<p class="basis-line">조회 기간 <b>'+rangeText(r)+'</b></p><div class="panel">'+loadingBox()+'</div>';
 else{if(!r.month){let first='';for(const s of list)for(const row of cachedRows(s.code,r.from,r.to))if((D.finite(D.actual(row))||D.finite(row.target))&&(!first||row.date<first))first=row.date;if(first>r.from&&first<=r.to)r={...r,from:first,clipped:true};}
  const stats=list.map(s=>storeStat(s,r)),g=groupAgg(stats),inc=stats.filter(x=>x.ok),noData=stats.every(x=>!x.p.days.some(dd=>D.finite(D.actual(dd))));
  perf+='<p class="basis-line">'+(r.span?'<b>'+esc(r.label)+'</b> · ':'')+'조회 기간 <b>'+rangeText(r)+'</b>'+(r.month?' · 기준일 '+md(r.basis):'')+(r.partial?' · 진행 중(전일까지)':'')+(r.clipped?' · <span class="warn">실적 자료가 '+md(r.from)+'부터 있어 그 이전은 제외</span>':'')+' · 목표 달성 <b>'+inc.filter(x=>D.finite(x.p.achievement)&&x.p.achievement>=1).length+'/'+inc.filter(x=>D.finite(x.p.achievement)).length+'개점</b> · 전년 신장 <b>'+inc.filter(x=>D.finite(x.p.yoy)&&x.p.yoy>1).length+'/'+inc.filter(x=>D.finite(x.p.yoy)).length+'개점</b></p>'+reflectLine(stats,g);
  if(noData)perf+='<div class="panel">'+empty('이 기간에는 등록된 실적이 없습니다. 실적은 2026년 12월부터 쌓입니다.')+'</div>';
  else{perf+=amMetrics(g,r,inc);cmp='<h2 class="zone">매장별 비교</h2>'+issueStrip(r)+amTable(stats,r);}
  if(noData)cmp=issueStrip(r);}
 out+=perf+alertBoard()+weekStrip()+cmp+'<div class="zone-gap"></div>'+improveBoard();
 return out;}
// 업무 및 관리 알림: 금일·금주 업무, 공유 업무 미이행, 실적·마감·목표, 입점 FB, 행사를 한 영역에서 기한·중요도순으로. 0건 항목은 만들지 않는다.
function shareTasks(){const all=activeStores(),t=D.today(),list=A.notices?.notices||[],out=[];
 for(const n of list.filter(n=>n.status==='active'&&n.type!=='share')){const tg=n.targets.filter(c=>all.some(s=>s.code===c)),miss=tg.filter(c=>!noticeMark(n.id,c)?.done);if(!miss.length)continue;
  out.push({kind:'share',act:'route-tab',page:'weeks',tab:'share',id:n.id,title:'공유 업무 미이행 · '+n.title,where:'미완료 '+miss.slice(0,3).map(storeName).join(', ')+(miss.length>3?' 외 '+(miss.length-3)+'곳':'')+' ('+(tg.length-miss.length)+'/'+tg.length+')',src:'매장 공유',due:n.due||'',urgent:false});}
 const inbox=list.filter(n=>n.status==='inbox').length;if(inbox)out.push({kind:'share',act:'route-tab',page:'weeks',tab:'share',id:'inbox',title:'본사 공지 수신함 '+inbox+'건 선별 대기',where:'매장에는 아직 안 보임',src:'본사 공지',due:'',urgent:false});
 return out;}
function alertBoard(){wantEv();const t=D.today(),list=[...amTasks(),...shareTasks()].sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||b.urgent-a.urgent);
 const head='<div class="panel-head"><h2>업무 및 관리 알림'+(list.length?' <span class="count">'+list.length+'</span>':'')+'</h2><div class="buttons">'+button('공유 등록','notice-new',{},'mini')+'</div></div>';
 if(!list.length)return '<section class="panel am-tasks am-alerts compact">'+head+'<p class="meta">지금 확인할 업무가 없습니다.</p></section>';
 const groups=[['기한 지남',list.filter(x=>x.due&&x.due<t)],['오늘',list.filter(x=>x.due===t)],['이번 주',list.filter(x=>x.due>t)],['긴급 · 기한 없음',list.filter(x=>!x.due)]].filter(g=>g[1].length);const limit=A.taskAll?999:8;let shown=0;
 const body=groups.map(([g,rows])=>{const take=rows.slice(0,Math.max(0,limit-shown));shown+=take.length;return take.length?'<h4 class="task-group">'+g+' <span>'+rows.length+'</span></h4><ul class="tasks">'+take.map(taskRow).join('')+'</ul>':'';}).join('')+(list.length>8?'<button type="button" class="link-btn" data-act="task-all">'+(A.taskAll?'접기':'전체 '+list.length+'건 보기')+'</button>':'');
 return '<section class="panel am-tasks am-alerts">'+head+body+'</section>';}
// ---- 주간관리: [라운딩 일정] [매장 공유·이행] [AM 업무] ----
const weekTabs=[['sched','라운딩 일정'],['share','본사 공지 · 매장 공유'],['tasks','AM 업무']];
function weeklyView(){const tab=weekTabs.some(([k])=>k===A.wtab)?A.wtab:'sched';
 const tabs='<div class="seg week-tabs" role="tablist" aria-label="주간관리">'+weekTabs.map(([k,l])=>'<button type="button" role="tab" class="'+(tab===k?'on':'')+'" aria-selected="'+(tab===k)+'" data-act="wtab" data-v="'+k+'">'+l+'</button>').join('')+'</div>';
 if(tab==='share'){const inner=amNoticesView().replace(/^<div class="page-head">[\s\S]*?<\/div><\/div>/,'');return head('WEEKLY','주간관리','라운딩 일정, 본사 공지 선별과 매장 공유, AM 업무를 한곳에서 관리합니다.',button('공유 등록','notice-new',{},'primary'))+tabs+inboxPanel()+inner;}
 if(tab==='tasks'){const inner=recordsView('weeks').replace(/^<div class="page-head">[\s\S]*?<\/div><\/div>/,'');return head('WEEKLY','주간관리','라운딩 일정, 본사 공지 선별과 매장 공유, AM 업무를 한곳에서 관리합니다.',button('업무 추가','new',{kind:'weeks'},'primary'))+tabs+inner;}
 return head('WEEKLY','주간관리','라운딩 일정, 본사 공지 선별과 매장 공유, AM 업무를 한곳에서 관리합니다.')+tabs+schedPanel();}
// ── 본사 공지 수신함 (AM 전용, 게시 전 후보) ─────────────
// 탑톡 수집 예약 시각(사용자 PC 예약 작업, 평일). 화면 안내용이며 예약 작업 자체는 여기서 바꾸지 않는다.
const INBOX_SLOTS=['12:52','15:52','18:22'];
const kstNow=()=>new Date(Date.now()+9*3600e3);
const kstStamp=iso=>{const v=Date.parse(iso||'');if(!Number.isFinite(v))return '';const k=new Date(v+9*3600e3);return (k.getUTCMonth()+1)+'/'+k.getUTCDate()+' '+String(k.getUTCHours()).padStart(2,'0')+':'+String(k.getUTCMinutes()).padStart(2,'0');};
// 지금 기준 가장 최근에 지나간 예약 시각(20분 여유). 주말은 건너뛴다.
function lastSlot(){const k=kstNow();for(let back=0;back<8;back++){const d=new Date(Date.UTC(k.getUTCFullYear(),k.getUTCMonth(),k.getUTCDate()-back));const wd=d.getUTCDay();if(wd===0||wd===6)continue;for(const sl of [...INBOX_SLOTS].reverse()){const [h,m]=sl.split(':').map(Number);const at=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),h,m)-9*3600e3;if(at+20*60e3<=Date.now())return {at,label:(d.getUTCMonth()+1)+'/'+d.getUTCDate()+' '+sl};}}return null;}
function inboxState(){const runs=A.notices?.inboxRuns||[],last=runs.at(-1)||null,ok=[...runs].reverse().find(r=>r.status==='ok')||null,slot=lastSlot();
 const missed=slot&&(!last||Date.parse(last.at)<slot.at-5*60e3)?slot:null;return {runs,last,ok,missed};}
function inboxHead(list){const st=inboxState(),pending=list.filter(n=>!n.hold).length;
 let res,cls='';if(!st.last){res='<b class="warn-text">아직 수집 기록이 없습니다</b> · 자동 수집이 이 사이트에 한 번도 들어오지 않았습니다';cls='warn';}
 else if(st.last.status==='fail'){res='<b class="bad-text">최근 수집 실패</b> '+esc(kstStamp(st.last.at))+' · '+esc(st.last.reason||'원인 미상');cls='fail';}
 else if(st.missed){res='<b class="warn-text">'+esc(st.missed.label)+' 예정 수집 기록 없음</b> · AM 로그인 만료, PC 꺼짐, 탑톡 로그인 만료 중 하나일 수 있습니다';cls='warn';}
 else res='최근 수집 '+esc(kstStamp(st.last.at))+' · '+(st.last.added?'새 공지 <b>'+st.last.added+'건</b>':'새 공지 0건')+(st.last.changed?' · 원문 변경 '+st.last.changed+'건':'')+(st.last.skipped?' · 이미 받은 공지 '+st.last.skipped+'건':'');
 return '<div class="inbox-head '+cls+'" role="status"><span class="ih-count">미검토 <b>'+pending+'</b>건'+(list.length>pending?' · 보류 '+(list.length-pending)+'건':'')+'</span><span class="ih-ok">마지막 정상 수집 '+(st.ok?esc(kstStamp(st.ok.at)):'없음')+'</span><span class="ih-res">'+res+'</span></div>';}
function inboxPanel(){const pAt=n=>n.source?.postedAt||n.createdAt||'';const list=(A.notices?.notices||[]).filter(n=>n.status==='inbox').sort((a,b)=>(!!a.hold-!!b.hold)||((b.importance==='high')-(a.importance==='high'))||pAt(b).localeCompare(pAt(a)));
 const item=n=>{const src=n.source||{},st=src.stores?.length?targetText(src.stores):'미지정',post=src.postedAt?kstStamp(src.postedAt.length<=16?src.postedAt+':00+09:00':src.postedAt):'';
  return '<li class="inbox-item'+(n.hold?' held':'')+(n.importance==='high'?' hi':'')+'"><div class="ib-main"><p class="ib-title">'+(n.importance==='high'?'<span class="ib-imp">중요</span>':'')+'<span class="nb-badge '+noticeType[n.type][1]+'">'+noticeType[n.type][0]+'</span> '+esc(n.title)+(src.changedAt?' <span class="ib-chg">원문 변경 '+esc(kstStamp(src.changedAt))+'</span>':'')+(n.hold?' <span class="ib-hold">보류</span>':'')+'</p>'+(n.body?'<p class="ib-body">'+esc(String(n.body).replace(/\n+/g,' · ').slice(0,200))+(String(n.body).length>200?'…':'')+'</p>':'')+(/AM 검토 필요/.test(n.body||'')?'<p class="ib-warn">AM 검토 필요 항목이 있습니다 · 게시 설정에서 확인해 주세요</p>':'')+
  '<dl class="ib-meta"><div><dt>탑톡 게시</dt><dd>'+(post||'시각 미상')+'</dd></div><div><dt>관련 매장</dt><dd>'+esc(st)+'</dd></div><div><dt>마감일</dt><dd>'+(n.due?md(n.due):'—')+'</dd></div>'+(n.source?.origTitle&&n.source.origTitle!==n.title?'<div class="ib-orig"><dt>원문 제목</dt><dd>'+esc(n.source.origTitle)+'</dd></div>':'')+(n.link?'<div><dt>원문</dt><dd>'+link(n.link,'탑톡 원문 ↗')+'</dd></div>':'')+'</dl></div><div class="ib-act">'+button('게시 설정','notice-edit',{id:n.id},'mini primary')+button(n.hold?'보류 해제':'보류','notice-hold',{id:n.id,hold:n.hold?'0':'1'},'mini')+button('보관','notice-archive',{id:n.id},'mini')+'</div></li>';};
 const body=inboxHead(list)+(list.length?'<ul class="inbox-list">'+list.map(item).join('')+'</ul>':'<p class="ib-empty">검토할 본사 공지가 없습니다.</p>')+'<p class="meta">탑톡 공지를 평일 '+INBOX_SLOTS.join('·')+'에 자동으로 정리해 넣는 목록입니다. AM이 게시하기 전에는 매장에 보이지 않습니다. 탑톡 원문을 직접 옮겨 등록하려면 위 「공유 등록」을 쓰세요.</p>';
 return '<section class="panel inbox-panel" aria-labelledby="inbox-title"><div class="panel-head"><h2 id="inbox-title">① 본사 공지 수신함 <span class="sub-h">AM 전용 · 게시 전 후보</span></h2></div>'+body+'</section>';}
function schedPanel(){const mon=A.schedWeek||D.monday(D.today()),days=D.between(mon,D.plus(mon,6)),t=D.today();const ready=wantSchedule(mon,D.plus(mon,6));wantAliases();
 const nav='<div class="month-bar" role="group" aria-label="주 선택">'+button('‹ 이전 주','sched-week',{week:D.plus(mon,-7)},'mini')+'<label><span class="sr-only">주 시작일</span><input type="date" id="sched-week" value="'+mon+'"></label>'+button('다음 주 ›','sched-week',{week:D.plus(mon,7)},'mini')+(mon!==D.monday(t)?button('이번 주','sched-week',{week:D.monday(t)},'mini primary-soft'):'')+'<span class="month-state">'+md(mon)+' ~ '+md(D.plus(mon,6))+'</span></div>';
 const preview=A.schedPreview&&A.schedPreview[0]?.date===mon?A.schedPreview:null;
 const diff=preview?schedDiff(preview):[],DIFF={new:['새 일정','good'],changed:['기존 일정 바뀜','warn'],same:['기존과 같음',''],cleared:['기존 일정 지움','bad']};
 const rows=(preview||days.map(d=>({date:d,...(SCH.days.get(d)||{entries:[],time:''})}))).map((day,i)=>'<tr class="'+(day.date===t?'visit':'')+'"><th scope="row">'+shortDay(day.date)+(diff[i]?'<span class="pill '+DIFF[diff[i]][1]+' sch-diff">'+DIFF[diff[i]][0]+'</span>':'')+'</th><td>'+(A.schedEdit||preview?'<input class="sched-text" data-i="'+i+'" aria-label="'+shortDay(day.date)+' 일정" value="'+esc(schedText(day))+'" placeholder="예: 롯데 동래, 신세계 센텀, 08:30">':'')+'<div class="sch-items">'+(day.entries.length?day.entries.map(e=>chipHTML(e,day.date)).join(''):'<span class="sch-none">일정 없음</span>')+(day.time?'<span class="sch-time">'+esc(day.time)+'</span>':'')+'</div>'+(day.entries.some(e=>e.t==='etc'&&e.unk)?'<p class="meta warn-text">매장을 확정하지 못한 항목이 있습니다. 아래에서 매장을 지정하거나 칸을 고쳐 주세요.</p>':'')+'</td></tr>').join('');
 const editing=A.schedEdit||preview;
 const tools=editing?button('취소','sched-cancel')+'<button type="button" class="primary" data-act="sched-save">'+(preview?'이 주 일정으로 저장':'저장')+'</button>':button('직접 수정','sched-edit');
 const pasteBox='<details class="paste-box"'+(A.schedPasteOpen?' open':'')+'><summary>구글 시트에서 붙여넣기</summary><p class="meta">AM 스케줄 시트에서 본인 줄의 월~일 7칸을 복사해 붙여넣으세요. 날짜 머리행을 함께 복사하면 날짜로 맞춥니다. 원본 시트에는 아무것도 쓰지 않습니다.</p><textarea id="sched-paste" rows="4" placeholder="여기에 붙여넣기 (Ctrl+V)"></textarea><div class="buttons">'+button('분류해서 미리보기','sched-parse',{},'primary')+'</div></details>';
 const unk=preview?[...new Set(preview.flatMap(d=>d.entries.filter(e=>e.t==='etc'&&e.unk).map(e=>e.label)))]:[];
 const cnt=k=>diff.filter(x=>x===k).length,sum=preview?[cnt('new')&&'새 일정 '+cnt('new')+'일',cnt('changed')&&'기존 일정 바뀜 '+cnt('changed')+'일',cnt('cleared')&&'기존 일정 지움 '+cnt('cleared')+'일',cnt('same')&&'기존과 같음 '+cnt('same')+'일'].filter(Boolean).join(' · '):'';
 const unkBox=unk.length?'<section class="panel sch-unk"><h3>미인식 '+unk.length+'개</h3><p class="meta">매장을 고르면 다음부터 같은 표기를 자동으로 인식합니다. 매장이 아니면 \'매장 아님\'을 고르세요.</p>'+unk.map((u,i)=>'<div class="sch-unk-row"><b>'+esc(u)+'</b><label><span class="sr-only">'+esc(u)+' 매장 지정</span><select id="unk-'+i+'" data-token="'+esc(u)+'">'+option('','선택','')+activeStores().map(st=>option(st.code,st.name,'')).join('')+option('-','매장 아님 (기타 일정)','')+'</select></label>'+button('지정','sched-alias',{i},'mini')+'</div>').join('')+'</section>':'';
 return nav+(ready?'':loadingBox())+(preview?notice('미리보기입니다. '+(sum?sum+'. ':'')+'확인하고 고친 뒤 저장하면 '+md(mon)+' 주 일정이 바뀝니다.'+(cnt('same')===7?' 이미 같은 일정이 저장되어 있습니다.':''),'warning')+(preview.warn||[]).map(w=>notice(w,'warning')).join(''):'')+'<section class="panel"><div class="panel-head"><h2>'+(preview?'붙여넣기 미리보기':'라운딩 일정')+'</h2><div class="buttons">'+tools+'</div></div><div class="table-wrap"><table class="sched-table"><tbody>'+rows+'</tbody></table></div><p class="meta">한 칸에 여러 매장을 넣을 수 있습니다. 본사·휴무·연차·반차와 출근시간(08:30)도 같은 칸에 쉼표로 적습니다. 매장명을 누르면 매장 상세로 갑니다.</p></section>'+unkBox+(editing?'':pasteBox);}
function schedEditorDays(){const mon=A.schedWeek||D.monday(D.today());const base=A.schedPreview&&A.schedPreview[0]?.date===mon?A.schedPreview:D.between(mon,D.plus(mon,6)).map(d=>({date:d,raw:SCH.days.get(d)?.raw||'',...(SCH.days.get(d)||{entries:[],time:''})}));return base.map((day,i)=>{const el=document.querySelector('.sched-text[data-i="'+i+'"]');if(!el)return day;const p=parseSchedCell(el.value);return {date:day.date,raw:day.raw||el.value,...p};});}

// ---- 동작 (app-main.js 의 action 보다 먼저 확인) ----
async function amAction(el){const act=el.dataset.act,d=el.dataset;if((act.startsWith('wg-')||act.startsWith('notice-cancel')||act==='notice-proxy')&&await wgAction(act,d))return true;
 if(act.startsWith('ev-')||act.startsWith('vn-')||act.startsWith('talk-')){if(await evAction(act,d))return true;}
 if(act==='rec-del'){const foot=$('#modal .modal-foot');if(foot)foot.innerHTML='<span class="del-ask">이 기록을 삭제할까요? 되돌릴 수 없어요.</span>'+button('취소','close')+button('삭제하기','rec-del-ok',{kind:d.kind,id:d.id},'danger');return true;}
 if(act==='rec-del-ok'){const kind=d.kind,id=d.id;if(!A.state?.[kind])return true;const r=A.state[kind].find(x=>x.id===id);if(!r)return true;await mutate(st=>{st[kind]=st[kind].filter(x=>x.id!==id);st.events.push({id,kind,at:new Date().toISOString(),event:{from:r.status||'',to:'',action:'삭제'}});},(schema[kind]?.title||'기록')+' 삭제');if(kind==='visits'){try{await api('/api/am/items',{kind:'visitItems',remove:[id]});VI.map.delete(id);}catch{}}closeModal();render();notify('기록을 삭제했습니다.');return true;}
 if(act==='issue-new'){closeModal();issueForm(null,{from:d.from||D.today(),to:d.to,code:d.code});return true;}
 if(act==='issue-edit'){const i=ISS.map.get(d.id);if(i){closeModal();issueForm(i);}return true;}
 if(act==='issue-save'){await issueSave();return true;}
 if(act==='issue-del'){await issueDelete(d.id);return true;}
 if(act==='issue-pick'){document.querySelectorAll('#issue-form [name=codes]').forEach(c=>{c.checked=!!d.region&&(c.dataset.region===d.region||c.checked);});return true;}
 if(act==='note-issue'){const n=A.state.notes.find(x=>x.id===d.id);if(n){closeModal();issueForm(null,{title:(n.title||String(n.body||'').split('\n')[0]).slice(0,80),note:n.body||'',from:n.date,code:n.code,source:'note:'+n.id});}return true;}
 if(act==='visit-item-action'){await visitItemToAction(d.id,d.no);return true;}
 if(act==='span-toggle'){A.moreOpen=!A.moreOpen;render();return true;}
 if(act==='span-apply'){const ds=dashState(),sp={kind:$('#span-kind')?.value||'h1',year:+($('#span-year')?.value||D.today().slice(0,4)),idx:+($('#span-idx')?.value||1)};ds.span=sp;ds.preset='span';A.moreOpen=false;render();return true;}
 if(act==='task-all'){A.taskAll=!A.taskAll;render();return true;}
 if(act==='quick-memo'){quickMemo(d.code);return true;}if(act==='all-menu'){allMenu();return true;}if(act==='menu-go'){closeModal();A.storeDetail=null;nav(d.page);return true;}if(act==='store-tab'){A.storeTab=d.tab;render();window.scrollTo({top:0});return true;}
 if(act==='route-tab'){A.wtab=d.tab;nav(d.page);return true;}
 if(act==='wtab'){A.wtab=d.v;A.schedPreview=null;A.schedEdit=false;render();return true;}
 if(act==='sched-open'){A.wtab='sched';A.schedWeek=D.monday(d.date||D.today());nav('weeks');return true;}
 if(act==='sched-week'){A.schedWeek=D.monday(d.week);A.schedPreview=null;A.schedEdit=false;render();return true;}
 if(act==='sched-edit'){A.schedEdit=true;render();return true;}
 if(act==='sched-cancel'){A.schedEdit=false;A.schedPreview=null;render();return true;}
 if(act==='sched-parse'){const text=$('#sched-paste')?.value||'';if(!text.trim()){notify('시트에서 복사한 내용을 먼저 붙여넣어 주세요.');return true;}const mon=A.schedWeek||D.monday(D.today());const pv=pasteToWeek(text,mon);if(!pv.length){notify('붙여넣은 내용에서 일정을 찾지 못했습니다.');return true;}if(pv.monday!==mon){A.schedWeek=pv.monday;notify('붙여넣은 날짜에 맞춰 '+md(pv.monday)+' 주로 이동했습니다.');}A.schedPreview=pv;render();return true;}
 if(act==='sched-alias'){const sel=$('#unk-'+d.i);if(!sel?.value){notify('지정할 매장을 골라 주세요.');return true;}const tok=sel.dataset.token;await saveAlias(tok,sel.value);if(A.schedPreview){const keep={warn:A.schedPreview.warn,monday:A.schedPreview.monday};const vals=[...document.querySelectorAll('.sched-text')].map(x=>x.value);A.schedPreview=Object.assign(A.schedPreview.map((day,i)=>({date:day.date,raw:day.raw,...parseSchedCell(vals[i]??schedText(day))})),keep);}render();notify(sel.value==='-'?'\''+tok+'\'은(는) 매장이 아닌 일정으로 기억합니다.':'\''+tok+'\' → '+storeName(sel.value)+'(으)로 기억합니다.');return true;}
 if(act==='sched-save'){const days=schedEditorDays();await saveWeekSchedule(days);A.schedPreview=null;A.schedEdit=false;render();notify(md(days[0].date)+' 주 라운딩 일정을 저장했습니다.');return true;}
 return false;}
function amChange(el){if(el.closest&&el.closest('#ev-form')){if(el.name==='monthOnly'){evMonthToggle();return true;}if(el.name==='venue'){const b=$('#ev-venue-brief');if(b)b.innerHTML=venueBrief(el.value,A.evForm?.id);const v=EV.venue.get(el.value),c=$('#ev-form [name=code]');if(v?.code&&c&&!c.value)c.value=v.code;return true;}if(el.id==='ev-photo'){evPhotoAdd(el.files).catch(e=>notify(e.message)).finally(()=>{el.value='';});return true;}}if(el.id==='ev-year'){A.evYear=+el.value;render();return true;}if(el.id==='visit-xlsx'){readVisitFile(el.files?.[0]);return true;}if(el.id==='span-kind'){const ds=dashState();ds.span={...(ds.span||defaultSpan()),kind:el.value};render();return true;}if(el.id==='span-year'||el.id==='span-idx'){const ds=dashState();ds.span={...(ds.span||defaultSpan()),[el.id==='span-year'?'year':'idx']:+el.value};return true;}if(el.id==='sched-week'){if(D.validDate(el.value)){A.schedWeek=D.monday(el.value);A.schedPreview=null;A.schedEdit=false;}render();return true;}return false;}
function amInput(el){if(el.classList?.contains('sched-text')){const i=+el.dataset.i,p=parseSchedCell(el.value),row=el.closest('td')?.querySelector('.sch-items');if(row)row.innerHTML=p.entries.length?p.entries.map(e=>chipHTML(e)).join('')+(p.time?'<span class="sch-time">'+esc(p.time)+'</span>':''):'<span class="sch-none">일정 없음</span>';return true;}return false;}

// ===== 입점이력 엑셀: 항목별 O·X 읽기, 반복 미흡 분석, 개선과제 전환 =====
// 원본 파일은 저장하지 않는다. 항목·점수 요약만 cluster_am_items(kind visitItems, id = 입점 기록 id)에 둔다.
const VI={map:new Map(),loaded:'',busy:false};
function wantVisitItems(from){if(VI.loaded&&VI.loaded<=from)return true;if(!VI.busy){VI.busy=true;api('/api/am/items?kind=visitItems&from='+from+'&to='+D.plus(D.today(),370)).then(b=>{for(const it of b.items)VI.map.set(it.id,it);VI.loaded=from;}).catch(e=>{notify(e.message);VI.loaded=from;}).finally(()=>{VI.busy=false;render();});}return false;}
const itemKey=x=>String(x.text||'').replace(/[\s()※→·,.]/g,'').slice(0,60);
function visitItemsOf(v){return VI.map.get(v.id)||null;}
function visitFormExtras(row){const form=$('#record-form');if(!form)return;const box=document.createElement('div');box.className='visit-import';box.innerHTML='<div class="vi-head"><div><h3>본사 입점이력 엑셀 읽기</h3><p class="meta">입점일·시간·등급·총점·32개 항목 O·X·FB를 채웁니다. 원본 파일은 저장하지 않고 요약만 남깁니다.</p></div><label class="file-btn">엑셀 선택<input id="visit-xlsx" type="file" accept=".xlsx,.xls,.xlsb"></label></div><div id="visit-parse" aria-live="polite">'+(VI.map.get(row.id)?visitParseSummary(VI.map.get(row.id),true):'')+'</div>';form.prepend(box);}
function visitParseSummary(p,saved){const xs=(p.items||[]).filter(x=>x.ox==='X'),flags=(p.items||[]).filter(x=>x.flags?.length);
 const rule=p.gradeRule?'등급 조건: '+p.gradeRule.thresholds[0]+'점↑ A(필수 '+p.gradeRule.a.length+'개 중 X 있으면 B) · '+p.gradeRule.thresholds[1]+'점↑ B(필수 '+p.gradeRule.b.length+'개 중 X 있으면 C) · '+p.gradeRule.thresholds[2]+'점↑ C · '+p.gradeRule.thresholds[3]+'점↑ D':'';
 return '<div class="vi-sum">'+(p.sample?'<span class="tag warn">샘플</span>':'')+(p.form?'<span class="tag">'+p.form+' 양식'+(p.evaluator?' · '+esc(p.evaluator):'')+'</span>':'')+'<span class="tag">'+(saved?'저장된 항목':'읽은 항목')+' '+(p.items||[]).length+'개</span><span class="tag">O '+((p.items||[]).length-xs.length)+' · X '+xs.length+'</span><span class="tag">원본 총점 '+(p.total??'—')+'점 · 등급 '+esc(p.grade||'—')+'</span>'+(p.total!=null&&p.recalc!==p.total?'<span class="tag bad">재계산 '+p.recalc+'점</span>':'')+'</div>'+
 (p.warnings||[]).map(w=>'<p class="vi-warn">'+esc(w)+'</p>').join('')+(rule?'<p class="meta">'+esc(rule)+' <small>(이 양식 원본 수식 기준)</small></p>':'')+(p.due?'<p class="meta">FB 완료기한 '+esc(p.due)+(p.dueAssumed?' (본사 기본 입점일 +D2)':' (양식 기준 입점일 +D'+p.dueDays+')')+'</p>':'')+(flags.length?'':'')+(xs.length?'<p class="meta">X 항목: '+xs.map(x=>esc(x.sub||x.cat)+' · '+esc(x.text.slice(0,24))).join(' / ')+'</p>':'');}
async function readVisitFile(file){const out=$('#visit-parse');if(!file||!A.form)return;out.innerHTML='<p class="meta">읽는 중…</p>';
 try{const p=await parseFile(file,{codes:activeStores().map(s=>s.code)});if(p.type!=='visit')throw Error('입점이력 양식이 아닙니다. 본사 입점이력 엑셀을 선택해 주세요.');
  const f=$('#record-form'),set=(k,v)=>{const el=f.querySelector('[name="'+k+'"]');if(el&&v!==undefined&&v!==null&&v!=='')el.value=v;};
  const known=A.stores.some(s=>s.code===p.code&&s.active!==false);if(known)set('code',p.code);
  const role=p.form==='CL'?'CL':p.form==='AM'&&p.evaluator?(p.evaluator.replace(/\s/g,'')===OWNER_NAME?OWN_ROLE:'이전 AM'):'';const rs=f.querySelector('[name="evalRole"]');if(rs){rs.value=role;rs.classList.toggle('need',!role);}set('evaluator',p.evaluator||(p.form==='AM'&&!p.evaluator?OWNER_NAME:''));
  set('date',p.date);set('arrival',p.arrival);set('departure',p.departure);set('grade',p.grade);set('score',p.total??p.recalc);set('due',p.due);
  const fb=f.querySelector('[name="feedback"]');if(fb&&!fb.value.trim()&&p.fbs.length)fb.value=p.fbs.map(x=>'· '+x.text).join('\n');
  const {originalBytes,hash,schema,...keep}=p;A.form.visitParsed={...keep,fileName:file.name.slice(0,120),fileHash:hash||''};
  out.innerHTML=visitParseSummary(p,false)+(known?'':'<p class="meta"><b>매장은 채우지 않았습니다.</b> 아래에서 직접 선택해 주세요.</p>')+'<p class="meta">저장하면 기록과 함께 항목 요약이 저장됩니다.</p>';}
 catch(e){A.form.visitParsed=null;out.innerHTML='<p class="vi-warn">'+esc(e.message)+'</p>';}}
async function saveVisitItems(row,p){const data={...p,code:row.code,date:row.date};await api('/api/am/items',{kind:'visitItems',items:[{id:row.id,from:row.date,to:row.date,data}]});VI.map.set(row.id,{...data,id:row.id,from:row.date,to:row.date});}
function visitDetailExtras(r){const body=$('#modal .modal-body');if(!body)return;const box=document.createElement('div');box.className='visit-detail';body.append(box);
 const draw=p=>{if(!p){box.innerHTML='<p class="meta">항목별 O·X가 없습니다. 수정에서 본사 입점이력 엑셀을 읽으면 반복 미흡 분석에 포함됩니다.</p>';return;}
  const acts=A.state.actions||[];const own=isOwn(r),stat=own?itemStatus(r.code,r.id):null,common=visitRole(r)==='CL'?new Set(commonWithCL(r).map(c=>itemKey(c.x))):new Set();
  let cat='';const rows=p.items.map(x=>{const linked=acts.find(a=>a.sourceVisit===r.id&&a.sourceItem===itemKey(x));const head=x.cat!==cat?(cat=x.cat,'<tr class="vi-cat"><th colspan="4">'+esc(x.cat||'기타')+'</th></tr>'):'';
   return head+'<tr class="'+(x.ox==='X'?'is-x':'')+'"><td>'+esc(x.sub||'')+'</td><td>'+esc(x.text)+(x.flags?.length?'<small class="vi-flag">'+esc(x.flags.join(' · '))+'</small>':'')+(()=>{const e=stat?.map.get(itemKey(x));return e&&e.st!=='정상'?' <span class="tag '+ST_TONE[e.st]+'">'+e.st+(e.streak>1?' '+e.streak+'회':'')+'</span>':'';})()+(common.has(itemKey(x))?' <span class="tag bad">AM·CL 공통</span>':'')+'</td><td class="ox">'+(x.ox||'—')+'<small>'+(x.score??'—')+'/'+(x.pts??'—')+'</small></td><td>'+(x.ox==='X'?(linked?button('과제 보기','detail',{kind:'actions',id:linked.id},'mini'):button('개선과제로','visit-item-action',{id:r.id,no:x.no},'mini')):'')+'</td></tr>';}).join('');
  const tr=own?ownTrend(r.code):null,i=tr?tr.list.findIndex(v=>v.id===r.id):-1,pv=i>0?tr.list[i-1]:null;
  box.innerHTML='<div class="vi-role">'+roleTag(r)+(r.evaluator?'<span>평가자 '+esc(r.evaluator)+'</span>':'')+(own?(pv?'<span>본인 전회('+esc(pv.date)+') 대비 '+(D.finite(r.score)&&D.finite(pv.score)?((r.score-pv.score>0?'+':'')+n(r.score-pv.score)+'점'):'—')+(r.grade&&pv.grade&&r.grade!==pv.grade?' · 등급 '+esc(pv.grade)+' → '+esc(r.grade):'')+'</span>':'<span class="muted">본인 첫 평가</span>'):'<span class="muted">참고 자료 · 본인 점수 추이·미비 분석에 포함하지 않음</span>')+'</div><h3>평가 항목 '+p.items.length+'개</h3>'+visitParseSummary(p,true)+'<div class="table-wrap"><table class="vi-table"><thead><tr><th>구분</th><th>항목</th><th>O·X</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
   (p.fbs?.length&&!String(r.feedback||'').includes(p.fbs[0].text)?'<h3>FB '+p.fbs.length+'건'+(p.due?' · 완료기한 '+esc(p.due):'')+'</h3><ul class="vi-fb">'+p.fbs.map(f=>'<li>'+esc(f.text)+(f.done?' <span class="tag good">실시</span>':'')+'</li>').join('')+'</ul>':'')+
   (p.note?'<details class="vi-note"><summary>개선점 원문 보기</summary><p class="desc">'+esc(p.note)+'</p></details>':'');};
 const got=VI.map.get(r.id);if(got){draw(got);return;}box.innerHTML='<p class="meta">항목을 불러오는 중…</p>';api('/api/am/items?kind=visitItems&from='+r.date+'&to='+r.date).then(b=>{for(const it of b.items)VI.map.set(it.id,it);draw(VI.map.get(r.id));}).catch(e=>{box.innerHTML='<p class="vi-warn">'+esc(e.message)+'</p>';});}
const CAT_TO_ACTION={'근무 기본':'인력·조직','매장':'상품 운영','후방':'기타'};
async function visitItemToAction(id,no){const v=(A.state.visits||[]).find(x=>x.id===id),p=VI.map.get(id),x=p?.items.find(i=>i.no===+no);if(!v||!x)return;const key=itemKey(x);
 const repeated=repeatInfo(v.code).has(key);closeModal();await editRecord('actions',undefined,v.code);const f=$('#record-form'),set=(k,val)=>{const el=f?.querySelector('[name="'+k+'"]');if(el)el.value=val;};
 set('title',(x.sub?x.sub+' · ':'')+x.text.slice(0,40));set('category',CAT_TO_ACTION[x.cat]||'기타');set('found',v.date);set('start',D.today());set('problem',v.date+' 입점이력 X 항목'+(repeated?' (반복 미비)':'')+'\n'+x.cat+' > '+x.sub+' > '+x.text);set('priority',repeated?'상':'중');set('due',D.plus(D.today(),14));
 A.form.row.sourceVisit=id;A.form.row.sourceItem=key;}
// ===== 입점 평가 구분과 미비 상태 (최종 개선안 8) =====
// 성과·추이·미비 분석은 'AM 본인' 평가만 쓴다. CL·이전 AM 평가는 참고용으로 따로 보여주고 점수를 섞거나 평균하지 않는다.
const OWN_ROLE='AM 본인',OWNER_NAME='추장헌',EVAL_ROLES=['AM 본인','CL','이전 AM','평가자 미확인'],UNK_ROLE='평가자 미확인';
// 2026-12-14 최종 통합: 평가 구분은 AM이 지정한 값만 쓴다. 양식·날짜로 추정하지 않고, 근거가 없으면 '평가자 미확인'(본인 추이에서 제외).
function visitRole(v){if(EVAL_ROLES.includes(v?.evalRole))return v.evalRole;return UNK_ROLE;}
const isOwn=v=>visitRole(v)===OWN_ROLE;
function ownVisits(code,withItems){return (A.state?.visits||[]).filter(v=>v.code===code&&v.date&&isOwn(v)&&(!withItems||VI.map.get(v.id))).sort((a,b)=>a.date.localeCompare(b.date)||String(a.updatedAt||'').localeCompare(String(b.updatedAt||'')));}
// 항목 상태(본인 평가의 시간순): 연속 X=반복, X→O=개선, 개선 뒤 다시 X=재발, 첫 X=신규, 빈칸=미점검(정상으로 보지 않음)
const ST_TONE={반복:'bad',재발:'bad',신규:'warn',개선:'good',미점검:'warn',정상:''};
function itemStatus(code,uptoId){const vs=ownVisits(code,true);const end=uptoId?vs.findIndex(v=>v.id===uptoId):vs.length-1;if(end<0)return null;const seq=new Map();
 for(let i=0;i<=end;i++)for(const x of VI.map.get(vs[i].id).items||[]){const k=itemKey(x);const e=seq.get(k)||{list:[]};e.x=x;e.list.push({ox:x.ox||'',id:vs[i].id});seq.set(k,e);}
 const map=new Map(),curId=vs[end].id;
 for(const [k,{x,list}] of seq){const cur=list.at(-1);if(cur.id!==curId)continue;const before=list.slice(0,-1).filter(e=>e.ox),prev=before.at(-1)?.ox;let st,streak=0;
  if(!cur.ox)st='미점검';else if(cur.ox==='X'){st=prev==='X'?'반복':before.some(e=>e.ox==='X')?'재발':'신규';for(let i=list.length-1;i>=0&&list[i].ox==='X';i--)streak++;}else st=prev==='X'?'개선':'정상';
  map.set(k,{x,st,streak});}
 return {visit:vs[end],prev:vs[end-1]||null,map};}
// 개선 우선 판단용: 현재(본인 최근 입점) 반복·재발 항목
function repeatInfo(code){const r=itemStatus(code);return new Set(r?[...r.map].filter(([k,e])=>e.st==='반복'||e.st==='재발').map(([k])=>k):[]);}
// 클러스터 공통 미비 TOP5: 매장별로 기간 안 '본인 최근 입점'의 현재 X만 센다(과거 누적 X·같은 매장 반복 방문은 중복 집계 안 함).
function repeatTop(from,to){const m=new Map();let stores=0,sample=false;
 for(const st of activeStores()){const vs=ownVisits(st.code,true).filter(v=>v.date>=from&&v.date<=to);if(!vs.length)continue;stores++;const last=vs.at(-1);if(VI.map.get(last.id).sample)sample=true;const r=itemStatus(st.code,last.id);
  for(const [k,e] of r.map){if(e.x.ox!=='X')continue;const c=m.get(k)||{x:e.x,stores:new Set(),rep:0,last:''};c.stores.add(st.code);if(e.st==='반복'||e.st==='재발')c.rep++;if(last.date>c.last)c.last=last.date;m.set(k,c);}}
 return {visits:stores,stores,sample,top:[...m.values()].map(c=>({...c,n:c.stores.size})).sort((a,b)=>b.n-a.n||b.rep-a.rep||b.last.localeCompare(a.last)).slice(0,5)};}
// 본인 평가 점수 추이: 전회 대비 증감, 등급 변화
function ownTrend(code){const vs=ownVisits(code).filter(v=>D.finite(v.score)||v.grade);const last=vs.at(-1),prev=vs.at(-2);return {last,prev,delta:last&&prev&&D.finite(last.score)&&D.finite(prev.score)?last.score-prev.score:null,gradeChange:last?.grade&&prev?.grade&&last.grade!==prev.grade?prev.grade+' → '+last.grade:'',list:vs};}
// AM·CL 공통 지적: CL 입점의 X 항목 중 같은 시기(전후 60일) 본인 평가에서도 X인 항목
function commonWithCL(clVisit){const cl=VI.map.get(clVisit.id);if(!cl)return [];const own=ownVisits(clVisit.code,true).filter(v=>Math.abs(Date.parse(v.date)-Date.parse(clVisit.date))<=60*864e5);if(!own.length)return [];
 const near=own.sort((a,b)=>Math.abs(Date.parse(a.date)-Date.parse(clVisit.date))-Math.abs(Date.parse(b.date)-Date.parse(clVisit.date)))[0],ox=new Set((VI.map.get(near.id).items||[]).filter(x=>x.ox==='X').map(itemKey));
 return (cl.items||[]).filter(x=>x.ox==='X'&&ox.has(itemKey(x))).map(x=>({x,ownDate:near.date}));}
function roleTag(v){const r=visitRole(v);return '<span class="tag role-'+(r==='CL'?'cl':r===OWN_ROLE?'own':r===UNK_ROLE?'unk':'prev')+'">'+esc(r)+'</span>';}
function storeVisitInsight(code,part){wantVisitItems(D.plus(D.today(),-730));const own=itemStatus(code),tr=ownTrend(code);
 const cl=(A.state.visits||[]).filter(v=>v.code===code&&visitRole(v)==='CL').sort((a,b)=>b.date.localeCompare(a.date))[0];
 let html='<div class="vi-store"><h3>AM 본인 입점 분석</h3>';
 if(tr.last)html+='<p class="vi-trend"><b>'+esc(tr.last.date)+'</b> '+(D.finite(tr.last.score)?n(tr.last.score)+'점':'')+(tr.last.grade?' · '+esc(tr.last.grade)+'등급':'')+(tr.delta!==null?' <span class="'+(tr.delta>0?'good':tr.delta<0?'bad':'muted')+'">전회 대비 '+(tr.delta>0?'+':'')+n(tr.delta)+'점</span>':tr.prev?'':' <span class="muted">(첫 본인 평가)</span>')+(tr.gradeChange?' · 등급 '+esc(tr.gradeChange):'')+'</p>';
 if(!own)html+='<p class="meta">'+(tr.last?'항목별 O·X가 있는 본인 입점 기록이 없습니다. 입점 기록 수정에서 본사 입점이력 엑셀을 읽으면 분석됩니다.':'AM 본인 입점 기록이 아직 없습니다.')+'</p>';
 else{const groups=['반복','재발','신규','미점검','개선'].map(st=>[st,[...own.map.values()].filter(e=>e.st===st)]).filter(([,l])=>l.length);
  html+=(groups.length?'<ul class="vi-status">'+groups.map(([st,l])=>'<li><span class="pill '+ST_TONE[st]+'">'+st+(st==='반복'||st==='신규'||st==='재발'?' 미비':st==='개선'?' 완료':'')+' '+l.length+'</span><span>'+l.slice(0,4).map(e=>esc((e.x.sub?e.x.sub+' · ':'')+e.x.text.slice(0,30))+(e.streak>1?' ('+e.streak+'회 연속)':'')).join(' / ')+(l.length>4?' 외 '+(l.length-4):'')+'</span></li>').join('')+'</ul>':'<p class="meta">최근 본인 입점에서 미비 항목이 없습니다.</p>')+button('입점 상세','detail',{kind:'visits',id:own.visit.id},'mini');}
 if(part==='own')return html+'</div>';if(part==='cl')html='<div class="vi-store">'+(cl?'':'<p class="meta">CL 입점 기록이 없습니다.</p>');
 if(cl){const p=VI.map.get(cl.id),common=commonWithCL(cl);html+='<div class="vi-cl"><h3>최근 CL 평가 <small>참고 · 점수 합산 안 함</small></h3><p class="vi-trend"><b>'+esc(cl.date)+'</b> '+(D.finite(cl.score)?n(cl.score)+'점':'')+(cl.grade?' · '+esc(cl.grade)+'등급':'')+(cl.evaluator?' · '+esc(cl.evaluator):'')+'</p>'+(common.length?'<p class="meta"><b>AM·CL 공통 지적 '+common.length+'</b>: '+common.slice(0,4).map(c=>esc(c.x.text.slice(0,26))).join(' / ')+'</p>':'')+(cl.next?'<p class="meta"><b>다음 입점 시 확인</b>: '+esc(String(cl.next).slice(0,140))+'</p>':'')+(p?.note?'<details class="vi-note"><summary>총평·개선점·수치과제</summary><p class="desc">'+esc(p.note.slice(0,1500))+'</p></details>':'')+button('CL 상세','detail',{kind:'visits',id:cl.id},'mini')+'</div>';}
 return html+'</div>';}

// ===== 영업 이슈 (AM 전용, SALES HUB 비노출) =====
// kind 'issue': {title,cat,impact,codes[],note}; from/to = 영향 기간. 전년 같은 기간 이슈를 함께 보여 전년비 해석을 돕는다.
const ISS={map:new Map(),loaded:[],busy:false};
const ISSUE_CATS=['날씨','행사·프로모션','유통사 일정','상권·경쟁','시설·공사','인력','상품·재고','기타'];
const ISSUE_IMPACT={up:['매출 ↑','good'],down:['매출 ↓','bad'],unknown:['영향 확인 필요','warn']};
const yearBack=d=>{const y=+d.slice(0,4)-1,md2=d.slice(5);return y+'-'+(md2==='02-29'?'02-28':md2);};
function wantIssues(from,to){if(ISS.loaded.some(([f,t])=>f<=from&&t>=to))return true;if(!ISS.busy){ISS.busy=true;api('/api/am/items?kind=issue&from='+from+'&to='+to).then(b=>{for(const it of b.items)ISS.map.set(it.id,it);ISS.loaded.push([from,to]);}).catch(e=>{notify(e.message);ISS.loaded.push([from,to]);}).finally(()=>{ISS.busy=false;render();});}return false;}
function issuesIn(from,to,code){return [...ISS.map.values()].filter(i=>(i.to||i.from)>=from&&i.from<=to&&(!code||!i.codes?.length||i.codes.includes(code))).sort((a,b)=>a.from.localeCompare(b.from));}
function issueScope(i){const c=i.codes||[];if(!c.length||c.length>=activeStores().length)return '전체 매장';if(c.length<=2)return c.map(storeName).join(', ');return storeName(c[0])+' 외 '+(c.length-1);}
function issueRow(i,prior){const [lab,tone]=ISSUE_IMPACT[i.impact]||ISSUE_IMPACT.unknown;return '<li class="iss-row"><span class="iss-date">'+esc(i.from.slice(prior?0:5).replace(/-/g,'/'))+(i.to&&i.to!==i.from?'~'+esc(i.to.slice(5).replace('-','/')):'')+'</span><span class="pill '+tone+'">'+lab+'</span><span class="iss-main"><b>'+esc(i.title)+'</b><small>'+esc(i.cat||'기타')+' · '+esc(issueScope(i))+'</small></span>'+button('수정','issue-edit',{id:i.id},'mini')+'</li>';}
function issueStrip(r){const pf=yearBack(r.from),pt=yearBack(r.to);const ready=wantIssues(pf,r.to);const cur=issuesIn(r.from,r.to),prior=issuesIn(pf,pt);
 const open=A.issueOpen??(cur.length+prior.length>0&&cur.length+prior.length<=4);
 return '<details class="iss-strip"'+(open?' open':'')+' data-act-toggle="issue"><summary><span><b>영업 이슈</b> 이 기간 '+cur.length+'건 · 전년 같은 기간 '+prior.length+'건'+(ready?'':' · 불러오는 중')+'</span>'+button('이슈 등록','issue-new',{from:r.from,to:r.to},'mini')+'</summary>'+
  '<div class="iss-cols"><div><h3>금년</h3>'+(cur.length?'<ul>'+cur.map(i=>issueRow(i,false)).join('')+'</ul>':'<p class="meta">등록된 이슈가 없습니다.</p>')+'</div><div><h3>전년 같은 기간 <small>'+esc(pf.slice(5).replace('-','/'))+'~'+esc(pt.slice(5).replace('-','/'))+'</small></h3>'+(prior.length?'<ul>'+prior.map(i=>issueRow(i,true)).join('')+'</ul>':'<p class="meta">전년 이슈 기록이 없습니다. 전년비 해석에 필요한 일은 지난 날짜로도 등록할 수 있습니다.</p>')+'</div></div><p class="meta">AM만 보는 기록입니다. SALES HUB에는 보이지 않습니다.</p></details>';}
function issueMark(code,r){const n=issuesIn(r.from,r.to,code).filter(i=>i.codes?.length&&i.codes.length<activeStores().length).length;return n?'<span class="iss-dot" title="이 기간 매장 이슈 '+n+'건">이슈 '+n+'</span>':'';}
function issueForm(i,seed={}){const x=i||{id:'is-'+crypto.randomUUID().slice(0,18),title:seed.title||'',cat:'기타',impact:'unknown',codes:seed.code&&seed.code!=='ALL'?[seed.code]:[],from:seed.from||D.today(),to:seed.to&&seed.to!==seed.from?'':'',note:seed.note||'',source:seed.source||''};A.issueForm=x;
 const stores=activeStores(),regions=[...new Set(stores.map(s=>s.region))];
 modal(i?'영업 이슈 수정':'영업 이슈 등록','<div id="issue-form" class="form-grid">'+
  '<label class="full">이슈 제목<input name="title" required maxlength="80" value="'+esc(x.title)+'" placeholder="예: 롯데 동래 정기세일, 주말 폭우"></label>'+
  '<label>구분<select name="cat">'+ISSUE_CATS.map(c=>option(c,c,x.cat)).join('')+'</select></label>'+
  '<label>매출 영향<select name="impact">'+Object.entries(ISSUE_IMPACT).map(([k,[l]])=>option(k,l,x.impact)).join('')+'</select></label>'+
  '<label>시작일<input type="date" name="from" required value="'+esc(x.from)+'"></label><label>종료일 · 하루면 비워 두기<input type="date" name="to" value="'+esc(x.to&&x.to!==x.from?x.to:'')+'"></label>'+
  '<fieldset class="full iss-stores"><legend>영향 매장 <small>아무것도 고르지 않으면 전체 매장</small></legend><div class="buttons">'+regions.map(rg=>'<button type="button" class="mini" data-act="issue-pick" data-region="'+esc(rg)+'">'+esc(rg)+' 전체</button>').join('')+'<button type="button" class="mini" data-act="issue-pick" data-region="">선택 해제</button></div><div class="iss-checks">'+stores.map(s=>'<label class="check"><input type="checkbox" name="codes" value="'+s.code+'" data-region="'+esc(s.region)+'"'+(x.codes?.includes(s.code)?' checked':'')+'>'+esc(s.name)+'</label>').join('')+'</div></fieldset>'+
  '<label class="full">내용 · 근거<textarea name="note" maxlength="2000">'+esc(x.note||'')+'</textarea></label></div><p class="meta">AM만 보는 기록이며 SALES HUB에는 보이지 않습니다. 유통사 협의 내용도 여기에만 남습니다.</p>',
  (i?button('삭제','issue-del',{id:x.id},'danger'):'')+button('취소','close')+'<button type="button" class="primary" data-act="issue-save">저장</button>');}
async function issueSave(){const f=$('#issue-form'),g=k=>f.querySelector('[name='+k+']').value.trim(),x=A.issueForm;const title=g('title'),from=g('from'),to=g('to')||from;
 if(!title)throw Error('이슈 제목을 입력해 주세요.');if(!D.validDate(from)||!D.validDate(to))throw Error('날짜를 확인해 주세요.');if(to<from)throw Error('종료일이 시작일보다 빠릅니다.');
 const codes=[...f.querySelectorAll('[name=codes]:checked')].map(c=>c.value);const data={title,cat:g('cat'),impact:g('impact'),codes:codes.length===activeStores().length?[]:codes,note:g('note'),source:x.source||''};
 await api('/api/am/items',{kind:'issue',items:[{id:x.id,from,to,data}]});ISS.map.set(x.id,{...data,id:x.id,from,to});A.issueForm=null;closeModal();render();notify('영업 이슈를 저장했습니다.');}
async function issueDelete(id){await api('/api/am/items',{kind:'issue',remove:[id]});ISS.map.delete(id);closeModal();render();notify('영업 이슈를 삭제했습니다.');}
function storeIssues(code){const t=D.today(),from=D.plus(t,-365);const ready=wantIssues(yearBack(from),t);const list=issuesIn(yearBack(from),t,code).reverse();
 return '<section class="panel"><div class="panel-head"><h2>영업 이슈 이력</h2>'+button('이슈 등록','issue-new',{code},'mini')+'</div>'+(list.length?'<ul class="iss-list">'+list.slice(0,20).map(i=>issueRow(i,true)).join('')+'</ul>':'<p class="meta">'+(ready?'최근 2년 안에 등록된 이슈가 없습니다.':'불러오는 중…')+'</p>')+'</section>';}
document.addEventListener('toggle',e=>{if(e.target.classList?.contains('iss-strip'))A.issueOpen=e.target.open;},true);

// ===== 행사 관리 (AM 전용) =====
// event: {title,venue,code,status,amount,salesState(미확인|추정|확정),inStore,target,checks{},note}, from/to = 행사 기간
// venue: {name,place,code,area,note} · talk: {venue,summary,next,nextDate}
// 매출은 상태를 함께 보여 준다. inStore=true(이미 매장 실적에 포함)는 매장 실적에 다시 더하지 않는다.
// ===== 행사 관리 v2 (최종 개선안 3·6): 행사 현황 · 행사 일정 · 행사 이력 · 행사장 특성 =====
// 저장 위치는 그대로 am_items(kind event/venue/talk). 옛 기록(상태 '종료', 매출 상태 확정/추정)은 읽을 때 새 기준으로 바꿔 보인다.
const EV={venue:new Map(),talk:new Map(),event:new Map(),loaded:new Set(),busy:new Set()};
const EV_STATUS=['미협의','협의 중','확정','진행 중','완료','취소','미확보'];
const EV_SECURED=new Set(['확정','진행 중','완료']);
const EV_BASIS=['행사 전용 POS 실측','몰 확인 금액','점장 별도 집계','품번 추정','미확인'];
const EV_CHECKS=[[90,'D-90','전년 행사 이력·사전 확인'],[60,'D-60','협의 진행 여부 확인'],[30,'D-30','미확보 매장 집중 관리'],[14,'D-14','최종 진행 여부 확인']];
const EV_FIX=['몰 제공','외부 업체 대여','혼합','기타'];
function wantEv(){let ready=true;for(const k of ['venue','talk','event']){if(EV.loaded.has(k))continue;ready=false;if(EV.busy.has(k))continue;EV.busy.add(k);
 api('/api/am/items?kind='+k).then(b=>{EV[k].clear();for(const it of b.items)EV[k].set(it.id,it);EV.loaded.add(k);}).catch(e=>{notify(e.message);EV.loaded.add(k);}).finally(()=>{EV.busy.delete(k);render();});}return ready;}
const evDays=(f,t)=>Math.round((Date.parse(t)-Date.parse(f))/864e5)+1;
const evWeekend=(f,t)=>D.between(f,t).filter(d=>['토','일'].includes(D.weekday(d))).length;
const venueName=id=>EV.venue.get(id)?.name||'행사장 미지정';
const evEnd=e=>e.to||e.from;
// 상태: 옛 '종료'는 '완료'. 확정인데 기간 중이면 '진행 중', 끝났으면 '완료'로 본다(저장값은 그대로).
function evStatus(e){let s=e.status==='종료'?'완료':(e.status||'협의 중');const t=D.today();if(!e.monthOnly&&(s==='확정'||s==='진행 중')){if(e.from<=t&&evEnd(e)>=t)s='진행 중';else if(evEnd(e)<t)s='완료';}return s;}
const evLive=e=>!['취소','미확보'].includes(evStatus(e));
const evSecured=e=>EV_SECURED.has(evStatus(e));
// 매출 근거: 옛 '추정'은 품번 추정, 옛 '확정'은 근거 미기재 확정으로 표시한다. 미확인은 0원으로 더하지 않는다.
function evBasis(e){if(e.salesBasis)return e.salesBasis;if(e.salesState==='추정')return '품번 추정';if(e.salesState==='확정')return '확정(근거 미기재)';return '미확인';}
const evEstimate=e=>evBasis(e)==='품번 추정';
const evKnown=e=>evBasis(e)!=='미확인'&&D.finite(e.amount);
// 행사 매출 합계: 행사를 나누지 않는다. 시작일이 기간 안인 행사만 한 번 센다(월·연도 걸침 중복 방지).
function evSales(list,from,to){const o={known:0,est:0,unknown:0,inStore:0,extra:0,n:0,cross:0};
 for(const e of list){if(!evLive(e)||e.from<from||e.from>to)continue;o.n++;if(evEnd(e)>to)o.cross++;if(!evKnown(e)){if(evStatus(e)==='완료')o.unknown++;continue;}
  if(evEstimate(e))o.est+=e.amount;else o.known+=e.amount;if(e.inStore)o.inStore+=e.amount;else o.extra+=e.amount;}return o;}
function evPriorOf(e){if(e.priorRef&&e.priorRef!=='none')return EV.event.get(e.priorRef)||null;if(e.priorRef==='none')return null;
 const y=+e.from.slice(0,4)-1;return [...EV.event.values()].filter(p=>p.id!==e.id&&evSecured(p)&&p.venue&&p.venue===e.venue&&+p.from.slice(0,4)===y).sort((a,b)=>Math.abs(Date.parse(yearBack(e.from))-Date.parse(a.from))-Math.abs(Date.parse(yearBack(e.from))-Date.parse(b.from)))[0]||null;}
// 금년 행사 중 이 전년 행사에 대응하는 것: 직접 연결 우선, 연결이 비어 있으면 같은 행사장 ±60일.
function evCounterpart(p,year){const cur=[...EV.event.values()].filter(e=>+e.from.slice(0,4)===year);
 return cur.find(e=>e.priorRef===p.id)||cur.find(e=>!e.priorRef&&p.venue&&e.venue===p.venue&&Math.abs(Date.parse(e.from)-Date.parse(p.from)-365*864e5)<=60*864e5)||null;}
// 재확보율 = 전년 실제 진행(완료) 행사 중 금년 대응 행사가 확정·진행 중·완료인 비율. 협의 중·취소·미확보·미협의는 제외.
function evResecure(year){const prior=[...EV.event.values()].filter(e=>+e.from.slice(0,4)===year-1&&evStatus(e)==='완료');
 const rows=prior.map(p=>({p,c:evCounterpart(p,year)})),got=rows.filter(r=>r.c&&evSecured(r.c));
 const cur=[...EV.event.values()].filter(e=>+e.from.slice(0,4)===year&&evSecured(e)),linked=new Set(rows.filter(r=>r.c).map(r=>r.c.id));
 return {total:prior.length,got:got.length,rate:prior.length?got.length/prior.length:null,rows,
  newGot:cur.filter(e=>e.priorRef==='none').length,unknown:cur.filter(e=>!linked.has(e.id)&&e.priorRef!=='none').length,
  missing:rows.filter(r=>!(r.c&&evSecured(r.c))).sort((a,b)=>a.p.from.localeCompare(b.p.from))};}
// 사전 관리 알림: 미확보 행사(시작 기준)와, 금년 대응 행사가 없는 전년 행사(1년 뒤 같은 시기 기준). 확보되면 사라진다.
function evChecks(){const t=D.today(),out=[],year=+t.slice(0,4);
 const stage=(start)=>{const left=Math.round((Date.parse(start)-Date.parse(t))/864e5);if(left<0||left>90)return null;const c=[...EV_CHECKS].reverse().find(([n])=>left<=n);return c?{n:c[0],lab:c[1],what:c[2],left}:null;};
 for(const e of EV.event.values()){if(evSecured(e)||['취소','완료'].includes(evStatus(e)))continue;const s=stage(e.from);if(!s||e.checks?.[s.n])continue;out.push({e,...s,due:D.plus(e.from,-s.n),dueText:'시작 D-'+s.left,kind:'event'});}
 for(const y of [year-1,year])for(const p of EV.event.values()){if(+p.from.slice(0,4)!==y||evStatus(p)!=='완료')continue;const ann=(+p.from.slice(0,4)+1)+p.from.slice(4);const ann2=ann.endsWith('02-29')?ann.slice(0,8)+'28':ann;
  if(evCounterpart(p,+ann2.slice(0,4)))continue;if(p.checks?.['ann'+ann2.slice(0,4)])continue;const s=stage(ann2);if(!s)continue;
  out.push({e:p,...s,what:'전년 행사 재확보 확인 ('+md(p.from)+' '+p.title+')',due:D.plus(ann2,-s.n),dueText:'1년 뒤 D-'+s.left,kind:'prior',ann:ann2});}
 // 후속 관리: 협의 기록의 차기 확인일
 for(const k of EV.talk.values())if(k.nextDate&&!k.doneAt&&k.nextDate<=D.plus(t,7))out.push({e:k.event?EV.event.get(k.event)||{id:'',title:venueName(k.venue),code:EV.venue.get(k.venue)?.code}:{id:'',title:venueName(k.venue),code:EV.venue.get(k.venue)?.code},lab:'차기 확인',what:(k.next||String(k.summary||'').slice(0,30)),due:k.nextDate,kind:'talk',talk:k});
 return out.sort((a,b)=>a.due.localeCompare(b.due));}
const evStatusPill=e=>{const s=typeof e==='string'?e:evStatus(e);return pill(s,EV_SECURED.has(s)?'good':['취소','미확보'].includes(s)?'bad':s==='완료'?'':'warn');};
const evSalesText=e=>!evKnown(e)?'<span class="muted">미확인</span>':money(e.amount)+' <span class="pill '+(evEstimate(e)?'warn':'good')+'">'+esc(evEstimate(e)?'추정':evBasis(e))+'</span>';
const evPeriod=e=>e.monthOnly?esc(ym(e.from.slice(0,7)))+' <small class="muted">날짜 미정</small>':esc(e.from.slice(5).replace('-','/'))+(e.to&&e.to!==e.from?'~'+esc(e.to.slice(5).replace('-','/')):'')+' <small class="muted">'+evDays(e.from,evEnd(e))+'일</small>';
const evNum=v=>D.finite(v)?n(v):'—';
const evDelta=(a,b,unit='')=>D.finite(a)&&D.finite(b)?'<span class="delta '+(a>b?'up':a<b?'down':'')+'">'+(a>b?'+':a<b?'−':'±')+n(Math.abs(a-b))+unit+'</span>':'';
function evMonths(from,k){const out=[];let m=from;for(let i=0;i<k;i++){out.push(m);m=nextMonthOf(m);}return out;}
function eventsView(){const ready=wantEv(),tab=A.evTab||'status',year=A.evYear||+D.today().slice(0,4);
 const tabs='<div class="tabs week-tabs" role="tablist">'+[['status','행사 현황'],['plan','행사 일정'],['history','행사 이력'],['venues','행사장 특성']].map(([k,l])=>'<button type="button" role="tab" aria-selected="'+(tab===k)+'" class="'+(tab===k?'active':'')+'" data-act="ev-tab" data-tab="'+k+'">'+l+'</button>').join('')+'</div>';
 const years=[...new Set([+D.today().slice(0,4)+1,+D.today().slice(0,4),...[...EV.event.values()].map(e=>+e.from.slice(0,4))])].sort((a,b)=>b-a);
 const yearSel=['status','history'].includes(tab)?'<div class="controls"><label>연도<select id="ev-year">'+years.map(y=>option(String(y),y+'년',String(year))).join('')+'</select></label></div>':'';
 let out=head('EVENTS','행사 관리','점장이 협의하고 AM은 일정 확인·진행 피드백·확대와 결과를 관리합니다. AM만 보는 화면입니다.',button('행사장 등록','ev-venue-new')+button('행사 등록','ev-new',{},'primary'))+tabs+yearSel;
 if(!ready)return out+'<div class="panel">'+loadingBox()+'</div>';
 const from=year+'-01-01',to=year+'-12-31',list=[...EV.event.values()].filter(e=>e.from>=from&&e.from<=to).sort((a,b)=>a.from.localeCompare(b.from));
 if(tab==='status'){const live=list.filter(evLive),s=evSales(list,from,to),rs=evResecure(year),chk=evChecks(),t=D.today();
  const by=st=>list.filter(e=>evStatus(e)===st).length;
  out+='<div class="metric-grid">'+metric(year+'년 행사',live.length+'건','확보(확정·진행·완료) '+live.filter(evSecured).length+' · 협의 중 '+by('협의 중')+' · 미협의 '+by('미협의'),true)
   +metric('전년 행사 재확보율',rs.total?pct(rs.rate):'—',rs.total?(year-1)+'년 진행 '+rs.total+'건 중 '+rs.got+'건 확보':(year-1)+'년 진행 행사 기록 없음')
   +metric('신규 확보',rs.newGot+'건','전년 행사 없음 확인'+(rs.unknown?' · 전년 이력 미확인 '+rs.unknown+'건':''))
   +metric('행사 매출',money(s.known+s.est),'실측·확인 '+money(s.known)+' · 추정 '+money(s.est)+' · 미확인 '+s.unknown+'건')+'</div>';
  if(s.cross)out+='<p class="basis-line">연도를 걸친 행사 '+s.cross+'건은 시작한 해에 한 번만 셉니다. 총매출은 나누지 않습니다.</p>';
  out+='<div class="grid2">'+panel('사전 관리 알림 <small class="muted">D-90 · 60 · 30 · 14 · 차기 확인일</small>',chk.length?'<ul class="tasks">'+chk.map(c=>'<li class="task '+(c.due<t?'late':c.due<=D.plus(t,1)?'soon':'')+'"><button type="button" class="task-main" data-act="'+(c.kind==='talk'?'ev-venue':'ev-open')+'" data-id="'+esc(c.kind==='talk'?c.talk.venue:c.e.id)+'"><span class="dot" aria-hidden="true"></span><span class="task-title">'+esc(c.lab+' · '+c.what)+'</span><span class="task-sub">'+esc((c.kind==='prior'?'전년 ':'')+c.e.title+' · '+(c.e.code?storeName(c.e.code):venueName(c.e.venue)))+'</span></button><span class="task-due">'+(c.dueText||dLabel(c.due))+'</span>'+(c.kind==='talk'?'<button type="button" class="mini" data-act="talk-done" data-id="'+esc(c.talk.id)+'">확인</button>':c.kind==='prior'?button('금년 등록','ev-new',{prior:c.e.id},'mini'):'<button type="button" class="mini" data-act="ev-check" data-id="'+esc(c.e.id)+'" data-n="'+c.n+'">확인</button>')+'</li>').join('')+'</ul>':empty('지금 챙길 사전 관리 항목이 없습니다.'))
   +panel('전년 진행 행사 · 금년 대응',rs.rows.length?'<ul class="imp-list">'+rs.rows.map(r=>'<li><button type="button" class="store-link plain" data-act="ev-open" data-id="'+esc(r.p.id)+'">'+esc(r.p.title)+'</button><span>'+md(r.p.from)+' · '+esc(r.p.code?storeName(r.p.code):venueName(r.p.venue))+' → '+(r.c?evStatusPill(r.c)+' '+esc(r.c.title):'<span class="muted">금년 미등록</span>')+'</span></li>').join('')+'</ul>':empty('비교할 전년 진행 행사가 없습니다. 지난 행사도 이력에 등록할 수 있습니다.'))+'</div>';}
 if(tab==='plan'){const t=D.today(),months=evMonths(t.slice(0,7),3),f=months[0]+'-01',l=monthEnd(months[2]);
  const inMon=(e,m)=>e.from<=monthEnd(m)&&evEnd(e)>=m+'-01';
  const vs=[...EV.venue.values()];const rowsKey=[...activeStores().map(s=>({code:s.code,name:s.name,venues:vs.filter(v=>v.code===s.code)})),{code:'',name:'매장 미지정',venues:vs.filter(v=>!v.code)}];
  const evs=[...EV.event.values()].filter(e=>e.from<=l&&evEnd(e)>=f);
  const cell=(list,m)=>{const x=list.filter(e=>inMon(e,m));return x.length?x.map(e=>'<button type="button" class="ev-chip '+(evSecured(e)?'ok':['취소','미확보'].includes(evStatus(e))?'bad':'wait')+'" data-act="ev-open" data-id="'+esc(e.id)+'"><b>'+esc(e.title)+'</b><small>'+(e.monthOnly?'날짜 미정':(+e.from.slice(5,7))+'/'+(+e.from.slice(8))+(evEnd(e)!==e.from?'~'+(+evEnd(e).slice(5,7))+'/'+(+evEnd(e).slice(8)):''))+' · '+esc(evStatus(e))+'</small></button>').join(''):'<span class="muted">—</span>';};
  const body=rowsKey.map(r=>{const mine=evs.filter(e=>e.code===r.code||(!e.code&&r.venues.some(v=>v.id===e.venue)&&!r.code));if(!r.venues.length&&!mine.length)return '';
   return '<tr><th scope="row">'+esc(r.name)+(r.venues.length?'<span class="sub">행사장 '+r.venues.length+'곳</span>':'')+'</th>'+months.map(m=>'<td>'+cell(mine,m)+'</td>').join('')+'</tr>';}).join('');
  out+=panel('향후 3개월 · '+months.map(m=>ym(m)).join(' / '),body?'<div class="table-wrap"><table class="ev-grid"><thead><tr><th>매장</th>'+months.map(m=>'<th>'+ym(m)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div><p class="meta">초록 = 확보(확정·진행 중) · 노랑 = 미협의·협의 중 · 빨강 = 취소·미확보. 날짜가 정해지지 않은 행사는 예정 월에 표시합니다. 월을 걸친 행사는 양쪽 달에 모두 보입니다.</p>':empty('행사장이나 행사를 등록하면 매장별 3개월 일정이 보입니다.'));
  const up=[...EV.event.values()].filter(e=>evEnd(e)>=t&&evLive(e)).sort((a,b)=>a.from.localeCompare(b.from));
  out+=panel('다가오는 행사 · '+up.length+'건',up.length?table(['기간','행사','행사장','운영 매장','상태','시작','사전 관리'],up.map(e=>{const c=evChecks().find(x=>x.kind==='event'&&x.e.id===e.id);return {cells:[evPeriod(e),'<button type="button" class="store-link plain" data-act="ev-open" data-id="'+esc(e.id)+'">'+esc(e.title)+'</button>',esc(venueName(e.venue)),esc(e.code?storeName(e.code):'—'),evStatusPill(e),e.from<=t?'<b>진행 중</b>':dLabel(e.from),c?esc(c.lab+' '+c.what):evSecured(e)?'<span class="muted">확보됨</span>':'—']};})):empty('남은 행사 일정이 없습니다.'));}
 if(tab==='history'){const t=D.today(),past=list.filter(e=>evEnd(e)<t||evStatus(e)==='완료').reverse(),s=evSales(past,from,to);
  out+=panel('지난 행사 · '+past.length+'건',past.length?'<p class="basis-line">실측·확인 <b>'+money(s.known)+'</b> · 추정 <b>'+money(s.est)+'</b> · 미확인 '+s.unknown+'건 · 매장 실적 외 별도 <b>'+money(s.extra)+'</b></p>'+table(['기간','행사','운영 매장','상태','행사 매출','매장 실적','매대·행거','전년 비교 행사','전년 대비'],past.map(e=>{const p=evPriorOf(e);return {cells:[evPeriod(e),'<button type="button" class="store-link plain" data-act="ev-open" data-id="'+esc(e.id)+'">'+esc(e.title)+'</button>',esc(e.code?storeName(e.code):'—'),evStatusPill(e),evSalesText(e),e.inStore?'포함':'<b>별도</b>',evNum(e.res?.tables??e.tables)+' · '+evNum(e.res?.hangers??e.hangers),p?esc(p.title)+'<span class="sub">'+md(p.from)+'</span>':e.priorRef==='none'?'<span class="muted">전년 없음</span>':'<span class="muted">미확인</span>',p&&evKnown(p)&&evKnown(e)?pct(e.amount/p.amount):'—']};}),['','','','','num','','num','','num']):empty(year+'년 지난 행사 기록이 없습니다.'));}
 if(tab==='venues'){const vs=[...EV.venue.values()].sort((a,b)=>(storeName(a.code)||'').localeCompare(storeName(b.code)||'','ko')||a.name.localeCompare(b.name,'ko'));
  out+=panel('행사장 · '+vs.length+'곳',vs.length?table(['행사장','매장','위치·동선','집기 조달','매대(통상/최대)','행거(통상/최대)','최근 행사','최종 확인일'],vs.map(v=>{const evs=[...EV.event.values()].filter(e=>e.venue===v.id&&evLive(e)).sort((a,b)=>b.from.localeCompare(a.from));
   return {cells:['<button type="button" class="store-link plain" data-act="ev-venue" data-id="'+esc(v.id)+'">'+esc(v.name)+'</button>',esc(v.code?storeName(v.code):'—'),esc(String(v.flow||v.place||'—').slice(0,40)),esc(v.fixtureSource||'—'),evNum(v.tablesNormal)+' / '+evNum(v.tablesMax),evNum(v.hangersNormal)+' / '+evNum(v.hangersMax),evs[0]?md(evs[0].from):'—',v.checkedAt?md(v.checkedAt):'<span class="muted">미확인</span>']};}),['','','','','num','num','','']):empty('등록된 행사장이 없습니다. 같은 매장에 행사장이 여러 곳이면 각각 등록합니다.'),button('행사장 등록','ev-venue-new',{},'mini'));}
 return out;}
const evOpts=(list,sel,blank)=>(blank!==undefined?option('',blank,sel||''):'')+list.map(([v,l])=>option(v,l,sel)).join('');
const numIn=(name,label,v,unit='')=>'<label>'+label+'<input type="number" name="'+name+'" min="0" step="1" inputmode="numeric" value="'+(v??'')+'"'+(unit?' aria-label="'+label+' ('+unit+')"':'')+'></label>';
const txtIn=(name,label,v,full,ph='')=>'<label'+(full?' class="full"':'')+'>'+label+'<textarea name="'+name+'" rows="2" maxlength="1000" placeholder="'+esc(ph)+'">'+esc(v||'')+'</textarea></label>';
// 행사장 고정 특성과 과거 운영 이력 요약 (행사 등록 화면에 함께 보인다)
function venueBrief(id,exclude){const v=EV.venue.get(id);if(!v)return '<p class="meta">행사장을 고르면 고정 특성과 지난 행사가 여기에 보입니다.</p>';
 const evs=[...EV.event.values()].filter(e=>e.venue===id&&e.id!==exclude).sort((a,b)=>b.from.localeCompare(a.from)).slice(0,4);
 const facts=[['위치·동선',v.flow||v.place],['주요 고객',v.customers],['가능 시기',v.season],['협의 방법',v.negotiation],['집기',[v.fixtureSource,D.finite(v.tablesNormal)?'매대 '+v.tablesNormal+(D.finite(v.tablesMax)?'~'+v.tablesMax:''):'',D.finite(v.hangersNormal)?'행거 '+v.hangersNormal+(D.finite(v.hangersMax)?'~'+v.hangersMax:''):''].filter(Boolean).join(' · ')],['비용',[D.finite(v.fixtureFee)?'집기 '+won(v.fixtureFee):'',D.finite(v.venueFee)?'사용료 '+won(v.venueFee):'',D.finite(v.transportFee)?'운반 '+won(v.transportFee):''].filter(Boolean).join(' · ')],['차기 확인사항',v.preCheck],['제한사항',v.limits]].filter(([,x])=>x);
 return '<div class="vn-brief"><h3>'+esc(v.name)+(v.checkedAt?' <small class="muted">최종 확인 '+md(v.checkedAt)+'</small>':'')+'</h3>'+(facts.length?'<dl class="vn-facts">'+facts.map(([k,x])=>'<div><dt>'+k+'</dt><dd>'+esc(String(x))+'</dd></div>').join('')+'</dl>':'<p class="meta">고정 특성이 아직 비어 있습니다.</p>')+(evs.length?'<p class="vn-past"><b>지난 행사</b> '+evs.map(e=>esc(e.from.replace(/-/g,'.')+' '+e.title)+' · '+(evKnown(e)?money(e.amount):'매출 미확인')).join(' / ')+'</p>':'')+'</div>';}
function eventForm(e,seed={}){const pr=seed.prior?EV.event.get(seed.prior):null;
 const x=e?{...e,status:e.status==='종료'?'완료':e.status,salesBasis:evBasis(e).startsWith('확정(')?'':e.salesBasis||evBasis(e)}:{id:'ev-'+crypto.randomUUID().slice(0,18),title:pr?pr.title:'',venue:seed.venue||pr?.venue||'',code:EV.venue.get(seed.venue||pr?.venue)?.code||pr?.code||'',from:pr?(+pr.from.slice(0,4)+1)+pr.from.slice(4,7)+'-01':D.today(),to:'',monthOnly:!!pr,status:'미협의',amount:null,salesBasis:'미확인',inStore:true,checks:{},note:'',priorRef:pr?pr.id:'',res:{}};
 A.evForm=x;const r=x.res||{};const venues=[...EV.venue.values()].sort((a,b)=>a.name.localeCompare(b.name,'ko')).map(v=>[v.id,v.name+(v.code?' · '+storeName(v.code):'')]);
 const y=+x.from.slice(0,4)-1,priors=[...EV.event.values()].filter(p=>p.id!==x.id&&+p.from.slice(0,4)===y).sort((a,b)=>a.from.localeCompare(b.from)).map(p=>[p.id,p.from.replace(/-/g,'.')+' '+p.title+' · '+(p.code?storeName(p.code):venueName(p.venue))]);
 const sug=!x.priorRef?evPriorOf(x):null,pv=x.priorRef||(sug?sug.id:'');
 const sec=(t,body,open)=>'<details class="ev-sec"'+(open?' open':'')+'><summary>'+t+'</summary><div class="form-grid">'+body+'</div></details>';
 modal(e?'행사 수정':'행사 등록','<div id="ev-form"><div class="form-grid"><label class="full">행사명<input name="title" maxlength="80" value="'+esc(x.title)+'" placeholder="예: 신세계 센텀 1층 홀리데이 팝업"></label>'
  +'<label>행사장<select name="venue">'+evOpts(venues,x.venue,'행사장 미지정')+'</select></label><label>운영 매장<select name="code">'+evOpts(activeStores().map(s=>[s.code,s.name]),x.code,'선택')+'</select></label>'
  +'<label>진행 상태<select name="status">'+evOpts(EV_STATUS.map(s=>[s,s]),x.status)+'</select></label>'
  +'<label class="check ev-monthonly"><input type="checkbox" name="monthOnly"'+(x.monthOnly?' checked':'')+'> 날짜 미정 (예정 월만)</label>'
  +'<label class="ev-m">예정 월<input type="month" name="month" value="'+esc(x.from.slice(0,7))+'"></label>'
  +'<label class="ev-d">시작일<input type="date" name="from" value="'+esc(x.from)+'"></label><label class="ev-d">종료일<input type="date" name="to" value="'+esc(x.monthOnly?'':(x.to||''))+'"></label>'
  +'<label class="full">비교할 전년 행사<select name="priorRef">'+option('','전년 이력 미확인',pv)+option('none','전년 행사 없음 (신규 확보)',pv)+priors.map(([v,l])=>option(v,l+(sug&&sug.id===v?' (추천)':''),pv)).join('')+'</select></label></div>'
  +'<div id="ev-venue-brief">'+venueBrief(x.venue,x.id)+'</div>'
  +sec('행사 규모 (계획)',numIn('days','실제 행사 일수',x.days)+numIn('tables','매대 수량',x.tables)+numIn('hangers','행거 수량',x.hangers)+'<label>기타 집기<input name="fixtures" maxlength="120" value="'+esc(x.fixtures||'')+'"></label><label class="full">행사장 위치<input name="place" maxlength="120" value="'+esc(x.place||'')+'"></label><p class="meta full">주말 일수는 기간에서 자동 계산합니다. 매대와 행거는 따로 기록하고 합산하지 않습니다.</p>',!e)
  +sec('행사 매출 · 결과',numIn('amount','행사 매출 (원)',x.amount)+'<label>산출 근거<select name="salesBasis">'+evOpts(EV_BASIS.map(s=>[s,s]),x.salesBasis||'미확인')+'</select></label>'
   +'<label class="full check"><input type="checkbox" name="inStore"'+(x.inStore?' checked':'')+'> 이 매출은 이미 매장 전체 실적(FPOS)에 포함됨 — 체크하면 전체 매출에 다시 더하지 않습니다</label>'
   +txtIn('items','주요 품번 · 상품명',r.items,true)+'<label>상품 연차<input name="itemYear" maxlength="40" value="'+esc(r.itemYear||'')+'" placeholder="예: 25FW 이월"></label><label>판매 가격대<input name="price" maxlength="40" value="'+esc(r.price||'')+'"></label>'
   +txtIn('best','판매 우수 상품',r.best)+txtIn('worst','판매 부진 상품',r.worst)+numIn('rTables','실제 매대',r.tables)+numIn('rHangers','실제 행거',r.hangers)+numIn('cost','발생 비용 (원)',r.cost)
   +txtIn('issues','운영 이슈',r.issues,true)+txtIn('nextPlan','차기 행사 방향',r.nextPlan,true)+txtIn('amComment','AM 코멘트',r.amComment,true)
   +'<div class="full ev-photos"><b>대표 사진 (최대 3장, 자동 압축)</b><div id="ev-photo-list">'+evPhotoList(x)+'</div><label class="mini-file">사진 추가<input type="file" id="ev-photo" accept="image/*" multiple></label></div>',!!e&&(evEnd(x)<D.today()||evStatus(x)==='완료'))
  +'<label class="full">메모<textarea name="note" maxlength="2000">'+esc(x.note||'')+'</textarea></label></div>'
  +(e?evAnalysis(x):''),
  (e?button('삭제','ev-del',{id:x.id},'danger'):'')+button('취소','close')+'<button type="button" class="primary" data-act="ev-save">저장</button>');
 evMonthToggle();}
function evMonthToggle(){const f=$('#ev-form');if(!f)return;const on=f.querySelector('[name=monthOnly]').checked;f.querySelectorAll('.ev-m').forEach(e=>e.style.display=on?'':'none');f.querySelectorAll('.ev-d').forEach(e=>e.style.display=on?'none':'');}
function evPhotoList(x){const ps=x.res?.photos||[];return ps.length?'<div class="photo-grid">'+ps.map((p,i)=>'<figure><img loading="lazy" src="'+esc(p.thumbUrl||p.url)+'" alt="행사 사진 '+(i+1)+'" data-act="image" data-url="'+esc(p.url)+'"><figcaption><button type="button" class="mini" data-act="ev-photo-del" data-i="'+i+'">빼기</button></figcaption></figure>').join('')+'</div>':'<p class="meta">본사 보고 사진을 다시 올릴 필요는 없습니다. 대표 사진만 골라 주세요.</p>';}
async function evPhotoAdd(files){const x=A.evForm;if(!x)return;x.res=x.res||{};const ps=x.res.photos=x.res.photos||[];
 for(const file of [...files]){if(ps.length>=3){notify('대표 사진은 3장까지입니다.');break;}if(!file.type.startsWith('image/'))continue;notify(file.name+' 압축·업로드 중');
  const full=await compressImage(file,1600,0.8),thumb=await compressImage(file,420,0.74);const a=await uploadFile(full,'event-'+file.name.replace(/\.[^.]+$/,'')+'.jpg'),b=await uploadFile(thumb,'thumb-event-'+file.name.replace(/\.[^.]+$/,'')+'.jpg');
  ps.push({url:a.url,thumbUrl:b.url,name:file.name});}
 const el=$('#ev-photo-list');if(el)el.innerHTML=evPhotoList(x);}
// 행사 기간 매장 전체 실적 (SALES HUB 자동 연동) + 전년 비교 행사
function evAnalysis(e){if(e.monthOnly||!e.code)return '<p class="meta">운영 매장과 날짜가 정해지면 행사 기간 매장 실적을 자동으로 보여 줍니다.</p>';
 const to=evEnd(e)<D.today()?evEnd(e):D.plus(D.today(),-1);let store='';
 if(to<e.from)store='<p class="meta">행사가 시작되면 매장 실적이 연결됩니다.</p>';
 else if(!want(e.from.slice(0,7),to.slice(0,7)))store=loadingBox();
 else{const p=D.period(cachedRows(e.code,e.from,to),e.from,to,D.today());
  store=table(['항목','행사 기간','전년 동요일','비교'],[
   {cells:['매장 전체 매출',money(p.actual),money(p.prior),D.finite(p.yoy)?pct(p.yoy)+' '+(D.finite(p.yoyGap)?'('+(p.yoyGap>=0?'+':'−')+won(Math.abs(p.yoyGap))+'원)':''):'—']},
   {cells:['구매건수',evNum(p.transactions),'—','']},{cells:['객수량',D.finite(p.upt)?n(p.upt,2):'—','—','']},{cells:['객단가',D.finite(p.atv)?won(p.atv)+'원':'—','—','']}],['','num','num','num'])
   +(p.missing?'<p class="meta">미입력 '+p.missing+'일은 빼고 계산했습니다.</p>':'')
   +'<p class="meta">매장 전체 신장분을 모두 행사 효과로 보지 않습니다. 같은 기간 영업 이슈와 전년 행사 여부를 함께 보세요.</p>';
  const iss=issuesIn(e.from,to,e.code);if(iss.length)store+='<p class="meta"><b>같은 기간 영업 이슈</b> '+iss.map(i=>esc(i.title)).join(' · ')+'</p>';}
 const pr=evPriorOf(e);let cmp='';
 if(pr){const r=e.res||{},q=pr.res||{},dE=e.days||evDays(e.from,evEnd(e)),dP=pr.days||evDays(pr.from,evEnd(pr));
  cmp=table(['비교','금년','전년','증감'],[
   {cells:['행사 총매출',evKnown(e)?money(e.amount):'미확인',evKnown(pr)?money(pr.amount):'미확인',evKnown(e)&&evKnown(pr)?pct(e.amount/pr.amount):'']},
   {cells:['일평균 매출',evKnown(e)?money(e.amount/dE):'—',evKnown(pr)?money(pr.amount/dP):'—',evKnown(e)&&evKnown(pr)?pct((e.amount/dE)/(pr.amount/dP)):'']},
   {cells:['행사 일수',dE+'일',dP+'일',evDelta(dE,dP,'일')]},
   {cells:['주말 일수',evWeekend(e.from,evEnd(e))+'일',evWeekend(pr.from,evEnd(pr))+'일',evDelta(evWeekend(e.from,evEnd(e)),evWeekend(pr.from,evEnd(pr)),'일')]},
   {cells:['매대',evNum(r.tables??e.tables),evNum(q.tables??pr.tables),evDelta(r.tables??e.tables,q.tables??pr.tables,'개')]},
   {cells:['행거',evNum(r.hangers??e.hangers),evNum(q.hangers??pr.hangers),evDelta(r.hangers??e.hangers,q.hangers??pr.hangers,'개')]},
   {cells:['위치',esc(e.place||'—'),esc(pr.place||'—'),'']},{cells:['주요 상품',esc(String(r.items||'—').slice(0,60)),esc(String(q.items||'—').slice(0,60)),'']}],['','num','num','num'])
   +(evEstimate(e)||evEstimate(pr)?'<p class="meta">추정 금액이 들어 있습니다(품번 추정).</p>':'');}
 return '<div class="ev-analysis"><h3>행사 기간 매장 실적 <small class="muted">'+md(e.from)+' ~ '+md(evEnd(e))+'</small></h3>'+store+(pr?'<h3>전년 행사 비교 <small class="muted">'+esc(pr.title)+' · '+pr.from.replace(/-/g,'.')+'</small></h3>'+cmp:e.priorRef==='none'?'<p class="meta">전년 행사 없음(신규 확보)</p>':'')+'</div>';}
async function eventSave(){const f=$('#ev-form'),g=k=>(f.querySelector('[name='+k+']')?.value||'').trim(),num=k=>{const v=g(k);if(v==='')return null;const x=Number(v);if(!(x>=0))throw Error('숫자를 확인해 주세요.');return x;},x=A.evForm;
 const title=g('title'),monthOnly=f.querySelector('[name=monthOnly]').checked;let from,to;
 if(!title)throw Error('행사명을 입력해 주세요.');
 if(monthOnly){const m=g('month');if(!D.validMonth(m))throw Error('예정 월을 선택해 주세요.');from=m+'-01';to=monthEnd(m);}
 else{from=g('from');to=g('to')||from;if(!D.validDate(from)||!D.validDate(to))throw Error('행사 기간을 확인해 주세요.');if(to<from)throw Error('종료일이 시작일보다 빠릅니다.');}
 const amount=num('amount'),basis=g('salesBasis')||'미확인';if(basis!=='미확인'&&amount===null)throw Error('산출 근거가 '+basis+'이면 행사 매출을 입력해 주세요.');
 const res={...(x.res||{}),items:g('items'),itemYear:g('itemYear'),price:g('price'),best:g('best'),worst:g('worst'),tables:num('rTables'),hangers:num('rHangers'),cost:num('cost'),issues:g('issues'),nextPlan:g('nextPlan'),amComment:g('amComment')};
 const data={title,venue:g('venue'),code:g('code'),status:g('status'),monthOnly,amount:basis==='미확인'&&amount===null?null:amount,salesBasis:basis,inStore:f.querySelector('[name=inStore]').checked,priorRef:g('priorRef'),days:num('days'),tables:num('tables'),hangers:num('hangers'),fixtures:g('fixtures'),place:g('place'),res,checks:x.checks||{},note:g('note')};
 await api('/api/am/items',{kind:'event',items:[{id:x.id,from,to,data}]});EV.event.set(x.id,{...data,id:x.id,from,to});A.evForm=null;closeModal();render();notify('행사를 저장했습니다.');}
function venueForm(v){const x=v||{id:'vn-'+crypto.randomUUID().slice(0,18),name:'',place:'',code:''};A.vnForm=x;
 const t=(k,l,full,ph)=>'<label'+(full?' class="full"':'')+'>'+l+'<textarea name="'+k+'" rows="2" maxlength="600" placeholder="'+esc(ph||'')+'">'+esc(x[k]||'')+'</textarea></label>';
 const sec=(ti,body,open)=>'<details class="ev-sec"'+(open?' open':'')+'><summary>'+ti+'</summary><div class="form-grid">'+body+'</div></details>';
 modal(v?'행사장 수정':'행사장 등록','<div id="vn-form"><div class="form-grid"><label class="full">행사장 이름<input name="name" maxlength="60" value="'+esc(x.name)+'" placeholder="예: 신세계 센텀 1층 중앙 행사장"></label><label>유통사 · 층<input name="place" maxlength="60" value="'+esc(x.place||'')+'"></label><label>연결 매장<select name="code">'+evOpts(activeStores().map(s=>[s.code,s.name]),x.code,'선택 안 함')+'</select></label><label>최종 확인일<input type="date" name="checkedAt" value="'+esc(x.checkedAt||'')+'"></label></div>'
  +sec('위치 · 고객 · 시기',t('flow','행사장 위치와 동선',true)+t('customers','특성 및 주요 고객층',true)+t('season','행사 가능 시기')+t('negotiation','협의 방법 · 사전 협의 기간'),true)
  +sec('집기 · 수량','<label>집기 조달 방식<select name="fixtureSource">'+evOpts(EV_FIX.map(s=>[s,s]),x.fixtureSource||'','선택')+'</select></label>'+numIn('tablesNormal','매대 통상',x.tablesNormal)+numIn('tablesMax','매대 최대',x.tablesMax)+numIn('hangersNormal','행거 통상',x.hangersNormal)+numIn('hangersMax','행거 최대',x.hangersMax)+t('vendor','대여 업체 · 업무 연락 방법',true,'연락처 대신 담당 부서·연락 방법 위주로'),true)
  +sec('비용 · 정산',numIn('fixtureFee','집기 대여료 (원)',x.fixtureFee)+numIn('venueFee','행사장 사용료 (원)',x.venueFee)+numIn('transportFee','운반비 (원)',x.transportFee)+t('costProcess','비용 처리 방식 · 필요 증빙',true))
  +sec('운영 조건',t('install','설치·철수 조건 · 반입 동선',true)+t('facilities','POS · 전기 · 상품 보관 공간')+t('staff','추가 인력 필요 여부')+t('bestItems','판매 우수 상품 · 가격대')+t('limits','몰 운영 제한사항'))
  +sec('메모',t('note','운영 특이사항 · 자유 메모',true)+t('preCheck','차기 행사 전 확인사항',true),!!x.note||!!x.preCheck)+'</div><p class="meta">모두 선택 입력입니다. 한 번 적어 두면 행사 등록 때마다 함께 보입니다.</p>',
  button('취소','close')+'<button type="button" class="primary" data-act="vn-save">저장</button>');}
async function venueSave(){const f=$('#vn-form'),g=k=>(f.querySelector('[name='+k+']')?.value||'').trim(),x=A.vnForm;if(!g('name'))throw Error('행사장 이름을 입력해 주세요.');
 const num=k=>{const v=g(k);if(v==='')return null;const n=Number(v);if(!(n>=0))throw Error('숫자를 확인해 주세요.');return n;};
 if(g('checkedAt')&&!D.validDate(g('checkedAt')))throw Error('최종 확인일을 확인해 주세요.');
 const data={name:g('name'),place:g('place'),code:g('code'),checkedAt:g('checkedAt'),area:x.area??null};
 for(const k of ['flow','customers','season','negotiation','fixtureSource','vendor','costProcess','install','facilities','staff','bestItems','limits','note','preCheck'])data[k]=g(k);
 for(const k of ['tablesNormal','tablesMax','hangersNormal','hangersMax','fixtureFee','venueFee','transportFee'])data[k]=num(k);
 await api('/api/am/items',{kind:'venue',items:[{id:x.id,data}]});EV.venue.set(x.id,{...data,id:x.id,from:'',to:''});A.vnForm=null;closeModal();render();notify('행사장을 저장했습니다.');}
function venueDetail(id){const v=EV.venue.get(id);if(!v)return;const evs=[...EV.event.values()].filter(e=>e.venue===id).sort((a,b)=>b.from.localeCompare(a.from)),tks=[...EV.talk.values()].filter(x=>x.venue===id).sort((a,b)=>b.from.localeCompare(a.from));
 modal(v.name,venueBrief(id)+'<h3 class="vn-h">점장 협의 · 후속 관리 <small class="muted">AM만 보는 내용</small></h3><div id="talk-form" class="form-grid"><label>기록일<input type="date" name="date" value="'+D.today()+'"></label><label>차기 확인일 (선택)<input type="date" name="nextDate"></label><label>관련 행사 (선택)<select name="event">'+evOpts(evs.map(e=>[e.id,md(e.from)+' '+e.title]),'','없음')+'</select></label><label class="full">점장과 협의한 내용 · 코멘트<textarea name="summary" maxlength="2000"></textarea></label><label class="full">다음에 확인할 것<input name="next" maxlength="200"></label></div><div class="buttons" style="margin-top:8px"><button type="button" class="primary mini" data-act="talk-save" data-id="'+esc(id)+'">기록 추가</button></div>'
  +(tks.length?'<ul class="talk-list">'+tks.map(k=>'<li><b>'+md(k.from)+'</b>'+(k.event&&EV.event.get(k.event)?' <small class="muted">'+esc(EV.event.get(k.event).title)+'</small>':'')+'<p class="desc">'+esc(k.summary||'')+'</p>'+(k.next||k.nextDate?'<small>다음: '+esc(k.next||'')+(k.nextDate?' · '+md(k.nextDate):'')+(k.doneAt?' · 확인함':'')+'</small>':'')+'<button type="button" class="mini" data-act="talk-del" data-id="'+esc(k.id)+'" data-venue="'+esc(id)+'">삭제</button></li>').join('')+'</ul>':'<p class="meta">협의 기록이 없습니다.</p>')
  +'<h3 class="vn-h">행사 이력 '+evs.length+'건</h3>'+(evs.length?table(['기간','행사','상태','매출','매대·행거'],evs.map(e=>({cells:[evPeriod(e),esc(e.title),evStatusPill(e),evSalesText(e),evNum(e.res?.tables??e.tables)+' · '+evNum(e.res?.hangers??e.hangers)]})),['','','','num','num']):'<p class="meta">행사 이력이 없습니다.</p>'),
  button('행사장 정보 수정','vn-edit',{id})+button('이 행사장에 행사 등록','ev-new',{venue:id},'primary'));}
async function talkSave(id){const f=$('#talk-form'),g=k=>f.querySelector('[name='+k+']').value.trim();const date=g('date'),summary=g('summary');
 if(!D.validDate(date))throw Error('기록일을 확인해 주세요.');if(!summary)throw Error('협의 내용이나 코멘트를 입력해 주세요.');if(g('nextDate')&&!D.validDate(g('nextDate')))throw Error('차기 확인일을 확인해 주세요.');
 const tid='tk-'+crypto.randomUUID().slice(0,18),data={venue:id,event:g('event'),summary,next:g('next'),nextDate:g('nextDate')};
 await api('/api/am/items',{kind:'talk',items:[{id:tid,from:date,to:date,data}]});EV.talk.set(tid,{...data,id:tid,from:date,to:date});venueDetail(id);render();notify('기록을 추가했습니다.');}
async function evAction(act,d){
 if(act==='ev-tab'){A.evTab=d.tab;render();return true;}
 if(act==='ev-new'){closeModal();eventForm(null,{venue:d.venue,prior:d.prior});return true;}
 if(act==='ev-open'){const e=EV.event.get(d.id);if(e){closeModal();eventForm(e);}return true;}
 if(act==='ev-save'){await eventSave();return true;}
 if(act==='ev-photo-del'){const x=A.evForm;if(x?.res?.photos){x.res.photos.splice(+d.i,1);$('#ev-photo-list').innerHTML=evPhotoList(x);}return true;}
 if(act==='ev-del'){await api('/api/am/items',{kind:'event',remove:[d.id]});EV.event.delete(d.id);closeModal();render();notify('행사를 삭제했습니다.');return true;}
 if(act==='ev-check'){const e=EV.event.get(d.id);if(!e)return true;const {id,from,to,updatedAt,...data}=e;data.checks={...(data.checks||{}),[d.n]:D.today()};await api('/api/am/items',{kind:'event',items:[{id,from,to,data}]});EV.event.set(id,{...e,checks:data.checks});render();notify('확인으로 표시했습니다.');return true;}
 if(act==='talk-done'){const k=EV.talk.get(d.id);if(!k)return true;const {id,from,to,updatedAt,...data}=k;data.doneAt=D.today();await api('/api/am/items',{kind:'talk',items:[{id,from,to,data}]});EV.talk.set(id,{...k,doneAt:data.doneAt});render();notify('차기 확인을 완료로 표시했습니다.');return true;}
 if(act==='ev-venue-new'){closeModal();venueForm(null);return true;}
 if(act==='ev-venue'){venueDetail(d.id);return true;}
 if(act==='vn-edit'){closeModal();venueForm(EV.venue.get(d.id));return true;}
 if(act==='vn-save'){await venueSave();return true;}
 if(act==='talk-save'){await talkSave(d.id);return true;}
 if(act==='talk-del'){await api('/api/am/items',{kind:'talk',remove:[d.id]});EV.talk.delete(d.id);venueDetail(d.venue);return true;}
 return false;}
// ---- 매장 알림 위젯·브라우저 매장 등록: 등록코드 발급 · 연결 해제 · 갱신 시각 · 대리 완료 ----
const WG={data:null,busy:false};
function wgLoad(){if(WG.busy)return;WG.busy=true;api('/api/am/widget').then(b=>{WG.data=b;}).catch(e=>{WG.data={error:e.message,devices:[],pending:[]};}).finally(()=>{WG.busy=false;render();});}
const wgKind=k=>k==='web'?'브라우저':'위젯';
function widgetPanel(){if(!WG.data)wgLoad();const dev=WG.data?.devices||[],pend=WG.data?.pending||[];
 const devCell=list=>list.length?list.map(d=>'<div class="wg-dev"><span><span class="wg-kind wg-'+(d.kind||'widget')+'">'+wgKind(d.kind)+'</span> '+esc(d.label||'매장 PC')+'<span class="sub">마지막 접속 '+esc(stamp(d.last_seen||d.created_at))+'</span></span>'+button('연결 해제','wg-revoke',{id:d.id,name:storeName(d.code)+' '+wgKind(d.kind)+' ('+(d.label||'')+')'},'mini')+'</div>').join(''):'<span class="muted">연결 없음</span>';
 const rows=activeStores().map(s=>{const ds=dev.filter(d=>d.code===s.code&&!d.revoked_at),p=pend.find(x=>x.code===s.code);
  return {cells:[esc(s.name)+'<span class="sub">'+s.code+'</span>',devCell(ds),p?'<span class="warn">코드 발급됨 · '+esc(stamp(p.expiresAt))+'까지</span>':'',button('등록코드 발급','wg-pair',{code:s.code},'mini'+(ds.length?'':' primary'))]};});
 const slots=(WG.data?.sync?.slots||[]).join(', ');
 return panel('매장 PC 등록 (알림 위젯 · 브라우저 공지보드)',notice('매장 공지는 등록된 PC에서만 보고 확인·완료할 수 있습니다. 위젯과 SALES HUB 브라우저는 같은 6자리 등록코드로 등록하며, 코드는 10분 동안 한 번만 쓸 수 있습니다(재발급 시 이전 코드 무효). 실적 저장에 이 등록을 어떻게 쓸지는 아래 \'매장별 입력 권한\'에서 정합니다.')+(WG.data?.error?notice(WG.data.error,'warning'):'')+(WG.data?table(['매장','등록된 PC','등록코드',''],rows,['','','','act']):empty('불러오는 중입니다.'))
  +'<form id="wg-sync-form" class="controls wg-sync"><label>위젯 자동 갱신 시각 (쉼표로 구분)<input name="slots" value="'+esc(slots)+'" placeholder="09:30, 12:30, 16:00, 19:30"></label><button type="submit">저장</button></form><p class="meta">이 시각 외에 PC 시작·절전 복귀·인터넷 복구·수동 새로고침 때도 갱신합니다. 30분 안에 겹치는 자동 갱신은 한 번만 합니다.</p>');}
async function wgAction(act,d){
 if(act==='wg-pair'){const r=await api('/api/am/widget/pair',{code:d.code});WG.data=null;const link=location.origin+'/sales#pair='+r.pair;
  modal(storeName(d.code)+' 등록코드','<p class="wg-code" aria-label="등록코드 '+r.pair.split('').join(' ')+'">'+r.pair.slice(0,3)+' '+r.pair.slice(3)+'</p><p class="desc"><b>'+esc(stamp(r.expiresAt))+'</b>까지 <b>한 번만</b> 쓸 수 있습니다. 위젯이면 이 6자리를 입력하고, 브라우저 공지보드는 아래 링크를 매장에 보내면 누르기만 하면 코드가 들어갑니다.</p><div class="wg-link"><input readonly value="'+esc(link)+'" aria-label="브라우저 등록 링크">'+button('링크 복사','wg-copy',{v:link},'mini primary')+'</div><p class="meta">위젯과 브라우저를 둘 다 등록하려면 코드를 한 번 더 발급하세요. 다시 발급하면 이 코드는 바로 무효가 됩니다. 해당 매장에만 보내 주세요.</p>',button('닫기','close','','primary'));render();return true;}
 if(act==='wg-copy'){try{await navigator.clipboard.writeText(d.v);notify('링크를 복사했습니다. 해당 매장에만 보내 주세요.');}catch{notify('복사하지 못했습니다. 링크를 길게 눌러 복사해 주세요.');}return true;}
 if(act==='wg-revoke'){modal('매장 PC 연결 해제','<p class="desc"><b>'+esc(d.name)+'</b>의 연결을 해제할까요? 해제 즉시 그 PC에서는 공지를 볼 수도, 완료할 수도 없습니다. 다시 쓰려면 새 등록코드로 등록해야 합니다.</p>',button('취소','close')+button('연결 해제','wg-revoke-ok',{id:d.id},'danger'));return true;}
 if(act==='wg-revoke-ok'){await api('/api/am/widget/revoke',{id:d.id});WG.data=null;closeModal();render();notify('연결을 해제했습니다. 그 PC는 다음 요청부터 차단됩니다.');return true;}
 if(act==='notice-proxy'){const n=A.notices.notices.find(x=>x.id===d.id);modal('AM 대리 완료','<p class="desc"><b>'+esc(storeName(d.code))+'</b> · '+esc(n?.title||'')+'</p><form id="proxy-form"><input type="hidden" name="nid" value="'+esc(d.id)+'"><input type="hidden" name="code" value="'+esc(d.code)+'"><fieldset class="nb-types"><legend>확인 방법</legend>'+['전화 확인','방문 확인','탑톡·메신저 확인'].map((v,i)=>'<label class="nb-radio"><input type="radio" name="how" value="'+v+'"'+(i?'':' checked')+'> '+v+'</label>').join('')+'</fieldset><label>메모 (선택)<input name="memo" maxlength="80" placeholder="예: 점장 통화 14:20"></label></form><p class="meta">완료율에 포함되며, 표와 매장 화면에 \'AM 대리\'로 따로 표시됩니다.</p>',button('취소','close')+'<button type="submit" class="primary" form="proxy-form">대리 완료</button>');return true;}
 if(act==='notice-cancel'){const foot=$('#modal .modal-foot');if(foot)foot.innerHTML='<label class="del-ask">취소 사유 <input id="cancel-reason" maxlength="200" placeholder="예: 본사 지침 철회"></label>'+button('돌아가기','close')+button('공지 취소하기','notice-cancel-ok',{id:d.id},'danger');return true;}
 if(act==='notice-cancel-ok'){const n=A.notices.notices.find(x=>x.id===d.id);await api('/api/am/notices',{...n,cancel:true,reason:$('#cancel-reason')?.value||''});await loadNotices();closeModal();render();notify('공지를 취소했습니다. 매장 목록과 완료율 집계에서 빠집니다.');return true;}
 return false;}
async function wgSubmit(form){if(form.id==='memo-form'){await saveMemo(form);return true;}if(form.id==='action-guard-form'){const v=new FormData(form).get('ag');if(!v){notify('ACTION 보호 방식을 골라 주세요.');return true;}await api('/api/am/write-guard',{actionGuard:v});WGG.data=null;A.settings={...(A.settings||{}),actionGuard:v};render();notify(v==='on'?'ACTION은 등록된 매장 PC와 AM만 봅니다.':'ACTION 보호를 껐습니다. 입력 권한 방식만 따릅니다.');return true;}if(form.id==='guard-form'){const mode=new FormData(form).get('mode');if(!mode){notify('확인 방식을 골라 주세요.');return true;}await api('/api/am/write-guard',{mode});WGG.data=null;render();notify(mode==='enforce'?'이제 등록된 매장 PC에서만 저장됩니다.':mode==='log'?'저장은 그대로 되고, 등록 안 된 기기 저장은 기록합니다.':'매장 등록 확인을 껐습니다.');return true;}if(form.id==='wg-sync-form'){const slots=String(new FormData(form).get('slots')||'').split(/[,\s]+/).filter(Boolean).map(x=>x.padStart(5,'0'));await api('/api/am/widget/settings',{slots});WG.data=null;render();notify('위젯 갱신 시각을 저장했습니다. 각 위젯은 다음 갱신 때 반영합니다.');return true;}
 if(form.id==='proxy-form'){const f=new FormData(form);await api('/api/am/widget/proxy',{id:f.get('nid'),code:f.get('code'),done:true,reason:[f.get('how'),f.get('memo')].filter(Boolean).join(' · ')});await loadNotices();A.saving=false;closeModal();render();notify('AM 대리 완료로 기록했습니다.');return true;}
 return false;}

// ===== 실적·월 자료 점검 (최종 개선안 1·4): 실적 미입력 · 전월 미마감 · 익월(당월) 목표 등록 · 마감 후 수정 =====
// 저장하지 않고 실적 원본에서 매번 계산한다. 0건이면 아무것도 나오지 않는다.
const SEEN_KEY='c10-late-edit-seen';
function lateSeen(){try{return new Set(JSON.parse(localStorage.getItem(SEEN_KEY)||'[]'));}catch{return new Set();}}
const mdw=d=>(+d.slice(5,7))+'/'+(+d.slice(8))+'('+D.weekday(d)+')';
const datesList=(ds,max=8)=>ds.slice(0,max).map(mdw).join(', ')+(ds.length>max?' 외 '+(ds.length-max)+'일':'');
// 한 매장·한 달의 월 자료 상태: none(미등록) | target(목표 빈 날) | ok. 전년 자료가 전혀 없으면 비교 불가(신규 등)로 따로 둔다.
function monthDataState(code,month){const meta=cachedMeta(code,month);if(!meta||!Object.keys(meta).length)return {st:'none'};
 const by=new Map(cachedRows(code,month+'-01',monthEnd(month)).map(r=>[r.date,r])),days=D.dates(month).map(d=>({date:d,...by.get(d)}));
 const hol=r=>r.closedHint===true||r.closed===true,noT=days.filter(r=>!D.finite(r.target)&&!hol(r)).map(r=>r.date),noP=days.filter(r=>!D.finite(r.prior)&&!hol(r)).map(r=>r.date);
 const anyPrior=days.some(r=>D.finite(r.prior)&&r.prior>0);
 return {st:noT.length?'target':'ok',noT,noP:anyPrior?noP:[],priorNone:!anyPrior,holidays:days.filter(hol).length};}
function salesAlerts(){const t=D.today(),cur=t.slice(0,7),prev=prevMonthOf(cur),next=nextMonthOf(cur),end=monthEnd(cur),left=Math.round((Date.parse(end)-Date.parse(t))/864e5),y=D.plus(t,-1),first=t.slice(8)==='01';
 if(!want(prev,next))return [];
 const stores=activeStores(),out=[],has=(m)=>stores.some(s=>cachedRows(s.code,m+'-01',monthEnd(m)).some(r=>D.finite(D.actual(r))));
 // 1) 이번 달 실적 미입력(1일~전일). 1일에는 이번 달 대상이 없다.
 if(!first){const miss=stores.map(s=>({s,p:D.period(cachedRows(s.code,cur+'-01',y),cur+'-01',y,t)})).filter(x=>x.p.missing>0);
  if(miss.length)out.push({kind:'sales',act:'sales-alert',id:'missing',title:'실적 미입력 '+miss.length+'개점',where:miss.slice(0,3).map(x=>x.s.name).join(', ')+(miss.length>3?' 외':''),src:'실적',due:miss.map(x=>x.p.missingDates[0]).sort()[0],urgent:false,
   rows:miss.map(x=>({name:x.s.name,text:'미입력 '+x.p.missing+'일 · '+datesList(x.p.missingDates)}))});}
 // 2) 전월 미마감. 1일에는 전월 마지막 날을 아직 입력 전으로 본다(익월 첫 입력은 정상).
 if(has(prev)){const cut=first?D.plus(monthEnd(prev),-1):monthEnd(prev);
  const gaps=stores.map(s=>({s,p:D.period(cachedRows(s.code,prev+'-01',cut),prev+'-01',cut,t)})).filter(x=>x.p.missing>0);
  if(gaps.length)out.push({kind:'sales',act:'sales-alert',id:'close',title:'전월('+(+prev.slice(5))+'월) 미마감 '+gaps.length+'개점',where:gaps.slice(0,3).map(x=>x.s.name).join(', ')+(gaps.length>3?' 외':''),src:'월 마감',due:monthEnd(prev),urgent:true,
   rows:gaps.map(x=>({name:x.s.name,text:'누락 '+x.p.missing+'일 · '+datesList(x.p.missingDates)}))});}
 // 3) 목표 등록: 당월 미등록은 항상, 익월은 월말 D-7부터. D-3부터 강조, D-1 최종 확인. 전 매장 정상이면 숨김.
 const regAlert=(m,id,lab,due,urgent)=>{const st=stores.map(s=>({s,d:monthDataState(s.code,m)})),bad=st.filter(x=>x.d.st!=='ok');
  if(!bad.length)return;const none=bad.filter(x=>x.d.st==='none').length;
  out.push({kind:'sales',act:'sales-alert',id,title:lab+' 목표 '+(none?'미등록 '+none+'개점':'')+(none&&bad.length>none?' · ':'')+(bad.length>none?'목표 빈 날 '+(bad.length-none)+'개점':''),where:bad.slice(0,3).map(x=>x.s.name).join(', ')+(bad.length>3?' 외':''),src:'월초 관리',due,urgent,
   rows:st.map(x=>({name:x.s.name,tone:x.d.st==='ok'?'good':'bad',text:x.d.st==='none'?'FPOS 판매리포트 미등록':x.d.st==='target'?'목표 빈 날 '+x.d.noT.length+'일 · '+datesList(x.d.noT):'정상 등록'+(x.d.holidays?' · 정기휴무 '+x.d.holidays+'일':'')+(x.d.priorNone?' · 전년 비교 불가(전년 자료 없음)':x.d.noP.length?' · 전년 빈 날 '+x.d.noP.length+'일':'')}))});};
 regAlert(cur,'reg-cur',(+cur.slice(5))+'월',cur+'-01',true);
 if(left<=7)regAlert(next,'reg-next','익월('+(+next.slice(5))+'월)',end,left<=3);
 // 4) 마감 후 실적 수정(지난 달 날짜). AM이 확인하면 이 기기에서 숨긴다.
 const seen=lateSeen(),edits=[];for(const s of stores)for(const r of cachedRows(s.code,prev+'-01',monthEnd(prev)))if(r.lateEdit&&!seen.has(s.code+'|'+r.date+'|'+r.lateEdit.at))edits.push({s,r});
 if(edits.length)out.push({kind:'sales',act:'sales-alert',id:'late',title:'마감 후 실적 수정 '+edits.length+'건',where:[...new Set(edits.map(x=>x.s.name))].slice(0,3).join(', '),src:'월 마감',due:'',urgent:false,
  rows:edits.map(x=>({name:x.s.name,key:x.s.code+'|'+x.r.date+'|'+x.r.lateEdit.at,text:mdw(x.r.date)+' 매출 '+(D.finite(x.r.lateEdit.prev?.manualActual)?won(x.r.lateEdit.prev.manualActual)+'원 → ':'')+won(D.actual(x.r))+'원 · '+String(x.r.lateEdit.at||'').slice(5,16).replace('T',' ')+' 수정'+(x.r.lateEdit.by==='am'?' (AM)':'')}))});
 // 5) 매장 등록 안 된 기기에서 저장(매장별 입력 권한 '기록만'·'등록 매장만'). 최근 14일, AM이 확인하면 이 기기에서 숨긴다.
 if(!WGG.data)wggLoad();const gl=(WGG.data?.log||[]).filter(x=>!seen.has(guardKey(x)));
 if(gl.length){const blocked=gl.filter(x=>x.blocked).length;out.push({kind:'sales',act:'sales-alert',id:'guard',title:'등록 안 된 기기 저장 '+gl.length+'건'+(blocked?' (차단 '+blocked+')':''),where:[...new Set(gl.map(x=>storeName(x.code)))].slice(0,3).join(', '),src:'입력 권한',due:'',urgent:false,
  rows:gl.map(x=>({name:storeName(x.code),key:guardKey(x),tone:x.blocked?'bad':'',text:mdw(x.date)+' '+(GUARD_PATH[x.path]||'저장')+' · '+guardReason(x)+(x.blocked?' · 저장 차단':'')}))});}
 return out;}
const GUARD_PATH={'/api/daily':'실적 입력','/api/daily/closed':'휴무 지정','/api/import/preview':'월 목표(FPOS) 확인','/api/import/commit':'월 목표(FPOS) 등록','/api/actions':'ACTION 메모'};
const guardKey=x=>'g|'+x.code+'|'+x.date+'|'+x.path+'|'+(x.device||'none')+(x.blocked?'|b':'');
const guardReason=x=>x.reason==='other-store'?storeName(x.deviceStore)+' 등록 PC':x.reason==='revoked'?'연결 해제된 PC':'매장 등록 안 된 PC';
const WGG={data:null,busy:false};
function wggLoad(){if(WGG.busy||portal!=='am')return;WGG.busy=true;api('/api/am/write-guard').then(b=>{WGG.data=b;}).catch(()=>{WGG.data={mode:'log',log:[],error:true};}).finally(()=>{WGG.busy=false;render();});}
function guardPanel(){if(!WGG.data)wggLoad();const mode=WGG.data?.mode||'log',ag=WGG.data?.actionGuard||'on',opt=[['off','확인 안 함','지금처럼 공통 비밀번호만으로 어느 매장이든 저장합니다.'],['log','기록만 (현재 권장)','저장은 그대로 되고, 등록 안 된 PC나 다른 매장 PC에서 저장하면 종합 현황 알림에 남습니다.'],['enforce','등록 매장만 저장','그 매장으로 등록된 PC(브라우저)에서만 실적·휴무·월 목표·메모를 저장할 수 있습니다. 전 매장 등록을 마친 뒤 켜 주세요.']];
 const regd=new Set((WG.data?.devices||[]).filter(d=>d.kind==='web'&&!d.revoked_at).map(d=>d.code)),todo=activeStores().filter(s=>!regd.has(s.code));
 return panel('매장별 입력 권한',notice('SALES HUB는 공통 비밀번호로 접속합니다. 여기에 더해 공지보드와 같은 6자리 코드로 등록한 매장 PC인지 확인합니다. 조회·통합 현황·전년 비교는 바뀌지 않습니다.')
  +'<form id="guard-form" class="guard-modes">'+opt.map(([v,l,d])=>'<label class="guard-opt'+(mode===v?' on':'')+'"><input type="radio" name="mode" value="'+v+'"'+(mode===v?' checked':'')+'><span><b>'+l+'</b><span class="sub">'+d+'</span></span></label>').join('')+'<button type="submit">저장</button></form>'
  +'<h3 class="guard-sub">금일 ACTION 본문 보호</h3><form id="action-guard-form" class="guard-modes">'+[['on','등록 매장·AM만 (권장)','ACTION 메모는 그 매장으로 등록된 PC(브라우저)와 AM만 보고 적습니다. 실적 입력 방식과 상관없이 적용됩니다. 등록 전 매장은 자기 ACTION도 보이지 않습니다.'],['off','입력 권한 방식을 따름','위의 입력 권한 방식이 「등록 매장만 저장」일 때만 막습니다.']].map(([v,l,d])=>'<label class="guard-opt'+(ag===v?' on':'')+'"><input type="radio" name="ag" value="'+v+'"'+(ag===v?' checked':'')+'><span><b>'+l+'</b><span class="sub">'+d+'</span></span></label>').join('')+'<button type="submit">저장</button></form>'
  +(WG.data?'<p class="meta">'+(todo.length?'브라우저 등록 전 매장 '+todo.length+'곳: '+todo.map(s=>esc(s.name)).join(', '):'전 매장 브라우저 등록 완료')+'</p>':'')
  +((WGG.data?.log||[]).length?'<p class="meta">최근 14일 기록 '+WGG.data.log.length+'건은 종합 현황 알림에서 볼 수 있습니다.</p>':''));}
function salesAlertModal(id){const a=salesAlerts().find(x=>x.id===id);if(!a){notify('확인할 내용이 없습니다.');render();return;}
 const body='<ul class="alert-list">'+a.rows.map(r=>'<li class="'+(r.tone||'')+'"><b>'+esc(r.name)+'</b><span>'+esc(r.text)+'</span></li>').join('')+'</ul>'+(id==='late'?'<p class="meta">점장 수정은 허용됩니다. 이전 값은 수정 이력에 남아 있습니다.</p>':id.startsWith('reg')?'<p class="meta">정기휴무(원본 목표·전년 빈칸)는 정상으로 봅니다. FPOS 판매리포트는 SALES HUB 내 매장 아래 「월 목표 등록」에서 올립니다.</p>':id==='guard'?'':'<p class="meta">정기휴무는 미입력에 포함하지 않습니다.</p>');
 modal(a.title,(id==='guard'?body+'<p class="meta">관리자 설정 &gt; 매장별 입력 권한에서 확인 방식을 바꿀 수 있습니다. 같은 날·같은 기능은 한 번만 기록합니다.</p>':body),(['late','guard'].includes(id)?button('모두 확인함','sales-seen',{id})+' ':'')+button('닫기','close'));}

// ===== 빠른 메모 (최종 개선안 9-3): 기존 AM 업무수첩(notes)에 저장. 매장 자동 연결·날짜/시간 자동·제목 선택·내용만으로 저장 =====
function quickMemo(code){const t=D.today(),sched=(typeof schedOf==='function'?schedOf(t):[]).find(e=>e.t==='store')?.code||'',pre=code||A.storeDetail||sched||'ALL';
 const now=new Date().toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Seoul'});
 modal('빠른 메모','<form id="memo-form"><div class="form-grid"><label>매장<select name="code">'+option('ALL','전체 / 공통',pre)+activeStores().map(s=>option(s.code,s.name,pre)).join('')+'</select></label><label>제목 <span class="muted">(선택)</span><input name="title" maxlength="80" placeholder="비워 두면 내용 첫 줄"></label><label class="full">내용<textarea name="body" maxlength="4000" rows="5" placeholder="현장에서 본 것, 점장 요청, 다음에 확인할 일"></textarea></label></div><p class="meta">'+esc(now)+' 작성으로 자동 기록됩니다. 나중에 업무수첩에서 개선과제나 AM 코멘트로 바꿀 수 있습니다.</p></form>',button('취소','close')+'<button type="submit" form="memo-form" class="primary">저장</button>');
 setTimeout(()=>$('#memo-form textarea')?.focus(),60);}
async function saveMemo(form){const f=new FormData(form),body=String(f.get('body')||'').replace(/\s+$/,'');if(!body.trim())throw Error('메모 내용을 적어 주세요. 제목은 비워도 됩니다.');
 const now=new Date(),time=now.toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Seoul'}),title=String(f.get('title')||'').trim()||body.trim().split('\n')[0].slice(0,40);
 const row={id:crypto.randomUUID(),code:f.get('code')||'ALL',title,date:D.today(),time,category:'빠른 메모',body,attachments:[],_v:'1',updatedAt:now.toISOString()};
 await mutate(st=>{st.notes.push(row);st.events.push({id:row.id,kind:'notes',at:row.updatedAt,event:{from:'',to:'',action:'등록'}});},'빠른 메모 저장');A.saving=false;closeModal();render();notify('메모를 저장했습니다'+(row.code!=='ALL'?' ('+storeName(row.code)+')':'')+'.');}
// ===== 하단 메뉴 (아이패드 미니 세로·모바일): 종합 현황 / 주간관리 / 매장 관리 / 업무수첩 / 전체 메뉴 =====
const BOTTOM=[['dashboard','종합 현황'],['weeks','주간관리'],['stores','매장 관리'],['notes','업무수첩']];
function bottomNav(){if(portal!=='am')return '';return '<nav class="bottom-nav" aria-label="하단 메뉴">'+BOTTOM.map(([id,l])=>'<button type="button" class="'+(A.page===id?'current':'')+'" data-act="route" data-page="'+id+'"'+(A.page===id?' aria-current="page"':'')+'>'+navIcon(id)+'<span>'+l+'</span></button>').join('')+'<button type="button" class="'+(BOTTOM.some(([id])=>id===A.page)?'':'current')+'" data-act="all-menu">'+navIcon('menu')+'<span>전체 메뉴</span></button></nav>';}
function allMenu(){modal('전체 메뉴','<div class="all-menu">'+amSections.map(g=>'<section><h3>'+esc(g.title)+'</h3><div class="all-menu-grid">'+g.items.map(([id,label])=>'<button type="button" class="'+(A.page===id?'current':'')+'" data-act="menu-go" data-page="'+id+'">'+navIcon(id)+'<span>'+esc(label)+'</span></button>').join('')+'</div></section>').join('')+'<section><h3>이동</h3><div class="all-menu-grid"><a class="menu-link" href="/sales">'+navIcon('mystore')+'<span>SALES HUB</span></a><a class="menu-link" href="/">'+navIcon('home')+'<span>시작 화면</span></a></div></section></div>',button('닫기','close'));}
// 입력 중(키보드)에는 하단 메뉴를 숨겨 입력칸·저장 버튼을 가리지 않게 한다.
document.addEventListener('focusin',e=>{if(e.target.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea'))document.body.classList.add('typing');});
document.addEventListener('focusout',()=>setTimeout(()=>{if(!document.activeElement?.matches?.('input,textarea'))document.body.classList.remove('typing');},50));
