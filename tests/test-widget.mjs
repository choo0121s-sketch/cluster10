import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {harness} from './helpers.mjs';
// 매장 알림 위젯: 등록코드(1회·10분·재발급 무효·시도 제한), 매장 분리, 연결 해제, 공지 변경 차수·재확인(9/11), 취소, 중복 완료, 변경 전 화면 409, CORS
const h=await harness(worker);
const am=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:am,data:{current:h.initial,next:'0121'}});const a=await h.login('AM','0121');
await h.post('/api/am/hub-password',{cookie:a,data:{next:'10'}});const hub=await h.login('HUB','10');
const post=(p,cookie,data)=>h.post(p,{cookie,data});
const json=async r=>[r.status,await r.json().catch(()=>null)];
let ip=1;// 등록 시도 제한은 IP 기준이라 시나리오별로 다른 IP를 쓴다
const wcall=(path,{token,data,method='GET',origin,addr}={})=>{const headers=new Headers();if(token)headers.set('Authorization','Bearer '+token);if(data!==undefined)headers.set('Content-Type','application/json');if(origin)headers.set('Origin',origin);headers.set('CF-Connecting-IP',addr||'10.0.0.'+ip);return worker.fetch(new Request('https://cluster.example'+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data)}),h.env);};
const wget=(p,token)=>wcall(p,{token}).then(json),wpost=(p,data,token,opt={})=>wcall(p,{token,data,method:'POST',...opt}).then(json);
// SALES HUB 브라우저를 매장에 등록(공통 계정 쿠키 + 매장 등록 쿠키)
const webReg=async code=>{const p=(await (await post('/api/am/widget/pair',a,{code})).json()).pair;const r=await post('/api/notices/register',hub,{code:p});assert.equal(r.status,200,'web register '+code);const c=r.headers.get('set-cookie').split(';')[0];assert.match(c,/^__Host-c10_store=/);return hub+'; '+c;};
const A='MCL034',B='MBL019',codes=(await (await h.call('/api/stores',{cookie:a})).json()).stores.filter(s=>s.active).map(s=>s.code);assert.equal(codes.length,11);

// --- 등록코드 ---
let [s,b]=await json(await post('/api/am/widget/pair',a,{code:A}));assert.equal(s,200);assert.match(b.pair,/^\d{6}$/);const pairA1=b.pair;
assert.ok(b.expiresAt-Date.now()<=10*60*1000+1000&&b.expiresAt-Date.now()>9*60*1000);
[s]=await json(await post('/api/am/widget/pair',hub,{code:A}));assert.equal(s,403,'HUB 계정은 등록코드 발급 불가');
[s,b]=await json(await post('/api/am/widget/pair',a,{code:A}));const pairA=b.pair;assert.notEqual(pairA,pairA1);
ip=2;[s,b]=await wpost('/widget/api/register',{code:pairA1});assert.equal(s,401,'재발급하면 이전 코드는 무효');
[s,b]=await wpost('/widget/api/register',{code:pairA,label:'A점 카운터 PC'});assert.equal(s,200);assert.equal(b.store.code,A);const tokA=b.token;
assert.ok(!JSON.stringify(h.sql.prepare('SELECT * FROM cluster_widget_devices').all()).includes(tokA),'토큰 원문은 저장하지 않음');
ip=3;[s,b]=await wpost('/widget/api/register',{code:pairA});assert.equal(s,401,'등록코드는 1회만 사용');
[s,b]=await json(await post('/api/am/widget/pair',a,{code:B}));const pairB=b.pair;
ip=4;[s,b]=await wpost('/widget/api/register',{code:pairB,label:'B점 PC'});assert.equal(s,200);const tokB=b.token;assert.equal(b.store.code,B);
// 만료
[s,b]=await json(await post('/api/am/widget/pair',a,{code:B}));const expired=b.pair;h.sql.prepare('UPDATE cluster_widget_pairs SET expires_at=? WHERE code=?').run(Date.now()-1,B);
ip=5;[s]=await wpost('/widget/api/register',{code:expired});assert.equal(s,401,'10분 지난 코드 거부');
// 시도 제한: 같은 IP 6회 후 7번째는 429 (맞는 코드여도)
[s,b]=await json(await post('/api/am/widget/pair',a,{code:B}));const goodB=b.pair;
ip=6;for(let i=0;i<6;i++){const wrong=String((Number(goodB)+1+i)%1000000).padStart(6,'0');[s]=await wpost('/widget/api/register',{code:wrong});assert.equal(s,401);}
[s]=await wpost('/widget/api/register',{code:goodB});assert.equal(s,429,'입력 실패 횟수 제한');
[s]=await wpost('/widget/api/register',{code:'12a456'},undefined,{addr:'10.9.9.9'});assert.equal(s,400);
await post('/api/am/widget/pair/cancel',a,{code:B});
// 토큰 없음/위조
[s,b]=await wget('/widget/api/state');assert.equal(s,401);assert.equal(b.code,'unregistered');
[s,b]=await wget('/widget/api/state','x'.repeat(43));assert.equal(s,401);
// 위젯 토큰으로 기존 웹 API 접근 불가
assert.equal((await wcall('/api/notices?code='+A,{token:tokA})).status,401);

