// 로컬 시험 서버(가상 데이터 전용). 운영 서버·실제 데이터와 무관.
//   node widget/dev/server.mjs        → API·AM 웹 http://localhost:8790 , 위젯 화면 http://localhost:8791
// 가상 매장: TST001 테스트 A점, TST002 테스트 B점, TST003 (아주 긴 매장명). 실제 11개점은 이 시험 DB에서 비활성.
// 시험용 조작: GET /__dev/scenario?name=mixed|new|today|pending|overdue|done|empty|recheck , GET /__dev/net?down=1|0 , GET /__dev/pair?code=TST001
import http from 'node:http';import {readFile} from 'node:fs/promises';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),UI=path.join(ROOT,'widget/ui');
const API_PORT=Number(process.env.API_PORT||8790),UI_PORT=Number(process.env.UI_PORT||8791),ORIGIN='http://localhost:'+API_PORT;
const worker=(await import(pathToFileURL(path.join(ROOT,'dist/server/index.js')).href)).default;
const {createDB,migrate,MemoryBucket,verifier}=await import(pathToFileURL(path.join(ROOT,'tests/helpers.mjs')).href);
const {sql,binding}=createDB();await migrate(sql);
const env={DB:binding,BUCKET:new MemoryBucket(),AM_PASSWORD_VERIFIER:verifier('qa-am-fake'),HUB_PASSWORD_VERIFIER:verifier('qa-hub-fake'),WIDGET_DEV_ORIGINS:'http://localhost:'+UI_PORT};
const ts=new Date().toISOString();
sql.prepare('INSERT INTO cluster_accounts(id,role,verifier,enabled,must_change,updated_at) VALUES(?,?,?,?,?,?)').run('AM','am',env.AM_PASSWORD_VERIFIER,1,0,ts);
sql.prepare('INSERT INTO cluster_accounts(id,role,verifier,enabled,must_change,updated_at) VALUES(?,?,?,?,?,?)').run('HUB','hub',env.HUB_PASSWORD_VERIFIER,1,0,ts);
await import(pathToFileURL(path.join(ROOT,'src/domain.js')).href);const D=globalThis.ClusterDomain;
for(const s of D.roster)sql.prepare('INSERT INTO cluster_stores(code,data) VALUES(?,?)').run(s.code,JSON.stringify({...s,active:false}));
const fake=[{alias:'TA',code:'TST001',name:'테스트 A점',region:'부산',active:true,kids:true},{alias:'TB',code:'TST002',name:'테스트 B점',region:'울산',active:true,kids:false},{alias:'TC',code:'TST003',name:'테스트 아주아주 긴 매장명 복합쇼핑몰 2층 키즈 전문관점',region:'부산',active:true,kids:true}];
for(const s of fake)sql.prepare('INSERT INTO cluster_stores(code,data) VALUES(?,?)').run(s.code,JSON.stringify(s));
sql.prepare('INSERT INTO cluster_state(id,data,updated_at) VALUES(?,?,?)').run('am',JSON.stringify(D.seed()),ts);
let netDown=false;
async function call(p,{cookie,data,form,method=(data||form)?'POST':'GET'}={}){const h=new Headers();if(cookie)h.set('Cookie',cookie);if(method==='POST')h.set('Origin',ORIGIN);if(form)h.set('Content-Type','application/x-www-form-urlencoded');if(data)h.set('Content-Type','application/json');return worker.fetch(new Request(ORIGIN+p,{method,headers:h,body:form?new URLSearchParams(form).toString():data?JSON.stringify(data):undefined}),env);}
async function login(account,password){const r=await call('/auth/login',{form:{account,password}});return r.headers.get('set-cookie').split(';')[0];}
const am=await login('AM','qa-am-fake'),hub=await login('HUB','qa-hub-fake');
const kst=(d=0)=>new Date(Date.now()+9*3600e3+d*86400e3).toISOString().slice(0,10);
async function notice(n){const r=await call('/api/am/notices',{cookie:am,data:{type:'ack',body:'',link:'',due:'',publish:true,...n}});return (await r.json()).id;}
// 가상 매장 브라우저 등록(공지 완료는 등록된 브라우저로만 가능)
const webCookie={};for(const code of ['TST001','TST002','TST003']){const p=(await (await call('/api/am/widget/pair',{cookie:am,data:{code}})).json()).pair;const r=await call('/api/notices/register',{cookie:hub,data:{code:p}});webCookie[code]=hub+'; '+r.headers.get('set-cookie').split(';')[0];}
const markHub=(id,code)=>call('/api/notices/mark',{cookie:webCookie[code],data:{id,done:true}});
const ALL=['TST001','TST002','TST003'];
async function scenario(name){sql.exec('DELETE FROM cluster_notices; DELETE FROM cluster_notice_marks;');const T=ALL;
 const long='본사 VMD팀 지침에 따라 매장 입구 메인 테이블과 마네킹 3개 연출을 겨울 아우터 중심으로 교체합니다. 교체 후 정면·측면 사진 2장을 탑톡 매장 게시판에 올려 주세요. 행거 간격은 15cm를 유지합니다.';
 if(name==='empty')return;
 if(name==='new'){await notice({title:'동계 아우터 가격 리테그 (2차)',body:'대상 품번 42개, 첨부 리스트 확인 후 교체',due:kst(3),targets:T,link:'https://example.com/toptalk/1203'});await notice({type:'share',title:'연말 영업시간 변경 안내 (12/24·12/31)',body:'백화점 영업시간에 맞춰 마감 30분 연장',targets:T});return;}
 if(name==='today'){await notice({title:'연말 VMD 사진 탑톡 업로드',body:long,due:kst(0),targets:T});await notice({title:'재고 실사 사전 점검표 제출',due:kst(3),targets:T});return;}
 if(name==='soon'){await notice({title:'재고 실사 사전 점검표 제출',body:'점검표 3장, 매장 사진 포함',due:kst(1),targets:T});await notice({title:'고객 응대 매뉴얼 개정본 숙지',targets:T});return;}
 if(name==='pending'){await notice({title:'고객 응대 매뉴얼 개정본 숙지',body:'개정 3장 교환·환불 기준 확인',targets:T});await notice({title:'재고 실사 사전 점검표 제출',due:kst(3),targets:T});return;}
 if(name==='overdue'){await notice({title:'동계 아우터 가격 리테그',body:'대상 품번 42개',due:kst(-1),targets:T});await notice({title:'연말 VMD 사진 탑톡 업로드',due:kst(0),targets:T});await notice({title:'재고 실사 사전 점검표 제출',due:kst(3),targets:T});return;}
 if(name==='done'){for(const t of ['동계 아우터 가격 리테그','연말 VMD 사진 탑톡 업로드']){const id=await notice({title:t,due:kst(1),targets:T});for(const c of T)await markHub(id,c);}await notice({type:'share',title:'연말 영업시간 변경 안내',targets:T});return;}
 if(name==='recheck'){const id=await notice({title:'X-mas 행사 POP 교체',body:'행사 POP A형 3종 교체',due:kst(2),targets:T});for(const c of T)await markHub(id,c);await call('/api/am/notices',{cookie:am,data:{id,type:'ack',title:'X-mas 행사 POP 교체',body:'행사 POP A형 3종 → B형 4종으로 변경',due:kst(2),targets:T,change:'major',recheck:['TST001'],note:'POP 종류 A형 3종 → B형 4종'}});return;}
 // mixed: 전체 상태가 섞인 목록
 await notice({title:'동계 아우터 가격 리테그',body:'대상 품번 42개, 첨부 리스트 확인 후 교체',due:kst(-1),targets:T,link:'https://example.com/toptalk/1203'});
 await notice({title:'연말 VMD 사진 탑톡 업로드',body:long,due:kst(0),targets:T});
 const rc=await notice({title:'X-mas 행사 POP 교체',body:'행사 POP A형 3종 교체',due:kst(2),targets:T});for(const c of T)await markHub(rc,c);
 await call('/api/am/notices',{cookie:am,data:{id:rc,type:'ack',title:'X-mas 행사 POP 교체',body:'행사 POP A형 3종 → B형 4종으로 변경',due:kst(2),targets:T,change:'major',recheck:['TST001'],note:'POP 종류 A형 3종 → B형 4종'}});
 await notice({title:'재고 실사 사전 점검표 제출',due:kst(3),targets:T});
 await notice({title:'B점만: 매장 집기 수리 요청서',due:kst(1),targets:['TST002']});
 const d1=await notice({title:'고객 응대 매뉴얼 개정본 숙지',targets:T});await markHub(d1,'TST001');
 await notice({type:'share',title:'연말 영업시간 변경 안내 (12/24·12/31)',body:'백화점 영업시간에 맞춰 마감 30분 연장',targets:T});
 const cx=await notice({title:'취소될 공지: 매장 음악 교체',targets:T});await call('/api/am/notices',{cookie:am,data:{id:cx,type:'ack',title:'취소될 공지: 매장 음악 교체',targets:T,cancel:true,reason:'본사 지침 철회'}});}
