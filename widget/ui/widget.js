// CLUSTER 10 매장 알림 위젯 화면 (Tauri 창 안에서 실행, 브라우저에서도 시험 가능)
// 원칙: 클릭으로만 펼치고 접는다 · 포커스를 빼앗지 않는다 · 저장 실패 시 완료로 표시하지 않는다 · 연결 실패와 '공지 없음'을 구분한다.
(()=>{
'use strict';
const qs=new URLSearchParams(location.search);
const CFG=window.WIDGET_CONFIG||{};
const SERVER=(qs.get('server')||CFG.server||'').replace(/\/$/,'');
const KEY='c10w:'+SERVER; // 서버별 저장(시험·운영 분리)
const devOffset=qs.get('now')?Date.parse(qs.get('now'))-Date.now():0; // 시험용 시계
const now=()=>Date.now()+devOffset;
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- 창(호스트) 연결: Tauri면 Rust 명령, 브라우저면 부모 창에 크기 알림 ----------
const T=window.__TAURI__;
const host={
 async resize(mode,w,h){if(T?.core)try{await T.core.invoke('set_mode',{mode,width:Math.ceil(w),height:Math.ceil(h)});}catch(e){console.warn('resize',e);}else if(parent!==window)parent.postMessage({type:'c10-widget',mode,width:Math.ceil(w),height:Math.ceil(h)},'*');},
 async notify(title,body){if(T?.notification){try{let ok=await T.notification.isPermissionGranted();if(!ok)ok=(await T.notification.requestPermission())==='granted';if(ok)T.notification.sendNotification({title,body,silent:!S.sound,sound:S.sound?'Default':undefined});}catch(e){console.warn('notify',e);}}
  window.dispatchEvent(new CustomEvent('c10-notify',{detail:{title,body,silent:!S.sound}}));if(parent!==window)parent.postMessage({type:'c10-notify',title,body,silent:!S.sound},'*');},
 open(url){if(!/^https:\/\//i.test(url))return;if(T?.opener)T.opener.openUrl(url).catch(()=>{});else window.open(url,'_blank','noopener');}
};

// ---------- 저장 ----------
const store={get(){try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch{return {};}},set(v){localStorage.setItem(KEY,JSON.stringify(v));}};
const saved=store.get();
const S={token:saved.token||'',store:saved.store||null,device:saved.device||null,data:saved.data||null,lastOk:saved.lastOk||0,lastTry:0,error:null,mode:'collapsed',view:'list',saving:{},cardMsg:{},seen:saved.seen||{},notified:saved.notified||{},sound:!!saved.sound,open:{},welcome:false,registering:false,regError:'',failures:0,nextRetry:0,busy:false,errorSince:0};
function persist(){store.set({token:S.token,store:S.store,device:S.device,data:S.data,lastOk:S.lastOk,seen:S.seen,notified:prune(S.notified),sound:S.sound});}
function prune(o){const k=Object.keys(o);if(k.length<400)return o;return Object.fromEntries(k.slice(-300).map(x=>[x,o[x]]));}

// ---------- 시간(한국시간) ----------
const kst=ms=>{const d=new Date(ms+9*3600e3);return {date:d.toISOString().slice(0,10),min:d.getUTCHours()*60+d.getUTCMinutes()};};
const hm=s=>{const [h,m]=String(s).split(':').map(Number);return h*60+m;};
const clock=ms=>{const d=new Date(ms+9*3600e3);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');};
const dayStart=ms=>Date.parse(kst(ms).date+'T00:00:00+09:00');
const sync=()=>({slots:['09:30','12:30','16:00','19:30'],dedupeMin:30,grace:10,shiftSplit:'14:00',...(S.data?.sync||{})});
const slotTimes=t=>{const base=dayStart(t);return sync().slots.map(hm).sort((a,b)=>a-b).map(m=>base+m*60e3);};
// 오늘 정해진 갱신 시각 중 지금 이전의 가장 최근 시각(ms). 오늘 첫 시각 전이면 null.
function dueSlot(t=now()){const p=slotTimes(t).filter(x=>x<=t);return p.length?p.at(-1):null;}
function nextSlot(t=now()){const n=slotTimes(t).find(x=>x>t);return n??slotTimes(t+86400e3)[0];}
const dedupe=()=>sync().dedupeMin*60e3;
// 유예(grace)가 지난 최근 예정 시각에 정상 갱신(그 시각 전 dedupe 범위 포함)이 없으면 '갱신 지연'
function isStale(t=now()){const s=dueSlot(t-sync().grace*60e3);return !!(s&&S.lastOk<s-dedupe());}

// ---------- 서버 ----------
async function api(path,body){const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);let r;
 try{r=await fetch(SERVER+path,{method:body?'POST':'GET',headers:{...(S.token?{Authorization:'Bearer '+S.token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:ctl.signal,cache:'no-store'});}
 catch(e){const x=Error('network');x.kind='network';throw x;}finally{clearTimeout(timer);}
 let j=null;try{j=await r.json();}catch{}
 if(!r.ok){const x=Error(j?.error||'요청을 처리하지 못했습니다.');x.status=r.status;x.code=j?.code;x.kind=r.status===401&&['revoked','unregistered'].includes(j?.code)?j.code:r.status>=500?'server':'client';throw x;}
 return j;}

async function refresh(reason='manual'){if(!S.token||S.busy)return;S.busy=true;S.lastTry=now();if(reason==='manual')render();
 try{const d=await api('/widget/api/state');const first=!S.data||S.justRegistered;S.justRegistered=false;S.data=d;S.store=d.store;S.device=d.device;S.lastOk=now();S.error=null;S.failures=0;S.nextRetry=0;S.errorSince=0;
  alerts(d,first);persist();} // first: 등록 직후 기존 공지는 '새 업무' 알림 생략
 catch(e){if(e.kind==='revoked'||e.kind==='unregistered'){S.error={kind:e.kind,message:e.message};S.token='';persist();}
  else{S.failures++;S.error={kind:e.kind||'network',message:e.kind==='network'?'서버에 연결하지 못했습니다.':e.message};if(!S.errorSince)S.errorSince=now();S.nextRetry=now()+[30,60,120,300,900][Math.min(S.failures-1,4)]*1e3;}}
 finally{S.busy=false;render();}}

// ---------- 분류 ----------
function kind(n,today){if(n.type==='share')return 'share';if(n.done)return 'done';if(n.due&&n.due<today)return 'overdue';if(n.due&&n.due===today)return 'today';if(n.due&&n.due===shift(today,1))return 'soon';if(n.recheck)return 'recheck';return 'pending';}
const isNew=n=>!n.done&&(S.seen[n.id]||0)<n.rev;
function summary(){const d=S.data,today=d?.today||kst(now()).date,list=d?.notices||[],by={overdue:[],today:[],soon:[],recheck:[],pending:[],share:[],done:[]};for(const n of list)by[kind(n,today)].push(n);
 const open=[...by.overdue,...by.today,...by.soon,...by.recheck,...by.pending],fresh=list.filter(n=>isNew(n)&&n.type!=='share');/* 공유는 목록에만 */return {today,by,open,fresh,list};}
const shift=(date,days)=>new Date(Date.parse(date)+days*86400e3).toISOString().slice(0,10);
function status(){if(!S.token)return S.error?.kind==='revoked'?'revoked':'unregistered';if(S.error)return 'error';if(!S.data)return 'loading';if(isStale())return 'stale';const s=summary();if(s.by.overdue.length)return 'overdue';if(s.by.today.length||s.by.soon.length)return 'today';if(s.fresh.length)return 'new';if(s.open.length)return 'pending';return s.by.done.length?'done':'empty';}

// ---------- 알림 기준(2026-12-13 결정) ----------
// 공유: 목록만 · 새 실행 업무: 최초 1회 · 중요 변경: 재알림 1회 · 마감 전일 미완료: 1회 · 마감 당일 미완료: 오전조·오후조 각 1회
// 기한 초과: 하루 1회 · 완료/취소: 알림 없음 · 한 번 갱신에 알림은 최대 1개로 묶음(같은 알림 키는 다시 안 냄)
function alerts(d,first){const t=kst(now()),day=t.date,tomorrow=shift(day,1),half=t.min<hm(sync().shiftSplit)?'am':'pm';
 const act=d.notices.filter(n=>n.type!=='share'&&!n.done),hit={over:[],today:[],tomorrow:[],fresh:[],changed:[]},once=(k)=>S.notified[k]?false:(S.notified[k]=1,true);
 for(const n of act){const nk='n:'+n.id+':'+n.rev;if(first){S.notified[nk]=1;}else if(once(nk))(n.rev>1?hit.changed:hit.fresh).push(n);
  if(n.due&&n.due===tomorrow&&once('d1:'+n.id))hit.tomorrow.push(n);
  if(n.due&&n.due===day&&once('dd:'+n.id+':'+day+':'+half))hit.today.push(n);
  if(n.due&&n.due<day)hit.over.push(n);}
 if(hit.over.length&&!once('ov:'+day))hit.over=[];
 const parts=[['over','기한 초과'],['today','오늘 마감'],['tomorrow','내일 마감'],['changed','변경·재확인'],['fresh','새 업무']].filter(([k])=>hit[k].length);
 if(!parts.length)return;const [k0,l0]=parts[0],all=[...new Set(parts.flatMap(([k])=>hit[k]))];
 const title=parts.length===1&&hit[k0].length===1?(k0==='changed'?'공지 변경 · 다시 확인해 주세요':k0==='fresh'?'새 업무':l0+' 업무'):parts.map(([k,l])=>l+' '+hit[k].length).join(' · ');
 host.notify(title,all.slice(0,2).map(n=>n.title).join(' / ')+(all.length>2?' 외 '+(all.length-2)+'건':''));}

// ---------- 아이콘(직접 그린 SVG, 선 굵기 1.75) ----------
const I=(p,size=16)=>'<svg class="ic" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
const ic={
 bell:'<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
 check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
 alert:'<path d="M12 4l9 16H3z"/><path d="M12 10v4.5"/><path d="M12 17.6v.1"/>',
 clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
 off:'<path d="M3 3l18 18"/><path d="M8.5 8.6A8 8 0 0 0 5 11"/><path d="M12 5a12 12 0 0 1 9 3.5"/><path d="M2.5 8.5a14 14 0 0 1 3-2"/><path d="M8.5 14.5a5 5 0 0 1 5.5-.8"/><path d="M12 18.5v.1"/>',
 down:'<path d="M6 9.5l6 6 6-6"/>',
 refresh:'<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"/>',
 back:'<path d="M14.5 6l-6 6 6 6"/>',
 ext:'<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
 key:'<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2.5 2.5"/>',
 dot:'<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
 minus:'<path d="M6 12h12"/>'
};

// ---------- 표시 ----------
const md=d=>{if(!d)return '';const [,m,dd]=d.split('-');const w='일월화수목금토'[new Date(d+'T00:00:00Z').getUTCDay()];return Number(m)+'/'+Number(dd)+'('+w+')';};
function dueText(n,today){if(!n.due)return '';const g=Math.round((Date.parse(n.due)-Date.parse(today))/86400e3);return md(n.due)+' 마감'+(n.done?'':g<0?' · '+(-g)+'일 지남':g===0?' · 오늘':' · D-'+g);}
const PILL={
 unregistered:['key','기기 등록 필요'],revoked:['key','연결 해제됨'],error:['off','연결 확인 필요'],stale:['clock','갱신 지연'],loading:['refresh','불러오는 중'],
 overdue:['alert','기한 초과'],today:['clock','오늘 마감'],new:['bell','새 공지'],pending:['dot','미완료'],done:['check','모두 완료'],empty:['check','처리할 공지 없음']};
function pill(st){const s=S.data&&S.token?summary():null;let [icon,label]=PILL[st];let count='',extra='';
 if(s){if(st==='overdue'){count=s.by.overdue.length;const rest=s.open.length-s.by.overdue.length;if(rest)extra='미완료 '+rest;}
  else if(st==='today'){const tod=s.by.today.length;count=tod||s.by.soon.length;if(!tod)label='내일 마감';const rest=s.open.length-count;if(rest)extra='미완료 '+rest;}
  else if(st==='new'){count=s.fresh.length;if(s.fresh.every(n=>n.recheck))label='재확인 필요';if(s.open.length)extra='미완료 '+s.open.length;}
  else if(st==='pending')count=s.open.length;
  else if((st==='error'||st==='stale')&&S.lastOk)extra=clock(S.lastOk)+' 기준';}
 const name=S.store?.name?'<span class="pill-store">'+esc(S.store.name)+'</span>':'';
 const aria='매장 알림 펼치기. '+label+(count!==''?' '+count+'건':'')+(extra?', '+extra:'');
 return '<button type="button" class="pill st-'+st+'" data-act="expand" aria-expanded="false" aria-label="'+esc(aria)+'"><span class="pill-ic">'+I(ic[icon],16)+'</span><span class="pill-text"><b>'+label+(count!==''?' <span class="num">'+count+'</span>':'')+'</b>'+(extra?'<span class="pill-extra">'+esc(extra)+'</span>':'')+'</span>'+name+'</button>';}

function syncLine(st){const t=now();if(st==='error')return '<span class="bad">연결 안 됨</span>'+(S.lastOk?' · 마지막 정상 '+clock(S.lastOk):'');if(st==='stale')return '<span class="warn">예정 갱신('+clock(dueSlot(t-sync().grace*60e3))+') 누락</span> · 마지막 '+clock(S.lastOk);if(!S.lastOk)return '불러오는 중';const n=nextSlot(t);return (kst(S.lastOk).date===kst(t).date?'':'어제 ')+clock(S.lastOk)+' 갱신 · 다음 '+(kst(n).date===kst(t).date?'':'내일 ')+clock(n);}

function card(n,today){const k=kind(n,today),saving=S.saving[n.id],msg=S.cardMsg[n.id],fresh=isNew(n),open=S.open[n.id];
 const badges=[];if(n.type==='share')badges.push('<span class="bd bd-share">공유</span>');if(n.recheck&&!n.done)badges.push('<span class="bd bd-recheck">재확인 필요</span>');if(fresh&&!n.recheck)badges.push('<span class="bd bd-new">새 공지</span>');if(k==='overdue')badges.push('<span class="bd bd-over">기한 초과</span>');else if(k==='today')badges.push('<span class="bd bd-today">오늘 마감</span>');else if(k==='soon')badges.push('<span class="bd bd-today">내일 마감</span>');
 const long=(n.body||'').length>70||(n.body||'').split('\n').length>2;
 let act='';if(n.type!=='share'){if(n.done)act='<div class="done-line">'+I(ic.check,14)+'<span>'+clock(Date.parse(n.doneAt))+' 완료'+(n.doneBy?' · '+esc(n.doneBy):'')+'</span><button type="button" class="link" data-act="undo" data-id="'+n.id+'"'+(saving||S.error?' disabled':'')+'>되돌리기</button></div>';
  else act='<button type="button" class="btn-done'+(saving?' is-saving':'')+'" data-act="done" data-id="'+n.id+'"'+(saving||S.error?' disabled':'')+'>'+(saving?'<span class="spin" aria-hidden="true"></span>저장 중':n.recheck?'다시 확인·완료':'확인·완료')+'</button>';}
 return '<article class="card k-'+k+(fresh?' is-new':'')+'" data-id="'+n.id+'"><div class="card-top">'+badges.join('')+'</div><h3>'+esc(n.title)+'</h3>'+(n.recheck&&!n.done&&n.changeNote?'<p class="change">변경 내용 · '+esc(n.changeNote)+'</p>':'')+(n.body?'<p class="body'+(open?' open':'')+'">'+esc(n.body).replace(/\n/g,'<br>')+'</p>'+(long?'<button type="button" class="link more" data-act="more" data-id="'+n.id+'">'+(open?'접기':'더 보기')+'</button>':''):'')
  +'<div class="meta">'+(n.due?'<span class="due">'+dueText(n,today)+'</span>':n.type==='share'?'<span>'+md(n.createdAt?.slice(0,10))+' 공유</span>':'<span>기한 없음</span>')+(n.link?'<button type="button" class="link ext" data-act="link" data-url="'+esc(n.link)+'">탑톡 원문'+I(ic.ext,12)+'</button>':'')+'</div>'
  +(msg?'<p class="card-msg '+msg.tone+'" role="alert">'+esc(msg.text)+(msg.retry?' <button type="button" class="link" data-act="done" data-id="'+n.id+'">다시 시도</button>':'')+'</p>':'')+act+'</article>';}

function listView(st){const s=S.data?summary():null,today=s?.today;let banner='',body='';
 if(st==='error')banner='<div class="banner b-err" role="alert">'+I(ic.off,16)+'<div><b>서버에 연결하지 못했습니다</b><span>공지가 없는 것이 아니라 확인을 못 한 상태입니다. '+(S.nextRetry?clock(S.nextRetry)+'에 자동으로 다시 시도합니다.':'')+(S.data?' 아래는 '+clock(S.lastOk)+'에 받은 내용이며, 연결될 때까지 완료 처리를 할 수 없습니다.':'')+'</span><button type="button" class="btn-sm" data-act="refresh">지금 다시 시도</button></div></div>';
 else if(st==='stale')banner='<div class="banner b-warn" role="status">'+I(ic.clock,16)+'<div><b>예정된 갱신이 이뤄지지 않았습니다</b><span>PC가 절전 중이었거나 연결이 끊겼을 수 있습니다. 아래 목록이 최신이 아닐 수 있습니다.</span><button type="button" class="btn-sm" data-act="refresh">지금 갱신</button></div></div>';
 if(S.welcome)banner+='<div class="banner b-ok" role="status">'+I(ic.check,16)+'<div><b>'+esc(S.store?.name)+'에 연결되었습니다</b><span>이 PC에는 이 매장 공지만 표시됩니다. 매장 변경은 AM이 연결을 해제한 뒤 다시 등록해야 합니다.</span></div></div>';
 if(!s){body='<div class="empty">'+I(ic.refresh,20)+'<p>공지를 불러오는 중입니다.</p></div>';}
 else{const order=[...s.by.overdue,...s.by.today,...s.by.soon,...s.by.recheck,...s.by.pending],recent=s.by.share.filter(n=>n.createdAt?.slice(0,10)>=shift(today,-14));
  const sec=(title,items,cls='')=>items.length?'<section class="sec '+cls+'"><h2>'+title+' <span class="num">'+items.length+'</span></h2>'+items.map(n=>card(n,today)).join('')+'</section>':'';
  body=order.length?sec('처리할 업무',order):'<div class="empty ok">'+I(ic.check,22)+'<p><b>'+(s.by.done.length?'모든 업무를 완료했습니다':'처리할 공지가 없습니다')+'</b><br>'+clock(S.lastOk)+' 서버 확인 결과입니다.</p></div>';
  body+=sec('공유 · 최근 2주',recent,'sec-share');
  if(s.by.done.length)body+='<details class="sec-done"'+(S.doneOpen?' open':'')+'><summary data-act="toggle-done">완료 <span class="num">'+s.by.done.length+'</span></summary>'+s.by.done.map(n=>card(n,today)).join('')+'</details>';}
 const counts=s?'<div class="counts" aria-label="현황">'+[['overdue','기한 초과'],['today','마감 임박'],['open','미완료'],['done','완료']].map(([k,l])=>{const v=k==='open'?s.open.length:k==='today'?s.by.today.length+s.by.soon.length:s.by[k].length;return '<span class="c c-'+k+(v?'':' zero')+'"><b class="num">'+v+'</b>'+l+'</span>';}).join('')+'</div>':'';
 return head(st,true)+counts+'<div class="scroll">'+banner+body+'</div>';}

function head(st,showTools){return '<header class="head"><div class="who"><strong>'+esc(S.store?.name||'CLUSTER 10 매장 알림')+'</strong><span class="sync">'+(S.token?syncLine(st):'기기 등록 전')+'</span></div><div class="tools">'+(showTools?'<button type="button" class="ib'+(S.busy?' is-busy':'')+'" data-act="refresh" aria-label="지금 갱신" title="지금 갱신">'+I(ic.refresh,18)+'</button><button type="button" class="ib" data-act="settings" aria-label="설정" title="설정">'+I(ic.gear,18)+'</button>':'')+'<button type="button" class="ib" data-act="collapse" aria-label="접기" title="접기">'+I(ic.down,18)+'</button></div></header>';}

function registerView(){const revoked=S.error?.kind==='revoked';return head('unregistered',false)+'<div class="scroll reg"><div class="reg-mark">'+I(ic.key,22)+'</div><h2>'+(revoked?'연결이 해제되었습니다':'이 PC를 매장에 등록합니다')+'</h2><p class="lead">'+(revoked?'AM이 이 PC의 연결을 해제했습니다. 계속 쓰려면 AM에게 새 등록코드를 받아 다시 등록해 주세요.':'AM에게 받은 6자리 등록코드를 입력하세요. 코드는 10분 동안 한 번만 쓸 수 있습니다.')+'</p><form id="reg"><label for="code">등록코드 6자리</label><input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" pattern="[0-9 ]*" placeholder="000000"'+(S.regError?' aria-invalid="true" aria-describedby="reg-err"':'')+'>'+(S.regError?'<p class="err" id="reg-err" role="alert">'+esc(S.regError)+'</p>':'')+'<button type="submit" class="btn-primary"'+(S.registering?' disabled':'')+'>'+(S.registering?'<span class="spin" aria-hidden="true"></span>확인 중':'등록')+'</button></form><p class="fine">별도 로그인 없이 점장과 스태프가 함께 씁니다. 등록이 끝나면 연결된 매장 이름이 위에 표시됩니다.</p></div>';}

function settingsView(){const since=S.device?.since?new Date(S.device.since):null;return '<header class="head"><div class="who"><button type="button" class="ib back" data-act="back" aria-label="목록으로">'+I(ic.back,18)+'</button><strong>설정</strong></div><div class="tools"><button type="button" class="ib" data-act="collapse" aria-label="접기">'+I(ic.down,18)+'</button></div></header><div class="scroll set">'
 +'<section class="set-row"><div><b>알림음</b><span>윈도우 알림이 뜰 때 소리를 냅니다. 기본은 꺼짐입니다.</span></div><button type="button" role="switch" aria-checked="'+S.sound+'" class="sw" data-act="sound" aria-label="알림음"><span></span></button></section>'
 +'<section class="set-info"><h3>연결 정보</h3><dl><dt>매장</dt><dd>'+esc(S.store?.name||'')+' <span class="muted">'+esc(S.store?.code||'')+'</span></dd><dt>기기 이름</dt><dd>'+esc(S.device?.label||'매장 PC')+'</dd><dt>등록일</dt><dd>'+(since?since.toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}):'')+'</dd><dt>갱신 시간</dt><dd>'+esc(sync().slots.join(', '))+' · PC 시작·절전 복귀·인터넷 복구·수동 새로고침 때도</dd><dt>버전</dt><dd>'+esc(CFG.version||'')+'</dd></dl><p class="fine">매장 변경은 AM이 연결을 해제한 뒤 새 등록코드로 다시 등록해야 합니다.</p></section></div>';}

let lastSize='';
function render(){const st=status(),app=$('#app');app.dataset.mode=S.mode;app.dataset.state=st;
 if(S.mode==='collapsed')app.innerHTML=pill(st);
 else app.innerHTML='<div class="panel st-'+st+'" role="region" aria-label="매장 알림">'+(!S.token?registerView():S.view==='settings'?settingsView():listView(st))+'</div>';
 requestAnimationFrame(()=>{app.querySelector('.card-msg')?.closest('.card')?.scrollIntoView({block:'nearest'});const el=app.firstElementChild;if(!el)return;const r=el.getBoundingClientRect(),size=S.mode+':'+Math.ceil(r.width)+'x'+Math.ceil(r.height);if(size!==lastSize){lastSize=size;host.resize(S.mode,r.width+24,r.height+24);}});}

// ---------- 동작 ----------
async function mark(id,done){const n=S.data?.notices.find(x=>x.id===id);if(!n||S.saving[id])return;S.saving[id]=1;delete S.cardMsg[id];render();
 try{await api('/widget/api/mark',{id,rev:n.rev,done});S.seen[id]=n.rev;S.saving[id]=0;await refresh('mark');}
 catch(e){S.saving[id]=0;
  if(e.status===409){S.cardMsg[id]={tone:'warn',text:'공지 내용이 바뀌었습니다. 바뀐 내용을 확인한 뒤 다시 눌러 주세요.'};await refresh('changed');}
  else if(e.status===410){S.cardMsg[id]={tone:'warn',text:e.message};await refresh('gone');}
  else if(e.kind==='revoked'||e.kind==='unregistered'){S.error={kind:e.kind,message:e.message};S.token='';persist();}
  else S.cardMsg[id]={tone:'bad',text:(e.kind==='network'?'인터넷 연결 문제로 저장하지 못했습니다.':'서버에 저장하지 못했습니다.')+' 완료로 표시하지 않았습니다.',retry:done};
  render();}}
async function register(code){S.registering=true;S.regError='';render();
 try{const r=await api('/widget/api/register',{code,label:'매장 PC'});S.token=r.token;S.store=r.store;S.device=r.device;S.data=null;S.error=null;S.seen={};S.notified={};S.welcome=true;S.justRegistered=true;persist();S.registering=false;await refresh('register');}
 catch(e){S.registering=false;S.regError=e.kind==='network'?'서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.':e.message;render();$('#code')?.focus();}}
function setMode(m){S.mode=m;if(m==='expanded'){S.view='list';}else{if(S.data)for(const n of S.data.notices)if(!n.done)S.seen[n.id]=Math.max(S.seen[n.id]||0,n.rev);S.welcome=false;S.cardMsg={};persist();}render();}
// 펼쳐서 목록을 본 뒤 접으면 '새 공지' 표시를 끈다(펼치기만 해서는 끄지 않음 → 실수로 열어도 정보 유지)
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b||b.disabled)return;const a=b.dataset.act,id=b.dataset.id;
 if(a==='expand')setMode('expanded');else if(a==='collapse')setMode('collapsed');else if(a==='refresh')refresh('manual');else if(a==='done')mark(id,true);else if(a==='undo')mark(id,false);
 else if(a==='more'){S.open[id]=!S.open[id];render();}else if(a==='link')host.open(b.dataset.url);else if(a==='settings'){S.view='settings';render();}else if(a==='back'){S.view='list';render();}
 else if(a==='sound'){S.sound=!S.sound;persist();render();}else if(a==='toggle-done'){e.preventDefault();S.doneOpen=!S.doneOpen;render();}});
document.addEventListener('submit',e=>{if(e.target.id!=='reg')return;e.preventDefault();const v=String(new FormData(e.target).get('code')||'').replace(/\s/g,'');if(!/^\d{6}$/.test(v)){S.regError='숫자 6자리를 입력해 주세요.';render();$('#code')?.focus();return;}register(v);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.mode==='expanded')setMode('collapsed');});

// ---------- 갱신 일정: 예정 시각 · PC 시작 · 절전 복귀 · 네트워크 복구 ----------
let lastTick=now();
const recent=()=>now()-S.lastOk<dedupe(); // 최근 30분 안에 정상 갱신했으면 자동 갱신 생략
function tick(){const t=now(),gap=t-lastTick;lastTick=t;if(!S.token)return;
 if(gap>90e3){if(!recent())refresh('resume');return render();} // 타이머가 오래 멈춤 = 절전/최대 절전에서 복귀
 if(S.error&&S.error.kind!=='revoked'){if(t>=S.nextRetry)refresh('retry');return;}
 const slot=dueSlot(t);if(slot&&S.lastTry<slot){if(S.lastOk>=slot-dedupe()){S.lastTry=slot;}else return refresh('slot');}
 render();}
setInterval(tick,20e3);
window.addEventListener('online',()=>{if(S.error||!recent())refresh('online');});
if(T?.event)T.event.listen('c10-resume',()=>{if(!recent())refresh('resume');}).catch(()=>{});
window.C10W={S,refresh,setMode,render,status}; // 시험용
render();if(S.token)refresh('startup');
})();