// --- 공지: 11개점 대상 확인·완료 ---
[s,b]=await json(await post('/api/am/notices',a,{type:'ack',title:'동계 VMD 교체',body:'마네킹 3개 교체',targets:codes,due:'2026-12-20',publish:true}));assert.equal(s,200);const N1=b.id;
[s,b]=await json(await post('/api/am/notices',a,{type:'ack',title:'B점만 재고 실사',targets:[B],publish:true}));const NB=b.id;
[s,b]=await json(await post('/api/am/notices',a,{type:'share',title:'연말 영업시간 안내',targets:codes,publish:true}));const NS=b.id;
[s,b]=await json(await post('/api/am/notices',a,{type:'ack',title:'초안',targets:codes,draft:true}));const ND=b.id;
// 매장 분리: A 위젯에는 B 전용 공지·초안이 안 보임
[s,b]=await wget('/widget/api/state',tokA);assert.equal(s,200);assert.equal(b.store.code,A);const ids=b.notices.map(n=>n.id);assert.ok(ids.includes(N1)&&ids.includes(NS));assert.ok(!ids.includes(NB)&&!ids.includes(ND));
const n1=b.notices.find(n=>n.id===N1);assert.equal(n1.rev,1);assert.equal(n1.done,false);
// A 위젯으로 B 전용 공지 완료 시도 → 거부
[s]=await wpost('/widget/api/mark',{id:NB,rev:1},tokA);assert.equal(s,403);
// 요청에 매장코드를 넣어도 무시(기기에 묶인 매장만)
[s,b]=await wpost('/widget/api/mark',{id:N1,rev:1,code:B},tokA);assert.equal(s,200);
let marks=h.sql.prepare('SELECT code FROM cluster_notice_marks WHERE notice_id=?').all(N1).map(r=>r.code);assert.deepEqual(marks,[A]);
// 중복 완료: 두 번째는 already, 감사 기록 1건만
[s,b]=await wpost('/widget/api/mark',{id:N1,rev:1},tokA);assert.equal(s,200);assert.equal(b.already,true);
assert.equal(h.sql.prepare("SELECT count(*) c FROM cluster_audit WHERE action='notice-check' AND subject=?").get(N1+'|'+A).c,1);
// 공유 공지는 완료 대상 아님
[s]=await wpost('/widget/api/mark',{id:NS,rev:1},tokA);assert.equal(s,400);
// 나머지 10개점은 웹(HUB)으로 완료 → 11/11
// 공통 계정만으로는 공지 조회·완료 불가(브라우저 매장 등록 필요)
[s,b]=await json(await h.call('/api/notices?code='+B,{cookie:hub}));assert.equal(s,403);assert.equal(b.code,'store_unregistered');
[s,b]=await json(await post('/api/notices/mark',hub,{id:N1,code:B,done:true}));assert.equal(s,403);
const web={};for(const c of codes.filter(c=>c!==A))web[c]=await webReg(c);
// 브라우저 등록 매장 B: 요청에 다른 매장코드를 넣어도 B로만 처리, B 공지만 보임
[s,b]=await json(await h.call('/api/notices?code='+A,{cookie:web[B]}));assert.equal(s,200);assert.equal(b.store.code,B);assert.ok(b.notices.some(n=>n.id===NB));
[s,b]=await json(await post('/api/notices/mark',web[B],{id:N1,code:A,done:true}));assert.equal(s,200);
assert.equal(JSON.parse(h.sql.prepare('SELECT data FROM cluster_notice_marks WHERE notice_id=? AND code=?').get(N1,B).data).via,'web');
for(const c of codes.filter(c=>c!==A&&c!==B)){[s]=await json(await post('/api/notices/mark',web[c],{id:N1,done:true}));assert.equal(s,200);}
const amView=async()=>{const r=await (await h.call('/api/am/notices',{cookie:a})).json();const n=r.notices.find(x=>x.id===N1);return {n,done:r.marks.filter(m=>m.id===N1&&m.done).length,recheck:r.marks.filter(m=>m.id===N1&&m.recheck).map(m=>m.code)};};
assert.equal((await amView()).done,11);
// 단순 수정: 완료 유지
const base={id:N1,type:'ack',title:'동계 VMD 교체',body:'마네킹 3개 교체 (사진 참고)',targets:codes,due:'2026-12-20'};
[s]=await json(await post('/api/am/notices',a,{...base}));assert.equal(s,200);let v=await amView();assert.equal(v.done,11);assert.equal(v.n.rev,1);
// 중요 변경: 2개점만 재확인 → 9/11
[s,b]=await json(await post('/api/am/notices',a,{...base,body:'마네킹 5개 교체로 변경',change:'major',recheck:[A,B],note:'교체 수량 3→5'}));assert.equal(s,200);
v=await amView();assert.equal(v.n.rev,2);assert.equal(v.done,9,'11개점 완료 후 2개점 재확인 → 9/11');assert.deepEqual(v.recheck.sort(),[A,B].sort());
// 과거 완료 기록 보존
let raw=JSON.parse(h.sql.prepare('SELECT data FROM cluster_notice_marks WHERE notice_id=? AND code=?').get(N1,A).data);assert.equal(raw.done,true);assert.equal(raw.rev,1);
// 위젯: 재확인 필요 표시 + 변경 사유
[s,b]=await wget('/widget/api/state',tokA);const n1b=b.notices.find(n=>n.id===N1);assert.equal(n1b.done,false);assert.equal(n1b.recheck,true);assert.equal(n1b.rev,2);assert.equal(n1b.changeNote,'교체 수량 3→5');
// 변경 전에 열어 둔 화면(rev 1)의 완료 버튼 → 409, 기록 변화 없음
[s,b]=await wpost('/widget/api/mark',{id:N1,rev:1},tokA);assert.equal(s,409);assert.equal(b.code,'changed');assert.equal((await amView()).done,9);
[s]=await json(await post('/api/notices/mark',web[B],{id:N1,done:true,rev:1}));assert.equal(s,409,'웹도 rev를 보내면 같은 보호');
// 새 차수로 재확인 → 10/11, 이전 기록은 prev에 보존
[s,b]=await wpost('/widget/api/mark',{id:N1,rev:2,name:'김스태프'},tokA);assert.equal(s,200);assert.equal(b.rev,2);
raw=JSON.parse(h.sql.prepare('SELECT data FROM cluster_notice_marks WHERE notice_id=? AND code=?').get(N1,A).data);assert.equal(raw.prev.length,1);assert.equal(raw.prev[0].rev,1);assert.equal(raw.via,'widget');assert.equal(raw.name,'김스태프');
assert.equal((await amView()).done,10);
// 재확인 대상이 아닌 매장이 다시 눌러도(중복) 완료 유지
[s,b]=await json(await post('/api/notices/mark',web[codes.find(c=>![A,B].includes(c))],{id:N1,done:true}));assert.equal(s,200);assert.equal(b.already,true);
// 단순 수정 후에도 차수 2 유지 → 10/11 유지
[s]=await json(await post('/api/am/notices',a,{...base,body:'마네킹 5개 교체로 변경 (오탈자 수정)'}));v=await amView();assert.equal(v.n.rev,2);assert.equal(v.done,10);

