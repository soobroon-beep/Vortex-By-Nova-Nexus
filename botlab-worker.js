/* NOVA BOT LAB · cálculos pesados aparte (Web Worker): años de velas y cientos de pruebas sin congelar la pantalla */
'use strict';
importScripts('nova-nexus.js', 'botlab-kinds.js', 'botlab-engine.js', 'botlab-optimizer.js', 'botlab-lab.js');
const T = self.CCTBotLabTest, store = new Map(), nova = self.NovaNexus;
const unpack = f => { const n = f.length / 6, C = new Array(n); for (let i = 0; i < n; i++) { const k = i * 6; C[i] = {t: f[k], o: f[k + 1], h: f[k + 2], l: f[k + 3], c: f[k + 4], v: f[k + 5]}; } return C; };
self.onmessage = e => {
  const m = e.data; try {
    if (m.op === 'set') { store.set(m.key, unpack(m.buf)); let n = 0; for (const C of store.values()) n += C.length; for (const [k, C] of store) { if ((n <= 600000 && store.size <= 24) || k === m.key) break; store.delete(k); n -= C.length; } // tope de memoria
      return self.postMessage({id: m.id, ok: true}); }
    if (m.op === 'has') return self.postMessage({id: m.id, ok: true, res: m.keys.filter(k => store.has(k))});
    const by = {}; for (const [sym, key] of Object.entries(m.keys)) { by[sym] = store.get(key); if (!by[sym]) throw new Error('Faltan velas de ' + sym); }
    let last = 0; const o = {nova, users: m.users, fine: m.fine, tick: f => { const n = Date.now(); if (n - last > 120) { last = n; self.postMessage({id: m.id, tick: f}); } }};
    self.postMessage({id: m.id, ok: true, res: m.op === 'full' ? T.full(by, m.spec, o) : T.run(by, m.spec, o)});
  } catch (err) { self.postMessage({id: m.id, ok: false, error: String(err && err.message || err)}); }
};
