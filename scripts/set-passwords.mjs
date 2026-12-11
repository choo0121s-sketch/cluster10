// 새 사이트의 첫 비밀번호를 정합니다. 입력한 비밀번호는 화면에 보이지 않고,
// 이 PC에서 바로 암호화된 검증값으로 바뀌어 Cloudflare 비밀값(secret)으로만 저장됩니다.
// 실행: node scripts/set-passwords.mjs   (cluster10 폴더에서)
import { webcrypto as crypto } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
const localWrangler=path.resolve('..','tools','node_modules','wrangler','bin','wrangler.js');
const cmd=existsSync(localWrangler)?['node',[localWrangler]]:['npx',['wrangler']];
const enc = new TextEncoder();
const b64 = b => Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function verifier(pw){const salt=crypto.getRandomValues(new Uint8Array(18));const key=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:100000,salt},key,256);return b64(salt)+'.'+b64(bits);}
function ask(q){return new Promise(res=>{process.stdout.write(q);const s=process.stdin;s.setRawMode?.(true);s.resume();s.setEncoding('utf8');let v='';const on=c=>{for(const ch of c){if(ch==='\r'||ch==='\n'){s.setRawMode?.(false);s.pause();s.off('data',on);process.stdout.write('\n');return res(v);}if(ch==='\u0003')process.exit(1);if(ch==='\b'||ch==='\u007f'){if(v.length){v=v.slice(0,-1);process.stdout.write('\b \b');}continue;}v+=ch;process.stdout.write('*');}};s.on('data',on);});}
async function one(label,name){for(;;){const a=await ask(label+' 첫 비밀번호: ');if(a.length<2){console.log('2자 이상 입력해 주세요.');continue;}const b=await ask('한 번 더 입력: ');if(a!==b){console.log('두 입력이 다릅니다. 다시 입력해 주세요.');continue;}const v=await verifier(a);const r=spawnSync(cmd[0],[...cmd[1],'secret','put',name],{input:v+'\n',stdio:['pipe','inherit','inherit'],shell:process.platform==='win32'&&cmd[0]==='npx'});if(r.status!==0){console.log('저장 실패. 위 오류를 확인해 주세요.');process.exit(1);}console.log(label+' 비밀번호 저장 완료\n');return;}}
await one('AM WORKSPACE','AM_PASSWORD_VERIFIER');
await one('SALES HUB','HUB_PASSWORD_VERIFIER');
console.log('모두 완료했습니다. 이 창은 닫으셔도 됩니다.');
