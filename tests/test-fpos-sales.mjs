// FPOS 판매현황 → 일별 실적: 브라우저 분석 함수(합계·건수만 반환)와 서버 저장 검증. 가상 거래만 사용(개인정보 없음).
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';import {harness} from './helpers.mjs';import X from './xlsx.mjs';
await import('../src/domain.js');await import('../src/importer.js');const I=globalThis.ClusterImport,D=globalThis.ClusterDomain;
const H=['판매일자','판매\n구분','제품코드','할인율','등록\n번호','영수증\n번호','고객ID','칼라','사이즈','실\n할인율','실판매\n단가','수량','실판매\n금액','매출금액','쿠폰번호','실적\n구분','판매\n형태','국적','성별','연령','입력시간','입력자','직원명','프로모션명','프로모션\n할인금액','쿠폰번호'];
const L=(rc,sku,q,a,kind='세일',promo=0,date='2026-12-14')=>[date,'정상',sku,null,'1',rc,'','BK','95',0,a/q||0,q,a,Math.round(a/1.21),'',kind,'오프라인',null,null,null,'','','','',promo,''];
const R='20261214MCL034';
// 표본과 같은 유형: 쇼핑백 단독, 교환(0원), 반품(음수), 단품·2개·3개 이상, 정상/세일, 프로모션
const base=[L(R+'020001','MSA1',1,15900),L(R+'020001','MSE5ZZ3001',1,100,'정상'),L(R+'020002','MSA2',2,59800,'정상'),L(R+'020003','MSA3',3,30000,'세일',10000),L(R+'020003','MSE5ZZ3001',2,200,'정상'),
 L(R+'010001','MSA1',-1,-19900),L(R+'010001','MSA9',1,19900),L(R+'010002','MSA4',-1,-35910),L(R+'019000','MSE5ZZ3001',1,100,'정상')];
