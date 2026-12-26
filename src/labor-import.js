'use strict';
// 인건비 엑셀 읽기(브라우저 안에서만 실행). 결과로 내보내는 것은 합계·일별 집계와 검사 결과뿐이다.
// 직원 이름은 읽지 않고, 개인별 금액·입퇴사일은 이 파일 밖으로 나가지 않는다. 위치는 엑셀 행 번호로만 알려 준다.
globalThis.ClusterLaborImport=(()=>{
 const D=globalThis.ClusterDomain,L=globalThis.ClusterLabor;
 const norm=v=>String(v??'').replace(/\s/g,''),codeRE=/^[A-Z]{3}\d{3}$/,near=(a,b,t=1)=>Math.abs(a-b)<=t;
 const col=i=>{let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
 const fail=m=>{throw Error(m);};
 function open(X,bytes,opt={}){try{return X.read(bytes,{type:'array',dense:true,cellFormula:false,cellHTML:false,cellText:false,...opt});}catch(e){fail(/password|encrypt/i.test(e?.message||'')?'암호가 걸린 파일입니다. 암호를 풀고 다시 저장해 주세요.':'엑셀 파일을 읽을 수 없습니다. 파일을 열어 다시 저장한 뒤 올려 주세요.');}}
 // 셀 접근: v()=값, num()=숫자만, err()=수식 오류
 function grid(ws){const d=ws?.['!data']||ws||[],cell=(r,c)=>d[r]?.[c];return {rows:d.length,cell,v:(r,c)=>{const x=cell(r,c);return x&&x.t!=='e'&&x.t!=='z'?x.v:null;},num:(r,c)=>{const x=cell(r,c);return x&&x.t==='n'&&Number.isFinite(x.v)?x.v:null;},err:(r,c)=>cell(r,c)?.t==='e',filled:(r,c)=>{const x=cell(r,c);return !!x&&x.t!=='z'&&(x.t==='e'||(x.v!==null&&x.v!==undefined&&String(x.v).trim()!==''));},width:r=>d[r]?.length||0};}
 const isoOf=(serial,d1904)=>typeof serial==='number'&&serial>20000&&serial<80000?new Date(Date.UTC(1899,11,30)+(Math.floor(serial)+(d1904?1462:0))*864e5).toISOString().slice(0,10):'';
 function find(g,test,r0=0,r1=30,c0=0,c1=60){for(let r=r0;r<Math.min(r1,g.rows);r++)for(let c=c0;c<Math.min(c1,g.width(r));c++)if(test(norm(g.v(r,c)),r,c))return {r,c};return null;}

 // ── 매장 인식 ── 코드가 있으면 코드, 없으면 매장명(띄어쓰기·'점'·지역·표기 차이 무시)
 const nameKey=s=>norm(s).replace(/백화점|\(.*?\)|탑텐|TOPTEN10?|키즈|복합점?/gi,'').replace(/점$/,'');
 const nameKeys=s=>{const k=nameKey(s),out=new Set([k]);for(const r of ['부산','울산']){if(k.startsWith(r)&&k.length>r.length+1)out.add(k.slice(r.length));if(k.endsWith(r)&&k.length>r.length+1)out.add(k.slice(0,-r.length)+r);}return [...out].filter(x=>x.length>=2);};
 function byName(name,stores){const a=nameKeys(name);if(!a.length)return [];const hit=stores.filter(s=>[s.name,...(s.names||[])].some(n=>nameKeys(n).some(k=>a.includes(k))));if(hit.length)return hit;
  const k=nameKey(name);return k.length<3?[]:stores.filter(s=>[s.name,...(s.names||[])].some(n=>{const q=nameKey(n);return q.length>=3&&(k.includes(q)||q.includes(k));}));}

 // ── 본사 가용인건비 파일 ── 열 위치가 아니라 제목(매장코드·가용인건비·인건비율)으로 찾는다.
 const monthIn=t=>{let m=/(20\d\d|\d\d)\s*[년.\-/]\s*(1[0-2]|0?[1-9])\s*(월|$|[.\-/])/.exec(t);if(m)return (m[1].length===2?'20'+m[1]:m[1])+'-'+m[2].padStart(2,'0');return '';};
 function hq(X,bytes,{stores,name=''}){const wb=open(X,bytes),d1904=!!wb.Workbook?.WBProps?.date1904;let found=null,inside='';
  for(const sn of wb.SheetNames){const g=grid(wb.Sheets[sn]);for(let r=0;r<Math.min(40,g.rows);r++){let cc=-1,nc=-1,bc=-1,rc=-1;for(let c=0;c<Math.min(80,g.width(r));c++){const t=norm(g.v(r,c));if(cc<0&&/^매장코드|^점포코드|^코드$/.test(t))cc=c;else if(nc<0&&/^매장명|^점포명/.test(t))nc=c;else if(bc<0&&/가용.*인건비|인건비.*가용/.test(t)&&!/율/.test(t))bc=c;else if(rc<0&&/인건비율|인건비비율|목표율/.test(t))rc=c;}
    if(cc>=0&&bc>=0&&rc>=0){if(found)fail('가용인건비 표가 두 곳 이상 있어 어느 것을 쓸지 정할 수 없습니다. 한 시트만 남겨 다시 올려 주세요.');found={g,r,cc,nc,bc,rc,sn};break;}}}
  if(!found)fail('매장코드 · 가용인건비 · 인건비율 제목을 찾지 못했습니다. 본사 가용인건비 파일이 맞는지 확인해 주세요.');
  const {g,r:hr,cc,nc,bc,rc}=found;inside=monthIn(found.sn);for(let r=0;r<hr&&!inside;r++)for(let c=0;c<g.width(r)&&!inside;c++){const v=g.v(r,c);inside=typeof v==='string'?monthIn(v):g.cell(r,c)?.t==='n'?isoOf(v,d1904).slice(0,7):'';}
  const seen=new Map();let total=0;for(let r=hr+1;r<g.rows;r++){const code=norm(g.v(r,cc)).toUpperCase();if(!codeRE.test(code))continue;total++;(seen.get(code)||seen.set(code,[]).get(code)).push(r);}
  const ratio=(r)=>{let v=g.num(r,rc);if(v===null){const t=norm(g.v(r,rc));if(/^\d+(\.\d+)?%$/.test(t))v=parseFloat(t)/100;}return v;};
  const rows=stores.map(s=>{const at=seen.get(s.code)||[],o={code:s.code,ok:false,issues:[]};if(!at.length){o.issues.push('파일에 이 매장이 없습니다');return o;}
   const r=at[0],budget=g.num(r,bc),rate=ratio(r);o.name=nc>=0?String(g.v(r,nc)??'').trim().slice(0,40):'';o.row=r+1;
   if(at.length>1)o.issues.push('같은 매장코드가 '+at.length+'번 있습니다('+at.map(x=>x+1+'행').join(', ')+')');
   if(g.err(r,bc)||g.err(r,rc))o.issues.push('수식 오류가 있습니다('+(r+1)+'행)');else{if(budget===null)o.issues.push('가용인건비가 비어 있습니다('+(r+1)+'행)');else if(!(budget>0))o.issues.push('가용인건비가 0원 이하입니다('+(r+1)+'행)');if(rate===null)o.issues.push('인건비율이 비어 있습니다('+(r+1)+'행)');else if(!(rate>0&&rate<1))o.issues.push('인건비율 단위를 확인해 주세요('+(r+1)+'행)');}
   o.ok=!o.issues.length;o.budget=budget;o.rate=rate;o.nameDiff=!!o.name&&!byName(o.name,[s]).length;return o;});
  return {type:'labor-hq',month:inside,fileMonth:monthIn(name.replace(/_/g,' ')),total,rows};}

 // ── MWS ── 고른 연월과 '월 시작일'이 같은 시트를 찾는다(파일명·열려 있던 시트는 보지 않는다).
 function mwsHead(g,d1904){const s=find(g,t=>t==='월시작일',0,14,0,40),e=find(g,t=>t==='월마감일',0,14,0,40);if(!s||!e)return null;const cc=s.c-9,h={start:isoOf(g.num(s.r,s.c+1),d1904),end:isoOf(g.num(e.r,e.c+1),d1904),code:'',name:'',r:s.r,c:s.c};
  for(let r=0;r<10&&!h.code;r++)for(let c=0;c<Math.min(30,g.width(r));c++){const t=norm(g.v(r,c)).toUpperCase();if(codeRE.test(t)){h.code=t;break;}}
  const nm=cc>=0?g.v(s.r+1,cc):null;h.name=typeof nm==='string'&&!/매장명/.test(nm)?nm.trim().slice(0,40):'';return h;}
 function mws(X,bytes,{month,stores,all=[]}){if(!D.validMonth(month))fail('등록할 연월을 먼저 선택해 주세요.');
  const names=open(X,bytes,{bookSheets:true}).SheetNames,skip=/^(AR\d|연간|연차|퇴직금|작성가이드)/;const cand=names.filter(n=>!skip.test(norm(n)));if(!cand.length)fail('MWS 월별 시트를 찾지 못했습니다.');
  const top=open(X,bytes,{sheets:cand,sheetRows:14}),d1904=!!top.Workbook?.WBProps?.date1904,heads=cand.map(n=>({n,h:mwsHead(grid(top.Sheets[n]),d1904)})).filter(x=>x.h);
  if(!heads.length)fail('MWS 양식이 아닙니다. ‘월 시작일’과 ‘월 마감일’ 칸을 찾지 못했습니다.');
  const codes=[...new Set(heads.map(x=>x.h.code).filter(Boolean))],hit=heads.filter(x=>x.h.start.slice(0,7)===month),out={type:'labor-mws',month,code:'',name:'',by:'',sheet:'',checks:[],info:[],plan:null};
  const add=(id,o={})=>{const old=out.checks.find(x=>x.id===id);if(old)return old;const c={id,...o};out.checks.push(c);return c;};
  const nm=(hit[0]||heads[0]).h.name||heads.find(x=>x.h.name)?.h.name||'';out.name=nm;
  // 매장
  if(codes.length>1)add('store',{why:'시트마다 매장코드가 다릅니다('+codes.join(', ')+')'});
  else if(codes.length===1){const s=stores.find(x=>x.code===codes[0]);out.fileCode=codes[0];if(!s)add('notours',{why:(nm||'이 파일')+'의 매장코드 '+codes[0]+'은(는) 담당 11개 매장에 없습니다'});else{out.code=s.code;out.by='code';if(nm&&!byName(nm,[s]).length)add('storename',{why:'매장코드는 '+s.name+', 매장명은 ‘'+nm+'’입니다'});}}
  else{const found=byName(nm,stores);if(found.length===1){out.code=found[0].code;out.by='name';add('nameonly',{why:'‘'+nm+'’ → '+found[0].name});}else add('store',{why:nm?'매장코드가 없고 매장명 ‘'+nm+'’만으로는 매장을 정할 수 없습니다':'매장코드와 매장명이 모두 비어 있습니다'});}
  // 연월
  if(!hit.length){const same=heads.find(x=>x.h.start.slice(5,7)===month.slice(5));add('month',{why:same?+month.slice(5)+'월 시트의 날짜가 '+same.h.start.slice(0,4)+'년입니다. ‘월 시작일’과 ‘월 마감일’ 칸의 연도를 '+month.slice(0,4)+'년으로 고쳐 저장해 주세요':heads.some(x=>!x.h.start)?'‘월 시작일’ 계산 결과가 비어 있습니다. 엑셀에서 열어 다시 계산하고 저장해 주세요':'파일에 있는 달: '+heads.map(x=>x.h.start.slice(0,7)).join(', ')});return out;}
  if(hit.length>1){add('month',{why:'같은 달 시트가 '+hit.length+'개 있습니다('+hit.map(x=>x.n.trim()).join(', ')+')'});return out;}
  out.sheet=hit[0].n.trim();const g=grid(open(X,bytes,{sheets:[hit[0].n],sheetRows:130}).Sheets[hit[0].n]);readSheet(g,month,hit[0].h,out,add,d1904);return out;}

 function readSheet(g,month,h,out,add,d1904){const n=D.days(month),dates=D.dates(month);
  if(h.end!==dates.at(-1))add('days',{why:'월 마감일이 '+(h.end||'비어 있음')+'입니다'});
  // 일별 표: '날짜'·'요일'이 나란히 있는 줄 아래. 열은 두 줄 제목(판매액/가용/인건비 × 목표/실적/인원/인시)으로 찾는다.
  const H=find(g,(t,r,c)=>t==='날짜'&&norm(g.v(r,c+1))==='요일',10,40,0,30);if(!H){add('cells',{why:'일별 인건비 표(날짜·요일)를 찾지 못했습니다'});return;}
  let grp='';const C={};for(let c=H.c+2;c<H.c+16;c++){const a=norm(g.v(H.r,c)),b=norm(g.v(H.r+1,c));if(a)grp=a;const k=grp+'/'+b;if(grp==='인건비'&&b==='목표')C.goal??=c;else if(grp==='인건비'&&(b==='실적'||b==='계획'))C.cost??=c;else if(grp.startsWith('판매액')&&b==='목표')C.target??=c;else if(b==='인원')C.avail??=c;else if(b==='인시')C.hours??=c;}
  if(C.cost===undefined||C.hours===undefined){add('cells',{why:'일별 표에서 인시 · 인건비 제목을 찾지 못했습니다'});return;}
  const at={};for(let r=H.r+1;r<Math.min(H.r+40,g.rows);r++){const d=isoOf(g.num(r,H.c),d1904);if(d.startsWith(month)){if(at[d]!==undefined)add('days',{why:d.slice(5)+' 날짜가 두 번 있습니다'});at[d]=r;}}
  const lost=dates.filter(d=>at[d]===undefined);if(lost.length){add('days',{why:Object.keys(at).length+'일치만 있습니다(필요 '+n+'일)'});return;}
  const broken=[],get=(c,label,need=true)=>dates.map(d=>{const r=at[d],v=g.num(r,c);if(v===null&&need){if(broken.length<4||!broken.some(b=>b.startsWith(col(c))))broken.push(col(c)+(r+1)+' '+label);broken.n=(broken.n||0)+1;}return v;});
  const cost=get(C.cost,'계획 인건비'),hours=get(C.hours,'인시'),avail=C.avail===undefined?null:get(C.avail,'가용 인원',false),sales=C.target===undefined?null:dates.map(d=>g.num(at[d],C.target));
  // 위쪽 요약: 구분/목표/계획 표
  const S=find(g,(t,r,c)=>t==='구분'&&norm(g.v(r,c+1))==='목표'&&norm(g.v(r,c+2))==='계획',4,16,0,8);const T={};if(S)for(let r=S.r+1;r<S.r+4;r++){const t=norm(g.v(r,S.c));if(t==='인건비'){T.b=r;}else if(t==='인건비율')T.r=r;}
  const one=(r,c,label,need)=>{if(r===undefined)return null;const v=g.num(r,c);if(v===null&&(need||g.err(r,c))){broken.push(col(c)+(r+1)+' '+label);broken.n=(broken.n||0)+1;}return v;};
  const p={budget:S?one(T.b,S.c+1,'월 목표 인건비',false):null,rate:S?one(T.r,S.c+1,'목표 인건비율',false):null,plan:S?one(T.b,S.c+2,'월 계획 인건비',true):null};const planRate=S?one(T.r,S.c+2,'계획 인건비율',false):null;
  if(!S||T.b===undefined){add('cells',{why:'‘인건비 월 목표’ 표를 찾지 못했습니다'});return;}
  const goal=find(g,t=>t==='매출목표',0,14,0,40);p.target=goal?one(goal.r,goal.c+1,'매출 목표',false):null;
  const sumRow=find(g,t=>t==='총합',H.r,H.r+4,H.c,H.c+2);p.rowTotal=sumRow?one(sumRow.r,C.cost,'월 합계',true):null;
  if(broken.length){add('cells',{n:broken.n,why:broken.slice(0,3).join(', ')+(broken.n>3?' 외 '+(broken.n-3)+'칸':'')});return;}
  const total=L.sum(cost);if(!(total>0)){add('cells',{why:'일별 계획 인건비가 모두 0원입니다'});return;}
  // 합계 대조(엑셀이 계산해 둔 값끼리 맞는지)
  const off=[];if(p.rowTotal!==null&&!near(p.rowTotal,total,L.TOL))off.push('월 합계 칸 '+Math.round(p.rowTotal).toLocaleString('ko-KR')+'원, 일별을 더하면 '+Math.round(total).toLocaleString('ko-KR')+'원');
  if(sales&&p.target!==null&&sales.every(v=>v!==null)&&!near(L.sum(sales),p.target,1000))add('salesum',{a:p.target,b:L.sum(sales)});
  if(planRate!==null&&p.target>0&&!near(p.plan/(p.target/L.VAT),planRate,1e-6))off.push('계획 인건비율 칸이 월 계획 인건비와 맞지 않습니다');
  const staff={own:null,contract:null,ar:null,arActive:null};staffCount(g,staff);
  const P=people(g,month,dates,{d1904,off});const work=P?.work||null;
  if(P){if(P.perDay&&dates.some((_,i)=>!near(P.perDay[i],cost[i],L.DAY_TOL)))off.push('일별 인건비가 직원별 금액의 합과 다릅니다');if(P.sum!==null&&!near(P.sum,p.plan,L.TOL))off.push('월 계획 인건비가 직원별 총계의 합과 다릅니다');staff.arActive=P.arActive;
   for(const c of P.checks)add(c.id,c);}
  else out.info.push('직원별 근무표를 찾지 못해 근무 누락·입퇴사 검사는 하지 못했습니다.');
  if(off.length)add('daysum',{why:off.join(' / ')+'. 엑셀에서 다시 계산(F9)하고 저장해 주세요'});
  if(!near(p.plan,total,L.TOL)){const gap=total-p.plan,ex=P?.explain||[],known=ex.reduce((a,x)=>a+x.amt,0);add('diff',{a:p.plan,b:total,explain:ex.filter(x=>!near(x.amt,0)),rest:near(known,gap,L.TOL)?0:gap-known});}
  out.plan={...p,cost,hours,avail:avail&&avail.every(v=>v!==null)?avail:null,work,staff};}

 function staffCount(g,staff){const r0=find(g,(t,r,c)=>t==='인원'&&norm(g.v(r+1,c))==='인건비',10,22,0,20);if(!r0)return;let own=null,ct=0,seen=false;for(let c=r0.c+1;c<r0.c+12;c++){const a=norm(g.v(r0.r-1,c)),b=norm(g.v(r0.r-2,c)),v=g.num(r0.r,c);if(v===null)continue;if(b==='소계'&&own===null)own=v;else if(a==='AR')staff.ar=v;else if(own!==null&&/점장|스태프/.test(a)){ct+=v;seen=true;}}staff.own=own;if(seen)staff.contract=ct;for(const k of ['own','contract','ar'])if(!Number.isInteger(staff[k]))staff[k]=null;}

 // 직원별 근무표: 제목(직책·입사일·퇴사일·근무일수·인건비 총계)과 날짜 줄로 위치를 찾는다. 이름 칸은 비었는지만 본다.
 const KNOWN=/오전|중간|오후|휴무|출장|지원|교육|휴가|연차|반차|대체|훈련|병가|특근|마감|오픈/;
 function people(g,month,dates,{d1904}){const head=(r0,r1)=>{const h=find(g,t=>t==='직책',r0,r1,15,45);if(!h)return null;const m={r:h.r,role:h.c};for(let c=Math.max(0,h.c-4);c<h.c+30;c++){const t=norm(g.v(h.r,c));if(t==='이름')m.name=c;else if(t==='입사일')m.join=c;else if(t==='퇴사일')m.leave=c;else if(t==='근무일수')m.days=c;else if(t==='인건비총계')m.total=c;}
    const a=[];for(let c=h.c+8;c<Math.min(g.width(h.r),h.c+70);c++){const d=isoOf(g.num(h.r,c),d1904);if(d===dates[0]&&!a.length)a.push(c);else if(a.length&&a.length<dates.length&&d===dates[a.length])a.push(c);else if(a.length)break;}m.cols=a;return m;};
  const A=head(0,12);if(!A||A.cols.length!==dates.length||A.total===undefined||A.join===undefined||A.leave===undefined)return null;const B=head(A.r+5,A.r+60);
  const end=B?B.r:A.r+33,first=dates[0],last=dates.at(-1),explain={postleave:{id:'postleave',rows:[],amt:0},blank:{id:'blank',rows:[],amt:0},other:{id:'other',rows:[],amt:0}},hits={blank:[],prejoin:[],postleave:[],arhours:[],arnone:[],zeropay:[],idle:[],mark:[]},work=dates.map(()=>0);let sum=0,arActive=0,cells=0;
  // 하루별 직원 금액 표(날짜 줄 바로 위 '실적' 줄): 직원 표 첫 줄과 짝이 되는 줄을 그대로 쓴다.
  const rowsOf=(M,r0,r1,ar)=>{for(let r=r0;r<r1&&r<g.rows;r++){const role=norm(g.v(r,M.role)),total=g.num(r,M.total)||0,marks=M.cols.map(c=>g.filled(r,c)?g.v(r,c):null),n=marks.filter(x=>x!==null).length;if(ar?!role:!role&&!total)continue;cells++;sum+=total;
    const j=isoOf(g.num(r,M.join),d1904),l=isoOf(g.num(r,M.leave),d1904),row=r+1,days=M.days===undefined?null:g.num(r,M.days),pay=n&&days>0?total/days*n:0;
    const before=j?dates.filter((d,i)=>marks[i]!==null&&d<j).length:0,after=l?dates.filter((d,i)=>marks[i]!==null&&d>l).length:0,who=role||(ar?'아르바이트':'직원');if(before)hits.prejoin.push({row,n:before,who});if(after)hits.postleave.push({row,n:after,who});
    if(ar){const H=marks.filter(x=>x!==null);if(!H.length){if(role)hits.arnone.push({row,n:1,who});}else{arActive++;const bad=H.filter(x=>typeof x!=='number'||!(x>0&&x<=12)).length;if(bad)hits.arhours.push({row,n:bad,who});}marks.forEach((x,i)=>{if(x!==null)work[i]++;});}
    else{const blank=dates.filter((d,i)=>marks[i]===null&&(!j||d>=j)&&(!l||d<=l)&&!shut.has(i)).length;if(total>0){if(blank)hits.blank.push({row,n:blank,who,all:!n});}else if(!n)hits.idle.push({row,n:1,who});const odd=marks.filter(x=>x!==null&&!KNOWN.test(norm(x))).length;if(odd)hits.mark.push({row,n:odd,who});marks.forEach((x,i)=>{const t=norm(x);if(x!==null&&/오전|중간|오후|출장/.test(t))work[i]++;});}
    if(n&&!(total>0)&&!(ar&&marks.every(x=>x===null||x===0)))hits.zeropay.push({row,n,who});const gap=pay-total;if(Math.abs(gap)>1){const e=after?explain.postleave:gap<0?explain.blank:explain.other;e.rows.push(row);e.amt+=gap;}}};
  // 모든 직원이 비워 둔 날은 매장 휴무로 보고 누락으로 세지 않는다.
  const staffRows=[];for(let r=A.r+1;r<end;r++)if(norm(g.v(r,A.role)))staffRows.push(r);const shut=new Set(A.cols.map((c,i)=>staffRows.length&&staffRows.every(r=>!g.filled(r,c))?i:-1).filter(i=>i>=0));
  rowsOf(A,A.r+1,end-1,false);if(B&&B.total!==undefined&&B.cols.length===dates.length)rowsOf(B,B.r+2,g.rows,true);if(!cells)return null;
  const checks=Object.entries(hits).filter(([,a])=>a.length).map(([id,a])=>({id,n:a.length,where:a.slice(0,8),more:Math.max(0,a.length-8)}));
  return {checks,explain:Object.values(explain).filter(x=>x.rows.length),work,sum:cells?sum:null,arActive,perDay:null};}
 return {hq,mws,byName,nameKey};
})();
