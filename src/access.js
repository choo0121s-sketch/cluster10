'use strict';
const WorkspaceAccess=(()=>{
 const root=document.documentElement,status=document.getElementById('am-access-message'),retry=document.getElementById('am-access-retry');let ready;
 async function request(path,opt={}){const r=await fetch(path,{cache:'no-store',credentials:'same-origin',...opt}),b=await r.json();if(r.status===401){location.replace('/');throw Error('로그인이 필요합니다.');}if(b.code==='password_change_required'){location.replace('/');throw Error(b.error);}if(!r.ok)throw Error(b.error||'저장에 실패했습니다.');return b;}
 async function check(){const user=await request('/auth/session');if(user.role!=='am'||user.mustChange){location.replace('/');throw Error('AM 로그인을 확인해 주세요.');}delete root.dataset.access;return user;}
 async function transaction(database,seed,change,needsWrite){await check();if(!ready)ready=ClusterLegacy.migrate();await ready;const {state,revision}=await request('/api/am/state');const write=needsWrite(state),result=change(state);if(write)await request('/api/am/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state,revision,reason:'기존 상세 기능 저장'})});return result;}
 document.getElementById('am-logout').addEventListener('submit',()=>{root.dataset.access='checking';});retry.addEventListener('click',()=>location.reload());window.addEventListener('pageshow',()=>check().catch(e=>{status.textContent=e.message;retry.hidden=false;}));window.addEventListener('pagehide',()=>{root.dataset.access='checking';});return {check,transaction};
})();
