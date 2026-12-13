// 알림 기준 점검: 시계를 바꿔가며 같은 위젯 저장소로 갱신 → 알림 횟수 확인
import {createRequire} from 'node:module';const {chromium}=createRequire(import.meta.url)('playwright');
const API='http://localhost:8790',UIU='http://localhost:8791',dev=p=>fetch(API+'/__dev/'+p).then(r=>r.json());
const kst=d=>new Date(Date.now()+9*3600e3+d*86400e3).toISOString().slice(0,10);const today=kst(0);
const b=await chromium.launch();let storage;const out=[];let fail=0;
async function run(at,label,expect){const ctx=await b.newContext(storage?{storageState:storage}:{});const p=await ctx.newPage();await p.addInitScript(()=>{window.__n=[];addEventListener('c10-notify',e=>window.__n.push(e.detail.title+' | '+e.detail.body));});
 await p.goto(UIU+'/?server='+encodeURIComponent(API)+'&now='+encodeURIComponent(at));await p.waitForTimeout(900);if(label==='register'){await p.click('.pill');await p.fill('#code',(await dev('pair?code=TST001')).pair);await p.click('.btn-primary');await p.waitForTimeout(900);}
 const n=await p.evaluate(()=>window.__n);storage=await ctx.storageState();await ctx.close();const ok=expect(n);if(!ok)fail++;out.push((ok?'OK  ':'FAIL')+' '+label+' → '+(n.length?n.join(' // '):'(알림 없음)'));}
const T=(d,h)=>kst(d)+'T'+h+':00+09:00';
await dev('scenario?name=empty');
await run(T(0,'09:00'),'register',n=>n.length===0);
await dev('scenario?name=today'); // 오늘 마감 1 + D-3 1 (새 업무 2)
await run(T(0,'09:35'),'오전 갱신: 새 업무 2 + 오늘 마감(오전조)',n=>n.length===1&&/오늘 마감 1/.test(n[0])&&/새 업무 2/.test(n[0]));
await run(T(0,'12:35'),'오전 다시 갱신: 중복 없음',n=>n.length===0);
await run(T(0,'16:05'),'오후조: 오늘 마감 1회',n=>n.length===1&&/오늘 마감/.test(n[0])&&!/새 업무/.test(n[0]));
await run(T(0,'19:35'),'오후 다시: 중복 없음',n=>n.length===0);
await run(T(1,'09:35'),'다음날: 기한 초과 1회',n=>n.length===1&&/기한 초과/.test(n[0]));
await run(T(1,'12:35'),'같은 날 다시: 없음',n=>n.length===0);
await run(T(2,'09:35'),'D-1(재고 실사 마감 전일) 1회 + 기한 초과 1회',n=>n.length===1&&/기한 초과/.test(n[0])&&/내일 마감/.test(n[0]));
// 중요 변경 재알림
{const am=(await dev('am-cookie')).cookie;const list=await (await fetch(API+'/api/am/notices',{headers:{Cookie:am}})).json();const x=list.notices.find(n=>n.title.startsWith('재고 실사'));await fetch(API+'/api/am/notices',{method:'POST',headers:{Cookie:am,'Content-Type':'application/json',Origin:API},body:JSON.stringify({...x,body:'점검표 4장으로 변경',change:'major',recheck:['TST001'],note:'3장→4장'})});}
await run(T(2,'12:35'),'중요 변경: 재알림 1회',n=>n.length===1&&/변경/.test(n[0]));
await run(T(2,'16:05'),'변경 후 다시: 변경 알림 없음',n=>!n.some(x=>/변경/.test(x)));
// 공유는 알림 없음
await dev('scenario?name=new');await run(T(3,'09:35'),'공유 공지: 알림 없음(실행 업무 1건만)',n=>n.length===1&&!/영업시간/.test(n[0]));
await b.close();console.log(out.join('\n'));process.exit(fail?1:0);
