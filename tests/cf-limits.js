/* Los límites reales de Cloudflare (plan gratis) sobre el servidor de avisos, para probarlo sin publicarlo:
   · 32 ejecuciones del Worker por petición o ronda (cada llamada por el enlace a sí mismo cuenta) · 50 conexiones externas por ejecución.
   Al pasarse, la llamada falla, igual que en producción. Uso: const L = limits(w, env); env.SELF = L.SELF; await L.run(() => w.tick(env)); L.max */
const {AsyncLocalStorage} = require('node:async_hooks');
module.exports = function limits(w, env, {invocations = 32, external = 50} = {}) {
  const als = new AsyncLocalStorage(), max = {inv: 0, ext: 0, denied: 0};
  return {max,
    run: fn => als.run({root: {inv: 1}, ext: 0}, fn),
    SELF: {fetch(url, init) { const c = als.getStore(); if (!c) throw new Error('fuera de una ronda'); if (c.root.inv >= invocations) { max.denied++; return Promise.reject(new Error('Too many Worker invocations')); } c.root.inv++; max.inv = Math.max(max.inv, c.root.inv); return als.run({root: c.root, ext: 0}, () => w.default.fetch(new Request(url, init), env)); }},
    fetch: real => (url, o) => { const c = als.getStore(); if (c) { if (c.ext >= external) { max.denied++; return Promise.reject(new Error('Too many subrequests')); } c.ext++; max.ext = Math.max(max.ext, c.ext); } return real(url, o); }
  };
};
