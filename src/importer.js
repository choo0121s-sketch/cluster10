'use strict';
globalThis.ClusterImport=(()=>{
 const D=globalThis.ClusterDomain;
 const norm=v=>String(v??'').replace(/[\s\n▼■▣▶]/g,'');
 const val=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
 const codeRE=/^[A-Z]{3}\d{3}$/;
 const textRows=rows=>rows.flat().map(norm).join('|');
 function fail(message){throw Error(message);}
 function rowsOf(X,sheet){return X.utils.sheet_to_json(sheet,{header:1,range:0,raw:true,defval:null,blankrows:true});}
 function sheets(X,bytes,options={}){return X.read(bytes,{type:'array',dense:true,cellFormula:false,cellHTML:false,cellText:false,...options});}
 function nonempty(v){return v!==undefined&&v!==null&&v!=='';}
 function number(v,label,required=true){if(v===null||v===undefined||v===''){if(required)fail(label+' 값이 누락되었습니다.');return null;}if(typeof v==='string'&&/^-?[\d,]+(?:\.\d+)?$/.test(v.trim()))v=Number(v.replaceAll(',',''));if(!Number.isFinite(v))fail(label+' 셀을 숫자로 확인해 주세요.');return v;}
 function findPeriod(heads,options={}){
  for(const s of heads)for(const row of s.rows)for(const cell of row){const m=String(cell??'').match(/(20\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2}).*?~.*?(20\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})/);if(m){const f=(y,mo,d)=>y+'-'+mo.padStart(2,'0')+'-'+d.padStart(2,'0');const start=f(m[1],m[2],m[3]),end=f(m[4],m[5],m[6]);if(!D.validDate(start)||!D.validDate(end)||D.plus(start,6)!==end)fail('원본 보고기간이 7일 범위가 아닙니다.');return {start,end,yearSource:'원본 보고기간'};}}
  for(const s of heads)for(const row of s.rows)for(const cell of row){const m=String(cell??'').match(/(\d{1,2})\/(\d{1,2})주.*시즌/);if(m){if(!options.year)fail('시즌 재고 원본에 보고 연도가 없습니다. 보고 연도를 확인해 선택해 주세요.');const start=String(options.year)+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0');if(!D.validDate(start)||D.monday(start)!==start)fail('선택한 연도와 원본 주차의 월요일이 일치하지 않습니다.');return {start,end:D.plus(start,6),yearSource:'AM 확인 연도 + 원본 월/일'};}}
  return null;
 }
 function pickRows(rows,codes,codeIndex){const map=new Map();for(let i=0;i<rows.length;i++){const code=String(rows[i][codeIndex]??'').trim();if(!codes.includes(code))continue;if(map.has(code))fail(code+' 중복 원본 행이 있습니다. 양식을 확인해 주세요.');map.set(code,{r:rows[i],row:i+1});}return map;}
 function requiredHeaders(rows,expected){for(const label of expected)if(!textRows(rows).includes(norm(label)))fail('양식 변경 감지: '+label+' 열을 찾을 수 없습니다.');}
 function readFpos(X,bytes,head,options){
  const wb=sheets(X,bytes,{sheets:[head.name]});const rows=rowsOf(X,wb.Sheets[head.name]);
  const hi=rows.findIndex(r=>r.some(v=>norm(v)==='날짜')&&r.some(v=>norm(v)==='누계목표'));if(hi<0||hi>12)fail('FPOS 날짜·누계목표 열을 확인해 주세요.');
  const header=rows[hi].map(norm);const col=(s)=>{const n=header.findIndex(v=>s.test(v));if(n<0)fail('FPOS 필수 열이 없습니다: '+s.source);return n;};
  const ix={day:col(/^날짜$/),weekday:col(/^요일$/),target:col(/^목표$/),actual:col(/^실적$/),prior:col(/^전년\(동요일\)실적$/)};
  const top=rows.slice(0,hi).flat();const codes=[...new Set(top.filter(v=>codeRE.test(String(v))))];if(codes.length!==1)fail('FPOS 매장코드를 하나로 확인할 수 없습니다.');const code=codes[0];
  if(options.code&&options.code!==code)fail('매장코드 불일치: '+code+' 자료는 '+options.code+' 매장에 등록할 수 없습니다.');
  if(options.codes&&!options.codes.includes(code))fail(code==='MBM016'?'부산 경성대점(MBM016)은 참고·테스트 매장으로 운영 등록 대상에서 제외됩니다.':'담당 매장코드가 아닙니다: '+code);
  const months=[...new Set(top.map(v=>String(v??'').match(/^(20\d\d)[-./년 ]+(\d{1,2})(?:월)?$/)).filter(Boolean).map(m=>m[1]+'-'+m[2].padStart(2,'0')))];if(months.length!==1||!D.validMonth(months[0]))fail('FPOS 조회 연월을 하나로 확인할 수 없습니다.');const month=months[0];
  const codeCell=top.indexOf(code),name=String(top[codeCell+1]||'');const parsed=[];const seen=new Set();const blankTarget=[],blankPrior=[];
  for(let i=hi+1;i<rows.length;i++){const r=rows[i],n=Number(r[ix.day]);if(!/^\d{1,2}$/.test(String(r[ix.day]??''))||n<1||n>31)continue;if(n>D.days(month)){if([ix.target,ix.actual,ix.prior].some(c=>nonempty(r[c])))fail('해당 월에 없는 날짜에 수치가 있습니다: '+n+'일');continue;}if(seen.has(n))fail('FPOS 날짜가 중복됩니다: '+n+'일');seen.add(n);
   const date=month+'-'+String(n).padStart(2,'0');const weekday=D.weekday(date);if(nonempty(r[ix.weekday])&&!String(r[ix.weekday]).includes(weekday))fail(date+'의 요일이 원본과 맞지 않습니다.');
   let target=number(r[ix.target],n+'일 목표',false),prior=number(r[ix.prior],n+'일 전년 동요일 실적',false);const fposActual=number(r[ix.actual],n+'일 실적',false),blank={};if(target===null){target=0;blank.target=true;blankTarget.push(n);}if(prior===null){prior=0;blank.prior=true;blankPrior.push(n);}if(target<0||!Number.isInteger(target)||!Number.isInteger(prior))fail('목표·전년 실적의 원 단위 숫자를 확인해 주세요.');parsed.push({code,date,weekday,target,prior,fposActual,sourceRow:i+1,...(blank.target||blank.prior?{blank}:{})});
  }
  if(parsed.length!==D.days(month))fail('일별 행이 부족합니다. '+D.days(month)+'일 중 '+parsed.length+'일을 확인했습니다.');
  return {type:'fpos',code,name,month,period:month,start:month+'-01',end:month+'-'+D.days(month),days:parsed.sort((a,b)=>a.date.localeCompare(b.date)),targetTotal:D.sum(parsed,'target'),priorSameWeekdayTotal:D.sum(parsed,'prior'),priorMonth:null,basis:'전년 동요일 · 전년 동월 전체와 구분',sourceSheets:[head.name],warnings:[...blankPrior.length?['전년 동요일 실적 빈칸 '+blankPrior.length+'일('+blankPrior.join('·')+'일)은 전년 휴무일로 보고 0원으로 등록합니다.']:[],...blankTarget.length?['일 목표 빈칸 '+blankTarget.length+'일('+blankTarget.join('·')+'일)은 휴무일로 보고 목표 0원으로 등록합니다.']:[],'전년 동월 전체 매출은 이 파일의 전년 동요일 합계로 대체하지 않습니다.']};
 }
 function readInventory(X,bytes,heads,options){
  const head=heads.find(s=>/연간.*전년/.test(textRows(s.rows))&&textRows(s.rows).includes('조회합계')&&textRows(s.rows).includes('대비합계'));if(!head)fail('수불 매출 원본 표를 찾을 수 없습니다.');
  const master=heads.find(s=>textRows(s.rows).includes('매장ID')&&textRows(s.rows).includes('키즈면적'));
  const wb=sheets(X,bytes,{sheets:[head.name,...master?[master.name]:[]]});const rows=rowsOf(X,wb.Sheets[head.name]);const period=findPeriod(heads,options);if(!period)fail('수불 원본 보고기간이 없습니다.');
  const blocks=rows[0].map((v,c)=>({v:norm(v),c})).filter(x=>/^(연간|월간|주간)/.test(x.v));if(blocks.length!==3)fail('수불 연간·월간·주간 원본 블록이 변경되었습니다.');const output=new Map(options.codes.map(code=>[code,{code,periods:{}}])),company={},channels={};
  for(const b of blocks){const slice=rows.slice(0,3).map(r=>r.slice(b.c,b.c+16));requiredHeaders(slice,['매장','목표금액','조회합계','대비합계']);const kind=b.v.startsWith('연간')?'year':b.v.startsWith('월간')?'month':'week';const firstHeader=rows[1].slice(b.c,b.c+16).map(norm),second=rows[2].slice(b.c,b.c+16).map(norm);const ci=b.c+firstHeader.indexOf('매장'),ti=b.c+second.indexOf('목표금액'),ai=b.c+second.indexOf('조회합계'),pi=b.c+second.indexOf('대비합계');
   const measure=(r,i)=>({target:val(r[ti]),actual:val(r[ai]),prior:val(r[pi]),sourceRow:i+1,basis:kind==='week'?'전년 동요일':'전년 동일 기간',start:kind==='year'?period.start.slice(0,4)+'-01-01':kind==='month'?period.start.slice(0,7)+'-01':period.start,end:period.end});
   const matched=pickRows(rows,options.codes,ci);for(const [code,{r,row}]of matched){output.get(code).periods[kind]=measure(r,row-1);output.get(code).name=String(r[ci+1]||'');}
   company[kind]=measure(rows[3],3);channels[kind]=[];for(let i=4;i<rows.length;i++)if(norm(rows[i][ci])==='전체'&&typeof rows[i][b.c+1]==='string'&&rows[i][b.c+1].trim())channels[kind].push({name:rows[i][b.c+1].trim(),...measure(rows[i],i)});
  }
  const storeMeta=[];const saleSheet=heads.find(s=>{const t=textRows(s.rows);return t.includes('매장ID')&&t.includes('성별')&&t.includes('실판매금액')&&t.includes('제품코드');});if(master){const mr=rowsOf(X,wb.Sheets[master.name]),hi=mr.findIndex(r=>r.some(v=>norm(v)==='매장ID'));if(hi>=0){const labels=mr[hi].map(norm),ci=labels.indexOf('매장ID'),get=(r,s)=>r[labels.indexOf(s)];for(const r of mr.slice(hi+1))if(options.codes.includes(r[ci])){const adult=val(get(r,'영업면적')),kidsA=val(get(r,'키즈면적'));storeMeta.push({code:r[ci],type:get(r,'대구분'),market:get(r,'지역(상세)'),area:adult,adultArea:adult,kidsArea:kidsA,salesArea:adult!==null?Math.round((adult+(kidsA||0))*100)/100:null,kids:kidsA!==null?kidsA>0:null});}}}
  // 성별 매출 구성비: '전주 판매' 원천(상품 성별 1 남성 / 2 여성 / 3 공용, 라인 MS·MT·MB = 성인, MK = 키즈, 그 밖은 제외). 고객 성별 열과 혼동하지 않도록 첫 번째 '성별' 열을 쓴다.
  let mix=null;const warnings=[];if(saleSheet){const sw=sheets(X,bytes,{sheets:[saleSheet.name]}),sr=rowsOf(X,sw.Sheets[saleSheet.name]),hi=sr.findIndex(r=>r.some(v=>norm(v)==='매장ID')&&r.some(v=>norm(v)==='실판매금액'));if(hi<0)fail('전주 판매 원천의 머리행을 찾을 수 없습니다.');const h=sr[hi].map(norm),ci=h.indexOf('매장ID'),gi=h.indexOf('성별'),ai=h.indexOf('실판매금액');
   const li=[0,1,2,3].find(c=>sr.slice(hi+1,hi+80).filter(r=>/^M[A-Z]$/.test(String(r[c]??'').trim())).length>=10);if(ci<0||gi<0||ai<0||li===undefined)fail('전주 판매 원천의 매장ID·성별·실판매금액·라인 열을 확인해 주세요.');
   const ADULT=['MS','MT','MB'],KIDS=['MK'],acc=new Map(options.codes.map(c=>[c,{code:c,w:0,m:0,u:0,kids:0,other:0,unknown:0,rows:0}])),excluded={};
   for(const r of sr.slice(hi+1)){const code=String(r[ci]??'').trim(),o=acc.get(code);if(!o)continue;const amt=Number(r[ai]);if(!Number.isFinite(amt))continue;const line=String(r[li]??'').trim(),g=String(r[gi]??'').trim();o.rows++;
    if(KIDS.includes(line))o.kids+=amt;else if(ADULT.includes(line)){if(g==='2')o.w+=amt;else if(g==='1')o.m+=amt;else if(g==='3')o.u+=amt;else o.unknown+=amt;}else{o.other+=amt;excluded[line||'빈칸']=(excluded[line||'빈칸']||0)+amt;}}
   const rows=[...acc.values()].map(o=>({...o,adult:o.w+o.m+o.u}));const none=rows.filter(o=>!o.rows).map(o=>o.code);if(none.length)warnings.push('전주 판매 원천에 판매 행이 없는 매장: '+none.join(', ')+' (구성비 미표시)');
   mix={start:period.start,end:period.end,sheet:saleSheet.name,adultLines:ADULT,kidsLines:KIDS,excluded,rows,basis:'상품 성별 기준 · 성인(MS·MT·MB) 실판매금액 · 키즈(MK)·기타 라인 제외'};}
  else warnings.push('전주 판매 원천 시트가 없어 성별 구성비는 갱신하지 않습니다.');
  const out=[...output.values()].filter(r=>Object.keys(r.periods).length);if(out.length!==options.codes.length)fail('수불 담당 매장 누락: '+options.codes.filter(c=>!out.some(r=>r.code===c)).join(', '));return {type:'inventory',period:period.start,...period,rows:out,company,channels,storeMeta,mix,sourceSheets:[head.name,...master?[master.name]:[],...mix?[mix.sheet]:[]],basis:'주간 전년 동요일 / 월·연간 전년 동일 기간',warnings};
 }
 // 시트 이름의 (연도)는 회계 주차 연도일 수 있어(예: 12월29일주(2026) = 2025-12-29 시작) 실제 월요일이 되는 연도로 맞춘다.
 function weekFromName(name){const m=name.match(/(\d+)월(\d+)일주\((20\d\d)\)/);if(!m)return null;const md='-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0'),y=+m[3];
  for(const yy of [y,y-1,y+1]){const d=yy+md;if(D.validDate(d)&&new Date(d+'T00:00:00Z').getUTCDay()===1)return d;}return y+md;}
 // 파일 안의 모든 주간 시트(월간·누계 제외)에서 담당 매장의 주별 원본 합계를 모은다. 공란은 null로 두고 0으로 채우지 않는다.
 // 실제 핵심지표 파일에는 전년 비교용 시트('A1월6일주(2025)'처럼 A로 시작, 또는 이전 연도 표기)가 함께 들어 있다.
 // 이력은 현재 주차와 같은 연도 표기의 주간 시트만 쓴다(이전 연도 주차는 그 해 파일을 등록할 때 이미 쌓인다).
 const labelYear=name=>(name.match(/일주\((20\d\d)\)/)||[])[1]||'';
 function kpiHistory(X,bytes,heads,options,current){const year=labelYear(current);const weekly=heads.filter(s=>weekFromName(s.name)&&!/누계|월간|합계/.test(s.name)&&!/^\s*A/.test(s.name)&&labelYear(s.name)===year);const warnings=[],by=new Map();if(!weekly.length)return {weeks:[],warnings};
  const wb=sheets(X,bytes,{sheets:weekly.map(s=>s.name)});const cell=v=>{if(v===null||v===undefined||(typeof v==='string'&&!v.trim()))return null;if(typeof v==='string'&&/^-?[\d,]+(?:\.\d+)?$/.test(v.trim()))v=Number(v.replaceAll(',',''));return typeof v==='number'&&Number.isFinite(v)?v:NaN;};
  for(const sh of weekly){const week=weekFromName(sh.name);if(new Date(week+'T00:00:00Z').getUTCDay()!==1){warnings.push(sh.name+': 주 시작일이 월요일이 아니어서 제외');continue;}
   const rows=rowsOf(X,wb.Sheets[sh.name]);try{requiredHeaders(rows.slice(0,3),['매장코드','판매수량','판매금액','구매건수']);}catch{warnings.push(sh.name+': 머리행(매장코드·판매수량·판매금액·구매건수)이 없어 제외');continue;}
   const ci=rows[0].map(norm).indexOf('매장코드'),h=rows[1].map(norm),ui=h.indexOf('판매수량'),ai=h.findIndex(x=>x.startsWith('판매금액')),ti=h.indexOf('구매건수');if(ci<0||ui<0||ai<0||ti<0){warnings.push(sh.name+': 열 위치를 찾지 못해 제외');continue;}
   const seen=new Map();for(const r of rows.slice(2)){const code=String(r[ci]??'').trim();if(!options.codes.includes(code))continue;const v={actual:cell(r[ai]),units:cell(r[ui]),transactions:cell(r[ti])};for(const k in v)if(Number.isNaN(v[k]))v[k]=null,v.bad=true;
    if(seen.has(code)){seen.get(code).conflict=true;continue;}seen.set(code,v);}
   for(const [code,v]of seen){const key=code+'|'+week,old=by.get(key);const row={code,week,actual:v.actual,units:v.units,transactions:v.transactions,...(v.bad?{bad:true}:{}),...(v.conflict?{conflict:true}:{}),sheet:sh.name};
    if(old){if(old.actual!==row.actual||old.units!==row.units||old.transactions!==row.transactions){old.conflict=true;warnings.push(code+' '+week+'주: 시트 '+old.sheet+'와 '+sh.name+' 값이 달라 계산에서 제외');}}else by.set(key,row);}}
  const weeks=[...by.values()].sort((a,b)=>a.week<b.week?-1:a.week>b.week?1:a.code<b.code?-1:1);return {weeks,warnings};}
 // 담당 매장이 원본 코드로 안 보일 때, 같은 매장명이 다른 코드(또는 코드 없음)로 있으면 '잘못된 매장코드'로 등록을 멈춘다. 매장명도 없으면 '자료 부재'.
 const nameKey=v=>String(v||'').replace(/\s+/g,'').replace(/점$/,'');
 function wrongCode(named,missing){const wrong=missing.flatMap(c=>{const st=D.roster.find(s=>s.code===c),nm=nameKey(st?.name);const hit=nm?named.find(r=>nameKey(r.name)===nm&&r.code!==c):null;return hit?[(st?.name||c)+' (원본 '+(hit.code||'코드 없음')+' · 등록 '+c+' · '+hit.sourceRow+'행)']:[];});if(wrong.length)fail('핵심지표 원본의 매장코드가 등록된 코드와 다릅니다: '+wrong.join(', ')+'. 원본 또는 매장 설정의 코드를 확인해 주세요.');}
 function readKpi(X,bytes,heads,options){
  const candidates=heads.filter(s=>weekFromName(s.name)&&!/^\s*A/.test(s.name)&&textRows(s.rows).includes('구매건수')&&textRows(s.rows).includes('판매수량')).sort((a,b)=>weekFromName(b.name).localeCompare(weekFromName(a.name)));if(!candidates.length)fail('핵심지표 원본 주차와 연도 시트를 확인해 주세요.');const current=candidates[0],start=weekFromName(current.name),priorDate=D.plus(start,-364),prior=candidates.find(s=>weekFromName(s.name)===priorDate);const monthly=heads.find(s=>s.name===Number(start.slice(5,7))+'월('+start.slice(0,4)+')');const names=[current.name,...prior?[prior.name]:[],...monthly?[monthly.name]:[]];const wb=sheets(X,bytes,{sheets:names});
  function extract(name){const rows=rowsOf(X,wb.Sheets[name]);requiredHeaders(rows.slice(0,3),['매장코드','매장명','판매수량','판매금액','구매건수']);const ci=rows[0].map(norm).indexOf('매장코드'),ni=rows[0].map(norm).indexOf('매장명');const h=rows[1].map(norm),ui=h.indexOf('판매수량'),ai=h.findIndex(x=>x.startsWith('판매금액')),ti=h.indexOf('구매건수');const all=rows.flatMap((r,i)=>codeRE.test(String(r[ci]))?[{code:r[ci],name:r[ni],units:number(r[ui],'판매수량'),actual:number(r[ai],'판매금액'),transactions:number(r[ti],'구매건수'),sourceRow:i+1}]:[]);const named=rows.slice(2).flatMap((r,i)=>r[ni]!==null&&r[ni]!==undefined&&String(r[ni]).trim()?[{code:String(r[ci]??'').trim(),name:String(r[ni]).trim(),sourceRow:i+3}]:[]);if(name===current.name)wrongCode(named,options.codes.filter(c=>!all.some(r=>r.code===c)));const company={units:D.sum(all,'units'),actual:D.sum(all,'actual'),transactions:D.sum(all,'transactions'),scope:'원본 매장코드가 있는 '+all.length+'개점 합계'};if(val(rows[2][ai])!==null&&Math.abs(company.actual-rows[2][ai])>1)fail('핵심지표 원본 합계와 매장별 합계가 일치하지 않습니다.');return {all,company,named};}
  const a=extract(current.name),p=prior?extract(prior.name):null,m=monthly?extract(monthly.name):null;
  const output=a.all.filter(r=>options.codes.includes(r.code)).map(r=>({...r,prior:p?.all.find(x=>x.code===r.code)||null,monthly:m?.all.find(x=>x.code===r.code)||null}));if(new Set(output.map(r=>r.code)).size!==output.length)fail('핵심지표 원본에 같은 매장코드가 두 번 있습니다. 원본을 확인해 주세요.');const missing=options.codes.filter(c=>!output.some(r=>r.code===c));wrongCode(a.named,missing);if(!output.length)fail('핵심지표 원본에 담당 매장 자료가 없습니다.');
  const hist=kpiHistory(X,bytes,heads,options,current.name);
  return {type:'kpi',period:start,start,end:D.plus(start,6),rows:output,company:a.company,companyPrior:p?.company||null,companyMonthly:m?.company||null,sourceSheets:names,basis:'주간 전년 동요일 · 원본 합계로 KPI 재계산',weeks:hist.weeks,missing,warnings:[...missing.map(c=>(D.roster.find(s=>s.code===c)?.name||c)+'('+c+'): 이 주차 원본에 자료가 없어 등록하지 않습니다. 기존 자료는 그대로 두고 0으로 채우지 않으며, 주간 이력이 부족하면 판정 보류로 표시합니다.'),...(prior?[]:['비교 가능한 전년 동요일 원본 시트가 없어 전년 KPI는 미표시합니다.']),...hist.warnings]};
 }
 function readKids(X,bytes,heads,options){
  const summary=heads.find(s=>textRows(s.rows).includes('TOPTENKIDS복합점매출한판'));const raw=heads.find(s=>textRows(s.rows).includes('키즈PY')&&textRows(s.rows).includes('PY비중'));if(!raw||!summary)fail('키즈 원본의 면적·주차 구조를 확인해 주세요.');const wb=sheets(X,bytes,{sheets:[summary.name,raw.name]});const sr=rowsOf(X,wb.Sheets[summary.name]),rr=rowsOf(X,wb.Sheets[raw.name]);
  let excelDay;for(const r of sr){const i=r.findIndex(x=>norm(x)==='TODAY');if(i>=0)excelDay=r[i+1];}const parsed=X.SSF.parse_date_code(excelDay);if(!parsed)fail('키즈 원본 기준 날짜가 없습니다.');const date=parsed.y+'-'+String(parsed.m).padStart(2,'0')+'-'+String(parsed.d).padStart(2,'0');const year=parsed.y;
  const periodRow=sr.findIndex(r=>r.filter(v=>/^\d\d?\/\d\d?주$/.test(String(v))).length>=4);if(periodRow<0)fail('키즈 주차 열을 찾을 수 없습니다.');const currentRow=sr.slice(periodRow+1,periodRow+6).find(r=>norm(r[2])==='당해'&&norm(r[3])==='매출');if(!currentRow)fail('키즈 당해 주간 매출 행이 없습니다.');const actualPeriods=sr[periodRow].map((v,i)=>({v,i})).filter(x=>/^\d\d?\/\d\d?주$/.test(String(x.v))&&val(currentRow[x.i])!==null);if(!actualPeriods.length)fail('키즈 실적이 있는 주차가 없습니다.');const last=actualPeriods.at(-1),mmdd=String(last.v).replace('주','').split('/');let start=year+'-'+mmdd[0].padStart(2,'0')+'-'+mmdd[1].padStart(2,'0');if(start>date)start=(year-1)+start.slice(4);
  const hi=rr.findIndex(r=>r.some(v=>norm(v)==='키즈PY'));const h=rr[hi].map(norm),ci=h.indexOf('코드'),namei=h.indexOf('매장명');const periodHeader=rr[hi-2].map(norm);const previous=periodHeader.indexOf('전주');if(previous<0)fail('키즈 전주 실적 블록이 변경되었습니다.');const t=previous+3;if(!['전체','키즈','비중'].every((v,j)=>h[t+j]===v))fail('키즈 금년 실적 열 순서가 변경되었습니다.');
  const rows=[];const all=[];for(let i=hi+2;i<rr.length;i++){const r=rr[i];if(!codeRE.test(String(r[ci])))continue;const item={code:r[ci],name:r[namei],actual:val(r[t]),kids:val(r[t+1]),prior:val(r[previous]),priorKids:val(r[previous+1]),area:val(r[h.indexOf('영업PY')]),kidsArea:val(r[h.indexOf('키즈PY')]),sourceRow:i+1};all.push(item);if(options.codes.includes(item.code))rows.push(item);}
  if(!rows.length)fail('키즈 원본에서 담당 복합점이 확인되지 않습니다.');const missing=options.codes.filter(c=>!rows.some(r=>r.code===c));return {type:'kids',period:start,start,end:D.plus(start,6),rows,company:{actual:D.sum(all,'actual'),kids:D.sum(all,'kids'),prior:D.sum(all,'prior'),priorKids:D.sum(all,'priorKids'),scope:'키즈 원본 복합점 '+all.length+'개점 합계'},sourceSheets:[raw.name,summary.name],basis:'원본 전주·금년 열 · 전년 동요일 비교',warnings:missing.length?['복합점 원본에 없는 '+missing.length+'개점은 미해당/원본 없음으로 표시하며 0으로 채우지 않습니다.']:[],missing};
 }
 function readSeason(X,bytes,heads,options){const selected=heads.filter(s=>textRows(s.rows).includes('시즌별재고모니터링')&&textRows(s.rows).includes('재고주수'));if(!selected.length)fail('시즌 재고 표를 찾을 수 없습니다.');const p=findPeriod(selected,options);if(!p)fail('시즌 보고기간이 없습니다.');const wb=sheets(X,bytes,{sheets:selected.map(s=>s.name)});const byCode=new Map(options.codes.map(c=>[c,{code:c,seasons:[]}])),company=[];
  for(const s of selected){const rows=rowsOf(X,wb.Sheets[s.name]);const hi=rows.findIndex(r=>r.some(x=>norm(x)==='매장코드'));const h=rows[hi].map(norm),ci=h.indexOf('매장코드'),ni=h.indexOf('매장명'),di=h.indexOf('유통구분');const blocks=h.map((v,i)=>({v,i})).filter(x=>/^[A-Z][1-5]$/.test(x.v));if(!blocks.length)fail('시즌별 열을 확인해 주세요.');requiredHeaders(rows.slice(hi,hi+2),['재고수량','재고비중','판매비중','2주평균판매수량']);const transform=(r,i)=>blocks.map(b=>({season:b.v,stock:val(r[b.i]),stockShare:val(r[b.i+1]),averageUnits:val(r[b.i+2]),salesShare:val(r[b.i+3]),weeks:val(r[b.i+4]),note:typeof r[b.i+4]==='string'?r[b.i+4]:'',sheet:s.name,sourceRow:i+1}));for(let i=hi+2;i<rows.length;i++){const r=rows[i];if(byCode.has(r[ci])){const item=byCode.get(r[ci]);item.name=r[ni];item.channel=r[di];item.seasons.push(...transform(r,i));}if(r.some(x=>norm(x).startsWith('전사(')))company.push(...transform(r,i));}}
  const out=[...byCode.values()];if(out.some(r=>!r.seasons.length))fail('시즌 원본에 담당 매장이 누락되었습니다.');return {type:'season',period:p.start,...p,rows:out,company,sourceSheets:selected.map(s=>s.name),basis:'원본 재고 및 2주 평균 판매수량',warnings:p.yearSource.includes('AM')?['원본에 연도가 없어 AM이 확인한 보고 연도를 적용했습니다.']:[]};}
 function readTop(X,bytes,heads,options){const selected=heads.filter(s=>textRows(s.rows).includes('주별톱에리어')&&textRows(s.rows).includes('상품정보'));const p=findPeriod(selected,options);if(!p)fail('주별 TOP 보고기간이 없습니다.');const wb=sheets(X,bytes,{sheets:selected.map(s=>s.name)}),output=new Map(options.codes.map(c=>[c,{code:c,products:[]}]));const company=new Map();
  for(const s of selected){const rows=rowsOf(X,wb.Sheets[s.name]);const hi=rows.findIndex(r=>r.some(v=>norm(v)==='상품정보')&&r.some(v=>codeRE.test(String(v))));if(hi<0)fail('주별 TOP 매장코드 헤더가 없습니다.');const locations=rows[hi].map((v,i)=>({code:v,i})).filter(x=>options.codes.includes(x.code));const co=rows[hi].findIndex(v=>norm(v)==='전점평균');if(co<0)fail('주별 TOP 전점 평균 열이 없습니다.');
   for(let i=hi+1;i<rows.length;i++){const row=rows[i],label=row.findIndex(v=>norm(v)==='품번');if(label<0)continue;const sku=row[label+1];if(!/^[A-Z0-9]{7,20}$/.test(String(sku)))fail('주별 TOP 품번 형식을 확인해 주세요.');if(norm(rows[i+1]?.[8])!=='판매액'||norm(rows[i+2]?.[8])!=='판매수량')fail('주별 TOP 판매액·수량 행 구조가 변경되었습니다.');const common={sku,name:rows[i+1][label+1],rank:val(row[1]),companyAmount:val(rows[i+1][co]),companyUnits:val(rows[i+2][co]),companyStock:val(rows[i+6]?.[co]),companyWeeks:val(rows[i+7]?.[co])};if(!company.has(sku))company.set(sku,common);
    for(const loc of locations){const item=output.get(loc.code);if(item.products.some(p=>p.sku===sku))fail('동일 매장·품번이 두 시트에 중복되어 있습니다.');item.products.push({...common,rank:val(row[loc.i]),amount:val(rows[i+1][loc.i]),units:val(rows[i+2][loc.i]),priorAmount:val(rows[i+4]?.[loc.i]),priorUnits:val(rows[i+5]?.[loc.i]),stock:val(rows[i+6]?.[loc.i]),weeks:val(rows[i+7]?.[loc.i]),sheet:s.name,sourceRow:i+1});}
   }
  }
  const rows=[...output.values()];if(rows.some(r=>!r.products.length))fail('주별 TOP에서 담당 매장코드가 누락되었습니다.');return {type:'top',period:p.start,...p,rows,company:[...company.values()],sourceSheets:selected.map(s=>s.name),basis:'전사 원본 평균 / 새 담당 11개점은 매장코드로 재구성',warnings:[]};}
 function readVisit(X,bytes,o){
  const wb=X.read(bytes,{type:'array',cellFormula:true,cellHTML:false,cellText:false});
  const grid=name=>{const ws=wb.Sheets[name];if(!ws||!ws['!ref'])return null;const R=X.utils.decode_range(ws['!ref']);const g=[];for(let r=0;r<=R.e.r;r++){const row=[];for(let c=0;c<=R.e.c;c++){const cell=ws[X.utils.encode_cell({r,c})];row.push(cell?{v:cell.v,f:cell.f||'',t:cell.t}:null);}g.push(row);}return g;};
  const txt=c=>c&&c.v!=null?String(c.v):'';
  const sheetsText=wb.SheetNames.map(name=>({name,g:grid(name)})).filter(s=>s.g);
  const main=sheetsText.find(s=>s.g.some(r=>r.some(c=>norm(txt(c))==='※평가항목')))||fail('입점이력 평가항목 표를 찾지 못했습니다.');
  const g=main.g,warnings=[];
  const find=label=>{for(let r=0;r<g.length;r++)for(let c=0;c<g[r].length;c++)if(norm(txt(g[r][c]))===norm(label))return {r,c};return null;};
  const right=label=>{const p=find(label);if(!p)return null;for(let c=p.c+1;c<g[p.r].length;c++){const cell=g[p.r][c];if(cell&&cell.v!==''&&cell.v!=null)return cell.v;}return null;};
  const serialDate=v=>{if(typeof v==='number'&&v>20000&&v<80000)return new Date(Math.round((v-25569)*864e5)).toISOString().slice(0,10);const m=String(v??'').match(/(20\d{2})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/);return m?m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'):'';};
  const time=v=>{if(typeof v==='number'&&v>=0&&v<1){const mm=Math.round(v*1440);return String(Math.floor(mm/60)).padStart(2,'0')+':'+String(mm%60).padStart(2,'0');}const m=String(v??'').match(/(\d{1,2}):(\d{2})/);return m?m[1].padStart(2,'0')+':'+m[2]:'';};
  let code='',name='';for(let r=0;r<Math.min(8,g.length)&&!code;r++)for(let c=0;c<g[r].length;c++){const s=txt(g[r][c]).trim();if(codeRE.test(s)){code=s;for(let k=c+1;k<g[r].length;k++){const t=txt(g[r][k]).trim();if(t&&t!=='입점이력'){name=t.replace(/\s*입점이력\s*$/,'');break;}}break;}}
  if(!code)fail('입점이력에서 매장코드를 찾지 못했습니다.');
  const date=serialDate(right('입점일자'));if(!date)fail('입점일자를 읽지 못했습니다.');
  const findRe=re=>{for(let r=0;r<g.length;r++)for(let c=0;c<g[r].length;c++)if(re.test(norm(txt(g[r][c]))))return {r,c};return null;};
  const rightAt=p=>{if(!p)return null;for(let c=p.c+1;c<g[p.r].length;c++){const cell=g[p.r][c];if(cell&&cell.v!==''&&cell.v!=null)return cell.v;}return null;};
  const numOf=l=>{const v=l instanceof RegExp?rightAt(findRe(l)):right(l);return typeof v==='number'&&Number.isFinite(v)?v:null;};
  const numbers={monthTarget:numOf(/^(\d{1,2})?월목표$/),monthActual:numOf(/^(\d{1,2})?월실적$/),weekTarget:numOf('주 목표'),weekActual:numOf('주 실적'),laborRate:numOf(/^인건비율/),weekGrowth:numOf(/^신장율/)};
  const gradeOf=l=>{const v=String(right(l)??'').trim();return /^[A-F][+-]?$/i.test(v)?v.toUpperCase():'';};
  const section=label=>{const p=find(label);if(!p)return '';for(let r=p.r+1;r<g.length;r++){if(g[r].some(c=>/^※/.test(txt(c).trim())))break;for(const c of g[r]){const t=txt(c).trim();if(t.length>20)return t;}}return '';};
  const note=[['총평','※ 총평'],['개선점','※ 개선점'],['수치과제','※ 수치과제']].map(([k,l])=>{const t=section(l);return t?'【'+k+'】\n'+t:'';}).filter(Boolean).join('\n\n');
  const hp=find('※ 평가항목'),hr=g[hp.r];const colOf=l=>hr.findIndex(c=>norm(txt(c))===norm(l));const oxC=colOf('O,X'),ptC=colOf('배점'),scC=colOf('점수');
  if(oxC<0||ptC<0||scC<0)fail('평가항목 표의 O,X·배점·점수 열을 찾지 못했습니다.');
  const raw=[];let totalRow=null;
  for(let r=hp.r+1;r<g.length;r++){const row=g[r];const lead=row.slice(0,oxC).map((c,i)=>({i,t:txt(c).trim()})).filter(x=>x.t);if(lead.some(x=>norm(x.t).startsWith('총점'))){totalRow=r;break;}if(!lead.length&&!txt(row[oxC]))continue;raw.push({r,lead,ox:txt(row[oxC]).trim().toUpperCase(),pts:row[ptC]?.v,sc:row[scC]});}
  if(!raw.length)fail('평가항목을 읽지 못했습니다.');
  const textCol=(()=>{const cnt={};raw.forEach(x=>{const i=x.lead[x.lead.length-1]?.i;cnt[i]=(cnt[i]||0)+1;});return +Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0][0];})();
  const bigCol=Math.min(...raw.flatMap(x=>x.lead.map(l=>l.i)));
  let big='',sub='';const items=[];const oxColL=X.utils.encode_col(oxC);
  raw.forEach((x,k)=>{const at=i=>x.lead.find(l=>l.i===i)?.t;if(at(bigCol)!==undefined&&bigCol<textCol){big=at(bigCol).replace(/\s+/g,' ');sub='';}const s=x.lead.find(l=>l.i>bigCol&&l.i<textCol);if(s)sub=s.t.replace(/\s+/g,' ');const text=(at(textCol)||'').replace(/\s+/g,' ').trim();
   const pts=typeof x.pts==='number'?x.pts:Number(x.pts);const flags=[];const ox=x.ox==='O'||x.ox==='○'?'O':x.ox==='X'||x.ox==='×'?'X':'';if(!ox)flags.push('O·X 빈칸');
   const sv=x.sc?.v,f=x.sc?.f||'';let score=typeof sv==='number'?sv:null;if(f.includes('#REF!'))flags.push('점수 수식 참조 오류(#REF!)');else{const m=f.match(new RegExp(oxColL+'(\\d+)\\s*=\\s*"O"'));if(m&&+m[1]!==x.r+1)flags.push('점수 수식이 다른 행('+oxColL+m[1]+')을 참조');}
   if(score===null&&!f.includes('#REF!'))flags.push('점수 값 없음('+String(sv??'빈칸')+')');const expect=ox==='O'&&Number.isFinite(pts)?pts:0;if(score!==null&&Number.isFinite(pts)&&score!==expect)flags.push('점수 '+score+' ≠ O·X 기준 '+expect+(f?'':' · 수식 없는 고정값(의도적 조정인지 확인)'));
   items.push({no:k+1,row:x.r+1,cat:big,sub,text,ox,pts:Number.isFinite(pts)?pts:null,score,flags});});
  const scoreCol=X.utils.encode_col(scC);let total=null;if(totalRow!==null){const c=g[totalRow][scC];total=typeof c?.v==='number'?c.v:null;if(total===null)for(const c of g[totalRow])if(typeof c?.v==='number'){total=c.v;break;}}
  const max=items.reduce((a,x)=>a+(x.pts||0),0),recalc=items.reduce((a,x)=>a+(x.ox==='O'?x.pts||0:0),0),sumScores=items.reduce((a,x)=>a+(x.score||0),0);
  const flagged=items.filter(x=>x.flags.length);if(flagged.length)warnings.push('수식·값 확인 필요 '+flagged.length+'곳: '+flagged.map(x=>x.row+'행 '+x.flags.join('/')).join(', '));
  if(total!==null&&total!==recalc)warnings.push('원본 총점 '+total+'점은 그대로 보존합니다. O·X와 배점으로 다시 계산하면 '+recalc+'점입니다.');
  if(total===null)warnings.push('총점 셀을 읽지 못해 재계산 점수만 참고로 표시합니다.');
  if(o.codes&&!o.codes.includes(code))warnings.push('파일의 매장코드 '+code+'는 담당 11개점에 없습니다. 매장을 직접 확인해 주세요.');
  const fbs=[];let dueDays=null;const fbSheet=sheetsText.find(s=>s!==main&&s.g.some(r=>r.some(c=>norm(txt(c)).includes('FB공유'))));
  if(fbSheet){for(const r of fbSheet.g)for(const c of r){const m=txt(c).replace(/\s/g,'').match(/입점일\+D(\d+)/i);if(m)dueDays=+m[1];}
   fbSheet.g.forEach((row,r)=>{const cols=row.map((c,i)=>norm(txt(c))==='FB'?i:-1).filter(i=>i>=0);if(cols.length<2||!fbSheet.g[r+1])return;const nxt=fbSheet.g[r+1];cols.forEach(i=>{const t=txt(nxt[i]).trim();if(!t)return;const wc=row.findIndex((c,j)=>j>i&&norm(txt(c))==='실시자');const who=wc>=0?txt(nxt[wc]).trim():'';fbs.push({text:t.replace(/\n+/g,' / ').slice(0,300),done:!!who});});});}
  // 본사 양식 기본: FB 수정 완료일 = 입점일 +D2 (시트에서 못 읽으면 기본값으로 쓰고 표시)
  const dueAssumed=dueDays===null;if(dueAssumed)dueDays=2;
  const due=D.plus(date,dueDays);
  // AM·CL 양식 구분: AM 양식은 '입점 정보'(지역장·입점/퇴점 시간), CL 양식은 '매장 기초 정보'에 입점일자가 있고 총평·수치과제가 있다.
  const hasAMInfo=!!find('입점 정보')||!!find('지역장'),hasCL=!find('입점 정보')&&!find('지역장')&&!!find('※ 총평');
  const form=hasAMInfo?'AM':hasCL?'CL':'';const evaluator=form==='AM'?String(right('지역장')??'').trim().slice(0,40):'';const manager=String(right('점장')??'').trim().slice(0,40);
  // 등급 산출 조건(양식별로 다름): 금번 평가 셀 수식에서 점수 기준과 필수 확인 항목을 읽어 그대로 보존한다.
  let gradeRule=null;{const gp=find('금번 평가');if(gp){let cell=null;for(let c=gp.c+1;c<g[gp.r].length;c++){if(g[gp.r][c]&&g[gp.r][c].v!=null&&g[gp.r][c].v!==''){cell=g[gp.r][c];break;}}const f=cell?.f||'';
   if(f){const th=[...f.matchAll(/>=\s*(\d+)/g)].map(m=>+m[1]);const ors=[...f.matchAll(/OR\(([^)]*)\)/g)].map(m=>[...new Set([...m[1].matchAll(new RegExp(oxColL+'(\\d+)','g'))].map(x=>+x[1]))].map(row=>items.find(i=>i.row===row)?.no).filter(Boolean));
    if(th.length>=4)gradeRule={thresholds:th.slice(0,4),a:ors[0]||[],b:ors[1]||[],formula:f.slice(0,600)};}}}
  const gradeOfScore=(score)=>{if(!gradeRule)return '';const [t1,t2,t3,t4]=gradeRule.thresholds,isX=no=>items.find(i=>i.no===no)?.ox==='X';if(score>=t1)return gradeRule.a.some(isX)?'B':'A';if(score>=t2)return gradeRule.b.some(isX)?'C':'B';if(score>=t3)return 'C';if(score>=t4)return 'D';return 'F';};
  const gradeRecalc=gradeOfScore(recalc);if(gradeRule&&gradeRecalc&&total!==null&&recalc!==total&&gradeRecalc!==gradeOf('금번 평가'))warnings.push('재계산 '+recalc+'점에 이 양식의 등급 조건을 적용하면 '+gradeRecalc+'등급입니다(원본 '+(gradeOf('금번 평가')||'—')+'등급 보존, 참고용).');
  if(!form)warnings.push('AM·CL 양식을 확정하지 못했습니다. 평가 구분을 직접 선택해 주세요.');
  const doneCount=items.filter(x=>x.ox==='X').length;
  return {type:'visit',form,evaluator,manager,gradeRule,gradeRecalc,dueAssumed,code,name,date,arrival:time(right('입점시간')),departure:time(right('퇴점시간')),gradePrev:gradeOf('전회 평가'),grade:gradeOf('금번 평가'),total,recalc,max,sumScores,items,xCount:doneCount,note:note.slice(0,6000),fbs:fbs.slice(0,40),dueDays,due,numbers,sheet:main.name,sourceSheets:[main.name,...fbSheet?[fbSheet.name]:[]],warnings,basis:'원본 총점·등급 보존 · O·X×배점 재계산은 참고'};
 }

 // ── FPOS 판매현황(일별 거래 내역) → 일별 합계 ─────────────────────────
 // 2026-12-15 통합 요청서 5: 브라우저(작업 스레드) 안에서만 읽고, 밖으로는 합계·건수만 돌려준다(영수증번호·고객·직원·쿠폰·행 단위 내역은 반환하지 않음).
 // 헤더 이름(공백·줄바꿈 제거)으로 열을 찾는다. 합계 행은 더하지 않고 검산에만 쓴다. 부호(반품·교환)는 보존한다.
 const SALES_BAG='MSE5ZZ3001',SALES_VER='fpos-2';
 function salesHeaderIndex(rows){for(let i=0;i<Math.min(rows.length,10);i++){const h=(rows[i]||[]).map(norm);if(h.includes('영수증번호')&&h.includes('실판매금액')&&h.includes('제품코드'))return i;}return -1;}
 function excelDate(v){if(typeof v==='number'&&Number.isFinite(v)&&v>20000&&v<80000){const t=new Date(Math.round((v-25569)*864e5));return t.toISOString().slice(0,10);}if(v instanceof Date&&!isNaN(v))return new Date(v.getTime()-v.getTimezoneOffset()*6e4).toISOString().slice(0,10);const t=String(v??'').trim(),m=t.match(/^(20\d{2})[.\-/]?(\d{2})[.\-/]?(\d{2})/);return m?m[1]+'-'+m[2]+'-'+m[3]:'';}
 // 2026-12-20 다중 일자: 파일 안 판매일자(=영수증 영업일)별로 나눠 같은 계산식(salesDay)을 날짜마다 따로 적용한다. 여러 날을 한 날에 합치지 않는다.
 // 합계·소계 행(영수증번호 없음 + '합계'/'소계'/'총계' 칸)은 더하지 않고, 앞 구간 합계 또는 처음부터의 누계와 맞는지만 검산한다.
 function salesBucket(){return {n:0,qty:0,amt:0,bagQty:0,bagAmt:0,promo:0,normAmt:0,saleAmt:0,otherKindAmt:0,retQty:0,retAmt:0,retRows:0,R:new Map()};}
 function salesDay(B,c){let pos=0,zero=0,neg=0,bagOnly=0,b1=0,b2=0,b3=0,exch=0,retOnly=0;
  for(const x of B.R.values()){if(!x.np){bagOnly++;continue;}if(x.pa>0){pos++;if(x.pq===1)b1++;else if(x.pq===2)b2++;else if(x.pq>=3)b3++;}else if(x.pa===0)zero++;else neg++;if(x.neg&&x.pos)exch++;else if(x.neg&&!x.pos)retOnly++;}
  const summary={gross:B.amt,qty:B.qty,bagQty:B.bagQty,bagAmt:B.bagAmt,prodAmt:B.amt-B.bagAmt,prodQty:B.qty-B.bagQty,rcpt:B.R.size,rcptProd:B.R.size-bagOnly,rcptPos:pos,rcptZero:zero,rcptNeg:neg,rcptBagOnly:bagOnly};
  const extras={single:b1,double:b2,multi:b3,basketOther:pos-b1-b2-b3,normalAmt:c.kind>=0?B.normAmt:null,saleAmt:c.kind>=0?B.saleAmt:null,otherKindAmt:c.kind>=0?B.otherKindAmt:null,returnAmt:B.retAmt,returnQty:B.retQty,returnRows:B.retRows,exchangeRcpt:exch,returnOnlyRcpt:retOnly,promoAmt:c.promo>=0?B.promo:null};
  B.R.clear();return {summary,extras,rowCount:B.n};}
 const SALES_MAX_DAYS=62;
 function readSales(X,bytes,head,o){
  const wb=sheets(X,bytes,{sheets:[head.name]}),rows=rowsOf(X,wb.Sheets[head.name]),hi=salesHeaderIndex(rows);if(hi<0)fail('판매현황 머리행을 찾을 수 없습니다.');
  const h=rows[hi].map(norm),col=name=>h.indexOf(name),need={date:'판매일자',sku:'제품코드',rcpt:'영수증번호',qty:'수량',amt:'실판매금액'},c={};
  const lost=Object.entries(need).filter(([k,v])=>(c[k]=col(v))<0).map(([,v])=>v);if(lost.length)fail('판매현황 필수 열이 없습니다: '+lost.join(', ')+'. FPOS 판매현황 전체 열로 다시 추출해 주세요.');
  c.kind=col('실적구분');c.promo=col('프로모션할인금액');
  const int=(v,label,row)=>{if(v===null||v===undefined||v==='')return 0;if(typeof v==='string'&&/^-?[\d,]+$/.test(v.trim()))v=Number(v.replaceAll(',',''));if(!Number.isFinite(v)||!Number.isInteger(v))fail(row+'행 '+label+' 값을 숫자로 읽을 수 없습니다.');return v;};
  const TOTAL=new Set(['합계','소계','총계']);let totals=0,n=0,qty=0,amt=0,promo=0,promoMismatch=false;const codes=new Set(),bad=[],days=new Map(),T=[];
  for(let i=hi+1;i<rows.length;i++){const r=rows[i]||[];if(!r.some(nonempty))continue;
   if(!String(r[c.rcpt]??'').trim()&&r.some(v=>TOTAL.has(norm(v)))){totals++;T.push({row:i+1,q:int(r[c.qty],'합계 수량',i+1),a:int(r[c.amt],'합계 실판매금액',i+1),p:c.promo>=0?int(r[c.promo],'합계 프로모션 할인',i+1):null,at:[qty,amt,promo]});continue;}
   const rc=String(r[c.rcpt]??'').trim(),q=int(r[c.qty],'수량',i+1),a=int(r[c.amt],'실판매금액',i+1),sku=String(r[c.sku]??'').trim().toUpperCase(),d=excelDate(r[c.date]);
   if(!rc){bad.push(i+1);continue;}const m=rc.match(/^(\d{8})([A-Z]{3}\d{3})/);if(!m){fail((i+1)+'행 영수증번호에서 영업일·매장코드를 확인할 수 없습니다. 다른 양식이면 직접 입력해 주세요.');}
   const rd=m[1].slice(0,4)+'-'+m[1].slice(4,6)+'-'+m[1].slice(6,8);if(!d)fail((i+1)+'행 판매일자를 읽을 수 없습니다.');if(!D.validDate(d))fail((i+1)+'행 판매일자('+d+')가 올바른 날짜가 아닙니다.');if(d!==rd)fail((i+1)+'행 판매일자('+d+')와 영수증 영업일('+rd+')이 다릅니다.');
   codes.add(m[2]);if(!days.has(d)){if(days.size>=SALES_MAX_DAYS)fail('영업일이 '+SALES_MAX_DAYS+'일을 넘습니다. 두 달 이하로 나눠 추출해 주세요.');days.set(d,salesBucket());}const B=days.get(d);
   n++;qty+=q;amt+=a;B.n++;B.qty+=q;B.amt+=a;
   if(!B.R.has(rc))B.R.set(rc,{pq:0,pa:0,np:0,neg:0,pos:0,bag:0});const x=B.R.get(rc);
   if(sku===SALES_BAG){B.bagQty+=q;B.bagAmt+=a;x.bag+=q;}
   else{x.pq+=q;x.pa+=a;x.np++;if(a<0||q<0){x.neg++;B.retQty+=q<0?-q:0;B.retAmt+=a<0?-a:0;B.retRows++;}else if(a>0||q>0)x.pos++;
    const k=c.kind>=0?norm(r[c.kind]):'';if(k==='정상')B.normAmt+=a;else if(k==='세일')B.saleAmt+=a;else B.otherKindAmt+=a;}
   if(c.promo>=0){const p=int(r[c.promo],'프로모션 할인금액',i+1);promo+=p;B.promo+=p;}}
  if(bad.length)fail('영수증번호가 없는 거래 행이 '+bad.length+'개 있습니다('+bad.slice(0,3).join(', ')+'행). 원본을 확인해 주세요.');
  if(!n)fail('판매 거래 행이 없습니다. 영업일과 매장을 확인해 다시 추출해 주세요.');
  // 합계 행 검산: 파일 전체 합계, 또는 바로 앞 합계 행 이후 구간(아래 소계), 또는 다음 합계 행까지 구간(위 소계)과 맞아야 한다.
  const full=[qty,amt,promo];T.forEach((t,k)=>{const prev=k?T[k-1].at:[0,0,0],next=k<T.length-1?T[k+1].at:full,cands=[full,full.map((v,j)=>t.at[j]-prev[j]),full.map((v,j)=>next[j]-t.at[j])];const hit=cands.find(x=>x[0]===t.q&&x[1]===t.a);
   if(!hit)fail('파일 합계 행과 거래 행 합계가 다릅니다('+t.row+'행 · 수량 '+t.q+' / '+qty+', 금액 '+t.a+' / '+amt+'). 일부 행이 빠졌을 수 있습니다.');if(t.p!==null&&t.p!==hit[2])promoMismatch=true;});const checked=T.length;
  if(codes.size>1)fail('여러 매장('+[...codes].join(', ')+')이 섞여 있습니다. 한 매장씩 추출해 주세요.');
  const code=[...codes][0],dates=[...days.keys()].sort();
  if(Array.isArray(o.codes)&&o.codes.length&&!o.codes.includes(code))fail('등록된 담당 매장이 아닌 매장코드('+code+')의 파일입니다.');
  if(o.code&&o.code!==code)fail('선택한 매장('+o.code+')과 파일의 매장('+code+')이 다릅니다. 매장을 확인해 주세요.');
  if(o.today){const fut=dates.filter(d=>d>o.today);if(fut.length)fail('미래 영업일('+fut.join(', ')+')이 들어 있는 파일입니다.');}
  const warnings=[],check=checked?'ok':'none';
  if(!checked)warnings.push('합계 행이 없어 파일 자체 검산을 하지 못했습니다. 전체 열·전체 행으로 추출했는지 확인해 주세요.');
  if(promoMismatch)warnings.push('프로모션 할인금액 합계가 합계 행과 다릅니다(분석 참고값에만 영향).');
  const list=dates.map(d=>({date:d,...salesDay(days.get(d),c)}));days.clear();
  const noBag=list.filter(x=>x.summary.bagQty===0).map(x=>x.date);if(noBag.length)warnings.push('쇼핑백('+SALES_BAG+') 판매가 없는 날이 있습니다'+(list.length>1?'('+noBag.map(d=>d.slice(5).replace('-','/')).join(', ')+')':'')+'. 실제로 없었는지 확인해 주세요.');
  if(o.today&&dates.includes(o.today))warnings.push('오늘('+o.today.slice(5).replace('-','/')+') 자료가 들어 있습니다. 마감 전 자료일 수 있으니 영업 종료 후 다시 확인해 주세요.');
  const one=list.length===1?list[0]:null;
  return {type:'sales',ver:SALES_VER,code,date:dates[0],from:dates[0],to:dates.at(-1),sheet:head.name,rowCount:n,check,...(one?{summary:one.summary,extras:one.extras}:{}),days:list,warnings,notes:['총매출 = 실판매금액 합계(부호 포함). 매출금액(N열)·단가×수량은 쓰지 않습니다.','쇼핑백은 품번 '+SALES_BAG+'만 분리합니다(금액 고정·100원 상품 일괄 제외 없음).',...(list.length>1?['영업일 '+list.length+'일을 판매일자별로 나눠 하루씩 같은 기준으로 계산했습니다. 거래가 없는 날은 0원으로 만들지 않습니다.']:[]),'파일 합계와 맞아도 전일 전체 자료(마감 후·전 상품)라는 보장은 없습니다.','키즈 매출은 자동 분류하지 않습니다(기존 값 유지).'],sourceSheets:[head.name]};}
 function parse(X,bytes,options={}){
  if(!bytes||bytes.byteLength<64)fail('유효한 엑셀 파일이 아닙니다.');if(bytes.byteLength>40*1024*1024)fail('40MB 이하 엑셀 파일을 등록해 주세요.');const o={codes:D.roster.map(s=>s.code),...options};
  let wb;try{wb=sheets(X,bytes,{sheetRows:14});}catch{fail('엑셀 파일을 읽을 수 없습니다. 암호화 여부와 파일 형식을 확인해 주세요.');}
  const heads=wb.SheetNames.map(name=>({name,rows:rowsOf(X,wb.Sheets[name])}));const all=heads.map(s=>textRows(s.rows)).join('|');let out;
  const fpos=heads.find(s=>textRows(s.rows).includes('월별판매리포트')&&textRows(s.rows).includes('누계목표'));
  const salesHead=heads.find(s=>salesHeaderIndex(s.rows)>=0);
  if(salesHead){const out=readSales(X,bytes,salesHead,o);out.schema=1;out.originalBytes=bytes.byteLength;return out;}
  if(options.mode==='sales')fail('FPOS 판매현황(일별 거래 내역) 양식이 아닙니다. 월별 판매리포트는 아래 「월 목표 등록」에 올려 주세요.');
  if((all.includes('입점정보')||all.includes('매장기초정보'))&&heads.some(s=>norm(s.name).includes('입점이력')||textRows(s.rows).includes('입점이력')))out=readVisit(X,bytes,o);
  else if(fpos)out=readFpos(X,bytes,fpos,o);
  else if(all.includes('시즌별재고모니터링'))out=readSeason(X,bytes,heads,o);
  else if(all.includes('주별톱에리어'))out=readTop(X,bytes,heads,o);
  else if(all.includes('TOPTENKIDS복합점매출한판'))out=readKids(X,bytes,heads,o);
  else if(all.includes('수불에리어'))out=readInventory(X,bytes,heads,o);
  else if(heads.some(s=>weekFromName(s.name)))out=readKpi(X,bytes,heads,o);
  else if(all.includes('입점')||heads.some(s=>norm(s.name).includes('입점')))out=readVisit(X,bytes,o);
  else fail('지원 양식이 아닙니다. FPOS 판매리포트 또는 본사 주간자료 5종인지 확인해 주세요. 성인 주간수치는 제외됩니다.');
  out.schema=1;out.originalBytes=bytes.byteLength;return out;
 }
 return {parse};
})();
