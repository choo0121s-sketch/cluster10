// 상태별 화면 캡처 + 동작 점검 (로컬 시험 서버가 켜져 있어야 함)
import {createRequire} from 'node:module';const {chromium}=createRequire(import.meta.url)('playwright');import {mkdir} from 'node:fs/promises';
const OUT=process.argv[2]||'/tmp/widget-shots',API='http://localhost:8790',UIU='http://localhost:8791';await mkdir(OUT,{recursive:true});
const dev=p=>fetch(API+'/__dev/'+p).then(r=>r.json());
const browser=await chromium.launch();const issues=[];const log=[];
async function page(storage,{w=1440,h=900,dpr=2,toast=false}={}){const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr,locale:'ko-KR',timezoneId:'Asia/Seoul',...(storage?{storageState:storage}:{})});const p=await ctx.newPage();
 p.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.type()+': '+m.text());});p.on('pageerror',e=>issues.push('pageerror: '+e.message));p.on('requestfailed',r=>{if(!r.url().includes('/widget/api/'))issues.push('failed: '+r.url());});
 await p.goto(UIU+'/dev/desktop.html?server='+encodeURIComponent(API)+'&hold=1'+(toast?'':'&toast=0'));const f=()=>p.frameLocator('#w');await p.waitForTimeout(700);return {ctx,p,f};}
