// VORTEX · Notificaciones push con la app CERRADA (Cloudflare Worker gratuito).
// Cada minuto (cron) revisa tus alertas de precio y los movimientos bruscos del top 5 con precios de Binance
// y, si alguna se cumple, manda una notificación Web Push a tu celular aunque VORTEX no esté abierta.
// · La app le manda tus alertas y la suscripción de tu celular a /sync (solo alertas de PRECIO; las de indicador siguen en la app).
// · Las claves VAPID se crean solas la primera vez y se guardan en el KV: no hay secretos que configurar.
// · Solo escribe en el KV cuando algo cambia (el plan gratis permite 1000 escrituras al día).
// Se publica solo con .github/workflows/deploy-push-worker.yml (configuración en worker/wrangler-push.toml). Secretos opcionales: BINGX_AGENT_KEY / BINGX_AGENT_SECRET (plan Infinity), GROQ_KEY (IA gratis) y GEMINI_KEY / MISTRAL_KEY / OPENROUTER_KEY (IA gratis extra para Nexus Pixel) y PIXEL_GROQ_KEY / CEREBRAS_KEY (IA EXCLUSIVA de Nexus Pixel).

import * as AU from './ai-use.mjs'; // tope diario de IA por persona
import {memRoute} from './memoria.mjs'; // Memoria compartida entre Claude, ChatGPT y Gemini (/mem/<llave>/…)
import {storeOf, MAX_PER_UID, MAX_NEW_PER_IP_DAY} from './devstore.mjs'; // celulares registrados: base D1 (miles) o KV de respaldo
import {verifyIdToken, saOf, syncPlan, fsGet} from './fbauth.mjs'; // sesión de Firebase verificada y Firestore con la cuenta de servicio
import {trialRoute} from './trial.mjs'; // prueba de Infinity de 7 días
import * as SCR from './screener.mjs';
import {radarInternal, loadState as radarState, ask as radarAsk} from './radar-server.mjs';
import DOM from '../dominance-core.js';
import TWM from '../trade-watch.js';
const TW = globalThis.CCTTradeWatch || TWM; // seguimiento de tus trades abiertos (misma lógica que la app)
const TRADE_TTL = 72 * 3600e3; // si la app no manda tus posiciones en 3 días, se dejan de seguir (pudiste cerrarlas con la app cerrada)
const DEFAULT_ORIGINS = 'https://soobroon-beep.github.io,https://vortex-nexus.pages.dev,https://dev.vortex-nexus.pages.dev';
const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com', 'https://api1.binance.com'];
const MOVE_TOP = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'XRPUSDT', 'SOLUSDT'];
const MOVE_WIN = [[5, '5 min', 1], [60, '1 h', 2.5]], MOVE_COOL = 15 * 60000;
const MAX_ALERTS = 50, APP_URL = 'https://vortex-nexus.pages.dev/';
/* Límites de Cloudflare: una ronda (o petición) solo puede sumar 32 ejecuciones del Worker contando TODAS las llamadas al enlace a sí mismo,
   y cada ejecución gratis tiene ~10 ms de CPU y 50 conexiones externas. Por eso: pocas tandas (crece el tamaño, no el número), cada tanda manda
   sus avisos ahí mismo hasta su tope, y lo que no cupo se queda en la bandeja del dispositivo (q) para el minuto siguiente. Antes cada aviso era
   otra llamada: con la misma alerta en 50 celulares, 24 se quedaban sin aviso y sin rastro. Con plan de pago: PUSH_PER_BATCH=200. */
const PUSH_BATCH = 10, TICK_FAN = 22, CAST_FAN = 10, MAX_Q = 12, Q_TTL = 45 * 6e4, Q_TRIES = 3;
const perBatch = env => Math.max(1, Math.min(400, +(env && env.PUSH_PER_BATCH) || 12)), extMax = env => (perBatch(env) > 40 ? 900 : 45);

/* ───────── Plan Infinity: comprobar el referido de BingX ─────────
   Usa la API de afiliado (agente) de BingX con TU llave: secretos BINGX_AGENT_KEY y BINGX_AGENT_SECRET del Worker (solo lectura).
   Sin esos secretos contesta {setup: true} y la app deja el UID guardado como pendiente. */
export async function bingxInvite(env, uid, fetchFn = fetch) {
  uid = String(uid == null ? '' : uid).replace(/\D/g, ''); if (!/^\d{6,14}$/.test(uid)) return {error: 'UID inválido'};
  const key = env.BINGX_AGENT_KEY, sec = env.BINGX_AGENT_SECRET; if (!key || !sec) return {ok: false, setup: true};
  const q = `uid=${uid}&timestamp=${Date.now()}`;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(sec), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(q)))].map(x => x.toString(16).padStart(2, '0')).join('');
  try {
    const r = await fetchFn(`https://open-api.bingx.com/openApi/agent/v1/account/inviteRelationCheck?${q}&signature=${sig}`, {headers: {'X-BX-APIKEY': key}});
    const j = await r.json(); if (j.code !== 0) return {ok: false, invited: false, msg: String(j.msg || 'BingX no respondió')};
    const d = j.data || {}, bal = parseFloat(d.balanceVolume); return {ok: true, invited: d.inviteResult === true || d.inviteResult === 'true', deposit: !!d.deposit, trade: !!d.trade, bal: Number.isFinite(bal) ? Math.round(bal * 100) / 100 : null}; // balanceVolume = activos netos del referido en USDT
  } catch { return {ok: false, invited: false, msg: 'BingX sin respuesta'}; }
}

/* ¿Operó en los últimos días? Para renovar Infinity cada mes basta con que la cuenta siga activa: al menos una operación en los últimos 7 días
   (volumen diario del referido en la API de afiliado; BingX lo publica con ~1 día de retraso, por eso se miran 8 días). */
export async function bingxRecentTrade(env, uid, days = 7, fetchFn = fetch, now = Date.now()) {
  uid = String(uid == null ? '' : uid).replace(/\D/g, ''); if (!/^\d{6,14}$/.test(uid)) return {error: 'UID inválido'};
  const key = env.BINGX_AGENT_KEY, sec = env.BINGX_AGENT_SECRET; if (!key || !sec) return {ok: false, setup: true};
  const ymd = t => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
  const q = `endTime=${ymd(now)}&pageIndex=1&pageSize=100&startTime=${ymd(now - (days + 1) * 864e5)}&timestamp=${now}&uid=${uid}`;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(sec), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(q)))].map(x => x.toString(16).padStart(2, '0')).join('');
  try {
    const r = await fetchFn(`https://open-api.bingx.com/openApi/agent/v2/reward/commissionDataList?${q}&signature=${sig}`, {headers: {'X-BX-APIKEY': key}});
    const j = await r.json(); if (j.code !== 0) return {ok: false, msg: String(j.msg || 'BingX no respondió')};
    const list = (j.data && j.data.list) || [], hit = list.filter(x => String(x.uid) === uid && parseFloat(x.tradingVolume) > 0);
    const last = hit.reduce((m, x) => Math.max(m, +x.commissionTime || 0), 0);
    return {ok: true, traded: hit.length > 0, last: last || null};
  } catch { return {ok: false, msg: 'BingX sin respuesta'}; }
}

/* ───────── utilidades ───────── */
const enc = new TextEncoder();
export const b64u = buf => { let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64u = str => { const s = String(str).replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - s.length % 4) % 4)); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
const concat = (...arrs) => { const n = arrs.reduce((a, x) => a + x.length, 0), out = new Uint8Array(n); let o = 0; for (const x of arrs) { out.set(x, o); o += x.length; } return out; };
const baseOf = s => String(s).split('@')[0].replace(/(USDT|USDC|FDUSD|BUSD|BTC|ETH|EUR|TRY|BRL)$/, '') || s;
export function fmt(p) { // mismo estilo que la app: más decimales en precios pequeños
  if (!Number.isFinite(p)) return '—'; const a = Math.abs(p), d = a >= 1000 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : 8;
  return '$' + p.toLocaleString('en-US', {minimumFractionDigits: Math.min(2, d), maximumFractionDigits: d});
}

/* ───────── limpieza de lo que manda la app ───────── */
export function sanAlert(a) {
  if (!a || typeof a.id !== 'string' || a.id.length > 40 || a.kind === 'ind' || !/^([A-Z0-9][A-Z0-9_-]{1,24}(@[a-z]{2,12})?|\^?[A-Z0-9][A-Z0-9.=&-]{0,19}@yh)$/.test(a.symbol)) return null; // BTCUSDT (Binance) o BTCUSDT@bybit, HYPEUSDT@binancef…
  if (!(+a.price > 0) || (a.dir !== 'up' && a.dir !== 'down')) return null;
  const o = {id: a.id, symbol: a.symbol, on: a.on !== false, price: +a.price, dir: a.dir, note: String(a.note || '').slice(0, 140), firedAt: +a.firedAt || 0, firedPrice: Number.isFinite(+a.firedPrice) && a.firedPrice !== null ? +a.firedPrice : null};
  if (a.cond === 'up' || a.cond === 'down') o.cond = a.cond;
  if (a.repeat === 'every') o.repeat = 'every'; if (a.wait === true) o.wait = true;
  if (+a.exp > 0) o.exp = Math.round(+a.exp); if (a.expired === true) o.expired = true;
  if (['app', 'discord', 'both'].includes(a.notify)) o.notify = a.notify;
  const l = a.ln; if (l && typeof l === 'object' && [l.t, l.p, l.m].every(v => typeof v === 'number' && Number.isFinite(v))) o.ln = {t: l.t, p: l.p, m: l.m};
  return o;
}
/* Precio de una alerta en un momento: fijo, o el de su línea inclinada (ln: vale p en el momento t y cambia m por milisegundo) */
export const alertLvl = (a, at) => { const p = a.ln ? a.ln.p + a.ln.m * (at - a.ln.t) : a.price; return p > 0 ? p : a.price; };
/* Alertas con indicador (indicadores comunes, Nova Nexus o scripts Pine): las revisa scripts/ind-alerts.js en GitHub Actions
   al cerrar cada vela y el aviso sale por aquí aunque la app esté cerrada. */
const IV_OK = new Set(['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M']);
const jsonOk = (o, max) => { try { return o && typeof o === 'object' && !Array.isArray(o) && JSON.stringify(o).length <= max; } catch { return false; } };
export function sanInd(a) {
  if (!a || typeof a.id !== 'string' || a.id.length > 40 || !/^([A-Z0-9][A-Z0-9_-]{1,24}(@[a-z]{2,12})?|\^?[A-Z0-9][A-Z0-9.=&-]{0,19}@yh)$/.test(a.symbol) || !IV_OK.has(a.interval) || !['pine', 'std', 'nova', 'smart'].includes(a.src) || !jsonOk(a.spec, 400)) return null;
  const o = {id: a.id, symbol: a.symbol, interval: a.interval, src: a.src, sid: typeof a.sid === 'string' ? a.sid.slice(0, 40) : '', spec: a.spec, label: String(a.label || '').slice(0, 120), note: String(a.note || '').slice(0, 140),
    on: a.on !== false, repeat: a.repeat === 'every' ? 'every' : 'once', lastBar: +a.lastBar || 0, firedAt: +a.firedAt || 0, firedInfo: String(a.firedInfo || '').slice(0, 200)};
  if (['app', 'discord', 'both'].includes(a.notify)) o.notify = a.notify;
  if (a.src === 'pine' && jsonOk(a.inputs, 4000)) o.inputs = a.inputs;
  if (a.src === 'nova' && jsonOk(a.nopt, 3000)) o.nopt = a.nopt;
  return o;
}
/* Igual que mergeAlerts: si el servidor la disparó después de la última sincronización de la app, gana el servidor; la vela revisada nunca retrocede */
export function mergeInd(incoming, server, since = 0) {
  const byId = new Map((server || []).map(a => [a.id, a])), out = [], back = [];
  for (const a of (Array.isArray(incoming) ? incoming : []).map(sanInd).filter(Boolean)) {
    const s = byId.get(a.id);
    if (a.src === 'smart' && s && s.src === 'smart') { // caja inteligente: si el plan no cambió, el avance que lleva el servidor gana (stop movido, fase…)
      const same = smartPlan(a.spec) === smartPlan(s.spec);
      if (same) { const m = Object.assign({}, a, {spec: s.spec, on: s.on, firedAt: Math.max(a.firedAt, s.firedAt || 0), firedInfo: s.firedInfo || a.firedInfo, lastBar: Math.max(a.lastBar, s.lastBar || 0)}); out.push(m); if (s.firedAt > (+since || 0) && s.firedAt > a.firedAt) back.push({id: m.id, on: m.on, firedAt: m.firedAt, firedInfo: m.firedInfo, lastBar: m.lastBar, spec: m.spec}); continue; }
      out.push(a); continue; // editaste la caja: empieza de nuevo con tu plan
    }
    if (s && s.firedAt > (+since || 0) && s.firedAt > a.firedAt) { const m = Object.assign({}, a, {on: s.on, firedAt: s.firedAt, firedInfo: s.firedInfo, lastBar: Math.max(a.lastBar, s.lastBar || 0)}); out.push(m); back.push({id: m.id, on: m.on, firedAt: m.firedAt, firedInfo: m.firedInfo, lastBar: m.lastBar}); }
    else out.push(s ? Object.assign(a, {lastBar: Math.max(a.lastBar, s.lastBar || 0)}) : a);
  }
  return {ind: out.slice(0, MAX_ALERTS), back};
}
const smartPlan = sp => sp ? [sp.sd, sp.e, sp.t, sp.s0, sp.be, sp.tr].join('|') : '';
export function sanAtlas(x) { const q = x && typeof x === 'object' ? x : {}, syms = (Array.isArray(q.syms) ? q.syms : []).filter(s => typeof s === 'string' && /^[A-Z0-9]{5,20}$/.test(s)).slice(0, 40); return {on: q.on === true && syms.length > 0, h1: q.h1 === true, h4: q.h4 !== false, pr: q.pr !== false, syms}; }
export function sanScr(x) { const q = x && typeof x === 'object' ? x : {}; return {on: q.on === true, h1: q.h1 !== false, h4: q.h4 !== false}; }
export function sanMove(m) { const q = m && typeof m === 'object' ? m : {}; return {on: q.on !== false, pct: Math.max(0.5, Math.min(25, +q.pct || 2))}; }
/* Solo servicios push reales (Chrome/Android, Firefox, Edge/Windows, Safari/iPhone): el servidor nunca le manda nada a otra dirección */
export const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com)$/;
export function sanSub(s) {
  if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 1000) return null;
  try { const u = new URL(s.endpoint); if (u.protocol !== 'https:' || u.port || u.username || !PUSH_HOSTS.test(u.hostname)) return null; } catch { return null; }
  const k = s.keys || {}; if (typeof k.p256dh !== 'string' || typeof k.auth !== 'string' || k.p256dh.length > 200 || k.auth.length > 60) return null;
  return {endpoint: s.endpoint, keys: {p256dh: k.p256dh, auth: k.auth}};
}
/* Une lo que manda la app con lo que el servidor ya sabe. since = hora (del servidor) de la última sincronización que recibió la app.
   Si el servidor disparó una alerta DESPUÉS de eso, la app aún no lo sabe: se queda la versión del servidor y se le devuelve para que se actualice.
   Si no, manda la app (por ejemplo, la reactivaste o la editaste). */
export function mergeAlerts(incoming, server, since = 0) {
  const byId = new Map((server || []).map(a => [a.id, a])), out = [], back = [];
  for (const a of incoming) { const s = byId.get(a.id); if (s && s.firedAt > (+since || 0) && s.firedAt > a.firedAt) { out.push(s); back.push(s); } else out.push(a); }
  return {alerts: out.slice(0, MAX_ALERTS), back};
}

/* ───────── Discord: el interruptor «Enviar avisos a Discord» de Ajustes manda sobre todo ───────── */
// dc = {on, price, ind}. Apps viejas no mandan «dc»: solo traían dcUrl cuando Discord estaba encendido.
export function sanDc(dc, dcUrl) {
  if (dc && typeof dc === 'object') { const on = dc.on === true; return {on, price: on && dc.price !== false, ind: on && dc.ind !== false}; }
  const on = typeof dcUrl === 'string' && dcUrl.length > 0; return {on, price: on, ind: on};
}
/* ───────── Conectores: Telegram y webhook (Configuración › Conectores) ─────────
   cx = {tg: {token, chat, k: {price, ind, move, trade}}, wh: {url, k: {...}}}. Se guardan con el dispositivo y se usan con la app cerrada. */
const CX_K = ['price', 'ind', 'move', 'trade'];
export function sanCx(cx) {
  const q = cx && typeof cx === 'object' ? cx : {}, o = {}, kk = k => Object.fromEntries(CX_K.map(x => [x, !(k && k[x] === false)]));
  const t = q.tg || {}; if (typeof t.token === 'string' && /^\d{5,12}:[A-Za-z0-9_-]{30,60}$/.test(t.token) && typeof t.chat === 'string' && /^(-?\d{3,20}|@[A-Za-z]\w{3,40})$/.test(t.chat)) o.tg = {token: t.token, chat: t.chat, k: kk(t.k)};
  const w = q.wh || {}; try { const u = new URL(String(w.url || '')); if (u.protocol === 'https:' && String(w.url).length < 500 && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/.test(u.hostname)) o.wh = {url: String(w.url), k: kk(w.k)}; } catch {}
  return o;
}
/* ───────── Una cuenta, todos sus dispositivos ─────────
   Las alertas son de la CUENTA, pero cada dispositivo guarda aquí su copia (por si no hay sesión). Antes esa copia solo cambiaba al abrir
   la app en ESE dispositivo: una alerta creada en la PC nunca le avisaba al celular cerrado. Ahora, cuando un dispositivo sincroniza con la
   última versión de la cuenta (arev), lo que trae pasa a los demás dispositivos de la misma cuenta VERIFICADA.
   · arev más viejo que el de la cuenta = dispositivo que apenas despierta: no pisa nada.
   · Si una alerta se disparó en la app abierta (un pico que el servidor no vio), a los demás se les avisa aquí. */
/* ex = lo que se enciende para toda la cuenta: {scr, radar, mine, atlas} → {v, at, no}. Gana el último cambio (at); a igual hora, lo encendido.
   no = el plan ya no lo incluye: se apaga en toda la cuenta. Lo que un dispositivo todavía no leyó no viene, y se conserva lo de la cuenta. */
