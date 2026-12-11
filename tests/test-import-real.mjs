import assert from 'node:assert/strict';import fs from 'node:fs';import X from './xlsx.mjs';
await import('../src/domain.js');await import('../src/importer.js');
const D=globalThis.ClusterDomain,I=globalThis.ClusterImport,base=(process.env.CLUSTER_INPUT_DIR||'/workspace/scratch/859327163fa9/upload')+'/';
const files=['수불_1123주(1).xlsb','핵심지표_1123주(1).xlsx','복합점 키즈 매출 실적_1123주(1).xlsx','성인_시즌 재고 모니터링_1123주_공유용(1).xlsb','주별톱 _1123주 (10CL)(1).xlsb'];
const output=[];for(const file of files){const b=fs.readFileSync(base+file);const r=I.parse(X,b,{year:2026});assert.equal(r.period,'2026-11-23');assert.ok(r.rows.every(x=>D.roster.some(s=>s.code===x.code)));if(r.type!=='kids')assert.equal(r.rows.length,11);output.push(r);console.log('PASS',r.type,r.rows.length,r.sourceSheets.join(','));}
assert.equal(output[1].rows.find(r=>r.code==='MBL019').actual,47576350);
assert.equal(output[2].rows.find(r=>r.code==='MBL019').kids,10311732);
assert.equal(output[4].rows.find(r=>r.code==='MCL052').products[0].amount,1542014);
const f=fs.readFileSync(base+'판매리포트.xls');assert.throws(()=>I.parse(X,f),/MBM016/);const r=I.parse(X,f,{codes:['MBM016']});assert.equal(r.days.length,31);assert.equal(r.month,'2026-12');assert.equal(r.days[0].target,8974000);assert.equal(r.days[0].fposActual,11043840);assert.throws(()=>I.parse(X,f,{code:'MBM021'}),/불일치/);
fs.writeFileSync('/workspace/scratch/859327163fa9/parser-research/parsed-five.json',JSON.stringify(output));console.log('PASS FPOS sample, operating-store exclusion, mismatch; all filename-independent parsers use bytes only.');
