#!/usr/bin/env node
/* NEURAL BRAIN · conector silencioso (GitHub Actions + Admin SDK).
   Mira tu cuenta en esta app (Nova Hub o VORTEX), compara con la última vez y manda al cerebro (Neural Brain)
   lo que creaste, editaste o borraste, más las actualizaciones de la app. No cambia NADA en la app.
   · Solo para cuentas que también inician sesión en Neural Brain con el mismo correo de Google.
   · Lo que hace con cada cuenta se decide en Neural Brain (Ajustes → Conexiones), no en la app.
   · En VORTEX además devuelve lo aprendido por tus cerebros de trading a users/<uid>/data/brain,
     para que la IA de VORTEX (Analizar gráfico y Briefing) lo aplique.
   · Variables: BRAIN_APP=novahub|vortex y FIREBASE_SERVICE_ACCOUNT (la cuenta de servicio de esta app, que ya tiene permiso
     «Usuario de Cloud Datastore» en el proyecto del cerebro: no hace falta otra llave). NEURAL_BRAIN_SERVICE_ACCOUNT es opcional.
     Nunca imprime datos de usuarios (el repo es público). */
'use strict';
const crypto = require('crypto');
const zlib = require('zlib');
const { execSync } = require('child_process');

const TZ = 'America/Mexico_City';
const NB_PROJECT = process.env.NB_PROJECT || 'neural-brain-148a4';
const TEXT_MAX = 1500, MAX_EVENTS = 3000, FIRST_COMMITS = 40;

/* ───────── utilidades puras (probadas en tests/brain-sync.test.js) ───────── */
const hash = s => crypto.createHash('sha1').update(String(s)).digest('base64').slice(0, 12);
const clip = (s, n = TEXT_MAX) => { s = String(s == null ? '' : s).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const toMs = v => {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v > 1e12 ? v : v > 1e9 ? v * 1000 : 0;
  if (typeof v === 'object' && typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v === 'object' && typeof v._seconds === 'number') return v._seconds * 1000;
  const t = Date.parse(v); return Number.isNaN(t) ? 0 : t;
};
const dayOf = ms => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const list = v => Array.isArray(v) ? v : [];
const lines = arr => arr.filter(x => x != null && String(x).trim() !== '').join('\n');
const tags = t => list(t).filter(Boolean).map(x => '#' + String(x).replace(/\s+/g, '_')).join(' ');
const num = v => { const n = +v; if (!Number.isFinite(n)) return ''; const a = Math.abs(n); return a >= 1000 ? n.toFixed(2) : a >= 1 ? n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '') : n.toPrecision(4); };

/* Un «elemento» es algo que la persona tiene guardado: {key, type, title, text, sig, at, quiet, flag, verbs}
   - sig: lo que define si cambió (si no se da, se usa title+text).
   - quiet: no genera evento al editarse (solo al crearse o borrarse), para cosas ruidosas como mover dibujos.
   - flag + verbs.flag: un estado cuyo cambio tiene un verbo propio (tarea hecha → «completó»). */
function diff(prev, items, now, first) {
  const out = [], seen = new Set(), next = {};
  for (const it of items) {
    if (!it || !it.key || seen.has(it.key)) continue; seen.add(it.key);
    const sig = hash(it.sig != null ? it.sig : (it.title || '') + '\u0001' + (it.text || '')), flag = it.flag == null ? '' : String(it.flag);
    next[it.key] = [sig, clip(it.title, 80), it.type, flag];
    const p = prev[it.key], v = it.verbs || {};
    const ev = act => ({ act, type: it.type, title: clip(it.title, 160), text: clip(it.text), ref: it.key });
    if (!p) { out.push(Object.assign(ev(first ? 'tenía' : (v.c || 'creó')), { at: first ? (it.at || now) : now })); continue; }
    if (p[3] !== flag && v.flag) { out.push(Object.assign(ev(typeof v.flag === 'function' ? v.flag(flag, p[3]) : v.flag), { at: now })); continue; }
    if (p[0] !== sig && !it.quiet) out.push(Object.assign(ev(v.u || 'editó'), { at: now }));
  }
  for (const k of Object.keys(prev)) if (!seen.has(k)) {
    const p = prev[k], d = (DELETE_VERB[p[2]] || 'borró');
    out.push({ act: d, type: p[2], title: p[1], text: '', ref: k, at: now });
  }
  return { events: out, next };
}
const DELETE_VERB = { seguimiento: 'quitó de', indicador: 'desactivó' };

