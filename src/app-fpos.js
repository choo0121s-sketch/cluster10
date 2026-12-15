// ===== 2026-12-15 통합 요청서 5: FPOS 판매현황 엑셀로 일별 실적 입력 =====
// 파일은 이 브라우저의 작업 스레드(import-worker)에서만 읽는다. 서버에는 매장·영업일·합계·건수·집계 버전만 보낸다.
// 미리보기·취소·오류만으로는 아무것도 쓰지 않는다. 저장은 「실적 저장」(정정은 차이 확인 후) 한 번뿐이다.
// 구매건수는 본사 기준 대조 전이라 후보만 보여 주고 기존 구매건수·판매수량 칸에는 넣지 않는다(미확정 자료로 목표 재산출·판정 금지).
const FP={st:null};
function fposClear(){FP.st=null;const el=$('#sales-file');if(el)el.value='';}
function fposBox(code,date,closed){if(portal!=='sales'||code!==myStore())return '';const s=FP.st;
 if(s&&s.code!==code)fposClear();
 const st=FP.st;
 if(!st)return '<div class="fpos-box"><label class="drop-zone fpos-drop" data-drop="sales"><b>판매현황 엑셀 불러오기</b><span>FPOS 판매현황 파일을 끌어다 놓거나 눌러서 선택 · 파일은 이 기기에서만 읽습니다</span><input id="sales-file" type="file" accept=".xls,.xlsx" aria-label="FPOS 판매현황 엑셀 선택"></label></div><p class="entry-or"><span>또는 직접 입력</span></p>';
 if(st.loading)return '<div class="fpos-box"><div class="fpos-preview loading" role="status"><p><b>'+esc(st.name)+'</b> 읽는 중…</p><p class="meta">이 기기 브라우저에서 합계만 계산하고 있습니다.</p></div></div>';
 if(st.error)return '<div class="fpos-box"><div class="fpos-preview error" role="alert"><div class="fp-head"><h3>판매현황 확인</h3>'+pill('저장 안 됨','bad')+'</div><p class="fp-err">'+esc(st.error)+'</p><p class="meta">'+esc(st.name)+' · 아무것도 저장하지 않았습니다.</p><div class="buttons">'+button('다른 파일 선택','fpos-cancel',{},'mini')+'</div></div></div><p class="entry-or"><span>또는 직접 입력</span></p>';
 const p=st.parsed,sm=p.summary,ex=st.existing||{},had=D.finite(D.actual(ex)),same=had&&ex.fpos?.fp===st.fp&&ex.manualActual===sm.gross,diff=had&&!same?sm.gross-D.actual(ex):null,other=p.date!==date;
 const tag=same?pill('이미 같은 값으로 등록됨','good'):had?pill('정정 · 기존 값과 다름','warn'):pill('저장 전','warn');
 const cells=[['매장',esc(storeName(p.code))+'<small>'+esc(p.code)+'</small>'],['영업일',md(p.date)],['총매출',won(sm.gross)+'원'],['상품수량',n(sm.prodQty)+'개<small>쇼핑백 '+n(sm.bagQty)+'개 제외</small>'],['구매건수','<span class="fp-wait">확정 전</span><small>후보 '+n(sm.rcptProd)+' / '+n(sm.rcptPos)+'건</small>']];
 return '<div class="fpos-box"><section class="fpos-preview" aria-labelledby="fp-h"><div class="fp-head"><h3 id="fp-h">판매현황 확인</h3>'+tag+'</div><dl class="fp-grid">'+cells.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+
  (other?'<p class="fp-note">파일의 영업일 <b>'+md(p.date)+'</b> 실적으로 저장됩니다(위에서 고른 날짜 '+md(date)+'와 다름).</p>':'')+
  (had&&!same?'<p class="fp-diff" role="note">기존 '+won(D.actual(ex))+'원 → <b>'+won(sm.gross)+'원</b> ('+(diff>0?'+':diff<0?'−':'')+won(Math.abs(diff))+'원)'+(ex.src==='fpos'?' · 이전 판매현황 등록값':' · 직접 입력값')+'</p>':'')+
  (p.warnings||[]).map(w=>'<p class="fp-warn">'+esc(w)+'</p>').join('')+(st.saveError?'<p class="fp-err" role="alert">'+esc(st.saveError)+'</p>':'')+
  '<div class="buttons fp-btns">'+(same?button('닫기','fpos-cancel',{},'primary'):button(had?'정정 내용 확인':'실적 저장','fpos-save',{},'primary'))+button('상세','fpos-detail',{},'')+(same?'':button('취소','fpos-cancel',{},'link-btn'))+'</div>'+
  '<p class="meta">파일 원본과 거래 내역은 서버로 보내지 않습니다. 매출 합계와 건수만 저장되며 판매수량·구매건수·키즈 매출 칸은 바꾸지 않습니다.</p></section></div><p class="entry-or"><span>또는 직접 입력</span></p>';}
