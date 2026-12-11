'use strict';
const WorkspaceAccess = (() => {
  const root = document.documentElement;
  const logoutForm = document.getElementById('am-logout');
  const status = document.getElementById('am-access-message');
  const retry = document.getElementById('am-access-retry');
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('am-workspace-access') : null;
  const revisionKey = 'am-sealed-revision';
  let checking, keyPromise, cached, deadline = 0, timer, leaving = false, loggingOut = false;

  function cover(message = '로그인 상태를 확인하고 있습니다.', canRetry = false) {
    root.dataset.access = 'checking';
    status.textContent = message;
    retry.hidden = !canRetry;
  }
  function returnToLogin() {
    if (leaving) return;
    leaving = true;
    cover();
    cached = null;
    keyPromise = null;
    location.replace('/' + location.hash);
  }
  async function request(url, options = {}) {
    const result = await fetch(url, {cache:'no-store', credentials:'same-origin', redirect:'error', ...options});
    if (result.status === 401) {
      returnToLogin();
      throw Error('다시 로그인해 주세요.');
    }
    if (!result.ok) throw Error('서버 연결을 확인한 후 다시 시도해 주세요.');
    return result.json();
  }
  function check() {
    if (leaving || loggingOut) return Promise.reject(Error('다시 로그인해 주세요.'));
    if (checking) return checking;
    checking = request('/auth/session').then(({expiresAt}) => {
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        returnToLogin();
        throw Error('다시 로그인해 주세요.');
      }
      deadline = expiresAt;
      clearTimeout(timer);
      timer = setTimeout(() => { cover(); check().catch(() => {}); }, Math.min(expiresAt - Date.now(), 2147480000));
      if (!document.hidden && !leaving && !loggingOut) delete root.dataset.access;
    }).catch(error => {
      if (!leaving) cover('로그인 상태를 확인할 수 없습니다. 연결 상태를 확인해 주세요.', true);
      throw error;
    }).finally(() => { checking = null; });
    return checking;
  }
  async function logout() {
    if (leaving) return;
    loggingOut = true;
    cover('로그아웃하고 있습니다.');
    try {
      await request('/auth/logout', {method:'POST', headers:{Accept:'application/json'}});
      channel?.postMessage('signed-out');
      try { localStorage.setItem('am-logout-notice', String(Date.now())); } catch {}
      returnToLogin();
    } catch {
      if (!leaving) cover('로그아웃을 완료하려면 연결 상태를 확인하고 다시 시도해 주세요.', true);
    }
  }
  logoutForm.addEventListener('submit', event => { event.preventDefault(); logout(); });
  retry.addEventListener('click', () => loggingOut ? logout() : check().catch(() => {}));
  if (channel) channel.onmessage = event => { if (event.data === 'signed-out') returnToLogin(); };
  window.addEventListener('storage', event => { if (event.key === 'am-logout-notice') returnToLogin(); });
  window.addEventListener('pagehide', () => { cover(); cached = null; keyPromise = null; });
  window.addEventListener('pageshow', () => { if (!loggingOut) check().catch(() => {}); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cover();
    else if (!loggingOut) check().catch(() => {});
  });
  window.addEventListener('focus', () => { if (!document.hidden && !loggingOut) check().catch(() => {}); });

  function idb(database, mode, work) {
    return new Promise((resolve, reject) => {
      const tx = database.transaction('workspace', mode);
      let value;
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error || Error('기기 저장 공간을 확인해 주세요.'));
      work(tx.objectStore('workspace'), result => { value = result; });
    });
  }
  function deviceId(database) {
    return idb(database, 'readwrite', (store, done) => {
      const read = store.get('am-device-id');
      read.onsuccess = () => {
        let id = read.result;
        if (!id) {
          const bytes = crypto.getRandomValues(new Uint8Array(32));
          id = btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
          store.put(id, 'am-device-id');
        }
        done(id);
      };
    });
  }
  function deviceKey(database) {
    if (!keyPromise) {
      keyPromise = deviceId(database).then(device => request('/auth/device-key', {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({device})
      })).then(({key}) => {
        const bytes = Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
        return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt','decrypt']);
      }).catch(error => { keyPromise = null; throw error; });
    }
    return keyPromise;
  }
  function readSnapshot(database) {
    return idb(database, 'readonly', (store, done) => {
      const rev = store.get(revisionKey);
      rev.onsuccess = () => {
        const revision = rev.result || 0;
        if (revision && cached?.revision === revision) { done(cached); return; }
        const get = store.get('db');
        get.onsuccess = () => done({revision, record:get.result});
      };
    });
  }
  function saveSnapshot(database, revision, envelope) {
    return idb(database, 'readwrite', (store, done) => {
      const rev = store.get(revisionKey);
      rev.onsuccess = () => {
        if ((rev.result || 0) !== revision) { done(false); return; }
        store.put(envelope, 'db');
        store.put(revision + 1, revisionKey);
        done(true);
      };
    });
  }

  // Migrate the existing record in place. Only replace it after encryption and an atomic revision check.
  async function transaction(database, seed, applyChange, needsWrite) {
    await check();
    const key = await deviceKey(database);
    for (;;) {
      const snapshot = await readSnapshot(database);
      let state = snapshot.state;
      if (!state) {
        if (snapshot.record?.amSealed === 1) {
          const plain = await crypto.subtle.decrypt({name:'AES-GCM', iv:snapshot.record.iv}, key, snapshot.record.ciphertext);
          state = JSON.parse(new TextDecoder().decode(plain));
          cached = {revision:snapshot.revision, state};
        } else {
          if (snapshot.revision) throw Error('저장된 기록을 확인할 수 없습니다. 다시 연결해 주세요.');
          state = snapshot.record ?? seed();
        }
      }
      const write = !snapshot.revision || needsWrite(state);
      if (!write) return applyChange(state);
      const draft = structuredClone(state);
      const result = applyChange(draft);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, new TextEncoder().encode(JSON.stringify(draft)));
      if (leaving || loggingOut || deadline <= Date.now()) throw Error('로그인 상태를 다시 확인해 주세요.');
      if (await saveSnapshot(database, snapshot.revision, {amSealed:1, iv, ciphertext})) {
        cached = {revision:snapshot.revision + 1, state:draft};
        return result;
      }
    }
  }
  return {check, transaction};
})();