/* ───────── Nova Hub: un documento users/{uid} con listas ───────── */
const dateId = x => typeof x.id === 'number' && x.id > 1e12 ? x.id : 0;
function novahubItems(d) {
  d = d || {}; const out = [];
  for (const n of list(d.notes)) if (n && n.id != null) out.push({ key: 'n:' + n.id, type: 'nota', title: n.title || clip(n.body, 60) || 'Nota', text: lines([n.title, n.body, tags(n.tags)]), at: toMs(n.createdAt) || dateId(n) });
  for (const p of list(d.projects)) {
    if (!p || p.id == null) continue;
    out.push({ key: 'p:' + p.id, type: 'proyecto', title: p.name || 'Proyecto', text: lines([p.name, p.desc, p.status ? 'Estado: ' + p.status : '']), at: toMs(p.createdAt) || dateId(p) });
    for (const t of list(p.tasks)) {
      const title = String((t && (t.title || t.text)) || '').trim(); if (!title) continue;
      out.push({ key: 't:' + p.id + ':' + hash(title.toLowerCase()), type: 'tarea', title, text: `${title}\nProyecto: ${p.name || ''}`, sig: title, flag: t.done ? 'hecha' : 'pendiente', verbs: { flag: f => f === 'hecha' ? 'completó' : 'reabrió' }, at: toMs(p.createdAt) || dateId(p) });
    }
  }
  for (const h of list(d.habits)) {
    if (!h || h.id == null) continue;
    out.push({ key: 'h:' + h.id, type: 'hábito', title: h.name || 'Hábito', text: h.name || '', at: toMs(h.createdAt) || dateId(h) });
    for (const l of list(h.logs)) { const day = typeof l === 'string' ? l.slice(0, 10) : l && (l.date || l.day) ? String(l.date || l.day).slice(0, 10) : ''; if (day) out.push({ key: 'hl:' + h.id + ':' + day, type: 'hábito cumplido', title: `${h.name || 'Hábito'} · ${day}`, text: '', verbs: { c: 'registró' }, at: toMs(day + 'T12:00:00') }); }
  }
  for (const r of list(d.reminders)) if (r && r.id != null) out.push({ key: 'r:' + r.id, type: 'recordatorio', title: r.title || 'Recordatorio', text: lines([r.title, r.desc, r.datetime ? 'Para: ' + r.datetime : '', tags(r.tags)]), sig: lines([r.title, r.desc, r.datetime]), at: toMs(r.createdAt) || dateId(r) });
  for (const e of list(d.events)) if (e && e.id != null) out.push({ key: 'e:' + e.id, type: 'evento', title: e.title || 'Evento', text: lines([e.title, [e.date, e.start && e.end ? e.start + '–' + e.end : e.start].filter(Boolean).join(' '), e.desc]), at: toMs(e.createdAt) || dateId(e) });
  for (const x of list(d.diary)) if (x && x.id != null) out.push({ key: 'd:' + x.id, type: 'diario', title: (x.mood ? x.mood + ' · ' : '') + clip(x.content || x.text, 60), text: lines([x.mood ? 'Ánimo: ' + x.mood : '', x.content || x.text]), at: toMs(x.date || x.createdAt) || dateId(x) });
  for (const r of list(d.routines)) if (r && r.id != null) out.push({ key: 'ro:' + r.id, type: 'rutina', title: r.title || 'Rutina', text: lines([r.title, [r.start, r.end].filter(Boolean).join('–'), list(r.repeatDays).length ? 'Días: ' + list(r.repeatDays).join(',') : '']), at: dateId(r) });
  return out;
}