const EX = {scr: sanScr, radar: v => v === true, mine: v => v === true, atlas: v => sanAtlas(v)}, exOn = v => (typeof v === 'object' ? !!(v && v.on) : v === true), eqJ = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function sanEx(ex, arev = 0) { const o = {}; if (!ex || typeof ex !== 'object') return o; for (const k of Object.keys(EX)) { const e = ex[k]; if (!e || typeof e !== 'object') continue; if (k === 'scr' && !(arev > 0)) continue; o[k] = {v: EX[k](e.no ? undefined : e.v), at: k === 'scr' ? arev : Math.max(0, +e.at || 0), ...(e.no ? {no: 1} : {})}; } return o; }
const exNewer = (a, b) => !b ? a : !a ? b : a.at > b.at || (a.at === b.at && exOn(a.v) && !exOn(b.v)) ? a : b;
export function joinEx(inc, regs) { // lo que trae este dispositivo + lo guardado en los de la cuenta → el valor de la cuenta
  const o = {}; for (const k of Object.keys(EX)) { let c; for (const r of regs) if (r) c = exNewer(r[k], c); const i = inc && inc[k]; const x = i && i.no ? (c && c.no ? c : i) : i && c && c.no ? i : exNewer(i, c) ; if (!x) continue; o[k] = c && x !== c && eqJ(x.v, c.v) && !x.no === !c.no ? c : x; } return o; }
export function applyEx(d) { const e = d.ex || {}, app = d.app !== false; if (e.scr) d.scr = {...e.scr.v, on: e.scr.v.on && app}; if (e.radar) d.radar = e.radar.v; if (e.mine) { if (e.mine.v && app) d.mine = true; else delete d.mine; } if (e.atlas) d.atlas = {...e.atlas.v, on: e.atlas.v.on && app}; return d; } // «En la app» apagado: solo Discord
const RELAY_NEW = 15 * 6e4, RELAY_SAME = 2 * 6e4; // solo disparos recientes; dos disparos a menos de 2 min son el mismo
const relayOk = (a, x, now) => a.firedAt > 0 && a.firedAt <= now + 5 * 6e4 && now - a.firedAt < RELAY_NEW && (!x || a.firedAt > (x.firedAt || 0) + RELAY_SAME);
const cloneJ = o => JSON.parse(JSON.stringify(o));
export function shareTo(s, src, since, now = Date.now()) { // s = registro de otro dispositivo; src = {alerts, ind, move, priceOn, indOn, smartOn, bots, trades?, arev} ya limpio → {d, changed, back, backInd}
  const n = {...s}, msgs = [], had = new Map((s.alerts || []).map(a => [a.id, a])), hadI = new Map((s.ind || []).map(a => [a.id, a]));
  if (src.ex) n.ex = src.ex; if (!src.alerts) { applyEx(n); return {d: n, changed: JSON.stringify(n) !== JSON.stringify(s), back: [], backInd: []}; } // aún no lee tu cuenta: solo pasa lo que se enciende para todos
  for (const k of ['move', 'priceOn', 'indOn', 'smartOn', 'bots', 'app']) if (src[k] !== undefined) n[k] = src[k]; if (n.ex) applyEx(n);
  const m = mergeAlerts(cloneJ(src.alerts), s.alerts, since), mi = src.ind ? mergeInd(cloneJ(src.ind), s.ind, since) : {ind: s.ind || [], back: []}; n.alerts = m.alerts; n.ind = mi.ind;
  for (const a of n.alerts) { const x = had.get(a.id); if (n.priceOn === false || a.notify === 'discord' || a.expired || (x && !x.on) || !relayOk(a, x, now)) continue;
    msgs.push({title: 'VORTEX · Alerta', body: alertTxt(a, x ? x.dir : a.repeat === 'every' && !a.cond ? (a.dir === 'up' ? 'down' : 'up') : a.dir, a.firedPrice == null ? a.price : a.firedPrice), tag: 'al-' + a.id, url: APP_URL + '#alerts'}); }
  for (const a of n.ind) { const x = hadI.get(a.id); if (n.indOn === false || a.src === 'smart' || a.notify === 'discord' || (x && (!x.on || !(a.lastBar > (x.lastBar || 0)))) || !relayOk(a, x, now)) continue; // esa vela ya la había revisado el servidor
    msgs.push({title: 'VORTEX · Alerta', body: indTxt(a), tag: 'in-' + a.id, url: APP_URL + '#alerts'}); }
  if (src.trades) { n.trades = TW.merge(cloneJ(src.trades), s.trades); const same = (a, l) => l.some(x => x.b === a.b && x.side === a.side), old = s.trades || [], who = t => `${t.b} ${TW.sideTxt(t)}`;
    if (src.trOk === 1 && s.tk) { // entraste o saliste de un trade: lo vio la app en otro dispositivo
      for (const t of n.trades) if (!same(t, old)) msgs.push({title: 'VORTEX · Trade abierto', body: `${who(t)} · entrada ${fmt(t.entry)}${t.sl ? ' · SL ' + fmt(t.sl) : ''}${t.tp ? ' · TP ' + fmt(t.tp) : ''}`, tag: 'tw-' + t.id + '-open', url: APP_URL});
      for (const t of old) if (!(t.m && t.m.done) && !same(t, n.trades)) msgs.push({title: 'VORTEX · Trade cerrado', body: `Tu ${who(t)} ya no está abierto en tu exchange`, tag: 'tw-' + t.id + '-closed', url: APP_URL}); }
    if (src.trOk === 1) n.tk = 1; else delete n.tk; if (n.trades.length) n.syncAt = now - (s.syncAt || 0) > 12 * 3600e3 ? now : s.syncAt; }
  enq(n, msgs.slice(0, 8).map(x => ({k: 'p', m: x})), now); const cmp = x => JSON.stringify({...x, arev: 0});
  const changed = cmp(n) !== cmp(s); n.arev = Math.max(+s.arev || 0, src.arev || 0); return {d: n, changed, back: m.back, backInd: mi.back};
}
/* Lo que ya se disparó en otro dispositivo de la cuenta y este todavía no sabe: se toma antes de guardar, para que no se vuelva a encender */
export function foldFired(alerts, ind, sibs, since) {
  const back = new Map(), backInd = new Map(), T = +since || 0;
  const A = alerts.map(a => { for (const [, s] of sibs) { const x = (s.alerts || []).find(y => y.id === a.id); if (x && x.firedAt > T && x.firedAt > a.firedAt) { a = x; back.set(x.id, x); } } return a; });
  const I = ind && ind.map(a => { if (a.src === 'smart') return a; for (const [, s] of sibs) { const x = (s.ind || []).find(y => y.id === a.id); if (x && x.firedAt > T && x.firedAt > a.firedAt) { a = {...a, on: x.on, firedAt: x.firedAt, firedInfo: x.firedInfo, lastBar: Math.max(a.lastBar, x.lastBar || 0)}; backInd.set(a.id, {id: a.id, on: a.on, firedAt: a.firedAt, firedInfo: a.firedInfo, lastBar: a.lastBar}); } } return a; });
  return {alerts: A, ind: I, back: [...back.values()], backInd: [...backInd.values()]};
}
async function shareAll(env, S, sibs, src, since, now) { // guarda y avisa; → lo que el servidor disparó en otros dispositivos y este aún no sabe
  const back = new Map(), backInd = new Map(), save = [], gone = [], B = budgetOf(env);
  for (const [id, s] of sibs) { const r = shareTo(s, src, since, now); for (const a of r.back) back.set(a.id, a); for (const a of r.backInd) backInd.set(a.id, a); if (!r.changed) continue;
    if (r.d.q) { const f = await flushQ(env, r.d, B, now); if (f.gone) { gone.push(id); continue; } } r.d.updated = now; save.push([id, r.d]); }
  if (save.length) await S.putMany(save); if (gone.length) await S.delMany(gone); return {back: [...back.values()], backInd: [...backInd.values()], gone: gone.length};
}
const siblings = async (S, uid, id) => uid ? (await S.getMany((await S.ids('uid', uid)).filter(x => x !== id))).filter(([, s]) => s && s.sub && s.uid === uid) : [];
const alertsOf = b => (Array.isArray(b.alerts) ? b.alerts : []).map(sanAlert).filter(Boolean).slice(0, MAX_ALERTS);
const acctSrc = (b, alerts, ind, arev) => ({alerts, ind, arev, move: sanMove(b.move), priceOn: b.priceOn !== false, indOn: b.indOn !== false, smartOn: b.smartOn !== false, bots: b.bots !== false, ...(b.app === undefined ? {} : {app: b.app !== false}), ...(b.trOk === 1 || b.trOk === 2 ? {trOk: b.trOk, trades: Array.isArray(b.trades) ? b.trades : []} : {})});
const joinBack = (a, b) => [...new Map([...a, ...b].map(x => [x.id, x])).values()];
const hEsc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
export async function cxSend(cx, items) { // items: [{kind, title, text}] (como mucho 4 por vuelta)
  if (!cx || !items.length) return 0; let n = 0;
  for (const it of items.slice(0, 4)) {
    if (cx.tg && cx.tg.k[it.kind] !== false) { try { const r = await fetch(`https://api.telegram.org/bot${cx.tg.token}/sendMessage`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({chat_id: cx.tg.chat, text: `<b>VORTEX · ${hEsc(it.title)}</b>\n${hEsc(it.text)}`, parse_mode: 'HTML', disable_web_page_preview: true})}); if (r.ok) n++; } catch (e) { console.warn('telegram', e.message); } }
    if (cx.wh && cx.wh.k[it.kind] !== false) { try { const r = await fetch(cx.wh.url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({source: 'vortex', kind: it.kind, title: it.title, text: it.text, at: new Date().toISOString()})}); if (r.ok) n++; } catch (e) { console.warn('webhook', e.message); } }
  }
  return n;
}
export const dcAllow = (d, kind) => { const c = d && d.dc ? d.dc : sanDc(null, d && d.dcUrl); return !!(c.on && (kind === 'on' || c[kind])); };

const alertTxt = (a, dir, price) => `${baseOf(a.symbol)} ${dir === 'up' ? 'subió a' : 'bajó a'} ${fmt(alertLvl(a, a.firedAt || Date.now()))} (ahora ${fmt(price)})${a.note ? ' · ' + a.note : ''}`;
const indTxt = a => `${baseOf(a.symbol)} ${a.interval} · ${a.label}${a.firedInfo ? ' · ' + a.firedInfo : ''}${a.note ? ' · ' + a.note : ''}`;
/* ───────── lógica de alertas (idéntica a checkAlerts/fireAlert de app.js) ───────── */
export function evalAlerts(alerts, prices, now = Date.now(), priceOn = true) {
  const fired = [], dc = [], all = []; let changed = false;
  for (const a of alerts) {
    if (!a.on) continue; const price = prices[a.symbol]; if (!Number.isFinite(price)) continue;
    if (a.exp && now > a.exp) { a.on = false; a.expired = true; changed = true; continue; }
    const lv = alertLvl(a, now), past = a.dir === 'up' ? price >= lv : price <= lv;
    if (a.wait) { if (!past) { a.wait = false; changed = true; } continue; }
    if (!past) continue;
    const dir0 = a.dir; a.firedAt = now; a.firedPrice = price; changed = true;
    if (a.repeat === 'every') { if (a.cond) a.wait = true; else a.dir = a.dir === 'up' ? 'down' : 'up'; } else a.on = false;
    const txt = alertTxt(a, dir0, price); all.push(txt);
    const nt = a.notify || 'both'; // igual que la app: sin elegir = app y Discord
    if (nt === 'discord' || nt === 'both') dc.push(txt); // Discord también con la app cerrada
    if (priceOn && nt !== 'discord') fired.push({title: 'VORTEX · Alerta', body: txt, tag: 'al-' + a.id, url: APP_URL + '#alerts'});
  }
  return {fired, changed, dc, all};
}
// closes: precios de cierre de velas de 1 minuto (la última es la actual). Devuelve los avisos y actualiza last (enfriamiento por moneda y sentido)
export function moveCheck(sym, closes, pct, last, now = Date.now()) {
  const out = [], price = closes[closes.length - 1]; if (!Number.isFinite(price)) return out;
  for (const [mins, lbl, mult] of MOVE_WIN) {
    const start = closes[closes.length - 1 - mins]; if (!Number.isFinite(start) || !(start > 0)) continue;
    const ch = (price / start - 1) * 100; if (Math.abs(ch) < pct * mult) continue;
    const dir = ch > 0 ? 'up' : 'down', k = sym + '|' + dir; if (now - (last[k] || 0) < MOVE_COOL) continue;
    last[k] = now; out.push({title: 'VORTEX · Movimiento brusco', body: `${baseOf(sym)} ${dir === 'up' ? 'sube' : 'cae'} ${Math.abs(ch).toFixed(1)}% en ${lbl} · ${fmt(price)}`, tag: 'mv-' + sym + '-' + dir, url: APP_URL + '#alerts'});
    break;
  }
  return out;
}

