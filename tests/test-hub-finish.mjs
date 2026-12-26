// 매장 메인 마무리: 전월 동기간 비교, 월별 추이 열, 그래프 글자, 안내 문구
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
let now='2026-12-15T09:00:00+09:00';const Real=Date;
class FakeDate extends Real{constructor(...a){a.length?super(...a):super(now);}static now(){return new Real(now).getTime();}}
globalThis.Date=FakeDate;
await import('../src/domain.js');const D=globalThis.ClusterDomain;
const storage=new Map([['cluster10-input-store','MCL034']]);
const ctx=vm.createContext({ClusterDomain:D,Date:FakeDate,setTimeout:()=>0,fetch:async()=>({ok:true,status:200,json:async()=>({daily:[],months:[]})}),document:{addEventListener:()=>{},body:{dataset:{portal:'sales'}},querySelector:()=>null,getElementById:()=>null},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
const src=(await Promise.all(['core','records','imports','reports','hub','board','fpos'].map(f=>readFile(new URL('../src/app-'+f+'.js',import.meta.url),'utf8')))).join('\n')+'\n'+(await readFile(new URL('../src/app-main.js',import.meta.url),'utf8')).split(/\n(?=(?:async )?function )/)[0];
vm.runInContext(src+'\nglobalThis.qa={A,BV,boardView,boardDays,prevBizDay,navyBoard,monthStats,monthCompare,cmpTable,monthTrend,chart,settingsView};})();',ctx);
const {qa}=ctx,{A,BV}=qa,code='MCL034';A.user={role:'hub',userId:'HUB'};A.stores=structuredClone(D.roster);
// 모든 날 목표 300만·전년 250만, skip은 미입력, closed는 정기휴무(목표·전년 0)
function seed(from,to,last,{closed=[],skip=[],zero=[]}={}){return D.between(from,to).map(date=>({code,date,version:1,target:closed.includes(date)?0:3000000,prior:closed.includes(date)?0:2500000,...(date<=last&&!closed.includes(date)&&!skip.includes(date)?{manualActual:zero.includes(date)?0:2400000,units:zero.includes(date)?0:80,transactions:zero.includes(date)?0:50}:{})}));}
function at(t,month,rows){now=t+'T09:00:00+09:00';A.month=month;A.daily=rows.filter(r=>r.date.startsWith(month));A.cache={rows:new Map(rows.map(r=>[r.code+'|'+r.date,r])),months:new Map(),loaded:new Set(rows.map(r=>r.date.slice(0,7)))};BV.month=BV.mode=BV.week=null;}

const cmp=()=>qa.monthCompare(code,qa.monthStats(code));
const cells=h=>h.split('<tr>').slice(2).map(r=>r.replace(/<\/t[hd]>/g,'|').replace(/<[^>]+>/g,'').split('|').slice(0,4));
// 정상: 12/1~14 ↔ 11/1~14, 하루 휴무가 있어도 영업일 합계로 계산
const nov=o=>seed('2026-11-01','2026-11-30','2026-11-30',o),dec=(last,o)=>seed('2026-12-01','2026-12-31',last,o);
const novBig=nov({closed:['2026-11-11']}).map(r=>r.manualActual?{...r,manualActual:2000000,units:60,transactions:40}:r);
at('2026-12-15','2026-12',[...novBig,...dec('2026-12-14')]);let h=cmp();
assert.match(h,/전월 동기간 비교/);assert.match(h,/12\.01~12\.14 <small>영업 14일/);assert.match(h,/11\.01~11\.14 <small>영업 13일/);
let c=cells(h);assert.deepEqual(c.map(r=>r[0]),['매출','판매수량','구매건수','객수량','객단가']);const by=(c,k)=>c.find(r=>r[0]===k);
assert.deepEqual(c[0].slice(1,3),['33,600,000원','26,000,000원']);assert.match(c[0][3],/\+7,600,000원.*\+29\.2%/);
assert.deepEqual(by(c,'객단가').slice(1,3),['48,000원','50,000원'],'원자료 합계로 계산(일별 평균 아님)');assert.match(by(c,'객단가')[3],/−2,000원.*−4\.0%/);
assert.deepEqual(by(c,'객수량').slice(1,3),['1.60개','1.50개']);assert.deepEqual(by(c,'구매건수').slice(1,3),['700건','520건']);assert.deepEqual(by(c,'판매수량').slice(1,3),['1,120개','780개']);
// 엑셀 등록일은 상품 매출(쇼핑백 제외)로 객단가, 매출은 총매출 그대로 + 혼합 안내
const mixed=dec('2026-12-14').map(r=>r.date==='2026-12-14'?{...r,fpos:{gross:2400000,prodAmt:2390000,prodQty:80,rcptProd:50,ver:'fpos-2'}}:r);
at('2026-12-15','2026-12',[...novBig,...mixed]);h=cmp();c=cells(h);assert.equal(c[0][1],'33,600,000원');assert.equal(by(c,'객단가')[1],D.finite(33590000/700)?Math.round(33590000/700).toLocaleString('ko-KR')+'원':'');assert.match(h,/엑셀 등록일만 쇼핑백/);
// 전월이 짧으면 말일까지 (3/31 ↔ 2/1~2/28)
at('2027-04-01','2027-03',[...seed('2027-02-01','2027-02-28','2027-02-28'),...seed('2027-03-01','2027-03-31','2027-03-31')]);h=cmp();assert.match(h,/03\.01~03\.31/);assert.match(h,/02\.01~02\.28 <small>영업 28일/);
// 연도 변경 (1월 ↔ 지난해 12월)
at('2027-01-06','2027-01',[...dec('2026-12-31'),...seed('2027-01-01','2027-01-31','2027-01-05')]);h=cmp();assert.match(h,/01\.01~01\.05/);assert.match(h,/12\.01~12\.05/);assert.match(h,/0\.0%/);
// 월초 하루만 등록
at('2027-01-02','2027-01',[...dec('2026-12-31'),...seed('2027-01-01','2027-01-31','2027-01-01')]);assert.match(cmp(),/<th scope="col">01\.01 <small>영업 1일/);
// 계산하지 않는 경우와 사유
const none=(re,m)=>{const x=cmp();assert.match(x,re,m);assert.doesNotMatch(x,/nv-cmp"|NaN|Infinity|undefined/,m);};
at('2027-01-01','2027-01',[...dec('2026-12-31'),...seed('2027-01-01','2027-01-31','2026-12-31')]);none(/이번 달 등록된 실적이 없어/,'당월 없음');
at('2026-12-15','2026-12',dec('2026-12-14'));A.cache.loaded.add('2026-11');none(/전월\(11\.01~11\.14\) 실적이 등록되지 않아/,'전월 없음');
at('2026-12-15','2026-12',[...nov({skip:['2026-11-05','2026-11-20']}),...dec('2026-12-14')]);none(/전월 1일\(11\.05\) 실적이 등록되지 않아/,'비교 기간 안의 누락만 센다');
at('2026-12-15','2026-12',[...nov(),...dec('2026-12-14',{skip:['2026-12-13']})]);none(/이번 달 1일\(12\.13\)/,'당월 누락');
at('2026-12-15','2026-12',[...nov(),...dec('2026-12-14')]);A.cache.failed=new Set(['2026-11']);none(/불러오지 못했습니다/,'조회 실패');
// 0원 매출은 실적으로 인정, 0으로 나누지 않음
const zeros=D.between('2026-11-01','2026-11-14');at('2026-12-15','2026-12',[...nov({zero:zeros}),...dec('2026-12-14')]);h=cmp();c=cells(h);assert.equal(c[0][2],'0원');assert.match(c[0][3],/\+33,600,000원/);assert.equal(by(c,'객단가')[2],'—');assert.doesNotMatch(h,/NaN|Infinity/);
// 구매건수만 빠진 날이 있으면 관련 항목만 차이를 계산하지 않음
at('2026-12-15','2026-12',[...nov().map(r=>{if(r.date==='2026-11-03')delete r.transactions;return r;}),...dec('2026-12-14')]);h=cmp();c=cells(h);assert.match(c[0][3],/0원/);assert.equal(by(c,'객단가')[3],'—');assert.equal(by(c,'구매건수')[3],'—');assert.match(h,/구매건수가 빠진 날/);
// 버튼 이름: 어제=전주 동요일, 월 누계=전월 동기간 / 예상 전년비 기준
at('2026-12-15','2026-12',[...nov(),...dec('2026-12-14')]);const nv=()=>qa.navyBoard(code,qa.monthStats(code));
A.kpiTab='day';assert.match(nv(),/전주 동요일 비교/);assert.doesNotMatch(nv(),/전월 동기간 비교/);A.kpiTab='month';assert.match(nv(),/전월 동기간 비교/);assert.doesNotMatch(nv(),/전주 동요일 비교/);
A.months=[{code,month:'2026-12',targetTotal:93000000}];assert.match(nv(),/예상 전년비[\s\S]{0,60}동요일 기준/);A.months=[{code,month:'2026-12',targetTotal:93000000,priorMonth:80000000}];assert.match(nv(),/예상 전년비[\s\S]{0,60}전년 동월 기준/);
// 월별 추이 열 순서
const year=()=>{for(let i=1;i<=12;i++)A.cache.loaded.add('2026-'+String(i).padStart(2,'0'));};year();const t=qa.monthTrend(code);assert.deepEqual([...t.matchAll(/<th[^>]*>([^<]+)<\/th>/g)].map(x=>x[1]),['월','월 목표','누계 목표','누계 실적','누계 달성률','전년비','객단가','객수량','전월 대비 실적']);assert.match(t,/14일까지/);assert.match(t,/마감/);assert.match(t,/data-act="month-open"/);
at('2026-12-15','2026-12',[...nov({zero:zeros}),...dec('2026-12-14')]);year();const t0=qa.monthTrend(code);assert.doesNotMatch(t0,/Infinity|NaN/);assert.match(t0,/전월 매출 0원/);
// 그래프: 만원 축 + 정확한 원 금액, 끊긴 날은 잇지 않음
const g=qa.chart([{date:'2026-12-01',value:2231030},{date:'2026-12-02',value:null},{date:'2026-12-03',value:5809000}],'일별');assert.match(g,/단위 만원/);assert.match(g,/5,809,000원/);assert.equal((g.match(/d="([^"]+)"/)[1].match(/M/g)||[]).length,2);assert.doesNotMatch(g,/<text/);assert.match(qa.chart([{date:'2026-12-01',value:0}],'x'),/0원/);
// 사용 안내 문구
const g2=qa.settingsView().replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');for(const w of ['쇼핑백을 뺀 상품 수량과 상품이 있는 영수증 수','직접 입력은 입력한 값','상품 매출 ÷ 구매건수','판매수량 ÷ 구매건수','상품 매출 ÷ 판매수량','동요일 기준'])assert.ok(g2.includes(w),'사용 안내: '+w);
// KPI 순서는 표와 같게, 주말 색은 날짜 칸만
assert.deepEqual([...nv().match(/nv-kpi[\s\S]*?<\/dl>/)[0].matchAll(/<dt>([^<]+)/g)].map(x=>x[1]),['판매수량','구매건수','객수량','객단가']);assert.deepEqual([...nv().matchAll(/data-kpi="(\w+)"/g)].map(x=>x[1]).slice(0,3),['trans','upt','atv']);
const css=await readFile(new URL('../src/app.css',import.meta.url),'utf8');assert.doesNotMatch(css,/\.bt \.we>\*\{background/);
console.log('PASS 매장 메인 마무리: 전월 동기간 비교(짧은 달·연도 변경·휴무·누락·0원), 버튼 이름, 예상 전년비 기준, 추이 열, 그래프, 안내 문구');
