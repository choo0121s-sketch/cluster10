import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
await import('../src/domain.js');
const storage=new Map(),main={innerHTML:''};
const ctx=vm.createContext({ClusterDomain,setTimeout:()=>0,fetch:async()=>({ok:true,status:200,json:async()=>({daily:[],months:[]})}),document:{addEventListener:()=>{},body:{dataset:{portal:'sales'}},querySelector:s=>s==='#app'?main:null},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
const core=await readFile(new URL('../src/app-core.js',import.meta.url),'utf8');
const imports=await readFile(new URL('../src/app-imports.js',import.meta.url),'utf8')+'\n'+(await Promise.all(['app-hub.js','app-board.js','app-fpos.js'].map(f=>readFile(new URL('../src/'+f,import.meta.url),'utf8')))).join('\n');
vm.runInContext(core+'\n'+imports+'\nglobalThis.qa={A,navigation,myStoreView,entryDrawerHTML,priorView,analysisView,setupView,dashboard,shell,rememberStore,setMyStore,myStore,yesterday};})();',ctx);
const {qa}=ctx;const D=ClusterDomain;qa.A.user={role:'hub',userId:'HUB'};qa.A.stores=structuredClone(D.roster);
// 내 매장이 기본 화면이고 메뉴 첫 번째
assert.equal(qa.A.page,'mystore');
let nav=qa.navigation();
assert.ok(nav.indexOf('내 매장')<nav.indexOf('통합 현황'));
assert.ok(nav.indexOf('통합 현황')<nav.indexOf('공지보드'));assert.doesNotMatch(nav,/매장별 실적/);
assert.doesNotMatch(nav,/본사 공식 실적|일일 입력|FPOS/);
assert.match(nav,/<details class="nav-group nav-fold"><summary>월초 관리<\/summary>/);
assert.ok(!nav.includes('월 목표 등록')&&nav.includes('전년 실적 등록'),'월 목표 등록 메뉴는 내 매장 하단으로 이동');
// 매장 미선택이면 선택 화면, 입력 폼 없음
let view=qa.myStoreView();
assert.doesNotMatch(view,/id="daily-form"/);assert.match(view,/매장을 선택해 주세요/);
assert.equal((view.match(/data-act="choose-store"/g)||[]).length,11);
// 선택 후: 입력 + 누계가 한 화면, 날짜 기본값 전일
qa.setMyStore('MBL019');assert.equal(storage.get('cluster10-input-store'),'MBL019');
const y=qa.yesterday();qa.A.month=y.slice(0,7);
qa.A.daily=[{code:'MBL019',date:y,manualActual:1000000,units:50,transactions:20,target:900000,prior:800000,version:1}];
view=qa.myStoreView();qa.A.entry={tab:'form'};let form=qa.entryDrawerHTML();
assert.doesNotMatch(view,/id="daily-form"/,'입력 폼은 메인 화면이 아니라 등록 패널에 있음');assert.match(view,/data-act="entry-open"/);assert.match(view,/판매현황 엑셀 불러오기/);assert.match(view,/여러 날 일괄 등록/);
for(const field of ['manualActual','units','transactions','kids'])assert.match(form,new RegExp('name="'+field+'"'));
assert.match(form,new RegExp('id="input-date" type="date" max="'+D.today()+'" value="'+y+'"'));
assert.match(view,/<h2>\d+월 일별 실적|일별 실적<\/h2>/);assert.match(view,/주별 요약 · 월간 누계/);assert.match(view,/월말 예상 착지/);
const wd='일월화수목금토'[new Date(y+'T00:00:00Z').getUTCDay()];
assert.match(view,new RegExp((+y.slice(5,7))+'월 누계 ?<span>'+y.slice(5,7)+'\\.'+y.slice(8)+'\\('+wd+'\\)까지'));assert.doesNotMatch(view,/data-act="set-date" data-date="[^"]+">(전일|오늘)</);assert.doesNotMatch(view,/일평균 필요/);assert.match(view,/class="task-board line wait"[\s\S]*?업무를 불러오는 중입니다/,'공지 불러오는 중 상태');assert.match(view,/남은 기간 필요 목표비/,'잔여기간 필요 목표비는 목표 산출 근거로 이동');assert.doesNotMatch(view,/metric[^>]*><div class="label">잔여기간 필요 목표비/);assert.doesNotMatch(view,/MY STORE|의지|금일 ACTION/);
assert.doesNotMatch(view,/입점객|visitors|일일 매출 입력|당일 매출/);
assert.doesNotMatch(form,/입점객|visitors/);assert.doesNotMatch(form.match(/<input name="kids"[^>]+>/)[0],/required/);
assert.match(form,/<fieldset class="entry-fields" disabled>/,'입력된 날은 잠금');assert.match(form,/실적 수정하기/);qa.A.unlocked=qa.myStore()+'|'+y;form=qa.entryDrawerHTML();assert.doesNotMatch(form,/entry-fields" disabled/);assert.match(form,/업스퀘어 울산 · \d+월 \d+일\(.\) 저장/);qa.A.unlocked=null;
assert.match(form,/키즈 미운영 매장은 비워 두세요/);
// 저장된 값이 없는 다른 매장으로 바꾸면 이전 매장 값이 남지 않음
qa.setMyStore('MCM029');view=qa.myStoreView();assert.match(view,/월 목표 등록 \(월 1회\) · NC 덕천점/);assert.match(view,/id="upload-store" value="MCM029"/);assert.match(view,/class="drop-zone" data-drop="fpos"/);assert.doesNotMatch(view,/<select id="upload-store"/);form=qa.entryDrawerHTML();assert.match(form,/NC 덕천점/);assert.doesNotMatch(form,/value="1000000"/);
assert.equal(qa.A.dailyContext.code,'MCM029');
qa.shell(view);assert.match(main.innerHTML,/href="\/"/);assert.doesNotMatch(main.innerHTML,/인재육성|AM 업무수첩/);assert.match(main.innerHTML,/store-chip/);
// 분석: 전년 동월 안내 문구 제거
const analysis=qa.analysisView();assert.doesNotMatch(analysis,/입점객|구매율|전년 동월 전체 실적이 없어/);
// 통합 현황: 허브에서는 본사 공식 비교 없음, 기준일 열
qa.A.official=[{type:'inventory',start:'2026-11-23',end:'2026-11-29',rows:[],company:{week:{}}}];
const dash=qa.dashboard();assert.doesNotMatch(dash,/본사 공식 실적/);assert.match(dash,/기준일/);assert.match(dash,/data-act="dash-preset" data-preset="custom"/);assert.match(dash,/id="channel-filter"/);
// 월초 관리
qa.A.months=[{code:'MBL019',month:qa.A.month,targetTotal:1,priorSameWeekdayTotal:1}];
const setup=qa.setupView();
assert.match(setup,/월 목표 등록 \(월 1회\)/);
assert.ok(setup.indexOf('월별 등록 현황')<setup.indexOf('판매리포트 파일 등록'));
assert.match(setup,/<details class="panel setup-import"><summary>/);
assert.match(setup,/class="drop-zone" data-drop="fpos"/);assert.doesNotMatch(setup,/class="upload-box"/);
assert.match(qa.priorView(),/준비 중/);assert.doesNotMatch(qa.priorView(),/<form|<input/);
qa.A.page='prior';assert.match(qa.navigation(),/<details class="nav-group nav-fold" open>/);
console.log('PASS UI: 내 매장 first, one-time remembered store picker, input + cumulative on one screen, previous-day default, basis date with weekday, HQ official tab removed from hub, monthly setup rename + prior-year placeholder, optional kids, no visitor fields.');
