// 인건비 관리 서버(1차). 저장하는 것은 월·일별 집계와 승인 이력뿐이다. 엑셀 원본·직원 이름·개인 급여는 받지 않는다.
const ClusterLaborAPI=(()=>{
 const D=ClusterDomain,L=ClusterLabor,{q,all,now,uid,body,am,stores,storeAllowed}=ClusterAPI;
 const err=(m,status=400)=>{const e=Error(m);e.status=status;throw e;};
 const isDup=e=>/UNIQUE|constraint/i.test(String(e?.message||''));
 const text=(v,max)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,max);
 // 사유 메모에 주민번호·전화번호·계좌처럼 보이는 숫자가 있으면 저장하지 않는다.
 const memoOf=v=>{const t=text(v,200);if(/\d{6}\s*-?\s*[1-4]\d{6}|01\d[\s-]?\d{3,4}[\s-]?\d{4}|\d{3,}-\d{2,}-\d{4,}/.test(t))err('메모에 전화번호·주민번호 같은 개인정보는 적을 수 없습니다.');if(/[가-힣]{2,3}\s?(?<!날)씨(?![가-힣])|(월급|급여|연봉|시급|일당)\D{0,4}\d/.test(t))err('메모에 직원 이름이나 개인 급여는 적지 마세요. ‘스태프 1명’처럼 직책과 인원으로 적어 주세요.');return t;};
 const only=(b,keys)=>{const x=Object.keys(b).filter(k=>!keys.includes(k));if(x.length)err('허용되지 않은 항목이 포함되어 있습니다.');};
 const monthOk=m=>{if(!D.validMonth(m))err('적용 연월을 확인해 주세요.');return m;};
 const clean=(p,m)=>{try{return L.cleanPlan(p,m);}catch(e){err(e.message);}};
 const audit=(db,user,action,subject,after)=>q(db,'INSERT INTO cluster_audit(id,actor,action,subject,before_data,after_data,created_at) VALUES(?,?,?,?,?,?,?)',uid(),user.userId,action,subject,null,JSON.stringify(after),now());
 const planRow=(r,data)=>({id:r.id,seq:r.seq,kind:r.kind,status:r.status,base:r.base_id,from:r.effective_from,createdAt:r.created_at,by:r.created_by,decidedAt:r.decided_at,meta:JSON.parse(r.meta),...(data?{data:JSON.parse(data)}:{})});
 const metaOf=(p,extra={})=>({sum:L.sum(p.cost),hours:L.sum(p.hours),staff:p.staff,plan:p.plan,...extra});
 const PLAN_COLS='id,code,month,seq,kind,status,base_id,effective_from,meta,created_at,created_by,decided_at';

 async function load(db,month,code=''){const w=code?' AND code=?':'',a=code?[month,code]:[month];
  const [B,P,C]=await Promise.all([all(db,'SELECT code,seq,budget,rate,kind,note,created_at FROM cluster_labor_budgets WHERE month=?'+w+' ORDER BY code,seq',...a),all(db,'SELECT '+PLAN_COLS+' FROM cluster_labor_plans WHERE month=?'+w+" AND status<>'replaced' ORDER BY code,created_at",...a),all(db,'SELECT code,date,data,created_at FROM cluster_labor_checks WHERE month=?'+w+' ORDER BY date',...a)]);
  const out=new Map(),at=c=>out.get(c)||out.set(c,{code:c,budget:null,budgets:[],initial:null,current:null,pending:null,history:[],checks:[]}).get(c),need=new Set();
  for(const r of B){const o=at(r.code);o.budgets.push({seq:r.seq,budget:r.budget,rate:r.rate,kind:r.kind,note:r.note,at:r.created_at});o.budget=o.budgets.at(-1);}
  for(const r of P){const o=at(r.code),x=planRow(r);o.history.push(x);if(x.status==='pending')o.pending=x;if(x.status==='approved'){if(!o.current||x.seq>o.current.seq)o.current=x;if(x.kind==='initial'&&(!o.initial||x.seq>o.initial.seq))o.initial=x;}}
  for(const o of out.values())for(const x of [o.initial,o.current,o.pending])if(x)need.add(x.id);
  if(need.size){const data=new Map((await all(db,'SELECT id,data FROM cluster_labor_plans WHERE id IN (SELECT value FROM json_each(?))',JSON.stringify([...need]))).map(r=>[r.id,JSON.parse(r.data)]));for(const o of out.values())for(const k of ['initial','current','pending'])if(o[k])o[k]={...o[k],data:data.get(o[k].id)};}
  for(const r of C)at(r.code).checks.push({date:r.date,at:r.created_at,...JSON.parse(r.data)});
  return out;}
 const one=async(db,month,code)=>(await load(db,month,code)).get(code)||{code,budget:null,budgets:[],initial:null,current:null,pending:null,history:[],checks:[]};

 // 본사 가용인건비: 매장별로 버전을 쌓는다(정정해도 이전 값은 남는다).
 async function budgets(db,user,b){am(user);only(b,['month','rows','correct','note']);const month=monthOk(b.month),rows=Array.isArray(b.rows)?b.rows:[];if(!rows.length||rows.length>40)err('등록할 매장을 확인해 주세요.');const valid=new Set((await stores(db)).filter(s=>s.active&&s.code!=='MBM016').map(s=>s.code)),seen=new Set();
  for(const r of rows){only(r,['code','budget','rate']);if(!valid.has(r.code)||seen.has(r.code))err('담당 매장이 아니거나 두 번 들어 있는 매장이 있습니다.');seen.add(r.code);if(!D.finite(r.budget)||r.budget<=0||r.budget>1e11)err('가용인건비를 확인해 주세요.');if(!D.finite(r.rate)||r.rate<=0||r.rate>=1)err('목표 인건비율을 확인해 주세요.');}
  const cur=new Map((await all(db,'SELECT code,seq,budget,rate FROM cluster_labor_budgets WHERE month=? ORDER BY seq',month)).map(r=>[r.code,r])),t=now(),note=memoOf(b.note),writes=[],done={added:[],corrected:[],same:[]};
  for(const r of rows){const o=cur.get(r.code);if(o&&o.budget===r.budget&&o.rate===r.rate){done.same.push(r.code);continue;}if(o&&b.correct!==true)err('이미 등록된 매장이 있습니다. 값이 바뀌었다면 정정 등록으로 저장해 주세요.',409);const seq=(o?.seq||0)+1;(o?done.corrected:done.added).push(r.code);writes.push(q(db,'INSERT INTO cluster_labor_budgets(id,code,month,seq,budget,rate,kind,note,created_at,created_by) VALUES(?,?,?,?,?,?,?,?,?,?)',r.code+'|'+month+'|'+seq,r.code,month,seq,r.budget,r.rate,o?'correct':'initial',o?note:'',t,user.userId));}
  if(writes.length){writes.push(audit(db,user,'labor-budget',month,{added:done.added,corrected:done.corrected}));try{await db.batch(writes);}catch(e){if(isDup(e))err('다른 화면에서 먼저 저장했습니다. 새로고침해 주세요.',409);throw e;}}
  return {ok:true,...done};}

 // 승인된 계획을 한 버전 더한다. 화면에서 본 현재 계획(base)이 그대로일 때만 저장된다.
 async function put(db,user,{code,month,kind,data,meta,from='',base,seq,action,id=uid(),fromPending=''}){const t=now(),guard=uid(),W=[q(db,"INSERT INTO cluster_commit_guard(id,ok) SELECT ?,CASE WHEN COALESCE((SELECT id FROM cluster_labor_plans WHERE code=? AND month=? AND status='approved' ORDER BY seq DESC LIMIT 1),'')=? AND (?='' OR EXISTS(SELECT 1 FROM cluster_labor_plans WHERE id=? AND status='pending')) THEN 1 ELSE 0 END",guard,code,month,base,fromPending,fromPending)];
  if(fromPending)W.push(q(db,"UPDATE cluster_labor_plans SET status='approved',seq=?,data=?,meta=?,base_id=?,decided_at=?,decided_by=? WHERE id=?",seq,JSON.stringify(data),JSON.stringify(meta),base,t,user.userId,fromPending));
  else W.push(q(db,'INSERT INTO cluster_labor_plans(id,code,month,seq,kind,status,base_id,effective_from,data,meta,created_at,created_by,decided_at,decided_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id,code,month,seq,kind,'approved',base,from,JSON.stringify(data),JSON.stringify(meta),t,user.userId,t,user.userId));
  W.push(audit(db,user,action,code+'|'+month,{seq,kind,sum:meta.sum,from}),q(db,'DELETE FROM cluster_commit_guard WHERE id=?',guard));
  try{await db.batch(W);}catch(e){if(isDup(e))err('그 사이 현재 계획이나 요청 상태가 바뀌었습니다. 새로고침해서 다시 비교해 주세요.',409);throw e;}return {ok:true,id:fromPending||id,seq};}

 function gate(plan,checks,confirmed){let list=L.cleanChecks(checks);const has=id=>list.some(c=>c.id===id),total=L.sum(plan.cost);if(Math.abs(total-(plan.plan??NaN))>L.TOL&&!has('diff'))list=[...list,{id:'diff'}];if(Math.abs(total-(plan.rowTotal??total))>L.TOL&&!has('daysum'))list=[...list,{id:'daysum'}];const lv=L.levelOf(list);if(lv==='stop')err('등록할 수 없는 문제가 남아 있습니다. 파일을 고쳐 다시 올려 주세요.');if(lv!=='ok'&&confirmed!==true)err('확인이 필요한 항목이 있습니다. 내용을 확인한 뒤 등록해 주세요.');return list.filter(c=>!['same','replace','pastold'].includes(c.id));}
 const fromOk=(from,month)=>{if(!D.validDate(from)||!from.startsWith(month))err('변경 적용일을 확인해 주세요.');return from;};

 // MWS 등록(AM): 처음 등록·월초 계획 정정·AM 직접 변경
 async function register(db,user,b){am(user);only(b,['code','month','mode','plan','checks','confirmed','base','from','past','note']);const month=monthOk(b.month);await storeAllowed(db,user,b.code,true);if(b.code==='MBM016')err('담당 매장이 아닙니다.');const plan=clean(b.plan,month),checks=gate(plan,b.checks,b.confirmed),S=await one(db,month,b.code),cur=S.current,base=cur?.id||'';
  if((b.base||'')!==base)err('그 사이 현재 계획이 바뀌었습니다. 새로고침해서 다시 확인해 주세요.',409);if(cur&&L.samePlan(plan,cur.data))return {ok:true,same:true,seq:cur.seq};
  if(b.mode==='change'){if(!cur)err('먼저 월초 계획을 등록해 주세요.');const from=fromOk(b.from,month),c=L.compare(cur.data,plan,from),past=b.past===true,data=past?{...plan}:c.merged;return put(db,user,{code:b.code,month,kind:'am-change',data,meta:metaOf(data,{checks:L.nextChecks(checks,cur,c,past),note:memoOf(b.note),past,pastDiff:c.pastDiff,carry:past?0:c.carry,file:L.sum(plan.cost)}),from,base,seq:cur.seq+1,action:'labor-plan'});}
  if(b.mode!=='initial')err('등록 구분을 확인해 주세요.');if(cur&&cur.kind!=='initial')err('이미 승인된 변경 계획이 있어 월초 계획은 고칠 수 없습니다. ‘현재 계획 변경’으로 등록해 주세요.',409);
  return put(db,user,{code:b.code,month,kind:'initial',data:plan,meta:metaOf(plan,{checks,...(cur?{fix:true}:{})}),base,seq:(cur?.seq||0)+1,action:'labor-plan'});}

 // 점장 변경 요청: 승인 전까지 현재 계획에는 아무 영향이 없다.
 async function request(db,user,b){only(b,['code','month','plan','checks','from','reason','memo','base']);const month=monthOk(b.month);await storeAllowed(db,user,b.code,true);if(month<D.today().slice(0,7))err('지난달 계획은 변경 요청할 수 없습니다. AM에게 문의해 주세요.');if(!L.REASONS.includes(b.reason))err('변경 사유를 선택해 주세요.');const plan=clean(b.plan,month),from=fromOk(b.from,month),checks=gate(plan,b.checks,true),memo=memoOf(b.memo),S=await one(db,month,b.code);
  if(!S.current)err('등록된 월초 계획이 없습니다. AM에게 먼저 등록을 요청해 주세요.',409);if((b.base||'')!==S.current.id)err('그 사이 현재 계획이 바뀌었습니다. 새로고침한 뒤 다시 비교해 주세요.',409);
  if(S.pending)err(L.samePlan(plan,S.pending.data)?'같은 내용의 요청이 이미 승인을 기다리고 있습니다.':'먼저 보낸 요청이 승인을 기다리고 있습니다. 취소한 뒤 다시 보내 주세요.',409);if(L.samePlan(plan,S.current.data))err('현재 계획과 내용이 같습니다. 수정한 파일이 맞는지 확인해 주세요.');
  const c=L.compare(S.current.data,plan,from),id=uid(),t=now();
  try{await db.batch([q(db,'INSERT INTO cluster_labor_plans(id,code,month,seq,kind,status,base_id,effective_from,data,meta,created_at,created_by) VALUES(?,?,?,0,?,?,?,?,?,?,?,?)',id,b.code,month,'change','pending',S.current.id,from,JSON.stringify(plan),JSON.stringify(metaOf(plan,{checks,reason:b.reason,memo,pastDiff:c.pastDiff,before:c.before,after:c.after})),t,user.userId),audit(db,user,'labor-request',b.code+'|'+month,{reason:b.reason,from,before:c.before,after:c.after})]);}catch(e){if(isDup(e))err('이미 승인을 기다리는 요청이 있습니다.',409);throw e;}
  return {ok:true,id};}
 async function pendingOf(db,id){const r=await q(db,'SELECT * FROM cluster_labor_plans WHERE id=?',String(id||'')).first();if(!r)err('요청을 찾을 수 없습니다.',404);if(r.status!=='pending')err('이미 처리된 요청입니다. 새로고침해 주세요.',409);return r;}
 async function close(db,user,r,status,extra,action){const t=now(),guard=uid();try{await db.batch([q(db,"INSERT INTO cluster_commit_guard(id,ok) SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM cluster_labor_plans WHERE id=? AND status='pending') THEN 1 ELSE 0 END",guard,r.id),q(db,'UPDATE cluster_labor_plans SET status=?,meta=?,decided_at=?,decided_by=? WHERE id=?',status,JSON.stringify({...JSON.parse(r.meta),...extra}),t,user.userId,r.id),audit(db,user,action,r.code+'|'+r.month,extra),q(db,'DELETE FROM cluster_commit_guard WHERE id=?',guard)]);}catch(e){if(isDup(e))err('이미 처리된 요청입니다. 새로고침해 주세요.',409);throw e;}return {ok:true};}
 async function cancel(db,user,b){only(b,['id','code']);const r=await pendingOf(db,b.id);if(r.code!==b.code)err('다른 매장의 요청입니다.',403);await storeAllowed(db,user,r.code,true);return close(db,user,r,'cancelled',{},'labor-cancel');}
 async function decide(db,user,b){am(user);only(b,['id','approve','past','base','note']);const r=await pendingOf(db,b.id);if(b.approve!==true){const why=memoOf(b.note);if(!why)err('반려 사유를 적어 주세요.');return close(db,user,r,'rejected',{reject:why},'labor-reject');}
  const S=await one(db,r.month,r.code),cur=S.current;if(!cur||b.base!==cur.id)err('요청을 비교하는 동안 현재 계획이 바뀌었습니다. 새로고침해서 다시 비교해 주세요.',409);const next=JSON.parse(r.data),c=L.compare(cur.data,next,r.effective_from),past=b.past===true,data=past?{...next}:c.merged,old=JSON.parse(r.meta);
  return put(db,user,{code:r.code,month:r.month,kind:'change',data,meta:{...old,...metaOf(data),checks:L.nextChecks(old.checks,cur,c,past),past,pastDiff:c.pastDiff,carry:past?0:c.carry,before:c.before,after:L.sum(data.cost),file:L.sum(next.cost)},from:r.effective_from,base:cur.id,seq:cur.seq+1,action:'labor-approve',fromPending:r.id});}
 async function restore(db,user,b){am(user);only(b,['id','base','from','note']);const r=await q(db,"SELECT * FROM cluster_labor_plans WHERE id=? AND status='approved'",String(b.id||'')).first();if(!r)err('되돌릴 승인 계획을 찾을 수 없습니다.',404);const S=await one(db,r.month,r.code),cur=S.current;if(b.base!==cur.id)err('그 사이 현재 계획이 바뀌었습니다. 새로고침해 주세요.',409);if(cur.id===r.id)err('이미 현재 적용 중인 계획입니다.');
  const old=JSON.parse(r.data),was=JSON.parse(r.meta).checks||[],from=b.from?fromOk(b.from,r.month):'',data=from?L.merge(cur.data,old,from):old,checks=from?L.nextChecks(was,cur,L.compare(cur.data,old,from),false):was;return put(db,user,{code:r.code,month:r.month,kind:'restore',data,meta:metaOf(data,{checks,ref:r.seq,note:memoOf(b.note)}),from,base:cur.id,seq:cur.seq+1,action:'labor-restore'});}

 // 수요일 점검 기록: 화요일까지 마감이 끝난 매장만 한 번 저장하고 이후 고치지 않는다(INSERT … DO NOTHING).
 // 부르는 때: 인건비 화면을 열 때, 실적을 저장한 직후, 예약 실행(배포 후 Cloudflare Cron). 한 번에 최대 LIMIT건만 계산한다(무료 등급 CPU 10ms 안). 남은 매장은 다음 호출에서 이어서 기록한다.
 const LIMIT=4;
 async function tick(db,codes=null){const today=D.today(),weds=L.wednesdays(today),months=[...new Set(weds.map(w=>D.plus(w,-1).slice(0,7)))],J=JSON.stringify;
  const heads=await all(db,"SELECT id,code,month,seq,kind,decided_at,json_extract(meta,'$.checks') AS checks FROM cluster_labor_plans WHERE status='approved' AND month IN (SELECT value FROM json_each(?))"+(codes?' AND code IN (SELECT value FROM json_each(?))':'')+' ORDER BY code,seq',J(months),...(codes?[J(codes)]:[]));if(!heads.length)return {saved:0};
  const have=new Set((await all(db,'SELECT code,date FROM cluster_labor_checks WHERE date>=?',weds.at(-1))).map(r=>r.code+'|'+r.date)),by=new Map();for(const h of heads){const k=h.code+'|'+h.month;(by.get(k)||by.set(k,[]).get(k)).push(h);}
  let jobs=[];for(const w of weds)for(const [k,list] of by){const [code,month]=k.split('|');if(D.plus(w,-1).slice(0,7)!==month||have.has(code+'|'+w))continue;if(L.kst(list[0].decided_at)>=D.plus(w,7))continue;jobs.push({w,code,month,list});}if(!jobs.length)return {saved:0};
  const cs=[...new Set(jobs.map(j=>j.code))],ms=[...new Set(jobs.map(j=>j.month))].sort();
  const [rows,bud]=await Promise.all([all(db,"SELECT code,date,json_extract(data,'$.manualActual') AS manualActual,json_extract(data,'$.fposActual') AS fposActual,json_extract(data,'$.target') AS target,json_extract(data,'$.prior') AS prior,json_extract(data,'$.closed') AS closed,json_extract(data,'$.closedHint') AS closedHint FROM cluster_daily WHERE date>=? AND date<=? AND code IN (SELECT value FROM json_each(?))",ms[0]+'-01',ms.at(-1)+'-31',J(cs)),all(db,'SELECT code,month,seq,budget,rate,created_at FROM cluster_labor_budgets WHERE month IN (SELECT value FROM json_each(?)) AND code IN (SELECT value FROM json_each(?)) ORDER BY seq',J(ms),J(cs))]);
  const flag=v=>v===1?true:v===0?false:undefined,R=new Map();for(const r of rows){const k=r.code+'|'+r.date.slice(0,7),o={date:r.date,target:r.target,prior:r.prior,manualActual:r.manualActual,fposActual:r.fposActual};if(flag(r.closed)!==undefined)o.closed=flag(r.closed);if(flag(r.closedHint)!==undefined)o.closedHint=flag(r.closedHint);(R.get(k)||R.set(k,[]).get(k)).push(o);}
  // 월 목표가 비었거나 휴무일 목표가 남았거나 본사 기준이 없는 매장은 기다린다. 먼저 걸러야 다른 매장의 기록 차례를 막지 않는다.
  const ready=j=>{const list=R.get(j.code+'|'+j.month)||[];return list.length===D.days(j.month)&&list.every(r=>D.finite(r.target))&&!L.shutTargets(list).length&&bud.some(b=>b.code===j.code&&b.month===j.month);};
  // 마감이 안 된 매장은 계산 전에 거른다(무료 요금제 CPU 절약).
  jobs=jobs.filter(j=>{const tue=D.plus(j.w,-1),m=new Map((R.get(j.code+'|'+j.month)||[]).map(r=>[r.date,r]));return D.between(j.month+'-01',tue).every(d=>{const r=m.get(d);return r&&(D.finite(D.actual(r))||D.isClosed(r));})&&ready(j);}).slice(0,LIMIT);if(!jobs.length)return {saved:0};
  const ids=[...new Set(jobs.flatMap(j=>j.list.map(h=>h.id)))],data=new Map((await all(db,'SELECT id,data FROM cluster_labor_plans WHERE id IN (SELECT value FROM json_each(?))',J(ids))).map(r=>[r.id,JSON.parse(r.data)])),out=[],t=now();
  for(const j of jobs){const x=L.check({wed:j.w,rows:R.get(j.code+'|'+j.month)||[],plans:j.list.map(h=>({id:h.id,seq:h.seq,kind:h.kind,decidedAt:h.decided_at,checks:JSON.parse(h.checks||'[]'),data:data.get(h.id)})),budgets:bud.filter(b=>b.code===j.code&&b.month===j.month).map(b=>({budget:b.budget,rate:b.rate,createdAt:b.created_at}))});if(x.record)out.push({code:j.code,date:j.w,month:j.month,data:JSON.stringify(x.record),created_at:t});}
  if(out.length)await q(db,"INSERT INTO cluster_labor_checks(code,date,month,data,created_at) SELECT json_extract(value,'$.code'),json_extract(value,'$.date'),json_extract(value,'$.month'),json_extract(value,'$.data'),json_extract(value,'$.created_at') FROM json_each(?) WHERE 1 ON CONFLICT(code,date) DO NOTHING",J(out)).run();return {saved:out.length};}
 const quiet=async(db,codes)=>{try{return await tick(db,codes);}catch(e){console.warn('Labor check skipped',e?.name||'Error');return {saved:0};}};

 async function handle(req,env,user){const url=new URL(req.url),path=url.pathname;if(path!=='/api/labor'&&!path.startsWith('/api/labor/')&&path!=='/api/am/labor'&&!path.startsWith('/api/am/labor/'))return null;const db=env.DB?.withSession?.('first-primary')??env.DB,post=req.method==='POST',P=url.searchParams;if(path.startsWith('/api/am/'))am(user);
  if(path==='/api/labor'&&!post){const code=P.get('code'),month=monthOk(P.get('month'));await storeAllowed(db,user,code);await quiet(db,[code]);return json(await one(db,month,code));}
  if(path==='/api/labor/tick'&&post){const b=await body(req,512);await storeAllowed(db,user,b.code);return json(await quiet(db,[b.code]));}
  if(path==='/api/labor/request'&&post)return json(await request(db,user,await body(req,32768)));
  if(path==='/api/labor/cancel'&&post)return json(await cancel(db,user,await body(req,1024)));
  if(path==='/api/am/labor'&&!post){const month=monthOk(P.get('month'));await quiet(db,null);const m=await load(db,month);const pend=await all(db,"SELECT code,month FROM cluster_labor_plans WHERE status='pending'");return json({month,stores:[...m.values()],pending:pend});}
  if(path==='/api/am/labor/budgets'&&post)return json(await budgets(db,user,await body(req,16384)));
  if(path==='/api/am/labor/plan'&&post)return json(await register(db,user,await body(req,32768)));
  if(path==='/api/am/labor/decide'&&post)return json(await decide(db,user,await body(req,2048)));
  if(path==='/api/am/labor/restore'&&post)return json(await restore(db,user,await body(req,2048)));
  return json({error:'not_found'},404);}
 return {handle,tick};
})();