// --- 취소: 진행 목록·위젯에서 제외, 완료 불가 ---
[s,b]=await json(await post('/api/am/notices',a,{type:'ack',title:'취소될 공지',targets:[A,B],publish:true}));const NC=b.id;
[s]=await wpost('/widget/api/mark',{id:NC,rev:1},tokB);assert.equal(s,200);
[s]=await json(await post('/api/am/notices',a,{id:NC,type:'ack',title:'취소될 공지',targets:[A,B],cancel:true,reason:'본사 지침 철회'}));assert.equal(s,200);
let r=await (await h.call('/api/am/notices',{cookie:a})).json();const nc=r.notices.find(n=>n.id===NC);assert.equal(nc.status,'archived');assert.equal(nc.cancelled.reason,'본사 지침 철회');
assert.equal(r.notices.filter(n=>n.status==='active').some(n=>n.id===NC),false,'진행 목록(active)에서 제외');
[s,b]=await wget('/widget/api/state',tokA);assert.ok(!b.notices.some(n=>n.id===NC));
[s,b]=await wpost('/widget/api/mark',{id:NC,rev:1},tokA);assert.equal(s,410);
[s]=await json(await post('/api/notices/mark',web[B],{id:NC,done:true}));assert.equal(s,410);
[s]=await json(await post('/api/am/notices',a,{id:NC,type:'ack',title:'취소된 공지 수정',targets:[A,B]}));assert.equal(s,409,'취소된 공지는 복원 전 수정 불가');
r=await (await h.call('/api/notices',{cookie:web[B]})).json();assert.ok(!r.notices.some(n=>n.id===NC));

