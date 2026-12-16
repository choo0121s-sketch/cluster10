// 새로고침 없이 정상 이용: 시작 화면은 DB 없이 열림, 읽기 요청 1회 자동 재시도, 저장은 재시도 안 함,
// 화면 주소 실패 시 JSON 대신 자동 재시도 안내 화면, 모든 응답 no-store + 배포 버전 표시, 스크립트 주소에 버전.
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {createDB,MemoryBucket,migrate} from './helpers.mjs';
const {sql,binding}=createDB();await migrate(sql);
const ctx={waitUntil(){}},nav={headers:{'Accept':'text/html,application/xhtml+xml','Sec-Fetch-Mode':'navigate'}};
// 1) DB가 완전히 죽어도 시작 화면·아이콘은 열린다
const dead={prepare(){throw Error('D1_ERROR: Network connection lost (가짜)');},async batch(){throw Error('down');},withSession(){return dead;}};
for(const p of ['/','/favicon.svg','/apple-touch-icon.png']){const r=await worker.fetch(new Request('http://x'+p,nav),{DB:dead,BUCKET:new MemoryBucket()},ctx);assert.equal(r.status,200,p+' DB 없이 열림');assert.ok(r.headers.get('X-App-Build'),p+' 버전 헤더');}
const home=await worker.fetch(new Request('http://x/',nav),{DB:dead},ctx);assert.match(home.headers.get('Cache-Control'),/no-store/);
// 2) 화면 주소(/sales): DB가 계속 실패하면 JSON이 아니라 안내 화면(503, no-store, 자동 재시도)
const fresh=await import('../dist/server/index.js?dead');
let r=await fresh.default.fetch(new Request('http://x/sales',nav),{DB:dead},ctx);
assert.equal(r.status,503);assert.match(r.headers.get('Content-Type'),/text\/html/);assert.match(r.headers.get('Cache-Control'),/no-store/);assert.equal(r.headers.get('Retry-After'),'5');
let body=await r.text();assert.ok(body.includes('서버 연결이 잠시 불안정합니다')&&body.includes('location.reload')&&!body.includes('"error"'),'안내 화면');
assert.match(r.headers.get('Content-Security-Policy'),/script-src 'nonce-/);assert.ok(/<script nonce="[^"]+">/.test(body),'스크립트 nonce');
// 3) API 조회(JSON 요청)는 그대로 JSON 503
r=await fresh.default.fetch(new Request('http://x/api/am/state',{headers:{'Accept':'application/json'}}),{DB:dead},ctx);assert.equal(r.status,503);assert.match(r.headers.get('Content-Type'),/json/);assert.match(r.headers.get('Cache-Control'),/no-store/);
// 4) 읽기 요청: 세션 조회가 한 번 순간 실패해도 재시도로 정상(로그인 화면 200)
let failSession=1,sessionCalls=0;const flaky={...binding,withSession(){return flaky;},prepare(q){if(q.includes('FROM am_sessions s')){sessionCalls++;if(failSession>0){failSession--;throw Error('D1_ERROR: storage reset (가짜)');}}return binding.prepare(q);}};
r=await worker.fetch(new Request('http://x/sales',{headers:{...nav.headers,'Cookie':'__Host-am_workspace='+'a'.repeat(43)}}),{DB:flaky,BUCKET:new MemoryBucket()},ctx);
assert.equal(r.status,200,'재시도 후 정상');assert.equal(sessionCalls,2,'한 번만 재시도');
// 5) 저장(POST)은 재시도하지 않는다(두 번 저장 방지)
let posts=0;const failPost={...binding,withSession(){return failPost;},prepare(q){if(q.includes('am_login_limits')){posts++;throw Error('D1_ERROR (가짜)');}return binding.prepare(q);}};
r=await worker.fetch(new Request('http://x/auth/login',{method:'POST',headers:{'Origin':'http://x','Content-Type':'application/x-www-form-urlencoded'},body:'account=HUB&password=zz'}),{DB:failPost,BUCKET:new MemoryBucket()},ctx);
assert.equal(r.status,503);assert.equal(posts,1,'POST 재시도 없음');assert.match(r.headers.get('Content-Type'),/json/);
// 6) 배포 버전: 화면 메타·스크립트 주소·응답 헤더가 같은 값
const {harness}=await import('./helpers.mjs');const h=await harness(worker);const cookie=await h.login('HUB',h.hubInitial);
r=await h.call('/sales',{cookie});const page=await r.text(),build=r.headers.get('X-App-Build');
assert.match(build,/^[0-9a-f]{12}$/);assert.ok(page.includes('<meta name="app-build" content="'+build+'">'),'메타 버전');
for(const a of ['/assets/app.css','/assets/domain.js','/assets/legacy-migration.js','/assets/app.js'])assert.ok(page.includes(a+'?v='+build),a+' 버전 주소');
assert.match(r.headers.get('Cache-Control'),/no-store/);
const js=await h.call('/assets/app.js?v='+build,{cookie});assert.equal(js.status,200);assert.match(js.headers.get('Cache-Control'),/no-store/);assert.equal(js.headers.get('X-App-Build'),build);
const api=await h.call('/auth/session',{cookie});assert.equal(api.headers.get('X-App-Build'),build);assert.match(api.headers.get('Cache-Control'),/no-store/);
console.log('PASS cache-resilience: 시작 화면 DB 무관, 화면 실패 시 자동 재시도 안내(503·no-store), API는 JSON 503, 읽기 1회 재시도, 저장 재시도 없음, 배포 버전(메타·스크립트 주소·헤더) 일치, HTML·JS·API no-store');
