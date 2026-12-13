// AM 웹 화면 점검(가상 데이터): 위젯 연결 관리, 공지 현황(재확인·취소), 공지 수정(중요 변경) — 4개 화면 크기
import {createRequire} from 'node:module';import {mkdir} from 'node:fs/promises';const {chromium}=createRequire(import.meta.url)('playwright');
const OUT=process.argv[2]||'/tmp/am-shots',API='http://localhost:8790';await mkdir(OUT,{recursive:true});
await fetch(API+'/__dev/scenario?name=mixed');await fetch(API+'/__dev/pair?code=TST002');
const b=await chromium.launch(),issues=[];
for(const [w,h,n] of [[1440,900,'pc'],[820,1180,'tab-p'],[1180,820,'tab-l'],[390,844,'mobile']]){
 const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale:'ko-KR',timezoneId:'Asia/Seoul'});const p=await ctx.newPage();
 p.on('pageerror',e=>issues.push(n+' pageerror '+e.message));p.on('console',m=>{if(m.type()==='error')issues.push(n+' console '+m.text());});
 await p.goto(API+'/am');await p.fill('input[name=password]','qa-am-fake');await p.press('input[name=password]','Enter');await p.waitForLoadState('networkidle');
 const hs=async()=>{const o=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);if(o)issues.push(n+' 가로 스크롤');};
 await p.goto(API+'/am#settings');await p.waitForTimeout(1500);const panel=p.locator('section.panel:has(h2:text("매장 알림 위젯"))');await panel.scrollIntoViewIfNeeded();await panel.screenshot({path:OUT+'/am-widget-panel-'+n+'.png'});await hs();
 if(n==='pc'){await panel.locator('[data-act=wg-pair]').first().click();await p.waitForTimeout(700);await p.locator('#modal').screenshot({path:OUT+'/am-widget-code-pc.png'});await p.click('#modal [data-act=close]');}
 await p.goto(API+'/am#weeks');await p.waitForTimeout(800);const tab=p.locator('[data-act=wtab][data-v=share]').first();if(await tab.count())await tab.click();await p.waitForTimeout(800);
 const t=p.locator('section.panel:has(h2:text("공지 목록"))');if(await t.count()){await p.locator('[data-act=notice-toggle-archived]').first().click().catch(()=>{});await p.waitForTimeout(500);await t.scrollIntoViewIfNeeded();await t.screenshot({path:OUT+'/am-notice-status-'+n+'.png'});}else issues.push(n+' 공지 목록 없음');await hs();
 if(n==='pc'||n==='mobile'){const row=p.locator('tr:has-text("X-mas 행사 POP 교체") [data-act=notice-edit]');await row.first().click();await p.waitForTimeout(600);await p.check('input[name=change][value=major]');await p.waitForTimeout(200);await p.locator('#modal').screenshot({path:OUT+'/am-notice-major-'+n+'.png'});
  if(n==='pc'){await p.click('#modal [data-act=notice-cancel]');await p.waitForTimeout(300);await p.locator('#modal .modal-foot').screenshot({path:OUT+'/am-notice-cancel-ask-pc.png'});}
  await p.click('#modal [data-act=close]').catch(()=>{});}
 await ctx.close();}
await b.close();console.log(JSON.stringify(issues,null,1));