// --- 연결 해제 ---
[s,b]=await json(await h.call('/api/am/widget',{cookie:a}));assert.equal(b.devices.filter(d=>d.kind==='widget').length,2);assert.equal(b.devices.filter(d=>d.kind==='web').length,10);const devA=b.devices.find(d=>d.code===A);assert.ok(!('token_hash' in devA));
[s]=await json(await post('/api/am/widget/revoke',a,{id:devA.id}));assert.equal(s,200);
[s,b]=await wget('/widget/api/state',tokA);assert.equal(s,401);assert.equal(b.code,'revoked');
[s,b]=await wpost('/widget/api/mark',{id:N1,rev:2,done:false},tokA);assert.equal(s,401,'해제 후 완료 요청도 차단');
[s]=await wget('/widget/api/state',tokB);assert.equal(s,200,'다른 매장 기기는 영향 없음');
// 재등록(같은 매장)
[s,b]=await json(await post('/api/am/widget/pair',a,{code:A}));ip=20;[s,b]=await wpost('/widget/api/register',{code:b.pair});assert.equal(s,200);assert.notEqual(b.token,tokA);

// --- CORS: Tauri 출처만 허용, 쿠키 세션 API와 분리 ---
let res=await wcall('/widget/api/state',{token:tokB,origin:'http://tauri.localhost'});assert.equal(res.headers.get('Access-Control-Allow-Origin'),'http://tauri.localhost');
res=await wcall('/widget/api/state',{token:tokB,origin:'https://evil.example'});assert.equal(res.headers.get('Access-Control-Allow-Origin'),null);
res=await wcall('/widget/api/state',{method:'OPTIONS',origin:'http://tauri.localhost'});assert.equal(res.status,204);
// 백업에 기기 목록 포함(토큰 해시), 등록코드는 제외
const man=await (await h.call('/api/am/backup/manifest',{cookie:a})).json();assert.ok(man.tables.includes('cluster_widget_devices'));assert.ok(!man.tables.includes('cluster_widget_pairs'));
// 비활성 매장 기기 차단
h.sql.prepare('UPDATE cluster_stores SET data=json_set(data,\'$.active\',json(\'false\')) WHERE code=?').run(B);[s,b]=await wget('/widget/api/state',tokB);assert.equal(s,403);
// 브라우저 연결 해제: 해당 브라우저만 차단, 같은 매장 위젯은 영향 없음
{const list=(await (await h.call('/api/am/widget',{cookie:a})).json()).devices;const wB=list.find(d=>d.kind==='web'&&d.code===B);h.sql.prepare('UPDATE cluster_stores SET data=json_set(data,\'$.active\',json(\'true\')) WHERE code=?').run(B);
 [s]=await json(await post('/api/am/widget/revoke',a,{id:wB.id}));assert.equal(s,200);[s,b]=await json(await h.call('/api/notices',{cookie:web[B]}));assert.equal(s,403);assert.equal(b.code,'store_revoked');
 [s]=await wget('/widget/api/state',tokB);assert.equal(s,200);}
// 위젯 토큰을 브라우저 쿠키로 써도 안 됨(종류 분리)
{const c=hub+'; __Host-c10_store='+tokB;[s,b]=await json(await h.call('/api/notices',{cookie:c}));assert.equal(s,403);}
// AM 대리 완료: 사유 필수, via=am, 위젯에 'AM 대리'
[s]=await json(await post('/api/am/widget/proxy',a,{id:N1,code:B,done:true}));assert.equal(s,400);
[s,b]=await json(await post('/api/am/widget/proxy',a,{id:N1,code:B,done:true,reason:'전화 확인'}));assert.equal(s,200);
let pm=JSON.parse(h.sql.prepare('SELECT data FROM cluster_notice_marks WHERE notice_id=? AND code=?').get(N1,B).data);assert.equal(pm.via,'am');assert.equal(pm.reason,'전화 확인');
[s]=await json(await post('/api/am/widget/proxy',hub,{id:N1,code:B,done:true,reason:'x'}));assert.equal(s,403,'HUB는 대리 완료 불가');
[s,b]=await wget('/widget/api/state',tokB);assert.equal(b.notices.find(n=>n.id===N1).doneBy,'AM 대리');
// 갱신 시각 설정(AM): 형식 검사, 위젯에 반영
[s]=await json(await post('/api/am/widget/settings',a,{slots:['25:00']}));assert.equal(s,400);
[s]=await json(await post('/api/am/widget/settings',a,{slots:['09:30','12:30','16:00','19:30','21:00']}));assert.equal(s,200);
[s,b]=await wget('/widget/api/state',tokB);assert.deepEqual(b.sync.slots,['09:30','12:30','16:00','19:30','21:00']);
console.log('widget tests passed');
