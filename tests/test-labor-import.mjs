// 본사 가용인건비·MWS 읽기와 자동 검사(가짜 파일)
import assert from 'node:assert/strict';import {D,L,I,X,workbook,hqFile,team,part} from './labor-fixture.mjs';
const stores=D.roster.map(s=>({code:s.code,name:s.name})),A='MCL034',base={code:A,name:'울산 이마트 울산점',month:'2026-12',budget:20000000,rate:.15,target:150000000,staff:team(),ar:part()};
const read=(list,month='2026-12',o={})=>I.mws(X,workbook(list,o),{month,stores}),ids=r=>[...r.checks].map(c=>c.id);
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
// 1. 정상 파일: 열려 있던 시트와 상관없이 고른 달을 찾고, 집계만 돌려준다
let r=read([base],'2026-12',{active:3});assert.deepEqual(ids(r),[]);assert.equal(r.code,A);assert.equal(r.by,'code');assert.equal(r.sheet,'12월');n+=4;
ok(Math.abs(L.sum(r.plan.cost)-r.plan.plan)<1&&Math.abs(r.plan.rowTotal-r.plan.plan)<1,'C10=합계');assert.deepEqual({...r.plan.staff},{own:3,contract:2,ar:2,arActive:2});n++;
L.cleanPlan(r.plan,'2026-12');ok(!JSON.stringify(r).includes('가짜'),'이름 없음');ok(!/2024-03-04|"pay"|join|leave(?!")/.test(JSON.stringify(r.plan)),'입퇴사일 없음');
// 2. 매장명만 있을 때(코드 칸이 제목 그대로), 띄어쓰기·지역 차이
for(const [nm,code] of [['이마트울산','MCL034'],['롯데백화점 울산','MCL052'],['부산 롯데 동래점','MBM021'],['NC덕천','MCM029'],['롯데마트 화명','MCM035'],['울산 원예농협','MCL047'],['신세계센텀점','MCM018'],['북울산','MBL024'],['업스퀘어울산점','MBL019'],['이마트해운대점','MBM030'],['NC해운대점','MCM020']]){r=read([{...base,code:'',name:nm}]);assert.equal(r.code,code,nm);assert.deepEqual(ids(r),['nameonly'],nm);n++;}
r=read([{...base,code:'',name:'해운대'}]);ok(ids(r).includes('store')&&!r.code,'애매한 이름은 정하지 않음');
r=read([{...base,code:'MBM016',name:'부산 경성대점'}]);ok(ids(r).includes('notours')&&!r.code,'담당 아님');
r=read([{...base,name:'롯데 동래'}]);ok(ids(r).includes('storename'),'코드·이름 불일치');
// 3. 연월: 다른 해, 없는 달, 짧은 달·윤년
r=read([{...base,month:'2026-12',year:'2026'}],'2027-12');ok(ids(r).includes('month')&&/2027년/.test(r.checks.find(c=>c.id==='month').why),'연도 다름 안내');
for(const m of ['2027-02','2028-02','2027-01','2026-11']){r=read([{...base,month:m}],m);assert.deepEqual(ids(r),[],m);assert.equal(r.plan.cost.length,D.days(m));n++;}
r=read([{...base,ends:'2026-12-30'}]);ok(ids(r).includes('days'),'월 마감일 오류');
// 4. 수식 오류·결과 누락은 0으로 바꾸지 않고 등록을 막는다
r=read([{...base,error:[5,6]}]);ok(ids(r).includes('cells')&&!r.plan&&/P27/.test(r.checks.find(c=>c.id==='cells').why),'오류 칸 위치');
r=read([{...base,empty:[1]}]);ok(ids(r).includes('cells')&&!r.plan,'빈 칸');
// 5. 근무표: 퇴사 뒤 근무 → 월 계획 ≠ 일별 합계, 원인 자동 설명
r=read([{...base,staff:[...team(),{role:'스태프',pay:2600000,leave:'2026-12-13',over:true}]}]);let d=r.checks.find(c=>c.id==='diff');ok(d&&d.b>d.a&&d.rest===0&&d.explain[0].id==='postleave'&&d.explain[0].rows[0]===12,'퇴사 뒤 근무');ok(r.checks.find(c=>c.id==='postleave').where[0].n===18);
r=read([{...base,staff:[...team(),{role:'파트너',pay:2700000,blank:[21,22,23,24,25,26,27,28,29,30]}]}]);d=r.checks.find(c=>c.id==='diff');ok(d.b<d.a&&d.explain[0].id==='blank'&&r.checks.find(c=>c.id==='blank').where[0].n===10,'계획 누락');
r=read([{...base,staff:[...team(),{role:'파트너',pay:2700000,join:'2026-12-10',early:true}]}]);ok(ids(r).includes('prejoin'),'입사 전 근무');
r=read([{...base,staff:[...team(),{role:'파트너',pay:2700000,join:'2026-12-10'}]}]);assert.deepEqual(ids(r),[]);n++;
// 정기휴무(모두 빈 날)와 개인휴무는 누락이 아니다
r=read([{...base,shut:[9,23]}]);ok(!ids(r).includes('blank'),'매장 휴무는 누락 아님');
r=read([{...base,ar:[{hours:{3:14,4:5}},{hours:{}},{hours:{5:'오전'}}]}]);ok(r.checks.find(c=>c.id==='arhours').n===2&&r.checks.find(c=>c.id==='arnone').n===1,'AR 시간');
r=read([{...base,staff:[...team(),{role:'스태프',pay:2600000,mark:{3:'미정'}}]}]);ok(ids(r).includes('mark'),'모르는 표시');
r=read([{...base,p22:1}]);ok(ids(r).includes('daysum'),'합계 칸이 옛 계산');
// 6. 화면 기준 대조
r=read([base]);let j=L.judge(r,{budget:{budget:20000000.4,rate:.15},hubTarget:150000000});assert.equal(j.level,'ok');n++;
j=L.judge(r,{budget:{budget:21000000,rate:.16},hubTarget:140000000});assert.deepEqual([...j.checks].map(c=>c.id),['budget','rate','target']);assert.equal(j.level,'note');n++;
j=L.judge(r,{});assert.deepEqual([...j.checks].map(c=>c.id),['nobudget','notarget']);n++;
j=L.judge(r,{budget:{budget:2e7,rate:.15},hubTarget:15e7,current:{...r.plan}});assert.deepEqual([...j.checks].map(c=>c.id),['same']);assert.equal(j.level,'ok');n++;
// 7. 본사 파일: 열 이동, 연월 추정, 누락·중복·빈 값·오류
const rows=D.roster.map((s,i)=>({code:s.code,name:s.name,budget:20000000+i*1000000.5,rate:.15+i/1000}));
let h=I.hq(X,hqFile(rows),{stores,name:'27년 1월 직영매장 가용인건비.xlsx'});ok(h.rows.every(x=>x.ok)&&h.fileMonth==='2027-01'&&h.month===''&&h.total===31,'정상');assert.equal(h.rows[3].budget,23000001.5);n++;
h=I.hq(X,hqFile(rows,{shift:3,name:'2027년 1월 가용인건비'}),{stores});ok(h.rows.every(x=>x.ok)&&h.month==='2027-01','열이 옮겨져도 제목으로');
h=I.hq(X,hqFile([...rows.slice(1).map((x,i)=>i===0?{...x,budget:null}:i===1?{...x,rate:15.2}:x),rows[5]]),{stores});const bad=Object.fromEntries(h.rows.map(x=>[x.code,x]));ok(!bad.MBL019.ok&&/없습니다/.test(bad.MBL019.issues[0]),'누락 매장');ok(!bad.MCL034.ok&&bad.MCL034.budget===null,'빈 값은 0이 아님');ok(/단위/.test(bad.MBL024.issues[0]),'비율 단위');ok(/2번/.test(bad.MBM021.issues[0]),'중복');
assert.throws(()=>I.hq(X,workbook([base]),{stores}),/찾지 못했습니다/);assert.throws(()=>I.mws(X,hqFile(rows),{month:'2026-12',stores}),/MWS/);assert.throws(()=>I.mws(X,new Uint8Array([1,2,3]),{month:'2026-12',stores}));n+=3;
// ── 2차 ── 등급: 매출 목표 합계 차이·명단만 있는 직원은 안내, 근무는 있는데 0원은 판단 보류, 원 단위 차이는 오류 아님
const lv=r=>L.levelOf([...r.checks]);r=read([{...base,sales:Array(31).fill(1000000)}]);assert.deepEqual(ids(r),['salesum']);ok(lv(r)==='note','매출 합계 차이');
r=read([{...base,staff:[...team(),{role:'파트너',pay:0}]}]);ok(ids(r).includes('zeropay')&&lv(r)==='hold','0원 급여');
r=read([{...base,staff:[...team(),{role:'파트너',pay:2000000,leave:'2026-11-30'}]}]);assert.deepEqual(ids(r),['idle']);ok(lv(r)==='note','퇴사한 직원이 명단에만 있음');
const sum0=L.sum(read([base]).plan.cost);r=read([{...base,c10:sum0+40}]);assert.deepEqual(ids(r),[]);r=read([{...base,c10:sum0+500}]);ok(ids(r).includes('diff')&&lv(r)==='hold','설명되지 않는 차이');
r=read([{...base,staff:[...team(),{role:'스태프',pay:2600000,leave:'2026-12-13',over:true}]}]);ok(lv(r)==='hold'&&r.plan,'퇴사 뒤 근무는 등록 가능·판단 보류');r=read([{...base,error:[5]}]);ok(lv(r)==='stop','수식 오류는 등록 불가');n+=3;
console.log('PASS labor-import '+n);