/* ───────── Web Push: VAPID (RFC 8292) + cifrado aes128gcm (RFC 8291) ───────── */
let vapidMem = null; // en memoria: no se lee el KV en cada aviso
async function vapidKeys(env) {
  if (vapidMem && vapidMem.kv === env.KV) return vapidMem.v;
  let v = await env.KV.get('vapid', 'json');
  if (!v) {
    const kp = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
    v = {pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), jwk: await crypto.subtle.exportKey('jwk', kp.privateKey)};
    await env.KV.put('vapid', JSON.stringify(v));
  }
  vapidMem = {kv: env.KV, v}; return v;
}
export async function vapidHeader(endpoint, v, now = Date.now()) {
  const key = await crypto.subtle.importKey('jwk', v.jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({typ: 'JWT', alg: 'ES256'})));
  const body = b64u(enc.encode(JSON.stringify({aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: APP_URL})));
  const sig = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, enc.encode(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${v.pub}`;
}
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name: 'HKDF', hash: 'SHA-256', salt, info}, k, len * 8));
}
export async function encryptPayload(sub, text) {
  const uaPub = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const local = await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({name: 'ECDH', public: uaKey}, local.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, key, concat(enc.encode(text), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}
const vapidMemH = new Map(); // el encabezado firmado vale 12 h por servicio (Google, Apple…): se firma una vez por hora, no en cada aviso
async function vapidAuth(endpoint, v) { const k = new URL(endpoint).origin + '|' + v.pub, h = vapidMemH.get(k); if (h && Date.now() - h.at < 36e5) return h.t; const t = await vapidHeader(endpoint, v); if (vapidMemH.size > 20) vapidMemH.clear(); vapidMemH.set(k, {at: Date.now(), t}); return t; }
export async function sendPush(sub, msg, v) {
  const body = await encryptPayload(sub, JSON.stringify(msg));
  const r = await fetch(sub.endpoint, {method: 'POST', headers: {'content-type': 'application/octet-stream', 'content-encoding': 'aes128gcm', ttl: '43200', urgency: 'high', topic: String(msg.tag || 'vortex').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32), authorization: await vapidAuth(sub.endpoint, v)}, body});
  return r.status;
}

/* ───────── precios ───────── */
/* Binance bloquea las IP de Cloudflare (HTTP 403/451): por eso las alertas de precio y los movimientos bruscos no avisaban.
   Si Binance no responde, los precios y las velas de 1 min se piden a MEXC (mismos símbolos BTCUSDT y mismo formato). */
let binanceDownUntil = 0;
export function mexcPath(path) {
  const u = new URL('https://x' + path);
  if (u.pathname === '/api/v3/ticker/price') return '/api/v3/ticker/price'; // MEXC: la lista completa (luego se filtra)
  if (u.pathname === '/api/v3/klines' && u.searchParams.get('interval') === '1m') return path;
  return null;
}
async function getJSON(path) {
  let err;
  if (Date.now() >= binanceDownUntil) {
    for (const h of HOSTS) { try { const r = await fetch(h + path, {headers: {'user-agent': 'VORTEX-Push/1.0'}}); if (r.ok) return await r.json(); err = new Error(h + ' HTTP ' + r.status); } catch (e) { err = e; } }
    binanceDownUntil = Date.now() + 10 * 6e4; // no se insiste cada minuto: se vuelve a probar en 10 min
  }
  const mp = mexcPath(path);
  if (mp) { try { const r = await fetch('https://api.mexc.com' + mp, {headers: {'user-agent': 'VORTEX-Push/1.0'}}); if (r.ok) return await r.json(); err = new Error('MEXC HTTP ' + r.status); } catch (e) { err = e; } }
  throw err || new Error('Binance no disponible');
}
async function spotPrices(syms) { // solo las monedas con alerta; si Binance rechaza la lista (símbolo raro), se piden todas
  if (!syms.length) return {};
  if (syms.length <= 60) { try { const d = await getJSON('/api/v3/ticker/price?symbols=' + encodeURIComponent(JSON.stringify(syms))), o = {}; for (const t of d) o[t.symbol] = +t.price; return o; } catch {} }
  return allPrices();
}
async function allPrices() { const d = await getJSON('/api/v3/ticker/price'), o = {}; for (const t of d) o[t.symbol] = +t.price; return o; }
/* Precios de otros exchanges y futuros (clave «SIMBOLO@exchange», como en la app). Un solo pedido por exchange. */
const nk = s => String(s).toUpperCase().replace(/[-_/]/g, '').replace(/SWAP$/, '');
const SRC_PRICES = {
  binancef: async ks => ks && ks.length <= 12 ? (await Promise.all(ks.map(async k => { const t = await (await fetch('https://fapi.binance.com/fapi/v1/ticker/price?symbol=' + encodeURIComponent(k.split('@')[0]))).json(); return [t.symbol, t.price]; }))) : (await (await fetch('https://fapi.binance.com/fapi/v1/ticker/price')).json()).map(t => [t.symbol, t.price]),
  bybit: async () => (await (await fetch('https://api.bybit.com/v5/market/tickers?category=spot')).json()).result.list.map(t => [t.symbol, t.lastPrice]),
  bybitf: async () => (await (await fetch('https://api.bybit.com/v5/market/tickers?category=linear')).json()).result.list.map(t => [t.symbol, t.lastPrice]),
  okx: async () => (await (await fetch('https://www.okx.com/api/v5/market/tickers?instType=SPOT')).json()).data.map(t => [t.instId, t.last]),
  okxf: async () => (await (await fetch('https://www.okx.com/api/v5/market/tickers?instType=SWAP')).json()).data.map(t => [t.instId, t.last]),
  bingx: async () => (await (await fetch('https://open-api.bingx.com/openApi/spot/v1/ticker/24hr?timestamp=' + Date.now())).json()).data.map(t => [t.symbol, t.lastPrice]),
  bingxf: async () => (await (await fetch('https://open-api.bingx.com/openApi/swap/v2/quote/ticker')).json()).data.map(t => [t.symbol, t.lastPrice]),
  mexc: async () => (await (await fetch('https://api.mexc.com/api/v3/ticker/price')).json()).map(t => [t.symbol, t.price]),
  gate: async () => (await (await fetch('https://api.gateio.ws/api/v4/spot/tickers')).json()).map(t => [t.currency_pair, t.last]),
  bitget: async () => (await (await fetch('https://api.bitget.com/api/v2/spot/market/tickers')).json()).data.map(t => [t.symbol, t.lastPr]),
  kucoin: async () => (await (await fetch('https://api.kucoin.com/api/v1/market/allTickers')).json()).data.ticker.map(t => [t.symbol, t.last]),
  htx: async () => (await (await fetch('https://api.huobi.pro/market/tickers')).json()).data.map(t => [t.symbol, t.close]),
  yh: async ks => (await Promise.all(ks.slice(0, 20).map(async k => { const sym = k.split('@')[0], q = await yhQuote(sym); return q ? [sym, q.p] : null; }))).filter(Boolean) // bolsa, índices, forex y materias primas
};
export async function otherPrices(keys) { // keys: ['HYPEUSDT@binancef', …] → {'HYPEUSDT@binancef': 75.1, …}
  const by = {}; for (const k of keys) { const i = k.indexOf('@'); if (i > 0) (by[k.slice(i + 1)] = by[k.slice(i + 1)] || []).push(k); }
  const out = {};
  await Promise.all(Object.entries(by).map(async ([src, ks]) => {
    if (!SRC_PRICES[src]) return;
    try { const m = new Map((await SRC_PRICES[src](ks)).map(([sym, p]) => [nk(sym), +p])); for (const k of ks) { const p = m.get(nk(k.split('@')[0])); if (Number.isFinite(p)) out[k] = p; } } catch (e) { console.warn('precios', src, e.message); }
  }));
  return out;
}
async function closes1m(sym) { const d = await getJSON(`/api/v3/klines?symbol=${sym}&interval=1m&limit=61`); return d.map(k => +k[4]); }

/* ───────── ronda programada (cada minuto) ─────────
   1) Se leen solo los dispositivos con algo encendido (id + monedas), se piden los precios UNA vez.
   2) Se reparten en tandas pequeñas (/int/tickbatch), cada una en su propia llamada: así aguanta miles de celulares
      sin pasar el límite de CPU ni de subpeticiones de cada llamada del plan gratis. */
/* Los dispositivos de una misma cuenta van siempre en la misma tanda: así Discord, Telegram y el webhook (que son de la cuenta) salen UNA vez */
const chunkAcct = (rows, n) => { const by = new Map(); for (const r of rows) { const k = r.uid ? 'u:' + r.uid : 'd:' + r.id; (by.get(k) || by.set(k, []).get(k)).push(r); } const o = []; let c = []; for (const g of by.values()) { c.push(...g); if (c.length >= n) { o.push(c); c = []; } } if (c.length) o.push(c); return o; };
const oncePer = () => { const seen = new Set(); return (id, d, kind, t) => { const k = (d.uid || id) + '|' + kind + '|' + t; if (seen.has(k)) return false; seen.add(k); return true; }; };
const chunkArr = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
async function tick(env, now = Date.now()) {
  const S = storeOf(env), rows = await S.activeRows();
  { const hb = (await env.KV.get('hb', 'json')) || {}; if (now - (hb.at || 0) > 15 * 6e4) await env.KV.put('hb', JSON.stringify({at: now, devices: rows.length, store: S.kind})); } // latido: la app puede ver que el servidor sí está revisando
  if (!rows.length) return {devices: 0, batches: 0, sent: 0, gone: 0, errors: 0};
  const keys = [...new Set(rows.flatMap(r => r.syms))], spot = keys.filter(k => !k.includes('@')), other = keys.filter(k => k.includes('@'));
  const prices = spot.length ? await spotPrices(spot).catch(() => ({})) : {};
  if (other.length) Object.assign(prices, await otherPrices(other).catch(() => ({})));
  const moves = {}; if (rows.some(r => r.mv)) await Promise.all(MOVE_TOP.map(s => closes1m(s).then(c => { moves[s] = c; }).catch(() => {})));
  const job = list => { const p = {}; for (const r of list) for (const k of r.syms) if (k in prices) p[k] = prices[k]; return {ids: list.map(r => r.id), prices: p, moves: list.some(r => r.mv) ? moves : {}, now}; };
  const batches = chunkAcct(rows, Math.max(PUSH_BATCH, Math.ceil(rows.length / TICK_FAN))), res = await pool(batches, 6, b => self(env, '/int/tickbatch', job(b)));
  const sum = k => res.reduce((a, r) => a + (r && +r[k] || 0), 0);
  return {devices: rows.length, batches: batches.length, sent: sum('sent'), gone: sum('gone'), left: sum('left'), errors: res.filter(r => r && r.error).length};
}
/* ───────── Bandeja de salida ─────────
   Cada aviso entra primero a la bandeja del dispositivo y sale en cuanto hay lugar: p = notificación, dc = Discord, cx = Telegram y webhook.
   Si el servicio falla (red, 429, 5xx) se reintenta hasta 3 veces en las rondas siguientes; a los 45 min un aviso ya no sirve y se descarta. */
const enq = (d, items, now) => { if (items.length) d.q = (d.q || []).concat(items.map(x => ({...x, t: now}))).slice(-MAX_Q); return items.length > 0; };
const budgetOf = env => ({env, push: perBatch(env), ext: extMax(env)});
const hookOf = (d, env) => (/^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\//.test(d.dcUrl || '') ? d.dcUrl : String((env && env.DISCORD_WEBHOOK) || '').trim());
async function flushQ(env, d, B, now) { // → {sent, gone}; lo que no salió se queda en d.q
  const keep = []; let sent = 0, gone = false, last = null; const L = (d.q || []).filter(x => x && now - x.t < Q_TTL); if (!L.length) { delete d.q; return {sent, gone}; } const v = L.some(x => x.k === 'p') ? await vapidKeys(env) : null;
  for (const x of L) {
    const cost = x.k === 'cx' ? 2 : 1; if (gone || B.ext < cost || (x.k === 'p' && B.push < 1)) { keep.push(x); continue; } B.ext -= cost; let ok = false, st = 0;
    try {
      if (x.k === 'p') { B.push--; st = await sendPush(d.sub, x.m, v); ok = st >= 200 && st < 300; if (ok) sent++; if (st === 404 || st === 410) { gone = true; ok = true; } else if (!ok && st !== 429 && st < 500) ok = true; last = {at: now, st, n: L.length, title: String(x.m.title || '').slice(0, 60)}; }
      else if (x.k === 'dc') { const h = hookOf(d, env); if (h) { const r = await fetch(h, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({username: 'VORTEX', embeds: [{title: x.ti, description: x.x, color: x.c}]})}); ok = r.status !== 429 && r.status < 500; } else ok = true; }
      else { if (d.cx) await cxSend(d.cx, [x.i]); ok = true; }
    } catch (e) { if (x.k === 'p') last = {at: now, st: 'err: ' + String(e.message).slice(0, 60), n: L.length, title: String(x.m.title || '').slice(0, 60)}; console.warn('aviso', x.k, e.message); }
    if (!ok && (x.n = (x.n || 0) + 1) < Q_TRIES) keep.push(x);
  }
  if (keep.length) d.q = keep; else delete d.q; if (last) d.lastPush = last; return {sent, gone};
}
/* Una tanda de la ronda: evalúa las alertas, movimientos y trades de unos pocos dispositivos y manda sus avisos */
async function tickBatch(env, b) {
  const S = storeOf(env), now = +b.now || Date.now(), prices = b.prices || {}, moves = b.moves || {};
  const devs = (await S.getMany((b.ids || []).slice(0, 4000))).filter(([, d]) => d && d.sub).sort((x, y) => (y[1].q ? 1 : 0) - (x[1].q ? 1 : 0)), B = budgetOf(env); // primero lo que quedó pendiente del minuto anterior
  const liveTrades = d => (d.trades || []).filter(t => !(t.m && t.m.done)).length && now - (d.syncAt || 0) < TRADE_TTL ? d.trades.filter(t => !(t.m && t.m.done)) : [];
  let sent = 0, left = 0; const gone = [], changedList = [], once = oncePer();
  for (const [id, d] of devs) {
    const msgs = [], dcI = [], r = evalAlerts(d.alerts || [], prices, now, d.priceOn !== false); msgs.push(...r.fired); let changed = r.changed; const cxI = r.all.map(t => ({kind: 'price', title: 'Alerta de precio', text: t}));
    if (r.dc.length && dcAllow(d, 'price')) dcI.push(...r.dc.slice(0, 2).map(x => ({k: 'dc', ti: 'Alerta de precio', x, c: 0x548fff})));
    if (d.move && d.move.on) { d.moveLast = d.moveLast || {}; for (const s of MOVE_TOP) if (moves[s]) { const m = moveCheck(s, moves[s], d.move.pct, d.moveLast, now); if (m.length) { msgs.push(...m); cxI.push(...m.map(x => ({kind: 'move', title: 'Movimiento brusco', text: x.body}))); changed = true; } } }
    for (const t of liveTrades(d)) { // tus trades abiertos: escalones de ganancia/pérdida, cerca de TP/SL/liquidación, breakeven y tus niveles
      t.m = t.m || {}; const r2 = TW.evalTrade(t, prices[t.k], t.m, now, {step: d.tradeStep, fmt, url: APP_URL});
      if (r2.changed) changed = true; msgs.push(...r2.msgs); cxI.push(...r2.msgs.map(x => ({kind: 'trade', title: String(x.title || '').replace(/^VORTEX · /, ''), text: x.body})));
    }
    if (d.testAt) { msgs.push({title: 'VORTEX · Prueba con la app cerrada', body: 'Si ves esto con VORTEX cerrada, tus avisos funcionan ✅', tag: 'test2', url: APP_URL + '#alerts'}); delete d.testAt; changed = true; }
    if (enq(d, [...msgs.slice(0, 8).map(m => ({k: 'p', m})), ...dcI.filter(i => once(id, d, 'dc', i.x)), ...(d.cx && (d.cx.tg || d.cx.wh) ? cxI.slice(0, 4).filter(i => once(id, d, 'cx', i.text)).map(i => ({k: 'cx', i})) : [])], now)) changed = true; // Discord, Telegram y webhook también con la app cerrada
    if (d.q) { const f = await flushQ(env, d, B, now); sent += f.sent; if (f.gone) gone.push(id); else if (d.q) left += d.q.length; changed = true; }
    if (changed && !gone.includes(id)) { d.updated = now; changedList.push([id, d]); }
  }
  if (changedList.length) await S.putMany(changedList);
  if (gone.length) await S.delMany(gone); // suscripción vencida (se desinstaló la app o se quitó el permiso)
  return {devices: devs.length, sent, gone: gone.length, left};
}
/* Reparte una lista de dispositivos en pocas llamadas internas (como mucho «fan»): si son muchos crece cada tanda, no el número de tandas */
async function fanout(env, ids, size, path, extra = {}, fan = CAST_FAN) { return ids.length ? pool(chunkArr(ids, Math.max(size, Math.ceil(ids.length / fan))), 6, b => self(env, path, {...extra, ids: b})) : []; }
/* Un aviso para muchos dispositivos: sale lo que cabe en esta llamada y el resto queda en su bandeja (la ronda de cada minuto lo manda) */
async function castTo(env, ids, msgOf) {
  const S = storeOf(env), B = budgetOf(env), now = Date.now(), gone = [], save = []; let sent = 0, left = 0;
  for (const [id, d] of await S.getMany((ids || []).slice(0, 8000))) { const m = d && d.sub && msgOf(d); if (!m) continue; const had = !!d.q; enq(d, [{k: 'p', m}], now); const f = await flushQ(env, d, B, now); sent += f.sent; if (f.gone) gone.push(id); else if (d.q || had) { left += (d.q || []).length; save.push([id, d]); } }
  if (save.length) await S.putMany(save); if (gone.length) await S.delMany(gone); return {sent, gone: gone.length, left};
}
const sumOf = (res, k) => (res || []).reduce((a, r) => a + (r && +r[k] || 0), 0);

/* ───────── IA de VORTEX (Pollinations con TU clave secreta) ─────────
   La clave de Pollinations (producto gratuito) va aquí fija: cualquier persona usa la IA sin escribir claves ni datos.
   La app le pide la IA a /ai y este Worker la reenvía a gen.pollinations.ai (con límite por IP para que nadie abuse). */
const POLLEN_KEY = ''; // la clave ya no va escrita en el código: si algún día hay créditos, se guarda como secreto POLLEN_KEY del Worker
const AI_KEY_HASH = '2ab4147ae8ba67933529aa916c753628bd1374ba24387f4cfdaabb0a25a9bcb6';
const AI_URL = 'https://gen.pollinations.ai/v1/chat/completions', AI_MODELS = 'https://gen.pollinations.ai/text/models', AI_MAX_BODY = 1600000, AI_MAX_TOKENS = 4000;
const AI_MODELS_OK = ['openai', 'openai-fast', 'openai-large', 'mistral', 'gemini', 'gemini-fast', 'deepseek', 'qwen-coder', 'claude-fast', 'grok', 'openai-audio', 'gpt-5.4-mini', 'grok-fast']; // openai-audio: transcribe tu voz (dictado en la PC)
const sha256 = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const aiHits = new Map(); // límite por IP (por instancia): evita que alguien gaste tus créditos a lo loco
/* Límite de peticiones REPARTIDO en toda la red de Cloudflare (enlaces «RL» y «AI_RL» del Worker): aunque alguien mande miles de
   consultas desde muchos servidores a la vez, cada IP tiene su cupo por minuto. Si el enlace no existe, se usa el límite en memoria. */
async function rlOk(env, name, key) { const b = env && env[name]; if (!b || typeof b.limit !== 'function') return true; try { const r = await b.limit({key: String(key).slice(0, 120)}); return !!(r && r.success); } catch { return true; } }
const ipOf = req => req.headers.get('cf-connecting-ip') || 'x';
function aiAllowed(ip, now = Date.now()) { const h = (aiHits.get(ip) || []).filter(t => now - t < 60000); if (h.length >= 20) return false; h.push(now); aiHits.set(ip, h); if (aiHits.size > 5000) aiHits.clear(); return true; }
/* ───────── IA open source y gratis (sin créditos): Cloudflare Workers AI → Groq → Pollinations ─────────
   Cada uso tiene su modelo: chat (Nexus Pixel, briefing), vision (Analizar gráfico con captura) y code (Laboratorio de Pine).
   Workers AI usa el cupo diario gratis de tu cuenta de Cloudflare (enlace «AI» del Worker). Groq se usa si existe el secreto GROQ_KEY (cuenta gratis). */
export const OPEN_AI = {
  /* 24 dic 2026: más respaldos (Groq y Cloudflare tienen cupos separados) y captura también por Groq: antes solo la leía Cloudflare. */
  chat: {groq: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'], gemini: ['gemini-2.5-flash', 'gemini-2.5-flash-lite'], mistral: ['mistral-small-latest'], openrouter: ['openai/gpt-oss-120b:free'], wai: ['@cf/openai/gpt-oss-120b', '@cf/google/gemma-4-26b-a4b-it', '@cf/zai-org/glm-4.7-flash', '@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/mistralai/mistral-small-3.1-24b-instruct', '@cf/openai/gpt-oss-20b', '@cf/meta/llama-3.3-70b-instruct-fp8-fast']},
  vision: {groq: ['qwen/qwen3.8-27b'], gemini: ['gemini-2.5-flash', 'gemini-2.5-flash-lite'], mistral: ['mistral-small-latest'], wai: ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/mistralai/mistral-small-3.1-24b-instruct']},
  code: {groq: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'], gemini: ['gemini-2.5-flash'], wai: ['@cf/qwen/qwen2.5-coder-32b-instruct', '@cf/openai/gpt-oss-120b', '@cf/zai-org/glm-4.7-flash', '@cf/google/gemma-4-26b-a4b-it']},
  /* Nexus Pixel (el avatar del gráfico): su propia cadena de IA gratis, separada de los bots.
     Antes usaba «qwen/qwen3.6-27b» (ese nombre ya no existe en Groq) y GPT-OSS 120B, cuyo cupo diario gratis (200 000 tokens) se lo
     acaban los bots, el Vigía y las salas: por la noche ya no quedaba nada, Pixel caía en Pollinations y contestaba «sin créditos».
     Ahora: Qwen 3.x (el más nuevo que haya) → GPT-OSS 120B → Kimi K2 → Llama 3.3 70B → GPT-OSS 20B en Groq (cada modelo tiene su PROPIO cupo diario),
     luego Gemini 2.5 Flash / Mistral / OpenRouter gratis si pusiste su clave (GEMINI_KEY, MISTRAL_KEY, OPENROUTER_KEY), y al final Cloudflare.
     Los nombres de Groq se buscan solos en su lista de modelos, así un cambio de versión ya no la rompe.
     «see» = sus ojos: un modelo con visión describe la captura del gráfico y luego el modelo que razona decide. */
  /* Noviembre 2026: Pixel ya tiene IA EXCLUSIVA. PIXEL_GROQ_KEY y CEREBRAS_KEY (cuentas gratis) solo las usa Pixel; ninguna otra
     herramienta de VORTEX las toca, así su cupo diario es solo suyo. Al final de todo, el servicio público sin clave de Pollinations. */
  pixel: {order: ['PixelGroq', 'Cerebras', 'Groq', 'Gemini', 'Mistral', 'OpenRouter', 'Cloudflare', 'Anon'], pixelgroq: [/^qwen\/qwen3/, 'openai/gpt-oss-120b', /kimi-k2/, 'llama-3.3-70b-versatile'], cerebras: [/^gpt-oss-120b$/, 'gpt-oss-120b', /^qwen-3-235b.*instruct/, /^qwen-3/, /^llama-3\.3-70b$/, 'llama-3.3-70b', /^llama/], anon: ['openai'], groq: [/^qwen\/qwen3/, 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b', /kimi-k2/, 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b'], gemini: ['gemini-2.5-flash', 'gemini-2.5-flash-lite'], mistral: ['mistral-medium-latest', 'mistral-small-latest'], openrouter: ['openai/gpt-oss-120b:free', 'deepseek/deepseek-chat-v3.1:free', 'qwen/qwen3-235b-a22b:free'], wai: ['@cf/openai/gpt-oss-120b', '@cf/zai-org/glm-4.7-flash', '@cf/google/gemma-4-26b-a4b-it'], json: true, cap: 25000, budget: 50000},
  see: {gemini: ['gemini-2.5-flash', 'gemini-2.5-flash-lite'], mistral: ['mistral-small-latest'], groq: [/^qwen\/qwen3/], wai: ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-4-26b-a4b-it', '@cf/mistralai/mistral-small-3.1-24b-instruct'], pixelgroq: [/llama-4-(scout|maverick)/], order: ['Gemini', 'PixelGroq', 'Mistral', 'Cloudflare', 'Groq'], cap: 22000, budget: 32000}
};
export const AI_TASKS = Object.keys(OPEN_AI);
/* IAs que cada persona puede elegir (mismos ids que ai-pick.js). La elegida contesta primero; si falla, sigue la lista automática.
   vis: ve capturas. Con captura y una IA que no ve, se usa la automática de «vision». Nexus Pixel no usa esto. */
export const AI_PICK = {
  'gpt-oss': {groq: 'openai/gpt-oss-120b', wai: '@cf/openai/gpt-oss-120b'}, qwen: {groq: 'qwen/qwen3.8-27b', wai: '@cf/qwen/qwen3.8-27b', vis: true}, gemma: {wai: '@cf/google/gemma-4-26b-a4b-it', vis: true},
  llama: {wai: '@cf/meta/llama-3.3-70b-instruct-fp8-fast'}, glm: {wai: '@cf/zai-org/glm-4.7-flash'}, mistral: {wai: '@cf/mistralai/mistral-small-3.1-24b-instruct', vis: true}, 'gpt-oss-mini': {groq: 'openai/gpt-oss-20b', wai: '@cf/openai/gpt-oss-20b'}
};
const pickId = m => (Object.entries(AI_PICK).find(([, p]) => p.groq === m || p.wai === m) || [''])[0];
/* Descansos: una IA en su límite se deja al final un rato, para no perder tiempo con ella en cada consulta */
const aiRest = new Map(); export const resetRest = () => aiRest.clear();
const restKey = (who, m) => who + '|' + m, isResting = (who, m) => Math.max(aiRest.get(restKey(who, m)) || 0, aiRest.get(restKey(who, '*')) || 0) > Date.now();
const cfDayOver = e => /\b4006\b|daily free allocation|10,?000 neurons/i.test(String(e && e.message || e)); // se acabó el cupo gratis de hoy en Cloudflare
function noteRest(who, m, e) {
  if (who === 'Cloudflare' && cfDayOver(e)) { const d = new Date(); aiRest.set(restKey(who, '*'), Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)); }
  else if (/ 429$/.test(e && e.message || '')) aiRest.set(restKey(who, m), Date.now() + Math.min(Math.max((e.retry || 30) * 1000, 10000), 6 * 3600e3));
  else if (/ (401|403|404)$/.test(e && e.message || '')) aiRest.set(restKey(who, m), Date.now() + 3600e3);
}
export function pickStates(env) { return Object.entries(AI_PICK).map(([id, p]) => { const r = [env.GROQ_KEY && p.groq && ['Groq', p.groq], env.AI && p.wai && ['Cloudflare', p.wai]].filter(Boolean); return {id, vis: !!p.vis, state: !r.length ? 'off' : r.every(x => isResting(...x)) ? 'rest' : 'ok'}; }); }
const OPEN_NAME = m => m.replace(/^@cf\/[^/]+\//, '').replace(/^(openai|meta-llama|qwen)\//, '');
export const hasImg = msgs => (msgs || []).some(m => Array.isArray(m.content) && m.content.some(p => p && p.type === 'image_url'));
export const noImg = msgs => (msgs || []).map(m => Array.isArray(m.content) ? {role: m.role, content: m.content.filter(p => p && p.type === 'text').map(p => p.text).join('\n') + '\n(La captura no se pudo analizar: usa los datos numéricos del gráfico.)'} : m);
export function aiText(j) { // respuesta de Workers AI o de una API tipo OpenAI → texto
  if (!j) return ''; if (typeof j === 'string') return j;
  const r = j.result || j; if (typeof r.response === 'string') return r.response;
  const c = r.choices && r.choices[0]; if (c) return (c.message && (typeof c.message.content === 'string' ? c.message.content : Array.isArray(c.message.content) ? c.message.content.map(x => x.text || '').join('') : '')) || c.text || '';
  if (typeof r.output_text === 'string') return r.output_text;
  if (Array.isArray(r.output)) return r.output.filter(o => o && o.type === 'message').flatMap(o => o.content || []).map(x => x.text || '').join('');
  return '';
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('tiempo')), ms))]);
/* Parámetros propios de cada modelo de Groq: los que razonan esconden su razonamiento (solo llega la respuesta) */
export function groqExtra(m, task) {
  if (/^qwen\//.test(m)) return task === 'chat' || task === 'vision' ? {reasoning_effort: 'none'} : {reasoning_format: 'hidden'}; // en el chat, pensar se comía los tokens de la respuesta
  if (/gpt-oss/.test(m)) return {reasoning_effort: task === 'pixel' || task === 'code' ? 'medium' : 'low', include_reasoning: false};
  return {};
}
/* Lista real de modelos de Groq (se guarda 6 h): los nombres cambian con cada versión y uno viejo daba error 404 */
let groqList = null; const modelLists = {};
export async function groqModels(env, fetchFn = fetch) {
  if (groqList && Date.now() - groqList.t < 6 * 3600e3) return groqList.ids;
  try { const r = await fetchFn('https://api.groq.com/openai/v1/models', {headers: {authorization: 'Bearer ' + env.GROQ_KEY}, signal: AbortSignal.timeout(5000)}); if (r.ok) { const j = await r.json(), ids = (j.data || []).map(x => x && x.id).filter(Boolean); if (ids.length) { groqList = {t: Date.now(), ids}; return ids; } } } catch {}
  return groqList ? groqList.ids : null;
}
/* Lista de modelos de las cuentas EXCLUSIVAS de Pixel (Groq de Pixel, Cerebras): igual que Groq, se guarda 6 h */
export async function providerModels(who, env, fetchFn = fetch) {
  if (who === 'Groq') return groqModels(env, fetchFn);
  const P = OAI[who], c = modelLists[who]; if (!P || !P.models) return null; if (c && Date.now() - c.t < 6 * 3600e3) return c.ids;
  try { const r = await fetchFn(P.models, {headers: {authorization: 'Bearer ' + P.key(env)}, signal: AbortSignal.timeout(5000)}); if (r.ok) { const j = await r.json(), ids = (j.data || j.models || []).map(x => x && (x.id || x.name)).filter(Boolean); if (ids.length) { modelLists[who] = {t: Date.now(), ids}; return ids; } } } catch {}
  return c ? c.ids : null;
}
export const resetGroqList = () => { groqList = null; for (const k of Object.keys(modelLists)) delete modelLists[k]; };
/* Preferencias (texto exacto o patrón) → nombres que de verdad existen. Sin lista: solo los nombres exactos. */
export function resolveModels(prefs, ids) {
  const out = [];
  for (const p of prefs || []) {
    if (typeof p === 'string') { if (!ids || ids.includes(p)) out.push(p); continue; }
    if (!ids) continue; const hit = ids.filter(id => p.test(id) && !/guard|safeguard|tts|whisper|embed/.test(id)).sort().reverse()[0]; if (hit) out.push(hit);
  }
  return [...new Set(out)];
}
/* Proveedores gratis compatibles con OpenAI (cada uno solo si existe su clave) */
const OAI = {
  Groq: {url: 'https://api.groq.com/openai/v1/chat/completions', key: e => e.GROQ_KEY},
  PixelGroq: {url: 'https://api.groq.com/openai/v1/chat/completions', models: 'https://api.groq.com/openai/v1/models', key: e => e.PIXEL_GROQ_KEY}, // SOLO Nexus Pixel
  Cerebras: {url: 'https://api.cerebras.ai/v1/chat/completions', models: 'https://api.cerebras.ai/v1/models', key: e => e.CEREBRAS_KEY}, // SOLO Nexus Pixel (plan gratis)
  Gemini: {url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: e => e.GEMINI_KEY},
  Mistral: {url: 'https://api.mistral.ai/v1/chat/completions', key: e => e.MISTRAL_KEY},
  OpenRouter: {url: 'https://openrouter.ai/api/v1/chat/completions', key: e => e.OPENROUTER_KEY}
};
export function providerExtra(who, m, task) {
  if (who === 'Groq' || who === 'PixelGroq') return groqExtra(m, task);
  if (who === 'Cerebras') return /gpt-oss/.test(m) ? {reasoning_effort: 'medium'} : {};
  if (who === 'Gemini' && /2\.5/.test(m)) return {reasoning_effort: task === 'pixel' ? 'low' : 'none'}; // piensa un poco (Pixel) sin comerse los tokens
  return {};
}
/* El plan gratis de Groq acepta 8,000 tokens por minuto y modelo, sumando lo que se manda y lo que se reserva para contestar: un mensaje más
   grande se rechaza SIEMPRE (413) aunque esa IA esté libre. Por eso a Groq se le manda recortado: se acorta por en medio el texto más largo
   (casi siempre los datos del gráfico) y se conservan las instrucciones, la pregunta (va al final) y la captura. */
const GROQ_TPM = 7400, IMG_TOK = 1500, partsOf = m => typeof m.content === 'string' ? [m] : (m.content || []).filter(p => p && p.type === 'text'), keyOf = p => 'text' in p ? 'text' : 'content';
export const tokensOf = msgs => msgs.reduce((a, m) => a + 6 + partsOf(m).reduce((t, p) => t + String(p[keyOf(p)] || '').length / 3, 0) + (Array.isArray(m.content) ? m.content.filter(p => p && p.type === 'image_url').length * IMG_TOK : 0), 0);
export function shrinkMsgs(msgs, max) {
  const out = msgs.map(m => Object.assign({}, m, Array.isArray(m.content) ? {content: m.content.map(p => Object.assign({}, p))} : {})), all = out.flatMap(m => partsOf(m).map(p => [p, keyOf(p), m.role === 'system']));
  for (let i = 0; i < 40 && all.length && tokensOf(out) > max; i++) {
    const free = all.filter(x => !x[2] && x[0][x[1]].length > 600), [p, k] = (free.length ? free : all).reduce((a, b) => b[0][b[1]].length > a[0][a[1]].length ? b : a), t = p[k], keep = Math.max(300, t.length - Math.ceil((tokensOf(out) - max) * 3) - 60, Math.floor(t.length * .5));
    if (keep >= t.length) break; const head = Math.ceil(keep * .6); p[k] = t.slice(0, head) + '\n[…datos recortados…]\n' + t.slice(t.length - (keep - head));
  }
  return out;
}
export async function openChain(env, task, messages, opts = {}, fetchFn = fetch) {
  const T = OPEN_AI[task] || OPEN_AI.chat, max_tokens = Math.min(+opts.max_tokens || 1600, AI_MAX_TOKENS), temperature = Number.isFinite(+opts.temperature) ? +opts.temperature : .4, tried = [], own = task !== 'pixel' && task !== 'see'; // own: secciones con selector y descansos; Pixel sigue con su propia cadena, sin cambios
  const end = Date.now() + (T.budget || 120000), left = () => end - Date.now(), cap = ms => Math.max(4000, Math.min(T.cap || ms, ms, left()));
  const clean = t => String(t || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^[\s\S]*?<\/think>/, '').trim();
  const viaOai = who => async (m, msgs) => {
    const P = OAI[who], base = {model: m, messages: msgs, max_tokens, temperature, ...providerExtra(who, m, task)}, json = T.json && opts.json ? {response_format: {type: 'json_object'}} : {};
    if (own && who === 'Groq') { base.max_tokens = Math.min(max_tokens, task === 'code' ? 3200 : 1600); base.messages = shrinkMsgs(msgs, GROQ_TPM - base.max_tokens); }
    const go = b => fetchFn(P.url, {method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer ' + P.key(env)}, body: JSON.stringify(b), signal: AbortSignal.timeout(cap(45000))});
    let r = await go({...base, ...json});
    if (!r.ok && r.status === 400) { const lite = {model: m, messages: base.messages, max_tokens: base.max_tokens, temperature}; r = await go(json.response_format ? {...base} : lite); if (!r.ok && r.status === 400) r = await go(lite); } // el modelo no acepta algún parámetro (modo JSON o de razonamiento): se pide normal
    if (r.status === 413 && own) r = await go({...base, messages: shrinkMsgs(msgs, Math.max(900, GROQ_TPM * .6 - base.max_tokens))}); // todavía grande: una vez más, más corto
    if (!r.ok) { const e = new Error(who.toLowerCase() + ' ' + r.status); e.retry = +((r.headers && r.headers.get && r.headers.get('retry-after')) || 0); throw e; } return clean(aiText(await r.json()));
  };
  const viaWai = async (m, msgs) => {
    const run = x => withTimeout(env.AI.run(m, Object.assign({messages: msgs, max_tokens, temperature}, x)), cap(own ? 30000 : 55000)).then(j => clean(aiText(j)));
    if (!own || !/qwen3|glm-|gemma-4/.test(m)) return run(); // los que «piensan»: sin apagarlo gastaban los tokens pensando y contestaban vacío
    try { return await run({chat_template_kwargs: {enable_thinking: false}}); } catch (e) { if (cfDayOver(e) || /^tiempo$/.test(e && e.message || '')) throw e; return run(); }
  };
  const routes = []; const add = (who, list, fn) => { for (const m of list || []) routes.push([who, m, fn]); };
  const viaAnon = async (m, msgs) => { // servicio público SIN CLAVE (no usa créditos): último recurso de Pixel
    const r = await fetchFn(ANON_URL, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({model: m, messages: noImg(msgs), max_tokens, temperature, private: true, referrer: 'vortex-nexus'}), signal: AbortSignal.timeout(cap(40000))});
    if (!r.ok) throw new Error('anon ' + r.status); const raw = await r.text(); let t = raw; try { t = aiText(JSON.parse(raw)); } catch {} t = clean(t); if (/free limit reached|per ip|retry after \d+s/i.test(t.slice(0, 300))) throw new Error('anon límite'); return t;
  };
  for (const who of T.order || ['Groq', 'Gemini', 'Mistral', 'OpenRouter', 'Cloudflare']) { // Groq primero si tienes clave: es el más rápido
    if (who === 'Cloudflare') { if (env.AI) add('Cloudflare', T.wai, viaWai); continue; }
    if (who === 'Anon') { add('sin clave', T.anon, viaAnon); continue; }
    if (!OAI[who] || !OAI[who].key(env) || !(T[who.toLowerCase()] || []).length) continue;
    const list = T[who.toLowerCase()], pat = list.some(p => typeof p !== 'string'), ids = pat && (who === 'Groq' || OAI[who].models) ? await providerModels(who, env, fetchFn) : null;
    add(who, pat ? resolveModels(list, ids) : list, viaOai(who));
  }
  if (own) {
    const P = Object.prototype.hasOwnProperty.call(AI_PICK, opts.pick) ? AI_PICK[opts.pick] : null, auto = routes.splice(0), first = [];
    if (P && (P.vis || !hasImg(messages))) { if (P.groq && env.GROQ_KEY) first.push(['Groq', P.groq, viaOai('Groq')]); if (P.wai && env.AI) first.push(['Cloudflare', P.wai, viaWai]); }
    const big = tokensOf(messages) + Math.min(max_tokens, task === 'code' ? 3200 : 1600) > GROQ_TPM, late = x => isResting(x[0], x[1]) ? 2 : big && x[0] === 'Groq' ? 1 : 0; // las libres donde cabe completo → Groq recortado → las que descansan
    const rest = auto.filter(a => !first.some(f => f[0] === a[0] && f[1] === a[1])); routes.push(...first, ...[0, 1, 2].flatMap(n => rest.filter(x => late(x) === n)));
  }
  let cfOver = false; const soon = [];
  for (const [who, m, fn] of routes) {
    if (left() < 4000) break; if (cfOver && who === 'Cloudflare') continue; // sin cupo hoy: no insistir con cada modelo
    try { const text = await fn(m, messages); if (text && text.length > 1 && !NO_CREDIT.test(text.slice(0, 300))) return {text, model: OPEN_NAME(m) + ' · ' + who, used: pickId(m)}; tried.push(m + ': vacío'); }
    catch (e) { tried.push(m + ': ' + String(e && e.message || e).slice(0, 60)); if (own) { noteRest(who, m, e); if (who === 'Groq' && / 429$/.test(e && e.message || '') && e.retry && e.retry <= 30) soon.push([Date.now() + e.retry * 1000, who, m, fn]); } if (who === 'Cloudflare' && cfDayOver(e)) cfOver = true; }
  }
  for (const [t, who, m, fn] of soon.sort((a, b) => a[0] - b[0]).slice(0, 2)) { // todas ocupadas: el límite por minuto se libera en segundos; mejor esperar que rendirse
    const w = Math.max(0, t - Date.now()) + 400; if (left() < w + 6000) break; await new Promise(ok => setTimeout(ok, opts.noWait ? 0 : w));
    try { const text = await fn(m, messages); if (text && text.length > 1 && !NO_CREDIT.test(text.slice(0, 300))) { aiRest.delete(restKey(who, m)); return {text, model: OPEN_NAME(m) + ' · ' + who, used: pickId(m)}; } } catch (e) { tried.push(m + ' (2.º): ' + String(e && e.message || e).slice(0, 60)); noteRest(who, m, e); }
  }
  if (own && tried.length) console.log('IA sin respuesta (' + task + '): ' + tried.join(' | ').slice(0, 900));
  if ((task === 'vision' || task === 'pixel') && hasImg(messages) && left() > 6000) { const r = await openChain(env, task === 'pixel' ? 'pixel' : 'chat', noImg(messages), opts, fetchFn); if (r) return Object.assign(r, {image: false}); } // sin visión disponible: analiza con los datos
  return null;
}
/* ───────── Voz → texto para Nexus Pixel (4 dic 2026) ─────────
   Antes el audio se mandaba al modelo «openai-audio» de Pollinations; desde que se acabaron sus créditos casi no entendía
   (o contestaba otra cosa, porque el modelo de chat recibía el mensaje sin el audio). Ahora se transcribe con Whisper large v3
   turbo, gratis y hecho solo para transcribir: Groq (clave de Pixel o la general) → Workers AI de Cloudflare → Pollinations al final.
   Se le dice que es español y se le da el vocabulario de VORTEX (BTC, long, stop loss, Fibonacci…) para que no confunda palabras. */
export const STT_PROMPT = 'Dictado en español de México a Nexus Pixel, el asistente de VORTEX, una terminal de trading de criptomonedas. Vocabulario: Bitcoin, BTC, Ethereum, ETH, Solana, SOL, XRP, DOGE, BingX, Binance, long, short, stop loss, take profit, apalancamiento, temporalidad, velas, gráfico, soporte, resistencia, canal, triángulo, bandera, Fibonacci, nube, EMA, oscilador, RSI, MACD, Screener, Nova Nexus, Nova Bot Lab, alerta, dibuja, señal, liquidaciones.';
const STT_JUNK = /^(gracias( por (ver|su atención|mirar))?( el video)?|subt[ií]tulos? (realizados|hechos|por)[^.]*|amara\.org|suscr[ií]bete[^.]*|¡?gracias!?|\.+|…)\.?$/i; // lo que Whisper «oye» en el silencio
export function sttCleanText(t) { const x = String(t || '').replace(/\s+/g, ' ').trim(); return !x || STT_JUNK.test(x) || /amara\.org/i.test(x) ? '' : x; }
const b64bytes = b => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
export async function sttChain(env, a, fetchFn = fetch) {
  const mime = /^audio\/[\w.+-]+(;\s*codecs=[\w.-]+)?$/.test(a.mime || '') ? a.mime.split(';')[0] : 'audio/webm';
  const ext = {'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/mpeg': 'mp3'}[mime] || 'webm', tried = [];
  for (const [who, key] of [['PixelGroq', env.PIXEL_GROQ_KEY], ['Groq', env.GROQ_KEY]]) {
    if (!key) continue;
    for (const model of ['whisper-large-v3-turbo', 'whisper-large-v3']) {
      try {
        const fd = new FormData(); fd.append('file', new Blob([b64bytes(a.audio)], {type: mime}), 'voz.' + ext); fd.append('model', model); fd.append('language', 'es');
        fd.append('prompt', STT_PROMPT); fd.append('temperature', '0'); fd.append('response_format', 'json');
        const r = await fetchFn('https://api.groq.com/openai/v1/audio/transcriptions', {method: 'POST', headers: {authorization: 'Bearer ' + key}, body: fd, signal: AbortSignal.timeout(40000)});
        if (!r.ok) { tried.push(who + ' ' + model + ' ' + r.status); continue; }
        const j = await r.json(); return {text: sttCleanText(j && j.text), via: who + ' · ' + model};
      } catch (e) { tried.push(who + ' ' + model + ' ' + (e && e.message || e)); }
    }
  }
  if (env.AI) {
    try {
      const r = await withTimeout(env.AI.run('@cf/openai/whisper-large-v3-turbo', {audio: a.wav || a.audio, language: 'es', vad_filter: true, initial_prompt: STT_PROMPT}), 50000);
      const t = r && (r.text || (r.result && r.result.text)); if (t != null) return {text: sttCleanText(t), via: 'Cloudflare · whisper-large-v3-turbo'};
      tried.push('Cloudflare vacío');
    } catch (e) { tried.push('Cloudflare ' + (e && e.message || e)); }
  }
  return {text: null, tried};
}
const ANON_URL = 'https://text.pollinations.ai/openai';
const NO_CREDIT = /enough credits|top up|paid pollen|insufficient (balance|credits|funds|quota)|requires? (a )?paid|out of credits|quota exceeded|exceeded your (current )?quota/i;
async function aiKey(env) { return env.POLLEN_KEY || (await env.KV.get('ai:pollen')) || POLLEN_KEY; }
async function aiRoute(req, env, path, json, cors) {
  if (path === '/ai/status') return json({ok: true, ready: !!(await aiKey(env))});
  if (path === '/ai/key' && req.method === 'POST') {
    let b; try { b = JSON.parse(await req.text()); } catch { return json({error: 'JSON inválido'}, 400); }
    const k = String(b.key || '').trim(); if (!/^sk_[\w-]{10,}$/.test(k) || await sha256(k) !== AI_KEY_HASH) return json({error: 'Esa no es la clave autorizada para este servidor'}, 403);
    await env.KV.put('ai:pollen', k); return json({ok: true, ready: true});
  }
  const freeAI = !!(env.AI || env.PIXEL_GROQ_KEY || env.CEREBRAS_KEY || env.GROQ_KEY || env.GEMINI_KEY || env.MISTRAL_KEY || env.OPENROUTER_KEY);
  const key = await aiKey(env); if (!key && !freeAI) return json({error: 'El servidor aún no tiene la clave de IA', kind: 'nokey'}, 503);
  if (!aiAllowed(ipOf(req)) || !(await rlOk(env, 'AI_RL', 'ai:' + ipOf(req)))) return json({error: 'Demasiadas consultas seguidas; espera un minuto'}, 429);
  if (path === '/ai/stt' && req.method === 'POST') { // voz → texto de Nexus Pixel (Whisper gratis); si nada responde, la app usa el camino anterior
    const raw = await req.text(); if (raw.length > 9000000) return json({error: 'El audio es demasiado largo'}, 413);
    let b; try { b = JSON.parse(raw); } catch { return json({error: 'JSON inválido'}, 400); }
    if (typeof b.audio !== 'string' || b.audio.length < 200 || !/^[A-Za-z0-9+/=]+$/.test(b.audio.slice(0, 400))) return json({error: 'Falta el audio'}, 400);
    const r = await sttChain(env, {audio: b.audio, mime: String(b.mime || ''), wav: typeof b.wav === 'string' ? b.wav : ''});
    return r.text == null ? json({error: 'No se pudo transcribir', tried: r.tried}, 502) : json({text: r.text, via: r.via});
  }
  if (path === '/ai/list' && req.method === 'POST') { // selector: qué IAs están libres y cuántas consultas te quedan hoy
    let b = {}; try { b = JSON.parse((await req.text()).slice(0, 6000)); } catch {}
    return json({ok: true, models: pickStates(env), use: await AU.state(env, await AU.whoIs(req, b.idToken))});
  }
  if (path === '/ai/models') { const r = await fetch(AI_MODELS, {headers: key ? {authorization: 'Bearer ' + key} : {}}); return new Response(r.body, {status: r.status, headers: {...cors, 'content-type': 'application/json', 'cache-control': 'max-age=1800'}}); }
  if (path === '/ai' && req.method === 'POST') {
    const raw = await req.text(); if (raw.length > AI_MAX_BODY) return json({error: 'La consulta es demasiado grande'}, 413);
    let b; try { b = JSON.parse(raw); } catch { return json({error: 'JSON inválido'}, 400); }
    const want = String(b.model || 'openai'), model = AI_MODELS_OK.includes(want) ? want : 'openai'; // solo modelos de chat (nunca filtros tipo qwen3guard)
    if (model !== 'openai-audio' && freeAI) { // IA open source y gratis primero (Workers AI / Groq); si no contesta, sigue con Pollinations
      const msgs = Array.isArray(b.messages) ? b.messages.slice(-16) : [], task = AI_TASKS.includes(b.task) ? b.task : hasImg(msgs) ? 'vision' : 'chat';
      const real = task === 'chat' && hasImg(msgs) ? 'vision' : task, who = await AU.whoIs(req, b.idToken), no = await AU.over(env, who, real); if (no) return json(no, 429);
      try { const r = await openChain(env, real, msgs, b); if (r) await AU.count(env, who.id, real === 'vision' && r.image === false ? 'chat' : real); if (r) return json({object: 'chat.completion', model: r.model, used: r.used, image: r.image !== false && hasImg(msgs), choices: [{index: 0, message: {role: 'assistant', content: r.text}, finish_reason: 'stop'}]}); } catch {}
      if (task === 'pixel' || task === 'see') return json({error: 'La IA gratis no respondió', kind: 'busy'}, 502); // Pixel: no gastar créditos de Pollinations; la app reintenta por su lado
    }
    const body = {model, messages: Array.isArray(b.messages) ? b.messages.slice(-16) : [], temperature: Number.isFinite(+b.temperature) ? +b.temperature : .4, max_tokens: Math.min(+b.max_tokens || 1200, AI_MAX_TOKENS), stream: !!b.stream};
    if (model === 'openai-audio') body.modalities = ['text']; // dictado: solo queremos el texto, no una respuesta hablada
    const r = await fetch(AI_URL, {method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer ' + key}, body: JSON.stringify(body)});
    return new Response(r.body, {status: r.status, headers: {...cors, 'content-type': r.headers.get('content-type') || 'application/json', 'cache-control': 'no-store'}});
  }
  return json({error: 'No encontrado'}, 404);
}

/* ───────── HTTP ───────── */
const MKT_HOSTS = new Set(['open-api.bingx.com', 'api.kucoin.com', 'api.mexc.com', 'api.gateio.ws', 'api.bitget.com', 'api.huobi.pro', 'api.kraken.com', 'api.bybit.com', 'www.okx.com', 'api.exchange.coinbase.com', 'api.binance.com', 'fapi.binance.com']);

/* ───────── Panel macro: índices, materias primas, bonos, miedo/codicia y dominancia (datos públicos, con caché) ───────── */
const MACRO_SYMS = [['dxy', 'DX-Y.NYB'], ['spx', '^GSPC'], ['ndx', '^IXIC'], ['gold', 'GC=F'], ['oil', 'CL=F'], ['us10y', '^TNX'], ['vix', '^VIX']];
async function yahoo(sym) {
  for (const host of ['query1', 'query2']) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=3mo&interval=1d`, {headers: {'user-agent': 'Mozilla/5.0 (VORTEX)', accept: 'application/json'}, cf: {cacheTtl: 300, cacheEverything: true}});
      if (!r.ok) continue; const j = await r.json(), res = j && j.chart && j.chart.result && j.chart.result[0]; if (!res) continue;
      const q = res.indicators.quote[0], t = res.timestamp || [], pts = [];
      for (let i = 0; i < t.length; i++) if (Number.isFinite(q.close[i])) pts.push([t[i] * 1000, q.close[i]]);
      const m = res.meta || {}, last = Number.isFinite(m.regularMarketPrice) ? m.regularMarketPrice : (pts.length ? pts[pts.length - 1][1] : NaN);
      if (!Number.isFinite(last) || pts.length < 2) continue;
      const day = t => Math.floor(t / 864e5), dd = []; // una vela por día (Yahoo a veces repite la última)
      for (const p of pts) { if (dd.length && day(dd[dd.length - 1][0]) === day(p[0])) dd[dd.length - 1] = p; else dd.push(p); }
      pts.length = 0; pts.push(...dd); if (pts.length) pts[pts.length - 1][1] = last;
      const prev = pts.length >= 2 ? pts[pts.length - 2][1] : NaN, wk = pts.length >= 6 ? pts[pts.length - 6][1] : NaN, mo = pts.length >= 22 ? pts[pts.length - 22][1] : NaN;
      return {last, prev, d1: (last / prev - 1) * 100, w1: (last / wk - 1) * 100, m1: (last / mo - 1) * 100, at: (m.regularMarketTime || 0) * 1000, state: m.marketState || '', spark: pts.slice(-60).map(p => +p[1].toFixed(4))};
    } catch {}
  }
  return null;
}
/* Velas de bolsa, índices, divisas y materias primas (Yahoo, datos públicos) para request.security de los scripts de Pine:
   NASDAQ:AAPL, AMEX:SPY, TVC:DXY, CBOE:VIX, COMEX:GC1!… (la app traduce el símbolo de TradingView al de Yahoo). Con caché de 5 min. */
