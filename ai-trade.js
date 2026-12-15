/* VORTEX · Cálculos del Chat de trading (funciones puras, se prueban en tests/ai-trade.test.js).
   La IA explica; los NÚMEROS salen de aquí:
   · readTf / verdict: lectura de 1h, 4h y diario (nube, oscilador, estructura y niveles) y si coinciden o se contradicen
   · plans: entradas, stops y objetivos posibles (con smart-box.js). La IA solo elige uno por su clave (L1, L2, S1, S2)
   · splitPlan: separa esa clave del texto que se muestra
   · check: revisión antes de entrar (verde, amarillo o rojo con sus razones)
   · similar: qué pasó las otras veces que el gráfico estaba parecido, comparado con lo normal de esa moneda
   · resolve / stats: marcador de aciertos de los planes que dio la IA
   · matchPlan / review: repaso de un trade cerrado contra su plan
   No es asesoría financiera. */
(function (root) {
  'use strict';
  const fin = Number.isFinite, node = typeof module === 'object' && module.exports;
  const SM = () => node ? require('./smart-box.js') : root.CCTSmart;
  const BR = () => node ? require('./pixel-brain.js') : root.NexusPixelBrain;
  const DR = () => node ? require('./pixel-draw.js') : root.NexusPixelDraw;
  const lastOf = a => { for (let i = (a || []).length - 1; i >= 0; i--) if (fin(a[i])) return a[i]; return null; };
  const r8 = v => +(+v).toPrecision(8);
  const pctOf = (a, b) => (a / b - 1) * 100;
  const DIR = {'1': 'alcista', '0': 'sin dirección', '-1': 'bajista'};

  /* ───────── 1h, 4h y diario ───────── */
  function readTf(cs, nova, tf) { // nova = NovaNexus.compute(cs, tus ajustes)
    if (!Array.isArray(cs) || cs.length < 60) return null;
    const px = cs[cs.length - 1].c, top = lastOf(nova && nova.emaTop), bot = lastOf(nova && nova.emaBot), hi = Math.max(top, bot), lo = Math.min(top, bot);
    const cloud = top == null || bot == null ? null : px > hi ? 1 : px < lo ? -1 : 0;
    const o3 = ((nova && nova.osc) || []).slice(-3).filter(fin), osc = o3.length === 3 ? o3[2] : null, sig = o3.length === 3 ? (o3[0] + o3[1] + o3[2]) / 3 : null;
    const oscDir = osc == null ? null : osc > sig ? 1 : osc < sig ? -1 : 0, zone = osc == null ? '' : osc >= 40 ? 'sobrecompra' : osc <= -40 ? 'sobreventa' : '';
    const flux = lastOf(nova && nova.flux), st = BR().structure(cs.slice(-300)), struct = /^ALCISTA/.test(st.bias) ? 1 : /^BAJISTA/.test(st.bias) ? -1 : 0;
    const lv = DR().levels(cs.slice(-150), 4) || {sup: [], res: []};
    const score = 2 * (cloud || 0) + struct, dir = score >= 2 ? 1 : score <= -2 ? -1 : 0; // la dirección la dan la nube y la estructura; el oscilador cambia de vela en vela y solo se informa
    return {tf, px, dir, cloud, osc: oscDir, zone, flux: flux == null ? null : Math.sign(flux), struct, sup: lv.sup[0] ? r8(lv.sup[0].p) : null, res: lv.res[0] ? r8(lv.res[0].p) : null};
  }
  function verdict(reads) { // reads: {'1h', '4h', '1d'}
    const a = reads['1h'], b = reads['4h'], c = reads['1d'], all = [a, b, c].filter(Boolean);
    if (all.length < 2) return {k: 'na', dir: 0, t: 'No hay velas suficientes para comparar temporalidades.'};
    if (all.length === 3 && a.dir && a.dir === b.dir && b.dir === c.dir) return {k: 'ok', dir: a.dir, t: `Las tres coinciden: ${DIR[a.dir]}.`};
    if (b && c && b.dir && c.dir && b.dir !== c.dir) return {k: 'clash', dir: 0, t: `4h y diario se contradicen: 4h ${DIR[b.dir]} y diario ${DIR[c.dir]}.`};
    if (b && c && b.dir && b.dir === c.dir) return {k: 'pull', dir: b.dir, t: !a ? `4h y diario coinciden: ${DIR[b.dir]}.` : a.dir ? `4h y diario van ${DIR[b.dir]}, pero 1h va en contra: puede ser un retroceso.` : `4h y diario van ${DIR[b.dir]}; 1h todavía no se decide.`};
    const up = all.filter(x => x.dir > 0).length, dn = all.filter(x => x.dir < 0).length;
    if (up && dn) return {k: 'clash', dir: 0, t: 'Las temporalidades se contradicen.'};
    return {k: 'mix', dir: 0, t: up || dn ? `Solo ${all.filter(x => x.dir).map(x => x.tf === '1d' ? 'diario' : x.tf).join(' y ')} tiene dirección (${DIR[up ? 1 : -1]}); falta que las demás confirmen.` : 'Ninguna tiene dirección clara: mercado lateral.'};
  }
  function mtfText(reads, v, fmt) { // para la IA
    const n = {'1h': '1h', '4h': '4h', '1d': 'Diario'}, w = (x, u, d, z) => x == null ? 'sin dato' : x > 0 ? u : x < 0 ? d : z;
    return ['1h', '4h', '1d'].map(k => { const r = reads[k]; return r ? `- ${n[k]}: ${DIR[r.dir]}. Precio ${w(r.cloud, 'arriba de la nube', 'debajo de la nube', 'dentro de la nube')}; oscilador en ${w(r.osc, 'compra', 'venta', 'neutral')}${r.zone ? ' (' + r.zone + ')' : ''}; flujo ${w(r.flux, 'comprador', 'vendedor', 'neutral')}; estructura ${w(r.struct, 'alcista', 'bajista', 'lateral')}; soporte ${r.sup == null ? '—' : fmt(r.sup)}; resistencia ${r.res == null ? '—' : fmt(r.res)}.` : `- ${n[k]}: sin datos.`; }).join('\n') + `\nCONCLUSIÓN (calculada): ${v.t}`;
  }

  /* ───────── Planes posibles: los calcula la app, la IA solo elige ───────── */
  function plans(cs, extra) {
    if (!Array.isArray(cs) || cs.length < 60) return [];
    const px = cs[cs.length - 1].c, A = SM().atr(cs.slice(-120)) || px * .01, lv = DR().levels(cs.slice(-200), 4) || {sup: [], res: []}, out = [];
    const add = (id, side, entry, now) => { const s = SM().suggest(cs, {side, entry, extra}); if (!s || !(s.rr >= 1) || !((s.target - entry) * side > 0) || !((entry - s.stop) * side > 0)) return; out.push({id, side, entry: r8(entry), stop: r8(s.stop), target: r8(s.target), rr: +s.rr.toFixed(2), now, why: s.why.slice(0, 3)}); };
    const sup = lv.sup.find(x => px - x.p > A * .5 && px - x.p < A * 5), res = lv.res.find(x => x.p - px > A * .5 && x.p - px < A * 5);
    add('L1', 1, px, true); if (sup) add('L2', 1, sup.p, false); add('S1', -1, px, true); if (res) add('S2', -1, res.p, false);
    return out;
  }
  const planText = (ps, fmt) => ps.length ? ps.map(p => `- ${p.id}: ${p.side > 0 ? 'LONG' : 'SHORT'} ${p.now ? 'desde el precio actual' : p.side > 0 ? 'esperando retroceso al soporte' : 'esperando rebote a la resistencia'} · entrada ${fmt(p.entry)} · stop ${fmt(p.stop)} · objetivo ${fmt(p.target)} · gana ${p.rr} por cada 1 que arriesga`).join('\n') : '(ningún plan con buena relación entre riesgo y ganancia en este momento)';
  function splitPlan(text) { // «PLAN: L2» (en cualquier línea) → {text sin esa línea, id}
    let id = null; const keep = [];
    for (const ln of String(text || '').split('\n')) { const m = /^[\s>*_`#-]*PLAN\s*[:=]\s*[*_`"«]*\s*(L1|L2|S1|S2|ESPERAR|NINGUNO)\b[^\n]{0,12}$/i.exec(ln); if (m) id = m[1].toUpperCase(); else keep.push(ln); }
    return {text: keep.join('\n').replace(/\n[\s>*_`#-]*P(L(A(N(\s*[:=][^\n]{0,10})?)?)?)?$/, '').trim(), id};
  }

  /* ───────── Revisión antes de entrar ─────────
     o: {side, entry, stop, target, reads, eventMs, eventName, liq: [{p}] | null, riskPct, lev, liqPrice, hist: {n, wr, pnl} | null, base, realRisk} */
  function check(o) {
    const it = [], dir = o.side > 0 ? 1 : -1, add = (k, s, t) => it.push({k, s, t}), R = Math.abs(o.entry - o.stop), h4 = o.reads && o.reads['4h'], d1 = o.reads && o.reads['1d'], nm = dir > 0 ? 'long' : 'short';
    if (!h4) add('trend', 'na', 'No pude leer la tendencia de 4h.');
    else if (h4.dir === dir) add('trend', 'ok', `Vas a favor de 4h (${DIR[h4.dir]})${d1 && d1.dir === dir ? ' y del diario' : d1 && d1.dir === -dir ? ', aunque el diario va en contra' : ''}.`);
    else if (h4.dir === -dir) add('trend', d1 && d1.dir === -dir ? 'bad' : 'warn', d1 && d1.dir === -dir ? `Este ${nm} va contra 4h y contra el diario.` : `Este ${nm} va contra la tendencia de 4h.`);
    else add('trend', 'warn', '4h no tiene dirección clara.');
    const rr = Math.abs(o.target - o.entry) / (R || 1);
    add('rr', rr < 1 ? 'bad' : rr < 1.5 ? 'warn' : 'ok', rr < 1 ? `Arriesgas más de lo que puedes ganar (${rr.toFixed(2)} por cada 1).` : `Puedes ganar ${rr.toFixed(2)} por cada 1 que arriesgas${rr < 1.5 ? ': lo sano es 1.5 o más' : ''}.`);
    if (o.eventMs === undefined) add('event', 'na', 'No pude leer el calendario económico.');
    else if (o.eventMs != null && o.eventMs < 8 * 36e5) { const m = Math.max(1, Math.round(o.eventMs / 6e4)); add('event', o.eventMs < 36e5 ? 'bad' : 'warn', `${o.eventName || 'Evento económico fuerte'} en ${m < 90 ? m + ' min' : Math.round(m / 60) + ' h'}: el precio puede moverse brusco.`); }
    else add('event', 'ok', 'Sin eventos económicos fuertes en las próximas 8 horas.');
    if (!o.liq) add('liq', 'na', 'Liquidaciones sin revisar: enciende el mapa para incluirlas.');
    else { const near = o.liq.find(z => Math.abs(z.p - o.stop) <= R * .25); add('liq', near ? 'warn' : 'ok', near ? 'Tu stop queda pegado a una zona de liquidaciones: ahí suele barrer el precio.' : 'Tu stop no está en una zona de liquidaciones cercana.'); }
    const rp = fin(o.realRisk) ? o.realRisk : o.riskPct;
    if (!fin(rp)) add('risk', 'na', 'No sé cuánto arriesgas: ponlo en la calculadora de riesgo.');
    else add('risk', rp > 2.05 ? 'bad' : 'ok', fin(o.realRisk) ? `Con tu posición real pierdes ${rp.toFixed(1)} % de tu cuenta en el stop${rp > 2.05 ? ': pasa del 2 %' : ''}.` : `Tu calculadora está en ${+rp.toFixed(2)} % por operación${rp > 2.05 ? ': pasa del 2 %' : ''}.`);
    if (fin(o.liqPrice) && (dir > 0 ? o.stop <= o.liqPrice : o.stop >= o.liqPrice)) add('lev', 'bad', `Con x${o.lev} te liquidan antes de tocar tu stop.`);
    if (!o.hist) add('hist', 'na', `Sin historial de ${o.base || 'esta moneda'} en Nexus Lens.`);
    else if (o.hist.n < 5) add('hist', 'na', `Solo tienes ${o.hist.n} ${o.hist.n === 1 ? 'trade' : 'trades'} de ${o.base}: aún no dice mucho.`);
    else add('hist', o.hist.pnl < 0 ? 'warn' : 'ok', `En ${o.base} llevas ${o.hist.n} trades, ${Math.round(o.hist.wr * 100)} % ganados y resultado ${o.hist.pnl < 0 ? 'negativo' : 'positivo'}.`);
    const bad = it.filter(x => x.s === 'bad').length, warn = it.filter(x => x.s === 'warn').length, lvl = bad ? 'red' : warn ? 'yellow' : 'green';
    return {lvl, items: it, t: lvl === 'red' ? (bad > 1 ? `${bad} puntos en rojo: mejor no entrar así` : 'Hay un punto en rojo: arréglalo antes de entrar') : lvl === 'yellow' ? 'Se puede, con cuidado' : 'Todo lo revisado está a favor'};
  }

  /* ───────── «¿Qué pasó las otras veces?» ─────────
     Busca en el historial las velas más parecidas a la actual (distancia a la nube, oscilador, impulso e inclinación, medidos en ATR)
     y mira qué hizo el precio después. Los casos van separados entre sí para no contar el mismo momento dos veces, y se compara con lo
     que hace esa moneda en un momento cualquiera: si la diferencia cabe en la suerte, se dice. */
  function similar(cs, nova, o) {
    o = o || {}; const H = o.bars || 24, K = o.k || 40, n = cs.length; if (n < 600) return null;
    const at = BR().atrArr(cs), F = i => { const a = at[i], b = nova.emaBase[i], b0 = nova.emaBase[i - 10], q = nova.osc[i], q1 = nova.osc[i - 1], q2 = nova.osc[i - 2]; if (![a, b, b0, q, q1, q2].every(fin) || !a) return null; return [(cs[i].c - b) / a, q, q - (q + q1 + q2) / 3, (cs[i].c - cs[i - 10].c) / a, (b - b0) / a]; };
    const now = F(n - 1); if (!now) return null; const P = [];
    for (let i = 210; i < n - 1 - H; i++) { const f = F(i); if (f) P.push({i, f}); } if (P.length < 300) return null;
    const sd = now.map((_, j) => { const m = P.reduce((s, p) => s + p.f[j], 0) / P.length; return Math.sqrt(P.reduce((s, p) => s + (p.f[j] - m) ** 2, 0) / P.length) || 1; });
    for (const p of P) { p.d = Math.sqrt(p.f.reduce((s, v, j) => s + ((v - now[j]) / sd[j]) ** 2, 0)); p.r = pctOf(cs[p.i + H].c, cs[p.i].c); }
    const cand = P.slice().sort((a, b) => a.d - b.d).slice(0, Math.ceil(P.length * .12)), pick = [];
    for (const p of cand) { if (pick.length >= K) break; if (pick.every(q => Math.abs(q.i - p.i) >= H)) pick.push(p); }
    if (pick.length < 12) return null;
    const rs = pick.map(p => p.r).sort((a, b) => a - b), q = x => rs[Math.min(rs.length - 1, Math.max(0, Math.round((rs.length - 1) * x)))], up = pick.filter(p => p.r > 0).length, base = P.filter(p => p.r > 0).length / P.length, pr = up / pick.length;
    const sig = Math.abs(pr - base) > 1.96 * Math.sqrt(base * (1 - base) / pick.length);
    return {n: pick.length, up, dn: pick.length - up, pUp: pr, base, med: q(.5), lo: q(.25), hi: q(.75), bars: H, sig, from: cs[0].t, total: n};
  }
  function similarText(s, tf) { // una frase para la IA
    return `Momentos parecidos en el historial (${tf}): de ${s.n}, ${s.up} subieron y ${s.dn} bajaron ${s.bars} velas después; movimiento típico ${s.med >= 0 ? '+' : ''}${s.med.toFixed(1)} %. Lo normal de esta moneda es subir ${Math.round(s.base * 100)} % de las veces. ${s.sig ? 'La diferencia es más grande que la suerte.' : 'La diferencia cabe en la suerte: no es una ventaja.'}`;
  }

  /* ───────── Marcador de aciertos ───────── */
  const MS = {'1m': 6e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '4h': 144e5, '1d': 864e5, '1w': 6048e5, '1M': 2592e6};
  const WAIT = 48, LIFE = 160; // velas para tocar la entrada y para llegar a objetivo o stop
  const fineTf = (age, tf) => { const L = ['1m', '5m', '15m', '1h', '4h', '1d'], own = MS[tf] || 36e5; for (const x of L) if (MS[x] <= own && age < MS[x] * 900) return x; return tf; };
  function resolve(e, cs, now) { // se vuelve a calcular desde cero cada vez: mismas velas, mismo resultado
    now = now || Date.now(); const own = MS[e.tf] || 36e5; if (!cs || !cs.length) return null;
    if (cs[0].t > e.at + own) return {st: 'na'}; // ya no hay velas de ese momento
    let live = !!e.now, inAt = e.now ? e.at : 0;
    for (const c of cs) {
      if (c.t < e.at) continue;
      if (!live) { if (c.t > e.at + own * WAIT) return {st: 'exp', end: c.t}; if (c.l <= e.e && c.h >= e.e) { live = true; inAt = c.t; } else continue; }
      else if (c.t > inAt + own * LIFE) return {st: 'exp', end: c.t};
      if (e.side > 0 ? c.l <= e.s : c.h >= e.s) return {st: 'loss', end: c.t}; // si toca los dos en la misma vela cuenta el stop
      if (e.side > 0 ? c.h >= e.t : c.l <= e.t) return {st: 'win', end: c.t};
    }
    return {st: live ? 'live' : 'wait'};
  }
  const sameIdea = (a, b) => a.key === b.key && a.tf === b.tf && a.side === b.side && Math.abs(a.e - b.e) < Math.abs(a.e - a.s) * .35;
  function stats(log) {
    const calc = a => { const w = a.filter(x => x.st === 'win'), l = a.filter(x => x.st === 'loss'), n = w.length + l.length; return {n, w: w.length, l: l.length, wr: n ? w.length / n : 0, r: w.reduce((s, x) => s + (x.rr || 1), 0) - l.length}; };
    const by = k => { const m = {}; for (const x of log) (m[k(x)] = m[k(x)] || []).push(x); return Object.entries(m).map(([n, a]) => Object.assign({k: n}, calc(a))).filter(x => x.n).sort((a, b) => b.n - a.n); };
    return Object.assign(calc(log), {open: log.filter(x => x.st === 'wait' || x.st === 'live').length, exp: log.filter(x => x.st === 'exp').length, coins: by(x => x.b), tfs: by(x => x.tf), sides: by(x => x.side > 0 ? 'Long' : 'Short')});
  }

  /* ───────── Repaso de un trade cerrado ───────── */
  function matchPlan(tr, list) { // list: [{b, side, e, s, t, at, src}] · el plan más cercano ANTES del cierre (primero tus cajas, luego los de la IA)
    const ok = (list || []).filter(p => p.b === tr.sym && (!tr.side || (tr.side === 'long') === (p.side > 0)) && p.at < tr.ts && tr.ts - p.at < 21 * 864e5 && fin(p.e) && fin(p.s) && fin(p.t));
    const near = ok.filter(p => !fin(tr.exit) || Math.abs(tr.exit - p.e) < Math.abs(p.t - p.e) * 2.5 + Math.abs(p.e - p.s) * 2);
    return near.sort((a, b) => (a.src === 'caja' ? 0 : 1) - (b.src === 'caja' ? 0 : 1) || b.at - a.at)[0] || null;
  }
  function review(tr, p, after, fmt) { // after: velas posteriores al cierre (para ver qué pasó después)
    if (!p || !fin(tr.exit)) return null; const d = p.side > 0 ? 1 : -1, R = Math.abs(p.e - p.s), rr = Math.abs(p.t - p.e) / R, x = (tr.exit - p.e) * d / R; let k, t;
    if (x >= rr * .92) { k = 'tp'; t = `Saliste en tu objetivo: ${x.toFixed(1)}R, como decía el plan.`; }
    else if (x > .15) { k = 'early'; t = `Cerraste antes del objetivo: te llevaste ${x.toFixed(1)}R de ${rr.toFixed(1)}R planeados.`; }
    else if (x >= -.15) { k = 'be'; t = 'Saliste casi en tu precio de entrada.'; }
    else if (x > -.88) { k = 'cut'; t = `Cortaste antes de tu stop: perdiste ${Math.abs(x).toFixed(1)}R en vez de 1R.`; }
    else if (x >= -1.15) { k = 'sl'; t = 'Saliste en tu stop: perdiste lo que habías planeado.'; }
    else { k = 'over'; t = `Perdiste ${Math.abs(x).toFixed(1)}R: más de lo que decía tu plan.`; }
    let later = '', lk = ''; if (k !== 'tp' && after && after.length) for (const c of after) { if (c.t <= tr.ts) continue; const s = d > 0 ? c.l <= p.s : c.h >= p.s, g = d > 0 ? c.h >= p.t : c.l <= p.t; if (s) { lk = 'stop'; later = k === 'sl' || k === 'over' ? '' : `Después el precio tocó el stop (${fmt(p.s)}): salir antes te ayudó.`; if (k !== 'sl' && k !== 'over') break; } if (g) { lk = 'tp'; later = `Después el precio sí llegó al objetivo (${fmt(p.t)}).`; break; } }
    const L = {tp: 'Repite este proceso: plan claro y salida donde tocaba.', early: lk === 'stop' ? 'Esta vez salir antes salió bien; define la regla para que no dependa del momento.' : 'Si quieres asegurar, cierra una parte y deja correr el resto hasta el objetivo.', be: 'Decide antes de entrar cuándo mueves el stop a la entrada.', cut: lk === 'tp' ? 'Deja que el stop haga su trabajo: cerrar por nervios te sacó de un trade que funcionaba.' : 'Cortar antes redujo la pérdida; anota qué viste para repetirlo con una regla.', sl: lk === 'tp' ? 'El plan se respetó. Revisa si tu stop suele quedar muy pegado.' : 'Perder 1R con plan es parte del trabajo: hiciste lo correcto.', over: 'No muevas el stop en contra: ponlo en el exchange desde que entras.'}[k];
    return {k, r: +x.toFixed(2), rr: +rr.toFixed(2), t, later, lesson: L};
  }
  const api = {readTf, verdict, mtfText, plans, planText, splitPlan, check, similar, similarText, resolve, fineTf, sameIdea, stats, matchPlan, review, DIR, MS};
  if (node) module.exports = api;
  root.CCTAITrade = api;
})(typeof self !== 'undefined' ? self : globalThis);