const frame=p=>p.frames().find(x=>x.url().includes('server='))&&p.frames().find(x=>x!==p.mainFrame());
async function shot(p,name,{full=false}={}){await p.waitForTimeout(450);if(full)await p.screenshot({path:OUT+'/'+name+'.png'});else{const b=await p.locator('#w').boundingBox();const pad=16;await p.screenshot({path:OUT+'/'+name+'.png',clip:{x:Math.max(0,b.x-pad),y:Math.max(0,b.y-pad),width:Math.min(1440,b.width+pad*2),height:b.height+pad*2}});}log.push(name);}
const W=p=>frame(p);
async function state(p){return W(p).evaluate(()=>C10W.status());}
async function expand(p){await W(p).click('.pill');await p.waitForTimeout(350);}
async function collapse(p){await W(p).click('[data-act=collapse]');await p.waitForTimeout(350);}
async function checkOverflow(p,label){const r=await W(p).evaluate(()=>{const out=[];for(const el of document.querySelectorAll('.panel *, .pill *')){if(el.scrollWidth>el.clientWidth+1&&getComputedStyle(el).overflowX==='visible'&&!['svg','path','circle'].includes(el.tagName.toLowerCase()))out.push(el.className||el.tagName);const fs=parseFloat(getComputedStyle(el).fontSize);if(el.childNodes.length&&[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&fs<12)out.push('font<12: '+el.className+' '+fs);}return out;});if(r.length)issues.push(label+': '+[...new Set(r)].join(', '));}

// 1) 미등록 → 등록
await dev('net?down=0');await dev('scenario?name=mixed');
let {ctx,p}=await page();
await shot(p,'01-unregistered-collapsed');await expand(p);await shot(p,'02-register');
await W(p).fill('#code','123456');await W(p).click('.btn-primary');await p.waitForTimeout(600);await shot(p,'03-register-wrong-code');
const pair=(await dev('pair?code=TST001')).pair;await W(p).fill('#code',pair);await W(p).click('.btn-primary');await p.waitForTimeout(900);await shot(p,'04-registered-welcome');
const storeA=await ctx.storageState();
// 같은 코드 재사용 → 다른 PC에서 실패
{const o=await page();await expand(o.p);await W(o.p).fill('#code',pair);await W(o.p).click('.btn-primary');await o.p.waitForTimeout(600);const msg=await W(o.p).textContent('#reg-err');if(!/맞지 않거나|이미/.test(msg||''))issues.push('재사용 코드가 거부되지 않음');await shot(o.p,'05-register-reused-code');await o.ctx.close();}
// B점 등록
const pairB=(await dev('pair?code=TST002')).pair;const ob=await page();await expand(ob.p);await W(ob.p).fill('#code',pairB);await W(ob.p).click('.btn-primary');await ob.p.waitForTimeout(900);const storeB=await ob.ctx.storageState();
// 2) 혼합 목록(A점) — 펼침 전체 화면
await collapse(p);await shot(p,'10-mixed-collapsed');await shot(p,'10-mixed-desktop-collapsed',{full:true});await expand(p);await shot(p,'11-mixed-expanded');await shot(p,'11-mixed-desktop-expanded',{full:true});
const titlesA=await W(p).$$eval('.card h3',els=>els.map(e=>e.textContent));if(titlesA.some(t=>t.startsWith('B점만')))issues.push('A점 위젯에 B점 전용 공지가 보임');if(titlesA.some(t=>t.includes('취소될')))issues.push('취소 공지가 보임');
await checkOverflow(p,'mixed');
// 완료 저장 → 성공
await W(p).click('.card:has(h3:text("재고 실사 사전 점검표 제출")) .btn-done');await p.waitForTimeout(900);await shot(p,'12-after-complete');
// 저장 실패(인터넷 끊김) → 완료로 표시하지 않음
await dev('net?down=1');await W(p).click('.card:has(h3:text("연말 VMD 사진 탑톡 업로드")) .btn-done');await p.waitForTimeout(900);await shot(p,'13-save-failed');
const stillOpen=await W(p).locator('.card:has(h3:text("연말 VMD 사진 탑톡 업로드")) .btn-done').count();if(!stillOpen)issues.push('저장 실패인데 완료로 표시됨');
await dev('net?down=0');
// 변경 전 화면의 완료 버튼(409)
{const am=(await dev('am-cookie')).cookie;const list=await (await fetch(API+'/api/am/notices',{headers:{Cookie:am}})).json();const n=list.notices.find(x=>x.title==='연말 VMD 사진 탑톡 업로드');await fetch(API+'/api/am/notices',{method:'POST',headers:{Cookie:am,'Content-Type':'application/json',Origin:API},body:JSON.stringify({...n,body:'사진 2장 → 3장(정면·측면·후면)',change:'major',recheck:['TST001','TST002','TST003'],note:'사진 2장 → 3장'})});
 await W(p).click('.card:has(h3:text("연말 VMD 사진 탑톡 업로드")) .btn-done');await p.waitForTimeout(1000);await shot(p,'14-changed-409');const m=await W(p).locator('.card-msg.warn').count();if(!m)issues.push('409 안내가 보이지 않음');}
// 설정
await W(p).click('[data-act=settings]');await shot(p,'15-settings');await W(p).click('[data-act=back]');
await ctx.close();
// 3) 상태별 접힘·펼침
async function scene(name,file,prep){await dev('net?down=0');await dev('scenario?name='+name);const o=await page(storeA);await o.p.waitForTimeout(900);if(prep)await prep(o.p);const st=await state(o.p);await shot(o.p,file+'-collapsed');await expand(o.p);await shot(o.p,file+'-expanded');await checkOverflow(o.p,file);log.push(file+' state='+st);return o;}
let o=await scene('new','20-new');await o.ctx.close();
o=await scene('today','21-today');await o.ctx.close();
o=await scene('pending','22-pending',async p=>{await expand(p);await collapse(p);});await o.ctx.close();
o=await scene('overdue','23-overdue');await o.ctx.close();
o=await scene('done','24-alldone',async p=>{await expand(p);await collapse(p);});await o.ctx.close();
o=await scene('empty','25-empty');await o.ctx.close();
o=await scene('recheck','26-recheck');await o.ctx.close();
// 연결 오류(이전에 받은 내용은 흐리게, 완료 버튼 잠금)
o=await scene('mixed','27-error',async p=>{await dev('net?down=1');await W(p).evaluate(()=>C10W.refresh('manual'));await p.waitForTimeout(800);});await o.ctx.close();await dev('net?down=0');
// 갱신 지연(예정 갱신 누락: 절전 등)
o=await scene('pending','28-stale',async p=>{await expand(p);await collapse(p);await W(p).evaluate(()=>{C10W.S.lastOk=Date.now()-6*3600e3;C10W.render();});});await o.ctx.close();
// 새 공지 윈도우 알림(가상 토스트) — 캐시된 목록 이후 새 공지 도착
{await dev('scenario?name=pending');const q=await page(storeA,{toast:true});await q.p.waitForTimeout(900);await dev('scenario?name=new');await W(q.p).evaluate(()=>C10W.refresh('slot'));await q.p.waitForTimeout(900);await shot(q.p,'29-new-toast-desktop',{full:true});await q.ctx.close();}
// 4) 매장 분리: B점 위젯
{await dev('scenario?name=mixed');const q=await page(storeB);await q.p.waitForTimeout(900);await expand(q.p);await shot(q.p,'30-storeB-expanded');const t=await W(q.p).$$eval('.card h3',els=>els.map(e=>e.textContent));if(!t.some(x=>x.startsWith('B점만')))issues.push('B점 전용 공지가 B점에 안 보임');await q.ctx.close();}
// 5) 연결 해제 → 차단
{await dev('revoke?code=TST001');const q=await page(storeA);await q.p.waitForTimeout(1200);await shot(q.p,'31-revoked-collapsed');await expand(q.p);await shot(q.p,'32-revoked-expanded');if(await state(q.p)!=='revoked')issues.push('연결 해제 후 차단 안 됨');await q.ctx.close();}
// 6) 긴 매장명(TST003) + 윈도우 배율
{const pc=(await dev('pair?code=TST003')).pair;await dev('scenario?name=mixed');const q=await page();await expand(q.p);await W(q.p).fill('#code',pc);await W(q.p).click('.btn-primary');await q.p.waitForTimeout(900);await collapse(q.p);await shot(q.p,'40-longname-collapsed');await expand(q.p);await shot(q.p,'41-longname-expanded');await checkOverflow(q.p,'longname');const st=await q.ctx.storageState();await q.ctx.close();
 for(const [w,h,dpr,n] of [[1366,768,1.25,'42-laptop-1366x768-125pct'],[1920,1080,1.5,'43-fullhd-150pct']]){const r=await page(st,{w,h,dpr});await r.p.waitForTimeout(900);await expand(r.p);await r.p.screenshot({path:OUT+'/'+n+'.png'});await r.ctx.close();}}
await browser.close();
console.log(JSON.stringify({shots:log,issues:[...new Set(issues)]},null,1));