const YH_TF = {'1m': ['1m', '7d', 1], '5m': ['5m', '60d', 1], '15m': ['15m', '60d', 1], '30m': ['30m', '60d', 1], '1h': ['60m', '730d', 1], '2h': ['60m', '730d', 2], '4h': ['60m', '730d', 4], '1d': ['1d', '10y', 1], '1w': ['1wk', '20y', 1], '1M': ['1mo', 'max', 1]};
const yhTtl = tf => ['1d', '1w', '1M'].includes(tf) ? 60 : 20; // segundos: el gráfico abierto se actualiza casi en vivo
const YH_SYM = /^[\^A-Za-z0-9.=&-]{1,20}$/;
/* Precio y cierre anterior de un símbolo (lista de seguimiento, buscador y alertas) */
export async function yhQuote(sym, fetchFn = fetch) {
  for (const host of ['query1', 'query2']) {
    try {
      const r = await fetchFn(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=15m`, {headers: {'user-agent': 'Mozilla/5.0 (VORTEX)', accept: 'application/json'}, cf: {cacheTtl: 20, cacheEverything: true}});
      if (!r.ok) continue; const j = await r.json(), m = j && j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta; if (!m || !Number.isFinite(m.regularMarketPrice)) continue;
      const prev = Number.isFinite(m.chartPreviousClose) ? m.chartPreviousClose : m.previousClose;
      return {p: m.regularMarketPrice, prev: Number.isFinite(prev) ? prev : null};
    } catch {}
  }
  return null;
}
async function yhQuoteRoute(req, json) {
  const syms = [...new Set(String(new URL(req.url).searchParams.get('s') || '').split(',').filter(s => YH_SYM.test(s)))].slice(0, 20);
  if (!syms.length) return json({error: 'Sin símbolos'}, 400);
  const q = {};
  await Promise.all(syms.map(async s => { const v = await yhQuote(s); if (v) q[s] = v; }));
  return json({q});
}
/* Buscador de acciones, ETFs, índices, forex y materias primas */
const YH_CAT = {EQUITY: 'stock', ETF: 'etf', MUTUALFUND: 'etf', INDEX: 'index', CURRENCY: 'forex', FUTURE: 'commodity'};
export async function yhSearch(q, fetchFn = fetch) {
  for (const host of ['query1', 'query2']) {
    try {
      const r = await fetchFn(`https://${host}.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=20&newsCount=0`, {headers: {'user-agent': 'Mozilla/5.0 (VORTEX)', accept: 'application/json'}, cf: {cacheTtl: 3600, cacheEverything: true}});
      if (!r.ok) continue; const j = await r.json(); if (!j || !Array.isArray(j.quotes)) continue;
      return j.quotes.filter(x => x && YH_CAT[x.quoteType] && YH_SYM.test(x.symbol)).map(x => ({sym: String(x.symbol).toUpperCase(), name: String(x.shortname || x.longname || '').slice(0, 60), cat: YH_CAT[x.quoteType], ex: String(x.exchDisp || x.exchange || '').slice(0, 20)}));
    } catch {}
  }
  return null;
}
export async function yhCandles(sym, tf, fetchFn = fetch) {
  const [iv, range, agg] = YH_TF[tf] || YH_TF['1d'];
  for (const host of ['query1', 'query2']) {
    try {
      const r = await fetchFn(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${iv}`, {headers: {'user-agent': 'Mozilla/5.0 (VORTEX)', accept: 'application/json'}, cf: {cacheTtl: yhTtl(tf), cacheEverything: true}});
      if (!r.ok) continue; const j = await r.json(), res = j && j.chart && j.chart.result && j.chart.result[0]; if (!res || !res.timestamp) continue;
      const q = res.indicators.quote[0], t = res.timestamp, out = [], span = agg * 36e5, step = agg > 1 ? 0 : ({'1m': 6e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '60m': 36e5}[iv] || 0);
      const off = ((res.meta && res.meta.gmtoffset) || 0) * 1000, dayOf = ms => Math.floor((ms + off) / 864e5);
      for (let i = 0; i < t.length; i++) {
        const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i]; if (![o, h, l, c].every(Number.isFinite)) continue;
        const ts = agg > 1 ? Math.floor(t[i] * 1000 / span) * span : t[i] * 1000, v = Number.isFinite(q.volume[i]) ? q.volume[i] : 0, last = out[out.length - 1];
        // Yahoo agrega al final un punto con la hora exacta de la última operación: es la misma vela, no una nueva
        const same = last && (last.t === ts || (step && ts - last.t < step) || (iv === '1d' && dayOf(ts) === dayOf(last.t)) || (iv === '1wk' && ts - last.t < 6048e5 - 864e5) || (iv === '1mo' && ts - last.t < 27 * 864e5));
        if (same) { last.h = Math.max(last.h, h); last.l = Math.min(last.l, l); last.c = c; last.v += v; } else out.push({t: ts, o, h, l, c, v});
      }
      if (out.length) return out.slice(-1500);
    } catch {}
  }
  return null;
}
async function yhRoute(req, json, cors) {
  const u = new URL(req.url), sym = String(u.searchParams.get('s') || ''), tf = String(u.searchParams.get('tf') || '1d');
  if (!YH_SYM.test(sym) || !YH_TF[tf]) return json({error: 'Símbolo o temporalidad no válidos'}, 400);
  const cache = caches.default, key = new Request(`https://vortex-cache.local/yh/${encodeURIComponent(sym)}/${tf}`);
  const hit = await cache.match(key); if (hit) return new Response(await hit.text(), {headers: {...cors, 'content-type': 'application/json', 'x-cache': 'hit'}});
  const cs = await yhCandles(sym, tf); if (!cs) return json({error: 'Sin datos para ' + sym}, 404);
  const body = JSON.stringify({sym, tf, cs});
  await cache.put(key, new Response(body, {headers: {'content-type': 'application/json', 'cache-control': 'public, max-age=' + yhTtl(tf)}}));
  return new Response(body, {headers: {...cors, 'content-type': 'application/json', 'x-cache': 'miss'}});
}
async function macroData() {
  const out = {at: Date.now()};
  await Promise.all([
    ...MACRO_SYMS.map(async ([k, s]) => { out[k] = await yahoo(s); }),
    (async () => { try { const r = await fetch('https://api.alternative.me/fng/?limit=60', {cf: {cacheTtl: 900, cacheEverything: true}}), j = await r.json(), d = (j.data || []).map(x => +x.value).filter(Number.isFinite);
      if (d.length) out.fng = {last: d[0], prev: d[1], w1: d[7], label: (j.data[0] || {}).value_classification || '', spark: d.slice(0, 60).reverse()}; } catch {} })(),
    (async () => { try { const r = await fetch('https://api.coingecko.com/api/v3/global', {headers: {accept: 'application/json', 'user-agent': 'VORTEX-Market/1.0'}, cf: {cacheTtl: 600, cacheEverything: true}}), j = await r.json(), g = j && j.data;
      if (g) out.dom = {btc: g.market_cap_percentage.btc, eth: g.market_cap_percentage.eth, usdt: g.market_cap_percentage.usdt, usdc: g.market_cap_percentage.usdc, cap: g.total_market_cap.usd, capChg: g.market_cap_change_percentage_24h_usd}; } catch {}
      if (!out.dom) try { const r = await fetch('https://api.coinpaprika.com/v1/global', {cf: {cacheTtl: 600, cacheEverything: true}}), g = await r.json();
        if (g && Number.isFinite(g.bitcoin_dominance_percentage)) out.dom = {btc: g.bitcoin_dominance_percentage, cap: g.market_cap_usd, capChg: g.market_cap_change_24h, partial: true}; } catch {} })()
  ]);
  return out;
}
async function macroRoute(env, json, cors) {
  const cache = caches.default, key = new Request('https://vortex-cache.local/macro-v2');
  const hit = await cache.match(key); if (hit) { const b = await hit.text(); return new Response(b, {headers: {...cors, 'content-type': 'application/json', 'x-cache': 'hit'}}); }
  const d = await macroData(), body = JSON.stringify(d);
  const good = MACRO_SYMS.filter(([k]) => d[k]).length;
  if (good >= 3) await cache.put(key, new Response(body, {headers: {'content-type': 'application/json', 'cache-control': 'public, max-age=300'}}));
  return new Response(body, {headers: {...cors, 'content-type': 'application/json', 'x-cache': 'miss'}});
}

export default {
  async fetch(req, env) {
    const allowed = String(env.ALLOWED_ORIGIN || DEFAULT_ORIGINS).split(',').map(s => s.trim()).filter(Boolean);
    const origin = req.headers.get('origin') || '', ok = allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    const cors = {'access-control-allow-origin': ok ? origin : 'null', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400', vary: 'origin'};
    const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {...cors, 'content-type': 'application/json'}});
    if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    const path = new URL(req.url).pathname;
    if (path.startsWith('/mem/')) return memRoute(req, env, path); // va con su propia llave secreta, desde cualquier IA (sin origen)
    if (req.method === 'GET' && path === '/') return json({ok: true, app: 'VORTEX push', note: 'Notificaciones de alertas con la app cerrada'});
    if (req.method === 'GET' && path === '/scr/state') { const st = (await env.KV.get('scr', 'json')) || {}; return json({ok: true, '1h': st['1h'] || 0, '4h': st['4h'] || 0, last: st.last || {}, lock: st.lock || 0, err: st.err || null, kick: st.kick || null, now: Date.now()}); }
    if (req.method === 'GET' && path === '/dom') { const st = (await env.KV.get('dom', 'json')) || {}; return json({ok: true, method: DOM.METHOD, at: st.at || 0, err: st.err || null, series: st.h || {}, now: Date.now()}); } // muestras de dominancia de cada 15 min (las juntan la app y el flujo de GitHub)
    if (path.startsWith('/scr/') && req.method === 'POST') return scrInternal(req, env, path);
    if ((path.startsWith('/radar/') || path.startsWith('/int/')) && req.method === 'POST') return scrInternal(req, env, path); // Radar de Nexus Pixel (llamadas internas)
    if (req.method === 'GET' && path === '/radar/state') { const st = await radarState(env); return json({ok: true, at: st.at || 0, note: st.note || '', min: st.min, log: st.log.slice(0, 30).map(o => ({symbol: o.symbol, tf: o.tf, side: o.side, at: o.at, entry: o.entry, stop: o.stop, target: o.target, ai: o.ai, v: o.v, why: o.why, res: o.res, resAt: o.resAt}))}); }
    if (req.method === 'GET' && path === '/scr/diag') { // diagnóstico: qué servidores de Binance contestan desde Cloudflare
      if (!(await rlOk(env, 'RL', 'ip:' + ipOf(req)))) return json({error: 'Demasiadas peticiones seguidas; espera un momento'}, 429); // cada llamada abre varias conexiones: no puede quedar sin tope
      const urls = ['https://api.mexc.com/api/v3/klines?symbol=BTCUSDT&interval=60m&limit=2', 'https://api.mexc.com/api/v3/ticker/24hr', 'https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=BTC_USDT&interval=1h&limit=2', 'https://api.kucoin.com/api/v1/market/candles?symbol=BTC-USDT&type=1hour', 'https://www.okx.com/api/v5/market/candles?instId=BTC-USDT&bar=1H&limit=2', 'https://api.bybit.com/v5/market/kline?category=spot&symbol=BTCUSDT&interval=60&limit=2', 'https://api.bitget.com/api/v2/spot/market/candles?symbol=BTCUSDT&granularity=1h&limit=2', 'https://api.binance.us/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=2', 'https://min-api.cryptocompare.com/data/v2/histohour?fsym=BTC&tsym=USDT&e=Binance&limit=2', 'https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=2', 'https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=1h&limit=2'], out = {};
      await Promise.all(urls.map(async u => { try { const r = await fetch(u, {headers: {'user-agent': 'Mozilla/5.0 (compatible; VORTEX/2.0)', accept: 'application/json'}}); const t = await r.text(); out[u.split('?')[0]] = r.status + ' ' + t.slice(0, 80); } catch (e) { out[u] = 'err ' + e.message; } }));
      return json({colo: (req.cf && req.cf.colo) || '', out});
    }
    if (req.method === 'POST' && path === '/bot-push') return botPush(req, env);
    if (req.method === 'POST' && path === '/ext/radar') return radarExt(req, env); // Nexus Pixel en Atlas y en los screeners de cada quien: el Motor filtra y aquí opina la IA
    if (req.method === 'POST' && path === '/ext/atlas') return atlasExt(req, env); // el Motor revisó Atlas: qué monedas interesan y a quién avisar
    if (req.method === 'POST' && path === '/ext/scr') return scrExt(req, env); // el Motor (GitHub Actions) calculó el Screener con Binance: aquí se aparta la franja y se avisa a los celulares + radar
    if (req.method === 'POST' && (path === '/ind/jobs' || path === '/ind/report')) return indRoute(req, env, path); // alertas con indicador (GitHub Actions) // Nova Bot Lab (GitHub Actions): avisos de tus bots a tus celulares
    if (!ok) return json({error: 'Origen no permitido'}, 403);
    if (!(await rlOk(env, 'RL', 'ip:' + ipOf(req)))) return json({error: 'Demasiadas peticiones seguidas; espera un momento'}, 429); // tope por IP para todo lo público (mercado, macro, registro de avisos…)
    if (path === '/ai' || path.startsWith('/ai/')) return aiRoute(req, env, path, json, cors);
    if (req.method === 'GET' && path === '/macro') return macroRoute(env, json, cors);
    if (req.method === 'GET' && path === '/yh') return yhRoute(req, json, cors); // velas de bolsa/índices/divisas (gráfico y request.security de Pine)
    if (req.method === 'GET' && path === '/yhq') return yhQuoteRoute(req, json);
    if (req.method === 'GET' && path === '/yhs') { const q = String(new URL(req.url).searchParams.get('q') || '').trim().slice(0, 30); if (!q) return json({r: []}); const r = await yhSearch(q); return r ? json({r}) : json({error: 'Buscador sin respuesta'}, 502); }
    if (req.method === 'GET' && path === '/mkt') { // datos PÚBLICOS de exchanges que bloquean CORS (BingX, KuCoin, MEXC…): solo GET, sin llaves, solo hosts permitidos
      let t; try { t = new URL(new URL(req.url).searchParams.get('u') || ''); } catch { return json({error: 'URL inválida'}, 400); }
      if (t.protocol !== 'https:' || !MKT_HOSTS.has(t.host)) return json({error: 'Exchange no permitido'}, 403);
      try {
        const r = await fetch(t.href, {headers: {'user-agent': 'VORTEX-Market/1.0', accept: 'application/json'}, cf: {cacheTtl: /symbols|AssetPairs|common/.test(t.pathname) ? 300 : 5, cacheEverything: true}});
        return new Response(r.body, {status: r.status, headers: {...cors, 'content-type': r.headers.get('content-type') || 'application/json', 'cache-control': 'no-store'}});
      } catch (e) { return json({error: 'Exchange sin respuesta'}, 502); }
    }
    if (req.method === 'GET' && path === '/vapid') return json({key: (await vapidKeys(env)).pub});
    if (req.method !== 'POST') return json({error: 'Método no permitido'}, 405);
    const raw = await req.text(); if (raw.length > 60000) return json({error: 'Demasiado grande'}, 413);
    let b; try { b = JSON.parse(raw); } catch { return json({error: 'JSON inválido'}, 400); }
    if (!b || typeof b !== 'object') return json({error: 'JSON inválido'}, 400);
    if (path === '/acct') { // dispositivo SIN avisos con la app cerrada (Brave en PC, interruptor apagado): no se registra, pero sus alertas sí llegan a los demás de la cuenta
      const who = typeof b.idToken === 'string' && b.idToken ? await verifyIdToken(b.idToken) : null; if (!who) return json({error: 'Sesión no verificada'}, 401);
      const S = storeOf(env), now = Date.now(), arev = +b.arev || 0, sibs = await siblings(S, who.uid, ''), top = sibs.reduce((a, [, s]) => Math.max(a, +s.arev || 0), 0);
      const f = foldFired(alertsOf(b), Array.isArray(b.ind) ? b.ind.map(sanInd).filter(Boolean) : undefined, sibs, b.since), inc = sanEx(b.ex, arev), ex = joinEx(inc, sibs.map(([, s]) => s.ex)), fresh = arev > 0 && arev >= top;
      const r = fresh ? await shareAll(env, S, sibs, {...acctSrc(b, f.alerts, f.ind, arev), ex}, b.since, now) : null; if (!r && Object.keys(inc).length) await shareAll(env, S, sibs, {ex}, b.since, now);
      return json({ok: true, ln: 1, now, stale: !r, n: sibs.length - (r ? r.gone : 0), back: r ? joinBack(f.back, r.back) : [], backInd: r ? joinBack(f.backInd, r.backInd) : []});
    }
    if (path === '/plan/bingx' || path === '/plan/trial') return planRoute(req, env, path, b, json);
    if (path === '/vault/seal' || path === '/vault/open') return vaultRoute(env, path, b, json);
    const id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{16,64}$/.test(id)) return json({error: 'id inválido'}, 400); // id aleatorio del dispositivo (hace de contraseña)
    const S = storeOf(env);
    if (path === '/sync') {
      if (b.off) { await S.del(id); return json({ok: true, off: true}); }
      const prev = await S.get(id), cur = prev || {}, now = Date.now();
      const sub = sanSub(b.sub) || cur.sub; if (!sub) return json({error: 'Falta la suscripción push'}, 400);
      /* El dispositivo ya estaba registrado y aquí ya no está: su suscripción caducó y se dio de baja. Volver a guardar la misma no sirve
         (antes se repetía sin fin y nunca volvían los avisos): la app debe sacar una nueva. Igual si el servicio push la rechaza (403: otra clave). */
      if (b.sub && ((!prev && b.had === true) || (prev && cur.lastPush && cur.lastPush.st === 403 && cur.sub && cur.sub.endpoint === sub.endpoint && b.had === true))) return json({ok: true, renew: true, now});
      /* La cuenta del dispositivo SOLO se toma de un token de sesión verificado (antes cualquiera podía decir «soy tal uid»).
         Sin token se conserva la que ya estaba verificada, y si la app dice otra cuenta o que cerraste sesión, se quita. */
      const who = typeof b.idToken === 'string' && b.idToken ? await verifyIdToken(b.idToken) : null;
      let uid = typeof cur.uid === 'string' ? cur.uid : '';
      if (who) uid = who.uid; else if (typeof b.uid === 'string' && b.uid !== uid) uid = '';
      if (b.subOnly) { if (!prev || !prev.sub) return json({ok: false, error: 'Dispositivo sin registrar'}, 404); cur.sub = sub; cur.uid = uid; cur.updated = now; await S.put(id, cur); return json({ok: true}); } // el celular renovó su suscripción: se conservan alertas y ajustes
      let iph = '';
      if (!prev) { // dispositivo nuevo: límites para que nadie llene el servidor con registros falsos
        if (await S.count() >= S.max) return json({error: 'El servidor de avisos está lleno por ahora; inténtalo más tarde'}, 503);
        iph = (await sha256('vx-ip:' + (req.headers.get('cf-connecting-ip') || ''))).slice(0, 24);
        if (await S.newFromIp(iph, now - 864e5) >= MAX_NEW_PER_IP_DAY) return json({error: 'Demasiados registros nuevos desde tu red hoy; inténtalo mañana'}, 429);
      }
      if (uid && uid !== cur.uid) { // tope de dispositivos por cuenta: se suelta el más viejo (cambiaste de celular o de navegador)
        const mine = (await S.ids('uid', uid)).filter(x => x !== id); if (mine.length >= MAX_PER_UID) await S.delMany(mine.slice(0, mine.length - MAX_PER_UID + 1));
      }
      const m = mergeAlerts(alertsOf(b), cur.alerts, b.since);
      const sibs = await siblings(S, uid, id), arev = uid ? +b.arev || 0 : 0, mineRev = cur.uid === uid ? +cur.arev || 0 : 0, top = sibs.reduce((a, [, s]) => Math.max(a, +s.arev || 0), mineRev);
      const stale = !!uid && b.arev !== undefined && top > 0 && arev < top, best = stale && mineRev < top ? sibs.find(([, s]) => (+s.arev || 0) === top)[1] : cur; // apenas despierta (o aún no lee tu cuenta) y puede traer alertas viejas: se queda lo último de la cuenta
      const d = {sub, lastPush: cur.sub && cur.sub.endpoint !== sub.endpoint ? undefined : cur.lastPush, alerts: stale ? cloneJ(best.alerts || []) : m.alerts, move: sanMove(b.move), scr: b.scr ? sanScr(b.scr) : sanScr(cur.scr), atlas: sanAtlas(b.atlas || cur.atlas), radar: b.radar == null ? !!cur.radar : b.radar === true, priceOn: b.priceOn !== false, dc: sanDc(b.dc, b.dcUrl), dcUrl: typeof b.dcUrl === 'string' && b.dcUrl.length < 300 && /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/[\w/-]+$/.test(b.dcUrl) ? b.dcUrl : '', moveLast: cur.moveLast || {}, updated: cur.updated || Date.now(), cx: b.cx === undefined ? cur.cx || {} : sanCx(b.cx),
        uid, bots: b.bots == null ? cur.bots !== false : b.bots !== false, ...((b.mine == null ? cur.mine === true : b.mine === true) ? {mine: true} : {}), // mine: avisos de los screeners que creaste
        trades: b.trOk === 0 ? cur.trades || [] : TW.merge(b.trades, cur.trades), ...(b.trOk === 1 || (b.trOk === 0 && cur.tk) ? {tk: 1} : {}), ...(b.app === undefined ? {} : {app: b.app !== false}), indOn: b.indOn == null ? cur.indOn !== false : b.indOn !== false, smartOn: b.smartOn == null ? cur.smartOn !== false : b.smartOn !== false, tradeStep: TW.STEPS.includes(+b.tradeStep) ? +b.tradeStep : TW.DEF_STEP, syncAt: cur.syncAt || 0};
      if (cur.q) d.q = cur.q; // avisos que esperan su turno
      if (cur.testAt) d.testAt = cur.testAt; // una prueba «con la app cerrada» pendiente no se pierde al sincronizar
      const mi = b.ind === undefined ? {ind: cur.ind || [], back: []} : mergeInd(b.ind, cur.ind, b.since); d.ind = stale ? cloneJ(best.ind || []) : mi.ind; const ff = foldFired(alertsOf(b), (Array.isArray(b.ind) ? b.ind : []).map(sanInd).filter(Boolean), sibs, b.since); if (!stale) { const f2 = foldFired(d.alerts, d.ind, sibs, b.since); d.alerts = f2.alerts; d.ind = f2.ind; } // se le dice SIEMPRE lo que ya se disparó en los otros: si no, al sincronizar parecería que la volviste a encender
      if (uid) { d.arev = stale ? top : arev || mineRev; if (b.arev === 0 && !stale && (cur.ap || JSON.stringify(d.alerts) !== JSON.stringify(cur.alerts || []))) d.ap = 1; } if (stale) for (const k of ['move', 'priceOn', 'indOn', 'smartOn', 'bots', 'app']) if (best[k] !== undefined) d[k] = best[k];
      if (b.ph === true) d.ph = true; const inc = uid && b.ex !== undefined ? sanEx(b.ex, arev) : null; // app anterior (sin ex): como siempre, cada dispositivo lo suyo
      if (inc) { d.ex = joinEx(inc, [cur.uid === uid ? cur.ex : null, ...sibs.map(([, s]) => s.ex)]); if (cur.uid === uid) { d.scr = cur.scr ? sanScr(cur.scr) : d.scr; d.radar = !!cur.radar; d.atlas = sanAtlas(cur.atlas); if (cur.mine) d.mine = true; else delete d.mine; } applyEx(d); }
      // (arriba) trOk 0: tu exchange aún está cargando, no se borra lo que ya se seguía
      if (d.trades.length && now - d.syncAt > 12 * 3600e3) d.syncAt = now; // la app sigue viendo esos trades abiertos (se renueva cada 12 h para no gastar escrituras)
      const noBar = x => ({...x, updated: 0, arev: 0, ind: (x.ind || []).map(a => ({...a, lastBar: 0}))}), barMoved = (d.ind || []).some(a => { const c = (cur.ind || []).find(y => y.id === a.id); return !c || a.lastBar - (c.lastBar || 0) > 6 * 3600e3; });
      const same = prev && !barMoved && !(arev > 0 && !mineRev) && JSON.stringify(noBar(d)) === JSON.stringify(noBar(cur)); // la vela revisada de las alertas con indicador cambia a cada rato: solo se guarda si cambió algo más
      if (!same) { d.updated = now; await S.put(id, d, {iph}); if (!prev && S.noteIp) S.noteIp(iph); }
      const sh = arev > 0 && !stale && sibs.length ? await shareAll(env, S, sibs, {...acctSrc(b, d.alerts, d.ind, arev), ...(inc ? {ex: d.ex} : {})}, b.since, now) : {back: [], backInd: [], gone: 0};
      if (inc && Object.keys(inc).length && !(arev > 0 && !stale) && sibs.length) await shareAll(env, S, sibs, {ex: d.ex}, b.since, now);
      const hb = (await env.KV.get('hb', 'json')) || {};
      return json({ok: true, ln: 1, /* entiende alertas en líneas inclinadas */ back: joinBack(joinBack(m.back, ff.back), sh.back), backInd: joinBack(joinBack(mi.back, ff.backInd), sh.backInd), now, verified: !!who, linked: !!uid, hold: stale || (!uid && !!b.uid), n: sibs.length - sh.gone + 1, srv: {hb: hb.at || 0, lastPush: cur.lastPush || null}});
    }
    if (path === '/pull') { const cur = await S.get(id); return json({ok: true, active: !!cur, alerts: cur ? cur.alerts : [], now: Date.now()}); }
    if (path === '/test') {
      const cur = await S.get(id); if (!cur || !cur.sub) return json({error: 'Este dispositivo no está registrado'}, 404);
      if (b.later) { cur.testAt = Date.now(); await S.put(id, cur); return json({ok: true, later: true}); } // la manda la próxima revisión del servidor (≤1 min): da tiempo de cerrar la app
      if (!testAllowed(id)) return json({error: 'Espera un momento antes de otra prueba'}, 429);
      const v = await vapidKeys(env), msg = {title: 'VORTEX · Prueba', body: 'Las notificaciones con la app cerrada funcionan ✅', tag: 'test', url: APP_URL + '#alerts'}, st = await sendPush(cur.sub, msg, v), gone = []; let n = st >= 200 && st < 300 ? 1 : 0;
      const sibs = b.all === true ? await siblings(S, cur.uid, id) : []; for (const [x, s] of sibs) try { const q = await sendPush(s.sub, msg, v); if (q >= 200 && q < 300) n++; else if (q === 404 || q === 410) gone.push(x); } catch {} // a todos los de tu cuenta
      if (st === 404 || st === 410) gone.push(id); if (gone.length) await S.delMany(gone); return json({ok: st >= 200 && st < 300, status: st, n, of: sibs.length + 1});
    }
    return json({error: 'No encontrado'}, 404);
  },
  async scheduled(event, env, ctx) {
    const now = event.scheduledTime || Date.now();
    ctx.waitUntil(tick(env, now).then(r => console.log('ronda', JSON.stringify(r))).catch(e => console.error('ronda', e.message)));
    ctx.waitUntil(scrKick(env, now).catch(e => console.error('screener', e.message)));
    ctx.waitUntil(domKick(env, now).catch(e => console.error('dominancia', e.message)));
    if (new Date(now).getUTCHours() === 9 && new Date(now).getUTCMinutes() === 17) ctx.waitUntil(storeOf(env).prune(now - 60 * 864e5).then(n => console.log('limpieza', n)).catch(e => console.error('limpieza', e.message))); // una vez al día: registros abandonados (60 días sin abrir la app y sin nada encendido)
  }
};
export {tick, tickBatch, domKick, domRun};

/* ───────── Dominancia puntual cada 15 min (USDT.D, BTC.D) ─────────
   GitHub corre «Actualizar dominancia» cuando quiere (a veces cada 5–9 h), así que la muestra de cada cuarto de hora se toma aquí,
   con la misma fórmula (dominance-core.js). Se guardan 4 días en el KV; el flujo de GitHub las pasa a dominance-data.json y la app las lee de /dom. */
const DOM_Q = 900e3, DOM_KEEP = 4 * 864e5, DOM_URL = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1';
async function domKick(env, now = Date.now()) {
  if (Math.floor(now / 6e4) % 15 > 5) return null; // se intenta en los primeros minutos de cada cuarto de hora (si CoinGecko falla, se reintenta al minuto siguiente)
  const st = (await env.KV.get('dom', 'json')) || {}; if (st.slot === Math.floor(now / DOM_Q) * DOM_Q) return null;
  return self(env, '/int/dom', {now}); // en su propia llamada: leer 250 monedas tiene su propio límite de CPU y no estorba a las alertas
}
async function domRun(env, now = Date.now()) {
  const slot = Math.floor(now / DOM_Q) * DOM_Q, st = (await env.KV.get('dom', 'json')) || {}; if (st.slot === slot) return {ok: true, skip: 'ya tomada'};
  let cur = null, why = '';
  try { const r = await fetch(DOM_URL, {headers: {accept: 'application/json', 'user-agent': 'VORTEX-Dominance/1.0'}}); if (r.ok) cur = DOM.sample(await r.json()); else why = 'CoinGecko HTTP ' + r.status; } catch (e) { why = String(e && e.message || e).slice(0, 120); }
  if (!cur) { if (Math.floor(now / 6e4) % 15 === 5) { st.err = {at: now, why: why || 'respuesta incompleta'}; await env.KV.put('dom', JSON.stringify(st)); } return {ok: false, why: why || 'respuesta incompleta'}; } // el fallo solo se anota en el último intento (pocas escrituras)
  const h = st.h || {}; for (const [k, v] of [['USDT.D', cur.usdt], ['BTC.D', cur.btc]]) h[k] = DOM.mergeSamples(h[k], [[slot, v]], DOM_Q, now - DOM_KEEP);
  await env.KV.put('dom', JSON.stringify({slot, at: now, h}));
  return {ok: true, usdt: +cur.usdt.toFixed(4), btc: +cur.btc.toFixed(4)};
}

/* ───────── Planes verificados en el servidor ─────────
   El plan ya no lo decide la app: el servidor comprueba tu sesión (token de Firebase), verifica con BingX (el pago lo verifica vortex-pay)
   y escribe el resultado en plans/{uid} de Firestore (las reglas no dejan que nadie más lo escriba).
   Con ese plan Firestore deja leer el código de los indicadores Nova Nexus PRO, y la app lo lee para desbloquear lo demás. */
const hitsMem = new Map(); // límites por cuenta/IP en memoria (no gastan escrituras)
function allowHit(key, max, winMs, now = Date.now()) { const h = (hitsMem.get(key) || []).filter(t => now - t < winMs); if (h.length >= max) { hitsMem.set(key, h); return false; } h.push(now); hitsMem.set(key, h); if (hitsMem.size > 20000) hitsMem.clear(); return true; }
const testAllowed = id => allowHit('test:' + id, 3, 60e3);
export const BX_MIN_USD = 100;
export async function planRoute(req, env, path, b, json, fetchFn = fetch) {
  const who = await verifyIdToken(b.idToken, {fetchFn}); if (!who) return json({ok: false, error: 'Inicia sesión con Google para verificar tu plan', login: true}, 401);
  if (!allowHit('plan:' + who.uid, 6, 60e3)) return json({ok: false, error: 'Demasiados intentos; espera un minuto'}, 429);
  const sa = saOf(env); if (!sa) return json({ok: false, setup: true, error: 'El servidor aún no puede guardar planes'}, 503);
  const S = storeOf(env);
  if (path === '/plan/trial') return trialRoute(req, env, b, {who, sa, S, json, fetchFn}); // prueba de 7 días: reglas en trial.mjs
  if (path === '/plan/bingx') {
    const bx = String(b.uid == null ? '' : b.uid).replace(/\D/g, ''); if (!/^\d{6,14}$/.test(bx)) return json({ok: false, error: 'UID inválido'}, 400);
    const claim = await S.mget('bx:' + bx); if (claim && claim.uid && claim.uid !== who.uid) return json({ok: false, invited: false, taken: true, error: 'Ese UID de BingX ya activó Infinity en otra cuenta'}, 409);
    const r = await bingxInvite(env, bx, fetchFn); if (r.error) return json({ok: false, error: r.error}, 400);
    if (!r.ok || !r.invited) return json(r);
    /* Saldo mínimo: Infinity gratis pide al menos $100 en la cuenta de BingX (el dinero es del usuario, para que haga trading;
       solo evita que se creen cuentas vacías una y otra vez). Se vuelve a revisar cada mes (refEnd). Mientras junta el saldo: 7 días de Plus, una sola vez. */
    const now = Date.now(), MIN = BX_MIN_USD, bal = r.bal;
    // Renovación (ya tuvo Infinity con esta cuenta): no se piden los $100 otra vez, solo que la cuenta siga activa (un trade en los últimos 7 días)
    if (claim && claim.uid === who.uid && (claim.inf || (!claim.chk && !claim.trial))) { // (los que ya tenían Infinity antes de esta regla también renuevan así)
      const a = await bingxRecentTrade(env, bx, 7, fetchFn, now); if (!a.ok) return json({ok: false, invited: true, error: a.msg || 'BingX no respondió; inténtalo en un rato'}, 502);
      if (a.traded) {
        await S.mset('bx:' + bx, Object.assign({}, claim, {chk: now, bal}));
        const tier = await syncPlan(sa, who.uid, {refTier: 'infinity', bx, bxOk: now, refEnd: now + 31 * 864e5, bxBal: bal}, fetchFn);
        return json({ok: true, invited: true, renewed: true, tier, refEnd: now + 31 * 864e5});
      }
      const cur = await fsGet(sa, 'plans/' + who.uid, fetchFn), left = cur && +cur.refEnd > now ? +cur.refEnd : 0; // sigue con Infinity hasta su fecha; después, hasta que vuelva a operar
      return json({ok: true, invited: true, inactive: true, tier: left ? 'infinity' : 'free', refEnd: left});
    }
    if (bal != null && bal >= MIN) {
      await S.mset('bx:' + bx, {uid: who.uid, at: (claim && claim.at) || now, chk: now, bal, trial: claim && claim.trial || 0, inf: now});
      const tier = await syncPlan(sa, who.uid, {refTier: 'infinity', bx, bxOk: now, refEnd: now + 31 * 864e5, bxBal: bal}, fetchFn);
      return json({ok: true, invited: true, tier, bal, min: MIN, refEnd: now + 31 * 864e5});
    }
    if (bal == null) return json({ok: false, invited: true, error: 'BingX no dio el saldo de tu cuenta; inténtalo en un rato'}, 502);
    const tr = await S.mget('trial:' + who.uid), itr = await S.mget('itrial:' + who.uid), used = !!(tr || (claim && claim.trial) || (itr && +itr.end > now)) /* con la prueba de Infinity activa no se pisa con la de Plus */, trialEnd = tr ? +tr.end || 0 : used ? 0 : now + 7 * 864e5; // la prueba se da una vez por cuenta y por UID
    if (!used) await S.mset('trial:' + who.uid, {end: trialEnd, bx});
    await S.mset('bx:' + bx, {uid: who.uid, at: (claim && claim.at) || now, chk: now, bal, trial: (claim && claim.trial) || now});
    const tier = await syncPlan(sa, who.uid, Object.assign({refTier: 'free', bx, bxBal: bal, refEnd: 0}, used ? {} : {trialTier: 'plus', trialEnd}), fetchFn);
    return json({ok: true, invited: true, need: true, bal, min: MIN, tier, trialEnd, trialUsed: !!used});
  }
  return json({error: 'No encontrado'}, 404);
}

/* ───────── Bóveda de claves de exchange ─────────
   Tu API Key y Secret se guardan en tu cuenta CIFRADOS (AES-256-GCM) con una llave que solo vive en este servidor y atados a tu uid:
   en Firestore ya no queda la clave en texto plano (ni la ven los procesos automáticos ni nadie que viera la base).
   Para abrirlos hay que tener tu sesión de Google verificada. */
let vaultMem = null;
function vaultKey(env) {
  if (vaultMem && vaultMem.kv === env.KV) return vaultMem.p;
  const p = (async () => {
    let raw = env.VAULT_KEY || await env.KV.get('vault');
    if (!raw) { raw = b64u(crypto.getRandomValues(new Uint8Array(32))); await env.KV.put('vault', raw); }
    return crypto.subtle.importKey('raw', unb64u(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
  })();
  vaultMem = {kv: env.KV, p}; p.catch(() => { if (vaultMem && vaultMem.p === p) vaultMem = null; }); return p;
}
export async function vaultRoute(env, path, b, json, fetchFn = fetch) {
  const who = await verifyIdToken(b.idToken, {fetchFn}); if (!who) return json({ok: false, error: 'Sesión no válida', login: true}, 401);
  if (!allowHit('vault:' + who.uid, 20, 60e3)) return json({ok: false, error: 'Demasiadas consultas; espera un minuto'}, 429);
  const key = await vaultKey(env), aad = enc.encode('vortex-vault-v1:' + who.uid);
  if (path === '/vault/seal') {
    const data = typeof b.data === 'string' ? b.data : ''; if (!data || data.length > 8000) return json({ok: false, error: 'Datos inválidos'}, 400);
    const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: aad}, key, enc.encode(data));
    return json({ok: true, box: 'v1.' + b64u(iv) + '.' + b64u(ct)});
  }
  const m = /^v1\.([\w-]{16})\.([\w-]{20,12000})$/.exec(String(b.box || '')); if (!m) return json({ok: false, error: 'Caja inválida'}, 400);
  try { const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64u(m[1]), additionalData: aad}, key, unb64u(m[2])); return json({ok: true, data: new TextDecoder().decode(pt)}); }
  catch { return json({ok: false, error: 'No se pudo abrir (¿otra cuenta?)'}, 403); }
}