/* Revisión de un agente autónomo (Claudio/Felipe) en texto para su cerebro: resultado, operaciones y la última revisión nocturna */
function agentReport(name, srv) {
  if (!srv || !srv.s) return null; let s = null; try { s = typeof srv.s === 'string' ? JSON.parse(srv.s) : srv.s; } catch { return null; } if (!s) return null;
  const sm = srv.summary || {}, n = Array.isArray(s.nightly) ? s.nightly[s.nightly.length - 1] : null, led = Array.isArray(s.ledger) ? s.ledger : [], w = led.filter(t => t.net > 0).length;
  const by = {}; for (const t of led) { const k = t.sym || '?'; (by[k] = by[k] || { n: 0, net: 0 }); by[k].n++; by[k].net += +t.net || 0; }
  const best = Object.entries(by).sort((a, b) => b[1].net - a[1].net), fmt = x => (x >= 0 ? '+' : '') + (+x).toFixed(2);
  const lines = [`${name} · agente autónomo (simulación) · patrimonio ${(+sm.equity || 0).toFixed(2)} USDT (${fmt(sm.retPct || 0)} %) · ${led.length} operaciones · aciertos ${led.length ? Math.round(w / led.length * 100) : 0} %`,
    best.length ? `Mejores monedas: ${best.slice(0, 3).map(([k, v]) => `${k} ${fmt(v.net)} (${v.n})`).join(', ')}. Peores: ${best.slice(-3).reverse().map(([k, v]) => `${k} ${fmt(v.net)} (${v.n})`).join(', ')}.` : 'Aún sin operaciones cerradas.',
    n ? `Última revisión nocturna: ${n.note || ''} Brier ${n.brier == null ? '—' : n.brier} con ${n.n} predicciones (azar = 0,25).${n.adapt && n.adapt.note ? ' Aprendió: ' + n.adapt.note : ''}` : 'Sin revisión nocturna todavía.',
    s.adapt ? `Umbral de confianza actual ${Math.round(s.adapt.minConf * 100)} %${Object.keys(s.adapt.muted || {}).length ? ' · evita ' + Object.keys(s.adapt.muted).join(', ') : ''}.` : `Calibración v${s.calib ? s.calib.v : 1}.`];
  return { text: lines.join('\n'), at: n ? n.t : (s.lastT || 0) };
}
/* ───────── VORTEX: estado (cct_mobile), scripts, bots, Claudio, diario ───────── */
function unpack(v) { // 'gz1:<base64>' o {stateZ}
  if (typeof v !== 'string') return v;
  if (v.startsWith('gz1:')) return zlib.gunzipSync(Buffer.from(v.slice(4), 'base64')).toString('utf8');
  return v;
}
function parseJSON(v) { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; } }
function vortexState(doc) {
  if (!doc) return {};
  if (doc.stateZ) return parseJSON(zlib.gunzipSync(Buffer.from(doc.stateZ, 'base64')).toString('utf8')) || {};
  return parseJSON(unpack(doc.state)) || {};
}
const symName = s => String(s || '').replace(/@.*$/, '');
function alertText(a) {
  const k = a.kind === 'ind' ? `indicador ${a.sname || a.sid || ''} ${a.cond || ''}`.trim() : `${a.cond || a.op || 'precio'} ${num(a.price != null ? a.price : a.level)}`;
  return clip(`${symName(a.symbol)} · ${k}${a.note ? ' · ' + a.note : ''}`, 300);
}
function drawText(key, d) {
  key = String(key).split('~')[0]; // dibujos de otra pestaña: «BTCUSDT~id»
  const pts = list(d.pts).filter(q => q && Number.isFinite(q.p)).map(q => num(q.p));
  const lab = { long: 'Posición larga (Long)', short: 'Posición corta (Short)', brush: 'Trazo a mano', text: 'Texto', fib: 'Fibonacci', hline: 'Línea horizontal', trend: 'Línea de tendencia', rect: 'Rectángulo' }[d.type] || d.type;
  const extra = d.type === 'long' || d.type === 'short' ? (pts.length ? ` · niveles ${pts.join(' / ')}` : '') : '';
  return { title: `${lab} en ${String(key).replace('|', ' ')}`, text: `${lab} en ${String(key).replace('|', ' ')}${extra}${d.text ? ' · «' + clip(d.text, 120) + '»' : ''}` };
}
function botSummary(b) {
  const v = list(b.versions).find(x => x && x.v === b.mainV) || list(b.versions).slice(-1)[0] || {};
  const sp = v.spec || {};
  const rules = JSON.stringify({ entrada: sp.entry, salida: sp.exit, riesgo: sp.risk || sp.sl || undefined }).slice(0, 900);
  return lines([`Bot «${b.name || b.id}» · ${sp.symbol || ''} ${sp.interval || ''} · versión ${b.mainV || v.v || ''}`.trim(), b.desc || b.note || '', 'Reglas: ' + rules]);
}
function botBits(bot) { // versiones y sesiones de paper trading de un bot
  const out = [];
  for (const v of list(bot.versions)) if (v && v.v != null) out.push({key: `bv:${bot.id}:${v.v}`, type: 'versión del bot', title: `${bot.name || 'Bot'} v${v.v}`, text: lines([`${bot.name || 'Bot'} v${v.v} (${v.state || 'versión'}) · origen: ${v.origin || '—'}`, v.note ? 'Nota: ' + v.note : '']), sig: `${v.v}|${v.note || ''}`, flag: v.state || '', verbs: {c: 'creó', flag: f => f === 'principal' ? 'aprobó' : f === 'descartada' ? 'descartó' : 'cambió'}, at: toMs(v.at)});
  for (const ss of list(bot.paper)) {
    if (!ss || !ss.id) continue; const L = list(ss.ledger), net = L.reduce((a, t) => a + (+t.net || 0), 0), w = L.filter(t => +t.net > 0).length;
    const t = `Paper trading v${ss.v || '?'} de ${bot.name || 'bot'} · ${ss.status || ''} · ${L.length} operaciones cerradas · neto ${num(net) || 0} USD${L.length ? ` · aciertos ${Math.round(w / L.length * 100)} %` : ''}`;
    out.push({key: `bp:${bot.id}:${ss.id}`, type: 'paper trading', title: `${bot.name || 'Bot'} · paper v${ss.v || '?'}`, text: t, sig: `${L.length}|${ss.status}`, verbs: {c: 'inició', u: 'avanzó'}, at: toMs(ss.startedAt || ss.t0)});
  }
  return out;
}
function experimentText(name, r) {
  const b = r && r.brain; if (!b || b.error) return '';
  return lines([`Noche de mejora de «${name}» · versión actual fuera de muestra ${num(b.base && b.base.oos) || 0} USD (${b.base && b.base.n} op.)`, ...list(b.tried).map(t => `- ${t.ok ? 'GANA' : t.skip ? 'omitida' : 'no gana'}: ${t.title} (${t.from || ''})${t.skip ? ' · ' + t.skip : ` · fuera de muestra ${num(t.oos) || 0} vs ${num(t.base) || 0} · ${t.verdict || ''}`}`), b.best ? `Propuesta: ${b.best.title}` : 'Sin propuesta esta noche']);
}
function resultText(name, r) {
  if (!r || typeof r !== 'object') return '';
  const m = r.monitor || r.metrics || r;
  const f = (k, l, s = '') => m[k] != null && Number.isFinite(+m[k]) ? `${l} ${(+m[k]).toFixed(2)}${s}` : '';
  return [name, r.symbol, r.interval, r.note || '', f('n', 'operaciones'), f('winRate', 'aciertos', '%'), f('retPct', 'retorno', '%'), f('maxDDPct', 'caída máx.', '%'), r.decision ? 'decisión: ' + r.decision : '', r.status === 'error' ? 'error: ' + r.reason : ''].filter(Boolean).join(' · ');
}
function journalText(j) {
  return lines([
    `${String(j.side || '').toUpperCase()} ${symName(j.sym)} · entrada ${num(j.entry)} → salida ${num(j.exit)} · resultado ${num(j.pnl)} USD${j.r != null && Number.isFinite(+j.r) ? ` (${(+j.r).toFixed(2)}R)` : ''}${j.lev ? ' · ' + j.lev + 'x' : ''}`,
    j.sl || j.tp ? `SL ${num(j.sl) || '—'} · TP ${num(j.tp) || '—'}` : '',
    j.why ? 'Motivo de cierre: ' + j.why : '', j.note ? 'Nota: ' + j.note : '', tags(j.tags), j.src === 'demo' ? '(cuenta demo)' : j.src ? '(' + j.src + ')' : ''
  ]);
}
function vortexItems(x) {
  const st = x.state || {}, out = [];
  const sp = parseJSON(unpack(x.scripts && x.scripts.items)), scripts = list(Array.isArray(sp) ? sp : sp && sp.items);
  const sname = sid => { const s = scripts.find(q => q && q.id === sid); return s ? s.name : String(sid || '').replace(/^(cat|free):/, ''); };
  for (const s of list(st.symbols)) out.push({ key: 'w:' + s, type: 'seguimiento', title: symName(s), text: '', verbs: { c: 'agregó a' } });
  for (const a of list(st.alerts)) if (a && a.id) out.push({ key: 'a:' + a.id, type: 'alerta', title: alertText(a), text: alertText(a), at: toMs(a.created) });
  const dr = st.drawings && typeof st.drawings === 'object' ? st.drawings : {};
  for (const k of Object.keys(dr)) for (const d of list(dr[k])) {
    if (!d || !d.id) continue; const t = drawText(k, d), ls = d.type === 'long' || d.type === 'short';
    out.push({ key: 'dr:' + k + ':' + d.id, type: ls ? 'idea de trade' : 'dibujo', title: t.title, text: t.text, quiet: !ls, verbs: { c: 'dibujó' } });
  }
  for (const [k, on] of Object.entries(st.indicators || {})) if (on === true) out.push({ key: 'i:' + k, type: 'indicador', title: k, text: '', verbs: { c: 'activó' } });
  for (const p of list(st.pine)) if (p && p.sid && p.on !== false) out.push({ key: 'pi:' + p.sid, type: 'indicador', title: sname(p.sid), text: Object.keys(p.inputs || {}).length ? 'Ajustes: ' + clip(JSON.stringify(p.inputs), 400) : '', verbs: { c: 'activó', u: 'ajustó' } });
  if (st.risk) out.push({ key: 'cfg:risk', type: 'gestión de riesgo', title: `Riesgo ${st.risk.pct}% por operación · ${st.risk.lev}x`, text: `Riesgo por operación ${st.risk.pct}% · apalancamiento ${st.risk.lev}x · comisión ${st.risk.fee}%`, verbs: { c: 'configuró', u: 'ajustó' } });
  for (const s of scripts) if (s && s.id && !s.builtin) out.push({ key: 's:' + s.id, type: 'script Pine', title: s.name || 'Script', text: lines([s.name, clip(s.code, 1200)]), sig: (s.name || '') + hash(s.code || ''), at: toMs(s.addedAt), verbs: { c: 'subió', u: 'modificó' } });
  const bots = list((parseJSON(unpack(x.botlab && x.botlab.items)) || {}).bots || parseJSON(unpack(x.botlab && x.botlab.items)));
  const bname = id => { const b = bots.find(q => q && q.id === id); return b ? b.name : id; };
  for (const b of bots) if (b && b.id) out.push({ key: 'b:' + b.id, type: 'bot', title: b.name || 'Bot', text: botSummary(b), at: toMs(b.created || b.createdAt), verbs: { c: 'creó', u: 'modificó' } });
  for (const b of bots) if (b && b.id) out.push(...botBits(b));
  const res = parseJSON(unpack(x.botlabServer && x.botlabServer.results)) || (x.botlabServer && x.botlabServer.results) || {};
  if (res && typeof res === 'object') for (const [id, r] of Object.entries(res)) { const t = resultText(bname(id), r); if (t) out.push({ key: 'br:' + id, type: 'resultado de bot', title: bname(id), text: t, sig: t, verbs: { c: 'obtuvo', u: 'actualizó' } }); const ex = experimentText(bname(id), r); if (ex) out.push({ key: `bx:${id}:${r.at}`, type: 'experimento del bot', title: `${bname(id)} · ${r.brain.best ? 'propuesta: ' + r.brain.best.title : 'sin mejora esta noche'}`, text: ex, verbs: { c: 'probó' }, at: r.at }); }
  if (x.felipeServer && x.felipeServer.summary) { const t = clip(typeof x.felipeServer.summary === 'string' ? x.felipeServer.summary : JSON.stringify(x.felipeServer.summary), 900); out.push({ key: 'fe:summary', type: 'resumen de Felipe', title: 'Felipe (bot autónomo, rupturas)', text: t, verbs: { c: 'recibió', u: 'recibió' } }); }
  if (x.claudioServer && x.claudioServer.summary) { const t = clip(typeof x.claudioServer.summary === 'string' ? x.claudioServer.summary : JSON.stringify(x.claudioServer.summary), 900); out.push({ key: 'cl:summary', type: 'resumen de Claudio', title: 'Claudio (bot autónomo)', text: t, verbs: { c: 'recibió', u: 'recibió' } }); }
  const jr = list(parseJSON(unpack(x.journal && x.journal.items)));
  for (const j of jr) if (j && j.id) out.push({ key: 'j:' + j.id, type: 'operación', title: `${String(j.side || '').toUpperCase()} ${symName(j.sym)} · ${num(j.pnl)} USD`, text: journalText(j), at: toMs(j.tClose || j.tOpen), verbs: { c: 'cerró', u: 'anotó en' } });
  // Vigía de VORTEX: lo que encontró en la revisión diaria y lo que decidiste (aprobar, descartar) → el cerebro aprende qué te importa
  const VG = { nuevo: 'vio de nuevo', aprobado: 'aprobó el cambio', descartado: 'descartó', resuelto: 'quedó resuelto' };
  for (const v of list(x.vigia && x.vigia.items)) if (v && v.id) out.push({ key: 'vg:' + v.id, type: 'revisión de la app', title: `${v.area || 'App'} · ${v.title || ''}`, text: lines([v.detail, v.fix ? 'Propuesta: ' + v.fix : '', `Prioridad ${v.sev || 'media'} · visto ${v.seen || 1} vez/veces`]), quiet: true, flag: v.status || 'nuevo', at: toMs(v.first), verbs: { c: 'detectó', flag: f => VG[f] || 'actualizó' } });
  return out;
}

