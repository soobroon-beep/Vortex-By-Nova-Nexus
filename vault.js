/* VORTEX · Bóveda de secretos (cifrado de extremo a extremo de lo sensible de cada cuenta)
   Lo que da acceso a algo tuyo (webhooks de Discord, token de Telegram, webhook propio, la clave de «Tu IA»…) NUNCA se guarda legible en la nube:
   · Cada cuenta tiene su propia llave AES-256-GCM (llave de datos), creada al azar en tu dispositivo.
   · Esa llave se guarda en tu cuenta SELLADA por el servidor de VORTEX (sobre cifrado / «envelope encryption»): el servidor la cifra con su
     llave maestra y la ata a tu cuenta (uid). Sin tu sesión de Google verificada nadie la puede abrir, ni con una copia de la base de datos.
   · En tu dispositivo la llave vive como CryptoKey NO exportable (IndexedDB): ni un script puede leer sus bytes.
   · Cada secreto se cifra con un vector aleatorio y se ata a tu cuenta (AAD): una caja copiada a otra cuenta no abre.
   Formato de una caja: «vx1:<iv>.<cifrado>» (base64url). */
(function (root) {
  'use strict';
  const SRV = 'https://vortex-push.soobroon.workers.dev', PFX = 'vx1:', DBN = 'vortex_vault', DOC = 'vault', enc = new TextEncoder(), dec = new TextDecoder();
  const b64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = t => { const s = String(t).replace(/-/g, '+').replace(/_/g, '/'), bin = atob(s + '='.repeat((4 - s.length % 4) % 4)), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const isBox = v => typeof v === 'string' && v.startsWith(PFX) && /^vx1:[\w-]{16}\.[\w-]{20,}$/.test(v);
  const C = () => root.CCTCloudPriv;

  /* ── llave guardada en este dispositivo (no exportable) ── */
  let dbP = null;
  const idb = () => dbP || (dbP = new Promise((res, rej) => { if (!root.indexedDB) return rej(new Error('sin IndexedDB')); const rq = indexedDB.open(DBN, 1); rq.onupgradeneeded = e => { const d = e.target.result; if (!d.objectStoreNames.contains('k')) d.createObjectStore('k'); }; rq.onsuccess = e => res(e.target.result); rq.onerror = () => rej(rq.error); }));
  const idbDo = (mode, fn) => idb().then(d => new Promise((res, rej) => { const tx = d.transaction('k', mode), st = tx.objectStore('k'), rq = fn(st); tx.oncomplete = () => res(rq && rq.result); tx.onerror = () => rej(tx.error); }));
  const idbGet = k => idbDo('readonly', st => st.get(k)).catch(() => null);
  const idbPut = (k, v) => idbDo('readwrite', st => st.put(v, k)).catch(() => null);
  const idbDel = k => idbDo('readwrite', st => st.delete(k)).catch(() => null);

  async function srv(path, body) { // servidor VORTEX con tu sesión verificada
    const c = C(), tok = c && c.token ? await c.token() : ''; if (!tok) throw new Error('sin sesión');
    const r = await fetch(SRV + path, {signal: typeof window !== 'undefined' && window.CCT_timed ? window.CCT_timed(15000) : undefined, method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(Object.assign({idToken: tok}, body))}), j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j;
  }
  const importKey = raw => crypto.subtle.importKey('raw', raw, {name: 'AES-GCM'}, false, ['encrypt', 'decrypt']);

  let cur = {uid: '', key: null, p: null, fail: 0};
  /* Llave de datos de la cuenta: del dispositivo; si no está, de tu cuenta (abierta por el servidor); si la cuenta aún no tiene, se crea. */
  const tidy = uid => idbDo('readwrite', st => st.getAllKeys()).then(ks => Promise.all((ks || []).filter(k => typeof k === 'string' && k.startsWith('dek:') && k !== 'dek:' + uid).map(idbDel))).catch(() => {}); // en este dispositivo solo queda la llave de la cuenta abierta
  function keyFor(uid) {
    if (!uid) return Promise.resolve(null);
    if (cur.uid !== uid) tidy(uid);
    if (cur.uid === uid && cur.key) return Promise.resolve(cur.key);
    if (cur.uid === uid && cur.p) return cur.p;
    if (cur.uid === uid && cur.fail && Date.now() - cur.fail < 60e3) return Promise.resolve(null); // el servidor no respondió hace poco: no se insiste a cada rato
    if (cur.uid !== uid) cur = {uid, key: null, p: null, fail: 0};
    const my = cur;
    my.p = (async () => {
      const cached = await idbGet('dek:' + uid); if (cached) return cached;
      const c = C(); if (!c || !c.ready() || c.uid() !== uid) return null;
      let d = await c.get(DOC), raw = null;
      if (!d || !d.box) { // primera vez: se crea la llave de esta cuenta (si otro dispositivo la creó al mismo tiempo, gana la suya)
        const fresh = crypto.getRandomValues(new Uint8Array(32)), {box} = await srv('/vault/seal', {data: b64u(fresh)});
        d = c.create ? await c.create(DOC, {box, v: 1, at: Date.now()}) : (await c.set(DOC, {box, v: 1, at: Date.now()}), {box});
        if (d && d.box === box) raw = fresh;
      }
      if (!raw) raw = unb64u((await srv('/vault/open', {box: d.box})).data);
      if (!raw || raw.length !== 32) throw new Error('llave inválida');
      const k = await importKey(raw); raw.fill(0); await idbPut('dek:' + uid, k); return k;
    })().then(k => { if (cur === my) { my.key = k; my.p = null; } return k; }, () => { if (cur === my) { my.p = null; my.fail = Date.now(); } return null; });
    return my.p;
  }
  const aad = uid => enc.encode('vortex-secret-v1:' + uid);
  const sealMem = new Map(), openMem = new Map(); // misma entrada → misma caja (así la nube no cambia si el secreto no cambió)
  async function seal(plain, uid) {
    uid = uid || (C() && C().uid()) || ''; if (typeof plain !== 'string' || !plain || isBox(plain)) return plain;
    const mk = uid + '|' + plain; if (sealMem.has(mk)) return sealMem.get(mk);
    const k = await keyFor(uid); if (!k) return null; // sin llave: quien llama decide (nunca se sube legible si ya estaba cifrado)
    const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: aad(uid)}, k, enc.encode(plain)));
    const box = PFX + b64u(iv) + '.' + b64u(ct); sealMem.set(mk, box); openMem.set(uid + '|' + box, plain); return box;
  }
  async function open(box, uid) {
    uid = uid || (C() && C().uid()) || ''; if (!isBox(box)) return box;
    const mk = uid + '|' + box; if (openMem.has(mk)) return openMem.get(mk);
    const k = await keyFor(uid); if (!k) return null;
    try { const [iv, ct] = box.slice(PFX.length).split('.'), pt = dec.decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64u(iv), additionalData: aad(uid)}, k, unb64u(ct))); openMem.set(mk, pt); sealMem.set(uid + '|' + pt, box); return pt; }
    catch { return null; }
  }

  /* ── Secretos dentro del estado de la cuenta (documento cct_mobile) ── */
  const PATHS = [['discord', 'url'], ['tcast', 'url'], ['conn', 'tg', 'token'], ['conn', 'tg', 'chat'], ['conn', 'wh', 'url']];
  const getP = (o, p) => p.reduce((x, k) => x && typeof x === 'object' ? x[k] : undefined, o);
  const setP = (o, p, v) => { let x = o; for (let i = 0; i < p.length - 1; i++) { if (!x[p[i]] || typeof x[p[i]] !== 'object') return; x = x[p[i]]; } x[p[p.length - 1]] = v; };
  const kept = new Map(); // cajas que este dispositivo no pudo abrir (servidor caído): se devuelven tal cual a la nube, nunca se borran
  /* estado (texto JSON) → texto JSON con los secretos cifrados. Si no hay llave, un secreto que ya estaba cifrado en la nube se deja como estaba. */
  async function sealState(str) {
    if (typeof str !== 'string' || !str) return str; const uid = C() && C().uid(); if (!uid) return str;
    let o; try { o = JSON.parse(str); } catch { return str; } let ch = false;
    for (const p of PATHS) { const v = getP(o, p), kk = uid + '|' + p.join('.');
      if (typeof v === 'string' && v && !isBox(v)) { const b = await seal(v, uid); if (b) { setP(o, p, b); ch = true; } }
      else if ((v === '' || v == null) && kept.has(kk)) { setP(o, p, kept.get(kk)); ch = true; } }
    return ch ? JSON.stringify(o) : str;
  }
  async function openState(str) {
    if (typeof str !== 'string' || !str.includes(PFX)) return str; const uid = C() && C().uid(); if (!uid) return str;
    let o; try { o = JSON.parse(str); } catch { return str; } let ch = false;
    for (const p of PATHS) { const v = getP(o, p), kk = uid + '|' + p.join('.'); if (!isBox(v)) continue;
      const pt = await open(v, uid); if (pt == null) { kept.set(kk, v); setP(o, p, ''); } else { kept.delete(kk); setP(o, p, pt); } ch = true; }
    return ch ? JSON.stringify(o) : str;
  }
  async function forget(uid) { if (uid) await idbDel('dek:' + uid); if (!uid || cur.uid === uid) cur = {uid: '', key: null, p: null, fail: 0}; sealMem.clear(); openMem.clear(); kept.clear(); }
  root.CCTVault = {seal, open, isBox, keyFor, sealState, openState, forget, ready: () => !!(cur.key && C() && C().uid() === cur.uid)};
})(typeof window !== 'undefined' ? window : globalThis);
