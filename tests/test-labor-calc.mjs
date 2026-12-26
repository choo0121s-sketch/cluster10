// 인건비 계산식 ①~⑩, 변경 반영 규칙, 수요일 점검 계산
import assert from 'node:assert/strict';import '../src/domain.js';import '../src/labor.js';
const D=ClusterDomain,L=ClusterLabor;let n=0;const eq=(a,b,m)=>{assert.ok(Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),(m||'')+' '+a+' ≠ '+b);n++;},is=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
const month='2026-12',days=31,rows=(last,o={})=>D.dates(month).map((date,i)=>({date,target:5000000,prior:4800000,...(i<last&&!(o.gap||[]).includes(i+1)&&!(o.shut||[]).includes(i+1)?{manualActual:o.sale??4400000}:{}),...((o.shut||[]).includes(i+1)?{closed:true,target:o.shutTarget??0}:{})}));
const plan=(v=700000,o={})=>({id:o.id||'p1',target:155000000,budget:23000000,rate:.15,plan:v*days,rowTotal:v*days,cost:Array(days).fill(v),hours:Array(days).fill(40),avail:null,work:Array(days).fill(5),staff:{own:3,contract:2,ar:1,arActive:1},...o});
const budget={budget:23000000,rate:.15},lastOf=r=>r.filter(x=>D.finite(D.actual(x))||x.closed).at(-1)?.date||'2026-12-10',go=(r,o={})=>L.calc({month,ref:lastOf(r),m:D.monthly(r,month,'2026-12-31'),budget,initial:plan(),current:plan(),...o});
let c=go(rows(10));
eq(c.cost,7000000,'① 1일~기준일 계획 합');eq(c.cumRate,7000000/(44000000/1.1),'②');eq(c.plan,21700000,'③');eq(c.forecast,155000000*.88,'착지');eq(c.expRate,21700000/(136400000/1.1),'④');eq(c.fit,136400000/1.1*.15,'⑤');eq(c.room,c.fit-c.plan,'⑥');eq(c.budgetRoom,1300000,'⑦');eq(c.need,21700000/.15*1.1,'⑧');eq(c.more,c.need-c.forecast,'⑨');eq(c.diff,c.expRate-.15,'⑩');is(L.direction(c),'over');
eq(c.need/1.1*.15,c.plan,'필요 월매출에서 적정=예상');ok0(c.room<0===c.diff>0);function ok0(x){assert.ok(x);n++;}
// 보류: 매출 없음·0원·미입력일·자료 미등록
c=go(rows(0));is([c.cost,c.cumRate,c.expRate,c.hold],[null,null,null,'nosales']);c=go(rows(3,{sale:0}));is([c.cumRate,c.expRate,c.fit],[null,null,0]);is(L.direction(c),'hold');
c=go(rows(10,{gap:[4]}));is([c.cumRate,c.hold,c.provisional],[null,'missing',true]);ok0(c.expRate>0);c=go(rows(10),{budget:null});is([c.hold,c.rate,c.diff,c.budgetRoom],['nobudget',null,null,null]);c=go(rows(10),{current:null,initial:null});is([c.hold,c.plan,c.cost],['noplan',null,null]);
// 정기휴무일 인건비는 포함, 누계 기준일은 매출과 같다
c=go(rows(10,{shut:[9]}));eq(c.cost,7000000);eq(c.sales,9*4400000);is(c.hold,'');c=go(rows(10,{shut:[10]}));is([c.latest,c.basis,c.hold],['2026-12-09','2026-12-10','']);eq(c.cost,7000000,'끝날이 휴무면 그날 인건비도 포함');
// 말일·윤년
c=go(rows(31));eq(c.cost,c.plan);eq(c.cumRate,c.expRate);is([c.closed,c.closeGap],[true,0]);const f=D.dates('2028-02').map(date=>({date,target:100,prior:1,manualActual:100}));is(f.length,29);eq(L.calc({month:'2028-02',ref:'2028-02-29',m:D.monthly(f,'2028-02','2028-02-29'),budget,initial:null,current:{cost:Array(29).fill(1)}}).cost,29);
// 클러스터: 합계를 다시 나눈다. 비교할 수 없는 매장은 빼고 이유를 남긴다
const a={code:'A',c:go(rows(10))},b={code:'B',c:go(rows(10,{sale:9000000}),{current:plan(500000)})},z={code:'Z',c:go(rows(10),{budget:null})},k=L.cluster([a,b,z]);
eq(k.cumRate,(7000000+5000000)/((44000000+90000000)/1.1));eq(k.expRate,(a.c.plan+b.c.plan)/((a.c.forecast+b.c.forecast)/1.1));ok0(Math.abs(k.expRate-(a.c.expRate+b.c.expRate)/2)>1e-4);is([k.n,k.total,k.over],[2,3,1]);is(k.excluded,[{code:'Z',why:'본사 기준 미등록'}]);eq(k.avail,46000000);is([k.availN,k.availAll],[2,46000000]);eq(k.room,a.c.room+b.c.room);
// 변경 반영: 적용일 전은 기존 금액 그대로, 이후만 새 계획. 하루가 두 번 더해지지 않는다
const nx=plan(900000,{id:'p2',hours:Array(days).fill(48)}),m=L.merge(plan(),nx,'2026-12-16');eq(L.sum(m.cost),15*700000+16*900000);is(m.cost.length,31);const q=L.compare(plan(),nx,'2026-12-16','2026-12-20');eq(q.after,L.sum(m.cost));eq(q.file,900000*31);is([q.past.length,q.first,q.elapsed],[15,'2026-12-01',true]);eq(q.pastDiff,15*200000);eq(L.sum(L.merge(plan(),nx,'2026-12-16',true).cost),900000*31);eq(q.before+q.days.reduce((s,d)=>s+d.diff,0),q.after);eq(L.sum(L.merge(plan(),nx,'2026-12-01').cost),900000*31);
// 저장 허용 항목
const {id,...clean}=plan();is(L.cleanPlan(clean,month).cost.length,31);for(const bad of [{...clean,name:'홍길동'},{...clean,people:[]},{...clean,staff:{own:1,names:['a']}},{...clean,cost:Array(30).fill(1)},{...clean,cost:Array(31).fill(0)},{...clean,cost:[...Array(30).fill(1),NaN]},{...clean,plan:-1},null,[]]){assert.throws(()=>L.cleanPlan(bad,month));n++;}
is(L.cleanChecks([{id:'blank',n:2,where:[{row:3,who:'점장'}],why:'이름'},{id:'nope'},{id:'blank'}]),[{id:'blank',n:2}]);
// 수요일 점검: 화요일까지 마감, 당시 계획·본사 기준, 늦은 입력, 전달 말일
is(L.wednesdays('2026-12-26',3),['2026-12-23','2026-12-16','2026-12-09']);is(L.wednesdays('2026-12-23',1),['2026-12-23']);
const P=(v,at,seq,kind='change')=>({id:'p'+seq,seq,kind,decidedAt:at,data:plan(v)}),B=[{budget:23000000,rate:.15,createdAt:'2026-12-01T01:00:00Z'}],plans=[P(700000,'2026-12-01T01:00:00Z',1,'initial'),P(900000,'2026-12-10T01:00:00Z',2)];
is(L.check({wed:'2026-12-16',rows:rows(14),plans,budgets:B}).wait,'sales');let r=L.check({wed:'2026-12-16',rows:rows(20),plans,budgets:B}).record;is([r.basis,r.seq,r.month],['2026-12-15',2,month]);eq(r.sales,15*4400000);eq(r.cost,15*900000);
r=L.check({wed:'2026-12-09',rows:rows(20),plans,budgets:B}).record;is([r.basis,r.seq],['2026-12-08',1]);eq(r.cost,8*700000);eq(r.forecast,155000000*.88);is(r.late,undefined);
r=L.check({wed:'2026-12-02',rows:rows(20),plans:[P(700000,'2026-12-04T01:00:00Z',1,'initial')],budgets:B}).record;is(r.late,true);is(L.check({wed:'2026-12-02',rows:rows(20),plans:[P(1,'2026-12-10T01:00:00Z',1,'initial')],budgets:B}).wait,'plan');
is(L.check({wed:'2026-12-16',rows:rows(14,{shut:[]}).map(x=>x.date==='2026-12-15'?{...x,closed:true,target:0}:x),plans,budgets:B}).record.basis,'2026-12-15');
// ── 2차 ── 기준일: 이번 달은 어제까지, 지난달은 말일까지, 아직 시작하지 않은 달은 확인할 날 없음
is([L.refOf(month,'2026-12-26'),L.refOf(month,'2026-12-01'),L.refOf(month,'2027-01-01'),L.refOf('2027-01','2027-01-01'),L.refOf('2027-01','2027-01-02'),L.refOf('2027-01','2026-12-31')],['2026-12-25','','2026-12-31','','2027-01-01','']);
// 마지막 영업일 누락: 누계는 확인된 날까지 보여주되 잠정, 판단 보류. 입력하면 바로 풀린다
c=go(rows(24),{ref:'2026-12-25'});is([c.basis,c.missing,c.gaps,c.hold,L.direction(c)],['2026-12-24',1,['2026-12-25'],'missing','hold']);eq(c.cost,24*700000);eq(c.cumRate,24*700000/(24*4400000/1.1));is(L.holdText(c,'missing',true),'매출 1일 미입력(12.25)');c=go(rows(25),{ref:'2026-12-25'});is([c.missing,L.direction(c)],[0,'over']);
c=go(rows(24,{shut:[25]}),{ref:'2026-12-25'});is([c.basis,c.hold],['2026-12-25','']);eq(c.cost,25*700000,'어제가 정기휴무');c=go(rows(30),{ref:'2026-12-31'});is(c.gaps,['2026-12-31']);
// 0원 입력은 미입력이 아니다. 하루 0원은 계산에 들어가고, 전부 0원이면 비율을 내지 않는다
c=go(rows(10).map(x=>x.date==='2026-12-05'?{...x,manualActual:0}:x));is([c.missing,c.hold],[0,'']);eq(c.sales,9*4400000);is(go(rows(3,{sale:0})).hold,'zero');
// 12월 → 1월: 1일 아침에는 새 달 매출이 없어 보류, 지난달은 말일까지 다 있어야 확정
const jan=D.dates('2027-01').map((date,i)=>({date,target:5e6,prior:4.8e6,...(i<1?{manualActual:4.4e6}:{})})),jc=(r,today)=>L.calc({month:'2027-01',m:D.monthly(r,'2027-01',today),budget,initial:plan(),current:plan(),ref:L.refOf('2027-01',today)});is(jc(jan.map(x=>({...x,manualActual:undefined})),'2027-01-01').hold,'nosales');is([jc(jan,'2027-01-02').hold,jc(jan,'2027-01-02').basis],['','2027-01-01']);
// 판단 보류 계획: 금액은 보이고 판단·합산에서는 빠진다
const held={code:'H',c:go(rows(10),{current:{...plan(),checks:[{id:'diff'},{id:'postleave',n:2}]}})};is([held.c.hold,L.direction(held.c),held.c.expRate===a.c.expRate,held.c.mws.length],['mws','hold',true,2]);is(L.cluster([a,b,held]).expRate,L.cluster([a,b]).expRate);is(L.cluster([a,b,held]).excluded,[{code:'H',why:'MWS 확인 필요'}]);is([L.cluster([held]).expRate,L.cluster([held]).n],[null,0]);is(go(rows(10),{current:{...plan(),checks:[{id:'arnone',n:1},{id:'rate'}]}}).hold,'');
is(['store','diff','daysum','blank','prejoin','postleave','arhours','zeropay','arnone','salesum'].map(x=>L.CHECKS[x][0]),['stop','hold','hold','hold','hold','hold','hold','hold','note','note']);
// 같은 근무인데 MWS가 하루 금액만 다시 나눈 경우: 지난 누계는 그대로, 월 합계는 새 MWS와 같다. 다시 적용해도 더 늘지 않는다
const same=plan(730000,{id:'p3'}),mc=L.merge(plan(),same,'2026-12-16'),qc=L.compare(plan(),same,'2026-12-16','2026-12-20');eq(L.sum(mc.cost,0,15),15*700000);eq(L.sum(mc.cost),31*730000);is(qc.past,[]);eq(qc.shift,15*30000);eq(qc.after,qc.file);eq(L.sum(L.merge(mc,same,'2026-12-16').cost),31*730000);
// 중도 퇴사·신규 채용: 적용일 전 누계가 바뀌지 않는다
const leave=plan(),lv={...leave,cost:leave.cost.map((v,i)=>i<18?v:v-90000),hours:leave.hours.map((v,i)=>i<18?v:v-8)},ql=L.compare(leave,lv,'2026-12-19');is([ql.past.length,ql.shift,ql.first],[0,0,'2026-12-19']);eq(ql.after,leave.plan-13*90000);const mg=L.merge(leave,lv,'2026-12-19');eq(go(rows(18),{current:mg}).cumRate,go(rows(18)).cumRate);eq(go(rows(18),{current:mg}).planDiff,-13*90000);
// 이전 계획의 오류 금액이 지난 날짜에 남으면 새 버전에도 표시가 남는다
is(L.nextChecks([],{meta:{checks:[{id:'postleave',n:1}]}},q,false),[{id:'pastold'}]);is(L.nextChecks([],{meta:{checks:[{id:'postleave',n:1}]}},q,true),[]);is(L.nextChecks([{id:'arnone'}],{meta:{checks:[]}},q,false),[{id:'arnone'}]);
// 보류 계획의 수요일 기록에는 보류 표시가 남는다
is(L.check({wed:'2026-12-09',rows:rows(20),plans:[{...plans[0],checks:[{id:'diff'}]}],budgets:B}).record.hold,'mws');
// ── 최종 보완 ── 휴무일 목표가 남으면 예상 착지가 커져 판단이 뒤집힌다: 같은 실적·같은 인건비로 초과 ↔ 이내
const flip={budget:{budget:23000000,rate:.1},initial:plan(397548),current:plan(397548)},clean0=go(rows(10,{shut:[9]}),flip),dirty=go(rows(10,{shut:[9],shutTarget:5000000}),flip);
is([clean0.hold,L.direction(clean0)],['','over']);is([clean0.sales,clean0.cost],[dirty.sales,dirty.cost]);ok0(clean0.expRate>.1&&dirty.expRate<.1);eq(dirty.forecast/clean0.forecast,31/30,'휴무일 목표만큼만 커짐');is([dirty.hold,L.direction(dirty),dirty.provisional],['shut','hold',true]);is(L.holdText(dirty,'shut',true),'정기휴무일 1일에 매출 목표가 남아 있음(12.09)');
is(L.cluster([{code:'A',c:clean0},{code:'S',c:dirty}]).excluded,[{code:'S',why:'휴무일 목표 확인'}]);eq(L.cluster([{code:'A',c:clean0},{code:'S',c:dirty}]).expRate,clean0.expRate);
is(go(rows(10,{shut:[20],shutTarget:5000000}),{...flip,ref:'2026-12-10'}).hold,'shut','앞으로 올 휴무일도');is(go(rows(10,{shut:[9]}).map(x=>x.closed?{...x,target:0,prior:0,closed:undefined,closedHint:true}:x),flip).hold,'','원본이 빈칸인 휴무일');is(go(rows(10,{shut:[9],shutTarget:5000000}).map(x=>x.date==='2026-12-09'?{...x,manualActual:0}:x),flip).hold,'','0원을 입력하면 영업일로 계산');
// 월 마감 뒤 예상 착지 = 실제 월 매출. 휴무일 목표가 있으면 어긋나고 판단하지 않는다
c=go(rows(31,{shut:[9,23]}));is([c.closed,c.closeGap,c.hold],[true,0,'']);eq(c.forecast,c.sales);c=go(rows(31,{shut:[9],shutTarget:5000000}));eq(c.closeGap,30*4400000/30);is(c.hold,'shut');c=go(rows(30,{shut:[31]}));is([c.closed,c.closeGap],[true,0],'말일이 휴무');is(go(rows(30),{ref:'2026-12-31'}).closed,false);
c=L.calc({month,ref:'2026-12-31',m:{...D.monthly(rows(31),month,'2026-12-31'),forecast:1.3e8},budget,initial:plan(),current:plan()});is([c.hold,L.direction(c)],['closegap','hold']);
// 수요일 기록은 휴무일 목표를 바로잡을 때까지 기다린다
is(L.check({wed:'2026-12-16',rows:rows(20,{shut:[9],shutTarget:5000000}),plans,budgets:B}).wait,'calc');ok0(L.check({wed:'2026-12-16',rows:rows(20,{shut:[9]}),plans,budgets:B}).record);
console.log('PASS labor-calc '+n);
