import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {harness} from './helpers.mjs';
// AM 구조화 기록(라운딩 일정 등): AM 전용, 기간 조회, 덮어쓰기·삭제, 크기 제한, 백업 포함 / 본사 공지 수신함은 매장에 안 보임
const h=await harness(worker);
const am=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:am,data:{current:h.initial,next:'0121'}});const a=await h.login('AM','0121');
await h.post('/api/am/hub-password',{cookie:a,data:{next:'10'}});const hub=await h.login('HUB','10');
const post=(p,cookie,data)=>h.post(p,{cookie,data}),get=async(p,cookie)=>{const r=await h.call(p,{cookie});return [r.status,r.status===200?await r.json():null];};
const day=(d,entries)=>({id:d,from:d,to:d,data:{entries,time:'',raw:''}});
assert.equal((await post('/api/am/items',a,{kind:'schedule',items:[day('2026-12-14',[{t:'store',code:'MBM021'}]),day('2026-12-15',[{t:'hq'}]),day('2026-12-22',[{t:'off'}])]})).status,200);
let [s,b]=await get('/api/am/items?kind=schedule&from=2026-12-14&to=2026-12-20',a);assert.equal(s,200);assert.deepEqual(b.items.map(i=>i.id),['2026-12-14','2026-12-15']);
assert.equal((await post('/api/am/items',a,{kind:'schedule',items:[day('2026-12-14',[{t:'store',code:'MCM029'}])],remove:['2026-12-15']})).status,200);
[s,b]=await get('/api/am/items?kind=schedule&from=2026-12-14&to=2026-12-20',a);assert.deepEqual(b.items.map(i=>i.entries[0].code||i.entries[0].t),['MCM029']);
assert.equal((await get('/api/am/items?kind=schedule',hub))[0],403,'hub cannot read AM items');
assert.equal((await post('/api/am/items',hub,{kind:'schedule',items:[day('2026-12-14',[])]})).status,403,'hub cannot write AM items');
assert.equal((await post('/api/am/items',a,{kind:'bogus',items:[]})).status,400,'unknown kind rejected');
assert.equal((await post('/api/am/items',a,{kind:'schedule',items:[{id:'2026-12-16',from:'2026-12-16',data:{raw:'x'.repeat(9000)}}]})).status,413,'size limit');
assert.equal((await post('/api/am/items',a,{kind:'schedule',items:[{id:'../x',from:'2026-12-16',data:{}}]})).status,400,'bad id');
const [,man]=await get('/api/am/backup/manifest',a);assert.ok(man.tables.includes('cluster_am_items')&&man.restoreTables.includes('cluster_am_items'),'backup covers AM items');
// 수신함 공지: 대상 없이 저장, 매장에 안 보임, 게시하면 대상 매장에만 보임
let r=await post('/api/am/notices',a,{inbox:true,type:'ack',title:'탑톡 정리',targets:[]});assert.equal(r.status,200);const id=(await r.json()).id;
assert.equal((await post('/api/am/notices',a,{type:'ack',title:'대상 없음',targets:[]})).status,400,'normal notice still needs targets');
// 공지는 매장에 등록된 브라우저로만 조회·완료(2단계)
const pr=(await (await post('/api/am/widget/pair',a,{code:'MBM021'})).json()).pair;const rr=await post('/api/notices/register',hub,{code:pr});const hubS=hub+'; '+rr.headers.get('set-cookie').split(';')[0];
[s,b]=await get('/api/notices?code=MBM021',hubS);assert.ok(!b.notices.some(n=>n.id===id),'inbox hidden from hub');
assert.equal((await post('/api/am/notices',a,{id,type:'ack',title:'탑톡 정리',targets:[]})).status,200,'inbox edit without targets stays inbox');
assert.equal((await post('/api/am/notices',a,{id,publish:true,type:'ack',title:'탑톡 정리',targets:[]})).status,400,'publish needs targets');
assert.equal((await post('/api/am/notices',a,{id,publish:true,type:'ack',title:'탑톡 정리',targets:['MBM021']})).status,200);
[s,b]=await get('/api/notices?code=MBM021',hubS);assert.ok(b.notices.some(n=>n.id===id),'published notice visible to target');
assert.equal((await post('/api/notices/mark',hubS,{id,code:'MBM021',done:true})).status,200);
console.log('PASS AM items: AM-only, period query, overwrite/remove, kind/size/id validation, backup coverage; notice inbox hidden until published to targets.');
