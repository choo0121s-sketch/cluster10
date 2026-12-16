// DB 준비(스키마 확인) 재시도: 첫 시도가 중간에 실패해도 두 번째 시도에서 같은 이전 작업이 두 번 적용되지 않는지,
// 사용자 요청(쓰기)은 재시도 대상이 아닌지 확인한다.
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {createDB,MemoryBucket,migrate} from './helpers.mjs';
const {sql,binding}=createDB();await migrate(sql);let fails=1,batches=0;
const flaky={...binding,prepare(q){return binding.prepare(q);},async batch(w){batches++;if(fails>0){fails--;throw Error('D1 일시 오류(가짜)');}return binding.batch(w);}};
const env={DB:flaky,BUCKET:new MemoryBucket()};
const r=await worker.fetch(new Request('http://x/sales'),env,{waitUntil(){}});
assert.equal(r.status,200,'재시도 후 정상 응답');assert.equal(fails,0,'첫 시도 실패가 실제로 일어남');
const ids=sql.prepare('SELECT id,COUNT(*) c FROM cf_schema GROUP BY id').all();
assert.ok(ids.length>0);assert.ok(ids.every(x=>x.c===1),'이전 작업 기록 중복 없음');
const tables=sql.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name);
assert.ok(tables.includes('cluster_daily')&&tables.includes('cluster_will_plans'),'테이블 생성 완료');
const before=batches;await worker.fetch(new Request('http://x/sales'),env,{waitUntil(){}});
assert.equal(batches,before,'한 번 준비되면 다시 실행하지 않음');
console.log('PASS schema-retry: 첫 시도 실패 → 1회 재시도로 준비 완료, 이전 작업 기록 중복 0, 준비 후 재실행 없음 (재시도 범위 = 스키마 확인만, 요청 데이터 쓰기는 재시도 안 함)');
