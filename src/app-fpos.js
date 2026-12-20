// ===== 2026-12-15 통합 요청서 5: FPOS 판매현황 엑셀로 일별 실적 입력 =====
// 파일은 이 브라우저의 작업 스레드(import-worker)에서만 읽는다. 서버에는 매장·영업일·합계·건수·집계 버전만 보낸다.
// 미리보기·취소·오류만으로는 아무것도 쓰지 않는다. 저장은 「실적 저장」(정정은 차이 확인 후) 한 번뿐이다.
// 2026-12-15 구매건수 A안 확정: 구매건수 = 상품 행이 있는 영수증 수(쇼핑백만 결제한 영수증 제외), 판매수량 = 쇼핑백 제외 상품 순수량. 키즈 매출 칸은 바꾸지 않는다.
// 안내 문구(12-20): FPOS 판매현황 → 판매기간 설정 → 조회구분 '상세현황' → 조회 → 엑셀 저장. Sheet1은 안내용 이름이며 파일명으로 막지 않는다.
// 2026-12-20 다중 일자: 파일 안 판매일자별로 나눈 하루 요약을 날짜별 미리보기(신규·동일·변경·휴무일 거래)로 보여 주고, 고른 날짜만 한 번의 요청으로 저장한다(날짜마다 서버에서 따로 검증·저장).
const FP={st:null};
function fposClear(){FP.st=null;const el=$('#sales-file');if(el)el.value='';}
function fposBox(code,date,closed){if(portal!=='sales'||code!==myStore())return '';const s=FP.st;
 if(s&&s.code!==code)fposClear();
 const st=FP.st;
 if(!st)return '<div class="fpos-box"><label class="drop-zone fpos-drop" data-drop="sales"><span class="fp-title"><b>판매현황 엑셀 불러오기</b><em class="fp-tip">끌어다 놓기 또는 눌러서 선택</em></span><span class="fp-path">FPOS 판매현황 → 판매기간 설정 → 조회구분 ‘상세현황’ → 조회 → 엑셀 저장</span><span>저장된 <b class="fp-sheet">Sheet1</b> 파일을 그대로 불러오세요. 여러 날짜의 실적도 일자별로 자동 등록할 수 있습니다. <span class="fp-tip">※ 품번 필터 없이 전체 상품 조회</span></span><input id="sales-file" type="file" accept=".xls,.xlsx" aria-label="FPOS 판매현황 엑셀 선택"></label></div><p class="entry-or"><span>또는 직접 입력</span></p>';
 if(st.loading)return '<div class="fpos-box"><div class="fpos-preview loading" role="status"><p><b>'+esc(st.name)+'</b> 읽는 중…</p><p class="meta">이 기기 브라우저에서 합계만 계산하고 있습니다.</p></div></div>';
 if(st.error)return '<div class="fpos-box"><div class="fpos-preview error" role="alert"><div class="fp-head"><h3>판매현황 확인</h3>'+pill('저장 안 됨','bad')+'</div><p class="fp-err">'+esc(st.error)+'</p><p class="meta">'+esc(st.name)+' · 아무것도 저장하지 않았습니다.</p><div class="buttons">'+button('다른 파일 선택','fpos-cancel',{},'mini')+'</div></div></div><p class="entry-or"><span>또는 직접 입력</span></p>';
 if(st.multi)return fposMultiBox(st,code);
 const p=st.parsed,sm=p.summary,ex=st.existing||{},had=D.finite(D.actual(ex)),eq=had&&ex.manualActual===sm.gross&&ex.transactions===sm.rcptProd&&ex.units===sm.prodQty,same=eq&&ex.fpos?.fp===st.fp,fill=eq&&!same,diff=had&&!same?sm.gross-D.actual(ex):null,other=p.date!==date;
 const tag=same?pill('이미 같은 값으로 등록됨','good'):fill?pill('정보 추가','warn'):had?pill('정정 · 기존 값과 다름','warn'):pill('저장 전','warn');
 const cells=[['매장',esc(storeName(p.code))+'<small>'+esc(p.code)+'</small>'],['영업일',md(p.date)],['총매출',won(sm.gross)+'원'],['판매수량',n(sm.prodQty)+'개<small>쇼핑백 '+n(sm.bagQty)+'개 제외</small>'],['구매건수',n(sm.rcptProd)+'건<small>상품 포함 영수증'+(sm.rcptBagOnly?' · 쇼핑백만 '+n(sm.rcptBagOnly)+'건 제외':'')+'</small>']];
 const chg=had&&!same&&!fill?[['매출',D.actual(ex),sm.gross,'원'],['판매수량',ex.units,sm.prodQty,'개'],['구매건수',ex.transactions,sm.rcptProd,'건']].filter(([,a,b])=>(a??null)!==b):[];
 return '<div class="fpos-box"><section class="fpos-preview" aria-labelledby="fp-h"><div class="fp-head"><h3 id="fp-h">판매현황 확인</h3>'+tag+'</div><dl class="fp-grid">'+cells.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+
  (other?'<p class="fp-note">파일의 영업일 <b>'+md(p.date)+'</b> 실적으로 저장됩니다(위에서 고른 날짜 '+md(date)+'와 다름).</p>':'')+
  (chg.length?'<p class="fp-diff" role="note">'+chg.map(([k,a,b,u])=>k+' '+(D.finite(a)?(u==='원'?won(a):n(a)):'빈칸')+' → <b>'+(u==='원'?won(b):n(b))+u+'</b>'+(D.finite(a)&&k==='매출'?' ('+(diff>0?'+':diff<0?'−':'')+won(Math.abs(diff))+'원)':'')).join(' · ')+(ex.src==='fpos'?' · 이전 판매현황 등록값':' · 직접 입력값')+'</p>':'')+
  (fill?'<p class="fp-note">'+FP_FILL+'</p>':'')+
  (p.warnings||[]).map(w=>'<p class="fp-warn">'+esc(w)+'</p>').join('')+(st.saveError?'<p class="fp-err" role="alert">'+esc(st.saveError)+'</p>':'')+
  '<div class="buttons fp-btns">'+(same?button('닫기','fpos-cancel',{},'primary'):button(had&&!fill?'정정 내용 확인':'실적 저장','fpos-save',{},'primary'))+button('상세','fpos-detail',{},'')+(same?'':button('취소','fpos-cancel',{},'link-btn'))+'</div>'+
  '<p class="meta">파일 원본과 거래 내역은 서버로 보내지 않습니다. 매출·판매수량·구매건수 합계만 저장되며 키즈 매출 칸은 바꾸지 않습니다.</p></section></div><p class="entry-or"><span>또는 직접 입력</span></p>';}