async function fposRow(code,date){const b=await api('/api/sales/range?from='+date+'&to='+date);return (b.daily||[]).find(r=>r.code===code&&r.date===date)||null;}
const fposFp=sm=>'fpos-1:'+['gross','qty','bagQty','bagAmt','prodAmt','prodQty','rcpt','rcptProd','rcptPos','rcptZero','rcptNeg','rcptBagOnly'].map(k=>sm[k]).join(',');
async function fposSelect(file){const code=myStore();if(!file)return;if(!code)throw Error('매장을 먼저 선택해 주세요.');if(!/\.(xls|xlsx)$/i.test(file.name))throw Error('.xls 또는 .xlsx 파일만 불러올 수 있습니다.');if(file.size>40*1024*1024)throw Error('40MB 이하 파일만 불러올 수 있습니다.');
 FP.st={code,name:file.name,loading:true};render();
 try{const parsed=await parseFile(file,{codes:activeStores().map(s=>s.code),code,mode:'sales',today:D.today()});if(FP.st?.code!==code)return;if(parsed.type!=='sales')throw Error('FPOS 판매현황(일별 거래 내역) 양식이 아닙니다.');
  const keep={type:parsed.type,ver:parsed.ver,code:parsed.code,date:parsed.date,check:parsed.check,rowCount:parsed.rowCount,summary:parsed.summary,extras:parsed.extras,warnings:parsed.warnings||[],notes:parsed.notes||[]};
  const existing=await fposRow(keep.code,keep.date);if(FP.st?.code!==code)return;FP.st={code,name:file.name,parsed:keep,fp:fposFp(keep.summary),existing};}
 catch(e){if(FP.st?.code===code)FP.st={code,name:file.name,error:e.message||'파일을 읽을 수 없습니다.'};}
 render();}
