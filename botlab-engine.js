/* NOVA BOT LAB · motor de estrategias y backtest (puro, sin DOM; se prueba en tests/botlab.test.js).
   Reglas de honestidad del motor:
   · Las señales se evalúan SOLO con velas ya cerradas (índice i) y la orden se ejecuta en la APERTURA de la vela siguiente (i+1): no hay look-ahead.
   · Stop loss / take profit se simulan dentro de la vela; si en una misma vela se tocan ambos, se asume que se tocó primero el STOP (caso conservador).
   · Se descuentan comisión por lado y deslizamiento (slippage) en cada ejecución. Sin apalancamiento por defecto.
   · Futuros: cada 8 h abiertas (00, 08 y 16 UTC) se cobra financiación (0.01 % del valor), siempre en contra: es lo más común y así nunca se infla el resultado.
   · Los indicadores usados son causales (cada valor solo usa datos hasta su vela). Los de Nova Nexus se leen con un adaptador de solo lectura.
   · El histórico se divide por tiempo en entrenamiento (60 %) / validación (20 %) / prueba (20 %); las métricas se reportan por tramo. Un resultado en datos históricos NO es una predicción ni una ganancia real. */
(function (root) {
  'use strict';
  const KD = () => root.CCTBotKinds || (typeof module === 'object' && module.exports && typeof require === 'function' ? require('./botlab-kinds.js') : null); // bots DCA y Grid
  const NA = null, isNum = x => typeof x === 'number' && Number.isFinite(x);
  const IV_MS = {'1m': 6e4, '3m': 18e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '2h': 72e5, '4h': 144e5, '6h': 216e5, '8h': 288e5, '12h': 432e5, '1d': 864e5, '3d': 2592e5, '1w': 6048e5};

  /* ───────── Indicadores causales ───────── */
  function ema(v, n) { const o = new Array(v.length).fill(NA), k = 2 / (n + 1); let e = NA, c = 0, s = 0; for (let i = 0; i < v.length; i++) { if (!isNum(v[i])) continue; if (e === NA) { s += v[i]; c++; if (c === n) { e = s / n; o[i] = e; } } else { e = v[i] * k + e * (1 - k); o[i] = e; } } return o; }
  function sma(v, n) { const o = new Array(v.length).fill(NA); let s = 0, c = 0; const q = []; for (let i = 0; i < v.length; i++) { if (!isNum(v[i])) { s = 0; c = 0; q.length = 0; continue; } q.push(v[i]); s += v[i]; if (q.length > n) s -= q.shift(); if (q.length === n) o[i] = s / n; } return o; }
  function rma(v, n) { const o = new Array(v.length).fill(NA); let r = NA, c = 0, s = 0; for (let i = 0; i < v.length; i++) { if (!isNum(v[i])) continue; if (r === NA) { s += v[i]; c++; if (c === n) { r = s / n; o[i] = r; } } else { r = (r * (n - 1) + v[i]) / n; o[i] = r; } } return o; }
  function rsi(cl, n) { const g = [NA], l = [NA]; for (let i = 1; i < cl.length; i++) { const d = cl[i] - cl[i - 1]; g.push(Math.max(d, 0)); l.push(Math.max(-d, 0)); } const ag = rma(g, n), al = rma(l, n); return cl.map((_, i) => ag[i] === NA || al[i] === NA ? NA : al[i] === 0 ? 100 : 100 - 100 / (1 + ag[i] / al[i])); }
  const trueRange = c => c.map((x, i) => i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c)));
  const atr = (c, n) => rma(trueRange(c), n);
  function macd(cl, f, s, g) { const ef = ema(cl, f), es = ema(cl, s), line = cl.map((_, i) => ef[i] !== NA && es[i] !== NA ? ef[i] - es[i] : NA), first = line.findIndex(isNum), sig = new Array(cl.length).fill(NA); if (first >= 0) { const e = ema(line.slice(first), g); e.forEach((x, i) => { sig[first + i] = x; }); } return {line, sig, hist: line.map((x, i) => x !== NA && sig[i] !== NA ? x - sig[i] : NA)}; }
  function bb(cl, n, d) { const m = sma(cl, n), up = [], lo = []; for (let i = 0; i < cl.length; i++) { if (m[i] === NA) { up.push(NA); lo.push(NA); continue; } let s = 0; for (let j = i - n + 1; j <= i; j++) s += (cl[j] - m[i]) ** 2; const sd = Math.sqrt(s / n); up.push(m[i] + d * sd); lo.push(m[i] - d * sd); } return {mid: m, up, lo}; }
  function adx(c, n) { const N = c.length, pdm = [0], mdm = [0]; for (let i = 1; i < N; i++) { const up = c[i].h - c[i - 1].h, dn = c[i - 1].l - c[i].l; pdm.push(up > dn && up > 0 ? up : 0); mdm.push(dn > up && dn > 0 ? dn : 0); } const tr = rma(trueRange(c), n), p = rma(pdm, n), m = rma(mdm, n); const dx = c.map((_, i) => tr[i] === NA || !tr[i] ? NA : (() => { const pi = 100 * p[i] / tr[i], mi = 100 * m[i] / tr[i]; return pi + mi === 0 ? 0 : 100 * Math.abs(pi - mi) / (pi + mi); })()); return rma(dx.map(x => x === NA ? NA : x), n); }
  /* Máximo / mínimo de las N velas ANTERIORES (sin la actual): con la actual incluida, «el precio cruza el máximo de N velas» era imposible y esos bots nunca operaban */
  function slide(v, n, up) { const o = new Array(v.length).fill(NA), q = []; let h = 0; for (let i = 0; i < v.length; i++) { if (i >= n) { while (q[h] < i - n) h++; o[i] = v[q[h]]; } while (q.length > h && (up ? v[q[q.length - 1]] <= v[i] : v[q[q.length - 1]] >= v[i])) q.pop(); q.push(i); } return o; } // en una sola pasada (con años de velas, lo anterior tardaba demasiado)
  const highest = (v, n) => slide(v, n, true);
  const lowest = (v, n) => slide(v, n, false);
  const FUND_MS = 288e5, FUND_PCT = .01, fundTimes = (a, b) => Math.max(0, Math.floor(b / FUND_MS) - Math.floor(a / FUND_MS)); // cobros de financiación entre dos momentos

  /* ───────── Operandos (lo que puede compararse en una condición) ───────── */
  const OPERANDS = { // etiqueta, parámetros por defecto
    close: {label: 'Precio de cierre'}, open: {label: 'Apertura'}, high: {label: 'Máximo'}, low: {label: 'Mínimo'}, volume: {label: 'Volumen'},
    ema: {label: 'EMA', p: {n: 20}}, sma: {label: 'SMA', p: {n: 50}}, rsi: {label: 'RSI', p: {n: 14}}, atr: {label: 'ATR', p: {n: 14}}, adx: {label: 'ADX', p: {n: 14}},
    macd: {label: 'MACD (línea)', p: {f: 12, s: 26, g: 9}}, macdSignal: {label: 'MACD (señal)', p: {f: 12, s: 26, g: 9}}, macdHist: {label: 'MACD (histograma)', p: {f: 12, s: 26, g: 9}},
    bbUp: {label: 'Banda de Bollinger superior', p: {n: 20, d: 2}}, bbMid: {label: 'Banda de Bollinger media', p: {n: 20, d: 2}}, bbLo: {label: 'Banda de Bollinger inferior', p: {n: 20, d: 2}},
    volRatio: {label: 'Volumen ÷ su media', p: {n: 20}}, hh: {label: 'Máximo de las N velas anteriores', p: {n: 20}}, ll: {label: 'Mínimo de las N velas anteriores', p: {n: 20}}, num: {label: 'Número', p: {v: 0}},
    novaBuy: {label: 'Señal de COMPRA de Nova Nexus (1 = hay señal en esa vela)', nova: true}, novaSell: {label: 'Señal de VENTA de Nova Nexus (1 = hay señal)', nova: true},
    user: {label: 'Indicador mío (señal o serie)', user: true},
    novaSigBuy: {label: 'Señal LONG del indicador Nova Nexus', nova: true}, novaSigSell: {label: 'Señal SHORT del indicador Nova Nexus', nova: true},
    atlasBuy: {label: 'Atlas: entrar LONG'}, atlasSell: {label: 'Atlas: entrar SHORT'}, atlasUp: {label: 'Atlas: la IA ve tendencia alcista'}, atlasDown: {label: 'Atlas: la IA ve tendencia bajista'},
    novaScore: {label: 'Puntaje de la señal de Nova Nexus (1–5; 0 = sin señal)', nova: true}, novaRange: {label: 'Nova Nexus: mercado en RANGO (ADX < 25; 1 = sí)', nova: true}, novaOsc: {label: 'Nova Oscillator', nova: true}, novaFlux: {label: 'Flujo de dinero de Nova Nexus', nova: true}, novaAdx: {label: 'ADX de Nova Nexus', nova: true}, novaBull: {label: 'Nova Nexus: precio sobre la nube EMA (1 = sí)', nova: true}
  };
  const OPS = {gt: 'es mayor que', lt: 'es menor que', gte: 'es mayor o igual que', lte: 'es menor o igual que', crossUp: 'cruza hacia ARRIBA a', crossDown: 'cruza hacia ABAJO a', is: 'está activa'};
  const key = o => o.k + ':' + JSON.stringify(Object.keys(o).filter(x => x !== 'k').sort().map(x => [x, o[x]]));

  function series(C, o, ctx) { // serie del operando sobre todas las velas (cacheada por contexto)
    const W = ctx.ref || (ctx.ref = new WeakMap()), hit = W.get(o); if (hit) return hit;
    const id = key(o); if (ctx.cache[id]) { W.set(o, ctx.cache[id]); return ctx.cache[id]; } let s;
    const cl = () => C.map(x => x.c), P = Object.assign({}, (OPERANDS[o.k] || {}).p || {}, o);
    switch (o.k) {
      case 'close': s = cl(); break; case 'open': s = C.map(x => x.o); break; case 'high': s = C.map(x => x.h); break; case 'low': s = C.map(x => x.l); break; case 'volume': s = C.map(x => x.v); break;
      case 'ema': s = ema(cl(), P.n); break; case 'sma': s = sma(cl(), P.n); break; case 'rsi': s = rsi(cl(), P.n); break; case 'atr': s = atr(C, P.n); break; case 'adx': s = adx(C, P.n); break;
      case 'macd': s = macd(cl(), P.f, P.s, P.g).line; break; case 'macdSignal': s = macd(cl(), P.f, P.s, P.g).sig; break; case 'macdHist': s = macd(cl(), P.f, P.s, P.g).hist; break;
      case 'bbUp': s = bb(cl(), P.n, P.d).up; break; case 'bbMid': s = bb(cl(), P.n, P.d).mid; break; case 'bbLo': s = bb(cl(), P.n, P.d).lo; break;
      case 'volRatio': { const m = sma(C.map(x => x.v), P.n); s = C.map((x, i) => m[i] ? x.v / m[i] : NA); break; }
      case 'hh': s = highest(C.map(x => x.h), P.n); break; case 'll': s = lowest(C.map(x => x.l), P.n); break; case 'num': s = C.map(() => +P.v); break;
      case 'user': { const u = ctx.user && ctx.user[o.sid + '|' + o.src]; if (!u) throw new Error('Falta la serie del indicador «' + (o.sname || o.sid) + '». Ejecuta el backtest desde el laboratorio.'); s = u; break; }
      default:
        if (/^atlas/.test(o.k)) { // señales que ya calculó el servidor (scripts/atlas-run.js); la fórmula es privada y no corre aquí
          const m = ctx.nova && ctx.nova.atlas && ctx.nova.atlas(ctx.sym); if (!m) throw new Error('Las señales de Atlas las calcula el servidor: este bot se mide con su simulación en vivo');
          const f = {atlasBuy: x => x.a > 0, atlasSell: x => x.a < 0, atlasUp: x => x.u, atlasDown: x => x.d}[o.k]; s = C.map(c => { const x = m.get(c.t); return x && f(x) ? 1 : 0; });
        } else if (/^nova/.test(o.k)) {
          const nn = ctx.nova && ctx.nova.compute; if (!nn) throw new Error('Nova Nexus no está disponible en este entorno');
          const r = ctx.novaRes || (ctx.novaRes = nn(C, ctx.novaOpts || {})), flat = a => C.map((_, i) => isNum(a && a[i]) ? a[i] : NA);
          s = o.k === 'novaBuy' || o.k === 'novaSigBuy' ? C.map((_, i) => (r.bySignal[i] && r.bySignal[i].side === 'buy') ? 1 : 0) : o.k === 'novaSell' || o.k === 'novaSigSell' ? C.map((_, i) => (r.bySignal[i] && r.bySignal[i].side === 'sell') ? 1 : 0)
            : o.k === 'novaScore' ? C.map((_, i) => r.bySignal[i] ? r.bySignal[i].score : 0) : o.k === 'novaRange' ? C.map((_, i) => isNum(r.adx && r.adx[i]) ? (r.adx[i] < 25 ? 1 : 0) : NA) : o.k === 'novaOsc' ? flat(r.osc) : o.k === 'novaFlux' ? flat(r.flux) : o.k === 'novaAdx' ? flat(r.adx) : C.map((_, i) => r.bull[i] ? 1 : 0);
        } else throw new Error('Operando desconocido: ' + o.k);
    }
    W.set(o, s); return (ctx.cache[id] = s);
  }
  function condOk(cond, i, C, ctx) { // ¿se cumple la condición en la vela CERRADA i?
    const a = series(C, cond.a, ctx), av = a[i]; if (!isNum(av)) return false;
    if (cond.op === 'is') return av > 0;
    const b = series(C, cond.b, ctx), bv = b[i]; if (!isNum(bv)) return false;
    switch (cond.op) {
      case 'gt': return av > bv; case 'lt': return av < bv; case 'gte': return av >= bv; case 'lte': return av <= bv;
      case 'crossUp': return i > 0 && isNum(a[i - 1]) && isNum(b[i - 1]) && a[i - 1] <= b[i - 1] && av > bv;
      case 'crossDown': return i > 0 && isNum(a[i - 1]) && isNum(b[i - 1]) && a[i - 1] >= b[i - 1] && av < bv;
    }
    return false;
  }

  /* ───────── Especificación de estrategia ───────── */
  const opText = o => { const d = OPERANDS[o.k] || {label: o.k}; if (o.k === 'user') return `${o.sname || 'Indicador mío'} · ${o.sl || o.src}`; if (o.k === 'num') return String(o.v); const P = Object.assign({}, d.p || {}, o); if (/^(ema|sma|rsi|atr|adx|volRatio|hh|ll)$/.test(o.k)) return `${d.label} ${P.n}`; if (/^macd/.test(o.k)) return `${d.label} (${P.f},${P.s},${P.g})`; if (/^bb/.test(o.k)) return `${d.label} (${P.n}, ${P.d}σ)`; return d.label; };
  const condText = c => c.op === 'is' ? `${opText(c.a)}` : `${opText(c.a)} ${OPS[c.op]} ${opText(c.b)}`;
  function defaultSpec() {
    return {v: 1, name: 'Mi bot', symbol: 'BTCUSDT', interval: '1h', sides: 'long', entry: {long: [], short: []}, exit: {long: [], short: []},
      filters: {minVolRatio: 0, minAtrPct: 0, maxAtrPct: 0, hoursUtc: null},
      risk: {capital: 10000, riskPct: 1, sizePct: 10, maxLeverage: 1, atrLen: 14, sl: {type: 'atr', v: 2}, tp: {type: 'rr', v: 2}, trail: null, maxBars: 0, minBars: 0, maxDailyLossPct: 0, maxDrawdownPct: 0},
      costs: {feePct: 0.1, slipPct: 0.05}};
  }
  function normalizeSpec(s) { const d = defaultSpec(), o = Object.assign({}, d, s || {}); o.filters = Object.assign({}, d.filters, o.filters); o.risk = Object.assign({}, d.risk, o.risk); o.costs = Object.assign({}, d.costs, o.costs); o.entry = Object.assign({long: [], short: []}, o.entry); o.exit = Object.assign({long: [], short: []}, o.exit); if (o.kind) { const K = KD(); if (K && K.DEF[o.kind]) { o[o.kind] = K.cfg(o); o.sides = o.kind === 'dca' ? o.dca.side : o.grid.dir === 'neutral' ? 'both' : o.grid.dir; } } return o; }
  function validateSpec(spec) {
    const s = normalizeSpec(spec), er = [], chkOp = (o, where) => { if (!o || !OPERANDS[o.k]) er.push(`${where}: indicador desconocido`); else if (o.k === 'user' && !(typeof o.sid === 'string' && o.sid && typeof o.src === 'string' && o.src)) er.push(`${where}: elige el indicador y su señal`); else for (const [k, v] of Object.entries(Object.assign({}, OPERANDS[o.k].p || {}, o))) if (k !== 'k' && typeof v === 'number' && (!Number.isFinite(v) || (k !== 'v' && k !== 'd' && v < 1) || v > 5000)) er.push(`${where}: valor fuera de rango (${k} = ${v})`); };
    const chk = (list, where) => list.forEach((c, i) => { if (!OPS[c.op]) er.push(`${where} #${i + 1}: operador inválido`); chkOp(c.a, `${where} #${i + 1}`); if (c.op !== 'is') chkOp(c.b, `${where} #${i + 1}`); });
    if (!/^[A-Z0-9]{5,20}$/.test(s.symbol)) er.push('Símbolo inválido (ej. BTCUSDT)'); if (s.basket != null && (!Array.isArray(s.basket) || s.basket.length < 2 || s.basket.length > 8 || s.basket.some(x => !/^[A-Z0-9]{5,20}$/.test(x)) || new Set(s.basket).size !== s.basket.length)) er.push('La cesta debe tener de 2 a 8 monedas distintas (ej. BTCUSDT, ETHUSDT)'); if (!IV_MS[s.interval]) er.push('Temporalidad no soportada');
    if (!['long', 'short', 'both'].includes(s.sides)) er.push('Dirección inválida');
    if (s.kind) { const K = KD(); if (!K || !K.DEF[s.kind]) er.push('Tipo de bot desconocido'); else er.push(...K.validate(s)); if (!(s.risk.capital >= 10)) er.push('Capital inicial inválido'); if (s.universe || s.intervals && s.intervals.length > 1) er.push('Los bots DCA y Grid usan una sola temporalidad y hasta 8 monedas'); if (!(s.costs.feePct >= 0 && s.costs.feePct <= 2) || !(s.costs.slipPct >= 0 && s.costs.slipPct <= 5)) er.push('Comisión o slippage fuera de rango'); return {ok: !er.length, errors: er}; }
    const wantL = s.sides !== 'short', wantS = s.sides !== 'long';
    if (wantL && !s.entry.long.length) er.push('Falta al menos una condición de ENTRADA para compras (largos)'); if (wantS && !s.entry.short.length) er.push('Falta al menos una condición de ENTRADA para ventas (cortos)');
    chk(s.entry.long, 'Entrada larga'); chk(s.entry.short, 'Entrada corta'); chk(s.exit.long, 'Salida larga'); chk(s.exit.short, 'Salida corta');
    const r = s.risk; if (!(r.capital >= 10)) er.push('Capital inicial inválido'); if (!(r.riskPct > 0 && r.riskPct <= 20)) er.push('Riesgo por operación debe estar entre 0 y 20 %'); if (!(r.maxLeverage >= 1 && r.maxLeverage <= 10)) er.push('Apalancamiento máximo entre 1 y 10');
    if (!r.sl && !(r.sizePct > 0 && r.sizePct <= 100)) er.push('Sin stop loss hace falta un tamaño de posición (% del capital)');
    if (r.ladder != null && !(Array.isArray(r.ladder) && r.ladder.length === 3 && r.ladder.every(x => x > 0) && r.ladder[0] < r.ladder[1] && r.ladder[1] < r.ladder[2] && r.sl && r.sl.type === 'atr')) er.push('Take profit escalonado inválido: necesita TP1 < TP2 < TP3 y un stop loss en ATR');
    if (s.universe != null && !(s.universe >= 2 && s.universe <= 50)) er.push('Las monedas del Screener deben ser de 2 a 50');
    if (r.sl && !(r.sl.v > 0)) er.push('Stop loss inválido'); if (r.tp && !(r.tp.v > 0)) er.push('Take profit inválido'); if (r.trail && !(r.trail.v > 0)) er.push('Trailing stop inválido'); if (r.minBars != null && !(r.minBars >= 0 && r.minBars <= 500)) er.push('Velas mínimas antes de cerrar por señal: entre 0 y 500');
    if (!(s.costs.feePct >= 0 && s.costs.feePct <= 2) || !(s.costs.slipPct >= 0 && s.costs.slipPct <= 5)) er.push('Comisión o slippage fuera de rango');
    return {ok: !er.length, errors: er};
  }
  function describeSpec(spec) { // texto en español con EXACTAMENTE lo que hará el bot (para que el usuario lo confirme antes de probarlo)
    const s = normalizeSpec(spec), L = [], list = (a, sep) => a.length ? a.map(condText).join(sep) : '— (ninguna)', r = s.risk;
    L.push(`**${s.name}** · ${s.universe ? `las ${s.universe} monedas del Screener (el capital se reparte por igual)` : Array.isArray(s.basket) && s.basket.length ? 'cesta de ' + s.basket.length + ' monedas (' + s.basket.map(x => x.replace(/USDT$/, '')).join(', ') + '), el capital se reparte por igual' : s.symbol} · ${s.interval} · ${s.sides === 'long' ? 'solo compras (largos)' : s.sides === 'short' ? 'solo ventas (cortos)' : 'compras y ventas'}`);
    if (s.kind && KD()) { L[0] = `**${s.name}** · bot ${s.kind === 'dca' ? 'DCA' : 'Grid'} · ${Array.isArray(s.basket) && s.basket.length ? s.basket.map(x => x.replace(/USDT$/, '')).join(', ') + ' (el capital se reparte por igual)' : s.symbol} · velas de ${s.interval}`; L.push(...KD().describe(s), `**Costos simulados:** capital ${r.capital} USDT · comisión ${s.costs.feePct} % a mercado y ${isNum(s.costs.makerPct) ? s.costs.makerPct : Math.min(.02, s.costs.feePct)} % en órdenes límite · deslizamiento ${s.costs.slipPct} % · financiación ${isNum(s.costs.fundPct) ? s.costs.fundPct : FUND_PCT} % cada 8 h.`); return L.join('\n'); }
    if (s.sides !== 'short') { L.push(`**Compra** cuando se cumplan TODAS: ${list(s.entry.long, ' Y ')}.`); L.push(`**Cierra la compra** cuando se cumpla ALGUNA: ${s.exit.long.length ? list(s.exit.long, ' O ') : 'solo por stop loss / take profit / trailing' + (r.maxBars ? ' / tiempo máximo' : '')}.`); }
    if (s.sides !== 'long') { L.push(`**Vende (corto)** cuando se cumplan TODAS: ${list(s.entry.short, ' Y ')}.`); L.push(`**Cierra el corto** cuando se cumpla ALGUNA: ${s.exit.short.length ? list(s.exit.short, ' O ') : 'solo por stop loss / take profit / trailing' + (r.maxBars ? ' / tiempo máximo' : '')}.`); }
    const f = s.filters, ev = []; if (f.minVolRatio) ev.push(`volumen < ${f.minVolRatio}× su media`); if (f.minAtrPct) ev.push(`volatilidad (ATR) < ${f.minAtrPct} % del precio`); if (f.maxAtrPct) ev.push(`volatilidad (ATR) > ${f.maxAtrPct} % del precio`); if (f.hoursUtc) ev.push(`fuera del horario ${f.hoursUtc[0]}:00–${f.hoursUtc[1]}:00 UTC`);
    L.push(`**Evita operar** cuando: ${ev.length ? ev.join('; ') : 'no hay filtros (opera siempre que se cumplan las condiciones)'}.`);
    L.push(`**Riesgo:** capital inicial ${r.capital} USDT · ${r.sl ? `arriesga ${r.riskPct} % por operación` : `usa ${r.sizePct} % del capital por operación`} · stop loss ${r.sl ? (r.sl.type === 'atr' ? `${r.sl.v}× ATR(${r.atrLen})` : `${r.sl.v} %`) : 'ninguno'} · take profit ${r.ladder ? `escalonado: al tocar TP1 (${r.ladder[0]}× ATR) el stop pasa a la entrada, al tocar TP2 (${r.ladder[1]}× ATR) pasa al TP1 y cierra en TP3 (${r.ladder[2]}× ATR)` : r.tp ? (r.tp.type === 'rr' ? `${r.tp.v}× el riesgo` : r.tp.type === 'atr' ? `${r.tp.v}× ATR` : `${r.tp.v} %`) : 'ninguno'} · trailing ${r.trail ? (r.trail.type === 'atr' ? `${r.trail.v}× ATR` : `${r.trail.v} %`) : 'no'}${r.maxBars ? ` · máx. ${r.maxBars} velas por operación` : ''}${r.minBars ? ` · la señal contraria solo cierra después de ${r.minBars} velas (el stop y el objetivo siempre están activos)` : ''}${r.maxDailyLossPct ? ` · pausa el día si pierde ${r.maxDailyLossPct} %` : ''}${r.maxDrawdownPct ? ` · se detiene si el drawdown llega a ${r.maxDrawdownPct} %` : ''}.`);
    if (s.universe) L.push('**Aprende por moneda:** el stop y el take profit de arriba son los de partida; cada día estudia miles de velas y ajusta los de cada moneda. Si una pierde 3 seguidas y su historial es malo, deja de operarla y la observa hasta que mejore.');
    if (r.flip) L.push('**Señal contraria:** si sale con una operación abierta, la cierra y abre la contraria en ese momento.');
    L.push(`**Costos simulados:** comisión ${s.costs.feePct} % por lado y slippage ${s.costs.slipPct} % y financiación ${isNum(s.costs.fundPct) ? s.costs.fundPct : FUND_PCT} % cada 8 h. ${s.universe ? 'En vivo entra al precio de cierre de la vela que marcó la señal; en el backtest, en la apertura de la siguiente.' : 'Las señales usan velas cerradas y se ejecutan en la apertura de la siguiente.'}`);
    return L.join('\n');
  }

  /* ───────── Backtest ───────── */
  function backtestKind(C, spec, opts, fee, slip) { // DCA y Grid: el mismo simulador que usa la simulación en vivo
    const K = KD(), cap = spec.risk.capital, iv = IV_MS[spec.interval], N = C.length, go = K.signals(C, spec, rsi), st = K.init(spec, cap, C[0].t), trades = [], eq = [], warnings = [], cx = {cache: {}}, e200 = series(C, {k: 'ema', n: 200}, cx), at = series(C, {k: 'atr', n: 14}, cx), ix = new Map(C.map((c, i) => [c.t, i]));
    let used = 0, minEq = cap; for (let i = 0; i < N; i++) { const c = C[i]; for (const t of K.step(st, c, iv, spec, go(i))) trades.push(t); if (st.pos || st.grid && st.grid.c.some(x => x.h)) used++; const e = K.equity(st, c.c); if (e < minEq) minEq = e; eq.push({t: c.t, e: i ? e : cap}); }
    const last = C[N - 1], o = K.openOf(st, last.c); if (o) trades.push({side: o.side, entryT: o.entryT, exitT: last.t, entry: o.entry, exit: last.c, qty: o.qty, net: o.unreal - o.fee, fees: o.fee, why: 'Fin de los datos (posición aún abierta)', open: true, fills: o.fills});
    trades.forEach((t, k) => { t.id = k + 1; t.entryBar = ix.get(t.entryT) || 0; t.exitBar = ix.get(t.exitT) || 0; t.bars = t.bars != null ? t.bars : t.exitBar - t.entryBar; t.reasonIn = spec.kind === 'dca' ? 'DCA' : 'Grid'; t.r = null; t.retPct = t.net / (t.entry * t.qty) * 100; const b = t.entryBar, ap = at[b] ? at[b] / C[b].c * 100 : null; t.ctx = {trend: isNum(e200[b]) ? (C[b].c > e200[b] ? 'alcista' : 'bajista') : 'sin dato', vol: ap == null ? 'sin dato' : ap < .3 ? 'baja' : ap < .8 ? 'media' : 'alta', hour: new Date(C[b].t).getUTCHours()}; });
    if (st.dead) warnings.push(st.dead + '.'); if (o && o.unreal < 0) warnings.push(`Al final quedó una posición abierta perdiendo ${Math.abs(Math.round(o.unreal * 100) / 100)} USDT: ya está restada del resultado.`);
    const out = finish({avoid: [], spec, bars: N, from: C[0].t, to: last.t, trades, equity: eq, warnings, halted: !!st.dead, capital: cap, interval: spec.interval, symbol: spec.symbol}, C, 1, fee, slip); out.metrics.exposurePct = used / N * 100; return out;
  }
  const utcDay = t => Math.floor(t / 864e5);
  function backtest(candles, specIn, opts) {
    opts = opts || {}; const spec = normalizeSpec(specIn), v = validateSpec(spec); if (!v.ok) throw new Error('Estrategia inválida: ' + v.errors.join('; '));
    const C = candles, N = C.length, r = spec.risk, fee = spec.costs.feePct / 100, slip = spec.costs.slipPct / 100, fundR = (isNum(spec.costs.fundPct) ? spec.costs.fundPct : FUND_PCT) / 100, ctx = {cache: {}, sym: spec.symbol, nova: opts.nova || root.NovaNexus, novaOpts: opts.novaOpts, user: opts.user || null};
    if (N < 60) throw new Error('Hacen falta al menos 60 velas para evaluar una estrategia');
    if (spec.kind) return backtestKind(C, spec, opts, fee, slip);
    const atrS = series(C, {k: 'atr', n: r.atrLen}, ctx), ema200 = series(C, {k: 'ema', n: 200}, ctx), volR = series(C, {k: 'volRatio', n: 20}, ctx);
    const trades = [], avoid = [], eq = new Array(N).fill(0), warnings = []; const out0 = {}, amb = {n: 0, ok: 0, t: []}; let cash = r.capital, pos = null, pend = null, peak = opts.peak || r.capital, halted = false, tradeFrom = opts.tradeFrom | 0, dayKey = -1, dayStartCash = cash, dayBlocked = false, start = -1;
    /* carry (paper trading): posición que YA estaba abierta al terminar la actualización anterior. Se reanuda EXACTAMENTE como quedó en la vela
       carry.lastT (sin volver a decidir su entrada): así una operación avisada no «desaparece» aunque el indicador dé otro resultado al recalcular. */
    const carry = opts.carry && isNum(opts.carry.entry) && isNum(opts.carry.qty) ? opts.carry : null, carryAt = carry ? C.findIndex(x => x.t === carry.lastT) : -1;
    if (carry && carryAt >= 0) tradeFrom = Math.max(tradeFrom, carryAt);
    const wouldEnter = i => (spec.sides !== 'short' && spec.entry.long.length && spec.entry.long.every(cd => condOk(cd, i, C, ctx))) ? 'long' : (spec.sides !== 'long' && spec.entry.short.length && spec.entry.short.every(cd => condOk(cd, i, C, ctx))) ? 'short' : null; // para marcar señales que se DESCARTARON
    const entryReason = side => (side === 'long' ? spec.entry.long : spec.entry.short).map(condText).join(' Y ');
    const close = (px, i, why, flagOpen, exitT) => { // cierra la posición con costos
      const dir = pos.side === 'long' ? 1 : -1, eT = pos.entryT != null ? pos.entryT : C[pos.bar].t, fund = pos.entry * pos.qty * fundR * fundTimes(eT, exitT || C[i].t), exitFee = px * pos.qty * fee + fund, gross = (px - pos.entry) * pos.qty * dir; cash += gross - exitFee;
      const net = gross - pos.fee - exitFee, risk = pos.risk;
      trades.push({id: trades.length + 1, side: pos.side, entryBar: pos.bar, exitBar: i, entryT: pos.entryT != null ? pos.entryT : C[pos.bar].t, exitT: exitT || C[i].t, entry: pos.entry, exit: px, qty: pos.qty, sl: pos.sl0, tp: pos.tp, gross, fees: pos.fee + exitFee, fund, net, r: risk ? net / risk : null, retPct: net / (pos.entry * pos.qty) * 100, bars: i - pos.bar, why, reasonIn: pos.reason, open: !!flagOpen, ctx: pos.ctx,
        st: flagOpen ? Object.assign({sl: pos.sl, hi: pos.hi, lo: pos.lo, fee: pos.fee, risk: pos.risk}, pos.lv ? {lv: pos.lv, step: pos.step} : {}) : undefined}); // st: estado exacto de la posición abierta (paper trading la reanuda tal cual)
      pos = null;
    };
    const mkEnter = (i, side) => { const c = C[i], ap = atrS[i] ? atrS[i] / c.c * 100 : null, hr = new Date(c.t).getUTCHours(); return {type: 'enter', side, atr: atrS[i], ref: c.c, reason: entryReason(side), ctx: {trend: isNum(ema200[i]) ? (c.c > ema200[i] ? 'alcista' : 'bajista') : 'sin dato', vol: ap == null ? 'sin dato' : ap < .3 ? 'baja' : ap < .8 ? 'media' : 'alta', hour: hr}}; };
    /* Señales con la vela cerrada i → qué hacer enseguida (entrar, salir o dar la vuelta); null = nada */
    const decide = i => {
      const c = C[i];
        if (pos) {
          const ex = pos.side === 'long' ? spec.exit.long : spec.exit.short, hit = r.minBars && i + 1 - pos.bar < r.minBars ? null : ex.find(cd => condOk(cd, i, C, ctx)); // minBars: evita abrir y cerrar enseguida por una señal contraria
          if (hit) return {type: 'exit', why: 'Regla de salida: ' + condText(hit)}; if (r.maxBars && i + 1 - pos.bar >= r.maxBars) return {type: 'exit', why: `Tiempo máximo (${r.maxBars} velas)`};
          if (r.flip) { const sd = wouldEnter(i); if (sd && sd !== pos.side) return opts.gate && opts.gate(c.t, sd) ? {type: 'exit', why: 'Señal contraria'} : Object.assign(mkEnter(i, sd), {type: 'flip', why: 'Señal contraria'}); }
        } else if (!halted && !dayBlocked) {
          const f = spec.filters, hr = new Date(c.t).getUTCHours(), ap = atrS[i] ? atrS[i] / c.c * 100 : null;
          const blocked = (f.minVolRatio && !(volR[i] >= f.minVolRatio)) || (f.minAtrPct && !(ap >= f.minAtrPct)) || (f.maxAtrPct && !(ap <= f.maxAtrPct)) || (f.hoursUtc && !(f.hoursUtc[0] <= f.hoursUtc[1] ? hr >= f.hoursUtc[0] && hr < f.hoursUtc[1] : hr >= f.hoursUtc[0] || hr < f.hoursUtc[1]));
          if (!blocked) {
            const tryS = side => { const L = side === 'long' ? spec.entry.long : spec.entry.short; return L.length && L.every(cd => condOk(cd, i, C, ctx)); };
            const sd = (spec.sides !== 'short' && tryS('long')) ? 'long' : (spec.sides !== 'long' && tryS('short')) ? 'short' : null;
            if (sd) { const why = opts.gate ? opts.gate(c.t, sd) : null; if (why) { if (avoid.length < 400 && i >= tradeFrom) avoid.push([c.t, 'Riesgo global: ' + why, sd]); } else return mkEnter(i, sd); } // gate: veto del módulo de riesgo independiente (paper trading)
          } else if (avoid.length < 400 && i >= tradeFrom) { const w = wouldEnter(i); if (w) avoid.push([c.t, f.minVolRatio && !(volR[i] >= f.minVolRatio) ? 'Volumen por debajo del mínimo' : (f.minAtrPct && !(ap >= f.minAtrPct)) || (f.maxAtrPct && !(ap <= f.maxAtrPct)) ? 'Volatilidad fuera de rango' : 'Fuera del horario permitido', w]); }
        } else if (avoid.length < 400 && i >= tradeFrom) { const w = wouldEnter(i); if (w) avoid.push([c.t, halted ? 'Bot detenido por límite de drawdown' : 'Límite de pérdida diaria alcanzado', w]); }
      return null;
    };
    /* Abre una posición a px con los niveles de la señal. ref = cierre de la vela de la señal (el indicador mide desde ahí su SL y sus TP). */
    const enter = (p, px, i, entryT) => {
      const long = p.side === 'long', d = long ? 1 : -1, a = p.atr, c = C[i], lad = r.ladder;
      const slD = r.sl ? (r.sl.type === 'atr' ? (a ? a * r.sl.v : NaN) : px * r.sl.v / 100) : NaN;
      if (r.sl && !(slD > 0)) return; /* sin ATR válido: no se opera */
      const base = lad ? p.ref : px, sl = r.sl ? base - d * slD : NA, tpD = lad ? a * lad[2] : r.tp ? (r.tp.type === 'rr' ? (r.sl ? slD * r.tp.v : NaN) : r.tp.type === 'atr' ? a * r.tp.v : px * r.tp.v / 100) : NaN, tp = isNum(tpD) && tpD > 0 ? base + d * tpD : NA;
      if (lad && !((px - sl) * d > 0)) return; // abrió con hueco más allá del stop
      let qty = r.sl ? (cash * r.riskPct / 100) / Math.abs(px - sl) : (cash * r.sizePct / 100) / px; const maxQty = cash * r.maxLeverage / (px * (1 + fee)); if (qty > maxQty) qty = maxQty;
      if (qty > 0 && isFinite(qty)) { const f = px * qty * fee; cash -= f; pos = {side: p.side, entry: px, qty, sl, sl0: sl, tp, bar: i, fee: f, risk: r.sl ? Math.abs(px - sl) * qty : null, reason: p.reason, hi: entryT ? px : c.h, lo: entryT ? px : c.l, ctx: p.ctx}; if (entryT) pos.entryT = entryT; if (lad) { pos.lv = [base + d * a * lad[0], base + d * a * lad[1]]; pos.step = 0; } if (start < 0) start = i; }
    };
    /* Stops que se mueven con los extremos hasta la vela i (rigen desde la i+1): trailing y escalonado (TP1 → entrada, TP2 → TP1). */
    const manage = i => {
      const c = C[i]; pos.hi = Math.max(pos.hi, c.h); pos.lo = Math.min(pos.lo, c.l);
      if (r.trail) { const d = r.trail.type === 'atr' ? (atrS[i] ? atrS[i] * r.trail.v : NaN) : c.c * r.trail.v / 100; if (d > 0) { if (pos.side === 'long') pos.sl = isNum(pos.sl) ? Math.max(pos.sl, pos.hi - d) : pos.hi - d; else pos.sl = isNum(pos.sl) ? Math.min(pos.sl, pos.lo + d) : pos.lo + d; } }
      if (pos.lv) { const d = pos.side === 'long' ? 1 : -1, x = d > 0 ? c.h : c.l; if ((x - pos.lv[1]) * d >= 0) { pos.step = 2; pos.sl = pos.lv[0]; } else if ((x - pos.lv[0]) * d >= 0 && pos.step < 1) { pos.step = 1; pos.sl = pos.entry; } }
    };
    const slWhy = () => pos.sl === pos.sl0 ? 'Stop loss' : pos.lv ? (pos.step === 2 ? 'Stop en TP1 (ya había tocado TP2)' : 'Stop en la entrada (ya había tocado TP1)') : 'Trailing stop';
    for (let i = 1; i < N; i++) {
      const c = C[i], dk = utcDay(c.t); if (dk !== dayKey) { dayKey = dk; dayStartCash = cash; dayBlocked = false; }
      // 1) órdenes pendientes (decididas con la vela cerrada i-1) se ejecutan en la APERTURA de i
      if (pend) {
        if ((pend.type === 'exit' || pend.type === 'flip') && pos) close(pos.side === 'long' ? c.o * (1 - slip) : c.o * (1 + slip), i, pend.why);
        if ((pend.type === 'enter' || pend.type === 'flip') && !pos && !halted) enter(pend, pend.side === 'long' ? c.o * (1 + slip) : c.o * (1 - slip), i);
        pend = null;
      }
      // 2) SL / TP dentro de la vela i (si ambos: primero el stop)
      if (pos) {
        const long = pos.side === 'long';
        const hs = isNum(pos.sl) && (long ? c.l <= pos.sl : c.h >= pos.sl), ht = isNum(pos.tp) && (long ? c.h >= pos.tp : c.l <= pos.tp), D = long ? 1 : -1;
        const lq = r.maxLeverage > 1 ? (pos.entry * D - cash / pos.qty) / (D - .005) : NaN, hl = lq > 0 && (long ? c.l <= lq : c.h >= lq) && !(hs && (pos.sl - lq) * D >= 0); // sin stop (o con el stop más lejos), el apalancamiento puede liquidar la cuenta
        let first = hs ? 'sl' : ht ? 'tp' : ''; if (hs && ht && (c.o - pos.tp) * D >= 0) first = 'tp'; else if (hs && ht && !((c.o - pos.sl) * D <= 0)) { amb.n++; const m = opts.fine && opts.fine(c.t, spec.symbol); if (m && m.length) { amb.ok++; for (const z of m) { if (long ? z.l <= pos.sl : z.h >= pos.sl) break; if (long ? z.h >= pos.tp : z.l <= pos.tp) { first = 'tp'; break; } } } else if (amb.t.length < 400) amb.t.push(c.t); } // tocó stop y objetivo en la misma vela: las velas de 1 minuto dicen cuál fue primero; sin ellas se supone el stop
        if (hl && first !== 'tp') { close(lq, i, 'LIQUIDACIÓN: se acabó el margen'); halted = true; warnings.push('El apalancamiento liquidó la cuenta el ' + new Date(c.t).toISOString().slice(0, 10) + '.'); }
        else if (first === 'sl') close(long ? Math.min(pos.sl, c.o) * (1 - slip) : Math.max(pos.sl, c.o) * (1 + slip), i, slWhy());
        else if (first === 'tp') close(long ? Math.max(pos.tp, Math.min(c.o, c.h)) : Math.min(pos.tp, Math.max(c.o, c.l)), i, pos.lv ? 'Take profit 3' : 'Take profit');
        else if (r.maxBars && i - pos.bar >= r.maxBars) { /* se cierra en la apertura de i+1 vía señal de tiempo */ }
      }
      if (i === carryAt && !pos) { // reanuda la posición abierta (su SL/TP de esta vela ya se revisó en la actualización anterior)
        const st = carry.st || {}, eb = C.findIndex(x => x.t === carry.entryT), f = isNum(st.fee) ? st.fee : carry.entry * carry.qty * fee; cash -= f;
        pos = {side: carry.side, entry: carry.entry, qty: carry.qty, sl: isNum(st.sl) ? st.sl : (isNum(carry.sl) ? carry.sl : NA), sl0: isNum(carry.sl) ? carry.sl : NA, tp: isNum(carry.tp) ? carry.tp : NA, bar: eb >= 0 ? eb : i, entryT: carry.entryT, fee: f,
          risk: isNum(st.risk) ? st.risk : (isNum(carry.sl) ? Math.abs(carry.entry - carry.sl) * carry.qty : null), reason: carry.reasonIn, hi: isNum(st.hi) ? st.hi : c.h, lo: isNum(st.lo) ? st.lo : c.l, ctx: carry.ctx}; if (Array.isArray(st.lv)) { pos.lv = st.lv; pos.step = st.step | 0; } if (start < 0) start = i;
      }
      /* live (simulación en vivo): la vela i acaba de cerrar y se decide YA, al precio de ese cierre (no una vela después).
         El stop de esta vela ya quedó movido, así que al reanudar no se repite. */
      if (opts.live && i === N - 1) {
        const nextT = c.t + (IV_MS[spec.interval] || c.t - C[i - 1].t), px = long => long ? c.c * (1 + slip) : c.c * (1 - slip);
        if (pos && i !== carryAt) manage(i);
        if (i >= tradeFrom && i !== carryAt) { const p = decide(i); if (p) { if (p.type !== 'enter' && pos) close(px(pos.side !== 'long'), i, p.why, false, nextT); if (p.type !== 'exit' && !pos && !halted) enter(p, px(p.side === 'long'), i, nextT); } }
      }
      // 3) valor de la cuenta al cierre de la vela
      let unreal = 0; if (pos) unreal = (c.c - pos.entry) * pos.qty * (pos.side === 'long' ? 1 : -1);
      if (i === N - 1 && pos) { close(c.c, i, 'Fin de los datos (posición aún abierta)', true); unreal = 0; }
      eq[i] = cash + unreal; if (eq[i] > peak) peak = eq[i];
      if (r.maxDrawdownPct && !halted && (peak - eq[i]) / peak * 100 >= r.maxDrawdownPct) { halted = true; warnings.push(`El bot se detuvo el ${new Date(c.t).toISOString().slice(0, 10)}: el drawdown alcanzó ${r.maxDrawdownPct} %.`); if (pos) pend = {type: 'exit', why: 'Límite de drawdown'}; }
      if (r.maxDailyLossPct && (dayStartCash - cash) / dayStartCash * 100 >= r.maxDailyLossPct) dayBlocked = true;
      if (pos && !pos.moved && false) {}
      // 4) stops que se mueven (en vivo, la vela de la reanudación ya se había aplicado)
      if (pos && !(opts.live && (i === carryAt || i === N - 1))) manage(i);
      // 5) señales con la vela cerrada i → orden para la apertura de i+1
      if (i < N - 1 && !pend && i >= tradeFrom) pend = decide(i); // tradeFrom: paper trading (no se decide nada antes del inicio de la sesión)
    }
    if (start < 0) start = Math.min(N - 1, 1);
    if (tradeFrom > start) start = Math.min(N - 1, tradeFrom);
    if (amb.n) out0.amb = amb;
    const out = Object.assign(out0, {avoid, spec, bars: N, from: C[0].t, to: C[N - 1].t, trades, equity: eq.map((e, i) => ({t: C[i].t, e: i === 0 ? r.capital : e})), warnings, halted, capital: r.capital, interval: spec.interval, symbol: spec.symbol});
    return finish(out, C, start, fee, slip);
  }
  function finish(out, C, start, fee, slip) {
    const {trades, warnings, spec} = out, r = spec.risk;
    out.metrics = metrics(trades, out.equity, r.capital, C, start); out.segments = segments(C, trades, out.equity, r.capital, start); out.buyHold = buyHold(C, start, r.capital, fee, slip); out.daily = dailyStats(out.equity, trades); out.breakdown = breakdown(trades);
    if (trades.length < 30) warnings.push(`Solo ${trades.length} operaciones: la muestra es demasiado pequeña para sacar conclusiones fiables.`);
    out.verdict = verdict(out); return out;
  }
  function maxDD(curve) { let pk = -Infinity, mdd = 0, mddPct = 0; for (const e of curve) { if (e > pk) pk = e; const d = pk - e; if (d > mdd) { mdd = d; mddPct = pk ? d / pk * 100 : 0; } } return {abs: mdd, pct: mddPct}; }
  function tradeStats(trades, capital) { // métricas calculadas SOLO con las operaciones (sirven por tramo)
    const n = trades.length, w = trades.filter(t => t.net > 0), l = trades.filter(t => t.net <= 0), gw = w.reduce((a, t) => a + t.net, 0), gl = -l.reduce((a, t) => a + t.net, 0), net = trades.reduce((a, t) => a + t.net, 0);
    let run = capital, curve = [capital]; for (const t of trades) { run += t.net; curve.push(run); } const dd = maxDD(curve);
    return {n, wins: w.length, losses: l.length, winRate: n ? w.length / n * 100 : null, net, retPct: net / capital * 100, profitFactor: gl > 0 ? gw / gl : (gw > 0 ? null : null), pfInf: gl === 0 && gw > 0, avgWin: w.length ? gw / w.length : null, avgLoss: l.length ? -gl / l.length : null,
      rr: w.length && l.length ? (gw / w.length) / (gl / l.length) : null, expectancy: n ? net / n : null, fees: trades.reduce((a, t) => a + t.fees, 0), maxDD: dd.abs, maxDDPct: dd.pct};
  }
  function metrics(trades, equity, capital, C, start) {
    const m = tradeStats(trades, capital), dd = maxDD(equity.map(x => x.e)), last = equity[equity.length - 1].e;
    return Object.assign(m, {capital, finalEquity: last, net: last - capital, retPct: (last - capital) / capital * 100, maxDD: dd.abs, maxDDPct: dd.pct, bars: C.length - start, days: Math.max(1, Math.round((C[C.length - 1].t - C[start].t) / 864e5)),
      exposurePct: C.length - start > 0 ? trades.reduce((a, t) => a + t.bars, 0) / (C.length - start) * 100 : 0, slipEst: null});
  }
  function segments(C, trades, equity, capital, start) { // temporal: entrenamiento 60 % · validación 20 % · prueba 20 %
    const N = C.length, span = N - start, b1 = start + Math.floor(span * .6), b2 = start + Math.floor(span * .8), mk = (name, a, b) => { const tr = trades.filter(t => t.entryBar >= a && t.entryBar < b); return Object.assign({name, from: C[a].t, to: C[b - 1].t, fromBar: a, toBar: b}, tradeStats(tr, capital)); };
    return {train: mk('Entrenamiento', start, b1), val: mk('Validación', b1, b2), test: mk('Prueba', b2, N)};
  }
  function buyHold(C, start, capital, fee, slip) {
    const e = C[Math.min(C.length - 1, start)].o * (1 + slip), x = C[C.length - 1].c * (1 - slip), qty = capital * (1 - fee) / e, final = qty * x * (1 - fee); let pk = -Infinity, mdd = 0; for (let i = start; i < C.length; i++) { const v = qty * C[i].c; if (v > pk) pk = v; if ((pk - v) / pk * 100 > mdd) mdd = (pk - v) / pk * 100; }
    return {final, retPct: (final - capital) / capital * 100, maxDDPct: mdd};
  }
  function dailyStats(equity, trades) {
    const days = new Map(); for (const p of equity) { const k = utcDay(p.t); const d = days.get(k) || {first: p.e, last: p.e, trades: 0}; d.last = p.e; days.set(k, d); } for (const t of trades) { const d = days.get(utcDay(t.exitT)); if (d) d.trades++; }
    let prev = equity[0].e, pos = 0, neg = 0, flat = 0; const ret = []; for (const [, d] of days) { const ch = d.last - prev; prev = d.last; ret.push({ch}); if (d.trades === 0 && Math.abs(ch) < 1e-9) flat++; else if (ch > 0) pos++; else if (ch < 0) neg++; else flat++; }
    return {days: days.size, pos, neg, flat};
  }
  function breakdown(trades) { // rendimiento por horario y condiciones de mercado (solo con operaciones reales del backtest)
    const g = (f) => { const m = {}; for (const t of trades) { const k = f(t); (m[k] = m[k] || {n: 0, net: 0, wins: 0}); m[k].n++; m[k].net += t.net; if (t.net > 0) m[k].wins++; } return m; };
    return {hour: g(t => Math.floor((t.ctx ? t.ctx.hour : new Date(t.entryT).getUTCHours()) / 4) * 4), trend: g(t => t.ctx ? t.ctx.trend : 'sin dato'), vol: g(t => t.ctx ? t.ctx.vol : 'sin dato'), side: g(t => t.side)};
  }
  function verdict(res) { // etiqueta honesta: diferencia lo histórico de lo confirmado fuera de muestra
    const s = res.segments, n = res.trades.length;
    if (n < 30) return {level: 'insuficiente', text: 'Muestra insuficiente (menos de 30 operaciones). No se puede concluir nada.'};
    const oos = [s.val, s.test].filter(x => x.n >= 5);
    if (!oos.length) return {level: 'insuficiente', text: 'Muy pocas operaciones fuera de entrenamiento para validar.'};
    const okV = oos.every(x => x.net > 0 && (x.profitFactor == null || x.profitFactor >= 1.1)), loss = oos.some(x => x.net <= 0);
    if (res.metrics.net <= 0) return {level: 'pierde', text: 'La estrategia pierde dinero en este histórico.'};
    if (okV) return {level: 'consistente', text: 'Positiva también en validación y prueba (fuera de entrenamiento). Sigue sin ser una garantía: confírmala en paper trading.'};
    return {level: 'no-confirmada', text: loss ? 'Gana en el histórico total pero NO se confirma en validación/prueba: posible sobreajuste.' : 'Resultado fuera de muestra débil.'};
  }

  /* ───────── Cesta: las mismas reglas en varias monedas a la vez (capital repartido por igual; cada moneda opera de forma independiente) ───────── */
  function backtestBasket(bySym, specIn, opts) {
    const spec = normalizeSpec(specIn), syms = spec.basket, n = syms.length, cap = spec.risk.capital, parts = [];
    for (const sym of syms) { const C = bySym[sym]; if (!C || C.length < 60) throw new Error('Faltan velas de ' + sym); const sp = JSON.parse(JSON.stringify(spec)); sp.symbol = sym; delete sp.basket; sp.risk.capital = cap / n; const r = backtest(C, sp, opts && opts.per ? opts.per(sym) : opts); r.trades.forEach(t => { t.sym = sym; }); r.avoid.forEach(z => z.push(sym)); parts.push(r); }
    const times = [...new Set(parts.flatMap(r => r.equity.map(p => p.t)))].sort((a, b) => a - b), last = parts.map(r => r.capital), idx = parts.map(() => 0);
    const equity = times.map(t => { let e = 0; parts.forEach((r, k) => { while (idx[k] < r.equity.length && r.equity[idx[k]].t <= t) { last[k] = r.equity[idx[k]].e; idx[k]++; } e += last[k]; }); return {t, e}; });
    const trades = parts.flatMap(r => r.trades).sort((a, b) => a.entryT - b.entryT); trades.forEach((t, i) => { t.id = i + 1; });
    const dd = maxDD(equity.map(x => x.e)), fin = equity[equity.length - 1].e, from = times[0], to = times[times.length - 1];
    const m = Object.assign(tradeStats(trades, cap), {capital: cap, finalEquity: fin, net: fin - cap, retPct: (fin - cap) / cap * 100, maxDD: dd.abs, maxDDPct: dd.pct, bars: Math.max(...parts.map(r => r.metrics.bars)), days: Math.max(1, Math.round((to - from) / 864e5)), exposurePct: parts.reduce((a, r) => a + r.metrics.exposurePct, 0) / n, slipEst: null});
    const span = to - from, b1 = from + span * .6, b2 = from + span * .8, mk = (name, a, b) => Object.assign({name, from: a, to: b, fromBar: 0, toBar: 0}, tradeStats(trades.filter(t => t.entryT >= a && t.entryT < b + (b === to ? 1 : 0)), cap));
    const segs = {train: mk('Entrenamiento', from, b1), val: mk('Validación', b1, b2), test: mk('Prueba', b2, to)};
    const sumMap = key => { const o = {}; for (const r of parts) for (const [k, v] of Object.entries(r.breakdown[key] || {})) { const x = o[k] || (o[k] = {n: 0, net: 0, wins: 0}); x.n += v.n; x.net += v.net; x.wins += v.wins; } return o; };
    const out = {avoid: parts.flatMap(r => r.avoid).sort((a, b) => a[0] - b[0]).slice(-400), spec, bars: m.bars, from, to, trades, equity, warnings: [...new Set(parts.flatMap(r => r.warnings).filter(w => !/^Solo \d+ operaciones/.test(w)))], halted: parts.some(r => r.halted), capital: cap, interval: spec.interval, symbol: syms.join(','), basket: syms,
      metrics: m, segments: segs, buyHold: {final: cap * (1 + parts.reduce((a, r) => a + r.buyHold.retPct, 0) / n / 100), retPct: parts.reduce((a, r) => a + r.buyHold.retPct, 0) / n, maxDDPct: Math.max(...parts.map(r => r.buyHold.maxDDPct))},
      daily: {days: Math.max(...parts.map(r => r.daily.days)), pos: 0, neg: 0, flat: 0}, breakdown: {hour: sumMap('hour'), trend: sumMap('trend'), vol: sumMap('vol'), side: sumMap('side')}, perSymbol: parts.map((r, k) => ({symbol: syms[k], n: r.metrics.n, retPct: r.metrics.retPct, winRate: r.metrics.winRate, maxDDPct: r.metrics.maxDDPct}))};
    { const am = {n: 0, ok: 0, t: []}; parts.forEach((r, k) => { if (r.amb) { am.n += r.amb.n; am.ok += r.amb.ok; for (const t of r.amb.t) am.t.push([syms[k], t]); } }); if (am.n) out.amb = am; }
    if (trades.length < 30) out.warnings.push(`Solo ${trades.length} operaciones en total: la muestra es demasiado pequeña para sacar conclusiones fiables.`);
    out.verdict = verdict(out); return out;
  }

  /* ───────── Plantillas para empezar ───────── */
  function safeSpec(name, interval, maxBars, both) {
    const sp = safeSpec0(name, interval, maxBars); if (!both) return sp;
    sp.sides = 'both'; sp.entry.short = [{a: {k: 'close'}, op: 'lt', b: {k: 'ema', n: 200}}, {a: {k: 'ema', n: 50}, op: 'lt', b: {k: 'ema', n: 200}}, {a: {k: 'adx', n: 14}, op: 'gt', b: {k: 'num', v: 20}}, {a: {k: 'rsi', n: 14}, op: 'crossDown', b: {k: 'num', v: 55}}];
    sp.exit.short = [{a: {k: 'close'}, op: 'crossUp', b: {k: 'ema', n: 200}}]; return sp;
  }
  function safeSpec0(name, interval, maxBars) {
    return Object.assign(defaultSpec(), {name, symbol: 'BTCUSDT', basket: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'], interval, sides: 'long',
      entry: {long: [{a: {k: 'close'}, op: 'gt', b: {k: 'ema', n: 200}}, {a: {k: 'ema', n: 50}, op: 'gt', b: {k: 'ema', n: 200}}, {a: {k: 'adx', n: 14}, op: 'gt', b: {k: 'num', v: 20}}, {a: {k: 'rsi', n: 14}, op: 'crossUp', b: {k: 'num', v: 45}}], short: []},
      exit: {long: [{a: {k: 'close'}, op: 'crossDown', b: {k: 'ema', n: 200}}], short: []},
      filters: {minVolRatio: 0, minAtrPct: 0, maxAtrPct: interval === '1h' ? 2.5 : 5, hoursUtc: null},
      risk: {capital: 10000, riskPct: 0.5, sizePct: 10, maxLeverage: 1, atrLen: 14, sl: {type: 'atr', v: 2}, tp: {type: 'rr', v: 1}, trail: null, maxBars, maxDailyLossPct: 2, maxDrawdownPct: 10}});
  }
  const NOVA8 = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'AVAXUSDT', 'LINKUSDT'];
  /* Nova Nexus + volumen ahora en ambos sentidos (antes solo compraba y casi todas las señales recientes eran de venta) */
  const novaVolBoth = sp => { sp = JSON.parse(JSON.stringify(sp)); sp.sides = 'both'; sp.entry.short = [{a: {k: 'novaSell'}, op: 'is'}, {a: {k: 'volRatio', n: 20}, op: 'gt', b: {k: 'num', v: 1}}]; sp.exit.short = [{a: {k: 'novaBuy'}, op: 'is'}]; return sp; };
  function lucasSpec(name, itv, n, T, sl, tr) {
    const s = defaultSpec(), up = {k: 'bbUp', n, d: 2.5}, lo = {k: 'bbLo', n, d: 2.5}, e = {k: 'ema', n: T};
    Object.assign(s, {name, symbol: 'BTCUSDT', basket: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT'], interval: itv, sides: 'both'});
    s.entry = {long: [{a: {k: 'close'}, op: 'crossUp', b: up}, {a: {k: 'close'}, op: 'gt', b: e}], short: [{a: {k: 'close'}, op: 'crossDown', b: lo}, {a: {k: 'close'}, op: 'lt', b: e}]};
    s.risk = Object.assign(s.risk, {capital: 10000, riskPct: 1, maxLeverage: 3, atrLen: 14, sl: {type: 'atr', v: sl}, tp: {type: 'rr', v: 2}, trail: {type: 'atr', v: tr}, maxBars: 0, maxDailyLossPct: 0, maxDrawdownPct: 25});
    s.costs = {feePct: 0.05, slipPct: 0.05}; return s;
  }
  function novaSigSpec(name, itv) {
    const s = defaultSpec(); Object.assign(s, {name, symbol: 'BTCUSDT', universe: 50, learn: 'sl', interval: itv, sides: 'both', entry: {long: [{a: {k: 'novaSigBuy'}, op: 'is'}], short: [{a: {k: 'novaSigSell'}, op: 'is'}]}, exit: {long: [], short: []}});
    s.risk = Object.assign(s.risk, {capital: 10000, riskPct: 1, maxLeverage: 5, atrLen: 14, sl: {type: 'atr', v: 1}, tp: null, ladder: [1.5, 2.5, 4], flip: true, trail: null, maxBars: 0, maxDailyLossPct: 0, maxDrawdownPct: 0});
    s.costs = {feePct: 0.05, slipPct: 0.03}; return s;
  }
  function atlasSpec(name, itv) {
    const s = defaultSpec(); Object.assign(s, {name, symbol: 'BTCUSDT', universe: 50, learn: 'atlas', interval: itv, sides: 'both', entry: {long: [{a: {k: 'atlasBuy'}, op: 'is'}], short: [{a: {k: 'atlasSell'}, op: 'is'}]}, exit: {long: [{a: {k: 'atlasDown'}, op: 'is'}], short: [{a: {k: 'atlasUp'}, op: 'is'}]}});
    s.risk = Object.assign(s.risk, {capital: 10000, riskPct: 1, maxLeverage: 5, atrLen: 100, sl: {type: 'atr', v: 4}, tp: null, trail: {type: 'atr', v: 5}, maxBars: 0, maxDailyLossPct: 0, maxDrawdownPct: 0});
    s.costs = {feePct: 0.05, slipPct: 0.03}; return s;
  }
  const kindSpec = (kind, name, o) => Object.assign(defaultSpec(), {name, kind, symbol: 'BTCUSDT', interval: '15m', costs: {feePct: .05, slipPct: .03, makerPct: .02}}, {[kind]: Object.assign({}, KD() ? KD().DEF[kind] : {}, o)});
  const PRESETS = {
    dcaBasico: () => kindSpec('dca', 'DCA con stop', {slPct: 18, stepPct: 1.8, soMax: 5}),
    dcaRsi: () => kindSpec('dca', 'DCA en caídas (RSI)', {start: 'rsi', rsiV: 32, slPct: 18, tpPct: 2}),
    gridLateral: () => kindSpec('grid', 'Grid lateral', {dir: 'neutral', rangePct: 8, n: 16}),
    gridLargo: () => kindSpec('grid', 'Grid largo', {dir: 'long', rangePct: 12, n: 20, stopPct: 6}),
    emaRsi: () => Object.assign(defaultSpec(), {name: 'EMA 20/50 + RSI', entry: {long: [{a: {k: 'ema', n: 20}, op: 'crossUp', b: {k: 'ema', n: 50}}, {a: {k: 'rsi', n: 14}, op: 'gt', b: {k: 'num', v: 50}}], short: []}, exit: {long: [{a: {k: 'ema', n: 20}, op: 'crossDown', b: {k: 'ema', n: 50}}], short: []}}),
    novaNexus: () => Object.assign(defaultSpec(), {name: 'Nova Nexus + volumen', entry: {long: [{a: {k: 'novaBuy'}, op: 'is'}, {a: {k: 'volRatio', n: 20}, op: 'gt', b: {k: 'num', v: 1}}], short: []}, exit: {long: [{a: {k: 'novaSell'}, op: 'is'}], short: []}}),
    /* «Seguro»: solo compras, solo en tendencia alcista confirmada, entrando en un retroceso que ya se recupera; stop amplio, objetivo cercano (más aciertos), riesgo bajo y freno de pérdidas. Opera poco a propósito. */
    safe1h: () => safeSpec('Seguro 1h · BTC ETH SOL BNB XRP', '1h', 36, true),
    safe4h: () => safeSpec('Seguro 4h · BTC ETH SOL BNB XRP', '4h', 18, true),
    /* Nova Nexus · iA Signals v2.7 como bot (optimizado con validación fuera de muestra en 8 monedas; ver scripts/botlab-diag.js).
       4h: compras y ventas con puntaje ≥ 4; objetivo cercano (1× ATR) y stop amplio (4× ATR): muchos aciertos y pérdidas raras pero más grandes. */
    nova27x4h: () => Object.assign(defaultSpec(), {name: 'Nova Nexus v2.7 · 4h', symbol: 'BTCUSDT', basket: NOVA8.slice(), interval: '4h', sides: 'both',
      entry: {long: [{a: {k: 'novaBuy'}, op: 'is'}, {a: {k: 'novaScore'}, op: 'gte', b: {k: 'num', v: 4}}], short: [{a: {k: 'novaSell'}, op: 'is'}, {a: {k: 'novaScore'}, op: 'gte', b: {k: 'num', v: 4}}]}, exit: {long: [], short: []},
      risk: {capital: 10000, riskPct: 2, sizePct: 10, maxLeverage: 5, atrLen: 14, sl: {type: 'atr', v: 4}, tp: {type: 'atr', v: 1}, trail: null, maxBars: 0, maxDailyLossPct: 6, maxDrawdownPct: 25}, costs: {feePct: 0.05, slipPct: 0.03}}),
    /* 1h: solo ventas (en 1 h las compras de la señal no pasaron la validación); solo en tendencia (ADX ≥ 25), cierra en la señal contraria o en SL/TP */
    nova27x1h: () => Object.assign(defaultSpec(), {name: 'Nova Nexus v2.7 · 1h cortos', symbol: 'BTCUSDT', basket: NOVA8.slice(), interval: '1h', sides: 'short',
      entry: {long: [], short: [{a: {k: 'novaSell'}, op: 'is'}, {a: {k: 'novaRange'}, op: 'lt', b: {k: 'num', v: 1}}]}, exit: {long: [], short: [{a: {k: 'novaBuy'}, op: 'is'}]},
      risk: {capital: 10000, riskPct: 2, sizePct: 10, maxLeverage: 5, atrLen: 14, sl: {type: 'atr', v: 4}, tp: {type: 'atr', v: 2.5}, trail: null, maxBars: 0, maxDailyLossPct: 6, maxDrawdownPct: 25}, costs: {feePct: 0.05, slipPct: 0.03}}),
    /* LUCAS (nov 2026, auditado con Claude): ruptura de Bollinger a favor de la tendencia, compras y ventas, 8 monedas.
       Elegido entre ~770 combinaciones (EMA, MACD, RSI, Bollinger, reversión a la media) con datos de Binance 2020-2026, validado fuera de muestra.
       Histórico 1 % riesgo: 4H +43.9 % (DD 7.1 %, PF 1.28) · 1H +37.2 % (DD 10.6 %, PF 1.16). Últimos 12 meses negativos en ambos: NO es una garantía. */
    lucas4h: () => lucasSpec('Lucas 4H', '4h', 40, 100, 2, 3.5),
    lucas1h: () => lucasSpec('Lucas 1H', '1h', 120, 400, 3, 5),
    /* PACHITA (nov 2026, con Claude): Nova Nexus · iA Signals v2.7 en 15 minutos, compras y ventas, 8 monedas.
       Elegida con datos reales de Binance (abr→nov 2026, ~20 000 velas por moneda) entre 5 900 combinaciones (scripts/pachita-opt.js):
       · Entra con la señal del indicador solo EN TENDENCIA (ADX ≥ 25), del lado correcto de la nube EMA y a favor de la tendencia mayor
         (EMA 200 sobre/bajo la EMA 800 de 15 m ≈ tendencia de 1 h y 4 h, y el precio del mismo lado de la EMA 800).
       · Zonas: stop 3× ATR, objetivo 3× ATR, máx. 96 velas (24 h). No cierra por la señal contraria (en 15 m la sacaba antes de tiempo).
       · Riesgo 1 % (dentro de tu máximo de 2 %): con 2 % la caída histórica llegaba al 25 % y el freno detenía el bot. Apalancamiento máx. 5×.
       Resultado honesto: 359 operaciones, 54 % aciertos, PF 0.96; pierde en entrenamiento y gana en validación y prueba (los últimos meses).
       En 15 m ninguna combinación de la señal quedó confirmada: es un experimento que se vigila en paper trading y se mejora solo cada noche. */
    pachita: () => { const up = (a, b) => ({a, op: 'gt', b}), dn = (a, b) => ({a, op: 'lt', b}), C = {k: 'close'}, e2 = {k: 'ema', n: 200}, e8 = {k: 'ema', n: 800};
      return Object.assign(defaultSpec(), {name: 'Pachita', symbol: 'BTCUSDT', basket: NOVA8.slice(), interval: '15m', sides: 'both',
        entry: {long: [{a: {k: 'novaBuy'}, op: 'is'}, {a: {k: 'novaRange'}, op: 'lt', b: {k: 'num', v: 1}}, {a: {k: 'novaBull'}, op: 'gte', b: {k: 'num', v: 1}}, up(e2, e8), up(C, e8)],
          short: [{a: {k: 'novaSell'}, op: 'is'}, {a: {k: 'novaRange'}, op: 'lt', b: {k: 'num', v: 1}}, {a: {k: 'novaBull'}, op: 'lt', b: {k: 'num', v: 1}}, dn(e2, e8), dn(C, e8)]},
        exit: {long: [], short: []},
        filters: {minVolRatio: 0, minAtrPct: 0, maxAtrPct: 2.5, hoursUtc: null},
        risk: {capital: 10000, riskPct: 1, sizePct: 10, maxLeverage: 5, atrLen: 14, sl: {type: 'atr', v: 3}, tp: {type: 'atr', v: 3}, trail: null, maxBars: 96, minBars: 4, maxDailyLossPct: 6, maxDrawdownPct: 25}, costs: {feePct: 0.05, slipPct: 0.03}}); },
    /* NOVA 15 minutos / 1 hora / 4 horas (dic 2026, pedidos por Víctor): copian las señales LONG/SHORT que marca el indicador Nova Nexus, sin ningún
       filtro, en las 50 monedas del Screener. SL y TP del propio indicador (1 / 1.5 / 2.5 / 4× ATR) con stop escalonado. Solo pueden aprender el stop (learn: 'sl'). */
    atlas1h: () => atlasSpec('Atlas 1 hora', '1h'), atlas4h: () => atlasSpec('Atlas 4 horas', '4h'),
    nova15m: () => novaSigSpec('Nova 15 minutos', '15m'), nova1h: () => novaSigSpec('Nova 1 hora', '1h'), nova4h: () => novaSigSpec('Nova 4 horas', '4h'),
    macdTrend: () => Object.assign(defaultSpec(), {name: 'Tendencia + MACD', entry: {long: [{a: {k: 'close'}, op: 'gt', b: {k: 'ema', n: 200}}, {a: {k: 'macd'}, op: 'crossUp', b: {k: 'macdSignal'}}], short: []}, exit: {long: [{a: {k: 'macd'}, op: 'crossDown', b: {k: 'macdSignal'}}], short: []}})
  };

  /* ¿La configuración hace que el bot abra y cierre enseguida? (objetivo pegado, trailing muy corto o salida por señal sin espera mínima)
     Devuelve la especificación corregida y la lista de cambios, o null si está bien. Lo usa la app una sola vez por cuenta. */
  function fixQuickClose(specIn) {
    const sp = JSON.parse(JSON.stringify(normalizeSpec(specIn))), r = sp.risk, ch = [];
    if (r.tp && r.tp.type === 'atr' && r.tp.v < 1.5) { ch.push(`objetivo ${r.tp.v}× ATR → 1.5× ATR`); r.tp.v = 1.5; }
    if (r.tp && r.tp.type === 'rr' && r.tp.v < 1) { ch.push(`objetivo ${r.tp.v}R → 1R`); r.tp.v = 1; }
    if (r.tp && r.tp.type === 'pct' && r.tp.v < 0.5) { ch.push(`objetivo ${r.tp.v} % → 0.5 %`); r.tp.v = 0.5; }
    if (r.sl && r.sl.type === 'atr' && r.sl.v < 1) { ch.push(`stop ${r.sl.v}× ATR → 1× ATR`); r.sl.v = 1; }
    if (r.sl && r.sl.type === 'pct' && r.sl.v < 0.3) { ch.push(`stop ${r.sl.v} % → 0.3 %`); r.sl.v = 0.3; }
    if (r.trail && r.trail.type === 'atr' && r.trail.v < 1.5) { ch.push(`trailing ${r.trail.v}× ATR → 1.5× ATR`); r.trail.v = 1.5; }
    if (r.trail && r.trail.type === 'pct' && r.trail.v < 0.5) { ch.push(`trailing ${r.trail.v} % → 0.5 %`); r.trail.v = 0.5; }
    if (r.maxBars && r.maxBars < 3) { ch.push(`tiempo máximo ${r.maxBars} → 3 velas`); r.maxBars = 3; }
    if ((sp.exit.long.length || sp.exit.short.length) && !r.minBars) { r.minBars = /^(1m|3m|5m|15m)$/.test(sp.interval) ? 4 : 2; ch.push(`la señal contraria cierra solo después de ${r.minBars} velas`); }
    return ch.length ? {spec: sp, changes: ch} : null;
  }

  for (const k of Object.keys(PRESETS)) { const f0 = PRESETS[k]; PRESETS[k] = () => { const sp = f0(); if (sp.kind) return normalizeSpec(sp); const f = fixQuickClose(sp); return f ? Object.assign(f.spec, {name: sp.name}) : sp; }; } // ninguna plantilla abre y cierra enseguida

  const api = {fixQuickClose, novaVolBoth, NOVA8, IV_MS, OPERANDS, OPS, ema, sma, rsi, atr, macd, bb, adx, backtest, backtestBasket, verdict, tradeStats, defaultSpec, normalizeSpec, validateSpec, describeSpec, condText, opText, PRESETS, series, condOk, maxDD, fundTimes, FUND_PCT, buyHold};
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CCTBotLab = api;
})(typeof self !== 'undefined' ? self : this);