const book=(rows,{total=true,head=H,perm=null}={})=>{const sum=k=>rows.reduce((a,r)=>a+r[k],0);let aoa=[head,...(total?[['합계',...Array(10).fill(null),sum(11),sum(12),sum(13),'',...Array(9).fill(null),sum(24),'']]:[]),...rows];if(perm)aoa=aoa.map(r=>perm.map(i=>r[i]));const wb=X.utils.book_new();X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(aoa),'판매현황');return new Uint8Array(X.write(wb,{type:'array',bookType:'xlsx'})).buffer;};
const parse=(b,o={})=>I.parse(X,b,{code:'MCL034',mode:'sales',today:'2026-12-15',...o});
const p=parse(book(base));
assert.deepEqual(p.summary,{gross:70190,qty:9,bagQty:4,bagAmt:400,prodAmt:69790,prodQty:5,rcpt:6,rcptProd:5,rcptPos:3,rcptZero:1,rcptNeg:1,rcptBagOnly:1});
assert.deepEqual([p.extras.single,p.extras.double,p.extras.multi,p.extras.exchangeRcpt,p.extras.returnOnlyRcpt,p.extras.returnAmt,p.extras.promoAmt,p.extras.normalAmt],[1,1,1,1,1,55810,10000,59800]);
assert.equal(p.check,'ok');assert.equal(p.date,'2026-12-14');assert.equal(p.code,'MCL034');
// 반환값에 영수증번호·품번·행 단위 내역 없음
const flat=JSON.stringify(p);assert.ok(!/20261214MCL034\d|MSA1|MSE5ZZ3001\"|rows\"/.test(flat.replace('품번 MSE5ZZ3001','')),'행 단위 정보 반환 금지');
// 헤더 이름으로 찾기(열 순서 바뀜)
{const perm=[...H.keys()].reverse();const q=parse(book(base,{perm}));assert.deepEqual(q.summary,p.summary);}
const bad=(rows,re,o)=>assert.throws(()=>parse(book(rows,o)),re);
// 다중 일자: 날짜별로 나눠 같은 계산식 적용, 하루치와 동일 결과, 월 경계·윤년, 합계 위/아래/소계, 거래 없는 날은 만들지 않음
const shift=(rows,d)=>rows.map(r=>{const x=[...r];x[0]=d;x[5]=x[5].replace('20261214',d.replaceAll('-',''));return x;});
{const d1=shift(base,'2026-11-30'),d2=shift(base.slice(0,4),'2026-12-01'),d3=shift(base,'2026-12-03');const q=parse(book([...d1,...d2,...d3]));
 assert.equal(q.days.length,3);assert.deepEqual(q.days.map(x=>x.date),['2026-11-30','2026-12-01','2026-12-03']);assert.equal(q.summary,undefined,'다중 일자는 하루 합계를 만들지 않음');assert.equal(q.from,'2026-11-30');assert.equal(q.to,'2026-12-03');
 assert.deepEqual(q.days[0].summary,p.summary);assert.deepEqual(q.days[2].summary,p.summary);assert.deepEqual(q.days[0].extras,p.extras);
 const one=parse(book(d2));assert.deepEqual(q.days[1].summary,one.summary,'일괄 = 하루씩');assert.equal(q.check,'ok');
 // 날짜 순서 섞임 + 날짜별 소계(아래) + 맨 위 총계
 const sum=(rows,k)=>rows.reduce((a,r)=>a+r[k],0),tot=(rows,l='소계')=>[l,...Array(10).fill(null),sum(rows,11),sum(rows,12),sum(rows,13),'',...Array(9).fill(null),sum(rows,24),''];
 const all=[...d3,...d1,...d2],aoa=[H,tot(all,'합계'),...d3,tot(d3),...d1,tot(d1),...d2,tot(d2)];const wb=X.utils.book_new();X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(aoa),'판매현황');
 const q2=I.parse(X,new Uint8Array(X.write(wb,{type:'array',bookType:'xlsx'})),{code:'MCL034',mode:'sales',today:'2026-12-15'});assert.deepEqual(q2.days.map(x=>x.summary),q.days.map(x=>x.summary),'소계·합계 행은 더하지 않음');}
{const q=parse(book([...shift(base,'2028-02-28'),...shift(base,'2028-02-29'),...shift(base,'2028-03-01')]),{today:'2028-03-02'});assert.deepEqual(q.days.map(x=>x.date),['2028-02-28','2028-02-29','2028-03-01'],'윤년');}
{const q=parse(book([...shift(base,'2026-12-31'),...shift(base,'2027-01-01')]),{today:'2027-01-02'});assert.equal(q.days.length,2,'연말·연초');}
bad([...shift(base,'2026-12-14'),...shift(base,'2026-12-16')],/미래 영업일/);
{const q=parse(book([...shift(base,'2026-12-14'),...shift(base,'2026-12-15')]));assert.ok(q.warnings.some(w=>/오늘/.test(w)),'당일 자료 주의');}
bad(shift(base,'2026-02-30'),/올바른 날짜|판매일자/);
bad([...base,L('20261214MBL019020009','MSA1',1,1000)],/여러 매장/);
bad(base.map(r=>{const x=[...r];x[5]=x[5].replace('MCL034','MBL019');return x;}),/선택한 매장/);
bad([...base,L('X1','MSA1',1,1000)],/영업일·매장코드/);
bad([...base,L(R+'020010','MSA1',1,1000,'세일',0,'2026-12-13')],/판매일자/);
assert.throws(()=>parse(book([[...H.slice(0,5),'번호',...H.slice(6)],...base].slice(1),{head:[...H.slice(0,5),'번호',...H.slice(6)]})),/양식이 아닙니다|필수 열/);
{const b=book(base);const q=parse(b);assert.equal(q.warnings.length,0);}
{const q=parse(book(base,{total:false}));assert.ok(q.warnings.some(w=>/합계 행이 없어/.test(w)));}
// 합계 행 불일치
{const sum=k=>base.reduce((a,r)=>a+r[k],0);const aoa=[H,['합계',...Array(10).fill(null),sum(11)+1,sum(12),0,'',...Array(9).fill(null),0,''],...base];const wb=X.utils.book_new();X.utils.book_append_sheet(wb,X.utils.aoa_to_sheet(aoa),'판매현황');assert.throws(()=>parse(new Uint8Array(X.write(wb,{type:'array',bookType:'xlsx'})).buffer),/합계 행과/);}
bad(base.map(r=>{const x=[...r];x[0]='2026-12-20';x[5]=x[5].replace('20261214','20261220');return x;}),/미래 영업일/);