await scenario('mixed');
const send=async(res,r)=>{const h=Object.fromEntries(r.headers);if(r.headers.getSetCookie)h['set-cookie']=r.headers.getSetCookie();res.writeHead(r.status,h);res.end(Buffer.from(await r.arrayBuffer()));};
http.createServer(async(req,res)=>{try{const url=new URL(req.url,ORIGIN);
 if(url.pathname.startsWith('/__dev/')){res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Content-Type','application/json');
  if(url.pathname==='/__dev/net'){netDown=url.searchParams.get('down')==='1';return res.end(JSON.stringify({netDown}));}
  if(url.pathname==='/__dev/scenario'){await scenario(url.searchParams.get('name')||'mixed');return res.end('{"ok":true}');}
  if(url.pathname==='/__dev/pair'){const r=await call('/api/am/widget/pair',{cookie:am,data:{code:url.searchParams.get('code')||'TST001'}});return res.end(await r.text());}
  if(url.pathname==='/__dev/revoke'){const list=await (await call('/api/am/widget',{cookie:am})).json();for(const d of list.devices.filter(d=>d.code===(url.searchParams.get('code')||'TST001')&&!d.revoked_at))await call('/api/am/widget/revoke',{cookie:am,data:{id:d.id}});return res.end('{"ok":true}');}
  if(url.pathname==='/__dev/am-cookie'){return res.end(JSON.stringify({cookie:am,hub,web:webCookie}));}}
 if(netDown&&url.pathname.startsWith('/widget/')){req.socket.destroy();return;}
 const chunks=[];for await(const c of req)chunks.push(c);const headers=new Headers();for(const[k,v]of Object.entries(req.headers))if(v)headers.set(k,Array.isArray(v)?v.join(','):v);const body=Buffer.concat(chunks);
 await send(res,await worker.fetch(new Request(url,{method:req.method,headers,...['GET','HEAD'].includes(req.method)?{}:{body}}),env));}catch(e){console.error(e);res.writeHead(500);res.end('err');}}).listen(API_PORT,()=>console.log('API·AM 웹 '+ORIGIN+'  (AM 비밀번호 qa-am-fake, HUB qa-hub-fake)'));
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml'};
http.createServer(async(req,res)=>{const u=new URL(req.url,'http://x');let p=u.pathname==='/'?'/index.html':u.pathname;const base=p.startsWith('/dev/')?HERE:UI;if(p.startsWith('/dev/'))p=p.slice(4);const f=path.join(base,path.normalize(p));if(!f.startsWith(base))return res.writeHead(403).end();try{const b=await readFile(f);res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});res.end(b);}catch{res.writeHead(404).end();}}).listen(UI_PORT,()=>console.log('위젯 화면 http://localhost:'+UI_PORT+'/?server='+encodeURIComponent(ORIGIN)));
