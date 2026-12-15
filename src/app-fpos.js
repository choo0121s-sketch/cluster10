// ===== 2026-12-15 통합 요청서 5: FPOS 판매현황 엑셀로 일별 실적 입력 =====
// 파일은 이 브라우저의 작업 스레드(import-worker)에서만 읽는다. 서버에는 매장·영업일·합계·건수·집계 버전만 보낸다.
// 미리보기·취소·오류만으로는 아무것도 쓰지 않는다. 저장은 「실적 저장」(정정은 차이 확인 후) 한 번뿐이다.
// 2026-12-15 구매건수 A안 확정: 구매건수 = 상품 행이 있는 영수증 수(쇼핑백만 결제한 영수증 제외), 판매수량 = 쇼핑백 제외 상품 순수량. 키즈 매출 칸은 바꾸지 않는다.
// 안내 문구(12-15 추가 요청 1): FPOS 판매현황 → 판매일 설정 → 조회구분 '상세현황' → 조회 → 엑셀 저장. Sheet1은 안내용 이름이며 파일명으로 막지 않는다.
const FP={st:null};
function fposClear(){FP.st=null;const el=$('#sales-file');if(el)el.value='';}
function fposBox(code,date,closed){if(portal!=='sales'||code!==myStore())return '';const s=FP.st;
 if(s&&s.code!==code)fposClear();
 const st=FP.st;
 if(!st)return '<div class="fpos-box"><label class="drop-zone fpos-drop" data-drop="sales"><span class="fp-title"><b>판매현황 엑셀 불러오기</b><em class="fp-tip">끌어다 놓기 또는 눌러서 선택</em></span><span class="fp-path">FPOS 판매현황 → 판매일 설정 → 조회구분 ‘상세현황’ → 조회 → 엑셀 저장</span><span>저장된 <b class="fp-sheet">Sheet1</b> 파일을 그대로 불러오세요. <span class="fp-tip">판매일 하루 · 품번 필터 없이 전체 상품</span></span><input id="sales-file" type="file" accept=".xls,.xlsx" aria-label="FPOS 판매현황 엑셀 선택"></label></div><p class="entry-or"><span>또는 직접 입력</span></p>';
 if(st.loading)return '<div class="fpos-box"><div class="fpos-preview loading" role="status"><p><b>'+esc(st.name)+'</b> 읽는 중…</p><p class="meta">이 기기 브라우저에서 합계만 계산하고 있습니다.</p></div></div>';
 if(st.error)return '<div class="fpos-box"><div class="fpos-preview error" role="alert"><div class="fp-head"><h3>판매현황 확인</h3>'+pill('저장 안 됨','bad')+'</div><p class="fp-err">'+esc(st.error)+'</p><p class="meta">'+esc(st.name)+' · 아무것도 저장하지 않았습니다.</p><div class="buttons">'+button('다른 파일 선택','fpos-cancel',{},'mini')+'</div></div></div><p class="entry-or"><span>또는 직접 입력</span></p>';
 const p=st.parsed,sm=p.summary,ex=st.existing||{},had=D.finite(D.actual(ex)),same=had&&ex.fpos?.fp===st.fp&&ex.manualActual===sm.gross&&ex.transactions===sm.rcptProd&&ex.units===sm.prodQty,diff=had&&!same?sm.gross-D.actual(ex):null,other=p.date!==date;
 const tag=same?pill('이미 같은 값으로 등록됨','good'):had?pill('정정 · 기존 값과 다름','warn'):pill('저장 전','warn');
 const cells=[['매장',esc(storeName(p.code))+'<small>'+esc(p.code)+'</small>'],['영업일',md(p.date)],['총매출',won(sm.gross)+'원'],['판매수량',n(sm.prodQty)+'개<small>쇼핑백 '+n(sm.bagQty)+'개 제외</small>'],['구매건수',n(sm.rcptProd)+'건<small>상품 포함 영수증'+(sm.rcptBagOnly?' · 쇼핑백만 '+n(sm.rcptBagOnly)+'건 제외':'')+'</small>']];
 const chg=had&&!same?[['매출',D.actual(ex),sm.gross,'원'],['판매수량',ex.units,sm.prodQty,'개'],['구매건수',ex.transactions,sm.rcptProd,'건']].filter(([,a,b])=>(a??null)!==b):[];
 return '<div class="fpos-box"><section class="fpos-preview" aria-labelledby="fp-h"><div class="fp-head"><h3 id="fp-h">판매현황 확인</h3>'+tag+'</div><dl class="fp-grid">'+cells.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+
  (other?'<p class="fp-note">파일의 영업일 <b>'+md(p.date)+'</b> 실적으로 저장됩니다(위에서 고른 날짜 '+md(date)+'와 다름).</p>':'')+
  (chg.length?'<p class="fp-diff" role="note">'+chg.map(([k,a,b,u])=>k+' '+(D.finite(a)?(u==='원'?won(a):n(a)):'빈칸')+' → <b>'+(u==='원'?won(b):n(b))+u+'</b>'+(D.finite(a)&&k==='매출'?' ('+(diff>0?'+':diff<0?'−':'')+won(Math.abs(diff))+'원)':'')).join(' · ')+(ex.src==='fpos'?' · 이전 판매현황 등록값':' · 직접 입력값')+'</p>':'')+
  (p.warnings||[]).map(w=>'<p class="fp-warn">'+esc(w)+'</p>').join('')+(st.saveError?'<p class="fp-err" role="alert">'+esc(st.saveError)+'</p>':'')+
  '<div class="buttons fp-btns">'+(same?button('닫기','fpos-cancel',{},'primary'):button(had?'정정 내용 확인':'실적 저장','fpos-save',{},'primary'))+button('상세','fpos-detail',{},'')+(same?'':button('취소','fpos-cancel',{},'link-btn'))+'</div>'+
  '<p class="meta">파일 원본과 거래 내역은 서버로 보내지 않습니다. 매출·판매수량·구매건수 합계만 저장되며 키즈 매출 칸은 바꾸지 않습니다.</p></section></div><p class="entry-or"><span>또는 직접 입력</span></p>';}