/* ───────── Nova Bot Lab: avisos de tus bots con la app cerrada ─────────
   El paper trading de tus bots corre cada hora en GitHub Actions (scripts/botlab-retrain.js). Cuando un bot compra, vende o cierra,
   el script llama aquí con la llave BOT_PUSH_KEY (secreto del Worker que se deriva de FIREBASE_SERVICE_ACCOUNT al publicarlo)
   y se avisa a los celulares en los que iniciaste sesión con esa cuenta (la app manda tu uid al registrar el celular). */
/* llave del servidor: la nueva (HMAC con la llave privada) o, mientras se actualizan los trabajos que ya estaban corriendo, la anterior */
const botKeyOk = (env, k) => !!((env.BOT_PUSH_KEY && sameKey(k, env.BOT_PUSH_KEY)) || (env.BOT_PUSH_KEY_OLD && sameKey(k, env.BOT_PUSH_KEY_OLD)));
export function sameKey(a, b) { a = String(a || ''); b = String(b || ''); if (!a || a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
async function radarExt(req, env) { // {want} → exigencia y pesos aprendidos · {sys, user} → opinión de la IA
  let b; try { b = JSON.parse((await req.text()).slice(0, 20000)); } catch { return J({error: 'JSON inválido'}, 400); } if (!botKeyOk(env, b && b.key)) return J({error: 'No autorizado'}, 401);
  if (b.want) { const s = await radarState(env); return J({ok: true, min: s.min, w: s.w, log: s.log.slice(0, 40)}); } const P = {sys: String(b.sys || '').slice(0, 3000), user: String(b.user || '').slice(0, 6000)}; if (!P.sys || !P.user) return J({error: 'Falta la pregunta'}, 400);
  let ai = null; try { ai = await radarAsk(P, await aiKey(env), m => openChain(env, 'pixel', m, {temperature: .2, max_tokens: 900, json: true})); } catch {} return J({ok: true, ai}); }
async function botPush(req, env) {
  let b; try { b = JSON.parse((await req.text()).slice(0, 20000)); } catch { return J({error: 'JSON inválido'}, 400); }
  if (!botKeyOk(env, b && b.key)) return J({error: 'No autorizado'}, 401);
  const uid = String(b.uid || ''); if (!/^[A-Za-z0-9]{10,64}$/.test(uid)) return J({error: 'uid inválido'}, 400);
  const msgs = (Array.isArray(b.msgs) ? b.msgs : []).slice(0, 6).map(m => ({title: String(m.title || 'VORTEX').slice(0, 80), body: String(m.body || '').slice(0, 300), tag: String(m.tag || 'bot').slice(0, 80), url: APP_URL + (b.kind === 'scr' ? '#screener' : b.kind === 'radar' ? '#alertas' : b.kind === 'falla' ? '#fallas' : '#bots')})).filter(m => m.body);
  if (!msgs.length) return J({ok: true, sent: 0});
  const S = storeOf(env); let sent = 0, devices = 0;
  for (const [id, d] of await S.getMany(await S.ids('uid', uid))) { // solo los celulares donde esa cuenta inició sesión (uid verificado)
    if (!d || !d.sub || d.uid !== uid || (b.kind === 'scr' ? d.mine !== true : b.kind === 'radar' ? d.radar !== true : b.kind === 'falla' ? false : d.bots === false || d.ph === true)) continue; devices++; // los bots no salen en el celular: ahí tampoco avisan
     // kind «scr»: avisos de tu propio screener · «falla»: la app de alguien falló (solo lo manda el Motor a la cuenta del creador, a todos sus dispositivos)
    try { const sts = (await self(env, '/int/push', {id, sub: d.sub, msgs})).sts || []; if (sts.some(x => x === 404 || x === 410)) { await S.del(id); continue; } sent += sts.filter(x => x >= 200 && x < 300).length; } catch (e) { console.warn('bot-push', e.message); }
  }
  return J({ok: true, devices, sent});
}

/* ───────── Screener calculado por el Motor del servidor (GitHub Actions) ─────────
   Binance bloquea las IP de Cloudflare, así que el Screener lo calcula el Motor (scripts/motor.js) con los mismos datos que la app.
   Antes de mandarlo a Discord llama aquí: si la franja ya salió, contesta skip (no se duplica); si no, la aparta, avisa a los
   celulares que activaron las señales y le pasa las señales al radar de Nexus Pixel. */
/* Radar Atlas: cada dispositivo recibe solo las novedades de SUS monedas y de las temporalidades que eligió */
export function atlasMsg(d, tf, news) {
  const a = d && d.atlas; if (!a || !a.on || !(tf === '1h' ? a.h1 : a.h4)) return null; const O = {in: 0, out: 1, pr: 2}, o = n => O[n.e] === undefined ? 3 : O[n.e], l = news.filter(n => a.syms.includes(n.s) && (n.e !== 'pr' || a.pr !== false)).sort((x, y) => o(x) - o(y)); if (!l.length) return null; const b = n => n.s.replace(/(USDT|USDC)$/, '');
  return {title: l.length === 1 ? `Atlas ${tf} · ${b(l[0])}` : `Atlas ${tf} · ${l.length} novedades`, body: l.slice(0, 5).map(n => (l.length === 1 ? '' : b(n) + ': ') + n.x).join('\n') + (l.length > 5 ? `\ny ${l.length - 5} más` : ''), tag: 'atlas-' + tf, url: APP_URL + '#atlas'};
}
async function atlasExt(req, env) {
  let b; try { b = JSON.parse((await req.text()).slice(0, 100000)); } catch { return J({error: 'JSON inválido'}, 400); }
  if (!botKeyOk(env, b && b.key)) return J({error: 'No autorizado'}, 401); const S = storeOf(env), ids = await S.ids('atlas');
  if (b.want) { const n = new Map(); for (const part of chunkArr(ids, 40)) for (const [, d] of await S.getMany(part)) for (const s of (d.atlas && d.atlas.syms) || []) n.set(s, (n.get(s) || 0) + 1); return J({ok: true, syms: [...n].sort((x, y) => y[1] - x[1]).slice(0, 60).map(x => x[0])}); }
  const tf = b.tf === '1h' ? '1h' : '4h', slot = +b.slot || 0, st = (await env.KV.get('atlas', 'json')) || {}; if (!(slot > (+st[tf] || 0))) return J({ok: true, skip: 'ya enviado', sent: 0}); await env.KV.put('atlas', JSON.stringify(Object.assign(st, {[tf]: slot})));
  const news = (Array.isArray(b.news) ? b.news : []).slice(0, 120).filter(n => n && /^[A-Z0-9]{2,20}$/.test(n.s) && typeof n.x === 'string').map(n => ({s: n.s, e: n.e === 'in' ? 'in' : n.e === 'out' ? 'out' : n.e === 'pr' ? 'pr' : 'rg', x: n.x.slice(0, 160)}));
  return J({ok: true, sent: news.length ? sumOf(await fanout(env, ids, PUSH_BATCH, '/int/atlas', {tf, news}), 'sent') : 0});
}
async function scrExt(req, env) {
  let b; try { b = JSON.parse((await req.text()).slice(0, 200000)); } catch { return J({error: 'JSON inválido'}, 400); }
  if (!botKeyOk(env, b && b.key)) return J({error: 'No autorizado'}, 401);
  const tf = b.tf === '4h' ? '4h' : '1h', now = Date.now(), slot = SCR.slotOf(tf, now);
  if (+b.slot !== slot) return J({ok: false, why: 'franja vencida'});
  const st = (await env.KV.get('scr', 'json')) || {};
  if ((+st[tf] || 0) >= slot) return J({ok: true, skip: 'ya enviado'});
  const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 60).filter(r => r && /^[A-Z0-9]{2,20}$/.test(r.symbol) && r.sg && typeof r.sg === 'object')
    .map(r => ({symbol: r.symbol, price: +r.price || 0, sg: {side: r.sg.side === 'buy' ? 'buy' : 'sell', range: !!r.sg.range, div: !!r.sg.div, score: +r.sg.score || 0, age: +r.sg.age || 1, ago: +r.sg.ago || 0}}));
  await scrPatch(env, s => { s[tf] = Math.max(+s[tf] || 0, slot); s.err = null; s.last = Object.assign(s.last || {}, {[tf]: {at: now, n: rows.length, of: +b.of || 0, discord: rows.length > 0, pushed: 0, by: 'motor'}}); });
  let pushed = 0, radar = null;
  if (rows.length) { try { const t = SCR.pushText(tf, rows); pushed = (await self(env, '/scr/push', {tf, msg: {title: t.title, body: t.body, tag: 'scr-' + tf, url: APP_URL + '#screener'}})).sent; } catch (e) { console.error('push', e.message); } }
  if (pushed) await scrPatch(env, s => { if (s.last && s.last[tf]) s.last[tf].pushed = pushed; });
  try { radar = await self(env, '/radar/run', {tf, now, rows: rows.map(r => ({symbol: r.symbol, sg: r.sg}))}); } catch (e) { radar = {error: e.message}; }
  return J({ok: true, claimed: true, pushed, radar: radar && (radar.error || 'ok')});
}

/* ───────── Alertas con indicador con la app cerrada (las calcula scripts/ind-alerts.js en GitHub Actions) ───────── */
async function indRoute(req, env, path) {
  let b; try { b = JSON.parse((await req.text()).slice(0, 400000)); } catch { return J({error: 'JSON inválido'}, 400); }
  if (!botKeyOk(env, b && b.key)) return J({error: 'No autorizado'}, 401);
  const S = storeOf(env);
  if (path === '/ind/jobs') { // alertas encendidas de cada celular (con el uid verificado de la cuenta para leer sus scripts Pine), por páginas
    const all = await S.ids('ind'), from = Math.max(0, +b.from || 0), lim = b.from == null ? all.length : Math.min(150, Math.max(1, +b.limit || 100));
    const devs = []; for (const [id, d] of await S.getMany(all.slice(from, from + lim))) { if (!d || !d.sub) continue; const alerts = (d.ind || []).filter(a => a.on); if (alerts.length) devs.push({dev: id, uid: d.uid || '', alerts}); }
    return J({ok: true, devs, next: from + lim < all.length ? from + lim : null, total: all.length, now: Date.now()});
  }
  // /ind/report: {results: [{dev, id, lastBar, hit, info}]} → se reparte por dispositivo en tandas (cada una guarda la vela revisada y avisa)
  const by = new Map(); for (const r of (Array.isArray(b.results) ? b.results : []).slice(0, 2000)) if (r && typeof r.dev === 'string') (by.get(r.dev) || by.set(r.dev, []).get(r.dev)).push(r);
  const ids = [...by.keys()]; if (!ids.length) return J({ok: true, fired: 0, sent: 0});
  const res = await fanout(env, ids, PUSH_BATCH, '/int/indbatch', {rs: Object.fromEntries(by)}, TICK_FAN);
  return J({ok: true, fired: sumOf(res, 'fired'), sent: sumOf(res, 'sent')});
}
async function indBatch(env, b) {
  const S = storeOf(env), now = Date.now(), all = b.rs || {}; const B = budgetOf(env); let sent = 0, fired = 0; const changedList = [], gone = [], once = oncePer();
  for (const [id, d] of await S.getMany((b.ids || []).slice(0, 4000))) {
    if (!d || !d.sub) continue; const rs = Array.isArray(all[id]) ? all[id] : [], msgs = [], dc = [], cxI = []; let changed = false;
    for (const r of rs) {
      const a = (d.ind || []).find(x => x.id === r.id); if (!a || !a.on || !(+r.lastBar > (a.lastBar || 0))) continue; // la app ya revisó esa vela (o la alerta se apagó)
      if (a.src === 'smart') { // caja inteligente: guarda su avance y avisa con su propio texto
        if (r.save && jsonOk(r.spec, 400)) { a.spec = r.spec; a.lastBar = +r.lastBar; if (r.spec.ph === 'out') a.on = false; changed = true; }
        if (!r.hit) continue;
        a.firedAt = now; a.firedInfo = String(r.info || '').slice(0, 200); fired++;
        const title = 'VORTEX · ' + String(r.title || 'Caja inteligente').slice(0, 60), text = a.firedInfo;
        if (d.smartOn !== false) msgs.push({title, body: text, tag: 'sm-' + a.id, url: APP_URL + '#chart'});
        if (dcAllow(d, 'ind')) dc.push(`${String(r.title || '')}: ${text}`);
        cxI.push({kind: 'ind', title: String(r.title || 'Caja inteligente'), text});
        continue;
      }
      if (!r.hit) { if (+r.lastBar - (a.lastBar || 0) > 6 * 3600e3) { a.lastBar = +r.lastBar; changed = true; } continue; } // sin aviso: solo se anota de vez en cuando (pocas escrituras)
      a.lastBar = +r.lastBar; a.firedAt = now; a.firedInfo = String(r.info || '').slice(0, 200); if (a.repeat === 'once') a.on = false; changed = true; fired++;
      const text = indTxt(a), n = a.notify || 'both';
      if (n !== 'discord' && d.indOn !== false) msgs.push({title: 'VORTEX · Alerta', body: text, tag: 'in-' + a.id, url: APP_URL + '#alerts'});
      if (n !== 'app' && dcAllow(d, 'ind')) dc.push(text);
      cxI.push({kind: 'ind', title: 'Alerta con indicador', text});
    }
    if (enq(d, [...msgs.slice(0, 8).map(m => ({k: 'p', m})), ...dc.slice(0, 2).filter(x => once(id, d, 'dc', x)).map(x => ({k: 'dc', ti: 'Alerta con indicador', x, c: 0xb07cff})), ...(d.cx && (d.cx.tg || d.cx.wh) ? cxI.slice(0, 4).filter(i => once(id, d, 'cx', i.text)).map(i => ({k: 'cx', i})) : [])], now)) changed = true;
    if (msgs.length || dc.length || cxI.length) { const f = await flushQ(env, d, B, now); sent += f.sent; if (f.gone) { gone.push(id); continue; } }
    if (changed) { d.updated = now; changedList.push([id, d]); }
  }
  if (changedList.length) await S.putMany(changedList); if (gone.length) await S.delMany(gone);
  return {fired, sent};
}

/* ───────── Screener programado (ver worker/screener.mjs) ───────── */
const J = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {'content-type': 'application/json'}});
let intMem = null; // en memoria: no se lee el KV en cada llamada interna
function intToken(env) { // una sola promesa por instancia: varias llamadas a la vez no crean tokens distintos
  if (intMem && intMem.kv === env.KV) return intMem.p;
  const p = (async () => { let t = await env.KV.get('int'); if (!t) { t = b64u(crypto.getRandomValues(new Uint8Array(24))); await env.KV.put('int', t); } return t; })();
  intMem = {kv: env.KV, p}; p.catch(() => { if (intMem && intMem.p === p) intMem = null; }); return p;
}
// llamada interna: por el enlace a sí mismo (cada llamada tiene su propio límite de CPU); si no existe, en la misma ejecución
async function self(env, path, body) {
  const tok = await intToken(env), init = {method: 'POST', headers: {'content-type': 'application/json', 'x-vx-int': tok}, body: JSON.stringify(body || {})};
  const r = env.SELF ? await env.SELF.fetch('https://vortex-push.internal' + path, init) : await scrInternal(new Request('https://x' + path, init), env, path);
  if (!r.ok) throw new Error(path + ' HTTP ' + r.status); return r.json();
}
/* El estado del Screener lo escriben dos: el Motor (/ext/scr) y esta ronda de respaldo. Antes cada uno guardaba la copia que leyó al
   empezar: si el respaldo fallaba un minuto después, borraba lo que el Motor acababa de anotar (sobre todo la franja 4h, que sale
   segundos después de la 1h) y el Vigía la daba por perdida. Ahora se relee justo antes de guardar y solo se cambia lo propio. */