async function fposRow(code,date){const b=await api('/api/sales/range?from='+date+'&to='+date);return (b.daily||[]).find(r=>r.code===code&&r.date===date)||null;}
const fposFp=(sm,ver)=>(ver||'fpos-2')+':'+['gross','qty','bagQty','bagAmt','prodAmt','prodQty','rcpt','rcptProd','rcptPos','rcptZero','rcptNeg','rcptBagOnly'].map(k=>sm[k]).join(',');
async function fposSelect(file){const code=myStore();if(!file)return;if(!code)throw Error('매장을 먼저 선택해 주세요.');if(!/\.(xls|xlsx)$/i.test(file.name))throw Error('.xls 또는 .xlsx 파일만 불러올 수 있습니다.');if(file.size>40*1024*1024)throw Error('40MB 이하 파일만 불러올 수 있습니다.');
 FP.st={code,name:file.name,loading:true};render();
 try{const parsed=await parseFile(file,{codes:activeStores().map(s=>s.code),code,mode:'sales',today:D.today()});if(FP.st?.code!==code)return;if(parsed.type!=='sales')throw Error('FPOS 판매현황(일별 거래 내역) 양식이 아닙니다.');
  const keep={type:parsed.type,ver:parsed.ver,code:parsed.code,date:parsed.date,from:parsed.from,to:parsed.to,check:parsed.check,rowCount:parsed.rowCount,summary:parsed.summary,extras:parsed.extras,days:(parsed.days||[]).map(x=>({date:x.date,summary:x.summary,extras:x.extras,rowCount:x.rowCount})),warnings:parsed.warnings||[],notes:parsed.notes||[]};
  if(keep.days.length>1){const rows=await fposRows(keep.code,keep.from,keep.to);if(FP.st?.code!==code)return;FP.st=fposMultiState(code,file.name,keep,rows);render();return;}
  if(!keep.summary&&keep.days[0]){keep.summary=keep.days[0].summary;keep.extras=keep.days[0].extras;}
  const existing=await fposRow(keep.code,keep.date);if(FP.st?.code!==code)return;FP.st={code,name:file.name,parsed:keep,fp:fposFp(keep.summary,keep.ver),existing};}
 catch(e){if(FP.st?.code===code)FP.st={code,name:file.name,error:e.message||'파일을 읽을 수 없습니다.'};}
 render();}
