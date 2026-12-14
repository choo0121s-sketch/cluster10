import assert from 'node:assert/strict';await import('../src/domain.js');const D=globalThis.ClusterDomain;
// 주차 진행 상태(KST). 월요일 시작: 1주 12/1(화)~6, 2주 12/7~13, 3주 12/14~20, 4주 12/21~27
const m='2026-12',mk=(fill)=>D.dates(m).map(date=>{const d=+date.slice(8),closed=d===9;return {date,target:closed?0:100,prior:closed?0:90,closedHint:closed,...(fill(d)&&!closed?{manualActual:d===5?0:110,units:3,transactions:2}:{})};});
const st=(rows,asOf)=>D.weeks(m,rows,asOf,1).map(w=>D.weekState(w,asOf).key+(D.weekState(w,asOf).missing?':'+D.weekState(w,asOf).missing:''));
// 12/14(월) 아침: 지난주 전일(13일) 빈칸만 → 전일 입력 전, 이번 주 첫날(오늘 입력 전) → 진행 중(미입력 아님)
let r=mk(d=>d<=12);assert.deepEqual(st(r,'2026-12-14').slice(0,4),['done','wait:1','run','plan']);
// 전일까지 모두 입력 → 마감 / 진행 중
r=mk(d=>d<=13);assert.deepEqual(st(r,'2026-12-14').slice(0,4),['done','done','run','plan']);
// 이번 주 중간 빈칸(전일보다 앞선 날) → 미입력
r=mk(d=>d<=13||d===16);assert.deepEqual(st(r,'2026-12-19').slice(2,3),['miss:4']);
// 전일만 빈칸 → 진행 중 유지
r=mk(d=>d<=17);assert.deepEqual(st(r,'2026-12-19').slice(2,3),['run:1']);
// 지난주에 앞선 빈칸 → 미입력, 휴무(9일)는 빈칸이 아니다, 0원 입력(5일)은 입력한 날
r=mk(d=>d!==3&&d<=14);assert.deepEqual(st(r,'2026-12-16').slice(0,3),['miss:1','done','run:1']);
assert.equal(D.weekState(D.weeks(m,mk(()=>false),'2026-11-30',1)[0],'2026-11-30').key,'plan');
console.log('PASS week-state: 첫날 진행 중, 전일 빈칸 유예(전일 입력 전), 앞선 빈칸 미입력, 마감, 예정, 휴무 제외, 0원 입력 인정');
