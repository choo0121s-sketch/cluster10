// 이번 주 일별 실적 한판: 주간 자동 표시, 직전 영업일, 월·연 경계, 미입력·0원·휴무 구분
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
let now='2026-12-15T09:00:00+09:00';const Real=Date;
class FakeDate extends Real{constructor(...a){a.length?super(...a):super(now);}static now(){return new Real(now).getTime();}}
globalThis.Date=FakeDate;
await import('../src/domain.js');const D=globalThis.ClusterDomain;
const storage=new Map([['cluster10-input-store','MCL034']]);
const ctx=vm.createContext({ClusterDomain:D,Date:FakeDate,setTimeout:()=>0,fetch:async()=>({ok:true,status:200,json:async()=>({daily:[],months:[]})}),document:{addEventListener:()=>{},body:{dataset:{portal:'sales'}},querySelector:()=>null,getElementById:()=>null},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
const src=(await Promise.all(['core','imports','hub','board','fpos'].map(f=>readFile(new URL('../src/app-'+f+'.js',import.meta.url),'utf8')))).join('\n');
vm.runInContext(src+'\nglobalThis.qa={A,BV,boardView,boardDays,prevBizDay,dayBoard,weekBoard,navyBoard,monthStats};})();',ctx);
const {qa}=ctx,{A,BV}=qa,code='MCL034';A.user={role:'hub',userId:'HUB'};A.stores=structuredClone(D.roster);
// 모든 날 목표 300만·전년 250만, skip은 미입력, closed는 정기휴무(목표·전년 0)
function seed(from,to,last,{closed=[],skip=[],zero=[]}={}){return D.between(from,to).map(date=>({code,date,version:1,target:closed.includes(date)?0:3000000,prior:closed.includes(date)?0:2500000,...(date<=last&&!closed.includes(date)&&!skip.includes(date)?{manualActual:zero.includes(date)?0:2400000,units:zero.includes(date)?0:80,transactions:zero.includes(date)?0:50}:{})}));}
function at(t,month,rows){now=t+'T09:00:00+09:00';A.month=month;A.daily=rows.filter(r=>r.date.startsWith(month));A.cache={rows:new Map(rows.map(r=>[r.code+'|'+r.date,r])),months:new Map(),loaded:new Set(rows.map(r=>r.date.slice(0,7)))};BV.month=BV.mode=BV.week=null;}
const days=()=>Array.from(qa.boardDays(code,qa.boardView()));
const html=()=>qa.dayBoard(code,qa.monthStats(code),true);
const row=(h,d)=>{const m=h.split('<tr class="b-row').slice(1).find(x=>x.includes(d.slice(5).replace('-','.')+'('));assert.ok(m,d+' 행');return m.split('</tr>')[0];};
// 화요일: 월~일 7일, 오름차순
at('2026-12-15','2026-12',seed('2026-12-01','2026-12-31','2026-12-14'));
assert.deepEqual(days(),D.between('2026-12-14','2026-12-20'));assert.equal(qa.boardView().mode,'week');
let h=html();assert.match(row(h,'2026-12-14'),/ last/);assert.match(row(h,'2026-12-14'),/80\.0%/);assert.match(row(h,'2026-12-15'),/입력 전/);
assert.doesNotMatch(row(h,'2026-12-16'),/입력 전|미입력|b-miss|0\.0%/,'미래는 목표·전년만');assert.match(row(h,'2026-12-16'),/3,000,000/);
// 월요일: 직전 영업일(일)을 한 줄 앞에
at('2026-12-21','2026-12',seed('2026-12-01','2026-12-31','2026-12-20'));
assert.deepEqual(days(),['2026-12-20',...D.between('2026-12-21','2026-12-27')]);
// 일요일이 휴무면 토요일
at('2026-12-21','2026-12',seed('2026-12-01','2026-12-31','2026-12-19',{closed:['2026-12-20']}));assert.equal(days()[0],'2026-12-19');
// 직전 영업일이 미입력이어도 보여 주고 입력할 수 있음
at('2026-12-21','2026-12',seed('2026-12-01','2026-12-31','2026-12-19'));assert.equal(days()[0],'2026-12-20');assert.match(row(html(),'2026-12-20'),/class="b-in" data-act="set-date"/);
// 월·연 경계: 12/28(월)~1/3(일), 월 누계는 해당 월만
const edge=[...seed('2026-12-01','2026-12-31','2026-12-31'),...seed('2027-01-01','2027-01-31','2026-12-31')];
at('2027-01-01','2027-01',edge);assert.deepEqual(days(),D.between('2026-12-28','2027-01-03'));
h=html();assert.match(row(h,'2026-12-31'),/2,400,000/,'지난달 날짜도 실적 표시');assert.equal(qa.monthStats(code).actual||0,0,'1월 누계에 12월 실적을 섞지 않음');
at('2026-12-31','2026-12',edge);assert.deepEqual(days(),D.between('2026-12-28','2027-01-03'));
// 1월 1일이 금요일이 아닌 월초 월요일: 직전 영업일이 지난달
const feb=[...seed('2027-01-01','2027-01-31','2027-01-31'),...seed('2027-02-01','2027-02-28','2027-01-31')];
at('2027-02-01','2027-02',feb);assert.equal(days()[0],'2027-01-31');assert.match(row(html(),'2027-01-31'),/2,400,000/);
// 지난달 조회는 월 전체, 이번 달로 저절로 돌아가지 않음
at('2026-12-15','2026-11',seed('2026-11-01','2026-11-30','2026-11-30'));assert.equal(qa.boardView().mode,'month');assert.equal(days().length,30);assert.equal(A.month,'2026-11');
// 휴무·미입력·실제 0원 구분
at('2026-12-18','2026-12',seed('2026-12-01','2026-12-31','2026-12-17',{closed:['2026-12-15'],skip:['2026-12-16'],zero:['2026-12-17']}));
h=html();assert.match(row(h,'2026-12-15'),/정기휴무/);assert.match(row(h,'2026-12-16'),/미입력/);assert.doesNotMatch(row(h,'2026-12-16'),/>0</);
const z=row(h,'2026-12-17');assert.match(z,/c-actual[^>]*>(<b>)?0</);assert.match(z,/0\.0%/);assert.match(z,/c-upt[^>]*>—/,'0건이면 객수량은 계산하지 않음');
// 주차 이동 후에도 휴무일을 건너뛴 직전 영업일은 이번 주에만 붙음
BV.month='2026-12';BV.mode='week';BV.week='2026-12-07';assert.deepEqual(days(),D.between('2026-12-07','2026-12-13'));
console.log('PASS 주간 한판: 월~일 자동 표시, 직전 영업일(휴무 건너뜀·미입력 표시), 월·연 경계, 지난달 유지, 휴무·미입력·0원 구분');
