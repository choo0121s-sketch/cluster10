import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {harness} from './helpers.mjs';
// 탑톡 자동 수집 → 본사 공지 수신함: AM만, 글번호 중복 막기, 매장·허브에 안 보임, 게시 후 매장에 보임, 수정해도 source 유지
const h=await harness(worker);
const am=await h.login('AM',h.initial);await h.post('/auth/password',{cookie:am,data:{current:h.initial,next:'0121'}});const a=await h.login('AM','0121');
await h.post('/api/am/hub-password',{cookie:a,data:{next:'10'}});const hub=await h.login('HUB','10');
const post=async(p,cookie,data)=>{const r=await h.post(p,{cookie,data});return [r.status,await r.json().catch(()=>null)];};
const items=[{key:'toptalk:1817',title:'[MKT] 12월 3주차 벽장 POP',body:'12/14 정오까지 신청',link:'https://toptalk.ssts.co.kr/boards/post/1817',postedAt:'2026-12-11 17:21',type:'ack',due:'2026-12-14'},{key:'toptalk:561@261210',title:'인건비 공유',postedAt:'2026-12-10T09:00'}];
let [s,b]=await post('/api/am/notices/inbox',hub,{items});assert.equal(s,403,'허브 계정은 수신함 넣기 불가');
[s,b]=await post('/api/am/notices/inbox',a,{items});assert.equal(s,200);assert.deepEqual(b.added,['toptalk:1817','toptalk:561@261210']);
[s,b]=await post('/api/am/notices/inbox',a,{items:[...items,{key:'toptalk:1818',title:'새 글',postedAt:'2026-12-12 13:55'}]});assert.deepEqual(b.added,['toptalk:1818']);assert.equal(b.skipped.length,2,'같은 글번호는 다시 넣지 않음');
[s,b]=await post('/api/am/notices/inbox',a,{items:[{key:'toptalk:561@261212',title:'인건비 공유(업데이트)'}]});assert.deepEqual(b.added,['toptalk:561@261212'],'상시글 업데이트는 새로 들어감');
[s]=await post('/api/am/notices/inbox',a,{items:[{key:'bad key!',title:'x'}]});assert.equal(s,400);
[s]=await post('/api/am/notices/inbox',a,{items:[{key:'toptalk:9',title:'x',link:'javascript:alert(1)'}]});assert.equal(s,400);
[s]=await post('/api/am/notices/inbox',a,{items:[{key:'toptalk:9',title:'x',postedAt:'어제'}]});assert.equal(s,400);
[s]=await post('/api/am/notices/inbox',a,{items:Array.from({length:31},(_,i)=>({key:'k'+i,title:'x'}))});assert.equal(s,400);
const list=async()=>(await (await h.call('/api/am/notices',{cookie:a})).json()).notices;
let ns=await list();const n=ns.find(x=>x.source?.key==='toptalk:1817');assert.equal(n.status,'inbox');assert.equal(n.source.postedAt,'2026-12-11T17:21');assert.equal(n.due,'2026-12-14');assert.equal(n.targets.length,0);
assert.equal(ns.filter(x=>x.status==='inbox').length,4);
// 게시: 대상 매장 지정 → active, source 유지
[s]=await post('/api/am/notices',a,{id:n.id,type:'ack',title:n.title,body:n.body,link:n.link,due:n.due,targets:['MCL034'],publish:true});assert.equal(s,200);
ns=await list();const p=ns.find(x=>x.id===n.id);assert.equal(p.status,'active');assert.equal(p.source?.key,'toptalk:1817','게시 후에도 탑톡 글번호 유지');
[s,b]=await post('/api/am/notices/inbox',a,{items:[items[0]]});assert.deepEqual(b.added,[],'게시된 글도 다시 안 들어감');
const audit=h.sql.prepare("SELECT count(*) c FROM cluster_audit WHERE action='notice-inbox'").get().c;assert.ok(audit>=3);
console.log('test-inbox ok');
// --- 매장 화면 자동 정리: 완료 3일 뒤 / 공유 7일 뒤 숨김, AM 목록엔 유지 ---
{const S='MCL034';const pr=(await (await h.post('/api/am/widget/pair',{cookie:a,data:{code:S}})).json()).pair;const reg=await h.post('/api/notices/register',{cookie:hub,data:{code:pr}});const ck=hub+'; '+(reg.headers.get('set-cookie')||'').split(';')[0];
 const mk=async d=>(await (await h.post('/api/am/notices',{cookie:a,data:{targets:[S],publish:true,...d}})).json()).id;
 const ack=await mk({type:'ack',title:'완료 정리 시험'}),sh=await mk({type:'share',title:'공유 정리 시험'});
 const ids=async()=>(await (await h.call('/api/notices?code='+S,{cookie:ck})).json()).notices.map(n=>n.id);
 let r=await h.post('/api/notices/mark',{cookie:ck,data:{id:ack,done:true}});assert.equal(r.status,200,'mark '+r.status);
 assert.ok((await ids()).includes(ack),'완료 직후엔 보임');assert.ok((await ids()).includes(sh));
 const old=new Date(Date.now()-4*864e5).toISOString();for(const row of h.sql.prepare('SELECT notice_id,code,data FROM cluster_notice_marks WHERE notice_id=?').all(ack)){const x=JSON.parse(row.data);x.at=old;h.sql.prepare('UPDATE cluster_notice_marks SET data=? WHERE notice_id=? AND code=?').run(JSON.stringify(x),row.notice_id,row.code);}
 assert.ok(!(await ids()).includes(ack),'완료 3일 지나면 매장 화면에서 숨김');
 const d=JSON.parse(h.sql.prepare('SELECT data FROM cluster_notices WHERE id=?').get(sh).data);assert.ok(d.publishedAt,'게시 시각 저장');d.publishedAt=new Date(Date.now()-6*864e5).toISOString();h.sql.prepare('UPDATE cluster_notices SET data=? WHERE id=?').run(JSON.stringify(d),sh);assert.ok((await ids()).includes(sh),'공유 6일은 보임');
 d.publishedAt=new Date(Date.now()-8*864e5).toISOString();h.sql.prepare('UPDATE cluster_notices SET data=? WHERE id=?').run(JSON.stringify(d),sh);assert.ok(!(await ids()).includes(sh),'공유 7일 지나면 숨김');
 const amIds=(await (await h.call('/api/am/notices',{cookie:a})).json()).notices.map(n=>n.id);assert.ok(amIds.includes(ack)&&amIds.includes(sh),'AM 목록엔 그대로');
 console.log('auto-hide ok');}