/* Commits de la app = «actualizaciones». Necesita el repo con historial (fetch-depth en el workflow). */
function commitsSince(last, appName) {
  if (process.env.BRAIN_NO_COMMITS) return { events: [], head: last || '' }; // desde el Motor (clon corto): los cambios de la app los manda el flujo normal
  let raw = '';
  try { raw = execSync(`git log -n 400 --format=%H%x1f%ct%x1f%s`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return { events: [], head: last || '' }; }
  const all = raw.split('\n').filter(Boolean).map(l => { const [h, t, s] = l.split('\x1f'); return { h, at: +t * 1000, s }; });
  if (!all.length) return { events: [], head: last || '' };
  let pick = all; const i = last ? all.findIndex(c => c.h === last) : -1;
  if (last && i >= 0) pick = all.slice(0, i); else pick = all.slice(0, FIRST_COMMITS);
  const events = pick.filter(c => !/^Merge |^\[skip|datos? autom|news-data|dominance-data|discord-state|calendar-data/i.test(c.s))
    .map(c => ({ act: 'publicó', type: 'actualización de ' + appName, title: clip(c.s, 160), text: clip(c.s, 400), ref: 'git:' + c.h.slice(0, 10), at: c.at }));
  return { events, head: all[0].h };
}

/* Lo que tus cerebros de trading le pasan a VORTEX (un texto compacto para el prompt de su IA). */
function vortexContext(brains) {
  const parts = [];
  for (const b of brains) {
    const notes = list(b.notes).filter(n => n && String(n.text || '').trim());
    const order = n => (n.master ? 0 : ({ regla: 1, estrategia: 2, trader: 3, leccion: 4 }[n.kind] || 5));
    notes.sort((a, c) => order(a) - order(c) || (c.updatedAt || 0) - (a.updatedAt || 0));
    const block = [`### Cerebro «${b.name}»`];
    if (b.instructions) block.push('Cómo quiere que lo ayudes: ' + clip(b.instructions, 600));
    const master = notes.filter(n => n.master), rest = notes.filter(n => !n.master);
    if (master.length) block.push('REGLAS MAESTRAS (siempre aplican):\n' + master.map(n => '- ' + clip(n.text, 400)).join('\n'));
    if (rest.length) block.push('Estrategias, apuntes y lecciones:\n' + rest.slice(0, 25).map(n => `- ${n.kind ? '[' + n.kind + (n.author ? ' · ' + n.author : '') + '] ' : ''}${clip(n.text, 350)}`).join('\n'));
    if (b.learned && b.learned.text) block.push('LO QUE EL CEREBRO HA APRENDIDO DE ÉL (patrones de su forma de operar):\n' + clip(b.learned.text, 2200));
    parts.push(block.join('\n'));
  }
  return clip(parts.join('\n\n'), 7000);
}

/* Cerebros de bots: brain-links.json (en el repo de la app) dice qué bots deben tener su cerebro en Neural Brain. */
const nrm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function matchBot(link, bots) {
  const res = list(link.name).map(x => new RegExp(x, 'i'));
  const ok = b => { const n = nrm(b.name); if (!res.every(re => re.test(n))) return false; if (!link.interval) return true; const v = list(b.versions).find(x => x && x.v === b.mainV) || {}; const itv = (v.spec && v.spec.interval) || ''; return itv === link.interval || new RegExp('\\b' + link.interval + '\\b|una hora', 'i').test(n); };
  const live = list(bots).filter(b => b && b.id && b.status !== 'archived');
  return live.find(ok) || live.find(b => res.every(re => re.test(nrm(b.name))) && !/\b\d+\s?(m|h|d|min)\b/i.test(nrm(b.name))) || null; // si cambiaste la temporalidad del bot (p. ej. a 30m) y su nombre no dice otra, el cerebro sigue con el mismo bot
}
function loadLinks() { try { return JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'brain-links.json'), 'utf8')).bots || []; } catch { return []; } }