function fposDetail(){const st=FP.st;if(!st?.parsed)return;const p=st.parsed,sm=p.summary,x=p.extras||{},row=(k,v,s)=>'<tr><th scope="row">'+k+(s?'<small>'+s+'</small>':'')+'</th><td class="num">'+v+'</td></tr>',tb=(h,rows)=>'<h3 class="modal-sub">'+h+'</h3><div class="table-wrap"><table class="fp-table"><tbody>'+rows.join('')+'</tbody></table></div>';
 modal('판매현황 상세 · '+storeName(p.code)+' · '+md(p.date),
  tb('합계',[row('총매출',won(sm.gross)+'원','실판매금액 합계(반품·교환 부호 포함)'),row('총수량',n(sm.qty)+'개','쇼핑백 포함 순수량'),row('쇼핑백',n(sm.bagQty)+'개 · '+won(sm.bagAmt)+'원','품번 MSE5ZZ3001'),row('쇼핑백 제외 상품',won(sm.prodAmt)+'원 · '+n(sm.prodQty)+'개','본사 핵심지표와 비교하는 기준')])+
  tb('영수증(구매건수 후보 · 확정 전)',[row('고유 영수증',n(sm.rcpt)+'건',''),row('상품 행이 있는 영수증',n(sm.rcptProd)+'건','후보 A'),row('상품 순금액이 양수인 영수증',n(sm.rcptPos)+'건','후보 B'),row('상품 순금액 0원',n(sm.rcptZero)+'건','교환 등'),row('상품 순금액 음수',n(sm.rcptNeg)+'건','반품'),row('쇼핑백만 결제',n(sm.rcptBagOnly)+'건','구매건수에서 따로 셈')])+
  tb('교환·반품',[row('반품 행(음수)',n(x.returnRows)+'행 · '+n(x.returnQty)+'개 · '+won(x.returnAmt)+'원','교환의 반품 행 포함'),row('교환 영수증',n(x.exchangeRcpt)+'건','같은 영수증에 반품·판매 행이 함께 있음'),row('반품만 있는 영수증',n(x.returnOnlyRcpt)+'건','')])+
  tb('분석 후보 · 저장하지 않음',[row('단품 구매',n(x.single)+'건','양수 영수증 중 상품 1개'),row('2개 구매',n(x.double)+'건',''),row('3개 이상 구매',n(x.multi)+'건',''),row('정상 판매(실적구분)',x.normalAmt===null?'열 없음':won(x.normalAmt)+'원','쇼핑백 제외'),row('세일 판매(실적구분)',x.saleAmt===null?'열 없음':won(x.saleAmt)+'원','쇼핑백 제외'),row('프로모션 할인금액',x.promoAmt===null?'열 없음':won(x.promoAmt)+'원','')])+
  '<h3 class="modal-sub">확인 사유</h3><ul class="fp-notes">'+[(p.check==='ok'?'파일 합계 행과 거래 행 합계(수량·실판매금액)가 일치합니다.':'합계 행이 없어 파일 자체 검산을 하지 못했습니다.'),'거래 '+n(p.rowCount)+'행 · 영수증번호의 영업일·매장코드가 판매일자·선택 매장과 일치합니다.',...p.warnings,...p.notes].map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>',button('닫기','close'));}
async function fposSave(confirmed){const st=FP.st;if(!st?.parsed||A.fposBusy)return;const p=st.parsed,ex=st.existing||{},had=D.finite(D.actual(ex));
 if(had&&!confirmed){modal('실적 정정 확인 · '+storeName(p.code)+' '+md(p.date),'<p>이미 등록된 실적을 판매현황 파일 값으로 바꿉니다.</p><dl class="day-kpi"><div><dt>기존</dt><dd>'+won(D.actual(ex))+'원</dd></div><div><dt>파일</dt><dd><b>'+won(p.summary.gross)+'원</b></dd></div><div><dt>차이</dt><dd>'+signed(p.summary.gross-D.actual(ex))+'</dd></div></dl><p class="meta">기존 값은 수정이력에 남습니다. 판매수량·구매건수·키즈 매출 칸과 메모·월 목표는 바뀌지 않습니다.</p>',button('취소','close')+button('정정 저장','fpos-confirm',{},'primary'));return;}
 A.fposBusy=true;try{const r=await api('/api/daily/fpos',{code:p.code,date:p.date,version:ex.version||0,ver:p.ver,summary:p.summary});closeModal();fposClear();A.unlocked=null;await refresh();notify(r.same?'이미 같은 값으로 등록되어 있어 새로 저장하지 않았습니다.':storeName(p.code)+' '+md(p.date)+' 실적을 판매현황 파일로 저장했습니다.');}
 catch(e){closeModal();if(FP.st===st){st.saveError=(e instanceof TypeError||/fetch|network|load failed/i.test(e.message||''))?'네트워크 연결이 끊겨 저장하지 못했습니다. 연결을 확인하고 다시 눌러 주세요. (저장된 내용 없음)':(e.message||'저장하지 못했습니다. 다시 시도해 주세요.');if(/다른 기기/.test(st.saveError)){try{st.existing=await fposRow(p.code,p.date);await refresh();}catch{}}}render();}
 finally{A.fposBusy=false;}}
async function fposAct(act){if(act==='fpos-cancel'){fposClear();render();return;}if(act==='fpos-detail')return fposDetail();if(act==='fpos-save')return fposSave(false);if(act==='fpos-confirm')return fposSave(true);}
