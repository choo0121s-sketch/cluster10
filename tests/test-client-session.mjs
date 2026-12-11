import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import worker from '../dist/server/index.js';
import {harness} from './helpers.mjs';
const h=await harness(worker),cookie=await h.login('AM',h.initial);
const source=await readFile(new URL('../src/app-core.js',import.meta.url),'utf8');
const start=source.indexOf('async function api('),end=source.indexOf('function showError',start);
const ctx=vm.createContext({location:{replace:()=>{}},portal:'am',A:{user:{}},passwordView:()=>{},fetch:async(path,options)=>{
 const headers=new Headers(options.headers);headers.set('Cookie',cookie);headers.set('Origin','https://cluster.example');
 return worker.fetch(new Request('https://cluster.example'+path,{...options,headers}),h.env);
}});
vm.runInContext(source.slice(start,end)+';globalThis.clientApi=api;',ctx);
assert.equal((await ctx.clientApi('/auth/logout',{})).ok,true);
assert.equal((await h.call('/auth/session',{cookie})).status,401);
console.log('PASS client session: actual frontend API logout receives JSON and revokes its cookie session.');
