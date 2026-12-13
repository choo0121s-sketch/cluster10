// 실제 입점이력 샘플(비공개, 저장소에 넣지 않음)이 있을 때만 실행: VISIT_SAMPLE=경로 node tests/test-visit-sample.mjs
import X from './xlsx.mjs';import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const f=process.env.VISIT_SAMPLE;if(!f||!fs.existsSync(f)){console.log('SKIP visit sample (VISIT_SAMPLE not set)');process.exit(0);}
const ctx={console,crypto};ctx.globalThis=ctx;vm.createContext(ctx);for(const n of ['domain.js','importer.js'])vm.runInContext(fs.readFileSync(new URL('../src/'+n,import.meta.url),'utf8'),ctx);
const b=fs.readFileSync(f);const r=ctx.ClusterImport.parse(X,b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),{codes:['MBL019']});
assert.equal(r.type,'visit');assert.equal(r.items.length,32);assert.equal(r.total,80);assert.equal(r.recalc,82);assert.equal(r.items.filter(x=>x.ox==='X').length,5);
assert.equal(r.items.filter(x=>x.flags.length).length,2);assert.equal(r.date,'2026-12-04');assert.equal(r.due,'2026-12-06');assert.ok(r.warnings.some(w=>w.includes('#REF!')));
console.log('PASS visit sample: 32 items, official 80 kept, recalc 82, 2 formula flags, due +D2');
// CL(클러스터 리더) 양식: '매장 기초 정보', 'N월 목표', 총평·수치과제, 입점시간 없음
const g=process.env.VISIT_SAMPLE_CL;if(g&&fs.existsSync(g)){const c=fs.readFileSync(g);const q=ctx.ClusterImport.parse(X,c.buffer.slice(c.byteOffset,c.byteOffset+c.byteLength),{});
 assert.equal(q.code,'MBM020');assert.equal(q.name,'부산사하점');assert.equal(q.items.length,32);assert.equal(q.total,49);assert.equal(q.numbers.monthTarget,60000000);assert.ok(q.note.includes('【총평】'));assert.equal(q.arrival,'');
 console.log('PASS CL visit sample: 32 items, official 49 kept, month target by N월 label, 총평 kept');}
