import assert from 'node:assert/strict';await import('../src/domain.js');const D=globalThis.ClusterDomain;
// 2026-12-15 통합 요청서 1: 미입력 = 월초(주 시작)~전일 영업일 빈칸 전부(전일 1회 포함, 시각 기준 없음). 휴무 제외, 0원 입력은 완료.
// 주차(월요일 시작): 1주 12/1(화)~6, 2주 12/7~13, 3주 12/14~20, 4주 12/21~27
const m='2026-12',mk=(fill,closedDay=9)=>D.dates(m).map(date=>{const d=+date.slice(8),closed=d===closedDay;return {date,target:closed?0:100,prior:closed?0:90,closedHint:closed,...(fill(d)&&!closed?{manualActual:d===5?0:110,units:3,transactions:2}:{})};});
const st=(rows,asOf)=>D.weeks(m,rows,asOf,1).map(w=>D.weekState(w,asOf).key+(D.weekState(w,asOf).missing?':'+D.weekState(w,asOf).missing:''));
// 12/14(월): 지난주 전일(13일) 빈칸 → 미입력 1일(전일 포함). 이번 주 첫날(오늘) → 진행 중
let r=mk(d=>d<=12);assert.deepEqual(st(r,'2026-12-14').slice(0,4),['done','miss:1','run','plan']);
r=mk(d=>d<=13);assert.deepEqual(st(r,'2026-12-14').slice(0,4),['done','done','run','plan']);
// 12/7~13 이마트 울산점: 9일 정기휴무, 6영업일 모두 입력 → 6/6영업일 · 휴무 1일
{const w=D.weeks(m,r,'2026-12-14',1)[1],s=D.weekState(w,'2026-12-14');assert.deepEqual([s.key,s.entered,s.open,s.closed],['done',6,6,1]);}
r=mk(d=>d<=13||d===16);assert.deepEqual(st(r,'2026-12-19').slice(2,3),['miss:4']);
r=mk(d=>d<=17);assert.deepEqual(st(r,'2026-12-19').slice(2,3),['miss:1']);
r=mk(d=>d!==3&&d<=14);assert.deepEqual(st(r,'2026-12-16').slice(0,3),['miss:1','done','miss:1']);
assert.equal(D.weekState(D.weeks(m,mk(()=>false),'2026-11-30',1)[0],'2026-11-30').key,'plan');
// 월 누계 미입력(D.monthMissing): 표·상세·AM 알림 공통
const mm=(rows,asOf)=>D.monthMissing(rows,m,asOf);
assert.equal(mm(mk(()=>false),'2026-12-01').count,0);                      // 월초 당일: 대상 없음
assert.deepEqual(mm(mk(d=>d<=13),'2026-12-15').dates,['2026-12-14']);      // 전일만 누락 → 1일
assert.deepEqual(mm(mk(d=>d!==10&&d<=14),'2026-12-15').dates,['2026-12-10']); // 중간 하루 누락
assert.equal(mm(mk(d=>d<=14),'2026-12-15').count,0);                       // 5일 0원 입력은 완료
assert.equal(mm(mk(()=>false,0),'2026-12-15').count,14);                    // 휴무 없음, 전일 포함 14일 전부 누락 → 14
assert.equal(mm(mk(()=>false),'2026-12-15').count,13);                     // 9일 휴무 제외 → 13
{const p=D.period(mk(()=>false),'2026-12-09','2026-12-09','2026-12-15');assert.deepEqual([p.missing,p.allClosed],[0,true]);} // 휴무일만 조회
// 목표가 비어 있다는 이유만으로 휴무로 보지 않는다
assert.equal(mm(D.dates(m).map(date=>({date})),'2026-12-15').count,14);
assert.equal(mm(mk(()=>false),'2027-01-02').count,30);                     // 지난 달은 월말까지
console.log('PASS week-state: 전일 포함 미입력(시각 기준 없음), 주 6/6영업일·휴무 1일, 월초 당일 0, 전일만·중간 누락, 0원 완료, 14일 전부 누락, 휴무일만 조회, 목표 공란≠휴무');