const FP_FILL='매출·판매수량·구매건수는 직접 입력한 값과 같습니다. 저장하면 쇼핑백·상품 순매출 정보가 더해져 객단가·평균단가를 상품 매출 기준으로 계산합니다.';
// 점장용 기본 항목 5개. 영수증 구분·교환·반품·분석 후보와 확인 사유는 접는 영역(검산 정보)에 둔다.
const fpBasic=sm=>[['총매출',won(sm.gross)+'원','쇼핑백 포함 · 반품·교환 부호 포함'],['쇼핑백',n(sm.bagQty)+'개 · '+won(sm.bagAmt)+'원','품번 MSE5ZZ3001'],['상품 순매출',won(sm.prodAmt)+'원','쇼핑백 제외 · 객단가·평균단가 기준'],['판매수량',n(sm.prodQty)+'개','쇼핑백 제외'],['구매건수',n(sm.rcptProd)+'건','상품이 있는 영수증 · 쇼핑백만 결제 '+n(sm.rcptBagOnly)+'건 제외']];
const fpChecks=p=>[(p.check==='ok'?'파일 합계 행과 거래 행 합계(수량·실판매금액)가 일치합니다.':'합계 행이 없어 파일 자체 검산을 하지 못했습니다.'),'거래 '+n(p.rowCount)+'행 · 영수증번호의 영업일·매장코드가 판매일자·선택 매장과 일치합니다.',...(p.warnings||[]),...(p.notes||[])];
function fposDetail(){const st=FP.st;if(!st?.parsed)return;const p=st.parsed,sm=p.summary,x=p.extras||{},row=(k,v,s)=>'<tr><th scope="row">'+k+(s?'<small>'+s+'</small>':'')+'</th><td class="num">'+String(v).split(' · ').map(t=>'<span class="nw">'+t+'</span>').join(' · ')+'</td></tr>',tb=(h,rows)=>(h?'<h3 class="modal-sub">'+h+'</h3>':'')+'<div class="table-wrap"><table class="fp-table">'+'<tbody>'+rows.join('')+'</tbody></table></div>';
 modal('판매현황 상세 · '+storeName(p.code)+' · '+md(p.date),
  tb('',fpBasic(sm).map(([k,v,s])=>row(k,v,s)))+
  '<details class="fp-more"><summary>검산 정보 보기</summary>'+
  tb('영수증 구분',[row('전체 영수증',n(sm.rcpt)+'건','쇼핑백만 결제 포함'),row('상품이 있는 영수증',n(sm.rcptProd)+'건','구매건수로 저장'),row('상품 금액이 0원보다 큰 영수증',n(sm.rcptPos)+'건','검산용 · 저장 안 함'),row('상품 금액 0원 영수증',n(sm.rcptZero)+'건','교환 등'),row('상품 금액이 음수인 영수증',n(sm.rcptNeg)+'건','반품'),row('쇼핑백만 결제',n(sm.rcptBagOnly)+'건','구매건수에서 제외'),row('총수량',n(sm.qty)+'개','쇼핑백 포함 순수량')])+
  tb('교환·반품',[row('반품 행(음수)',n(x.returnRows)+'행 · '+n(x.returnQty)+'개 · '+won(x.returnAmt)+'원','교환의 반품 행 포함'),row('교환 영수증',n(x.exchangeRcpt)+'건','같은 영수증에 반품·판매 행이 함께 있음'),row('반품만 있는 영수증',n(x.returnOnlyRcpt)+'건','')])+
  tb('분석 참고 · 저장하지 않음',[row('단품 구매',n(x.single)+'건','상품 1개 영수증'),row('2개 구매',n(x.double)+'건',''),row('3개 이상 구매',n(x.multi)+'건',''),row('정상 판매(실적구분)',x.normalAmt===null?'열 없음':won(x.normalAmt)+'원','쇼핑백 제외'),row('세일 판매(실적구분)',x.saleAmt===null?'열 없음':won(x.saleAmt)+'원','쇼핑백 제외'),row('프로모션 할인금액',x.promoAmt===null?'열 없음':won(x.promoAmt)+'원','')])+
  '<h3 class="modal-sub">확인 사유</h3><ul class="fp-notes">'+fpChecks(p).map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></details>',button('닫기','close'));}
async function fposSave(confirmed){const st=FP.st;if(!st?.parsed||A.fposBusy)return;const p=st.parsed,ex=st.existing||{},had=D.finite(D.actual(ex));
 const sm0=p.summary,fill=had&&ex.manualActual===sm0.gross&&ex.transactions===sm0.rcptProd&&ex.units===sm0.prodQty;
 if(had&&!fill&&!confirmed){const sm=p.summary,v=(x,u)=>D.finite(x)?(u==='원'?won(x):n(x))+u:'빈칸',rows=[['매출',D.actual(ex),sm.gross,'원'],['판매수량',ex.units,sm.prodQty,'개'],['구매건수',ex.transactions,sm.rcptProd,'건']];
  modal('실적 정정 확인 · '+storeName(p.code)+' '+md(p.date),'<p>이미 등록된 실적을 판매현황 파일 값으로 바꿉니다.</p><div class="table-wrap"><table class="fp-table fp-cmp"><thead><tr><th>항목</th><th class="num">기존</th><th class="num">파일</th></tr></thead><tbody>'+rows.map(([k,a,b,u])=>'<tr><th scope="row">'+k+'</th><td class="num">'+v(a,u)+'</td><td class="num">'+((a??null)!==b?'<b>'+v(b,u)+'</b>':v(b,u))+'</td></tr>').join('')+'</tbody></table></div><p class="meta">매출 차이 '+signed(sm.gross-D.actual(ex))+'. 기존 값은 수정이력에 남습니다. 키즈 매출 칸과 메모·월 목표는 바뀌지 않습니다.</p>',button('취소','close')+button('정정 저장','fpos-confirm',{},'primary'));return;}
 A.fposBusy=true;try{const r=await api('/api/daily/fpos',{code:p.code,date:p.date,version:ex.version||0,ver:p.ver,summary:p.summary});closeModal();fposClear();A.unlocked=null;await refresh();notify(r.same?'이미 같은 값으로 등록되어 있어 새로 저장하지 않았습니다.':storeName(p.code)+' '+md(p.date)+' 실적을 판매현황 파일로 저장했습니다.');}
 catch(e){closeModal();if(FP.st===st){st.saveError=(e instanceof TypeError||/fetch|network|load failed/i.test(e.message||''))?'네트워크 연결이 끊겨 저장하지 못했습니다. 연결을 확인하고 다시 눌러 주세요. (저장된 내용 없음)':(e.message||'저장하지 못했습니다. 다시 시도해 주세요.');if(/다른 기기/.test(st.saveError)){try{st.existing=await fposRow(p.code,p.date);await refresh();}catch{}}}render();}
 finally{A.fposBusy=false;}}
async function fposAct(act,d){if(act==='fpos-cancel'){fposClear();render();return;}if(act==='fpos-pick'||act==='fpos-pick-all'){fposPick(act,d);return;}if(act==='fpos-mdetail')return fposMultiDetail();if(act==='fpos-msave')return fposMultiSave(false);if(act==='fpos-mconfirm')return fposMultiSave(true);if(act==='fpos-detail')return fposDetail();if(act==='fpos-save')return fposSave(false);if(act==='fpos-confirm')return fposSave(true);}

// ===== 다중 일자 =====
async function fposRows(code,from,to){const b=await api('/api/sales/range?from='+from+'&to='+to);return new Map((b.daily||[]).filter(r=>r.code===code).map(r=>[r.date,r]));}
// 날짜별 상태: new 신규(기본 선택) · same 기존 동일(건너뜀) · changed 변경(기존값 비교, 고를 때만 저장) · closed 정기휴무일인데 거래 있음(확인 후 선택) · today 오늘(마감 전 주의)
function fposDayState(day,ex,ver){const sm=day.summary,had=D.finite(D.actual(ex||{}));const fp=fposFp(sm,ver);
 const eq=had&&ex.manualActual===sm.gross&&ex.transactions===sm.rcptProd&&ex.units===sm.prodQty;
 if(eq&&ex.fpos?.fp===fp)return 'same';if(eq)return 'fill';
 if(had)return 'changed';if(ex&&D.isClosed({date:day.date,...ex}))return 'closed';if(day.date===D.today())return 'today';return 'new';}
// 다른 기기에서 먼저 고친 날(409)은 최신 값으로 다시 비교하고 선택을 풀어, 확인 없이 덮어쓰지 않게 한다.
function fposMultiState(code,name,parsed,rows,prev){const st={code,name,multi:true,parsed,rows,sel:new Set(),done:prev?.done||new Map(),fail:prev?.fail||new Map(),conflict:prev?.conflict||new Set()};
 for(const d of parsed.days){const k=fposDayState(d,rows.get(d.date),parsed.ver);d.state=k;if(prev){if(prev.sel.has(d.date)&&k!=='same'&&!st.conflict.has(d.date))st.sel.add(d.date);}else if(k==='new'||k==='fill')st.sel.add(d.date);}
 return st;}
function fposPick(act,d){const st=FP.st;if(!st?.multi||A.fposBusy)return;const can=st.parsed.days.filter(x=>x.state!=='same'&&!st.done.has(x.date)).map(x=>x.date);
 if(act==='fpos-pick-all'){const all=can.every(x=>st.sel.has(x));for(const x of can)all?st.sel.delete(x):st.sel.add(x);}else if(can.includes(d.date)){st.sel.has(d.date)?st.sel.delete(d.date):st.sel.add(d.date);st.conflict.delete(d.date);}render();}
const FP_STATE={fill:['정보 추가','warn'],new:['신규','warn'],same:['기존 동일','good'],changed:['변경','warn'],closed:['휴무일 거래','bad'],today:['오늘 · 마감 전','warn']};
const fpSum=list=>{const o={days:list.length,gross:0,prodQty:0,rcptProd:0};for(const x of list){o.gross+=x.summary.gross;o.prodQty+=x.summary.prodQty;o.rcptProd+=x.summary.rcptProd;}return o;};
const fpSumLine=o=>'<span class="nw">매출 '+won(o.gross)+'원</span> · <span class="nw">판매수량 '+n(o.prodQty)+'개</span> · <span class="nw">구매건수 '+n(o.rcptProd)+'건</span>';
function fposMultiBox(st,code){const p=st.parsed,days=p.days,cnt=k=>days.filter(x=>x.state===k).length,picked=days.filter(x=>st.sel.has(x.date)&&x.state!=='same'&&!st.done.has(x.date)),sel=picked.length,can=days.filter(x=>x.state!=='same'&&!st.done.has(x.date));
 const gaps=[];for(let d=p.from;d<=p.to;d=D.plus(d,1)){if(!days.some(x=>x.date===d)){const ex=st.rows.get(d);gaps.push(shortDay(d)+(ex&&D.isClosed({date:d,...ex})?' 정기휴무':D.finite(D.actual(ex||{}))?' 기존 실적 유지':''));}if(gaps.length>40)break;}
 const v=(x,u)=>D.finite(x)?(u==='원'?won(x):n(x))+u:'—';
 const rowsHTML=days.map(x=>{const sm=x.summary,ex=st.rows.get(x.date)||{},[lab,tn]=FP_STATE[x.state],done=st.done.get(x.date),failed=st.fail.get(x.date),on=st.sel.has(x.date)&&!done,dis=x.state==='same'||!!done,cf=st.conflict.has(x.date)&&!done;
  const old=(k,cur,u)=>x.state==='changed'&&(ex[k]??null)!==cur?'<small class="fp-old">기존 '+(D.finite(ex[k])?v(ex[k],u):'빈칸')+'</small>':'';
  const tag=done?pill(done==='same'?'기존 동일':'저장됨','good'):failed?pill('저장 실패','bad'):pill(lab,tn);
  return '<li class="fp-day'+(on?' on':'')+(dis?' off':'')+(failed?' is-fail':'')+'"><div class="fp-dh"><label class="fp-pick"><input type="checkbox" data-act="fpos-pick" data-date="'+x.date+'"'+(on?' checked':'')+(dis?' disabled':'')+' aria-label="'+md(x.date)+' 선택"><span>'+shortDay(x.date)+'</span></label>'+tag+'</div>'+
   '<dl class="fp-dv"><div class="fp-g"><dt>매출</dt><dd><span class="nw">'+v(sm.gross,'원')+'</span>'+old('manualActual',sm.gross,'원')+'</dd></div><div><dt>판매수량</dt><dd><span class="nw">'+v(sm.prodQty,'개')+'</span>'+old('units',sm.prodQty,'개')+'</dd></div><div><dt>구매건수</dt><dd><span class="nw">'+v(sm.rcptProd,'건')+'</span>'+old('transactions',sm.rcptProd,'건')+'</dd></div></dl>'+
   (failed?'<p class="fp-fail">저장 실패 · '+esc(failed)+(cf?' 최신 값으로 다시 비교했습니다. 확인 후 체크하면 저장할 수 있습니다.':'')+'</p>':'')+'</li>';}).join('');
 const failN=st.fail.size,doneN=[...st.done.values()].filter(x=>x==='saved').length,S=fpSum(picked),F=fpSum(days);
 return '<div class="fpos-box"><section class="fpos-preview fp-multi" aria-labelledby="fp-h"><div class="fp-head"><h3 id="fp-h">판매현황 확인 · 여러 날짜</h3>'+(failN?pill('일부 실패','bad'):doneN?pill('일부 저장됨','good'):pill('저장 전','warn'))+'</div>'+
  '<p class="fp-scope"><b>'+esc(storeName(p.code))+'</b> · <span class="nw">'+md(p.from).replace(/\(.\)/,'')+'</span> ~ <span class="nw">'+md(p.to).replace(/\(.\)/,'')+'</span></p>'+
  '<p class="fp-counts">총 <b>'+days.length+'일</b> <span>|</span> 신규 '+(cnt('new')+cnt('today'))+'일 <span>|</span> 기존 동일 '+cnt('same')+'일 <span>|</span> 변경 '+cnt('changed')+'일'+(cnt('fill')?' <span>|</span> 정보 추가 '+cnt('fill')+'일':'')+(cnt('closed')?' <span>|</span> <em class="bad-text">휴무일 거래 '+cnt('closed')+'일</em>':'')+'</p>'+
  '<p class="fp-filesum"><b>파일 전체 '+F.days+'일</b> '+fpSumLine(F)+'</p>'+
  '<div class="fp-list"><label class="fp-pick fp-all"><input type="checkbox" data-act="fpos-pick-all"'+(can.length&&can.every(x=>st.sel.has(x.date))?' checked':'')+(can.length?'':' disabled')+' aria-label="저장 가능한 날짜 모두 선택"><span>저장 가능한 날짜 모두 선택</span></label><ul class="fp-days">'+rowsHTML+'</ul></div>'+
  (cnt('changed')?'<p class="fp-note">변경 일자는 기존 값과 다릅니다. 체크한 날만 파일 값으로 바꾸며 기존 값은 수정이력에 남습니다.</p>':'')+
  (cnt('fill')?'<p class="fp-note">정보 추가 일자는 '+FP_FILL+'</p>':'')+
  (cnt('closed')?'<p class="fp-warn">정기휴무일로 지정된 날에 거래가 있습니다. 실제 영업했다면 체크해서 저장하세요(저장하면 그날은 영업일로 바뀝니다).</p>':'')+
  (gaps.length?'<p class="meta">거래가 없는 날 '+gaps.length+'일('+esc(gaps.slice(0,6).join(', '))+(gaps.length>6?' 등':'')+')은 0원으로 만들지 않고 그대로 둡니다.</p>':'')+
  (p.warnings||[]).map(w=>'<p class="fp-warn">'+esc(w)+'</p>').join('')+(st.saveError?'<p class="fp-err" role="alert">'+esc(st.saveError)+'</p>':'')+(st.progress?'<p class="fp-note" role="status">'+esc(st.progress)+'</p>':'')+
  '<div class="fp-selsum'+(sel?'':' none')+'" aria-live="polite"><b>저장 대상 · '+(sel?'선택 '+sel+'일':'선택한 날짜 없음')+'</b>'+(sel?'<span>'+fpSumLine(S)+'</span>':'<span>기존 동일·저장 완료 날짜는 저장 대상에서 빠집니다.</span>')+'</div>'+
  '<div class="buttons fp-btns">'+button('선택한 실적 일괄 저장'+(sel?' ('+sel+'일)':''),'fpos-msave',{},'primary'+(sel?'':' is-disabled'))+button('상세','fpos-mdetail',{},'')+button(doneN&&!failN?'닫기':'취소','fpos-cancel',{},'link-btn')+'</div>'+
  '<p class="meta">파일 원본과 거래 내역은 서버로 보내지 않습니다. 날짜별 매출·판매수량·구매건수 합계만 저장되며 키즈 매출 칸은 바꾸지 않습니다.</p></section></div><p class="entry-or"><span>또는 직접 입력</span></p>';}
// 넓은 화면은 표(6열), 좁은 화면(≤700px)은 날짜별 목록. 숫자와 단위는 한 덩어리로 줄바꿈하지 않는다.
function fposMultiDetail(){const st=FP.st;if(!st?.multi)return;const p=st.parsed,S=k=>p.days.reduce((a,x)=>a+x.summary[k],0),tot={gross:S('gross'),bagQty:S('bagQty'),bagAmt:S('bagAmt'),prodAmt:S('prodAmt'),prodQty:S('prodQty'),rcptProd:S('rcptProd'),rcptBagOnly:S('rcptBagOnly'),rcpt:S('rcpt'),rcptPos:S('rcptPos'),rcptZero:S('rcptZero'),rcptNeg:S('rcptNeg')};
 const nw=t=>'<span class="nw">'+t+'</span>',cells=s=>[won(s.gross),nw(n(s.bagQty)+'개')+'<small>'+nw(won(s.bagAmt)+'원')+'</small>',won(s.prodAmt),n(s.prodQty),n(s.rcptProd)];
 const tr=(h,s,cls)=>'<tr'+(cls?' class="'+cls+'"':'')+'><th scope="row">'+h+'</th>'+cells(s).map(c=>'<td class="num">'+c+'</td>').join('')+'</tr>';
 const table='<div class="fp-mdet-t"><table class="fp-mdet"><thead><tr><th>판매일</th><th class="num">총매출<small>원 · 쇼핑백 포함</small></th><th class="num">쇼핑백</th><th class="num">상품 순매출<small>원</small></th><th class="num">판매수량<small>개</small></th><th class="num">구매건수<small>건</small></th></tr></thead><tbody>'+p.days.map(x=>tr(shortDay(x.date),x.summary)).join('')+tr('합계 '+p.days.length+'일',tot,'fp-sum')+'</tbody></table></div>';
 const card=(h,s,cls)=>'<li class="'+(cls||'')+'"><h4>'+h+'</h4><dl>'+fpBasic(s).map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+nw(v)+'</dd></div>').join('')+'</dl></li>';
 const list='<ul class="fp-mdet-l">'+card('합계 · '+p.days.length+'일',tot,'fp-sum')+p.days.map(x=>card(shortDay(x.date),x.summary)).join('')+'</ul>';
 const chk='<ul class="fp-chk">'+p.days.map(x=>{const s=x.summary;return '<li><b>'+shortDay(x.date)+'</b> '+[['전체 영수증',s.rcpt],['쇼핑백만 결제',s.rcptBagOnly],['상품 금액 0원보다 큰 영수증',s.rcptPos],['0원(교환 등)',s.rcptZero],['음수(반품)',s.rcptNeg]].map(([k,v])=>nw(k+' '+n(v)+'건')).join(' · ')+'</li>';}).join('')+'</ul>';
 modal('판매현황 상세 · '+storeName(p.code)+' · '+md(p.from).replace(/\(.\)/,'')+' ~ '+md(p.to).replace(/\(.\)/,''),table+list+'<p class="meta">'+esc(fpChecks(p)[0])+' 구매건수는 상품이 있는 영수증 수(쇼핑백만 결제 제외)입니다.</p>'+
  '<details class="fp-more"><summary>검산 정보 보기</summary><h3 class="modal-sub">날짜별 영수증 구분</h3>'+chk+'<h3 class="modal-sub">확인 사유</h3><ul class="fp-notes">'+fpChecks(p).slice(1).map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></details>',button('닫기','close'));}
async function fposMultiSave(confirmed){const st=FP.st;if(!st?.multi||A.fposBusy)return;const p=st.parsed,pick=p.days.filter(x=>st.sel.has(x.date)&&x.state!=='same'&&!st.done.has(x.date));
 if(!pick.length){st.saveError='저장할 날짜를 체크해 주세요.';render();return;}
 const ch=pick.filter(x=>x.state==='changed'||x.state==='closed');
 if(ch.length&&!confirmed){const v=(x,u)=>D.finite(x)?(u==='원'?won(x):n(x))+u:'빈칸';
  modal('기존 실적 변경 확인 · '+storeName(p.code),'<p>아래 '+ch.length+'일은 기존 값을 파일 값으로 바꿉니다. 나머지 '+(pick.length-ch.length)+'일은 새로 등록합니다.</p><div class="table-wrap"><table class="fp-table fp-cmp"><thead><tr><th>판매일</th><th class="num">기존</th><th class="num">파일</th></tr></thead><tbody>'+
   ch.map(x=>{const ex=st.rows.get(x.date)||{},s=x.summary;return '<tr><th scope="row">'+shortDay(x.date)+(x.state==='closed'?'<small>정기휴무 → 영업일</small>':'')+'</th><td class="num">'+v(D.actual(ex),'원')+'<small>'+v(ex.units,'개')+' · '+v(ex.transactions,'건')+'</small></td><td class="num"><b>'+v(s.gross,'원')+'</b><small>'+v(s.prodQty,'개')+' · '+v(s.rcptProd,'건')+'</small></td></tr>';}).join('')+'</tbody></table></div><p class="meta">기존 값은 수정이력에 남습니다. 키즈 매출·메모·월 목표·도전 목표 기록은 바뀌지 않습니다.</p>',button('취소','close')+button(pick.length+'일 저장','fpos-mconfirm',{},'primary'));return;}
 A.fposBusy=true;st.saveError='';try{const list=pick.map(x=>({date:x.date,version:st.rows.get(x.date)?.version||0,summary:x.summary})),r={results:[],saved:0,same:0,failed:0};
  // 8일씩 나눠 차례로 저장(무료 요금제 요청당 질의 한도). 중간에 연결이 끊기면 남은 날짜는 실패로 표시하고 재시도 때 같은 값은 건너뛴다.
  for(let i=0;i<list.length;i+=8){const part=list.slice(i,i+8);if(list.length>8){st.saveError='';st.progress=Math.min(i+8,list.length)+'/'+list.length+'일 저장 중…';render();}
   try{const x=await api('/api/daily/fpos/batch',{code:p.code,ver:p.ver,days:part});r.results.push(...x.results);r.saved+=x.saved;r.same+=x.same;r.failed+=x.failed;}
   catch(e){if(!i)throw e;const msg=(e instanceof TypeError||/fetch|network|load failed/i.test(e.message||''))?'연결이 끊겨 결과 확인 못 함 · 다시 저장하면 같은 값은 건너뜀':(e.message||'저장하지 못했습니다');for(const d of list.slice(i))r.results.push({date:d.date,ok:false,error:msg});r.failed+=list.length-i;break;}}
  st.progress='';r.ok=!r.failed;closeModal();
  st.fail=new Map();for(const x of r.results){if(x.ok){st.done.set(x.date,x.same?'same':'saved');st.sel.delete(x.date);st.conflict.delete(x.date);}else{st.fail.set(x.date,x.error||'저장하지 못했습니다');if(x.status===409)st.conflict.add(x.date);}}
  const rows=await fposRows(p.code,p.from,p.to).catch(()=>st.rows);if(FP.st!==st)return;const next=fposMultiState(st.code,st.name,p,rows,st);FP.st=next;
  await refresh();
  if(!r.failed){notify(storeName(p.code)+' 판매현황 '+r.saved+'일 저장'+(r.same?' · 기존 동일 '+r.same+'일 건너뜀':'')+'했습니다.');fposClear();render();}
  else{next.saveError='저장 '+r.saved+'일'+(r.same?' · 동일 '+r.same+'일':'')+' · 실패 '+r.failed+'일('+r.results.filter(x=>!x.ok).map(x=>shortDay(x.date)).join(', ')+'). 실패한 날짜만 다시 저장할 수 있습니다.';render();}}
 catch(e){closeModal();if(FP.st===st){st.saveError=(e instanceof TypeError||/fetch|network|load failed/i.test(e.message||''))?'네트워크 연결이 끊겨 결과를 확인하지 못했습니다. 다시 누르면 이미 저장된 날짜는 같은 값으로 건너뛰고 나머지만 저장합니다.':(e.message||'저장하지 못했습니다. 다시 시도해 주세요.');}render();}
 finally{A.fposBusy=false;}}
