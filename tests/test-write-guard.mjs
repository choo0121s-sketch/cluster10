import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {harness} from './helpers.mjs';
// 최종 개선안 2: 매장별 입력 권한(6자리 매장 등록 재사용). 기본 '기록만', off, enforce. 조회는 영향 없음.
const h=await harness(worker);
const am=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:am,data:{current:h.initial,next:'0121'}});const a=await h.login('AM','0121');
await h.post('/api/am/hub-password',{cookie:a,data:{next:'10'}});const hub=await h.login('HUB','10');
const post=(p,cookie,data)=>h.post(p,{cookie,data});const get=async(p,cookie)=>{const r=await h.call(p,{cookie});return [r.status,await r.json()];};
const webReg=async code=>{const p=(await (await post('/api/am/widget/pair',a,{code})).json()).pair;const r=await post('/api/notices/register',hub,{code:p});assert.equal(r.status,200);return hub+'; '+r.headers.get('set-cookie').split(';')[0];};
const A='MCL034',B='MBL019',webA=await webReg(A);
const day=(code,date,v=1000)=>({code,date,version:0,manualActual:v,units:10,transactions:5,kids:null});
const ver=async(code,date)=>(h.sql.prepare('SELECT version FROM cluster_daily WHERE code=? AND date=?').get(code,date)?.version)||0;
const save=async(cookie,code,date,v)=>post('/api/daily',cookie,{...day(code,date,v),version:await ver(code,date)});
const logs=()=>h.sql.prepare("SELECT id,subject,after_data FROM cluster_audit WHERE action='hub-unverified-write'").all();
// 1) 기본 = 기록만 (ACTION 보호는 기본 켬 → 아래 기존 기록만 검사는 보호를 끄고 진행, 보호 검사는 0)에서)
let [s,b]=await get('/api/settings',hub);assert.equal(b.writeGuard,'log');assert.equal(b.actionGuard,'on','ACTION 보호 기본 켬');
{const [st]=await get('/api/actions?code='+A+'&from=2026-12-01&to=2026-12-31',hub);assert.equal(st,403,'기본: 미등록 기기 ACTION 조회 불가');}
assert.equal((await post('/api/am/write-guard',a,{actionGuard:'off'})).status,200);[s,b]=await get('/api/settings',hub);assert.equal(b.actionGuard,'off');
assert.equal((await save(webA,A,'2026-12-01')).status,200,'등록 매장 저장');assert.equal(logs().length,0,'등록 매장은 기록 없음');
assert.equal((await save(hub,A,'2026-12-02')).status,200,'미등록 기기도 저장됨(기록만)');
assert.equal((await save(hub,A,'2026-12-03')).status,200);assert.equal(logs().length,1,'같은 날·매장·기능·기기는 1건');
assert.equal((await save(webA,B,'2026-12-02')).status,200,'다른 매장 저장도 됨(기록만)');
let L=logs().map(x=>JSON.parse(x.after_data));assert.equal(L.length,2);assert.ok(L.some(x=>x.reason==='unregistered'&&!x.blocked));assert.ok(L.some(x=>x.reason==='other-store'&&x.deviceStore===A));
assert.equal((await post('/api/actions',hub,{code:A,date:'2026-12-02',text:'메모'})).status,200);assert.equal(logs().length,3,'메모는 별도 기능으로 기록');
assert.equal((await post('/api/will',hub,{code:A,date:'2026-12-31',plan:{value:1}})).status,200);assert.equal(logs().length,3,'의지 계획 자동 저장은 기록 안 함');
// 조회는 영향 없음
[s]=await get('/api/sales?month=2026-12',hub);assert.equal(s,200);[s]=await get('/api/daily/history?code='+A+'&date=2026-12-02',hub);assert.equal(s,200);
// HUB는 설정 변경·기록 조회 불가
assert.equal((await post('/api/am/write-guard',hub,{mode:'off'})).status,403);[s]=await get('/api/am/write-guard',hub);assert.equal(s,403);
[s,b]=await get('/api/am/write-guard',a);assert.equal(s,200);assert.equal(b.mode,'log');assert.equal(b.log.length,3);assert.ok(b.log.every(x=>x.code&&x.date&&x.path));
// AM 저장은 확인 대상 아님
assert.equal((await save(a,B,'2026-12-04')).status,200);assert.equal(logs().length,3);
// 최종 통합 5: 집중 KPI 선택·해제는 사용자 변경이라 '기록만'에서도 남김(자동 계획 저장은 제외), ACTION 조회는 '기록만'에서 공통 로그인 허용
{const before=logs().filter(x=>x.id.includes('/api/will#focus')).length;assert.equal((await post('/api/will',hub,{code:A,date:'2026-12-30',plan:{value:1,focus:'atv'}})).status,200);
 assert.equal(logs().filter(x=>x.id.includes('/api/will#focus')).length,before+1,'집중 KPI 선택은 기록');assert.equal((await post('/api/will',webA,{code:A,date:'2026-12-29',plan:{value:1,focus:'upt'}})).status,200);assert.equal(logs().filter(x=>x.id.includes('/api/will#focus')).length,before+1,'등록 매장 선택은 기록 없음');
 assert.equal((await post('/api/will',hub,{code:A,date:'2026-12-30',plan:{value:1,focus:'xx'}})).status,400);
 const [st]=await get('/api/actions?code='+A+'&from=2026-12-01&to=2026-12-31',hub);assert.equal(st,200,'기록만: 공통 로그인 ACTION 조회 가능(배포 전 확인 사항)');}
