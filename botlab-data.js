/* NOVA BOT LAB · historial largo de velas (años) guardado en este dispositivo.
   · Binance: toda la historia que exista. BingX (perpetuos): lo que el exchange conserva (1h: 2 años · 2h–12h: 3 años · 15m: 90 días · 5m: 30 días).
   · Se guarda en IndexedDB y después solo se baja lo nuevo. Si no hay espacio o el navegador no deja, funciona igual sin guardar.
   · Solo velas cerradas, en orden y sin repetir. Los huecos se cuentan y se muestran; nunca se inventan velas. */
(function (root) {
  'use strict';
  const IV = {'1m': 6e4, '3m': 18e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '2h': 72e5, '4h': 144e5, '6h': 216e5, '8h': 288e5, '12h': 432e5, '1d': 864e5, '3d': 2592e5, '1w': 6048e5}, DAY = 864e5;
  const BX_DAYS = {'1m': 360, '3m': 30, '5m': 30, '15m': 90, '30m': 365, '1h': 730}, BASES = ['https://api.binance.com/api/v3', 'https://data-api.binance.vision/api/v3'], PROXY = 'https://vortex-exchange.soobroon.workers.dev/?', MAXN = 200000, KEEP = 14;
  const wait = ms => new Promise(r => setTimeout(r, ms)), num = x => +x;
  const clean = (L, iv, now) => { const m = new Map(); for (const c of L) if (c.t + iv <= now && c.o > 0 && c.h >= c.l && c.l > 0 && c.c > 0) m.set(c.t, c); return [...m.values()].sort((a, b) => a.t - b.t); };
  const pack = C => { const f = new Float64Array(C.length * 6); C.forEach((c, i) => { const k = i * 6; f[k] = c.t; f[k + 1] = c.o; f[k + 2] = c.h; f[k + 3] = c.l; f[k + 4] = c.c; f[k + 5] = c.v; }); return f; };
  const unpack = f => { const C = new Array(f.length / 6); for (let i = 0; i < C.length; i++) { const k = i * 6; C[i] = {t: f[k], o: f[k + 1], h: f[k + 2], l: f[k + 3], c: f[k + 4], v: f[k + 5]}; } return C; };
  let dbP = null; const idb = () => dbP || (dbP = new Promise((res, rej) => { if (!root.indexedDB) return rej(new Error('sin IndexedDB')); const rq = indexedDB.open('vortex_botlab_hist', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('h'); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); rq.onblocked = () => rej(new Error('bloqueada')); }));
  const tx = (mode, fn) => idb().then(d => new Promise((res, rej) => { const t = d.transaction('h', mode), rq = fn(t.objectStore('h')); t.oncomplete = () => res(rq && rq.result); t.onerror = t.onabort = () => rej(t.error); }));
  const load = k => tx('readonly', s => s.get(k)).then(x => x && x.f && x.f.length % 6 === 0 ? x : null).catch(() => null);
  async function save(k, C, from) { try { await tx('readwrite', s => s.put({f: pack(C), from, at: Date.now()}, k)); const ks = await tx('readonly', s => s.getAllKeys()); if (ks.length > KEEP) { const L = []; for (const x of ks) { const v = await load(x); L.push([x, v ? v.at : 0]); } L.sort((a, b) => a[1] - b[1]); for (const [x] of L.slice(0, ks.length - KEEP)) await tx('readwrite', s => s.delete(x)); } } catch {} }
  async function getJ(url, tries) { let err; for (let i = 0; i < (tries || 4); i++) { try { const ac = new AbortController(), to = setTimeout(() => ac.abort(), 20000); let r; try { r = await fetch(url, {signal: ac.signal}); } finally { clearTimeout(to); } if (r.ok) return await r.json(); err = new Error('HTTP ' + r.status); err.code = r.status; if (r.status === 400 || r.status === 404) throw err; } catch (e) { err = e; if (e.code === 400 || e.code === 404) throw e; } await wait(700 * (i + 1) * (err && err.code === 429 ? 4 : 1)); } throw err; }
  let base = 0; async function bin(sym, itv, a, b) { const p = `/klines?symbol=${encodeURIComponent(sym)}&interval=${itv}&limit=1000&startTime=${a}&endTime=${b}`; try { return await getJ(BASES[base] + p, 2); } catch (e) { if (e.code === 400) throw new Error(sym.replace(/USDT$/, '') + ' no existe en Binance'); base = 1 - base; return getJ(BASES[base] + p); } }
  const binC = d => ({t: d[0], o: num(d[1]), h: num(d[2]), l: num(d[3]), c: num(d[4]), v: num(d[5])});
  async function bx(sym, itv, a, b) { const u = `https://open-api.bingx.com/openApi/swap/v3/quote/klines?symbol=${sym.replace(/USDT$/, '-USDT')}&interval=${itv}&startTime=${a}&endTime=${b}&limit=1000`; for (let i = 0; i < 5; i++) { const j = await getJ(PROXY + encodeURIComponent(u)); if (j && +j.code === 0) return (Array.isArray(j.data) ? j.data : []).map(x => ({t: num(x.time), o: num(x.open), h: num(x.high), l: num(x.low), c: num(x.close), v: num(x.volume)})); if (/exist|support|109425|109400/i.test((j && (j.msg || j.code)) + '')) throw new Error(sym.replace(/USDT$/, '') + ' no existe en BingX perpetuos'); await wait(1500 * (i + 1)); } throw new Error('BingX pidió esperar: intenta en un minuto'); }
  async function fetchRange(src, sym, itv, from, to, prog) { // en trozos de 1000 velas
    const iv = IV[itv], parts = []; for (let a = from; a < to; a += 1000 * iv) parts.push([a, Math.min(to, a + 1000 * iv - 1)]); const out = new Array(parts.length); let next = 0, done = 0, fail = null;
    const one = async () => { while (next < parts.length && !fail) { const i = next++; try { out[i] = src === 'bingx' ? await bx(sym, itv, parts[i][0], parts[i][1]) : (await bin(sym, itv, parts[i][0], parts[i][1])).map(binC); } catch (e) { fail = e; } if (prog) prog(++done / parts.length); if (src === 'bingx') await wait(1050); } };
    await Promise.all(Array.from({length: src === 'bingx' ? 1 : 5}, one)); if (fail) throw fail; return out.flat();
  }
  const maxDays = (src, itv) => src === 'bingx' ? BX_DAYS[itv] || 1095 : 3650;
  const inflight = new Map();
  /* Velas desde hace `days` días. Devuelve {C, gaps, src}. */
  function get(src, sym, itv, days, prog) { const k = [src, sym, itv].join('|'), id = k + '|' + days; if (inflight.has(id)) return inflight.get(id); const p = get0(src, sym, itv, days, prog, k).finally(() => inflight.delete(id)); inflight.set(id, p); return p; }
  async function get0(src, sym, itv, days, prog, k) {
    const iv = IV[itv]; if (!iv) throw new Error('Temporalidad no soportada'); const now = Date.now(), d = Math.min(days, maxDays(src, itv), Math.floor(MAXN * iv / DAY)), from = Math.floor((now - d * DAY) / iv) * iv, hit = await load(k); let C = hit ? unpack(hit.f) : [], had = hit ? hit.from : null;
    if (!C.length) { C = await fetchRange(src, sym, itv, from, now, prog); had = from; }
    else { const last = C[C.length - 1].t, jobs = []; if (had > from + iv) jobs.push([from, C[0].t]); if (now - last >= 2 * iv) jobs.push([last + iv, now]); for (const [a, b] of jobs) { C = C.concat(await fetchRange(src, sym, itv, a, b, prog)); if (a === from) had = from; } }
    C = clean(C, iv, now); if (!C.length) throw new Error(`Sin velas de ${sym.replace(/USDT$/, '')} en ${src === 'bingx' ? 'BingX' : 'Binance'}`); if (C.length > MAXN) { C = C.slice(-MAXN); had = C[0].t; } save(k, C, Math.min(had, from));
    const out = C.filter(c => c.t >= from); let gaps = 0; for (let i = 1; i < out.length; i++) if (out[i].t - out[i - 1].t > iv * 1.5) gaps++; return {C: out, gaps, src};
  }
  /* Velas de 1 minuto de las velas donde se tocó stop y objetivo a la vez. list: [[sym, t]…] → {sym: {t: velas}} */
  async function fine(src, itv, list, max, prog) { const iv = IV[itv], out = {}, L = list.slice(0, max || 150); let i = 0, n = 0; const one = async () => { while (i < L.length) { const [sym, t] = L[i++]; try { const m = []; for (let a = t; a < t + iv; a += 1000 * 6e4) m.push(...(src === 'bingx' ? await bx(sym, '1m', a, Math.min(t + iv, a + 1000 * 6e4) - 1) : (await bin(sym, '1m', a, Math.min(t + iv, a + 1000 * 6e4) - 1)).map(binC))); const c = m.filter(x => x.t >= t && x.t < t + iv).sort((x, y) => x.t - y.t); if (c.length >= Math.min(iv / 6e4, 5)) (out[sym] = out[sym] || {})[t] = c; } catch {} if (prog) prog(++n / L.length); if (src === 'bingx') await wait(1050); } }; await Promise.all(Array.from({length: src === 'bingx' ? 1 : 5}, one)); return out; }

  /* ── Proceso aparte ── */
  let W = null, wid = 0; const pend = new Map();
  function worker() { if (W) return W; W = new Worker('botlab-worker.js'); W.onmessage = e => { const m = e.data, p = pend.get(m.id); if (!p) return; if (m.tick != null) { p.tick && p.tick(m.tick); return; } pend.delete(m.id); m.ok ? p.res(m.res) : p.rej(new Error(m.error)); }; W.onerror = ev => { const er = new Error('El proceso de cálculo se detuvo' + (ev && ev.message ? ': ' + ev.message : '')); for (const p of pend.values()) p.rej(er); pend.clear(); try { W.terminate(); } catch {} W = null; sent.clear(); }; return W; }
  const call = (msg, tr, tick) => new Promise((res, rej) => { const id = ++wid; pend.set(id, {res, rej, tick}); try { worker().postMessage(Object.assign({id}, msg), tr || []); } catch (e) { pend.delete(id); rej(e); } });
  const sent = new Set();
  let idleT = 0, jobs = 0; const rest = () => { clearTimeout(idleT); idleT = setTimeout(() => { if (!jobs && W) { W.terminate(); W = null; } }, 120000); }; // sin uso 2 min: se apaga y devuelve la memoria
  function job(op, bySym, spec, o) { jobs++; clearTimeout(idleT); return job0(op, bySym, spec, o).finally(() => { jobs--; rest(); }); }
  async function job0(op, bySym, spec, o) { // manda las velas una sola vez y corre la prueba allá
    o = o || {}; const keys = {}; worker(); for (const [sym, C] of Object.entries(bySym)) keys[sym] = [o.src || 'binance', sym, spec.interval, C.length, C[0].t, C[C.length - 1].t].join('|');
    const have = new Set(await call({op: 'has', keys: Object.values(keys)})); for (const [sym, C] of Object.entries(bySym)) if (!have.has(keys[sym])) { const f = pack(C); await call({op: 'set', key: keys[sym], buf: f}, [f.buffer]); }
    return call({op, keys, spec: JSON.parse(JSON.stringify(spec)), users: o.users || null, fine: o.fine || null}, null, o.tick);
  }
  function cancel() { if (!W) return; W.terminate(); W = null; for (const p of pend.values()) p.rej(new Error('Cancelado')); pend.clear(); sent.clear(); }
  root.CCTBotData = {get, fine, job, cancel, maxDays, IV, _pack: pack, _unpack: unpack, _clean: clean};
  if (typeof module === 'object' && module.exports) module.exports = root.CCTBotData;
})(typeof window !== 'undefined' ? window : globalThis);
