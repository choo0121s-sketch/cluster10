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
bad([...base,L('20261213MCL034020009','MSA1',1,1000,'세일',0,'2026-12-13')],/여러 영업일/);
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
// 감사 기록에도 영수증번호·품번 없음
assert.ok(!/20261214MCL034\d|MSA/.test(JSON.stringify(h.sql.prepare("SELECT * FROM cluster_audit").all())));
console.log('PASS fpos-sales: 표본형 집계(총매출·쇼핑백·영수증 후보·교환/반품·단품/복수·정상/세일·프로모션), 헤더 이름 인식, 행 단위 정보 미반환, 여러 날짜·매장·다른 매장·식별 불가·날짜 불일치·합계 불일치·미래·양식 오류 차단, 합계 행 없음 경고 / 서버: 매출·판매수량(상품 순수량)·구매건수(A안) 반영, 키즈·목표 보존, 옛 집계 버전·음수 수량 거절, 같은 값 재등록 무기록, 정정 이력, 버전 충돌 409, 허용 외 필드·항목·합계 불일치·버전·미래·범위·키즈 초과·미인증 거절, 감사 기록에 거래 정보 없음');