// 0) ACTION 본문 보호 켬 + 입력은 '기록만' 유지: ACTION만 등록 매장·AM, 실적 입력은 그대로
{assert.equal((await post('/api/am/write-guard',hub,{actionGuard:'on'})).status,403,'HUB는 보호 설정 변경 불가');assert.equal((await post('/api/am/write-guard',a,{actionGuard:'x'})).status,400);
 assert.equal((await post('/api/am/write-guard',a,{actionGuard:'on'})).status,200);[s,b]=await get('/api/am/write-guard',a);assert.equal(b.actionGuard,'on');assert.equal(b.mode,'log','입력 방식은 그대로');
 const g=async(c,code)=>(await get('/api/actions?code='+code+'&from=2026-12-01&to=2026-12-31',c))[0];
 assert.equal(await g(hub,A),403,'보호: 미등록 기기 조회 불가');assert.equal(await g(webA,A),200,'보호: 등록 매장 자기 ACTION');assert.equal(await g(webA,B),403,'보호: 다른 매장 ACTION 조회 불가');assert.equal(await g(a,A),200,'보호: AM 조회');
 const n=logs().length;assert.equal((await post('/api/actions',hub,{code:A,date:'2026-12-07',text:'몰래'})).status,403,'보호: 미등록 기기 저장 불가');assert.equal((await post('/api/actions',webA,{code:B,date:'2026-12-07',text:'몰래'})).status,403,'보호: 다른 매장 저장 불가');
 assert.equal(h.sql.prepare("SELECT count(*) c FROM cluster_actions WHERE date='2026-12-07'").get().c,0,'막힌 메모는 저장 안 됨');
 assert.equal((await post('/api/actions',webA,{code:A,date:'2026-12-07',text:'우리 매장'})).status,200,'보호: 등록 매장 저장');assert.equal((await post('/api/actions',a,{code:B,date:'2026-12-07',text:'AM'})).status,200,'보호: AM 저장');
 assert.equal((await save(hub,A,'2026-12-07')).status,200,'보호 중에도 실적 입력은 기록만 모드 그대로');assert.equal((await post('/api/will',hub,{code:A,date:'2026-12-28',plan:{value:1}})).status,200,'의지 계획 저장도 그대로');
 [s]=await get('/api/sales?month=2026-12',hub);assert.equal(s,200,'조회 그대로');assert.ok(logs().length>=n,'실적 기록은 계속 남음');
 assert.ok(h.sql.prepare("SELECT count(*) c FROM cluster_audit WHERE action='settings' AND subject='actionGuard'").get().c>=2,'설정 변경 기록');}
// 2) 등록 매장만
assert.equal((await post('/api/am/write-guard',a,{mode:'bad'})).status,400);
assert.equal((await post('/api/am/write-guard',a,{mode:'enforce'})).status,200);[s,b]=await get('/api/settings',hub);assert.equal(b.writeGuard,'enforce');
let r=await save(hub,A,'2026-12-05');assert.equal(r.status,403);assert.match((await r.json()).error,/6자리 코드/);
r=await save(webA,B,'2026-12-05');assert.equal(r.status,403);assert.match((await r.json()).error,/다른 매장/);
assert.equal(await ver(A,'2026-12-05'),0,'차단되면 저장 안 됨');assert.equal(await ver(B,'2026-12-05'),0);
assert.equal((await save(webA,A,'2026-12-05')).status,200,'등록 매장은 저장');
assert.equal((await post('/api/daily/closed',hub,{code:A,date:'2026-12-06',closed:true})).status,403,'휴무도 차단');
assert.equal((await post('/api/daily/closed',webA,{code:A,date:'2026-12-06',closed:true})).status,200);
assert.equal((await post('/api/actions',webA,{code:B,date:'2026-12-06',text:'x'})).status,403,'메모도 차단');
assert.equal((await post('/api/will',hub,{code:A,date:'2026-12-31',plan:{value:1}})).status,403);
assert.ok(logs().map(x=>JSON.parse(x.after_data)).filter(x=>x.blocked).length>=3,'차단 시도도 기록');
{const g=async c=>(await get('/api/actions?code='+A+'&from=2026-12-01&to=2026-12-31',c))[0];assert.equal(await g(hub),403,'차단: 미등록 기기 ACTION 조회 불가');assert.equal(await g(webA),200,'차단: 등록 매장 자기 ACTION 조회');assert.equal((await get('/api/actions?code='+B+'&from=2026-12-01&to=2026-12-31',webA))[0],403,'차단: 다른 매장 ACTION 조회 불가');assert.equal(await g(a),200,'AM은 조회 가능');}
// 연결 해제된 브라우저
const list=(await (await h.call('/api/am/widget',{cookie:a})).json()).devices;const wA=list.find(d=>d.kind==='web'&&d.code===A);
assert.equal((await post('/api/am/widget/revoke',a,{id:wA.id})).status,200);r=await save(webA,A,'2026-12-07');assert.equal(r.status,403);assert.match((await r.json()).error,/해제/);
// 3) 확인 안 함
assert.equal((await post('/api/am/write-guard',a,{mode:'off'})).status,200);const n=logs().length;
assert.equal((await save(hub,A,'2026-12-07')).status,200);assert.equal(logs().length,n,'off는 기록 없음');
// 설정 변경 이력
assert.ok(h.sql.prepare("SELECT count(*) c FROM cluster_audit WHERE action='settings' AND subject='writeGuard'").get().c>=2);
console.log('PASS write guard: 기록만(저장 유지·하루 1건·자동 계획 제외), 등록 매장만(미등록·다른 매장·해제 차단, 한국어 안내), 확인 안 함, HUB 설정 불가, 조회 영향 없음.');
