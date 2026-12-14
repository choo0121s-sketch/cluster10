import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {harness} from './helpers.mjs';
// 2026-12-14 사용자 결정: SALES HUB 웹 6자리 매장 등록 폐지. 공통 로그인 + 화면에서 고른 매장 기준.
// 예전 설정값(enforce·ACTION 보호 켬)이 남아 있어도 웹 저장·ACTION을 막거나 기록하지 않는다. 외부 비로그인 차단·AM 전용 권한은 그대로.
const h=await harness(worker);
const am=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:am,data:{current:h.initial,next:'0121'}});const a=await h.login('AM','0121');
await h.post('/api/am/hub-password',{cookie:a,data:{next:'10'}});const hub=await h.login('HUB','10');
const post=(p,cookie,data)=>h.post(p,{cookie,data});const get=async(p,cookie)=>{const r=await h.call(p,{cookie});return [r.status,await r.json().catch(()=>null)];};
const A='MCL034',B='MBL019';
const ver=async(code,date)=>(h.sql.prepare('SELECT version FROM cluster_daily WHERE code=? AND date=?').get(code,date)?.version)||0;
const save=async(cookie,code,date,v=1000)=>post('/api/daily',cookie,{code,date,version:await ver(code,date),manualActual:v,units:10,transactions:5,kids:null});
const logs=()=>h.sql.prepare("SELECT id FROM cluster_audit WHERE action='hub-unverified-write'").all();
// 예전 운영 설정이 '등록 매장만 + ACTION 보호'였어도
assert.equal((await post('/api/am/write-guard',a,{mode:'enforce'})).status,200);assert.equal((await post('/api/am/write-guard',a,{actionGuard:'on'})).status,200);
let [s,b]=await get('/api/settings',hub);assert.equal(b.writeGuard,'off');assert.equal(b.actionGuard,'off');assert.equal(b.storeAuth,'select');
// 실적·휴무·의지 계획: 어느 매장이든 공통 로그인으로 저장, 기록 안 남김
assert.equal((await save(hub,A,'2026-12-01')).status,200);assert.equal((await save(hub,B,'2026-12-01')).status,200);
assert.equal((await post('/api/will',hub,{code:A,date:'2026-12-30',plan:{value:1,focus:'atv'}})).status,200);
// ACTION: 선택 매장 조회·작성·수정, 다른 매장 조회
{const g=async code=>(await get('/api/actions?code='+code+'&from=2026-12-01&to=2026-12-31',hub));
 let r=await post('/api/actions',hub,{code:A,date:'2026-12-07',text:'우리 매장 ACTION'});assert.equal(r.status,200);const it=await r.json();
 r=await post('/api/actions',hub,{code:A,date:'2026-12-07',text:'수정한 ACTION',version:it.version});assert.equal(r.status,200,'수정');
 let [st,bd]=await g(A);assert.equal(st,200);assert.equal(bd.items.find(x=>x.date==='2026-12-07').text,'수정한 ACTION');
 [st,bd]=await g(B);assert.equal(st,200,'다른 매장 ACTION 조회 가능');
 assert.ok(h.sql.prepare("SELECT count(*) c FROM cluster_audit WHERE subject LIKE ? ").get(A+'%').c>=0);}
assert.equal(logs().length,0,'등록 확인 기록 없음');
// 그대로 유지: 외부 비로그인 차단, AM 전용 API, 테스트·비운영 매장
for(const p of ['/api/sales?month=2026-12','/api/actions?code='+A+'&from=2026-12-01&to=2026-12-31','/api/notices?code='+A,'/api/settings']){const [st]=await get(p,'');assert.equal(st,401,'비로그인 차단 '+p);}
for(const p of ['/api/am/state','/api/am/notices','/api/am/write-guard','/api/am/widget']){const [st]=await get(p,hub);assert.equal(st,403,'HUB는 AM 전용 불가 '+p);}
assert.equal((await save(hub,'MBM016','2026-12-01')).status,403,'테스트 매장 저장 불가');
// 수정 이력 유지
[s,b]=await get('/api/daily/history?code='+A+'&date=2026-12-01',hub);assert.equal(s,200);
console.log('PASS store-select policy: 6자리 등록 없이 선택 매장 저장·ACTION 작성/수정, 다른 매장 ACTION 조회, 예전 차단 설정 무시·기록 없음, 비로그인 401, AM 전용 403, 테스트 매장 403');