/* ¿De quién es esta cuenta del cerebro? El correo que está en users/{uid} lo escribe la app: cualquiera podría poner ahí el de otra
   persona para recibir sus datos. Por eso se usa el de su inicio de sesión, ya verificado por Google. Si esta cuenta de servicio no puede
   leerlo, solo siguen conectadas las cuentas que ya lo estaban y con el MISMO correo: queda anclado (como huella) en sync/{app}, que solo
   escribe el servidor. Una cuenta nueva sin verificar no recibe nada. → {email, mail} o null */
const mailHash = e => crypto.createHash('sha256').update('nb-correo:' + String(e).trim().toLowerCase()).digest('hex');
async function quienEs(docEmail, getUser, getSync) {
  try { const au = await getUser(); return au && au.emailVerified && au.email ? { email: au.email, mail: mailHash(au.email), via: 'cuenta' } : null; }
  catch (e) { if (/not.?found/i.test(String(e && (e.code || e.message)))) return null; }
  const prev = docEmail ? await getSync() : null; if (!prev) return null;
  const mail = mailHash(docEmail); return prev.mail && prev.mail !== mail ? null : { email: docEmail, mail, via: 'ancla' };
}

/* ───────── ejecución con Firebase ───────── */
async function run() {
  const APP = process.env.BRAIN_APP;
  if (!['novahub', 'vortex'].includes(APP)) { console.error('BRAIN_APP debe ser novahub o vortex'); process.exit(1); }
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) { console.log('Sin FIREBASE_SERVICE_ACCOUNT: el conector no hace nada.'); return; }
  const admin = require('firebase-admin');
  const srcCred = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  const src = admin.initializeApp({ credential: admin.credential.cert(srcCred) }, 'src');
  const nbCred = process.env.NEURAL_BRAIN_SERVICE_ACCOUNT ? JSON.parse(process.env.NEURAL_BRAIN_SERVICE_ACCOUNT) : srcCred;
  const nb = admin.initializeApp({ credential: admin.credential.cert(nbCred), projectId: NB_PROJECT }, 'nb');
  const sdb = src.firestore(), ndb = nb.firestore();
  const appName = APP === 'novahub' ? 'Nova Hub' : 'VORTEX';

  // Las cuentas del cerebro: Neural Brain guarda tu correo en users/{uid} al iniciar sesión.
  let n = 0, malas = 0, sinVerificar = 0;
  const people = await ndb.collection('users').get();
  for (const d of people.docs) {
    let q = null; try { q = await quienEs((d.data() || {}).email, () => nb.auth().getUser(d.id), async () => (await d.ref.collection('sync').doc(APP).get()).data() || null); } catch (e) { malas++; console.warn('Una cuenta falló:', String(e.message || e).slice(0, 200)); continue; }
    if (!q) { sinVerificar++; continue; }
    try { const r = await syncUser({ uid: d.id, email: q.email, mail: q.mail, onlyCreator: q.via !== 'cuenta' }); if (r) n++; } catch (e) { malas++; console.warn('Una cuenta falló:', String(e.message || e).slice(0, 200)); }
  }
  console.log(`${appName}: ${n} cerebro(s) actualizados${sinVerificar ? ` · ${sinVerificar} cuenta(s) sin verificar, no reciben nada` : ''}${malas ? ` · ${malas} con falla` : ''}.`);
  if (malas) process.exitCode = 1; // que la tarea salga en rojo y no parezca que todo llegó

  async function syncUser(nbUser) {
    const uref = ndb.collection('users').doc(nbUser.uid);
    const conn = (await uref.collection('settings').doc('connections').get()).data() || {};
    if (conn[APP] === false) return false;
    let su; try { su = await src.auth().getUserByEmail(nbUser.email); } catch { return false; }
    if (!su || !su.emailVerified) return false; // la cuenta de VORTEX también con correo verificado
    if (nbUser.onlyCreator) { try { const pl = (await sdb.collection('plans').doc(su.uid).get()).data() || {}; if (pl.by !== 'creador') return false; } catch { return false; } }
    const now = Date.now();
    let items, claudioSrv = null, felipeSrv = null, claudiaSrv = null;
    if (APP === 'novahub') {
      const d = (await sdb.collection('users').doc(su.uid).get()).data();
      if (!d) return false; items = novahubItems(d);
    } else {
      const base = sdb.collection('users').doc(su.uid).collection('data'), g = async id => (await base.doc(id).get()).data() || null;
      const [cct, scripts, botlab, botlabServer, claudioServer, journal, vigia, felipeServer, claudiaServer] = await Promise.all(['cct_mobile', 'scripts', 'botlab', 'botlab_server', 'claudio_server', 'journal', 'vigia', 'felipe_server', 'claudia_server'].map(g));
      items = vortexItems({ state: vortexState(cct), scripts, botlab, botlabServer, claudioServer, journal, vigia, felipeServer }); claudioSrv = claudioServer; felipeSrv = felipeServer; claudiaSrv = claudiaServer;
      const bp = parseJSON(unpack(botlab && botlab.items)), bots = list(Array.isArray(bp) ? bp : bp && bp.bots), linkSt = {};
      // Un cerebro queda ligado a su bot por el ID del bot, no por el nombre ni la temporalidad: si los cambias, sigue conectado.
      const botBrains = (await uref.collection('brains').where('kind', '==', 'bot').get()).docs.map(d => ({ ref: d.ref, d: d.data() }));
      for (const b of botBrains) { const cur = b.d.bot && bots.find(x => x && x.id === b.d.bot.id); if (cur && cur.name && cur.name !== b.d.bot.name) await b.ref.set({ bot: Object.assign({}, b.d.bot, { name: cur.name }) }, { merge: true }); } // el nombre nuevo también se ve en Neural Brain
      for (const link of loadLinks()) { // crea el cerebro del bot si todavía no existe (no toca uno que ya tengas)
        const had = botBrains.find(b => (b.d.link === link.label || b.d.name === link.brain) && b.d.bot && bots.some(x => x && x.id === b.d.bot.id && x.status !== 'archived'));
        const bot = had ? bots.find(x => x.id === had.d.bot.id) : matchBot(link, bots);
        if (!bot) { linkSt[link.label || 'bot'] = 'no encontrado'; const hits = list(link.name).map(x => bots.filter(b => b && new RegExp(x, 'i').test(nrm(b.name))).length); console.log(`Vínculo de bot sin encontrar: ${bots.length} bots en la cuenta · coincidencias por parte del nombre: ${hits.join('/')} · bots en ${link.interval || '-'}: ${bots.filter(b => { const v = list(b && b.versions).find(x => x && x.v === b.mainV) || {}; return v.spec && v.spec.interval === link.interval; }).length}`); continue; }
        console.log('Vínculo de bot encontrado.');
        const bref = uref.collection('brains').doc('bot-' + bot.id); linkSt[link.label || bot.name] = bot.name;
        if ((await bref.get()).exists) { if (!had || had.d.link !== link.label) await bref.set({ link: link.label || '' }, { merge: true }); continue; } // se marca de qué vínculo es (aunque le cambies el nombre al cerebro)
        await bref.set({ link: link.label || '', name: link.brain || 'Bot · ' + bot.name, kind: 'bot', bot: { id: bot.id, name: bot.name, auto: true }, icon: 'bot', color: link.color || '#9a7bff', desc: link.desc || `Cerebro del bot «${bot.name}» de Nova Bot Lab: aprende de cada experimento y lo mejora solo cada noche.`, sources: ['vortex'], toVortex: false, autoLearn: true, order: 0.5, owner: '', createdAt: now });
        for (const [i, n] of list(link.notes).entries()) await bref.collection('notes').doc('seed' + i).set({ id: 'seed' + i, text: n.text, kind: n.kind || 'regla', master: !!n.master, author: '', tags: ['bot'], createdAt: now, updatedAt: now });
      }
      if (Object.keys(linkSt).length) await uref.collection('settings').doc('status').set({ botLinks: linkSt }, { merge: true });
      /* Cada bot manda su análisis a Neural Brain (dónde opera mejor y peor: monedas, temporalidades, horario, tendencia, volatilidad y lado).
         Si el bot todavía no tiene cerebro, se le crea uno. La nota «Análisis del bot» se reemplaza con la versión más reciente cada vez. */
      const res = (botlabServer && botlabServer.results) || {};
      for (const b of bots) {
        const an = b && b.id && b.status !== 'archived' && res[b.id] && res[b.id].analysis; if (!an || !an.text) continue;
        const bref = uref.collection('brains').doc('bot-' + b.id), snap = await bref.get();
        if (!snap.exists) await bref.set({ name: 'Bot · ' + b.name, kind: 'bot', bot: { id: b.id, name: b.name, auto: true }, icon: 'bot', color: '#9a7bff', desc: `Cerebro del bot «${b.name}» de Nova Bot Lab: recibe su análisis cada noche y aprende dónde opera mejor.`, sources: ['vortex'], toVortex: false, autoLearn: true, order: 0.6, owner: '', createdAt: now });
        const nref = bref.collection('notes').doc('analisis'), old = (await nref.get()).data();
        if (old && old.at === an.at) continue;
        await nref.set({ id: 'analisis', text: clip(an.text, 4000), kind: 'estrategia', master: false, author: '', tags: ['bot', 'análisis', 'automático'], at: an.at, createdAt: (old && old.createdAt) || now, updatedAt: now });
        // historial corto: cada análisis también queda como nota con fecha (máx. 7), para que el cerebro vea cómo va cambiando
        const day = new Date(an.at).toISOString().slice(0, 10); await bref.collection('notes').doc('analisis-' + day).set({ id: 'analisis-' + day, text: clip(an.text, 4000), kind: 'estrategia', master: false, author: '', tags: ['bot', 'análisis', day], at: an.at, createdAt: now, updatedAt: now });
        const hist = (await bref.collection('notes').get()).docs.filter(d => /^analisis-\d{4}/.test(d.id)).map(d => d.id).sort(); for (const id of hist.slice(0, Math.max(0, hist.length - 7))) await bref.collection('notes').doc(id).delete();
        console.log('Análisis del bot enviado a su cerebro.');
      }
    }
    if (APP === 'vortex') { // Claudio y Felipe (agentes autónomos): su revisión nocturna va a su propio cerebro de bot, como los demás bots
      for (const [key, name, srv] of [['claudio', 'Claudio', claudioSrv], ['felipe', 'Felipe', felipeSrv], ['claudia', 'Claudia 5 minutos', claudiaSrv]]) {
        try { const t = agentReport(name, srv); if (!t) continue; const bref = uref.collection('brains').doc('bot-' + key), snap = await bref.get();
          if (!snap.exists) await bref.set({ name: 'Bot · ' + name, kind: 'bot', bot: { id: key, name, auto: true }, icon: 'bot', color: key === 'felipe' ? '#ff8a3d' : key === 'claudia' ? '#ff5fa8' : '#7c5cff', desc: `Cerebro de ${name}, agente autónomo de Nova Bot Lab: recibe cada noche su revisión (calibración, aciertos y lo que aprendió).`, autoLearn: true, createdAt: now, updatedAt: now });
          const nref = bref.collection('notes').doc('analisis'), old = (await nref.get()).data(); if (old && old.text === t.text) continue;
          await nref.set({ id: 'analisis', text: clip(t.text, 4000), kind: 'estrategia', master: false, author: '', tags: ['bot', 'análisis', 'automático', key], at: t.at, createdAt: (old && old.createdAt) || now, updatedAt: now });
          console.log(`Revisión de ${name} enviada a su cerebro.`);
        } catch (e) { console.log(`No se pudo mandar la revisión de ${name}: ` + String(e.message || e).slice(0, 120)); }
      }
    }
    const sref = uref.collection('sync').doc(APP), prevDoc = (await sref.get()).data() || null;
    const first = !prevDoc;
    const { events, next } = diff((prevDoc && prevDoc.h) || {}, items, now, first);
    const cm = commitsSince(prevDoc && prevDoc.commit, appName);
    const all = events.concat(cm.events).slice(-MAX_EVENTS).map(e => Object.assign(e, { app: APP, day: dayOf(e.at || now), sync: now }));
    for (let i = 0; i < all.length; i += 400) {
      const batch = ndb.batch();
      for (const e of all.slice(i, i + 400)) batch.set(uref.collection('events').doc(), e);
      await batch.commit();
    }
    await sref.set({ h: next, at: now, mail: nbUser.mail, commit: cm.head || (prevDoc && prevDoc.commit) || '', items: Object.keys(next).length, lastEvents: all.length });
    if (all.length) await uref.collection('settings').doc('status').set({ [APP]: { at: now, events: all.length, items: Object.keys(next).length } }, { merge: true });
    else await uref.collection('settings').doc('status').set({ [APP]: { at: now, events: 0, items: Object.keys(next).length } }, { merge: true });

    if (APP === 'vortex') { // de regreso: lo que aprendieron tus cerebros de trading → la IA de VORTEX
      const bs = await uref.collection('brains').where('toVortex', '==', true).get(), brains = [];
      for (const b of bs.docs) { const notes = (await b.ref.collection('notes').get()).docs.map(x => x.data()); brains.push(Object.assign({ id: b.id }, b.data(), { notes })); }
      const text = brains.length ? vortexContext(brains) : '';
      await sdb.collection('users').doc(su.uid).collection('data').doc('brain').set({ text, brains: brains.map(b => b.name), at: now });
      // cerebros de bots → el reentrenamiento nocturno de Nova Bot Lab (users/<uid>/data/brain_bots; solo lo lee el servidor)
      const kb = await uref.collection('brains').where('kind', '==', 'bot').get(), map = {};
      for (const b of kb.docs) {
        const d = b.data(); if (!d.bot || !d.bot.id) continue; const notes = (await b.ref.collection('notes').get()).docs.map(x => x.data());
        const rules = notes.filter(n => n.master).map(n => n.text).join('\n');
        map[d.bot.id] = { brainId: b.id, brainName: d.name || '', botName: d.bot.name || '', auto: d.bot.auto !== false, rules: clip(rules, 2000), guide: vortexContext([Object.assign({ id: b.id }, d, { notes })]), at: now };
      }
      await sdb.collection('users').doc(su.uid).collection('data').doc('brain_bots').set({ bots: map, at: now });
    }
    return true;
  }
}

if (require.main === module) run().catch(e => { console.error('Error del conector:', String(e.message || e).slice(0, 300)); process.exit(1); });
module.exports = { quienEs, mailHash, agentReport, matchBot, botBits, experimentText, diff, novahubItems, vortexItems, vortexState, vortexContext, commitsSince, hash, clip, toMs, dayOf };