async function scrPatch(env, fn) { const s = (await env.KV.get('scr', 'json')) || {}; fn(s); await env.KV.put('scr', JSON.stringify(s)); return s; }
export const MOTOR_GRACE_MIN = 6; // el Motor manda la franja al minuto 1-2; el servidor solo entra de respaldo si a los 6 min nadie la mandó
async function scrKick(env, now = Date.now()) {
  const st = (await env.KV.get('scr', 'json')) || {}, tf = SCR.dueTf(st, now); if (!tf) return null;
  if ((now - SCR.slotOf(tf, now) * SCR.SLOT_MS[tf]) / 6e4 < MOTOR_GRACE_MIN) return null;
  if (st.lock && now - st.lock < 4 * 6e4) return null; // otra ronda ya está trabajando
  await scrPatch(env, s => { s.lock = now; s.kick = {at: now, tf}; });
  try { return await self(env, '/scr/run', {tf, now}); }
  catch (e) { await scrPatch(env, s2 => { s2.lock = 0; s2.err = {at: Date.now(), tf, why: 'run: ' + String(e && e.message || e).slice(0, 200)}; }); throw e; }
}
async function pool(items, n, fn) { const out = []; let k = 0; await Promise.all(Array.from({length: Math.min(n, items.length)}, async () => { while (k < items.length) { const i = k++; out[i] = await fn(items[i]).catch(e => ({error: e.message})); } })); return out; }
async function scrInternal(req, env, path) {
  if (!sameKey(req.headers.get('x-vx-int'), await intToken(env))) return J({error: 'No autorizado'}, 403);
  let b = {}; try { b = await req.json(); } catch {}
  const tf = b.tf === '4h' ? '4h' : '1h', now = +b.now || Date.now();
  if (path === '/int/dom') return J(await domRun(env, now));
  if (path === '/int/push') { // manda los avisos de UN dispositivo (la suscripción viene en la llamada; si no, se lee)
    const sub = (b.sub && sanSub(b.sub)) || ((await storeOf(env).get(String(b.id || ''))) || {}).sub; if (!sub) return J({sts: [404]});
    const v = await vapidKeys(env), sts = []; for (const m of (b.msgs || []).slice(0, 8)) { try { const st = await sendPush(sub, m, v); sts.push(st); if (st === 404 || st === 410) break; } catch (e) { sts.push('err: ' + String(e.message).slice(0, 60)); } }
    return J({sts});
  }
  if (path === '/int/tickbatch') return J(await tickBatch(env, b));
  if (path === '/int/indbatch') return J(await indBatch(env, b));
  if (path === '/int/pushmany') return J(await castTo(env, b.ids, () => b.msg)); // un mismo aviso a una tanda de dispositivos
  if (path === '/int/atlas') return J(await castTo(env, b.ids, d => atlasMsg(d, b.tf, b.news || []))); // novedades de Atlas: un mensaje propio para cada dispositivo
  if (path === '/radar/push') { // grandes oportunidades: solo a los celulares que encendieron el radar
    const res = await fanout(env, await storeOf(env).ids('radar'), PUSH_BATCH, '/int/pushmany', {msg: b.msg});
    return J({sent: sumOf(res, 'sent')});
  }
  if (path.startsWith('/radar/')) {
    const h = {self: (p, body) => self(env, p, body), pool, appUrl: APP_URL, aiKey: () => aiKey(env),
      ai: msgs => openChain(env, 'pixel', msgs, {temperature: .2, max_tokens: 900, json: true}),
      anyRadarDc: async () => { const S = storeOf(env); for (const part of chunkArr(await S.ids('radar'), 30)) for (const [, d] of await S.getMany(part)) if (d && d.radar && dcAllow(d, 'on')) return true; return false; },
      anyRadar: async () => storeOf(env).any('radar'),
      discord: async (t, op) => { if (!(await h.anyRadarDc())) return false; return SCR.postDiscord(String(env.DISCORD_WEBHOOK || '').trim(), [{title: '🛰️ ' + t.title, description: t.body + '\n_Radar de Nexus Pixel · no es asesoría financiera._', color: op.side === 'buy' ? 0x089981 : 0xf23645, timestamp: new Date().toISOString()}]); }};
    try { const r = await radarInternal(path, b, env, h); return r ? J(r) : J({error: 'No encontrado'}, 404); } catch (e) { return J({error: String(e && e.message || e).slice(0, 200)}, 500); }
  }
  if (path === '/scr/top') return J({top: await SCR.topSymbols(SCR.TOP_N)});
  if (path === '/scr/chunk') { // unas cuantas monedas por llamada para no pasar los 10 ms de CPU
    const rows = [], fail = [];
    for (const t of (b.syms || []).slice(0, 6)) { try { const sg = await SCR.scanOne(t.symbol, tf, now); if (sg) rows.push({symbol: t.symbol, price: Number.isFinite(sg.price) ? sg.price : t.price, sg}); } catch (e) { fail.push(t); } }
    return J({rows, fail});
  }
  if (path === '/scr/push') { // notificación a los celulares que activaron las señales del Screener (en tandas: aguanta miles)
    const res = await fanout(env, await storeOf(env).ids('scr', tf), PUSH_BATCH, '/int/pushmany', {msg: b.msg});
    return J({sent: sumOf(res, 'sent')});
  }
  if (path === '/scr/run') {
    const st = (await env.KV.get('scr', 'json')) || {}, slot = SCR.slotOf(tf, now);
    const release = async (why) => { await scrPatch(env, s => { s.lock = 0; if ((+s[tf] || 0) < slot) s.err = {at: Date.now(), tf, why}; }); return J({ok: false, why}); };
    if ((+st[tf] || 0) >= slot) return J({ok: true, skip: 'ya enviado'});
    let top, c = await env.KV.get('scrtop', 'json'); // la lista del top se guarda 3 h (leerla de Binance es lo que más CPU gasta)
    if (c && Date.now() - c.at < 3 * 36e5 && Array.isArray(c.top) && c.top.length >= 10) top = c.top;
    else { try { top = (await self(env, '/scr/top', {tf})).top; if (top && top.length >= 10) await env.KV.put('scrtop', JSON.stringify({at: Date.now(), top})); } catch (e) { return release('top: ' + e.message); } }
    if (!top || top.length < 10) return release('top vacío');
    const chunks = []; for (let i = 0; i < top.length; i += SCR.CHUNK) chunks.push(top.slice(i, i + SCR.CHUNK));
    const res = await pool(chunks, 6, c => self(env, '/scr/chunk', {tf, now, syms: c}));
    let rows = [], retry = [];
    res.forEach((r, i) => { if (r && !r.error) { rows.push(...r.rows); retry.push(...r.fail); } else retry.push(...chunks[i]); });
    if (retry.length) { const r2 = await pool(retry.map(t => [t]), 6, c => self(env, '/scr/chunk', {tf, now, syms: c})); r2.forEach((r, i) => { if (r && !r.error) { rows.push(...r.rows); if (r.fail.length) retry[i] = null; else retry[i] = 'ok'; } }); }
    const failed = retry.filter(x => x !== 'ok').length, done = top.length - failed;
    if (done < top.length * .6) return release(`solo ${done}/${top.length} monedas`);
    SCR.sortRows(rows);
    if ((+((await env.KV.get('scr', 'json')) || {})[tf] || 0) >= slot) { await scrPatch(env, s => { s.lock = 0; }); return J({ok: true, skip: 'ya lo mandó el Motor'}); } // sin duplicados en Discord
    let discord = false, pushed = 0;
    if (rows.length) {
      try { discord = await SCR.postDiscord(String(env.DISCORD_WEBHOOK || '').trim(), SCR.F.signalEmbeds(tf, rows, top.map(t => t.symbol))); } catch (e) { console.error('discord', e.message); }
      try { const t = SCR.pushText(tf, rows); pushed = (await self(env, '/scr/push', {tf, msg: {title: t.title, body: t.body, tag: 'scr-' + tf, url: APP_URL + '#screener'}})).sent; } catch (e) { console.error('push', e.message); }
    }
    await scrPatch(env, s => { s[tf] = Math.max(+s[tf] || 0, slot); s.lock = 0; s.err = null; s.last = Object.assign(s.last || {}, {[tf]: {at: Date.now(), n: rows.length, of: done, discord, pushed}}); });
    let radar = null; try { radar = await self(env, '/radar/run', {tf, now, rows: rows.map(r => ({symbol: r.symbol, sg: r.sg}))}); } catch (e) { radar = {error: e.message}; } // el radar revisa lo que encontró el Screener
    return J({ok: true, tf, n: rows.length, of: done, discord, pushed, radar});
  }
  return J({error: 'No encontrado'}, 404);
}
export {scrKick, scrInternal};