async function fposRow(code,date){const b=await api('/api/sales/range?from='+date+'&to='+date);return (b.daily||[]).find(r=>r.code===code&&r.date===date)||null;}
const fposFp=(sm,ver)=>(ver||'fpos-2')+':'+['gross','qty','bagQty','bagAmt','prodAmt','prodQty','rcpt','rcptProd','rcptPos','rcptZero','rcptNeg','rcptBagOnly'].map(k=>sm[k]).join(',');
async function fposSelect(file){const code=myStore();if(!file)return;if(!code)throw Error('매장을 먼저 선택해 주세요.');if(!/\.(xls|xlsx)$/i.test(file.name))throw Error('.xls 또는 .xlsx 파일만 불러올 수 있습니다.');if(file.size>40*1024*1024)throw Error('40MB 이하 파일만 불러올 수 있습니다.');
 FP.st={code,name:file.name,loading:true};render();
 try{const parsed=await parseFile(file,{codes:activeStores().map(s=>s.code),code,mode:'sales',today:D.today()});if(FP.st?.code!==code)return;if(parsed.type!=='sales')throw Error('FPOS 판매현황(일별 거래 내역) 양식이 아닙니다.');
  const keep={type:parsed.type,ver:parsed.ver,code:parsed.code,date:parsed.date,check:parsed.check,rowCount:parsed.rowCount,summary:parsed.summary,extras:parsed.extras,warnings:parsed.warnings||[],notes:parsed.notes||[]};
  const existing=await fposRow(keep.code,keep.date);if(FP.st?.code!==code)return;FP.st={code,name:file.name,parsed:keep,fp:fposFp(keep.summary,keep.ver),existing};}
 catch(e){if(FP.st?.code===code)FP.st={code,name:file.name,error:e.message||'파일을 읽을 수 없습니다.'};}
 render();}
