// 화면 파일은 한 파일로 합쳐진다. 같은 이름의 최상위 함수가 두 번 나오면 뒤쪽이 앞쪽을 덮어쓰므로 막는다.
import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';
const dir=new URL('../src/',import.meta.url),seen=new Map(),dup=[];
for(const f of readdirSync(dir).filter(f=>/^app-.*\.js$/.test(f)))for(const m of readFileSync(new URL(f,dir),'utf8').matchAll(/^(?:async )?function (\w+)\(/gm)){if(seen.has(m[1]))dup.push(m[1]+': '+seen.get(m[1])+', '+f);seen.set(m[1],f);}
assert.ok(seen.size>100);assert.deepEqual(dup,[]);
console.log('PASS client-names '+seen.size);
