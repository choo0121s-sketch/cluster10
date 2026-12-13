// 매장 업무 알림 위젯(Windows) 서버 기능.
// - 위젯은 쿠키가 아닌 기기 토큰(Authorization: Bearer)으로만 접근하며, 등록된 한 매장의 공지만 보고 완료할 수 있다.
// - 기기 등록: AM이 매장별 6자리 일회용 등록코드(10분, 1회)를 발급 → 위젯에 입력 → 기기 토큰 발급. 재발급하면 이전 코드는 무효.
// - AM이 연결을 해제하면 다음 요청부터 401(revoked).
const ClusterWidget=(()=>{
 const API=ClusterAPI,PAIR_MS=10*60*1000,TOKEN_RE=/^[A-Za-z0-9_-]{43}$/,PAIR_RE=/^\d{6}$/;
 // 갱신 일정 임시 기준(1개점 시범 후 확정). 영업시간 안에서만 '예정 갱신 누락'을 판단한다.
 const SYNC={open:'09:30',close:'22:30',every:15,grace:10};
 const ORIGINS=['http://tauri.localhost','https://tauri.localhost','tauri://localhost'];
 const fail=(message,status=400,code)=>{const e=Error(message);e.status=status;if(code)e.code=code;throw e;};
 function cors(req,env){const o=req.headers.get('Origin');const dev=String(env.WIDGET_DEV_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);return o&&(ORIGINS.includes(o)||dev.includes(o))?{'Access-Control-Allow-Origin':o,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST','Access-Control-Max-Age':'600','Vary':'Origin'}:{};}
 function out(req,env,v,status=200){return json(v,status,cors(req,env));}
 async function device(req,db){const m=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.get('Authorization')||'');if(!m)fail('등록되지 않은 기기입니다.',401,'unregistered');const row=await db.prepare('SELECT id,code,label,created_at,last_seen,revoked_at FROM cluster_widget_devices WHERE token_hash=?').bind(await digest('widget:'+m[1])).first();if(!row)fail('등록되지 않은 기기입니다.',401,'unregistered');if(row.revoked_at)fail('AM이 이 기기의 연결을 해제했습니다. 다시 등록해 주세요.',401,'revoked');return row;}
 async function storeOf(db,code){const row=await db.prepare('SELECT data FROM cluster_stores WHERE code=?').bind(code).first();const s=row?JSON.parse(row.data):null;if(!s||!s.active||code==='MBM016')fail('이 매장은 현재 운영 대상이 아닙니다. AM에게 문의해 주세요.',403,'store_inactive');return {code,name:s.name};}
 function kst(ms=Date.now()){return new Date(ms+9*3600000).toISOString();}
 async function touch(db,dev){const t=new Date().toISOString();if(!dev.last_seen||Date.parse(t)-Date.parse(dev.last_seen)>5*60*1000)await db.prepare('UPDATE cluster_widget_devices SET last_seen=? WHERE id=?').bind(t,dev.id).run();}
 async function state(db,dev){const store=await storeOf(db,dev.code);await touch(db,dev);const {notices,marks}=await API.noticeList(db,dev.code);const mk=new Map(marks.map(m=>[m.id,m]));
  const list=notices.map(n=>{const m=mk.get(n.id),last=(n.history||[]).filter(h=>h.kind==='major').at(-1);return {id:n.id,type:n.type==='do'?'ack':n.type,title:n.title,body:n.body||'',link:n.link||'',due:n.type==='share'?'':n.due||'',rev:n.rev,createdAt:n.createdAt,changedAt:n.changedAt||null,changeNote:last&&last.recheck?.includes(dev.code)?last.note||'':'',done:!!m?.done,doneAt:m?.done?m.at:null,doneBy:m?.done?(m.name||(m.via==='widget'?'위젯':m.by==='AM'?'AM 대리':'웹')):null,recheck:!!m?.recheck};});
  return {store,device:{id:dev.id,label:dev.label||'',since:dev.created_at},serverTime:new Date().toISOString(),today:kst().slice(0,10),sync:SYNC,notices:list};}
 async function register(req,db,env){const b=await API.body(req,1024),pair=String(b.code||'').replace(/\s/g,'');const now=Date.now(),net='wpair:net:'+await digest(req.headers.get('CF-Connecting-IP')||'shared');
  if(!await reserve(db,net,6,now)||!await reserve(db,'wpair:all',40,now))fail('등록 시도가 많습니다. 15분 뒤 다시 시도해 주세요.',429,'rate_limited');
  if(!PAIR_RE.test(pair))fail('6자리 숫자 등록코드를 입력해 주세요.',400,'bad_code');
  const hash=await digest('pair:'+pair),row=await db.prepare('SELECT code,expires_at FROM cluster_widget_pairs WHERE pair_hash=?').bind(hash).first();
  if(!row||row.expires_at<=now)fail('등록코드가 맞지 않거나 시간이 지났습니다. AM에게 새 코드를 받아 주세요.',401,'bad_code');
  const store=await storeOf(db,row.code),token=randomId(),id=crypto.randomUUID(),t=new Date().toISOString(),label=String(b.label||'').trim().slice(0,40)||'매장 PC';
  // 같은 코드로 두 기기가 등록되지 않도록: 코드를 지우는 한 문장(원자적)이 실제로 지운 경우에만 기기를 만든다.
  const won=await db.prepare('DELETE FROM cluster_widget_pairs WHERE pair_hash=? AND expires_at>? RETURNING code').bind(hash,now).first();if(!won||won.code!==row.code)fail('등록코드가 이미 사용되었습니다. AM에게 새 코드를 받아 주세요.',401,'bad_code');
  await db.batch([db.prepare('INSERT INTO cluster_widget_devices(id,code,token_hash,label,created_at,created_by) VALUES(?,?,?,?,?,?)').bind(id,row.code,await digest('widget:'+token),label,t,'pair'),db.prepare('INSERT INTO cluster_audit(id,actor,action,subject,before_data,after_data,created_at) VALUES(?,?,?,?,NULL,?,?)').bind(crypto.randomUUID(),'widget:'+id,'widget-register',row.code,JSON.stringify({device:id,label}),t)]);
  await db.prepare('DELETE FROM am_login_limits WHERE bucket=?').bind(net).run();
  return {token,store,device:{id,label,since:t}};}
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
 // AM 관리: 등록코드 발급, 기기 목록, 연결 해제 (쿠키 세션 + AM 권한)
 async function amHandle(req,db,user){const {pathname}=new URL(req.url),post=req.method==='POST';if(!pathname.startsWith('/api/am/widget'))return null;API.am(user);
  if(pathname==='/api/am/widget'&&!post){const now=Date.now();await db.prepare('DELETE FROM cluster_widget_pairs WHERE expires_at<=?').bind(now).run();const devices=(await db.prepare('SELECT id,code,label,created_at,last_seen,revoked_at FROM cluster_widget_devices ORDER BY created_at DESC LIMIT 200').all()).results||[];const pending=(await db.prepare('SELECT code,expires_at FROM cluster_widget_pairs').all()).results||[];return json({devices,pending:pending.map(p=>({code:p.code,expiresAt:p.expires_at})),sync:SYNC});}
  if(pathname==='/api/am/widget/pair'&&post){const b=await API.body(req,1024);await storeOf(db,String(b.code||''));const now=Date.now();let pair,hash;for(let i=0;i<8;i++){const n=crypto.getRandomValues(new Uint32Array(1))[0];if(n>=4294000000)continue;pair=String(n%1000000).padStart(6,'0');hash=await digest('pair:'+pair);const clash=await db.prepare('SELECT code FROM cluster_widget_pairs WHERE pair_hash=? AND expires_at>?').bind(hash,now).first();if(!clash)break;pair=null;}if(!pair)fail('코드를 만들지 못했습니다. 다시 눌러 주세요.',503);
   const t=new Date().toISOString(),exp=now+PAIR_MS;await db.batch([db.prepare('INSERT INTO cluster_widget_pairs(code,pair_hash,expires_at,created_at,created_by) VALUES(?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET pair_hash=excluded.pair_hash,expires_at=excluded.expires_at,created_at=excluded.created_at,created_by=excluded.created_by').bind(b.code,hash,exp,t,user.userId),db.prepare('INSERT INTO cluster_audit(id,actor,action,subject,before_data,after_data,created_at) VALUES(?,?,?,?,NULL,?,?)').bind(crypto.randomUUID(),user.userId,'widget-pair-issue',b.code,JSON.stringify({expiresAt:new Date(exp).toISOString()}),t)]);return json({code:b.code,pair,expiresAt:exp});}
  if(pathname==='/api/am/widget/pair/cancel'&&post){const b=await API.body(req,1024);await db.prepare('DELETE FROM cluster_widget_pairs WHERE code=?').bind(String(b.code||'')).run();return json({ok:true});}
  if(pathname==='/api/am/widget/revoke'&&post){const b=await API.body(req,1024);const t=new Date().toISOString();const row=await db.prepare('SELECT id,code,revoked_at FROM cluster_widget_devices WHERE id=?').bind(String(b.id||'')).first();if(!row)fail('기기를 찾을 수 없습니다.',404);if(!row.revoked_at)await db.batch([db.prepare('UPDATE cluster_widget_devices SET revoked_at=?,revoked_by=? WHERE id=?').bind(t,user.userId,row.id),db.prepare('INSERT INTO cluster_audit(id,actor,action,subject,before_data,after_data,created_at) VALUES(?,?,?,?,NULL,?,?)').bind(crypto.randomUUID(),user.userId,'widget-revoke',row.code,JSON.stringify({device:row.id}),t)]);return json({ok:true});}
  return json({error:'not_found'},404);}
 return {handle,amHandle,SYNC};
})();
