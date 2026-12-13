// 매장 업무 알림 위젯(Windows) 서버 기능.
// - 위젯은 쿠키가 아닌 기기 토큰(Authorization: Bearer)으로만 접근하며, 등록된 한 매장의 공지만 보고 완료할 수 있다.
// - 기기 등록: AM이 매장별 6자리 일회용 등록코드(10분, 1회)를 발급 → 위젯에 입력 → 기기 토큰 발급. 재발급하면 이전 코드는 무효.
// - AM이 연결을 해제하면 다음 요청부터 401(revoked).
// - 같은 등록 방식으로 SALES HUB 브라우저도 매장에 등록(kind=web, 쿠키). 공통 계정만으로는 공지 조회·완료 불가.
const ClusterWidget=(()=>{
 const API=ClusterAPI,PAIR_MS=10*60*1000,TOKEN_RE=/^[A-Za-z0-9_-]{43}$/,PAIR_RE=/^\d{6}$/;
 // 갱신 일정(2026-12-13 사용자 결정): 정해진 시각 + PC 시작·절전/네트워크 복귀·수동. AM 설정에서 시각 변경 가능.
 // dedupeMin: 자동 갱신끼리 이 시간 안이면 건너뜀. shiftSplit: 마감 당일 알림의 오전조/오후조 경계.
 const SYNC={slots:['09:30','12:30','16:00','19:30'],dedupeMin:30,grace:10,shiftSplit:'14:00'};
 const WEB_COOKIE='__Host-c10_store',WEB_MAX=400*24*3600;
 async function syncConf(db){const r=await db.prepare("SELECT data FROM cluster_cache WHERE key='settings'").first().catch(()=>null);const w=r?JSON.parse(r.data)?.widgetSync:null;return w&&Array.isArray(w.slots)&&w.slots.length?{...SYNC,...w}:SYNC;}
 function slotsValid(list){return Array.isArray(list)&&list.length>=1&&list.length<=8&&list.every(x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x));}
 const ORIGINS=['http://tauri.localhost','https://tauri.localhost','tauri://localhost'];
 const fail=(message,status=400,code)=>{const e=Error(message);e.status=status;if(code)e.code=code;throw e;};
 function cors(req,env){const o=req.headers.get('Origin');const dev=String(env.WIDGET_DEV_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);return o&&(ORIGINS.includes(o)||dev.includes(o))?{'Access-Control-Allow-Origin':o,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST','Access-Control-Max-Age':'600','Vary':'Origin',...(dev.includes(o)||req.headers.get('Access-Control-Request-Private-Network')?{'Access-Control-Allow-Private-Network':'true'}:{})}:{};}
 function out(req,env,v,status=200){return json(v,status,cors(req,env));}
 async function byToken(db,token,kind){const row=await db.prepare('SELECT id,code,kind,label,created_at,last_seen,revoked_at FROM cluster_widget_devices WHERE token_hash=?').bind(await digest('widget:'+token)).first();return row&&row.kind===kind?row:null;}
 async function device(req,db){const m=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get('Authorization')||'');if(!m)fail('등록되지 않은 기기입니다.',401,'unregistered');const row=await byToken(db,m[1],'widget');if(!row)fail('등록되지 않은 기기입니다.',401,'unregistered');if(row.revoked_at)fail('AM이 이 기기의 연결을 해제했습니다. 다시 등록해 주세요.',401,'revoked');return row;}
 function webToken(req){for(const item of(req.headers.get('Cookie')||'').split(';')){const [k,v]=item.trim().split('=');if(k===WEB_COOKIE&&TOKEN_RE.test(v||''))return v;}return null;}
 async function webDevice(req,db){const t=webToken(req);if(!t)fail('이 PC(브라우저)를 매장에 등록해야 공지를 볼 수 있습니다.',403,'store_unregistered');const row=await byToken(db,t,'web');if(!row)fail('이 PC(브라우저)를 매장에 등록해야 공지를 볼 수 있습니다.',403,'store_unregistered');if(row.revoked_at)fail('AM이 이 브라우저의 매장 연결을 해제했습니다. 새 등록코드로 다시 등록해 주세요.',403,'store_revoked');return row;}
 const webCookie=(token,age)=>WEB_COOKIE+'='+token+'; Path=/; Max-Age='+age+'; HttpOnly; Secure; SameSite=Strict';
 async function storeOf(db,code){const row=await db.prepare('SELECT data FROM cluster_stores WHERE code=?').bind(code).first();const s=row?JSON.parse(row.data):null;if(!s||!s.active||code==='MBM016')fail('이 매장은 현재 운영 대상이 아닙니다. AM에게 문의해 주세요.',403,'store_inactive');return {code,name:s.name};}
 function kst(ms=Date.now()){return new Date(ms+9*3600000).toISOString();}
 async function touch(db,dev){const t=new Date().toISOString();if(!dev.last_seen||Date.parse(t)-Date.parse(dev.last_seen)>5*60*1000)await db.prepare('UPDATE cluster_widget_devices SET last_seen=? WHERE id=?').bind(t,dev.id).run();}
 async function state(db,dev){const store=await storeOf(db,dev.code);await touch(db,dev);const {notices,marks}=await API.noticeList(db,dev.code);const mk=new Map(marks.map(m=>[m.id,m]));
  const list=notices.map(n=>{const m=mk.get(n.id),last=(n.history||[]).filter(h=>h.kind==='major').at(-1);return {id:n.id,type:n.type==='do'?'ack':n.type,title:n.title,body:n.body||'',link:n.link||'',due:n.type==='share'?'':n.due||'',rev:n.rev,createdAt:n.createdAt,changedAt:n.changedAt||null,changeNote:last&&last.recheck?.includes(dev.code)?last.note||'':'',done:!!m?.done,doneAt:m?.done?m.at:null,doneBy:m?.done?(m.via==='am'?'AM 대리':m.name||(m.via==='widget'?'위젯':'웹')):null,recheck:!!m?.recheck};});
  return {store,device:{id:dev.id,label:dev.label||'',since:dev.created_at},serverTime:new Date().toISOString(),today:kst().slice(0,10),sync:await syncConf(db),notices:list};}
 async function register(req,db,env,kind='widget'){const b=await API.body(req,1024),pair=String(b.code||'').replace(/\s/g,'');const now=Date.now(),net='wpair:net:'+await digest(req.headers.get('CF-Connecting-IP')||'shared');
  if(!await reserve(db,net,6,now)||!await reserve(db,'wpair:all',60,now))fail('등록 시도가 많습니다. 15분 뒤 다시 시도해 주세요.',429,'rate_limited');
  if(!PAIR_RE.test(pair))fail('6자리 숫자 등록코드를 입력해 주세요.',400,'bad_code');
  const hash=await digest('pair:'+pair),row=await db.prepare('SELECT code,expires_at FROM cluster_widget_pairs WHERE pair_hash=?').bind(hash).first();
  if(!row||row.expires_at<=now)fail('등록코드가 맞지 않거나 시간이 지났습니다. AM에게 새 코드를 받아 주세요.',401,'bad_code');
  const store=await storeOf(db,row.code),token=randomId(),id=crypto.randomUUID(),t=new Date().toISOString(),label=String(b.label||'').trim().slice(0,40)||(kind==='web'?uaLabel(req):'매장 PC');
  // 같은 코드로 두 기기가 등록되지 않도록: 코드를 지우는 한 문장(원자적)이 실제로 지운 경우에만 기기를 만든다.
  const won=await db.prepare('DELETE FROM cluster_widget_pairs WHERE pair_hash=? AND expires_at>? RETURNING code').bind(hash,now).first();if(!won||won.code!==row.code)fail('등록코드가 이미 사용되었습니다. AM에게 새 코드를 받아 주세요.',401,'bad_code');
  await db.batch([db.prepare('INSERT INTO cluster_widget_devices(id,code,token_hash,kind,label,created_at,created_by) VALUES(?,?,?,?,?,?,?)').bind(id,row.code,await digest('widget:'+token),kind,label,t,'pair'),db.prepare('INSERT INTO cluster_audit(id,actor,action,subject,before_data,after_data,created_at) VALUES(?,?,?,?,NULL,?,?)').bind(crypto.randomUUID(),(kind==='web'?'web:':'widget:')+id,kind==='web'?'web-register':'widget-register',row.code,JSON.stringify({device:id,kind,label}),t)]);
  await db.prepare('DELETE FROM am_login_limits WHERE bucket=?').bind(net).run();
  return {token,store,device:{id,label,since:t}};}
 function uaLabel(req){const u=req.headers.get('User-Agent')||'';const os=/Windows/.test(u)?'Windows':/iPhone|iPad/.test(u)?'iPhone·iPad':/Android/.test(u)?'Android':/Mac OS/.test(u)?'Mac':'기기';const br=/Edg\//.test(u)?'Edge':/Whale/.test(u)?'Whale':/SamsungBrowser/.test(u)?'삼성 인터넷':/Chrome\//.test(u)?'Chrome':/Safari\//.test(u)?'Safari':'브라우저';return os+' · '+br;}
 async function mark(req,db,dev){const b=await API.body(req,2048);await storeOf(db,dev.code);if(typeof b.id!=='string'||!Number.isInteger(b.rev))fail('요청 형식을 확인해 주세요.');const user={userId:'widget:'+dev.id,role:'hub'};
  return API.noticeMark(db,user,{id:b.id,code:dev.code,done:b.done!==false,rev:b.rev,name:b.name},'widget',dev.id);}
 // 위젯 전용 경로(쿠키 세션과 무관). index.js route() 맨 앞에서 호출.
 async function handle(req,env,db){const {pathname}=new URL(req.url);if(!pathname.startsWith('/widget/api/'))return null;
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors(req,env)});
  try{if(pathname==='/widget/api/register'&&req.method==='POST')return out(req,env,await register(req,db,env));
   const dev=await device(req,db);
   if(pathname==='/widget/api/state'&&req.method==='GET')return out(req,env,await state(db,dev));
   if(pathname==='/widget/api/mark'&&req.method==='POST')return out(req,env,await mark(req,db,dev));
   if(pathname==='/widget/api/ping'&&req.method==='GET')return out(req,env,{ok:true,serverTime:new Date().toISOString()});
   return out(req,env,{error:'not_found'},404);}
  catch(e){if(!e.status)console.error('Widget request failed',e?.message||'error');return out(req,env,{error:e.status?e.message:'서버에 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.',code:e.code||(e.status?undefined:'server')},e.status||503);}}
 // SALES HUB(공통 계정) 공지: 등록된 브라우저의 매장만 조회·완료. 화면이 보내는 매장코드는 쓰지 않는다.
 async function hubHandle(req,db,user){const {pathname}=new URL(req.url),post=req.method==='POST';if(user.role!=='hub'||!['/api/notices','/api/notices/mark','/api/notices/register'].includes(pathname))return null;
  try{if(pathname==='/api/notices/register'&&post){const r=await register(req,db,null,'web');return json({store:r.store,device:{id:r.device.id,label:r.device.label}},200,{'Set-Cookie':webCookie(r.token,WEB_MAX)});}
   const dev=await webDevice(req,db),store=await storeOf(db,dev.code);
   if(pathname==='/api/notices'&&!post){await touch(db,dev);return json({store,device:{id:dev.id,label:dev.label,since:dev.created_at},...await API.noticeList(db,dev.code)});}
   if(pathname==='/api/notices/mark'&&post){const b=await API.body(req,2048);return json(await API.noticeMark(db,{userId:'web:'+dev.id,role:'hub'},{id:b.id,code:dev.code,done:b.done===true,rev:b.rev},'web',dev.id));}
   return null;}
  catch(e){if(!e.status)throw e;return json({error:e.message,code:e.code},e.status,e.code==='store_revoked'?{'Set-Cookie':webCookie('',0)}:{});}}
 // AM 관리: 등록코드 발급, 기기 목록, 연결 해제 (쿠키 세션 + AM 권한)
 async function amHandle(req,db,user){const {pathname}=new URL(req.url),post=req.method==='POST';if(!pathname.startsWith('/api/am/widget'))return null;API.am(user);
  if(pathname==='/api/am/widget'&&!post){const now=Date.now();await db.prepare('DELETE FROM cluster_widget_pairs WHERE expires_at<=?').bind(now).run();const devices=(await db.prepare('SELECT id,code,kind,label,created_at,last_seen,revoked_at FROM cluster_widget_devices ORDER BY created_at DESC LIMIT 300').all()).results||[];const pending=(await db.prepare('SELECT code,expires_at FROM cluster_widget_pairs').all()).results||[];return json({devices,pending:pending.map(p=>({code:p.code,expiresAt:p.expires_at})),sync:await syncConf(db)});}
  if(pathname==='/api/am/widget/settings'&&post){const b=await API.body(req,2048);const slots=[...new Set(b.slots||[])].sort();if(!slotsValid(slots))fail('갱신 시각을 09:30 처럼 1~8개 입력해 주세요.');const r=await db.prepare("SELECT data FROM cluster_cache WHERE key='settings'").first();const cur=r?JSON.parse(r.data):{};const next={...cur,widgetSync:{slots}};await db.batch([db.prepare("INSERT INTO cluster_cache(key,data,fetched_at) VALUES('settings',?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data,fetched_at=excluded.fetched_at").bind(JSON.stringify(next),new Date().toISOString()),db.prepare('INSERT INTO cluster_audit(id,actor,action,subject,before_data,after_data,created_at) VALUES(?,?,?,?,?,?,?)').bind(crypto.randomUUID(),user.userId,'settings','widgetSync',JSON.stringify(cur.widgetSync||null),JSON.stringify({slots}),new Date().toISOString())]);return json({ok:true,sync:{...SYNC,slots}});}
  if(pathname==='/api/am/widget/proxy'&&post){const b=await API.body(req,2048);const reason=String(b.reason||'').trim();if(b.done!==false&&!reason)fail('대리 완료 사유를 입력해 주세요.');return json(await API.noticeMark(db,user,{id:b.id,code:String(b.code||''),done:b.done!==false,reason},'am'));}
  if(pathname==='/api/am/widget/pair'&&post){const b=await API.body(req,1024);await storeOf(db,String(b.code||''));const now=Date.now();let pair,hash;for(let i=0;i<8;i++){const n=crypto.getRandomValues(new Uint32Array(1))[0];if(n>=4294000000)continue;pair=String(n%1000000).padStart(6,'0');hash=await digest('pair:'+pair);const clash=await db.prepare('SELECT code FROM cluster_widget_pairs WHERE pair_hash=? AND expires_at>?').bind(hash,now).first();if(!clash)break;pair=null;}if(!pair)fail('코드를 만들지 못했습니다. 다시 눌러 주세요.',503);
   const t=new Date().toISOString(),exp=now+PAIR_MS;await db.batch([db.prepare('INSERT INTO cluster_widget_pairs(code,pair_hash,expires_at,created_at,created_by) VALUES(?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET pair_hash=excluded.pair_hash,expires_at=excluded.expires_at,created_at=excluded.created_at,created_by=excluded.created_by').bind(b.code,hash,exp,t,user.userId),db.prepare('INSERT INTO cluster_audit(id,actor,action,subject,before_data,after_data,created_at) VALUES(?,?,?,?,NULL,?,?)').bind(crypto.randomUUID(),user.userId,'widget-pair-issue',b.code,JSON.stringify({expiresAt:new Date(exp).toISOString()}),t)]);return json({code:b.code,pair,expiresAt:exp});}
  if(pathname==='/api/am/widget/pair/cancel'&&post){const b=await API.body(req,1024);await db.prepare('DELETE FROM cluster_widget_pairs WHERE code=?').bind(String(b.code||'')).run();return json({ok:true});}
  if(pathname==='/api/am/widget/revoke'&&post){const b=await API.body(req,1024);const t=new Date().toISOString();const row=await db.prepare('SELECT id,code,revoked_at FROM cluster_widget_devices WHERE id=?').bind(String(b.id||'')).first();if(!row)fail('기기를 찾을 수 없습니다.',404);if(!row.revoked_at)await db.batch([db.prepare('UPDATE cluster_widget_devices SET revoked_at=?,revoked_by=? WHERE id=?').bind(t,user.userId,row.id),db.prepare('INSERT INTO cluster_audit(id,actor,action,subject,before_data,after_data,created_at) VALUES(?,?,?,?,NULL,?,?)').bind(crypto.randomUUID(),user.userId,'widget-revoke',row.code,JSON.stringify({device:row.id}),t)]);return json({ok:true});}
  return json({error:'not_found'},404);}
 return {handle,amHandle,hubHandle,SYNC};
})();
