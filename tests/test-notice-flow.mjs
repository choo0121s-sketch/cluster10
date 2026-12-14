import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {harness} from './helpers.mjs';
// 공지 흐름: 수집 기록(새 0건 정상·실패 구분), 같은 글번호 변경 감지(수신함 갱신 / 게시 공지는 표시만), 보류, 대상 없이 보관,
// 게시 전 매장 비노출, 대상 매장만 노출, 완료 → AM 현황 반영, 중요도 저장. 가상 공지만 사용.
const h=await harness(worker);
const am0=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:am0,data:{current:h.initial,next:'0121'}});const a=await h.login('AM','0121');
await h.post('/api/am/hub-password',{cookie:a,data:{next:'10'}});const hub=await h.login('HUB','10');
const post=async(p,cookie,data)=>{const r=await h.post(p,{cookie,data});return [r.status,await r.json().catch(()=>null)];};
const get=async(p,cookie)=>{const r=await h.call(p,{cookie});return [r.status,await r.json().catch(()=>null)];};
const reg=async code=>{const pr=(await (await h.post('/api/am/widget/pair',{cookie:a,data:{code}})).json()).pair;const r=await h.post('/api/notices/register',{cookie:hub,data:{code:pr}});return hub+'; '+(r.headers.get('set-cookie')||'').split(';')[0];};
const S='MCL034',O='MBM021';const sc=await reg(S),oc=await reg(O);
// 1) 수집 기록: 새 공지 0건 정상 / 실패 / 새 공지
let [s,b]=await post('/api/am/notices/inbox',a,{items:[],run:{seen:0,slot:'12:52'}});assert.equal(s,200,JSON.stringify(b));
[s,b]=await post('/api/am/notices/inbox',a,{items:[],run:{status:'fail',reason:'탑톡 로그인 만료(가상)'}});assert.equal(s,200);
[s,b]=await post('/api/am/notices/inbox',a,{items:[]});assert.equal(s,400,'run 없이 빈 목록은 거절');
const it={key:'toptalk:9001',title:'가상 POP 교체',body:'가상 매장 공통 안내',link:'https://toptalk.ssts.co.kr/boards/post/9001',postedAt:'2026-12-14 10:00',type:'ack',due:'2026-12-16',importance:'high',stores:[S,'ZZZ999']};
[s,b]=await post('/api/am/notices/inbox',a,{items:[it,{key:'toptalk:9002',title:'가상 공유',postedAt:'2026-12-14 11:00'}]});assert.deepEqual(b.added,['toptalk:9001','toptalk:9002']);
let [,L]=await get('/api/am/notices',a);const runs=L.inboxRuns;assert.equal(runs.length,3);assert.equal(runs[0].status,'ok');assert.equal(runs[0].added,0);assert.equal(runs[1].status,'fail');assert.match(runs[1].reason,/로그인 만료/);assert.equal(runs[2].added,2);
const n1=L.notices.find(n=>n.source?.key==='toptalk:9001');assert.equal(n1.status,'inbox');assert.equal(n1.importance,'high');assert.deepEqual(n1.source.stores,[S],'관련 매장은 유효 코드만');
// 2) 게시 전: 매장에 안 보임
let [,H]=await get('/api/notices',sc);assert.ok(!H.notices.some(n=>n.id===n1.id));
// 3) 같은 글번호 같은 내용 → 건너뜀, 바뀐 내용 → 수신함 후보 갱신 + 변경 기록
[s,b]=await post('/api/am/notices/inbox',a,{items:[it]});assert.deepEqual(b.skipped,['toptalk:9001']);
[s,b]=await post('/api/am/notices/inbox',a,{items:[{...it,title:'가상 POP 교체 (수량 변경)',due:'2026-12-17'}]});assert.deepEqual(b.changed,['toptalk:9001']);
[,L]=await get('/api/am/notices',a);let x=L.notices.find(n=>n.id===n1.id);assert.equal(x.title,'가상 POP 교체 (수량 변경)');assert.equal(x.due,'2026-12-17');assert.equal(x.source.changes.length,1);assert.equal(x.status,'inbox');
// 4) 보류 → 수신함 그대로(매장 비노출), 해제
[s]=await post('/api/am/notices/flag',a,{id:n1.id,hold:true});assert.equal(s,200);[,L]=await get('/api/am/notices',a);assert.ok(L.notices.find(n=>n.id===n1.id).hold);
[s]=await post('/api/am/notices/flag',a,{id:n1.id,hold:false});[,L]=await get('/api/am/notices',a);assert.ok(!L.notices.find(n=>n.id===n1.id).hold);
[s]=await post('/api/am/notices/flag',hub,{id:n1.id,hold:true});assert.equal(s,403,'허브는 보류 불가');
// 5) 대상 매장 없이 보관 가능(수신함 정리)
const n2=L.notices.find(n=>n.source?.key==='toptalk:9002');[s,b]=await post('/api/am/notices',a,{...n2,archived:true});assert.equal(s,200,JSON.stringify(b));
// 6) 게시: 대상 S만, 중요도 유지 → S에 보임, O에는 안 보임
x=L.notices.find(n=>n.id===n1.id);[s,b]=await post('/api/am/notices',a,{id:x.id,type:'ack',title:x.title,body:x.body,link:x.link,due:x.due,targets:[S],importance:'high',publish:true});assert.equal(s,200,JSON.stringify(b));
[,H]=await get('/api/notices',sc);const hn=H.notices.find(n=>n.id===n1.id);assert.ok(hn);assert.equal(hn.importance,'high');
let [,HO]=await get('/api/notices',oc);assert.ok(!HO.notices.some(n=>n.id===n1.id),'대상 외 매장 비노출');
[s]=await post('/api/notices/mark',oc,{id:n1.id,done:true});assert.ok(s>=400,'대상 외 매장 완료 불가 '+s);
// 7) 게시 후 원문 변경 → 매장 내용은 그대로, AM에 변경 표시
[s,b]=await post('/api/am/notices/inbox',a,{items:[{...it,title:'가상 POP 교체 (3차 변경)',due:'2026-12-18'}]});assert.deepEqual(b.changed,['toptalk:9001']);
[,H]=await get('/api/notices',sc);assert.equal(H.notices.find(n=>n.id===n1.id).title,'가상 POP 교체 (수량 변경)','게시 내용 자동 변경 금지');
[,L]=await get('/api/am/notices',a);x=L.notices.find(n=>n.id===n1.id);assert.equal(x.source.unseen,true);assert.equal(x.source.title,'가상 POP 교체 (3차 변경)');
[s]=await post('/api/am/notices/flag',a,{id:n1.id,seen:true});[,L]=await get('/api/am/notices',a);assert.ok(!L.notices.find(n=>n.id===n1.id).source.unseen);
[s,b]=await post('/api/am/notices/inbox',a,{items:[{...it,title:'가상 POP 교체 (3차 변경)',due:'2026-12-18'}]});assert.deepEqual(b.skipped,['toptalk:9001'],'같은 변경은 다시 표시 안 함');
[s]=await post('/api/am/notices/flag',a,{id:n1.id,hold:true});assert.equal(s,409,'게시된 공지는 보류 불가');
// 7-b) 원문 제목(origTitle): 업무 제목·요약 표현만 바뀌면 변경 아님, 원문 제목이 바뀌면 변경. 원문 제목 없이 받았던 글을 새 형식으로 다시 보내도 변경 아님
[s,b]=await post('/api/am/notices/inbox',a,{items:[{key:'toptalk:9003',title:'POP 교체 후 사진 제출 (12/18 제출 마감)',origTitle:'[VMD] 12월 POP 교체 안내',body:'실행 사항\nPOP 교체',type:'ack',due:'2026-12-18',postedAt:'2026-12-14 11:00'}]});assert.deepEqual(b.added,['toptalk:9003']);
[s,b]=await post('/api/am/notices/inbox',a,{items:[{key:'toptalk:9003',title:'12월 POP 교체 · 사진 제출 (12/18 제출 마감)',origTitle:'[VMD] 12월 POP 교체 안내',body:'다른 표현의 요약',type:'ack',due:'2026-12-18',postedAt:'2026-12-14 11:00'}]});assert.deepEqual(b.skipped,['toptalk:9003'],'표현만 다르면 중복');
[s,b]=await post('/api/am/notices/inbox',a,{items:[{key:'toptalk:9003',title:'x',origTitle:'[VMD] 12월 POP 교체 안내 (수정)',body:'x',type:'ack',due:'2026-12-18',postedAt:'2026-12-14 11:00'}]});assert.deepEqual(b.changed,['toptalk:9003'],'원문 제목 변경');
[s,b]=await post('/api/am/notices/inbox',a,{items:[{key:'toptalk:9002',title:'새 형식 제목',origTitle:'가상 공유 원문',body:'요약',postedAt:'2026-12-14 11:00'}]});assert.deepEqual(b.skipped,['toptalk:9002'],'예전 글 새 형식 재전송은 변경 아님');
// 8) 매장 완료 → AM 현황 반영
[s]=await post('/api/notices/mark',sc,{id:n1.id,done:true});assert.equal(s,200);[,L]=await get('/api/am/notices',a);assert.ok(L.marks.some(m=>m.id===n1.id&&m.code===S&&m.done));
console.log('PASS notice-flow: 수집 기록(0건·실패·신규), 변경 감지(수신함 갱신·게시 공지 표시만·재표시 없음), 보류, 대상 없이 보관, 게시 전 비노출, 대상 외 비노출·완료 불가, 완료 반영, 중요도, 원문 제목 기준 변경 판단');