function fposDetail(){const st=FP.st;if(!st?.parsed)return;const p=st.parsed,sm=p.summary,x=p.extras||{},row=(k,v,s)=>'<tr><th scope="row">'+k+(s?'<small>'+s+'</small>':'')+'</th><td class="num">'+v+'</td></tr>',tb=(h,rows)=>'<h3 class="modal-sub">'+h+'</h3><div class="table-wrap"><table class="fp-table"><tbody>'+rows.join('')+'</tbody></table></div>';
 modal('판매현황 상세 · '+storeName(p.code)+' · '+md(p.date),
  tb('합계',[row('총매출',won(sm.gross)+'원','실판매금액 합계(반품·교환 부호 포함)'),row('총수량',n(sm.qty)+'개','쇼핑백 포함 순수량'),row('쇼핑백',n(sm.bagQty)+'개 · '+won(sm.bagAmt)+'원','품번 MSE5ZZ3001'),row('쇼핑백 제외 상품',won(sm.prodAmt)+'원 · '+n(sm.prodQty)+'개','수량은 판매수량으로 저장 · 본사 핵심지표 비교 기준')])+
  tb('영수증 · 구매건수 기준(A안)',[row('고유 영수증',n(sm.rcpt)+'건','쇼핑백만 결제 포함'),row('상품 행이 있는 영수증',n(sm.rcptProd)+'건','구매건수로 저장(A안)'),row('상품 순금액이 양수인 영수증',n(sm.rcptPos)+'건','참고(B안) · 저장 안 함'),row('상품 순금액 0원',n(sm.rcptZero)+'건','교환 등'),row('상품 순금액 음수',n(sm.rcptNeg)+'건','반품'),row('쇼핑백만 결제',n(sm.rcptBagOnly)+'건','구매건수에서 제외')])+
  tb('교환·반품',[row('반품 행(음수)',n(x.returnRows)+'행 · '+n(x.returnQty)+'개 · '+won(x.returnAmt)+'원','교환의 반품 행 포함'),row('교환 영수증',n(x.exchangeRcpt)+'건','같은 영수증에 반품·판매 행이 함께 있음'),row('반품만 있는 영수증',n(x.returnOnlyRcpt)+'건','')])+
  tb('분석 후보 · 저장하지 않음',[row('단품 구매',n(x.single)+'건','양수 영수증 중 상품 1개'),row('2개 구매',n(x.double)+'건',''),row('3개 이상 구매',n(x.multi)+'건',''),row('정상 판매(실적구분)',x.normalAmt===null?'열 없음':won(x.normalAmt)+'원','쇼핑백 제외'),row('세일 판매(실적구분)',x.saleAmt===null?'열 없음':won(x.saleAmt)+'원','쇼핑백 제외'),row('프로모션 할인금액',x.promoAmt===null?'열 없음':won(x.promoAmt)+'원','')])+
  '<h3 class="modal-sub">확인 사유</h3><ul class="fp-notes">'+[(p.check==='ok'?'파일 합계 행과 거래 행 합계(수량·실판매금액)가 일치합니다.':'합계 행이 없어 파일 자체 검산을 하지 못했습니다.'),'거래 '+n(p.rowCount)+'행 · 영수증번호의 영업일·매장코드가 판매일자·선택 매장과 일치합니다.',...p.warnings,...p.notes].map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>',button('닫기','close'));}
async function fposSave(confirmed){const st=FP.st;if(!st?.parsed||A.fposBusy)return;const p=st.parsed,ex=st.existing||{},had=D.finite(D.actual(ex));
 if(had&&!confirmed){const sm=p.summary,v=(x,u)=>D.finite(x)?(u==='원'?won(x):n(x))+u:'빈칸',rows=[['매출',D.actual(ex),sm.gross,'원'],['판매수량',ex.units,sm.prodQty,'개'],['구매건수',ex.transactions,sm.rcptProd,'건']];
  modal('실적 정정 확인 · '+storeName(p.code)+' '+md(p.date),'<p>이미 등록된 실적을 판매현황 파일 값으로 바꿉니다.</p><div class="table-wrap"><table class="fp-table fp-cmp"><thead><tr><th>항목</th><th class="num">기존</th><th class="num">파일</th></tr></thead><tbody>'+rows.map(([k,a,b,u])=>'<tr><th scope="row">'+k+'</th><td class="num">'+v(a,u)+'</td><td class="num">'+((a??null)!==b?'<b>'+v(b,u)+'</b>':v(b,u))+'</td></tr>').join('')+'</tbody></table></div><p class="meta">매출 차이 '+signed(sm.gross-D.actual(ex))+'. 기존 값은 수정이력에 남습니다. 키즈 매출 칸과 메모·월 목표는 바뀌지 않습니다.</p>',button('취소','close')+button('정정 저장','fpos-confirm',{},'primary'));return;}
 A.fposBusy=true;try{const r=await api('/api/daily/fpos',{code:p.code,date:p.date,version:ex.version||0,ver:p.ver,summary:p.summary});closeModal();fposClear();A.unlocked=null;await refresh();notify(r.same?'이미 같은 값으로 등록되어 있어 새로 저장하지 않았습니다.':storeName(p.code)+' '+md(p.date)+' 실적을 판매현황 파일로 저장했습니다.');}
 catch(e){closeModal();if(FP.st===st){st.saveError=(e instanceof TypeError||/fetch|network|load failed/i.test(e.message||''))?'네트워크 연결이 끊겨 저장하지 못했습니다. 연결을 확인하고 다시 눌러 주세요. (저장된 내용 없음)':(e.message||'저장하지 못했습니다. 다시 시도해 주세요.');if(/다른 기기/.test(st.saveError)){try{st.existing=await fposRow(p.code,p.date);await refresh();}catch{}}}render();}
 finally{A.fposBusy=false;}}
async function fposAct(act){if(act==='fpos-cancel'){fposClear();render();return;}if(act==='fpos-detail')return fposDetail();if(act==='fpos-save')return fposSave(false);if(act==='fpos-confirm')return fposSave(true);}
