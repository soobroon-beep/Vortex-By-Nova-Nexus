/* VORTEX · Screener propio: el motor que lee un screener creado por el usuario (reglas o un indicador con señales) y dice qué moneda da señal.
   Lo usan la app (screener.js, scr-maker.js) y el servidor (scripts/scr-mine.js), para que el panel y los avisos digan lo mismo.
   Un screener: {id, name, long: [condición], short: [condición], inputs: {sid: ajustes del indicador}, av: {on, h1, h4}, at}.
   Las condiciones son las de Nova Bot Lab (botlab-engine.js); un indicador es la condición «su señal está activa».
   Una señal nace en la vela donde se empiezan a cumplir TODAS las condiciones de un lado (long y short no se mezclan). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./botlab-engine.js'), require('./botlab-optimizer.js')); else root.CCTScrCore = factory(root.CCTBotLab, root.CCTBotOpt);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (B, O) {
  'use strict';
  const MAX = 10, MAX_COND = 6, SIG_BARS = 5, LOOK = 400;
  /* Lo que se puede usar en una regla. t: 'sig' = señal sí/no · 'px' = se compara con el precio · 'osc' = se compara con un número */
  const OPS = {
    close: ['Precio de cierre', 'px', 'Precio'], hh: ['Máximo de las velas anteriores', 'px', 'Precio'], ll: ['Mínimo de las velas anteriores', 'px', 'Precio'],
    ema: ['EMA', 'px', 'Medias y bandas'], sma: ['SMA', 'px', 'Medias y bandas'], bbUp: ['Bollinger superior', 'px', 'Medias y bandas'], bbMid: ['Bollinger media', 'px', 'Medias y bandas'], bbLo: ['Bollinger inferior', 'px', 'Medias y bandas'],
    rsi: ['RSI', 'osc', 'Fuerza', 30], macd: ['MACD', 'osc', 'Fuerza', 0], macdSignal: ['Señal del MACD', 'osc', 'Fuerza', 0], macdHist: ['Histograma del MACD', 'osc', 'Fuerza', 0], adx: ['ADX', 'osc', 'Fuerza', 25],
    volRatio: ['Volumen contra su media', 'osc', 'Volumen', 1.5],
    novaSigBuy: ['Señal LONG de Nova Nexus', 'sig', 'Nova Nexus'], novaSigSell: ['Señal SHORT de Nova Nexus', 'sig', 'Nova Nexus'],
    novaBull: ['Precio sobre la nube', 'sig', 'Nova Nexus', 0, 1], novaRange: ['Mercado en rango', 'sig', 'Nova Nexus', 0, 1], novaOsc: ['Nova Oscillator', 'osc', 'Nova Nexus', 0, 1], novaFlux: ['Money flow', 'osc', 'Nova Nexus', 0, 1]
  };
  const PRO = k => !!(OPS[k] && OPS[k][4]); // lecturas de Nova Nexus que son del plan Infinity (sus señales LONG/SHORT ya vienen en el Screener)
  const CMP = {gt: 'mayor que', lt: 'menor que', crossUp: 'cruza hacia arriba', crossDown: 'cruza hacia abajo'};
  const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n), num = v => typeof v === 'number' && Number.isFinite(v);
  function op1(o) { // operando limpio o null
    if (!o || typeof o !== 'object') return null;
    if (o.k === 'num') return num(+o.v) ? {k: 'num', v: +o.v} : null;
    if (o.k === 'user') { const sid = String(o.sid || ''), src = String(o.src || ''); return sid && src && sid.length < 160 && src.length < 200 ? {k: 'user', sid, src, sname: str(o.sname, 80), sl: str(o.sl, 120)} : null; }
    const k = o.k === 'novaBuy' ? 'novaSigBuy' : o.k === 'novaSell' ? 'novaSigSell' : o.k; if (!Object.prototype.hasOwnProperty.call(OPS, k)) return null;
    const p = (B.OPERANDS[k] || {}).p || {}, r = {k}; for (const q in p) { const v = o[q] == null || o[q] === '' ? p[q] : +o[q]; if (!num(v) || v <= 0 || v > 500) return null; r[q] = q === 'd' ? v : Math.max(1, Math.round(v)); } return r;
  }
  const isSig = o => !!o && (o.k === 'user' || (OPS[o.k] && OPS[o.k][1] === 'sig'));
  function cond1(c) {
    if (!c || typeof c !== 'object') return null; const a = op1(c.a); if (!a || a.k === 'num') return null; if (isSig(a)) return {a, op: 'is'};
    const op = c.op === 'gte' ? 'gt' : c.op === 'lte' ? 'lt' : c.op, b = op1(c.b); return CMP[op] && b && !isSig(b) ? {a, op, b} : null;
  }
  const sidsOf = d => [...new Set([...d.long, ...d.short].flatMap(c => [c.a, c.b]).filter(o => o && o.k === 'user').map(o => o.sid))];
  function norm(x) { // un screener limpio; null si no tiene ninguna condición que sirva
    if (!x || typeof x !== 'object') return null; const L = a => (Array.isArray(a) ? a : []).map(cond1).filter(Boolean).slice(0, MAX_COND), long = L(x.long), short = L(x.short); if (!long.length && !short.length) return null;
    const av = x.av || {}, d = {id: /^[a-z0-9]{4,24}$/.test(x.id) ? x.id : '', name: str(x.name, 40) || 'Mi screener', long, short, inputs: {}, av: {on: av.on === true, h1: av.h1 !== false, h4: av.h4 !== false}, at: +x.at || 0};
    for (const s of sidsOf(d)) { const i = x.inputs && x.inputs[s]; if (i && typeof i === 'object' && JSON.stringify(i).length < 8000) d.inputs[s] = i; } return d;
  }
  /* Plan que hace falta para usarlo: lo mismo que pide el indicador en el gráfico */
  const needs = d => [...d.long, ...d.short].some(c => [c.a, c.b].some(o => o && (PRO(o.k) || (o.k === 'user' && /^cat:/.test(o.sid) && o.sid !== 'cat:nova-lite')))) ? 'infinity' : 'plus';
  const opTxt = o => o.k === 'num' ? String(o.v) : o.k === 'user' ? `${o.sname || 'Indicador'}: ${String(o.sl || '').replace(/^(Alerta|Forma|Etiqueta) /, '') || 'su señal'}` : OPS[o.k][0] + (o.n && o.d ? ` (${o.n}, ${o.d})` : o.n ? ' ' + o.n : o.f ? ` (${o.f}, ${o.s}, ${o.g})` : '');
  const condTxt = c => c.op === 'is' ? opTxt(c.a) : `${opTxt(c.a)} ${CMP[c.op]}${/^cross/.test(c.op) ? ' de' : ''} ${opTxt(c.b)}`;
  const describe = d => [d.long.length ? 'Long: ' + d.long.map(condTxt).join(' y ') : '', d.short.length ? 'Short: ' + d.short.map(condTxt).join(' y ') : ''].filter(Boolean).join('. ') + '.';
  /* El short al revés del long (y viceversa). Las señales de un indicador propio no tienen contraria conocida: se quedan fuera. */
  const SW = {gt: 'lt', lt: 'gt', crossUp: 'crossDown', crossDown: 'crossUp'}, SK = {hh: 'll', ll: 'hh', bbUp: 'bbLo', bbLo: 'bbUp', novaSigBuy: 'novaSigSell', novaSigSell: 'novaSigBuy'};
  function mirror(list) {
    return list.map(c => { if (c.a.k === 'user' || c.a.k === 'novaBull') return null; const s = o => Object.assign({}, o, SK[o.k] ? {k: SK[o.k]} : {}); if (c.op === 'is') return {a: s(c.a), op: 'is'}; if (/^(adx|volRatio)$/.test(c.a.k)) return JSON.parse(JSON.stringify(c)); // fuerza y volumen valen igual para los dos lados
      const b = c.b.k === 'num' ? {k: 'num', v: c.a.k === 'rsi' ? 100 - c.b.v : c.b.v ? -c.b.v : 0} : s(c.b); return {a: s(c.a), op: SW[c.op], b}; }).filter(Boolean); }

  /* Series de los indicadores del screener en estas velas. run(sid, ajustes) → resultado del indicador (pine.js o la librería) */
  async function userSeries(d, n, run) {
    const out = {}, ops = [...d.long, ...d.short].flatMap(c => [c.a, c.b]).filter(o => o && o.k === 'user');
    for (const sid of sidsOf(d)) { const r = await run(sid, d.inputs[sid] || {}); if (!r || !r.ok) throw new Error((r && r.error && r.error.msg) || 'El indicador no se pudo calcular');
      const src = O.extractSources(r, n); for (const o of ops) if (o.sid === sid) { const f = O.pickSource(src, o, n); if (!f) throw new Error('El indicador ya no marca «' + (o.sl || o.src) + '»'); out[sid + '|' + o.src] = f.series; } }
    return out;
  }
  /* Señal vigente: la que nació más tarde. ago = velas desde que nació; on = todavía se cumple */
  /* «Señal LONG/SHORT de Nova Nexus» en una regla = la del Screener de Nova Nexus (misma cuenta que screener.js) */
  const SCR = {cooldown: 0, minScore: 1, hl2Range: true}, ctxOf = env => ({cache: {}, nova: env.nova, user: env.user || {}, scr: {cache: {}, nova: env.nova && {compute: cs => env.nova.compute(cs, SCR)}, user: {}}});
  function evalSide(list, C, ctx) {
    if (!list.length) return null; const N = C.length, ok = i => i >= 0 && list.every(c => B.condOk(c, i, C, /^novaSig/.test(c.a.k) ? ctx.scr : ctx)), last = N - 1, on = ok(last); let i = last;
    if (!on) { while (i > last - SIG_BARS && !ok(i)) i--; if (i <= last - SIG_BARS) return null; }
    const lim = Math.max(0, N - LOOK); while (i > lim && ok(i - 1)) i--; if (!on && last - i >= SIG_BARS) return null; return {i, ago: last - i, on, max: i === lim};
  }
  function signal(C, d, env) {
    if (!C || C.length < 60) return null; const ctx = ctxOf(env), l = evalSide(d.long, C, ctx), s = evalSide(d.short, C, ctx); if (!l && !s) return null; if (l && s && l.i === s.i) return null; // los dos lados a la vez: no dice nada
    const x = !s || (l && l.i > s.i) ? l : s; return {side: x === l ? 'buy' : 'sell', ago: x.ago, age: x.ago + 1, left: Math.max(0, SIG_BARS - x.ago), on: x.on, more: x.max, price: C[x.i].c, score: 0, mine: true};
  }
  const count = (C, d, env) => { const ctx = ctxOf(env), n = L => { let k = 0, p = false; if (L.length) for (let i = 50; i < C.length; i++) { const o = L.every(c => B.condOk(c, i, C, /^novaSig/.test(c.a.k) ? ctx.scr : ctx)); if (o && !p) k++; p = o; } return k; }; return {long: n(d.long), short: n(d.short)}; };
  /* Junta lo de dos dispositivos: de cada screener gana el cambio más nuevo; lo borrado se queda borrado */
  function merge(a, b) { const m = new Map(); for (const x of [...(a || []), ...(b || [])]) { if (!x || !x.id) continue; const y = m.get(x.id); if (!y || (+x.at || 0) > (+y.at || 0)) m.set(x.id, x); } return [...m.values()].map(x => x.del ? {id: x.id, del: 1, at: +x.at || 0} : norm(x)).filter(x => x && x.id).sort((x, y) => x.id < y.id ? -1 : 1); }
  const SYS = () => `Conviertes lo que un trader quiere encontrar en un screener de criptomonedas en reglas JSON. Responde SOLO con un objeto JSON, sin texto extra, de una de estas dos formas:
1) Si no se entiende qué busca: {"ask":"una sola pregunta corta en español"}
2) Si se entiende: {"name":"nombre corto en español","long":[COND],"short":[COND]}
COND = {"a":OP,"op":"gt|lt|crossUp|crossDown","b":OP}. Si "a" es una señal: {"a":OP,"op":"is"}. Todas las condiciones de una lista se cumplen a la vez. Máximo ${MAX_COND} por lista.
OP = {"k":clave, parámetros}. Número fijo: {"k":"num","v":30}. Claves: ${Object.entries(OPS).map(([k, v]) => `${k} (${v[0]}${v[1] === 'sig' ? ', señal' : ''}${(B.OPERANDS[k] || {}).p ? ', parámetros ' + JSON.stringify(B.OPERANDS[k].p) : ''})`).join('; ')}.
"long" son oportunidades de compra y "short" de venta. Si solo pide un lado, deja la otra lista vacía. Si no dice lado, llena las dos con reglas contrarias. No agregues condiciones que no pidió. volRatio es cuántas veces su volumen medio (1.5 = 50 % más). Si pide algo que no se puede medir con estas claves, usa "ask" para decirlo y proponer lo más parecido.`;
  function fromAI(txt) { const m = /\{[\s\S]*\}/.exec(String(txt || '')); if (!m) return null; let j; try { j = JSON.parse(m[0]); } catch { return null; } if (j.ask) return {ask: str(j.ask, 300)}; const raw = (j.long || []).length + (j.short || []).length, d = norm(j); return d && d.long.length + d.short.length === Math.min(raw, 2 * MAX_COND) ? {d} : null; } // si perdió una condición, no se acepta a medias
  return {MAX, MAX_COND, SIG_BARS, OPS, CMP, PRO, isSig, norm, cond1, needs, sidsOf, describe, condTxt, mirror, userSeries, signal, count, merge, SYS, fromAI};
});
