/* VORTEX · «Nova Nexus · Atlas»: el mapa del mercado y el plan
   El indicador (Pine, privado) calcula régimen, zonas, escenarios y plan; este archivo los dibuja sobre el gráfico y arma la tarjeta.
   La decisión sale siempre de las reglas del indicador. La IA de lenguaje solo la explica, da una segunda opinión y responde preguntas. */
(function () {
  'use strict';
  const UP = '#35d39a', DN = '#ff6370', MID = '#8c9dbd', AMB = '#efb549', F = 'Inter, system-ui, sans-serif', NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, cls, txt, color) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; if (color) e.style.color = color; return e; };
  const C = window.CCTAtlasCore, {px, pc, sg, read} = C, fin = Number.isFinite;
  const rgba = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; };
  const colR = r => r > 0 ? UP : r < 0 ? DN : MID;
  /* La otra temporalidad (1h ↔ 4h): se toma del radar del servidor o se calcula aquí una vez por vela */
  const OT = {'1h': '4h', '4h': '1h'}, oth = new Map(), H = () => window.CCT_atlasHost;
  function other(c) {
    const tf = c && OT[c.tf]; if (!tf) return null; const slot = C.lastSlot(tf, Date.now()), k = c.key + '|' + tf, hit = oth.get(k); if (hit && hit.t === slot) return hit.v; const R = window.CCTAtlasRadar, r = R && R.row(c.key, tf); if (r && r.t === slot) { oth.set(k, {t: slot, v: r}); return r; }
    const old = hit && hit.v; if (!H() || !H().calc) return old || null; oth.set(k, {t: slot, v: old || null}); H().calc(c.key, tf).then(x => { if (!x) return; const d = x.d; oth.set(k, {t: slot, v: {pU: d.pU, pR: d.pR, pD: d.pD, reg: d.reg}}); if (repaint) repaint(); }).catch(() => {}); return old || null; }
  let repaint = null;
  const plan = (d, c) => C.plan(d, c ? {tf: c.tf, other: other(c)} : null);

  /* ───────── Dibujo sobre el gráfico ───────── */
  function pill(g, x, y, txt, bg, fg, right) { g.font = '600 10px ' + F; const w = g.measureText(txt).width + 12, X = right ? x - w : x; g.fillStyle = bg; g.beginPath(); if (g.roundRect) g.roundRect(X, y - 8, w, 16, 8); else g.rect(X, y - 8, w, 16); g.fill(); g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, X + 6, y + .5); return w; }
  function draw(g, res, o) {
    const d = read(res), {X, Y, lo, hi, left, right, top, bottom, step, candles, light} = o, n = candles.length, li = n - 1, last = candles[li]; if (!n || !fin(d.cierre)) return;
    const bw = Math.max(1, step), mini = right - left < 560, ink = light ? '#18202e' : '#e8eefb', base = light ? 'rgba(255,255,255,.88)' : 'rgba(12,16,25,.86)', x0 = X(li);
    g.save(); g.beginPath(); g.rect(left, top, right - left, bottom - top); g.clip();
    // territorio actual
    if (d.ter && fin(d.reg)) { const col = colR(d.reg), m = Math.min(li, Math.max(14, Math.min(d.regN, 240))), a = li - m;
      if (d.reg === 0 && fin(d.R1) && fin(d.S1)) { const xa = Math.max(left - 4, X(a)), y1 = Y(d.R1), y2 = Y(d.S1); g.fillStyle = rgba(col, .07); g.fillRect(xa, y1, x0 - xa, y2 - y1); if (!mini) { g.strokeStyle = rgba(col, .35); g.setLineDash([3, 5]); g.lineWidth = 1; g.strokeRect(xa, y1, x0 - xa, y2 - y1); g.setLineDash([]); } }
      else if (d.reg) { let sx = 0, sy = 0, sxx = 0, sxy = 0; const N = m + 1; for (let i = a; i <= li; i++) { const q = i - a; sx += q; sy += candles[i].c; sxx += q * q; sxy += q * candles[i].c; } const b = (N * sxy - sx * sy) / (N * sxx - sx * sx), c = (sy - b * sx) / N; let e = 0; for (let i = a; i <= li; i++) e += (candles[i].c - c - b * (i - a)) ** 2; e = 2 * Math.sqrt(e / N);
        const p = [[a, c], [li, c + b * m]], gr = g.createLinearGradient(X(a), 0, x0, 0); gr.addColorStop(0, rgba(col, .02)); gr.addColorStop(1, rgba(col, .17)); g.fillStyle = gr; g.beginPath(); g.moveTo(X(p[0][0]), Y(p[0][1] + e)); g.lineTo(x0, Y(p[1][1] + e)); g.lineTo(x0, Y(p[1][1] - e)); g.lineTo(X(p[0][0]), Y(p[0][1] - e)); g.closePath(); g.fill();
        g.strokeStyle = rgba(col, .45); g.lineWidth = 1; for (const s of [e, -e]) { g.beginPath(); g.moveTo(X(p[0][0]), Y(p[0][1] + s)); g.lineTo(x0, Y(p[1][1] + s)); g.stroke(); } } }
    // zonas
    const chips = []; if (d.zon) for (const [k, u, gi, s, w] of [['R2', NaN, d.g2, -1, .4], ['S2', NaN, d.h2, 1, .4], ['R1', d.uR, d.gR, -1, 1], ['S1', d.uS, d.gS, 1, 1]]) { const p = d[k]; if (!fin(p) || (mini && w < 1)) continue; const col = s < 0 ? DN : UP, y = Y(p), pr = w === 1 && mini && d.esc && fin(d.pa) ? ' · ' + pc(s < 0 ? d.pa : 1 - d.pa) : '', h = Math.min(mini ? 14 : 1e3, Math.max(3, Math.abs(Y(p + .3 * d.atr) - Y(p - .3 * d.atr))));
      if (y < top || y > bottom - 8) { if (w === 1) chips.push({y: y < top ? top + 9 : bottom - 18, t: (y < top ? '▲ ' : '▼ ') + px(p) + pr, col, w}); continue; }
      if (mini) { const xa = Math.max(left, x0 - 26 * bw), gr = g.createLinearGradient(0, y, 0, y - s * h); gr.addColorStop(0, rgba(col, .3)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(xa, Math.min(y, y - s * h), right - xa, h); g.strokeStyle = rgba(col, .9); g.lineWidth = 1.4; g.beginPath(); g.moveTo(xa, y); g.lineTo(right, y); g.stroke(); chips.push({y, t: px(p) + pr, col, w}); continue; }
      const xa = Math.max(left, fin(u) ? X(li - u) : X(li - 30)), gr = g.createLinearGradient(xa, 0, right, 0); gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(.35, rgba(col, .16 * w)); gr.addColorStop(1, rgba(col, .34 * w)); g.fillStyle = gr; g.fillRect(xa, y - h / 2, right - xa, h); if (w === 1) { g.strokeStyle = rgba(col, .8); g.lineWidth = 1; g.beginPath(); g.moveTo(Math.max(xa, x0 - 40 * bw), y); g.lineTo(right, y); g.stroke(); }
      chips.push({y, t: px(p), col, w}); }
    // stop y entradas
    if (d.pla) { g.lineWidth = 1.6; g.setLineDash([5, 4]); let on = 0; for (let i = Math.max(1, lo - 1); i < Math.min(n, hi + 1); i++) { const v = d.stop[i], w = d.stop[i - 1]; if (v == null || w == null) { if (on) { g.stroke(); on = 0; } continue; } if (!on) { g.strokeStyle = rgba(AMB, .85); g.beginPath(); g.moveTo(X(i - 1), Y(w)); on = 1; } g.lineTo(X(i), Y(w)); g.lineTo(X(i), Y(v)); } if (on) g.stroke(); g.setLineDash([]);
      for (let i = Math.max(0, lo - 1); i < Math.min(n, hi + 1); i++) { const c = candles[i], a = d.abre[i], e = d.cierra[i];
        if (e != null) { g.font = '600 10px ' + F; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = e > 0 ? UP : MID; const was = d.stop[i - 1] != null && d.stop[i - 1] > candles[i - 1].c; g.fillText(sg(e), X(i), was ? Y(c.l) + (a ? 34 : 16) : Y(c.h) - (a ? 34 : 16)); }
        if (a) { const s = a > 0 ? 1 : -1, x = X(i), y = a > 0 ? Y(c.l) + 9 : Y(c.h) - 9; g.fillStyle = a > 0 ? UP : DN; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + s * 10); g.lineTo(x, y + s * 7); g.lineTo(x + 6, y + s * 10); g.closePath(); g.fill(); } }
      if (d.est && fin(d.stp) && Y(d.stp) > top && Y(d.stp) < bottom) { chips.push({y: Y(d.stp), t: 'Stop ' + px(d.stp), col: AMB, w: 1}); g.strokeStyle = rgba(AMB, .5); g.lineWidth = 1; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(x0, Y(d.stp)); g.lineTo(right, Y(d.stp)); g.stroke(); g.setLineDash([]); } }
    // etiquetas de precio, sin encimarse
    const vis = chips.filter(c => c.y > top - 4 && c.y < bottom - 6).sort((a, b) => a.y - b.y); for (let i = 1; i < vis.length; i++) if (vis[i].y - vis[i - 1].y < 18) vis[i].y = vis[i - 1].y + 18; let cw = 0;
    for (const c of vis) { cw = Math.max(cw, pill(g, right - 4, Math.min(bottom - 18, Math.max(top + 9, c.y)), c.t, base, c.w === 1 ? c.col : rgba(c.col, .75), true)); }
    // escenarios
    if (d.esc && fin(d.pa) && fin(d.R1) && fin(d.S1)) { const xe = mini ? right - Math.max(14, cw * .5) : Math.min(right - cw - 14, X(li + 22)), y0 = Y(last.c); if (xe > x0 + 24) for (const [p, lv, col] of [[d.pa, d.R1, UP], [1 - d.pa, d.S1, DN]]) { if (mini && p < .5) continue; const up1 = lv > last.c ? 1 : -1, y1 = Math.min(bottom - 14, Math.max(top + 10, Y(lv))) + (mini ? up1 * 12 : 0), xm = (x0 + xe) / 2; g.strokeStyle = rgba(col, .3 + .65 * p); if (mini && Math.abs(y1 - y0) < 14) continue; g.lineWidth = mini ? 2 : 1.2 + 3 * p; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 + 3, y0); if (mini) { const q = xe - 8; g.bezierCurveTo((x0 + q) / 2, y0, q, y0, q, y1 + up1 * 5); g.stroke(); g.fillStyle = rgba(col, .4 + .6 * p); g.beginPath(); g.moveTo(q, y1 - up1 * 3); g.lineTo(q - 5, y1 + up1 * 6); g.lineTo(q + 5, y1 + up1 * 6); g.closePath(); g.fill(); continue; } g.bezierCurveTo(xm, y0, xm, y1, xe - 6, y1); g.stroke(); g.fillStyle = rgba(col, .4 + .6 * p); g.beginPath(); g.moveTo(xe + 2, y1); g.lineTo(xe - 7, y1 - 5); g.lineTo(xe - 7, y1 + 5); g.closePath(); g.fill(); if (Math.abs(y1 - y0) > 16) pill(g, xm - 17, (y0 + y1) / 2, pc(p), col, '#08110d'); }
      g.fillStyle = ink; g.beginPath(); g.arc(x0 + 3, y0, 3.2, 0, 7); g.fill(); }
    // cinta de la IA
    if (d.cin) { const y = bottom - 6; for (let i = Math.max(0, lo - 1); i < Math.min(n, hi + 1); i++) { const u = d.up[i], w = d.dn[i]; if (u == null || (!u && !w)) continue; const r = 1 - u - w, m = Math.max(u, w, r), c = m === r ? MID : m === u ? UP : DN; g.fillStyle = rgba(c, m === r ? .3 : .35 + .65 * Math.min(1, (m - .33) / .5)); const xa = Math.round(X(i) - bw / 2), xb = Math.round(X(i) + bw / 2); g.fillRect(xa, y, Math.max(1, xb - xa), 5); } }
    g.restore();
  }

  /* ───────── IA de lenguaje ───────── */
  const RULES = 'Eres la IA del indicador Atlas de VORTEX. Hablas en español claro, como un trader con experiencia que le explica a otro. Usa SOLO los datos recibidos: no inventes niveles, noticias, cifras ni probabilidades. La acción ya la decidieron las reglas del indicador: no la cambies por otra; puedes decir si te convence y por qué. Nunca prometas ganancias. Sin emojis ni markdown.';
  const CK = 'vx_atlas_ia'; let store = null; const mem = () => { if (!store) { try { store = JSON.parse(localStorage.getItem(CK) || '{}') || {}; } catch { store = {}; } } return store; };
  const put = (k, v) => { const s = mem(); s[k] = v; const ks = Object.keys(s).filter(x => x !== '_n').sort((a, b) => (s[b].at || 0) - (s[a].at || 0)); for (const x of ks.slice(24)) delete s[x]; try { localStorage.setItem(CK, JSON.stringify(s)); } catch {} };
  let cur = {key: '', d: null, c: null}, busy = '', chat = {key: '', m: []}, els = null, timer = 0;
  function facts(d, c) { const P = plan(d, c), o = other(c), cs = (c.candles || []).slice(-24), t = v => v > .35 ? 'alcista' : v < -.35 ? 'bajista' : 'neutral';
    return `Activo ${c.sym}, velas de ${c.tf}. Precio ${px(d.cierre)}.
ACCIÓN DEL INDICADOR: ${P.t}. ${P.s}
Régimen según la IA entrenada: alcista ${pc(d.pU)}, rango ${pc(d.pR)}, bajista ${pc(d.pD)}; lleva ${d.regN} velas así.
Zonas: resistencias ${px(d.R1)} (${d.gR || 0} giros) y ${px(d.R2)}; soportes ${px(d.S1)} (${d.gS || 0} giros) y ${px(d.S2)}.
Probabilidad de tocar primero: resistencia ${fin(d.pa) ? pc(d.pa) : 'sin dato'}, soporte ${fin(d.pa) ? pc(1 - d.pa) : 'sin dato'}.
POR QUÉ ESTÁN AHÍ: ${C.plain(C.story(d, (c.candles || []).slice(0, -1)))}
${o ? `En ${OT[c.tf]} la IA ve: alcista ${pc(o.pU)}, rango ${pc(o.pR)}, bajista ${pc(o.pD)}.\n` : ''}Movimiento normal en 24 velas: ±${(d.medio / d.cierre * 100).toFixed(1)} %.
Tendencia: la moneda ${t(d.propio)}, su temporalidad mayor ${t(d.mayor)}, Bitcoin ${t(d.btc)}. Volumen ${fin(d.vol) ? d.vol.toFixed(2) + ' veces lo normal' : 'sin dato'}. ${d.aprieta < -.2 ? 'La volatilidad está comprimida.' : ''}
Últimos cierres: ${cs.map(x => px(x.c)).join(', ')}.`; }
  const clean = (t, n) => String(t || '').replace(/[*#`_]/g, '').trim().slice(0, n);
  function parse(t) { const m = String(t || '').match(/\{[\s\S]*\}/); if (m) try { const o = JSON.parse(m[0]); if (o.lectura) return {l: clean(o.lectura, 420), v: clean(o.vigila, 260), r: clean(o.riesgo, 260), ok: /^co/i.test(String(o.opinion || '')) ? 1 : /^du/i.test(String(o.opinion || '')) ? -1 : 0}; } catch {} const s = clean(String(t || '').replace(/[{}"]/g, ''), 420); return s ? {l: s, v: '', r: '', ok: 0} : null; }
  async function readAI(auto) {
    const L = window.CCTLLM, {d, c, key} = cur; if (!L || !d || busy) return; busy = 'lee'; paintAI();
    const s = mem(), day = new Date().toISOString().slice(0, 10); if (auto) { s._n = s._n && s._n.d === day ? {d: day, n: s._n.n + 1} : {d: day, n: 1}; }
    let r = null; try { const x = await L.chat([{role: 'system', content: RULES + ' Responde SOLO un JSON válido: {"lectura":"qué está pasando y por qué la acción, máx. 45 palabras","vigila":"qué precio o hecho concreto cambiaría el plan, máx. 25 palabras","riesgo":"lo que más podría salir mal, máx. 25 palabras","opinion":"coincide|duda"}'}, {role: 'user', content: facts(d, c)}], {purpose: 'chat', temperature: .25, maxTokens: 420, noOwn: !!auto}); r = parse(x && x.text); } catch {}
    busy = ''; put(key, r ? Object.assign(r, {at: Date.now()}) : {err: 1, at: Date.now()}); paintAI(); }
  async function askAI(q) {
    const L = window.CCTLLM, {d, c, key} = cur; q = String(q || '').trim().slice(0, 300); if (!q || !L || !d || busy) return; if (chat.key !== c.sym + c.tf) chat = {key: c.sym + c.tf, m: []}; const me = chat; me.m.push({role: 'user', content: q}); busy = 'resp'; paintAI();
    let t = ''; try { const x = await L.chat([{role: 'system', content: RULES + ' Contesta la pregunta en máximo 70 palabras. Si los datos no alcanzan para contestar, dilo.\n\nDATOS ACTUALES:\n' + facts(d, c)}, ...me.m.slice(-6)], {purpose: 'chat', temperature: .3, maxTokens: 320}); t = clean(x && x.text, 700); } catch {}
    busy = ''; if (t) me.m.push({role: 'assistant', content: t}); else me.m.push({role: 'assistant', content: 'La IA no respondió. Inténtalo otra vez en un momento.', err: 1}); paintAI(); }
  function schedule() { clearTimeout(timer); const {d, key} = cur; if (!d || !d.auto) return; const s = mem(), day = new Date().toISOString().slice(0, 10); if (s[key] || (s._n && s._n.d === day && s._n.n >= 40)) return; timer = setTimeout(() => { if (cur.key === key && !mem()[key] && document.visibilityState !== 'hidden' && els && els.root.isConnected) readAI(true); }, 2500); }

  /* ───────── Tarjeta ───────── */
  function icon(P) { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', P.dir > 0 ? 'M12 19V6M6 11.5 12 5.5l6 6' : P.dir < 0 ? 'M12 5v13M6 12.5l6 6 6-6' : 'M9 6v12M15 6v12'); s.appendChild(p); return s; }
  function paint(el, res, open, toggle, sid) {
    const c0 = window.CCTOrbita && CCTOrbita.ctx ? CCTOrbita.ctx() : null, d = read(res), P = plan(d, c0), col = P.k === 'preparar' ? AMB : colR(P.dir);
    if (!els || els.root !== el) { el.replaceChildren(); els = {root: el, head: mk('button', 'at-h'), body: mk('div', 'at-b'), ai: mk('div', 'at-ai'), act: mk('div', 'at-act')}; els.head.type = 'button'; els.head.addEventListener('click', () => els.tg()); els.rad = mk('button'); els.rad.type = 'button'; els.rad.title = 'Radar Atlas: todas tus monedas'; els.rad.setAttribute('aria-label', els.rad.title); els.rad.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l7.5-7.5"/></svg>'; els.rad.addEventListener('click', () => { if (window.CCTAtlasRadar) CCTAtlasRadar.open(); }); els.act.appendChild(els.rad); for (const [k, t, p] of [['eye', 'Ocultar Atlas', 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'], ['set', 'Ajustes de Atlas', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5']]) { const b = mk('button'); b.type = 'button'; b.title = t; b.setAttribute('aria-label', t); b.dataset.leg = 'pine'; b.dataset.do = k; b.dataset.id = sid || ''; const s = document.createElementNS(NS, 'svg'), q = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); q.setAttribute('d', p); s.appendChild(q); b.appendChild(s); els.act.appendChild(b); } { const b = mk('button', 'at-min'); b.type = 'button'; b.title = 'Minimizar'; b.setAttribute('aria-label', 'Minimizar Atlas'); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 9 12 15.5 18.5 9"/></svg>'; b.addEventListener('click', () => els.tg()); els.act.appendChild(b); } el.append(els.act, els.head, els.body, els.ai); buildAI(); }
    els.tg = toggle; repaint = () => { if (els && els.root === el && el.isConnected) paint(el, res, open, toggle, sid); }; els.rad.hidden = !window.CCTAtlasRadar || !(H() && H().main); el.style.setProperty('--at', col); els.head.setAttribute('aria-expanded', String(open)); els.head.title = open ? 'Plegar' : 'Ver el plan completo';
    const ic = mk('span', 'at-i'); ic.appendChild(icon(P)); const tx = mk('span', 'at-x'); tx.append(mk('b', '', P.t), mk('small', 'at-l', P.s), mk('small', 'at-m', P.m || 'stop ' + px(d.stp))); els.head.replaceChildren(ic, tx); els.body.hidden = els.ai.hidden = els.act.hidden = !open;
    const c = c0; if (c) { const key = `${c.sym}|${c.tf}|${c.t}|${P.k}${P.dir}`; const ch = cur.key !== key; cur = {key, d, c}; if (ch) { paintAI(); schedule(); } }
    if (!open) return; const B = [];
    // qué está marcado y por qué, en palabras
    { const w = mk('div', 'at-s at-why'); w.appendChild(mk('h4', '', 'Qué veo y por qué')); for (const p of C.story(d, c ? c.candles.slice(0, -1) : [])) { const e = mk('p'); for (const [t, k] of p) e.appendChild(k ? mk('b', '', t, {r: DN, s: UP, a: AMB}[k]) : document.createTextNode(t)); w.appendChild(e); } B.push(w); }
    // dónde está
    const w = mk('div', 'at-s'); w.appendChild(mk('h4', '', 'Dónde está')); const bar = mk('div', 'at-reg'); for (const [t, v, k] of [['Bajista', d.pD, DN], ['Rango', d.pR, MID], ['Alcista', d.pU, UP]]) { const x = mk('span', v === Math.max(d.pD, d.pR, d.pU) ? 'on' : ''); x.style.flexGrow = Math.max(.12, v); x.style.setProperty('--c', k); x.append(mk('i'), mk('em', '', t), mk('b', '', pc(v))); bar.appendChild(x); } w.appendChild(bar); B.push(w);
    // datos cortos
    const r = mk('div', 'at-s at-rows'), row = (k, v, c2) => { const x = mk('div'); x.append(mk('span', '', k), mk('b', '', v, c2)); r.appendChild(x); }, ar = v => v > .2 ? '▲' : v < -.2 ? '▼' : '•';
    row('Mercado', `Moneda ${ar(d.propio)}   Mayor ${ar(d.mayor)}   BTC ${ar(d.btc)}`); { const o = c && other(c), n = P.dir || d.reg, a = o ? C.agree(n, o) : 0; if (o) row('En ' + OT[c.tf], !n || !a ? (o.pR >= .5 ? 'En rango' : o.reg > 0 ? 'Alcista' : o.reg < 0 ? 'Bajista' : 'En rango') : a > 0 ? 'Coincide' : 'Va al revés', a > 0 ? UP : a < 0 ? DN : ''); } row('Normal en 24 velas', '±' + (d.medio / d.cierre * 100).toFixed(1) + ' %');
    if (P.risk > 0 && P.k !== 'esperar') { row('Distancia al stop', P.risk.toFixed(1) + ' %'); if (P.k !== 'seguir') row('Para arriesgar 1 %', 'usa ' + Math.min(500, Math.round(100 / P.risk)) + ' % de tu cuenta'); } const lv = c && window.CCTAtlasRadar && CCTAtlasRadar.live(c.key, c.tf); if (lv && lv.n) row('Sus señales aquí, en vivo', `${lv.w} de ${lv.n} ganadas`, lv.r > 0 ? UP : lv.r < 0 ? DN : ''); B.push(r); els.body.replaceChildren(...B);
  }
  function buildAI() {
    const f = mk('form', 'at-f'), i = mk('input'); i.type = 'text'; i.maxLength = 300; i.placeholder = 'Pregúntale a la IA'; i.setAttribute('aria-label', 'Pregúntale a la IA sobre este gráfico'); i.enterKeyHint = 'send'; const b = mk('button', '', 'Enviar'); b.type = 'submit'; f.append(i, b); f.addEventListener('submit', e => { e.preventDefault(); const q = i.value; if (busy || !q.trim()) return; i.value = ''; askAI(q); }); for (const ev of ['keydown', 'keyup', 'keypress']) i.addEventListener(ev, e => e.stopPropagation());
    const q = mk('div', 'at-q'); for (const t of ['¿Dónde entro?', '¿Qué lo cancela?', '¿Y si rompe al revés?']) { const x = mk('button', '', t); x.type = 'button'; x.addEventListener('click', () => askAI(t)); q.appendChild(x); }
    els.out = mk('div', 'at-out'); els.out.setAttribute('aria-live', 'polite'); els.q = q; els.f = f; els.ai.append(els.out, q, f); paintAI(); }
  function paintAI() {
    if (!els || !els.out) return; const {key, c} = cur, r = mem()[key], O = []; const h = mk('div', 'at-oh'); h.appendChild(mk('h4', '', 'Lectura de la IA')); if (r && r.ok) h.appendChild(mk('span', r.ok > 0 ? 'ok' : 'no', r.ok > 0 ? 'Coincide con el plan' : 'Tiene dudas')); O.push(h);
    if (busy === 'lee') O.push(mk('p', 'at-w', 'Leyendo el mercado…')); else if (r && r.l) { O.push(mk('p', '', r.l)); for (const [k, v] of [['Vigila', r.v], ['Riesgo', r.r]]) if (v) { const p = mk('p', 'at-k'); p.append(mk('b', '', k), document.createTextNode(' ' + v)); O.push(p); } } else { if (r && r.err) O.push(mk('p', 'at-w', 'La IA no respondió.')); const b = mk('button', 'at-go', r && r.err ? 'Intentar de nuevo' : 'Leer con IA'); b.type = 'button'; b.addEventListener('click', () => readAI(false)); O.push(b); }
    if (c && chat.key === c.sym + c.tf) for (const m of chat.m.slice(-4)) O.push(mk('p', m.role === 'user' ? 'at-me' : 'at-re', m.content)); if (busy === 'resp') O.push(mk('p', 'at-w', 'Pensando…'));
    els.out.replaceChildren(...O); els.ai.querySelectorAll('.at-q button, .at-f button').forEach(b => { b.disabled = !!busy; }); if (chat.m.length) els.out.scrollTop = els.out.scrollHeight; }
  window.CCTAtlas = {draw, paint, fit: (res, min, max) => { const d = read(res), g = max - min; let a = min, b = max; if (d.zon) { if (fin(d.R1) && d.R1 > max && d.R1 < max + .3 * g) b = d.R1 + .03 * g; if (fin(d.S1) && d.S1 < min && d.S1 > min - .3 * g) a = d.S1 - .03 * g; } return [a, b]; }, ahead: (res, w) => { const d = read(res); return d.esc || d.zon ? w < 560 ? 14 : 26 : 0; }, drop: () => { els = null; repaint = null; clearTimeout(timer); cur = {key: '', d: null, c: null}; }, _: {plan: C.plan, read, parse, facts}};
})();
