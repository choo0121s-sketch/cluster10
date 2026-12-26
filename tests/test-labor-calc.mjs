// 인건비 계산식 ①~⑩, 변경 반영 규칙, 수요일 점검 계산
import assert from 'node:assert/strict';import '../src/domain.js';import '../src/labor.js';
const D=ClusterDomain,L=ClusterLabor;let n=0;const eq=(a,b,m)=>{assert.ok(Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),(m||'')+' '+a+' ≠ '+b);n++;},is=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const month='2026-12',days=31,rows=(last,o={})=>D.dates(month).map((date,i)=>({date,target:5000000,prior:4800000,...(i<last&&!(o.gap||[]).includes(i+1)&&!(o.shut||[]).includes(i+1)?{manualActual:o.sale??4400000}:{}),...((o.shut||[]).includes(i+1)?{closed:true}:{})}));
const plan=(v=700000,o={})=>({id:o.id||'p1',target:155000000,budget:23000000,rate:.15,plan:v*days,rowTotal:v*days,cost:Array(days).fill(v),hours:Array(days).fill(40),avail:null,work:Array(days).fill(5),staff:{own:3,contract:2,ar:1,arActive:1},...o});
const budget={budget:23000000,rate:.15},go=(r,o={})=>L.calc({month,m:D.monthly(r,month,o.asOf||'2026-12-31'),budget,initial:plan(),current:plan(),...o});
let c=go(rows(10));
eq(c.cost,7000000,'① 1일~기준일 계획 합');eq(c.cumRate,7000000/(44000000/1.1),'②');eq(c.plan,21700000,'③');eq(c.forecast,155000000*.88,'착지');eq(c.expRate,21700000/(136400000/1.1),'④');eq(c.fit,136400000/1.1*.15,'⑤');eq(c.room,c.fit-c.plan,'⑥');eq(c.budgetRoom,1300000,'⑦');eq(c.need,21700000/.15*1.1,'⑧');eq(c.more,c.need-c.forecast,'⑨');eq(c.diff,c.expRate-.15,'⑩');is(L.direction(c),'over');
eq(c.need/1.1*.15,c.plan,'필요 월매출에서 적정=예상');ok0(c.room<0===c.diff>0);function ok0(x){assert.ok(x);n++;}
// 보류: 매출 없음·0원·미입력일·자료 미등록
c=go(rows(0));is([c.cost,c.cumRate,c.expRate,c.hold],[null,null,null,'nosales']);c=go(rows(3,{sale:0}));is([c.cumRate,c.expRate,c.fit],[null,null,0]);is(L.direction(c),'hold');
c=go(rows(10,{gap:[4]}));is([c.cumRate,c.hold,c.provisional],[null,'missing',true]);ok0(c.expRate>0);c=go(rows(10),{budget:null});is([c.hold,c.rate,c.diff,c.budgetRoom],['nobudget',null,null,null]);c=go(rows(10),{current:null,initial:null});is([c.hold,c.plan,c.cost],['noplan',null,null]);
// 정기휴무일 인건비는 포함, 누계 기준일은 매출과 같다
c=go(rows(10,{shut:[9]}));eq(c.cost,7000000);eq(c.sales,9*4400000);is(c.hold,'');c=go(rows(10,{shut:[10]}));is(c.latest,'2026-12-09');eq(c.cost,6300000);
// 말일·윤년
c=go(rows(31));eq(c.cost,c.plan);eq(c.cumRate,c.expRate);const f=D.dates('2028-02').map(date=>({date,target:100,prior:1,manualActual:100}));is(f.length,29);eq(L.calc({month:'2028-02',m:D.monthly(f,'2028-02','2028-02-29'),budget,initial:null,current:{cost:Array(29).fill(1)}}).cost,29);
// 클러스터: 합계를 다시 나눈다. 비교할 수 없는 매장은 빼고 이유를 남긴다
const a={code:'A',c:go(rows(10))},b={code:'B',c:go(rows(10,{sale:9000000}),{current:plan(500000)})},z={code:'Z',c:go(rows(10),{budget:null})},k=L.cluster([a,b,z]);
eq(k.cumRate,(7000000+5000000)/((44000000+90000000)/1.1));eq(k.expRate,(a.c.plan+b.c.plan)/((a.c.forecast+b.c.forecast)/1.1));ok0(Math.abs(k.expRate-(a.c.expRate+b.c.expRate)/2)>1e-4);is([k.expN,k.total],[2,3]);is(k.excluded,[{code:'Z',why:'본사 가용인건비 미등록'}]);eq(k.room,a.c.room+b.c.room);
// 변경 반영: 적용일 전은 기존 금액 그대로, 이후만 새 계획. 하루가 두 번 더해지지 않는다
const nx=plan(900000,{id:'p2'}),m=L.merge(plan(),nx,'2026-12-16');eq(L.sum(m.cost),15*700000+16*900000);is(m.cost.length,31);const q=L.compare(plan(),nx,'2026-12-16','2026-12-20');eq(q.after,L.sum(m.cost));eq(q.file,900000*31);is([q.past.length,q.first,q.elapsed],[15,'2026-12-01',true]);eq(q.pastDiff,15*200000);eq(L.sum(L.merge(plan(),nx,'2026-12-16',true).cost),900000*31);eq(q.before+q.days.reduce((s,d)=>s+d.diff,0),q.after);eq(L.sum(L.merge(plan(),nx,'2026-12-01').cost),900000*31);
// 저장 허용 항목
const {id,...clean}=plan();is(L.cleanPlan(clean,month).cost.length,31);for(const bad of [{...clean,name:'홍길동'},{...clean,people:[]},{...clean,staff:{own:1,names:['a']}},{...clean,cost:Array(30).fill(1)},{...clean,cost:Array(31).fill(0)},{...clean,cost:[...Array(30).fill(1),NaN]},{...clean,plan:-1},null,[]]){assert.throws(()=>L.cleanPlan(bad,month));n++;}
is(L.cleanChecks([{id:'blank',n:2,where:[{row:3,who:'점장'}],why:'이름'},{id:'nope'},{id:'blank'}]),[{id:'blank',n:2}]);
// 수요일 점검: 화요일까지 마감, 당시 계획·본사 기준, 늦은 입력, 전달 말일
is(L.wednesdays('2026-12-26',3),['2026-12-23','2026-12-16','2026-12-09']);is(L.wednesdays('2026-12-23',1),['2026-12-23']);
const P=(v,at,seq,kind='change')=>({id:'p'+seq,seq,kind,decidedAt:at,data:plan(v)}),B=[{budget:23000000,rate:.15,createdAt:'2026-12-01T01:00:00Z'}],plans=[P(700000,'2026-12-01T01:00:00Z',1,'initial'),P(900000,'2026-12-10T01:00:00Z',2)];
is(L.check({wed:'2026-12-16',rows:rows(14),plans,budgets:B}).wait,'sales');let r=L.check({wed:'2026-12-16',rows:rows(20),plans,budgets:B}).record;is([r.basis,r.seq,r.month],['2026-12-15',2,month]);eq(r.sales,15*4400000);eq(r.cost,15*900000);
r=L.check({wed:'2026-12-09',rows:rows(20),plans,budgets:B}).record;is([r.basis,r.seq],['2026-12-08',1]);eq(r.cost,8*700000);eq(r.forecast,155000000*.88);is(r.late,undefined);
r=L.check({wed:'2026-12-02',rows:rows(20),plans:[P(700000,'2026-12-04T01:00:00Z',1,'initial')],budgets:B}).record;is(r.late,true);is(L.check({wed:'2026-12-02',rows:rows(20),plans:[P(1,'2026-12-10T01:00:00Z',1,'initial')],budgets:B}).wait,'plan');
is(L.check({wed:'2026-12-16',rows:rows(14,{shut:[]}).map(x=>x.date==='2026-12-15'?{...x,closed:true}:x),plans,budgets:B}).record.basis,'2026-12-14');
console.log('PASS labor-calc '+n);