// 서버
const h=await harness(worker);const a0=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:a0,data:{current:h.initial,next:'0121'}});const am=await h.login('AM','0121');
await h.post('/api/am/hub-password',{cookie:am,data:{next:'10'}});const hub=await h.login('HUB','10');
const post=async(d,c=hub)=>{const r=await h.post('/api/daily/fpos',{cookie:c,data:d});return [r.status,await r.json()];};
const row=()=>{const r=h.sql.prepare("SELECT data,version FROM cluster_daily WHERE code='MCL034' AND date='2026-12-14'").get();return r?{...JSON.parse(r.data),version:r.version}:null;};
const audits=()=>h.sql.prepare("SELECT COUNT(*) n FROM cluster_audit WHERE action='daily-fpos'").get().n;
// 기존 키즈·목표 보존, 구매건수 A안(상품 포함 영수증)·판매수량(쇼핑백 제외 상품 순수량)은 파일 값으로 채움
h.sql.prepare("INSERT INTO cluster_daily(code,date,data,version,updated_at,updated_by) VALUES('MCL034','2026-12-14',?,1,'t','QA')").run(JSON.stringify({target:1000000,prior:900000,manualActual:50000,units:7,transactions:3,kids:20000}));
const body={code:'MCL034',date:'2026-12-14',version:1,ver:'fpos-2',summary:p.summary};
let [s,r]=await post(body);assert.equal(s,200,JSON.stringify(r));let x=row();
assert.deepEqual([x.manualActual,x.units,x.transactions,x.kids,x.target,x.src,x.fpos.rcptPos,x.version],[70190,5,5,20000,1000000,'fpos',3,2]);assert.equal(audits(),1);
[s,r]=await post(body);assert.equal(r.same,true);assert.equal(row().version,2);assert.equal(audits(),1,'같은 값 재등록은 이력 생략');
[s,r]=await post({...body,version:2,summary:{...p.summary,gross:p.summary.gross+1000,prodAmt:p.summary.prodAmt+1000}});assert.equal(s,200);assert.equal(audits(),2);
[s]=await post({...body,version:2,summary:{...p.summary,gross:1,prodAmt:1-400}});assert.equal(s,409,'오래된 버전 → 충돌');
[s]=await post({...body,version:3,receipts:['x']});assert.equal(s,400);
[s]=await post({...body,version:3,summary:{...p.summary,customer:1}});assert.equal(s,400);
[s]=await post({...body,version:3,summary:{...p.summary,rcpt:99}});assert.equal(s,400);
[s]=await post({...body,version:3,ver:'fpos-0'});assert.equal(s,400);
[s]=await post({...body,version:3,ver:'fpos-1'});assert.equal(s,400,'옛 집계 버전은 새로고침 안내');
[s]=await post({...body,version:3,summary:{...p.summary,qty:-1,prodQty:-5}});assert.equal(s,400,'상품 순수량 음수 거절');
[s]=await post({...body,date:'2099-01-01',version:0});assert.equal(s,400);
[s]=await post({...body,version:3,summary:{...p.summary,gross:1e12,prodAmt:1e12-400}});assert.equal(s,400);
// 키즈 > 새 총매출이면 거절
[s]=await post({...body,version:3,summary:{...p.summary,gross:10400,prodAmt:10000}});assert.equal(s,400);
// 로그인 없이 거절
{const r2=await h.post('/api/daily/fpos',{data:body});assert.ok([401,403].includes(r2.status));}
// 일괄 등록: 날짜별 독립 저장, 같은 값 건너뜀, 버전 충돌·검증 실패 날짜만 실패, 하루씩 등록한 결과와 동일, 도전 목표·ACTION 보존
{const sm=p.summary,sm2={...p.summary,gross:p.summary.gross+500,prodAmt:p.summary.prodAmt+500};const bpost=async d=>{const r=await h.post('/api/daily/fpos/batch',{cookie:hub,data:d});return [r.status,await r.json()];};
 const get=d=>{const r=h.sql.prepare("SELECT data,version FROM cluster_daily WHERE code='MCL034' AND date=?").get(d);return r?{...JSON.parse(r.data),version:r.version}:null;};
 h.sql.prepare("INSERT INTO cluster_daily(code,date,data,version,updated_at,updated_by) VALUES('MCL034','2026-12-10',?,3,'t','QA')").run(JSON.stringify({target:900000,prior:800000,manualActual:1,units:1,transactions:1,kids:0}));
 h.sql.prepare("INSERT INTO cluster_will_plans(code,date,data,updated_at) VALUES('MCL034','2026-12-10',?,'t')").run(JSON.stringify({status:'ok',value:1234567,focus:'upt'}));
 h.sql.prepare("INSERT INTO cluster_actions(code,date,data,version,updated_at) VALUES('MCL034','2026-12-10',?,1,'t')").run(JSON.stringify({text:'메모 유지',by:'QA'}));
 const a0=audits();let [st,r]=await bpost({code:'MCL034',ver:'fpos-2',days:[{date:'2026-12-08',version:0,summary:sm},{date:'2026-12-09',version:0,summary:sm2},{date:'2026-12-10',version:3,summary:sm},{date:'2026-12-11',version:5,summary:sm},{date:'2026-12-12',version:0,summary:{...sm,rcpt:99}}]});
 assert.equal(st,200,JSON.stringify(r));assert.deepEqual(r.results.map(x=>[x.date,x.ok,x.status||0]),[['2026-12-08',true,0],['2026-12-09',true,0],['2026-12-10',true,0],['2026-12-11',false,409],['2026-12-12',false,400]]);assert.equal(r.saved,3);assert.equal(audits(),a0+3);
 assert.equal(get('2026-12-11'),null,'실패 날짜는 쓰지 않음');assert.equal(get('2026-12-12'),null);
 const x8=get('2026-12-08'),x9=get('2026-12-09'),x10=get('2026-12-10');assert.deepEqual([x8.manualActual,x8.units,x8.transactions],[sm.gross,sm.prodQty,sm.rcptProd]);assert.equal(x9.manualActual,sm2.gross,'날짜별 값이 섞이지 않음');
 assert.deepEqual([x10.manualActual,x10.kids,x10.target,x10.version],[sm.gross,0,900000,4]);
 assert.equal(JSON.parse(h.sql.prepare("SELECT data FROM cluster_will_plans WHERE code='MCL034' AND date='2026-12-10'").get().data).value,1234567,'과거 도전 목표 소급 변경 없음');
 assert.equal(JSON.parse(h.sql.prepare("SELECT data FROM cluster_actions WHERE code='MCL034' AND date='2026-12-10'").get().data).text,'메모 유지');
 // 재시도: 성공한 날짜는 같은 값으로 건너뛰고(이력 없음) 실패했던 날짜만 저장
 [st,r]=await bpost({code:'MCL034',ver:'fpos-2',days:[{date:'2026-12-08',version:0,summary:sm},{date:'2026-12-11',version:0,summary:sm}]});assert.deepEqual(r.results.map(x=>[x.ok,x.same]),[[true,true],[true,false]]);assert.equal(audits(),a0+4);
 // 하루 등록과 동일 결과
 await post({code:'MCL034',date:'2026-12-13',version:0,ver:'fpos-2',summary:sm});const one=get('2026-12-13'),x11=get('2026-12-11');for(const k of ['manualActual','units','transactions','src'])assert.equal(one[k],x11[k]);assert.deepEqual(one.fpos.fp,x11.fpos.fp);
 // 거절: 허용 외 필드, 같은 날짜 2번, 63일, 미래, 다른 매장, 옛 버전
 for(const [d,m] of [[{code:'MCL034',ver:'fpos-2',days:[{date:'2026-12-08',version:0,summary:sm,rows:[1]}]},'허용 외'],[{code:'MCL034',ver:'fpos-2',days:[{date:'2026-12-08',version:0,summary:sm},{date:'2026-12-08',version:0,summary:sm}]},'중복 날짜'],[{code:'MCL034',ver:'fpos-2',days:Array.from({length:9},(_, i)=>({date:D.plus('2026-10-01',i),version:0,summary:sm}))},'9일(한 요청 8일 한도)'],[{code:'MCL034',ver:'fpos-1',days:[{date:'2026-12-08',version:0,summary:sm}]},'옛 버전'],[{code:'MCL034',ver:'fpos-2',days:[]},'빈 목록'],[{code:'MCL034',ver:'fpos-2',days:[{date:'2026-12-08',version:0,summary:sm}],receipts:['x']},'최상위 허용 외']]){const [s2]=await bpost(d);assert.equal(s2,400,m);}
 [st,r]=await bpost({code:'MCL034',ver:'fpos-2',days:[{date:'2099-01-01',version:0,summary:sm}]});assert.equal(r.results[0].ok,false);
 {const r2=await h.post('/api/daily/fpos/batch',{data:{code:'MCL034',ver:'fpos-2',days:[{date:'2026-12-08',version:0,summary:sm}]}});assert.ok([401,403].includes(r2.status),'미인증 거절');}
 // 무료 요금제 한도: 8일 저장 요청 1회의 D1 질의(문장) 수 ≤ 50
 {const op=h.env.DB.prepare.bind(h.env.DB);let n=0;h.env.DB.prepare=x=>{n++;return op(x);};const [s8,r8]=await bpost({code:'MCL034',ver:'fpos-2',days:Array.from({length:8},(_, i)=>({date:D.plus('2026-10-02',i),version:0,summary:sm}))});h.env.DB.prepare=op;
  assert.equal(s8,200);assert.equal(r8.saved,8);assert.ok(n<=50,'8일 저장 D1 질의 '+n+'개');console.log('8일 일괄 저장 D1 질의 수',n);}
 [st]=await bpost({code:'XXX999',ver:'fpos-2',days:[{date:'2026-12-08',version:0,summary:sm}]});assert.ok([400,403].includes(st),'없는 매장');}
// 감사 기록에도 영수증번호·품번 없음
assert.ok(!/20261214MCL034\d|MSA/.test(JSON.stringify(h.sql.prepare("SELECT * FROM cluster_audit").all())));
console.log('PASS fpos-sales: 다중 일자 분리(월 경계·연말·윤년·합계/소계 행·당일 주의·미래 차단), 일괄 저장(날짜별 독립·충돌/검증 실패만 실패·재시도 무중복·하루 등록과 동일·도전 목표/ACTION 보존·거절 규칙), 표본형 집계(총매출·쇼핑백·영수증 후보·교환/반품·단품/복수·정상/세일·프로모션), 헤더 이름 인식, 행 단위 정보 미반환, 여러 날짜·매장·다른 매장·식별 불가·날짜 불일치·합계 불일치·미래·양식 오류 차단, 합계 행 없음 경고 / 서버: 매출·판매수량(상품 순수량)·구매건수(A안) 반영, 키즈·목표 보존, 옛 집계 버전·음수 수량 거절, 같은 값 재등록 무기록, 정정 이력, 버전 충돌 409, 허용 외 필드·항목·합계 불일치·버전·미래·범위·키즈 초과·미인증 거절, 감사 기록에 거래 정보 없음');
